var AU_EFFECTS = ["Rising Stars", "Falling Snow", "Confetti", "Bubbles", "Fireflies", "Twinkling Stars", "Shooting Stars", "Rain",
	"Hearts", "Petals", "Autumn Leaves", "Balloons", "Emoji Rain", "Fireworks", "Floating Orbs", "Sparkle Dust"];
var AU_ICONS = { "Rising Stars": "✨", "Falling Snow": "❄️", Confetti: "🎉", Bubbles: "🫧", Fireflies: "🌟", "Twinkling Stars": "⭐",
	"Shooting Stars": "🌠", Rain: "🌧️", Hearts: "💗", Petals: "🌸", "Autumn Leaves": "🍂", Balloons: "🎈", "Emoji Rain": "😀",
	Fireworks: "🎆", "Floating Orbs": "🔮", "Sparkle Dust": "💫" };
// one-click looks: they only fill the form; nothing is saved until you press Save
var AU_PRESETS = {
	"Eid Mubarak": { icon: "🌙", v: { effect_type: "Twinkling Stars", shape: "Star", color_palette: "Gold & Silver", glow: 1, particle_count: 35, speed: "Slow" } },
	"14 August": { icon: "🇵🇰", v: { effect_type: "Confetti", shape: "Mixed", color_palette: "Green & White", particle_count: 45, speed: "Normal" } },
	"New Year": { icon: "🎆", v: { effect_type: "Fireworks", color_palette: "Festive (Original)", particle_count: 30, speed: "Normal", glow: 1 } },
	Winter: { icon: "❄️", v: { effect_type: "Falling Snow", shape: "Snowflake", color_palette: "Winter", particle_count: 40, speed: "Slow" } },
	Valentine: { icon: "💗", v: { effect_type: "Hearts", shape: "Heart", color_palette: "Candy", particle_count: 25, speed: "Slow" } },
	"Sales Win": { icon: "💰", v: { effect_type: "Emoji Rain", emoji_list: "💰 🎉 📈 ⭐", particle_count: 20, speed: "Normal" } },
	"Calm v16": { icon: "◻️", v: { effect_type: "Floating Orbs", color_palette: "Neutral (v16)", particle_count: 15, speed: "Very Slow", max_opacity: 35, glow: 0 } },
	Spring: { icon: "🌸", v: { effect_type: "Petals", shape: "Leaf", color_palette: "Candy", particle_count: 30, speed: "Slow" } },
};

frappe.ui.form.on("List View Effect Settings", {
	refresh(frm) {
		au_fx_style();
		au_fx_preview_panel(frm);
		frm.add_custom_button(__("Preview Now (8s)"), () => au_fx_preview(frm)).addClass("btn-primary");
		frm.add_custom_button(__("Active Users Hub"), () => frappe.set_route("active-users-hub"), __("Tools"));
		frm.add_custom_button(__("Test Celebration"), () => window.auEffects && auEffects.celebrateNow(frm.doc.celebrate_style, au_fx_cfg_from(frm.doc)), __("Tools"));
		frm.add_custom_button(__("Stop Preview"), () => window.auEffects && auEffects.endPreview());
		frm.add_custom_button(__("Open a List to Test"), () => {
			const dt = (frm.doc.doctypes || []).map((d) => d.document_type).find(Boolean) || "Sales Order";
			frappe.set_route("List", dt);
		});
		frm.add_custom_button(__("Reset to Original Script Look"), () => {
			frappe.confirm(__("Reset appearance to the original Sales Order stars (25 rising circles, festive colours)?"), () => {
				Object.entries({
					effect_type: "Rising Stars", particle_count: 25, min_size: 5, max_size: 15, shape: "Circle",
					color_palette: "Festive (Original)", glow: 1, glow_size: 8, max_opacity: 100, speed: "Normal",
					sway_distance: 10, blink: 1, travel: "Original (800px)", stay_below_dialogs: 0,
				}).forEach(([k, v]) => frm.set_value(k, v));
			});
		}, __("Tools"));
		if (!frm.doc.enable_effects) {
			frm.dashboard.set_headline_alert(
				`<div class="text-muted">${__("Effects are currently <b>off</b>. Tick <b>Enable List View Effects</b> and save to show them.")}</div>`
			);
		} else {
			frm.dashboard.clear_headline();
		}
	},
	effect_type: au_fx_preview_panel,
	color_palette: au_fx_preview_panel,
	custom_colors: au_fx_preview_panel,
	celebrate_style(frm) {
		if (frm.doc.celebrate_enabled && window.auEffects) auEffects.celebrateNow(frm.doc.celebrate_style, au_fx_cfg_from(frm.doc));
	},
	min_size(frm) {
		if ((frm.doc.max_size || 0) < (frm.doc.min_size || 0)) frm.set_value("max_size", frm.doc.min_size);
	},
});

