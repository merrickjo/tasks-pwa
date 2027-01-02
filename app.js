// Tasks PWA — app logic
// Talks to the Cloudflare Worker (see /worker), which holds every credential.
// Tasks live in D1 and are mirrored to the Obsidian vault (Notch/Tasks) by the
// Mac sync job; Notion was retired 28 Sep 2026.

// BUG-05: cache shape carries syncedAt metadata alongside tasks, so an
// offline boot can tell "legitimately empty synced list" (metadata present,
// zero tasks) from "no cache at all" (metadata absent) — getCache() used to
// return [] for both, which rendered a connection error over a real "No
// open tasks" state. One-time fallback reads the old bare-array key.
// 4.3.3 — shown on the date line so "which version am I on?" is answerable at a glance.
const APP_BUILD = "v4.10.0";
const CACHE_KEY = "tasks-cache-v2";
const LEGACY_CACHE_KEY = "tasks-cache-v1";
const CFG_KEY = "tasks-cfg-v1";

function getConfig() {
  try { return JSON.parse(localStorage.getItem(CFG_KEY)); } catch { return null; }
}
function setConfig(cfg) { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); }

// --- 3.1: background-mode resolution (cream / charcoal) ---
// System preference is the default; a manual tap on the topbar control
// pins a mode. THEME_KEY is a contracted localStorage-key addition,
// declared in the same commit that introduces it (the 2.6 rule bans
// *silent* key additions, not additions).
const THEME_KEY = "tasks-theme-v1";
// 4.0: three modes, not two. The daily driver is now a Bigme HiBreak Pro
// B&W (E Ink Carta, 16 grey levels), so "eink" is the DEFAULT resolution
// rather than an opt-in — an unsaved key lands on e-ink regardless of
// what prefers-color-scheme reports, because the panel constraint is a
// property of the hardware, not of a user preference the OS knows about.
// Cream and charcoal stay reachable by cycling the topbar control.
// tasks-theme-v1 keeps its key: "dark"/"light" values already stored on
// other devices still parse and still win over the default.
const THEMES = ["eink", "light", "dark"];
const DEFAULT_THEME = "eink";
const THEME_COLOR = { eink: "#FFFFFF", light: "#F0EDE4", dark: "#232C2D" };
function effectiveTheme() { return savedTheme() || DEFAULT_THEME; }
function savedTheme() {
  try {
    const v = localStorage.getItem(THEME_KEY);
    return THEMES.includes(v) ? v : null;
  } catch { return null; }
}
function systemTheme() {
  return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark" : "light";
}
function applyTheme() {
  const eff = effectiveTheme();
  document.documentElement.dataset.theme = eff;
  // Keep the iOS status bar on the active surface. These two hexes mirror
  // the token block (--nk-cream / --nk-charcoal) — markup can't read CSS
  // variables, so they're pinned here by reference.
  const modeColor = THEME_COLOR[eff];
  // Android shell (APK 1.3+): paint the status and navigation bars to match.
  if (window.NotchInk && window.NotchInk.bars) window.NotchInk.bars(modeColor, eff === "dark");
  ["meta-theme-light", "meta-theme-dark"].forEach((id) => {
    const m = document.getElementById(id);
    if (m) m.setAttribute("content", modeColor);
  });
  // 3.8: CONCURSUS grew its own mode-toggle button (same .mode-toggle class,
  // same icons, same tasks-theme-v1 contract) so the control carries over
  // between tabs instead of only existing on Tasks. concursus.js rebuilds
  // its copy from scratch on every render() (root.innerHTML reset), so
  // querying by class and syncing every match is what keeps both buttons
  // (when both happen to be in the DOM) showing the same icon, rather than
  // reaching for the old single #mode-toggle id.
  const icon = modeIcon(eff);
  document.querySelectorAll(".mode-toggle").forEach((btn) => { btn.innerHTML = icon; });
}

// 3.5: icon-only relabel — cream/charcoal is token vocabulary, not UI
// copy; users think light/dark, so the glyph carries that meaning
// instead. currentColor inherits --ink-soft from .mode-toggle, which is
// ≥4.5:1 on --bg in both modes (see 3.1 contrast-gate note) — well past
// the 3:1 UI-glyph bound, so no text fallback is needed. Icon mirrors the
// prior text state (sun = cream/light active, moon = charcoal/dark
// active), same click/storage contract as before.
const MODE_ICON_SUN = '<svg class="ck-ico" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2.5v2M12 19.5v2M4.5 4.5l1.4 1.4M18.1 18.1l1.4 1.4M2.5 12h2M19.5 12h2M4.5 19.5l1.4-1.4M18.1 5.9l1.4-1.4"></path></svg>';
const MODE_ICON_MOON = '<svg class="ck-ico" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>';
// 4.0: half-filled disc — the standard contrast glyph. Deliberately not a
// third crescent or sun variant: at 20px on this panel the three states
// have to be separable by silhouette alone, same rule the Area marks follow.
const MODE_ICON_EINK = '<svg class="ck-ico" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"></circle><path d="M12 3a9 9 0 0 0 0 18z" fill="currentColor" stroke="none"></path></svg>';
const REFRESH_ICON = '<svg class="ck-ico" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 0 0-14.5-4.5M4 4v4h4M4 13a8 8 0 0 0 14.5 4.5M20 20v-4h-4"/></svg>';
function modeIcon(eff) {
  return eff === "dark" ? MODE_ICON_MOON : eff === "light" ? MODE_ICON_SUN : MODE_ICON_EINK;
}
// Named (not inline) so concursus.js's own toggle button — same class,
// same icons, same storage key — can wire up to the exact same handler
// instead of re-implementing the flip logic a second time.
function toggleTheme() {
  const next = THEMES[(THEMES.indexOf(effectiveTheme()) + 1) % THEMES.length];
  try { localStorage.setItem(THEME_KEY, next); } catch {}
  applyTheme();
}
document.getElementById("mode-toggle").addEventListener("click", toggleTheme);
if (window.matchMedia) {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  if (mq.addEventListener) mq.addEventListener("change", applyTheme);
}
applyTheme();

// --- 3.2: motion tokens — JS reads the same tokens CSS declares, so no
// literal duration or curve exists in component code, and reduced motion
// (which zeroes the tokens at the CSS layer) collapses every JS-driven
// animation to an instant state change through the same single mechanism.
function motionMs(token) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  const n = parseFloat(v);
  if (!isFinite(n)) return 0;
  return v.endsWith("ms") ? n : n * 1000;
}
function motionEase() {
  return getComputedStyle(document.documentElement).getPropertyValue("--ease-standard").trim() || "ease";
}

function api(path) {
  const cfg = getConfig();
  return cfg.url.replace(/\/$/, "") + path;
}

