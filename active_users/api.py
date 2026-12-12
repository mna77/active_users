"""Active Users – Active Users backend.

How "live" presence works
-------------------------
* Every open desk tab sends a light heartbeat (default every 30 s) with the
  page it is on and whether the user is active, idle or away.
* Heartbeats are kept in Redis only (no DB writes per beat).
* A tab that stops reporting is dropped after `offline_after_seconds`.
* Entries whose login session no longer exists (logged out, expired, forced
  out) are dropped immediately, so logged-out users never appear.
"""

import hashlib
import json
import re
import time
import uuid

import frappe
from frappe import _
from frappe.utils import cint, get_datetime, get_fullname, now_datetime

SETTINGS = "Active Users Settings"
LOG = "Active User Session"
PRESENCE_KEY = "au_access_presence"
MESSAGES_KEY = "au_access_messages"
SUMMARY_KEY = "au_access_summary"
VERSION_KEY = "au_access_cfg_version"
from active_users.icons import DEFAULT_ICON  # noqa: E402
STATE_RANK = {"active": 3, "idle": 2, "away": 1}


# ----------------------------------------------------------------- helpers
def rcache():
	"""Redis wrapper that works on v14 (function) and v15+ (object)."""
	c = frappe.cache
	if callable(c) and not hasattr(c, "hset"):
		return c()
	return c


def settings():
	return frappe.get_cached_doc(SETTINGS)


def stored_sid(sid):
	"""The form the framework keeps in the Sessions table: version 16 stores a hash of the session id, version 15 the id itself."""
	try:
		from frappe.sessions import hash_sid

		return hash_sid(sid) if sid else sid
	except ImportError:
		return sid


def key_from_stored(stored):
	"""Our short session key, made from the stored form (so the hourly clean-up can match Sessions rows)."""
	return hashlib.sha256((stored or "").encode()).hexdigest()[:20]


def sid_hash(sid):
	return key_from_stored(stored_sid(sid))


def clamp(value, lo, hi, default):
	v = cint(value) or default
	return max(lo, min(hi, v))


def heartbeat_seconds(s):
	return clamp(s.heartbeat_interval, 10, 300, 30)


def offline_seconds(s):
	hb = heartbeat_seconds(s)
	return max(clamp(s.offline_after_seconds, 30, 3600, 150), int(hb * 2.5) + 15)


def cfg_version():
	v = rcache().get_value(VERSION_KEY)
	if not v:
		v = uuid.uuid4().hex[:10]
		rcache().set_value(VERSION_KEY, v)
	return v


def bump_version():
	rcache().set_value(VERSION_KEY, uuid.uuid4().hex[:10])
	rcache().delete_value(SUMMARY_KEY)
	clear_boot()


def clear_boot():
	"""Settings changed: everyone gets the new settings on their next page load (the desk caches start-up data per user)."""
	try:
		rcache().delete_key("bootinfo")
	except Exception:
		pass


def _roles(table):
	return {r.role for r in (table or []) if getattr(r, "role", None)}


def _users(table):
	return {r.user for r in (table or []) if getattr(r, "user", None)}


def is_desk_user(user):
	if not user or user == "Guest":
		return False
	if user == "Administrator":
		return True
	return frappe.get_cached_value("User", user, "user_type") == "System User"


def is_manager(user=None, s=None):
	user = user or frappe.session.user
	if user == "Administrator":
		return True
	s = s or settings()
	roles = _roles(s.manager_roles) or {"System Manager"}
	return bool(roles & set(frappe.get_roles(user)))


def can_view(user=None, s=None):
	"""Can this user open the Active Users panel?"""
	user = user or frappe.session.user
	s = s or settings()
	if not cint(s.enable_active_users) or not is_desk_user(user):
		return False
	if is_manager(user, s):
		return True
	vis = s.visibility or "All Desk Users"
	if vis == "All Desk Users":
		return True
	roles = set(frappe.get_roles(user))
	if vis == "System Managers Only":
		return "System Manager" in roles
	by_role = bool(_roles(s.allowed_roles) & roles)
	by_user = user in _users(s.allowed_users)
	if vis == "Selected Roles":
		return by_role
	if vis == "Selected Users":
		return by_user
	if vis == "Selected Roles or Users":
		return by_role or by_user
	return False


