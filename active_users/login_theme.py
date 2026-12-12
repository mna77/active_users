"""Login page theming – picks the right theme for this visit and injects it server-side."""

import json
import random
import re

import frappe
from frappe import _
from frappe.utils import cint, get_datetime, get_time, getdate, now_datetime, nowdate

from active_users import __version__
from active_users.themes import DEFAULT_THEME_KEY, THEME_MAP, THEMES, get_template

SETTINGS = "Active Users Settings"
THEME_DT = "Login Page Theme"
LOGIN_PATHS = ("login", "login-preview")
from active_users.icons import DEFAULT_LOGO  # noqa: E402
COLOR_RE = re.compile(r"^(#[0-9a-fA-F]{3,8}|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%deg]+\))$")


# ----------------------------------------------------------------- website hook
def _path(context):
	p = context.get("path") or getattr(frappe.local, "path", None) or ""
	if not p:
		try:
			p = frappe.request.path
		except Exception:
			p = ""
	return (p or "").strip("/")


def update_website_context(context):
	try:
		path = _path(context)
		if path not in LOGIN_PATHS:
			return
		from active_users.diagnostics import assets_ready

		if not assets_ready():
			return  # never half-theme the login page when the CSS/JS files are not built
		preview = None
		if path == "login-preview" and frappe.session.user != "Guest":
			preview = frappe.form_dict.get("au_theme") or None
		cfg = build_config(preview=preview, force=(path == "login-preview"))
		if not cfg.get("enabled"):
			return
		context["body_class"] = ((context.get("body_class") or "") + " " + cfg["body_class"]).strip()
		# v15's www/login.html overrides the `head_include` block, so the theme goes into
		# `head_html` (rendered inside <head> by templates/includes/head.html on every page).
		context["head_html"] = (context.get("head_html") or "") + render_head(cfg)
		context["au_login"] = cfg
	except Exception:
		frappe.log_error(title="Active Users: login theme")


# ----------------------------------------------------------------- theme choice
def _theme(name):
	"""Load a theme by record name or by design template key."""
	if not name:
		return None
	if frappe.db.exists(THEME_DT, name):
		doc = frappe.get_cached_doc(THEME_DT, name)
		return doc
	alt = frappe.db.get_value(THEME_DT, {"base_template": name, "enabled": 1}, "name", order_by="is_builtin desc")
	return frappe.get_cached_doc(THEME_DT, alt) if alt else None


def _enabled(doc):
	return doc if doc and cint(doc.enabled) else None


def _in_range(row, today):
	f, t = getdate(row.from_date), getdate(row.to_date)
	if not cint(row.repeat_yearly):
		return f <= today <= t
	md, fmd, tmd = (today.month, today.day), (f.month, f.day), (t.month, t.day)
	return fmd <= md <= tmd if fmd <= tmd else (md >= fmd or md <= tmd)


def resolve_theme(s, preview=None):
	if preview:
		t = _theme(preview)
		if t:
			return t, "preview"

	today = getdate(nowdate())
	for row in s.theme_schedule or []:
		if row.theme and row.from_date and row.to_date and _in_range(row, today):
			t = _enabled(_theme(row.theme))
			if t:
				return t, "schedule"

	mode = s.theme_mode or "Fixed"
	if mode == "Day & Night":
		now_t = now_datetime().time()
		day_t = get_time(s.day_starts_at or "07:00:00")
		night_t = get_time(s.night_starts_at or "19:00:00")
		is_day = (day_t <= now_t < night_t) if day_t < night_t else not (night_t <= now_t < day_t)
		t = _enabled(_theme(s.day_theme if is_day else s.night_theme))
		if t:
			return t, "day" if is_day else "night"
	elif mode in ("Daily Rotation", "Random on Every Visit"):
		pool = frappe.get_all(THEME_DT, {"enabled": 1, "include_in_rotation": 1}, pluck="name", order_by="name asc")
		if len(pool) >= 2:
			pick = pool[today.toordinal() % len(pool)] if mode == "Daily Rotation" else random.choice(pool)
			t = _theme(pick)
			if t:
				return t, "rotation"

	t = _enabled(_theme(s.active_theme))
	if t:
		return t, "fixed"
	first = frappe.db.get_value(THEME_DT, {"enabled": 1}, "name", order_by="creation asc")
	if first:
		return _theme(first), "fallback"
	# themes not synced yet -> virtual default
	tpl = THEME_MAP[DEFAULT_THEME_KEY]
	return frappe._dict(
		name=tpl["name"], base_template=tpl["key"], primary_color=tpl["primary"],
		accent_color=tpl["accent"], background_color=tpl["background"], background_image=None, custom_css=None,
	), "virtual"


