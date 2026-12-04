#!/usr/bin/env node
// Makes the sample run of the screens (public/orbit/demo-state.json) from the recorded rehearsal.
//   npm run orbit:sample
// With --real it makes the recording of the real campaign instead (public/orbit/real-state.json),
// from the campaign in data/ as it stands, with nothing replayed and no model called:
//   npm run orbit:real
// The public link opens on that one: real models, real buildings, real costs, read-only.
// The sample run is what the screens show with ?demo=1, or when the API does not answer: one
// campaign, opened finished and played once on request. It is not written by hand. This script replays the
// recording of the public data services (src/orbit/snapshots/recorded/) with the code of a real
// run and the stand-in models, then keeps two things: the state the API gave at the end, and the
// campaign's own public log, to which it adds only the pauses. So the sample run obeys the rules
// of the day by construction; run it again after every new recording (npm run orbit:record).
// No network, no key, no model call.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REAL = process.argv.includes("--real");
const OUT = path.join(ROOT, "public", "orbit", REAL ? "real-state.json" : "demo-state.json");
const tmp = REAL ? (process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, "data")) : fs.mkdtempSync(path.join(os.tmpdir(), "orbit-sample-"));

// The replay gets no key and none of the day's settings: it is the tested path, offline.
const clean = { ...process.env };
for (const k of ["ANTHROPIC_API_KEY", "ORBIT_OFFLINE", "ORBIT_REGIONS", "ORBIT_EVAL", "ORBIT_FIXTURES", "ORBIT_RECORD", "ORBIT_RECORDED", "ORBIT_MAX_CARDS", "DATA_DIR"]) delete clean[k];
const env = { ...clean, MOCK_LLM: "1", DATA_DIR: tmp };

console.log(REAL ? `Postcards from Orbit: recording the real campaign in ${path.relative(ROOT, tmp) || tmp}\n` : "Postcards from Orbit: making the sample run from the recorded rehearsal\n");
let last = REAL ? "cards proposed: waiting for a human" : "";
for (let i = 1; i <= 60 && !REAL; i++) {
  const r = spawnSync(process.execPath, [path.join("src", "orbit", "runner.js"), "--once", ...(i === 1 ? ["--new"] : [])], { cwd: ROOT, env, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 15 * 60 * 1000 });
  last = `${r.stdout || ""}${r.stderr || ""}`.trim().split("\n").pop() || "";
  console.log(`  replay ${String(i).padStart(2)}  ${last.slice(0, 150)}`);
  if (r.status !== 0 || /gave up|start a fresh one|budget stop|closed/.test(last)) throw new Error(`The replay stopped: ${last}`);
  if (/cards proposed: waiting for a human/.test(last)) break;
}
if (!/cards proposed: waiting for a human/.test(last)) throw new Error(`The replay did not reach the approval desk: ${last}`);