// 4.9.8: every call gets a deadline. A Worker that accepts the connection
// but never answers used to leave fetch() pending forever, and anything
// awaiting it (a completed row's fade, a save) stuck mid-way.
const API_TIMEOUT_MS = 15000;
async function apiFetch(path, opts = {}) {
  const cfg = getConfig();
  const controller = opts.signal ? null : new AbortController();
  const timer = controller ? setTimeout(() => controller.abort(), API_TIMEOUT_MS) : null;
  let res;
  try {
    res = await fetch(api(path), {
      ...opts,
      signal: opts.signal || controller.signal,
      headers: {
        "content-type": "application/json",
        "x-app-key": cfg.key,
        ...(opts.headers || {}),
      },
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw Object.assign(new Error("request failed: " + res.status), { status: res.status, detail: body?.error, code: body?.code });
    }
    return await res.json();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

// 4.9.8: one short reason for a failed sync, shown next to the stale-data
// stamp so "Retry" says why instead of only that it failed.
function syncFailureReason(e) {
  if (!e) return "";
  if (e.name === "AbortError") return "server timed out";
  if (e.status === 401 || e.status === 403) return KEY_REJECTED + " (" + e.status + ")";
  if (e.status === 404) return "Worker URL not found (404)";
  if (e.status >= 500) return "server error " + e.status;
  if (e.status) return "error " + e.status;
  if (typeof navigator !== "undefined" && navigator.onLine === false) return "offline";
  return "can't reach the Worker";
}
const KEY_REJECTED = "app key rejected";
let lastSyncFailure = "";
// Ids whose "Done" PATCH is in flight; render() leaves them out.
const completing = new Set();

// --- setup flow ---
function showSetup() {
  // 4.9.8: reopened from "Reconnect" or Settings, so prefill what's saved.
  const cfg = getConfig();
  if (cfg) {
    document.getElementById("cfg-url").value = cfg.url || "";
    document.getElementById("cfg-key").value = "";
  }
  const cancelBtn = document.getElementById("cfg-cancel");
  if (cancelBtn) cancelBtn.style.display = cfg && cfg.url && cfg.key ? "block" : "none";
  document.getElementById("tabbar").style.display = "none";
  document.getElementById("bottom-scrim").style.display = "none";
  document.getElementById("setup").style.display = "block";
  document.getElementById("app").style.display = "none";
  for (const id of ["concursus-view", "calendar-view", "journal-view", "nitro-view"]) {
    const viewEl = document.getElementById(id);
    if (viewEl) viewEl.style.display = "none";
  }
}
function showApp() {
  document.getElementById("setup").style.display = "none";
  document.getElementById("app").style.display = "block";
  document.getElementById("tabbar").style.display = "flex";
  document.getElementById("bottom-scrim").style.display = "block";
  document.body.classList.add("app-shown"); // 4.8: desktop shell (sidebar) keys off this
  syncTodayPane();
}

// --- 4.8: desktop TODAY pane --------------------------------------------------
// Mounted only while the window is wide enough to show it (≥1280px, same
// breakpoint as styles.css), so phones and tablets never fetch for it.
const TODAY_MQ = window.matchMedia ? window.matchMedia("(min-width: 1280px)") : null;
function syncTodayPane() {
  if (typeof NOTCH_JOURNAL === "undefined" || !getConfig()) return;
  const pane = document.getElementById("today-pane");
  const wide = !!(TODAY_MQ && TODAY_MQ.matches) && document.body.classList.contains("app-shown");
  document.body.classList.toggle("today-on", wide);
  if (wide) NOTCH_JOURNAL.mountToday(pane);
  else NOTCH_JOURNAL.unmountToday();
}
if (TODAY_MQ) {
  if (TODAY_MQ.addEventListener) TODAY_MQ.addEventListener("change", syncTodayPane);
  else if (TODAY_MQ.addListener) TODAY_MQ.addListener(syncTodayPane);
}

document.getElementById("cfg-save").addEventListener("click", () => {
  const url = document.getElementById("cfg-url").value.trim();
  const key = document.getElementById("cfg-key").value.trim();
  if (!url || !key) return;
  const reconnecting = !!getConfig();
  setConfig({ url, key });
  if (reconnecting) { location.reload(); return; } // clean boot on the new key
  showApp();
  boot();
  initTabRouter();
});

document.getElementById("cfg-cancel")?.addEventListener("click", () => {
  showApp();
  if (typeof setActiveTab === "function") setActiveTab(activeTab);
});

document.getElementById("tasks-settings")?.addEventListener("click", showSetup);

// --- date helpers ---
// All date logic runs on the DEVICE LOCAL clock (Asia/Jakarta in practice).
// Never use toISOString() for "today" — it returns the UTC date, which in
// UTC+7 is *yesterday* between 00:00 and 07:00 local. That bug lived in v2.
function localISO(d = new Date()) {
  return d.getFullYear() + "-" +
    String(d.getMonth() + 1).padStart(2, "0") + "-" +
    String(d.getDate()).padStart(2, "0");
}
function todayISO() { return localISO(); }
// Upcoming Sunday, inclusive of today when today is Sunday.
function nextSundayISO() {
  const d = new Date();
  d.setDate(d.getDate() + ((7 - d.getDay()) % 7));
  return localISO(d);
}
function tomorrowISO() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return localISO(d);
}
// Notion can return full datetimes ("2026-07-19T00:00:00.000+07:00") — compare/display date part only
function dueDate(due) {
  return due ? due.slice(0, 10) : null;
}
function parseLocalISODate(iso) {
  const d = dueDate(iso);
  if (!d) return null;
  const parts = d.split("-").map((p) => parseInt(p, 10));
  if (parts.length !== 3 || parts.some((p) => Number.isNaN(p))) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}
function dayDiffFromToday(iso) {
  const target = parseLocalISODate(iso);
  const today = parseLocalISODate(todayISO());
  if (!target || !today) return null;
  return Math.round((target - today) / 86400000);
}
function shortDateLabel(iso, includeYear = false) {
  const d = parseLocalISODate(iso);
  if (!d) return dueDate(iso) || "";
  const day = d.getDate();
  const month = d.toLocaleDateString("en-US", { month: "short" });
  return includeYear ? `${day} ${month} ${d.getFullYear()}` : `${day} ${month}`;
}
function fullDateLabel(iso) {
  return shortDateLabel(iso, true);
}
function dueLabel(due, { suppressHeaderRepeat = false } = {}) {
  const d = dueDate(due);
  if (!d) return null;
  const diff = dayDiffFromToday(d);
  if (diff === null) return { text: d, aria: `due ${d}`, overdue: false, escalated: false };

  const dueLocal = parseLocalISODate(d);
  const todayLocal = parseLocalISODate(todayISO());
  const visualAbsolute = shortDateLabel(d, dueLocal.getFullYear() !== todayLocal.getFullYear());
  const spokenAbsolute = fullDateLabel(d);
  if (diff < 0) {
    const daysLate = Math.abs(diff);
    return {
      text: daysLate >= 14 ? `${daysLate}d late · ${shortDateLabel(d)}` : `${daysLate}d late`,
      aria: `due ${spokenAbsolute}, ${daysLate} ${daysLate === 1 ? "day" : "days"} late`,
      overdue: true,
      escalated: daysLate >= 14,
    };
  }
  if (diff === 0) {
    if (suppressHeaderRepeat) return null;
    return { text: "today", aria: `due ${spokenAbsolute}, today`, overdue: false, escalated: false };
  }
  if (diff === 1) return { text: "tomorrow", aria: `due ${spokenAbsolute}, tomorrow`, overdue: false, escalated: false };
  if (d <= nextSundayISO()) {
    return {
      text: parseLocalISODate(d).toLocaleDateString("en-US", { weekday: "short" }),
      aria: `due ${spokenAbsolute}`,
      overdue: false,
      escalated: false,
    };
  }
  return { text: visualAbsolute, aria: `due ${spokenAbsolute}`, overdue: false, escalated: false };
}
function isOverdue(due) {
  const d = dueDate(due);
  return d && d < todayISO();
}
function isToday(due) {
  return dueDate(due) === todayISO();
}

// --- areas (data vocabulary; used for tags, grouping, quick-add) ---
// 4.0.4 — monochrome geometric marks replace the colour emoji. On a B&W
// panel colour emoji desaturate to grey blobs (👨‍👩‍👦 was unreadable at
// 12px), and Personal's ● actively collided with the filled circle that
// now means Church. These five are the same silhouettes .area-dot draws,
// so the group header's dot, the row tag and the Area picker in both the
// capture bar and the edit sheet all speak one vocabulary. U+25A0-25CF,
// covered by every system font that ships on iOS and Android.
const AREAS = [
  { name: "Church", mark: "●", cls: "a-church" },
  { name: "Blibli", mark: "■", cls: "a-blibli" },
  { name: "Fitness", mark: "◆", cls: "a-fitness" },
  { name: "Family", mark: "○", cls: "a-family" },
  { name: "Personal", mark: "□", cls: "a-personal" },
];
function areaCls(name) {
  const a = AREAS.find((x) => x.name === name);
  return a ? a.cls : "";
}

// --- smart view system (backlog 1.3, absorbs 1.2) ---
// One chip row, views only — the 1.1 Area chips are retired. Undated tasks
// are EXCLUDED from smart views (date views stay date-honest); they live in
// All, grouped under their Area.
const VIEWS = [
  {
    id: "All", label: "All", defaultArea: "",
    grouping: "area",
    empty: "No open tasks.",
    match: () => true,
  },
  {
    id: "SundayPrep", label: "Sunday Prep", defaultArea: "Church",
    grouping: "date",
    empty: "Sunday Prep is clear. Nothing between you and the sermon.",
    match: (t) => t.area === "Church" && dueDate(t.due) !== null && dueDate(t.due) <= nextSundayISO(),
  },
  {
    id: "Workday", label: "Workday", defaultArea: "Blibli",
    grouping: "date",
    empty: "Workday clear. Blibli owes you nothing today.",
    match: (t) => t.area === "Blibli" && dueDate(t.due) !== null && dueDate(t.due) <= todayISO(),
  },
  {
    // 4.9: tasks grouped under their project (Obsidian project notes,
    // mirrored as /api/projects). Header carries the project's next step.
    id: "Projects", label: "Projects", defaultArea: "",
    grouping: "project",
    empty: "No task is tied to a project yet. Open a task and pick one.",
    match: (t) => !!t.projectId,
  },
  {
    id: "Weekend", label: "Weekend", defaultArea: "Family",
    grouping: "date",
    empty: "Weekend is open. Go live it.",
    match: (t) => (t.area === "Family" || t.area === "Fitness") && dueDate(t.due) !== null && dueDate(t.due) <= nextSundayISO(),
  },
];
function getView(id) { return VIEWS.find((v) => v.id === id) || VIEWS[0]; }
function viewTasks(all, id) { return all.filter(getView(id).match); }

// Time-aware default view. Precedence mirrors the backlog schedule table,
// top to bottom; first match wins.
function resolveDefaultView(d = new Date()) {
  const day = d.getDay(); // 0 = Sun … 6 = Sat
  const h = d.getHours() + d.getMinutes() / 60;
  if (day >= 1 && day <= 5 && h >= 8 && h < 18) return "Workday";      // Mon–Fri 08:00–18:00
  if ((day === 4 || day === 5) && h >= 18) return "SundayPrep";        // Thu & Fri from 18:00
  if ((day === 6 && h >= 18) || (day === 0 && h < 13)) return "SundayPrep"; // Sat 18:00 → Sun 13:00
  if (day === 6 && h >= 8 && h < 18) return "Weekend";                 // Sat 08:00–18:00
  if (day === 0 && h >= 13 && h < 17) return "Weekend";                // Sun 13:00–17:00
  if (day === 0 && h >= 17) return "All";                              // Sun from 17:00 — BuJo lens
  return "All";                                                        // all other hours
}

// Manual selection holds for the current session only (sessionStorage —
// a killed-and-reopened app is a fresh session, so cold opens re-resolve
// from the clock, exactly as 1.3 specifies).
const VIEW_SESSION_KEY = "tasks-view-v1";
let activeView = "All";
let viewManual = false;
(function initViewState() {
  try {
    const s = JSON.parse(sessionStorage.getItem(VIEW_SESSION_KEY));
    if (s && s.view && getView(s.view).id === s.view) {
      activeView = s.view;
      viewManual = !!s.manual;
      return;
    }
  } catch { /* fall through */ }
  activeView = resolveDefaultView();
})();
function saveViewState() {
  sessionStorage.setItem(VIEW_SESSION_KEY, JSON.stringify({ view: activeView, manual: viewManual }));
}

// Empty-view fallback: if the *scheduled* default view has zero tasks, open
// All instead (biweekly church prep makes an empty Sunday Prep legitimate).
// Only applies while the view is clock-driven — a manual pick is respected
// even when empty, because an empty smart view is a message, not an error.
function applyAutoView(all) {
  if (viewManual) return;
  let v = resolveDefaultView();
  if (v !== "All" && viewTasks(all, v).length === 0) v = "All";
  activeView = v;
  saveViewState();
}

// --- view chips ---
function renderChips(allTasks) {
  if (completing.size) allTasks = allTasks.filter((t) => !completing.has(t.id));
  const wrap = document.getElementById("view-chips");
  wrap.innerHTML = "";
  VIEWS.forEach((v) => {
    const btn = document.createElement("button");
    btn.className = "chip" + (activeView === v.id ? " active" : "");
    btn.textContent = v.label;
    const n = viewTasks(allTasks, v.id).length;
    if (v.id !== "All" && n > 0) {
      const b = document.createElement("span");
      b.className = "badge";
      b.textContent = n;
      btn.appendChild(b);
    }
    btn.addEventListener("click", () => switchView(v.id));
    wrap.appendChild(btn);
  });
}

function switchView(id) {
  if (id === activeView) return;
  activeView = id;
  viewManual = true; // holds for this session
  saveViewState();
  syncQuickAddArea();
  syncQuickAddDue();
  const prev = captureRects();
  const all = sortTasks(getCache());
  renderChips(all);
  render(all);
  playFlip(prev);
}

function syncQuickAddArea() {
  const sel = document.getElementById("new-area");
  if (sel) sel.value = getView(activeView).defaultArea;
}

// backlog 1.5: due-date quick-add. Same pattern as Area — the active view
// supplies a context default, an explicit chip pick always wins, and the
// default re-syncs on every view switch (not on every render, so a manual
// pick holds until the view actually changes — same lifecycle as Area).
let quickAddDue = "";
function viewDefaultDue(viewId) {
  if (viewId === "Workday") return todayISO();
  if (viewId === "SundayPrep") return nextSundayISO();
  if (viewId === "Weekend") return nextSundayISO(); // "Sunday" per spec
  return ""; // All → none
}
function syncQuickAddDue() {
  quickAddDue = viewDefaultDue(activeView);
  renderDueChips();
}
// FIX v4 (15 Jul): three attempts at disguising/hiding the native iOS date
// control (off-screen input, transparent overlay-on-label) were all
// unreliable on iOS WebKit/Brave — the browser can silently refuse to open
// a picker it doesn't consider a genuine, visible tap target. #new-due-custom
// is now a plain, visible <input type="date"> — no hiding, no overlay, no
// showPicker()/.click() script anywhere. The user taps the real control.
function renderDueChips() {
  const wrap = document.getElementById("new-due-chips");
  if (!wrap) return;
  const t = todayISO();
  const tm = tomorrowISO();
  wrap.querySelectorAll(".due-chip[data-due]").forEach((btn) => {
    const kind = btn.dataset.due;
    const val = kind === "today" ? t : kind === "tomorrow" ? tm : "";
    btn.classList.toggle("active", quickAddDue === val);
  });
  const customInput = document.getElementById("new-due-custom");
  const placeholder = document.getElementById("due-date-placeholder");
  if (customInput) {
    const isCustom = quickAddDue && quickAddDue !== t && quickAddDue !== tm;
    customInput.classList.toggle("active", !!isCustom);
    if (!isCustom) customInput.value = ""; // clear the visible field when a fixed chip wins
    // FIX v5: <input type="date"> has no working placeholder attribute in
    // any browser, so the field read as an unlabeled empty box. The "Date"
    // label sits under it and hides only once the field genuinely has a
    // value — driven from here since this is the one place both the chip
    // clicks and the native picker's change event already funnel through.
    if (placeholder) placeholder.classList.toggle("hidden", !!customInput.value);
  }
}
document.querySelectorAll("#new-due-chips .due-chip[data-due]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const kind = btn.dataset.due;
    quickAddDue = kind === "today" ? todayISO() : kind === "tomorrow" ? tomorrowISO() : "";
    renderDueChips();
  });
});
document.getElementById("new-due-custom").addEventListener("change", (e) => {
  if (!e.target.value) return;
  quickAddDue = e.target.value;
  renderDueChips();
});

