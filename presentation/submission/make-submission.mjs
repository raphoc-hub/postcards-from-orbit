// Renders the submission sheet (every link: code, report, film, deck, the live system) to PDF, then one PDF
// with everything: the sheet, a page for the film (stills and its link), the report and the deck.
//   node presentation/submission/make-submission.mjs
// PLAYWRIGHT and CHROME as for presentation/film/capture.mjs. The merge is merge-all.py (Python, PyMuPDF).
// Render the report and the deck first (make-report.mjs, deck/export.mjs): they are taken as they are.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const SHEET = path.join(HERE, "postcards-from-orbit-submission.pdf");
const ALL = path.join(HERE, "postcards-from-orbit-everything.pdf");
const REPORT = path.join(HERE, "..", "report", "postcards-from-orbit-report.pdf");
const DECK = path.join(HERE, "..", "deck", "export", "postcards-from-orbit-deck.pdf");
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-submission-"));
const pagesOf = (file) => (fs.readFileSync(file, "latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
const footer = (what, numbered = true) => `<div style="width:100%;padding:0 15mm;font:7px 'Helvetica';color:#6b7178;display:flex;justify-content:space-between"><span>Postcards from Orbit · Group 2 · ESADE, December 2026 · ${what}</span>${numbered ? '<span><span class="pageNumber"></span> / <span class="totalPages"></span></span>' : ""}</div>`;

const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--allow-file-access-from-files"] });
const problems = [];
async function render(html, out, what, before, numbered = true) {
  const p = await b.newPage();
  p.on("requestfailed", (r) => problems.push(`${html}: failed ${r.url()}`));
  p.on("console", (m) => { if (m.type() === "error") problems.push(`${html}: ${m.text()}`); });
  await p.goto(`file://${path.join(HERE, html)}`);
  await p.evaluate(() => document.fonts.ready);
  await p.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
  if (before) await p.evaluate(before);
  const links = await p.$$eval("a[href]", (as) => [...new Set(as.map((a) => a.href))]);
  await p.pdf({ path: out, format: "A4", printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true, headerTemplate: "<span></span>", footerTemplate: footer(what, numbered) });
  await p.close();
  return links;
}

// 1. The sheet on its own (2 pages), and the list of its links for checking.
const links = await render("submission.html", SHEET, "Submission");
fs.writeFileSync(path.join(HERE, "links.txt"), links.join("\n") + "\n");
// 2. The film's page, and the sheet again with the contents of the whole PDF (page numbers from the parts).
const filmLinks = await render("film.html", path.join(TMP, "film.pdf"), "The demo film", null, false);
const sheetPages = pagesOf(SHEET), filmPages = pagesOf(path.join(TMP, "film.pdf")), reportPages = pagesOf(REPORT), deckPages = pagesOf(DECK);
const at = { film: sheetPages + 1, report: sheetPages + filmPages + 1, deck: sheetPages + filmPages + reportPages + 1 };
const span = (a, n) => (n === 1 ? `page ${a}` : `pages ${a} to ${a + n - 1}`);
const toc = { sheet: `this sheet, ${span(1, sheetPages)}`, film: `the film, ${span(at.film, filmPages)}`, report: `the report, ${span(at.report, reportPages)}`, deck: `the deck, ${span(at.deck, deckPages)}` };
await render("submission.html", path.join(TMP, "sheet-all.pdf"), "Submission", `(() => { document.body.classList.add("all"); const t = ${JSON.stringify(toc)}; for (const k in t) document.getElementById("toc-" + k).textContent = t[k]; })()`);
await b.close();
if (pagesOf(path.join(TMP, "sheet-all.pdf")) !== sheetPages) throw new Error("the contents line pushed the sheet onto another page");

// 3. One PDF: the sheet, the film, the report, the deck; bookmarks, and the contents line linked to its pages.
const plan = { out: ALL, parts: [
  { file: path.join(TMP, "sheet-all.pdf"), title: "Submission: every link" },
  { file: path.join(TMP, "film.pdf"), title: "The demo film (2 min 58 s)" },
  { file: REPORT, title: "Report (4 pages)" },
  { file: DECK, title: "Deck (21 sheets)" },
], toc: [[toc.film, at.film], [toc.report, at.report], [toc.deck, at.deck]] };
const m = spawnSync("python3", ["-I", path.join(HERE, "merge-all.py"), JSON.stringify(plan)], { encoding: "utf8" });
fs.rmSync(TMP, { recursive: true, force: true });
if (m.status !== 0) throw new Error(`merge-all.py: ${m.stderr || m.stdout}`);
console.log(`${path.relative(process.cwd(), SHEET)}: ${sheetPages} pages, ${links.length} links; ${problems.length ? problems.join(" | ") : "no problems"}`);
console.log(`${path.relative(process.cwd(), ALL)}: ${m.stdout.trim()} (film page links: ${filmLinks.length})`);