def icon_mode_visible(s):
	mode = s.navbar_icon_mode or "Show"
	if mode == "Show":
		return True
	if mode == "Hide Until":
		return bool(s.hide_until) and now_datetime() >= get_datetime(s.hide_until)
	return False


def parse_ua(ua):
	l = (ua or "").lower()
	if "edg/" in l:
		browser = "Edge"
	elif "opr/" in l or "opera" in l:
		browser = "Opera"
	elif "samsungbrowser" in l:
		browser = "Samsung Internet"
	elif "chrome/" in l or "crios" in l:
		browser = "Chrome"
	elif "firefox/" in l or "fxios" in l:
		browser = "Firefox"
	elif "safari/" in l:
		browser = "Safari"
	else:
		browser = "Browser"

	if "windows" in l:
		os_name = "Windows"
	elif "android" in l:
		os_name = "Android"
	elif "iphone" in l or "ipad" in l or "ipod" in l:
		os_name = "iOS"
	elif "cros" in l:
		os_name = "ChromeOS"
	elif "mac os x" in l or "macintosh" in l:
		os_name = "macOS"
	elif "linux" in l:
		os_name = "Linux"
	else:
		os_name = "Unknown OS"

	if "ipad" in l or ("android" in l and "mobile" not in l) or "tablet" in l:
		device = "Tablet"
	elif "mobi" in l or "iphone" in l:
		device = "Mobile"
	else:
		device = "Desktop"
	return {"browser": browser, "os": os_name, "device": device}


def _request_ua():
	try:
		return (frappe.get_request_header("User-Agent") or "")[:300]
	except Exception:
		return ""


def _clean(text, length=140):
	text = re.sub(r"<[^>]*>", "", str(text or ""))
	return text.strip()[:length]


# ----------------------------------------------------------------- boot / config
def boot_session(bootinfo):
	try:
		bootinfo.au_access = get_client_config_for(frappe.session.user)
	except Exception:
		bootinfo.au_access = {"enabled": 0}
	try:
		from active_users.effects import get_client_config_for as effects_config

		bootinfo.au_effects = effects_config(frappe.session.user)
	except Exception:
		bootinfo.au_effects = {"enabled": 0}
	try:
		from active_users.calculator import get_client_config_for as calc_config

		bootinfo.au_calc = calc_config(frappe.session.user)
	except Exception:
		bootinfo.au_calc = {"enabled": 0}


def get_client_config_for(user):
	s = settings()
	if not cint(s.enable_active_users) or not is_desk_user(user):
		return {"enabled": 0, "version": cfg_version()}
	mgr = is_manager(user, s)
	viewer = can_view(user, s)
	return {
		"enabled": 1,
		"version": cfg_version(),
		"show_icon": int(viewer and icon_mode_visible(s)),
		"can_view": int(viewer),
		"is_manager": int(mgr),
		"heartbeat": heartbeat_seconds(s),
		"idle_after": clamp(s.idle_after_minutes, 1, 240, 5) * 60,
		"pause_after": max(0, cint(s.pause_after_minutes)) * 60,
		"offline_after": offline_seconds(s),
		"panel_refresh": clamp(s.panel_refresh_seconds, 5, 300, 15),
		"smart_throttle": cint(s.smart_throttle),
		"icon_url": s.navbar_icon or DEFAULT_ICON,
		"tooltip": s.icon_tooltip or _("Active Users"),
		"show_badge": cint(s.show_count_badge),
		"badge_counts": s.badge_counts or "All Online",
		"position": s.icon_position or "Before Notifications",
		"pulse": cint(s.pulse_animation),
		"shortcut": cint(s.keyboard_shortcut),
		"allow_messaging": int(mgr and cint(s.allow_messaging)),
		"allow_force_logout": int(mgr and cint(s.allow_force_logout)),
		"notify_login_logout": int(mgr and cint(s.notify_login_logout)),
		"keep_session_log": cint(s.keep_session_log),
		"place": s.get("launcher_place") or "Automatic",
		"icon_style": s.get("icon_style") or "Live Icon",
		"badge_style": s.get("badge_style") or "Number",
		"show_on_mobile": _flag(s, "show_on_mobile"),
		"panel_width": s.get("panel_width") or "Normal",
		"panel_sort": s.get("panel_sort") or "Status",
		"panel_filter": s.get("panel_filter") or "All",
		"panel_page": _flag(s, "panel_show_page"),
		"panel_device": _flag(s, "panel_show_device"),
		"panel_time": _flag(s, "panel_show_time"),
		"panel_search": _flag(s, "panel_show_search"),
		"panel_group": _flag(s, "panel_group_status", 0),
		"allow_export": int(mgr and _flag(s, "allow_export")),
		"allow_open_profile": int(mgr and _flag(s, "allow_open_profile")),
		"notify_sound": int(mgr and _flag(s, "notify_sound", 0)),
	}


