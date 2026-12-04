// A card is about one roof. A register entry is not always one roof: it can be several separate
// buildings, a main hall with a hut beside it, or an outline drawn around sheds and their yards.
// This file checks the three rules that keep panels off anything that is not the one roof, and
// that the stand-in inspector of a rehearsal never claims to have seen a photo:
//   several buildings  refused at the scan, from the outline alone, before any photo is fetched;
//   a hut beside it    left out of the outline, the area and the plan (the main roof is kept);
//   open ground        refused when the register's own parts roof too little of the outline;
//   not looked at      a building with no look on record gets no verdict and no card.
// No network, no model. The buildings are invented here, in metres, and written the way the
// register writes them.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-one-roof-"));
const shipped = decodeURIComponent(new URL("../eval/orbit/fixtures", import.meta.url).pathname);
const world = path.join(dir, "fixtures");
fs.mkdirSync(world);
for (const f of ["estates.json", "pvgis.json", "sentinel.json", "tile-default.jpg"]) fs.copyFileSync(path.join(shipped, f), path.join(world, f));

// ---------- the invented block ----------
const LAT = 41.334, LON = 2.114, MLAT = 111320, MLON = 111320 * Math.cos((LAT * Math.PI) / 180);
const rectM = (x, z, w, h) => [[x, z], [x + w, z], [x + w, z + h], [x, z + h]];
const geo = (ring) => ring.map(([x, z]) => [LAT - z / MLAT, LON + x / MLON]);
const posList = (ring) => [...ring, ring[0]].map(([la, lo]) => `${la.toFixed(8)} ${lo.toFixed(8)}`).join(" ");
const patch = (ring) => `<gml:PolygonPatch><gml:exterior><gml:LinearRing><gml:posList srsDimension="2">${posList(geo(ring))}</gml:posList></gml:LinearRing></gml:exterior></gml:PolygonPatch>`;
const buildingXml = (ref, pieces) => `<gml:featureMember><bu-ext2d:Building gml:id="ES.SDGC.BU.${ref}"><bu-core2d:conditionOfConstruction>functional</bu-core2d:conditionOfConstruction><bu-core2d:dateOfConstruction><bu-core2d:DateOfEvent><bu-core2d:beginning>2001-01-01T00:00:00</bu-core2d:beginning></bu-core2d:DateOfEvent></bu-core2d:dateOfConstruction><bu-core2d:inspireId><base:Identifier><base:localId>${ref}</base:localId></base:Identifier></bu-core2d:inspireId><bu-ext2d:geometry><gml:Surface><gml:patches>${pieces.map(patch).join("")}</gml:patches></gml:Surface></bu-ext2d:geometry><bu-ext2d:currentUse>3_industrial</bu-ext2d:currentUse><bu-ext2d:numberOfBuildingUnits>1</bu-ext2d:numberOfBuildingUnits><bu-ext2d:numberOfDwellings>0</bu-ext2d:numberOfDwellings><bu-ext2d:officialArea><bu-ext2d:OfficialArea><bu-ext2d:value uom="m2">2400</bu-ext2d:value></bu-ext2d:OfficialArea></bu-ext2d:officialArea></bu-ext2d:Building></gml:featureMember>`;
const HALL = "FXA0001AA0001A", HUT = "FXB0002AA0002B", SHEDS = "FXC0003AA0003C", UNSEEN = "FXD0004AA0004D", SMALL = "FXE0005AA0005E";
const hallB = rectM(0, 100, 60, 40), hut = rectM(70, 100, 6, 5);
fs.writeFileSync(path.join(world, "buildings-default.gml"), `<gml:FeatureCollection>${[
  buildingXml(HALL, [rectM(0, 0, 60, 40)]), // one hall of 2,400 m2
  buildingXml(HUT, [hut, hallB]), // the same hall with a hut of 30 m2 beside it, the hut written first
  buildingXml(SHEDS, [rectM(0, 200, 30, 20), rectM(40, 200, 30, 20), rectM(80, 200, 30, 20)]), // three sheds of 600 m2 under one entry
  buildingXml(UNSEEN, [rectM(0, 300, 50, 30)]), // a hall nobody has looked at
  buildingXml(SMALL, [rectM(0, 400, 24, 20), rectM(30, 400, 6, 5)]), // 480 m2 and a hut: 510 m2 as an entry, under the minimum as a roof
].join("")}</gml:FeatureCollection>`);
const look = { roof_type: "flat", existing_panels: "none", obstructions: [], usable_fraction: 0.6, confidence: 0.9, reason: "Test look: clear flat roof." };
// No default: a building that is not listed has no look on record.
fs.writeFileSync(path.join(world, "inspections.json"), JSON.stringify({ [HALL]: look, [HUT]: look }));
fs.writeFileSync(path.join(world, "addresses.json"), JSON.stringify({ [HALL]: "CL TEST 1, 08040 BARCELONA", [HUT]: "CL TEST 2, 08040 BARCELONA" }));