// --- FLIP regroup animation (≤250ms budget, backlog 3.2) ---
// Same tasks, new lens — the animation IS the feedback. Rows are matched
// across renders by task id; moved rows glide, entering rows fade in.
function captureRects() {
  const m = new Map();
  document.querySelectorAll("#list .row").forEach((r) => m.set(r.dataset.id, r.getBoundingClientRect()));
  return m;
}
function playFlip(prev) {
  if (!prev || !("animate" in Element.prototype)) return;
  // Reduced motion zeroes the tokens (3.2): instant state change, no
  // partial concessions — same gate the CSS layer uses.
  if (motionMs("--dur-base") === 0) return;
  const ease = motionEase();
  document.querySelectorAll("#list .row").forEach((r) => {
    const old = prev.get(r.dataset.id);
    if (!old) {
      // Entering row (incl. task add, which only re-renders after the
      // Worker confirms — 1.6's confirm-then-render holds, so nothing
      // animates on optimism): fade + 8px translate-up, --dur-base.
      r.animate(
        [{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }],
        { duration: motionMs("--dur-base"), easing: ease }
      );
      return;
    }
    const now = r.getBoundingClientRect();
    const dx = old.left - now.left;
    const dy = old.top - now.top;
    if (dx || dy) {
      // Moved row: transform-only glide inside the ≤250ms budget.
      r.animate(
        [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }],
        { duration: motionMs("--dur-max"), easing: ease }
      );
    }
  });
}

// --- Area-group collapse state (persists across sessions; UI preference,
// not task state — the ground rule concerns data Notion can't see, and
// Notion never needs to see which groups you folded on your phone) ---
const COLLAPSE_KEY = "tasks-groups-collapsed-v1";
function getCollapsed() {
  try { return JSON.parse(localStorage.getItem(COLLAPSE_KEY)) || {}; } catch { return {}; }
}
function setCollapsed(map) { localStorage.setItem(COLLAPSE_KEY, JSON.stringify(map)); }

// --- rendering ---
function render(allTasks) {
  // 4.8: the desktop Today pane lists tasks due today — keep it current.
  if (typeof NOTCH_JOURNAL !== "undefined") NOTCH_JOURNAL.todaySoon();
  // 4.9.8: a task being completed leaves the list at once, so its row
  // never sits there as an invisible, full-height gap while the PATCH
  // is in flight. It comes back only if the server refuses it.
  if (completing.size) allTasks = allTasks.filter((t) => !completing.has(t.id));
  const view = getView(activeView);
  const tasks = viewTasks(allTasks, view.id);
  const list = document.getElementById("list");

  document.getElementById("view-title").textContent = view.id === "All" ? "All" : view.label;
  const countText = view.id === "All"
    ? (tasks.length ? `· ${tasks.length} open` : "")
    : `· ${tasks.length} of ${allTasks.length} open`;
  document.getElementById("task-count").textContent = countText;
  document.getElementById("today-date").textContent = new Date().toLocaleDateString(undefined, {
    weekday: "long", month: "short", day: "numeric",
  }) + " · " + APP_BUILD;

  // Phase 3 req 7 -- the mandate ring is independent of Notion task state
  // and every Tasks view, so it renders on every call here, not gated on
  // whether the current view has any Notion tasks.
  renderMandateRing();

  list.innerHTML = "";
  // Phase 3 req 5 -- the CONCURSUS · TODAY group renders above every
  // Notion-backed group, in every view (All / Sunday Prep / Workday /
  // Weekend), independent of whether THIS view's Notion filter matches
  // anything. It's a no-op (renders nothing) when there's no roll today,
  // which is also why this must run before the empty-view early return
  // below -- an empty Notion view is not the same thing as nothing to show.
  renderConcursusGroup(list);
  // 4.3: today's work meetings (Outlook → notch-cal → Worker). Same rule
  // as CONCURSUS: independent of the Tasks view, renders above it, no-op
  // when there's nothing today.
  renderAgendaGroup(list);
  // 4.10: the Hebrew plan's row (hebrew.js). Same rule: above the task
  // groups, independent of the view, no-op on Sundays and outside the plan.
  if (typeof renderHebrewGroup === "function") renderHebrewGroup(list);

  if (!tasks.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = view.empty;
    list.appendChild(empty);
    return;
  }

  if (view.grouping === "area") {
    renderAreaGroups(list, tasks);
  } else if (view.grouping === "project") {
    renderProjectGroups(list, tasks);
  } else {
    renderDateGroups(list, tasks);
  }
}

// --- 4.3: AGENDA · TODAY — calendar mirror ---
// Read-only. notch-cal on the Mac pushes Outlook titles + times to the
// Worker (/api/events); the PWA fetches today's slice, caches it per day
// so it survives offline launches, and never writes back. Tapping a row
// does nothing — the calendar of record stays in Outlook.
const AGENDA_KEY = "agenda-cache-v1";
const AGENDA_STALE_MS = 3 * 60 * 60 * 1000; // older than this → show "synced HH:MM"
const AGENDA_REFETCH_MS = 10 * 60 * 1000;   // resume refetch throttle
let agendaFetchedAt = 0;

function getAgenda() {
  try {
    const a = JSON.parse(localStorage.getItem(AGENDA_KEY));
    if (a && a.date === todayISO() && Array.isArray(a.events)) return a;
  } catch {}
  return null; // yesterday's cache is never shown as today
}
function setAgenda(a) {
  try { localStorage.setItem(AGENDA_KEY, JSON.stringify(a)); } catch {}
}

function hhmm(iso) {
  const d = new Date(iso);
  return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
}

// 4.3.1 — scroll budget. The agenda is a glance, not a list: by default it
// shows only what's still ahead, capped at AGENDA_CAP rows, so an invite
// storm can never push the task list off-screen. Finished meetings drop
// out; a single toggle row reveals the full day. The expanded state is
// session-only and resets on reload, so the default view is always short.
const AGENDA_CAP = 3;
let agendaExpanded = false;

function renderAgendaRow(list, e, now) {
  const start = Date.parse(e.start);
  const end = Date.parse(e.end);
  const row = document.createElement("div");
  row.className = "row agenda-row";
  if (!e.allDay && end <= now) row.classList.add("past");
  if (!e.allDay && start <= now && now < end) row.classList.add("now");

  const time = document.createElement("div");
  time.className = "agenda-time";
  time.textContent = e.allDay ? "all day" : hhmm(e.start);
  if (!e.allDay) {
    const until = document.createElement("span");
    until.textContent = hhmm(e.end);
    time.appendChild(until);
  }

  const body = document.createElement("div");
  body.className = "row-body";
  body.style.cursor = "default";
  const title = document.createElement("div");
  title.className = "row-title";
  title.textContent = e.title;
  body.appendChild(title);

  row.appendChild(time);
  row.appendChild(body);
  list.appendChild(row);
}

let agendaError = null; // 4.3.3 — last fetch failure, shown instead of silence

function renderAgendaGroup(list) {
  const agenda = getAgenda();
  if (!agenda && agendaError) {
    const h = document.createElement("div");
    h.className = "section-label agenda-group-label";
    h.textContent = `AGENDA · couldn't load (${agendaError})`;
    list.appendChild(h);
    return;
  }
  if (!agenda || !agenda.events.length) return;
  const now = Date.now();
  const all = agenda.events;
  const ahead = all.filter((e) => e.allDay || Date.parse(e.end) > now);
  const doneCount = all.length - ahead.length;

  const h = document.createElement("div");
  h.className = "section-label agenda-group-label";
  const label = document.createElement("span");
  label.textContent = ahead.length
    ? `AGENDA · ${ahead.length} LEFT TODAY`
    : `AGENDA · ALL ${all.length} DONE`;
  h.appendChild(label);
  if (agenda.syncedAt && now - Date.parse(agenda.syncedAt) > AGENDA_STALE_MS) {
    const s = document.createElement("span");
    s.className = "agenda-stale";
    s.textContent = "synced " + hhmm(agenda.syncedAt);
    h.appendChild(s);
  }
  list.appendChild(h);

  const shown = agendaExpanded ? all : ahead.slice(0, AGENDA_CAP);
  shown.forEach((e) => renderAgendaRow(list, e, now));

  // One toggle row, only when something is hidden (or to collapse again).
  const hiddenLater = ahead.length - Math.min(ahead.length, AGENDA_CAP);
  if (agendaExpanded || hiddenLater > 0 || doneCount > 0) {
    const parts = [];
    if (hiddenLater > 0) parts.push(`${hiddenLater} later`);
    if (doneCount > 0) parts.push(`${doneCount} earlier`);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "agenda-more";
    btn.textContent = agendaExpanded ? "Show less" : `Show all · ${parts.join(" · ")}`;
    btn.setAttribute("aria-expanded", String(agendaExpanded));
    btn.addEventListener("click", () => {
      if (wasDrag()) return; // 4.0.2 — a scroll gesture isn't a tap
      agendaExpanded = !agendaExpanded;
      if (hasCacheMetadata()) render(sortTasks(getCache()));
    });
    list.appendChild(btn);
  }
}

// Fire-and-forget: the agenda never blocks or fails the Tasks load. On
// success it re-renders from the task cache only when something changed.
async function refreshAgenda() {
  agendaFetchedAt = Date.now();
  try {
    const date = todayISO();
    const fresh = await apiFetch(`/api/agenda?date=${date}`);
    agendaError = null;
    const before = JSON.stringify(getAgenda());
    const next = { date, syncedAt: fresh.syncedAt, events: fresh.events || [] };
    if (JSON.stringify(next) === before) return;
    setAgenda(next);
    if (hasCacheMetadata()) render(sortTasks(getCache()));
  } catch (e) {
    // offline or Worker unreachable — keep whatever today's cache holds,
    // but say so when there's nothing cached to show.
    agendaError = String((e && e.message) || e).replace("request failed: ", "HTTP ");
    if (!getAgenda() && hasCacheMetadata()) render(sortTasks(getCache()));
  }
}

// --- Phase 3: CONCURSUS · TODAY projection (roll-to-Tasks) ---
// Synthetic, local-only rows. Never touches tasks-cache-v2, never calls
// apiFetch/api() -- completion here only ever calls CONCURSUS.toggleDomain(),
// which writes exclusively to concursus-state-v1 (req 10).

// 2.1 — Today's Mandate Ring. Replaces the old text strip
// (`CONCURSUS · Roll N · n/5`) outright; the two are never rendered
// together. One segmented donut, five mandate domains in fixed order —
// Intake → Synthesis → Exercise → Scripture → Family — distinguished by
// label and position, not five hues. Data comes exclusively from
// CONCURSUS.status(); zero Worker or Notion calls on this path.
const RING_DOMAINS = [
  ["intake", "Intake"],
  ["synthesis", "Synthesis"],
  ["exercise", "Exercise"],
  ["scripture", "Scripture"],
  ["family", "Family"],
];

// One-shot completion animation bookkeeping: a segment animates only when
// it flips incomplete → complete between two renders of the SAME local
// date (i.e. after a confirmed local write). Mount (lastRingDone === null),
// resume re-renders (no flip), midnight resets, and re-rolls (flips are
// true → false only) all render statically — no replay, per acceptance.
let lastRingDate = null;
let lastRingDone = null;

// 72° per segment, 10° gap → 62° arc, starting at 12 o'clock, clockwise.
// Butt caps, not round: flat print-style geometry per the Signature Lock.
function ringSegPath(i) {
  const c = 32, r = 26, span = 62;
  const start = -90 + i * 72 + 5;
  const a1 = (start * Math.PI) / 180;
  const a2 = ((start + span) * Math.PI) / 180;
  const p = (a) => (c + r * Math.cos(a)).toFixed(2) + " " + (c + r * Math.sin(a)).toFixed(2);
  return `M ${p(a1)} A ${r} ${r} 0 0 1 ${p(a2)}`;
}

