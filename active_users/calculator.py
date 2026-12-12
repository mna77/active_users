"""Calculator for every DocType – server side (settings -> client config)."""

import uuid

import frappe
from frappe.utils import cint, flt

SETTINGS = "Desk Calculator Settings"
VERSION_KEY = "au_calc_version"
THEMES = ["Neutral (v16)", "Luxe Dark (Original)", "Clean Light", "Frosted Glass", "Midnight Blue", "Emerald", "Sunset", "Graphite"]


def _version():
	from active_users.api import rcache

	v = rcache().get_value(VERSION_KEY)
	if not v:
		v = uuid.uuid4().hex[:10]
		rcache().set_value(VERSION_KEY, v)
	return v


def bump_version():
	from active_users.api import rcache

	rcache().set_value(VERSION_KEY, uuid.uuid4().hex[:10])


def _flag(s, field, default=1):
	v = s.get(field)
	return default if v is None else cint(v)


def get_client_config_for(user):
	from active_users.api import is_desk_user
	from active_users.effects import audience_allows

	try:
		s = frappe.get_cached_doc(SETTINGS)
	except Exception:
		return {"enabled": 0}
	if not _flag(s, "enable_calculator") or not is_desk_user(user) or not audience_allows(s, user):
		return {"enabled": 0, "version": _version()}

	theme = s.calc_theme if s.calc_theme in THEMES else THEMES[0]
	return {
		"enabled": 1,
		"version": _version(),
		"shortcut": s.keyboard_shortcut or "Alt+Shift+C",
		"apply_to": s.apply_to or "All DocTypes",
		"doctypes": [d.document_type for d in s.doctypes or [] if d.document_type],
		"on_form": _flag(s, "show_on_form"),
		"on_list": _flag(s, "show_on_list", 0),
		"on_report": _flag(s, "show_on_report", 0),
		"navbar": _flag(s, "show_navbar_icon", 0),
		"fab": _flag(s, "floating_launcher", 0),
		"label": (s.button_label or "Calculator").strip()[:40],
		"group": (s.button_group or "Tools").strip()[:40] if s.button_placement == "Inside a Menu Group" else "",
		"button_icon": _flag(s, "button_icon"),
		"button_style": s.button_style or "Gradient",
		"color1": s.button_color_1 or "#ff2d75",
		"color2": s.button_color_2 or "#ff69b4",
		"theme": theme,
		"accent": s.accent_color or "",
		"accent2": s.accent_color_2 or "",
		"animated_border": _flag(s, "animated_border"),
		"width": max(240, min(420, cint(s.window_width) or 290)),
		"key_size": s.key_size or "Normal",
		"start": s.start_position or "Top Right",
		"remember_position": _flag(s, "remember_position"),
		"on_top": _flag(s, "always_on_top"),
		"decimals": max(0, min(9, cint(s.decimal_places) if s.decimal_places is not None else 2)),
		"grouping": _flag(s, "thousands_separator"),
		"percent": _flag(s, "percent_key"),
		"memory": _flag(s, "memory_keys"),
		"tax": _flag(s, "tax_keys"),
		"tax_label": (s.tax_label or "Tax").strip()[:12],
		"tax_rate": flt(s.tax_rate) if s.tax_rate is not None else 18,
		"insert": _flag(s, "insert_into_field"),
		"pick": _flag(s, "pick_from_field"),
		"copy": _flag(s, "copy_on_click"),
		"history": _flag(s, "history"),
		"history_size": max(1, min(200, cint(s.history_size) or 20)),
		"typing": _flag(s, "keyboard_typing"),
		"keep_open": _flag(s, "keep_open_across_pages"),
	}


@frappe.whitelist()
def get_client_config():
	return get_client_config_for(frappe.session.user)