function au_fx_cfg_from(doc, effect) {
	const colors = String(doc.custom_colors || "")
		.split(/[,\s;]+/)
		.filter((c) => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c));
	const min = Math.max(1, doc.min_size || 5);
	return {
		enabled: 1,
		effect: effect || doc.effect_type || "Rising Stars",
		area: "Full Screen",
		count: Math.min(150, Math.max(1, doc.particle_count || 25)),
		min_size: min,
		max_size: Math.max(min, doc.max_size || 15),
		shape: doc.shape || "Circle",
		palette: doc.color_palette || "Festive (Original)",
		custom_colors: colors,
		glow: doc.glow ? 1 : 0,
		glow_size: doc.glow_size || 0,
		max_opacity: Math.max(0.05, Math.min(1, (doc.max_opacity == null ? 100 : doc.max_opacity) / 100)),
		speed: doc.speed || "Normal",
		sway: doc.sway_distance || 0,
		blink: doc.blink ? 1 : 0,
		travel: doc.travel || "Full Height",
		below_dialogs: 0,
		fade_out: 1,
		emoji: String(doc.emoji_list || "").split(/\s+/).filter(Boolean),
		image: doc.particle_image || "",
		blend: (doc.blend_mode || "Normal").toLowerCase(),
		depth: doc.random_sizes ? 1 : 0,
		direction: doc.direction || "Effect Default",
		wind: Math.max(-300, Math.min(300, doc.wind || 0)),
		rotate: doc.rotate ? 1 : 0,
		spin: doc.spin_speed || "Normal",
		click_burst: doc.click_burst ? 1 : 0,
		burst_size: doc.burst_size || 18,
		trail: doc.cursor_trail ? 1 : 0,
		trail_density: doc.trail_density || "Light",
	};
}

function au_fx_preview(frm, effect) {
	if (!window.auEffects) {
		frappe.msgprint(__("The effects script is not loaded. Run: bench build --app active_users"));
		return;
	}
	auEffects.preview(au_fx_cfg_from(frm.doc, effect), 8000);
}

function au_fx_preview_panel(frm) {
	const f = frm.get_field("preview_html");
	if (!f) return;
	const pal =
		frm.doc.color_palette === "Custom"
			? String(frm.doc.custom_colors || "").split(/[,\s;]+/).filter(Boolean)
			: (window.auEffects && auEffects.palettes[frm.doc.color_palette]) || [];
	const swatches = pal.map((c) => `<span class="au-sw" style="background:${frappe.utils.escape_html(c)}"></span>`).join("");
	const cards = AU_EFFECTS.map(
		(e) => `<button class="btn-reset au-fx-card ${frm.doc.effect_type === e ? "on" : ""}" data-fx="${e}">
				<span class="au-fx-ico">${AU_ICONS[e]}</span><span>${__(e)}</span>
				<small>${__("Preview")}</small></button>`
	).join("");
	const presets = Object.entries(AU_PRESETS).map(([k, p]) => `<button class="btn-reset au-fx-pre" data-pre="${k}">${p.icon} ${__(k)}</button>`).join("");
	f.$wrapper.html(`
		<div class="au-fx-panel">
			<div class="au-fx-pres"><small>${__("Quick presets")}</small>${presets}</div>
			<div class="au-fx-grid">${cards}</div>
			<div class="au-fx-foot">
				<span class="text-muted small">${__("Click a card to preview it on this page with your current settings. Double-click to select it.")}</span>
				<span class="au-sws">${swatches}</span>
			</div>
		</div>`);
	f.$wrapper.find("[data-fx]").on("click", function () {
		au_fx_preview(frm, $(this).attr("data-fx"));
	});
	f.$wrapper.find("[data-pre]").on("click", function () {
		const p = AU_PRESETS[$(this).attr("data-pre")];
		Object.entries(p.v).forEach(([k, v]) => frm.set_value(k, v));
		setTimeout(() => au_fx_preview(frm), 200);
		frappe.show_alert({ message: __("Preset applied – press Save to keep it"), indicator: "blue" }, 4);
	});
	f.$wrapper.find("[data-fx]").on("dblclick", function () {
		frm.set_value("effect_type", $(this).attr("data-fx"));
	});
}

function au_fx_style() {
	if (document.getElementById("au-fx-settings-style")) return;
	const s = document.createElement("style");
	s.id = "au-fx-settings-style";
	s.textContent = `
	.au-fx-panel{border:1px solid var(--border-color);border-radius:12px;padding:12px;background:var(--fg-color)}
	.au-fx-pres{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:10px}
	.au-fx-pres small{color:var(--text-muted);font-size:11px;text-transform:uppercase;letter-spacing:.05em;margin-right:4px}
	.au-fx-pre{padding:4px 10px;border-radius:999px;border:1px solid var(--border-color);font-size:12px;background:var(--fg-color)}
	.au-fx-pre:hover{background:var(--subtle-fg)}
	.au-fx-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
	@media(max-width:900px){.au-fx-grid{grid-template-columns:repeat(2,1fr)}}
	.au-fx-card{display:flex;flex-direction:column;align-items:center;gap:2px;padding:10px 6px;border-radius:10px;
		border:1px solid var(--border-color);background:var(--subtle-fg);font-size:12.5px;font-weight:600;transition:.15s}
	.au-fx-card:hover{border-color:var(--gray-500,#a3a3a3);transform:translateY(-1px)}
	.au-fx-card.on{border-color:var(--text-color,#171717);box-shadow:0 0 0 1px var(--text-color,#171717);background:var(--fg-color)}
	.au-fx-card small{font-weight:500;color:var(--text-muted);font-size:11px}
	.au-fx-ico{font-size:20px;line-height:1.2}
	.au-fx-foot{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:10px;flex-wrap:wrap}
	.au-sws{display:flex;gap:4px}.au-sw{width:16px;height:16px;border-radius:5px;border:1px solid rgba(0,0,0,.1)}`;
	document.head.appendChild(s);
}
