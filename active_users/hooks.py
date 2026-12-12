from . import __version__ as app_version  # noqa: F401

app_name = "active_users"
app_title = "Active Users"
app_publisher = "Active Users"
app_description = "Live active users, login page designs, list view effects, desk calculator and service access control"
app_email = ""
app_license = "MIT"
app_icon = "users"
app_color = "grey"

required_apps = ["frappe"]

# ?v=<version> makes browsers fetch fresh files after every update
_V = "?v=" + app_version
_JS = ["active_users.js", "list_effects.js", "calculator.js", "service_banner.js"]
_CSS = ["active_users.css", "calculator.css"]
app_include_js = ["/assets/active_users/js/" + f + _V for f in _JS]
app_include_css = ["/assets/active_users/css/" + f + _V for f in _CSS]

# Login page: the theme loader (returns at once on any other page) and server-side injection of the theme
web_include_js = ["/assets/active_users/js/login_theme.js" + _V]
update_website_context = ["active_users.login_theme.update_website_context"]

add_to_apps_screen = [
	{
		"name": "active_users",
		"logo": "/assets/active_users/images/active-users.svg",
		"title": "Active Users",
		"route": "/app/active-users-hub",
		"has_permission": "active_users.control_center.has_app_permission",
	}
]

# ---------------------------------------------------------------- session lifecycle
boot_session = "active_users.api.boot_session"
extend_bootinfo = ["active_users.service.boot"]
on_session_creation = ["active_users.service.on_session_creation", "active_users.events.on_session_creation"]
on_logout = "active_users.events.on_logout"

# Service Access Control: runs on every request once the user is known (browser, REST API, API keys)
auth_hooks = ["active_users.service.enforce"]

doc_events = {
	"*": {
		# Read Only suspension: no creating, changing, submitting or deleting
		"before_insert": "active_users.service.block_write",
		"before_validate": "active_users.service.block_write",
		"on_trash": "active_users.service.block_write",
		"before_submit": "active_users.service.block_write",
		"before_cancel": "active_users.service.block_write",
	},
	# nobody except Administrator may change the Administrator account or hand out the Administrator role
	"User": {"validate": "active_users.service.protect_administrator"},
}

# ---------------------------------------------------------------- install / migrate
before_install = "active_users.install.before_install"
after_install = "active_users.install.after_install"
after_migrate = "active_users.install.after_migrate"

# ---------------------------------------------------------------- scheduler
scheduler_events = {
	"hourly": ["active_users.tasks.mark_expired_sessions"],
	"daily": ["active_users.tasks.purge_old_logs"],
	"cron": {"*/15 * * * *": ["active_users.service.auto_check"]},
}
