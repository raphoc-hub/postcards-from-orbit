// Exports the deck: one picture of every sheet in its finished state, a PDF of the sheets, and a PDF of the
// speaker's script (each sheet small, with its notes). Opens index.html straight from the disk, as in class.
//
//   node presentation/deck/export.mjs [outDir]          default: presentation/deck/export
// PLAYWRIGHT and CHROME as for presentation/film/capture.mjs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(process.argv[2] || path.join(HERE, "export"));
fs.mkdirSync(path.join(OUT, "sheets"), { recursive: true });
const url = `file://${path.join(HERE, "index.html")}`;

const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--allow-file-access-from-files", "--autoplay-policy=no-user-gesture-required"] });
const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
const p = await ctx.newPage();
const problems = [];
p.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
p.on("console", (m) => { if (m.type() === "error") problems.push(`console: ${m.text()}`); });
// Chrome reads a large video in pieces and aborts the pieces it no longer needs: that is not a fault.
p.on("requestfailed", (r) => { if (!(/\.mp4$/.test(r.url()) && r.failure()?.errorText === "net::ERR_ABORTED")) problems.push(`failed: ${r.url()} ${r.failure()?.errorText || ""}`); });
await p.goto(`${url}?still#1`);
await p.waitForFunction(() => window.deckReady === true, null, { timeout: 60000 });
const count = await p.evaluate(() => window.deckCount);
const sheets = [];
for (let i = 1; i <= count; i++) {
  await p.evaluate((i) => window.deckGo(i), i);
  await p.waitForTimeout(700);
  const file = path.join(OUT, "sheets", `sheet-${String(i).padStart(2, "0")}.png`);
  await p.screenshot({ path: file });
  const notes = await p.evaluate(() => { const s = document.querySelector(".slide.current"); const a = s.querySelector("aside.notes"); return { who: a?.dataset.who || "", text: a?.textContent.trim() || "", title: (s.querySelector("h2, h1")?.textContent || s.dataset.title || "").replace(/\s+/g, " ").trim() }; });
  sheets.push({ file, ...notes });
}
// A sheet with text that runs out of its box is a fault: find any.
const overflow = [];
for (let i = 1; i <= count; i++) {
  await p.evaluate((i) => window.deckGo(i), i);
  await p.waitForTimeout(150);
  const o = await p.evaluate(() => {
    const s = document.querySelector(".slide.current"), out = [];
    const st = document.getElementById("stage").getBoundingClientRect(), k = st.width / 1920;
    // The footer's highest line: nothing on the sheet may come within 16 px of it.
    const foot = s.querySelector(".foot");
    const footTop = foot && !s.classList.contains("film") ? Math.min(...[...foot.children].map((c) => (c.getBoundingClientRect().top - st.top) / k)) : 1080;
    for (const el of s.querySelectorAll("h1, h2, h3, p, td, th, pre, .fig, .box, .lab, .pic, .cv, table, .what")) {
      if (foot && foot.contains(el)) continue;
      const r = el.getBoundingClientRect(), bottom = (r.bottom - st.top) / k, right = (r.right - st.left) / k;
      if (el.scrollWidth > el.clientWidth + 2 && getComputedStyle(el).overflow !== "visible") out.push(`${el.tagName} wider than its box: ${el.textContent.slice(0, 40)}`);
      if (bottom > 1040 || right > 1880) out.push(`${el.tagName} past the sheet's edge (${Math.round(right)}, ${Math.round(bottom)}): ${el.textContent.trim().slice(0, 50)}`);
      else if (bottom > footTop - 16 && !el.closest(".cover-text")) out.push(`${el.tagName} touches the footer (${Math.round(bottom)} > ${Math.round(footTop - 16)}): ${el.textContent.trim().slice(0, 50)}`);
    }
    return out;
  });
  if (o.length) overflow.push(`sheet ${i}: ${o.slice(0, 4).join(" | ")}`);
}
await ctx.close();

// The sheets as one PDF, one sheet a page.
const img = (f) => `data:image/png;base64,${fs.readFileSync(f).toString("base64")}`;
const pdf = await b.newPage();
await pdf.setContent(`<style>@page{size:1920px 1080px;margin:0}body{margin:0}img{display:block;width:1920px;height:1080px;page-break-after:always}</style>${sheets.map((s) => `<img src="${img(s.file)}">`).join("")}`);
await pdf.pdf({ path: path.join(OUT, "postcards-from-orbit-deck.pdf"), width: "1920px", height: "1080px", printBackground: true });
// The speaker's script: A4, each sheet small with its notes.
const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const fonts = path.join(HERE, "fonts");
await pdf.setContent(`<style>@font-face{font-family:Plex;src:url(file://${fonts}/ibm-plex-sans-latin-400-normal.woff2)}@font-face{font-family:Barlow;font-weight:700;src:url(file://${fonts}/barlow-condensed-latin-700-normal.woff2)}
@page{size:A4;margin:16mm 16mm}body{font:10.5pt/1.5 Plex,sans-serif;color:#101418}h1{font:700 26pt/1 Barlow,sans-serif;text-transform:uppercase;margin:0 0 4mm}.s{display:grid;grid-template-columns:72mm 1fr;gap:6mm;padding:4mm 0;border-top:0.4mm solid #101418;page-break-inside:avoid}.s img{width:72mm;display:block;border:0.2mm solid #999}.w{font:700 11pt Barlow,sans-serif;text-transform:uppercase;letter-spacing:.06em;color:#c2187a;margin-bottom:1.5mm}.t{white-space:pre-line}</style>
<h1>Postcards from Orbit · speaker's script</h1><p style="margin:0 0 5mm">15 minutes, four speakers. Names in brackets are to be filled in. Times are a plan, not a rule.</p>
${sheets.map((s, i) => `<div class="s"><img src="${img(s.file)}"><div><div class="w">${i + 1} · ${esc(s.who)}</div><div class="t">${esc(s.text)}</div></div></div>`).join("")}`);
await pdf.waitForTimeout(500);
await pdf.pdf({ path: path.join(OUT, "postcards-from-orbit-script.pdf"), format: "A4", printBackground: true });
await b.close();
console.log(`${count} sheets in ${path.relative(process.cwd(), OUT)}; ${problems.length} page problems${problems.length ? ": " + [...new Set(problems)].slice(0, 5).join(" | ") : ""}`);
console.log(overflow.length ? `text out of place:\n${overflow.join("\n")}` : "no text out of place");
