#!/usr/bin/env node
// Packs the campaign in data/ as the starting point of the public host (deploy/seed/).
//   npm run orbit:seed
// The host (scripts/orbit-host.js) copies it into its own data folder on its first start, so the
// live system opens on the real campaign: the same places, roofs, card, batch and questions as on
// the laptop, then lives on by itself. Only what the campaign needs travels: the register, its
// own log (from its first line), the runner's note, the photos and files the register points to,
// and the visits of its cards. Not the questions' file, the visits' or decisions' files, the
// held drafts of the box (the register keeps those for the team only), nor any key: keys are
// never in data/. Paths of this machine are written as @DATA_DIR@ and put back by the host.
// No network, no model call.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DATA = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, "data");
const OUT = path.resolve(process.argv[2] || path.join(ROOT, "deploy", "seed"));
const MARK = "@DATA_DIR@";

const db = JSON.parse(fs.readFileSync(path.join(DATA, "orbit", "orbit.json"), "utf8"));
const c = db.campaign || {};
if (!c.id) throw new Error("There is no campaign in data/ to pack.");
if (c.mock || c.recorded || c.fixtures) throw new Error("The campaign in data/ is a rehearsal: only a campaign run with the real models goes to the public host.");

// Only ever replace a folder this script made (or an empty one).
const STAMP = ".orbit-seed";
if (fs.existsSync(OUT)) {
  if (!fs.existsSync(path.join(OUT, STAMP)) && fs.readdirSync(OUT).length) throw new Error(`${OUT} exists and was not made by this script: not touched.`);
  fs.rmSync(OUT, { recursive: true, force: true });
}
fs.mkdirSync(path.join(OUT, "orbit"), { recursive: true });

// The register, without the box's held drafts, with this machine's paths written as the mark.
for (const a of db.asks || []) delete a.draft;
const files = new Set();
const text = JSON.stringify(db).replace(new RegExp(`${DATA.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(/[^"]*)?`, "g"), (whole, rest = "") => {
  if (rest) files.add(rest.slice(1));
  return `${MARK}${rest}`;
});
fs.writeFileSync(path.join(OUT, "orbit", "orbit.json"), text);

// The campaign's own public log, from its first line.
const lines = fs.readFileSync(path.join(DATA, "orbit", "events.jsonl"), "utf8").split("\n").filter(Boolean);
const start = lines.findLastIndex((l) => JSON.parse(l).kind === "campaign");
fs.writeFileSync(path.join(OUT, "orbit", "events.jsonl"), `${lines.slice(Math.max(0, start)).join("\n")}\n`);

// The runner's note: which campaign it runs, and how far each stage got.
const runner = JSON.parse(fs.readFileSync(path.join(DATA, "orbit-runner.json"), "utf8"));
if (runner.campaignId !== c.id) throw new Error(`The runner's note names ${runner.campaignId}, the register ${c.id}.`);
fs.writeFileSync(path.join(OUT, "orbit-runner.json"), `${JSON.stringify(runner, null, 2)}\n`);

// The files the register points to (photos read by the inspector, and the like).
let bytes = 0;
for (const rel of files) {
  const from = path.join(DATA, rel);
  if (!fs.existsSync(from) || !fs.statSync(from).isFile()) continue;
  fs.mkdirSync(path.dirname(path.join(OUT, rel)), { recursive: true });
  fs.copyFileSync(from, path.join(OUT, rel));
  bytes += fs.statSync(from).size;
}

// The visits built for this campaign's cards.
const sites = [];
for (const card of db.cards || []) {
  const from = path.join(DATA, "orbit-sites", card.roofId);
  if (!fs.existsSync(from)) continue;
  fs.cpSync(from, path.join(OUT, "orbit-sites", card.roofId), { recursive: true });
  sites.push(card.roofId);
}

// Nothing of this machine beyond the mark.
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
for (const f of walk(OUT).filter((f) => /\.(json|jsonl|html|txt)$/.test(f))) {
  const t = fs.readFileSync(f, "utf8");
  for (const bad of [os.homedir(), ROOT, DATA]) if (t.includes(bad)) throw new Error(`${path.relative(OUT, f)} names a folder of this machine (${bad}).`);
  if (/sk-ant-[A-Za-z0-9_-]{8}/.test(t)) throw new Error(`${path.relative(OUT, f)} holds something shaped like a key.`);
}
fs.writeFileSync(path.join(OUT, STAMP), `made by scripts/orbit-seed.js from campaign ${c.id} on ${new Date().toISOString()}\n`);
const all = walk(OUT);
const total = all.reduce((s, f) => s + fs.statSync(f).size, 0);
console.log(`Seed for the public host: campaign ${c.id} (${c.stage}), ${db.roofs.length} buildings, ${db.cards.length} card${db.cards.length === 1 ? "" : "s"}, ${files.size} files it points to (${(bytes / 1e6).toFixed(1)} MB), visits of ${sites.length} card${sites.length === 1 ? "" : "s"}; ${all.length} files, ${(total / 1e6).toFixed(1)} MB in ${path.relative(ROOT, OUT) || OUT}`);
