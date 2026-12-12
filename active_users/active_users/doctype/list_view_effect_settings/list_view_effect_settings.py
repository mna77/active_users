import frappe
from frappe import _
from frappe.model.document import Document
from frappe.utils import cint, flt, get_datetime

from active_users.effects import parse_colors


class ListViewEffectSettings(Document):
	def validate(self):
		self.particle_count = max(1, min(150, cint(self.particle_count) or 25))
		self.min_size = max(1, min(80, cint(self.min_size) or 5))
		self.max_size = max(self.min_size, min(120, cint(self.max_size) or 15))
		self.glow_size = max(0, min(60, cint(self.glow_size)))
		self.sway_distance = max(0, min(200, cint(self.sway_distance)))
		self.auto_stop_after = max(0, cint(self.auto_stop_after))
		if self.max_opacity is not None:
			self.max_opacity = max(5, min(100, flt(self.max_opacity)))

		if self.color_palette == "Custom":
			colors = parse_colors(self.custom_colors)
			if not colors:
				frappe.throw(_("Please enter at least one hex colour (e.g. #FFD700) for the Custom palette."))
			self.custom_colors = ", ".join(colors)

		if self.active_from and self.active_until and get_datetime(self.active_from) >= get_datetime(self.active_until):
			frappe.throw(_("'Stop Showing After' must be later than 'Start Showing From'."))

		if self.apply_to != "All DocTypes" and not any(d.document_type for d in self.doctypes or []):
			frappe.msgprint(
				_("No DocTypes selected – with '{0}' the effect will show {1}.").format(
					_(self.apply_to),
					_("nowhere") if self.apply_to == "Selected DocTypes Only" else _("on every list"),
				),
				indicator="orange",
			)

		if not (cint(self.show_on_list) or cint(self.show_on_report) or cint(self.show_on_kanban)):
			self.show_on_list = 1

		self.wind = max(-300, min(300, cint(self.wind)))
		self.burst_size = max(4, min(80, cint(self.burst_size) or 18))
		if (self.effect_type == "Emoji Rain" or self.shape == "Emoji") and not (self.emoji_list or "").split():
			self.emoji_list = "🎉 ⭐ ✨ 🎊"
		if self.shape == "Image" and not self.particle_image:
			frappe.throw(_("Please attach a Particle Image for the Image shape."))
		if self.daily_from and self.daily_to and str(self.daily_from) == str(self.daily_to):
			frappe.throw(_("'Daily From' and 'Daily Until' cannot be the same time."))
		seen = set()
		for r in self.rules or []:
			if r.document_type in seen:
				frappe.throw(_("Row {0} of DocType Rules: {1} is listed twice.").format(r.idx, r.document_type))
			seen.add(r.document_type)

		if cint(self.particle_count) > 80 and self.effect_type in ("Fireflies", "Confetti"):
			frappe.msgprint(_("Tip: more than 80 particles can feel heavy on older computers."), indicator="blue", alert=True)

	def on_update(self):
		from active_users.effects import bump_version

		from active_users.api import clear_boot

		bump_version()
		clear_boot()
		frappe.publish_realtime("au_effects_changed", {}, after_commit=True)
