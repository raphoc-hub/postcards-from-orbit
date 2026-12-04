// Renders the group report to PDF and checks the brief's limit of four pages.
//   node presentation/report/make-report.mjs
// PLAYWRIGHT and CHROME as for presentation/film/capture.mjs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, "postcards-from-orbit-report.pdf");
const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--allow-file-access-from-files"] });
const p = await b.newPage();
const problems = [];
p.on("requestfailed", (r) => problems.push(`failed: ${r.url()}`));
p.on("console", (m) => { if (m.type() === "error") problems.push(m.text()); });
await p.goto(`file://${path.join(HERE, "report.html")}`);
await p.evaluate(() => document.fonts.ready);
await p.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth > 0));
await p.pdf({ path: OUT, format: "A4", printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true, headerTemplate: "<span></span>",
  footerTemplate: `<div style="width:100%;padding:0 15mm;font:7px 'Helvetica';color:#6b7178;display:flex;justify-content:space-between"><span>Postcards from Orbit · Group 2 · ESADE, December 2026</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>` });
await b.close();
const pages = (fs.readFileSync(OUT, "latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
console.log(`${path.relative(process.cwd(), OUT)}: ${pages} pages${pages > 4 ? " (OVER the limit of 4)" : ""}; ${problems.length ? problems.join(" | ") : "no problems"}`);
