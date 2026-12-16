#!/usr/bin/env node
// Render check: walks every node of the map on phone and desktop screen sizes and fails on
// any rendering error. Run before every deploy (see DEPLOY.md):
//
//   node tools/render_check.js            # all viewports
//   node tools/render_check.js --quick    # one phone + desktop, no per-level question walk
//
// Needs Node 18+ and Playwright (`npm install playwright && npx playwright install chromium`).
// Dev-only: the site itself still has zero runtime dependencies.
//
// At every node, closed and open, and with each question level open, it checks that:
//   1. no JavaScript error was thrown;
//   2. every visible card lies fully inside the screen's width (no half-cut text);
//   3. no title overflows its card;
//   4. no two visible cards overlap;
//   5. the focused card sits between the top bar and the dock / status bar
//      (a tall question may scroll inside its card instead);
//   6. every visible card except the root is joined to a visible parent by an edge,
//      and every visible edge joins two visible cards (no orphans, no dangling lines).
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const { chromium, devices } = require("playwright");

const ROOT = path.resolve(process.env.RENDER_ROOT || path.join(__dirname, ".."));
const QUICK = process.argv.includes("--quick");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };

const VIEWPORTS = [
  { name: "phone 360x640", opts: { ...devices["Galaxy S8"], viewport: { width: 360, height: 640 } }, questions: true },
  { name: "phone 390x664 (iPhone 13)", opts: devices["iPhone 13"], questions: !QUICK, skip: QUICK },
  { name: "phone 412x780", opts: { ...devices["Galaxy S9+"], viewport: { width: 412, height: 780 } }, questions: false, skip: QUICK },
  { name: "desktop 1280x720", opts: { viewport: { width: 1280, height: 720 } }, questions: !QUICK },
].filter(v => !v.skip);

function serve() {
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split("?")[0]).replace(/^\/+/, "") || "index.html";
    const file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404); res.end(); return;
    }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(r => server.listen(0, "127.0.0.1", () => r(server)));
}

// Runs in the page: returns a list of problems with the current frame.
function inspect() {
  const problems = [];
  const vw = innerWidth;
  const shown = el => getComputedStyle(el).display !== "none" && parseFloat(el.style.opacity || "1") > 0.05;
  const nodes = [...document.querySelectorAll("#world .node")].filter(shown);
  const rects = nodes.map(el => ({ el, r: el.querySelector(".card").getBoundingClientRect(), t: el.querySelector(".title").textContent }));

  for (const { el, r, t } of rects) {
    if (r.left < -1 || r.right > vw + 1) problems.push(`"${t}" is cut by the screen edge (x ${Math.round(r.left)}..${Math.round(r.right)}, width ${vw})`);
    const title = el.querySelector(".title");
    if (title.scrollWidth > title.clientWidth + 1) problems.push(`"${t}" title overflows its card`);
  }
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
    const a = rects[i].r, b = rects[j].r;
    if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1)
      problems.push(`"${rects[i].t}" overlaps "${rects[j].t}"`);
  }

  const focus = rects.find(o => o.el.classList.contains("focused"));
  if (!focus) problems.push("no focused card is visible");
  else {
    const top = document.getElementById("crumbs").getBoundingClientRect().bottom;
    let bottom = innerHeight;
    for (const id of ["controls", "status"]) {
      const el = document.getElementById(id);
      if (getComputedStyle(el).display !== "none") bottom = Math.min(bottom, el.getBoundingClientRect().top);
    }
    const r = focus.r;
    if (r.top < top - 1) problems.push(`focused "${focus.t}" starts under the top bar (${Math.round(r.top)} < ${Math.round(top)})`);
    if (r.bottom > bottom + 1) problems.push(`focused "${focus.t}" runs under the bottom bar (${Math.round(r.bottom)} > ${Math.round(bottom)})`);
  }

  // edges: each visible path must start at the bottom of one visible card and end at the top of another
  const paths = [...document.querySelectorAll("#edges path")].filter(p => getComputedStyle(p).display !== "none" && parseFloat(p.style.opacity || "1") > 0.05 && p.getAttribute("d"));
  const ctm = document.getElementById("edges").getScreenCTM();
  const toScreen = pt => { const q = new DOMPoint(pt.x, pt.y).matrixTransform(ctm); return { x: q.x, y: q.y }; };
  const near = (p, r, edge) => p.x >= r.left - 2 && p.x <= r.right + 2 && Math.abs(p.y - (edge === "top" ? r.top : r.bottom)) <= 6;
  const hasParent = new Set();
  for (const p of paths) {
    const len = p.getTotalLength();
    const a = toScreen(p.getPointAtLength(0)), b = toScreen(p.getPointAtLength(len));
    const from = rects.find(o => near(a, o.r, "bottom")), to = rects.find(o => near(b, o.r, "top"));
    if (!from || !to) problems.push(`an edge is not attached to visible cards (${from ? from.t : "?"} → ${to ? to.t : "?"})`);
    if (to) hasParent.add(to.el);
  }
  const rootEl = rects.reduce((m, o) => (!m || o.r.top < m.r.top ? o : m), null);
  for (const o of rects) if (o !== rootEl && !hasParent.has(o.el)) problems.push(`"${o.t}" has no visible edge to its parent`);
  return problems;
}

