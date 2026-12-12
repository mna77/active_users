import frappe
from frappe.utils import cint

from active_users.themes import DEFAULT_THEME_KEY, THEME_MAP, THEMES

THEME_DT = "Login Page Theme"
SETTINGS = "Active Users Settings"
COPIED_FLAG = "active_users_copied_old_apps"


def before_install():
	# a just-added app's module is unknown to the cached module map until the cache is cleared
	frappe.clear_cache()


def after_install():
	frappe.clear_cache()
	sync_builtin_themes()
	copy_from_old_apps(quiet=True)
	after_migrate()


def after_migrate():
	sync_builtin_themes()
	setup_defaults()
	_save_defaults_once("List View Effect Settings", "effect_type")
	_save_defaults_once("Desk Calculator Settings", "calc_theme")
	from active_users.service import setup_defaults as service_defaults

	service_defaults()
	try:
		from active_users.api import bump_version

		bump_version()
	except Exception:
		pass


def _save_defaults_once(doctype, probe_field):
	"""Store a Single's defaults the first time, so later reads see real values."""
	if not frappe.db.exists("DocType", doctype) or frappe.db.get_single_value(doctype, probe_field):
		return
	s = frappe.get_single(doctype)
	s.flags.ignore_permissions = True
	s.flags.ignore_mandatory = True
	s.save(ignore_permissions=True)
	frappe.db.commit()


def theme_values(t):
	return {
		"theme_name": t["name"],
		"base_template": t["key"],
		"enabled": 1,
		"include_in_rotation": 1,
		"is_builtin": 1,
		"description": t["description"],
		"primary_color": t["primary"],
		"accent_color": t["accent"],
		"background_color": t["background"],
	}


def sync_builtin_themes():
	"""Create any missing built-in theme. Never overwrites a user's edits."""
	for t in THEMES:
		if frappe.db.exists(THEME_DT, t["name"]):
			continue
		doc = frappe.get_doc({"doctype": THEME_DT, **theme_values(t)})
		doc.flags.ignore_permissions = True
		doc.insert(ignore_permissions=True)
	frappe.db.commit()


def setup_defaults():
	s = frappe.get_single(SETTINGS)
	changed = False
	if not s.active_theme:
		s.active_theme = THEME_MAP[DEFAULT_THEME_KEY]["name"]
		changed = True
	if not s.manager_roles:
		s.append("manager_roles", {"role": "System Manager"})
		changed = True
	if not s.day_theme:
		s.day_theme = "Ocean Breeze"
		changed = True
	if not s.night_theme:
		s.night_theme = "Constellation"
		changed = True
	if changed or not frappe.db.get_single_value(SETTINGS, "visibility"):
		s.flags.ignore_mandatory = True
		s.flags.ignore_permissions = True
		s.save(ignore_permissions=True)
		frappe.db.commit()


# ---------------------------------------------------------------------------
# One-time copy from the two apps this one replaces. Their DocType names are needed here
# only to read their data; nothing else in this app uses them.
# ---------------------------------------------------------------------------
OLD_SINGLES = {
	"Fibersoft Users Settings": SETTINGS,
	"List View Effects Settings": "List View Effect Settings",
	"Calculator Settings": "Desk Calculator Settings",
	"Service Control": "Service Access Control",
}
OLD_THEME = "Fibersoft Login Theme"
OLD_LOG = "Active User Log"
NEW_LOG = "Active User Session"
OLD_CONF_KEYS = {
	"fibersoft_service_suspended": "service_suspended",
	"fibersoft_service_allowed_users": "service_allowed_users",
	"fibersoft_service_title": "service_title",
	"fibersoft_service_message": "service_message",
	"fibersoft_service_key": "service_key",
}


def copy_from_old_apps(quiet=False, force=False):
	"""Copy settings, rules, login themes, session history and service status from the old apps.

	Runs once, automatically, when this app is installed. Run again by hand with:
	    bench --site <site> execute active_users.install.copy_from_old_apps --kwargs "{'force': 1}"
	"""
	report = []
	if frappe.db.get_default(COPIED_FLAG) and not force:
		return report
	try:
		_copy_conf_keys(report)
		_copy_themes(report)
		for old, new in OLD_SINGLES.items():
			_copy_single(old, new, report)
		_copy_logs(report)
		_move_service_history(report)
		frappe.db.set_default(COPIED_FLAG, frappe.utils.now())
		frappe.db.commit()
		frappe.clear_cache()
	except Exception:
		frappe.db.rollback()
		frappe.log_error(title="Active Users: copy from old apps")
		if not quiet:
			raise
	if not quiet:
		print("\n".join(report) or "Nothing to copy (old app data not found).")
	return report


