// Where a roof changes height. The register lists a building as parts, each with its number
// of floors; where two parts with different floor counts meet, the roof steps up or down, and
// no block of panels may lie across that line. This file checks: the lines are found from the
// register's own text; the one layout keeps 1 m clear of them (measured by a second method);
// the card, the browser, the guard and the visit all draw the same blocks; the register's
// estimate counts what is left; and the visit's model draws a building only where the
// register's building layer has one, with no wall between two parts of one level.
// No network, no model.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-steps-"));
process.env.DATA_DIR = dir;
process.env.MOCK_LLM = "1";
for (const k of ["ORBIT_OFFLINE", "ORBIT_FIXTURES", "ORBIT_REGIONS", "ORBIT_EVAL"]) delete process.env[k];
process.env.ORBIT_FIXTURES = decodeURIComponent(new URL("../eval/orbit/fixtures", import.meta.url).pathname); // the tests' invented buildings, never the recorded real ones

const { registerParts, heightSteps, boundaryRuns, innerPoint, footprintOf } = await import("../src/orbit/parts.js");
const { planForRoof, geoBlocks, INSET_M } = await import("../public/orbit/panel-plan.js");
const { countedShare, cardProblems } = await import("../src/orbit/guards.js");
const { estimate } = await import("../src/orbit/estimate.js");
const { roofSvg, assumptionsNote } = await import("../src/orbit/card.js");
const { parseParts, composeVisit, composeWindow } = await import("../src/orbit/visit-build.js");
const { buildMesh } = await import("../public/orbit/twin.js").catch(() => ({ buildMesh: null }));

// ---------- a building, in metres (x east, z south), written the way the register writes it ----------
const LAT = 41.64, LON = -1.0, MLAT = 111320, MLON = 111320 * Math.cos((LAT * Math.PI) / 180);
const rectM = (x, z, w, h) => [[x, z], [x + w, z], [x + w, z + h], [x, z + h]];
const geo = (ring) => ring.map(([x, z]) => [LAT - z / MLAT, LON + x / MLON]);
const toM = ([la, lo]) => [(lo - LON) * MLON, -(la - LAT) * MLAT];
const posList = (ring) => [...ring, ring[0]].map(([la, lo]) => `${la.toFixed(8)} ${lo.toFixed(8)}`).join(" ");
const partXml = (id, floors, ring, holes = []) => `<bu-ext2d:BuildingPart gml:id="ES.SDGC.BU.${id}"><base:localId>${id}</base:localId>${floors === null ? "" : `<bu-ext2d:numberOfFloorsAboveGround>${floors}</bu-ext2d:numberOfFloorsAboveGround>`}<gml:Surface><gml:patches><gml:PolygonPatch><gml:exterior><gml:LinearRing><gml:posList srsDimension="2">${posList(geo(ring))}</gml:posList></gml:LinearRing></gml:exterior>${holes.map((h) => `<gml:interior><gml:LinearRing><gml:posList srsDimension="2">${posList(geo(h))}</gml:posList></gml:LinearRing></gml:interior>`).join("")}</gml:PolygonPatch></gml:patches></gml:Surface></bu-ext2d:BuildingPart>`;
const collection = (...parts) => `<wfs:FeatureCollection>${parts.join("")}</wfs:FeatureCollection>`;

