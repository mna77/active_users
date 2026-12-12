"""Service Access Control: pause a site's access (for example when a subscription invoice is unpaid).

A site is suspended when EITHER
  * the server switch `service_suspended: 1` is set in site_config.json
    (only people with server access can change it; it always blocks completely), OR
  * the Service Access Control record (editable only by Administrator) is set to Suspended.

"When Suspended" on the record decides what happens to everyone except Administrator and the allowed users:
  * Block Access: every request (pages, desk, REST API, API keys, mobile apps) is refused and they cannot sign in.
  * Read Only:    they can sign in and look at records, but nothing can be created, changed, submitted or deleted.

Remote control (e.g. from your billing system) is enabled by a long secret in site_config.json:
    bench --site client.example.com set-config service_key "<long-random-secret>"
    curl -X POST https://client.example.com/api/method/active_users.service.control \
        -H "X-Service-Key: <secret>" -d action=suspend -d amount=45000 -d invoice=INV-0912
"""

import hmac
import json

import frappe
from frappe import _
from frappe.utils import cint, date_diff, escape_html, fmt_money, formatdate, getdate, now_datetime
from werkzeug.exceptions import HTTPException
from werkzeug.wrappers import Response

DT = "Service Access Control"

# reachable while suspended (so Administrator can still sign in, and assets / remote control keep working)
OPEN_PATHS = {
	"/login",
	"/api/method/login",
	"/api/method/logout",
	"/api/method/web_logout",
	"/api/method/ping",
	"/api/method/active_users.service.control",
	"/api/method/active_users.login_theme.get_public_config",
	"/favicon.ico",
	"/robots.txt",
	"/website_script.js",
	"/update-password",
}
OPEN_PREFIXES = ("/assets/", "/socket.io/", "/files/")

# records that the system itself writes while people work; Read Only never blocks these
SYSTEM_DOCTYPES = {
	"Access Log", "Activity Log", "Active User Session", "Comment", "Communication", "Deleted Document", "Email Queue",
	"Email Queue Recipient", "Energy Point Log", "Error Log", "Error Snapshot", "Notification Log", "Prepared Report",
	"Route History", "Scheduled Job Log", "Session Default Settings", "Submission Queue", "Version", "View Log",
	"Webhook Request Log", "Integration Request", "Console Log", "Document Follow",
}


class ServiceSuspended(HTTPException):
	code = 402
	description = "Service suspended"


try:
	from frappe.rate_limiter import rate_limit
except ImportError:  # pragma: no cover
	def rate_limit(*a, **k):
		return lambda f: f


# ----------------------------------------------------------------- state
def _list(value):
	if not value:
		return []
	if isinstance(value, str):
		return [v.strip() for v in value.split(",") if v.strip()]
	return [str(v).strip() for v in value if str(v).strip()]


def get_state():
	"""Effective state for this request (computed once per request)."""
	cached = getattr(frappe.local, "au_svc_state", None)
	if cached is not None:
		return cached
	conf = frappe.local.conf or {}
	try:
		doc = frappe.get_cached_doc(DT)
	except Exception:
		doc = None
	server_lock = bool(cint(conf.get("service_suspended")))
	suspended = server_lock or bool(doc and doc.service_status == "Suspended")
	mode = "Block Access" if server_lock else ((doc and doc.get("suspension_mode")) or "Block Access")
	allowed = {"Administrator"}
	if doc:
		allowed.update(r.user for r in (doc.allowed_users or []) if r.user)
	allowed.update(_list(conf.get("service_allowed_users")))
	state = frappe._dict(suspended=suspended, server_lock=server_lock, mode=mode, read_only=suspended and mode == "Read Only",
		allowed=allowed, doc=doc, conf=conf)
	frappe.local.au_svc_state = state
	return state


def is_suspended():
	return get_state().suspended


