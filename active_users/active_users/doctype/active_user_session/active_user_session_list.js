frappe.listview_settings["Active User Session"] = {
	add_fields: ["status", "duration_minutes"],
	get_indicator(doc) {
		const map = {
			Active: ["Active", "green"],
			"Logged Out": ["Logged Out", "gray"],
			Expired: ["Expired", "orange"],
			"Forced Logout": ["Forced Logout", "red"],
		};
		const m = map[doc.status] || [doc.status, "gray"];
		return [__(m[0]), m[1], "status,=," + doc.status];
	},
	onload(listview) {
		listview.page.add_inner_button(__("Live Active Users"), () => frappe.set_route("active-users-hub", "live"));
	},
};
