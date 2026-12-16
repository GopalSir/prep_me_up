// GATE Island: every concept of the GATE CSE syllabus is a hex tile. Answer a tile's
// Concept Check, Trap Check or past-year question to light it up. Progress lives in
// localStorage; nothing is sent anywhere. Zero dependencies apart from vendor/qrcode.js.
"use strict";

(() => {
  // ---------------------------------------------------------------- crash banner
  const crash = document.getElementById("crash");
  function showCrash(msg) {
    crash.hidden = false;
    crash.querySelector("span").textContent = String(msg || "");
  }
  window.addEventListener("error", e => showCrash(e.message));
  window.addEventListener("unhandledrejection", e => showCrash(e.reason && e.reason.message));
  if (!window.SUBJECT || !window.SUBJECT.root) { showCrash("data.js is missing or broken."); return; }

  // ---------------------------------------------------------------- helpers
  const $ = id => document.getElementById(id);
  function mk(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text != null) el.textContent = text;
    return el;
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  function dayKey(t = Date.now()) {
    const d = new Date(t);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  function hash(s) { // FNV-1a, 32 bit, base 36: short stable ids for challenge links
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return (h >>> 0).toString(36);
  }
  function rng(seed) { // small deterministic PRNG for tile textures
    let s = seed >>> 0 || 1;
    return () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) ^ Math.imul(s ^ (s >>> 13), 3266489917)) >>> 0) / 4294967296;
  }
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }
  let toastTimer = 0;
  function toast(msg, ms = 2200) {
    if ($("panel").classList.contains("exam")) return;
    const t = $("toast");
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, ms);
  }

  // ---------------------------------------------------------------- data
  const TIERS = ["concept", "trap", "pyq"];
  const TIER_NAME = { concept: "Concept Check", trap: "Trap Check", pyq: "Past-year" };
  const TIER_KEY = { concept: "c", trap: "t", pyq: "p" };
  const SUBJECT_HUES = ["#6f9a4b", "#b39a4a", "#5d8c6c", "#8aa63f", "#a07a4f", "#7f925a", "#4f8a7f", "#9a8f5f", "#a68f62"];

  const nodes = [];          // every non-hub node, DFS order
  const byId = new Map();
  const subjects = [];       // depth-1 nodes
  const questions = [];      // { id, hid, node, tier, d }
  const byHid = new Map();

  (function index(root) {
    function walk(d, parent, depth, subj) {
      const n = { id: d.id, term: d.term, d, parent, depth, kids: [], subj, qs: [] };
      if (depth === 1) { subj = subjects.length; n.subj = subj; subjects.push(n); }
      if (depth > 0) { nodes.push(n); byId.set(n.id, n); }
      for (const tier of ["concept", "trap"]) {
        const c = d.checks && d.checks[tier];
        if (c) addQ(n, tier, `${n.id}:${tier}`, c);
      }
      if (d.questions) for (const lvl of ["easy", "medium", "hard"]) {
        if (d.questions[lvl]) addQ(n, "pyq", `${n.id}:pyq:${lvl}`, d.questions[lvl]);
      }
      for (const k of d.a || []) n.kids.push(walk(k, depth > 0 ? n : null, depth + 1, subj));
      return n;
    }
    function addQ(n, tier, id, d) {
      const q = { id, hid: hash(id), node: n, tier, d };
      if (byHid.has(q.hid)) console.warn("question id collision", id, byHid.get(q.hid).id);
      byHid.set(q.hid, q);
      questions.push(q); n.qs.push(q);
    }
    walk(root, null, 0, -1);
  })(window.SUBJECT.root);

  function pathOf(n) { const p = []; for (let x = n; x; x = x.parent) p.unshift(x); return p; }
  function crumb(n, sep = " › ") { return pathOf(n).map(x => x.term).join(sep); }
  const hasTier = (n, tier) => n.qs.some(q => q.tier === tier);

  // ---------------------------------------------------------------- progress
  const KEY = "gate_island_v1";
  let S;
  try { S = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { S = {}; }
  S.n = S.n || {}; S.q = S.q || {}; S.log = S.log || []; S.days = S.days || {};
  S.solve = S.solve || null; S.flags = S.flags || {};
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private mode: keep in memory */ } }

  function level(n) {
    const s = S.n[n.id];
    if (!s) return 0;
    return s.p ? 3 : s.t ? 2 : s.c ? 1 : 0;
  }
  function tierDone(n, tier) { const s = S.n[n.id]; return !!(s && s[TIER_KEY[tier]]); }

  function record(q, ok) {
    const n = q.node;
    const before = level(n);
    const s = S.n[n.id] || (S.n[n.id] = { r: 0, w: 0 });
    if (ok) { s[TIER_KEY[q.tier]] = 1; s.r++; S.q[q.hid] = 1; } else { s.w++; }
    s.at = Date.now();
    S.log.push({ h: q.hid, n: n.id, ok: ok ? 1 : 0, t: s.at });
    if (S.log.length > 1500) S.log.splice(0, S.log.length - 1500);
    if (ok) { const k = dayKey(); S.days[k] = (S.days[k] || 0) + 1; }
    save();
    const after = level(n);
    if (after > before) { pulse(n); if (before === 0) toast(`Lit up: ${n.term}`); }
    updateStats();
    draw();
  }

  function streak() {
    let d = new Date(); let count = 0;
    if (!S.days[dayKey(d)]) d.setDate(d.getDate() - 1);
    while (S.days[dayKey(d)]) { count++; d.setDate(d.getDate() - 1); }
    return count;
  }
  function litCount(list = nodes) { return list.reduce((a, n) => a + (level(n) > 0 ? 1 : 0), 0); }
  const subjNodes = subjects.map(() => []);
  for (const n of nodes) subjNodes[n.subj].push(n);
  function subjPct(i) { return Math.round(100 * litCount(subjNodes[i]) / subjNodes[i].length); }

  function updateStats() {
    $("stat-lit").textContent = `${litCount()} of ${nodes.length} lit`;
    const st = streak();
    const el = $("stat-streak");
    el.textContent = st === 1 ? "1-day streak" : `${st}-day streak`;
    el.classList.toggle("hot", st > 0);
    document.querySelector('#tabs .dot').hidden = !recallAvailable();
  }

  // ---------------------------------------------------------------- layout
  // Flat-top hexes, radius 1 world unit. Every chapter is its own island: the chapter tile in the
  // middle, its topics and concepts spiralling out in depth-first order so neighbours stay close.
  // Chapters sit in a ring around their subject's landmark tile; subjects form a 3-column grid.
  const SQ3 = Math.sqrt(3);
  const TILT = 0.62;
  const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  function spiral(k) {
    const out = [[0, 0]];
    for (let ring = 1; out.length < k; ring++) {
      let q = -ring, r = ring; // start at direction 4 times ring
      for (let side = 0; side < 6 && out.length < k; side++) {
        for (let step = 0; step < ring && out.length < k; step++) {
          out.push([q, r]);
          q += DIRS[side][0]; r += DIRS[side][1];
        }
      }
    }
    return out;
  }
  const ringsFor = k => { let r = 0; while (1 + 3 * r * (r + 1) < k) r++; return r; };
  const tiles = [];      // { n, x, y, rad, h0, seed }
  const bridges = [];    // { x1, y1, x2, y2 }
  const clusters = [];   // { n, x, y, ext }
  const subjMeta = [];   // { x, y, ext }
  (function layout() {
    const ext = [];
    const plans = subjects.map(s => {
      const chs = s.kids.map(ch => {
        const list = [];
        (function dfs(n) { list.push(n); n.kids.forEach(dfs); })(ch);
        return { ch, list, rc: ringsFor(list.length) };
      });
      const m = chs.length;
      let D = 0;
      for (const c of chs) D = Math.max(D, (c.rc + 1) * SQ3 + 2.4);
      if (m > 1) {
        const chord = 2 * Math.sin(Math.PI / m);
        for (let i = 0; i < m; i++) {
          const a = chs[i], b = chs[(i + 1) % m];
          D = Math.max(D, ((a.rc + b.rc + 1) * SQ3 + 2.2) / chord);
        }
      }
      const e = D + (Math.max(...chs.map(c => c.rc)) + 1) * SQ3;
      ext.push(e);
      return { s, chs, D, e };
    });
    const cell = 2 * Math.max(...ext) + 3;
    const cols = innerWidth < innerHeight ? 2 : 3; // portrait phones get a taller grid that fills the screen
    plans.forEach((p, i) => {
      const cx = (i % cols) * cell + (cols === 2 && i === plans.length - 1 && plans.length % 2 ? cell / 2 : 0);
      const cy = Math.floor(i / cols) * cell * (cols === 2 ? 1.05 : 0.86);
      subjMeta.push({ x: cx, y: cy, ext: p.e });
      tiles.push({ n: p.s, si: i, x: cx, y: cy, rad: 1.3, h0: 0.8 });
      const m = p.chs.length;
      p.chs.forEach((c, j) => {
        const ang = -Math.PI / 2 + (2 * Math.PI * j) / m;
        const ox = cx + p.D * Math.cos(ang), oy = cy + p.D * Math.sin(ang);
        clusters.push({ n: c.ch, x: ox, y: oy, ext: (c.rc + 1) * SQ3 });
        bridges.push({ x1: cx, y1: cy, x2: ox, y2: oy });
        const cells = spiral(c.list.length);
        c.list.forEach((n, k) => {
          const [q, r] = cells[k];
          tiles.push({ n, x: ox + 1.5 * q * 1.04, y: oy + SQ3 * (r + q / 2) * 1.04, rad: 0.94, h0: n === c.ch ? 0.5 : 0.3, si: i });
        });
      });
    });
    for (const t of tiles) { t.seed = parseInt(hash(t.n.id), 36); t.n.tile = t; t.pulse = 0; }
    tiles.sort((a, b) => a.y - b.y || a.x - b.x); // painter's order: back rows first
  })();
  const world = (() => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const t of tiles) { x0 = Math.min(x0, t.x - 1.5); x1 = Math.max(x1, t.x + 1.5); y0 = Math.min(y0, t.y - 1.5); y1 = Math.max(y1, t.y + 1.5); }
    return { x0, y0, x1, y1 };
  })();

  // ---------------------------------------------------------------- canvas, camera
  const canvas = $("map");
  const ctx = canvas.getContext("2d");
  let W = 0, H = 0, DPR = 1;
  const cam = { x: 0, y: 0, z: 10 };
  let zMin = 2, zMax = 110;
  let fly = null;            // { from, to, t0, dur }
  let selected = null;
  let dirty = true;

  function viewTop() { return parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--top-h")) || 48; }
  function viewBottom() {
    const sheet = $("sheet");
    const tabs = $("tabs").getBoundingClientRect().top;
    if (!sheet.hidden && innerWidth < 900) return Math.min(tabs, sheet.getBoundingClientRect().top);
    return tabs;
  }
  function viewCenterY() { return (viewTop() + viewBottom()) / 2; }
  function proj(wx, wy, h) {
    return [(wx - cam.x) * cam.z + W / 2, ((wy - cam.y) * TILT - h) * cam.z + viewCenterYCache];
  }
  let viewCenterYCache = 0;
  function unproj(sx, sy) { return [(sx - W / 2) / cam.z + cam.x, (sy - viewCenterYCache) / (cam.z * TILT) + cam.y]; }

  function fitAll() {
    const ww = world.x1 - world.x0, wh = (world.y1 - world.y0) * TILT;
    const avail = (viewBottom() - viewTop()) - 40;
    const z = Math.min((W - 24) / ww, avail / wh);
    return { x: (world.x0 + world.x1) / 2, y: (world.y0 + world.y1) / 2, z };
  }
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2.5);
    W = innerWidth; H = innerHeight;
    canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
    viewCenterYCache = viewCenterY();
    const f = fitAll();
    zMin = f.z * 0.85;
    cam.z = clamp(cam.z, zMin, zMax);
    draw();
  }
  function flyTo(x, y, z, dur = 450) {
    z = clamp(z, zMin, zMax);
    if (reduceMotion.matches) { cam.x = x; cam.y = y; cam.z = z; fly = null; draw(); return; }
    fly = { from: { ...cam }, to: { x, y, z }, t0: performance.now(), dur };
    draw();
  }
  function flyToTile(t, z) { flyTo(t.x, t.y, z == null ? Math.max(cam.z, 38) : z); }

  // ---------------------------------------------------------------- drawing
  function hexToRgb(h) { const v = parseInt(h.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; }
  const SLATE = [38, 44, 53];
  const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
  const shade = (c, k) => c.map(v => Math.round(v * k));
  const rgb = c => `rgb(${c[0]},${c[1]},${c[2]})`;
  const HUES = SUBJECT_HUES.map(hexToRgb);
  function topColor(t) {
    const lv = level(t.n);
    const hue = HUES[t.n.subj % HUES.length];
    const k = [0.3, 0.6, 0.9, 0.95][lv];
    return mix(SLATE, hue, k);
  }
  const CORNER = [0, 1, 2, 3, 4, 5].map(i => [Math.cos(i * Math.PI / 3), Math.sin(i * Math.PI / 3)]);

  function pulse(n) { if (n.tile) { n.tile.pulse = performance.now(); draw(); } }
  function draw() { dirty = true; }

  function frame(now) {
    requestAnimationFrame(frame);
    if (fly) {
      const k = clamp((now - fly.t0) / fly.dur, 0, 1);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      cam.x = fly.from.x + (fly.to.x - fly.from.x) * e;
      cam.y = fly.from.y + (fly.to.y - fly.from.y) * e;
      cam.z = fly.from.z * Math.pow(fly.to.z / fly.from.z, e);
      if (k >= 1) fly = null;
      dirty = true;
    }
    let pulsing = false;
    for (const t of tiles) if (t.pulse && now - t.pulse < 1100) { pulsing = true; break; }
    if (!dirty && !pulsing) return;
    dirty = false;
    render(now);
  }

  function render(now) {
    viewCenterYCache = viewCenterY();
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.fillStyle = "#0e1116";
    ctx.fillRect(0, 0, W, H);
    const z = cam.z;
    const rs = 0.94 * z; // on-screen tile radius

    // water shimmer: a faint grid of short strokes, fixed to the world
    if (z > 6) {
      ctx.strokeStyle = "rgba(120,150,180,0.05)";
      ctx.lineWidth = 1;
      const step = 6;
      const [ax, ay] = unproj(0, 0), [bx, by] = unproj(W, H);
      ctx.beginPath();
      for (let gx = Math.floor(ax / step) * step; gx < bx; gx += step) {
        for (let gy = Math.floor(ay / step) * step; gy < by; gy += step) {
          const o = ((gx * 7 + gy * 13) % 5) - 2.5;
          const [sx, sy] = proj(gx + o * 0.4, gy, 0);
          ctx.moveTo(sx, sy); ctx.lineTo(sx + z * 0.8, sy);
        }
      }
      ctx.stroke();
    }

    // bridges from each subject landmark to its chapter islands
    ctx.strokeStyle = "rgba(214,200,160,0.30)";
    ctx.lineWidth = Math.max(1, z * 0.08);
    ctx.lineCap = "round";
    for (const b of bridges) {
      const [x1, y1] = proj(b.x1, b.y1, 0), [x2, y2] = proj(b.x2, b.y2, 0);
      const mx = (x1 + x2) / 2 + (y2 - y1) * 0.12, my = (y1 + y2) / 2 - (x2 - x1) * 0.12;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(mx, my, x2, y2); ctx.stroke();
    }

    const labelled = rs >= 30;
    const labelQ = [];
    for (const t of tiles) {
      const r = t.rad * z;
      const lv = level(t.n);
      let h = t.h0 + (lv === 3 ? 0.18 : 0) + (t === selected ? 0.12 : 0);
      const pz = t.pulse ? clamp(1 - (now - t.pulse) / 1100, 0, 1) : 0;
      h += pz * 0.25;
      const [cx, cy] = proj(t.x, t.y, 0);
      if (cx < -r * 2 || cx > W + r * 2 || cy < -r * 2 - h * z || cy > H + r * 2) continue;
      const top = CORNER.map(([ux, uy]) => [cx + ux * r, cy + (uy * t.rad * TILT - h) * z]);
      const bot = CORNER.map(([ux, uy]) => [cx + ux * r, cy + (uy * t.rad * TILT + 0.12) * z]);
      const col = topColor(t);

      // shadow on the water
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.beginPath();
      bot.forEach(([x, y], i) => { const X = x + r * 0.08, Y = y + r * 0.1; i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); });
      ctx.fill();

      // cliff walls: the three edges facing the viewer
      if (z > 2.5) {
        const wallK = [0.62, 0.5, 0.4];
        for (let e = 0; e < 3; e++) {
          ctx.fillStyle = rgb(shade(col, wallK[e] * (lv ? 1 : 0.85)));
          ctx.beginPath();
          ctx.moveTo(top[e][0], top[e][1]); ctx.lineTo(top[e + 1][0], top[e + 1][1]);
          ctx.lineTo(bot[e + 1][0], bot[e + 1][1]); ctx.lineTo(bot[e][0], bot[e][1]);
          ctx.closePath(); ctx.fill();
        }
      }

      // top face
      ctx.beginPath();
      top.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.closePath();
      ctx.fillStyle = rgb(col);
      ctx.fill();

      // texture: trees on lit land, pebbles on dark land
      if (rs > 9) {
        const rand = rng(t.seed);
        const count = Math.min(14, Math.floor(rs / 4));
        const dark = rgb(shade(col, lv ? 0.72 : 0.8));
        const light = rgb(mix(col, [255, 255, 255], 0.12));
        for (let i = 0; i < count; i++) {
          const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * 0.78;
          const px = cx + Math.cos(a) * d * r, py = cy + (Math.sin(a) * d * t.rad * TILT - h) * z;
          if (labelled && Math.abs(py - (cy - h * z)) < r * 0.32) continue; // keep the label clear
          const s = (0.05 + rand() * 0.06) * r;
          ctx.fillStyle = rand() < 0.3 ? light : dark;
          ctx.beginPath(); ctx.ellipse(px, py, s, s * 0.8, 0, 0, Math.PI * 2); ctx.fill();
        }
      }

      // rim: past-year cleared glows orange; selection is a bright outline
      if (lv === 3 || pz > 0 || t === selected) {
        ctx.save();
        ctx.beginPath();
        top.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
        ctx.closePath();
        if (lv === 3) {
          ctx.shadowColor = "rgba(255,107,61,0.9)"; ctx.shadowBlur = Math.min(18, r * 0.5);
          ctx.strokeStyle = "#ff6b3d"; ctx.lineWidth = Math.max(1.5, r * 0.07); ctx.stroke();
        }
        if (pz > 0) {
          ctx.shadowBlur = 0;
          ctx.strokeStyle = `rgba(255,255,255,${0.9 * pz})`; ctx.lineWidth = Math.max(2, r * 0.12 * pz); ctx.stroke();
        }
        if (t === selected) {
          ctx.shadowBlur = 0;
          ctx.strokeStyle = "rgba(255,255,255,0.95)"; ctx.lineWidth = Math.max(2, r * 0.06); ctx.stroke();
        }
        ctx.restore();
      }

      if (labelled) labelQ.push([t, cx, cy - h * z, r, col]);
    }
    for (const a of labelQ) tileLabel(...a);
    labelQ.length = 0;

    // chapter and subject labels when tiles are too small to carry their own
    if (!labelled) {
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      if (rs >= 5) {
        const fs = clamp(rs * 0.75, 10, 14);
        ctx.font = `600 ${fs}px ${getFont()}`;
        for (const c of clusters) {
          const [x, y] = proj(c.x, c.y, 0);
          const yy = y - (c.ext * TILT + 0.6) * cam.z;
          pill(`${c.n.term}`, x, yy, fs);
        }
      }
      const fs = clamp(rs * 2.2, 12, 22);
      ctx.font = `700 ${fs}px ${getFont()}`;
      subjects.forEach((s, i) => {
        const t = s.tile;
        const [x, y] = proj(t.x, t.y, t.h0);
        const label = `${s.term}  ${subjPct(i)}%`;
        let f = rs < 5 ? fs : Math.max(12, fs * 0.8);
        const maxW = Math.max(80, subjMeta[i].ext * 1.9 * cam.z);
        ctx.font = `700 ${f}px ${getFont()}`;
        while (f > 9 && ctx.measureText(label).width > maxW) { f -= 0.5; ctx.font = `700 ${f}px ${getFont()}`; }
        pill(label, x, rs < 5 ? y - f * 1.1 : y - rs * 1.4 - f, f, true);
      });
    }
  }
  let fontCache = "";
  // The map is drawn exactly as before the OMR restyle: it keeps its own font stack.
  function getFont() { return fontCache || (fontCache = '"Geist", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'); }
  function pill(text, x, y, fs, strong) {
    const w = ctx.measureText(text).width + fs * 0.9, h = fs * 1.6;
    ctx.fillStyle = strong ? "rgba(14,17,22,0.85)" : "rgba(14,17,22,0.7)";
    roundRect(x - w / 2, y - h / 2, w, h, 4); ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.12)"; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = strong ? "rgba(255,255,255,0.95)" : "rgba(255,255,255,0.8)";
    ctx.fillText(text, x, y + 0.5);
  }
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function tileLabel(t, cx, cy, r, col) {
    const maxW = r * 1.55;
    let fs = clamp(r * 0.24, 9, 15);
    const words = t.n.term.split(/\s+/);
    let lines;
    for (; fs >= 8; fs -= 0.5) {
      ctx.font = `600 ${fs}px ${getFont()}`;
      lines = [];
      let cur = "";
      for (const w of words) {
        const next = cur ? cur + " " + w : w;
        if (ctx.measureText(next).width <= maxW) cur = next;
        else { if (cur) lines.push(cur); cur = w; }
      }
      if (cur) lines.push(cur);
      if (lines.length <= 3 && lines.every(l => ctx.measureText(l).width <= maxW)) break;
    }
    if (lines.length > 3) { lines = lines.slice(0, 3); lines[2] += "…"; }
    const lum = 0.299 * col[0] + 0.587 * col[1] + 0.114 * col[2];
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const lh = fs * 1.15, y0 = cy - (lines.length - 1) * lh / 2;
    lines.forEach((l, i) => {
      ctx.fillStyle = lum > 120 ? "rgba(20,22,18,0.6)" : "rgba(0,0,0,0.55)";
      ctx.fillText(l, cx + 0.5, y0 + i * lh + 1);
      ctx.fillStyle = lum > 120 ? "#fbfaf4" : "rgba(255,255,255,0.88)";
      ctx.fillText(l, cx, y0 + i * lh);
    });
  }

  function hitTile(sx, sy) {
    const z = cam.z;
    for (let i = tiles.length - 1; i >= 0; i--) {
      const t = tiles[i];
      const lv = level(t.n);
      const h = t.h0 + (lv === 3 ? 0.18 : 0) + (t === selected ? 0.12 : 0);
      const [cx, cy] = proj(t.x, t.y, 0);
      const dx = (sx - cx) / (t.rad * z), dy = ((sy - cy) / z + h) / (t.rad * TILT);
      // inside a flat-top unit hexagon (top face), or on its visible cliff
      const inHex = (x, y) => Math.abs(y) <= SQ3 / 2 && Math.abs(x) * SQ3 / 2 + Math.abs(y) / 2 <= SQ3 / 2;
      if (inHex(dx, dy)) return t;
      if (dy > 0 && dy * t.rad * TILT <= h + 0.12 + SQ3 / 2 * t.rad * TILT && Math.abs(dx) <= 1 && inHex(dx, Math.min(dy - (h + 0.12) / (t.rad * TILT), SQ3 / 2))) {
        if (inHex(dx, clamp(dy - (h / (t.rad * TILT)), -SQ3 / 2, SQ3 / 2))) return t;
      }
    }
    return null;
  }

  // ---------------------------------------------------------------- input
  const pointers = new Map();
  let gesture = null;
  canvas.addEventListener("pointerdown", e => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    fly = null;
    if (pointers.size === 1) {
      gesture = { kind: "pan", x0: e.clientX, y0: e.clientY, cam0: { ...cam }, t0: performance.now(), moved: false };
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      gesture = { kind: "pinch", d0: Math.hypot(a.x - b.x, a.y - b.y), z0: cam.z, w: unproj(mx, my), moved: true };
    }
  });
  canvas.addEventListener("pointermove", e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (!gesture) return;
    if (gesture.kind === "pan" && pointers.size === 1) {
      const dx = e.clientX - gesture.x0, dy = e.clientY - gesture.y0;
      if (!gesture.moved && Math.hypot(dx, dy) > 6) { gesture.moved = true; canvas.classList.add("dragging"); }
      if (gesture.moved) {
        cam.x = gesture.cam0.x - dx / cam.z;
        cam.y = gesture.cam0.y - dy / (cam.z * TILT);
        clampCam(); draw();
      }
    } else if (gesture.kind === "pinch" && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      cam.z = clamp(gesture.z0 * d / gesture.d0, zMin, zMax);
      cam.x = gesture.w[0] - (mx - W / 2) / cam.z;
      cam.y = gesture.w[1] - (my - viewCenterYCache) / (cam.z * TILT);
      clampCam(); draw();
    }
  });
  function endPointer(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    canvas.classList.remove("dragging");
    if (gesture && gesture.kind === "pan" && !gesture.moved && e.type === "pointerup" && performance.now() - gesture.t0 < 600) {
      tap(e.clientX, e.clientY);
    }
    if (pointers.size === 1) {
      const [p] = [...pointers.values()];
      gesture = { kind: "pan", x0: p.x, y0: p.y, cam0: { ...cam }, t0: 0, moved: true };
    } else if (pointers.size === 0) gesture = null;
  }
  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);
  canvas.addEventListener("wheel", e => {
    e.preventDefault();
    fly = null;
    const k = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0016));
    zoomAt(e.clientX, e.clientY, cam.z * k);
  }, { passive: false });
  function zoomAt(sx, sy, z) {
    const [wx, wy] = unproj(sx, sy);
    cam.z = clamp(z, zMin, zMax);
    cam.x = wx - (sx - W / 2) / cam.z;
    cam.y = wy - (sy - viewCenterYCache) / (cam.z * TILT);
    clampCam(); draw();
  }
  function clampCam() {
    cam.x = clamp(cam.x, world.x0, world.x1);
    cam.y = clamp(cam.y, world.y0, world.y1);
  }
  window.addEventListener("keydown", e => {
    if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
    const step = 80 / cam.z;
    if (e.key === "Escape") { if (!$("panel").hidden) setTab("island"); else closeSheet(); }
    else if (!$("panel").hidden) return;
    else if (e.key === "ArrowLeft") { cam.x -= step; draw(); }
    else if (e.key === "ArrowRight") { cam.x += step; draw(); }
    else if (e.key === "ArrowUp") { cam.y -= step / TILT; draw(); }
    else if (e.key === "ArrowDown") { cam.y += step / TILT; draw(); }
    else if (e.key === "+" || e.key === "=") zoomAt(W / 2, viewCenterYCache, cam.z * 1.25);
    else if (e.key === "-") zoomAt(W / 2, viewCenterYCache, cam.z / 1.25);
    else return;
    e.preventDefault();
  });
  $("recenter").addEventListener("click", () => { closeSheet(); const f = fitAll(); flyTo(f.x, f.y, f.z); });

  function tap(sx, sy) {
    const t = hitTile(sx, sy);
    if (!t) { closeSheet(); return; }
    const rs = 0.94 * cam.z;
    if (rs < 12) { // zoomed far out: first bring that whole subject island into view
      const m = subjMeta[t.si], avail = (viewBottom() - viewTop()) - 24;
      flyTo(m.x, m.y, Math.min((W - 16) / (2 * m.ext), avail / (2 * m.ext * TILT)) * 1.05);
      return;
    }
    openNode(t.n);
  }

  // ---------------------------------------------------------------- question screen: an OMR sheet
  // Printed parts are OMR pink; what the student does is ballpoint blue; marking is red / green pen.
  const LEVEL = { concept: "Easy", trap: "Medium", pyq: "Hard" };
  const TIER_HINT = { concept: "concept check", trap: "trap check", pyq: "past-year" };
  const SVGNS = "http://www.w3.org/2000/svg";
  function svg(tag, attrs, kids) {
    const e = document.createElementNS(SVGNS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (kids) e.append(...kids);
    return e;
  }
  // Ballpoint fill: tight zigzag strokes across the bubble, each one a little off.
  function scribble(r) {
    let d = "", left = true;
    const tilt = (r() - 0.5) * 3;
    for (let y = 6.2; y <= 34; y += 1.8 + r() * 0.6) {
      const h = Math.sqrt(Math.max(0, 15.2 * 15.2 - (y - 20) ** 2));
      const x = 20 + (left ? -h : h) + (r() - 0.5) * 2.6;
      d += `${d ? " L" : "M"}${x.toFixed(1)} ${(y + (left ? tilt : -tilt) * 0.5).toFixed(1)}`;
      left = !left;
    }
    return d;
  }
  function bubble(label, r, cls = "om-bub") {
    const t = svg("text", { x: 20, y: 21, class: "om-letter", "text-anchor": "middle", "dominant-baseline": "central" });
    t.textContent = label;
    return svg("svg", { viewBox: "0 0 40 40", class: cls, "aria-hidden": "true" }, [
      svg("circle", { cx: 20, cy: 20, r: 17.5, class: "om-ring" }), t,
      svg("circle", { cx: 20, cy: 20.5, r: 15.6, class: "om-wash" }),
      svg("path", { d: scribble(r), class: "om-scrib", pathLength: 1 }),
    ]);
  }
  const penTick = () => svg("svg", { viewBox: "0 0 28 24", class: "om-mark tick", "aria-hidden": "true" },
    [svg("path", { d: "M2.5 12.5 C5.5 14.5 8 17.5 10.5 21.5 C13.5 13 19 6.5 26.5 2", pathLength: 1 })]);
  const penCross = () => svg("svg", { viewBox: "0 0 24 24", class: "om-mark cross", "aria-hidden": "true" },
    [svg("path", { d: "M4 4 C9.5 9.5 14.5 15 20.5 21 M20.5 3.5 C14.5 9 9.5 14.5 3.5 20.5", pathLength: 1 })]);
  // Red pen loop around the right answer: a wobbly ellipse in real pixels that overshoots its start.
  // `host` is the positioned element to draw in; `to` is how far right the loop should reach.
  // `grow` > 1 draws the loop outside the box, so it clears the corners of large text.
  function penLoop(r, host, to, grow = 1) {
    const hb = host.getBoundingClientRect();
    const w = Math.max(60, (to ? to.getBoundingClientRect().right - hb.left : hb.width) + 14), h = hb.height;
    const rx = (w / 2) * grow, ry = (h / 2) * grow - (grow === 1 ? 1 : 0);
    const pad = 8, ox = pad + rx - w / 2, oy = pad + ry - h / 2, cx = w / 2, cy = h / 2 + 1;
    const pts = [], a0 = Math.PI * (0.88 + r() * 0.2), n = 56;
    for (let k = 0; k <= n; k++) {
      const a = a0 + (k / n) * Math.PI * 2.14;
      const g = 1 + (r() - 0.5) * 0.018 + (k / n) * 0.045;
      pts.push(`${(ox + cx + rx * g * Math.cos(a)).toFixed(1)} ${(oy + cy + ry * g * Math.sin(a) - (k / n) * 3).toFixed(1)}`);
    }
    const W = w + 2 * ox, Hh = h + 2 * oy;
    const el = svg("svg", { width: W, height: Hh, viewBox: `0 0 ${W} ${Hh}`, class: "om-loop", "aria-hidden": "true" },
      [svg("path", { d: "M" + pts.join(" L"), pathLength: 1 })]);
    el.style.left = `${-ox - 7}px`; el.style.top = `${-oy}px`;
    host.append(el);
    return el;
  }
  const later = (ms, f) => setTimeout(f, reduceMotion.matches ? 0 : ms);

  const TABLE_ROW = /^[^;{}()=|]*( \| [^;{}()=|]*)+$/;
  function stemEl(text) {
    const box = mk("div", "om-stem");
    const len = String(text).length, lines = String(text).split("\n");
    box.classList.add(len <= 120 && lines.length <= 2 ? "s1" : len <= 260 && lines.length <= 6 ? "s2" : "s3");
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
      wrap.append(table); box.append(wrap);
    }
    return box;
  }
  let curQ = null;
  // Renders q into box. done(ok) runs once, right after the student answers;
  // anything it adds (Next, Back) goes into box.act, the thumb row under the options.
  function renderQ(box, q, done, opts = {}) {
    curQ = q;
    box.replaceChildren();
    box.className = "omr";
    const r = rng(parseInt(q.hid, 36));
    const meta = mk("p", "om-meta");
    meta.append(mk("b", null, LEVEL[q.tier]));
    if (q.tier === "pyq") {
      const src = mk("span", null, q.d.source || "Past-year");
      if (q.d.url) { const a = mk("a", null, "source"); a.href = q.d.url; a.target = "_blank"; a.rel = "noopener"; src.append(" · ", a); }
      meta.append(src);
    }
    if (opts.topic) meta.append(mk("span", "om-topic", crumb(q.node)));
    box.append(meta, stemEl(q.d.q));
    box.append(mk("div", "om-gap"));
    const why = mk("div", "om-why");
    const act = mk("div", "om-act");
    box.act = act;
    let answered = false;

    function explain(ok, delay) {
      why.classList.add(ok ? "ok" : "no");
      why.replaceChildren(mk("b", null, ok ? "Right." : q.d.type === "NAT" ? "Not quite." : `Answer: ${answerText(q)}`));
      if (q.d.why) why.append(mk("p", null, q.d.why));
      later(delay, () => {
        why.classList.add("show");
        act.scrollIntoView({ block: "end", behavior: reduceMotion.matches ? "auto" : "smooth" });
      });
    }
    function finish(ok) {
      if (answered) return;
      answered = true;
      box.classList.add("answered");
      record(q, ok);
      done(ok);
    }

    if (q.d.type === "NAT") {
      box.append(mk("p", "om-kind", "Write the number"));
      const row = mk("div", "om-nat");
      const input = mk("input"); input.type = "text"; input.inputMode = "decimal"; input.autocomplete = "off";
      input.setAttribute("aria-label", "Your answer");
      const mark = mk("span", "om-nat-mark");
      row.append(input, mark);
      box.append(row);
      const go = mk("button", "om-btn", "Check"); go.type = "button"; go.disabled = true;
      input.addEventListener("input", () => { go.disabled = !input.value.trim(); });
      const check = () => {
        const v = parseFloat(input.value.replace(",", "."));
        if (Number.isNaN(v)) { input.focus(); return; }
        const ok = Math.abs(v - q.d.answer) <= (q.d.tol || 0) + 1e-9;
        input.disabled = true; go.remove();
        if (ok) { const t = penTick(); mark.append(t); later(0, () => t.classList.add("on")); explain(true, 300); }
        else {
          const c = penCross(); mark.append(c); later(0, () => c.classList.add("on"));
          const key = mk("span", "om-key", answerText(q));
          mark.append(key); const loop = penLoop(r, key); later(60, () => loop.classList.add("on"));
          explain(false, 620);
        }
        finish(ok);
      };
      go.addEventListener("click", check);
      input.addEventListener("keydown", e => { if (e.key === "Enter") check(); });
      act.append(go);
    } else {
      const multi = q.d.type === "MSQ";
      box.append(mk("p", "om-kind", multi ? "Fill every correct bubble, then check" : "Fill one bubble"));
      const list = mk("div", "om-opts");
      const picked = new Set();
      const key = multi ? q.d.answer : [q.d.answer];
      let check = null;
      const rows = q.d.options.map((o, i) => {
        const b = mk("button", "om-opt"); b.type = "button";
        const t = mk("span", "om-otext"); t.append(mk("span", null, o));
        b.append(bubble("ABCD"[i], r), t);
        b.addEventListener("click", () => {
          if (answered) return;
          if (!multi) { picked.add(i); b.classList.add("inked"); reveal(); return; }
          picked.has(i) ? picked.delete(i) : picked.add(i);
          b.classList.toggle("inked", picked.has(i));
          b.setAttribute("aria-pressed", picked.has(i));
          check.disabled = picked.size === 0;
        });
        list.append(b); return b;
      });
      box.append(list);
      function reveal() {
        const ok = picked.size === key.length && key.every(i => picked.has(i));
        rows.forEach((b, i) => {
          b.disabled = true;
          if (ok && key.includes(i)) { const t = penTick(); b.append(t); later(0, () => t.classList.add("on")); }
          if (!ok && picked.has(i) && !key.includes(i)) { const c = penCross(); b.append(c); later(0, () => c.classList.add("on")); }
          if (!ok && key.includes(i)) { const l = penLoop(r, b, b.querySelector(".om-otext span")); later(120, () => l.classList.add("on")); }
        });
        if (check) check.remove();
        explain(ok, ok ? 300 : 650);
        finish(ok);
      }
      if (multi) {
        check = mk("button", "om-btn", "Check"); check.type = "button"; check.disabled = true;
        check.addEventListener("click", reveal);
        act.append(check);
      }
    }
    box.append(why, act);
  }
  function answerText(q) {
    if (q.d.type === "NAT") return String(q.d.answer) + (q.d.tol ? ` (±${q.d.tol})` : "");
    const key = q.d.type === "MSQ" ? q.d.answer : [q.d.answer];
    return key.map(i => "ABCD"[i]).join(", ");
  }

  // ---------------------------------------------------------------- island sheet
  const sheet = $("sheet");
  let sheetNode = null;
  function openNode(n, tier) {
    if (tab !== "island") setTab("island");
    selected = n.tile; sheetNode = n;
    sheet.hidden = false; document.body.classList.add("sheet-open");
    renderSheet(n, tier);
    viewCenterYCache = viewCenterY();
    flyToTile(n.tile);
  }
  function refocus() { // keep the selected tile in view above the sheet after its height changes
    requestAnimationFrame(() => { if (selected) { viewCenterYCache = viewCenterY(); flyToTile(selected, cam.z); } });
  }
  function closeSheet() {
    if (sheet.hidden) return;
    sheet.hidden = true; document.body.classList.remove("sheet-open");
    selected = null; sheetNode = null;
    viewCenterYCache = viewCenterY();
    draw();
  }
  function nextQuestionFor(n, tier) {
    const list = n.qs.filter(q => q.tier === tier);
    return list.find(q => !S.q[q.hid]) || list[Math.floor(Math.random() * list.length)];
  }
  function renderSheet(n, tier) {
    sheet.replaceChildren();
    const head = mk("div", "sheet-head");
    const left = mk("div");
    const crumbs = mk("div", "crumbs");
    pathOf(n).slice(0, -1).forEach((p, i) => {
      if (i) crumbs.append(" › ");
      const b = mk("button", null, p.term); b.type = "button";
      b.addEventListener("click", () => openNode(p));
      crumbs.append(b);
    });
    left.append(crumbs, mk("h2", "node-title", n.term));
    const x = mk("button", "close", "Close"); x.type = "button";
    x.addEventListener("click", closeSheet);
    head.append(left, x);
    sheet.append(head);

    const tiers = mk("div", "tiers");
    for (const tr of TIERS) {
      const b = mk("button", `tier ${tr}`); b.type = "button";
      const has = hasTier(n, tr);
      const done = tierDone(n, tr);
      b.classList.toggle("done", done);
      b.classList.toggle("inked", done);
      b.classList.toggle("now", tr === tier);
      b.disabled = !has;
      b.append(bubble("EMH"[TIERS.indexOf(tr)], rng(parseInt(hash(n.id + tr), 36)), "om-bub sm"), mk("span", "t-name", LEVEL[tr]),
        mk("span", "t-state", !has ? (tr === "pyq" ? "no past-year question" : "not written yet") : done ? "cleared" : TIER_HINT[tr]));
      b.addEventListener("click", () => { renderSheet(n, tr); sheet.scrollTop = 0; });
      tiers.append(b);
    }
    sheet.append(tiers);

    const body = mk("div");
    body.style.marginTop = "16px";
    sheet.append(body);
    if (tier) {
      const q = nextQuestionFor(n, tier);
      renderQ(body, q, ok => {
        const row = mk("div", "row");
        const nextTier = TIERS.find(t => t !== tier && hasTier(n, t) && !tierDone(n, t));
        if (nextTier) {
          const b = mk("button", "btn primary grow", `Try ${LEVEL[nextTier]}`); b.type = "button";
          b.addEventListener("click", () => renderSheet(n, nextTier));
          row.append(b);
        }
        const nn = nextNode(n);
        if (nn) {
          const b = mk("button", `btn ${nextTier ? "" : "primary"} grow`, `Next: ${nn.term}`); b.type = "button";
          b.addEventListener("click", () => openNode(nn, TIERS.find(t => hasTier(nn, t) && !tierDone(nn, t))));
          row.append(b);
        }
        if (!ok) {
          const b = mk("button", "btn", "Back"); b.type = "button";
          b.addEventListener("click", () => renderSheet(n));
          row.append(b);
        }
        body.act.append(row);
        renderTiersState(tiers, n);
        refocus();
      });
      refocus();
    }
    if (!tier && n.kids.length) {
      sheet.append(mk("p", "kids-label", `Inside: ${litCount(n.kids)} of ${n.kids.length} lit`));
      const kids = mk("div", "kids");
      for (const k of n.kids) {
        const b = mk("button", `kid l${level(k)}`); b.type = "button";
        const pips = mk("span", "pips");
        for (const tr of TIERS) { const p = mk("i"); p.classList.toggle("on", tierDone(k, tr)); pips.append(p); }
        b.append(mk("span", null, k.term), pips);
        b.addEventListener("click", () => openNode(k));
        kids.append(b);
      }
      sheet.append(kids);
    }
    if (!tier && !n.qs.length) sheet.append(mk("p", "empty", "Questions for this concept are still being written and checked."));
  }
  function renderTiersState(tiers, n) {
    [...tiers.children].forEach((b, i) => {
      const tr = TIERS[i];
      const done = tierDone(n, tr);
      b.classList.toggle("done", done);
      b.classList.toggle("inked", done);
      if (done) b.lastChild.textContent = "cleared";
    });
  }
  // The next concept to visit: first unlit child, else the next unlit node after this one in map order.
  function nextNode(n) {
    const kid = n.kids.find(k => level(k) === 0 && k.qs.length);
    if (kid) return kid;
    const i = nodes.indexOf(n);
    for (let j = i + 1; j < nodes.length; j++) if (nodes[j].subj === n.subj && level(nodes[j]) === 0 && nodes[j].qs.length) return nodes[j];
    return null;
  }

  // ---------------------------------------------------------------- panels
  const panel = $("panel");
  let tab = "island";
  function setTab(name) {
    tab = name;
    panel.classList.remove("exam");
    document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === name));
    if (name === "island") { panel.hidden = true; panel.replaceChildren(); draw(); islandHint(); return; }
    closeSheet();
    panel.hidden = false;
    panel.scrollTop = 0;
    if (name === "solve") renderSolve();
    if (name === "recall") renderRecall();
    if (name === "challenge") renderChallenge();
  }
  document.querySelectorAll("#tabs button").forEach(b => b.addEventListener("click", () => setTab(b.dataset.tab)));
  function shell(title) {
    panel.replaceChildren();
    panel.scrollTop = 0;
    const inner = mk("div", "panel-in");
    inner.append(mk("h1", null, title));
    panel.append(inner);
    return inner;
  }

  // A run of questions on one OMR sheet: a strip of bubbles fills as you go, then a result screen.
  function runSession(title, list, onEnd) {
    const results = [];
    const litBefore = litCount();
    let i = 0;
    panel.replaceChildren();
    panel.classList.add("exam");
    const inner = mk("div", "ex-in");
    panel.append(inner);
    const head = mk("div", "ex-head");
    const quit = mk("button", "ex-quit", "Quit"); quit.type = "button";
    quit.addEventListener("click", () => setTab(tab));
    const score = mk("p", "ex-score");
    const scoreN = mk("b", null, "0");
    score.append("Score ", scoreN);
    head.append(quit, mk("h1", "ex-title", title), score);
    const strip = mk("ol", "ex-strip");
    strip.style.setProperty("--n", list.length);
    strip.setAttribute("aria-label", "Progress");
    const sr = rng(list.length * 7919 + 1);
    const cells = list.map((_, k) => {
      const li = mk("li"); li.append(bubble(String(k + 1), sr, "om-bub sm")); strip.append(li); return li;
    });
    const box = mk("div");
    const top = mk("div", "ex-top"); top.append(head, strip);
    inner.append(top, box);
    function step() {
      if (i >= list.length) return end();
      cells.forEach((c, k) => c.classList.toggle("now", k === i));
      const q = list[i];
      renderQ(box, q, ok => {
        results.push({ q, ok });
        const c = cells[i];
        c.classList.remove("now"); c.classList.add("inked", ok ? "ok" : "no");
        if (!ok) { const x = penCross(); c.append(x); later(150, () => x.classList.add("on")); }
        c.setAttribute("aria-label", `Question ${i + 1}: ${ok ? "right" : "wrong"}`);
        if (ok) later(150, () => {
          scoreN.textContent = String(results.filter(r => r.ok).length);
          scoreN.classList.remove("bump"); void scoreN.offsetWidth; scoreN.classList.add("bump");
        });
        const b = mk("button", "om-btn", i + 1 < list.length ? "Next question" : "See result"); b.type = "button";
        b.addEventListener("click", () => { i++; step(); panel.scrollTop = 0; });
        box.act.append(b);
      }, { topic: true });
    }
    function end() {
      panel.classList.remove("exam");
      const right = results.filter(r => r.ok).length, total = results.length;
      const res = shell(title);
      // The card is the part worth a screenshot: date, red-pen score, the filled strip, the site.
      const card = mk("div", "om-card");
      const top = mk("p", "om-card-top");
      top.append(mk("b", null, "GATE Island"), mk("span", null, dateText()));
      const mark = mk("p", "om-score");
      mark.append(mk("b", null, String(right)), mk("span", null, `/${total}`));
      card.append(top, mark, resultStrip(results));
      const gained = litCount() - litBefore;
      card.append(mk("p", "om-card-note", `${right} right, ${total - right} wrong` + (gained > 0 ? ` · ${gained} new concept${gained > 1 ? "s" : ""} lit up` : "")));
      card.append(mk("p", "om-card-foot", location.host || "GATE Island"));
      res.append(card);
      const loop = penLoop(rng(right * 31 + total), mark, null, 1.28);
      later(120, () => loop.classList.add("on"));
      const row = mk("div", "row");
      res.append(row);
      if (onEnd) onEnd(res, row, right, total);
      const isl = mk("button", "btn grow", "Show my island"); isl.type = "button";
      isl.addEventListener("click", () => setTab("island"));
      row.append(isl);
      res.append(mk("h2", null, "Go over them"));
      const lst = mk("div", "result-list");
      results.forEach((r, k) => {
        const d = mk("button", "res-row"); d.type = "button";
        d.append(mk("span", "res-n", String(k + 1)), r.ok ? penTick() : penCross(), mk("span", "res-t", r.q.node.term), mk("span", "res-l", LEVEL[r.q.tier]));
        d.querySelector(".om-mark").classList.add("on");
        d.addEventListener("click", () => { setTab("island"); openNode(r.q.node); });
        lst.append(d);
      });
      res.append(lst);
    }
    step();
  }
  function resultStrip(results) {
    const strip = mk("ol", "ex-strip result-strip");
    strip.style.setProperty("--n", Math.min(results.length, 10));
    const r = rng(results.length * 7919 + 1);
    results.forEach((x, k) => {
      const li = mk("li", `inked ${x.ok ? "ok" : "no"}`);
      li.append(bubble(String(k + 1), r, "om-bub sm"));
      if (!x.ok) { const c = penCross(); c.classList.add("on"); li.append(c); }
      strip.append(li);
    });
    return strip;
  }
  function dateText(t = Date.now()) { return new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }); }
  const LEVEL_WORD = { concept: "Easy", trap: "Medium", pyq: "Hard", mixed: "Mixed" };
  function subjSummary(ids) {
    if (!ids.length) return "no subjects picked";
    if (ids.length === subjects.length) return `all ${subjects.length} subjects`;
    if (ids.length <= 2) return ids.map(i => subjects[i].term).join(" and ");
    return `${subjects[ids[0]].term} and ${ids.length - 1} more`;
  }
  // A choice drawn as an OMR bubble: inked when picked.
  function choice(inBubble, word, on, onPick) {
    const b = mk("button", `choice${on ? " inked" : ""}`); b.type = "button";
    b.setAttribute("aria-pressed", on);
    b.append(bubble(inBubble, rng(parseInt(hash(inBubble + word), 36)), "om-bub sm"));
    if (word) b.append(mk("span", null, word));
    b.addEventListener("click", onPick);
    return b;
  }
  function choiceRow(values, cur, label, onPick) {
    const row = mk("div", "choices");
    for (const v of values) { const [inB, word] = label(v); row.append(choice(inB, word, v === cur, () => onPick(v))); }
    return row;
  }
  function checkbox(on, onToggle, name) {
    const b = mk("button", `check${on ? " on" : ""}`); b.type = "button";
    b.setAttribute("aria-pressed", on); b.setAttribute("aria-label", name);
    b.append(svg("svg", { viewBox: "0 0 28 28", "aria-hidden": "true" }, [
      svg("rect", { x: 2, y: 2, width: 24, height: 24, class: "box" }),
      svg("path", { d: "M6.5 14.5 C8.5 16 10 18 11.5 21 C14 14 18 8.5 23.5 4.5", class: "tickp" }),
    ]));
    b.addEventListener("click", onToggle);
    return b;
  }

  // ---- Solve: one big button with last time's settings; the settings sit behind "Change".
  const SOLVE_N = [5, 10, 20];
  let solveOpen = false;
  function solveCfg() {
    if (!S.solve) S.solve = { subs: Object.fromEntries(subjects.map((_, i) => [i, "concept"])), n: 10 };
    return S.solve;
  }
  function subjectPicker(container, sel, withTier) {
    const redraw = () => { container.replaceChildren(); subjectPicker(container, sel, withTier); };
    const list = mk("div", "subj-list");
    subjects.forEach((s, i) => {
      const on = sel[i] != null;
      const row = mk("div", `subj${on ? " on" : ""}`);
      const toggle = () => { if (sel[i] != null) delete sel[i]; else sel[i] = withTier ? "concept" : "mixed"; save(); redraw(); };
      const name = mk("button", "name", s.term); name.type = "button";
      name.addEventListener("click", toggle);
      row.append(checkbox(on, toggle, s.term), name);
      if (withTier && on) {
        row.append(choiceRow(["concept", "trap", "pyq"], sel[i], t => ["EMH"[TIERS.indexOf(t)], LEVEL[t]], t => { sel[i] = t; save(); redraw(); }));
      }
      list.append(row);
    });
    container.append(list);
  }
  function pickQuestions(sel, n) {
    const pools = Object.entries(sel).map(([i, tier]) => {
      i = +i;
      const want = tier === "mixed" ? null : tier;
      let pool = questions.filter(q => q.node.subj === i && (!want || q.tier === want));
      if (want === "pyq" && pool.length < 3) pool = pool.concat(questions.filter(q => q.node.subj === i && q.tier === "trap"));
      const fresh = shuffle(pool.filter(q => !tierDone(q.node, q.tier)));
      const old = shuffle(pool.filter(q => tierDone(q.node, q.tier)));
      return fresh.concat(old);
    }).filter(p => p.length);
    const out = [], used = new Set();
    for (let k = 0; out.length < n && pools.some(p => p.length); k++) {
      const p = pools[k % pools.length];
      while (p.length) { const q = p.shift(); if (!used.has(q.node.id)) { used.add(q.node.id); out.push(q); break; } }
    }
    return shuffle(out);
  }
  function solveSummary(cfg) {
    const ids = Object.keys(cfg.subs).map(Number);
    const lv = [...new Set(ids.map(i => cfg.subs[i]))];
    return `${subjSummary(ids)}, ${lv.length === 1 ? LEVEL_WORD[lv[0]] : "mixed levels"}`;
  }
  function bigGo(label, detail, onGo) {
    const go = mk("button", "big-go"); go.type = "button";
    go.append(mk("b", null, label));
    if (detail) go.append(mk("span", null, detail[0].toUpperCase() + detail.slice(1)));
    go.addEventListener("click", onGo);
    return go;
  }
  function renderSolve() {
    const cfg = solveCfg();
    const inner = shell("Solve");
    const go = bigGo(`Start ${cfg.n} questions`, solveSummary(cfg), () => {
      const list = pickQuestions(cfg.subs, cfg.n);
      if (!list.length) { toast("Pick at least one subject."); return; }
      runSession("Solve", list, (res, r) => {
        const again = mk("button", "btn primary grow", "Another round"); again.type = "button";
        again.addEventListener("click", renderSolve);
        r.append(again);
      });
    });
    go.disabled = !Object.keys(cfg.subs).length;
    const change = mk("button", "text-btn", solveOpen ? "Done" : "Change"); change.type = "button";
    change.addEventListener("click", () => { solveOpen = !solveOpen; renderSolve(); });
    inner.append(go, change);
    if (solveOpen) {
      inner.append(mk("h2", null, "Subjects and level"));
      const box = mk("div"); inner.append(box);
      subjectPicker(box, cfg.subs, true);
      inner.append(mk("p", "note", "Hard is a real past-year question. Only 59 concepts have one so far; the rest give you Medium."));
      inner.append(mk("h2", null, "Questions"));
      const nRow = mk("div");
      const drawN = () => nRow.replaceChildren(choiceRow(SOLVE_N, cfg.n, v => ["", String(v)], v => { cfg.n = v; save(); renderSolve(); }));
      drawN(); inner.append(nRow);
    } else {
      inner.append(mk("h2", null, "Lit so far"));
      const list = mk("div", "lit-list");
      subjects.forEach((s, i) => {
        const row = mk("div", "lit-row");
        const lit = litCount(subjNodes[i]);
        const bar = mk("span", "lit-bar"); const fill = mk("i"); fill.style.width = `${(100 * lit) / subjNodes[i].length}%`; bar.append(fill);
        row.append(mk("span", "lit-name", s.term), mk("span", "lit-n", `${lit} of ${subjNodes[i].length}`), bar);
        list.append(row);
      });
      inner.append(list);
    }
  }

  // ---- Recall: 2 questions on concepts touched 6-48 hours ago (wrong ones first), else your weakest.
  function recallPick() {
    const now = Date.now();
    const recent = new Map();
    for (const e of S.log) {
      if (now - e.t > 48 * 3600e3 || now - e.t < 6 * 3600e3) continue;
      const r = recent.get(e.n) || { wrong: 0, last: null };
      if (!e.ok) r.wrong++;
      r.last = e; recent.set(e.n, r);
    }
    let cands = [...recent.entries()].sort((a, b) => b[1].wrong - a[1].wrong || Math.random() - 0.5).map(([id, r]) => ({ n: byId.get(id), h: r.last.h }));
    if (cands.length < 2) {
      const weak = Object.entries(S.n).filter(([id, s]) => s.w > 0 && byId.has(id) && !cands.some(c => c.n.id === id))
        .sort((a, b) => (b[1].w - b[1].r) - (a[1].w - a[1].r)).map(([id]) => ({ n: byId.get(id) }));
      cands = cands.concat(weak);
    }
    if (cands.length < 2) {
      const any = Object.keys(S.n).filter(id => byId.has(id) && !cands.some(c => c.n.id === id)).map(id => ({ n: byId.get(id) }));
      cands = cands.concat(shuffle(any));
    }
    return cands.slice(0, 2).map(c => {
      const prev = c.h && byHid.get(c.h);
      if (prev && !S.q[prev.hid]) return prev;
      const other = c.n.qs.find(q => !S.q[q.hid]);
      return other || prev || c.n.qs[0];
    }).filter(Boolean);
  }
  function recallAvailable() {
    const now = Date.now();
    return S.flags.recall !== dayKey() && S.log.some(e => now - e.t > 6 * 3600e3);
  }
  // Concepts answered in the last 48 hours and when each opens for recall (6 hours on, and
  // not again today once today's recall is done).
  function recallQueue() {
    const now = Date.now(), last = new Map();
    for (const e of S.log) last.set(e.n, Math.max(last.get(e.n) || 0, e.t));
    const midnight = new Date(); midnight.setHours(24, 0, 0, 0);
    const doneToday = S.flags.recall === dayKey();
    const out = [];
    for (const [id, t] of last) {
      if (!byId.has(id) || now - t > 48 * 3600e3) continue;
      let at = t + 6 * 3600e3;
      if (doneToday && at < +midnight) at = +midnight;
      if (at > t + 48 * 3600e3) continue;
      out.push({ n: byId.get(id), at });
    }
    return out.sort((a, b) => a.at - b.at);
  }
  function whenText(at) {
    const now = Date.now();
    if (at <= now) return "ready now";
    const d = new Date(at), time = d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }).replace(/\s?([ap])m$/i, " $1m").toLowerCase();
    if (dayKey(at) === dayKey(now)) return `ready at ${time}`;
    const t = new Date(now); t.setDate(t.getDate() + 1);
    if (dayKey(at) === dayKey(+t)) return "ready tomorrow";
    return `ready ${d.toLocaleDateString("en-IN", { weekday: "long" })}`;
  }
  function renderRecall() {
    const inner = shell("Recall");
    const queue = recallQueue();
    const ready = queue.filter(x => x.at <= Date.now());
    if (ready.length && recallAvailable()) {
      inner.append(mk("p", "headline", `${ready.length} ready now`));
      inner.append(bigGo("Recall 2 questions", "about a minute", startRecall));
    } else if (queue.length) {
      const first = whenText(queue[0].at);
      const same = queue.filter(x => whenText(x.at) === first).length;
      inner.append(mk("p", "headline", `${same} ${first}`));
      if (S.flags.recall === dayKey()) inner.append(mk("p", "lead", "Today's recall is done."));
    }
    if (queue.length) {
      inner.append(mk("h2", null, "Waiting"));
      const list = mk("div", "wait-list");
      for (const x of queue.slice(0, 12)) {
        const row = mk("button", "wait-row"); row.type = "button";
        row.append(mk("span", "w-name", x.n.term), mk("span", "w-subj", subjects[x.n.subj].term), mk("span", "w-when", whenText(x.at).replace(/^ready /, "")));
        row.addEventListener("click", () => { setTab("island"); openNode(x.n); });
        list.append(row);
      }
      inner.append(list);
      if (queue.length > 12) inner.append(mk("p", "note", `and ${queue.length - 12} more`));
      if (!ready.length || !recallAvailable()) {
        const more = mk("button", "text-btn", "Recall 2 now anyway"); more.type = "button";
        more.addEventListener("click", startRecall);
        inner.append(more);
      }
      return;
    }
    // Nothing waiting: answer one here, and it starts the queue.
    inner.append(mk("p", "headline", "Nothing waiting"));
    inner.append(mk("p", "lead", "Answer one now and it comes back for recall in 6 hours."));
    const box = mk("div", "inline-q");
    inner.append(box);
    const ask = () => {
      const pool = questions.filter(q => q.tier === "concept" && level(q.node) === 0);
      const q = pool[Math.floor(Math.random() * pool.length)] || questions[0];
      renderQ(box, q, () => {
        const note = mk("p", "note", `${q.node.term} is ${whenText(Date.now() + 6 * 3600e3)}.`);
        const again = mk("button", "btn grow", "Another one"); again.type = "button";
        again.addEventListener("click", ask);
        box.act.append(again);
        box.insertBefore(note, box.act);
        updateStats();
      }, { topic: true });
    };
    ask();
  }
  function startRecall() {
    const list = recallPick();
    if (!list.length) { setTab("island"); return; }
    runSession("Recall", list, () => { S.flags.recall = dayKey(); save(); updateStats(); });
  }

  // ---- Challenge: a fixed set of questions in a link and a QR code. No server: each player sees their own score.
  let chalOpen = false;
  function challengeUrl(hids, by) {
    const base = location.href.split("#")[0];
    return `${base}#c=${hids.join(".")}${by ? `&by=${encodeURIComponent(by)}` : ""}`;
  }
  function chalCfg() { return S.chal || (S.chal = { subs: Object.fromEntries(subjects.map((_, i) => [i, "mixed"])), n: 10, tier: "mixed", by: "" }); }
  function renderChallenge() {
    const cfg = chalCfg();
    const inner = shell("Challenge a friend");
    inner.append(mk("p", "lead", "You both answer the same questions. They scan your QR code or open your link."));
    const lab = mk("label", "write-in");
    lab.append(mk("span", null, "Your name, for the ticket"));
    const name = mk("input"); name.maxLength = 20; name.value = cfg.by || ""; name.autocomplete = "given-name";
    name.addEventListener("input", () => { cfg.by = name.value.trim(); save(); });
    lab.append(name);
    inner.append(lab);
    const ids = Object.keys(cfg.subs).map(Number);
    const go = bigGo("Make the QR", `${cfg.n} questions, ${subjSummary(ids)}, ${LEVEL_WORD[cfg.tier]}`, () => {
      const sel = {};
      for (const k of Object.keys(cfg.subs)) sel[k] = cfg.tier;
      const list = pickQuestions(sel, cfg.n);
      if (!list.length) { toast("Pick at least one subject."); return; }
      showChallenge(list.map(q => q.hid), cfg.by);
    });
    go.disabled = !ids.length;
    const change = mk("button", "text-btn", chalOpen ? "Done" : "Change"); change.type = "button";
    change.addEventListener("click", () => { chalOpen = !chalOpen; renderChallenge(); });
    inner.append(go, change);
    if (!chalOpen) return;
    inner.append(mk("h2", null, "Level"));
    inner.append(choiceRow(["concept", "trap", "mixed"], cfg.tier, v => ["EMX"[["concept", "trap", "mixed"].indexOf(v)], LEVEL_WORD[v]], v => { cfg.tier = v; save(); renderChallenge(); }));
    inner.append(mk("h2", null, "Questions"));
    inner.append(choiceRow([5, 10, 15], cfg.n, v => ["", String(v)], v => { cfg.n = v; save(); renderChallenge(); }));
    inner.append(mk("h2", null, "Subjects"));
    const box = mk("div"); inner.append(box);
    subjectPicker(box, cfg.subs, false);
  }
  function ticketNo(hids) { const v = String(parseInt(hash(hids.join(".")), 36) % 1e8).padStart(8, "0"); return `${v.slice(0, 4)} ${v.slice(4)}`; }
  function setLevel(list) { const t = [...new Set(list.map(q => q.tier))]; return t.length === 1 ? LEVEL[t[0]] : "Mixed"; }
  function setSubjects(list) { return subjSummary([...new Set(list.map(q => q.node.subj))].sort((a, b) => a - b)).replace(/^all/, "All"); }
  // The QR screen is an exam hall ticket: the setter's name in ballpoint, the paper, a ticket number.
  function ticketEl(hids, by, list, url) {
    const t = mk("div", "ticket");
    const head = mk("div", "ticket-head");
    head.append(mk("b", null, "GATE Island"), mk("span", null, "Challenge hall ticket"));
    t.append(head);
    if (url) {
      const qr = mk("div", "qr");
      try {
        const code = qrcode(0, "M"); code.addData(url); code.make();
        qr.innerHTML = code.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
      } catch (e) { qr.textContent = "QR code unavailable: share the link below."; }
      t.append(qr, mk("p", "ticket-scan", "Scan to sit this paper"));
    }
    const rows = [["Set by", by || "A friend"], ["Paper", `${list.length} questions, ${setLevel(list)}`], ["Subjects", setSubjects(list)],
      ["Ticket no.", ticketNo(hids)], ["Issued", dateText()], ["Rules", "Answer in your head. No pen needed."]];
    const dl = mk("dl", "ticket-rows");
    for (const [k, v] of rows) { dl.append(mk("dt", null, k), mk("dd", k === "Set by" ? "pen" : null, v)); }
    t.append(dl);
    const sign = mk("div", "ticket-sign");
    sign.append(mk("span", "pen", by || ""), mk("small", null, "Signature of the setter"));
    t.append(sign);
    if (url) t.append(mk("p", "ticket-link", url));
    return t;
  }
  function showChallenge(hids, by) {
    const url = challengeUrl(hids, by);
    const list = hids.map(h => byHid.get(h)).filter(Boolean);
    const inner = shell("Your hall ticket");
    inner.append(ticketEl(hids, by, list, url));
    const row = mk("div", "row");
    const share = mk("button", "btn primary grow", navigator.share ? "Send the link" : "Copy the link"); share.type = "button";
    share.addEventListener("click", async () => {
      const text = `${by ? by + " challenges you" : "Try this GATE CSE challenge"}: ${hids.length} questions.`;
      try {
        if (navigator.share) await navigator.share({ title: "GATE Island challenge", text, url });
        else { await navigator.clipboard.writeText(url); toast("Link copied"); }
      } catch { /* share sheet dismissed */ }
    });
    const play = mk("button", "btn grow", "Play it yourself"); play.type = "button";
    play.addEventListener("click", () => playChallenge(hids, by, true));
    row.append(share, play); inner.append(row);
    const back = mk("button", "text-btn", "Make a different one"); back.type = "button";
    back.addEventListener("click", renderChallenge);
    inner.append(back);
  }
  function playChallenge(hids, by, own) {
    const list = hids.map(h => byHid.get(h)).filter(Boolean);
    if (!list.length) { const inner = shell("Challenge"); inner.append(mk("p", "empty", "This challenge link has no questions this version of the app knows. Ask for a fresh link.")); return; }
    runSession(own ? "Your challenge" : by ? `${by}'s challenge` : "Challenge", list, (res, row, right, total) => {
      const msg = `I scored ${right}/${total} on ${own ? "my" : by ? by + "'s" : "this"} GATE CSE challenge. Beat it:`;
      const url = challengeUrl(hids, own ? (S.chal && S.chal.by) : by);
      const b = mk("button", "btn primary grow", "Share my score"); b.type = "button";
      b.addEventListener("click", async () => {
        try {
          if (navigator.share) await navigator.share({ title: "GATE Island challenge", text: msg, url });
          else { await navigator.clipboard.writeText(`${msg} ${url}`); toast("Score and link copied"); }
        } catch { /* dismissed */ }
      });
      row.append(b);
    });
  }
  function incomingChallenge() {
    const m = location.hash.match(/^#c=([0-9a-z.]+)(?:&by=([^&]*))?/);
    if (!m) return false;
    const hids = m[1].split(".").filter(Boolean).slice(0, 30);
    const by = m[2] ? decodeURIComponent(m[2]).slice(0, 20) : "";
    history.replaceState(null, "", location.pathname + location.search);
    tab = "challenge";
    document.querySelectorAll("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === "challenge"));
    panel.hidden = false;
    const list = hids.map(h => byHid.get(h)).filter(Boolean);
    const inner = shell(by ? `${by} challenged you` : "You've been challenged");
    if (!list.length) { inner.append(mk("p", "empty", "This challenge link has no questions this version of the app knows. Ask for a fresh link.")); return true; }
    inner.append(ticketEl(hids, by, list, null));
    inner.append(bigGo("Start the paper", `${list.length} questions`, () => playChallenge(hids, by, false)));
    return true;
  }

  // ---------------------------------------------------------------- start
  window.addEventListener("resize", resize);
  resize();
  Object.assign(cam, fitAll());
  updateStats();
  requestAnimationFrame(frame);
  function islandHint() { // first visit to the Island tab only
    if (S.flags.hint) return;
    toast("Tap an island to zoom in, tap a tile to answer. Pinch or scroll to zoom.", 5000);
    canvas.addEventListener("pointerdown", () => { $("toast").hidden = true; }, { once: true });
    S.flags.hint = 1; save();
  }
  if (!incomingChallenge()) setTab("challenge"); // the app opens on Challenge
  // Test hook for tools/render_check.js (read-only view of the layout).
  window.__island = { get q() { return curQ; }, runSession, byHid, tiles, cam, proj: (t) => proj(t.x, t.y, t.h0), openNode: id => openNode(byId.get(id)), setTab, nodes, questions };
})();
