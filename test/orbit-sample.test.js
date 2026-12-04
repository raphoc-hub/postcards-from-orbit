// The sample run of the screens (public/orbit/demo-state.json: ?demo=1, or the API not answering).
// It is made by `npm run orbit:sample` from the recorded rehearsal and never written by hand.
// This file checks that what ships is that rehearsal, that every card in it obeys the rules of
// today's code (one roof, the recomputed estimate, the counted share, the text, the trees), that
// its script is the campaign's own log and ends on the state the API gave, and that nothing of
// the machine that made it is inside. If a rule changes and the sample is not made again, this
// fails. No network, no model.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

process.env.MOCK_LLM = "1";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const { cardProblems, oneBuilding, oneRoof, countedShare, RULES } = await import("../src/orbit/guards.js");
const { treeProblems } = await import("../src/orbit/trees.js");
const { treeSentence } = await import("../public/orbit/tree-plan.js");
const raw = fs.readFileSync(path.join(root, "public", "orbit", "demo-state.json"), "utf8");
const sample = JSON.parse(raw);
const { state, script } = sample;
const about = JSON.parse(fs.readFileSync(path.join(root, "src", "orbit", "snapshots", "recorded", "about.json"), "utf8"));
const roofOf = new Map(state.roofs.map((r) => [r.id, r]));
const carded = state.cards.map((c) => roofOf.get(c.roofId));

test("the sample run is the recorded rehearsal: the same places, the same cards, nothing approved", () => {
  assert.match(sample._about, /Made by `npm run orbit:sample`.*never edited by hand/);
  assert.ok(sample._about.includes(String(about.recordedAt).slice(0, 10)), "it names the day of the recording it was made from");
  assert.deepEqual(state.places.filter((p) => p.scanned).map((p) => p.name), about.placesScanned);
  assert.deepEqual(carded.map((r) => r.ref).sort(), [...about.cards].sort());
  assert.equal(state.campaign.stage, "awaiting_approval");
  assert.equal(state.campaign.mock, true, "it is marked as a rehearsal, never as a real run");
  assert.ok(state.cards.every((c) => c.status === "awaiting_approval"));
  assert.deepEqual([state.counters.cardsApproved, state.counters.visits, state.counters.optOuts], [0, 0, 0]);
});

test("every card of the sample run obeys today's rules: one roof, the code's own numbers, its trees", () => {
  assert.ok(carded.length >= RULES.batchAim);
  for (const r of carded) {
    assert.equal(r.polygons.length, 1, `${r.ref}: one outline`);
    assert.equal(oneBuilding(r).ok, true);
    assert.equal(oneRoof(r).ok, true);
    assert.ok(r.roofed.share >= RULES.minRoofedShare);
    assert.equal(r.inspection.existing_panels, "none");
    // Every check a real card passes, on the record the screens get. The one thing a public
    // record never holds is the path of the photo on the machine that fetched it.
    assert.deepEqual(cardProblems(r), ["No aerial photo."], r.ref);
    assert.equal(r.estimate.inputs.usable_fraction, countedShare(r).counted);
    assert.ok(r.tile?.bbox && !("file" in r.tile), `${r.ref}: the window of its photo, not a file`);
    // The register's address where it gives one (one of these roofs has none on record), and never a person's number.
    assert.ok(r.address === null || (typeof r.address === "string" && r.address.length > 8 && !/\d{8}[A-Z]/.test(r.address)), `${r.ref}: ${r.address}`);
    assert.ok(r.trees && r.trees.plot.ref === r.ref, `${r.ref}: the trees of its own plot`);
    assert.deepEqual(treeProblems(r.trees), []);
    assert.match(treeSentence(r.trees), /^Trees: /);
  }
  // A refusal always carries its reason, and a roof refused before any photo has none.
  const refused = state.roofs.filter((r) => r.status === "skipped");
  assert.ok(refused.length >= 20);
  for (const r of refused) assert.ok(r.skip?.code && r.skip.reason.length > 20, `${r.ref} was refused without a reason`);
  for (const r of refused.filter((x) => ["several_buildings", "open_ground", "small", "residential", "too_large"].includes(x.skip.code))) assert.equal(r.tile, null, `${r.ref}: refused before any photo`);
  for (const code of ["already_solar", "open_ground", "several_buildings"]) assert.ok(refused.some((r) => r.skip.code === code), `no roof refused as ${code}`);
  // Every building is refused, carded, or still waiting for a look (the campaign stops looking
  // once it has a batch); none is left half-way, and none waits with a look or an estimate on it.
  assert.deepEqual(state.roofs.filter((r) => !["skipped", "proposed", "candidate"].includes(r.status)).map((r) => [r.ref, r.status]), []);
  const waiting = state.roofs.filter((r) => r.status === "candidate");
  assert.ok(waiting.every((r) => !r.inspection && !r.estimate && !r.cardId && !r.tile));
  assert.equal(waiting.length + refused.length + carded.length, state.roofs.length);
});

