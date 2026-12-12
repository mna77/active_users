var AUS = "active_users.";

frappe.ui.form.on("Active Users Settings", {
	onload(frm) {
		aus_inject_style();
	},

	refresh(frm) {
		frm.disable_save_on_ctrl_s = false;
		frm.add_custom_button(__("Live Active Users"), () => frappe.set_route("active-users-hub", "live"), __("Open"));
		frm.add_custom_button(__("Session Log"), () => frappe.set_route("List", "Active User Session"), __("Open"));
		frm.add_custom_button(__("Login Themes"), () => frappe.set_route("List", "Login Page Theme"), __("Open"));
		frm.add_custom_button(__("Active Users Hub"), () => frappe.set_route("active-users-hub"), __("Open"));
		frm.add_custom_button(__("Desk Calculator"), () => frappe.set_route("Form", "Desk Calculator Settings"), __("Open"));
		frm.add_custom_button(__("List View Effects"), () => frappe.set_route("Form", "List View Effect Settings"), __("Open"));
		if (frappe.session.user === "Administrator") frm.add_custom_button(__("Service Access Control"), () => frappe.set_route("Form", "Service Access Control"), __("Open"));
		frm.add_custom_button(__("Preview Login Page"), () => window.open("/login-preview", "_blank"), __("Open"));
		frm.add_custom_button(__("Clear Live Presence"), () => {
			frappe.confirm(__("Clear the live list now? Online users re-appear within one heartbeat."), () =>
				frappe.xcall(AUS + "api.clear_presence").then(() => {
					frappe.show_alert({ message: __("Live presence cleared"), indicator: "green" });
					aus_live_status(frm);
				})
			);
		}, __("Tools"));

		frm.add_custom_button(__("Health Check"), () => aus_health_check(), __("Tools"));

		aus_live_status(frm);
		aus_gallery(frm);
		aus_handle_apply_param(frm);

		if (frm._fsa_timer) clearInterval(frm._fsa_timer);
		frm._fsa_timer = setInterval(() => {
			const r = frappe.get_route() || [];
			if (r[0] === "Form" && r[1] === "Active Users Settings" && !document.hidden) aus_live_status(frm);
			else clearInterval(frm._fsa_timer);
		}, 20000);
	},

	navbar_icon_mode(frm) {
		if (frm.doc.navbar_icon_mode === "Hide Until" && !frm.doc.hide_until) {
			frm.set_value("hide_until", frappe.datetime.add_days(frappe.datetime.now_datetime(), 1));
		}
	},

	heartbeat_interval(frm) {
		const min = Math.round((frm.doc.heartbeat_interval || 30) * 2.5) + 15;
		if ((frm.doc.offline_after_seconds || 0) < min) frm.set_value("offline_after_seconds", min);
	},

	enable_login_theme(frm) {
		aus_gallery(frm);
	},
	active_theme(frm) {
		aus_gallery(frm);
	},
	theme_mode(frm) {
		aus_gallery(frm);
	},
});

/* --------------------------------------------------------------- health check */
function aus_health_check() {
	frappe.xcall(AUS + "diagnostics.health_check").then((checks) => {
		const e = frappe.utils.escape_html;
		const failed = checks.filter((c) => !c.ok).length;
		const rows = checks
			.map(
				(c) => `<tr>
					<td style="width:28px">${c.ok ? "✅" : "❌"}</td>
					<td><b>${e(c.check)}</b>${c.detail ? `<div class="text-muted small">${e(c.detail)}</div>` : ""}
						${c.fix ? `<div class="small" style="margin-top:3px">${__("Fix")}: <code>${e(c.fix)}</code></div>` : ""}</td>
				</tr>`
			)
			.join("");
		frappe.msgprint({
			title: failed ? __("{0} problem(s) found", [failed]) : __("Everything is working"),
			indicator: failed ? "red" : "green",
			wide: true,
			message: `<table class="table table-sm" style="margin:0">${rows}</table>`,
		});
	});
}

