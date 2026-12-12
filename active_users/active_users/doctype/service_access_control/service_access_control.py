import frappe
from frappe import _
from frappe.model.document import Document
from frappe.utils import cint


class ServiceAccessControl(Document):
	def validate(self):
		if frappe.session.user != "Administrator" and not (frappe.flags.in_install or frappe.flags.in_migrate or frappe.flags.in_patch):
			frappe.throw(_("Only Administrator can change Service Access Control."), frappe.PermissionError)
		if cint(self.warning_days) < 0:
			self.warning_days = 0
		seen = set()
		rows = []
		for r in self.allowed_users:
			if r.user and r.user not in seen and r.user != "Administrator":
				seen.add(r.user)
				rows.append(r)
		self.allowed_users = rows
		link = (self.payment_link or "").strip()
		if link and not link.startswith(("https://", "http://")):
			frappe.throw(_("Pay Online Link must start with https://"))
		if self.suspension_mode not in ("Block Access", "Read Only"):
			self.suspension_mode = "Block Access"

	def on_update(self):
		from active_users.api import clear_boot

		frappe.local.au_svc_state = None
		clear_boot()

	def onload(self):
		self.set_onload("server_lock", cint((frappe.local.conf or {}).get("service_suspended")))