# ----------------------------------------------------------------- config
def _color(value, fallback):
	value = (value or "").strip()
	return value if value and COLOR_RE.match(value) else fallback


def _url(value):
	value = (value or "").strip()
	if not value:
		return ""
	if not (value.startswith("/") or value.startswith("https://") or value.startswith("http://")):
		return ""
	return value.replace('"', "%22").replace("'", "%27").replace("(", "%28").replace(")", "%29")


def _css(value):
	value = value or ""
	return re.sub(r"</\s*style", "", value, flags=re.I)


def build_config(preview=None, force=False):
	s = frappe.get_cached_doc(SETTINGS)
	if not (cint(s.enable_login_theme) or force):
		return {"enabled": 0}

	doc, source = resolve_theme(s, preview)
	tpl = get_template(doc.base_template)
	layout = tpl["layout"]

	primary = _color(s.primary_color, None) or _color(doc.primary_color, tpl["primary"])
	accent = _color(s.accent_color, None) or _color(doc.accent_color, tpl["accent"])
	background = _color(doc.background_color, tpl["background"])
	bg_image = _url(s.background_image) or _url(doc.background_image)

	position = (s.card_position or "Theme Default")
	position = "center" if position in ("Theme Default", "Center") else position.lower()
	if layout != "center":
		position = "center"

	notice = None
	if cint(s.notice_enabled) and (s.notice_text or "").strip():
		if not s.notice_until or now_datetime() <= get_datetime(s.notice_until):
			notice = {"text": frappe.utils.escape_html(s.notice_text.strip()),
			          "style": (s.notice_style or "Info").lower()}

	classes = ["au-lt", f"au-lt-{tpl['key']}", f"au-lt-layout-{layout}", f"au-lt-pos-{position}"]
	if layout.startswith("split"):
		classes.append("au-lt-split")
	if tpl["dark"]:
		classes.append("au-lt-dark")
	if cint(s.hide_website_navbar) or s.hide_website_navbar is None:
		classes.append("au-lt-hide-nav")
	if not cint(s.enable_animations) and s.enable_animations is not None:
		classes.append("au-lt-noanim")
	if bg_image:
		classes.append("au-lt-has-image")
	if preview or force:
		classes.append("au-lt-preview")

	features = [frappe.utils.escape_html(x.strip()) for x in (s.feature_points or "").splitlines() if x.strip()][:6]
	floating = int(bool(tpl.get("floating")) or bool(cint(s.get("floating_on_all_themes"))))
	floaters = floating_images(s) if floating else []
	if floating and tpl["key"] not in ("showcase", "bento", "islands", "polaroids", "banner", "photosplit"):
		classes.append("au-lt-float-extra")
	year = str(now_datetime().year)

	def flag(field, default=1):
		v = s.get(field)
		return default if v is None else cint(v)

	return {
		"enabled": 1,
		"theme": doc.name,
		"source": source,
		"key": tpl["key"],
		"layout": layout,
		"dark": tpl["dark"],
		"decor": tpl["decor"],
		"position": position,
		"primary": primary,
		"accent": accent,
		"background": background,
		"bg_image": bg_image,
		"brand_title": s.brand_title or site_brand(),
		"tagline": s.tagline or "",
		"welcome_heading": s.welcome_heading or _("Welcome back"),
		"welcome_subtext": s.welcome_subtext or "",
		"logo": _url(s.login_logo) or site_logo() or DEFAULT_LOGO,
		"features": features,
		"footer_text": (s.footer_text or "").replace("{year}", year),
		"show_greeting": flag("show_greeting"),
		"show_clock": flag("show_clock"),
		"caps_lock": flag("show_caps_lock_warning"),
		"password_toggle": flag("show_password_toggle"),
		"remember_email": flag("remember_last_email"),
		"connection": flag("show_connection_status"),
		"animations": flag("enable_animations"),
		"notice": notice,
		"floaters": floaters,
		"floating_motion": s.get("floating_motion") or "Gentle Float",
		"floating_parallax": flag("floating_parallax"),
		"body_class": " ".join(classes),
		"css_url": f"/assets/active_users/css/login_themes.css?v={__version__}",
		"custom_css": _css(doc.custom_css) + "\n" + _css(s.custom_css),
		"preview": int(bool(preview or force)),
	}


HIDDEN_NAMES = ("erpnext", "frappe")