def _flag(s, field, default=1):
	v = s.get(field)
	return default if v is None else cint(v)


@frappe.whitelist()
def get_client_config():
	return get_client_config_for(frappe.session.user)


# ----------------------------------------------------------------- heartbeat
@frappe.whitelist(methods=["POST"])
def heartbeat(tab_id=None, route=None, title=None, state=None, doctype=None, docname=None,
              dirty=0, idle_for=0):
	user = frappe.session.user
	s = settings()
	if not cint(s.enable_active_users) or not is_desk_user(user):
		return {"enabled": 0}

	sid = frappe.session.sid
	sh = sid_hash(sid)
	tab = re.sub(r"[^A-Za-z0-9_-]", "", str(tab_id or ""))[:24] or "tab"
	field = f"{sh}:{tab}"
	now = time.time()
	c = rcache()
	prev = c.hget(PRESENCE_KEY, field) or {}

	try:
		route_list = json.loads(route) if route else []
		if not isinstance(route_list, list):
			route_list = []
	except Exception:
		route_list = []
	route_list = [_clean(r, 140) for r in route_list[:4]]

	ua = _request_ua()
	entry = {
		"sid": sid,
		"sh": sh,
		"tab": tab,
		"user": user,
		"route": route_list,
		"title": _clean(title),
		"doctype": _clean(doctype),
		"docname": _clean(docname),
		"dirty": cint(dirty),
		"state": state if state in STATE_RANK else "active",
		"last_seen": now,
		"last_input": now - max(0, cint(idle_for)),
		"first_seen": prev.get("first_seen") or now,
		"login_at": prev.get("login_at") or c.get_value(f"au_access_login_at:{sh}") or now,
		"ip": getattr(frappe.local, "request_ip", None) or "",
		"ua": ua,
	}
	c.hset(PRESENCE_KEY, field, entry)

	if not prev:
		c.delete_value(SUMMARY_KEY)  # a new tab -> refresh counts straight away
	if cint(s.keep_session_log):
		_touch_log(user, sh, entry)

	data = collect()
	visible = visible_users(data["users"], s, user)
	return {
		"enabled": 1,
		"count": len(visible),
		"active": sum(1 for u in visible if u["state"] == "active"),
		"show_icon": int(can_view(user, s) and icon_mode_visible(s)),
		"version": cfg_version(),
		"messages": _pop_messages(user),
		"faces": [{"user": u["user"], "full_name": u["full_name"], "image": u["image"]} for u in visible if u["user"] != user][:3]
		if (s.get("icon_style") == "Avatar Stack" and can_view(user, s)) else None,
	}


@frappe.whitelist(methods=["POST"])
def leave(tab_id=None, csrf_token=None):
	"""Called with navigator.sendBeacon when a tab is closed."""
	if frappe.session.user == "Guest":
		return
	sh = sid_hash(frappe.session.sid)
	tab = re.sub(r"[^A-Za-z0-9_-]", "", str(tab_id or ""))[:24]
	if tab:
		rcache().hdel(PRESENCE_KEY, f"{sh}:{tab}")
		rcache().delete_value(SUMMARY_KEY)
	return "ok"


def _touch_log(user, sh, entry):
	"""Keep the session log's last_seen fresh (throttled to once per 5 minutes)."""
	c = rcache()
	key = f"au_access_touch:{sh}"
	if c.get_value(key):
		return
	c.set_value(key, 1, expires_in_sec=300)
	try:
		now = now_datetime()
		name = frappe.db.get_value(LOG, {"session_key": sh}, "name")
		if name:
			frappe.db.sql(
				"update `tabActive User Session` set last_seen=%s where name=%s and status='Active'",
				(now, name),
			)
		else:
			create_log(user, sh, ip=entry.get("ip"), ua=entry.get("ua"),
			           remarks=_("Session was already open when tracking started"))
	except Exception:
		frappe.log_error(title="Active Users: session log")