def _table(doctype):
	try:
		return frappe.db.table_exists(doctype)
	except Exception:
		return False


def _copy_conf_keys(report):
	"""A server lock set with the old app must stay on: copy old site_config keys to the new names."""
	from frappe.installer import update_site_config

	conf = frappe.get_site_config() or {}
	for old, new in OLD_CONF_KEYS.items():
		if old in conf and new not in conf:
			update_site_config(new, conf[old])
			frappe.local.conf[new] = conf[old]
			report.append(f"site_config: {old} -> {new}")


def _copy_single(old, new, report):
	if not frappe.db.exists("DocType", new) or not frappe.db.sql("select 1 from `tabSingles` where doctype=%s limit 1", old):
		return
	doc = frappe.get_single(new)
	meta = doc.meta
	values = frappe.db.get_singles_dict(old)
	n = 0
	for key, val in values.items():
		df = meta.get_field(key)
		if not df or df.fieldtype in ("Table", "Table MultiSelect") or key in ("name", "doctype"):
			continue
		if df.fieldtype == "Select" and val and val not in (df.options or "").split("\n"):
			continue
		doc.set(key, val)
		n += 1
	tables = 0
	for df in meta.get_table_fields():
		old_child = frappe.db.get_value("DocField", {"parent": old, "fieldname": df.fieldname}, "options")
		if not old_child or not _table(old_child):
			continue
		rows = frappe.db.sql(
			f"select * from `tab{old_child}` where parent=%s and parentfield=%s order by idx", (old, df.fieldname), as_dict=True
		)
		if not rows:
			continue
		fields = [f.fieldname for f in frappe.get_meta(df.options).fields if f.fieldname]
		doc.set(df.fieldname, [])
		for r in rows:
			doc.append(df.fieldname, {f: r.get(f) for f in fields if f in r})
		tables += len(rows)
	doc.flags.ignore_permissions = True
	doc.flags.ignore_mandatory = True
	doc.flags.ignore_validate = True
	doc.save(ignore_permissions=True)
	report.append(f"{new}: {n} values, {tables} table rows")


def _copy_themes(report):
	if not _table(OLD_THEME):
		return
	meta = frappe.get_meta(THEME_DT)
	fields = [f.fieldname for f in meta.fields if f.fieldtype not in ("Section Break", "Column Break", "Tab Break", "HTML")]
	n = 0
	for r in frappe.db.sql(f"select * from `tab{OLD_THEME}`", as_dict=True):
		vals = {f: r.get(f) for f in fields if f in r}
		if r.get("base_template") not in THEME_MAP:
			continue
		if frappe.db.exists(THEME_DT, r.name):
			doc = frappe.get_doc(THEME_DT, r.name)
			doc.update(vals)
		else:
			doc = frappe.get_doc(dict(vals, doctype=THEME_DT))
		doc.flags.ignore_permissions = True
		doc.flags.ignore_validate = True
		doc.save(ignore_permissions=True) if not doc.is_new() else doc.insert(ignore_permissions=True)
		n += 1
	if n:
		report.append(f"{THEME_DT}: {n} themes")


def _copy_logs(report):
	if not _table(OLD_LOG) or not _table(NEW_LOG):
		return
	cols = set(frappe.db.get_table_columns(OLD_LOG)) & set(frappe.db.get_table_columns(NEW_LOG))
	cols = ", ".join(f"`{c}`" for c in sorted(cols))
	frappe.db.sql(f"insert ignore into `tab{NEW_LOG}` ({cols}) select {cols} from `tab{OLD_LOG}`")
	report.append(f"{NEW_LOG}: {frappe.db.count(NEW_LOG)} sessions")


def _move_service_history(report):
	n = frappe.db.count("Comment", {"reference_doctype": "Service Control"})
	if n:
		frappe.db.sql(
			"update `tabComment` set reference_doctype=%s, reference_name=%s where reference_doctype='Service Control'",
			("Service Access Control", "Service Access Control"),
		)
		report.append(f"Service history: {n} events")
