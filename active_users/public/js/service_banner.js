/* Active Users – Service Access Control banners (payment warning, read-only notice, suspended notice)
   and an instant reload when access gets suspended while someone is working. */
(function () {
	"use strict";
	$(document).ajaxComplete(function (e, xhr) {
		if (xhr && xhr.status === 402 && xhr.responseJSON && xhr.responseJSON.exc_type === "ServiceSuspended") {
			if (!window.__au_svc_reloading) {
				window.__au_svc_reloading = true;
				setTimeout(() => location.reload(), 1500);
			}
		}
	});

	const ICON = {
		warning: '<path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
		readonly: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
		suspended: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
	};
	const TONE = { warning: "#d97706", readonly: "#d97706", suspended: "#dc2626" };

	function show() {
		const w = frappe.boot && frappe.boot.au_service;
		if (!w || document.querySelector(".au-svc-banner")) return;
		const key = "au_svc_hide_" + w.kind + "_" + (w.suspend_on || "") + "_" + frappe.datetime.get_today();
		try {
			if (w.can_hide && localStorage.getItem(key)) return;
		} catch (e) {
			/* private mode */
		}
		const urgent = w.kind === "warning" ? w.days_left <= 1 : w.kind === "suspended";
		const c = urgent ? "#dc2626" : TONE[w.kind] || "#d97706";
		const esc = frappe.utils.escape_html;
		let head = "";
		if (w.kind === "warning") {
			const when = w.days_left === 0 ? __("today") : w.days_left === 1 ? __("tomorrow") : __("in {0} days", [w.days_left]);
			head = __("Service will be paused {0}", [when]) + ".";
		} else if (w.kind === "readonly") head = __("Read-only mode") + ".";
		else head = __("Suspended") + ".";
		const bold = w.style === "bold";
		const $b = $(`<div class="au-svc-banner ${bold ? "is-bold" : ""}" role="status" style="--au-svc:${c}">
			<span class="au-svc-b-ic"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">${ICON[w.kind] || ICON.warning}</svg></span>
			<span class="au-svc-b-tx"><b>${esc(head)}</b> ${esc(w.text || "")}${w.contact ? ` <span class="au-svc-b-ct">${esc(w.contact)}</span>` : ""}</span>
			${w.pay && w.kind !== "suspended" ? `<a class="btn btn-xs btn-primary au-svc-b-pay" href="${esc(w.pay)}" target="_blank" rel="noopener">${__("Pay now")}</a>` : ""}
			${w.kind === "suspended" && w.is_admin ? `<a class="btn btn-xs btn-default" href="/app/service-access-control">${__("Open")}</a>` : ""}
			${w.can_hide ? `<button class="btn btn-xs btn-default au-svc-b-hide">${__("Hide today")}</button>` : ""}</div>`);
		$b.find(".au-svc-b-hide").on("click", () => {
			try {
				localStorage.setItem(key, 1);
			} catch (e) {
				/* private mode */
			}
			$b.remove();
		});
		// version 15: below the top navbar; version 16: at the top of the page area
		const nav = document.querySelector("header.navbar, .navbar.navbar-expand");
		if (nav && nav.offsetParent !== null) $(nav).after($b);
		else $b.prependTo(document.querySelector(".main-section, #body, body"));
	}

	if (!document.getElementById("au-svc-banner-style")) {
		const st = document.createElement("style");
		st.id = "au-svc-banner-style";
		st.textContent = `.au-svc-banner{position:sticky;top:var(--navbar-height,0px);z-index:1019;display:flex;align-items:center;gap:10px;padding:8px 14px;font-size:12.5px;
			background:color-mix(in srgb,var(--au-svc) 7%,var(--card-bg,#fff));border-bottom:1px solid color-mix(in srgb,var(--au-svc) 25%,transparent);color:var(--text-color,#171717)}
			.au-svc-banner.is-bold{background:var(--au-svc);color:#fff;border-color:transparent}.au-svc-banner.is-bold .au-svc-b-ic{background:rgba(255,255,255,.18);color:#fff}
			.au-svc-banner.is-bold b{color:#fff!important}.au-svc-banner.is-bold .au-svc-b-ct{color:rgba(255,255,255,.8)}
			.au-svc-b-ic{width:24px;height:24px;border-radius:7px;background:color-mix(in srgb,var(--au-svc) 14%,transparent);color:var(--au-svc);display:inline-flex;align-items:center;justify-content:center;flex:0 0 24px}
			.au-svc-b-tx{flex:1;min-width:0}.au-svc-b-tx b{color:var(--au-svc)}.au-svc-b-ct{color:var(--text-muted,#737373)}
			.au-svc-banner .btn{font-size:11px;flex:none}`;
		document.head.appendChild(st);
	}
	$(document).on("app_ready", show);
	$(function () {
		setTimeout(show, 1500);
	});
})();
