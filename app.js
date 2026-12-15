(() => {
  "use strict";

  // ---------- loading / empty / error states ----------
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
      if (t.id) {
        if (ids.has(t.id)) { problem = `${at}: duplicate id "${t.id}" (progress would collide).`; return; }
        ids.add(t.id);
      }
      if (t.q != null && typeof t.q !== "string") { problem = `${at}: "q" must be a string.`; return; }
      if (t.a != null && !Array.isArray(t.a)) { problem = `${at}: "a" must be an array of child terms.`; return; }
      const c = t.check;
      if (c) {
        if (typeof c.q !== "string" || !c.q.trim()) { problem = `${at}: check.q is empty.`; return; }
        if (!Array.isArray(c.options) || c.options.length < 2 || c.options.length > 4) { problem = `${at}: check.options must have 2–4 entries.`; return; }
        if (!Number.isInteger(c.answer) || c.answer < 0 || c.answer >= c.options.length) { problem = `${at}: check.answer ${c.answer} is out of range for ${c.options.length} options.`; return; }
      }
      (t.a || []).forEach((child, i) => check(child || {}, `${at} › a[${i}]`));
    })(subject.root, "root");
    return problem;
  }

  const dataProblem = validateSubject(window.SUBJECT);
  if (dataProblem) {
    showState("error", "Error", "Can't open this subject",
      "The subject data has a problem. Fix it in <code>data.js</code> and reload.", dataProblem);
    return;
  }
  if (!(window.SUBJECT.root.a || []).length) {
    showState("empty", "Empty", `${window.SUBJECT.root.term} has no subtopics yet`,
      "Add child terms under <code>root.a</code> in <code>data.js</code>. Shape, taken from GATE OS:",
      `root: {\n  id: "os-root",\n  term: "${window.SUBJECT.root.term}",\n  q: "What are the three big jobs of an OS?",\n  a: [\n    { id: "proc-mgmt", term: "Process Management" },\n    { id: "mem-mgmt", term: "Memory Management" }\n  ]\n}`);
    return;
  }
  window.addEventListener("error", e => {
    showState("error", "Error", "Something broke", "Reload the page. If it keeps happening, check the browser console.", String(e.message || e));
  });

  // ---------- constants & storage ----------
  const STORAGE_KEY = "gate_explorer_progress_v1";
  const ROLLING_WINDOW_MS = 72 * 60 * 60 * 1000; // 3-day rolling window (72h)
  const DAILY_RECALL_LIMIT = 2;                   // 2 questions per recall pulse
  const H_GAP_DESKTOP = 34, H_GAP_PHONE = 18;
  const V_GAP_DESKTOP = 78, V_GAP_PHONE = 56;
  const SPRING_K = 140;
  const SPRING_D = 2 * Math.sqrt(SPRING_K);
  const SWIPE_MIN = 40;

  let NODE_W = 268, H_GAP = H_GAP_DESKTOP, V_GAP = V_GAP_DESKTOP;
  const isTouch = window.matchMedia("(pointer: coarse)").matches;
  document.documentElement.classList.toggle("touch", isTouch);

  const params = new URLSearchParams(window.location.search);
  let appMode = params.get("mode") === "live" ? "live" : "explore"; // "explore" | "live"

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : { nodes: {} };
    } catch {
      return { nodes: {} };
    }
  }
  const progress = loadProgress();
  function saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch { /* ignore quota errors */ }
  }

  // ---------- DOM ----------
  const stage = document.getElementById("stage");
  const world = document.getElementById("world");
  const edges = document.getElementById("edges");
  const crumbs = document.getElementById("crumbs");
  const btnPrev = document.getElementById("btn-prev");
  const btnNext = document.getElementById("btn-next");
  const btnUp = document.getElementById("btn-up");
  const btnGo = document.getElementById("btn-go");
  const pathList = document.getElementById("path");
  const SVG_NS = "http://www.w3.org/2000/svg";

  // Inspector & Quiz elements
  const deskQuiz = document.getElementById("desk-quiz");
  const dqSource = document.getElementById("dq-source");
  const dqStem = document.getElementById("dq-stem");
  const dqOptions = document.getElementById("dq-options");
  const dqWhy = document.getElementById("dq-why");

  const mobileQuiz = document.getElementById("mobile-quiz");
  const mqSource = document.getElementById("mq-source");
  const mqStatus = document.getElementById("mq-status");
  const mqStem = document.getElementById("mq-stem");
  const mqOptions = document.getElementById("mq-options");
  const mqWhy = document.getElementById("mq-why");
  const mqToggle = document.getElementById("mq-toggle");
  let mobileQuizDismissedFor = null;
  let mobileQuizOpenFor = null; // phone sheet starts as a one-line bar; expands on tap

  // Recall modal
  const recallModal = document.getElementById("recall-modal");
  const rmBody = document.getElementById("rm-body");
  let activeRecallSession = null;

  document.getElementById("subject").textContent = window.SUBJECT.name || "";
  document.getElementById("ins-subject").textContent = window.SUBJECT.name || "";
  document.title = window.SUBJECT.name || "GATE Concept Explorer";

  // ---------- build unified graph model ----------
  // Supports both:
  //   - Explore mode: clean syllabus tree of term nodes, each optionally carrying `check` (verified GATE PYQ)
  //   - Live 1:1 mode: optional `q` prompt node before revealing sub-terms
  let uid = 0;
  const allTermNodes = [];

  function slugify(str) {
    return (str || "node").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  }

  function buildTerm(d, parent, index, pathPrefix) {
    const slug = d.id || `${pathPrefix}/${slugify(d.term)}`;
    const saved = progress.nodes[slug] || {};
    const n = {
      id: uid++,
      slug,
      parent,
      index,
      depth: parent ? parent.depth + 1 : 0,
      kind: "term",
      tag: d.tag || "",
      title: d.term || "",
      text: d.note || "",
      promptQ: d.q || "",
      check: d.check || null,
      rawChildren: d.a || [],
      children: [],
      expanded: false,
      liveRevealed: false,
      seen: !!saved.seen,
      // "untested" | "passed" | "weak". A saved result only counts for the same question (matched by GO id).
      status: d.check && saved.checkGo === (d.check.go ?? null) ? (saved.status || "untested") : "untested",
      studiedAt: saved.studiedAt || 0,
      lastReviewedAt: d.check && saved.checkGo === (d.check.go ?? null) ? (saved.lastReviewedAt || 0) : 0,
      selectedOption: null,
      el: null,
      card: null,
      hintEl: null,
      pillEl: null,
      path: null,
      x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, a: 0, f: 0, h: 0, w: 0,
    };
    allTermNodes.push(n);
    n.children = n.rawChildren.map((c, i) => buildTerm(c, n, i, slug));
    return n;
  }

  const root = buildTerm(window.SUBJECT.root, null, 0, "root");
  let focus = root;
  let levelY = [], levelH = [];
  const cam = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, s: 1, ts: 1 };

  // Seeing a node (re)enters it into the 72h window. Only answering a check counts as a review.
  function markStudied(n) {
    n.seen = true;
    n.studiedAt = Date.now();
    progress.nodes[n.slug] = {
      ...(progress.nodes[n.slug] || {}),
      seen: true,
      status: n.status,
      checkGo: n.check ? (n.check.go ?? null) : null,
      studiedAt: n.studiedAt,
      lastReviewedAt: n.lastReviewedAt || 0,
    };
    saveProgress();
  }

  function recordCheckResult(n, optionIndex) {
    if (!n.check) return;
    const now = Date.now();
    const isCorrect = optionIndex === n.check.answer;
    n.selectedOption = optionIndex;
    n.status = isCorrect ? "passed" : "weak";
    n.seen = true;
    n.studiedAt = now;
    n.lastReviewedAt = now;

    progress.nodes[n.slug] = {
      seen: true,
      status: n.status,
      checkGo: n.check.go ?? null,
      studiedAt: n.studiedAt,
      lastReviewedAt: now,
    };
    saveProgress();
    refresh();
  }

  // ---------- 3-Day Rolling Window Recall Engine ----------
  // Selects up to 2 questions from concepts studied in the last 72h (3 days).
  // Priority: weak status > unreviewed in last 24h > oldest reviewed within 72h.
  function getRollingRecallPool() {
    const now = Date.now();
    const checkNodes = allTermNodes.filter(n => n.check && n.studiedAt > 0);
    const inWindow = checkNodes.filter(n => (now - n.studiedAt) <= ROLLING_WINDOW_MS);

    // Fallback: if student took >3 days off, use most recently studied 6 nodes so feature stays useful
    const pool = inWindow.length > 0
      ? inWindow
      : [...checkNodes].sort((a, b) => b.studiedAt - a.studiedAt).slice(0, 6);

    return pool
      .map(n => {
        const hoursSinceStudy = (now - n.studiedAt) / 3600000;
        const hoursSinceReview = n.lastReviewedAt ? (now - n.lastReviewedAt) / 3600000 : hoursSinceStudy;
        let score = Math.min(hoursSinceReview / 24, 3.0);
        if (n.status === "weak") score += 4.0;
        if (n.status === "untested") score += 2.5;
        if (n.status === "passed" && hoursSinceReview < 12) score -= 2.0;
        return { node: n, score, hoursSinceStudy };
      })
      .sort((a, b) => b.score - a.score);
  }

  function visibleNodes() {
    const out = [];
    (function walk(n) {
      out.push(n);
      if (n.expanded) n.children.forEach(walk);
    })(root);
    return out;
  }

  function isOnFocusPath(n) {
    for (let p = focus; p; p = p.parent) if (p === n) return true;
    return false;
  }

  // ---------- responsive sizing ----------
  function applySizing() {
    const vw = stage.clientWidth;
    const phone = vw < 640;
    NODE_W = Math.round(Math.max(216, Math.min(268, vw * 0.72)));
    H_GAP = phone ? H_GAP_PHONE : H_GAP_DESKTOP;
    V_GAP = phone ? V_GAP_PHONE : V_GAP_DESKTOP;
    document.documentElement.style.setProperty("--node-w", NODE_W + "px");
  }

  // ---------- DOM creation for nodes ----------
  function mk(tag, cls, text) {
    const e = document.createElement(tag);
    e.className = cls;
    e.textContent = text;
    return e;
  }

  function ensureEl(n) {
    if (n.el) return;
    const el = document.createElement("div");
    el.className = "node " + n.kind;
    const card = document.createElement("div");
    card.className = "card";

    const tagRow = document.createElement("div");
    tagRow.className = "tag-row";
    const tagEl = mk("div", "tag", n.tag || (n.parent ? n.parent.title : "Topic"));
    tagRow.appendChild(tagEl);

    let pillEl = null;
    if (n.check) {
      pillEl = mk("span", "check-pill", n.check.source || "GATE Q");
      tagRow.appendChild(pillEl);
    }
    card.appendChild(tagRow);

    card.appendChild(mk("div", "title", n.title));
    if (n.text) card.appendChild(mk("div", "text", n.text));
    if (n.promptQ) {
      const pr = document.createElement("div");
      pr.className = "prompt";
      pr.innerHTML = `<span class="prompt-key">Q</span>`;
      pr.appendChild(document.createTextNode(n.promptQ));
      card.appendChild(pr);
    }
    const hint = mk("div", "hint", "");
    card.appendChild(hint);

    el.appendChild(card);
    world.appendChild(el);

    el.addEventListener("click", () => {
      if (isHiddenInLiveMode(n)) {
        focus = n.parent;
        enter();
      } else if (focus === n) {
        enter();
      } else {
        mobileQuizDismissedFor = null;
        setFocus(n);
      }
    });

    card.addEventListener("animationend", () => {
      card.classList.remove("revealing", "bump");
      card.style.animationDelay = "";
    });

    n.el = el;
    n.card = card;
    n.hintEl = hint;
    n.pillEl = pillEl;

    if (n.parent) {
      n.x = n.parent.x;
      n.y = n.parent.y + n.parent.h * 0.5;
      const path = document.createElementNS(SVG_NS, "path");
      edges.appendChild(path);
      n.path = path;
    }
  }

  // ---------- layout ----------
  function layout() {
    const vis = visibleNodes();
    vis.forEach(ensureEl);
    // classes that change a card's height must be applied before measuring
    vis.forEach(n => {
      n.el.classList.toggle("asked", n.expanded);
      n.el.classList.toggle("hidden", isHiddenInLiveMode(n));
    });
    vis.forEach(n => { n.h = n.el.offsetHeight; });

    (function width(n) {
      if (!n.expanded || !n.children.length) return (n.w = NODE_W);
      let s = 0;
      n.children.forEach((c, i) => { s += width(c) + (i ? H_GAP : 0); });
      return (n.w = Math.max(NODE_W, s));
    })(root);

    levelH = [];
    vis.forEach(n => { levelH[n.depth] = Math.max(levelH[n.depth] || 0, n.h); });
    levelY = [0];
    for (let d = 1; d < levelH.length; d++) levelY[d] = levelY[d - 1] + levelH[d - 1] + V_GAP;

    (function place(n, cx) {
      n.tx = cx;
      n.ty = levelY[n.depth];
      if (!n.expanded || !n.children.length) return;
      const total = n.children.reduce((s, c, i) => s + c.w + (i ? H_GAP : 0), 0);
      let x = cx - total / 2;
      n.children.forEach(c => { place(c, x + c.w / 2); x += c.w + H_GAP; });
    })(root, 0);
  }

  function updateCameraTarget() {
    cam.tx = focus.tx;
    let cy = focus.ty + focus.h / 2;
    if (focus.expanded && focus.children.length && levelY[focus.depth + 1] != null) {
      const childMid = levelY[focus.depth + 1] + levelH[focus.depth + 1] / 2;
      cy += (childMid - cy) * 0.42;
    }
    cam.ty = cy;
  }

  function fitAll() {
    const vis = visibleNodes();
    if (!vis.length) return;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const n of vis) {
      minX = Math.min(minX, n.tx - NODE_W / 2);
      maxX = Math.max(maxX, n.tx + NODE_W / 2);
      minY = Math.min(minY, n.ty);
      maxY = Math.max(maxY, n.ty + n.h);
    }
    const vw = stage.clientWidth - 48;
    const vh = stage.clientHeight - 130;
    const sx = vw / Math.max(1, maxX - minX);
    const sy = vh / Math.max(1, maxY - minY);
    cam.ts = Math.min(1.05, Math.max(0.32, Math.min(sx, sy)));
    cam.tx = (minX + maxX) / 2;
    cam.ty = (minY + maxY) / 2;
    kick();
  }

  // ---------- view state & quiz rendering ----------
  function isHiddenInLiveMode(n) {
    return appMode === "live" && !!n.parent && !n.parent.liveRevealed;
  }

  function actionLabel(n) {
    if (appMode === "live") {
      if (!n.children.length) return n.check ? "Test concept" : null;
      if (!n.expanded) return "Show branches";
      if (!n.liveRevealed) return "Reveal concepts";
      return "Go deeper";
    }
    if (n.children.length) {
      return n.expanded ? "Go to subtopics" : `Expand (${n.children.length})`;
    }
    return n.check ? "Verify concept" : null;
  }

  function updateClasses() {
    const key = isTouch ? "tap" : "↵";
    for (const n of visibleNodes()) {
      const focused = n === focus;
      n.el.classList.toggle("focused", focused);
      n.el.classList.toggle("asked", n.expanded);
      n.el.classList.toggle("hidden", isHiddenInLiveMode(n));
      n.el.classList.toggle("passed", n.status === "passed");
      n.el.classList.toggle("weak", n.status === "weak");
      n.el.classList.toggle("dim",
        !focused && !isOnFocusPath(n) && n.parent !== focus && n.parent !== focus.parent);
      if (n.path) n.path.classList.toggle("active", isOnFocusPath(n) || n.parent === focus);

      if (n.pillEl && n.check) {
        if (n.status === "passed") n.pillEl.textContent = "PASSED";
        else if (n.status === "weak") n.pillEl.textContent = "REVIEW";
        else n.pillEl.textContent = n.check.source || "GATE Q";
      }

      let hint = "";
      const label = actionLabel(n);
      if (appMode === "live" && n.expanded && !n.liveRevealed) {
        hint = (focused ? `<kbd>${key}</kbd> reveal answers` : "masked") +
          `<span class="count">${n.children.length} terms</span>`;
      } else if (n.children.length && !n.expanded) {
        hint = (focused ? `<kbd>${key}</kbd> expand` : `${n.children.length} subtopics`) +
          `<span class="count">+${n.children.length}</span>`;
      } else if (label && focused) {
        hint = `<kbd>${key}</kbd> ${label.toLowerCase()}`;
      } else if (!n.children.length && focused) {
        hint = n.check ? "verified GATE check ready" : "leaf concept";
      }
      n.hintEl.innerHTML = hint;
    }

    renderActiveCheck();
    renderCrumbs();
    renderPath();
    renderStats();
    renderControls();
  }

  function renderQuizInto(node, sourceEl, stemEl, optsEl, whyEl, statusEl) {
    const chk = node.check;
    sourceEl.textContent = chk.source || "VERIFIED GATE PYQ";
    if (statusEl) {
      statusEl.textContent = node.status === "passed" ? "· Passed" : node.status === "weak" ? "· Weak" : "";
    }
    stemEl.textContent = chk.q;
    optsEl.innerHTML = "";

    chk.options.forEach((optText, idx) => {
      const btn = document.createElement("button");
      btn.className = "opt-btn";
      if (node.selectedOption !== null) {
        if (idx === chk.answer) btn.classList.add("correct");
        else if (idx === node.selectedOption) btn.classList.add("wrong");
      }
      btn.innerHTML = `<span class="opt-key">[${idx + 1}]</span><span>${escapeHtml(optText)}</span>`;
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        recordCheckResult(node, idx);
      });
      optsEl.appendChild(btn);
    });

    if (node.selectedOption !== null) {
      const ok = node.selectedOption === chk.answer;
      whyEl.hidden = false;
      whyEl.innerHTML = `<strong>${ok ? "Correct." : "Not quite."}</strong> ${escapeHtml(chk.why)}${sourceLink(chk)}`;
    } else {
      whyEl.hidden = true;
      whyEl.textContent = "";
    }
  }

  function renderActiveCheck() {
    if (!focus.check) {
      deskQuiz.hidden = true;
      mobileQuiz.hidden = true;
      return;
    }
    renderQuizInto(focus, dqSource, dqStem, dqOptions, dqWhy, null);
    deskQuiz.hidden = false;

    const isWideDesktop = window.matchMedia("(min-width: 1024px) and (pointer: fine)").matches;
    if (!isWideDesktop && mobileQuizDismissedFor !== focus.slug) {
      renderQuizInto(focus, mqSource, mqStem, mqOptions, mqWhy, mqStatus);
      const open = mobileQuizOpenFor === focus.slug;
      mobileQuiz.classList.toggle("collapsed", !open);
      mqToggle.setAttribute("aria-expanded", String(open));
      mqToggle.textContent = open ? "Hide" : (focus.status === "untested" ? "Answer" : "Review");
      mobileQuiz.hidden = false;
    } else {
      mobileQuiz.hidden = true;
    }
  }

  function sourceLink(chk) {
    if (!Number.isInteger(chk.go)) return "";
    return `<a class="go-link" href="https://gateoverflow.in/${chk.go}" target="_blank" rel="noopener">Original on GATE Overflow #${chk.go}</a>`;
  }

  function escapeHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }

  function renderPath() {
    const chain = [];
    for (let p = focus; p; p = p.parent) chain.unshift(p);
    pathList.innerHTML = "";
    for (const n of chain) {
      const li = document.createElement("li");
      li.textContent = n.title;
      if (n === focus) li.classList.add("current");
      li.addEventListener("click", () => setFocus(n));
      pathList.appendChild(li);
    }
  }

  function renderStats() {
    const total = allTermNodes.length;
    const seen = allTermNodes.filter(n => n.seen).length;
    const checkTotal = allTermNodes.filter(n => n.check).length;
    const passed = allTermNodes.filter(n => n.check && n.status === "passed").length;
    const weak = allTermNodes.filter(n => n.check && n.status === "weak").length;
    const pool = getRollingRecallPool();

    document.getElementById("st-seen").textContent = `${seen}/${total}`;
    document.getElementById("st-passed").textContent = `${passed}/${checkTotal}`;
    document.getElementById("st-weak").textContent = String(weak);
    document.getElementById("st-pool").textContent = `${pool.length} Qs`;
    document.getElementById("st-bar").style.width = (100 * seen / Math.max(1, total)).toFixed(1) + "%";

    const dueCount = Math.min(DAILY_RECALL_LIMIT, pool.length);
    const topRecallBtn = document.getElementById("btn-recall-top");
    document.getElementById("recall-top-label").textContent = `Recall · ${dueCount} Qs`;
    topRecallBtn.classList.toggle("has-due", dueCount > 0);
    document.getElementById("recall-btn-text").textContent =
      dueCount > 0 ? `Start ${dueCount}-Question Pulse` : "Explore nodes to build pool";

    document.getElementById("status-progress").textContent =
      `seen ${seen}/${total} · passed ${passed}/${checkTotal} · 3d pool ${pool.length}`;
  }

  function renderCrumbs() {
    const chain = [];
    for (let p = focus; p; p = p.parent) chain.unshift(p);
    crumbs.innerHTML = "";
    chain.forEach((n, i) => {
      if (i) crumbs.appendChild(mk("span", "sep", "›"));
      const b = document.createElement("button");
      b.textContent = n.title;
      b.title = n.title;
      if (n === focus) b.className = "current";
      b.addEventListener("click", () => setFocus(n));
      crumbs.appendChild(b);
    });
    crumbs.scrollLeft = crumbs.scrollWidth;
  }

  function renderControls() {
    const label = actionLabel(focus);
    btnGo.textContent = label || "Leaf node";
    btnGo.disabled = !label;
    btnUp.disabled = !focus.parent;
    btnPrev.disabled = btnNext.disabled = !focus.parent;
  }

  function refresh() {
    layout();
    updateClasses();
    updateCameraTarget();
    kick();
  }

  // ---------- navigation actions ----------
  function setFocus(n) {
    if (!n) return;
    focus = n;
    markStudied(n);
    refresh();
  }

  function enter() {
    const n = focus;
    if (!n.children.length) {
      if (n.check) {
        mobileQuizDismissedFor = null;
        mobileQuizOpenFor = n.slug;
        renderActiveCheck();
      } else {
        bump(n);
      }
      return;
    }

    if (appMode === "live") {
      if (!n.expanded) {
        n.expanded = true;
        n.liveRevealed = false;
        refresh();
        return;
      }
      if (!n.liveRevealed) {
        n.liveRevealed = true;
        n.children.forEach((c, i) => {
          markStudied(c);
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

    // Explore mode: expand cleanly so student gets the full picture
    if (!n.expanded) {
      n.expanded = true;
      n.liveRevealed = true;
      n.children.forEach(c => markStudied(c));
      refresh();
    } else {
      setFocus(n.children[0]);
    }
  }

  function sibling(dir) {
    const p = focus.parent;
    if (!p) { bump(focus); return; }
    const i = focus.index + dir;
    if (i < 0 || i >= p.children.length) setFocus(p);
    else setFocus(p.children[i]);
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

  function setMode(nextMode) {
    appMode = nextMode;
    document.getElementById("mode-explore").classList.toggle("active", appMode === "explore");
    document.getElementById("mode-live").classList.toggle("active", appMode === "live");
    document.getElementById("btn-mode-top").textContent = appMode === "live" ? "1:1 Live" : "Explore";
    if (appMode === "explore") {
      allTermNodes.forEach(n => { if (n.expanded) n.liveRevealed = true; });
    }
    refresh();
  }

  // ---------- 3-Day Rolling Recall Modal ----------
  function openRecallModal() {
    const ranked = getRollingRecallPool();
    const queue = ranked.slice(0, DAILY_RECALL_LIMIT).map(item => ({
      node: item.node,
      hoursAgo: item.hoursSinceStudy,
      answered: null,
    }));
    activeRecallSession = { queue, idx: 0 };
    recallModal.hidden = false;
    renderRecallStep();
  }

  function fmtAgo(hours) {
    if (hours < 1 / 60) return "JUST NOW";
    if (hours < 1) return `${Math.round(hours * 60)}M AGO`;
    if (hours < 48) return `${Math.round(hours)}H AGO`;
    return `${Math.round(hours / 24)}D AGO`;
  }

  function closeRecallModal() {
    recallModal.hidden = true;
    activeRecallSession = null;
    stage.focus();
  }

  function renderRecallStep() {
    if (!activeRecallSession) return;
    const { queue, idx } = activeRecallSession;
    if (queue.length === 0) {
      rmBody.innerHTML = `
        <p class="quiz-stem">No studied concepts with checks in your 3-day window yet.</p>
        <p class="muted-copy">Expand 2–3 branches on the map first. Every concept you inspect enters your 72-hour rolling recall pool automatically.</p>
        <div class="modal-actions">
          <button class="btn-solid" id="rm-empty-ok">Explore Concept Map</button>
        </div>
      `;
      document.getElementById("rm-empty-ok").addEventListener("click", closeRecallModal);
      return;
    }

    if (idx >= queue.length) {
      const correctCount = queue.filter(q => q.answered === q.node.check.answer).length;
      rmBody.innerHTML = `
        <div class="recall-meta"><span>SESSION COMPLETE</span><span>${correctCount}/${queue.length} RETAINED</span></div>
        <p class="quiz-stem">3-Day Rolling Pulse finished. Weak items stay prioritized for tomorrow's 2-question check.</p>
        <div class="modal-actions">
          <button class="btn-solid" id="rm-done-btn">Back to Graph</button>
        </div>
      `;
      document.getElementById("rm-done-btn").addEventListener("click", closeRecallModal);
      return;
    }

    const item = queue[idx];
    const n = item.node;
    const chk = n.check;
    rmBody.innerHTML = `
      <div class="recall-meta">
        <span>QUESTION ${idx + 1} OF ${queue.length} · STUDIED ${fmtAgo(item.hoursAgo)}</span>
        <span class="mono-badge">${escapeHtml(chk.source || "GATE PYQ")}</span>
      </div>
      <div class="label" style="margin-bottom:4px">${escapeHtml(n.title)}</div>
      <p class="quiz-stem">${escapeHtml(chk.q)}</p>
      <div id="rm-opts" class="quiz-options"></div>
      <div id="rm-why" class="quiz-why" hidden></div>
      <div class="modal-actions">
        <button class="btn-ghost" id="rm-jump">Locate on map</button>
        <button class="btn-solid" id="rm-next" hidden>${idx + 1 < queue.length ? "Next Question" : "Finish Pulse"}</button>
      </div>
    `;

    const optsBox = document.getElementById("rm-opts");
    const whyBox = document.getElementById("rm-why");
    const nextBtn = document.getElementById("rm-next");

    chk.options.forEach((optText, optIdx) => {
      const b = document.createElement("button");
      b.className = "opt-btn";
      b.innerHTML = `<span class="opt-key">[${optIdx + 1}]</span><span>${escapeHtml(optText)}</span>`;
      b.addEventListener("click", () => {
        if (item.answered !== null) return;
        item.answered = optIdx;
        recordCheckResult(n, optIdx);
        Array.from(optsBox.children).forEach((child, cIdx) => {
          if (cIdx === chk.answer) child.classList.add("correct");
          else if (cIdx === optIdx) child.classList.add("wrong");
        });
        const ok = optIdx === chk.answer;
        whyBox.hidden = false;
        whyBox.innerHTML = `<strong>${ok ? "Retained." : "Added to priority review."}</strong> ${escapeHtml(chk.why)}${sourceLink(chk)}`;
        nextBtn.hidden = false;
      });
      optsBox.appendChild(b);
    });

    document.getElementById("rm-jump").addEventListener("click", () => {
      for (let p = n.parent; p; p = p.parent) { p.expanded = true; p.liveRevealed = true; }
      closeRecallModal();
      setFocus(n);
    });
    nextBtn.addEventListener("click", () => {
      activeRecallSession.idx += 1;
      renderRecallStep();
    });
  }

  // ---------- event listeners ----------
  document.getElementById("mode-explore").addEventListener("click", () => setMode("explore"));
  document.getElementById("mode-live").addEventListener("click", () => setMode("live"));
  document.getElementById("btn-mode-top").addEventListener("click", () =>
    setMode(appMode === "explore" ? "live" : "explore")
  );
  document.getElementById("btn-fit-desk").addEventListener("click", fitAll);
  document.getElementById("btn-fit-top").addEventListener("click", fitAll);
  document.getElementById("btn-start-recall").addEventListener("click", openRecallModal);
  document.getElementById("btn-recall-top").addEventListener("click", openRecallModal);
  document.getElementById("rm-close").addEventListener("click", closeRecallModal);
  mqToggle.addEventListener("click", () => {
    mobileQuizOpenFor = mobileQuizOpenFor === focus.slug ? null : focus.slug;
    renderActiveCheck();
  });
  mobileQuiz.querySelector(".quiz-head").addEventListener("click", e => {
    if (e.target.closest("button")) return;
    mqToggle.click();
  });
  document.getElementById("mq-close").addEventListener("click", () => {
    mobileQuizDismissedFor = focus.slug;
    mobileQuiz.hidden = true;
  });

  window.addEventListener("keydown", e => {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (!recallModal.hidden) {
      if (e.key === "Escape") { closeRecallModal(); e.preventDefault(); }
      if (["1", "2", "3", "4"].includes(e.key)) {
        const idx = Number(e.key) - 1;
        const btn = document.querySelectorAll("#rm-opts .opt-btn")[idx];
        if (btn) { btn.click(); e.preventDefault(); }
      }
      if (e.key === "Enter") {
        const nextBtn = document.getElementById("rm-next");
        if (nextBtn && !nextBtn.hidden) { nextBtn.click(); e.preventDefault(); }
      }
      return;
    }

    if (["1", "2", "3", "4"].includes(e.key) && focus.check) {
      const idx = Number(e.key) - 1;
      if (idx < focus.check.options.length) {
        recordCheckResult(focus, idx);
        e.preventDefault();
        return;
      }
    }

    if (e.target.tagName === "BUTTON" && (e.key === "Enter" || e.key === " ")) return;
    switch (e.key) {
      case "Enter": case " ": case "ArrowDown": enter(); break;
      case "ArrowRight": sibling(+1); break;
      case "ArrowLeft": sibling(-1); break;
      case "ArrowUp": up(); break;
      case "Home": setFocus(root); break;
      case "f": case "F": fitAll(); break;
      case "r": case "R": openRecallModal(); break;
      default: return;
    }
    e.preventDefault();
  });

  btnPrev.addEventListener("click", () => sibling(-1));
  btnNext.addEventListener("click", () => sibling(+1));
  btnUp.addEventListener("click", up);
  btnGo.addEventListener("click", enter);

  // Touch swipe & pinch
  let touchStart = null, pinch = null;
  stage.addEventListener("touchstart", e => {
    if (e.touches.length === 2) {
      pinch = { d: touchDist(e.touches), s: cam.ts };
      touchStart = null;
    } else if (e.touches.length === 1 && !pinch) {
      touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: performance.now() };
    }
  }, { passive: true });

  stage.addEventListener("touchmove", e => {
    if (pinch && e.touches.length === 2) {
      e.preventDefault();
      cam.ts = clampZoom(pinch.s * touchDist(e.touches) / pinch.d);
      kick();
    }
  }, { passive: false });

  stage.addEventListener("touchend", e => {
    if (pinch) { if (e.touches.length === 0) pinch = null; return; }
    if (!touchStart) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStart.x, dy = t.clientY - touchStart.y;
    const fast = performance.now() - touchStart.t < 600;
    touchStart = null;
    if (!fast || Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN) return;
    if (Math.abs(dx) > Math.abs(dy)) sibling(dx < 0 ? +1 : -1);
    else if (dy < 0) enter();
    else up();
  });

  function touchDist(ts) {
    return Math.hypot(ts[0].clientX - ts[1].clientX, ts[0].clientY - ts[1].clientY);
  }
  function clampZoom(s) { return Math.min(1.6, Math.max(0.32, s)); }

  stage.addEventListener("wheel", e => {
    e.preventDefault();
    cam.ts = clampZoom(cam.ts * Math.exp(-e.deltaY * 0.0012));
    kick();
  }, { passive: false });

  let resizeTimer = 0;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { applySizing(); refresh(); }, 80);
  });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(refresh);

  // ---------- F: keep swipes inside the quiz sheet from steering the graph ----------
  ["touchstart", "touchmove", "touchend"].forEach(type =>
    mobileQuiz.addEventListener(type, e => e.stopPropagation(), { passive: true }));

  // ---------- spring animation loop ----------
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
  function ease(cur, target, dt, rate) {
    return cur + (target - cur) * (1 - Math.exp(-dt * rate));
  }

  function tick(now) {
    let frame = Math.min(0.05, (now - last) / 1000);
    const dtFrame = Math.max(frame, 1 / 240);
    last = now;
    const vis = visibleNodes();
    let moving = false;

    while (frame > 0) {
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

    const vw = stage.clientWidth, vh = stage.clientHeight;
    const biasY = vw < 640 ? 0.34 : 0.44;
    world.style.transform =
      `translate(${vw / 2 - cam.x * cam.s}px, ${vh * biasY - cam.y * cam.s}px) scale(${cam.s})`;

    for (const n of vis) {
      const sc = 0.84 + 0.16 * n.a + 0.03 * n.f;
      n.el.style.transform = `translate(${n.x - NODE_W / 2}px, ${n.y}px) scale(${sc})`;
      n.el.style.opacity = n.a;
      n.el.style.zIndex = n === focus ? 2 : 1;
      if (n.path) {
        const p = n.parent;
        const x1 = p.x, y1 = p.y + p.h * (0.84 + 0.16 * p.a + 0.03 * p.f);
        const x2 = n.x, y2 = n.y;
        const my = (y1 + y2) / 2;
        n.path.setAttribute("d", `M${x1},${y1} C${x1},${my} ${x2},${my} ${x2},${y2}`);
        n.path.style.opacity = n.a;
      }
    }

    if (moving) requestAnimationFrame(tick);
    else running = false;
  }

  // ---------- boot ----------
  applySizing();
  markStudied(root);
  if (appMode === "explore") {
    root.expanded = true;
    root.liveRevealed = true;
    root.children.forEach(c => markStudied(c));
  }
  setMode(appMode); // sync switcher UI with ?mode=
  layout();
  updateClasses();
  updateCameraTarget();
  cam.x = cam.tx; cam.y = cam.ty;
  root.x = root.tx; root.y = root.ty;
  kick();
  stage.focus();
  hideState();
})();
