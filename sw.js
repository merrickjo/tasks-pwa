// Tasks PWA — service worker
// Caches the app shell only. Task data is never cached here — app.js
// keeps its own localStorage snapshot so offline behavior stays predictable.

// v11 -> v12: added concursus.js (Phase 1 CONCURSUS tab port) and the
// five self-hosted Signature Lock font files.
// v12 -> v13: Phase 3 (roll-to-Tasks projection). No new files in SHELL --
// this is a real bump anyway, not a formality: it rewrites the CONTENTS of
// app.js, concursus.js, styles.css, and index.html, all of which were
// already shelled under v12. Without a new CACHE_NAME, this sw.js file
// would be byte-identical to the v12 one, the browser would never detect
// an update, and a phone that already installed v12 during Phase 1
// on-device testing would keep serving the stale pre-Phase-3 shell
// indefinitely.
// v13 -> v14: the "list content peeking behind the floating nav" polish
// fix (bottom-scrim, main padding, tabbar border) changed the CONTENTS of
// app.js, index.html, and styles.css but that commit forgot to bump this
// version -- meaning the service worker had no way to detect anything
// changed and would keep serving the stale v13 shell indefinitely,
// regardless of how many times the installed PWA icon is killed and
// reopened. Reinstalling the home-screen icon does not clear Cache
// Storage; only an actual sw.js byte change (this bump) does.
// v14 -> v15: AB-01 (quick-add due-chip click handler was document-scoped
// and leaked into the edit sheet's due chips), AB-02 (stale CONCURSUS ·
// TODAY rows survived local midnight on a held Tasks view), and AB-03
// (post-boot render(getCache()) calls in setActiveTab, the CONCURSUS
// subscribe callback, and the projected-row check handler could clobber
// the offline connection-error state with a false "No open tasks") all
// changed app.js contents only -- bump needed or the fixes never reach an
// already-installed PWA.
// v15 -> v16: DM3-01 (Domain model v3 -- FAMILY, the fifth mandate domain).
// Changed contents of concursus.js (state v1->v2 migration, FAMILY roll
// table/mandateFor, DOMAINS list, second Non-Negotiables accordion) and
// app.js (strip text, comment) only -- no new files in SHELL, but a real
// bump anyway per the same v12->v13 lesson above: without it this sw.js
// would be byte-identical and an already-installed PWA would keep serving
// the stale four-domain shell indefinitely.
// v16 -> v17: 2.1 Today's Mandate Ring (segmented donut replaces the text
// strip; #concursus-strip element renamed #mandate-ring) and 2.2 local
// mandate-history contract (concursus-history-v1 writes in concursus.js).
// Changed contents of index.html, app.js, concursus.js, and styles.css —
// no new files in SHELL, real bump per the standing v12->v13 lesson.
// v17 -> v18: 2.1.1 domain color semantics (locked five-color map replaces
// the all-coral ring; neutral track + opacity carries state) and 2.3
// Weekly Mandate Review (seven-day rings + diagnosis in #concursus-view,
// read from CONCURSUS.history(7)). Changed contents of app.js,
// concursus.js, and styles.css — no new files in SHELL, real bump per the
// standing v12->v13 lesson.
// v18 -> v19: 2.3 layout revision — Weekly Mandate Review moves from the
// bottom of #concursus-view to directly below the roll line, above the
// domain cards; domain totals + FAMILY coverage fold into a collapsed
// TOTALS disclosure (inferable from the rings — drill-down, not layout).
// Changed contents of concursus.js and styles.css.
// v19 -> v20: 2.5 relative due-date labels. Raw YYYY-MM-DD tags are now
// decision-useful local-date labels, with Today-header suppression and
// overdue escalation styling. Changed app.js and styles.css.
// v20 -> v21: 3.1 token consolidation (Narrowkind palette, three-layer
// tokens, charcoal mode with manual override via the contracted
// localStorage key tasks-theme-v1) + 3.2 motion tokens and inventory
// (coral check-fill, FLIP completion reflow, token-driven durations).
// Changed index.html, styles.css, app.js, manifest.json.
// v21 -> v22: 3.4 shell rename to "Carpe" (display strings only —
// <title>, manifest.json name/short_name; repo path/scope/start_url and
// the Worker's ALLOWED_ORIGIN are untouched) + 3.5 mode-toggle relabel
// (icon-only sun/moon replaces the cream/charcoal text label; same
// click handler, same tasks-theme-v1 contract, no storage or token
// change). Changed index.html, manifest.json, app.js, styles.css.
// v22 -> v23: 3.5 follow-up fix — the toggle's box (24x24 with 8px
// padding on all sides, border-box) was smaller than the SVG's own
// intrinsic 14px size, so the flex layout shrank the icon well below
// spec ("10x smaller" per on-device report). Also moved the button out
// of absolute positioning pinned to the date line and into a new
// .topbar-heading flex row alongside date+h1, so it's vertically
// centered against the view title instead of floating by the small
// date row above it. Icon bumped to 20px (CSS-driven, not just the SVG
// attribute) in a properly sized 40px tap target. No contract change —
// same click handler, same tasks-theme-v1 storage. Changed index.html,
// styles.css, app.js.
// v23 -> v24: bug fix — CONCURSUS (#concursus-view and everything under
// it: .cc-*, .wk-*, the tab-bar's cream/charcoal inversion) was hardcoded
// to a permanent charcoal surface and ignored tasks-theme-v1 entirely, so
// the light/dark toggle only ever affected the Tasks tab. Swapped its
// background/text/border colors over to the same --bg/--ink tokens (plus
// a new --ink-rgb triple for the translucent overlays, and a cream-safe
// --label-tan for the eyebrow labels, which were 1.7:1 on cream). Same
// tasks-theme-v1 contract, no storage change. Changed styles.css only.
// v24 -> v25: bug fix — .bottom-scrim and #concursus-view's own bottom
// padding both reserved --capture-h (110px) on top of the nav-bar
// clearance, but CONCURSUS never renders .capture (it lives inside #app,
// which is display:none on this tab) -- that unused capture height showed
// up as a dead solid-color gap between the last card and the floating
// nav. Both now size to nav-only clearance while CONCURSUS is active;
// scrim itself still shows (still backstops the pill's inset gaps), just
// shorter. Changed styles.css only.
// v25 -> v26: 3.8 — CONCURSUS gets the same frozen-header/scrolling-body
// split Tasks already had (.topbar sticky, #list scrolling under it).
// Previously the whole tab was one undifferentiated block, so nothing
// stayed put on scroll and there was no light/dark toggle button on this
// tab at all. Now: date, ROLL n, the CARPE badge, and the weekly review
// (rings + its one-line diagnosis) live in a new sticky .cc-headbar; the
// cards and non-negotiables scroll underneath in .cc-body. The toggle
// button is a second .mode-toggle (same class/icons/dimensions as the
// Tasks one) built by concursus.js and wired to app.js's toggleTheme() —
// applyTheme() now syncs every .mode-toggle in the DOM instead of just
// the one #mode-toggle by id, so both stay in lockstep. Changed
// concursus.js, app.js, styles.css.
// v26 -> v27: 3.9 — on-device report after v26 shipped: only the
// mode-toggle button showed up on CONCURSUS, none of the sticky-header/
// scrolling-body/theme-color CSS did. Server-side content was confirmed
// correct (fetched the live styles.css directly -- .cc-headbar,
// --ink-rgb, --label-tan were all already there), so this was never a
// missed push: register() had no controllerchange handler, so an already
// -open installed PWA could sit on the OLD fetched HTML/CSS/JS for a
// full extra relaunch after the new worker took over via skipWaiting()/
// clients.claim() -- the toggle (built fresh by concursus.js, styled by
// an already-cached, unchanged .mode-toggle rule) could appear to work
// while the actually-new CSS hadn't been served to that page yet. app.js
// now reloads once, automatically, the moment a new worker actually
// takes control. Changed app.js only.
// v27 -> v28: 3.9.1 — the actual sticky-header root cause. #concursus-view
// is a <main>, so the generic `main { overflow-y: auto }` rule (written
// for the Tasks list) applied to it too; an overflow:auto ancestor is the
// scrollport sticky positions against, and since #concursus-view never
// scrolls itself (it grows — the document scrolls), .cc-headbar was
// sticking to a box that never moves. Tasks' .topbar never hit this
// because it's a sibling of main#list, not a child. #concursus-view now
// forces overflow:visible (viewport becomes the scrollport again, same
// as Tasks) and padding:0 (the generic main padding-bottom rules were
// also silently re-applying capture clearance here — .cc-body owns this
// view's clearance). Changed styles.css only.
// v28 -> v29: 3.9.2 — scrolled-down header collapse on CONCURSUS. The
// full pinned header (date/title/ROLL/CARPE/weekly kicker/totals/
// diagnosis) is too tall while working the cards, so past a 64px scroll
// it collapses to one compact row: the seven rings (stretching) + the
// mode toggle (right). Scroll back near the top (<16px — hysteresis, so
// the ~200px layout shift can't re-cross a single boundary and flicker)
// and the full header returns. Collapse state survives render() rebuilds
// (completion taps mid-scroll). Changed concursus.js, styles.css.
// v29 -> v30: 4.0 — E-INK mode, and it is now the DEFAULT resolution
// (daily driver moved to a Bigme HiBreak Pro B&W: E Ink Carta, 16 grey
// levels, no hue channel). Third data-theme value alongside cream and
// charcoal, plus the component layer that re-encodes the four channels
// that were riding hue — Area identity and CONCURSUS domain identity onto
// shape, ring/arc state onto stroke width and value, accent and priority
// onto weight and inversion — and zeroes the motion tokens, which also
// collapses every JS-driven animation through motionMs(). Changed
// styles.css, app.js (tri-state theme cycle + eink default), concursus.js
// (shared modeIcon). No new files in SHELL, so this bump is the ONLY
// thing that gets the new default onto the already-installed phone --
// exactly the v12->v13 lesson above, and the whole point of the change is
// that the phone opens in e-ink without being told to.
// v30 -> v31: 4.0.1 -- Tasks list unscrollable on the HiBreak past the
// third row (CONCURSUS unaffected). #list declared overflow-y:auto +
// overscroll-behavior:contain but sizes to content and never scrolls,
// so it was a dead scroll container with chaining disabled -- which
// that device's WebView honours by swallowing the gesture rather than
// chaining to the document. overflow:visible, same fix and same
// reasoning as 3.9.1 applied to #concursus-view. styles.css only, so
// this bump is again the only thing that delivers it.
// v31 -> v32: 4.0.2 -- the real cause of the dead Tasks scroll. .row-body
// opens the edit sheet on click and openEditSheet() sets body.sheet-open
// = overflow:hidden, so a swipe resolved as a click locked page scroll.
// Section headers were immune (.area-head only toggles a class), which is
// why scrolling worked there and not on rows. Delegated tap-vs-drag guard
// on rows, both checkboxes and area headers, plus a safety net that clears
// a stranded sheet-open. app.js only -- bump to deliver it.
// v32 -> v34: 4.0.3 -- the task input was hidden behind the nav pill while
// typing. --nk-tabbar-h was a hardcoded 46px that the bar has never matched
// (50px cream, 52px e-ink), leaving ~6px of clearance for Android font
// metrics to eat, and .tabbar (z-index 20) then paints over .capture (10).
// Both stack heights are now measured with a ResizeObserver and written
// back into the custom properties; the keyboard is detected from focus
// rather than a viewport ratio, and the bar rides a measured --kb-inset so
// it clears the keyboard under interactive-widget=resizes-visual too.
// And the root cause underneath both: showApp() sets .tabbar's display as
// an INLINE style, which outranks every selector, so the existing
// `body.keyboard-open .tabbar { display: none }` rule had never once
// applied -- the nav stayed up over the input every time you typed.
// !important on that rule and on the matching .bottom-scrim one.
// v34 -> v35: 4.0.4 -- colour emoji retired from the Area vocabulary. They
// desaturate to grey blobs on the panel and Personal's dot collided with
// the filled circle that now means Church. Replaced by the same five
// geometric marks .area-dot draws, which also moved out of the e-ink block
// into the base rules so the dot, the row tag and both Area pickers agree
// in every mode. Group headers drop the glyph entirely -- the dot is right
// there. Changed app.js, index.html, styles.css.
// v35 -> v36: added the desktop/web lite view (desktop.html + desktop.css
// + desktop.js) — a second entry point, tasks-only (no CONCURSUS), laid
// out for a wide window instead of a phone screen. Shares tasks-cfg-v1
// and tasks-cache-v2 with the mobile app (same origin, same localStorage)
// so a browser already connected via index.html needs no separate setup.
// New files added to SHELL — real bump, not just for these three: any
// v35-installed PWA would otherwise never learn the new cache name exists.
// v36 -> v37: bottom nav moved onto the shared nav-kit (nav-kit.css, new
// file in SHELL). Changed index.html, styles.css. Real bump — new file.
// v37 -> v38: install now fetches the shell with cache:"reload". GitHub
// Pages serves max-age=600, so addAll() could fill a NEW cache name with
// the OLD index.html/styles.css straight from the browser's HTTP cache if
// the app was opened within ~10 minutes of a push -- and cache-first then
// serves that stale shell forever under the new name. That is exactly how
// v37 (nav-kit) could install without the nav-kit markup. No file changes.
// v38 -> v39: carpe-kit v2.0.0 — nav-kit.css replaced by carpe-kit.css,
// Playfair/Roboto Slab fonts replaced by IBM Plex + Literata (new files in
// SHELL). Changed index.html, desktop.html, desktop.css, styles.css.
// v39 -> v40: app renamed Carpe -> Notch. Display strings (<title>,
// manifest name/short_name, desktop view heading), the NOTCH POINT badge
// and its class/identifier names. Repo path, scope, start_url, Worker
// ALLOWED_ORIGIN and the shared carpe-kit files are untouched. Stored
// history records written as `carpe` are still read (concursus.js).
// Changed index.html, manifest.json, desktop.html, desktop.js, app.js,
// concursus.js, styles.css.
// v40 -> v41: CONCURSUS Intake/Exercise revised from the Google Health
// trend snapshot (Early Close intake, Step 10K exercise, explicit 20-slot
// tables). concursus.js changed, so the shell must re-install.
// v41 -> v42: HZ2 range 115–135 + talk test; Water non-negotiable
// (MCU 2024 vs 2025 review). concursus.js changed.
// v42 -> v43: new N-system app icon (icons/*.png replaced, PNG
// apple-touch-icon added). Icons are shell files, so re-install.
// v43 -> v44: 4.3 AGENDA · TODAY (calendar mirror) in app.js/styles.css.
// v44 -> v45: 4.3.1 agenda capped at 3 upcoming rows + show-all toggle.
// v45 -> v46: 4.3.2 app checks for a new shell on every resume.
// v46 -> v47: 4.3.3 build stamp, agenda load errors shown, desktop agenda.
// v47 -> v48: 4.3.4 agenda fetched from /api/agenda (blockers eat /api/events).
// v48 -> v49: 4.4 CALENDAR tab (new calendar.js shell file, monthly log +
// Google add-event); index.html, app.js, styles.css changed.
// v49 -> v50: 4.5 desktop layout for the full app + keyboard shortcuts;
// desktop.html now redirects here, desktop.js/desktop.css removed.
// v50 -> v51: 4.6 JOURNAL tab (journal.js new); index.html, app.js,
// calendar.js, styles.css, manifest.json changed.
// v51 -> v52: 4.6.1 Bigme fast ink bridge (journal.js, app.js, styles.css).
// v52 -> v53: 4.6.2 one rebuild per change (journal.js, calendar.js, app.js).
// v53 -> v54: 4.6.3 fast ink switched off (froze B10 / HiBreak).
// v54 -> v55: 4.7 journal ↔ Tasks/Calendar (send • and ○ lines, scheduled lines, × on done).
// v55 -> v56: 4.8 desktop workspace — sidebar + Today pane (index.html, app.js, journal.js, styles.css).
// v56 -> v57: 4.9 projects (app.js, index.html, styles.css contents changed).
// v57 -> v58: Google Calendar event editing and calendar views (4.9.2).
// v58 -> v59: 7-day and 3-day calendar time grids (4.9.3).
// v59 -> v60: refresh tasks in open and resumed app windows (4.9.4).
// v60 -> v61: manual task refresh (4.9.5).
// v61 -> v62: last successful task sync time (4.9.6).
// v62 -> v63: Narrowkind Iron & Patina light and dark themes (4.9.7).
// v63 -> v64: completed tasks close their gap at once; sync failures say why (4.9.8).
// v64 -> v65: adding a task says why it failed (4.9.9).
// v65 -> v66: merged NITRO (strength + 139 poses + Brthwrk + daily 20m &
// badminton tracker) into Notch as the 5th tab (4.9.10: nitro.js, poses.js).
// v66 -> v67: uniform N-suite 24x24 (1.85 stroke) icons across Notch's
// bottom nav bar (mobile icon-only, desktop icon+label) and topbar actions
// (Refresh + Settings + Mode toggle). Synced carpe-kit.css v2.2.0.
// v67 -> v68: 4.10 Hebrew row. New file hebrew.js in SHELL; changed app.js,
// index.html, styles.css. Real bump.
const CACHE_NAME = "tasks-shell-v68";
const SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./carpe-kit.css",
  "./hebrew.js",
  "./app.js",
  "./concursus.js",
  "./calendar.js",
  "./journal.js",
  "./poses.js",
  "./nitro.js",
  "./manifest.json",
  "./desktop.html",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
  "./fonts/ibm-plex-sans-latin-400-normal.woff2",
  "./fonts/ibm-plex-sans-latin-400-italic.woff2",
  "./fonts/ibm-plex-sans-latin-600-normal.woff2",
  "./fonts/ibm-plex-sans-latin-700-normal.woff2",
  "./fonts/ibm-plex-sans-condensed-latin-600-normal.woff2",
  "./fonts/ibm-plex-sans-condensed-latin-700-normal.woff2",
  "./fonts/ibm-plex-mono-latin-400-normal.woff2",
  "./fonts/ibm-plex-mono-latin-500-normal.woff2",
  "./fonts/ibm-plex-mono-latin-700-normal.woff2",
  "./fonts/literata-latin-600-normal.woff2",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(SHELL.map((u) => new Request(u, { cache: "reload" }))))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);

  // Never touch API calls — those go straight to the network,
  // app.js handles offline fallback for those itself.
  if (event.request.method !== "GET" || url.pathname.includes("/api/")) {
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((response) => {
        const clone = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        return response;
      });
    })
  );
});
