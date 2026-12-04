#!/usr/bin/env node
// Makes the recording that the offline rehearsal replays.
//   npm run orbit:record                    one rehearsal on live public data, recorded, then replayed offline to check it
//   npm run orbit:record -- --cache <dir>   start from an existing fetch cache (a DATA_DIR's orbit/cache) to spare the public services
// The rehearsal uses the stand-in models (no key, no model call) on the real public data of the
// day: the register, the aerial photos, the sun, the map. Every answer it uses is copied into
// src/orbit/snapshots/recorded/, so that a rehearsal with no network runs the very same code on
// the very same real buildings. The stand-in inspector cannot see: it answers only from
// looks.json in that folder, which a person fills in after looking at each photo. A roof that is
// not in it gets no card, so after a new recording, look at the new photos and add them.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RECORDED = path.join(ROOT, "src", "orbit", "snapshots", "recorded");
const KEEP = new Set(["looks.json", "about.json"]);
const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : ""; };

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-record-"));
const dirs = { live: path.join(tmp, "live"), rec: path.join(tmp, "rec"), replay: path.join(tmp, "replay") };
for (const d of Object.values(dirs)) fs.mkdirSync(d, { recursive: true });
if (arg("--cache")) fs.cpSync(path.resolve(arg("--cache")), path.join(dirs.live, "orbit", "cache"), { recursive: true });

// The runs get no key and none of the day's settings: they test the code on the tested path (Catalonia).
const clean = { ...process.env };
for (const k of ["ANTHROPIC_API_KEY", "ORBIT_OFFLINE", "ORBIT_REGIONS", "ORBIT_EVAL", "ORBIT_FIXTURES", "ORBIT_RECORD", "ORBIT_RECORDED", "DATA_DIR"]) delete clean[k];

// Steps a campaign until it waits for a person and has nothing left to build while it waits.
function rehearse(env, label) {
  let quiet = 0, last = "";
  for (let i = 1; i <= 60 && quiet < 2; i++) {
    const r = spawnSync(process.execPath, [path.join("src", "orbit", "runner.js"), "--once", ...(i === 1 ? ["--new"] : [])], { cwd: ROOT, env: { ...clean, MOCK_LLM: "1", ...env }, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 15 * 60 * 1000 });
    last = `${r.stdout || ""}${r.stderr || ""}`.trim().split("\n").pop() || "";
    console.log(`  ${label} ${String(i).padStart(2)}  ${last.slice(0, 150)}`);
    if (r.status !== 0 || /gave up|start a fresh one|budget stop/.test(last)) throw new Error(`${label} run stopped: ${last}`);
    quiet = /awaiting_approval: waiting for a human/.test(last) ? quiet + 1 : 0;
  }
  if (quiet < 2) throw new Error(`${label} run did not reach the approval desk in 60 steps: ${last}`);
  const db = JSON.parse(fs.readFileSync(path.join(env.DATA_DIR, "orbit", "orbit.json"), "utf8"));
  const roofOf = (id) => db.roofs.find((r) => r.id === id);
  return {
    db,
    places: db.places.filter((p) => p.scanned).map((p) => p.name),
    cards: db.cards.filter((c) => c.status === "awaiting_approval").map((c) => ({ ref: roofOf(c.roofId).ref, kwp: roofOf(c.roofId).estimate?.kwp, address: !!roofOf(c.roofId).address, trees: roofOf(c.roofId).trees ? [roofOf(c.roofId).trees.standing, roofOf(c.roofId).trees.planned.length] : null })).sort((a, b) => a.ref.localeCompare(b.ref)),
    visits: fs.existsSync(path.join(env.DATA_DIR, "orbit-sites")) ? fs.readdirSync(path.join(env.DATA_DIR, "orbit-sites")).filter((f) => !f.startsWith(".")).length : 0,
  };
}

console.log("Postcards from Orbit: recording a rehearsal on live public data\n");
const live = rehearse({ ORBIT_OFFLINE: "0", ORBIT_RECORD: dirs.rec, DATA_DIR: dirs.live }, "live  ");
if (!live.cards.length) throw new Error("The live rehearsal proposed no card: nothing worth recording. Look at the new photos and add them to looks.json.");

// Replace the old recording (the table of looks and the note stay).
fs.mkdirSync(RECORDED, { recursive: true });
for (const f of fs.readdirSync(RECORDED)) if (!KEEP.has(f)) fs.rmSync(path.join(RECORDED, f));
const files = fs.readdirSync(dirs.rec);
let bytes = 0;
for (const f of files) { fs.copyFileSync(path.join(dirs.rec, f), path.join(RECORDED, f)); bytes += fs.statSync(path.join(dirs.rec, f)).size; }
const byKind = {};
for (const f of files.filter((x) => !x.endsWith(".meta.json"))) { const k = f.replace(/-[0-9a-f]{20}\.\w+$/, ""); byKind[k] = (byKind[k] || 0) + 1; }
fs.writeFileSync(path.join(RECORDED, "about.json"), `${JSON.stringify({
  what: "The answers of the public data services to one rehearsal of Postcards from Orbit, kept so that a rehearsal with no network runs the same code on the same real buildings. Made by `npm run orbit:record`; file names are those of the fetch cache (kind, then a hash of the request).",
  recordedAt: new Date().toISOString(),
  run: "Stand-in models (MOCK_LLM=1), Catalonia, live public data. The stand-in inspector answered from looks.json and from nothing else.",
  placesScanned: live.places,
  cards: live.cards.map((c) => c.ref),
  answers: byKind,
  megabytes: Math.round(bytes / 1e5) / 10,
  sources: [
    "Spanish cadastre (D.G. del Catastro), INSPIRE buildings, building parts, addresses and cadastral parcels",
    "ICGC orthophoto, colour and colour-infrared, Institut Cartografic i Geologic de Catalunya, CC BY 4.0",
    "EU PVGIS v5.3, European Commission JRC",
    "Copernicus Sentinel-2 L2A via Earth Search (dates of the latest pass only)",
    "OpenStreetMap contributors (ODbL), via the Overpass API",
  ],
  limits: "A recording is the world on the day it was made. It never stands in for a real run: a campaign replayed from it is marked as a rehearsal and cannot be exported for post.",
}, null, 1)}\n`);
console.log(`\n  recorded ${files.length} files (${Math.round(bytes / 1e5) / 10} MB) into src/orbit/snapshots/recorded/`);

// The check: the same campaign must come out with the network refused.
const replay = rehearse({ ORBIT_RECORDED: RECORDED, DATA_DIR: dirs.replay }, "replay");
const same = JSON.stringify(live.cards) === JSON.stringify(replay.cards) && JSON.stringify(live.places) === JSON.stringify(replay.places) && live.visits === replay.visits;
console.log(`\n  live:   ${live.places.length} places scanned, ${live.cards.length} cards (${live.cards.map((c) => c.ref).join(", ")}), ${live.visits} visits`);
console.log(`  replay: ${replay.places.length} places scanned, ${replay.cards.length} cards, ${replay.visits} visits`);
fs.rmSync(tmp, { recursive: true, force: true });
if (!same) { console.error("\n  FAIL  the offline replay does not give the same campaign as the live run."); process.exit(1); }
console.log("\n  ok    the offline replay gives the same places, the same cards with the same figures and the same trees, and the same visits.");
