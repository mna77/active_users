/* Active Users – Active Users (navbar icon, live panel, heartbeat) */
(function () {
	"use strict";
	if (window.auLive) return;

	const API = "active_users.api.";
	const AU = (window.auLive = {
		cfg: null,
		tabId: Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4),
		lastInput: Date.now(),
		lastState: null,
		lastRoute: null,
		lastBeat: 0,
		timer: null,
		watcher: null,
		tracking: false,
		started: false,
		stopped: false,
		paused: false,
		count: 0,
		active: 0,
		seen: new Set(),
		panel: null,
		panelTimer: null,
		data: null,
		filter: "all",
		query: "",
		expanded: null,
		skew: 0,
	});

	const LABEL = { active: __("Active"), idle: __("Idle"), away: __("Away") };
	const e = (s) => frappe.utils.escape_html(s == null ? "" : String(s));

	/* -------------------------------------------------------------- transport */
	function post(method, args) {
		return fetch("/api/method/" + API + method, {
			method: "POST",
			credentials: "same-origin",
			headers: {
				"Content-Type": "application/json",
				Accept: "application/json",
				"X-Frappe-CSRF-Token": frappe.csrf_token || "",
			},
			body: JSON.stringify(args || {}),
		}).then((r) => {
			if (r.status === 401 || r.status === 403) {
				const err = new Error("forbidden");
				err.status = r.status;
				throw err;
			}
			return r.json().then((d) => (d ? d.message : null));
		});
	}

	/* -------------------------------------------------------------- state */
	function state() {
		if (document.hidden) return "away";
		if (Date.now() - AU.lastInput > AU.cfg.idle_after * 1000) return "idle";
		return "active";
	}

	function routeInfo() {
		let route = [];
		try {
			route = (frappe.get_route() || []).map((x) => (x == null ? "" : String(x)));
		} catch (err) {}
		let doctype = "", docname = "", dirty = 0, title = "";
		const view = route[0];
		if (view === "Form") {
			doctype = route[1];
			docname = route[2];
			try {
				if (window.cur_frm && cur_frm.doctype === doctype) {
					docname = cur_frm.docname;
					dirty = cur_frm.is_dirty() ? 1 : 0;
				}
			} catch (err) {}
		} else if (["List", "Report", "Tree", "Kanban", "Calendar", "Gantt", "Image", "Dashboard"].includes(view)) {
			doctype = route[1];
		}
		title = (document.title || "").replace(/\s*[|–-]\s*[^|–-]*$/, "").trim() || document.title;
		return { route: JSON.stringify(route.slice(0, 4)), title, doctype, docname, dirty };
	}

	/* -------------------------------------------------------------- heartbeat */
	function beat() {
		if (!AU.cfg || !AU.cfg.enabled || AU.stopped) return;
		const idleFor = Date.now() - AU.lastInput;
		if (AU.cfg.pause_after && idleFor > AU.cfg.pause_after * 1000) {
			// long inactivity: stop reporting so normal session expiry can work
			AU.paused = true;
			return;
		}
		AU.paused = false;
		AU.lastBeat = Date.now();
		AU.lastState = state();
		const info = routeInfo();
		AU.lastRoute = info.route + "|" + info.dirty;
		post("heartbeat", Object.assign({ tab_id: AU.tabId, state: AU.lastState, idle_for: Math.round(idleFor / 1000) }, info))
			.then(onBeat)
			.catch((err) => {
				if (err && (err.status === 401 || err.status === 403)) stopTracking(true);
			});
	}

	function onBeat(r) {
		if (!r) return;
		if (!r.enabled) {
			AU.cfg.enabled = 0;
			stopTracking();
			renderIcon();
			return;
		}
		AU.count = r.count || 0;
		AU.active = r.active || 0;
		if (r.faces) AU.faces = r.faces;
		if (AU.cfg.version && r.version && r.version !== AU.cfg.version) {
			refreshConfig();
		} else if (!!r.show_icon !== !!AU.cfg.show_icon) {
			AU.cfg.show_icon = r.show_icon;
			renderIcon();
		}
		updateBadge();
		(r.messages || []).forEach(showMessage);
	}

	function schedule() {
		clearTimeout(AU.timer);
		if (!AU.tracking) return;
		let ms = AU.cfg.heartbeat * 1000;
		if (AU.cfg.smart_throttle && (document.hidden || state() === "idle")) ms *= 2;
		AU.timer = setTimeout(() => {
			beat();
			schedule();
		}, ms);
	}

	function soon() {
		// immediate beat on meaningful change, but never more than one per 2 seconds
		if (Date.now() - AU.lastBeat < 2000) return;
		beat();
		schedule();
	}

	function onActivity() {
		const was = AU.lastState;
		const wasPaused = AU.paused;
		AU.lastInput = Date.now();
		if (wasPaused || (was && was !== "active" && !document.hidden)) soon();
	}

	function startTracking() {
		if (AU.tracking || !AU.cfg || !AU.cfg.enabled) return;
		AU.tracking = true;
		AU.stopped = false;
		if (!AU._bound) {
			AU._bound = true;
			let last = 0;
			const throttled = () => {
				const now = Date.now();
				if (now - last > 1000) {
					last = now;
					onActivity();
				}
			};
			["mousemove", "mousedown", "keydown", "wheel", "touchstart", "scroll"].forEach((ev) =>
				window.addEventListener(ev, throttled, { passive: true, capture: true })
			);
			document.addEventListener("visibilitychange", () => {
				if (!document.hidden) AU.lastInput = Date.now();
				soon();
			});
			window.addEventListener("pagehide", leave);
		}
		beat();
		schedule();
		clearInterval(AU.watcher);
		AU.watcher = setInterval(() => {
			if (!AU.tracking || AU.paused) return;
			const info = routeInfo();
			const key = info.route + "|" + info.dirty;
			if (key !== AU.lastRoute || state() !== AU.lastState) soon();
		}, 3000);
	}

	function stopTracking(sessionGone) {
		AU.tracking = false;
		clearTimeout(AU.timer);
		clearInterval(AU.watcher);
		if (sessionGone) AU.stopped = true;
	}

	function leave() {
		if (!AU.tracking || !navigator.sendBeacon) return;
		try {
			const fd = new FormData();
			fd.append("tab_id", AU.tabId);
			fd.append("csrf_token", frappe.csrf_token || "");
			navigator.sendBeacon("/api/method/" + API + "leave", fd);
		} catch (err) {}
	}

	function refreshConfig() {
		frappe
			.xcall(API + "get_client_config")
			.then((cfg) => {
				AU.cfg = cfg || { enabled: 0 };
				if (AU.cfg.enabled) startTracking();
				else stopTracking();
				renderIcon();
				if (AU.panel && AU.panel.classList.contains("open")) loadPanel();
			})
			.catch(() => {});
	}

	/* -------------------------------------------------------------- launcher (v15 navbar, v16 sidebar / dock / top bar, floating) */
	function launcherInner() {
		return `<span class="au-au-ico"><img alt=""></span><span class="au-au-faces"></span><span class="au-au-chip"><i></i><b>0</b></span>
			<span class="au-au-badge hidden"></span><span class="au-au-live"></span>`;
	}
	function bindLauncher(el) {
		el.addEventListener("click", (ev) => {
			ev.preventDefault();
			ev.stopPropagation();
			AU.anchor = el;
			togglePanel();
		});
	}
	function navbarSpot(cfg) {
		const navs = Array.from(document.querySelectorAll("header.navbar .navbar-nav, .navbar .navbar-nav")).filter((n) => n.offsetParent !== null);
		const nav = navs.find((n) => n.querySelector(".dropdown-notifications, .notifications-icon")) || navs[navs.length - 1];
		if (!nav) return false;
		if (nav.querySelector(".au-au-nav")) return true;
		const li = document.createElement("li");
		li.className = "nav-item au-au-nav au-au-launch";
		li.innerHTML = `<button type="button" class="btn-reset nav-link au-au-btn" aria-haspopup="true">${launcherInner()}</button>`;
		bindLauncher(li.querySelector("button"));
		const notif = nav.querySelector(".dropdown-notifications");
		const notifLi = notif ? notif.closest("li") || notif : null;
		if (cfg.position === "First in Navbar" || !notifLi || notifLi.parentElement !== nav) nav.insertBefore(li, nav.firstChild);
		else if (cfg.position === "After Notifications") notifLi.after(li);
		else nav.insertBefore(li, notifLi);
		return true;
	}
	function deskBarSpot() {
		// version 16 home top bar
		const n = document.querySelector(".desktop-navbar .desktop-notifications");
		if (!n) return false;
		if (!n.parentElement.querySelector(".au-au-desk")) {
			const d = document.createElement("div");
			d.className = "au-au-desk au-au-launch";
			d.innerHTML = `<button type="button" class="btn-reset nav-link au-au-btn">${launcherInner()}</button>`;
			bindLauncher(d.querySelector("button"));
			n.parentElement.insertBefore(d, n);
		}
		return true;
	}
	function dockSpot() {
		const util = Array.from(document.querySelectorAll(".dock:not(.hidden) .dock-utilities")).find((x) => x.offsetParent !== null);
		if (!util) return false;
		if (!util.querySelector(".au-au-dock")) {
			const b = document.createElement("button");
			b.className = "dock-item au-au-dock au-au-launch au-au-btn";
			b.innerHTML = launcherInner();
			bindLauncher(b);
			util.appendChild(b);
		}
		return true;
	}
	function sidebarSpot(cfg) {
		const band = Array.from(document.querySelectorAll(".body-sidebar .standard-items-band")).find((x) => x.offsetParent !== null);
		if (!band) return false;
		if (!band.querySelector(".au-au-sb")) {
			const el = document.createElement("div");
			el.className = "sidebar-item-container au-au-sb au-au-launch";
			el.innerHTML = `<div class="standard-sidebar-item"><a class="item-anchor au-au-btn" href="#" role="button">
				<span class="sidebar-item-icon">${launcherInner()}</span><span class="sidebar-item-label">${e(cfg.tooltip)}</span>
				<span class="sidebar-item-suffix"><span class="au-au-sbcount"></span></span></a></div>`;
			bindLauncher(el.querySelector("a"));
			const notif = band.querySelector(".sidebar-notification");
			const host = notif ? notif.closest(".sidebar-item-container") : null;
			if (host && host.nextSibling) band.insertBefore(el, host.nextSibling);
			else band.appendChild(el);
		}
		return true;
	}
	function fabSpot() {
		if (document.querySelector(".au-au-fab")) return true;
		const b = document.createElement("button");
		b.className = "au-au-fab au-au-launch au-au-btn";
		b.innerHTML = launcherInner();
		bindLauncher(b);
		document.body.appendChild(b);
		return true;
	}
	function placeLaunchers() {
		const cfg = AU.cfg;
		const where = cfg.place || "Automatic";
		let placed = false;
		if (where === "Floating Button") return fabSpot();
		if (where === "Navbar" || where === "Automatic") placed = navbarSpot(cfg);
		if (!placed && where !== "Navbar") {
			const top = deskBarSpot();
			const dock = dockSpot();
			const side = dock ? false : sidebarSpot(cfg);
			// one launcher at a time: the dock when it is showing, otherwise the sidebar row
			document.querySelectorAll(".au-au-sb").forEach((x) => (x.style.display = dock ? "none" : ""));
			placed = top || dock || side;
		}
		if (!placed && where === "Navbar") placed = deskBarSpot();
		if (!placed && AU.tries > 12) placed = fabSpot();
		return placed;
	}

	function renderIcon() {
		const cfg = AU.cfg;
		const off = !cfg || !cfg.enabled || !cfg.show_icon || (!cfg.show_on_mobile && window.innerWidth < 768);
		if (off) {
			document.querySelectorAll(".au-au-launch").forEach((x) => x.remove());
			closePanel();
			return;
		}
		AU.tries = (AU.tries || 0) + 1;
		placeLaunchers();
		document.querySelectorAll(".au-au-launch").forEach((li) => {
			const btn = li.classList.contains("au-au-btn") ? li : li.querySelector(".au-au-btn");
			if (!btn) return;
			btn.title = cfg.tooltip + (cfg.shortcut ? " (Ctrl+Shift+U)" : "");
			btn.setAttribute("aria-label", cfg.tooltip);
			const img = li.querySelector(".au-au-ico img");
			if (img && img.getAttribute("src") !== cfg.icon_url) img.src = cfg.icon_url;
			li.classList.toggle("au-au-pulse", !!cfg.pulse);
			li.dataset.style = (cfg.icon_style || "Live Icon").toLowerCase().replace(/ /g, "-");
			li.dataset.badge = (cfg.badge_style || "Number").toLowerCase();
		});
		updateBadge();
	}

	function updateBadge() {
		if (!AU.cfg) return;
		const n = AU.cfg.badge_counts === "Active Only" ? AU.active : AU.count;
		const txt = n > 99 ? "99+" : String(n || 0);
		document.querySelectorAll(".au-au-launch").forEach((li) => {
			const badge = li.querySelector(".au-au-badge");
			if (badge) {
				badge.textContent = AU.cfg.badge_style === "Dot" ? "" : txt;
				badge.classList.toggle("hidden", !AU.cfg.show_badge || !n);
			}
			const chip = li.querySelector(".au-au-chip b");
			if (chip) chip.textContent = txt;
			const sb = li.querySelector(".au-au-sbcount");
			if (sb) sb.textContent = AU.cfg.show_badge && n ? txt : "";
			const live = li.querySelector(".au-au-live");
			if (live) live.classList.toggle("on", AU.active > 0);
			const faces = li.querySelector(".au-au-faces");
			if (faces && AU.cfg.icon_style === "Avatar Stack") {
				const sig = (AU.faces || []).map((f) => f.user).join("|");
				if (faces.dataset.sig !== sig) {
					faces.dataset.sig = sig;
					faces.innerHTML = (AU.faces || []).slice(0, 3).map((f) => frappe.avatar(f.user, "avatar-xs", f.full_name, f.image || null)).join("") ||
						`<img alt="" src="${e(AU.cfg.icon_url)}">`;
				}
			}
		});
	}

	/* -------------------------------------------------------------- panel */
	function ensurePanel() {
		if (AU.panel) return AU.panel;
		const p = document.createElement("div");
		p.className = "au-au-panel";
		p.innerHTML = `
			<div class="au-au-head">
				<div class="au-au-title">
					<img class="au-au-head-ico" alt="">
					<div><div class="au-au-h">${__("Active Users")}</div><div class="au-au-subtitle">${__("Loading…")}</div></div>
				</div>
				<div class="au-au-head-actions">
					<button class="btn-reset au-au-iconbtn" data-act="refresh" title="${__("Refresh")}">${svg("refresh")}</button>
					<button class="btn-reset au-au-iconbtn" data-act="full" title="${__("Open full view")}">${svg("expand")}</button>
				</div>
			</div>
			<div class="au-au-stats"></div>
			<div class="au-au-search"><span>${svg("search")}</span><input type="text" placeholder="${__("Search name or page…")}"></div>
			<div class="au-au-list"></div>
			<div class="au-au-foot"><span class="au-au-updated"></span><a class="au-au-loglink" data-act="log">${__("Session log")}</a></div>`;
		document.body.appendChild(p);
		p.addEventListener("click", (ev) => ev.stopPropagation());
		p.querySelector('[data-act="refresh"]').addEventListener("click", () => loadPanel(true));
		p.querySelector('[data-act="full"]').addEventListener("click", () => {
			closePanel();
			frappe.set_route("active-users-hub", "live");
		});
		p.querySelector('[data-act="log"]').addEventListener("click", () => {
			closePanel();
			frappe.set_route("List", "Active User Session");
		});
		p.querySelector(".au-au-search input").addEventListener("input", (ev) => {
			AU.query = ev.target.value.toLowerCase();
			renderList();
		});
		document.addEventListener("click", () => closePanel());
		document.addEventListener("keydown", (ev) => {
			if (ev.key === "Escape") closePanel();
		});
		window.addEventListener("resize", () => AU.panel && AU.panel.classList.contains("open") && positionPanel());
		AU.panel = p;
		return p;
	}

	function positionPanel() {
		const p = AU.panel;
		const anchor = (AU.anchor && AU.anchor.isConnected && AU.anchor.offsetParent !== null && AU.anchor) ||
			Array.from(document.querySelectorAll(".au-au-launch")).find((x) => x.offsetParent !== null);
		if (!p) return;
		const widths = { Compact: 340, Normal: 400, Wide: 480 };
		const w = Math.min(widths[AU.cfg.panel_width] || 400, window.innerWidth - 16);
		p.style.width = w + "px";
		if (!anchor) {
			p.style.top = "60px";
			p.style.left = window.innerWidth - w - 16 + "px";
			return;
		}
		const r = anchor.getBoundingClientRect();
		const maxH = window.innerHeight - 16;
		if (r.right < window.innerWidth * 0.35 && r.left < 300) {
			// launcher in the left sidebar / dock: open beside it
			p.style.left = Math.min(r.right + 10, window.innerWidth - w - 8) + "px";
			p.style.top = Math.max(8, Math.min(r.top - 10, maxH - Math.min(p.offsetHeight || 560, maxH))) + "px";
		} else if (r.top > window.innerHeight * 0.6) {
			// floating button at the bottom: open above it
			p.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w)) + "px";
			p.style.top = Math.max(8, r.top - Math.min(p.offsetHeight || 560, maxH) - 10) + "px";
		} else {
			p.style.top = r.bottom + 8 + "px";
			p.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w + 24)) + "px";
		}
	}

	function togglePanel() {
		const p = ensurePanel();
		if (p.classList.contains("open")) closePanel();
		else openPanel();
	}

	function openPanel() {
		if (!AU.cfg || !AU.cfg.show_icon) return;
		const p = ensurePanel();
		p.querySelector(".au-au-head-ico").src = AU.cfg.icon_url;
		p.querySelector(".au-au-loglink").style.display = AU.cfg.is_manager && AU.cfg.keep_session_log ? "" : "none";
		p.querySelector(".au-au-search").hidden = !AU.cfg.panel_search;
		if (!AU.filterSet) {
			AU.filterSet = true;
			const f0 = (AU.cfg.panel_filter || "All").toLowerCase();
			AU.filter = ["active", "idle", "away"].includes(f0) ? f0 : "all";
		}
		p.classList.add("open");
		positionPanel();
		loadPanel();
		clearInterval(AU.panelTimer);
		AU.panelTimer = setInterval(() => loadPanel(), AU.cfg.panel_refresh * 1000);
		if (AU.cfg.panel_search) setTimeout(() => p.querySelector(".au-au-search input").focus({ preventScroll: true }), 50);
	}

	function closePanel() {
		if (!AU.panel) return;
		AU.panel.classList.remove("open");
		clearInterval(AU.panelTimer);
	}

	function loadPanel(spin) {
		const p = ensurePanel();
		if (spin) p.querySelector('[data-act="refresh"]').classList.add("spin");
		post("get_active_users")
			.then((d) => {
				if (!d) return;
				AU.data = d;
				AU.skew = d.server_time - Date.now() / 1000;
				AU.count = d.summary.online;
				AU.active = d.summary.active;
				updateBadge();
				renderStats();
				renderList();
				p.querySelector(".au-au-updated").textContent = __("Updated {0}", [new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })]);
			})
			.catch(() => {
				p.querySelector(".au-au-list").innerHTML = `<div class="au-au-empty">${__("Could not load active users.")}</div>`;
			})
			.finally(() => setTimeout(() => p.querySelector('[data-act="refresh"]').classList.remove("spin"), 400));
	}

	function renderStats() {
		const s = AU.data.summary;
		const p = AU.panel;
		const tile = (key, label, n) =>
			`<button class="btn-reset au-au-stat s-${key} ${AU.filter === key ? "on" : ""}" data-filter="${key}"><b>${n}</b><span>${label}</span></button>`;
		p.querySelector(".au-au-stats").innerHTML =
			tile("all", __("Online"), s.online) +
			tile("active", LABEL.active, s.active) +
			tile("idle", LABEL.idle, s.idle) +
			tile("away", LABEL.away, s.away);
		p.querySelectorAll(".au-au-stat").forEach((b) =>
			b.addEventListener("click", () => {
				AU.filter = AU.filter === b.dataset.filter ? "all" : b.dataset.filter;
				renderStats();
				renderList();
			})
		);
		const peak = AU.data.peak_today ? " · " + __("peak {0}", [AU.data.peak_today]) : "";
		p.querySelector(".au-au-subtitle").textContent = __("{0} online · {1} active", [s.online, s.active]) + peak;
	}

	function rowsFiltered() {
		const q = AU.query;
		return (AU.data ? AU.data.users : []).filter((u) => {
			if (AU.filter !== "all" && u.state !== AU.filter) return false;
			if (!q) return true;
			return (u.full_name || "").toLowerCase().includes(q) || (u.user || "").toLowerCase().includes(q) || (u.page || "").toLowerCase().includes(q);
		});
	}

	function sortRows(rows) {
		const rank = { active: 3, idle: 2, away: 1 };
		const by = AU.cfg.panel_sort || "Status";
		const name = (a, b) => (a.full_name || "").localeCompare(b.full_name || "");
		return rows.slice().sort((a, b) => {
			if (a.is_self !== b.is_self) return a.is_self ? 1 : -1;
			if (by === "Name") return name(a, b);
			if (by === "Online Longest") return (a.online_since || 9e12) - (b.online_since || 9e12) || name(a, b);
			if (by === "Most Recent Activity") return (b.last_input || 0) - (a.last_input || 0) || name(a, b);
			return rank[b.state] - rank[a.state] || name(a, b);
		});
	}

	function renderList() {
		const list = AU.panel.querySelector(".au-au-list");
		const rows = sortRows(rowsFiltered());
		if (!rows.length) {
			list.innerHTML = `<div class="au-au-empty">${svg("users")}<div>${AU.query || AU.filter !== "all" ? __("No users match.") : __("Nobody else is online right now.")}</div></div>`;
			return;
		}
		if (AU.cfg.panel_group) {
			list.innerHTML = ["active", "idle", "away"].map((st) => {
				const g = rows.filter((u) => u.state === st);
				return g.length ? `<div class="au-au-group">${LABEL[st]} · ${g.length}</div>` + g.map(rowHtml).join("") : "";
			}).join("");
		} else list.innerHTML = rows.map(rowHtml).join("");
		list.querySelectorAll(".au-au-row").forEach((row) => {
			row.addEventListener("click", (ev) => {
				if (ev.target.closest("[data-a]")) return;
				AU.expanded = AU.expanded === row.dataset.user ? null : row.dataset.user;
				renderList();
			});
		});
		list.querySelectorAll("[data-a]").forEach((b) => b.addEventListener("click", (ev) => action(ev, b)));
	}

	function rowHtml(u) {
		const now = Date.now() / 1000 + AU.skew;
		const st = u.editing ? "editing" : u.state;
		const stLabel = u.editing ? __("Editing") : LABEL[u.state];
		const meta = [];
		if (u.online_since && AU.cfg.panel_time) meta.push(__("Online {0}", [dur(now - u.online_since)]));
		if (u.state !== "active" && u.last_input) meta.push(__("inactive {0}", [dur(now - u.last_input)]));
		if (u.tabs > 1) meta.push(__("{0} tabs", [u.tabs]));
		let devices = "";
		if (u.sessions && u.sessions.length && AU.cfg.panel_device) {
			devices = u.sessions
				.map((s) => `<span class="au-au-dev" title="${e(s.ip || "")}">${svg(s.device === "Mobile" ? "phone" : s.device === "Tablet" ? "tablet" : "desktop")}${e(s.browser)} · ${e(s.os)}${s.ip ? ` · ${e(s.ip)}` : ""}</span>`)
				.join("");
		}
		const open = AU.expanded === u.user;
		const canGo = u.route && u.route.length && !u.is_self;
		const actions = open
			? `<div class="au-au-actions">
				${canGo ? `<button class="btn btn-xs btn-default" data-a="go" data-user="${e(u.user)}">${svg("arrow")} ${__("Open their page")}</button>` : ""}
				${AU.cfg.allow_open_profile || u.is_self ? `<button class="btn btn-xs btn-default" data-a="profile" data-user="${e(u.user)}">${svg("user")} ${__("Profile")}</button>` : ""}
				${AU.cfg.allow_messaging && !u.is_self ? `<button class="btn btn-xs btn-default" data-a="msg" data-user="${e(u.user)}">${svg("chat")} ${__("Message")}</button>` : ""}
				${AU.cfg.allow_force_logout && !u.is_self ? `<button class="btn btn-xs btn-danger" data-a="logout" data-user="${e(u.user)}">${svg("logout")} ${__("Force logout")}</button>` : ""}
			</div>`
			: "";
		return `
			<div class="au-au-row ${open ? "open" : ""}" data-user="${e(u.user)}">
				<div class="au-au-av">${frappe.avatar(u.user, "avatar-medium", u.full_name, u.image || null)}<i class="au-au-dot s-${u.state}"></i></div>
				<div class="au-au-info">
					<div class="au-au-name">${e(u.full_name || u.user)}${u.is_self ? ` <span class="au-au-you">${__("You")}</span>` : ""}</div>
					${u.page && AU.cfg.panel_page ? `<div class="au-au-page">${svg(u.editing ? "pencil" : "doc")}<span>${e(u.page)}</span></div>` : ""}
					${meta.length ? `<div class="au-au-meta">${meta.join(" · ")}</div>` : ""}
					${devices ? `<div class="au-au-devs">${devices}</div>` : ""}
				</div>
				<span class="au-au-state s-${st}">${stLabel}</span>
			</div>${actions}`;
	}

	function findUser(user) {
		return (AU.data ? AU.data.users : []).find((u) => u.user === user);
	}

	function action(ev, b) {
		ev.stopPropagation();
		const user = b.dataset.user;
		const u = findUser(user) || { user, full_name: user };
		const a = b.dataset.a;
		if (a === "go") {
			closePanel();
			frappe.set_route(u.route);
		} else if (a === "profile") {
			closePanel();
			frappe.set_route("Form", "User", user);
		} else if (a === "msg") {
			sendMessageDialog(u);
		} else if (a === "logout") {
			frappe.confirm(
				__("Force logout <b>{0}</b> from all devices? Any unsaved work in their open forms will be lost.", [e(u.full_name)]),
				() =>
					frappe.xcall(API + "force_logout", { user }).then(() => {
						frappe.show_alert({ message: __("{0} has been logged out", [u.full_name]), indicator: "orange" });
						loadPanel(true);
					})
			);
		}
	}

	function sendMessageDialog(u) {
		const d = new frappe.ui.Dialog({
			title: __("Message {0}", [u.full_name]),
			fields: [
				{ fieldname: "message", fieldtype: "Small Text", label: __("Message"), reqd: 1 },
				{ fieldtype: "HTML", options: `<div class="text-muted small">${__("Pops up on their screen immediately (or on their next heartbeat).")}</div>` },
			],
			primary_action_label: __("Send"),
			primary_action(v) {
				frappe.xcall(API + "send_message", { user: u.user, message: v.message }).then(() => {
					d.hide();
					frappe.show_alert({ message: __("Message sent"), indicator: "green" });
				});
			},
		});
		d.show();
	}

	function showMessage(m) {
		if (!m || !m.id || AU.seen.has(m.id)) return;
		AU.seen.add(m.id);
		frappe.msgprint({
			title: __("Message from {0}", [e(m.from_name || m.from)]),
			message: e(m.message).replace(/\n/g, "<br>"),
			indicator: "blue",
		});
	}

	/* -------------------------------------------------------------- utils */
	function dur(sec) {
		sec = Math.max(0, Math.round(sec));
		if (sec < 60) return __("<1m");
		const m = Math.floor(sec / 60);
		if (m < 60) return m + "m";
		const h = Math.floor(m / 60);
		if (h < 24) return h + "h " + (m % 60) + "m";
		return Math.floor(h / 24) + "d " + (h % 24) + "h";
	}

	function svg(name) {
		const p = {
			refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/>',
			expand: '<path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/>',
			search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
			users: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0"/><path d="M16 4a4 4 0 0 1 0 8M22 21a7 7 0 0 0-4-6.3"/>',
			doc: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/>',
			pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
			desktop: '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M8 21h8M12 17v4"/>',
			phone: '<rect x="7" y="2" width="10" height="20" rx="2"/><path d="M11 18h2"/>',
			tablet: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M11 18h2"/>',
			arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
			user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
			chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
			logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
		}[name] || "";
		return `<svg class="au-au-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
	}

	/* -------------------------------------------------------------- realtime */
	function bindRealtime() {
		if (!frappe.realtime || !frappe.realtime.on) return;
		frappe.realtime.on("au_access_message", showMessage);
		frappe.realtime.on("au_access_config_changed", () => setTimeout(refreshConfig, 500 + Math.random() * 2000));
		frappe.realtime.on("au_access_force_logout", (d) => {
			stopTracking(true);
			frappe.msgprint({
				title: __("Signed out"),
				message: __("You have been logged out by {0}.", [e((d && d.by) || __("an administrator"))]),
				indicator: "orange",
			});
			setTimeout(() => (window.location.href = "/login"), 3000);
		});
		frappe.realtime.on("au_access_presence_event", (d) => {
			if (!AU.cfg || !AU.cfg.notify_login_logout || !d) return;
			frappe.show_alert({
				message: d.event === "login" ? __("{0} logged in", [e(d.full_name)]) : __("{0} logged out", [e(d.full_name)]),
				indicator: d.event === "login" ? "green" : "gray",
			}, 5);
			if (AU.cfg.notify_sound) chime(d.event === "login");
			if (AU.panel && AU.panel.classList.contains("open")) loadPanel();
		});
	}

	function chime(up) {
		try {
			const C = window.AudioContext || window.webkitAudioContext;
			AU.ac = AU.ac || new C();
			const o = AU.ac.createOscillator(), g = AU.ac.createGain(), t = AU.ac.currentTime;
			o.type = "sine";
			o.frequency.setValueAtTime(up ? 660 : 520, t);
			o.frequency.exponentialRampToValueAtTime(up ? 990 : 390, t + 0.18);
			g.gain.setValueAtTime(0.0001, t);
			g.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
			g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
			o.connect(g).connect(AU.ac.destination);
			o.start(t);
			o.stop(t + 0.4);
		} catch (err) {
			/* no audio */
		}
	}

	function bindShortcut() {
		document.addEventListener("keydown", (ev) => {
			if (!AU.cfg || !AU.cfg.shortcut || !AU.cfg.show_icon) return;
			if ((ev.ctrlKey || ev.metaKey) && ev.shiftKey && (ev.key === "U" || ev.key === "u")) {
				ev.preventDefault();
				togglePanel();
			}
		});
	}

	/* -------------------------------------------------------------- boot */
	function init() {
		if (AU.started) return;
		if (!window.frappe || !frappe.boot || !frappe.session || frappe.session.user === "Guest") return;
		AU.started = true;
		AU.cfg = frappe.boot.au_access || { enabled: 0 };
		bindRealtime();
		bindShortcut();
		if (AU.cfg.enabled) startTracking();
		renderIcon();
		// the version 16 sidebar and dock are drawn after the page loads
		[600, 1500, 3500].forEach((ms) => setTimeout(renderIcon, ms));
	}

	AU.open = openPanel;
	AU.refreshConfig = refreshConfig;
	AU.dur = dur;
	AU.svg = svg;

	$(document).on("app_ready", init);
	$(document).on("toolbar_setup", () => AU.started && renderIcon());
	$(document).on("page-change", () => AU.started && setTimeout(renderIcon, 150));
	window.addEventListener("resize", () => {
		clearTimeout(AU.rz);
		AU.rz = setTimeout(() => AU.started && renderIcon(), 300);
	});
	$(function () {
		setTimeout(init, 1200);
	});
})();
