/* Active Users – Calculator for every DocType.
 * Built from the original "Sales Order" floating calculator client script, with:
 *  - a safe expression parser (no Function/eval), percent, leading zeros, ÷ ×
 *  - insert result into / take value from the last clicked number field
 *  - memory, +Tax / −Tax, history, copy, themes, drag (mouse + touch), remembered position
 *  - all behaviour driven by "Desk Calculator Settings" */
(function () {
	"use strict";
	if (window.auCalc) return;

	const C = (window.auCalc = {
		cfg: null,
		el: null,
		memory: 0,
		target: null,
		lastRouteKey: null,
		started: false,
	});

	const NUM_TYPES = ["Currency", "Float", "Int", "Percent"];
	const POS_KEY = "au_calc_pos";
	const HIST_KEY = "au_calc_history";
	const MEM_KEY = "au_calc_memory";
	const e = (s) => frappe.utils.escape_html(s == null ? "" : String(s));
	const A = () => C.activeCfg || C.cfg || {}; // settings of the open window (preview may differ)

	/* ======================================================= safe parser
	 * expr   := term (("+"|"-") term)*
	 * term   := factor (("*"|"/") factor)*
	 * factor := ("+"|"-") factor | primary "%"?
	 * primary:= number | "(" expr ")"
	 * a ± b%  => a ± a*b/100  (desk calculator rule);  a × b% => a*b/100 */
	function evaluate(src) {
		const s = String(src || "")
			.replace(/[×x]/g, "*")
			.replace(/÷/g, "/")
			.replace(/,/g, "")
			.replace(/\s+/g, "");
		if (!s) return { empty: true };
		if (/[^0-9.+\-*/()%]/.test(s)) throw new Error("bad");
		let i = 0;
		const peek = () => s[i];
		const take = () => s[i++];

		function number() {
			const start = i;
			while (i < s.length && /[0-9.]/.test(s[i])) i++;
			const t = s.slice(start, i);
			if (!t || t === "." || (t.match(/\./g) || []).length > 1) throw new Error("bad");
			return parseFloat(t);
		}
		function primary() {
			if (peek() === "(") {
				take();
				const v = expr();
				if (peek() === ")") take(); // tolerate a missing closing bracket while typing
				return v.value;
			}
			return number();
		}
		function factor() {
			const c = peek();
			if (c === "-") { take(); const f = factor(); return { value: -f.value, pct: f.pct }; }
			if (c === "+") { take(); return factor(); }
			const v = primary();
			if (peek() === "%") { take(); return { value: v / 100, pct: true }; }
			return { value: v, pct: false };
		}
		function term() {
			let left = factor();
			while (peek() === "*" || peek() === "/") {
				const op = take();
				const right = factor();
				if (op === "*") left = { value: left.value * right.value, pct: false };
				else {
					if (right.value === 0) throw new Error("div0");
					left = { value: left.value / right.value, pct: false };
				}
			}
			return left;
		}
		function expr() {
			let left = term();
			while (peek() === "+" || peek() === "-") {
				const op = take();
				const right = term();
				const delta = right.pct ? left.value * right.value : right.value;
				left = { value: op === "+" ? left.value + delta : left.value - delta, pct: false };
			}
			return left;
		}
		// allow a trailing operator while typing: "12+" -> 12
		const trimmed = s.replace(/[+\-*/]+$/, "");
		if (!trimmed) return { empty: true };
		const full = s;
		let out;
		try {
			i = 0;
			out = expr();
			if (i < full.length) throw new Error("bad");
		} catch (err) {
			if (err.message === "div0") throw err;
			if (trimmed === full) throw err;
			// retry without the trailing operator
			return evaluate(trimmed);
		}
		if (!isFinite(out.value)) throw new Error("bad");
		return { value: Math.round(out.value * 1e10) / 1e10 };
	}
	C.evaluate = evaluate;

	function fmt(v) {
		const cfg = A() || {};
		return Number(v).toLocaleString(undefined, {
			maximumFractionDigits: cfg.decimals == null ? 2 : cfg.decimals,
			useGrouping: !!cfg.grouping,
		});
	}

	/* ======================================================= eligibility */
	function route() {
		try {
			return (frappe.get_route() || []).map((x) => (x == null ? "" : String(x)));
		} catch (err) {
			return [];
		}
	}

	function doctypeAllowed(dt) {
		const cfg = C.cfg;
		if (!dt) return false;
		const listed = (cfg.doctypes || []).includes(dt);
		if (cfg.apply_to === "Selected DocTypes Only") return listed;
		if (cfg.apply_to === "All Except Selected") return !listed;
		return true;
	}

	/* ======================================================= toolbar buttons */
	function styleButton($b) {
		const cfg = C.cfg;
		$b.addClass("au-calc-btn");
		if (cfg.button_icon && !$b.find(".au-calc-ico").length) {
			$b.prepend(
				'<svg class="au-calc-ico" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="2" width="16" height="20" rx="2"/><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h.01M12 19h4"/></svg>'
			);
		}
		if (cfg.group) return; // dropdown items keep menu styling
		if (cfg.button_style === "Gradient") {
			$b.removeClass("btn-default").addClass("au-calc-btn-gradient");
			$b.css({ "--lau-c1": cfg.color1, "--lau-c2": cfg.color2 });
		} else if (cfg.button_style === "Theme Primary") {
			$b.removeClass("btn-default").addClass("btn-primary");
		}
	}

	function ensureButton(page, adder) {
		if (!page || !page.wrapper) return;
		if (page.wrapper.find(".au-calc-btn").length) return;
		const $b = adder();
		if ($b && $b.length) styleButton($b);
	}

	function syncButtons() {
		const cfg = C.cfg;
		const r = route();
		if (!cfg || !cfg.enabled) {
			$(".au-calc-btn").remove();
			return;
		}
		// Form view
		if (cfg.on_form && r[0] === "Form" && window.cur_frm && cur_frm.doctype === r[1] && doctypeAllowed(r[1]) && cur_frm.page) {
			const frm = cur_frm;
			ensureButton(frm.page, () => frm.add_custom_button(__(cfg.label), () => open(), cfg.group ? __(cfg.group) : undefined));
		}
		// List / Report view
		if (cfg.on_list && r[0] === "List" && window.cur_list && cur_list.doctype === r[1] && doctypeAllowed(r[1]) && cur_list.page) {
			const page = cur_list.page;
			ensureButton(page, () => (cfg.group ? page.add_inner_button(__(cfg.label), () => open(), __(cfg.group)) : page.add_inner_button(__(cfg.label), () => open())));
		}
		// Query / script reports
		if (cfg.on_report && r[0] === "query-report" && frappe.query_report && frappe.query_report.page) {
			const page = frappe.query_report.page;
			ensureButton(page, () => (cfg.group ? page.add_inner_button(__(cfg.label), () => open(), __(cfg.group)) : page.add_inner_button(__(cfg.label), () => open())));
		}
		// close when leaving if configured
		const key = r.slice(0, 3).join("/");
		if (key !== C.lastRouteKey) {
			if (C.lastRouteKey !== null && !cfg.keep_open) close();
			C.lastRouteKey = key;
		}
	}

	/* ======================================================= navbar icon + floating button */
	function syncLaunchers() {
		const cfg = C.cfg;
		const want = cfg && cfg.enabled;
		// navbar
		let nav = document.querySelector(".au-calc-nav");
		if (want && cfg.navbar) {
			if (!nav) {
				const navs = Array.from(document.querySelectorAll("header.navbar .navbar-nav, .navbar .navbar-nav"));
				const host = navs.find((n) => n.querySelector(".dropdown-notifications")) || navs[navs.length - 1];
				if (host) {
					nav = document.createElement("li");
					nav.className = "nav-item au-calc-nav";
					nav.innerHTML = `<button type="button" class="btn-reset nav-link au-calc-navbtn" title="${e(__(cfg.label))}">
						<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="4" y="2" width="16" height="20" rx="3"/><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h.01M12 19h4"/></svg></button>`;
					nav.querySelector("button").addEventListener("click", (ev) => {
						ev.preventDefault();
						toggle();
					});
					const notif = host.querySelector(".dropdown-notifications");
					const li = notif ? notif.closest("li") || notif : null;
					if (li && li.parentElement === host) host.insertBefore(nav, li);
					else host.insertBefore(nav, host.firstChild);
				}
			}
		} else if (nav) nav.remove();
		// floating action button
		let fab = document.querySelector(".au-calc-fab");
		if (want && cfg.fab) {
			if (!fab) {
				fab = document.createElement("button");
				fab.type = "button";
				fab.className = "au-calc-fab";
				fab.title = __(cfg.label);
				fab.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><rect x="4" y="2" width="16" height="20" rx="3"/><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h.01M12 19h4"/></svg>';
				fab.addEventListener("click", toggle);
				document.body.appendChild(fab);
			}
			fab.style.setProperty("--lau-c1", cfg.color1);
			fab.style.setProperty("--lau-c2", cfg.color2);
		} else if (fab) fab.remove();
	}

	/* ======================================================= field targeting */
	function controlInfo(input) {
		const ctrl = input && input.closest && input.closest(".frappe-control");
		if (!ctrl) return null;
		const type = ctrl.getAttribute("data-fieldtype");
		if (!NUM_TYPES.includes(type)) return null;
		const fieldname = ctrl.getAttribute("data-fieldname") || "";
		let label = "";
		const lab = ctrl.querySelector(".control-label, label");
		if (lab) label = lab.textContent.trim();
		if (!label) {
			const col = input.closest("[data-fieldname]");
			const grid = input.closest(".grid-row");
			if (grid && col) {
				const head = grid.closest(".form-grid") && grid.closest(".form-grid").querySelector(`.grid-heading-row [data-fieldname="${fieldname}"]`);
				label = head ? head.textContent.trim() : "";
			}
		}
		return { input, fieldname, label: label || fieldname.replace(/_/g, " "), type };
	}

	function trackFocus() {
		document.addEventListener(
			"focusin",
			(ev) => {
				const t = ev.target;
				if (!t || t.tagName !== "INPUT" || (C.el && C.el.contains(t))) return;
				const info = controlInfo(t);
				if (!info) return;
				C.target = info;
				updateTarget();
			},
			true
		);
	}

	function readNumber(input) {
		const raw = String(input.value || "").trim();
		if (!raw) return null;
		// strip currency symbols / letters, keep digits, separators, minus
		let s = raw.replace(/[^0-9.,\-]/g, "");
		const numberFormat = (frappe.boot && frappe.boot.sysdefaults && frappe.boot.sysdefaults.number_format) || "#,###.##";
		if (/^#\.###,##/.test(numberFormat)) s = s.replace(/\./g, "").replace(",", ".");
		else s = s.replace(/,/g, "");
		const n = parseFloat(s);
		return isNaN(n) ? null : n;
	}

	function insertIntoTarget() {
		const t = C.target;
		const res = currentValue();
		if (!t || !document.body.contains(t.input)) {
			frappe.show_alert({ message: __("Click a number field on the form first"), indicator: "orange" }, 4);
			return;
		}
		if (res == null) return;
		const input = t.input;
		input.focus();
		input.value = String(res);
		input.dispatchEvent(new Event("input", { bubbles: true }));
		input.dispatchEvent(new Event("change", { bubbles: true }));
		input.blur();
		input.classList.add("au-calc-flash");
		setTimeout(() => input.classList.remove("au-calc-flash"), 900);
		frappe.show_alert({ message: __("{0} set to {1}", [e(t.label), fmt(res)]), indicator: "green" }, 3);
	}

	function pickFromTarget() {
		const t = C.target;
		if (!t || !document.body.contains(t.input)) {
			frappe.show_alert({ message: __("Click a number field on the form first"), indicator: "orange" }, 4);
			return;
		}
		const n = readNumber(t.input);
		if (n == null) {
			frappe.show_alert({ message: __("{0} is empty", [e(t.label)]), indicator: "orange" }, 3);
			return;
		}
		appendValue(n);
	}

	function updateTarget() {
		if (!C.el) return;
		const box = C.el.querySelector(".au-calc-target");
		if (!box) return;
		const t = C.target && document.body.contains(C.target.input) ? C.target : null;
		box.textContent = t ? __("Field: {0}", [t.label]) : __("Click a number field to link it");
		box.classList.toggle("on", !!t);
	}

	/* ======================================================= window */
	function keyHtml(k, label, cls) {
		return `<button type="button" data-k="${k}" class="l-btn ${cls || ""}">${label}</button>`;
	}

	function buildHtml(cfg) {
		const extra = [];
		if (cfg.memory) {
			extra.push(keyHtml("MC", "MC", "l-btn-mem"), keyHtml("MR", "MR", "l-btn-mem"), keyHtml("M+", "M+", "l-btn-mem"), keyHtml("M-", "M−", "l-btn-mem"));
		}
		if (cfg.tax) {
			extra.push(keyHtml("TAX+", "+" + e(cfg.tax_label), "l-btn-tax"), keyHtml("TAX-", "−" + e(cfg.tax_label), "l-btn-tax"));
		}
		if (cfg.insert) extra.push(keyHtml("INS", "⤵ " + __("Insert"), "l-btn-field"));
		if (cfg.pick) extra.push(keyHtml("PICK", "⤴ " + __("Take"), "l-btn-field"));
		const extraRows = extra.length ? `<div class="au-calc-extra">${extra.join("")}</div>` : "";
		return `
			<div class="luxe-border-wrap">
				<div class="luxe-header">
					<div class="luxe-title"><span class="luxe-dot"></span>${e(__(cfg.label)).toUpperCase()}<span class="au-calc-m" title="${__("Memory")}"></span></div>
					<div class="luxe-controls">
						${cfg.history ? `<span class="luxe-hist" title="${__("History")}">&#128339;</span>` : ""}
						<span class="luxe-min" title="${__("Minimise")}">—</span>
						<span class="luxe-close" title="${__("Close")} (Esc)">✕</span>
					</div>
				</div>
				<div class="luxe-body">
					<div class="luxe-display">
						<textarea class="luxe-input" placeholder="0" rows="1" spellcheck="false" ${cfg.typing ? "" : "readonly"}></textarea>
						<div class="luxe-result-wrap">
							<input type="text" class="luxe-result" placeholder="0" readonly ${cfg.copy ? `title="${__("Click to copy")}"` : ""} />
						</div>
						<div class="au-calc-note"></div>
					</div>
					${cfg.insert || cfg.pick ? `<div class="au-calc-target"></div>` : ""}
					${extraRows}
					<div class="luxe-grid">
						${keyHtml("C", "AC", "l-btn-alt")}${keyHtml("BS", "⌫", "l-btn-alt")}${cfg.percent ? keyHtml("%", "%", "l-btn-alt") : keyHtml("(", "(", "l-btn-alt")}${keyHtml("/", "÷", "l-btn-op")}
						${keyHtml("7", "7")}${keyHtml("8", "8")}${keyHtml("9", "9")}${keyHtml("*", "×", "l-btn-op")}
						${keyHtml("4", "4")}${keyHtml("5", "5")}${keyHtml("6", "6")}${keyHtml("-", "−", "l-btn-op")}
						${keyHtml("1", "1")}${keyHtml("2", "2")}${keyHtml("3", "3")}${keyHtml("+", "+", "l-btn-op")}
						${keyHtml("0", "0")}${keyHtml(".", ".")}${cfg.percent ? keyHtml("()", "( )", "l-btn-alt") : keyHtml(")", ")", "l-btn-alt")}${keyHtml("=", "=", "l-btn-equal")}
					</div>
					<div class="au-calc-history" hidden></div>
				</div>
			</div>`;
	}

	function themeClass(cfg) {
		return "au-calc-theme-" + String(cfg.theme || "Luxe Dark (Original)").toLowerCase().replace(/\(.*\)/, "").trim().replace(/[^a-z0-9]+/g, "-");
	}

	function applyLook(el, cfg) {
		el.className = "au-calc " + themeClass(cfg) + " au-calc-keys-" + String(cfg.key_size || "Normal").toLowerCase();
		if (cfg.animated_border) el.classList.add("au-calc-animated");
		el.style.width = cfg.width + "px";
		el.style.zIndex = cfg.on_top ? "1070" : "1030";
		if (cfg.accent) el.style.setProperty("--lc-accent", cfg.accent);
		else el.style.removeProperty("--lc-accent");
		if (cfg.accent2 || cfg.accent) el.style.setProperty("--lc-accent-2", cfg.accent2 || cfg.accent);
		else el.style.removeProperty("--lc-accent-2");
	}

	function placeWindow(el, cfg) {
		const w = cfg.width;
		const h = el.offsetHeight || 460;
		let pos = null;
		if (cfg.remember_position) {
			try { pos = JSON.parse(localStorage.getItem(POS_KEY) || "null"); } catch (err) {}
		}
		if (!pos) {
			const m = 24, top = 70;
			const map = {
				"Top Right": { left: window.innerWidth - w - m, top },
				"Top Left": { left: m, top },
				"Bottom Right": { left: window.innerWidth - w - m, top: window.innerHeight - h - m },
				"Bottom Left": { left: m, top: window.innerHeight - h - m },
				Center: { left: (window.innerWidth - w) / 2, top: (window.innerHeight - h) / 2 },
			};
			pos = map[cfg.start] || map["Top Right"];
		}
		setPos(el, pos.left, pos.top);
	}

	function setPos(el, left, top) {
		const maxL = Math.max(0, window.innerWidth - el.offsetWidth - 4);
		const maxT = Math.max(0, window.innerHeight - 48);
		el.style.left = Math.min(Math.max(4, left), maxL) + "px";
		el.style.top = Math.min(Math.max(4, top), maxT) + "px";
		el.style.right = "auto";
		el.style.bottom = "auto";
	}

	function makeDraggable(el) {
		const header = el.querySelector(".luxe-header");
		let sx, sy, sl, st, active = false;
		const move = (ev) => {
			if (!active) return;
			setPos(el, sl + (ev.clientX - sx), st + (ev.clientY - sy));
		};
		const up = () => {
			if (!active) return;
			active = false;
			el.classList.remove("au-calc-dragging");
			window.removeEventListener("pointermove", move);
			window.removeEventListener("pointerup", up);
			window.removeEventListener("pointercancel", up);
			if (A().remember_position) {
				try { localStorage.setItem(POS_KEY, JSON.stringify({ left: parseFloat(el.style.left), top: parseFloat(el.style.top) })); } catch (err) {}
			}
		};
		header.addEventListener("pointerdown", (ev) => {
			if (ev.target.closest(".luxe-controls")) return;
			active = true;
			const r = el.getBoundingClientRect();
			sx = ev.clientX; sy = ev.clientY; sl = r.left; st = r.top;
			el.classList.add("au-calc-dragging");
			window.addEventListener("pointermove", move);
			window.addEventListener("pointerup", up);
			window.addEventListener("pointercancel", up);
			ev.preventDefault();
		});
	}

	/* ======================================================= maths actions */
	function currentValue() {
		const input = C.el && C.el.querySelector(".luxe-input");
		if (!input) return null;
		try {
			const r = evaluate(input.value);
			return r.empty ? null : r.value;
		} catch (err) {
			return null;
		}
	}

	function update() {
		const input = C.el.querySelector(".luxe-input");
		const result = C.el.querySelector(".luxe-result");
		try {
			const r = evaluate(input.value);
			result.value = r.empty ? "" : fmt(r.value);
			result.classList.remove("err");
		} catch (err) {
			result.value = err.message === "div0" ? __("Cannot divide by 0") : "···";
			result.classList.add("err");
		}
	}

	function setNote(text) {
		const n = C.el.querySelector(".au-calc-note");
		if (n) n.textContent = text || "";
	}

	function appendValue(n) {
		const input = C.el.querySelector(".luxe-input");
		const v = String(n);
		if (input.value && /[0-9.)%]$/.test(input.value)) input.value += "+";
		input.value += n < 0 ? "(" + v + ")" : v;
		update();
	}

	function commit() {
		const input = C.el.querySelector(".luxe-input");
		const expr = input.value;
		let r;
		try { r = evaluate(expr); } catch (err) { return; }
		if (r.empty) return;
		input.value = String(r.value);
		update();
		setNote(expr + " =");
		if (A().history && expr !== String(r.value)) addHistory(expr, r.value);
	}

	function press(k) {
		const input = C.el.querySelector(".luxe-input");
		const cfg = A();
		setNote("");
		switch (k) {
			case "C": input.value = ""; break;
			case "BS": input.value = input.value.slice(0, -1); break;
			case "=": commit(); break;
			case "()": {
				const open = (input.value.match(/\(/g) || []).length;
				const closed = (input.value.match(/\)/g) || []).length;
				input.value += open > closed && /[0-9)%]$/.test(input.value) ? ")" : "(";
				break;
			}
			case "MC": C.memory = 0; saveMemory(); break;
			case "MR": if (C.memory) appendValue(C.memory); break;
			case "M+": case "M-": {
				const v = currentValue();
				if (v != null) { C.memory += k === "M+" ? v : -v; saveMemory(); setNote(__("Memory: {0}", [fmt(C.memory)])); }
				break;
			}
			case "TAX+": case "TAX-": {
				const v = currentValue();
				if (v == null) break;
				const rate = (cfg.tax_rate || 0) / 100;
				const out = k === "TAX+" ? v * (1 + rate) : v / (1 + rate);
				const rounded = Math.round(out * 1e10) / 1e10;
				const tax = Math.abs(rounded - v);
				input.value = String(rounded);
				setNote((k === "TAX+" ? "+" : "−") + cfg.tax_label + " " + cfg.tax_rate + "%: " + fmt(tax));
				if (cfg.history) addHistory(fmt(v) + (k === "TAX+" ? " + " : " − ") + cfg.tax_label + " " + cfg.tax_rate + "%", rounded);
				break;
			}
			case "INS": commit(); insertIntoTarget(); break;
			case "PICK": pickFromTarget(); break;
			default: input.value += k;
		}
		update();
		if (cfg.typing) input.focus();
	}

	function saveMemory() {
		try { sessionStorage.setItem(MEM_KEY, String(C.memory)); } catch (err) {}
		const m = C.el && C.el.querySelector(".au-calc-m");
		if (m) m.textContent = C.memory ? " · M" : "";
	}

	/* ======================================================= history */
	function getHistory() {
		try { return JSON.parse(localStorage.getItem(HIST_KEY) || "[]"); } catch (err) { return []; }
	}
	function addHistory(expr, value) {
		const list = getHistory();
		list.unshift({ e: String(expr).slice(0, 120), v: value, t: Date.now() });
		try { localStorage.setItem(HIST_KEY, JSON.stringify(list.slice(0, A().history_size || 20))); } catch (err) {}
		renderHistory();
	}
	function renderHistory() {
		const box = C.el && C.el.querySelector(".au-calc-history");
		if (!box || box.hidden) return;
		const list = getHistory();
		box.innerHTML = list.length
			? `<div class="au-calc-hhead"><span>${__("History")}</span><a data-h="clear">${__("Clear")}</a></div>` +
			  list.map((h, i) => `<div class="au-calc-hrow" data-i="${i}"><span>${e(h.e)}</span><b>${fmt(h.v)}</b></div>`).join("")
			: `<div class="au-calc-hempty">${__("No calculations yet")}</div>`;
		box.querySelectorAll(".au-calc-hrow").forEach((row) =>
			row.addEventListener("click", () => {
				const h = list[+row.dataset.i];
				const input = C.el.querySelector(".luxe-input");
				input.value = String(h.v);
				update();
			})
		);
		const clear = box.querySelector('[data-h="clear"]');
		if (clear) clear.addEventListener("click", () => {
			try { localStorage.removeItem(HIST_KEY); } catch (err) {}
			renderHistory();
		});
	}

	/* ======================================================= open / close */
	function open(cfgOverride) {
		const cfg = cfgOverride || C.cfg;
		if (!cfg || (!cfg.enabled && !cfgOverride)) return;
		if (C.el) {
			C.el.style.display = "";
			C.el.classList.remove("pinmx-minimized");
			if (cfgOverride) { close(); return open(cfgOverride); }
			focusInput();
			return;
		}
		const prev = document.getElementById("pinmx-floating-calc");
		if (prev) prev.remove(); // remove the old client-script version if both are active
		const el = document.createElement("div");
		el.id = "au-calc-window";
		C.el = el;
		C.activeCfg = cfg;
		applyLook(el, cfg);
		el.innerHTML = buildHtml(cfg);
		el.style.visibility = "hidden";
		document.body.appendChild(el);
		placeWindow(el, cfg);
		el.style.visibility = "";

		const input = el.querySelector(".luxe-input");
		const result = el.querySelector(".luxe-result");
		el.querySelectorAll(".l-btn").forEach((b) => b.addEventListener("click", () => press(b.getAttribute("data-k"))));
		el.querySelector(".luxe-close").addEventListener("click", close);
		el.querySelector(".luxe-min").addEventListener("click", () => el.classList.toggle("pinmx-minimized"));
		const hist = el.querySelector(".luxe-hist");
		if (hist) hist.addEventListener("click", () => {
			const box = el.querySelector(".au-calc-history");
			box.hidden = !box.hidden;
			renderHistory();
		});
		input.addEventListener("input", () => {
			input.value = input.value.replace(/[^0-9.+\-*/()%×÷x, ]/g, "");
			update();
		});
		input.addEventListener("keydown", (ev) => {
			if (ev.key === "Enter") { ev.preventDefault(); commit(); }
			else if (ev.key === "Escape") { ev.preventDefault(); close(); }
		});
		if (cfg.copy) {
			result.addEventListener("click", () => {
				const v = currentValue();
				if (v == null) return;
				const text = String(v);
				(navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject())
					.then(() => frappe.show_alert({ message: __("Copied {0}", [fmt(v)]), indicator: "green" }, 2))
					.catch(() => { result.select(); try { document.execCommand("copy"); } catch (err) {} });
			});
		}
		makeDraggable(el);
		try { C.memory = parseFloat(sessionStorage.getItem(MEM_KEY) || "0") || 0; } catch (err) { C.memory = 0; }
		saveMemory();
		updateTarget();
		focusInput();
	}

	function focusInput() {
		const input = C.el && C.el.querySelector(".luxe-input");
		if (input && A() && A().typing !== 0) setTimeout(() => input.focus({ preventScroll: true }), 30);
	}

	function close() {
		if (C.el) {
			C.el.remove();
			C.el = null;
		}
		C.activeCfg = null;
	}

	function toggle() {
		if (C.el && C.el.style.display !== "none") close();
		else open();
	}

	C.open = open;
	C.close = close;
	C.toggle = toggle;

	/* ======================================================= shortcut */
	function bindShortcut() {
		document.addEventListener("keydown", (ev) => {
			const cfg = C.cfg;
			if (!cfg || !cfg.enabled || !cfg.shortcut || cfg.shortcut === "None") return;
			if ((ev.key || "").toLowerCase() !== "c") return;
			const want = {
				"Alt+Shift+C": ev.altKey && ev.shiftKey && !ev.ctrlKey && !ev.metaKey,
				"Ctrl+Alt+C": ev.altKey && (ev.ctrlKey || ev.metaKey) && !ev.shiftKey,
				"Alt+C": ev.altKey && !ev.shiftKey && !ev.ctrlKey && !ev.metaKey,
			}[cfg.shortcut];
			if (want) {
				ev.preventDefault();
				toggle();
			}
		});
	}

	/* ======================================================= config + boot */
	function refreshConfig() {
		frappe
			.xcall("active_users.calculator.get_client_config")
			.then((cfg) => {
				const wasOpen = !!C.el;
				C.cfg = cfg || { enabled: 0 };
				$(".au-calc-btn").remove();
				syncLaunchers();
				if (wasOpen) {
					close();
					if (C.cfg.enabled) open();
				}
			})
			.catch(() => {});
	}
	C.refresh = refreshConfig;

	function init() {
		if (C.started || !window.frappe || !frappe.boot || !frappe.session || frappe.session.user === "Guest") return;
		C.started = true;
		C.cfg = frappe.boot.au_calc || { enabled: 0 };
		trackFocus();
		bindShortcut();
		syncLaunchers();
		setInterval(() => {
			try { syncButtons(); } catch (err) {}
		}, 800);
		$(document).on("form-refresh", () => setTimeout(syncButtons, 50));
		$(document).on("toolbar_setup", syncLaunchers);
		window.addEventListener("resize", () => {
			if (C.el) setPos(C.el, parseFloat(C.el.style.left) || 0, parseFloat(C.el.style.top) || 0);
		});
		if (frappe.realtime && frappe.realtime.on) {
			frappe.realtime.on("au_calc_changed", () => setTimeout(refreshConfig, 300 + Math.random() * 1500));
		}
	}

	$(document).on("app_ready", init);
	$(function () {
		setTimeout(init, 1200);
	});
})();