def notice(state=None):
	"""Texts shown to people who are blocked."""
	state = state or get_state()
	doc = state.doc or frappe._dict()
	conf = state.conf or {}
	title = conf.get("service_title") or doc.get("notice_title") or _("Service temporarily suspended")
	message = conf.get("service_message") or doc.get("message") or _(
		"Access to this system has been paused because of an outstanding subscription balance. "
		"Your data is safe. Access will be restored as soon as the payment is cleared."
	)
	link = (doc.get("payment_link") or "").strip()
	return frappe._dict(
		title=title,
		message=message,
		company=doc.get("provider_name") or "",
		phone=doc.get("contact_phone") or "",
		whatsapp=doc.get("whatsapp") or "",
		email=doc.get("contact_email") or "",
		amount=doc.get("amount_due") or 0,
		currency=doc.get("currency") or "",
		invoice=doc.get("invoice_no") or "",
		due_date=doc.get("due_date"),
		payment_details=doc.get("payment_details") or "",
		payment_link=link if link.startswith(("https://", "http://")) else "",
	)


def plain_message(state=None, with_title=True):
	n = notice(state)
	contact = " / ".join(x for x in (n.phone, n.email) if x)
	text = frappe.utils.strip_html_tags(n.message)
	head = f"{n.title}. " if with_title else ""
	who = f"{n.company} ({contact})" if n.company and contact else (n.company or contact)
	return f"{head}{text}" + (f" {_('Contact')}: {who}" if who else "")


# ----------------------------------------------------------------- enforcement
def enforce():
	"""auth_hooks: called for every request after the user is known."""
	try:
		state = get_state()
	except Exception:
		return  # never lock everyone out because of an unexpected error
	if not state.suspended or state.read_only:
		return
	user = getattr(getattr(frappe.local, "session", None), "user", None) or "Guest"
	if user in state.allowed:
		return
	request = getattr(frappe.local, "request", None)
	path = (request.path if request else "") or "/"
	if path in OPEN_PATHS or path.startswith(OPEN_PREFIXES):
		return
	raise ServiceSuspended(response=_blocked_response(state, user, path))


def block_write(doc, method=None):
	"""doc_events: in Read Only mode, people who are not allowed cannot create, change, submit or delete."""
	try:
		if not getattr(frappe.local, "request", None) or frappe.flags.in_install or frappe.flags.in_migrate or frappe.flags.in_patch:
			return
		state = get_state()
		if not state.read_only or frappe.session.user in state.allowed or doc.doctype in SYSTEM_DOCTYPES:
			return
	except Exception:
		return
	frappe.throw(
		_("The system is in read-only mode: {0}").format(plain_message(state, with_title=False)),
		frappe.PermissionError,
		title=_("Read-only mode"),
	)


def _wants_json(path):
	try:
		accept = frappe.get_request_header("Accept") or ""
	except Exception:
		accept = ""
	return path.startswith("/api/") or getattr(frappe.local, "is_ajax", False) or "application/json" in accept


def _blocked_response(state, user, path):
	if _wants_json(path):
		n = notice(state)
		msg = plain_message(state)
		body = {
			"exc_type": "ServiceSuspended",
			"message": msg,
			"_server_messages": json.dumps([json.dumps({"title": n.title, "message": msg, "indicator": "red"})]),
		}
		return Response(json.dumps(body), status=402, mimetype="application/json")
	return Response(render_page(state, user), status=402, mimetype="text/html")


def render_page(state=None, user="Guest"):
	n = notice(state)
	amount = ""
	if n.amount:
		try:
			amount = fmt_money(n.amount, currency=n.currency or None)
		except Exception:
			amount = f"{n.currency} {n.amount}"
	return frappe.render_template(
		"active_users/templates/suspended.html",
		{
			"n": n,
			"amount": amount,
			"due": formatdate(n.due_date) if n.due_date else "",
			"user": user,
			"logged_in": user not in ("Guest", "", None),
			"wa": "".join(ch for ch in n.whatsapp if ch.isdigit()),
			"esc": escape_html,
		},
	)


def on_session_creation(login_manager=None):
	state = get_state()
	if not state.suspended or state.read_only:
		return
	user = getattr(login_manager, "user", None) or frappe.session.user
	if user in state.allowed:
		return
	try:
		from frappe.sessions import delete_session

		delete_session(frappe.session.sid, reason="Service suspended")
	except Exception:
		pass
	frappe.throw(plain_message(state, with_title=False), frappe.AuthenticationError, title=notice(state).title)