function renderMandateRing() {
  const ring = document.getElementById("mandate-ring");
  if (!ring) return;
  // Defensive: boot() calls render() synchronously (before its first
  // await), which happens before concursus.js -- the next <script> tag --
  // has executed. CONCURSUS won't exist yet on that very first call. Every
  // later render() call (post-boot, post-DOMContentLoaded) is safe; this
  // guard only covers that one early window rather than relying on timing.
  if (typeof CONCURSUS === "undefined") return;
  const s = CONCURSUS.status();
  if (s.roll === null) {
    ring.classList.remove("show", "notch");
    ring.innerHTML = "";
    ring.setAttribute("aria-label", "Open CONCURSUS");
    lastRingDate = null;
    lastRingDone = null;
    return;
  }

  const sameDay = lastRingDone !== null && lastRingDate === s.date;
  const justDone = new Set(
    RING_DOMAINS.filter(([k]) => sameDay && !lastRingDone[k] && s.domains[k]).map(([k]) => k)
  );
  lastRingDate = s.date;
  lastRingDone = { ...s.domains };

  // 2.1.1 — each segment is a neutral track plus a domain-colored arc in
  // the locked map (Intake teal / Synthesis charcoal / Exercise coral /
  // Scripture tan / Family burnt coral). Opacity carries state; the class
  // list, labels, and aria name still carry it without color.
  const segs = RING_DOMAINS.map(([key], i) =>
    `<path class="ring-track" d="${ringSegPath(i)}"/>` +
    `<path class="ring-seg dom-${key}${s.domains[key] ? " done" : ""}${justDone.has(key) ? " just-done" : ""}" d="${ringSegPath(i)}"/>`
  ).join("");

  const legend = RING_DOMAINS.map(([key, label]) => {
    const done = s.domains[key];
    return `<span class="ring-label${done ? " done" : ""}"><i class="ring-dot dom-${key}${done ? " done" : ""}" aria-hidden="true"></i>${label} <span class="ring-label-state">${done ? "✓" : "—"}</span></span>`;
  }).join("");

  // NOTCH renders at 5/5 and only at 5/5.
  const notchLine = s.notch ? `<div class="ring-notch">⚡ NOTCH POINT EARNED</div>` : "";

  ring.innerHTML =
    `<svg class="ring-svg" viewBox="0 0 64 64" aria-hidden="true" focusable="false">${segs}` +
    `<text class="ring-count" x="32" y="32" text-anchor="middle" dominant-baseline="central">${s.done}/${s.total}</text></svg>` +
    `<div class="ring-body"><div class="ring-legend">${legend}</div>${notchLine}</div>`;

  // The container is a single button; its accessible name carries every
  // segment's state directly, without relying on color or glyphs.
  const states = RING_DOMAINS.map(([key, label]) => `${label} ${s.domains[key] ? "complete" : "incomplete"}`).join(", ");
  ring.setAttribute("aria-label",
    `Mandate ring: ${s.done} of ${s.total} complete. ${states}.` +
    (s.notch ? " Notch point earned." : "") + " Opens CONCURSUS.");

  ring.classList.add("show");
  ring.classList.toggle("notch", s.notch);
}

// Fixed order (req 5): CONCURSUS.getProjectedTasks() already returns
// Intake, Synthesis, Exercise, Scripture, Family in that order (DOMAIN_KEYS
// in concursus.js, DM3-01) -- rendered here in the order given, not re-sorted.
function renderConcursusGroup(list) {
  if (typeof CONCURSUS === "undefined") return; // see renderConcursusStrip()
  const projected = CONCURSUS.getProjectedTasks(); // [] before a roll, or on a fail-closed resolution error
  if (!projected.length) return;

  const h = document.createElement("div");
  h.className = "section-label concursus-group-label";
  h.textContent = "CONCURSUS · TODAY";
  list.appendChild(h);
  projected.forEach((t) => list.appendChild(renderConcursusRow(t)));
}

function renderConcursusRow(task) {
  const row = document.createElement("div");
  row.className = "row concursus-row" + (task.completed ? " completed" : "");
  row.dataset.id = task.id;

  const check = document.createElement("button");
  check.className = "check" + (task.completed ? " checked" : "");
  check.setAttribute("aria-label",
    (task.completed ? "Mark incomplete: " : "Mark done: ") + task.title);
  check.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="4,13 9,18 20,6"/></svg>`;
  check.addEventListener("click", (e) => {
    e.stopPropagation();
    if (wasDrag()) return; // 4.0.2 — the gesture was a scroll, not a tap
    // req 6 -- the only mutation path, shared with the CONCURSUS tab. Its
    // own subscribe notification (wired in initTabRouter) re-renders this
    // surface too, but re-render directly here as well so a same-tab tap
    // doesn't depend on that ordering to feel immediate.
    CONCURSUS.toggleDomain(task.domain);
    // AB-03: on a first-ever offline launch there's no cache metadata yet and
    // #list is showing the "Can't reach the server" state (see boot()). A
    // full render(all) here would silently replace that with an empty
    // "No open tasks" list. Preserve the connection-error state instead —
    // same gating boot() already applies.
    if (hasCacheMetadata()) {
      const all = sortTasks(getCache());
      render(all);
    }
  });

  const body = document.createElement("div");
  body.className = "row-body";
  // No click-to-edit listener: req 5 -- this group can't be reassigned,
  // reordered, or given a due date, so there's no edit sheet for it.
  body.style.cursor = "default";

  const eyebrow = document.createElement("div");
  eyebrow.className = "row-eyebrow";
  eyebrow.textContent = "CONCURSUS · " + task.domain.toUpperCase();

  const title = document.createElement("div");
  title.className = "row-title";
  title.textContent = task.title;

  const detail = document.createElement("div");
  detail.className = "row-detail";
  detail.textContent = task.detail;

  body.appendChild(eyebrow);
  body.appendChild(title);
  body.appendChild(detail);

  if (task.href) {
    const a = document.createElement("a");
    a.href = task.href;
    a.target = "_blank";
    a.rel = "noopener";
    a.className = "row-link";
    a.textContent = "Open Novaxa ↗";
    a.addEventListener("click", (e) => e.stopPropagation());
    body.appendChild(a);
  }

  row.appendChild(check);
  row.appendChild(body);
  return row;
}

document.getElementById("mandate-ring").addEventListener("click", () => setActiveTab("concursus"));
document.getElementById("mandate-ring").addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    setActiveTab("concursus");
  }
});

// Smart views: fixed date grouping — Overdue / Today / Upcoming.
function renderDateGroups(list, tasks) {
  const overdue = tasks.filter((t) => isOverdue(t.due));
  const today = tasks.filter((t) => isToday(t.due));
  const upcoming = tasks.filter((t) => !isOverdue(t.due) && !isToday(t.due));
  [
    ["Overdue", overdue],
    ["Today", today],
    ["Upcoming", upcoming],
  ].forEach(([label, group]) => {
    if (!group.length) return;
    const h = document.createElement("div");
    h.className = "section-label";
    h.textContent = label;
    list.appendChild(h);
    group.forEach((t) => list.appendChild(renderRow(t, { dateGroup: label })));
  });
}

// All view: fixed Area grouping. Empty groups stay visible ("Family — 0") —
// that IS the domain balance signal, previewing 2.2 before it ships.
// Tasks with no Area land in a trailing "No Area" group (shown only when
// nonempty — an empty triage bucket carries no signal).
// --- 4.9 projects (Worker v12) ---
// Read-mostly mirror of the Obsidian project notes. Cached like tasks so the
// edit sheet's picker and the Projects view work offline.
const PROJECTS_KEY = "notch-projects-v1";
const SPACE_LABEL = { work: "Work", ministry: "Ministry", study: "Study" };
function getProjects() {
  try { const v = JSON.parse(localStorage.getItem(PROJECTS_KEY)); return Array.isArray(v) ? v : []; }
  catch { return []; }
}
function setProjects(list) { try { localStorage.setItem(PROJECTS_KEY, JSON.stringify(list)); } catch { /* full */ } }
function projectById(id) { return id ? getProjects().find((p) => p.id === id) || null : null; }
async function refreshProjects() {
  try {
    const { projects } = await apiFetch("/api/projects");
    setProjects(projects || []);
    if (hasCacheMetadata()) render(sortTasks(getCache()));
  } catch { /* offline or pre-v12 Worker: keep the cached list */ }
}
function fillProjectSelect(sel, currentId) {
  sel.innerHTML = "";
  const none = document.createElement("option");
  none.value = ""; none.textContent = "No project";
  sel.appendChild(none);
  const list = getProjects().filter((p) => p.status !== "Done" || p.id === currentId);
  ["work", "ministry", "study", null].forEach((sp) => {
    const items = list.filter((p) => (p.space || null) === sp);
    if (!items.length) return;
    const g = document.createElement("optgroup");
    g.label = sp ? SPACE_LABEL[sp] : "Other";
    items.forEach((p) => {
      const o = document.createElement("option");
      o.value = p.id;
      o.textContent = p.status === "Paused" ? `${p.title} (paused)` : p.title;
      g.appendChild(o);
    });
    sel.appendChild(g);
  });
  // A task can point at a project this device hasn't fetched yet; keep it.
  if (currentId && !list.some((p) => p.id === currentId)) {
    const o = document.createElement("option");
    o.value = currentId; o.textContent = "(project not synced yet)";
    sel.appendChild(o);
  }
  sel.value = currentId || "";
}
function renderProjectGroups(list, tasks) {
  const collapsed = getCollapsed();
  const byId = new Map();
  tasks.forEach((t) => { if (!byId.has(t.projectId)) byId.set(t.projectId, []); byId.get(t.projectId).push(t); });
  const groups = [...byId.entries()].map(([id, items]) => ({ id, p: projectById(id), items }))
    .sort((a, b) => {
      const da = a.p && a.p.nextDue, db = b.p && b.p.nextDue;
      if (da && db && da !== db) return da < db ? -1 : 1;
      if (da && !db) return -1;
      if (db && !da) return 1;
      return ((a.p && a.p.title) || "").localeCompare((b.p && b.p.title) || "");
    });
  groups.forEach((g) => {
    const key = "P:" + g.id;
    const isCollapsed = !!collapsed[key];
    const head = document.createElement("button");
    head.className = "area-head project-head" + (isCollapsed ? " collapsed" : "");
    const title = g.p ? g.p.title : "Project not synced yet";
    const next = g.p && g.p.next ? g.p.next : "";
    const when = g.p && g.p.nextDue ? dueLabel(g.p.nextDue) : null;
    head.innerHTML =
      `<span class="project-text"><span class="area-name"></span><span class="project-next"></span></span>` +
      `<span class="area-count">${g.items.length}</span>` +
      `<svg class="area-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6,9 12,15 18,9"/></svg>`;
    head.querySelector(".area-name").textContent = title;
    head.querySelector(".project-next").textContent = next ? (when ? `${next} · ${when.text}` : next) : "";
    const bodyWrap = document.createElement("div");
    bodyWrap.className = "group-body" + (isCollapsed ? " collapsed" : "");
    g.items.forEach((t) => bodyWrap.appendChild(renderRow(t, { inProject: true })));
    head.addEventListener("click", () => {
      if (wasDrag()) return;
      const map = getCollapsed();
      map[key] = !map[key];
      setCollapsed(map);
      head.classList.toggle("collapsed", map[key]);
      bodyWrap.classList.toggle("collapsed", map[key]);
    });
    list.appendChild(head);
    list.appendChild(bodyWrap);
  });
}

function renderAreaGroups(list, tasks) {
  const collapsed = getCollapsed();
  const groups = AREAS.map((a) => ({
    key: a.name,
    label: a.name,
    cls: a.cls,
    items: tasks.filter((t) => t.area === a.name),
    alwaysShow: true,
  }));
  const noArea = tasks.filter((t) => !t.area);
  if (noArea.length) {
    groups.push({ key: "NoArea", label: "No Area", cls: "a-noarea", items: noArea, alwaysShow: false });
  }

  groups.forEach((g) => {
    if (!g.items.length && !g.alwaysShow) return;
    const isCollapsed = !!collapsed[g.key];

    const head = document.createElement("button");
    head.className = "area-head " + g.cls + (isCollapsed ? " collapsed" : "") + (!g.items.length ? " zero" : "");
    head.innerHTML =
      `<span class="area-dot"></span>` +
      // no glyph here: .area-dot already draws this Area's mark immediately
      // to the left, and repeating it was the redundancy that made the old
      // emoji read as noise.
      `<span class="area-name">${g.label}</span>` +
      `<span class="area-count">${g.items.length}</span>` +
      `<svg class="area-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="6,9 12,15 18,9"/></svg>`;

    const bodyWrap = document.createElement("div");
    bodyWrap.className = "group-body" + (isCollapsed ? " collapsed" : "");
    g.items.forEach((t) => bodyWrap.appendChild(renderRow(t)));

    head.addEventListener("click", () => {
      if (wasDrag()) return; // 4.0.2 — the gesture was a scroll, not a tap
      const map = getCollapsed();
      map[g.key] = !map[g.key];
      setCollapsed(map);
      head.classList.toggle("collapsed", map[g.key]);
      bodyWrap.classList.toggle("collapsed", map[g.key]);
    });

    list.appendChild(head);
    list.appendChild(bodyWrap);
  });
}

