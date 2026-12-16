(() => {
  "use strict";

  // =========================================================
  // Loading / empty / error states
  // =========================================================
  const stateEl = document.getElementById("state");
  function showState(kind, label, title, body, detail) {
    stateEl.hidden = false;
    stateEl.classList.remove("fade");
    stateEl.dataset.kind = kind;
    const box = document.createElement("div");
    box.className = "state-box";
    box.innerHTML = `<div class="label"></div><h2></h2><p></p>`;
    box.querySelector(".label").textContent = label;
    box.querySelector("h2").textContent = title;
    box.querySelector("p").innerHTML = body;
    if (detail) {
      const pre = document.createElement("pre");
      pre.textContent = detail;
      box.appendChild(pre);
    }
    stateEl.replaceChildren(box);
  }
  function hideState() {
    stateEl.classList.add("fade");
    setTimeout(() => { stateEl.hidden = true; }, 300);
  }
  const stateVisible = () => !stateEl.hidden && !stateEl.classList.contains("fade");

  const LEVELS = ["easy", "medium", "hard"];
  const LEVEL_NAME = { easy: "Easy", medium: "Medium", hard: "Hard" };
  const LEVEL_SHORT = { easy: "Easy", medium: "Med", hard: "Hard" };
  const PENDING = "pending"; // qLevel of a topic whose questions are not in yet

  // Returns a description of the first problem in the subject data, or null.
  function validateSubject(subject) {
    if (window.__dataLoadError) return "data.js failed to load (missing file or wrong path).";
    if (!subject || typeof subject !== "object") return "window.SUBJECT is not defined. data.js must set window.SUBJECT = { name, root }.";
    if (!subject.root || typeof subject.root !== "object") return "SUBJECT.root is missing.";
    const ids = new Set();
    let problem = null;
    (function check(t, where) {
      if (problem) return;
      if (typeof t.term !== "string" || !t.term.trim()) { problem = `${where}: "term" must be a non-empty string.`; return; }
      const at = `${where} › ${t.term}`;
      if (!t.id) { problem = `${at}: every node needs an "id" (progress is saved by id).`; return; }
      if (ids.has(t.id)) { problem = `${at}: duplicate id "${t.id}".`; return; }
      ids.add(t.id);
      if (t.a != null && !Array.isArray(t.a)) { problem = `${at}: "a" must be an array of child terms.`; return; }
      if (t.questions) {
        for (const lvl of LEVELS) {
          const q = t.questions[lvl];
          if (!q) { problem = `${at}: questions.${lvl} is missing.`; return; }
          if (!["MCQ", "MSQ", "NAT"].includes(q.type)) { problem = `${at}: questions.${lvl}.type must be MCQ, MSQ or NAT.`; return; }
          if (typeof q.q !== "string" || !q.q.trim()) { problem = `${at}: questions.${lvl}.q is empty.`; return; }
          if (q.type === "NAT") {
            if (typeof q.answer !== "number") { problem = `${at}: questions.${lvl}.answer must be a number.`; return; }
          } else {
            const n = Array.isArray(q.options) ? q.options.length : 0;
            if (n < 2 || n > 4) { problem = `${at}: questions.${lvl}.options must have 2–4 entries.`; return; }
            const ans = q.type === "MCQ" ? [q.answer] : q.answer;
            if (!Array.isArray(ans) || !ans.length || ans.some(a => !Number.isInteger(a) || a < 0 || a >= n)) {
              problem = `${at}: questions.${lvl}.answer is out of range for ${n} options.`; return;
            }
          }
        }
      }
      (t.a || []).forEach((child, i) => check(child || {}, `${at} › a[${i}]`));
    })(subject.root, "root");
    return problem;
  }

  const dataProblem = validateSubject(window.SUBJECT);
  if (dataProblem) {
    showState("error", "Error", "Can't open this subject",
      "The subject data has a problem. Fix it in <code>pipeline/</code>, run <code>python3 pipeline/build_data.py</code>, and reload.", dataProblem);
    return;
  }
  if (!(window.SUBJECT.root.a || []).length) {
    showState("empty", "Empty", `${window.SUBJECT.root.term} has no subtopics yet`,
      "Add child concepts under the root in <code>pipeline/graph.json</code>, then run <code>python3 pipeline/build_data.py</code>.");
    return;
  }
  window.addEventListener("error", e => {
    showState("error", "Error", "Something broke", "Reload the page. If it keeps happening, check the browser console.", String(e.message || e));
  });

  // =========================================================
  // Constants & storage
  // =========================================================
  const STORAGE_KEY = "gate_explorer_progress_v2";
  const RECALL_WINDOW_MS = 48 * 60 * 60 * 1000; // recall draws from the last 48 hours
  const RECALL_COUNT = 2;
  const H_GAP_DESKTOP = 34, H_GAP_PHONE = 10;
  const V_GAP_DESKTOP = 78, V_GAP_PHONE = 56;
  const GRID_GAP = 32; // vertical gap between wrapped rows of sibling cards
  const SPRING_K = 140;
  const SPRING_D = 2 * Math.sqrt(SPRING_K); // critically damped
  const SWIPE_MIN = 40;

  let NODE_W = 268, Q_W = 420, H_GAP = H_GAP_DESKTOP, V_GAP = V_GAP_DESKTOP;
  const isTouch = window.matchMedia("(pointer: coarse)").matches;
  document.documentElement.classList.toggle("touch", isTouch);
  const params = new URLSearchParams(window.location.search);
  let appMode = params.get("mode") === "live" ? "live" : "explore";

  function loadProgress() {
    try {
      const p = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
      if (p && p.nodes) return { nodes: p.nodes, meta: p.meta || {} };
    } catch { /* fall through */ }
    return { nodes: {}, meta: {} };
  }
  const progress = loadProgress();
  function saveProgress() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(progress)); } catch { /* quota or private mode */ }
  }
  function dayKey(d = new Date()) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  function startOfToday() {
    const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime();
  }

  // =========================================================
  // DOM
  // =========================================================
  const $ = id => document.getElementById(id);
  const stage = $("stage"), world = $("world"), edges = $("edges"), crumbs = $("crumbs");
  const btnPrev = $("btn-prev"), btnNext = $("btn-next"), btnUp = $("btn-up"), btnGo = $("btn-go"), btnQ = $("btn-q");
  const tabHint = $("tab-hint"), tabHintText = $("tab-hint-text");
  const recallEl = $("recall"), recallBody = $("recall-body"), recallNextBtn = $("recall-next");
  const SVG_NS = "http://www.w3.org/2000/svg";

  $("subject").textContent = window.SUBJECT.name || "";
  document.title = window.SUBJECT.name || "GATE Concept Explorer";

  function mk(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  // =========================================================
  // Model
  // =========================================================
  let uid = 0;
  const allNodes = [];

  function buildTerm(d, parent, index) {
    const saved = progress.nodes[d.id] || {};
    const n = {
      id: uid++, slug: d.id, parent, index,
      depth: parent ? parent.depth + 1 : 0,
      tag: d.tag || "", title: d.term || "", text: d.note || "", promptQ: d.q || "",
      questions: d.questions || null,
      hub: !!d.hub,                    // grouping card (GATE CSE 2026): never has questions
      children: [],
      expanded: false, liveRevealed: false,
      seen: !!saved.seen, studiedAt: saved.studiedAt || 0,
      results: saved.q || {},          // { easy: { status: "right" | "wrong", at } }
      qLevel: null,                    // open question level, or null
      session: {},                     // per-level answer state for this visit
      el: null, card: null, qEl: null, path: null,
      x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, a: 0, f: 0, shown: false, h: 0, w: 0, cw: NODE_W, gridRow: -1, gridCol: 0,
    };
    allNodes.push(n);
    n.children = (d.a || []).map((c, i) => buildTerm(c, n, i));
    return n;
  }

  const root = buildTerm(window.SUBJECT.root, null, 0);
  const questionTotal = allNodes.filter(n => n.questions).length * LEVELS.length;
  let focus = root;
  let levelY = [], levelH = [];
  const cam = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, s: 1, ts: 1, zoom: 1 }; // zoom = the student's pinch/wheel zoom

  function persistNode(n) {
    progress.nodes[n.slug] = { seen: n.seen, studiedAt: n.studiedAt, q: n.results };
    saveProgress();
  }
  // Focusing a node counts as exploring it: it enters the 48-hour recall pool.
  function markStudied(n) {
    n.seen = true;
    n.studiedAt = Date.now();
    persistNode(n);
  }
  function markSeen(n) {
    if (n.seen) return;
    n.seen = true;
    persistNode(n);
  }
  function recordResult(n, level, correct) {
    n.results = { ...n.results, [level]: { status: correct ? "right" : "wrong", at: Date.now() } };
    persistNode(n);
  }

  // The map shows the focus and its neighbourhood, never the whole explored tree, so every
  // card fits on screen: the path from the root, the focus's siblings (when the row fits),
  // and the focus's children once it is open. Other explored branches stay expanded in the
  // data and reappear when the student walks back into them.
  let showSiblings = true;
  function shownKids(n) {
    if (n === focus) return n.expanded ? n.children : [];
    if (n === focus.parent) return showSiblings ? n.children : [focus];
    if (isOnFocusPath(n)) { for (let c = focus; c; c = c.parent) if (c.parent === n) return [c]; }
    return [];
  }
  function visibleNodes() {
    const out = [];
    (function walk(n) { out.push(n); shownKids(n).forEach(walk); })(root);
    return out;
  }
  function isOnFocusPath(n) {
    for (let p = focus; p; p = p.parent) if (p === n) return true;
    return false;
  }
  function isHiddenInLiveMode(n) {
    return appMode === "live" && !!n.parent && !n.parent.liveRevealed;
  }

  // =========================================================
  // Sizing
  // =========================================================
  function applySizing() {
    const vw = stage.clientWidth;
    const phone = vw < 640;
    // On phones, three sibling cards (the most any node has) fit side by side; long titles wrap.
    NODE_W = phone
      ? Math.floor((vw - 16 - 2 * H_GAP_PHONE) / 3)
      : Math.round(Math.max(150, Math.min(210, vw * 0.42)));
    Q_W = Math.round(Math.min(420, vw - 24));
    H_GAP = phone ? H_GAP_PHONE : H_GAP_DESKTOP;
    V_GAP = phone ? V_GAP_PHONE : V_GAP_DESKTOP;
    document.documentElement.style.setProperty("--node-w", NODE_W + "px");
  }

  // =========================================================
  // Questions (shared by the map and the recall dialog)
  // =========================================================
  function freshState() { return { sel: [], value: "", done: false, correct: null }; }
  function sessionFor(n, level) {
    if (!n.session[level]) n.session[level] = freshState();
    return n.session[level];
  }
  function typeLabel(q) {
    return q.type === "MSQ" ? "select all that apply" : q.type === "NAT" ? "numerical answer" : "one answer";
  }
  function answerText(q) {
    if (q.type === "NAT") return String(q.answer);
    const ans = q.type === "MCQ" ? [q.answer] : q.answer;
    return ans.map(i => "ABCD"[i]).join(", ");
  }

  // A stem is plain text with kept line breaks. A run of lines with " | " and no code
  // punctuation is a table: one cell per "|"-separated column, the first line being the header.
  const TABLE_ROW = /^[^;{}()=|]*( \| [^;{}()=|]*)+$/;
  function stemEl(text) {
    const box = mk("div", "q-stem");
    const lines = text.split("\n");
    for (let i = 0; i < lines.length;) {
      if (!TABLE_ROW.test(lines[i])) {
        const run = [];
        while (i < lines.length && !TABLE_ROW.test(lines[i])) run.push(lines[i++]);
        box.append(mk("p", "q-text", run.join("\n")));
        continue;
      }
      const wrap = mk("div", "q-table-wrap");
      const table = mk("table", "q-table");
      for (let r = 0; i < lines.length && TABLE_ROW.test(lines[i]); r++, i++) {
        const tr = mk("tr");
        for (const cell of lines[i].split("|")) tr.append(mk(r ? "td" : "th", null, cell.trim()));
        table.append(tr);
      }
      wrap.append(table);
      box.append(wrap);
    }
    return box;
  }

  // ctx: { level, onAnswered(correct), rerender(), onTab(back) }
  function renderQuestion(container, q, st, ctx) {
    container.replaceChildren();
    const head = mk("div", "q-head");
    head.append(mk("span", "q-level", LEVEL_NAME[ctx.level]), mk("span", "q-type", typeLabel(q)));
    const src = mk("a", "q-source", `${q.source} ↗`);
    src.href = q.url; src.target = "_blank"; src.rel = "noopener";
    src.title = "Open the original question";
    head.append(src);
    container.append(head, stemEl(q.q));

    if (q.type === "NAT") {
      const row = mk("div", "q-nat");
      const input = mk("input");
      input.type = "text"; input.inputMode = "decimal"; input.autocomplete = "off";
      input.placeholder = "Your answer"; input.value = st.value; input.disabled = st.done;
      input.setAttribute("aria-label", "Numerical answer");
      if (st.done) input.classList.add(st.correct ? "correct" : "wrong");
      const btn = mk("button", "q-check", "Check");
      btn.disabled = st.done;
      input.addEventListener("input", () => { st.value = input.value; });
      input.addEventListener("keydown", e => {
        if (e.key === "Enter") { e.preventDefault(); checkNAT(q, st, ctx); }
        else if (e.key === "Tab") { e.preventDefault(); input.blur(); ctx.onTab(e.shiftKey); }
        else if (e.key === "Escape") { input.blur(); }
        e.stopPropagation();
      });
      btn.addEventListener("click", () => checkNAT(q, st, ctx));
      row.append(input, btn);
      container.append(row);
    } else {
      const opts = mk("div", "q-options");
      q.options.forEach((text, i) => {
        const b = mk("button", "opt");
        b.append(mk("span", "opt-key", `[${i + 1}]`), mk("span", null, text));
        const correctSet = q.type === "MCQ" ? [q.answer] : q.answer;
        if (st.done) {
          b.disabled = true;
          if (correctSet.includes(i)) b.classList.add("correct");
          else if (st.sel.includes(i)) b.classList.add("wrong");
        } else if (st.sel.includes(i)) {
          b.classList.add("selected");
        }
        b.addEventListener("click", () => chooseOption(q, st, i, ctx));
        opts.append(b);
      });
      container.append(opts);
      if (q.type === "MSQ" && !st.done) {
        const row = mk("div", "q-msq-row");
        row.append(mk("span", "mono-dim", isTouch ? "Tap every correct option" : "1–4 toggle · ↵ check"));
        const btn = mk("button", "q-check", "Check");
        btn.disabled = !st.sel.length;
        btn.addEventListener("click", () => checkMSQ(q, st, ctx));
        row.append(btn);
        container.append(row);
      }
    }

    if (st.done) {
      const why = mk("div", `q-why ${st.correct ? "right" : "wrong"}`);
      why.append(mk("strong", null, st.correct ? "Correct. " : "Not quite. "), document.createTextNode(q.why));
      if (!st.correct) why.append(mk("span", "q-key", `Answer: ${answerText(q)}`));
      container.append(why);
    }
  }

  function chooseOption(q, st, i, ctx) {
    if (st.done || q.type === "NAT" || i >= q.options.length) return;
    if (q.type === "MCQ") {
      st.sel = [i];
      finish(st, ctx, i === q.answer);
    } else {
      st.sel = st.sel.includes(i) ? st.sel.filter(x => x !== i) : [...st.sel, i];
      ctx.rerender();
    }
  }
  function checkMSQ(q, st, ctx) {
    if (st.done || !st.sel.length) return;
    const a = [...q.answer].sort().join(), s = [...st.sel].sort().join();
    finish(st, ctx, a === s);
  }
  function checkNAT(q, st, ctx) {
    if (st.done) return;
    const v = parseFloat(String(st.value).replace(",", "."));
    if (Number.isNaN(v)) return;
    finish(st, ctx, Math.abs(v - q.answer) <= (q.tol || 0) + 1e-9);
  }
  function finish(st, ctx, correct) {
    st.done = true;
    st.correct = correct;
    ctx.onAnswered(correct);
    ctx.rerender();
  }

  // Keys shared by the map's open question and the recall dialog.
  // Returns true when the key was used.
  function questionKey(e, q, st, ctx, container) {
    if (/^[1-4]$/.test(e.key) && q.type !== "NAT") { chooseOption(q, st, Number(e.key) - 1, ctx); return true; }
    if (q.type === "NAT" && !st.done && /^[0-9.\-]$/.test(e.key)) {
      const input = container.querySelector("input");
      if (input) input.focus(); // the key then types into the input
      return "typed";
    }
    if (e.key === "Enter" && q.type === "MSQ" && !st.done && st.sel.length) { checkMSQ(q, st, ctx); return true; }
    return false;
  }

  // =========================================================
  // Node elements
  // =========================================================
  function ensureEl(n) {
    if (n.el) return;
    const el = mk("div", "node");
    const card = mk("div", "card");

    // Default view is a pure concept map: the topic name only.
    card.append(mk("div", "title", n.title));
    if (n.promptQ) { // asked aloud in 1:1 live mode only (hidden by CSS otherwise)
      const pr = mk("div", "prompt");
      pr.append(mk("span", "prompt-key", "Q"), document.createTextNode(n.promptQ));
      card.append(pr);
    }
    el.append(card);
    world.append(el);

    el.addEventListener("click", e => {
      if (e.target.closest(".qpanel")) return;
      if (isHiddenInLiveMode(n)) { setFocus(n.parent, true); enter(); }
      else if (focus === n) enter();
      else setFocus(n);
    });
    card.addEventListener("animationend", e => {
      if (e.target !== card) return;
      card.classList.remove("revealing", "bump");
      card.style.animationDelay = "";
    });

    n.el = el; n.card = card;

    if (n.parent) {
      n.x = n.parent.x;
      n.y = n.parent.y + n.parent.h * 0.5;
      const path = document.createElementNS(SVG_NS, "path");
      edges.appendChild(path);
      n.path = path;
    }
  }

  // The open question lives inside the node card; the card widens to fit it.
  function renderQPanel(n) {
    if (!n.el) return;
    if (!n.qLevel) {
      if (n.qEl) { n.qEl.remove(); n.qEl = null; }
      return;
    }
    if (!n.qEl) {
      n.qEl = mk("div", "qpanel");
      ["click", "touchstart", "touchmove", "touchend"].forEach(type =>
        n.qEl.addEventListener(type, e => e.stopPropagation(), { passive: true }));
      n.card.append(n.qEl);
    }
    const level = n.qLevel;
    if (level === PENDING) {
      n.qEl.replaceChildren(mk("p", "q-pending",
        "No past-year question for this topic yet. Its three questions are still being checked against the papers."));
      return;
    }
    renderQuestion(n.qEl, n.questions[level], sessionFor(n, level), {
      level,
      onAnswered: correct => recordResult(n, level, correct),
      rerender: () => { renderQPanel(n); refresh(); revealWhy(n); },
      onTab: back => cycleQuestion(back),
    });
  }

  // When a capped question panel scrolls, bring the explanation into view after answering.
  function revealWhy(n) {
    const why = n.qEl && n.qEl.querySelector(".q-why");
    if (!why || n.qEl.scrollHeight <= n.qEl.clientHeight) return;
    const offset = (why.getBoundingClientRect().top - n.qEl.getBoundingClientRect().top) / (cam.s || 1);
    n.qEl.scrollTo({ top: n.qEl.scrollTop + offset - 8, behavior: "smooth" });
  }

  function cycleQuestion(back = false) {
    const n = focus;
    if (!n.questions && !n.hub && !isHiddenInLiveMode(n)) { // empty state: say so instead of doing nothing
      n.qLevel = n.qLevel ? null : PENDING;
      dismissTabHint();
      renderQPanel(n);
      refresh();
      return;
    }
    if (!n.questions || isHiddenInLiveMode(n)) { bump(n); return; }
    const i = n.qLevel ? LEVELS.indexOf(n.qLevel) : (back ? LEVELS.length : -1);
    const next = back ? i - 1 : i + 1;
    n.qLevel = next >= 0 && next < LEVELS.length ? LEVELS[next] : null;
    dismissTabHint();
    renderQPanel(n);
    refresh();
  }
  function closeQuestion(n) {
    if (!n.qLevel) return;
    n.qLevel = null;
    renderQPanel(n);
  }

  // =========================================================
  // Layout (tidy top-down tree, per-node widths)
  // =========================================================
  function layout() {
    showSiblings = true;
    layoutPass();
    // Siblings next to an open focus (or an open question) can make the map wider than the
    // screen; then show only the focus's own branch.
    if (focus.parent && root.w > (stage.clientWidth - 16) / cam.zoom) {
      showSiblings = false;
      layoutPass();
    }
    syncShown();
  }
  // Show cards that entered the view (growing out of their parent) and hide ones that left it.
  function syncShown() {
    const vis = new Set(visibleNodes());
    for (const n of allNodes) {
      if (!n.el) continue;
      const on = vis.has(n);
      if (on && !n.shown) {
        n.el.style.display = "";
        if (n.path) n.path.style.display = "";
        if (n.parent) { n.x = n.parent.x; n.y = n.parent.y + n.parent.h * 0.5; n.vx = n.vy = 0; }
        n.a = 0;
      } else if (!on) {
        n.el.style.display = "none";
        if (n.path) n.path.style.display = "none";
      }
      n.shown = on;
    }
  }
  function layoutPass() {
    const vis = visibleNodes();
    vis.forEach(ensureEl);
    vis.forEach(n => { if (!n.shown) { n.el.style.display = ""; } });
    vis.forEach(n => {
      n.cw = n.qLevel ? Q_W : NODE_W;
      n.el.style.width = n.cw + "px";
      n.el.classList.toggle("asked", n.expanded);
      n.el.classList.toggle("qopen", !!n.qLevel);
      n.el.classList.toggle("hidden", isHiddenInLiveMode(n));
    });
    vis.forEach(n => { if (n.qLevel) capQuestionHeight(n); });
    vis.forEach(n => { n.h = n.el.offsetHeight; });

    // A row of cards with nothing shown below them wraps into a grid when it is wider than
    // the screen (e.g. the nine subjects under the root on a phone).
    const maxCols = Math.max(1, Math.floor(((stage.clientWidth - 16) / cam.zoom + H_GAP) / (NODE_W + H_GAP)));
    (function width(n) {
      const kids = shownKids(n);
      n.grid = null;
      kids.forEach(c => { c.gridRow = -1; });
      if (!kids.length) return (n.w = n.cw);
      const wrap = kids.length > maxCols && kids.every(c => !shownKids(c).length && c.cw === NODE_W);
      if (wrap) {
        const cols = maxCols, rows = Math.ceil(kids.length / cols);
        const rowH = [];
        kids.forEach((c, i) => {
          c.w = c.cw; c.gridRow = Math.floor(i / cols); c.gridCol = i % cols;
          rowH[c.gridRow] = Math.max(rowH[c.gridRow] || 0, c.h);
        });
        const rowTop = [0];
        for (let r = 1; r < rows; r++) rowTop[r] = rowTop[r - 1] + rowH[r - 1] + GRID_GAP;
        n.grid = { cols, rows, rowTop, height: rowTop[rows - 1] + rowH[rows - 1] };
        return (n.w = Math.max(n.cw, cols * NODE_W + (cols - 1) * H_GAP));
      }
      let s = 0;
      kids.forEach((c, i) => { s += width(c) + (i ? H_GAP : 0); });
      return (n.w = Math.max(n.cw, s));
    })(root);

    levelH = [];
    vis.forEach(n => {
      const h = n.gridRow >= 0 ? n.parent.grid.height : n.h;
      levelH[n.depth] = Math.max(levelH[n.depth] || 0, h);
    });
    levelY = [0];
    for (let d = 1; d < levelH.length; d++) levelY[d] = levelY[d - 1] + levelH[d - 1] + V_GAP;

    (function place(n, cx) {
      n.tx = cx;
      n.ty = levelY[n.depth];
      const kids = shownKids(n);
      if (!kids.length) return;
      if (n.grid) {
        const { cols, rowTop } = n.grid;
        kids.forEach((c, i) => {
          const inRow = Math.min(cols, kids.length - c.gridRow * cols); // last row may be short
          const rowW = inRow * NODE_W + (inRow - 1) * H_GAP;
          c.tx = cx - rowW / 2 + c.gridCol * (NODE_W + H_GAP) + NODE_W / 2;
          c.ty = levelY[c.depth] + rowTop[c.gridRow];
        });
        return;
      }
      const total = kids.reduce((s, c, i) => s + c.w + (i ? H_GAP : 0), 0);
      let x = cx - total / 2;
      kids.forEach(c => { place(c, x + c.w / 2); x += c.w + H_GAP; });
    })(root, 0);
  }

  // The part of the stage not covered by the top bar and the bottom dock/status bar.
  function safeArea() {
    const sr = stage.getBoundingClientRect();
    let top = $("crumbs").getBoundingClientRect().bottom + 8;
    let bottom = sr.bottom - 8;
    for (const id of ["controls", "status"]) {
      const el = $(id);
      if (getComputedStyle(el).display !== "none") bottom = Math.min(bottom, el.getBoundingClientRect().top - 8);
    }
    return { top: top - sr.top, bottom: bottom - sr.top };
  }
  function anchorY() { return stage.clientHeight * (stage.clientWidth < 640 ? 0.4 : 0.44); }
  // The focused card's on-screen scale (the focused, closed card grows 3%).
  function cardScale(n) { return n.qLevel ? 1 : 1.03; }
  // Camera scale: the student's zoom, but never so large that the focused card is wider than the screen.
  function viewScale(n) {
    let w = n.cw * cardScale(n);
    // When the focused card is open, its whole row of children must fit across the screen too.
    if (!n.qLevel && n.expanded && n.children.length) w = Math.max(w, n.w || 0);
    return Math.min(cam.zoom, (stage.clientWidth - 16) / w);
  }
  // An open question that is taller than the free screen space scrolls inside its card.
  function capQuestionHeight(n) {
    if (!n.qEl) return;
    n.qEl.style.maxHeight = "";
    const safe = safeArea();
    const avail = (safe.bottom - safe.top) / viewScale(n);
    const over = n.el.offsetHeight - avail;
    if (over > 0) n.qEl.style.maxHeight = Math.max(140, n.qEl.offsetHeight - over) + "px";
  }

  function updateCameraTarget() {
    const s = viewScale(focus);
    cam.ts = s;
    // Centre the visible neighbourhood when it fits across the screen, so siblings on both
    // sides stay whole; otherwise centre the focused card.
    let minX = Infinity, maxX = -Infinity;
    for (const n of visibleNodes()) { minX = Math.min(minX, n.tx - n.cw / 2); maxX = Math.max(maxX, n.tx + n.cw / 2); }
    const fits = (maxX - minX) * s <= stage.clientWidth - 16;
    cam.tx = fits ? (minX + maxX) / 2 : focus.tx;
    let cy = focus.ty + focus.h / 2;
    if (!focus.qLevel && focus.expanded && focus.children.length && levelY[focus.depth + 1] != null) {
      const childMid = levelY[focus.depth + 1] + levelH[focus.depth + 1] / 2;
      cy += (childMid - cy) * 0.42;
    }
    // Keep the whole focused card between the top bar and the dock; if it cannot fit, pin its top.
    const safe = safeArea(), a = anchorY();
    const h = focus.h * cardScale(focus);
    const pinTop = focus.ty - (safe.top - a) / s;          // camera y that puts the card's top at safe.top
    const pinBottom = focus.ty + h - (safe.bottom - a) / s; // camera y that puts the card's bottom at safe.bottom
    cam.ty = h * s > safe.bottom - safe.top ? pinTop : Math.min(pinTop, Math.max(pinBottom, cy));
  }

  // =========================================================
  // View state
  // =========================================================
  function actionLabel(n) {
    if (!n.children.length) return null;
    if (appMode === "live") {
      if (!n.expanded) return n.promptQ ? "Ask question" : "Show branches";
      if (!n.liveRevealed) return "Reveal answers";
      return "Go deeper";
    }
    return n.expanded ? "Go deeper" : `Open (${n.children.length})`;
  }

  function updateClasses() {
    for (const n of visibleNodes()) {
      const focused = n === focus;
      n.el.classList.toggle("focused", focused);
      n.el.classList.toggle("dim", !focused && !isOnFocusPath(n) && n.parent !== focus && n.parent !== focus.parent);
      if (n.path) n.path.classList.toggle("active", isOnFocusPath(n) || n.parent === focus);

    }
    renderCrumbs();
    renderControls();
    renderStats();
  }

  function renderCrumbs() {
    const chain = [];
    for (let p = focus; p; p = p.parent) chain.unshift(p);
    crumbs.replaceChildren();
    chain.forEach((n, i) => {
      if (i) crumbs.append(mk("span", "sep", "›"));
      const b = mk("button", n === focus ? "current" : "", n.title);
      b.title = n.title;
      b.addEventListener("click", () => setFocus(n));
      crumbs.append(b);
    });
    crumbs.scrollLeft = crumbs.scrollWidth;
  }

  function renderControls() {
    const label = actionLabel(focus);
    btnGo.textContent = label || "Leaf concept";
    btnGo.disabled = !label;
    btnUp.disabled = !focus.parent;
    btnPrev.disabled = btnNext.disabled = !focus.parent;
    btnQ.textContent = focus.qLevel && focus.qLevel !== PENDING ? LEVEL_SHORT[focus.qLevel] : "Q";
    btnQ.disabled = focus.hub;
  }

  function renderStats() {
    const seen = allNodes.filter(n => n.seen).length;
    const right = allNodes.reduce((s, n) => s + LEVELS.filter(l => n.results[l] && n.results[l].status === "right").length, 0);
    $("status-progress").textContent = `seen ${seen}/${allNodes.length} · solved ${right}/${questionTotal}`;
  }

  function refresh() {
    layout();
    updateClasses();
    updateCameraTarget();
    kick();
  }

  // =========================================================
  // Navigation
  // =========================================================
  function setFocus(n, quiet = false) {
    if (!n) return;
    if (focus !== n) closeQuestion(focus);
    focus = n;
    markStudied(n);
    if (!quiet) maybeShowTabHint(n);
    refresh();
  }

  function enter() {
    const n = focus;
    if (!n.children.length) { bump(n); return; }
    if (appMode === "live") {
      if (!n.expanded) { n.expanded = true; n.liveRevealed = false; refresh(); return; }
      if (!n.liveRevealed) {
        n.liveRevealed = true;
        n.children.forEach((c, i) => {
          markSeen(c);
          c.card.classList.remove("revealing");
          void c.card.offsetWidth;
          c.card.style.animationDelay = i * 80 + "ms";
          c.card.classList.add("revealing");
        });
        refresh();
        return;
      }
      setFocus(n.children[0]);
      return;
    }
    if (!n.expanded) {
      n.expanded = true;
      n.liveRevealed = true;
      n.children.forEach(markSeen);
      refresh();
    } else {
      setFocus(n.children[0]);
    }
  }

  function sibling(dir) {
    const p = focus.parent;
    if (!p) { bump(focus); return; }
    const i = focus.index + dir;
    setFocus(i < 0 || i >= p.children.length ? p : p.children[i]);
  }
  function up() {
    if (focus.parent) setFocus(focus.parent);
    else bump(focus);
  }
  function bump(n) {
    if (!n.card) return;
    n.card.classList.remove("bump");
    void n.card.offsetWidth;
    n.card.classList.add("bump");
    if (isTouch && navigator.vibrate) navigator.vibrate(15);
  }

  // =========================================================
  // First-layer Tab hint (shown until the student uses it once)
  // =========================================================
  function maybeShowTabHint(n) {
    if (n.depth !== 1 || progress.meta.tabHintSeen || !tabHint.hidden || !n.questions) return;
    tabHintText.textContent = isTouch
      ? "Tap Q to reveal a question on this concept. Keep tapping to step up the difficulty; the fourth tap hides it."
      : "Press Tab to reveal a question on this concept. Keep pressing Tab to step up the difficulty; the fourth press hides it.";
    tabHint.hidden = false;
  }
  function dismissTabHint() {
    if (!tabHint.hidden) tabHint.hidden = true;
    if (!progress.meta.tabHintSeen) { progress.meta.tabHintSeen = true; saveProgress(); }
  }

  // =========================================================
  // Recall: 2 questions from what was explored in the last 48 hours
  // =========================================================
  const recall = { open: false, gate: false, items: [], idx: 0 };

  function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  function recallPool() {
    const now = Date.now();
    return allNodes.filter(n => n.questions && n.studiedAt && now - n.studiedAt <= RECALL_WINDOW_MS);
  }
  function pickRecall() {
    const pool = shuffle(recallPool());
    const picks = [];
    // one random question per node first, then extra levels if fewer nodes than questions
    for (const n of pool) {
      if (picks.length >= RECALL_COUNT) break;
      picks.push({ n, level: LEVELS[Math.floor(Math.random() * LEVELS.length)] });
    }
    for (const n of pool) {
      for (const level of shuffle(LEVELS)) {
        if (picks.length >= RECALL_COUNT) break;
        if (!picks.some(p => p.n === n && p.level === level)) picks.push({ n, level });
      }
    }
    return picks.map(p => ({ ...p, st: freshState() }));
  }
  // A new day with exploration from an earlier day inside the window, and no recall done today.
  function needsRecallGate() {
    if (progress.meta.lastRecall === dayKey()) return false;
    const now = Date.now(), today0 = startOfToday();
    return allNodes.some(n => n.questions && n.studiedAt && n.studiedAt < today0 && now - n.studiedAt <= RECALL_WINDOW_MS);
  }

  function openRecall(gate) {
    recall.items = pickRecall();
    if (gate && !recall.items.length) return false;
    recall.open = true;
    recall.gate = gate;
    recall.idx = 0;
    closeQuestion(focus);
    recallEl.classList.toggle("gate", gate);
    recallEl.hidden = false;
    dismissTabHintVisualOnly();
    renderRecall();
    return true;
  }
  function dismissTabHintVisualOnly() { tabHint.hidden = true; }

  function renderRecall() {
    const { items, idx, gate } = recall;
    $("recall-title").textContent = gate
      ? "Before the map: two questions from what you explored in the last 48 hours"
      : "Two questions from what you explored in the last 48 hours";
    if (!items.length) {
      $("recall-count").textContent = "";
      $("recall-node").textContent = "";
      recallBody.replaceChildren(mk("p", "q-stem", "Nothing explored in the last 48 hours yet. Open a few concepts on the map first."));
      recallNextBtn.disabled = false;
      recallNextBtn.textContent = "Back to the map";
      return;
    }
    const item = items[idx];
    $("recall-count").textContent = `${idx + 1} / ${items.length}`;
    $("recall-node").textContent = `${item.n.title} · ${LEVEL_NAME[item.level]}`;
    const panel = mk("div", "qpanel");
    renderQuestion(panel, item.n.questions[item.level], item.st, {
      level: item.level,
      onAnswered: correct => { recordResult(item.n, item.level, correct); updateClasses(); },
      rerender: renderRecall,
      onTab: () => {},
    });
    recallBody.replaceChildren(panel);
    recallNextBtn.disabled = !item.st.done;
    recallNextBtn.textContent = idx < items.length - 1 ? "Next question" : gate ? "Open the map" : "Done";
  }

  function recallNext() {
    if (!recall.items.length) { closeRecall(); return; }
    if (!recall.items[recall.idx].st.done) return;
    if (recall.idx < recall.items.length - 1) { recall.idx++; renderRecall(); return; }
    progress.meta.lastRecall = dayKey();
    saveProgress();
    closeRecall();
  }
  function closeRecall() {
    if (recall.gate && recall.items.length && recall.idx < recall.items.length - 1) return; // the gate must be completed
    if (recall.gate && recall.items.length && !recall.items[recall.idx].st.done) return;
    recall.open = false;
    recallEl.hidden = true;
    refresh();
    stage.focus({ preventScroll: true });
  }

  function recallKey(e) {
    if (!recall.items.length) {
      if (e.key === "Enter" || e.key === "Escape") { closeRecall(); e.preventDefault(); }
      return;
    }
    const item = recall.items[recall.idx];
    const q = item.n.questions[item.level];
    const ctx = { level: item.level, onAnswered: c => recordResult(item.n, item.level, c), rerender: renderRecall, onTab: () => {} };
    if (e.key === "Tab") { e.preventDefault(); return; }
    const used = questionKey(e, q, item.st, ctx, recallBody);
    if (used === "typed") return;
    if (used) { e.preventDefault(); return; }
    if (e.key === "Enter" && item.st.done) { recallNext(); e.preventDefault(); return; }
    if (e.key === "Escape" && !recall.gate) { closeRecall(); e.preventDefault(); }
  }

  // =========================================================
  // Input
  // =========================================================
  window.addEventListener("keydown", e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (stateVisible()) return;
    if (e.target && e.target.tagName === "INPUT") return; // answer inputs handle their own keys
    if (recall.open) { recallKey(e); return; }

    if (e.key === "Tab") { e.preventDefault(); cycleQuestion(e.shiftKey); return; }

    if (focus.qLevel && focus.qLevel !== PENDING) {
      const level = focus.qLevel;
      const q = focus.questions[level];
      const st = sessionFor(focus, level);
      const n = focus;
      const ctx = {
        level, onAnswered: c => recordResult(n, level, c),
        rerender: () => { renderQPanel(n); refresh(); revealWhy(n); }, onTab: back => cycleQuestion(back),
      };
      const used = questionKey(e, q, st, ctx, n.qEl);
      if (used === "typed") return;
      if (used) { e.preventDefault(); return; }
      if (e.key === "Escape") { closeQuestion(n); refresh(); e.preventDefault(); return; }
    }

    if (e.target && e.target.tagName === "BUTTON" && (e.key === "Enter" || e.key === " ")) return;
    switch (e.key) {
      case "Enter": case " ": case "ArrowDown": enter(); break;
      case "ArrowRight": sibling(+1); break;
      case "ArrowLeft": sibling(-1); break;
      case "ArrowUp": up(); break;
      case "Home": setFocus(root); break;
      case "Escape": dismissTabHint(); break;
      default: return;
    }
    e.preventDefault();
  });

  // buttons should not keep keyboard focus (Enter would re-press them)
  document.querySelectorAll("#topbar button, #controls button, #tab-hint button").forEach(b =>
    b.addEventListener("mousedown", e => e.preventDefault()));

  btnPrev.addEventListener("click", () => sibling(-1));
  btnNext.addEventListener("click", () => sibling(+1));
  btnUp.addEventListener("click", up);
  btnGo.addEventListener("click", enter);
  btnQ.addEventListener("click", () => cycleQuestion(false));
  $("tab-hint-close").addEventListener("click", dismissTabHint);
  $("recall-close").addEventListener("click", () => { if (!recall.gate) closeRecall(); });
  recallNextBtn.addEventListener("click", recallNext);

  // touch: swipe left/right → siblings, up → open/deeper, down → parent; pinch → zoom
  let touchStart = null, pinch = null;
  stage.addEventListener("touchstart", e => {
    if (e.touches.length === 2) {
      pinch = { d: touchDist(e.touches), s: cam.zoom };
      touchStart = null;
    } else if (e.touches.length === 1 && !pinch) {
      touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: performance.now() };
    }
  }, { passive: true });
  stage.addEventListener("touchmove", e => {
    if (pinch && e.touches.length === 2) {
      e.preventDefault();
      cam.zoom = clampZoom(pinch.s * touchDist(e.touches) / pinch.d);
      updateCameraTarget();
      kick();
    }
  }, { passive: false });
  stage.addEventListener("touchend", e => {
    if (pinch) { if (e.touches.length === 0) { pinch = null; refresh(); } return; }
    if (!touchStart) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStart.x, dy = t.clientY - touchStart.y;
    const fast = performance.now() - touchStart.t < 600;
    touchStart = null;
    if (!fast || Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN) return; // a tap: let click handle it
    if (Math.abs(dx) > Math.abs(dy)) sibling(dx < 0 ? +1 : -1);
    else if (dy < 0) enter();
    else up();
  });
  function touchDist(ts) { return Math.hypot(ts[0].clientX - ts[1].clientX, ts[0].clientY - ts[1].clientY); }
  function clampZoom(s) { return Math.min(1.6, Math.max(0.6, s)); } // no zooming out until text is unreadable

  stage.addEventListener("wheel", e => {
    e.preventDefault();
    cam.zoom = clampZoom(cam.zoom * Math.exp(-e.deltaY * 0.0012));
    refresh();
  }, { passive: false });

  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { applySizing(); refresh(); }, 80);
  });

  // =========================================================
  // Spring animation loop
  // =========================================================
  let running = false, last = 0;
  function kick() {
    if (running) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(tick);
  }
  function spring(o, key, vkey, target, dt) {
    const acc = (target - o[key]) * SPRING_K - o[vkey] * SPRING_D;
    o[vkey] += acc * dt;
    o[key] += o[vkey] * dt;
    return Math.abs(target - o[key]) > 0.05 || Math.abs(o[vkey]) > 0.05;
  }
  function ease(cur, target, dt, rate) { return cur + (target - cur) * (1 - Math.exp(-dt * rate)); }

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  function tick(now) {
    // A frame's timestamp can be slightly earlier than the performance.now() taken in kick();
    // skip such a frame instead of letting it stop the loop with nothing moved.
    if (now <= last) { requestAnimationFrame(tick); return; }
    let frame = Math.min(0.05, (now - last) / 1000);
    const dtFrame = Math.max(frame, 1 / 240);
    last = now;
    const vis = visibleNodes();
    let moving = false;

    while (frame > 0) { // fixed sub-steps keep the spring stable on slow frames
      const dt = Math.min(frame, 1 / 120);
      frame -= dt;
      for (const n of vis) {
        moving = spring(n, "x", "vx", n.tx, dt) || moving;
        moving = spring(n, "y", "vy", n.ty, dt) || moving;
      }
      moving = spring(cam, "x", "vx", cam.tx, dt) || moving;
      moving = spring(cam, "y", "vy", cam.ty, dt) || moving;
    }
    for (const n of vis) {
      const ft = n === focus ? 1 : 0;
      n.a = ease(n.a, 1, dtFrame, 9);
      n.f = ease(n.f, ft, dtFrame, 12);
      if (1 - n.a > 0.002 || Math.abs(ft - n.f) > 0.002) moving = true;
    }
    cam.s = ease(cam.s, cam.ts, dtFrame, 12);
    if (Math.abs(cam.s - cam.ts) > 0.0005) moving = true;
    if (reduceMotion.matches) { // the system asks for no animation: jump straight to the end state
      for (const n of vis) { n.x = n.tx; n.y = n.ty; n.vx = n.vy = 0; n.a = 1; n.f = n === focus ? 1 : 0; }
      cam.x = cam.tx; cam.y = cam.ty; cam.vx = cam.vy = 0; cam.s = cam.ts;
      moving = false;
    }

    const vw = stage.clientWidth;
    world.style.transform = `translate(${vw / 2 - cam.x * cam.s}px, ${anchorY() - cam.y * cam.s}px) scale(${cam.s})`;

    for (const n of vis) {
      const sc = 0.84 + 0.16 * n.a + (n.qLevel ? 0 : 0.03 * n.f);
      n.el.style.transform = `translate(${n.x - n.cw / 2}px, ${n.y}px) scale(${sc})`;
      n.el.style.opacity = n.a;
      n.el.style.zIndex = n === focus ? 2 : 1;
      if (n.path) {
        const p = n.parent;
        const x1 = p.x, y1 = p.y + p.h * (0.84 + 0.16 * p.a + (p.qLevel ? 0 : 0.03 * p.f));
        const x2 = n.x, y2 = n.y;
        if (n.gridRow >= 0 && p.grid) {
          // grid: a bus line under the parent, a trunk down the gap left of the middle
          // column, and a short bus above each row, so no line runs behind a card
          const g = p.grid;
          const bus0 = y1 + V_GAP / 2;
          if (n.gridRow === 0) {
            n.path.setAttribute("d", `M${x1},${y1} V${bus0} H${x2} V${y2}`);
          } else {
            const trunk = g.cols % 2 ? x1 - (NODE_W + H_GAP) / 2 : x1; // a gap between columns
            const busR = y2 - GRID_GAP / 2;
            n.path.setAttribute("d", `M${x1},${y1} V${bus0} H${trunk} V${busR} H${x2} V${y2}`);
          }
        } else {
          const my = (y1 + y2) / 2;
          n.path.setAttribute("d", `M${x1},${y1} C${x1},${my} ${x2},${my} ${x2},${y2}`);
        }
        n.path.style.opacity = n.a;
      }
    }

    if (moving) requestAnimationFrame(tick);
    else running = false;
  }

  // =========================================================
  // Boot (after fonts, so card heights are measured correctly)
  // =========================================================
  function boot() {
    document.documentElement.classList.toggle("live", appMode === "live");
    applySizing();
    markSeen(root);
    if (appMode === "explore") {
      root.expanded = true;
      root.liveRevealed = true;
      root.children.forEach(markSeen);
    }
    layout();
    updateClasses();
    updateCameraTarget();
    cam.x = cam.tx; cam.y = cam.ty; cam.s = cam.ts;
    root.x = root.tx; root.y = root.ty;
    kick();
    stage.focus({ preventScroll: true });
    if (needsRecallGate()) openRecall(true);
    hideState();
  }
  const fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  Promise.race([fontsReady, new Promise(r => setTimeout(r, 2500))]).then(boot);
})();
