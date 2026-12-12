import frappe
from frappe.utils import add_days, add_to_date, cint, get_datetime, now_datetime

from active_users.api import LOG, key_from_stored, settings


def mark_expired_sessions():
	"""Close log rows whose login session no longer exists (browser closed + session expired)."""
	try:
		rows = frappe.get_all(LOG, {"status": "Active"}, ["name", "user", "session_key", "login_time", "last_seen"])
		if not rows:
			return
		users = list({r.user for r in rows})
		alive = set()
		try:
			for (sid,) in frappe.db.sql("select sid from `tabSessions` where user in %(u)s", {"u": tuple(users)}):
				alive.add(key_from_stored(sid))
		except Exception:
			return  # cannot verify -> do nothing
		cutoff = add_to_date(now_datetime(), minutes=-30)
		for r in rows:
			if r.session_key in alive:
				continue
			last = get_datetime(r.last_seen or r.login_time)
			if last > cutoff:
				continue
			minutes = round((last - get_datetime(r.login_time)).total_seconds() / 60.0, 1)
			frappe.db.set_value(
				LOG, r.name,
				{"status": "Expired", "logout_time": last, "duration_minutes": max(minutes, 0)},
				update_modified=False,
			)
		frappe.db.commit()
	except Exception:
		frappe.log_error(title="Active Users: mark expired sessions")


def purge_old_logs():
	days = cint(settings().log_retention_days)
	if days <= 0:
		return
	frappe.db.delete(LOG, {"login_time": ("<", add_days(now_datetime(), -days))})
	frappe.db.commit()