// --- 4.0.2: tap-vs-drag arbitration -------------------------------------
// Scrolling the Tasks list was intermittently dead on the HiBreak, while
// the section headers scrolled fine. Cause: .row-body opens the edit
// sheet on CLICK, and openEditSheet() sets body.sheet-open, which is
// `overflow: hidden` on <body>. A swipe the browser resolves as a click
// therefore LOCKS page scroll. Headers were immune because .area-head
// only toggles a collapse class and .section-label has no listener at
// all — exactly the reported split.
//
// Why it is intermittent, and why it only showed up on this device: a
// slow e-ink panel invites slow, short swipes, and a gesture that stays
// inside the browser's tap-slop threshold fires a click. A fast flick
// clears the threshold and scrolls. On the iPhone the swipes were
// quicker, so it almost never tripped. In e-ink mode the motion tokens
// are 0ms, so the sheet appears with no transition and a following swipe
// hits the backdrop and dismisses it — the net visible effect is
// "nothing happened" rather than "a sheet opened".
//
// The same class of bug sat on the checkboxes, and worse: a slow swipe
// starting on one would COMPLETE the task. Guarded here too.
//
// One delegated, passive, capture-phase tracker rather than per-row
// listeners — #list is rebuilt on every render and rows are unbounded.
const TAP_SLOP = 12; // px of travel past which a gesture is a scroll, not a tap
let gestureOrigin = null;
let gestureDragged = false;
function beginGesture(x, y) { gestureOrigin = { x, y }; gestureDragged = false; }
function moveGesture(x, y) {
  if (!gestureOrigin || gestureDragged) return;
  if (Math.hypot(x - gestureOrigin.x, y - gestureOrigin.y) > TAP_SLOP) gestureDragged = true;
}
document.addEventListener("touchstart", (e) => {
  const t = e.touches && e.touches[0];
  if (t) beginGesture(t.clientX, t.clientY);
}, { passive: true, capture: true });
document.addEventListener("touchmove", (e) => {
  const t = e.touches && e.touches[0];
  if (t) moveGesture(t.clientX, t.clientY);
}, { passive: true, capture: true });
document.addEventListener("mousedown", (e) => beginGesture(e.clientX, e.clientY), { capture: true });
document.addEventListener("mousemove", (e) => {
  if (e.buttons) moveGesture(e.clientX, e.clientY);
}, { passive: true, capture: true });
// True when the gesture that produced this click travelled far enough to
// have been a scroll. Read once per click — the flag resets on next press.
function wasDrag() { return gestureDragged; }

