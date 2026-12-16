#!/usr/bin/env node
// Island render check. Run before every deploy (see DEPLOY.md):
//
//   node tools/render_check.js            # 3 phone sizes + desktop, every node, every tier
//   node tools/render_check.js --quick    # one phone + desktop
//
// Needs Node 18+ and Playwright. Dev-only: the site itself has no runtime dependencies.
//
// It fails on:
//   1. any JavaScript error or console error;
//   2. a node with no hex tile, or two tiles overlapping on the map;
//   3. an opened node whose sheet title is wrong, whose sheet overflows sideways or runs
//      off the screen, or whose tile is not inside the visible map area;
//   4. a tier button that is enabled but shows no question, a question with a missing
//      or overflowing option, or an MCQ answer that shows no verdict;
//   5. Solve, Recall or Challenge failing to run, or a challenge link that does not
//      replay the same question set in a fresh browser.
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");
const { chromium, devices } = require("playwright");

const ROOT = path.resolve(process.env.RENDER_ROOT || path.join(__dirname, ".."));
const QUICK = process.argv.includes("--quick");
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml" };
const VIEWPORTS = [
  { name: "phone 360x640", opts: { ...devices["Galaxy S8"], viewport: { width: 360, height: 640 } } },
  { name: "phone 390x664 (iPhone 13)", opts: devices["iPhone 13"], skip: QUICK },
  { name: "phone 412x915 (Pixel 7)", opts: devices["Pixel 7"], skip: QUICK },
  { name: "desktop 1280x720", opts: { viewport: { width: 1280, height: 720 } } },
].filter(v => !v.skip);

function serve() {
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split("?")[0].split("#")[0]).replace(/^\/+/, "") || "index.html";
    const file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(r => server.listen(0, "127.0.0.1", () => r(server)));
}

// Runs in the page. Walks every node (every `step`-th in quick mode) and every tier.
function walk(step) {
  const I = window.__island, problems = [];
  const vw = innerWidth, vh = innerHeight;
  const sheet = document.getElementById("sheet");
  const tabsTop = document.getElementById("tabs").getBoundingClientRect().top;
  const topH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--top-h")) || 48;

  // 2. layout
  if (I.tiles.length !== I.nodes.length) problems.push(`${I.nodes.length} nodes but ${I.tiles.length} tiles`);
  const ts = I.tiles;
  for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) {
    const a = ts[i], b = ts[j], d = Math.hypot(a.x - b.x, a.y - b.y);
    if (d < (a.rad + b.rad) * 0.85) problems.push(`tiles "${a.n.term}" and "${b.n.term}" overlap`);
  }

  const fits = (el, what) => {
    if (el.scrollWidth > el.clientWidth + 1) problems.push(`${what}: overflows sideways`);
    const r = el.getBoundingClientRect();
    if (r.left < -1 || r.right > vw + 1 || r.bottom > tabsTop + 1) problems.push(`${what}: off screen (${Math.round(r.left)},${Math.round(r.top)})-(${Math.round(r.right)},${Math.round(r.bottom)})`);
  };

  let opened = 0, asked = 0;
  for (let k = 0; k < I.nodes.length; k += step) {
    const n = I.nodes[k];
    I.openNode(n.id);
    opened++;
    const where = `"${n.term}" (${n.id})`;
    const title = sheet.querySelector(".node-title");
    if (sheet.hidden || !title || title.textContent !== n.term) { problems.push(`${where}: sheet did not open`); continue; }
    fits(sheet, `${where} sheet`);
    const [sx, sy] = I.proj(n.tile);
    const sr = sheet.getBoundingClientRect();
    const bottom = vw < 900 ? Math.min(tabsTop, sr.top) : tabsTop;
    const right = vw < 900 ? vw : sr.left;
    if (sx < 0 || sx > right || sy < topH - 4 || sy > bottom + 4) problems.push(`${where}: tile at (${Math.round(sx)},${Math.round(sy)}) is outside the map area`);

    for (const tier of ["concept", "trap", "pyq"]) {
      const btn = sheet.querySelector(`.tier.${tier}`);
      if (!btn || btn.disabled) { if (tier !== "pyq") problems.push(`${where}: no ${tier} question`); continue; }
      btn.click();
      asked++;
      const opts = [...sheet.querySelectorAll(".opt")];
      const nat = sheet.querySelector("input");
      if (!opts.length && !nat) { problems.push(`${where} ${tier}: no question shown`); continue; }
      for (const o of opts) if (o.scrollWidth > o.clientWidth + 1) problems.push(`${where} ${tier}: option "${o.textContent.slice(0, 40)}" overflows`);
      fits(sheet, `${where} ${tier} sheet`);
      if (opts.length) {
        opts[0].click();
        const chk = [...sheet.querySelectorAll(".btn.primary")].find(b => b.textContent === "Check");
        if (chk) chk.click();
        const v = sheet.querySelector(".verdict");
        if (!v || v.hidden) problems.push(`${where} ${tier}: no verdict after answering`);
        else fits(sheet, `${where} ${tier} answered sheet`);
      }
    }
  }
  return { problems, opened, asked };
}