def create_log(user, sh, ip=None, ua=None, remarks=None):
	ua_info = parse_ua(ua if ua is not None else _request_ua())
	now = now_datetime()
	doc = frappe.get_doc({
		"doctype": LOG,
		"user": user,
		"full_name": get_fullname(user),
		"status": "Active",
		"login_time": now,
		"last_seen": now,
		"ip_address": ip if ip is not None else (getattr(frappe.local, "request_ip", None) or ""),
		"device": ua_info["device"],
		"browser": ua_info["browser"],
		"os": ua_info["os"],
		"session_key": sh,
		"remarks": remarks,
	})
	doc.flags.ignore_permissions = True
	doc.insert(ignore_permissions=True)
	return doc


def close_log(sh, status="Logged Out", remarks=None):
	name = frappe.db.get_value(LOG, {"session_key": sh, "status": "Active"}, ["name", "login_time"], as_dict=True)
	if not name:
		return
	now = now_datetime()
	minutes = round((now - get_datetime(name.login_time)).total_seconds() / 60.0, 1) if name.login_time else 0
	values = {"status": status, "logout_time": now, "last_seen": now, "duration_minutes": minutes}
	if remarks:
		values["remarks"] = remarks
	frappe.db.set_value(LOG, name.name, values, update_modified=False)


# ----------------------------------------------------------------- collection
def _alive_sids(sids):
	"""Return the subset of sids that still have a login session, or None if unknown."""
	if not sids:
		return set()
	stored = {stored_sid(s): s for s in sids}
	try:
		rows = frappe.db.sql("select sid from `tabSessions` where sid in %(sids)s", {"sids": tuple(stored)})
		return {stored[r[0]] for r in rows if r[0] in stored}
	except Exception:
		return None


def collect(force=False):
	"""Aggregate all live tabs into one row per user. Cached for 5 seconds."""
	c = rcache()
	if not force:
		cached = c.get_value(SUMMARY_KEY)
		if cached:
			return cached

	s = settings()
	off = offline_seconds(s)
	now = time.time()
	raw = c.hgetall(PRESENCE_KEY) or {}

	stale, entries = [], []
	for k, v in raw.items():
		k = frappe.safe_decode(k) if isinstance(k, bytes) else k
		if not isinstance(v, dict) or now - float(v.get("last_seen") or 0) > off:
			stale.append(k)
		else:
			entries.append((k, v))

	alive = _alive_sids([v.get("sid") for _, v in entries if v.get("sid")])
	if alive is not None:
		keep = []
		for k, v in entries:
			if v.get("sid") in alive:
				keep.append((k, v))
			else:
				stale.append(k)  # session logged out / expired -> never show
		entries = keep

	for k in stale:
		try:
			c.hdel(PRESENCE_KEY, k)
		except Exception:
			pass

	users = {}
	for _k, v in entries:
		u = users.get(v["user"])
		if not u:
			u = users[v["user"]] = {
				"user": v["user"], "tabs": 0, "sessions": {}, "state": "away",
				"login_at": v.get("login_at") or now, "last_input": 0, "last_seen": 0,
				"current": None,
			}
		u["tabs"] += 1
		u["login_at"] = min(u["login_at"], v.get("login_at") or now)
		u["last_input"] = max(u["last_input"], v.get("last_input") or 0)
		u["last_seen"] = max(u["last_seen"], v.get("last_seen") or 0)
		if STATE_RANK.get(v.get("state"), 0) > STATE_RANK.get(u["state"], 0):
			u["state"] = v.get("state")

		cur = u["current"]
		if (not cur or STATE_RANK.get(v.get("state"), 0) > STATE_RANK.get(cur.get("state"), 0)
				or (v.get("state") == cur.get("state") and (v.get("last_input") or 0) > (cur.get("last_input") or 0))):
			u["current"] = v

		sess = u["sessions"].get(v["sh"])
		if not sess:
			info = parse_ua(v.get("ua"))
			u["sessions"][v["sh"]] = {
				"id": v["sh"], "ip": v.get("ip"), "login_at": v.get("login_at"), "tabs": 1,
				"device": info["device"], "browser": info["browser"], "os": info["os"],
			}
		else:
			sess["tabs"] += 1

	out = []
	for u in users.values():
		cur = u.pop("current") or {}
		u["sessions"] = list(u["sessions"].values())
		u["full_name"] = get_fullname(u["user"])
		u["image"] = frappe.get_cached_value("User", u["user"], "user_image") or ""
		u["page"] = _page_label(cur)
		u["route"] = cur.get("route") or []
		u["editing"] = int(bool(cur.get("dirty")) and (cur.get("route") or [""])[0] == "Form")
		out.append(u)

	out.sort(key=lambda x: (-STATE_RANK.get(x["state"], 0), (x["full_name"] or "").lower()))
	data = {"users": out, "generated": now}
	c.set_value(SUMMARY_KEY, data, expires_in_sec=5)
	_update_peak(len(out))
	return data


