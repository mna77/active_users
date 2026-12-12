"""List View Effects – decorative particles (rising stars, snow, confetti…) on list views of any DocType.

Generalises the original "Sales Order" client script to every DocType with full settings in
"List View Effect Settings".
"""

import re
import uuid

import frappe
from frappe import _
from frappe.utils import cint, flt, get_datetime

SETTINGS = "List View Effect Settings"
VERSION_KEY = "au_effects_version"
HEX_RE = re.compile(r"^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$")


def _clamp(v, lo, hi, default):
	v = cint(v) if v not in (None, "") else default
	return max(lo, min(hi, v))


def parse_colors(text):
	parts = [p.strip() for p in re.split(r"[,\s;]+", text or "") if p.strip()]
	return [p for p in parts if HEX_RE.match(p)][:16]


def _ts(value):
	return get_datetime(value).timestamp() if value else None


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


def audience_allows(s, user):
	if user == "Administrator":
		return True
	aud = s.audience or "All Desk Users"
	if aud == "All Desk Users":
		return True
	roles = set(frappe.get_roles(user))
	by_role = bool({r.role for r in s.roles or [] if r.role} & roles)
	by_user = user in {u.user for u in s.users or [] if u.user}
	return {
		"Selected Roles": by_role,
		"Selected Users": by_user,
		"Selected Roles or Users": by_role or by_user,
	}.get(aud, False)


def get_client_config_for(user):
	try:
		s = frappe.get_cached_doc(SETTINGS)
	except Exception:
		return {"enabled": 0}
	from active_users.api import is_desk_user

	if not cint(s.enable_effects) or not is_desk_user(user) or not audience_allows(s, user):
		return {"enabled": 0, "version": _version()}

	views = [v for v, f in (("List", "show_on_list"), ("Report", "show_on_report"), ("Kanban", "show_on_kanban")) if cint(s.get(f))]
	min_size = _clamp(s.min_size, 1, 80, 5)
	max_size = max(min_size, _clamp(s.max_size, 1, 120, 15))

	def flag(field, default=1):
		v = s.get(field)
		return default if v is None else cint(v)

	return {
		"enabled": 1,
		"version": _version(),
		"effect": s.effect_type or "Rising Stars",
		"apply_to": s.apply_to or "All DocTypes",
		"doctypes": [d.document_type for d in s.doctypes or [] if d.document_type],
		"views": views or ["List"],
		"area": s.area or "Full Screen",
		"count": _clamp(s.particle_count, 1, 150, 25),
		"min_size": min_size,
		"max_size": max_size,
		"shape": s.shape or "Circle",
		"palette": s.color_palette or "Festive (Original)",
		"custom_colors": parse_colors(s.custom_colors),
		"glow": flag("glow"),
		"glow_size": _clamp(s.glow_size, 0, 60, 8),
		"max_opacity": max(0.05, min(1.0, flt(s.max_opacity if s.max_opacity is not None else 100) / 100.0)),
		"speed": s.speed or "Normal",
		"sway": _clamp(s.sway_distance, 0, 200, 10),
		"blink": flag("blink"),
		"travel": s.travel or "Full Height",
		"below_dialogs": flag("stay_below_dialogs"),
		"auto_stop": _clamp(s.auto_stop_after, 0, 86400, 0),
		"fade_out": flag("fade_out"),
		"once": flag("show_once_per_session", 0),
		"pause_hidden": flag("pause_when_hidden"),
		"mobile_off": flag("disable_on_mobile"),
		"reduced_motion": flag("respect_reduced_motion"),
		"user_toggle": flag("allow_user_toggle"),
		"from_ts": _ts(s.active_from),
		"until_ts": _ts(s.active_until),
		# 2.0
		"emoji": [e for e in (s.get("emoji_list") or "").split() if e][:24],
		"image": _image(s.get("particle_image")),
		"workspace": flag("show_on_workspace", 0),
		"toggle_pos": s.get("toggle_position") or "Bottom Right",
		"low_power": flag("low_power_mode"),
		"blend": (s.get("blend_mode") or "Normal").lower(),
		"depth": flag("random_sizes"),
		"direction": s.get("direction") or "Effect Default",
		"wind": max(-300, min(300, cint(s.get("wind")))),
		"rotate": flag("rotate", 0),
		"spin": s.get("spin_speed") or "Normal",
		"click_burst": flag("click_burst", 0),
		"burst_size": _clamp(s.get("burst_size"), 4, 80, 18),
		"trail": flag("cursor_trail", 0),
		"trail_density": s.get("trail_density") or "Light",
		"celebrate": {
			"on": flag("celebrate_enabled", 0),
			"when": s.get("celebrate_on") or "Submit",
			"style": s.get("celebrate_style") or "Confetti Burst",
			"doctypes": [d.document_type for d in s.get("celebrate_doctypes") or [] if d.document_type],
			"message": (s.get("celebrate_message") or "").strip()[:140],
		},
		"days": [i for i, d in enumerate(DAYS) if cint(s.get("on_" + d))],
		"daily_from": _hm(s.get("daily_from")),
		"daily_to": _hm(s.get("daily_to")),
		"rules": {
			r.document_type: {
				"effect": None if (r.get("effect") or "Default") == "Default" else r.effect,
				"palette": None if (r.get("color_palette") or "Default") == "Default" else r.color_palette,
				"off": cint(r.get("disabled")),
			}
			for r in s.get("rules") or []
			if r.document_type
		},
	}


DAYS = ("sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday")  # same order as JavaScript getDay()


def _hm(value):
	"""'HH:MM[:SS]' -> minutes after midnight, or None."""
	if not value:
		return None
	try:
		h, m = str(value).split(":")[:2]
		return int(h) * 60 + int(m)
	except Exception:
		return None


def _image(value):
	value = (value or "").strip()
	return value if value.startswith(("/", "https://")) else ""


@frappe.whitelist()
def get_client_config():
	return get_client_config_for(frappe.session.user)
