#!/usr/bin/env node
// The platform as a static site, for a public link (Vercel): every screen, on the sample run, read-only.
//
// No server stands behind it. Each screen then falls back by itself to the sample run
// (public/orbit/demo-state.json, a rehearsal on recorded real public data) and says so on screen:
// "Sample data (the API did not answer)". Nothing can be approved, sent or saved, and nothing of a
// real campaign (data/, kept on the laptop) is in it. vercel.json maps the app's own addresses
// (/orbit, /cards, /roof/<id>, /visit, /) onto these files and sends the same Content-Security-Policy
// as the app's server, so the screens ask the same photo services and nothing else.
//
//   node scripts/build-static.js [outDir]      default: dist (what vercel.json deploys)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUB = path.join(ROOT, "public");
const OUT = path.resolve(process.argv[2] || path.join(ROOT, "dist"));
const MARK = ".orbit-static";

// Only ever replace a folder this script made (or an empty one).
if (fs.existsSync(OUT)) {
  if (!fs.existsSync(path.join(OUT, MARK)) && fs.readdirSync(OUT).length) throw new Error(`${OUT} exists and was not made by this script: not touched.`);
  fs.rmSync(OUT, { recursive: true, force: true });
}
const ASSETS = path.join(OUT, "assets");
fs.mkdirSync(ASSETS, { recursive: true });
fs.writeFileSync(path.join(OUT, MARK), "made by scripts/build-static.js\n");

// What the Orbit screens load: /assets/orbit/*, /assets/common.js, /assets/fonts/* (the server maps /assets/ onto public/).
for (const part of ["orbit", "common.js", "fonts"]) fs.cpSync(path.join(PUB, part), path.join(ASSETS, part), { recursive: true, dereference: true });

// Each screen is marked as the public copy (STATIC_COPY in public/orbit/lib.js): it shows the sample run
// without first asking a server that is not there.
const MARKER = '<meta charset="utf-8">';
for (const f of fs.readdirSync(path.join(ASSETS, "orbit")).filter((f) => f.endsWith(".html"))) {
  const file = path.join(ASSETS, "orbit", f), text = fs.readFileSync(file, "utf8");
  if (text.split(MARKER).length !== 2) throw new Error(`${f}: expected one ${MARKER} to mark the page as the public copy.`);
  fs.writeFileSync(file, text.replace(MARKER, `${MARKER}\n<meta name="orbit-copy" content="static">`));
}

// The list of visits. The server adds `pages` (the visits' roofs that the campaign holds); here the campaign is the sample run.
const indexFile = path.join(ASSETS, "orbit", "visit", "index.json");
const shipped = JSON.parse(fs.readFileSync(indexFile, "utf8"));
const sample = JSON.parse(fs.readFileSync(path.join(PUB, "orbit", "demo-state.json"), "utf8")).state;
const held = new Set((sample.roofs || []).map((r) => r.id));
const sites = Array.isArray(shipped.sites) ? shipped.sites : [];
fs.writeFileSync(indexFile, JSON.stringify({ ...shipped, sites, pages: [...new Set(sites.map((s) => s.roofId).filter((id) => id && held.has(id)))] }));

// Not for search engines: the sample names real industrial buildings by their public register address.
fs.writeFileSync(path.join(OUT, "robots.txt"), "User-agent: *\nDisallow: /\n");

let files = 0, bytes = 0;
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else { files += 1; bytes += fs.statSync(p).size; } } };
walk(OUT);
console.log(`Static site: ${files} files, ${(bytes / 1e6).toFixed(1)} MB in ${path.relative(process.cwd(), OUT) || OUT}`);
