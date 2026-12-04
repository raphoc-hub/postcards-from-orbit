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

// The demo film, to watch in a browser at /film (the light copy, already in the repository; the full one stays
// on the presenting laptop). Same-origin video only, as the security policy allows.
const FILM = path.join(ROOT, "presentation", "media", "postcards-from-orbit-film-light.mp4");
if (fs.existsSync(FILM)) {
  fs.mkdirSync(path.join(OUT, "film"), { recursive: true });
  fs.copyFileSync(FILM, path.join(OUT, "film", "postcards-from-orbit-film.mp4"));
  fs.writeFileSync(path.join(OUT, "film", "index.html"), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Postcards from Orbit · the demo film</title>
<style>
@font-face { font-family: "Barlow Condensed"; font-weight: 700; src: url("/assets/fonts/barlow-condensed-latin-700-normal.woff2") format("woff2"); }
@font-face { font-family: "IBM Plex Mono"; font-weight: 400; src: url("/assets/fonts/ibm-plex-mono-latin-400-normal.woff2") format("woff2"); }
html, body { margin: 0; background: #0d0f12; color: #e8eaec; font: 13px/1.5 "IBM Plex Mono", monospace; }
main { max-width: 1280px; margin: 0 auto; padding: 28px 24px 40px; }
h1 { font: 700 34px/1 "Barlow Condensed", sans-serif; text-transform: uppercase; letter-spacing: .01em; margin: 0 0 6px; }
.k { color: #e0408f; letter-spacing: .14em; text-transform: uppercase; font-size: 11px; margin-bottom: 8px; }
video { width: 100%; aspect-ratio: 16 / 9; background: #000; display: block; margin: 16px 0 12px; }
p { color: #a9aeb4; margin: 0 0 6px; } a { color: inherit; text-underline-offset: .2em; }
</style></head><body><main>
<div class="k">ESADE · AI Applications and Insights for Entrepreneurs · Group 2</div>
<h1>Postcards from Orbit · the demo film</h1>
<p>2 min 58 s, with sound. The live app, filmed on the real campaign of 4 December 2026; generated shots are labelled on screen.</p>
<video controls preload="metadata" playsinline src="/film/postcards-from-orbit-film.mp4"></video>
<p><a href="/film/postcards-from-orbit-film.mp4" download>Download the film (MP4, ${Math.round(fs.statSync(FILM).size / 1e6)} MB)</a> · <a href="/">The recorded app</a> · <a href="https://github.com/raphoc-hub/postcards-from-orbit">The code</a></p>
</main></body></html>
`);
}

// Not for search engines: the sample names real industrial buildings by their public register address.
fs.writeFileSync(path.join(OUT, "robots.txt"), "User-agent: *\nDisallow: /\n");

let files = 0, bytes = 0;
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else { files += 1; bytes += fs.statSync(p).size; } } };
walk(OUT);
console.log(`Static site: ${files} files, ${(bytes / 1e6).toFixed(1)} MB in ${path.relative(process.cwd(), OUT) || OUT}`);