function renderRow(task, opts = {}) {
  const row = document.createElement("div");
  row.className = "row";
  row.dataset.id = task.id;

  const check = document.createElement("button");
  check.className = "check";
  check.setAttribute("aria-label", "Mark done");
  check.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="4,13 9,18 20,6"/></svg>`;
  // 1.6: checkbox stays completion-only — stopPropagation so a tap here
  // never bubbles to the row body's click-to-edit listener below.
  check.addEventListener("click", (e) => {
    e.stopPropagation();
    if (wasDrag()) return; // 4.0.2 — the gesture was a scroll, not a tap
    completeTask(task, row, check);
  });

  const body = document.createElement("div");
  body.className = "row-body";
  body.addEventListener("click", () => {
    if (wasDrag()) return; // 4.0.2 — see the tap-vs-drag note above
    openEditSheet(task, body);
  });

  const title = document.createElement("div");
  title.className = "row-title";
  title.textContent = task.title;

  const meta = document.createElement("div");
  meta.className = "row-meta";

  const prTag = document.createElement("span");
  const prCode = (task.priority || "").slice(0, 2).toLowerCase();
  prTag.className = "tag " + (prCode === "p1" ? "p1" : prCode === "p2" ? "p2" : "");
  prTag.textContent = prCode || "p3";
  meta.appendChild(prTag);

  if (task.due) {
    const info = dueLabel(task.due, { suppressHeaderRepeat: opts.dateGroup === "Today" });
    if (info) {
      const dueTag = document.createElement("span");
      dueTag.className = "tag due-label" +
        (info.overdue ? " due-overdue" : "") +
        (info.escalated ? " due-escalated" : "");
      dueTag.textContent = info.text;
      dueTag.setAttribute("aria-label", info.aria);
      meta.appendChild(dueTag);
    }
  }

  if (task.area) {
    const areaTag = document.createElement("span");
    areaTag.className = "tag area " + areaCls(task.area);
    const a = AREAS.find((x) => x.name === task.area);
    // Smart views group by date, so this tag is the only Area signal on the
    // row — it keeps the mark even though the All view's header has one.
    areaTag.textContent = a && a.mark ? `${a.mark} ${task.area}` : task.area;
    meta.appendChild(areaTag);
  }

  if (task.projectId && !opts.inProject) {
    const p = projectById(task.projectId);
    if (p) {
      const projTag = document.createElement("span");
      projTag.className = "tag project-tag";
      projTag.textContent = p.title.length > 26 ? p.title.slice(0, 25).trimEnd() + "…" : p.title;
      meta.appendChild(projTag);
    }
  }

  if (task.label) {
    const labelTag = document.createElement("span");
    labelTag.className = "tag";
    labelTag.textContent = task.label;
    meta.appendChild(labelTag);
  }

  body.appendChild(title);
  body.appendChild(meta);
  row.appendChild(check);
  row.appendChild(body);
  return row;
}

// --- actions ---
// 4.9.8: the list closes up as soon as the row has faded, without waiting
// for the server. Completion used to reflow only after the PATCH came back,
// so on a slow or unreachable Worker each ticked task left a blank,
// row-height band (opacity 0, still in the layout) until a reload.
function rerenderTasks(withFlip) {
  const all = sortTasks(getCache());
  renderChips(all);
  const prev = withFlip ? captureRects() : null;
  render(all);
  if (prev) playFlip(prev);
}

function tap(pattern = 12) {
  try { navigator.vibrate?.(pattern); } catch {}
}

async function completeTask(task, rowEl, checkEl) {
  if (completing.has(task.id)) return;
  completing.add(task.id);
  checkEl.classList.add("checking");
  rowEl.classList.add("done");
  // 3.2: wait out the check-fill + row fade (token-driven), then FLIP
  // the reflow — remaining rows glide into place instead of jumping.
  let faded = false;
  const fade = new Promise((resolve) => setTimeout(() => {
    faded = true;
    if (completing.has(task.id)) rerenderTasks(true);
    resolve();
  }, motionMs("--dur-max") + 10));
  try {
    await apiFetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      body: JSON.stringify({ status: "Done" }),
    });
    await fade;
    tap(12);
    // BUG-02: same cache-update + full-render path addTask() uses, so
    // counts, date sections and the empty state stay current.
    setCache(getCache().filter((t) => t.id !== task.id));
    completing.delete(task.id);
    rerenderTasks(false);
  } catch (e) {
    completing.delete(task.id);
    if (faded) {
      rerenderTasks(true); // the task comes back where it was
    } else {
      checkEl.classList.remove("checking");
      rowEl.classList.remove("done");
    }
    alert("Couldn't mark it done (" + syncFailureReason(e) + "). Try again when the server is back.");
  }
}

document.getElementById("new-add").addEventListener("click", addTask);
document.getElementById("new-title").addEventListener("keydown", (e) => {
  if (e.key === "Enter") addTask();
});

async function addTask() {
  const titleEl = document.getElementById("new-title");
  const title = titleEl.value.trim();
  if (!title) return;
  const priority = document.getElementById("new-priority").value;
  const areaSel = document.getElementById("new-area");
  // Explicit pick wins; otherwise the active view's context area
  // (Sunday Prep → Church, Workday → Blibli, Weekend → Family, All → none).
  const area = areaSel.value || getView(activeView).defaultArea;
  const btn = document.getElementById("new-add");
  btn.disabled = true;
  try {
    const payload = { title, priority };
    if (area) payload.area = area;
    if (quickAddDue) payload.due = quickAddDue; // backlog 1.5
    const created = await apiFetch("/api/tasks", {
      method: "POST",
      body: JSON.stringify(payload),
    });
    tap(12);
    titleEl.value = "";
    const cached = [created, ...getCache()];
    setCache(cached);
    const all = sortTasks(cached);
    renderChips(all);
    render(all);
  } catch (e) {
    // 4.9.9: say what actually failed; a rejected key also flips the
    // header button to Reconnect, same as a failed sync.
    const reason = e.detail || syncFailureReason(e);
    if (e.status === 401 || e.status === 403) {
      lastSyncFailure = syncFailureReason(e);
      renderTaskSyncStatus("failed");
    }
    alert("Couldn't add the task: " + reason + ".");
  } finally {
    btn.disabled = false;
  }
}

// --- cache ---
// BUG-05: { syncedAt, tasks } lets boot() tell "synced and legitimately
// empty" from "never synced" — a bare [] used to mean both.
function getCacheEntry() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (raw) return JSON.parse(raw);
  } catch { /* fall through to legacy check */ }
  try {
    const legacyRaw = localStorage.getItem(LEGACY_CACHE_KEY);
    if (legacyRaw) {
      const legacyTasks = JSON.parse(legacyRaw);
      if (Array.isArray(legacyTasks)) {
        const entry = { syncedAt: null, tasks: legacyTasks };
        setCacheEntry(entry);
        localStorage.removeItem(LEGACY_CACHE_KEY);
        return entry;
      }
    }
  } catch { /* no usable cache either way */ }
  return null;
}
function setCacheEntry(entry) { localStorage.setItem(CACHE_KEY, JSON.stringify(entry)); }
function hasCacheMetadata() { return getCacheEntry() !== null; }
function getCache() {
  const entry = getCacheEntry();
  return entry ? entry.tasks : [];
}
// Local task writes advance the cache revision but preserve the last full fetch time.
function setCache(tasks, fetchedAt = getCacheEntry()?.fetchedAt ?? null) {
  setCacheEntry({ syncedAt: new Date().toISOString(), fetchedAt, tasks });
}

// BUG-04: due-state bucket first (overdue → today → upcoming → undated),
// then due date, then priority P1→P4, then title as a stable tie-break.
// Previously only compared `due`, so a P4 could outrank a P1 on the same day.
function dueBucket(due) {
  const d = dueDate(due);
  if (d === null) return 3;
  if (d < todayISO()) return 0;
  if (d === todayISO()) return 1;
  return 2;
}
function priorityRank(priority) {
  const m = /^P([1-4])/.exec(priority || "");
  return m ? parseInt(m[1], 10) : 5; // unrecognized priority sorts last, never crashes
}
function sortTasks(tasks) {
  return [...tasks].sort((a, b) => {
    const bucketDiff = dueBucket(a.due) - dueBucket(b.due);
    if (bucketDiff !== 0) return bucketDiff;
    const da = dueDate(a.due) || "9999-99-99";
    const db = dueDate(b.due) || "9999-99-99";
    if (da !== db) return da.localeCompare(db);
    const prDiff = priorityRank(a.priority) - priorityRank(b.priority);
    if (prDiff !== 0) return prDiff;
    return (a.title || "").localeCompare(b.title || "");
  });
}

// --- edit sheet (backlog 1.6): tap a row body to reschedule/retag it ---
// Title · Due · Priority · Area all ship in v1. Due reuses 1.5's working
// pattern verbatim (— / Today / Tmrw chips + a plain visible native date
// input) but keeps its own state (editDue) — the quick-add row's state
// must not leak into an open edit, and vice versa.
let editingTask = null;   // the task currently open in the sheet, or null
let editOriginal = null;  // pre-edit snapshot, for dirty-check + rollback
let editDue = "";         // "" means no due date
let editSaving = false;
let editTriggerEl = null; // the row-body that opened the sheet — focus returns here on close

// Notion may return a full datetime ("...T09:00:00+07:00"); the sheet only
// ever displays/edits the date part. editDue and every dirty/payload
// comparison below run through dueDate() on both sides, so an untouched
// Due field can never get flattened to date-only and shipped in a PATCH
// that wasn't asked for — a Title-only edit must never touch Due.
function openEditSheet(task, triggerEl) {
  editingTask = task;
  editOriginal = { ...task };
  editTriggerEl = triggerEl || null;
  editDue = task.due ? dueDate(task.due) : "";
  document.getElementById("edit-title").value = task.title || "";
  document.getElementById("edit-priority").value = task.priority || "P3 - Medium";
  document.getElementById("edit-area").value = task.area || "";
  const projSel = document.getElementById("edit-project");
  if (projSel) fillProjectSelect(projSel, task.projectId || "");
  renderEditDueChips();
  editSaving = false;
  showEditMsg("");
  updateSaveButton();
  document.body.classList.add("sheet-open"); // lock background scroll while open
  document.getElementById("edit-backdrop").classList.add("show");
  document.getElementById("edit-sheet").classList.add("show");
  // Focus the sheet container, not the Title input. Auto-focusing a text
  // field summons the iOS keyboard immediately, and the *first* tap outside
  // a focused field on iOS is consumed just to dismiss the keyboard rather
  // than registering on whatever was actually tapped — which silently ate
  // taps on Cancel and the drag handle, both near the bottom of the sheet.
  // The container (tabindex="-1" in the markup) still satisfies "initial
  // focus goes somewhere intentional" for the dialog without that cost;
  // the user taps Title deliberately if they want to edit it.
  document.getElementById("edit-sheet").focus();
}

function closeEditSheet() {
  editingTask = null;
  editOriginal = null;
  editDue = "";
  editSaving = false;
  // Blur whatever's focused (e.g. Title, if the user tapped into it) before
  // hiding the sheet — a focused-but-hidden input is its own source of
  // stray keyboard/focus weirdness on iOS.
  if (document.activeElement && typeof document.activeElement.blur === "function") {
    document.activeElement.blur();
  }
  document.body.classList.remove("sheet-open");
  document.getElementById("edit-backdrop").classList.remove("show");
  document.getElementById("edit-sheet").classList.remove("show");
  if (editTriggerEl && typeof editTriggerEl.focus === "function") editTriggerEl.focus();
  editTriggerEl = null;
}

function showEditMsg(msg, isError) {
  const el = document.getElementById("edit-sheet-msg");
  if (!el) return;
  el.textContent = msg || "";
  el.classList.toggle("error", !!isError);
}

// Trim, reject empty, cap at 200 — the same rule the Worker enforces
// server-side (BUG-07's validateInput()). Checked client-side so a bad
// title is a disabled button and an inline message, never a network
// round-trip that comes back 400.
function editTitleValidation() {
  const raw = document.getElementById("edit-title").value;
  const trimmed = raw.trim();
  if (!trimmed) return { valid: false, trimmed, message: "Title can't be empty." };
  if (trimmed.length > 200) return { valid: false, trimmed, message: "Title must be 200 characters or fewer." };
  return { valid: true, trimmed, message: "" };
}

// Save stays disabled until something actually changed — a no-op edit
// (open, look, close) must never call the Worker. Due is compared as
// dueDate(editDue) vs. dueDate(originalTask.due) on both sides, so a
// full Notion datetime the user never touched can't register as "dirty."
function isEditDirty() {
  if (!editingTask) return false;
  const { trimmed: title } = editTitleValidation();
  const priority = document.getElementById("edit-priority").value;
  const area = document.getElementById("edit-area").value;
  const projSel = document.getElementById("edit-project");
  const projectId = projSel ? projSel.value : (editOriginal.projectId || "");
  const origDue = editOriginal.due ? dueDate(editOriginal.due) : "";
  return (
    title !== (editOriginal.title || "") ||
    priority !== (editOriginal.priority || "") ||
    area !== (editOriginal.area || "") ||
    projectId !== (editOriginal.projectId || "") ||
    editDue !== origDue
  );
}

function updateSaveButton() {
  const btn = document.getElementById("edit-save");
  if (!btn) return;
  const validation = editTitleValidation();
  const dirty = isEditDirty();
  btn.disabled = editSaving || !dirty || !validation.valid;
  btn.textContent = editSaving ? "Saving…" : "Save";
  if (!editSaving) showEditMsg(validation.valid ? "" : validation.message, true);
}

function renderEditDueChips() {
  const wrap = document.getElementById("edit-due-chips");
  if (!wrap) return;
  const t = todayISO();
  const tm = tomorrowISO();
  wrap.querySelectorAll(".due-chip[data-due]").forEach((btn) => {
    const kind = btn.dataset.due;
    const val = kind === "today" ? t : kind === "tomorrow" ? tm : "";
    btn.classList.toggle("active", editDue === val);
  });
  const customInput = document.getElementById("edit-due-custom");
  const placeholder = document.getElementById("edit-due-placeholder");
  if (customInput) {
    const isCustom = editDue && editDue !== t && editDue !== tm;
    customInput.classList.toggle("active", !!isCustom);
    customInput.value = isCustom ? editDue : "";
    if (placeholder) placeholder.classList.toggle("hidden", !!customInput.value);
  }
  updateSaveButton();
}

document.querySelectorAll("#edit-due-chips .due-chip[data-due]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const kind = btn.dataset.due;
    editDue = kind === "today" ? todayISO() : kind === "tomorrow" ? tomorrowISO() : "";
    renderEditDueChips();
  });
});
document.getElementById("edit-due-custom").addEventListener("change", (e) => {
  if (!e.target.value) return;
  editDue = e.target.value;
  renderEditDueChips();
});
document.getElementById("edit-title").addEventListener("input", updateSaveButton);
document.getElementById("edit-priority").addEventListener("change", updateSaveButton);
document.getElementById("edit-area").addEventListener("change", updateSaveButton);
if (document.getElementById("edit-project")) document.getElementById("edit-project").addEventListener("change", updateSaveButton);

// Clean dismiss closes silently; a dirty dismiss confirms first. Cancel,
// backdrop tap, and swipe-down all route through here so the rule is
// enforced in exactly one place.
function requestCloseEditSheet() {
  if (!editingTask) return;
  if (isEditDirty()) {
    if (confirm("Discard changes?")) closeEditSheet();
  } else {
    closeEditSheet();
  }
}
document.getElementById("edit-cancel").addEventListener("click", requestCloseEditSheet);
document.getElementById("edit-backdrop").addEventListener("click", requestCloseEditSheet);

document.getElementById("edit-sheet").addEventListener("keydown", (e) => {
  if (!editingTask) return;
  if (e.key === "Escape") {
    e.preventDefault();
    requestCloseEditSheet();
    return;
  }
  // Light Tab trap — keeps focus inside the sheet while it's open, per
  // standard dialog behavior (role="dialog" aria-modal="true" in the markup).
  if (e.key !== "Tab") return;
  const items = Array.from(
    document.getElementById("edit-sheet").querySelectorAll("input, select, button")
  ).filter((el) => !el.disabled);
  if (!items.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  if (e.shiftKey && document.activeElement === first) {
    e.preventDefault();
    last.focus();
  } else if (!e.shiftKey && document.activeElement === last) {
    e.preventDefault();
    first.focus();
  }
});

// Swipe-to-dismiss only starts from the drag handle — never from the sheet
// body, where the same gesture would collide with internal scrolling,
// native <select> menus, the native date picker, or a scroll while the
// keyboard is open. The handle is a small, inert 36x4px strip with no
// interactive children, so there's nothing else it could steal a gesture
// from.
(function initEditSwipe() {
  const handle = document.getElementById("edit-sheet-handle");
  if (!handle) return;
  let startY = null;
  handle.addEventListener("touchstart", (e) => { startY = e.touches[0].clientY; }, { passive: true });
  handle.addEventListener("touchend", (e) => {
    if (startY === null) return;
    const dy = e.changedTouches[0].clientY - startY;
    startY = null;
    if (dy > 70) requestCloseEditSheet(); // swipe-down beyond threshold
  }, { passive: true });
})();

function showToast(msg) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add("show"));
  setTimeout(() => {
    el.classList.remove("show");
    setTimeout(() => el.remove(), motionMs("--dur-base")); // fade-out rides the token
  }, 2200); // hold time — display duration, not motion; stays literal
}

// Confirm-then-render: nothing changes in the cache, the list, or the sheet
// until the Worker confirms the write. An explicit Save doesn't get the
// benefit of the doubt the way completeTask()'s fire-and-fade does — a task
// disappearing from its view before Notion has actually agreed to the edit
// recreates the exact "did it save or vanish?" problem 1.5 already fixed
// once for due-chip quick-add.
async function saveEdit() {
  if (!editingTask || editSaving) return;
  const validation = editTitleValidation();
  if (!validation.valid) { showEditMsg(validation.message, true); return; }
  if (!isEditDirty()) return;

  const task = editingTask;
  const before = { ...editOriginal };
  const title = validation.trimmed;
  const priority = document.getElementById("edit-priority").value;
  const area = document.getElementById("edit-area").value;
  const due = editDue;
  const origDue = before.due ? dueDate(before.due) : "";

  // Exactly one PATCH, containing only the fields that actually changed —
  // acceptance check 2. Cleared Due/Area go through as explicit null
  // (Worker v4.1 already supports both — acceptance check 3). An untouched
  // Due on a full-datetime task never lands here: due === origDue because
  // both sides went through dueDate().
  const payload = {};
  if (title !== (before.title || "")) payload.title = title;
  if (priority !== (before.priority || "")) payload.priority = priority;
  if (area !== (before.area || "")) payload.area = area || null;
  const projSel = document.getElementById("edit-project");
  if (projSel && projSel.value !== (before.projectId || "")) payload.projectId = projSel.value || null;
  if (due !== origDue) payload.due = due || null;
  if (!Object.keys(payload).length) { closeEditSheet(); return; }

  editSaving = true;
  updateSaveButton();
  showEditMsg("Saving…", false);

  try {
    // The cache is updated from the Worker's response, not from the local
    // draft — if Notion's write normalizes anything, the server's version
    // wins over what the sheet optimistically assumed.
    const updated = await apiFetch(`/api/tasks/${task.id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });

    const wasInView = viewTasks([before], activeView).length > 0;
    const stillInView = viewTasks([updated], activeView).length > 0;

    const cached = getCache().map((t) => (t.id === task.id ? updated : t));
    setCache(cached);
    const prev = captureRects();
    const all = sortTasks(cached);
    renderChips(all);
    render(all);
    playFlip(prev);
    closeEditSheet();

    // 1.5 fixed silent disappearance once already — a task leaving the
    // active view on a manual edit gets the same explicit confirmation.
    if (wasInView && !stillInView) {
      showToast(`Saved · moved out of ${getView(activeView).label}`);
    }
  } catch (e) {
    // Nothing was touched — cache, list, and sheet are exactly as they
    // were before Save was pressed. Just surface the failure and let the
    // user retry or dismiss.
    editSaving = false;
    updateSaveButton(); // recomputes disabled state and its own message first —
    showEditMsg("Couldn't save — try again.", true); // this write must be the last one, or the failure text gets clobbered
  }
}
document.getElementById("edit-save").addEventListener("click", saveEdit);