# ----------------------------------------------------------------- desk banners
def boot(bootinfo):
	"""Banner data: payment warning before suspension, read-only notice, or 'suspended' notice for allowed users."""
	try:
		state = get_state()
		doc = state.doc or frappe._dict()
		user = frappe.session.user
		base = {
			"style": (doc.get("banner_style") or "Soft").lower(),
			"can_hide": cint(doc.get("allow_hide_banner") if doc.get("allow_hide_banner") is not None else 1),
			"contact": " · ".join(x for x in (doc.get("contact_phone"), doc.get("contact_email")) if x),
			"pay": notice(state).payment_link,
			"is_admin": int(user == "Administrator"),
		}
		if state.suspended:
			if state.read_only and user not in state.allowed:
				bootinfo.au_service = dict(base, kind="readonly", can_hide=0, text=plain_message(state, with_title=False))
			elif user in state.allowed and cint(doc.get("show_banner_to_allowed") if doc.get("show_banner_to_allowed") is not None else 1):
				bootinfo.au_service = dict(base, kind="suspended", can_hide=1, mode=state.mode, server_lock=int(state.server_lock),
					text=_("Service is suspended ({0}). Only you and the allowed users have full access.").format(_(state.mode)))
			return
		if not doc.get("auto_suspend_on") or not cint(doc.get("show_warning")):
			return
		days_left = date_diff(doc.auto_suspend_on, getdate())
		if days_left < 0 or days_left > cint(doc.warning_days or 3):
			return
		if user in state.allowed and user != "Administrator" and not cint(doc.warn_allowed_users):
			return
		bootinfo.au_service = dict(
			base,
			kind="warning",
			text=doc.warning_message
			or _("Your subscription payment is overdue. To avoid interruption, please clear the invoice before {0}.").format(
				formatdate(doc.auto_suspend_on)),
			days_left=days_left,
			suspend_on=str(doc.auto_suspend_on),
		)
	except Exception:
		pass


# ----------------------------------------------------------------- actions
def suspend(reason=None, message=None, amount=None, invoice=None, due_date=None, by=None, mode=None):
	doc = frappe.get_single(DT)
	doc.service_status = "Suspended"
	doc.suspended_on = now_datetime()
	doc.suspended_by = by or frappe.session.user
	if mode in ("Block Access", "Read Only"):
		doc.suspension_mode = mode
	if reason:
		doc.reason = reason
	if message:
		doc.message = message
	if amount not in (None, ""):
		doc.amount_due = amount
	if invoice:
		doc.invoice_no = invoice
	if due_date:
		doc.due_date = due_date
	doc.flags.ignore_permissions = True
	doc.save()
	_log(_("Service suspended ({0}) by {1}").format(_(doc.suspension_mode or "Block Access"), doc.suspended_by) + (f": {reason}" if reason else ""))
	return status()


def resume(by=None):
	doc = frappe.get_single(DT)
	doc.service_status = "Active"
	doc.resumed_on = now_datetime()
	doc.resumed_by = by or frappe.session.user
	doc.auto_suspend_on = None
	doc.auto_resume_on = None
	doc.flags.ignore_permissions = True
	doc.save()
	_log(_("Service resumed by {0}").format(doc.resumed_by))
	return status()


def status():
	frappe.local.au_svc_state = None
	st = get_state()
	doc = st.doc or frappe._dict()
	return {
		"site": frappe.local.site,
		"suspended": st.suspended,
		"mode": st.mode,
		"server_lock": st.server_lock,
		"record_status": doc.get("service_status") or "Active",
		"auto_suspend_on": str(doc.get("auto_suspend_on") or "") or None,
		"auto_resume_on": str(doc.get("auto_resume_on") or "") or None,
		"allowed_users": sorted(st.allowed),
	}


def _log(text):
	try:
		frappe.get_doc({"doctype": "Comment", "comment_type": "Info", "reference_doctype": DT, "reference_name": DT, "content": text}).insert(
			ignore_permissions=True
		)
	except Exception:
		pass


