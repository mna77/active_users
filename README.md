# Active Users · v2.0.0

One app for five things, on **version 15 and version 16** with the neutral v16 look:

| Part | What it does |
|---|---|
| **Active Users** | Live icon showing who is signed in and working right now: status, current page, device, time online; pop-up messages and force logout for managers; session history |
| **Login Page** | 25 modern login page designs, schedules (day/night, rotation, occasions), floating images, smart helpers |
| **List View Effects** | 16 decorative effects on list views, per-DocType rules, click bursts, cursor trail, celebrations on save / submit |
| **Desk Calculator** | Floating calculator on every DocType: insert results into fields, tax keys, memory, history |
| **Service Access Control** | Pause a site, or make it read-only, when a subscription invoice is unpaid |

Everything is reached from **Active Users** in the apps screen / sidebar, or `/app/active-users-hub`.

## Where things are

| | Address |
|---|---|
| Hub (Overview + Live) | `/app/active-users-hub` · `/app/active-users-hub/live` |
| Workspace | `/app/active-users` |
| Active Users & Login Page settings | `/app/active-users-settings` |
| List View Effect Settings | `/app/list-view-effect-settings` |
| Desk Calculator Settings | `/app/desk-calculator-settings` |
| Service Access Control (Administrator only) | `/app/service-access-control` |
| Session history | `/app/active-user-session` |
| Login page designs | `/app/login-page-theme` · preview: `/login-preview` |

On version 16 the addresses start with `/desk/` instead of `/app/`.

## What's new in 2.0

**One app instead of two.** *Fibersoft Users* and *Fibersoft Service Control* are merged and renamed. DocTypes,
module, files and screens no longer use the old name:

| Before | Now |
|---|---|
| Fibersoft Users Settings | Active Users Settings |
| Active User Log | Active User Session |
| Fibersoft Login Theme · … Schedule | Login Page Theme · Login Page Schedule |
| Login Floating Image | Login Page Image |
| List View Effects Settings | List View Effect Settings |
| Calculator Settings | Desk Calculator Settings |
| Service Control | Service Access Control |
| Fibersoft Users Role / Member, Calculator DocType, List View Effect DocType, Service Control User | Active Users Role, Active Users Member, Active Users DocType (shared) |
| pages `active-users`, `fibersoft-users-center` | one hub page `active-users-hub` (Overview + Live tabs) |
| bench `fs-suspend` … `fs-unlock` | `service-suspend`, `service-resume`, `service-status`, `service-lock`, `service-unlock` |
| site_config `fibersoft_service_*` | `service_suspended`, `service_allowed_users`, `service_title`, `service_message`, `service_key` |
| header `X-Fibersoft-Key`, `/api/method/fibersoft_service_control.api.control` | `X-Service-Key`, `/api/method/active_users.service.control` |

**Version 16.** The live icon sits in the v16 sidebar or dock (or the top bar on v15), the hub and settings use the
neutral v16 look, the login page designs fit the v16 login form, and v16's hashed session ids are handled.

**List View Effect Settings – many more options**

- *Effects*: 16 (new: Shooting Stars, Rain, Hearts, Petals, Autumn Leaves, Balloons, Emoji Rain, Fireworks, Floating Orbs, Sparkle Dust).
- *Shapes*: Diamond, Triangle, Ring, Snowflake, Leaf, **Emoji** (your own list) and **Image** (e.g. your logo) added.
- *Colours*: Neutral (v16), Ocean, Sunset, Neon, Candy, Autumn, Monochrome added; blend mode; mix sizes for depth.
- *Motion*: Very Slow / Very Fast, direction (up, down, left to right, right to left), wind, spin.
- *Interaction tab*: burst on click, cursor trail, **celebrate on save / submit** (confetti, fireworks, stars or emoji, with an optional message, for chosen DocTypes).
- *Timing*: days of the week and daily hours (overnight windows work).
- *DocType Rules tab*: give a DocType its own effect or colours, or no effect at all.
- *Where*: workspace pages, a "Top Band" area, switch-button position, lighter on slow computers.
- *Quick presets*: Eid Mubarak, 14 August, New Year, Winter, Valentine, Sales Win, Calm v16, Spring.

**Active Users – new options**: where to show the icon (automatic, navbar, sidebar, floating button), icon style
(live icon, avatar stack, count chip), number or dot badge, hide on phones, panel width / sort / start filter, show or
hide page, device and time, search box, group by status, CSV export for managers, open profile, sound with
login / logout notices.

**Service Access Control – new options**: *When Suspended*: **Block Access** or **Read Only** (people can sign in and
look, but not create, change, submit or delete); resume automatically on a date; *Pay now* link on the notice and the
banner; banner style; a red "suspended" banner for Administrator and allowed users; recent events on the form.

**Desk Calculator**: new *Neutral (v16)* theme (default on new sites).

## Install

```bash
cd /cloudclusters/erpnext/frappe-bench
bench get-app https://github.com/<you>/active_users
bench --site default install-app active_users
bench build --app active_users
bench --site default clear-cache
supervisorctl restart all
```

## Upgrading from Fibersoft Users / Fibersoft Service Control

Install this app first, **while the old apps are still installed**. On install it copies everything over once:
settings, roles and users, schedules, effect and calculator settings, your edited and custom login designs, session
history, service status, allowed users, event history, and the server lock / remote key from `site_config.json`
(so a locked client stays locked). Then remove the old apps:

```bash
bench --site default install-app active_users
bench --site default uninstall-app fibersoft_users --yes
bench --site default uninstall-app fibersoft_service_control --yes
bench build --app active_users
bench --site default clear-cache
supervisorctl restart all
# optional, once no site uses them any more:
bench remove-app fibersoft_users
bench remove-app fibersoft_service_control
```

Run the copy again by hand (it normally runs once):

```bash
bench --site default execute active_users.install.copy_from_old_apps --kwargs "{'force': 1}"
```

If your billing system calls the old remote-control address, change it to
`/api/method/active_users.service.control` with the header `X-Service-Key`.

## Service Access Control

```bash
bench --site client.example.com service-suspend --amount 45000 --invoice INV-0912 --reason "Unpaid Nov"
bench --site client.example.com service-suspend --read-only     # look, but no changes
bench --site client.example.com service-resume
bench --site client.example.com service-status
bench --site client.example.com service-lock      # hard lock in site_config (cannot be undone from the browser)
bench --site client.example.com service-unlock

# remote control
bench --site client.example.com set-config service_key "<long-random-secret>"
curl -X POST https://client.example.com/api/method/active_users.service.control \
     -H "X-Service-Key: <secret>" -d action=suspend -d mode="Read Only" -d amount=45000
# actions: status, suspend, resume, schedule (suspend_on=YYYY-MM-DD, resume_on=YYYY-MM-DD)
```

The server lock always blocks completely. Administrator and the allowed users always keep full access.

## Health check and tests

```bash
bench --site default execute active_users.diagnostics.report
bench --site default execute active_users.tests.check.run      # 47 checks, rolled back afterwards
```
