"""Hub overview – one place to see and switch every part of the app."""

import frappe
from frappe import _
from frappe.utils import cint

MODULES = {
	"active_users": ("Active Users Settings", "enable_active_users"),
	"login_theme": ("Active Users Settings", "enable_login_theme"),
	"list_effects": ("List View Effect Settings", "enable_effects"),
	"calculator": ("Desk Calculator Settings", "enable_calculator"),
}


def _single(dt):
	return frappe.get_cached_doc(dt) if frappe.db.exists("DocType", dt) else None


@frappe.whitelist()
def get_status():
	frappe.only_for("System Manager")
	out = []

	# ------------------------------------------------ Active Users
	s = _single("Active Users Settings")
	online = active = 0
	if s and cint(s.enable_active_users):
		try:
			from active_users.api import collect, visible_users

			rows = visible_users(collect()["users"], s, frappe.session.user)
			online = len(rows)
			active = sum(1 for r in rows if r["state"] == "active")
		except Exception:
			pass
	out.append({
		"key": "active_users",
		"title": _("Active Users"),
		"icon": "users",
		"enabled": cint(s.enable_active_users) if s else 0,
		"route": ["Form", "Active Users Settings"],
		"extra_route": ["active-users-hub", "live"],
		"extra_label": _("Live View"),
		"desc": _("Navbar icon with everyone who is logged in and working right now."),
		"facts": [
			[_("Online now"), online],
			[_("Active"), active],
			[_("Icon"), (s.navbar_icon_mode or "Show") if s else "–"],
			[_("Visible to"), (s.visibility or "All Desk Users") if s else "–"],
		],
	})

	# ------------------------------------------------ Login page
	showing = "–"
	if s and cint(s.enable_login_theme):
		try:
			from active_users.login_theme import resolve_theme

			showing = resolve_theme(s)[0].name
		except Exception:
			showing = s.active_theme or "–"
	themes = frappe.db.count("Login Page Theme", {"enabled": 1}) if frappe.db.exists("DocType", "Login Page Theme") else 0
	out.append({
		"key": "login_theme",
		"title": _("Login Page Themes"),
		"icon": "lock",
		"enabled": cint(s.enable_login_theme) if s else 0,
		"route": ["Form", "Active Users Settings"],
		"extra_url": "/login-preview",
		"extra_label": _("Preview"),
		"desc": _("Modern login page designs with schedules, floating images and smart helpers."),
		"facts": [
			[_("Showing now"), showing],
			[_("Mode"), (s.theme_mode or "Fixed") if s else "–"],
			[_("Themes available"), themes],
			[_("Notice banner"), _("On") if s and cint(s.notice_enabled) else _("Off")],
		],
	})

	# ------------------------------------------------ List effects
	e = _single("List View Effect Settings")
	out.append({
		"key": "list_effects",
		"title": _("List View Effects"),
		"icon": "star",
		"enabled": cint(e.enable_effects) if e else 0,
		"route": ["Form", "List View Effect Settings"],
		"desc": _("Rising stars, snow, confetti and more on list views of any DocType."),
		"facts": [
			[_("Effect"), (e.effect_type or "Rising Stars") if e else "–"],
			[_("Applies to"), _scope(e)],
			[_("Shown to"), (e.audience or "All Desk Users") if e else "–"],
			[_("Schedule"), _schedule(e)],
		],
	})

	# ------------------------------------------------ Calculator
	c = _single("Desk Calculator Settings")
	where = []
	if c:
		for field, label in (("show_on_form", _("Forms")), ("show_on_list", _("Lists")), ("show_on_report", _("Reports")),
		                     ("show_navbar_icon", _("Navbar")), ("floating_launcher", _("Floating button"))):
			if cint(c.get(field)):
				where.append(label)
	out.append({
		"key": "calculator",
		"title": _("Calculator"),
		"icon": "calculator",
		"enabled": cint(c.enable_calculator) if c else 0,
		"route": ["Form", "Desk Calculator Settings"],
		"desc": _("Floating calculator on every DocType: insert results into fields, tax keys, memory, history."),
		"facts": [
			[_("Applies to"), _scope(c)],
			[_("Shows on"), ", ".join(where) or "–"],
			[_("Theme"), (c.calc_theme or "Luxe Dark (Original)") if c else "–"],
			[_("Shortcut"), (c.keyboard_shortcut or "Alt+Shift+C") if c else "–"],
		],
	})

	# ------------------------------------------------ Service access (Administrator only)
	if frappe.session.user == "Administrator":
		from active_users.service import get_state

		frappe.local.au_svc_state = None
		st = get_state()
		d = st.doc or frappe._dict()
		label = (_("Read Only") if st.read_only else _("Blocked")) if st.suspended else _("Active")
		out.append({
			"key": "service",
			"title": _("Service Access"),
			"icon": "shield",
			"enabled": int(not st.suspended),
			"no_switch": 1,
			"pill": label,
			"pill_color": ("orange" if st.read_only else "red") if st.suspended else "green",
			"route": ["Form", "Service Access Control"],
			"desc": _("Pause the whole site (or make it read-only) when a subscription invoice is unpaid."),
			"facts": [
				[_("Status"), label],
				[_("Server lock"), _("On") if st.server_lock else _("Off")],
				[_("Suspends on"), frappe.utils.formatdate(d.auto_suspend_on) if d.get("auto_suspend_on") else "–"],
				[_("Allowed users"), len(st.allowed)],
			],
		})

	# ------------------------------------------------ Health
	try:
		from active_users.diagnostics import run_checks

		checks = run_checks()
		health = {"total": len(checks), "failed": [c for c in checks if not c["ok"]]}
	except Exception as ex:
		health = {"total": 0, "failed": [{"check": _("Health check could not run"), "detail": str(ex), "fix": ""}]}

	from active_users import __version__

	return {"modules": out, "health": health, "version": __version__}


def _scope(doc):
	if not doc:
		return "–"
	mode = doc.apply_to or "All DocTypes"
	n = len([d for d in doc.doctypes or [] if d.document_type])
	if mode == "All DocTypes":
		return _("All DocTypes")
	if mode == "Selected DocTypes Only":
		return _("{0} selected").format(n)
	return _("All except {0}").format(n)


def _schedule(doc):
	if not doc or not (doc.active_from or doc.active_until):
		return _("Always")
	f = frappe.utils.format_datetime(doc.active_from, "dd MMM") if doc.active_from else "…"
	t = frappe.utils.format_datetime(doc.active_until, "dd MMM") if doc.active_until else "…"
	return f"{f} → {t}"


def has_app_permission():
	"""Apps screen: anyone who may see active users, and System Managers."""
	if frappe.session.user == "Guest":
		return False
	if "System Manager" in frappe.get_roles():
		return True
	try:
		from active_users.api import can_view

		return bool(can_view())
	except Exception:
		return False


@frappe.whitelist(methods=["POST"])
def set_enabled(module, enabled):
	frappe.only_for("System Manager")
	if module not in MODULES:
		frappe.throw(_("Unknown module"))
	dt, field = MODULES[module]
	doc = frappe.get_single(dt)
	doc.set(field, cint(enabled))
	doc.save()
	return {"module": module, "enabled": cint(enabled)}