def auto_check():
	"""Every 15 minutes: suspend or resume on the scheduled dates."""
	doc = frappe.get_single(DT)
	today = getdate()
	if doc.service_status != "Suspended" and doc.auto_suspend_on and getdate(doc.auto_suspend_on) <= today:
		suspend(reason=_("Automatic suspension (due date {0})").format(formatdate(doc.auto_suspend_on)), by="Scheduler")
		frappe.db.commit()
	elif doc.service_status == "Suspended" and doc.get("auto_resume_on") and getdate(doc.auto_resume_on) <= today:
		resume(by="Scheduler")
		frappe.db.commit()


# ----------------------------------------------------------------- protection
def protect_administrator(doc, method=None):
	"""Clients' System Managers must not be able to take over the Administrator account."""
	if frappe.session.user == "Administrator" or frappe.flags.in_install or frappe.flags.in_migrate:
		return
	if doc.name == "Administrator":
		frappe.throw(_("Only Administrator can change the Administrator account."), frappe.PermissionError)
	if "Administrator" in [r.role for r in doc.get("roles") or []]:
		before = doc.get_doc_before_save()
		had = before and "Administrator" in [r.role for r in before.get("roles") or []]
		if not had:
			frappe.throw(_("The Administrator role can only be given by Administrator."), frappe.PermissionError)


def setup_defaults():
	doc = frappe.get_single(DT)
	if not doc.service_status:
		doc.service_status = "Active"
		doc.suspension_mode = "Block Access"
		doc.warning_days = 3
		doc.show_warning = 1
		doc.notice_title = "Service temporarily suspended"
		doc.flags.ignore_permissions = True
		doc.save()


# ----------------------------------------------------------------- remote control & desk buttons
@frappe.whitelist(allow_guest=True, methods=["POST"])
@rate_limit(limit=20, seconds=600)
def control(action="status", key=None, message=None, reason=None, amount=None, invoice=None, due_date=None,
            suspend_on=None, resume_on=None, mode=None):
	secret = (frappe.local.conf or {}).get("service_key")
	try:
		given = frappe.get_request_header("X-Service-Key") or key or ""
	except Exception:
		given = key or ""
	if not secret or len(str(secret)) < 16 or not hmac.compare_digest(str(secret), str(given)):
		frappe.throw(_("Not permitted"), frappe.PermissionError)
	frappe.set_user("Administrator")
	if action == "suspend":
		return suspend(reason=reason or "Remote", message=message, amount=amount, invoice=invoice, due_date=due_date, by="Remote control", mode=mode)
	if action == "resume":
		return resume(by="Remote control")
	if action == "schedule":
		doc = frappe.get_single(DT)
		if suspend_on is not None:
			doc.auto_suspend_on = suspend_on or None
		if resume_on is not None:
			doc.auto_resume_on = resume_on or None
		if amount not in (None, ""):
			doc.amount_due = amount
		if invoice:
			doc.invoice_no = invoice
		if due_date:
			doc.due_date = due_date
		doc.flags.ignore_permissions = True
		doc.save()
		return status()
	if action == "status":
		return status()
	frappe.throw(_("Unknown action"))


def _admin_only():
	if frappe.session.user != "Administrator":
		frappe.throw(_("Only Administrator can do this."), frappe.PermissionError)


@frappe.whitelist(methods=["POST"])
def suspend_now(reason=None, mode=None):
	_admin_only()
	return suspend(reason=reason, mode=mode)


@frappe.whitelist(methods=["POST"])
def resume_now():
	_admin_only()
	return resume()


@frappe.whitelist()
def preview():
	_admin_only()
	return render_page(get_state(), "Guest")


@frappe.whitelist()
def history(limit=20):
	"""Recent suspend / resume events for the status panel."""
	_admin_only()
	return frappe.get_all(
		"Comment",
		filters={"reference_doctype": DT, "reference_name": DT, "comment_type": "Info"},
		fields=["content", "creation"],
		order_by="creation desc",
		limit_page_length=min(cint(limit) or 20, 100),
	)
