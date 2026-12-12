frappe.ui.form.on("Service Access Control", {
	refresh(frm) {
		const suspended = frm.doc.service_status === "Suspended";
		const lock = frm.doc.__onload && frm.doc.__onload.server_lock;
		const effective = suspended || lock;
		const ro = suspended && !lock && frm.doc.suspension_mode === "Read Only";
		frm.page.set_indicator(effective ? (ro ? __("Read Only") : __("Suspended")) : __("Active"), effective ? (ro ? "orange" : "red") : "green");
		const tone = effective ? (ro ? "amber" : "red") : "green";
		const e = frappe.utils.escape_html;
		const when = (d) => (d ? frappe.datetime.str_to_user(d) : "");
		const lines = [];
		if (effective) lines.push(ro ? __("People can sign in and look at records, but cannot create, change, submit or delete.") : __("Only Administrator and the allowed users below can use the system."));
		else lines.push(__("All users can work normally."));
		if (lock) lines.push(`<b class="au-svc-red">${__("Server lock is ON. Remove it on the server with: bench --site {0} service-unlock", [e(frappe.boot.sitename || "<site>")])}</b>`);
		if (!effective && frm.doc.auto_suspend_on) lines.push(__("Scheduled to suspend on {0}", [when(frm.doc.auto_suspend_on)]));
		if (suspended && frm.doc.auto_resume_on) lines.push(__("Scheduled to resume on {0}", [when(frm.doc.auto_resume_on)]));
		const facts = [
			[__("Status"), effective ? (ro ? __("Read Only") : __("Blocked")) : __("Active")],
			[__("Amount due"), frm.doc.amount_due ? format_currency(frm.doc.amount_due, frm.doc.currency) : "–"],
			[__("Invoice"), frm.doc.invoice_no || "–"],
			[__("Allowed users"), String((frm.doc.allowed_users || []).length + 1)],
		];
		frm.fields_dict.status_html.$wrapper.html(`
			<div class="au-svc au-svc-${tone}">
				<div class="au-svc-head">
					<span class="au-svc-ic"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="${effective ? "M7 11V7a5 5 0 0 1 10 0v4" : "M7 11V7a5 5 0 0 1 9.9-1"}"/></svg></span>
					<div class="au-svc-txt"><b>${effective ? (ro ? __("Read-only mode") : __("Access suspended")) : __("Access active")}</b><small>${lines.join("<br>")}</small></div>
				</div>
				<div class="au-svc-facts">${facts.map(([k, v]) => `<div><small>${k}</small><b>${e(v)}</b></div>`).join("")}</div>
				<div class="au-svc-log"><small>${__("Recent events")}</small><div class="au-svc-log-list text-muted">${__("Loading…")}</div></div>
			</div>`);
		if (frappe.session.user === "Administrator") {
			frappe.xcall("active_users.service.history", { limit: 6 }).then((rows) => {
				const box = frm.fields_dict.status_html.$wrapper.find(".au-svc-log-list");
				box.html((rows || []).length
					? rows.map((r) => `<div><span>${e(frappe.utils.html2text ? frappe.utils.html2text(r.content) : r.content)}</span><time>${e(frappe.datetime.prettyDate(r.creation))}</time></div>`).join("")
					: __("No events yet"));
			});
		}
		au_svc_style();
		if (frm.is_dirty()) return;
		if (!suspended) {
			frm.add_custom_button(__("Suspend Now"), () => {
				frappe.prompt(
					[
						{ fieldname: "mode", fieldtype: "Select", label: __("When suspended"), options: ["Block Access", "Read Only"].join("\n"), default: frm.doc.suspension_mode || "Block Access",
							description: __("Read Only lets people sign in and look, but not change anything.") },
						{ fieldname: "reason", fieldtype: "Data", label: __("Reason (internal)") },
					],
					(v) => frappe.confirm(v.mode === "Read Only" ? __("Switch everyone except Administrator and the allowed users to read-only?") : __("Suspend access for everyone except Administrator and the allowed users?"), () =>
						frappe.xcall("active_users.service.suspend_now", v).then(() => frm.reload_doc())),
					__("Suspend access"), __("Continue"));
			}).addClass("btn-danger");
		} else {
			frm.add_custom_button(__("Resume Access"), () =>
				frappe.confirm(__("Restore access for all users?"), () =>
					frappe.xcall("active_users.service.resume_now").then(() => frm.reload_doc()))).addClass("btn-primary");
		}
		frm.add_custom_button(__("Preview Notice"), () =>
			frappe.xcall("active_users.service.preview").then((html) => {
				const w = window.open("", "_blank");
				w.document.write(html);
				w.document.close();
			}), __("Tools"));
		frm.add_custom_button(__("Active Users Hub"), () => frappe.set_route("active-users-hub"), __("Tools"));
	},
});

function au_svc_style() {
	if (document.getElementById("au-svc-style")) return;
	const st = document.createElement("style");
	st.id = "au-svc-style";
	st.textContent = `
	.au-svc{border:1px solid var(--border-color,#e5e5e5);border-radius:14px;background:var(--card-bg,#fff);overflow:hidden;margin-bottom:6px}
	.au-svc-head{display:flex;gap:14px;align-items:center;padding:14px 16px}
	.au-svc-ic{width:44px;height:44px;border-radius:12px;display:flex;align-items:center;justify-content:center;flex:none}
	.au-svc-green .au-svc-ic{background:#f0fdf4;color:#16a34a}.au-svc-red .au-svc-ic{background:#fef2f2;color:#dc2626}.au-svc-amber .au-svc-ic{background:#fffbeb;color:#d97706}
	.au-svc-txt b{display:block;font-size:15px;color:var(--heading-color,#171717)}.au-svc-txt small{color:var(--text-muted,#737373);font-size:12.5px;line-height:1.5}
	.au-svc-red .au-svc-txt b{color:#dc2626}.au-svc-amber .au-svc-txt b{color:#b45309}.au-svc-red{border-color:#fecaca}.au-svc-amber{border-color:#fde68a}
	.au-svc-red-txt,.au-svc-red b.au-svc-red{color:#dc2626}
	.au-svc-facts{display:grid;grid-template-columns:repeat(4,1fr);border-top:1px solid var(--border-color,#f0f0f0)}
	.au-svc-facts>div{padding:10px 16px;border-right:1px solid var(--border-color,#f0f0f0)}.au-svc-facts>div:last-child{border-right:0}
	.au-svc-facts small,.au-svc-log>small{display:block;color:var(--text-muted,#737373);font-size:10.5px;text-transform:uppercase;letter-spacing:.05em;font-weight:600}
	.au-svc-facts b{font-size:13.5px;color:var(--text-color,#171717)}
	.au-svc-log{border-top:1px solid var(--border-color,#f0f0f0);padding:10px 16px}
	.au-svc-log-list>div{display:flex;justify-content:space-between;gap:12px;font-size:12.5px;padding:4px 0;color:var(--text-color,#404040)}
	.au-svc-log-list time{color:var(--text-muted,#a3a3a3);white-space:nowrap}
	@media(max-width:640px){.au-svc-facts{grid-template-columns:1fr 1fr}}`;
	document.head.appendChild(st);
}
