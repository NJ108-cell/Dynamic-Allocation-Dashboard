# Dynamic Allocation Dashboard (AI-Integrated)

A self-contained, static budget/resource allocation dashboard: live auto-refresh,
an on-device AI insight engine, a dark/light theme toggle, and full CRUD on
allocation records. **No backend, no database, no API integration required.**

## Files (all in this one folder — this IS your web root)

```
dynamic-allocation-dashboard/
├── index.html      ← the app (open this / point your host at this folder)
├── style.css       ← all styling, both themes
├── chart.umd.js    ← Chart.js, bundled locally (no CDN dependency)
├── data.js         ← mock "source database" + state store
├── ai.js           ← local rule-based AI insight engine (no external API)
├── charts.js       ← chart rendering + the SVG gauge
└── app.js          ← UI wiring: nav, modal, filters, auto-refresh, toasts
```

Every script this dashboard needs to function is a local file in this folder.
The only remaining external request is the Google Fonts stylesheet in
`index.html`'s `<head>` — that's cosmetic only (headings/body typeface); if it
can't load, the browser just falls back to a system font and nothing breaks.

## Deploy it (pick any one)

- **GitHub Pages**: push this folder to a repo, enable Pages on that branch.
- **Netlify / Vercel**: drag-and-drop the folder onto their dashboard.
- **S3 / Cloudflare Pages / Nginx / Apache / IIS**: upload all 7 files to the web root.

That's it — no build step, no `npm install`, no environment variables, no server process.

## Run it locally

```bash
cd dynamic-allocation-dashboard
python3 -m http.server 8080
# visit http://localhost:8080
```

(Opening `index.html` directly by double-clicking also works in every modern
browser, but a local server is closer to how it'll behave once deployed.)

## Two real bugs fixed in this version

1. **Modal never opened.** `openModal()`/`closeModal()` were toggling a CSS
   class on the wrong element — the inner card instead of the backdrop that
   actually controls `display`. Clicking "Add Allocation" did nothing
   visible. Fixed: both elements now toggle together.
2. **Startup could silently die.** Chart.js was loaded from a public CDN; if
   that request was blocked, slow, or offline, the whole init function threw
   before any button's click handler got attached — so *every* button looked
   broken and no data rendered. Fixed two ways: Chart.js is now bundled
   locally (`chart.umd.js`, no external request at all), and chart setup is
   wrapped so that even if it somehow fails, the rest of the app (KPIs,
   table, filters, AI insights, all buttons) still initializes normally.

## How "live" data works

`data.js` has a `simulateSourceChange()` function that randomly nudges a
subset of allocation records every refresh cycle, standing in for a real
database change-feed. To wire this to a real source later, replace the body
of `simulateSourceChange()` with your actual data call and keep the same
record shape — every chart, KPI, and table already redraws automatically
whenever that function runs.

## How the "AI" works (and why there's no API)

`ai.js` is a transparent, deterministic **rules engine** that runs entirely
in the browser — no key, no network call, nothing to configure:

- Flags departments over/near their budget threshold
- Flags under-utilized departments with surplus
- Detects rising spend trends
- Suggests a cross-department reallocation when there's a donor and a receiver

## Features / working controls

- **Theme toggle** — dark/light, persists across reloads
- **Sidebar navigation** — Overview, Allocations, Departments, AI Insights, Settings
- **Live sync** — auto-refreshes on an interval; Pause/Resume and Refresh now buttons
- **Add / Edit / Delete** allocation records via modal form, with validation
- **Search + department filter**, live-filters table and charts
- **Export CSV** of the currently filtered view
- **AI Insights** with a Generate Insights button
- **Settings**: refresh interval slider, notification toggle, reset-to-baseline
- Toast notifications for key actions and threshold crossings
- Fully responsive down to mobile, with a collapsible sidebar

## Testing note

Verified with automated headless-browser tests that dispatch real `click`,
`input`, `change`, and `keydown` events (not just function calls) against
every button, filter, and the modal specifically — including confirming the
modal opens, survives clicks on its own fields, and closes only on backdrop
click or Escape. Zero runtime errors.