// --- boot ---
async function boot() {
  renderTaskSyncStatus("checking");
  const cached = sortTasks(getCache());
  applyAutoView(cached);
  syncQuickAddArea();
  syncQuickAddDue();
  renderChips(cached);
  // BUG-05: render whenever cache metadata exists, even with zero tasks —
  // that's a legitimate "No open tasks", not the absence of a cache.
  if (hasCacheMetadata()) render(cached);

  refreshAgenda(); // 4.3 — parallel, never awaited
  refreshProjects(); // 4.9 — parallel, never awaited
  // 4.6 — CONCURSUS history and any offline journal edits go up on every
  // boot, even when the JOURNAL tab is never opened on this device. The
  // timeout lets journal.js (loaded after this file) finish defining itself.
  setTimeout(() => { if (typeof NOTCH_JOURNAL !== "undefined") NOTCH_JOURNAL.background(); }, 1500);

  await refreshTasks();
}

// Installed windows can stay open across edits made in another browser.
// Fetch on return and while visible, without replacing the user's view.
const TASKS_REFRESH_MS = 60 * 1000;
let tasksRefresh = null;

function renderTaskSyncStatus(state) {
  const cached = getCacheEntry();
  const status = document.getElementById("tasks-sync-status");
  const showCached = state === "failed" && !!cached;
  document.getElementById("offline-banner")?.classList.toggle("show", showCached && !status);
  if (!status) return;

  const date = new Date(cached?.fetchedAt || NaN);
  const day = Number.isNaN(date.getTime()) ? "" : localISO(date);
  const stamp = day ? (day === todayISO() ? "" :
    shortDateLabel(day, date.getFullYear() !== new Date().getFullYear()) + ", ") + hhmm(date) : "";
  let message = state === "success" ? "Synced at " + stamp :
    stamp ? "Showing tasks from " + stamp :
    showCached ? "Showing cached tasks · sync time unknown" :
    state === "failed" ? "Couldn't sync tasks" : "Checking tasks…";
  const reason = state === "failed" && lastSyncFailure ? " · " + lastSyncFailure : "";
  message += reason;
  if (status.textContent !== message) status.textContent = message;
  const button = document.getElementById("tasks-refresh");
  if (button) {
    const retry = state === "failed";
    // 4.9.8: a rejected key can't be fixed by retrying, and setup was
    // unreachable once connected. Offer it right where the failure shows.
    const reconnect = retry && lastSyncFailure.startsWith(KEY_REJECTED);
    button.dataset.action = reconnect ? "reconnect" : "refresh";
    button.classList.toggle("reconnect", reconnect);
    if (reconnect) {
      button.textContent = "Reconnect";
    } else if (button.dataset.iconState !== "refresh") {
      button.innerHTML = REFRESH_ICON;
      button.dataset.iconState = "refresh";
    }
    if (reconnect) delete button.dataset.iconState;
    const label = reconnect ? "Re-enter Worker URL and app key" : retry ? "Retry task sync" : "Refresh tasks";
    button.setAttribute("aria-label", label);
    button.title = reconnect ? "Reconnect" : retry ? "Retry sync" : "Refresh";
  }
}

function refreshTasks() {
  if (!getConfig()) return Promise.resolve(false);
  tasksRefresh ??= fetchTasks().finally(() => { tasksRefresh = null; });
  return tasksRefresh;
}

async function fetchTasks() {
  const cached = getCacheEntry();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const { tasks } = await apiFetch("/api/tasks", { cache: "no-store", signal: controller.signal });
    if (!Array.isArray(tasks)) throw new Error("Invalid task response");
    if (getCacheEntry()?.syncedAt !== cached?.syncedAt) {
      // A confirmed local edit landed while the read was in flight.
      return fetchTasks();
    }
    const unchanged = cached && JSON.stringify(tasks) === JSON.stringify(cached.tasks);
    const fetchedAt = new Date().toISOString();
    if (unchanged) setCacheEntry({ ...cached, fetchedAt });
    else setCache(tasks, fetchedAt);
    lastSyncFailure = "";
    renderTaskSyncStatus("success");
    if (unchanged) return true;
    const all = sortTasks(tasks);
    const previousView = activeView;
    applyAutoView(all);
    if (previousView !== activeView) {
      syncQuickAddArea();
      syncQuickAddDue();
    }
    renderChips(all);
    render(all);
    if (activeTab === "calendar" && typeof NOTCH_CAL !== "undefined") {
      NOTCH_CAL.init(document.getElementById("calendar-view"));
    }
    return true;
  } catch (e) {
    lastSyncFailure = syncFailureReason(e);
    renderTaskSyncStatus("failed");
    if (!hasCacheMetadata()) {
      // Phase 3 req 11 -- CONCURSUS is pure localStorage and works fully
      // offline even on a first-ever launch with zero synced task cache.
      // Render its ring/group before the "can't reach server" message
      // instead of overwriting #list wholesale, which used to hide it.
      renderMandateRing();
      const list = document.getElementById("list");
      list.innerHTML = "";
      renderConcursusGroup(list);
      renderAgendaGroup(list);
      const err = document.createElement("div");
      err.className = "empty";
      err.textContent = "Can't reach the server. Check your connection or Worker URL.";
      list.appendChild(err);
    }
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

document.getElementById("tasks-refresh")?.addEventListener("click", async (event) => {
  const button = event.currentTarget;
  if (button.dataset.action === "reconnect") { showSetup(); return; }
  const statusEl = document.getElementById("tasks-sync-status");
  if (statusEl) statusEl.textContent = "Pulling tasks from vault…";
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  try {
    const synced = await refreshTasks();
    if (synced) tap([12, 35, 14]);
    showToast(synced ? "Tasks up to date" : "Couldn't refresh tasks · try again");
  } finally {
    button.disabled = false;
    button.removeAttribute("aria-busy");
  }
});

function refreshVisibleTasks() {
  if (document.visibilityState === "visible") refreshTasks();
}
window.addEventListener("focus", refreshVisibleTasks);
window.addEventListener("online", refreshVisibleTasks);
setInterval(refreshVisibleTasks, TASKS_REFRESH_MS);

// iOS keeps PWAs alive for hours — a "reopen" is often just a resume, not a
// cold start. Re-resolve the clock-driven view on resume so Thursday-evening
// opens land on Sunday Prep even when the page never actually reloaded.
// Manual picks are left alone (session override holds).
// AB-02: this handler used to re-render only when the auto-resolved view
// changed (and never while a manual view pick was held). CONCURSUS rolls
// over at local midnight independent of the Tasks view, so a resident PWA
// left open past midnight on a held/unchanged view kept showing yesterday's
// CONCURSUS · TODAY rows with dead checkboxes until a tab or view switch
// forced a re-render. Track the date last rendered and compare it against
// CONCURSUS.status().date on every resume; on mismatch, force a full
// re-render regardless of view-change or manual-pick state.
let lastRenderedConcursusDate = null;
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible") return;
  refreshVisibleTasks();
  // 4.0.2 safety net: sheet-open is `overflow: hidden` on <body>. If no
  // sheet is actually open, that class has no business being there —
  // clear it rather than leave the page silently unscrollable.
  const calSheet = document.getElementById("cal-sheet");
  if (!editingTask && !(calSheet && calSheet.classList.contains("show"))) document.body.classList.remove("sheet-open");
  // 4.3 — meetings move during the day; refresh on resume, throttled.
  if (getConfig() && Date.now() - agendaFetchedAt > AGENDA_REFETCH_MS) refreshAgenda();
  // 4.4 — the calendar tab refreshes itself on resume (its own 5-min throttle).
  if (getConfig() && activeTab === "calendar" && typeof NOTCH_CAL !== "undefined") NOTCH_CAL.refresh();
  if (getConfig() && activeTab === "journal" && typeof NOTCH_JOURNAL !== "undefined") NOTCH_JOURNAL.refresh();
  if (activeTab === "nitro" && typeof NOTCH_NITRO !== "undefined") NOTCH_NITRO.render();
  const all = sortTasks(getCache());

  const concursusDateStale =
    typeof CONCURSUS !== "undefined" &&
    CONCURSUS.status().date !== lastRenderedConcursusDate;

  if (viewManual && !concursusDateStale) return;

  const before = activeView;
  if (!viewManual) applyAutoView(all);
  const viewChanged = activeView !== before;

  if (viewChanged || concursusDateStale) {
    if (viewChanged) {
      syncQuickAddArea();
      syncQuickAddDue();
    }
    const prev = captureRects();
    renderChips(all);
    render(all);
    playFlip(prev);
  }
});

// Keep the tracked date in sync with every render path that touches the
// CONCURSUS ring/group, not just this handler's own re-renders.
const _origRenderMandateRing = renderMandateRing;
renderMandateRing = function () {
  _origRenderMandateRing();
  if (typeof CONCURSUS !== "undefined") {
    lastRenderedConcursusDate = CONCURSUS.status().date;
  }
};

// --- tab router (Phase 1 req 5/6) ---
// app.js owns setActiveTab for both "tasks" and "concursus"; index.html
// owns only the <nav id="tabbar"> and #concursus-view markup, concursus.js
// owns nothing about routing. Cold launch defaults to Tasks unless a valid
// tab is recorded for the current session (sessionStorage, not localStorage
// — a fresh app open should default back to Tasks).
const TAB_SESSION_KEY = "app-tab-v1";
const VALID_TABS = ["tasks", "calendar", "journal", "concursus", "nitro"];
let activeTab = "tasks";