// A hall of 80 m x 50 m (one floor) with an office strip of three floors along its south side,
// a second hall bay of one floor to the east, and the paved yard around them listed as a part.
const REF = "2000001XM7120A";
const hall = rectM(0, 0, 80, 50), offices = rectM(0, 50, 80, 12), bay = rectM(80, 0, 30, 62);
const outline = [[0, 0], [110, 0], [110, 62], [0, 62]];
const yard = rectM(-30, -30, 170, 122);
const xml = collection(
  partXml(`${REF}_part1`, 1, hall),
  partXml(`${REF}_part2`, 3, offices),
  partXml(`${REF}_part3`, 1, bay),
  partXml(`${REF}_part4`, 0, yard, [outline]), // the yard: nothing above the ground
  partXml("2000002XM7120A_part1", 2, rectM(0, 50, 80, 12)), // another building's part: not ours
);
const verdict = (usable_fraction) => ({ roof_type: "flat", existing_panels: "none", obstructions: [], usable_fraction, confidence: 0.9, reason: "Clear flat roof." });
const bbox = { minLat: LAT - 0.0009, maxLat: LAT + 0.0003, minLon: LON - 0.0004, maxLon: LON + 0.0017 };
const tile = { width: 1024, height: 768, bbox, file: "x.jpg", source: "Test photo", fetchedAt: "2026-12-03T10:00:00Z" };
const roof = { id: "rf_steps0001", ref: REF, placeId: "pl-test", use: "3_industrial", dwellings: 0, condition: "functional", status: "inspected", tile, address: "CL EXAMPLE 2, 50197 ZARAGOZA", polygons: [{ exterior: geo(outline), interiors: [] }], areaM2: 6820, inspection: verdict(0.6), bbox: { minLat: LAT - 62 / MLAT, maxLat: LAT, minLon: LON, maxLon: LON + 110 / MLON } };

// ---------- an independent measure: how far a line is from a block ----------
const distToSeg = (p, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz;
  const t = l2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l2)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dz);
};
const inside = (ring, [x, z]) => ring.reduce((c, a, i) => {
  const b = ring[(i + 1) % ring.length];
  return (a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0] ? !c : c;
}, false);
// The smallest distance from any point of the line to the block (0 when the line enters it).
const lineToBlock = (line, block) => {
  let min = Infinity;
  for (let i = 0; i <= 400; i++) {
    const p = [line[0][0] + ((line[1][0] - line[0][0]) * i) / 400, line[0][1] + ((line[1][1] - line[0][1]) * i) / 400];
    if (inside(block, p)) return 0;
    min = Math.min(min, ...block.map((a, k) => distToSeg(p, a, block[(k + 1) % 4])));
  }
  return min;
};
const blocksM = (plan) => geoBlocks(plan).map((c) => c.map(toM));

test("the register's parts are read as written: floors (none above ground included), outline and openings", () => {
  const parts = registerParts(xml);
  assert.equal(parts.length, 5);
  assert.deepEqual(parts.map((p) => p.floors), [1, 3, 1, 0, 2]);
  assert.equal(parts[3].interiors.length, 1);
  assert.equal(parts[0].exterior.length, 5, "the ring is kept closed, as the register writes it");
  assert.equal(registerParts(collection(partXml("X_part1", null, hall)))[0].floors, 1, "no floor count given: one floor");
  assert.deepEqual(registerParts("<html>not the register</html>"), []);
  assert.deepEqual(registerParts(null), []);
  // A point inside a shape with an opening is never in the opening.
  const q = innerPoint({ exterior: yard, interiors: [outline] });
  assert.ok(inside(yard, q) && !inside(outline, q));
  assert.equal(footprintOf({ exterior: geo(yard), interiors: [geo(outline)] }, roof.polygons), -1, "the yard does not stand on the building's outline");
  assert.equal(footprintOf({ exterior: geo(offices), interiors: [] }, roof.polygons), 0);
});

