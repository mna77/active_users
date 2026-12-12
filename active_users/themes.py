"""Built-in login page design templates.

Each template maps to CSS in public/css/login_themes.css (body.au-lt-<key>) and
decorations built by public/js/login_theme.js.  A "Login Page Theme"
record is created for every template on install/migrate; users can duplicate
those records and change colours, background or CSS freely.

layout   : center | split-left (brand panel left) | split-right (brand panel right)
decor    : list of animated/background layers -> blobs, waves, shapes, particles, rings
dark     : 1 when the card/text palette is dark
preview  : CSS background used for the gallery thumbnail
"""

DEFAULT_THEME_KEY = "aurora"

THEMES = [
    {
        "key": "aurora", "name": "Aurora Glass", "layout": "center", "dark": 1,
        "decor": ["blobs"],
        "primary": "#7c5cff", "accent": "#22d3ee", "background": "#0b1026",
        "description": "Slow-moving aurora colours behind a frosted-glass card. Modern and premium.",
        "preview": "radial-gradient(circle at 20% 25%, #7c5cff 0, transparent 45%),"
                   "radial-gradient(circle at 85% 75%, #22d3ee 0, transparent 45%),"
                   "radial-gradient(circle at 60% 30%, #f472b6 0, transparent 35%), #0b1026",
    },
    {
        "key": "corporate", "name": "Corporate Split", "layout": "split-left", "dark": 0,
        "decor": [],
        "primary": "#2563eb", "accent": "#0ea5e9", "background": "#f5f7fb",
        "description": "Blue brand panel with your highlights on the left, clean form on the right.",
        "preview": "linear-gradient(90deg, #2563eb 0 46%, #f5f7fb 46% 100%)",
    },
    {
        "key": "minimal", "name": "Minimal Light", "layout": "center", "dark": 0,
        "decor": [],
        "primary": "#111827", "accent": "#6366f1", "background": "#fafafa",
        "description": "Quiet, airy and distraction-free with a faint grid.",
        "preview": "linear-gradient(rgba(0,0,0,.06) 1px, transparent 1px) 0 0/12px 12px,"
                   "linear-gradient(90deg, rgba(0,0,0,.06) 1px, transparent 1px) 0 0/12px 12px, #fafafa",
    },
    {
        "key": "midnight", "name": "Midnight Neon", "layout": "center", "dark": 1,
        "decor": [],
        "primary": "#22d3ee", "accent": "#a855f7", "background": "#060912",
        "description": "Dark tech look with a neon horizon grid and glowing card edge.",
        "preview": "linear-gradient(180deg, #060912 55%, #1b1240 100%)",
    },
    {
        "key": "sunset", "name": "Sunset Glow", "layout": "center", "dark": 0,
        "decor": ["rings"],
        "primary": "#f43f5e", "accent": "#f59e0b", "background": "#fff1f2",
        "description": "Warm coral-to-amber gradient with soft rotating rings.",
        "preview": "linear-gradient(135deg, #f59e0b, #f43f5e 60%, #be185d)",
    },
    {
        "key": "ocean", "name": "Ocean Breeze", "layout": "center", "dark": 0,
        "decor": ["waves"],
        "primary": "#0284c7", "accent": "#06b6d4", "background": "#f0f9ff",
        "description": "Light sky gradient with gently moving waves at the bottom.",
        "preview": "linear-gradient(180deg, #e0f2fe 0 62%, #38bdf8 62% 75%, #0284c7 75%)",
    },
    {
        "key": "emerald", "name": "Emerald Split", "layout": "split-right", "dark": 0,
        "decor": ["blobs"],
        "primary": "#059669", "accent": "#84cc16", "background": "#f4fbf7",
        "description": "Form on the left, fresh green brand panel on the right.",
        "preview": "linear-gradient(90deg, #f4fbf7 0 54%, #059669 54% 100%)",
    },
    {
        "key": "industrial", "name": "Industrial Steel", "layout": "split-left", "dark": 1,
        "decor": [],
        "primary": "#f59e0b", "accent": "#fbbf24", "background": "#15181c",
        "description": "Charcoal steel with amber safety stripes – made for manufacturing.",
        "preview": "repeating-linear-gradient(45deg, rgba(245,158,11,.35) 0 6px, transparent 6px 12px) 0 0/46% 100% no-repeat,"
                   "linear-gradient(90deg, #2a2f36 0 46%, #15181c 46%)",
    },
    {
        "key": "textile", "name": "Textile Weave", "layout": "split-left", "dark": 0,
        "decor": [],
        "primary": "#4338ca", "accent": "#db2777", "background": "#f7f7fc",
        "description": "Woven fabric pattern in indigo and magenta – for apparel & garments.",
        "preview": "repeating-linear-gradient(0deg, rgba(255,255,255,.18) 0 2px, transparent 2px 7px) 0 0/46% 100% no-repeat,"
                   "repeating-linear-gradient(90deg, rgba(255,255,255,.18) 0 2px, transparent 2px 7px) 0 0/46% 100% no-repeat,"
                   "linear-gradient(90deg, #4338ca 0, #db2777 46%, #f7f7fc 46%)",
    },
    {
        "key": "geometric", "name": "Geometric Flow", "layout": "center", "dark": 0,
        "decor": ["shapes"],
        "primary": "#7c3aed", "accent": "#ec4899", "background": "#faf7ff",
        "description": "Playful floating shapes drifting around a crisp white card.",
        "preview": "radial-gradient(circle at 18% 30%, #c4b5fd 0 9%, transparent 10%),"
                   "radial-gradient(circle at 80% 70%, #f9a8d4 0 11%, transparent 12%),"
                   "radial-gradient(circle at 75% 20%, #a5b4fc 0 6%, transparent 7%), #faf7ff",
    },
    {
        "key": "constellation", "name": "Constellation", "layout": "center", "dark": 1,
        "decor": ["particles"],
        "primary": "#60a5fa", "accent": "#c084fc", "background": "#020617",
        "description": "Animated network of connected stars on deep space blue.",
        "preview": "radial-gradient(circle at 20% 30%, #fff 0 1px, transparent 2px) 0 0/22px 22px,"
                   "radial-gradient(circle at 70% 60%, #93c5fd 0 1px, transparent 2px) 0 0/30px 30px,"
                   "radial-gradient(ellipse at top, #1e1b4b, #020617)",
    },
    {
        "key": "photo", "name": "Photo Spotlight", "layout": "center", "dark": 1,
        "decor": [],
        "primary": "#0ea5e9", "accent": "#22c55e", "background": "#0f172a",
        "description": "Full-screen background image (upload your factory/office photo) with a glass card.",
        "preview": "linear-gradient(180deg, rgba(2,6,23,.2), rgba(2,6,23,.7)),"
                   "linear-gradient(120deg, #334155, #0ea5e9 55%, #1e293b)",
    },
    {
        "key": "royal", "name": "Royal Gold", "layout": "center", "dark": 1,
        "decor": [],
        "primary": "#d4a24c", "accent": "#f5d68a", "background": "#0a0a0b",
        "description": "Black and gold luxury with art-deco lines and serif headings.",
        "preview": "repeating-linear-gradient(135deg, rgba(212,162,76,.18) 0 1px, transparent 1px 14px), #0a0a0b",
    },
    {
        "key": "clinical", "name": "Clinical Clean", "layout": "split-right", "dark": 0,
        "decor": [],
        "primary": "#0d9488", "accent": "#14b8a6", "background": "#f6fbfb",
        "description": "Calm teal and white with a hexagon pattern – ideal for pharma & packaging.",
        "preview": "linear-gradient(90deg, #f6fbfb 0 54%, #0d9488 54% 100%)",
    },
    {
        "key": "pastel", "name": "Soft Pastel", "layout": "center", "dark": 0,
        "decor": ["blobs"],
        "primary": "#8b5cf6", "accent": "#fb7185", "background": "#eef2f7",
        "description": "Soft neumorphic card on gentle pastel colour clouds.",
        "preview": "radial-gradient(circle at 25% 30%, #ddd6fe 0, transparent 40%),"
                   "radial-gradient(circle at 80% 70%, #fecdd3 0, transparent 40%), #eef2f7",
    },
    # ------------------------------------------------------------------ v2 designs
    {
        "key": "showcase", "name": "Floating Showcase", "layout": "split-left", "dark": 0,
        "decor": ["floaters"], "floating": 1,
        "primary": "#4f46e5", "accent": "#06b6d4", "background": "#f6f7fb",
        "description": "Brand panel with your screenshots / product images floating in 3D.",
        "preview": "linear-gradient(90deg, #4f46e5 0, #06b6d4 46%, #f6f7fb 46%)",
    },
    {
        "key": "bento", "name": "Bento Grid", "layout": "split-right", "dark": 0,
        "decor": ["bento"], "floating": 1,
        "primary": "#0f766e", "accent": "#f59e0b", "background": "#f5f5f4",
        "description": "Apple-style bento tiles with highlights and images beside the form.",
        "preview": "linear-gradient(90deg, #f5f5f4 0 54%, #e7e5e4 54% 100%)",
    },
    {
        "key": "islands", "name": "Floating Islands", "layout": "center", "dark": 0,
        "decor": ["blobs", "floaters"], "floating": 1,
        "primary": "#2563eb", "accent": "#a855f7", "background": "#eef2ff",
        "description": "Centered glass card with images floating all around it.",
        "preview": "radial-gradient(circle at 15% 30%, #c7d2fe 0 10%, transparent 11%),"
                   "radial-gradient(circle at 85% 70%, #e9d5ff 0 12%, transparent 13%), #eef2ff",
    },
    {
        "key": "polaroids", "name": "Polaroid Wall", "layout": "center", "dark": 0,
        "decor": ["polaroids"], "floating": 1,
        "primary": "#ea580c", "accent": "#facc15", "background": "#fdf6ec",
        "description": "Warm paper background with tilted polaroid photos drifting around.",
        "preview": "linear-gradient(8deg, transparent 40%, #fff 40% 60%, transparent 60%) 10% 20%/40px 46px no-repeat,"
                   "linear-gradient(-6deg, transparent 40%, #fff 40% 60%, transparent 60%) 85% 70%/40px 46px no-repeat, #fdf6ec",
    },
    {
        "key": "stack", "name": "Card Stack", "layout": "center", "dark": 0,
        "decor": [], "floating": 0,
        "primary": "#e11d48", "accent": "#fb923c", "background": "#f1f5f9",
        "description": "Login card sitting on a playful stack of coloured cards.",
        "preview": "linear-gradient(#fff,#fff) 50% 40%/34% 52% no-repeat,"
                   "linear-gradient(#fb923c,#fb923c) 56% 48%/34% 52% no-repeat,"
                   "linear-gradient(#e11d48,#e11d48) 62% 56%/34% 52% no-repeat, #f1f5f9",
    },
    {
        "key": "banner", "name": "Hero Banner", "layout": "center", "dark": 0,
        "decor": ["banner", "floaters"], "floating": 1,
        "primary": "#7c3aed", "accent": "#2563eb", "background": "#f8fafc",
        "description": "Big gradient hero band with headline and floating images, card overlapping it.",
        "preview": "linear-gradient(180deg, #7c3aed 0, #2563eb 45%, #f8fafc 45%)",
    },
    {
        "key": "mesh", "name": "Gradient Mesh", "layout": "center", "dark": 0,
        "decor": [], "floating": 0,
        "primary": "#6366f1", "accent": "#ec4899", "background": "#fdf2f8",
        "description": "Living, slowly shifting mesh gradient behind a frosted card.",
        "preview": "radial-gradient(at 10% 20%, #a5b4fc 0, transparent 50%), radial-gradient(at 90% 10%, #f9a8d4 0, transparent 50%),"
                   "radial-gradient(at 50% 90%, #67e8f9 0, transparent 50%), #fdf2f8",
    },
    {
        "key": "skyline", "name": "City Skyline", "layout": "center", "dark": 1,
        "decor": ["skyline"], "floating": 0,
        "primary": "#f59e0b", "accent": "#fde68a", "background": "#0b1120",
        "description": "Night city silhouette with twinkling windows and a glowing moon.",
        "preview": "linear-gradient(180deg, #0b1120 60%, #111827 60%)",
    },
    {
        "key": "paper", "name": "Paper Layers", "layout": "center", "dark": 0,
        "decor": ["paper"], "floating": 0,
        "primary": "#0ea5e9", "accent": "#22c55e", "background": "#f8fafc",
        "description": "Soft layered paper-cut waves at the top and bottom.",
        "preview": "linear-gradient(180deg, #bae6fd 0 14%, #f8fafc 14% 80%, #7dd3fc 80% 88%, #0ea5e9 88%)",
    },
    {
        "key": "photosplit", "name": "Photo Split", "layout": "split-left", "dark": 0,
        "decor": ["chips", "floaters"], "floating": 1,
        "primary": "#0ea5e9", "accent": "#10b981", "background": "#ffffff",
        "description": "Half-screen photo (upload yours) with floating glass stat chips.",
        "preview": "linear-gradient(90deg, #334155 0, #0ea5e9 46%, #fff 46%)",
    },
]

THEME_MAP = {t["key"]: t for t in THEMES}


def get_template(key):
    return THEME_MAP.get(key) or THEME_MAP[DEFAULT_THEME_KEY]
