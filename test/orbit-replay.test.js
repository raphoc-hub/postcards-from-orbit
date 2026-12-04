// The offline rehearsal replays a recording of the public data services' real answers
// (src/orbit/snapshots/recorded/, made by `npm run orbit:record`). It runs the very code of a
// live run on real buildings; the invented buildings of the other tests are not used here.
// This file checks: a recorded request is answered from the recording, a request that was not
// recorded fails in plain words and nothing is fetched; the whole rehearsal gives the cards the
// recording's own note lists; every card is about one real roof with its own recorded photo and
// a look on record; the trees of every card's plot, read off the recorded infrared photo, are the
// ones a person counted on it, and stand in its visit; and a rehearsal can never be exported for
// post. No network, no model.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-replay-"));
process.env.DATA_DIR = dir;
process.env.MOCK_LLM = "1";
for (const k of ["ORBIT_OFFLINE", "ORBIT_FIXTURES", "ORBIT_REGIONS", "ORBIT_EVAL", "ORBIT_RECORD", "ORBIT_RECORDED", "ORBIT_MAX_CARDS"]) delete process.env[k];

const sources = await import("../src/orbit/sources.js");
const { RECORDED, OFILES, FIXTURES } = await import("../src/orbit/paths.js");
const { oneBuilding, oneRoof, cardProblems, exportable, RULES } = await import("../src/orbit/guards.js");
const { connectOrbit } = await import("../src/mcp/client.js");
const { step } = await import("../src/orbit/runner.js");
const { readJSON, appendJSONL } = await import("../src/store.js");
const { treeProblems } = await import("../src/orbit/trees.js");
const { treeSentence } = await import("../public/orbit/tree-plan.js");
const { renderCard, treeNote } = await import("../src/orbit/card.js");
const { VISIT_FILES } = await import("../src/orbit/visit-build.js");
const { buildMesh } = await import("../public/orbit/twin.js");
// A point in a ring, the four corners of every block of panels of a plan (metres), every string of a record.
const within = (r, x, z) => r.reduce((c, a, i) => {
  const b = r[(i + 1) % r.length];
  return (a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0] ? !c : c;
}, false);
const corners = (plan) => plan.blocks.flatMap(([x, z]) => {
  const c = Math.cos(plan.angle), s = Math.sin(plan.angle);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + (a * plan.pw * c - b * plan.ph * s) / 2, z + (a * plan.pw * s + b * plan.ph * c) / 2]);
});
const strings = (o) => (typeof o === "string" ? [o] : o && typeof o === "object" ? Object.values(o).flatMap(strings) : []);
// The trees standing on each card's plot in the recorded infrared photo. Each plot was looked at
// on 3 Dec 2026 with a ring drawn on every crown the code counts (docs/design/trees/plot-*.jpg):
// every ring sits on a crown and no lawn or hedge is ringed. Where large crowns touch (the
// car-park rows of the two big plots) the split into trees is the code's, good to a few trees,
// which is why the sentence on the card says "about" for a count above five.
const STANDING = { "6886503CF4568F": 30, "6886502CF4568F": 28, "6886504CF4568F": 2, "7462910DF2776A": 1, "6582507CF4568S": 2, "6582505CF4568S": 3 };

