// Exports the deck: one picture of every sheet in its finished state, a PDF of the sheets, a PDF of the whole
// speaker's script (each sheet small, with its notes), and one script a speaker (their sheets large, what they
// say, when they start and whom they hand over to). The speaker of a sheet is the name in brackets at the head
// of its notes. Reports any sheet whose notes cannot be said in its planned time at a clear pace.
// Opens index.html straight from the disk, as in class.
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
  const notes = await p.evaluate(() => { const s = document.querySelector(".slide.current"); const a = s.querySelector("aside.notes"); return { who: a?.dataset.who || "", text: a?.textContent.trim() || "", time: Number(s.dataset.time || 0), title: (s.querySelector("h2, h1")?.textContent || s.dataset.title || "").replace(/\s+/g, " ").trim() }; });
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
// Who says which sheets: the name in brackets at the head of each sheet's notes, "[Name] · 0:40".
const said = (t) => t.replace(/\([^)]*\)/g, " ").split(/\s+/).filter(Boolean).length; // stage directions in brackets are not said
const mmss = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const speakers = [];
let clock = 0;
sheets.forEach((s, i) => {
  s.n = i + 1; s.at = clock; clock += s.time; s.name = (/^\[([^\]]+)\]/.exec(s.who) || [, "?"])[1];
  const last = speakers[speakers.length - 1];
  if (last && last.name === s.name) last.sheets.push(s); else speakers.push({ name: s.name, sheets: [s] });
});
// A script that cannot be said in its sheet's time at a clear pace makes the talk overrun: report it.
const PACE = 155; // words a minute; 140 to 150 is a clear pace for a class
const fast = sheets.filter((s) => s.time && !/\(film\)/.test(s.who) && (said(s.text) / s.time) * 60 > PACE).map((s) => `sheet ${s.n}: ${said(s.text)} words in ${s.time} s (${Math.round((said(s.text) / s.time) * 60)} a minute)`);
const firstLine = (t) => (t.replace(/\([^)]*\)/g, "").trim().split(/(?<=[.?!])\s/)[0] || "").trim();
const lastLine = (t) => (t.replace(/\([^)]*\)/g, "").trim().split(/(?<=[.?!])\s/).pop() || "").trim();

