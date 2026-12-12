/* Active Users hub: Overview (every module, on/off, health) and Live (who is online right now). */
frappe.pages["active-users-hub"].on_page_load = function (wrapper) {
	const page = frappe.ui.make_app_page({ parent: wrapper, title: __("Active Users"), single_column: true });
	wrapper.page = page;
	page.set_primary_action(__("Refresh"), () => au_hub_refresh(wrapper), "refresh");
	if (frappe.user.has_role("System Manager")) {
		page.add_menu_item(__("Health Check details"), () => au_cc_health(wrapper));
		page.add_menu_item(__("Active Users Settings"), () => frappe.set_route("Form", "Active Users Settings"));
		page.add_menu_item(__("List View Effect Settings"), () => frappe.set_route("Form", "List View Effect Settings"));
		page.add_menu_item(__("Desk Calculator Settings"), () => frappe.set_route("Form", "Desk Calculator Settings"));
		page.add_menu_item(__("Session History"), () => frappe.set_route("List", "Active User Session"));
		page.add_menu_item(__("Login Page Themes"), () => frappe.set_route("List", "Login Page Theme"));
	}
	if (frappe.session.user === "Administrator") page.add_menu_item(__("Service Access Control"), () => frappe.set_route("Form", "Service Access Control"));
	const $root = $(`<div class="au-hub">
		<div class="au-hub-tabs" role="tablist">
			<button class="btn-reset" data-tab="overview">${__("Overview")}</button>
			<button class="btn-reset" data-tab="live"><i class="au-hub-dot"></i>${__("Live")}</button>
		</div>
		<div class="au-hub-pane" data-pane="overview"><div class="au-cc"></div></div>
		<div class="au-hub-pane" data-pane="live"></div>
	</div>`).appendTo(page.main);
	wrapper.au_root = $root; // version 16 renders the page body outside the wrapper element
	wrapper.au_cc = $root.find(".au-cc");
	wrapper.au_live = new AULivePanel(page, wrapper, $root.find('[data-pane="live"]'));
	$root.find("[data-tab]").on("click", (ev) => frappe.set_route("active-users-hub", $(ev.currentTarget).attr("data-tab")));
	au_cc_style();
	au_hub_show(wrapper);
};

// version 16 can call "page shown" before the page is built, so both steps call this
frappe.pages["active-users-hub"].on_page_show = function (wrapper) {
	au_hub_show(wrapper);
};

function au_hub_show(wrapper) {
	if (!wrapper.au_live) return;
	const r = frappe.get_route();
	const mgr = frappe.user.has_role("System Manager");
	const tab = r[1] === "live" || !mgr ? "live" : "overview";
	wrapper.au_tab = tab;
	const $root = wrapper.au_root;
	$root.find("[data-tab]").each((i, b) => b.classList.toggle("on", b.dataset.tab === tab));
	$root.find(".au-hub-tabs").prop("hidden", !mgr);
	$root.attr("data-tab", tab); // the stylesheet shows only the pane of the current tab
	$(wrapper.page && wrapper.page.wrapper ? wrapper.page.wrapper : wrapper).find(".au-hub-live-only").toggle(tab === "live");
	$(".au-hub-live-only").toggle(tab === "live");
	if (tab === "live") wrapper.au_live.start();
	else {
		wrapper.au_live.stop();
		au_cc_load(wrapper);
	}
}

frappe.pages["active-users-hub"].on_page_hide = function (wrapper) {
	wrapper.au_live && wrapper.au_live.stop();
};

function au_hub_refresh(wrapper) {
	if (wrapper.au_tab === "live") wrapper.au_live.load();
	else au_cc_load(wrapper);
}