function setActiveTab(tab) {
  if (!VALID_TABS.includes(tab)) return;
  activeTab = tab;
  const appEl = document.getElementById("app");
  const ccEl = document.getElementById("concursus-view");
  const calEl = document.getElementById("calendar-view");
  const jnEl = document.getElementById("journal-view");
  const ntEl = document.getElementById("nitro-view");
  const tabbarEl = document.getElementById("tabbar");

  tabbarEl.querySelectorAll(".tab-btn").forEach((btn) => {
    const isActive = btn.dataset.tab === tab;
    btn.classList.toggle("active", isActive);
    btn.setAttribute("aria-selected", String(isActive));
  });
  document.body.classList.toggle("concursus-active", tab === "concursus");
  // 4.4 — like CONCURSUS, the calendar has no capture bar, so the scrim
  // only needs nav-pill clearance (see .bottom-scrim in styles.css).
  document.body.classList.toggle("calendar-active", tab === "calendar");
  // 4.6 — the journal has no capture bar either; same scrim rule.
  document.body.classList.toggle("journal-active", tab === "journal");
  document.body.classList.toggle("nitro-active", tab === "nitro");
  appEl.style.display = tab === "tasks" ? "block" : "none";
  ccEl.style.display = tab === "concursus" ? "block" : "none";
  calEl.style.display = tab === "calendar" ? "block" : "none";
  jnEl.style.display = tab === "journal" ? "block" : "none";
  if (ntEl) ntEl.style.display = tab === "nitro" ? "block" : "none";

  try { sessionStorage.setItem(TAB_SESSION_KEY, tab); } catch { /* non-fatal */ }
  // 4.6.1 — hand the pen back to the page when leaving the journal (Bigme fast ink).
  if (tab !== "journal" && typeof NOTCH_JOURNAL !== "undefined") NOTCH_JOURNAL.pause();
  if (tab !== "nitro" && typeof NOTCH_NITRO !== "undefined") NOTCH_NITRO.pause();

  if (tab === "concursus") {
    CONCURSUS.init(ccEl); // idempotent — safe to call on every switch
  } else if (tab === "calendar") {
    NOTCH_CAL.init(calEl); // idempotent — re-renders from cache, refetches if stale
  } else if (tab === "journal") {
    NOTCH_JOURNAL.init(jnEl); // idempotent — renders from cache, syncs in the background
  } else if (tab === "nitro") {
    if (typeof NOTCH_NITRO !== "undefined") NOTCH_NITRO.init(ntEl);
  } else {
    // "Returning to Tasks triggers one Tasks render" (Phase 1 req 5) —
    // reuse the same cache-driven re-render the visibilitychange handler
    // already uses, not a network refetch.
    // AB-03: gate the same way boot() does — no cache metadata means #list
    // is showing the connection-error state, and this render(all) call must
    // not replace it with a false "No open tasks".
    const all = sortTasks(getCache());
    renderChips(all);
    if (hasCacheMetadata()) render(all);
  }
}

document.getElementById("tabbar").querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => setActiveTab(btn.dataset.tab));
});

let concursusSubscribed = false;

function initTabRouter() {
  // Phase 3 req 6/7 -- one subscription, fired on every committed CONCURSUS
  // mutation regardless of which tab caused it (roll, re-roll, toggle, or
  // the daily reset picked up on its next status() read). Keeps the Tasks
  // surface's hidden DOM in sync even while CONCURSUS is the visible tab,
  // not just at the moment of switching back. Guarded so a hypothetical
  // second initTabRouter() call never double-subscribes.
  if (!concursusSubscribed) {
    CONCURSUS.subscribe(() => {
      // AB-03: same gating as boot() — don't clobber the connection-error
      // state with an empty-list render when there's no cache metadata yet.
      if (!hasCacheMetadata()) return;
      const all = sortTasks(getCache());
      render(all);
    });
    concursusSubscribed = true;
  }

  let initialTab = "tasks";
  try {
    const stored = sessionStorage.getItem(TAB_SESSION_KEY);
    if (VALID_TABS.includes(stored)) initialTab = stored;
  } catch { /* default to tasks */ }

  // 4.4 — back from Google sign-in: the Worker redirects to #google=<result>.
  // Land on the calendar, say what happened, and clear the hash so a reload
  // doesn't repeat the message.
  const gm = /^#google=([a-z_]+)$/.exec(window.location.hash || "");
  if (gm) {
    initialTab = "calendar";
    history.replaceState(null, "", window.location.pathname + window.location.search);
    const msgs = {
      connected: "Google Calendar connected",
      denied: "Google sign-in was cancelled",
      expired: "Sign-in link expired — try Connect again",
      not_configured: "Google isn't set up on the Worker yet",
    };
    setTimeout(() => showToast(msgs[gm[1]] || "Google sign-in failed"), 300);
    try {
      // The month cache still says "not connected" — drop it so the
      // first render after sign-in fetches fresh.
      if (gm[1] === "connected") localStorage.removeItem("calendar-cache-v1");
    } catch {}
  }
  setActiveTab(initialTab);
}

// --- 4.5: keyboard (desktop) ------------------------------------------------
// One listener, ignored while typing in a field or with a modifier held, so
// it never steals a browser shortcut. Phones never fire these.
//   1 / 2 / 3 / 4 Tasks / Calendar / Journal / CONCURSUS (4.6: follows the bar)
//   Journal:      [ ]  previous / next spread · t  today · m w d  month/week/day
//   n             new task (Tasks capture bar)
//   l             today's rapid log (4.8 desktop Today pane, ≥1280px)
//   Calendar:     ← →  day · ↑ ↓  week · [ ]  page current view · t today · e add event
//   Esc           closes the calendar's add-event sheet (the task sheet
//                 already handles its own Esc)
document.addEventListener("keydown", (e) => {
  if (!getConfig() || e.metaKey || e.ctrlKey || e.altKey) return;
  const t = e.target;
  const typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
  const calSheet = typeof NOTCH_CAL !== "undefined" && NOTCH_CAL.sheetOpen();
  if (e.key === "Escape" && calSheet) { e.preventDefault(); NOTCH_CAL.closeSheet(); return; }
  if (typing || editingTask || calSheet) return;

  const tabKeys = { "1": "tasks", "2": "calendar", "3": "journal", "4": "concursus", "5": "nitro" };
  if (tabKeys[e.key]) { e.preventDefault(); setActiveTab(tabKeys[e.key]); return; }
  if (e.key === "n") {
    e.preventDefault();
    if (activeTab !== "tasks") setActiveTab("tasks");
    document.getElementById("new-title").focus();
    return;
  }
  if (e.key === "l" && typeof NOTCH_JOURNAL !== "undefined" && NOTCH_JOURNAL.focusToday()) { e.preventDefault(); return; }
  if (activeTab === "journal" && typeof NOTCH_JOURNAL !== "undefined") {
    const jn = {
      "[": () => NOTCH_JOURNAL.prev(),
      "]": () => NOTCH_JOURNAL.next(),
      t: () => NOTCH_JOURNAL.today(),
      m: () => NOTCH_JOURNAL.setView("month"),
      w: () => NOTCH_JOURNAL.setView("week"),
      d: () => NOTCH_JOURNAL.setView("day"),
    };
    if (jn[e.key]) { e.preventDefault(); jn[e.key](); }
    return;
  }
  if (activeTab !== "calendar" || typeof NOTCH_CAL === "undefined") return;
  const cal = {
    ArrowLeft: () => NOTCH_CAL.moveDay(-1),
    ArrowRight: () => NOTCH_CAL.moveDay(1),
    ArrowUp: () => NOTCH_CAL.moveDay(-7),
    ArrowDown: () => NOTCH_CAL.moveDay(7),
    "[": () => NOTCH_CAL.prev(),
    "]": () => NOTCH_CAL.next(),
    t: () => NOTCH_CAL.goToday(),
    e: () => NOTCH_CAL.addEvent(),
  };
  if (cal[e.key]) { e.preventDefault(); cal[e.key](); }
});

// --- 4.0.3: the bottom stack is measured, never guessed --------------------
// --nk-tabbar-h and --capture-h drove .capture's offset, main's padding and
// .bottom-scrim's height, and both were box-model arithmetic that the CSS
// comment itself admitted had never been checked on a device. Measured: the
// nav renders 50px in cream and 52px in e-ink, not the declared 46px, which
// left ~6px between the nav and the capture bar. On the HiBreak that gap is
// gone and the nav pill (z-index 20) paints over the task input (10) — you
// cannot see what you are typing.
//
// Rather than re-guess the constant, observe it. Both elements report their
// own rendered height back into the custom properties, so the stack is
// self-correcting across devices, fonts, themes and any future CSS change.
// No feedback loop: neither variable affects the size of the element it is
// measured from — they only position siblings.
function syncStackMetrics() {
  const root = document.documentElement;
  const tabbar = document.getElementById("tabbar");
  const capture = document.querySelector(".capture");
  // Guard on truthy height: both are display:none at times (pre-boot, and
  // .tabbar while the keyboard is up). Writing 0 then would collapse the
  // clearance entirely — keep the last known good value instead.
  if (tabbar && tabbar.offsetHeight) root.style.setProperty("--nk-tabbar-h", tabbar.offsetHeight + "px");
  if (capture && capture.offsetHeight) root.style.setProperty("--capture-h", capture.offsetHeight + "px");
}
if (window.ResizeObserver) {
  const ro = new ResizeObserver(syncStackMetrics);
  [document.getElementById("tabbar"), document.querySelector(".capture")]
    .forEach((el) => { if (el) ro.observe(el); });
}
window.addEventListener("load", syncStackMetrics);
window.addEventListener("orientationchange", syncStackMetrics);
syncStackMetrics();

// Keyboard handling. The old test (visualViewport.height < innerHeight*0.75)
// inferred the keyboard from a ratio; focus is a direct signal and does not
// depend on the engine resizing anything. The measured inset then positions
// the bar correctly whether or not interactive-widget=resizes-content (see
// index.html) is honoured — it resolves to 0 when the layout viewport did
// shrink, so both paths use one rule.
function isTypingTarget(el) {
  if (!el) return false;
  if (el.tagName === "TEXTAREA") return true;
  return el.tagName === "INPUT" && el.type !== "date" && el.type !== "checkbox";
}
function syncKeyboard() {
  const vv = window.visualViewport;
  let inset = 0;
  if (vv) inset = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
  document.documentElement.style.setProperty("--kb-inset", inset + "px");
  const typing = isTypingTarget(document.activeElement);
  document.body.classList.toggle("keyboard-open", typing || inset > 100);
  if (typing || inset > 0) syncStackMetrics();
}
if (window.visualViewport) {
  window.visualViewport.addEventListener("resize", syncKeyboard);
  window.visualViewport.addEventListener("scroll", syncKeyboard);
}
document.addEventListener("focusin", syncKeyboard);
document.addEventListener("focusout", () => setTimeout(syncKeyboard, 50));

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("sw.js"));
  // 4.3.2: browsers only re-check sw.js on a real navigation. A home-screen
  // PWA that's merely resumed (Android/HiBreak, iOS) never navigates, so it
  // could sit on an old shell for days. Ask for an update check on every
  // resume; a new worker then takes over and controllerchange reloads.
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible") return;
    navigator.serviceWorker.getRegistration().then((r) => r && r.update()).catch(() => {});
  });
  // 3.9: register() alone leaves a real gap — sw.js's skipWaiting()/
  // clients.claim() make a new worker install and take control quickly,
  // but the PAGE ALREADY OPEN when that happens keeps running on
  // whatever HTML/CSS/JS it fetched under the OLD worker; nothing here
  // told it to re-fetch. In practice that meant a shell update (like the
  // CONCURSUS sticky-header change) could need two full relaunches on an
  // installed iOS home-screen PWA -- the first just gets the new worker
  // installed in the background, the second actually serves the new
  // files -- which reads as "half the fix shipped." `refreshing` guards
  // against a reload loop; controllerchange only fires once per actual
  // takeover, never on the very first install (no previous controller).
  let refreshing = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });
}

const cfg = getConfig();
if (!cfg || !cfg.url || !cfg.key) {
  showSetup();
} else {
  showApp();
  boot();
  // Deferred: concursus.js (loaded as the next <script> tag) must finish
  // executing before initTabRouter() can safely call CONCURSUS.init() if
  // the remembered tab is "concursus". DOMContentLoaded fires only after
  // every synchronous script in the document has run.
  document.addEventListener("DOMContentLoaded", initTabRouter);
  // 4.8 — journal.js (which renders the Today pane) is a later <script>.
  document.addEventListener("DOMContentLoaded", syncTodayPane);
}