const about = JSON.parse(fs.readFileSync(path.join(RECORDED, "about.json"), "utf8"));
const looks = JSON.parse(fs.readFileSync(path.join(RECORDED, "looks.json"), "utf8"));
const reg = await connectOrbit();
after(async () => {
  await reg.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
const db = () => readJSON(OFILES.db, {});

test("offline with no test buildings named, the data comes from the recording and from nowhere else", async () => {
  assert.equal(FIXTURES, "", "no invented buildings in this run");
  assert.equal(sources.isOffline(), true);
  assert.equal(sources.usesFixtures(), false);
  assert.equal(sources.replays(), true);
  assert.ok(about.cards.length >= RULES.batchAim, "the recording holds a batch worth a person's time");
  // A request the recorded run made is answered from the recording.
  const known = await sources.fetchAddress(about.cards[0]);
  assert.ok(!known.error, known.error);
  // A request it never made is not fetched: it fails, and says why.
  const unknown = await sources.fetchAddress("0000000AA0000A");
  assert.equal(unknown.address, null);
  assert.match(unknown.error, /Offline: the recording holds no answer from [\w.-]+ for this request\./);
  await assert.rejects(sources.fetchBuildings({ minLat: 10, minLon: 10, maxLat: 10.005, maxLon: 10.005 }), /the recording holds no answer/);
});

test("the recorded rehearsal, replayed: the same cards, each about one real roof that somebody looked at", async () => {
  const sites = () => (fs.existsSync(OFILES.sites) ? fs.readdirSync(OFILES.sites).filter((f) => !f.startsWith(".")).length : 0);
  for (let i = 0; i < 45; i++) {
    await step(reg);
    const d = db();
    if (d.campaign?.stage === "awaiting_approval" && sites() >= d.cards.length) break;
  }
  const d = db();
  assert.equal(d.campaign.stage, "awaiting_approval");
  assert.equal(d.campaign.mock, true);
  assert.equal(d.campaign.fixtures, false);
  assert.equal(d.campaign.recorded, true, "the campaign knows it is a replay");
  const roofOf = (id) => d.roofs.find((r) => r.id === id);
  const carded = d.cards.map((c) => roofOf(c.roofId));
  assert.deepEqual(carded.map((r) => r.ref).sort(), [...about.cards].sort(), "the cards the recording's note lists");
  assert.deepEqual(d.places.filter((p) => p.scanned).map((p) => p.name), about.placesScanned);
  for (const r of carded) {
    assert.ok(!/^FX/.test(r.ref), `${r.ref} is an invented building`);
    assert.equal(r.polygons.length, 1, `${r.ref}: one roof`);
    assert.equal(oneBuilding(r).ok, true);
    assert.ok(r.roofed && r.roofed.share >= RULES.minRoofedShare, `${r.ref}: the register's parts roof ${r.roofed?.share} of its outline`);
    assert.equal(oneRoof(r).ok, true);
    assert.ok(r.tile?.file.startsWith(RECORDED) && fs.statSync(r.tile.file).size > 20000, `${r.ref}: its own recorded photo`);
    assert.ok(looks[r.ref], `${r.ref}: a look on record`);
    assert.equal(looks[r.ref].existing_panels, "none");
    assert.equal(r.inspection.existing_panels, "none");
    assert.deepEqual(cardProblems(r), [], `${r.ref}: the card stands`);
    assert.ok(fs.existsSync(path.join(OFILES.sites, r.id, "visit.json")), `${r.ref}: its visit was built while it waits for a person`);
    // The trees of its plot: read by code from the recorded infrared photo, on the plot the
    // register lists under the building's own reference.
    assert.ok(r.trees, `${r.ref}: its plot's trees were read (${r.treesNote || "no note"})`);
    assert.equal(r.trees.plot.ref, r.ref);
    assert.ok(r.trees.plot.areaM2 > r.areaM2, `${r.ref}: the plot (${r.trees.plot.areaM2} m2) is larger than the roof on it`);
    assert.ok(r.trees.plot.openM2 > 0 && r.trees.plot.openM2 < r.trees.plot.areaM2);
    assert.equal(r.trees.standing, STANDING[r.ref], `${r.ref}: the trees a person counted on the photo`);
    assert.deepEqual(treeProblems(r.trees), []);
    // On these six plots the rule finds no free strip, and says why: each is built up to its
    // lanes or planted already. (It does propose lines on real plots with open yards: three of the
    // 66 whole plots of these two estates, see docs/design/trees/.)
    assert.deepEqual(r.trees.planned, [], `${r.ref}: no new tree is proposed on a plot with no room`);
    assert.match(treeSentence(r.trees), /No new line is proposed: \S/);
    const html = renderCard(r, { tileHref: "tile.jpg", roofUrl: "http://localhost:3000/roof/x" });
    assert.deepEqual(cardProblems(r, { html }), []);
    assert.ok(html.replace(/<[^>]+>/g, " ").includes(treeNote(r)), `${r.ref}: the card carries the sentence about its trees`);
    // Its visit: the real trees of the block stand in the model, and none is added.
    const twin = JSON.parse(fs.readFileSync(path.join(OFILES.sites, r.id, "twin.json"), "utf8"));
    assert.ok(twin.trees.length >= 150, `${r.ref}: ${twin.trees.length} trees stand in its visit`);
    assert.ok(twin.trees.every((t) => t[5] === 0 && Math.abs(t[0]) < 280 && Math.abs(t[1]) < 280 && t[3] >= 1.5 && t[3] <= 4.2));
    const visit = JSON.parse(fs.readFileSync(path.join(OFILES.sites, r.id, "visit.json"), "utf8"));
    assert.match(visit.source.trees, /trees stand in the model where the infrared photo shows a crown/);
    // The visit itself: only its six files, light enough to open on a phone, the panels of the
    // estimate and no others, every block on the one roof, and plain words on how it was made.
    const d = path.join(OFILES.sites, r.id);
    assert.deepEqual(fs.readdirSync(d).filter((f) => !f.startsWith(".")).sort(), [...VISIT_FILES].sort(), `${r.ref}: only the six files`);
    assert.deepEqual([visit.roofId, visit.placeId, visit.auto, visit.nodes, visit.source.cadastreRef], [r.id, r.placeId, true, [], r.ref]);
    assert.equal(twin.plan.outline.length, 1, `${r.ref}: the plan is drawn on one outline`);
    assert.equal(twin.plan.usable, r.estimate.assumptions.usable_fraction);
    assert.ok(Math.abs(twin.plan.drawnShare - twin.plan.usable) <= 0.01, `${r.ref}: drew ${twin.plan.drawnShare}, the estimate assumes ${twin.plan.usable}`);
    assert.ok(twin.plan.blocks.length >= 50, `${r.ref}: ${twin.plan.blocks.length} blocks of panels`);
    for (const c of corners(twin.plan)) assert.ok(within(twin.plan.outline[0], c[0], c[1]), `${r.ref}: a block is off the roof`);
    assert.ok(twin.parts.length >= 50 && twin.parts.some((p) => p.id.startsWith(`${r.ref}_`)));
    assert.match(visit.aboveDisclosure, /Real: .*Estimated: .*Drawn by rule/s);
    for (const str of strings(visit)) assert.doesNotMatch(str, /generated/i);
    const bytes = fs.readdirSync(d).reduce((sum, f) => sum + fs.statSync(path.join(d, f)).size, 0);
    assert.ok(bytes > 500000 && bytes < 3000000, `${r.ref}: its visit weighs ${(bytes / 1e6).toFixed(2)} MB`);
    assert.ok(buildMesh(twin).every(Number.isFinite));
  }
  // The refusals are real ones: roofs that carry panels, sites with yards, entries of several buildings.
  const refused = new Set(d.roofs.filter((r) => r.status === "skipped").map((r) => r.skip.code));
  for (const code of ["already_solar", "open_ground", "several_buildings"]) assert.ok(refused.has(code), `no roof refused as ${code}`);
  for (const r of d.roofs.filter((x) => x.skip?.code === "already_solar")) assert.notEqual(looks[r.ref]?.existing_panels, "none", `${r.ref} refused for panels nobody saw`);
  for (const r of d.roofs.filter((x) => ["several_buildings", "open_ground"].includes(x.skip?.code))) assert.equal(r.tile, undefined, `${r.ref}: refused before any photo`);
  // One place did not give a batch, so the campaign went on to another by itself.
  assert.ok(d.places.filter((p) => p.scanned).length >= 2);
  assert.ok(d.campaign.timeline.some((t) => t.stage === "scan" && /passed inspection so far: one more place/.test(t.note)), "the timeline says why it scanned again");
  const said = fs.readFileSync(OFILES.events, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((e) => e.kind === "look_elsewhere");
  assert.ok(said.length >= 1 && said.every((e) => e.actor === "runner" && /On to one more place\.$/.test(e.summary)), "and the screens are told so, in the public log");
  assert.ok(carded.length >= RULES.batchAim, "and it stopped looking once it had a batch");
});

test("a rehearsal on real buildings is never exported for post, even once a person approves it", async () => {
  const a = db().approvals.find((x) => x.status === "pending");
  assert.ok(a, "a batch waits for a person");
  appendJSONL(OFILES.decisions, { approvalId: a.id, decision: "approved", note: "test", ts: new Date().toISOString() });
  await reg.call("sync_decisions", {});
  const { cards, held } = exportable(db());
  assert.equal(cards.length, 0);
  assert.equal(held.length, db().cards.length);
  for (const h of held) assert.match(h.reason, /rehearsal/);
  assert.equal((await reg.call("build_export", {})).isError, true);
});