async function settle(page) {
  // wait until the spring animation has stopped (transforms unchanged across a few frames)
  await page.waitForFunction(() => new Promise(res => {
    const snap = () => [...document.querySelectorAll("#world, #world .node")].map(e => e.style.transform + e.style.opacity).join("|");
    let prev = snap(), still = 0, frames = 0;
    (function tick() {
      requestAnimationFrame(() => {
        const now = snap();
        still = now === prev ? still + 1 : 0; prev = now;
        if (still >= 4) res(true);
        else if (++frames > 300) res(false);
        else tick();
      });
    })();
  }), null, { timeout: 15000 });
}

async function main() {
  const server = await serve();
  const url = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  let failures = 0, checks = 0;

  for (const vp of VIEWPORTS) {
    // reduced motion: the app places cards at once, so no waiting for animations
    const ctx = await browser.newContext({ ...vp.opts, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await page.addInitScript(() => localStorage.setItem("gate_explorer_progress_v2",
      JSON.stringify({ nodes: {}, meta: { tabHintSeen: true } })));
    await page.goto(url);
    await page.waitForSelector("#world .node");
    await settle(page);

    const label = () => page.$eval("#btn-go", b => (b.disabled ? "" : b.textContent));
    const focusName = () => page.$eval("#world .node.focused .title", e => e.textContent).catch(() => "?");
    const key = async k => { await page.keyboard.press(k); await settle(page); };
    const check = async what => {
      checks++;
      const problems = (await page.evaluate(inspect)).concat(errors.splice(0));
      if (problems.length) {
        failures += problems.length;
        console.log(`  FAIL [${vp.name}] ${await focusName()} (${what})`);
        problems.forEach(p => console.log(`       - ${p}`));
        await page.screenshot({ path: path.join(ROOT, `render-fail-${failures}.png`) });
      }
    };
    const questions = async () => {
      if (!vp.questions) return;
      const hasQ = await page.$eval("#btn-q", b => !b.disabled);
      if (!hasQ) return;
      for (const lvl of ["easy", "medium", "hard"]) { await key("Tab"); await check(`${lvl} question open`); }
      await key("Tab"); // fourth press hides it
    };

    // depth-first walk with the keyboard: Enter opens / goes deeper; → past the last sibling
    // returns to the parent (part of the interaction contract)
    const depth = () => page.$$eval("#crumbs button", b => b.length);
    async function visit() {
      await check((await label()) === "Go deeper" ? "open" : "closed");
      await questions();
      if ((await label()).startsWith("Open")) { await key("Enter"); await check("open"); }
      if ((await label()) !== "Go deeper") return; // leaf
      const d = await depth();
      await key("Enter"); // first child
      do { await visit(); await key("ArrowRight"); } while ((await depth()) > d);
    }
    process.stdout.write(`${vp.name}: `);
    const before = failures;
    await visit();
    console.log(failures === before ? "ok" : `${failures - before} problem(s)`);
    await ctx.close();
  }

  await browser.close();
  server.close();
  console.log(`\n${checks} screens checked, ${failures} problem(s).`);
  if (failures) { console.log("Screenshots of failures: render-fail-*.png in the repo root (not committed)."); process.exit(1); }
}

main().catch(e => { console.error(e); process.exit(1); });