test("the lines where the roof changes height: only between this building's own parts with different floor counts", () => {
  const steps = heightSteps(roof, xml);
  assert.ok(steps.length >= 1);
  const lines = steps.map(([a, b, c, d]) => [toM([a, b]), toM([c, d])]);
  // Every line lies on the wall between the hall or the bay (one floor) and the offices (three floors):
  // z = 50 for x in 0..80, and x = 80 for z in 50..62.
  let alongHall = 0, alongBay = 0;
  for (const [a, b] of lines) {
    const onHall = Math.abs(a[1] - 50) < 0.05 && Math.abs(b[1] - 50) < 0.05, onBay = Math.abs(a[0] - 80) < 0.05 && Math.abs(b[0] - 80) < 0.05;
    assert.ok(onHall || onBay, `a line off the two walls: ${JSON.stringify([a, b])}`);
    if (onHall) alongHall += Math.abs(b[0] - a[0]);
    else alongBay += Math.abs(b[1] - a[1]);
  }
  assert.ok(Math.abs(alongHall - 80) < 0.5, `${alongHall} m along the hall, each stretch once`);
  assert.ok(Math.abs(alongBay - 12) < 0.5, `${alongBay} m along the bay`);
  // The hall and the bay have the same floor count: no line between them (x = 80, z in 0..50).
  assert.ok(!lines.some(([a, b]) => Math.abs(a[0] - 80) < 0.05 && Math.min(a[1], b[1]) < 49.9));
  // Nothing to find: one part only, another building's parts, a roof with no reference, no text.
  assert.deepEqual(heightSteps(roof, collection(partXml(`${REF}_part1`, 1, outline))), []);
  assert.deepEqual(heightSteps({ ...roof, ref: "9999999XM7120A" }, xml), []);
  assert.deepEqual(heightSteps({ ...roof, ref: "" }, xml), []);
  assert.deepEqual(heightSteps(roof, ""), []);
  // A taller block standing inside the hall: the line runs all round it, once.
  const island = rectM(30, 15, 20, 10);
  const round = heightSteps({ ...roof, polygons: [{ exterior: geo(hall), interiors: [] }] }, collection(partXml(`${REF}_part1`, 1, hall, [island]), partXml(`${REF}_part2`, 4, island)));
  const total = round.reduce((s, [a, b, c, d]) => s + Math.hypot(...toM([a, b]).map((v, i) => v - toM([c, d])[i])), 0);
  assert.ok(Math.abs(total - 60) < 0.5, `${total} m round a 20 m x 10 m block`);
});

test("no block of panels lies across a change in height: every block stays 1 m clear of every such line", () => {
  const steps = heightSteps(roof, xml);
  const free = planForRoof(roof.polygons, 0.6), kept = planForRoof(roof.polygons, 0.6, { steps });
  assert.equal(free.steps, 0);
  assert.equal(kept.steps, steps.length);
  const lines = steps.map(([a, b, c, d]) => [toM([a, b]), toM([c, d])]);
  // Without the lines, some block lies across the wall of the offices: that is the fault this rule removes.
  assert.ok(blocksM(free).some((blk) => lines.some((l) => lineToBlock(l, blk) === 0)), "without the rule a block crosses the step");
  for (const blk of blocksM(kept)) for (const l of lines) assert.ok(lineToBlock(l, blk) >= INSET_M - 0.03, `a block within ${lineToBlock(l, blk).toFixed(2)} m of a step`);
  assert.ok(kept.blocks.length > 20 && kept.blocks.length <= free.blocks.length);
  // Both sides of the step still carry blocks when there is room: the offices are 12 m deep.
  assert.ok(blocksM(kept).some((blk) => blk.every((c) => c[1] > 50)), "blocks on the office strip");
  assert.ok(blocksM(kept).some((blk) => blk.every((c) => c[1] < 50)), "blocks on the hall");
  // Lines that are not numbers are ignored, never fatal.
  assert.equal(planForRoof(roof.polygons, 0.6, { steps: [null, [1, 2], ["a", "b", "c", "d"]] }).blocks.length, free.blocks.length);
});

