import frappe
from frappe import _
from frappe.model.document import Document

from active_users.themes import THEME_MAP, get_template


class LoginPageTheme(Document):
	def validate(self):
		if self.base_template not in THEME_MAP:
			frappe.throw(_("Unknown design template {0}").format(self.base_template))
		t = get_template(self.base_template)
		self.primary_color = self.primary_color or t["primary"]
		self.accent_color = self.accent_color or t["accent"]
		self.background_color = self.background_color or t["background"]
		if self.custom_css and "</style" in self.custom_css.lower():
			frappe.throw(_("Custom CSS must not contain a closing style tag."))
		if not self.enabled and self.name and self.name == frappe.db.get_single_value(
			"Active Users Settings", "active_theme"
		):
			frappe.throw(_("This is the Active Theme on the login page. Choose another Active Theme first."))

	def on_trash(self):
		if self.is_builtin and not frappe.flags.in_uninstall:
			frappe.throw(_("Built-in themes cannot be deleted. Untick 'Enabled' to hide it instead."))
		if self.name == frappe.db.get_single_value("Active Users Settings", "active_theme"):
			frappe.throw(_("This is the Active Theme. Choose another Active Theme first."))

	@frappe.whitelist()
	def reset_to_defaults(self):
		frappe.only_for("System Manager")
		t = get_template(self.base_template)
		self.primary_color = t["primary"]
		self.accent_color = t["accent"]
		self.background_color = t["background"]
		self.background_image = None
		self.custom_css = None
		self.save()
		return True