async function playPanel(page) {
  for (let i = 0; i < 40; i++) {
    const nat = await page.$("#panel input[type=text], #panel input[inputmode]");
    if (nat) { await nat.fill("1"); await page.click("#panel .btn.primary:text-is('Check')"); }
    else {
      const opt = await page.$("#panel .opt");
      if (!opt) break;
      await opt.click();
      const chk = await page.$("#panel .btn.primary:text-is('Check')");
      if (chk && await chk.isEnabled()) await chk.click();
    }
    const nx = await page.$("#panel button:text-is('Next'), #panel button:text-is('See result')");
    if (!nx) break;
    const t = await nx.textContent();
    await nx.click();
    if (t === "See result") return true;
  }
  return false;
}

(async () => {
  const server = await serve();
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch();
  let total = 0, shot = 0;
  for (const vp of VIEWPORTS) {
    const ctx = await browser.newContext({ ...vp.opts, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    const errs = [];
    page.on("pageerror", e => errs.push(`JS error: ${e.message}`));
    page.on("console", m => { if (m.type() === "error") errs.push(`console: ${m.text()}`); });
    await page.goto(base);
    await page.waitForFunction(() => window.__island, null, { timeout: 10000 }).catch(() => errs.push("app did not start"));
    let problems = [];
    let stats = { opened: 0, asked: 0 };
    if (!errs.length) {
      const r = await page.evaluate(walk, QUICK ? 7 : 1);
      problems = r.problems; stats = r;
      await page.evaluate(() => document.querySelector("#sheet .close")?.click());

      // 5. panels
      await page.click("#tabs [data-tab=solve]");
      await page.click("#panel button:text-is('Start')");
      if (!await playPanel(page)) problems.push("Solve: round did not reach a result");
      await page.click("#tabs [data-tab=recall]");
      if (!await page.$("#panel h2, #panel .empty, #panel .label")) problems.push("Recall: panel empty");
      await page.click("#tabs [data-tab=challenge]");
      await page.click("#panel button:text-is('Create challenge')");
      const link = (await page.$eval("#panel .link-box", el => el.value || el.textContent).catch(() => "")).trim();
      if (!/#c=[0-9a-z.]+/.test(link) || !await page.$("#panel svg")) problems.push("Challenge: no link or QR code");
      else {
        const want = link.split("#c=")[1].split("&")[0].split(".").length;
        const p2 = await (await browser.newContext({ ...vp.opts, reducedMotion: "reduce" })).newPage();
        p2.on("pageerror", e => errs.push(`JS error (challenge link): ${e.message}`));
        await p2.goto(link.replace(/^https?:\/\/[^/]+\//, base));
        await p2.waitForSelector("#panel button:text-is('Start')", { timeout: 5000 }).catch(() => problems.push("Challenge link: no start screen"));
        if (await p2.$("#panel button:text-is('Start')")) {
          await p2.click("#panel button:text-is('Start')");
          if (!await playPanel(p2)) problems.push("Challenge link: round did not reach a result");
          const txt = await p2.textContent("#panel");
          if (!txt.includes(`/ ${want}`) && !txt.includes(`/${want}`)) problems.push(`Challenge link: result does not show ${want} questions`);
        }
      }
    }
    problems = errs.concat(problems);
    console.log(`${vp.name}: ${stats.opened} nodes opened, ${stats.asked} questions answered, ${problems.length} problem(s)`);
    for (const p of problems.slice(0, 30)) console.log("  - " + p);
    if (problems.length > 30) console.log(`  … and ${problems.length - 30} more`);
    if (problems.length) await page.screenshot({ path: path.join(ROOT, `render-fail-${++shot}.png`) });
    total += problems.length;
    await ctx.close();
  }
  await browser.close();
  server.close();
  console.log(`${total} problem(s)`);
  process.exit(total ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
