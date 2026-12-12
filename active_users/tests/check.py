"""Scenario checks for Active Users. Run with:
    bench --site <site> execute active_users.tests.check.run
Everything runs inside a transaction that is rolled back at the end."""

import json

import frappe
from frappe.utils import add_days, nowdate

R = []


def ok(name, cond, info=""):
	R.append((name, bool(cond)))
	print(("PASS " if cond else "FAIL ") + name + (f"  [{info}]" if info and not cond else ""))


def raises(fn, *a, **k):
	try:
		fn(*a, **k)
	except Exception:
		return True
	return False


class _Req:
	path = "/api/method/frappe.client.save"
	method = "POST"


def run():
	from active_users import api, calculator, control_center, effects, install, login_theme, service

	frappe.set_user("Administrator")
	conf_before = dict(frappe.local.conf)
	real_commit = frappe.db.commit
	frappe.db.commit = lambda *a, **k: None  # the scheduled check commits; keep everything inside the rollback
	try:
		# ---------------------------------------------------------- names and records
		for dt in ("Active Users Settings", "Active User Session", "Login Page Theme", "Login Page Schedule", "Login Page Image",
		           "Active Users Role", "Active Users Member", "Active Users DocType", "List View Effect Settings",
		           "Desk Calculator Settings", "Service Access Control"):
			ok(f"DocType {dt}", frappe.db.exists("DocType", dt) and frappe.db.get_value("DocType", dt, "module") == "Active Users")
		ok("hub page and workspace", frappe.db.exists("Page", "active-users-hub") and frappe.db.exists("Workspace", "Active Users"))
		ok("built-in login themes", frappe.db.count("Login Page Theme", {"is_builtin": 1}) >= 20)
		ok("no old brand name in DocType names", not frappe.get_all("DocType", {"module": "Active Users", "name": ("like", "%ibersoft%")}))

		# ---------------------------------------------------------- live users config
		s = frappe.get_single("Active Users Settings")
		s.enable_active_users = 1
		s.launcher_place = "Floating Button"; s.icon_style = "Avatar Stack"; s.badge_style = "Dot"; s.panel_width = "Wide"
		s.panel_sort = "Name"; s.panel_group_status = 1; s.show_on_mobile = 0
		s.flags.ignore_mandatory = True
		s.save()
		frappe.clear_document_cache("Active Users Settings", "Active Users Settings")
		c = api.get_client_config_for("Administrator")
		ok("launcher & panel options reach the browser", c["place"] == "Floating Button" and c["icon_style"] == "Avatar Stack" and c["badge_style"] == "Dot"
		   and c["panel_width"] == "Wide" and c["panel_sort"] == "Name" and c["panel_group"] == 1 and c["show_on_mobile"] == 0, c)
		ok("manager-only options for managers", c["allow_export"] == 1 and c["allow_open_profile"] == 1)

		# ---------------------------------------------------------- list view effects
		e = frappe.get_single("List View Effect Settings")
		e.enable_effects = 1; e.effect_type = "Fireworks"; e.shape = "Emoji"; e.emoji_list = "🎉 💰"; e.wind = 999; e.burst_size = 2
		e.direction = "Left to Right"; e.rotate = 1; e.click_burst = 1; e.cursor_trail = 1; e.blend_mode = "Screen"
		e.on_monday = 1; e.on_friday = 1; e.daily_from = "20:00:00"; e.daily_to = "02:00:00"
		e.celebrate_enabled = 1; e.celebrate_on = "Save or Submit"; e.celebrate_style = "Fireworks"
		e.set("celebrate_doctypes", [{"document_type": "ToDo"}])
		e.set("rules", [{"document_type": "ToDo", "effect": "Hearts", "color_palette": "Candy"}, {"document_type": "Note", "disabled": 1}])
		e.apply_to = "All DocTypes"
		e.save()
		frappe.clear_document_cache("List View Effect Settings", "List View Effect Settings")
		x = effects.get_client_config_for("Administrator")
		ok("new effects options reach the browser", x["effect"] == "Fireworks" and x["emoji"] == ["🎉", "💰"] and x["blend"] == "screen"
		   and x["direction"] == "Left to Right" and x["rotate"] == 1 and x["click_burst"] == 1 and x["trail"] == 1, x)
		ok("wind and burst size are kept in range", x["wind"] == 300 and x["burst_size"] == 4, (x["wind"], x["burst_size"]))
		ok("days in JavaScript order and overnight hours", x["days"] == [1, 5] and x["daily_from"] == 1200 and x["daily_to"] == 120, (x["days"], x["daily_from"], x["daily_to"]))
		ok("per-DocType rules", x["rules"]["ToDo"] == {"effect": "Hearts", "palette": "Candy", "off": 0} and x["rules"]["Note"]["off"] == 1, x["rules"])
		ok("celebrate settings", x["celebrate"]["on"] == 1 and x["celebrate"]["style"] == "Fireworks" and x["celebrate"]["doctypes"] == ["ToDo"])
		e.set("rules", [{"document_type": "ToDo"}, {"document_type": "ToDo"}])
		ok("a DocType listed twice in rules is refused", raises(e.save))
		e.reload()
		e.shape = "Image"; e.particle_image = None
		ok("Image shape needs an image", raises(e.save))
		e.reload()

		# ---------------------------------------------------------- calculator
		frappe.db.set_single_value("Desk Calculator Settings", "calc_theme", "Neutral (v16)")
		frappe.clear_document_cache("Desk Calculator Settings", "Desk Calculator Settings")
		ok("Neutral (v16) calculator theme", calculator.get_client_config_for("Administrator").get("theme") == "Neutral (v16)")

		# ---------------------------------------------------------- login page brand
		frappe.db.set_single_value("Website Settings", "app_name", "ERPNext Demo")
		frappe.db.set_single_value("Active Users Settings", "brand_title", "")
		ok("framework names are never used as the login brand", "erpnext" not in (login_theme.site_brand() or "").lower())
		frappe.db.set_single_value("Website Settings", "app_name", "Karrizo Industries")
		ok("site name is used as the login brand", login_theme.site_brand() == "Karrizo Industries")

		# ---------------------------------------------------------- service access control
		frappe.local.conf.pop("service_suspended", None)
		frappe.local.au_svc_state = None
		ok("service starts active", not service.get_state().suspended)
		ok("login theme config stays reachable while suspended", "/api/method/active_users.login_theme.get_public_config" in service.OPEN_PATHS)
		u = "au.check@example.com"
		if not frappe.db.exists("User", u):
			frappe.get_doc({"doctype": "User", "email": u, "first_name": "Check", "send_welcome_email": 0, "roles": [{"role": "System Manager"}]}).insert(ignore_permissions=True)

		service.suspend(reason="test", mode="Read Only")
		frappe.local.au_svc_state = None
		st = service.get_state()
		ok("read-only suspension", st.suspended and st.read_only and st.mode == "Read Only")
		frappe.local.request = _Req()
		frappe.set_user(u)
		ok("read-only blocks creating records", raises(service.block_write, frappe.get_doc({"doctype": "ToDo", "description": "x"})))
		ok("read-only lets system logs through", not raises(service.block_write, frappe.get_doc({"doctype": "Activity Log", "subject": "x"})))
		bi = frappe._dict(); service.boot(bi)
		ok("read-only banner for users", bi.au_service and bi.au_service["kind"] == "readonly")
		frappe.set_user("Administrator")
		ok("Administrator can still change records in read-only", not raises(service.block_write, frappe.get_doc({"doctype": "ToDo", "description": "x"})))
		bi = frappe._dict(); service.boot(bi)
		ok("'suspended' banner for allowed users", bi.au_service and bi.au_service["kind"] == "suspended")
		frappe.local.request = None
		frappe.set_user(u)
		ok("background jobs are never blocked", not raises(service.block_write, frappe.get_doc({"doctype": "ToDo", "description": "x"})))
		frappe.set_user("Administrator")
		service.resume()
		frappe.local.au_svc_state = None
		ok("resume", not service.get_state().suspended)

		doc = frappe.get_single("Service Access Control")
		doc.auto_suspend_on = nowdate(); doc.save()
		service.auto_check()
		frappe.local.au_svc_state = None
		ok("automatic suspension on its date", service.get_state().suspended)
		doc = frappe.get_single("Service Access Control")
		doc.auto_resume_on = nowdate(); doc.save()
		service.auto_check()
		frappe.local.au_svc_state = None
		ok("automatic resume on its date", not service.get_state().suspended)

		doc = frappe.get_single("Service Access Control")
		doc.auto_suspend_on = add_days(nowdate(), 2); doc.show_warning = 1; doc.warning_days = 3; doc.payment_link = "https://pay.example.com/x"; doc.save()
		frappe.local.au_svc_state = None
		frappe.set_user(u)
		bi = frappe._dict(); service.boot(bi)
		ok("payment warning banner with pay link", bi.au_service and bi.au_service["kind"] == "warning" and bi.au_service["days_left"] == 2 and bi.au_service["pay"] == "https://pay.example.com/x")
		frappe.set_user("Administrator")
		doc.payment_link = "javascript:alert(1)"
		ok("unsafe pay link refused", raises(doc.save))

		frappe.local.conf["service_suspended"] = 1
		frappe.local.au_svc_state = None
		st = service.get_state()
		ok("server lock always blocks completely", st.suspended and st.server_lock and st.mode == "Block Access" and not st.read_only)
		frappe.local.conf.pop("service_suspended", None)
		frappe.local.au_svc_state = None

		frappe.local.conf["service_key"] = "k" * 32
		frappe.set_user("Guest")
		ok("remote control refuses a wrong key", raises(service.control, action="status", key="wrong"))
		out = service.control(action="status", key="k" * 32)
		ok("remote control with the key", out and out.get("record_status") in ("Active", "Suspended"))
		frappe.set_user(u)
		ok("only Administrator can suspend from the desk", raises(service.suspend_now))
		frappe.set_user("Administrator")

		# ---------------------------------------------------------- hub
		mods = {m["key"]: m for m in control_center.get_status()["modules"]}
		ok("hub shows every module incl. service access for Administrator", set(mods) >= {"active_users", "login_theme", "list_effects", "calculator", "service"})
		ok("service card has no on/off switch", mods["service"].get("no_switch") == 1)

		# ---------------------------------------------------------- copy from old apps
		ok("copy from old apps runs only once", install.copy_from_old_apps(quiet=True) == [] if frappe.db.get_default(install.COPIED_FLAG) else True)
	finally:
		frappe.db.commit = real_commit
		frappe.local.request = None
		frappe.set_user("Administrator")
		frappe.db.rollback()
		frappe.local.conf.clear()
		frappe.local.conf.update(conf_before)
		frappe.local.au_svc_state = None
		frappe.clear_cache()
	passed = sum(1 for _n, c in R if c)
	print(f"RESULT {passed}/{len(R)}")
	return passed == len(R)
