"""Built-in floating illustrations (ERP UI cards) for the login page.

Inline SVG data-URIs: no files to build or serve, so they can never 404.
Users can replace or mix them with their own images in Active Users Settings.
"""

import base64

_FONT = "font-family='Inter,Segoe UI,Arial,sans-serif'"


def _card(body, w=240, h=160):
	return (
		f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 {w} {h}' width='{w}' height='{h}'>"
		f"<rect x='1' y='1' width='{w - 2}' height='{h - 2}' rx='16' fill='#fff' stroke='#e5e7eb'/>{body}</svg>"
	)


_SVGS = [
	(
		"Sales up 32%",
		_card(
			f"<text x='18' y='30' {_FONT} font-size='11' fill='#64748b'>Monthly Sales</text>"
			f"<text x='18' y='54' {_FONT} font-size='20' font-weight='700' fill='#0f172a'>Rs 4.8M</text>"
			f"<rect x='170' y='20' width='52' height='20' rx='10' fill='#dcfce7'/>"
			f"<text x='196' y='34' {_FONT} font-size='10' font-weight='700' fill='#15803d' text-anchor='middle'>+32%</text>"
			"<path d='M18 138 L48 118 L78 124 L108 96 L138 104 L168 76 L198 82 L222 58' fill='none' stroke='#2563eb' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'/>"
			"<path d='M18 138 L48 118 L78 124 L108 96 L138 104 L168 76 L198 82 L222 58 L222 146 L18 146Z' fill='#2563eb' fill-opacity='.08'/>"
		),
	),
	(
		"Stock in sync",
		_card(
			f"<text x='18' y='30' {_FONT} font-size='11' fill='#64748b'>Inventory</text>"
			+ "".join(
				f"<rect x='18' y='{44 + i * 26}' width='204' height='18' rx='6' fill='#f1f5f9'/>"
				f"<rect x='18' y='{44 + i * 26}' width='{w}' height='18' rx='6' fill='{c}'/>"
				f"<text x='26' y='{57 + i * 26}' {_FONT} font-size='10' font-weight='600' fill='#fff'>{n}</text>"
				for i, (w, c, n) in enumerate([(170, "#0ea5e9", "Raw Material"), (120, "#8b5cf6", "WIP"), (150, "#10b981", "Finished Goods"), (70, "#f59e0b", "Packing")])
			)
		),
	),
	(
		"FBR invoice posted",
		_card(
			f"<text x='18' y='30' {_FONT} font-size='11' fill='#64748b'>Sales Invoice</text>"
			f"<text x='18' y='50' {_FONT} font-size='14' font-weight='700' fill='#0f172a'>SINV-2026-0481</text>"
			"<rect x='18' y='64' width='120' height='7' rx='3.5' fill='#e2e8f0'/><rect x='18' y='80' width='96' height='7' rx='3.5' fill='#e2e8f0'/>"
			"<rect x='18' y='96' width='110' height='7' rx='3.5' fill='#e2e8f0'/>"
			"<rect x='18' y='118' width='92' height='24' rx='12' fill='#ecfdf5'/>"
			f"<text x='64' y='134' {_FONT} font-size='10' font-weight='700' fill='#059669' text-anchor='middle'>FBR POSTED</text>"
			"<g fill='#0f172a'>"
			+ "".join(
				f"<rect x='{160 + (i % 6) * 9}' y='{62 + (i // 6) * 9}' width='7' height='7' rx='1'/>"
				for i in range(36)
				if (i * 7 + i // 6) % 3 != 0
			)
			+ "</g>"
		),
	),
	(
		"Production on track",
		_card(
			f"<text x='18' y='30' {_FONT} font-size='11' fill='#64748b'>Work Orders</text>"
			"<circle cx='68' cy='96' r='40' fill='none' stroke='#e2e8f0' stroke-width='12'/>"
			"<circle cx='68' cy='96' r='40' fill='none' stroke='#6366f1' stroke-width='12' stroke-dasharray='188 252' transform='rotate(-90 68 96)' stroke-linecap='round'/>"
			f"<text x='68' y='101' {_FONT} font-size='16' font-weight='700' fill='#0f172a' text-anchor='middle'>75%</text>"
			f"<text x='128' y='74' {_FONT} font-size='10' fill='#64748b'>Completed</text>"
			f"<text x='128' y='92' {_FONT} font-size='15' font-weight='700' fill='#0f172a'>48 / 64</text>"
			f"<text x='128' y='116' {_FONT} font-size='10' fill='#64748b'>Next batch</text>"
			f"<text x='128' y='132' {_FONT} font-size='12' font-weight='600' fill='#6366f1'>14:30</text>"
		),
	),
	(
		"Team online",
		_card(
			f"<text x='18' y='30' {_FONT} font-size='11' fill='#64748b'>Active Users</text>"
			+ "".join(
				f"<circle cx='{36 + i * 30}' cy='70' r='16' fill='{c}' stroke='#fff' stroke-width='3'/>"
				f"<text x='{36 + i * 30}' y='75' {_FONT} font-size='11' font-weight='700' fill='#fff' text-anchor='middle'>{t}</text>"
				for i, (c, t) in enumerate([("#2563eb", "AR"), ("#db2777", "ST"), ("#059669", "UK"), ("#f59e0b", "HM"), ("#7c3aed", "+6")])
			)
			+ "<circle cx='40' cy='118' r='5' fill='#22c55e'/>"
			f"<text x='52' y='122' {_FONT} font-size='11' fill='#0f172a'>10 online now</text>"
			"<rect x='18' y='134' width='204' height='6' rx='3' fill='#f1f5f9'/><rect x='18' y='134' width='140' height='6' rx='3' fill='#22c55e'/>"
		),
	),
	(
		"Receivables",
		_card(
			f"<text x='18' y='30' {_FONT} font-size='11' fill='#64748b'>Receivable Ageing</text>"
			+ "".join(
				f"<rect x='{24 + i * 40}' y='{140 - h}' width='26' height='{h}' rx='6' fill='{c}'/>"
				f"<text x='{37 + i * 40}' y='154' {_FONT} font-size='8' fill='#94a3b8' text-anchor='middle'>{l}</text>"
				for i, (h, c, l) in enumerate([(88, "#10b981", "0-30"), (64, "#0ea5e9", "31-60"), (44, "#f59e0b", "61-90"), (26, "#f43f5e", "90+"), (70, "#6366f1", "Total")])
			)
		),
	),
]


def _uri(svg):
	return "data:image/svg+xml;base64," + base64.b64encode(svg.encode()).decode()


BUILTIN = [{"src": _uri(svg), "caption": caption} for caption, svg in _SVGS]