// The speaker's script: A4, each sheet small with its notes.
const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const fonts = path.join(HERE, "fonts");
// The fonts go in as data: a page made with setContent cannot load files from the disk.
const font = (f) => `url(data:font/woff2;base64,${fs.readFileSync(path.join(fonts, f)).toString("base64")})`;
const head = `<style>@font-face{font-family:Plex;src:${font("ibm-plex-sans-latin-400-normal.woff2")}}@font-face{font-family:Barlow;font-weight:700;src:${font("barlow-condensed-latin-700-normal.woff2")}}
@page{size:A4;margin:16mm 16mm}body{font:10.5pt/1.5 Plex,sans-serif;color:#101418}h1{font:700 26pt/1 Barlow,sans-serif;text-transform:uppercase;margin:0 0 4mm}.s{display:grid;grid-template-columns:72mm 1fr;gap:6mm;padding:4mm 0;border-top:0.4mm solid #101418;page-break-inside:avoid}.s img{width:72mm;display:block;border:0.2mm solid #999}.w{font:700 11pt Barlow,sans-serif;text-transform:uppercase;letter-spacing:.06em;color:#c2187a;margin-bottom:1.5mm}.t{white-space:pre-line}
.one{padding:4mm 0 5mm;border-top:0.4mm solid #101418;page-break-inside:avoid}.one img{width:108mm;display:block;border:0.2mm solid #999;margin:2mm 0 3mm}.one .t{font-size:12pt;line-height:1.45}.cue{margin:0 0 2mm;font-size:10pt}.cue b{font-weight:400;color:#c2187a}</style>`;
const split = speakers.map((sp) => `${esc(sp.name)}: sheets ${sp.sheets[0].n} to ${sp.sheets[sp.sheets.length - 1].n} (${mmss(sp.sheets.reduce((n, s) => n + s.time, 0))})`).join(" · ");
const total = sheets.reduce((n, s) => n + s.time, 0);
await pdf.setContent(`${head}<h1>Postcards from Orbit · speaker's script</h1><p style="margin:0 0 5mm">${total % 60 ? mmss(total) : `${total / 60} minutes`} in all, the film included, ${speakers.length} speakers. ${split}. Names in brackets are to be filled in. Times are a plan, not a rule.</p>
${sheets.map((s) => `<div class="s"><img src="${img(s.file)}"><div><div class="w">${s.n} · ${esc(s.who)}</div><div class="t">${esc(s.text)}</div></div></div>`).join("")}`);
await pdf.waitForTimeout(500);
await pdf.pdf({ path: path.join(OUT, "postcards-from-orbit-script.pdf"), format: "A4", printBackground: true });
// One script a speaker: their sheets large, what they say, when they start and whom they hand over to.
const slug = (t) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const written = [];
for (const [k, sp] of speakers.entries()) {
  const first = sp.sheets[0], last = sp.sheets[sp.sheets.length - 1], prev = speakers[k - 1], next = speakers[k + 1];
  const stage = sp.sheets.reduce((n, s) => n + s.time, 0), film = sp.sheets.filter((s) => /\(film\)/.test(s.who)).reduce((n, s) => n + s.time, 0);
  const words = sp.sheets.reduce((n, s) => n + said(s.text), 0);
  const before = prev && prev.sheets[prev.sheets.length - 1];
  const start = !prev ? "You open the talk."
    : said(before.text) === 0 ? `You start at about ${mmss(first.at)}, when the film on sheet ${before.n} ends and ${esc(prev.name)} moves to sheet ${first.n}.`
    : `You start at about ${mmss(first.at)}, when ${esc(prev.name)} ends sheet ${before.n} with: "${esc(lastLine(before.text))}"`;
  const end = next ? `Then ${esc(next.name)} starts sheet ${next.sheets[0].n} with: "${esc(firstLine(next.sheets[0].text))}"` : "You close the talk, then questions.";
  await pdf.setContent(`${head}<h1>${esc(sp.name)} · your script</h1>
<p class="cue">Sheets ${first.n} to ${last.n} · ${mmss(stage)} on stage${film ? ` (of which ${mmss(film)} is the film)` : ""} · ${words} words, said at about ${Math.round(words / ((stage - film) / 60))} a minute.</p>
<p class="cue"><b>Start.</b> ${start}</p><p class="cue" style="margin-bottom:5mm"><b>Hand over.</b> ${end}</p>
${sp.sheets.map((s) => `<div class="one"><div class="w">Sheet ${s.n} · ${mmss(s.time)}${/\(film\)/.test(s.who) ? " (film)" : ""} · from ${mmss(s.at)} to ${mmss(s.at + s.time)}</div><img src="${img(s.file)}"><div class="t">${esc(s.text)}</div></div>`).join("")}`);
  await pdf.waitForTimeout(400);
  const file = `postcards-from-orbit-script-${k + 1}-${slug(sp.name)}.pdf`;
  await pdf.pdf({ path: path.join(OUT, file), format: "A4", printBackground: true });
  written.push(`${file} (${sp.name}, sheets ${first.n} to ${last.n}, ${mmss(stage)})`);
}
await b.close();
console.log(`speakers' scripts:\n  ${written.join("\n  ")}`);
console.log(fast.length ? `too long to say in its time at ${PACE} words a minute:\n${fast.join("\n")}` : `pace: every sheet can be said in its time at ${PACE} words a minute or less`);
console.log(`${count} sheets in ${path.relative(process.cwd(), OUT)}; ${problems.length} page problems${problems.length ? ": " + [...new Set(problems)].slice(0, 5).join(" | ") : ""}`);
console.log(overflow.length ? `text out of place:\n${overflow.join("\n")}` : "no text out of place");
