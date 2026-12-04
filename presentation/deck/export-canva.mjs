// Exports the deck for Canva, as the material of an editable PowerPoint file (make-pptx.py builds it):
// for every sheet in its finished state, a picture of everything except the text (the slide's background
// in Canva: rules, bars, maps, photos stay exactly as drawn) and every piece of text with its place, measured
// character by character in the browser, its font, size, weight, colour, letter spacing and line height,
// so that each block of text becomes a live Canva text box where it stands on the sheet. Plus the notes.
//
//   node presentation/deck/export-canva.mjs [outDir]     default: presentation/deck/export/canva
//   python3 presentation/deck/make-pptx.py [outDir]      then builds "Postcards from Orbit - Group 2.pptx"
// PLAYWRIGHT and CHROME as for presentation/film/capture.mjs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(process.argv[2] || path.join(HERE, "export", "canva"));
fs.mkdirSync(OUT, { recursive: true });

const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--allow-file-access-from-files"] });
const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const p = await ctx.newPage();
const problems = [];
p.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
p.on("console", (m) => { if (m.type() === "error") problems.push(`console: ${m.text()}`); });
await p.goto(`file://${path.join(HERE, "index.html")}?still#1`);
await p.waitForFunction(() => window.deckReady === true, null, { timeout: 60000 });
const count = await p.evaluate(() => window.deckCount);
const sheets = [];
for (let i = 1; i <= count; i++) {
  await p.evaluate((i) => window.deckGo(i), i);
  await p.waitForTimeout(800);
  const sheet = await p.evaluate(() => {
    const st = document.getElementById("stage").getBoundingClientRect(), k = st.width / 1920;
    const s = document.querySelector(".slide.current");
    const ids = new Map(), idOf = (el) => (ids.has(el) ? ids.get(el) : (ids.set(el, ids.size), ids.size - 1));
    const rgba = (c) => { const m = c.match(/[\d.]+/g).map(Number); return [m[0], m[1], m[2], m.length > 3 ? m[3] : 1]; };
    const opacityOf = (el) => { let o = 1; for (let e = el; e && e !== document.body; e = e.parentElement) o *= Number(getComputedStyle(e).opacity); return o; };
    const chars = [], range = document.createRange(), walk = document.createTreeWalker(s, NodeFilter.SHOW_TEXT);
    for (let n; (n = walk.nextNode()); ) {
      const el = n.parentElement;
      if (el.closest("aside.notes, script, style, .hint")) continue;
      if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
      const cs = getComputedStyle(el);
      let blk = el; while (blk !== s && getComputedStyle(blk).display === "inline") blk = blk.parentElement;
      const [r0, g0, b0, a0] = rgba(cs.color), alpha = a0 * opacityOf(el);
      if (alpha < 0.02) continue;
      const size = parseFloat(cs.fontSize);
      const style = { fam: cs.fontFamily.split(",")[0].replace(/["']/g, "").trim(), size, weight: Number(cs.fontWeight), italic: cs.fontStyle === "italic",
        color: [r0, g0, b0, Math.round(alpha * 1000) / 1000], ls: cs.letterSpacing === "normal" ? 0 : parseFloat(cs.letterSpacing),
        lh: cs.lineHeight === "normal" ? size * 1.2 : parseFloat(cs.lineHeight), align: getComputedStyle(blk).textAlign, upper: cs.textTransform === "uppercase" };
      for (let i = 0; i < n.data.length; i++) {
        range.setStart(n, i); range.setEnd(n, i + 1);
        const rs = range.getClientRects(); if (!rs.length) continue;
        const r = rs[0], white = /\s/.test(n.data[i]);
        if (white && r.width < 0.5) continue;
        chars.push({ ch: white ? " " : style.upper ? n.data[i].toUpperCase() : n.data[i], x: (r.left - st.left) / k, y: (r.top - st.top) / k, w: r.width / k, h: r.height / k, blk: idOf(blk), ...style });
      }
    }
    const a = s.querySelector("aside.notes");
    return { chars, notes: { who: a?.dataset.who || "", text: (a?.innerText || "").trim() }, title: (s.querySelector("h2, h1")?.textContent || "").replace(/\s+/g, " ").trim() };
  });
  await p.screenshot({ path: path.join(OUT, `sheet-${String(i).padStart(2, "0")}.png`) }); // the sheet as it is, to compare Canva's export with
  // the same sheet without its text: what Canva keeps as the slide's background
  await p.evaluate(() => {
    const hide = document.createElement("style"); hide.id = "canva-hide";
    hide.textContent = ".slide.current, .slide.current * { -webkit-text-fill-color: transparent !important; text-shadow: none !important; caret-color: transparent !important; } .slide.current .hint { display: none !important; }";
    document.head.appendChild(hide);
  });
  await p.waitForTimeout(100);
  const bg = path.join(OUT, `bg-${String(i).padStart(2, "0")}.png`);
  await p.screenshot({ path: bg });
  await p.evaluate(() => document.getElementById("canva-hide")?.remove());
  sheets.push({ n: i, bg: path.basename(bg), ...sheet });
}
fs.writeFileSync(path.join(OUT, "sheets.json"), JSON.stringify(sheets));
await b.close();
console.log(`${count} sheets: ${sheets.reduce((n, s) => n + s.chars.length, 0)} characters measured, backgrounds and sheets.json in ${OUT}${problems.length ? `\nproblems:\n${problems.join("\n")}` : ", no page error"}`);
if (problems.length) process.exitCode = 1;