/* --------------------------------------------------------------- live status */
function aus_live_status(frm) {
	const field = frm.get_field("live_status_html");
	if (!field) return;
	frappe.xcall(AUS + "api.get_live_stats").then((r) => {
		const s = r.summary || {};
		const tile = (label, value, cls) =>
			`<div class="aus-tile ${cls}"><div class="aus-tile-v">${value ?? "–"}</div><div class="aus-tile-l">${label}</div></div>`;
		const avatars = (r.users || [])
			.map(
				(u) =>
					`<span class="aus-av" title="${frappe.utils.escape_html(u.full_name)} – ${u.state}">${frappe.avatar(
						u.user, "avatar-small", u.full_name, u.image
					)}<i class="aus-dot ${u.state}"></i></span>`
			)
			.join("");
		field.$wrapper.html(`
			<div class="aus-live">
				<div class="aus-live-head"><span class="aus-pulse"></span>${__("Live right now")}
					<a class="aus-link" href="/app/active-users-hub/live">${__("Open full view")} →</a></div>
				<div class="aus-tiles">
					${tile(__("Online"), s.online, "t-blue")}
					${tile(__("Active"), s.active, "t-green")}
					${tile(__("Idle"), s.idle, "t-amber")}
					${tile(__("Away"), s.away, "t-gray")}
					${tile(__("Peak Today"), r.peak_today, "t-violet")}
					${tile(__("Logins Today"), r.logins_today ?? "–", "t-cyan")}
				</div>
				<div class="aus-avs">${avatars || `<span class="text-muted small">${__("Nobody online yet")}</span>`}</div>
			</div>`);
	});
}

/* --------------------------------------------------------------- gallery */
function aus_gallery(frm) {
	const field = frm.get_field("theme_gallery");
	if (!field) return;
	frappe.xcall(AUS + "login_theme.get_theme_gallery").then((r) => {
		const cards = (r.themes || []).map((t) => aus_card(t, r)).join("");
		const status = r.enabled
			? `<span class="indicator-pill green">${__("Theme ON")}</span> ${__("Mode")}: <b>${frappe.utils.escape_html(r.mode)}</b>` +
			  (r.showing_now ? ` · ${__("Showing now")}: <b>${frappe.utils.escape_html(r.showing_now)}</b>` : "")
			: `<span class="indicator-pill gray">${__("Theme OFF")}</span> ${__("The standard login page is shown. Click Apply on any theme to switch it on.")}`;
		field.$wrapper.html(`
			<div class="aus-gal-head">
				<div>${status}</div>
				<div class="aus-gal-actions">
					<button class="btn btn-xs btn-default" data-fsa="new">${__("+ New Custom Theme")}</button>
					${r.enabled ? `<button class="btn btn-xs btn-default" data-fsa="off">${__("Turn Theme Off")}</button>` : ""}
				</div>
			</div>
			<div class="aus-gallery">${cards}</div>`);

		field.$wrapper.find("[data-aus-apply]").on("click", function () {
			const name = $(this).attr("data-aus-apply");
			aus_apply(frm, name);
		});
		field.$wrapper.find("[data-aus-preview]").on("click", function () {
			window.open("/login-preview?au_theme=" + encodeURIComponent($(this).attr("data-aus-preview")), "_blank");
		});
		field.$wrapper.find("[data-aus-edit]").on("click", function () {
			frappe.set_route("Form", "Login Page Theme", $(this).attr("data-aus-edit"));
		});
		field.$wrapper.find('[data-fsa="new"]').on("click", () => frappe.new_doc("Login Page Theme"));
		field.$wrapper.find('[data-fsa="off"]').on("click", () =>
			frappe.xcall(AUS + "login_theme.disable_theme").then(() => {
				frappe.show_alert({ message: __("Login theme turned off"), indicator: "orange" });
				frm.reload_doc();
			})
		);
	});
}