var AU_CC_ICONS = {
	users: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0"/><path d="M16 4a4 4 0 0 1 0 8M22 21a7 7 0 0 0-4-6.3"/>',
	lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
	star: '<path d="M12 2l1.8 5.2L19 9l-5.2 1.8L12 16l-1.8-5.2L5 9l5.2-1.8zM19 14l.9 2.6 2.6.9-2.6.9L19 21l-.9-2.6-2.6-.9 2.6-.9z"/>',
	shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>',
	calculator: '<rect x="4" y="2" width="16" height="20" rx="3"/><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h.01M12 19h4"/>',
};
var AU_CC_COLORS = { active_users: "#16a34a", login_theme: "#7c3aed", list_effects: "#d97706", calculator: "#db2777", service: "#dc2626" };

function au_cc_load(wrapper) {
	if (!wrapper.au_cc) return;
	frappe.xcall("active_users.control_center.get_status").then((r) => {
		wrapper.au_cc_data = r;
		au_cc_render(wrapper, r);
	});
}

function au_cc_render(wrapper, r) {
	const e = frappe.utils.escape_html;
	const on = r.modules.filter((m) => m.enabled).length;
	const failed = r.health.failed.length;
	const head = `
		<div class="au-cc-summary">
			<div class="au-cc-sum-card">
				<div class="v">${on}/${r.modules.length}</div><div class="l">${__("Modules switched on")}</div>
			</div>
			<button class="btn-reset au-cc-sum-card ${failed ? "bad" : "good"}" data-health>
				<div class="v">${failed ? failed + " " + __("issue(s)") : __("Healthy")}</div>
				<div class="l">${__("Health check")} · ${r.health.total - failed}/${r.health.total} ${__("passed")}</div>
			</button>
			<div class="au-cc-sum-card">
				<div class="v">v${e(r.version)}</div><div class="l">${__("App version")}</div>
			</div>
		</div>`;
	const cards = r.modules
		.map((m) => {
			const facts = m.facts.map(([k, v]) => `<div class="au-cc-fact"><span>${e(k)}</span><b>${e(v)}</b></div>`).join("");
			const extra = m.extra_route
				? `<button class="btn btn-xs btn-default" data-route='${JSON.stringify(m.extra_route)}'>${e(m.extra_label)}</button>`
				: m.extra_url
				? `<a class="btn btn-xs btn-default" href="${e(m.extra_url)}" target="_blank">${e(m.extra_label)}</a>`
				: "";
			return `
			<div class="au-cc-card ${m.enabled ? "is-on" : ""}" style="--k:${AU_CC_COLORS[m.key] || "#171717"}">
				<div class="au-cc-top">
					<span class="au-cc-ico"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${AU_CC_ICONS[m.icon] || ""}</svg></span>
					<div class="au-cc-title"><b>${e(m.title)}</b><span class="indicator-pill ${m.pill_color || (m.enabled ? "green" : "gray")}">${m.pill || (m.enabled ? __("On") : __("Off"))}</span></div>
					${m.no_switch ? "" : `<label class="au-cc-switch" title="${m.enabled ? __("Switch off") : __("Switch on")}">
						<input type="checkbox" data-module="${m.key}" ${m.enabled ? "checked" : ""}><span></span>
					</label>`}
				</div>
				<p class="au-cc-desc">${e(m.desc)}</p>
				<div class="au-cc-facts">${facts}</div>
				<div class="au-cc-actions">
					<button class="btn btn-xs btn-primary" data-route='${JSON.stringify(m.route)}'>${__("Open Settings")}</button>
					${extra}
				</div>
			</div>`;
		})
		.join("");
	const $w = wrapper.au_cc.html(head + `<div class="au-cc-grid">${cards}</div>`);
	$w.find("[data-route]").on("click", function () {
		frappe.set_route(...JSON.parse($(this).attr("data-route")));
	});
	$w.find("[data-health]").on("click", () => au_cc_health(wrapper));
	$w.find("input[data-module]").on("change", function () {
		const $c = $(this);
		const module = $c.attr("data-module");
		const enabled = $c.is(":checked") ? 1 : 0;
		$c.prop("disabled", true);
		frappe
			.xcall("active_users.control_center.set_enabled", { module, enabled })
			.then(() => {
				frappe.show_alert({ message: enabled ? __("Switched on") : __("Switched off"), indicator: enabled ? "green" : "orange" });
				au_cc_load(wrapper);
			})
			.catch(() => {
				$c.prop("checked", !enabled).prop("disabled", false);
			});
	});
}