def _page_label(cur):
	if not cur:
		return ""
	route = cur.get("route") or []
	view = route[0] if route else ""
	dt, dn = cur.get("doctype"), cur.get("docname")
	if view == "Form" and dt:
		return f"{dt} · {dn}" if dn and not str(dn).startswith("new-") else _("New {0}").format(dt)
	if view in ("List", "Report", "Kanban", "Calendar", "Gantt", "Tree", "Image", "Dashboard") and dt:
		return f"{dt} ({_(view)})"
	if view == "query-report" and len(route) > 1:
		return _("Report · {0}").format(route[1])
	if view == "Workspaces" and len(route) > 1:
		return _("Workspace · {0}").format(route[1].replace("-", " ").title())
	return cur.get("title") or (" / ".join(route) if route else _("Home"))


def _update_peak(count):
	try:
		key = f"au_access_peak:{frappe.utils.nowdate()}"
		c = rcache()
		if count > cint(c.get_value(key)):
			c.set_value(key, count, expires_in_sec=60 * 60 * 48)
	except Exception:
		pass


def visible_users(users, s, viewer):
	hidden = _users(s.excluded_users)
	if cint(s.hide_administrator) and viewer != "Administrator":
		hidden.add("Administrator")
	if not cint(s.show_self):
		hidden.add(viewer)
	return [u for u in users if u["user"] not in hidden]


def shape(u, level, viewer, server_now):
	row = {
		"user": u["user"],
		"full_name": u["full_name"],
		"image": u["image"],
		"state": u["state"],
		"editing": u["editing"],
		"is_self": int(u["user"] == viewer),
	}
	if level in ("Standard", "Full"):
		row.update({
			"page": u["page"],
			"route": u["route"],
			"online_since": u["login_at"],
			"last_input": u["last_input"],
			"tabs": u["tabs"],
		})
	if level == "Full":
		row["sessions"] = u["sessions"]
	return row


def summary_counts(rows):
	return {
		"online": len(rows),
		"active": sum(1 for r in rows if r["state"] == "active"),
		"idle": sum(1 for r in rows if r["state"] == "idle"),
		"away": sum(1 for r in rows if r["state"] == "away"),
	}


@frappe.whitelist()
def get_active_users():
	s = settings()
	viewer = frappe.session.user
	if not can_view(viewer, s):
		frappe.throw(_("You are not permitted to view active users."), frappe.PermissionError)
	mgr = is_manager(viewer, s)
	level = "Full" if mgr else (s.detail_level or "Standard")
	now = time.time()
	rows = [shape(u, level, viewer, now) for u in visible_users(collect()["users"], s, viewer)]
	return {
		"users": rows,
		"summary": summary_counts(rows),
		"server_time": now,
		"level": level,
		"is_manager": int(mgr),
		"peak_today": cint(rcache().get_value(f"au_access_peak:{frappe.utils.nowdate()}")),
	}


@frappe.whitelist()
def get_dashboard():
	data = get_active_users()
	data["today"] = None
	if data["is_manager"] and cint(settings().keep_session_log):
		data["today"] = _today_stats()
	return data


def _today_stats():
	today = frappe.utils.nowdate()
	start = f"{today} 00:00:00"
	rows = frappe.get_all(
		LOG,
		filters={"login_time": (">=", start)},
		fields=["name", "user", "full_name", "status", "login_time", "logout_time", "last_seen",
		        "duration_minutes", "device", "browser", "os", "ip_address"],
		order_by="login_time desc",
		limit_page_length=500,
	)
	hourly = [0] * 24
	closed = []
	now = now_datetime()
	for r in rows:
		hourly[get_datetime(r.login_time).hour] += 1
		if r.status == "Active":
			r.duration_minutes = round((now - get_datetime(r.login_time)).total_seconds() / 60.0, 1)
		else:
			closed.append(r.duration_minutes or 0)
	return {
		"logins": len(rows),
		"unique_users": len({r.user for r in rows}),
		"avg_minutes": round(sum(closed) / len(closed), 1) if closed else 0,
		"hourly": hourly,
		"sessions": rows[:100],
	}