test("nothing of the machine that made it is in the file", () => {
  for (const bad of ["/Users/", "/home/", "/private/", "/tmp/", "/var/folders", "file:", "tileUrl", "ANTHROPIC", "sk-ant"]) assert.ok(!raw.includes(bad), `the sample names ${bad}`);
  assert.equal(state.campaign.runner, null);
  assert.ok(state.roofs.every((r) => r.visits === 0 && r.feedback === null));
  assert.ok(raw.length < 400_000, `the sample weighs ${raw.length} bytes`);
});

test("the script is the campaign's own log, in order, and ends on the state the API gave", () => {
  assert.equal(script[0].event.kind, "campaign");
  assert.equal(script.at(-1).event.kind, "request_approval");
  assert.ok(!script.some((s) => ["visit_built", "system"].includes(s.event.kind)), "the visits belong to a campaign's folder, not to the sample");
  const loop = script.reduce((n, s) => n + s.wait, 0);
  assert.ok(script.every((s) => s.wait >= 0.4 && s.wait <= 8) && loop > 100 && loop < 260, `one loop lasts ${Math.round(loop)} s`);
  // Replayed step by step, as the projector does.
  const places = new Set(), scanned = new Set(), stage = {}, cards = new Set(), cardStatus = {}, approvals = new Set();
  let counters = null, usd = 0, campaign = {};
  for (const [i, s] of script.entries()) {
    const set = s.set, e = s.event;
    for (const id of set.showPlaces || []) places.add(id);
    for (const [id, st] of Object.entries(set.place || {})) {
      assert.ok(places.has(id), `step ${i}: ${id} is scanned before it was looked at`);
      if (st === "scanned") scanned.add(id);
    }
    for (const [id, n] of Object.entries(set.roofStage || {})) {
      const r = roofOf.get(id);
      assert.ok(r, `step ${i}: no building ${id}`);
      assert.ok(scanned.has(r.placeId), `step ${i}: ${r.ref} shows before its place was scanned`);
      assert.ok(n >= (stage[id] || 0), `step ${i}: ${r.ref} goes back a stage`);
      stage[id] = n;
    }
    for (const id of set.showCards || []) {
      const c = state.cards.find((x) => x.id === id);
      assert.ok(c && stage[c.roofId] === 4, `step ${i}: card ${id} before its roof was estimated`);
      cards.add(id);
    }
    Object.assign(cardStatus, set.cardStatus);
    for (const id of set.showApprovals || []) approvals.add(id);
    assert.ok(set.spend.usd >= usd - 1e-9, `step ${i}: the cost goes down`);
    usd = set.spend.usd;
    counters = set.counters;
    campaign = { ...campaign, ...set.campaign };
    // A line about a place, a building or an approval names one that exists.
    if (["look_place", "scan_area"].includes(e.kind)) assert.ok(state.places.some((p) => p.id === e.ref), `step ${i}: ${e.ref}`);
    if (["skipped", "inspect_roof", "estimate", "estimate_trees", "card_text", "propose_card"].includes(e.kind)) assert.ok(roofOf.has(e.ref), `step ${i}: ${e.kind} of ${e.ref}`);
    if (e.kind === "estimate_trees") assert.ok(e.summary.includes(treeSentence(roofOf.get(e.ref).trees).replace(/^Trees: /, "")), `step ${i}: the line about trees is the card's own sentence`);
    assert.ok(e.summary.length > 10 && e.actor);
  }
  // The end of the loop is the state.
  assert.deepEqual([...places].sort(), state.places.map((p) => p.id).sort());
  assert.deepEqual([...scanned].sort(), state.places.filter((p) => p.scanned).map((p) => p.id).sort());
  assert.deepEqual(Object.keys(stage).sort(), state.roofs.map((r) => r.id).sort());
  for (const r of state.roofs) assert.equal(stage[r.id], r.status === "candidate" ? 1 : 4, `${r.ref} (${r.status}) ends the loop at stage ${stage[r.id]}`);
  assert.deepEqual([...cards].sort(), state.cards.map((c) => c.id).sort());
  assert.ok(state.cards.every((c) => cardStatus[c.id] === "awaiting_approval"));
  assert.deepEqual([...approvals], state.approvals.map((a) => a.id));
  for (const k of Object.keys(state.counters)) assert.deepEqual(counters[k], state.counters[k], k);
  assert.deepEqual([usd, script.at(-1).set.spend.eur], [state.spend.usd, state.spend.eur]);
  assert.deepEqual([campaign.stage, campaign.status, campaign.placeId], [state.campaign.stage, state.campaign.status, state.campaign.placeId]);
  // The campaign's own decision to look somewhere else is one of the lines.
  assert.ok(script.some((s) => s.event.kind === "look_elsewhere" && s.event.actor === "runner" && /On to one more place\.$/.test(s.event.summary)));
});
