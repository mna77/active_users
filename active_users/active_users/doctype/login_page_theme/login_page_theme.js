frappe.ui.form.on("Login Page Theme", {
	refresh(frm) {
		if (!frm.is_new()) {
			frm.add_custom_button(__("Preview"), () =>
				window.open("/login-preview?au_theme=" + encodeURIComponent(frm.doc.name), "_blank")
			);
			frm.add_custom_button(__("Apply on Login Page"), () => {
				const go = () =>
					frappe.xcall("active_users.login_theme.apply_theme", { theme: frm.doc.name }).then(() =>
						frappe.show_alert({ message: __("{0} is now live on the login page", [frm.doc.name]), indicator: "green" }, 6)
					);
				frm.is_dirty() ? frm.save().then(go) : go();
			}).addClass("btn-primary");
			if (frm.doc.is_builtin) {
				frm.add_custom_button(__("Reset to Built-in Colours"), () =>
					frappe.confirm(__("Reset colours, background image and custom CSS for this theme?"), () =>
						frm.call("reset_to_defaults").then(() => frm.reload_doc())
					)
				, __("Actions"));
			}
		}
		render_preview(frm);
	},
	base_template: render_preview,
	primary_color: render_preview,
	accent_color: render_preview,
	background_color: render_preview,
});

function render_preview(frm) {
	const f = frm.get_field("preview_html");
	if (!f) return;
	const p = frm.doc.primary_color || "#2563eb";
	const a = frm.doc.accent_color || "#0ea5e9";
	const bg = frm.doc.background_color || "#f5f7fb";
	f.$wrapper.html(`
		<div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap">
			<div style="width:260px;height:150px;border-radius:12px;position:relative;overflow:hidden;background:
				radial-gradient(circle at 20% 25%, ${p}55 0, transparent 45%),radial-gradient(circle at 85% 75%, ${a}55 0, transparent 45%), ${bg};
				border:1px solid var(--border-color)">
				<div style="position:absolute;left:50%;top:22px;transform:translateX(-50%);width:110px;background:#fff;border-radius:10px;padding:12px;box-shadow:0 10px 20px -10px rgba(0,0,0,.4)">
					<div style="width:20px;height:20px;border-radius:6px;background:${p};margin:0 auto 8px"></div>
					<div style="height:8px;border-radius:4px;background:#e5e7eb;margin-bottom:6px"></div>
					<div style="height:8px;border-radius:4px;background:#e5e7eb;margin-bottom:8px"></div>
					<div style="height:12px;border-radius:4px;background:linear-gradient(90deg,${p},${a})"></div>
				</div>
			</div>
			<div class="text-muted small" style="max-width:360px">
				${__("Colour preview only. Use the <b>Preview</b> button to see the full design with animations, layout and your branding.")}
			</div>
		</div>`);
}