function au_cc_health(wrapper) {
	frappe.xcall("active_users.diagnostics.health_check").then((checks) => {
		const e = frappe.utils.escape_html;
		const failed = checks.filter((c) => !c.ok).length;
		const rows = checks
			.map((c) => `<tr><td style="width:28px">${c.ok ? "✅" : "❌"}</td><td><b>${e(c.check)}</b>
				${c.detail ? `<div class="text-muted small">${e(c.detail)}</div>` : ""}
				${c.fix ? `<div class="small">${__("Fix")}: <code>${e(c.fix)}</code></div>` : ""}</td></tr>`)
			.join("");
		frappe.msgprint({
			title: failed ? __("{0} problem(s) found", [failed]) : __("Everything is working"),
			indicator: failed ? "red" : "green",
			wide: true,
			message: `<table class="table table-sm" style="margin:0">${rows}</table>`,
		});
	});
}

function au_cc_style() {
	if (document.getElementById("au-cc-style")) return;
	const s = document.createElement("style");
	s.id = "au-cc-style";
	s.textContent = `
	.au-hub-tabs{display:inline-flex;gap:2px;padding:3px;border-radius:10px;background:var(--subtle-fg,#f5f5f5);margin:4px 0 16px}
	.au-hub-tabs button{display:inline-flex;align-items:center;gap:7px;padding:6px 14px;border-radius:8px;font-size:13px;font-weight:500;color:var(--text-muted,#737373)}
	.au-hub-tabs button.on{background:var(--card-bg,#fff);color:var(--text-color,#171717);box-shadow:0 1px 2px rgba(0,0,0,.08)}
	.au-hub[data-tab="overview"] [data-pane="live"],.au-hub[data-tab="live"] [data-pane="overview"]{display:none!important}
	.au-hub-dot{width:7px;height:7px;border-radius:50%;background:#22c55e;box-shadow:0 0 0 3px rgba(34,197,94,.18)}
	.au-cc{padding:4px 0 30px}
	.au-cc-summary{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px;margin-bottom:16px}
	.au-cc-sum-card{background:var(--fg-color);border:1px solid var(--border-color);border-radius:14px;padding:14px 16px;text-align:left}
	.au-cc-sum-card .v{font-size:22px;font-weight:700;line-height:1.15}
	.au-cc-sum-card .l{font-size:12px;color:var(--text-muted);margin-top:3px}
	.au-cc-sum-card.good .v{color:#16a34a}.au-cc-sum-card.bad .v{color:#dc2626}
	button.au-cc-sum-card:hover{box-shadow:0 8px 20px -12px rgba(15,23,42,.35)}
	.au-cc-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:16px}
	.au-cc-card{position:relative;background:var(--fg-color);border:1px solid var(--border-color);border-radius:16px;padding:16px 18px;overflow:hidden;transition:box-shadow .15s}
	
	.au-cc-card:hover{box-shadow:0 12px 30px -18px rgba(15,23,42,.4)}
	.au-cc-top{display:flex;align-items:center;gap:12px}
	.au-cc-ico{width:38px;height:38px;border-radius:11px;display:grid;place-items:center;color:var(--k);background:color-mix(in srgb,var(--k) 12%,transparent)}
	.au-cc-title{flex:1;display:flex;flex-direction:column;gap:3px;align-items:flex-start}
	.au-cc-title b{font-size:15px}
	.au-cc-desc{color:var(--text-muted);font-size:12.5px;margin:10px 0 12px;min-height:34px}
	.au-cc-facts{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:14px}
	.au-cc-fact{background:var(--subtle-fg);border-radius:10px;padding:7px 10px;min-width:0}
	.au-cc-fact span{display:block;font-size:10.5px;text-transform:uppercase;letter-spacing:.04em;color:var(--text-muted)}
	.au-cc-fact b{display:block;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
	.au-cc-actions{display:flex;gap:6px;flex-wrap:wrap}
	.au-cc-switch{position:relative;width:42px;height:24px;margin:0;cursor:pointer;flex:0 0 auto}
	.au-cc-switch input{opacity:0;width:0;height:0;position:absolute}
	.au-cc-switch span{position:absolute;inset:0;border-radius:24px;background:var(--gray-300,#d1d5db);transition:.2s}
	.au-cc-switch span::before{content:"";position:absolute;width:18px;height:18px;left:3px;top:3px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:.2s}
	.au-cc-switch input:checked + span{background:var(--primary,#171717)}
	.au-cc-switch input:checked + span::before{transform:translateX(18px)}
	.au-cc-switch input:disabled + span{opacity:.6}`;
	document.head.appendChild(s);
}