# ----------------------------------------------------------------- actions
def _require_manager(flag, label):
	s = settings()
	if not is_manager(frappe.session.user, s) or not cint(s.get(flag)):
		frappe.throw(_("You are not permitted to {0}.").format(label), frappe.PermissionError)
	return s


@frappe.whitelist(methods=["POST"])
def send_message(user, message):
	_require_manager("allow_messaging", _("send messages"))
	message = _clean(message, 1000)
	if not message:
		frappe.throw(_("Please type a message."))
	msg = {
		"id": uuid.uuid4().hex[:12],
		"from": frappe.session.user,
		"from_name": get_fullname(frappe.session.user),
		"message": message,
		"at": time.time(),
	}
	c = rcache()
	pending = [m for m in (c.hget(MESSAGES_KEY, user) or []) if time.time() - m.get("at", 0) < 86400]
	pending.append(msg)
	c.hset(MESSAGES_KEY, user, pending[-20:])
	frappe.publish_realtime("au_access_message", msg, user=user)
	return msg["id"]


def _pop_messages(user):
	c = rcache()
	pending = c.hget(MESSAGES_KEY, user)
	if pending:
		c.hdel(MESSAGES_KEY, user)
		return pending
	return []


@frappe.whitelist(methods=["POST"])
def force_logout(user, session_id=None):
	_require_manager("allow_force_logout", _("force logout users"))
	actor = frappe.session.user
	if user == "Administrator" and actor != "Administrator":
		frappe.throw(_("Only Administrator can log out Administrator."))
	my_sh = sid_hash(frappe.session.sid)
	if user == actor and (not session_id or session_id == my_sh):
		frappe.throw(_("You cannot force logout your own current session."))

	from frappe.sessions import delete_session

	c = rcache()
	raw = c.hgetall(PRESENCE_KEY) or {}
	targets = {}
	for k, v in raw.items():
		k = frappe.safe_decode(k) if isinstance(k, bytes) else k
		if isinstance(v, dict) and v.get("user") == user and v.get("sid"):
			if session_id and v.get("sh") != session_id:
				continue
			if v.get("sh") == my_sh:
				continue
			targets.setdefault(v["sid"], []).append(k)

	reason = _("Logged out by {0}").format(get_fullname(actor))
	for sid, keys in targets.items():
		try:
			delete_session(sid, user=user, reason=reason)
		except TypeError:
			delete_session(sid, reason=reason)
		for k in keys:
			c.hdel(PRESENCE_KEY, k)
		close_log(sid_hash(sid), status="Forced Logout", remarks=reason)

	if not session_id:
		# also end sessions that have no open tab right now
		try:
			from frappe.sessions import clear_sessions
			clear_sessions(user=user, keep_current=(user == actor), force=True)
		except Exception:
			pass
		for row in frappe.get_all(LOG, {"user": user, "status": "Active"}, ["session_key"]):
			if row.session_key != my_sh:
				close_log(row.session_key, status="Forced Logout", remarks=reason)

	c.delete_value(SUMMARY_KEY)
	frappe.publish_realtime("au_access_force_logout", {"by": get_fullname(actor)}, user=user)
	return {"sessions": len(targets)}


# ----------------------------------------------------------------- settings helpers
@frappe.whitelist()
def get_live_stats():
	frappe.only_for("System Manager")
	s = settings()
	data = collect(force=True)
	rows = data["users"]
	return {
		"summary": summary_counts(rows),
		"peak_today": cint(rcache().get_value(f"au_access_peak:{frappe.utils.nowdate()}")),
		"users": [{"user": u["user"], "full_name": u["full_name"], "image": u["image"], "state": u["state"]}
		          for u in rows[:12]],
		"logins_today": frappe.db.count(LOG, {"login_time": (">=", f"{frappe.utils.nowdate()} 00:00:00")})
		if cint(s.keep_session_log) else None,
	}


@frappe.whitelist(methods=["POST"])
def clear_presence():
	frappe.only_for("System Manager")
	c = rcache()
	c.delete_value(PRESENCE_KEY)
	c.delete_value(SUMMARY_KEY)
	return "ok"