function aus_card(t, r) {
	const e = frappe.utils.escape_html;
	const active = t.name === r.active_theme;
	const now = r.enabled && t.name === r.showing_now;
	const split = (t.layout || "").startsWith("split");
	const right = t.layout === "split-right";
	const bg = t.background_image
		? `linear-gradient(rgba(0,0,0,.25),rgba(0,0,0,.5)), url('${encodeURI(t.background_image)}') center/cover`
		: t.preview;
	const cardBg = t.dark ? "rgba(15,23,42,.78)" : "#fff";
	const line = t.dark ? "rgba(255,255,255,.18)" : "#e5e7eb";
	const mini = `
		<div class="aus-mini" style="background:${bg}">
			${split ? `<div class="aus-mini-brand" style="${right ? "right:0" : "left:0"};background:linear-gradient(150deg,${t.primary_color},${t.accent_color})"><i></i><i></i><i></i></div>` : ""}
			<div class="aus-mini-card" style="background:${cardBg};${split ? (right ? "left:13%" : "right:13%") : "left:50%;transform:translateX(-50%)"}">
				<b style="background:${t.primary_color}"></b>
				<span style="background:${line}"></span><span style="background:${line}"></span>
				<em style="background:linear-gradient(90deg,${t.primary_color},${t.accent_color})"></em>
			</div>
		</div>`;
	return `
		<div class="aus-card ${active ? "is-active" : ""} ${t.enabled ? "" : "is-disabled"}">
			${mini}
			<div class="aus-card-body">
				<div class="aus-card-title">${e(t.name)}
					${now ? `<span class="aus-badge live">${__("Live")}</span>` : active ? `<span class="aus-badge">${__("Active")}</span>` : ""}
					${t.is_builtin ? "" : `<span class="aus-badge custom">${__("Custom")}</span>`}
				</div>
				<div class="aus-card-desc">${e(t.description || "")}</div>
				<div class="aus-card-meta">
					<span class="aus-sw" style="background:${t.primary_color}"></span>
					<span class="aus-sw" style="background:${t.accent_color}"></span>
					<span class="aus-sw" style="background:${t.background_color}"></span>
					<span class="text-muted">${e(t.layout)}${t.include_in_rotation ? " · ↻" : ""}</span>
				</div>
				<div class="aus-card-btns">
					<button class="btn btn-xs btn-primary" data-aus-apply="${e(t.name)}">${active && r.enabled ? __("Re-apply") : __("Apply Now")}</button>
					<button class="btn btn-xs btn-default" data-aus-preview="${e(t.name)}">${__("Preview")}</button>
					<button class="btn btn-xs btn-default" data-aus-edit="${e(t.name)}">${__("Customize")}</button>
				</div>
			</div>
		</div>`;
}

function aus_apply(frm, name) {
	const go = () =>
		frappe.xcall(AUS + "login_theme.apply_theme", { theme: name }).then(() => {
			frappe.show_alert({ message: __("{0} is now live on the login page", [name]), indicator: "green" }, 6);
			frm.reload_doc();
		});
	if (frm.is_dirty()) {
		frappe.confirm(__("You have unsaved changes. Save them first?"), () => frm.save().then(go), go);
	} else {
		go();
	}
}

function aus_handle_apply_param(frm) {
	const params = new URLSearchParams(window.location.search);
	const opts = frappe.route_options || {};
	const name = params.get("au_apply") || opts.au_apply;
	if (opts.au_apply) delete frappe.route_options.au_apply;
	if (!name || frm._fsa_applied === name) return;
	frm._fsa_applied = name;
	window.history.replaceState({}, "", window.location.pathname);
	aus_apply(frm, name);
}

