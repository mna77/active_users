import frappe
from frappe import _
from frappe.model.document import Document
from frappe.utils import cint, getdate


class ActiveUsersSettings(Document):
	def validate(self):
		self.validate_active_users()
		self.validate_login_page()

	# ------------------------------------------------------------ Active Users
	def validate_active_users(self):
		def clamp(field, lo, hi, default):
			v = cint(self.get(field)) or default
			nv = max(lo, min(hi, v))
			self.set(field, nv)
			return nv

		hb = clamp("heartbeat_interval", 10, 300, 30)
		clamp("idle_after_minutes", 1, 240, 5)
		clamp("panel_refresh_seconds", 5, 300, 15)
		self.pause_after_minutes = max(0, cint(self.pause_after_minutes))
		self.log_retention_days = max(0, cint(self.log_retention_days))

		min_off = int(hb * 2.5) + 15
		if cint(self.offline_after_seconds) < min_off:
			self.offline_after_seconds = min_off
			frappe.msgprint(
				_("'Remove From List After' was raised to {0} seconds so users don't flicker off the list "
				  "between heartbeats.").format(min_off),
				indicator="blue", alert=True,
			)

		if self.pause_after_minutes and self.pause_after_minutes * 60 <= cint(self.idle_after_minutes) * 60:
			self.pause_after_minutes = cint(self.idle_after_minutes) + 1

		if self.navbar_icon_mode == "Hide Until" and not self.hide_until:
			frappe.throw(_("Please set 'Show Icon Again On' when the icon mode is Hide Until."))

		vis = self.visibility or "All Desk Users"
		if vis in ("Selected Roles", "Selected Roles or Users", "Selected Users"):
			has_roles = any(r.role for r in self.allowed_roles or [])
			has_users = any(u.user for u in self.allowed_users or [])
			missing = (
				(vis == "Selected Roles" and not has_roles)
				or (vis == "Selected Users" and not has_users)
				or (vis == "Selected Roles or Users" and not (has_roles or has_users))
			)
			if missing:
				frappe.msgprint(
					_("No roles/users are selected under 'Who Can See the Icon', so only Manager Roles will see it."),
					indicator="orange", title=_("Heads up"),
				)

		if not self.manager_roles:
			self.append("manager_roles", {"role": "System Manager"})

	# ------------------------------------------------------------ Login Page
	def validate_login_page(self):
		if not self.active_theme:
			first = frappe.db.get_value("Login Page Theme", {"enabled": 1}, "name", order_by="creation asc")
			self.active_theme = first

		if self.theme_mode == "Day & Night" and not (self.day_theme and self.night_theme):
			frappe.throw(_("Please choose both a Day Theme and a Night Theme."))

		if self.theme_mode in ("Daily Rotation", "Random on Every Visit"):
			pool = frappe.db.count("Login Page Theme", {"enabled": 1, "include_in_rotation": 1})
			if pool < 2:
				frappe.msgprint(
					_("Fewer than two themes are marked 'Include in Rotation'. The Active Theme will be used."),
					indicator="orange",
				)

		for row in self.theme_schedule or []:
			if row.from_date and row.to_date and getdate(row.from_date) > getdate(row.to_date) and not cint(row.repeat_yearly):
				frappe.throw(_("Row {0} of Occasion Schedule: From date is after To date.").format(row.idx))

		for field in ("custom_css",):
			if self.get(field) and "</style" in self.get(field).lower():
				frappe.throw(_("Custom CSS must not contain a closing style tag."))

	def on_update(self):
		from active_users.api import bump_version

		bump_version()
		frappe.publish_realtime("au_access_config_changed", {}, after_commit=True)
