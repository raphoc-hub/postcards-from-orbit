#!/usr/bin/env node
// The platform as a static site, for a public link (Vercel): every screen, on the recorded runs, read-only.
//
// No server stands behind it. Each screen shows a recording made by code (RUNS in public/orbit/lib.js):
// the real campaign (real-state.json) by default, the sample run (demo-state.json) on ?run=sample, and
// says so on screen. Nothing can be approved, sent or saved, and nothing of the laptop's data/ is in it:
// only the recordings and the visits built for the real card, from the host's seed (below). vercel.json maps the app's own addresses
// (/orbit, /cards, /roof/<id>, /visit, /) onto these files and sends the same Content-Security-Policy
// as the app's server, so the screens ask the same photo services and nothing else.
//
//   node scripts/build-static.js [outDir]      default: dist (what vercel.json deploys)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { listVisitsIn, validVisitId, VISIT_FILES } from "../src/orbit/visit-list.js"; // Node alone: Vercel installs nothing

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

// The visits: the ones prepared by hand (public/orbit/visit/), and the ones code built for the real campaign's
// cards, taken from the host's seed (deploy/seed/orbit-sites/, written by `npm run orbit:seed`), as the app's
// server lists them (visitIndex in src/orbit/http.js): only a visit's own files, and none for a card a person
// rejected or code blocked. `pages`: the visits' roofs that the two recordings hold, so have a page (/roof/<id>).
const SEED_SITES = path.join(ROOT, "deploy", "seed", "orbit-sites");
const indexFile = path.join(ASSETS, "orbit", "visit", "index.json");
const shipped = JSON.parse(fs.readFileSync(indexFile, "utf8"));
const recorded = ["real-state.json", "demo-state.json"].map((f) => JSON.parse(fs.readFileSync(path.join(PUB, "orbit", f), "utf8")).state);
const off = new Set(recorded.flatMap((s) => (s.cards || []).filter((c) => ["rejected", "blocked"].includes(c.status)).map((c) => c.roofId)));
const sites = listVisitsIn(SEED_SITES, { shipped: Array.isArray(shipped.sites) ? shipped.sites : [] }).filter((s) => !(s.auto && off.has(s.roofId)));
for (const s of sites.filter((s) => s.auto && validVisitId(s.id))) {
  const to = path.join(ASSETS, "orbit", "visit", s.id);
  fs.mkdirSync(to, { recursive: true });
  for (const f of VISIT_FILES) if (fs.existsSync(path.join(SEED_SITES, s.id, f))) fs.copyFileSync(path.join(SEED_SITES, s.id, f), path.join(to, f));
}
const held = new Set(recorded.flatMap((s) => (s.roofs || []).map((r) => r.id)));
fs.writeFileSync(indexFile, JSON.stringify({ ...shipped, sites, pages: [...new Set(sites.map((s) => s.roofId).filter((id) => id && held.has(id)))] }));

// Not for search engines: the sample names real industrial buildings by their public register address.
fs.writeFileSync(path.join(OUT, "robots.txt"), "User-agent: *\nDisallow: /\n");

let files = 0, bytes = 0;
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else { files += 1; bytes += fs.statSync(p).size; } } };
walk(OUT);
console.log(`Static site: ${files} files, ${(bytes / 1e6).toFixed(1)} MB in ${path.relative(process.cwd(), OUT) || OUT}`);