var AULivePanel = class AULivePanel {
	constructor(page, wrapper, $parent) {
		this.page = page;
		this.wrapper = wrapper;
		this.filter = "all";
		this.query = "";
		this.sort = { key: "state", dir: 1 };
		this.live = true;
		this.data = null;
		this.e = (s) => frappe.utils.escape_html(s == null ? "" : String(s));

		this.liveBtn = page.add_inner_button(__("Pause Live"), () => this.toggleLive());
		$(this.liveBtn).addClass("au-hub-live-only");
		this.$body = $(`
			<div class="au-aup">
				<div class="au-aup-kpis"></div>
				<div class="au-aup-grid">
					<div class="au-aup-card au-aup-online">
						<div class="au-aup-card-h">
							<span>${__("Online now")}</span>
							<span class="au-aup-live"><i></i><span>${__("Live")}</span></span>
							<span class="spacer"></span>
							<input type="text" class="form-control input-xs au-aup-q" placeholder="${__("Search user or page…")}">
							<button class="btn btn-xs btn-default au-aup-csv" hidden>${__("Export")}</button>
							<select class="form-control input-xs au-aup-f">
								<option value="all">${__("All statuses")}</option>
								<option value="active">${__("Active")}</option>
								<option value="idle">${__("Idle")}</option>
								<option value="away">${__("Away")}</option>
							</select>
						</div>
						<div class="au-aup-online-body"></div>
					</div>
					<div class="au-aup-side">
						<div class="au-aup-card au-aup-hourly" style="margin-bottom:16px">
							<div class="au-aup-card-h">${__("Logins by hour (today)")}</div>
							<div class="au-aup-chart"></div>
						</div>
						<div class="au-aup-card au-aup-sessions">
							<div class="au-aup-card-h"><span>${__("Today's sessions")}</span><span class="spacer"></span>
								<a class="small" href="/app/active-user-session">${__("View all")} →</a></div>
							<div class="au-aup-sessions-body"></div>
						</div>
					</div>
				</div>
			</div>`).appendTo($parent);

		this.$body.find(".au-aup-q").on("input", (ev) => {
			this.query = ev.target.value.toLowerCase();
			this.renderOnline();
		});
		this.$body.find(".au-aup-csv").on("click", () => this.exportCsv());
		const f0 = (this.cfg().panel_filter || "All").toLowerCase();
		if (["active", "idle", "away"].includes(f0)) { this.filter = f0; this.$body.find(".au-aup-f").val(f0); }
		this.$body.find(".au-aup-f").on("change", (ev) => {
			this.filter = ev.target.value;
			this.renderKpis();
			this.renderOnline();
		});
	}

	cfg() {
		return (window.auLive && window.auLive.cfg) || frappe.boot.au_access || {};
	}

	start() {
		this.load();
		this.stop();
		const every = (this.cfg().panel_refresh || 15) * 1000;
		this.timer = setInterval(() => this.live && !document.hidden && this.load(), every);
		this.tick = setInterval(() => this.data && this.renderOnline(), 30000);
	}

	stop() {
		clearInterval(this.timer);
		clearInterval(this.tick);
	}

	toggleLive() {
		this.live = !this.live;
		this.liveBtn.text(this.live ? __("Pause Live") : __("Resume Live"));
		this.$body.find(".au-aup-live").toggleClass("off", !this.live).find("span").text(this.live ? __("Live") : __("Paused"));
		if (this.live) this.load();
	}

	load() {
		frappe
			.xcall("active_users.api.get_dashboard")
			.then((d) => {
				this.data = d;
				this.skew = d.server_time - Date.now() / 1000;
				this.renderKpis();
				this.renderOnline();
				this.renderToday();
				this.$body.find(".au-aup-csv").prop("hidden", !(d.is_manager && this.cfg().allow_export));
			})
			.catch(() => {
				this.$body.find(".au-aup-online-body").html(
					`<div class="au-aup-empty">${__("You do not have access to Active Users, or the feature is turned off.")}</div>`
				);
			});
	}

	dur(sec) {
		return window.auLive ? window.auLive.dur(sec) : Math.round(sec / 60) + "m";
	}

	renderKpis() {
		const s = this.data.summary;
		const t = this.data.today;
		const k = (key, label, value, color, hint, filter) => `
			<button class="btn-reset au-aup-kpi ${filter && this.filter === filter ? "on" : ""}" style="--k:${color}" data-k="${key}" ${filter ? `data-filter="${filter}"` : ""}>
				<div class="v">${value}</div><div class="l">${label}</div>${hint ? `<div class="h">${hint}</div>` : ""}
			</button>`;
		const pct = (n) => (s.online ? Math.round((n / s.online) * 100) + "%" : "–");
		let html =
			k("online", __("Online now"), s.online, "#171717", __("click to show all"), "all") +
			k("active", __("Active"), s.active, "#16a34a", pct(s.active) + " " + __("of online"), "active") +
			k("idle", __("Idle"), s.idle, "#d97706", pct(s.idle) + " " + __("of online"), "idle") +
			k("away", __("Away"), s.away, "#64748b", __("tab in background"), "away") +
			k("peak", __("Peak today"), this.data.peak_today || s.online, "#7c3aed", __("most online at once"));
		if (t) {
			html +=
				k("logins", __("Logins today"), t.logins, "#0891b2", __("{0} unique users", [t.unique_users])) +
				k("avg", __("Avg session"), t.avg_minutes ? this.dur(t.avg_minutes * 60) : "–", "#db2777", __("closed sessions today"));
		}
		const $k = this.$body.find(".au-aup-kpis").html(html);
		$k.find("[data-filter]").on("click", (ev) => {
			this.filter = $(ev.currentTarget).attr("data-filter");
			this.$body.find(".au-aup-f").val(this.filter);
			this.renderKpis();
			this.renderOnline();
		});
		$k.find('[data-k="logins"],[data-k="avg"]').on("click", () => frappe.set_route("List", "Active User Session"));
	}

	rows() {
		const rank = { active: 3, idle: 2, away: 1 };
		const q = this.query;
		let rows = this.data.users.filter((u) => {
			if (this.filter !== "all" && u.state !== this.filter) return false;
			return !q || [u.full_name, u.user, u.page].some((x) => (x || "").toLowerCase().includes(q));
		});
		const { key, dir } = this.sort;
		rows.sort((a, b) => {
			let x, y;
			if (key === "state") { x = rank[a.state]; y = rank[b.state]; return (y - x) * dir || (a.full_name || "").localeCompare(b.full_name || ""); }
			if (key === "name") { x = a.full_name || ""; y = b.full_name || ""; return x.localeCompare(y) * dir; }
			if (key === "online") { x = a.online_since || 0; y = b.online_since || 0; return (x - y) * dir; }
			if (key === "activity") { x = a.last_input || 0; y = b.last_input || 0; return (y - x) * dir; }
			return 0;
		});
		return rows;
	}

	renderOnline() {
		const e = this.e;
		const cfg = this.cfg();
		const full = this.data.level === "Full";
		const std = this.data.level !== "Basic";
		const now = Date.now() / 1000 + (this.skew || 0);
		const rows = this.rows();
		const svg = (n) => (window.auLive ? window.auLive.svg(n) : "");
		const pill = (u) => {
			const st = u.editing ? "editing" : u.state;
			const label = u.editing ? __("Editing") : { active: __("Active"), idle: __("Idle"), away: __("Away") }[u.state];
			return `<span class="au-au-state s-${st}">${label}</span>`;
		};
		const th = (key, label) => `<th data-sort="${key}">${label}${this.sort.key === key ? (this.sort.dir > 0 ? " ↓" : " ↑") : ""}</th>`;
		if (!rows.length) {
			this.$body.find(".au-aup-online-body").html(`<div class="au-aup-empty">${__("No users match.")}</div>`);
			return;
		}
		const body = rows
			.map((u) => {
				const devs = (u.sessions || [])
					.map((s) => `<span class="au-au-dev">${svg(s.device === "Mobile" ? "phone" : s.device === "Tablet" ? "tablet" : "desktop")}${e(s.browser)} · ${e(s.os)}</span>`)
					.join(" ");
				const ips = [...new Set((u.sessions || []).map((s) => s.ip).filter(Boolean))].join(", ");
				const acts = [];
				if (u.route && u.route.length && !u.is_self) acts.push(`<button class="btn btn-xs btn-default" data-a="go" data-u="${e(u.user)}" title="${__("Open their page")}">${svg("arrow")}</button>`);
				if (cfg.allow_messaging && !u.is_self) acts.push(`<button class="btn btn-xs btn-default" data-a="msg" data-u="${e(u.user)}" title="${__("Message")}">${svg("chat")}</button>`);
				if (cfg.allow_force_logout && !u.is_self) acts.push(`<button class="btn btn-xs btn-default text-danger" data-a="out" data-u="${e(u.user)}" title="${__("Force logout")}">${svg("logout")}</button>`);
				return `<tr>
					<td><div class="au-aup-user"><span class="au-au-av">${frappe.avatar(u.user, "avatar-small", u.full_name, u.image || null)}<i class="au-au-dot s-${u.state}"></i></span>
						<div><b>${e(u.full_name)}${u.is_self ? ` <span class="au-au-you">${__("You")}</span>` : ""}</b><small>${e(u.user)}</small></div></div></td>
					<td>${pill(u)}</td>
					${std ? `<td>${e(u.page || "")}</td><td>${u.online_since ? this.dur(now - u.online_since) : ""}</td>
						<td>${u.last_input ? (now - u.last_input < 60 ? __("just now") : __("{0} ago", [this.dur(now - u.last_input)])) : ""}</td>
						<td>${u.tabs || 1}</td>` : ""}
					${full ? `<td>${devs}</td><td>${e(ips)}</td>` : ""}
					<td><div class="au-aup-actions">${acts.join("")}</div></td>
				</tr>`;
			})
			.join("");
		const $t = this.$body.find(".au-aup-online-body").html(`
			<div style="overflow-x:auto"><table class="au-aup-table">
				<thead><tr>${th("name", __("User"))}${th("state", __("Status"))}
				${std ? `<th>${__("Current page")}</th>${th("online", __("Online for"))}${th("activity", __("Last activity"))}<th>${__("Tabs")}</th>` : ""}
				${full ? `<th>${__("Devices")}</th><th>${__("IP")}</th>` : ""}<th></th></tr></thead>
				<tbody>${body}</tbody></table></div>`);
		$t.find("th[data-sort]").on("click", (ev) => {
			const key = $(ev.currentTarget).attr("data-sort");
			this.sort = { key, dir: this.sort.key === key ? -this.sort.dir : 1 };
			this.renderOnline();
		});
		$t.find("[data-a]").on("click", (ev) => this.act($(ev.currentTarget).attr("data-a"), $(ev.currentTarget).attr("data-u")));
	}

	act(a, user) {
		const u = this.data.users.find((x) => x.user === user) || { user, full_name: user };
		if (a === "go") return frappe.set_route(u.route);
		if (a === "msg") {
			return frappe.prompt(
				{ fieldname: "message", fieldtype: "Small Text", label: __("Message"), reqd: 1 },
				(v) => frappe.xcall("active_users.api.send_message", { user, message: v.message }).then(() =>
					frappe.show_alert({ message: __("Message sent"), indicator: "green" })
				),
				__("Message {0}", [u.full_name]),
				__("Send")
			);
		}
		if (a === "out") {
			frappe.confirm(__("Force logout <b>{0}</b> from all devices?", [this.e(u.full_name)]), () =>
				frappe.xcall("active_users.api.force_logout", { user }).then(() => {
					frappe.show_alert({ message: __("{0} has been logged out", [u.full_name]), indicator: "orange" });
					this.load();
				})
			);
		}
	}

	exportCsv() {
		const rows = this.rows();
		const head = [__("User"), __("Full Name"), __("Status"), __("Current page"), __("Online for (minutes)"), __("Tabs"), __("Devices")];
		const now = Date.now() / 1000 + (this.skew || 0);
		const q = (v) => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"';
		const lines = [head.map(q).join(",")].concat(rows.map((u) => [u.user, u.full_name, u.editing ? "editing" : u.state, u.page || "",
			u.online_since ? Math.round((now - u.online_since) / 60) : "", u.tabs || 1,
			(u.sessions || []).map((s) => `${s.device} ${s.browser} ${s.os}`).join(" | ")].map(q).join(",")));
		const blob = new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
		const a = document.createElement("a");
		a.href = URL.createObjectURL(blob);
		a.download = "active-users-" + frappe.datetime.now_datetime().replace(/[: ]/g, "-") + ".csv";
		document.body.appendChild(a); a.click(); a.remove();
	}

	renderToday() {
		const t = this.data.today;
		const $side = this.$body.find(".au-aup-side");
		if (!t) {
			$side.hide();
			this.$body.find(".au-aup-grid").css("grid-template-columns", "1fr");
			return;
		}
		$side.show();
		const labels = [...Array(24).keys()].map((h) => (h < 10 ? "0" : "") + h);
		const $chart = this.$body.find(".au-aup-chart");
		const sig = t.hourly.join(",");
		if (this._sig !== sig) {
			this._sig = sig;
			$chart.empty();
			try {
				new frappe.Chart($chart[0], {
					type: "bar",
					height: 180,
					colors: ["#525252"],
					data: { labels, datasets: [{ name: __("Logins"), values: t.hourly }] },
					axisOptions: { xIsSeries: 1 },
					barOptions: { spaceRatio: 0.35 },
				});
			} catch (err) {
				$chart.html(`<div class="au-aup-empty">${t.logins} ${__("logins today")}</div>`);
			}
		}
		const e = this.e;
		const ind = { Active: "green", "Logged Out": "gray", Expired: "orange", "Forced Logout": "red" };
		const rows = (t.sessions || []).slice(0, 25).map((r) => `
			<tr>
				<td><b>${e(r.full_name || r.user)}</b><br><small class="text-muted">${e(r.device || "")} · ${e(r.browser || "")}</small></td>
				<td>${frappe.datetime.str_to_user(r.login_time).split(" ").slice(1).join(" ")}</td>
				<td>${this.dur((r.duration_minutes || 0) * 60)}</td>
				<td><span class="indicator-pill ${ind[r.status] || "gray"}">${__(r.status)}</span></td>
			</tr>`).join("");
		this.$body.find(".au-aup-sessions-body").html(rows
			? `<div style="overflow-x:auto"><table class="au-aup-table"><thead><tr><th>${__("User")}</th><th>${__("Login")}</th><th>${__("Duration")}</th><th>${__("Status")}</th></tr></thead><tbody>${rows}</tbody></table></div>`
			: `<div class="au-aup-empty">${__("No logins yet today")}</div>`);
	}
};
