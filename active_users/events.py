"""Login / logout hooks. Everything is wrapped so a problem here can never block a login."""

import time

import frappe
from frappe.utils import cint, get_fullname

from active_users.api import (
	PRESENCE_KEY,
	SUMMARY_KEY,
	close_log,
	create_log,
	is_desk_user,
	is_manager,
	rcache,
	settings,
	sid_hash,
)


def _current_sid():
	sid = getattr(getattr(frappe.local, "session", None) or {}, "sid", None)
	if not sid:
		obj = getattr(frappe.local, "session_obj", None)
		sid = getattr(obj, "sid", None) if obj else None
	return sid or frappe.session.get("sid")


def on_session_creation(login_manager=None):
	try:
		s = settings()
		if not cint(s.enable_active_users):
			return
		user = getattr(login_manager, "user", None) or frappe.session.user
		if not is_desk_user(user):
			return
		sid = _current_sid()
		if not sid or sid == "Guest":
			return
		sh = sid_hash(sid)
		rcache().set_value(f"au_access_login_at:{sh}", time.time(), expires_in_sec=86400 * 14)
		if cint(s.keep_session_log) and not frappe.db.exists("Active User Session", {"session_key": sh}):
			create_log(user, sh)
		_notify("login", user, s)
	except Exception:
		frappe.log_error(title="Active Users: login hook")


def on_logout(login_manager=None):
	try:
		user = frappe.session.user
		target = getattr(login_manager, "user", None) or user
		if target != user or user == "Guest":
			return  # logging out someone else -> handled by session verification
		sid = _current_sid()
		if not sid:
			return
		sh = sid_hash(sid)
		c = rcache()
		raw = c.hgetall(PRESENCE_KEY) or {}
		for k in list(raw.keys()):
			key = frappe.safe_decode(k) if isinstance(k, bytes) else k
			if key.startswith(sh + ":"):
				c.hdel(PRESENCE_KEY, key)
		c.delete_value(SUMMARY_KEY)
		c.delete_value(f"au_access_login_at:{sh}")
		close_log(sh, status="Logged Out")
		_notify("logout", user, settings())
	except Exception:
		frappe.log_error(title="Active Users: logout hook")


def _notify(event, user, s):
	"""Toast for managers (only when enabled)."""
	if not cint(s.notify_login_logout) or not cint(s.enable_active_users):
		return
	if user == "Administrator" and cint(s.hide_administrator):
		return
	try:
		roles = [r.role for r in (s.manager_roles or []) if r.role] or ["System Manager"]
		managers = set(
			frappe.get_all(
				"Has Role",
				filters={"role": ("in", roles), "parenttype": "User"},
				pluck="parent",
				limit_page_length=200,
			)
		)
		managers.add("Administrator")
		managers.discard(user)
		payload = {"event": event, "user": user, "full_name": get_fullname(user)}
		for m in managers:
			if is_manager(m, s):
				frappe.publish_realtime("au_access_presence_event", payload, user=m, after_commit=True)
	except Exception:
		pass
