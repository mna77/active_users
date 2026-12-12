/* Active Users – Login Page Theme loader.
 * Runs on every website page but exits immediately unless this is the login page
 * (or the admin theme preview page). */
(function () {
	"use strict";

	var body = document.body;
	if (!body) return;
	var dataPath = (body.getAttribute("data-path") || "").replace(/^\/+|\/+$/g, "");
	var path = (location.pathname || "").replace(/\/+$/, "");
	var isLogin =
		dataPath === "login" || dataPath === "login-preview" || path === "/login" || path === "/login-preview";
	if (!isLogin) return;
	if (window.__fsLoginThemeStarted) return;
	window.__fsLoginThemeStarted = true;

	var BRAND_WORDS = /\b(frappe|erpnext)\b/gi;

	function ready(fn) {
		if (document.readyState !== "loading") fn();
		else document.addEventListener("DOMContentLoaded", fn);
	}

	function el(tag, cls, html) {
		var e = document.createElement(tag);
		if (cls) e.className = cls;
		if (html != null) e.innerHTML = html;
		return e;
	}

	function esc(s) {
		return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
			return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
		});
	}

	function greeting() {
		var h = new Date().getHours();
		if (h < 5) return "Good night";
		if (h < 12) return "Good morning";
		if (h < 17) return "Good afternoon";
		return "Good evening";
	}

	function clockParts() {
		var d = new Date();
		var time = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
		var date = d.toLocaleDateString([], { weekday: "long", day: "numeric", month: "long" });
		return { time: time, date: date };
	}

	/* --------------------------------------------------------------- layout */
	function markChain() {
		var section = document.querySelector('section[class*="for-"]');
		if (!section) return null;
		var node = section.parentElement;
		var top = null;
		while (node && node !== body) {
			node.classList.add("au-lt-chain");
			top = node;
			node = node.parentElement;
		}
		if (top) {
			top.classList.remove("au-lt-chain");
			top.classList.add("au-lt-main");
		}
		return top;
	}

	function buildBackground(cfg) {
		var bg = el("div", "au-lt-bg");
		var decor = cfg.decor || [];
		if (decor.indexOf("blobs") > -1) {
			bg.appendChild(el("div", "au-blob b1"));
			bg.appendChild(el("div", "au-blob b2"));
			bg.appendChild(el("div", "au-blob b3"));
		}
		if (decor.indexOf("waves") > -1) {
			var wave = function (cls, d) {
				return (
					'<svg class="' + cls + '" viewBox="0 0 2880 320" preserveAspectRatio="none">' +
					'<path d="' + d + '"/></svg>'
				);
			};
			var d1 = "M0,192L120,176C240,160,480,128,720,138.7C960,149,1200,203,1440,197.3C1680,192,1920,128,2160,117.3C2400,107,2640,149,2760,170.7L2880,192L2880,320L0,320Z";
			var d2 = "M0,256L120,234.7C240,213,480,171,720,170.7C960,171,1200,213,1440,229.3C1680,245,1920,235,2160,213.3C2400,192,2640,160,2760,144L2880,128L2880,320L0,320Z";
			var d3 = "M0,288L160,272C320,256,640,224,960,229.3C1280,235,1600,277,1920,282.7C2240,288,2560,256,2720,240L2880,224L2880,320L0,320Z";
			bg.appendChild(el("div", "au-waves", wave("w1", d1) + wave("w2", d2) + wave("w3", d3)));
		}
		if (decor.indexOf("shapes") > -1) {
			var kinds = ["circle", "square", "tri", "dot", "plus", "circle", "square", "dot", "plus", "tri", "circle", "dot"];
			kinds.forEach(function (k, i) {
				var s = el("div", "au-shape " + k);
				var size = 18 + ((i * 37) % 46);
				s.style.width = size + "px";
				s.style.height = size + "px";
				s.style.left = ((i * 83) % 96) + "%";
				s.style.top = ((i * 47 + 9) % 92) + "%";
				s.style.animationDelay = -i * 1.7 + "s";
				s.style.animationDuration = 12 + (i % 5) * 3 + "s";
				bg.appendChild(s);
			});
		}
		if (decor.indexOf("rings") > -1) {
			[340, 520, 720, 940].forEach(function (size, i) {
				var r = el("div", "au-ring");
				r.style.width = size + "px";
				r.style.height = size + "px";
				r.style.animationDuration = 26 + i * 12 + "s";
				if (i % 2) r.style.animationDirection = "reverse";
				bg.appendChild(r);
			});
		}
		if (decor.indexOf("skyline") > -1) bg.appendChild(skyline());
		if (decor.indexOf("paper") > -1) bg.insertAdjacentHTML("beforeend", paperLayers());
		body.insertBefore(bg, body.firstChild);
		if (decor.indexOf("particles") > -1) particles(bg, cfg);
	}

	function particles(host, cfg) {
		var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		var canvas = el("canvas", "au-particles");
		host.appendChild(canvas);
		var ctx = canvas.getContext("2d");
		if (!ctx) return;
		var dpr = Math.min(window.devicePixelRatio || 1, 2);
		var pts = [];
		var w, h;
		function color(hex, a) {
			var m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(hex || "");
			if (!m) return "rgba(148,197,255," + a + ")";
			return "rgba(" + parseInt(m[1], 16) + "," + parseInt(m[2], 16) + "," + parseInt(m[3], 16) + "," + a + ")";
		}
		function resize() {
			w = canvas.clientWidth;
			h = canvas.clientHeight;
			canvas.width = w * dpr;
			canvas.height = h * dpr;
			ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
			var n = Math.min(110, Math.round((w * h) / 14000));
			pts = [];
			for (var i = 0; i < n; i++) {
				pts.push({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - 0.5) * 0.35, vy: (Math.random() - 0.5) * 0.35, r: Math.random() * 1.6 + 0.6 });
			}
		}
		var mouse = { x: -999, y: -999 };
		window.addEventListener("mousemove", function (e) { mouse.x = e.clientX; mouse.y = e.clientY; });
		function frame() {
			ctx.clearRect(0, 0, w, h);
			for (var i = 0; i < pts.length; i++) {
				var p = pts[i];
				if (!reduce) {
					p.x += p.vx;
					p.y += p.vy;
					if (p.x < 0 || p.x > w) p.vx *= -1;
					if (p.y < 0 || p.y > h) p.vy *= -1;
				}
				ctx.beginPath();
				ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
				ctx.fillStyle = "rgba(255,255,255,0.85)";
				ctx.fill();
				for (var j = i + 1; j < pts.length; j++) {
					var q = pts[j];
					var dx = p.x - q.x, dy = p.y - q.y;
					var dist = dx * dx + dy * dy;
					if (dist < 16000) {
						ctx.strokeStyle = color(j % 2 ? cfg.primary : cfg.accent, (1 - dist / 16000) * 0.45);
						ctx.lineWidth = 0.7;
						ctx.beginPath();
						ctx.moveTo(p.x, p.y);
						ctx.lineTo(q.x, q.y);
						ctx.stroke();
					}
				}
				var mdx = p.x - mouse.x, mdy = p.y - mouse.y;
				var md = mdx * mdx + mdy * mdy;
				if (md < 26000) {
					ctx.strokeStyle = color(cfg.accent, (1 - md / 26000) * 0.6);
					ctx.beginPath();
					ctx.moveTo(p.x, p.y);
					ctx.lineTo(mouse.x, mouse.y);
					ctx.stroke();
				}
			}
			if (!reduce && cfg.animations) requestAnimationFrame(frame);
		}
		resize();
		window.addEventListener("resize", resize);
		frame();
	}

	/* --------------------------------------------------------------- v2 decorations */
	function skyline() {
		var w = 1600, h = 320, x = 0, svg = "";
		var seed = 7;
		var rnd = function () { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
		var windows = "";
		while (x < w) {
			var bw = 40 + Math.floor(rnd() * 70), bh = 80 + Math.floor(rnd() * 210);
			svg += '<rect x="' + x + '" y="' + (h - bh) + '" width="' + bw + '" height="' + bh + '" fill="#111827"/>';
			for (var wy = h - bh + 12; wy < h - 14; wy += 16) {
				for (var wx = x + 8; wx < x + bw - 10; wx += 13) {
					if (rnd() > 0.62) {
						windows += '<rect class="au-win" style="animation-delay:-' + (rnd() * 6).toFixed(1) + 's" x="' + wx + '" y="' + wy + '" width="5" height="7" rx="1"/>';
					}
				}
			}
			x += bw + 4 + Math.floor(rnd() * 8);
		}
		var wrap = el("div", "au-skyline");
		wrap.innerHTML =
			'<div class="au-moon"></div><div class="au-stars"></div>' +
			'<svg viewBox="0 0 ' + w + " " + h + '" preserveAspectRatio="xMidYMax slice"><g>' + svg + '</g><g class="au-wins">' + windows + "</g></svg>";
		return wrap;
	}

	function paperLayers() {
		var top = "M0,0 L1440,0 L1440,90 C1200,150 980,40 720,90 C460,140 240,60 0,110 Z";
		var top2 = "M0,0 L1440,0 L1440,50 C1180,110 900,10 640,60 C380,110 200,30 0,70 Z";
		var b1 = "M0,120 C240,60 480,150 720,110 C960,70 1200,150 1440,100 L1440,320 L0,320 Z";
		var b2 = "M0,190 C300,130 520,230 800,180 C1080,130 1260,210 1440,170 L1440,320 L0,320 Z";
		var b3 = "M0,250 C260,210 560,290 860,250 C1100,220 1300,280 1440,250 L1440,320 L0,320 Z";
		return (
			'<svg class="au-paper-top" viewBox="0 0 1440 160" preserveAspectRatio="none"><path class="p1" d="' + top + '"/><path class="p2" d="' + top2 + '"/></svg>' +
			'<svg class="au-paper-bot" viewBox="0 0 1440 320" preserveAspectRatio="none"><path class="p1" d="' + b1 + '"/><path class="p2" d="' + b2 + '"/><path class="p3" d="' + b3 + '"/></svg>'
		);
	}

	var FLOAT_SPOTS = {
		center: [
			{ l: 5, t: 14, r: -7, d: 0.6 }, { l: 78, t: 10, r: 6, d: 0.9 }, { l: 3, t: 58, r: 5, d: 1.1 },
			{ l: 80, t: 56, r: -5, d: 0.7 }, { l: 16, t: 80, r: -3, d: 0.5 }, { l: 68, t: 80, r: 4, d: 0.8 },
			{ l: 18, t: 34, r: 4, d: 0.4 }, { l: 70, t: 33, r: -4, d: 0.45 }, { l: 40, t: 86, r: 2, d: 0.3 }, { l: 42, t: 2, r: -2, d: 0.3 },
		],
		panel: [
			{ l: 8, t: 50, r: -6, d: 0.9 }, { l: 50, t: 44, r: 5, d: 0.6 }, { l: 22, t: 70, r: 3, d: 1.1 },
			{ l: 58, t: 68, r: -4, d: 0.7 }, { l: 62, t: 22, r: 6, d: 0.4 }, { l: 4, t: 26, r: -3, d: 0.5 },
		],
		banner: [
			{ l: 62, t: 16, r: -5, d: 0.8 }, { l: 80, t: 34, r: 6, d: 1 }, { l: 52, t: 46, r: 3, d: 0.6 }, { l: 74, t: 2, r: -2, d: 0.5 },
		],
	};

	function floaters(cfg, host, where, extraClass) {
		var list = cfg.floaters || [];
		if (!host || !list.length) return;
		var spots = FLOAT_SPOTS[where] || FLOAT_SPOTS.center;
		var motion = "au-motion-" + String(cfg.floating_motion || "Gentle Float").toLowerCase().replace(/\s+/g, "-");
		var layer = el("div", "au-floaters au-floaters-" + where + " " + motion + (extraClass ? " " + extraClass : ""));
		list.slice(0, spots.length).forEach(function (f, i) {
			var sp = spots[i];
			var fig = el("figure", "au-floater");
			fig.style.left = sp.l + "%";
			fig.style.top = sp.t + "%";
			fig.style.setProperty("--r", sp.r + "deg");
			fig.style.setProperty("--depth", sp.d);
			fig.style.setProperty("--delay", -(i * 1.7) + "s");
			fig.innerHTML =
				'<div class="au-floater-in"><img src="' + esc(f.src) + '" alt="" loading="lazy" draggable="false">' +
				(f.caption ? "<figcaption>" + f.caption + "</figcaption>" : "") + "</div>";
			layer.appendChild(fig);
		});
		host.appendChild(layer);
		if (cfg.floating_parallax && cfg.animations && !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches)) {
			window.addEventListener("mousemove", function (e) {
				var x = (e.clientX / window.innerWidth - 0.5) * 2;
				var y = (e.clientY / window.innerHeight - 0.5) * 2;
				layer.style.setProperty("--px", (x * 18).toFixed(1) + "px");
				layer.style.setProperty("--py", (y * 14).toFixed(1) + "px");
			});
		}
	}

	function chips(cfg, host) {
		var items = (cfg.features || []).slice(0, 3);
		if (!host || !items.length) return;
		var spots = [{ l: 8, t: 30 }, { l: 46, t: 56 }, { l: 12, t: 74 }];
		var layer = el("div", "au-chips");
		items.forEach(function (t, i) {
			var c = el("div", "au-chip", '<i>&#10003;</i><span>' + t + "</span>");
			c.style.left = spots[i].l + "%";
			c.style.top = spots[i].t + "%";
			c.style.animationDelay = -(i * 2.1) + "s";
			layer.appendChild(c);
		});
		host.appendChild(layer);
	}

	function buildBanner(cfg) {
		var b = el(
			"div",
			"au-lt-hero",
			'<div class="au-lt-hero-text">' +
				(cfg.show_greeting ? '<span class="au-lt-greeting">' + greeting() + "</span>" : "") +
				"<h1>" + esc(cfg.tagline || cfg.brand_title) + "</h1>" +
				((cfg.features || []).length ? "<p>" + cfg.features.slice(0, 3).join(" &middot; ") + "</p>" : "") +
				"</div>"
		);
		body.insertBefore(b, body.firstChild);
		floaters(cfg, b, "banner");
	}

	function bentoHtml(cfg) {
		var c = clockParts();
		var imgs = (cfg.floaters || []).slice(0, 2);
		var feats = (cfg.features || []).slice(0, 4);
		var icons = ["&#9889;", "&#128202;", "&#128737;", "&#9729;"];
		var html =
			'<div class="au-bento">' +
			'<div class="au-tile au-tile-hero"><div class="au-lt-brand-top"><img src="' + esc(cfg.logo) + '" alt=""><span>' + esc(cfg.brand_title) + "</span></div>" +
			"<h1>" + esc(cfg.tagline || cfg.brand_title) + "</h1></div>" +
			'<div class="au-tile au-tile-clock">' + (cfg.show_greeting ? '<span class="au-lt-greeting">' + greeting() + "</span>" : "") +
			"<b data-au-time>" + c.time + "</b><span data-au-date>" + c.date + "</span></div>";
		if (imgs[0]) html += '<div class="au-tile au-tile-img"><img src="' + esc(imgs[0].src) + '" alt=""></div>';
		feats.forEach(function (f, i) {
			html += '<div class="au-tile au-tile-feat"><i>' + icons[i % icons.length] + "</i><span>" + f + "</span></div>";
		});
		if (imgs[1]) html += '<div class="au-tile au-tile-img au-tile-wide"><img src="' + esc(imgs[1].src) + '" alt=""></div>';
		html += '<div class="au-tile au-tile-foot">' + esc(cfg.footer_text || "") + "</div></div>";
		return html;
	}

	function buildBrandPanel(cfg) {
		var features = (cfg.features || [])
			.map(function (f) { return "<li><i>&#10003;</i><span>" + f + "</span></li>"; })
			.join("");
		var c = clockParts();
		var html =
			'<div class="au-lt-brand-art"></div>' +
			'<div class="au-lt-brand-top"><img src="' + esc(cfg.logo) + '" alt=""><span>' + esc(cfg.brand_title) + "</span></div>" +
			'<div class="au-lt-brand-mid">' +
			(cfg.show_greeting ? '<span class="au-lt-greeting">' + greeting() + "</span>" : "") +
			'<h1 class="au-lt-brand-tag">' + esc(cfg.tagline || cfg.brand_title) + "</h1>" +
			(features ? '<ul class="au-lt-features">' + features + "</ul>" : "") +
			"</div>" +
			'<div class="au-lt-brand-bot">' +
			(cfg.show_clock ? '<div class="au-lt-clock"><b data-au-time>' + c.time + "</b><span data-au-date>" + c.date + "</span></div>" : "<div></div>") +
			'<div class="au-lt-brand-foot">' + esc(cfg.footer_text || "") + "</div>" +
			"</div>";
		var decor = cfg.decor || [];
		if (decor.indexOf("bento") > -1) html = bentoHtml(cfg);
		var aside = el("aside", "au-lt-brand", html);
		body.insertBefore(aside, body.firstChild);
		var art = aside.querySelector(".au-lt-brand-art") || aside;
		if (decor.indexOf("chips") > -1) chips(cfg, art);
		if (decor.indexOf("floaters") > -1) floaters(cfg, art, "panel", decor.indexOf("chips") > -1 ? "au-floaters-few" : "");
	}

	function buildTopbarFooter(cfg) {
		var c = clockParts();
		var top = el(
			"div",
			"au-lt-topbar",
			'<div class="au-lt-chip"><img src="' + esc(cfg.logo) + '" alt=""><span>' + esc(cfg.brand_title) + "</span></div>" +
				(cfg.show_clock ? '<div class="au-lt-clock"><b data-au-time>' + c.time + "</b><span data-au-date>" + c.date + "</span></div>" : "")
		);
		body.appendChild(top);

		var secure =
			cfg.connection && location.protocol === "https:"
				? '<span class="au-lt-secure"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg>Secure connection</span>'
				: "";
		var foot = el("div", "au-lt-footer", "<span>" + esc(cfg.footer_text || "") + "</span>" + secure);
		body.appendChild(foot);
	}

	function startClock() {
		setInterval(function () {
			var c = clockParts();
			document.querySelectorAll("[data-au-time]").forEach(function (n) { n.textContent = c.time; });
			document.querySelectorAll("[data-au-date]").forEach(function (n) { n.textContent = c.date; });
		}, 15000);
	}

	/* --------------------------------------------------------------- card */
	function cleanBrandText(node, brand) {
		if (!node) return;
		var walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT, null);
		var t;
		while ((t = walker.nextNode())) {
			if (BRAND_WORDS.test(t.nodeValue)) t.nodeValue = t.nodeValue.replace(BRAND_WORDS, brand);
			BRAND_WORDS.lastIndex = 0;
		}
	}

	function enhanceCards(cfg) {
		document.querySelectorAll('section[class*="for-"]').forEach(function (section) {
			var head = section.querySelector(".page-card-head");
			if (head) {
				var logo = head.querySelector(".app-logo, img");
				if (logo) {
					logo.setAttribute("src", cfg.logo);
					logo.removeAttribute("srcset");
				}
				cleanBrandText(head, cfg.brand_title);
			}
			cleanBrandText(section.querySelector(".social-logins"), cfg.brand_title);
		});

		var login = document.querySelector("section.for-login");
		if (!login) return;
		var head = login.querySelector(".page-card-head");
		if (head) {
			var h4 = head.querySelector("h4, h3, h2");
			if (h4) {
				h4.innerHTML =
					(cfg.show_greeting ? '<span class="au-lt-greeting">' + greeting() + "</span>" : "") + esc(cfg.welcome_heading);
				if (cfg.welcome_subtext && !head.querySelector(".au-lt-sub")) {
					h4.insertAdjacentHTML("afterend", '<p class="au-lt-sub">' + esc(cfg.welcome_subtext) + "</p>");
				}
			}
		}
		if (cfg.notice) {
			var n = el(
				"div",
				"au-lt-notice au-lt-notice-" + cfg.notice.style,
				'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="flex:0 0 18px;margin-top:1px"><circle cx="12" cy="12" r="10"/><path d="M12 8v5M12 16h.01"/></svg><div>' +
					String(cfg.notice.text).replace(/\n/g, "<br>") + "</div>"
			);
			var form = login.querySelector("form") || login.querySelector(".page-card");
			if (form) form.parentNode.insertBefore(n, form);
		}
	}

	/* --------------------------------------------------------------- helpers */
	function passwordHelpers(cfg) {
		document.querySelectorAll('section[class*="for-"] input[type="password"]').forEach(function (input) {
			var wrap = input.parentElement;
			if (cfg.password_toggle && wrap && !wrap.querySelector(".toggle-password, .au-lt-eye")) {
				var eye = el("button", "au-lt-eye", "Show");
				eye.type = "button";
				eye.setAttribute("aria-label", "Show password");
				eye.addEventListener("click", function () {
					var show = input.type === "password";
					input.type = show ? "text" : "password";
					eye.textContent = show ? "Hide" : "Show";
					input.focus();
				});
				wrap.appendChild(eye);
			}
			if (cfg.caps_lock) {
				var warn = el(
					"div",
					"au-lt-caps",
					'<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 4 4 13h5v7h6v-7h5z"/></svg>Caps Lock is on'
				);
				(wrap.parentElement || wrap).appendChild(warn);
				var check = function (e) {
					if (e.getModifierState) warn.classList.toggle("show", e.getModifierState("CapsLock"));
				};
				input.addEventListener("keyup", check);
				input.addEventListener("keydown", check);
				input.addEventListener("blur", function () { warn.classList.remove("show"); });
			}
		});
	}

	function rememberEmail(cfg) {
		if (!cfg.remember_email) return;
		var KEY = "au_last_login_email";
		var input = document.getElementById("login_email");
		if (!input) return;
		try {
			var saved = localStorage.getItem(KEY);
			if (saved && !input.value) {
				input.value = saved;
				var pwd = document.getElementById("login_password");
				if (pwd) setTimeout(function () { pwd.focus(); }, 60);
			}
		} catch (e) {}
		var save = function () {
			try {
				if (input.value && input.value.trim()) localStorage.setItem(KEY, input.value.trim());
			} catch (e) {}
		};
		var form = input.closest("form");
		if (form) form.addEventListener("submit", save, true);
		var btn = document.querySelector("section.for-login .btn-login");
		if (btn) btn.addEventListener("click", save, true);
	}

	function connection(cfg) {
		if (!cfg.connection) return;
		var pill = el("div", "au-lt-offline", "You are offline – check your internet connection");
		body.appendChild(pill);
		var update = function () { pill.classList.toggle("show", navigator.onLine === false); };
		window.addEventListener("online", update);
		window.addEventListener("offline", update);
		update();
	}

	/* --------------------------------------------------------------- start */
	function apply(cfg) {
		if (!cfg || !cfg.enabled) return;
		(cfg.body_class || "").split(/\s+/).forEach(function (c) { if (c) body.classList.add(c); });
		if (!cfg.animations) body.classList.add("au-lt-noanim");

		if (!markChain()) {
			body.classList.add("au-lt-ready");
			return;
		}
		buildBackground(cfg);
		var decor = cfg.decor || [];
		var split = (cfg.layout || "").indexOf("split") === 0;
		if (split) buildBrandPanel(cfg);
		if (decor.indexOf("banner") > -1) buildBanner(cfg);
		var bg = document.querySelector(".au-lt-bg");
		if (!split && decor.indexOf("floaters") > -1 && decor.indexOf("banner") < 0) floaters(cfg, bg, "center");
		if (decor.indexOf("polaroids") > -1) floaters(cfg, bg, "center", "au-polaroids");
		if (body.classList.contains("au-lt-float-extra") && (cfg.floaters || []).length) {
			if (split) floaters(cfg, document.querySelector(".au-lt-brand-art"), "panel", "au-floaters-soft");
			else floaters(cfg, bg, "center", "au-floaters-soft");
		}
		buildTopbarFooter(cfg);
		enhanceCards(cfg);
		passwordHelpers(cfg);
		rememberEmail(cfg);
		connection(cfg);
		if (cfg.show_clock) startClock();
		if (document.title) {
			document.title = document.title.replace(BRAND_WORDS, cfg.brand_title);
			BRAND_WORDS.lastIndex = 0;
		}
		requestAnimationFrame(function () { body.classList.add("au-lt-ready"); });
	}

	function injectHead(html) {
		if (!html) return;
		var tmp = document.createElement("div");
		tmp.innerHTML = html;
		Array.prototype.slice.call(tmp.childNodes).forEach(function (n) {
			if (n.tagName === "SCRIPT") return;
			document.head.appendChild(n);
		});
	}

	ready(function () {
		if (window.auLoginTheme) {
			apply(window.auLoginTheme);
			return;
		}
		// Fallback when the server-side injection is not available.
		var qs = location.search.indexOf("au_theme=") > -1 ? location.search : "";
		fetch("/api/method/active_users.login_theme.get_public_config" + qs, {
			credentials: "same-origin",
			headers: { Accept: "application/json" },
		})
			.then(function (r) { return r.json(); })
			.then(function (d) {
				var cfg = d && d.message;
				if (!cfg || !cfg.enabled) return;
				injectHead(cfg.vars_css);
				window.auLoginTheme = cfg;
				apply(cfg);
			})
			.catch(function () {});
	});
})();
