/* Active Users – List View Effects
 * Decorative particles on list views of every DocType (and optionally Report, Kanban and workspace pages), fully driven by
 * "List View Effect Settings": 16 effects, shapes incl. emoji and your own image, colour sets, wind, spin, direction,
 * click bursts, cursor trail, celebrations on save / submit, days & hours, per-DocType rules and a lighter mode for slow
 * computers. Particles are removed when you leave the page. */
(function () {
	"use strict";
	if (window.auEffects) return;

	const FX = (window.auEffects = { cfg: null, key: null, container: null, stage: null, anims: [], timers: [], stopTimer: null, previewing: false, toggleBtn: null, active: null });

	const PALETTES = {
		"Festive (Original)": ["#FFD700", "#FFFFFF", "#FF5733", "#33FF57", "#3357FF", "#FF33A8", "#A833FF", "#C0C0C0"],
		"Gold & Silver": ["#FFD700", "#F5D68A", "#D4A24C", "#C0C0C0", "#E5E7EB", "#FFFFFF"],
		Pastel: ["#F9A8D4", "#C4B5FD", "#93C5FD", "#6EE7B7", "#FCD34D", "#FCA5A5"],
		"Brand Blue": ["#2563EB", "#3B82F6", "#06B6D4", "#60A5FA", "#93C5FD", "#1D4ED8"],
		Rainbow: ["#EF4444", "#F97316", "#EAB308", "#22C55E", "#3B82F6", "#8B5CF6", "#EC4899"],
		Winter: ["#FFFFFF", "#E0F2FE", "#BAE6FD", "#7DD3FC", "#DBEAFE", "#CBD5E1"],
		"Green & White": ["#01411C", "#00843D", "#FFFFFF", "#16A34A", "#86EFAC"],
		"Neutral (v16)": ["#171717", "#404040", "#737373", "#A3A3A3", "#D4D4D4"],
		Ocean: ["#0EA5E9", "#06B6D4", "#14B8A6", "#38BDF8", "#A5F3FC", "#FFFFFF"],
		Sunset: ["#F97316", "#FB7185", "#F43F5E", "#FBBF24", "#C026D3"],
		Neon: ["#22D3EE", "#A3E635", "#F472B6", "#FACC15", "#818CF8"],
		Candy: ["#FB7185", "#F9A8D4", "#FDE68A", "#A7F3D0", "#C4B5FD", "#FFFFFF"],
		Autumn: ["#B45309", "#D97706", "#EA580C", "#DC2626", "#CA8A04", "#78350F"],
		Monochrome: ["#000000", "#3F3F46", "#71717A", "#D4D4D8", "#FFFFFF"],
	};
	const SPEED = { "Very Slow": [14, 24], Slow: [9, 16], Normal: [5, 11], Fast: [3, 6], "Very Fast": [1.8, 3.5] };
	const SPIN = { Slow: [6, 10], Normal: [2.5, 5], Fast: [0.9, 1.8] };
	const CLIP = {
		Star: "polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%)",
		Sparkle: "polygon(50% 0%, 61% 39%, 100% 50%, 61% 61%, 50% 100%, 39% 61%, 0% 50%, 39% 39%)",
		Heart: "polygon(50% 100%, 6% 52%, 0% 30%, 6% 12%, 22% 2%, 38% 6%, 50% 20%, 62% 6%, 78% 2%, 94% 12%, 100% 30%, 94% 52%)",
		Diamond: "polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)",
		Triangle: "polygon(50% 0%, 100% 100%, 0% 100%)",
		Leaf: "polygon(50% 0%, 80% 18%, 96% 50%, 80% 82%, 50% 100%, 20% 82%, 4% 50%, 20% 18%)",
		Petal: "ellipse(38% 50% at 50% 50%)",
	};
	// which way each effect moves by itself: used by the Direction setting
	const NATURAL = {
		"Rising Stars": "up", Bubbles: "up", Hearts: "up", Balloons: "up", "Floating Orbs": "up",
		"Falling Snow": "down", Confetti: "down", Rain: "down", Petals: "down", "Autumn Leaves": "down", "Emoji Rain": "down",
	};
	const ANGLE = { up: 0, right: 90, down: 180, left: 270 };
	const OFF_KEY = "au_fx_off";

	const rand = (a, b) => Math.random() * (b - a) + a;
	const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

	/* ------------------------------------------------------------ eligibility */
	function currentRoute() {
		try {
			return (frappe.get_route() || []).map((x) => (x == null ? "" : String(x)));
		} catch (e) {
			return [];
		}
	}
	function userOff() {
		try {
			return localStorage.getItem(OFF_KEY) === "1";
		} catch (e) {
			return false;
		}
	}
	function inHours(cfg, d) {
		if ((cfg.days || []).length && !cfg.days.includes(d.getDay())) return false;
		if (cfg.daily_from == null || cfg.daily_to == null) return true;
		const m = d.getHours() * 60 + d.getMinutes();
		return cfg.daily_from < cfg.daily_to ? m >= cfg.daily_from && m < cfg.daily_to : m >= cfg.daily_from || m < cfg.daily_to;
	}
	function eligible(cfg, route) {
		if (!cfg || !cfg.enabled) return { ok: false };
		let dt, view;
		if (route[0] === "List" && route[1]) {
			dt = route[1];
			view = route[2] || "List";
			if (!(cfg.views || ["List"]).includes(view)) return { ok: false };
		} else if (route[0] === "Workspaces" && cfg.workspace) {
			dt = "Workspace:" + (route[1] || "");
			view = "Workspace";
		} else return { ok: false };
		const listed = (cfg.doctypes || []).includes(dt);
		if (view !== "Workspace" && cfg.apply_to === "Selected DocTypes Only" && !listed) return { ok: false };
		if (view !== "Workspace" && cfg.apply_to === "All Except Selected" && listed) return { ok: false };
		const rule = (cfg.rules || {})[dt];
		if (rule && rule.off) return { ok: false };
		const now = new Date();
		if (cfg.from_ts && now / 1000 < cfg.from_ts) return { ok: false };
		if (cfg.until_ts && now / 1000 > cfg.until_ts) return { ok: false };
		if (!inHours(cfg, now)) return { ok: false };
		if (cfg.mobile_off && window.innerWidth < 768) return { ok: false };
		if (cfg.reduced_motion && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return { ok: false };
		return { ok: true, doctype: dt, view, rule, off: cfg.user_toggle && userOff() };
	}
	// the settings for this page: main settings + the DocType's rule + lighter on slow computers
	function forPage(cfg, rule) {
		const c = Object.assign({}, cfg);
		if (rule && rule.effect) c.effect = rule.effect;
		if (rule && rule.palette) c.palette = rule.palette;
		const slow = (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) || (navigator.deviceMemory && navigator.deviceMemory <= 4);
		if (c.low_power && slow) c.count = Math.max(6, Math.round(c.count * 0.55));
		return c;
	}

	/* ------------------------------------------------------------ container */
	function areaRect(cfg) {
		const main = $(".page-container:visible .layout-main-section").get(0);
		if (cfg.area === "List Area Only" && main) {
			const r = main.getBoundingClientRect();
			return { left: r.left, top: Math.max(r.top, 0), width: r.width, height: window.innerHeight - Math.max(r.top, 0) };
		}
		if (cfg.area === "Top Band") {
			const head = $(".page-container:visible .page-head").get(0);
			const top = head ? Math.max(0, head.getBoundingClientRect().top) : 0;
			return { left: 0, top, width: window.innerWidth, height: 150 };
		}
		return { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
	}
	function makeContainer(cfg) {
		const c = document.createElement("div");
		c.id = "star-container"; // same id as the original script, so the old script never doubles up
		c.className = "au-fx";
		const r = areaRect(cfg);
		Object.assign(c.style, {
			position: "fixed", left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px",
			pointerEvents: "none", overflow: "hidden", zIndex: cfg.below_dialogs ? "1015" : "9999", transition: "opacity .8s ease",
			mixBlendMode: cfg.blend && cfg.blend !== "normal" ? cfg.blend : "",
		});
		// a stage turned to the chosen direction (and leaned by the wind); particles live inside it
		const natural = NATURAL[cfg.effect];
		const want = { Up: "up", Down: "down", "Left to Right": "right", "Right to Left": "left" }[cfg.direction];
		const deg = natural && want ? (ANGLE[want] - ANGLE[natural] + 360) % 360 : 0;
		const side = deg === 90 || deg === 270;
		const w = side ? r.height : r.width, h = side ? r.width : r.height;
		const lean = cfg.wind ? Math.atan(cfg.wind / Math.max(200, h)) * (natural === "down" ? 1 : -1) : 0;
		const stage = document.createElement("div");
		stage.className = "au-fx-stage";
		Object.assign(stage.style, {
			position: "absolute", left: (r.width - w) / 2 + "px", top: (r.height - h) / 2 + "px", width: w + "px", height: h + "px",
			transform: `rotate(${deg}deg) skewX(${lean}rad)`, transformOrigin: "50% 50%",
		});
		c.appendChild(stage);
		FX.counter = deg;
		document.body.appendChild(c);
		FX.stage = stage;
		return stage;
	}

	/* ------------------------------------------------------------ particles */
	function particle(cfg, colors, opts) {
		opts = opts || {};
		let size = opts.size || rand(cfg.min_size, cfg.max_size);
		const color = pick(colors);
		const wrap = document.createElement("div");
		const inner = document.createElement("div");
		wrap.className = "au-fx-p";
		Object.assign(wrap.style, { position: "absolute", width: size + "px", height: size + "px", willChange: "transform, opacity" });
		Object.assign(inner.style, { width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center" });

		let shape = opts.shape || cfg.shape || "Circle";
		if (shape === "Mixed") shape = pick(["Circle", "Star", "Sparkle", "Square", "Heart", "Diamond"]);
		if (shape === "Emoji" || opts.emoji) {
			const list = cfg.emoji && cfg.emoji.length ? cfg.emoji : ["✨"];
			inner.textContent = opts.emoji || pick(list);
			Object.assign(inner.style, { fontSize: size + "px", lineHeight: "1" });
			if (FX.counter) inner.style.transform = `rotate(${-FX.counter}deg)`;
		} else if (shape === "Image" && cfg.image) {
			Object.assign(inner.style, { background: `center/contain no-repeat url("${cfg.image}")` });
			if (FX.counter) inner.style.transform = `rotate(${-FX.counter}deg)`;
		} else if (shape === "Snowflake") {
			inner.textContent = "❄";
			Object.assign(inner.style, { fontSize: size * 1.1 + "px", lineHeight: "1", color });
		} else if (shape === "Ring" || opts.ring) {
			Object.assign(inner.style, { borderRadius: "50%", border: `1.5px solid ${color}`, background: `radial-gradient(circle at 30% 30%, rgba(255,255,255,.75), ${color}22 60%, transparent 70%)` });
		} else {
			if (shape === "Circle") inner.style.borderRadius = "50%";
			else if (shape === "Square") inner.style.borderRadius = "2px";
			else if (shape === "Leaf") {
				// a pointed leaf with a centre vein
				Object.assign(inner.style, { borderRadius: "0 85% 0 85%", height: "70%", width: "100%",
					backgroundImage: "linear-gradient(135deg, transparent 47%, rgba(0,0,0,.18) 48%, rgba(0,0,0,.18) 52%, transparent 53%)" });
			} else inner.style.clipPath = CLIP[shape] || "none";
			inner.style.backgroundColor = color;
		}
		if (cfg.glow && cfg.glow_size && !opts.noGlow) {
			wrap.style.filter = `drop-shadow(0 0 ${Math.max(2, cfg.glow_size / 2)}px ${color}) drop-shadow(0 0 ${cfg.glow_size / 3}px rgba(255,255,255,.8))`;
		}
		wrap.appendChild(inner);
		if (cfg.rotate && !opts.noSpin) {
			const [a, b] = SPIN[cfg.spin] || SPIN.Normal;
			const spinner = document.createElement("div");
			Object.assign(spinner.style, { width: "100%", height: "100%" });
			wrap.replaceChild(spinner, inner);
			spinner.appendChild(inner);
			const d = rand(a, b) * 1000;
			track(spinner.animate([{ transform: "rotate(0deg)" }, { transform: `rotate(${pick([1, -1]) * 360}deg)` }], { duration: d, iterations: Infinity }));
		}
		// smaller particles look further away: dimmer
		const depth = cfg.depth ? 0.55 + 0.45 * ((size - cfg.min_size) / Math.max(1, cfg.max_size - cfg.min_size)) : 1;
		return { wrap, inner, size, color, depth };
	}
	function track(anim) {
		FX.anims.push(anim);
		return anim;
	}
	function blink(cfg, el, fast) {
		if (!cfg.blink) return;
		const op = cfg.max_opacity;
		const d = (fast ? rand(0.8, 1.8) : rand(1, 3)) * 1000;
		track(el.animate([{ opacity: 0.2 * op }, { opacity: op }, { opacity: 0.2 * op }], { duration: d, iterations: Infinity, delay: -rand(0, d) }));
	}
	function travel(cfg, h) {
		if (cfg.travel === "Bottom Half") return h / 2;
		if (cfg.travel === "Original (800px)") return 800;
		return h + 40;
	}
	function dur(cfg, k) {
		const [a, b] = SPEED[cfg.speed] || SPEED.Normal;
		return rand(a * (k || 1), b * (k || 1)) * 1000;
	}

	// generic movers shared by several effects
	function rise(cfg, c, colors, opts) {
		opts = opts || {};
		const dist = travel(cfg, c.clientHeight);
		for (let i = 0; i < cfg.count; i++) {
			const p = particle(cfg, colors, opts.particle && opts.particle());
			p.wrap.style.bottom = -p.size + "px";
			p.wrap.style.left = rand(0, c.clientWidth) + "px";
			c.appendChild(p.wrap);
			const sway = rand(5, 5 + cfg.sway * (opts.swayK || 1));
			const op = cfg.max_opacity * p.depth;
			const frames = [];
			for (let k = 0; k <= 8; k++) {
				frames.push({
					transform: `translateX(${k === 0 ? 0 : k % 2 ? sway : -sway}px) translateY(${-(dist * k) / 8}px)`,
					opacity: opts.fadeIn && k === 0 ? 0 : op * (opts.keep ? (k === 8 ? 0 : 1) : 1 - k / 8),
				});
			}
			const d = dur(cfg, opts.slow || 1) / (cfg.depth ? p.depth : 1);
			track(p.wrap.animate(frames, { duration: d, iterations: Infinity, delay: -rand(0, d), easing: opts.easing || "linear" }));
			if (!opts.noBlink) blink(cfg, p.inner);
		}
	}
	function fall(cfg, c, colors, opts) {
		opts = opts || {};
		const h = c.clientHeight;
		for (let i = 0; i < cfg.count; i++) {
			const p = particle(cfg, colors, opts.particle && opts.particle());
			p.wrap.style.top = -p.size * 2 + "px";
			p.wrap.style.left = rand(-40, c.clientWidth) + "px";
			c.appendChild(p.wrap);
			const sway = rand(5, 10 + cfg.sway * (opts.swayK || 2));
			const op = cfg.max_opacity * p.depth;
			const r = opts.turn ? opts.turn : 360;
			const d = dur(cfg, opts.slow || 1.4) / (cfg.depth ? p.depth : 1);
			track(
				p.wrap.animate(
					[
						{ transform: "translate(0,0) rotate(0deg)", opacity: op },
						{ transform: `translate(${sway}px, ${h * 0.25}px) rotate(${r / 4}deg)`, opacity: op },
						{ transform: `translate(${-sway}px, ${h * 0.5}px) rotate(${r / 2}deg)`, opacity: op },
						{ transform: `translate(${sway}px, ${h * 0.75}px) rotate(${(r * 3) / 4}deg)`, opacity: op * 0.9 },
						{ transform: `translate(0, ${h + p.size * 3}px) rotate(${r}deg)`, opacity: 0 },
					],
					{ duration: d, iterations: Infinity, delay: -rand(0, d), easing: "linear" }
				)
			);
			if (!opts.noBlink) blink(cfg, p.inner);
		}
	}
	function burstAt(cfg, x, y, n, colors, kind) {
		const layer = FX.burstLayer || (FX.burstLayer = Object.assign(document.createElement("div"), { className: "au-fx-burst" }));
		Object.assign(layer.style, { position: "fixed", inset: "0", pointerEvents: "none", zIndex: "10000" });
		if (!layer.isConnected) document.body.appendChild(layer);
		for (let i = 0; i < n; i++) {
			const p = particle(Object.assign({}, cfg, { rotate: 0, glow: kind === "fireworks" ? 1 : cfg.glow, glow_size: Math.max(6, cfg.glow_size || 6) }), colors, {
				size: rand(Math.max(4, cfg.min_size), Math.max(8, cfg.max_size)),
				shape: kind === "stars" ? "Star" : kind === "emoji" ? "Emoji" : kind === "confetti" ? pick(["Square", "Circle", "Triangle"]) : "Circle",
				noSpin: 1,
			});
			Object.assign(p.wrap.style, { left: x + "px", top: y + "px" });
			layer.appendChild(p.wrap);
			const ang = rand(0, Math.PI * 2), sp = rand(50, kind === "fireworks" ? 170 : 130);
			const dx = Math.cos(ang) * sp, dy = Math.sin(ang) * sp + (kind === "fireworks" ? 0 : -40);
			const a = p.wrap.animate(
				[
					{ transform: "translate(-50%,-50%) scale(1)", opacity: 1 },
					{ transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.9) rotate(${rand(-200, 200)}deg)`, opacity: 0.9, offset: 0.7 },
					{ transform: `translate(calc(-50% + ${dx * 1.1}px), calc(-50% + ${dy + 60}px)) scale(.6)`, opacity: 0 },
				],
				{ duration: rand(800, 1300), easing: "cubic-bezier(.15,.7,.3,1)" }
			);
			a.onfinish = () => p.wrap.remove();
		}
	}

	const EFFECTS = {
		"Rising Stars"(cfg, c, colors) {
			rise(cfg, c, colors);
		},
		"Falling Snow"(cfg, c, colors) {
			fall(cfg, c, colors);
		},
		Confetti(cfg, c, colors) {
			const h = c.clientHeight;
			for (let i = 0; i < cfg.count; i++) {
				const shape = cfg.shape === "Circle" ? "Square" : cfg.shape;
				const p = particle(Object.assign({}, cfg, { glow: 0 }), colors, { shape });
				if (shape === "Square") p.wrap.style.height = p.size * 0.45 + "px";
				p.wrap.style.top = -p.size * 2 + "px";
				p.wrap.style.left = rand(0, c.clientWidth) + "px";
				c.appendChild(p.wrap);
				const drift = rand(-60, 60) - cfg.sway;
				const spin = pick([1, -1]) * rand(540, 1080);
				const d = dur(cfg, 0.9);
				track(
					p.wrap.animate(
						[
							{ transform: "translate(0,0) rotateZ(0deg) rotateX(0deg)", opacity: cfg.max_opacity },
							{ transform: `translate(${drift / 2}px, ${h * 0.5}px) rotateZ(${spin / 2}deg) rotateX(360deg)`, opacity: cfg.max_opacity },
							{ transform: `translate(${drift}px, ${h + 40}px) rotateZ(${spin}deg) rotateX(720deg)`, opacity: cfg.max_opacity * 0.6 },
						],
						{ duration: d, iterations: Infinity, delay: -rand(0, d), easing: "cubic-bezier(.25,.6,.5,1)" }
					)
				);
			}
		},
		Bubbles(cfg, c, colors) {
			const dist = travel(cfg, c.clientHeight);
			for (let i = 0; i < cfg.count; i++) {
				const p = particle(Object.assign({}, cfg, { glow: 0 }), colors, { ring: true, size: rand(cfg.min_size * 1.5, cfg.max_size * 2.2) });
				p.wrap.style.bottom = -p.size + "px";
				p.wrap.style.left = rand(0, c.clientWidth) + "px";
				c.appendChild(p.wrap);
				const sway = rand(6, 12 + cfg.sway);
				const op = cfg.max_opacity;
				const d = dur(cfg, 1.3);
				track(
					p.wrap.animate(
						[
							{ transform: "translate(0,0) scale(.6)", opacity: 0 },
							{ transform: `translate(${sway}px, ${-dist * 0.3}px) scale(.85)`, opacity: op },
							{ transform: `translate(${-sway}px, ${-dist * 0.65}px) scale(1)`, opacity: op * 0.9 },
							{ transform: `translate(${sway / 2}px, ${-dist * 0.95}px) scale(1.1)`, opacity: op * 0.7 },
							{ transform: `translate(0, ${-dist}px) scale(1.5)`, opacity: 0 },
						],
						{ duration: d, iterations: Infinity, delay: -rand(0, d), easing: "ease-in-out" }
					)
				);
			}
		},
		Fireflies(cfg, c, colors) {
			const range = 60 + cfg.sway * 6;
			for (let i = 0; i < cfg.count; i++) {
				const p = particle(Object.assign({}, cfg, { glow: 1, glow_size: Math.max(cfg.glow_size, 10) }), colors);
				p.wrap.style.left = rand(0, c.clientWidth) + "px";
				p.wrap.style.top = rand(0, c.clientHeight) + "px";
				c.appendChild(p.wrap);
				const pts = [{ transform: "translate(0,0)" }];
				for (let k = 0; k < 4; k++) pts.push({ transform: `translate(${rand(-range, range)}px, ${rand(-range, range)}px)` });
				pts.push({ transform: "translate(0,0)" });
				const d = dur(cfg, 2.2);
				track(p.wrap.animate(pts, { duration: d, iterations: Infinity, delay: -rand(0, d), easing: "ease-in-out" }));
				const op = cfg.max_opacity;
				const bd = rand(1.5, 4) * 1000;
				track(p.inner.animate([{ opacity: 0.1 * op }, { opacity: op }, { opacity: 0.1 * op }], { duration: bd, iterations: Infinity, delay: -rand(0, bd) }));
			}
		},
		"Twinkling Stars"(cfg, c, colors) {
			for (let i = 0; i < cfg.count; i++) {
				const shape = cfg.shape === "Circle" ? "Sparkle" : cfg.shape;
				const p = particle(cfg, colors, { shape });
				p.wrap.style.left = rand(0, c.clientWidth) + "px";
				p.wrap.style.top = rand(0, c.clientHeight) + "px";
				c.appendChild(p.wrap);
				const op = cfg.max_opacity;
				const d = rand(1.5, 4.5) * 1000 * ({ "Very Slow": 2.2, Slow: 1.6, Normal: 1, Fast: 0.6, "Very Fast": 0.4 }[cfg.speed] || 1);
				track(
					p.wrap.animate(
						[{ transform: "scale(.2) rotate(0deg)", opacity: 0 }, { transform: "scale(1) rotate(45deg)", opacity: op }, { transform: "scale(.2) rotate(90deg)", opacity: 0 }],
						{ duration: d, iterations: Infinity, delay: -rand(0, d), easing: "ease-in-out" }
					)
				);
			}
		},
		"Shooting Stars"(cfg, c, colors) {
			const n = Math.max(3, Math.round(cfg.count / 3));
			for (let i = 0; i < n; i++) {
				const color = pick(colors);
				const len = rand(80, 180);
				const el = document.createElement("div");
				Object.assign(el.style, {
					position: "absolute", height: "2px", width: len + "px", borderRadius: "2px", left: rand(0, c.clientWidth * 0.9) + "px", top: rand(-40, c.clientHeight * 0.5) + "px",
					background: `linear-gradient(90deg, transparent, ${color})`, filter: cfg.glow ? `drop-shadow(0 0 6px ${color})` : "", transform: "rotate(25deg)",
				});
				c.appendChild(el);
				const d = dur(cfg, 0.5) + rand(1500, 5000);
				const dx = c.clientWidth * 0.5, dy = dx * Math.tan((25 * Math.PI) / 180);
				track(
					el.animate(
						[
							{ transform: "rotate(25deg) translateX(0)", opacity: 0 },
							{ transform: "rotate(25deg) translateX(0)", opacity: cfg.max_opacity, offset: 0.7 },
							{ transform: `rotate(25deg) translateX(${Math.hypot(dx, dy)}px)`, opacity: 0 },
						],
						{ duration: d, iterations: Infinity, delay: -rand(0, d), easing: "ease-in" }
					)
				);
			}
			EFFECTS["Twinkling Stars"](Object.assign({}, cfg, { count: Math.round(cfg.count / 2) }), c, colors);
		},
		Rain(cfg, c, colors) {
			const h = c.clientHeight;
			for (let i = 0; i < cfg.count * 2; i++) {
				const color = pick(colors);
				const el = document.createElement("div");
				const len = rand(cfg.max_size * 1.2, cfg.max_size * 3);
				Object.assign(el.style, { position: "absolute", width: "1.5px", height: len + "px", left: rand(0, c.clientWidth) + "px", top: -len + "px", background: `linear-gradient(${color}00, ${color})`, borderRadius: "2px" });
				c.appendChild(el);
				const d = dur(cfg, 0.15);
				track(el.animate([{ transform: "translateY(0)", opacity: cfg.max_opacity * 0.8 }, { transform: `translateY(${h + len}px)`, opacity: cfg.max_opacity * 0.4 }], { duration: d, iterations: Infinity, delay: -rand(0, d) }));
			}
		},
		Hearts(cfg, c, colors) {
			rise(Object.assign({}, cfg, { glow_size: Math.min(cfg.glow_size, 4) }), c, colors, {
				particle: () => ({ shape: cfg.shape === "Circle" ? "Heart" : cfg.shape, size: rand(cfg.min_size * 1.8, cfg.max_size * 1.8) }),
				fadeIn: 1, keep: 1, easing: "ease-out", noBlink: 1,
			});
		},
		Petals(cfg, c, colors) {
			fall(Object.assign({}, cfg, { glow: 0 }), c, colors, { particle: () => ({ shape: cfg.shape === "Circle" ? "Leaf" : cfg.shape, size: rand(cfg.min_size * 1.3, cfg.max_size * 1.4) }), turn: 540, swayK: 4, slow: 1.8, noBlink: 1 });
		},
		"Autumn Leaves"(cfg, c, colors) {
			fall(Object.assign({}, cfg, { glow: 0 }), c, colors, { particle: () => ({ shape: cfg.shape === "Circle" ? "Leaf" : cfg.shape, size: rand(cfg.min_size * 1.8, cfg.max_size * 2) }), turn: 720, swayK: 5, slow: 1.6, noBlink: 1 });
		},
		Balloons(cfg, c, colors) {
			const dist = travel(cfg, c.clientHeight) + 120;
			const n = Math.max(4, Math.round(cfg.count / 2));
			for (let i = 0; i < n; i++) {
				const color = pick(colors);
				const w = rand(cfg.max_size * 1.6, cfg.max_size * 2.6);
				const el = document.createElement("div");
				el.innerHTML = `<div style="width:${w}px;height:${w * 1.2}px;border-radius:50% 50% 48% 48%;background:radial-gradient(circle at 32% 28%,rgba(255,255,255,.6),${color} 45%);"></div><div style="width:1px;height:${w * 1.3}px;margin:0 auto;background:${color}88"></div>`;
				Object.assign(el.style, { position: "absolute", left: rand(0, c.clientWidth - w) + "px", bottom: -w * 2.6 + "px" });
				c.appendChild(el);
				const sway = rand(10, 20 + cfg.sway * 2);
				const d = dur(cfg, 2);
				track(
					el.animate(
						[
							{ transform: "translate(0,0) rotate(-3deg)", opacity: cfg.max_opacity },
							{ transform: `translate(${sway}px, ${-dist * 0.5}px) rotate(3deg)`, opacity: cfg.max_opacity },
							{ transform: `translate(${-sway}px, ${-dist}px) rotate(-2deg)`, opacity: cfg.max_opacity * 0.8 },
						],
						{ duration: d, iterations: Infinity, delay: -rand(0, d), easing: "ease-in-out" }
					)
				);
			}
		},
		"Emoji Rain"(cfg, c, colors) {
			fall(Object.assign({}, cfg, { glow: 0 }), c, colors, { particle: () => ({ shape: "Emoji", size: rand(cfg.min_size * 1.6, cfg.max_size * 2) }), turn: 120, noBlink: 1 });
		},
		Fireworks(cfg, c, colors) {
			const fire = () => {
				if (!FX.container) return;
				const r = FX.container.getBoundingClientRect();
				burstAt(cfg, r.left + rand(r.width * 0.1, r.width * 0.9), r.top + rand(r.height * 0.1, r.height * 0.55), Math.max(14, Math.round(cfg.count / 1.5)), colors, "fireworks");
			};
			const every = ({ "Very Slow": 3200, Slow: 2200, Normal: 1300, Fast: 800, "Very Fast": 500 }[cfg.speed] || 1300);
			fire();
			FX.timers.push(setInterval(() => !document.hidden && fire(), every));
		},
		"Floating Orbs"(cfg, c, colors) {
			const n = Math.max(4, Math.round(cfg.count / 3));
			for (let i = 0; i < n; i++) {
				const color = pick(colors);
				const s = rand(cfg.max_size * 3, cfg.max_size * 8);
				const el = document.createElement("div");
				Object.assign(el.style, { position: "absolute", width: s + "px", height: s + "px", borderRadius: "50%", left: rand(-s / 2, c.clientWidth) + "px", top: rand(0, c.clientHeight) + "px", background: `radial-gradient(circle, ${color}aa, ${color}00 70%)`, filter: "blur(2px)" });
				c.appendChild(el);
				const d = dur(cfg, 3);
				const range = 80 + cfg.sway * 4;
				track(
					el.animate(
						[
							{ transform: "translate(0,0) scale(1)", opacity: cfg.max_opacity * 0.5 },
							{ transform: `translate(${rand(-range, range)}px, ${rand(-range, range)}px) scale(1.2)`, opacity: cfg.max_opacity * 0.8 },
							{ transform: "translate(0,0) scale(1)", opacity: cfg.max_opacity * 0.5 },
						],
						{ duration: d, iterations: Infinity, delay: -rand(0, d), easing: "ease-in-out" }
					)
				);
			}
		},
		"Sparkle Dust"(cfg, c, colors) {
			rise(Object.assign({}, cfg, { min_size: Math.max(2, cfg.min_size / 2), max_size: Math.max(4, cfg.max_size / 2), count: cfg.count * 2 }), c, colors, {
				particle: () => ({ shape: cfg.shape === "Circle" ? "Sparkle" : cfg.shape }),
				slow: 2,
				swayK: 3,
			});
		},
	};

	/* ------------------------------------------------------------ start / stop */
	function colorsFor(cfg) {
		if (cfg.palette === "Custom" && cfg.custom_colors && cfg.custom_colors.length) return cfg.custom_colors;
		return PALETTES[cfg.palette] || PALETTES["Festive (Original)"];
	}
	function start(cfg) {
		stop(true);
		FX.active = cfg;
		const stage = makeContainer(cfg);
		FX.container = stage.parentElement;
		(EFFECTS[cfg.effect] || EFFECTS["Rising Stars"])(cfg, stage, colorsFor(cfg));
		if (cfg.pause_hidden && document.hidden) FX.anims.forEach((a) => a.pause());
		if (cfg.auto_stop) FX.stopTimer = setTimeout(() => stop(false, cfg.fade_out), cfg.auto_stop * 1000);
	}
	function stop(immediate, fade) {
		clearTimeout(FX.stopTimer);
		FX.timers.forEach(clearInterval);
		FX.timers = [];
		const c = FX.container;
		const anims = FX.anims;
		FX.container = null;
		FX.stage = null;
		FX.anims = [];
		FX.active = null;
		if (!c) return;
		const kill = () => {
			anims.forEach((a) => {
				try {
					a.cancel();
				} catch (e) {
					/* gone */
				}
			});
			c.remove();
		};
		if (!immediate && fade) {
			c.style.opacity = "0";
			setTimeout(kill, 850);
		} else kill();
	}

	/* ------------------------------------------------------------ interaction: click burst & cursor trail */
	function inPage(ev) {
		return !!(ev.target && ev.target.closest && ev.target.closest(".page-container, .layout-main-section, .workspace"));
	}
	document.addEventListener("pointerdown", (ev) => {
		const cfg = FX.active;
		if (!cfg || !cfg.click_burst || !FX.container || !inPage(ev)) return;
		burstAt(cfg, ev.clientX, ev.clientY, cfg.burst_size, colorsFor(cfg), cfg.shape === "Emoji" || cfg.effect === "Emoji Rain" ? "emoji" : "confetti");
	}, true);
	let lastTrail = 0;
	document.addEventListener("pointermove", (ev) => {
		const cfg = FX.active;
		if (!cfg || !cfg.trail || !FX.container || ev.pointerType === "touch") return;
		const gap = { Light: 70, Medium: 40, Heavy: 18 }[cfg.trail_density] || 70;
		const now = performance.now();
		if (now - lastTrail < gap) return;
		lastTrail = now;
		const layer = FX.burstLayer || (FX.burstLayer = Object.assign(document.createElement("div"), { className: "au-fx-burst" }));
		Object.assign(layer.style, { position: "fixed", inset: "0", pointerEvents: "none", zIndex: "10000" });
		if (!layer.isConnected) document.body.appendChild(layer);
		const p = particle(Object.assign({}, cfg, { rotate: 0 }), colorsFor(cfg), { size: rand(3, 7), shape: "Sparkle", noSpin: 1 });
		Object.assign(p.wrap.style, { left: ev.clientX + "px", top: ev.clientY + "px" });
		layer.appendChild(p.wrap);
		const a = p.wrap.animate([{ transform: "translate(-50%,-50%) scale(1)", opacity: 1 }, { transform: `translate(-50%, calc(-50% + ${rand(10, 26)}px)) scale(.2)`, opacity: 0 }], { duration: 700, easing: "ease-out" });
		a.onfinish = () => p.wrap.remove();
	}, { passive: true });

	/* ------------------------------------------------------------ celebrate on save / submit */
	function hookSave() {
		if (!frappe.ui || !frappe.ui.form || typeof frappe.ui.form.save !== "function" || frappe.ui.form.save.__au) return;
		const orig = frappe.ui.form.save;
		frappe.ui.form.save = function (frm, action, callback, btn) {
			const wasNew = frm && frm.is_new && frm.is_new();
			return orig.call(this, frm, action, function (r) {
				if (typeof callback === "function") callback.apply(this, arguments);
				try {
					if (r && !r.exc) celebrate(frm, action, wasNew);
				} catch (e) {
					/* never break saving */
				}
			}, btn);
		};
		frappe.ui.form.save.__au = 1;
	}
	function celebrate(frm, action, wasNew) {
		const cfg = FX.cfg;
		const c = cfg && cfg.enabled && cfg.celebrate;
		if (!c || !c.on || !frm || !frm.doctype) return;
		if (c.doctypes.length && !c.doctypes.includes(frm.doctype)) return;
		const ok = c.when === "Submit" ? action === "Submit" : c.when === "New Document Saved" ? wasNew && action === "Save" : action === "Save" || action === "Submit";
		if (!ok || (cfg.reduced_motion && window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
		celebrateNow(c.style, forPage(cfg));
		if (c.message) frappe.show_alert({ message: frappe.utils.escape_html(c.message).replace("{0}", frappe.utils.escape_html(frm.doc.name)), indicator: "green" }, 5);
	}
	function celebrateNow(style, cfg) {
		const colors = colorsFor(cfg);
		const w = window.innerWidth, h = window.innerHeight;
		const kind = { "Fireworks": "fireworks", "Stars Burst": "stars", "Emoji Burst": "emoji" }[style] || "confetti";
		const shots = kind === "fireworks" ? 5 : 3;
		for (let i = 0; i < shots; i++) setTimeout(() => burstAt(cfg, rand(w * 0.2, w * 0.8), rand(h * 0.2, h * 0.55), 28, colors, kind), i * 260);
	}
	FX.celebrateNow = (style, cfg) => celebrateNow(style || "Confetti Burst", Object.assign({ min_size: 5, max_size: 14, glow: 1, glow_size: 8, max_opacity: 1, emoji: ["🎉", "⭐", "✨"] }, cfg || FX.cfg || {}));

	/* ------------------------------------------------------------ user toggle */
	function showToggle(show, isOff) {
		if (!show) {
			if (FX.toggleBtn) FX.toggleBtn.style.display = "none";
			return;
		}
		if (!FX.toggleBtn) {
			const b = document.createElement("button");
			b.type = "button";
			b.className = "au-fx-toggle";
			b.addEventListener("click", () => {
				const nowOff = !userOff();
				try {
					localStorage.setItem(OFF_KEY, nowOff ? "1" : "0");
				} catch (e) {
					/* private mode */
				}
				FX.key = null;
				check();
				frappe.show_alert({ message: nowOff ? __("Effects switched off on this browser") : __("Effects switched on"), indicator: nowOff ? "gray" : "green" }, 3);
			});
			document.body.appendChild(b);
			FX.toggleBtn = b;
		}
		const pos = (FX.cfg.toggle_pos || "Bottom Right").toLowerCase().replace(/ /g, "-");
		FX.toggleBtn.style.display = "";
		FX.toggleBtn.dataset.pos = pos;
		FX.toggleBtn.classList.toggle("is-off", !!isOff);
		FX.toggleBtn.title = isOff ? __("Turn list effects on") : __("Turn list effects off");
		FX.toggleBtn.innerHTML =
			'<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M12 2l1.8 5.2L19 9l-5.2 1.8L12 16l-1.8-5.2L5 9l5.2-1.8zM19 14l.9 2.6 2.6.9-2.6.9L19 21l-.9-2.6-2.6-.9 2.6-.9zM5 15l.7 1.8 1.8.7-1.8.7L5 20l-.7-1.8-1.8-.7 1.8-.7z"/></svg>';
	}

	/* ------------------------------------------------------------ route watcher */
	function check() {
		if (FX.previewing) return;
		const cfg = FX.cfg;
		const route = currentRoute();
		const res = eligible(cfg, route);
		const minute = Math.floor(Date.now() / 60000); // re-check the hours window every minute
		const key = res.ok ? [route[0], route[1], res.view, res.off ? "off" : "on", cfg.version, inHours(cfg, new Date())].join("|") : "none|" + (cfg && cfg.version);
		if (key === FX.key && FX.minute === minute) return;
		FX.minute = minute;
		if (key === FX.key) return;
		FX.key = key;
		showToggle(res.ok && cfg.user_toggle, res.off);
		if (!res.ok || res.off) {
			stop(false, true);
			return;
		}
		if (cfg.once) {
			const k = "au_fx_seen:" + res.doctype;
			try {
				if (sessionStorage.getItem(k)) {
					stop(true);
					return;
				}
				sessionStorage.setItem(k, "1");
			} catch (e) {
				/* private mode */
			}
		}
		start(forPage(cfg, res.rule));
	}
	function refreshConfig() {
		frappe
			.xcall("active_users.effects.get_client_config")
			.then((cfg) => {
				FX.cfg = cfg || { enabled: 0 };
				FX.key = null;
				check();
			})
			.catch(() => {});
	}

	/* ------------------------------------------------------------ public preview (settings page) */
	FX.preview = function (cfg, ms) {
		FX.previewing = true;
		start(Object.assign({ auto_stop: 0 }, cfg));
		clearTimeout(FX.previewTimer);
		FX.previewTimer = setTimeout(() => FX.endPreview(), ms || 8000);
	};
	FX.endPreview = function () {
		clearTimeout(FX.previewTimer);
		stop(false, true);
		FX.previewing = false;
		FX.key = null;
		setTimeout(check, 900);
	};
	FX.palettes = PALETTES;
	FX.effects = Object.keys(EFFECTS);
	FX.refresh = refreshConfig;

	function init() {
		if (FX.started || !window.frappe || !frappe.boot || !frappe.session || frappe.session.user === "Guest") return;
		FX.started = true;
		FX.cfg = frappe.boot.au_effects || { enabled: 0 };
		hookSave();
		setTimeout(hookSave, 3000);
		setInterval(check, 700);
		document.addEventListener("visibilitychange", () => {
			if (!FX.cfg || !FX.cfg.pause_hidden || FX.previewing) return;
			FX.anims.forEach((a) => {
				try {
					document.hidden ? a.pause() : a.play();
				} catch (e) {
					/* gone */
				}
			});
		});
		let rt;
		window.addEventListener("resize", () => {
			clearTimeout(rt);
			rt = setTimeout(() => {
				if (FX.container && !FX.previewing) {
					FX.key = null;
					check();
				}
			}, 400);
		});
		if (frappe.realtime && frappe.realtime.on) frappe.realtime.on("au_effects_changed", () => setTimeout(refreshConfig, 300 + Math.random() * 1500));
		check();
	}

	$(document).on("app_ready", init);
	$(function () {
		setTimeout(init, 1200);
	});
})();