def site_brand():
	"""Brand name when none is set: the site's name from Website / System Settings, never a framework name."""
	for dt, field in (("Website Settings", "app_name"), ("System Settings", "app_name")):
		try:
			v = (frappe.db.get_single_value(dt, field) or "").strip()
		except Exception:
			v = ""
		if v and not any(x in v.lower() for x in HIDDEN_NAMES):
			return v
	try:
		company = frappe.db.get_single_value("Global Defaults", "default_company")
	except Exception:
		company = None
	return company or ""


def site_logo():
	try:
		v = frappe.db.get_single_value("Website Settings", "app_logo") or ""
	except Exception:
		v = ""
	return _url(v) if v and not any(x in v.lower() for x in HIDDEN_NAMES) else ""


def floating_images(s):
	"""User images and/or built-in illustrations, limited to floating_count."""
	from active_users.illustrations import BUILTIN

	limit = max(1, min(10, cint(s.get("floating_count")) or 6))
	mine = []
	for row in s.get("floating_images") or []:
		src = _url(row.image)
		if src and cint(row.enabled if row.enabled is not None else 1):
			mine.append({"src": src, "caption": frappe.utils.escape_html(row.caption or "")})
	use_builtin = s.get("use_builtin_illustrations")
	use_builtin = 1 if use_builtin is None else cint(use_builtin)
	mix = s.get("floating_mix") or "My Images First"
	builtin = list(BUILTIN) if use_builtin else []
	if mine and mix == "My Images Only":
		out = mine
	elif mine and mix == "Mix Both":
		out = []
		for i in range(max(len(mine), len(builtin))):
			if i < len(mine):
				out.append(mine[i])
			if i < len(builtin):
				out.append(builtin[i])
	else:
		out = mine + builtin
	return out[:limit]


def render_head(cfg):
	style_vars = [
		f"--au-primary:{cfg['primary']}",
		f"--au-accent:{cfg['accent']}",
		f"--au-bg:{cfg['background']}",
	]
	if cfg.get("bg_image"):
		style_vars.append(f"--au-bg-image:url(\"{cfg['bg_image']}\")")
	public = {k: v for k, v in cfg.items() if k != "custom_css"}
	payload = json.dumps(public).replace("</", "<\\/")
	return (
		f'<link rel="stylesheet" href="{cfg["css_url"]}">'
		f'<style id="au-lt-vars">body.au-lt{{{";".join(style_vars)}}}{cfg.get("custom_css") or ""}</style>'
		f"<script>window.auLoginTheme={payload};</script>"
	)


# ----------------------------------------------------------------- APIs
@frappe.whitelist(allow_guest=True)
def get_public_config():
	"""Fallback for the loader script when the server-side injection is unavailable."""
	preview = frappe.form_dict.get("au_theme") if frappe.session.user != "Guest" else None
	cfg = build_config(preview=preview, force=bool(preview))
	if cfg.get("enabled"):
		cfg["vars_css"] = render_head(cfg)
	return cfg


@frappe.whitelist()
def get_theme_gallery():
	frappe.only_for("System Manager")
	s = frappe.get_cached_doc(SETTINGS)
	rows = frappe.get_all(
		THEME_DT,
		fields=["name", "base_template", "enabled", "include_in_rotation", "is_builtin", "description",
		        "primary_color", "accent_color", "background_color", "background_image"],
		order_by="is_builtin desc, creation asc",
	)
	for r in rows:
		tpl = get_template(r.base_template)
		r.layout = tpl["layout"]
		r.dark = tpl["dark"]
		r.preview = tpl["preview"]
		r.decor = tpl["decor"]
	current = None
	if cint(s.enable_login_theme):
		try:
			current = resolve_theme(s)[0].name
		except Exception:
			current = s.active_theme
	return {
		"themes": rows,
		"active_theme": s.active_theme,
		"showing_now": current,
		"enabled": cint(s.enable_login_theme),
		"mode": s.theme_mode or "Fixed",
	}


@frappe.whitelist(methods=["POST"])
def apply_theme(theme):
	frappe.only_for("System Manager")
	if not frappe.db.exists(THEME_DT, theme):
		frappe.throw(_("Theme {0} not found").format(theme))
	if not cint(frappe.db.get_value(THEME_DT, theme, "enabled")):
		frappe.db.set_value(THEME_DT, theme, "enabled", 1)
	s = frappe.get_single(SETTINGS)
	s.enable_login_theme = 1
	s.active_theme = theme
	s.theme_mode = "Fixed"
	s.save()
	return {"active_theme": theme}


@frappe.whitelist(methods=["POST"])
def disable_theme():
	frappe.only_for("System Manager")
	s = frappe.get_single(SETTINGS)
	s.enable_login_theme = 0
	s.save()
	return True