process.env.DATA_DIR = path.join(dir, "data");
process.env.MOCK_LLM = "1";
for (const k of ["ORBIT_OFFLINE", "ORBIT_FIXTURES", "ORBIT_REGIONS", "ORBIT_EVAL", "ORBIT_RECORD", "ORBIT_RECORDED"]) delete process.env[k];
process.env.ORBIT_FIXTURES = world;

const { oneBuilding, mainPiece, oneRoof, cardProblems, RULES } = await import("../src/orbit/guards.js");
const { roofedShare } = await import("../src/orbit/parts.js");
const { planForRoof, geoBlocks } = await import("../public/orbit/panel-plan.js");
const { connectOrbit } = await import("../src/mcp/client.js");
const { inspectRoof, proposeCard } = await import("../src/orbit/agents.js");
const { OFILES } = await import("../src/orbit/paths.js");
const { readJSON } = await import("../src/store.js");
// The cards page's words for each refusal (a browser file: read as text, not run).
const SKIP_LABEL = Object.fromEntries([...fs.readFileSync(new URL("../public/orbit/lib.js", import.meta.url), "utf8").matchAll(/\b(several_buildings|open_ground|not_looked): "([^"]+)"/g)].map((m) => [m[1], m[2]]));

const reg = await connectOrbit();
after(async () => {
  await reg.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
const db = () => readJSON(OFILES.db, {});
const roofOf = (ref) => db().roofs.find((r) => r.ref === ref);
const entry = (...pieces) => ({ ref: HALL, polygons: pieces.map((p) => ({ exterior: geo(p), interiors: [] })) });

// ---------- the rules, one by one ----------
test("several buildings under one register entry: refused from the outline alone", () => {
  assert.equal(oneBuilding(entry(rectM(0, 0, 60, 40))).ok, true, "one piece is one building");
  assert.equal(oneBuilding(entry(rectM(0, 0, 60, 40), rectM(70, 0, 6, 5))).ok, true, "a hut of 1% beside the hall does not make it several buildings");
  const three = oneBuilding(entry(rectM(0, 0, 30, 20), rectM(40, 0, 30, 20), rectM(80, 0, 30, 20)));
  assert.equal(three.ok, false);
  assert.equal(three.code, "several_buildings");
  assert.match(three.reason, /3 separate buildings: the largest is 33% of it\. A card is about one roof\./);
  // The line is where the rule says it is: the main piece must be at least 85% of the entry.
  assert.equal(RULES.minMainPiece, 0.85);
  assert.equal(oneBuilding(entry(rectM(0, 0, 86, 10), rectM(0, 20, 14, 10))).ok, true, "86% is enough");
  assert.equal(oneBuilding(entry(rectM(0, 0, 84, 10), rectM(0, 20, 16, 10))).ok, false, "84% is not");
  assert.ok(SKIP_LABEL.several_buildings, "the cards page has words for it");
});

test("a hut beside the main roof is left out of the outline, the area and the plan", () => {
  assert.equal(mainPiece(entry(rectM(0, 0, 60, 40))), null, "one piece: nothing to leave out");
  const kept = mainPiece(entry(hut, hallB)); // the register's order says nothing about size
  assert.equal(kept.polygons.length, 1);
  assert.deepEqual(kept.polygons[0].exterior, geo(hallB), "the main roof is the largest piece, whole");
  assert.ok(Math.abs(kept.areaM2 - 2400) <= 2, `the area is the main roof's: ${kept.areaM2}`);
  assert.equal(kept.annexes.pieces, 1);
  assert.ok(Math.abs(kept.annexes.m2 - 30) <= 1, `what was left out is counted: ${kept.annexes.m2}`);
  // The picture and the visit centre on the main roof, not on the middle of the whole entry.
  assert.ok(kept.bbox.maxLon < geo(hut)[0][1], "the hut is outside the roof's frame");
  // No block of panels on the hut: every block of the one layout lies on the hall.
  const plan = planForRoof(kept.polygons, 0.6);
  assert.ok(plan.blocks.length > 10);
  const lons = geo(hallB).map((p) => p[1]), lats = geo(hallB).map((p) => p[0]);
  for (const b of geoBlocks(plan)) for (const [la, lo] of b) assert.ok(la >= Math.min(...lats) && la <= Math.max(...lats) && lo >= Math.min(...lons) && lo <= Math.max(...lons), "a block lies outside the main roof");
});

// The register's parts, written as the register writes them.
const partXml = (id, floors, ring, holes = []) => `<bu-ext2d:BuildingPart gml:id="ES.SDGC.BU.${id}"><base:localId>${id}</base:localId><bu-ext2d:numberOfFloorsAboveGround>${floors}</bu-ext2d:numberOfFloorsAboveGround><gml:Surface><gml:patches><gml:PolygonPatch><gml:exterior><gml:LinearRing><gml:posList srsDimension="2">${posList(geo(ring))}</gml:posList></gml:LinearRing></gml:exterior>${holes.map((h) => `<gml:interior><gml:LinearRing><gml:posList srsDimension="2">${posList(geo(h))}</gml:posList></gml:LinearRing></gml:interior>`).join("")}</gml:PolygonPatch></gml:patches></gml:Surface></bu-ext2d:BuildingPart>`;
const parts = (...p) => `<wfs:FeatureCollection>${p.join("")}</wfs:FeatureCollection>`;

test("what the register's own parts say is roofed, counted on the ground", () => {
  // A depot: an outline of 110 m x 80 m holding one hall of 80 m x 50 m; the rest is a yard.
  const depot = { ref: HALL, polygons: [{ exterior: geo(rectM(0, 0, 110, 80)), interiors: [] }] };
  const hall = partXml(`${HALL}_part1`, 1, rectM(0, 0, 80, 50)), yard = partXml(`${HALL}_part2`, 0, rectM(0, 0, 110, 80));
  const c = roofedShare(depot, parts(hall, yard));
  assert.ok(Math.abs(c.share - 4000 / 8800) < 0.01, `about 45% is roofed: ${c.share}`);
  assert.ok(Math.abs(c.openM2 - 4800) < 120, `about 4,800 m2 is open ground: ${c.openM2}`);
  assert.equal(c.parts, 2);
  assert.equal(c.raised, 1, "the yard is listed with no floor above the ground");
  // Parts written twice, or lying on one another, change nothing: the ground is counted once.
  const twice = roofedShare(depot, parts(hall, hall, partXml(`${HALL}_part3`, 2, rectM(10, 10, 20, 20)), yard));
  assert.ok(Math.abs(twice.share - c.share) < 0.005);
  // Another building's parts do not count, and with no part of its own nothing is known.
  assert.equal(roofedShare(depot, parts(partXml(`${HUT}_part1`, 1, rectM(0, 0, 110, 80)))), null);
  assert.equal(roofedShare(depot, parts()), null);
  // A hall that fills its outline is all roof.
  assert.ok(roofedShare(depot, parts(partXml(`${HALL}_part1`, 1, rectM(0, 0, 110, 80)))).share > 0.99);
});

test("an outline that is mostly yard is a site, not one roof", () => {
  assert.equal(RULES.minRoofedShare, 0.95);
  const depot = oneRoof({ roofed: { share: 0.455, parts: 2, raised: 1, openM2: 4800 } });
  assert.equal(depot.ok, false);
  assert.equal(depot.code, "open_ground");
  assert.match(depot.reason, /only 46% of this outline as built: about 4,800 m2 inside it is open ground/);
  assert.equal(oneRoof({ roofed: { share: 0.949, openM2: 300 } }).ok, false, "just under the line");
  assert.equal(oneRoof({ roofed: { share: 0.95, openM2: 290 } }).ok, true, "on the line");
  // Nothing known (the register listed no part, or did not answer): the roof goes on to the inspector.
  assert.equal(oneRoof({ roofed: null }).ok, true);
  assert.equal(oneRoof({}).ok, true);
  assert.ok(SKIP_LABEL.open_ground && SKIP_LABEL.not_looked, "the cards page has words for both");
});

// ---------- the same rules through the register, on the invented block ----------
test("the scan keeps one roof per entry, and refuses several buildings before any photo", async () => {
  await reg.call("create_campaign", {});
  await reg.call("rank_places", {});
  const place = db().places.find((p) => p.scannable);
  const scan = await reg.call("scan_area", { placeId: place.id, why: "Test." });
  assert.ok(!scan.isError, JSON.stringify(scan.data));
  const sheds = roofOf(SHEDS);
  assert.equal(sheds.status, "skipped");
  assert.equal(sheds.skip.code, "several_buildings");
  assert.equal(sheds.tile, undefined, "no photo was fetched for it");
  const kept = roofOf(HUT);
  assert.equal(kept.status, "candidate");
  assert.equal(kept.polygons.length, 1, "only the main roof is kept");
  assert.ok(Math.abs(kept.areaM2 - 2400) <= 2);
  assert.equal(kept.annexes.pieces, 1);
  // 510 m2 as an entry, 480 m2 as a roof: under the minimum once the hut is left out.
  const small = roofOf(SMALL);
  assert.equal(small.skip.code, "small");
  assert.match(small.skip.reason, /Main roof of 480 m2 is under the 500 m2 minimum/);
  assert.equal(roofOf(HALL).annexes, undefined, "a one-piece entry is left as it is");
});

test("a rehearsal never claims to have seen a photo: no look on record, no verdict, no card", async () => {
  const meter = () => {};
  for (const ref of [HALL, HUT, UNSEEN]) await inspectRoof({ register: reg, meter, roofId: roofOf(ref).id, why: "Test." });
  const unseen = roofOf(UNSEEN);
  assert.equal(unseen.status, "skipped");
  assert.equal(unseen.skip.code, "not_looked");
  assert.match(unseen.skip.reason, /nobody has looked at this roof's photo/);
  assert.equal(unseen.inspection, undefined, "nothing is stored as if it were a verdict");
  assert.equal(roofOf(HALL).status, "inspected");
  assert.equal(roofOf(HUT).status, "inspected");
  assert.equal(roofOf(HALL).inspection.confidence, 0.9, "a building that was looked at answers from the table");
});

test("the card of the hall with a hut is about the hall alone, and a card can never claim open ground or several buildings", async () => {
  const meter = () => {};
  for (const ref of [HALL, HUT]) {
    await reg.call("estimate", { roofId: roofOf(ref).id });
    await proposeCard({ register: reg, meter, roofId: roofOf(ref).id, why: "Test." });
  }
  const d = db();
  const carded = d.cards.map((c) => d.roofs.find((r) => r.id === c.roofId).ref).sort();
  assert.deepEqual(carded, [HALL, HUT]);
  const r = roofOf(HUT);
  assert.equal(r.estimate.inputs.area_m2, r.areaM2, "the estimate counts the main roof's area, not the entry's");
  assert.deepEqual(cardProblems(r), [], "the card stands");
  // The same checks run again whenever a card is made or exported.
  assert.ok(cardProblems({ ...r, roofed: { share: 0.5, parts: 2, raised: 1, openM2: 1200 } }).some((p) => /open ground/.test(p)));
  assert.ok(cardProblems({ ...r, polygons: [r.polygons[0], { exterior: geo(rectM(200, 100, 60, 40)), interiors: [] }] }).some((p) => /separate buildings/.test(p)));
  for (const ref of [SHEDS, UNSEEN, SMALL]) assert.ok(!d.cards.some((c) => c.roofId === roofOf(ref).id), `${ref} got a card`);
});
