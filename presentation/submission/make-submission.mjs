// Renders the submission sheet (every link: code, report, film, deck, the live system) to PDF.
//   node presentation/submission/make-submission.mjs
// PLAYWRIGHT and CHROME as for presentation/film/capture.mjs. The links stay clickable in the PDF.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, "postcards-from-orbit-submission.pdf");
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--allow-file-access-from-files"] });
const p = await b.newPage();
const problems = [];
p.on("requestfailed", (r) => problems.push(`failed: ${r.url()}`));
p.on("console", (m) => { if (m.type() === "error") problems.push(m.text()); });
await p.goto(`file://${path.join(HERE, "submission.html")}`);
await p.evaluate(() => document.fonts.ready);
const links = await p.$$eval("a[href]", (as) => [...new Set(as.map((a) => a.href))]);
await p.pdf({ path: OUT, format: "A4", printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true, headerTemplate: "<span></span>",
  footerTemplate: `<div style="width:100%;padding:0 15mm;font:7px 'Helvetica';color:#6b7178;display:flex;justify-content:space-between"><span>Postcards from Orbit · Group 2 · ESADE, December 2026 · Submission</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>` });
await b.close();
const pdf = fs.readFileSync(OUT, "latin1");
const pages = (pdf.match(/\/Type\s*\/Page[^s]/g) || []).length;
const linked = (pdf.match(/\/URI\s*\(/g) || []).length;
fs.writeFileSync(path.join(HERE, "links.txt"), links.join("\n") + "\n");
console.log(`${path.relative(process.cwd(), OUT)}: ${pages} pages, ${links.length} links (${linked} link areas in the PDF); ${problems.length ? problems.join(" | ") : "no problems"}`);
