import frappe
from frappe import _
from frappe.model.document import Document
from frappe.utils import cint, flt


class DeskCalculatorSettings(Document):
	def validate(self):
		self.window_width = max(240, min(420, cint(self.window_width) or 290))
		self.decimal_places = max(0, min(9, cint(self.decimal_places)))
		self.history_size = max(1, min(200, cint(self.history_size) or 20))
		if cint(self.tax_keys) and not (0 < flt(self.tax_rate) < 100):
			frappe.throw(_("Tax Rate must be between 0 and 100."))
		self.button_label = (self.button_label or "").strip() or "Calculator"
		if self.button_placement == "Inside a Menu Group" and not (self.button_group or "").strip():
			self.button_group = "Tools"

		if self.apply_to != "All DocTypes" and not any(d.document_type for d in self.doctypes or []):
			frappe.msgprint(
				_("No DocTypes selected – with '{0}' the calculator button will show {1}.").format(
					_(self.apply_to),
					_("nowhere") if self.apply_to == "Selected DocTypes Only" else _("on every DocType"),
				),
				indicator="orange",
			)

		where = [self.show_on_form, self.show_on_list, self.show_on_report, self.show_navbar_icon, self.floating_launcher]
		if cint(self.enable_calculator) and not any(cint(x) for x in where) and self.keyboard_shortcut == "None":
			frappe.throw(_("Choose at least one place for the calculator (button, navbar icon, floating button) or a keyboard shortcut."))

	def on_update(self):
		from active_users.calculator import bump_version

		from active_users.api import clear_boot

		bump_version()
		clear_boot()
		frappe.publish_realtime("au_calc_changed", {}, after_commit=True)