test("every picture draws the same blocks for a roof with steps: the guard, the card and the browser", async () => {
  const steps = heightSteps(roof, xml);
  const stepped = { ...roof, steps };
  const share = countedShare(stepped), plain = countedShare(roof);
  assert.ok(share.blocks > 0 && share.counted <= plain.counted);
  assert.equal(share.blocks, planForRoof(roof.polygons, 0.6, { steps }).blocks.length);
  // The card: one closed path per block.
  const est = { ...estimate({ areaM2: roof.areaM2, usableFraction: share.counted, yieldKwhPerKwp: 1500 }), layout: { ...share, steps: steps.length } };
  const svg = roofSvg({ ...stepped, estimate: est }, "tile.jpg");
  const d = (svg.match(/<path class="panels" d="([^"]+)"/) || [])[1];
  assert.equal(d.split("Z").filter(Boolean).length, share.blocks);
  assert.notEqual(svg, roofSvg({ ...roof, estimate: est }, "tile.jpg"), "the steps change the picture");
  assert.ok(!cardProblems({ ...stepped, estimate: est }).some((p) => /share the inspector judged usable/.test(p)));
  // The browser, from what the server publishes.
  globalThis.location ??= { search: "", origin: "http://localhost", href: "http://localhost/orbit/" };
  const lib = await import("../public/orbit/lib.js");
  const seen = lib.normRoof({ ...stepped, estimate: est, tileUrl: "/api/orbit/tile/rf_steps0001.jpg" });
  assert.equal(seen.steps.length, steps.length);
  const browser = lib.planOf(seen), server = planForRoof(roof.polygons, share.counted, { steps });
  assert.equal(browser.blocks.length, server.blocks.length);
  const flat = (plan) => geoBlocks(plan).flat().map(([la, lo]) => `${la.toFixed(6)},${lo.toFixed(6)}`).sort();
  assert.deepEqual(flat(browser), flat(server));
  // What the card says about the share, when steps cut it down.
  assert.match(assumptionsNote({ ...est, layout: { judged: 0.9, counted: est.inputs.usable_fraction, blocks: 10, steps: 3 } }), /1 m clear of every edge and of every step in the roof's height/);
  assert.doesNotMatch(assumptionsNote({ ...est, layout: { judged: 0.9, counted: est.inputs.usable_fraction, blocks: 10, steps: 0 } }), /step in the roof/);
});

// ---------- the register, started on a file that already holds the roof with its steps ----------
const seeded = { ...roof, steps: heightSteps(roof, xml) };
const narrow = { ...roof, id: "rf_steps0002", ref: "2000003XM7120A", polygons: [{ exterior: geo(rectM(200, 0, 60, 6)), interiors: [] }], areaM2: 360, inspection: verdict(0.6), steps: [[...geo([[200, 3]])[0], ...geo([[260, 3]])[0]]] };
fs.mkdirSync(path.join(dir, "orbit"), { recursive: true });
fs.writeFileSync(path.join(dir, "orbit", "orbit.json"), JSON.stringify({
  schema: "orbit-1",
  campaign: { id: "cmp_steps", stage: "estimate", mock: true, fixtures: true, createdAt: "2026-12-03T10:00:00Z" },
  places: [{ id: "pl-test", kind: "estate", name: "Test estate", region: "aragon", lat: LAT, lon: LON, scanned: true, yieldKwhPerKwp: 1500, yieldSource: "test", yieldFetchedAt: "2026-12-03T10:00:00Z" }],
  roofs: [seeded, narrow],
}));
const { connectOrbit } = await import("../src/mcp/client.js");
const reg = await connectOrbit();
after(async () => {
  await reg.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
const db = () => JSON.parse(fs.readFileSync(path.join(dir, "orbit", "orbit.json"), "utf8"));

test("the register's estimate counts what is left once the steps are respected, and says so", async () => {
  const ans = await reg.call("estimate", { roofId: seeded.id });
  assert.equal(ans.isError, false, ans.text);
  const r = db().roofs.find((x) => x.id === seeded.id);
  const share = countedShare(seeded);
  assert.deepEqual(r.estimate.layout, { judged: 0.6, counted: share.counted, blocks: share.blocks, steps: seeded.steps.length });
  assert.equal(r.estimate.inputs.usable_fraction, share.counted);
  assert.deepEqual(r.steps, seeded.steps, "offline, the steps already stored are kept as they are");
  // A roof 6 m deep with a step along its middle: no whole block fits on either side, though one would without the step.
  assert.ok(countedShare({ ...narrow, steps: [] }).counted > 0.05);
  const none = await reg.call("estimate", { roofId: narrow.id });
  assert.equal(none.isError, true);
  assert.match(none.data.error, /1 m clear of every edge and of every step in the roof's height, cover 0% of this outline/);
  assert.equal(db().roofs.find((x) => x.id === narrow.id).skip.code, "no_layout");
});

test("the visit's model: a building only where the register draws one, no wall between two parts of one level", () => {
  const win = composeWindow(roof);
  const all = parseParts(xml, win); // nothing known about outlines: only parts with no floor are left out
  assert.deepEqual(all.map((p) => p.id).sort(), [`${REF}_part1`, `${REF}_part2`, `${REF}_part3`, "2000002XM7120A_part1"]);
  const own = parseParts(xml, win, { footprints: roof.polygons, complete: true, ownRef: REF });
  assert.equal(own.length, 4, "the other building's part stands on this outline too in this made-up answer");
  // A yard the register gives one floor is still not a building: it stands on no outline.
  const yardOneFloor = collection(partXml(`${REF}_part1`, 1, hall), partXml(`${REF}_part2`, 3, offices), partXml(`${REF}_part3`, 1, bay), partXml(`${REF}_part4`, 1, yard, [outline]));
  const kept = parseParts(yardOneFloor, win, { footprints: roof.polygons, complete: false, ownRef: REF });
  assert.deepEqual(kept.map((p) => p.id).sort(), [`${REF}_part1`, `${REF}_part2`, `${REF}_part3`]);
  const [h1, h2, h3] = [1, 2, 3].map((n) => kept.find((p) => p.id === `${REF}_part${n}`));
  // The hall and its bay are one level (one floor, one building), the offices stand higher.
  assert.equal(h1.h, h3.h);
  assert.ok(h2.h > h1.h);
  // No wall where the hall meets the bay (x = 80 in the window's own frame is the bay's west side).
  const wallLen = (p) => p.walls.reduce((s, [ax, az, bx, bz]) => s + Math.hypot(bx - ax, bz - az), 0);
  const ringLen = (p) => p.ring.reduce((s, a, i) => s + Math.hypot(p.ring[(i + 1) % p.ring.length][0] - a[0], p.ring[(i + 1) % p.ring.length][1] - a[1]), 0);
  assert.ok(Math.abs(wallLen(h1) - (ringLen(h1) - 50 - 80)) < 1.5, `the hall: ${wallLen(h1).toFixed(1)} m of wall, not on the bay's side nor under the offices`);
  assert.ok(Math.abs(wallLen(h3) - (ringLen(h3) - 50 - 12)) < 1.5, `the bay: ${wallLen(h3).toFixed(1)} m of wall`);
  assert.ok(Math.abs(wallLen(h2) - ringLen(h2)) < 1.5, "the offices stand above both: walls all round");
  // The viewer draws exactly those walls: fewer triangles than with a wall round every part.
  if (buildMesh) {
    const mesh = (parts) => buildMesh({ parts, trees: [] });
    const withWalls = mesh(kept), allRound = mesh(kept.map(({ walls, ...p }) => p));
    const count = (m) => (m.count ?? (m.v || m.data || m).length);
    assert.ok(count(withWalls) < count(allRound));
  }
});

test("a visit of a roof with steps draws the very blocks of its card", () => {
  const steps = heightSteps(roof, xml);
  const share = countedShare({ ...roof, steps });
  const carded = { ...roof, steps, estimate: { ...estimate({ areaM2: roof.areaM2, usableFraction: share.counted, yieldKwhPerKwp: 1500 }), layout: { ...share, steps: steps.length } } };
  const made = composeVisit(carded, xml, { lightSize: 128, footprints: roof.polygons });
  assert.equal(made.plan.blocks.length, share.blocks);
  assert.equal(made.twin.parts.length, 4);
  assert.ok(made.twin.parts.every((p) => Array.isArray(p.walls)));
  // The same roof without its steps would be drawn with other blocks: the steps reach the visit.
  const plain = composeVisit({ ...carded, steps: undefined }, xml, { lightSize: 128, footprints: roof.polygons });
  assert.notDeepEqual(plain.plan.blocks, made.plan.blocks);
});
