// 4.10 — HEBREW · TODAY. The 26-week Biblical Hebrew plan (week 1 starts
// Mon 4 Jan 2027, checkpoint 6 on Sat 3 Jul 2027). One row in Tasks, above
// the task groups, Monday to Saturday: this week's grammar unit and reading,
// with a check for "studied today". From week 17 Tuesdays and Thursdays
// read the Hebrew New Testament. Sundays and dates outside the plan show
// nothing. Done days live in this device's localStorage only (no Worker,
// no vault): the row is a nudge, the tracker workbook is the record.
// Same week data as Nexus's Hebrew row; keep the two in step.
(function () {
  const START = new Date(2027, 0, 4); // local midnight, Monday of week 1
  const PLAN_URL = "https://claude.ai/artifact/J7yvngapTB7KCcajJoJZbn";
  const DONE_KEY = "hebrew26-done-v1";
  // [grammar unit, reading aloud, cards known by Saturday]
  const WEEKS = [
    ["Consonants, final forms, begadkephat", "Letter drills", "alphabet"],
    ["Vowels, syllables, shewa, dagesh", "Syllable drills, Genesis 1:1", "36"],
    ["Nouns, the article, the conjunction ו", "Genesis 1:1–5 aloud", "72"],
    ["Prepositions, adjectives, pronouns", "Genesis 1:1–5 aloud", "108"],
    ["Suffixes on nouns, construct chain", "Genesis 1:1–13", "144"],
    ["Intro to verbs, Qal perfect (strong)", "Genesis 1:14–23", "192"],
    ["Qal perfect (weak), Qal imperfect", "Genesis 1:24–31", "240"],
    ["Qal imperfect (weak), wayyiqtol", "Genesis 2:1–3, Genesis 1 again", "288"],
    ["Imperative, jussive, cohortative; verb suffixes", "Genesis 22:1–10", "336"],
    ["Infinitives, participle", "Genesis 22:11–19", "384"],
    ["Niphal", "Ruth 1", "432"],
    ["Piel and Pual", "Ruth 2:1–12", "480"],
    ["Hithpael", "Ruth 2:13–23", "528"],
    ["Hiphil", "Ruth 3", "576"],
    ["Hophal; weak-verb diagnostics", "Ruth 4", "624"],
    ["Catch-up: paradigms by hand", "Ruth 1–4 straight through", "672"],
    ["Clause types, wayehi and hinneh", "Jonah 1", "720"],
    ["Review: wayyiqtol chains", "Jonah 2–3", "768"],
    ["Review: infinitive construct uses", "Jonah 4", "816"],
    ["Review: participles in narrative", "Genesis 37", "864"],
    ["Review: hollow and III-he verbs", "Genesis 39–40", "912"],
    ["Review: construct chains and suffixes", "Genesis 41", "960"],
    ["Poetry: parallelism, gapping, poetic verbs", "Psalms 1, 23, 121", ""],
    ["Poetry review: Psalm 51 and Isaiah 6", "Psalm 51, Isaiah 6", ""],
    ["Prophets: Isaiah 40 and the Servant song", "Isaiah 40:1–11, 52:13–53:12", ""],
    ["Final tests week", "Unseen: 1 Samuel 3 and Psalm 19", ""],
  ];
  // From week 17, Tuesdays and Thursdays read the Hebrew New Testament instead.
  const NT = {17: "John 1:1–18", 18: "Mark 1", 19: "Mark 2", 20: "Mark 4:1–20", 21: "Luke 15", 22: "Luke 2:1–20",
    23: "John 3:1–21", 24: "Philippians 2:1–11", 25: "Romans 8:1–17", 26: "1 John 1"};
  const CHECKPOINTS = {
    4: "Letters from memory · Genesis 1:1–5 aloud under 3 min · 30 cards",
    8: "Parse 20 Qal cards · Genesis 1:1–13 in 30 min · 30 cards",
    13: "Parse 20 cards (units 06–13) · unseen Genesis 12:1–9 · 30 cards",
    17: "Stems of 30 verbs from Ruth · unseen Genesis 28:10–17 · 50 words",
    22: "Unseen Genesis 29:1–12 · parse its verbs · 50 cards",
    26: "Unseen 1 Samuel 3: 15 verses in 30 min · unseen Psalm 19 · 50 words",
  };

  const iso = (d) =>
    d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

  function info(now) {
    const today = midnight(now || new Date());
    const days = Math.round((today - START) / 864e5); // DST-safe enough at day scale
    const dow = today.getDay(); // 0 = Sunday
    if (days < -14 || days > 26 * 7 - 2) return null; // outside the plan (setup shows from 21 Dec)
    if (days < 0) return { phase: "setup", today, days };
    if (dow === 0) return { phase: "rest", today };
    const week = Math.floor(days / 7) + 1;
    const [grammar, otReading, cards] = WEEKS[week - 1];
    const reading = NT[week] && (dow === 2 || dow === 4) ? "NT: " + NT[week] : otReading;
    const weekStart = new Date(START.getTime());
    weekStart.setDate(START.getDate() + (week - 1) * 7);
    return {
      phase: "study", today, week, grammar, reading, cards,
      checkpoint: dow === 6 && CHECKPOINTS[week] ? CHECKPOINTS[week] : null,
      checkpointNo: Object.keys(CHECKPOINTS).indexOf(String(week)) + 1,
      weekStart,
    };
  }

  function doneSet() {
    try { return new Set(JSON.parse(localStorage.getItem(DONE_KEY)) || []); } catch { return new Set(); }
  }
  function toggle(key) {
    const s = doneSet();
    s.has(key) ? s.delete(key) : s.add(key);
    try { localStorage.setItem(DONE_KEY, JSON.stringify([...s])); } catch {}
  }
  function doneThisWeek(i) {
    const s = doneSet();
    let n = 0;
    for (let k = 0; k < 6; k++) {
      const d = new Date(i.weekStart.getTime());
      d.setDate(i.weekStart.getDate() + k);
      if (s.has(iso(d))) n++;
    }
    return n;
  }

  function renderHebrewGroup(list) {
    const i = info();
    if (!i || i.phase === "rest") return;
    const key = i.phase === "setup" ? "setup" : iso(i.today);
    const done = doneSet().has(key);

    const h = document.createElement("div");
    h.className = "section-label hebrew-group-label";
    h.textContent = i.phase === "setup" ? "HEBREW · STARTS MON 4 JAN" : `HEBREW · WEEK ${i.week} OF 26`;
    list.appendChild(h);

    const row = document.createElement("div");
    row.className = "row hebrew-row" + (done ? " completed" : "");
    const check = document.createElement("button");
    check.className = "check" + (done ? " checked" : "");
    const title = i.phase === "setup"
      ? "Set up AnkiDroid, the deck and the reader"
      : i.checkpoint ? `Checkpoint ${i.checkpointNo}` : i.grammar;
    check.setAttribute("aria-label", (done ? "Mark not done: " : "Mark done: ") + title);
    check.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><polyline points="4,13 9,18 20,6"/></svg>`;
    check.addEventListener("click", (e) => {
      e.stopPropagation();
      if (typeof wasDrag === "function" && wasDrag()) return;
      toggle(key);
      if (typeof hasCacheMetadata === "function" && hasCacheMetadata()) render(sortTasks(getCache()));
    });

    const body = document.createElement("div");
    body.className = "row-body";
    body.addEventListener("click", () => {
      if (typeof wasDrag === "function" && wasDrag()) return;
      window.open(PLAN_URL, "_blank", "noopener");
    });
    const eyebrow = document.createElement("div");
    eyebrow.className = "row-eyebrow";
    eyebrow.textContent = i.phase === "setup" ? "BIBLICAL HEBREW · 60 MIN A DAY" : "BIBLICAL HEBREW · 60 MIN";
    const t = document.createElement("div");
    t.className = "row-title";
    t.textContent = title;
    const detail = document.createElement("div");
    detail.className = "row-detail";
    if (i.phase === "setup") {
      detail.textContent = "Steps are in the plan · tap to open it";
    } else if (i.checkpoint) {
      detail.textContent = i.checkpoint + " · score it in the tracker";
    } else {
      const parts = ["Read " + i.reading];
      if (i.cards) parts.push(i.cards === "alphabet" ? "cards: alphabet" : i.cards + " cards by Saturday");
      parts.push(doneThisWeek(i) + " of 6 days this week");
      detail.textContent = parts.join(" · ");
    }
    body.appendChild(eyebrow);
    body.appendChild(t);
    body.appendChild(detail);
    row.appendChild(check);
    row.appendChild(body);
    list.appendChild(row);
  }

  window.HEBREW26 = { info, WEEKS, CHECKPOINTS, NT };
  window.renderHebrewGroup = renderHebrewGroup;
})();