// The state, exactly as the API gives it for this campaign.
Object.assign(process.env, { DATA_DIR: tmp }, REAL ? {} : { MOCK_LLM: "1" });
for (const k of ["ORBIT_OFFLINE", "ORBIT_REGIONS", "ORBIT_FIXTURES", "ORBIT_RECORD", "ORBIT_RECORDED"]) delete process.env[k];
const { publicState } = await import("../src/orbit/http.js");
const state = JSON.parse(JSON.stringify(publicState()));
const db = JSON.parse(fs.readFileSync(path.join(tmp, "orbit", "orbit.json"), "utf8"));
const logged = fs.readFileSync(path.join(tmp, "orbit", "events.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((e) => e.kind !== "system");
// The log keeps every campaign of this folder: the last one starts at its last "campaign" line.
const events = logged.slice(Math.max(0, logged.findLastIndex((e) => e.kind === "campaign")));
const about = REAL ? {} : JSON.parse(fs.readFileSync(path.join(ROOT, "src", "orbit", "snapshots", "recorded", "about.json"), "utf8"));
if (REAL && (db.campaign.mock || db.campaign.recorded || db.campaign.fixtures)) throw new Error("The campaign in this folder is a rehearsal: only a campaign run with the real models is recorded as the real one.");
if (REAL && !state.approvals.length) throw new Error("The real campaign has not asked a person for approval yet: nothing to record.");

// Nothing of this machine or of this replay's process goes into a file the browser loads.
state.campaign.runner = null;
if (!REAL) state.campaign.id = "orb-sample";
state.counters.visits = 0;
for (const r of state.roofs) {
  r.visits = 0;
  r.feedback = null;
  delete r.tileUrl; // no server behind the sample: the screens ask the photo service for the same window
  if (r.tile) delete r.tile.file;
}
for (const c of state.cards) (c.visits = 0), (c.feedback = null);
const text = JSON.stringify(state);
for (const bad of [os.homedir(), tmp, os.tmpdir()]) if (bad && text.includes(bad)) throw new Error(`The state names a folder of this machine (${bad}).`);

// ---------- the script: the campaign's own log, with pauses ----------
const roofOf = new Map(state.roofs.map((r) => [r.id, r]));
const cardOfRoof = new Map(state.cards.map((c) => [c.roofId, c]));
const eur = (usd) => Math.round((usd / (state.spend.usd / state.spend.eur || 1.08)) * 1e4) / 1e4;

// One change of order. The register logs the refusals it makes while it reads a place before the
// line that says the place was scanned. On a screen the place comes first, then what was refused in it.
const ordered = [];
for (const e of events) {
  if (e.kind === "scan_area") {
    let at = ordered.length;
    while (at > 0 && ordered[at - 1].kind === "skipped" && roofOf.get(ordered[at - 1].ref)?.placeId === e.ref && !roofOf.get(ordered[at - 1].ref)?.inspection) at--;
    ordered.splice(at, 0, e);
  } else ordered.push(e);
}

// What the stand-in tally cost, spread over the steps: a look is charged when it is made, a card's
// text when it is written, and the explorer's own calls evenly over its lines. The total is the replay's.
const writerEach = state.cards.length ? (db.costs.byAgent?.["orbit-writer"] || 0) / state.cards.length : 0;
// The box's answers are charged on their own line (explorer:ask), each answer its share.
const ASKED = new Set(["ask", "answer", "answer_held", "ask_refused", "find_place"]);
const explorerLines = ordered.filter((e) => e.actor === "explorer" && !ASKED.has(e.kind)).length || 1;
const explorerEach = (db.costs.byAgent?.explorer || 0) / explorerLines;
const answers = ordered.filter((e) => e.kind === "answer" || e.kind === "answer_held").length || 1;
const askEach = (db.costs.byAgent?.["explorer:ask"] || 0) / answers;
const lookCost = (id) => Math.max(0, (db.costs.byRoof?.[id] || 0) - (cardOfRoof.has(id) ? writerEach : 0));

// The pauses follow the projector's camera: it needs about four seconds to fly to a roof and
// stay on it, and about ten to come down from the globe onto a place.
const PAUSE = { ask: 2.2, answer: 4.4, answer_held: 3.2, ask_refused: 3, find_place: 2.4, campaign: 2.5, look_place: 2, survey: 2.6, rank_places: 2.4, scan_area: 3, look_elsewhere: 3.6, inspect_roof: 4.4, estimate: 2.4, estimate_trees: 2.4, card_text: 1.8, propose_card: 2.6, request_approval: 3 };
const counters = { placesLooked: 0, placesScanned: 0, buildingsScanned: 0, roofsInspected: 0, cardsProposed: 0, cardsApproved: 0, skipped: 0, skippedByReason: {}, visits: 0, optOuts: 0 };
const suns = state.places.filter((p) => p.kind === "sun").map((p) => p.id);
const estates = state.places.filter((p) => p.kind === "estate").map((p) => p.id);
let usd = 0, sunsShown = false, afterScan = false, asked = false;
const script = [];
for (const e of ordered) {
  if (e.kind === "visit_built") continue; // the visits belong to the folder of a campaign, not to the sample
  const set = {};
  const roof = roofOf.get(e.ref);
  let wait = PAUSE[e.kind] ?? 2.4;
  if (e.actor === "explorer" && !ASKED.has(e.kind)) usd += explorerEach;
  if (e.kind === "answer" || e.kind === "answer_held") usd += askEach;
  if (e.kind === "campaign") set.campaign = { stage: "rank", status: "running", placeId: null };
  else if (e.kind === "look_place" && !sunsShown) (sunsShown = true), (set.showPlaces = suns), (counters.placesLooked = suns.length), (wait = 2.4);
  else if (e.kind === "survey") (set.showPlaces = estates), (counters.placesLooked = suns.length + estates.length);
  else if (e.kind === "scan_area") {
    const here = state.roofs.filter((r) => r.placeId === e.ref);
    // A place scanned because a person asked at the box, while the batch waits: the campaign still waits.
    set.campaign = asked ? { placeId: e.ref } : { stage: "scan", status: "running", placeId: e.ref };
    set.place = { [e.ref]: "scanned" };
    set.roofStage = Object.fromEntries(here.map((r) => [r.id, 1]));
    counters.placesScanned += 1;
    counters.buildingsScanned += here.length;
  } else if (e.kind === "skipped" && roof) {
    const looked = !!roof.inspection;
    if (looked) (set.campaign = { stage: "inspect" }), (counters.roofsInspected += 1), (usd += lookCost(roof.id));
    set.roofStage = { [roof.id]: 4 };
    counters.skipped += 1;
    const code = roof.skip?.code || "other";
    counters.skippedByReason[code] = (counters.skippedByReason[code] || 0) + 1;
    wait = looked ? 4.4 : 0.5;
  } else if (e.kind === "inspect_roof" && roof) (set.campaign = { stage: "inspect" }), (set.roofStage = { [roof.id]: 2 }), (counters.roofsInspected += 1), (usd += lookCost(roof.id));
  else if (e.kind === "estimate" && roof) {
    set.campaign = { stage: "estimate" };
    if (/^Estimate for /.test(e.summary)) set.roofStage = { [roof.id]: 3 };
    else wait = 1.6;
  } else if (e.kind === "card_text") (set.campaign = { stage: "card" }), (usd += writerEach);
  else if (e.kind === "propose_card" && roof) {
    const card = cardOfRoof.get(roof.id);
    if (!card) throw new Error(`The log proposes a card for ${roof.id}, the state has none.`);
    set.campaign = { stage: "card" };
    set.roofStage = { [roof.id]: 4 };
    set.showCards = [card.id];
    set.cardStatus = { [card.id]: "proposed" };
    counters.cardsProposed += 1;
  } else if (e.kind === "request_approval") {
    const a = state.approvals.find((x) => x.id === e.ref);
    if (!a) throw new Error(`The log asks for approval ${e.ref}, the state has none.`);
    asked = true;
    set.campaign = { stage: "awaiting_approval", status: "awaiting_approval" };
    set.showApprovals = [a.id];
    set.cardStatus = Object.fromEntries(a.cardIds.map((id) => [id, "awaiting_approval"]));
  }
  if (afterScan && e.kind === "skipped") wait = 6; // time to arrive over the place before its first refusal
  afterScan = e.kind === "scan_area";
  set.counters = JSON.parse(JSON.stringify(counters));
  set.spend = { usd: Math.round(usd * 1e5) / 1e5, eur: eur(usd) };
  // The real campaign keeps when each line was written; the sample run has no clock of its own.
  script.push({ wait, event: { actor: e.actor, kind: e.kind, summary: e.summary, ref: e.kind === "campaign" ? state.campaign.id : e.ref ?? "", ...(REAL && e.ts ? { ts: e.ts } : {}) }, set });
}

// The last step shows the state exactly as the API gave it.
const end = script.at(-1);
end.set.spend = { usd: state.spend.usd, eur: state.spend.eur };
const same = (a, b) => (a && typeof a === "object" ? Object.keys({ ...a, ...b }).every((k) => same(a[k], b?.[k])) : a === b);
for (const k of Object.keys(counters)) {
  if (!same(end.set.counters[k], state.counters[k])) throw new Error(`After the last step the script counts ${k} = ${JSON.stringify(end.set.counters[k])}, the campaign ${JSON.stringify(state.counters[k])}.`);
}
if (REAL ? !asked : end.event.kind !== "request_approval") throw new Error(REAL ? "The log of the real campaign has no request for approval." : `The script ends on ${end.event.kind}, not on the request for approval.`);

const seconds = Math.round(script.reduce((s, x) => s + x.wait, 0));
const realAbout = `The real campaign, recorded: what the public link opens on. Made by \`npm run orbit:real\` on ${new Date().toISOString().slice(0, 10)} from the campaign ${state.campaign.id} (started ${String(db.campaign.createdAt).slice(0, 10)}) and never edited by hand. \`state\` is what GET /api/orbit/state answered for it; \`script\` is its own public log with pauses added (about ${seconds} seconds), each step waits \`wait\` seconds, applies \`set\`, then shows \`event\`. One change of order: the line that says a place was scanned comes before the refusals made while reading it. Everything is real: the public data, the models' answers, the costs (spread over the steps by this script; the last step is the campaign's own total), the questions asked at the box. Nothing in it was approved, printed or posted: its batch waits for a person.`;
const sample = {
  _about: REAL ? realAbout : `The sample run of the screens: shown with ?demo=1, or when the API does not answer. Made by \`npm run orbit:sample\` on ${new Date().toISOString().slice(0, 10)} and never edited by hand. It is the recorded rehearsal (src/orbit/snapshots/recorded/, public data of ${String(about.recordedAt).slice(0, 10)}) replayed offline with the code of a real run. \`state\` is what GET /api/orbit/state answered when the cards reached the approval desk. \`script\` is the campaign's own public log with pauses added (about ${seconds} seconds a loop); each step waits \`wait\` seconds, applies \`set\` to what is visible, then shows \`event\`. One change of order: the line that says a place was scanned comes before the refusals made while reading it. Real: the world sun grid, the industrial areas, every building, outline, address, photo window and tree count, and every estimate, which code computed. Stand-in: the models. The inspector's verdicts come from the table of looks beside the recording, written after looking at each photo, and the costs are the stand-in tally, spread over the steps by this script. Nothing in it was approved, printed or posted.`,
  state,
  script,
};
fs.writeFileSync(OUT, `${JSON.stringify(sample)}\n`);
if (!REAL) fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n  ok    ${path.relative(ROOT, OUT)}: ${state.places.length} places, ${state.roofs.length} buildings, ${state.cards.length} card${state.cards.length === 1 ? "" : "s"}, ${script.length} steps, about ${seconds} seconds a loop, ${(fs.statSync(OUT).size / 1024).toFixed(0)} KB`);