/* --------------------------------------------------------------- styles */
function aus_inject_style() {
	if (document.getElementById("aus-settings-style")) return;
	const css = `
	.aus-live{border:1px solid var(--border-color);border-radius:12px;padding:12px 14px;background:var(--fg-color)}
	.aus-live-head{display:flex;align-items:center;gap:8px;font-weight:600;font-size:13px;margin-bottom:10px}
	.aus-live-head .aus-link{margin-left:auto;font-weight:500;font-size:12px}
	.aus-pulse{width:9px;height:9px;border-radius:50%;background:#22c55e;box-shadow:0 0 0 0 rgba(34,197,94,.6);animation:fsaPulse 1.8s infinite}
	@keyframes fsaPulse{70%{box-shadow:0 0 0 8px rgba(34,197,94,0)}100%{box-shadow:0 0 0 0 rgba(34,197,94,0)}}
	.aus-tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
	.aus-tile{border-radius:10px;padding:8px 10px;background:var(--subtle-fg)}
	.aus-tile-v{font-size:20px;font-weight:700;line-height:1.1}
	.aus-tile-l{font-size:11px;color:var(--text-muted);text-transform:uppercase;letter-spacing:.04em}
	.t-blue .aus-tile-v{color:#2563eb}.t-green .aus-tile-v{color:#16a34a}.t-amber .aus-tile-v{color:#d97706}
	.t-gray .aus-tile-v{color:#64748b}.t-violet .aus-tile-v{color:#7c3aed}.t-cyan .aus-tile-v{color:#0891b2}
	.aus-avs{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
	.aus-av{position:relative;display:inline-block}
	.aus-dot{position:absolute;right:-1px;bottom:-1px;width:9px;height:9px;border-radius:50%;border:2px solid var(--fg-color)}
	.aus-dot.active{background:#22c55e}.aus-dot.idle{background:#f59e0b}.aus-dot.away{background:#94a3b8}
	.aus-gal-head{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;font-size:13px}
	.aus-gal-actions{display:flex;gap:6px}
	.aus-gallery{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:14px}
	.aus-card{border:1px solid var(--border-color);border-radius:14px;overflow:hidden;background:var(--fg-color);transition:box-shadow .15s,transform .15s}
	.aus-card:hover{box-shadow:0 10px 30px -14px rgba(15,23,42,.35);transform:translateY(-2px)}
	.aus-card.is-active{border-color:var(--primary);box-shadow:0 0 0 2px var(--primary)}
	.aus-card.is-disabled{opacity:.55}
	.aus-mini{position:relative;height:120px;overflow:hidden}
	.aus-mini-brand{position:absolute;top:0;bottom:0;width:46%;padding:14px;display:flex;flex-direction:column;gap:6px;justify-content:center}
	.aus-mini-brand i{display:block;height:5px;border-radius:3px;background:rgba(255,255,255,.55);width:70%}
	.aus-mini-brand i:first-child{height:8px;width:85%;background:rgba(255,255,255,.85)}
	.aus-mini-card{position:absolute;top:22px;width:34%;min-width:72px;border-radius:8px;padding:9px;display:flex;flex-direction:column;gap:5px;box-shadow:0 8px 18px -8px rgba(0,0,0,.45)}
	.aus-mini-card b{display:block;width:16px;height:16px;border-radius:5px;margin:0 auto 2px}
	.aus-mini-card span{display:block;height:7px;border-radius:3px}
	.aus-mini-card em{display:block;height:9px;border-radius:3px;margin-top:2px}
	.aus-card-body{padding:10px 12px 12px}
	.aus-card-title{font-weight:600;font-size:13.5px;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
	.aus-badge{font-size:10px;font-weight:700;padding:1px 7px;border-radius:999px;background:var(--blue-100,#dbeafe);color:var(--blue-700,#1d4ed8);text-transform:uppercase;letter-spacing:.03em}
	.aus-badge.live{background:#dcfce7;color:#15803d}.aus-badge.custom{background:#f3e8ff;color:#7e22ce}
	.aus-card-desc{font-size:12px;color:var(--text-muted);margin:4px 0 8px;min-height:32px;line-height:1.35}
	.aus-card-meta{display:flex;align-items:center;gap:5px;font-size:11px;margin-bottom:10px}
	.aus-sw{width:14px;height:14px;border-radius:4px;border:1px solid rgba(0,0,0,.08)}
	.aus-card-btns{display:flex;gap:6px;flex-wrap:wrap}`;
	const style = document.createElement("style");
	style.id = "aus-settings-style";
	style.textContent = css;
	document.head.appendChild(style);
}
