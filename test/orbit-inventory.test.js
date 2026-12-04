// The inventory: every building of every industrial area, read from the public register by code
// (npm run orbit:inventory), and the files it ships in public/orbit/inventory/. This file checks
// the arithmetic (the windows cover an area, the packing loses nothing, the first figure is the
// estimate's own, room for trees follows the tree rule), that a building is judged the same way
// here and in a campaign's scan, and that every shipped file adds up. No network, no model.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

process.env.MOCK_LLM = "1";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const { tilesOf, quarters, inOutline, outlineOf, judge, treeRoom, areaFile, indexLine, INVENTORY } = await import("../src/orbit/inventory.js");
const { packRing, unpackRing, readArea, totalsOf, VERDICTS, verdictOf, CHECKS, checksOf, sheetOf, useLabel } = await import("../public/orbit/inventory.js");
const { registerVerdict, eligibility, oneBuilding, mainPiece, roomForPanels, countedShare, RULES } = await import("../src/orbit/guards.js");
const { estimate, ASSUMPTIONS } = await import("../src/orbit/estimate.js");
const { parseBuildingsGml, metresPerDegree, bboxSizeM } = await import("../src/orbit/geo.js");
const { parseEstates, REGIONS } = await import("../src/orbit/places.js");
const { TREE_RULES } = await import("../src/orbit/trees.js");

const DIR = path.join(root, "public", "orbit", "inventory");
const snap = JSON.parse(fs.readFileSync(path.join(root, "src", "orbit", "snapshots", "estates-ES-CT.json"), "utf8"));
const estates = parseEstates(snap, { region: REGIONS[0] });
const shapeOf = new Map(snap.elements.map((e) => [e.id, e]));
const fixtures = fs.readdirSync(path.join(root, "eval", "orbit", "fixtures")).filter((f) => f.endsWith(".gml")).flatMap((f) => parseBuildingsGml(fs.readFileSync(path.join(root, "eval", "orbit", "fixtures", f), "utf8")));

// A square of `side` metres with its south-west corner at (lat, lon), as [lat, lon] points.
const square = (lat, lon, side, east = 0, north = 0) => {
  const m = metresPerDegree(lat), la = lat + north / m.lat, lo = lon + east / m.lon;
  return [[la, lo], [la, lo + side / m.lon], [la + side / m.lat, lo + side / m.lon], [la + side / m.lat, lo]];
};

test("the windows asked of the register cover the whole outline of an area, each at most 700 m wide", () => {
  for (const place of estates) {
    const ring = outlineOf(shapeOf.get(place.osmId));
    const tiles = tilesOf(ring);
    assert.ok(tiles.length >= 1, place.name);
    for (const t of tiles) {
      const s = bboxSizeM(t);
      assert.ok(Math.max(s.widthM, s.heightM) <= INVENTORY.tileM + 5, `${place.name}: a window of ${Math.round(s.widthM)} by ${Math.round(s.heightM)} m`);
    }
    // Every corner of the outline, and points inside it, fall in a window.
    const inSome = ([la, lo]) => tiles.some((t) => la >= t.minLat && la <= t.maxLat && lo >= t.minLon && lo <= t.maxLon);
    assert.ok(ring.every(inSome), `${place.name}: a corner of the outline is in no window`);
    let minLat = Infinity, minLon = Infinity, maxLat = -Infinity, maxLon = -Infinity;
    for (const [la, lo] of ring) (minLat = Math.min(minLat, la)), (maxLat = Math.max(maxLat, la)), (minLon = Math.min(minLon, lo)), (maxLon = Math.max(maxLon, lo));
    for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) {
      const p = [minLat + ((maxLat - minLat) * i) / 12, minLon + ((maxLon - minLon) * j) / 12];
      if (inOutline(ring, p[0], p[1])) assert.ok(inSome(p), `${place.name}: a point inside the outline is in no window`);
    }
  }
  // An L-shaped area: the empty corner of its bounding box is not asked for.
  const m = metresPerDegree(41.2), L = [[0, 0], [0, 3000], [1000, 3000], [1000, 1000], [3000, 1000], [3000, 0]].map(([n, e]) => [41.2 + n / m.lat, 1.2 + e / m.lon]);
  const tiles = tilesOf(L), far = [41.2 + 2500 / m.lat, 1.2 + 2500 / m.lon];
  assert.ok(tiles.length < 25 && tiles.length >= 12, `${tiles.length} windows for an L of 5 km2`);
  assert.ok(!tiles.some((t) => far[0] >= t.minLat && far[0] <= t.maxLat && far[1] >= t.minLon && far[1] <= t.maxLon), "the empty corner is asked for");
  // A window that did not answer is asked again as four that cover it exactly.
  const q = quarters(tiles[0]);
  assert.equal(q.length, 4);
  assert.deepEqual([Math.min(...q.map((b) => b.minLat)), Math.min(...q.map((b) => b.minLon)), Math.max(...q.map((b) => b.maxLat)), Math.max(...q.map((b) => b.maxLon))], [tiles[0].minLat, tiles[0].minLon, tiles[0].maxLat, tiles[0].maxLon]);
});

test("the register's verdict is one function: it follows the scan's own steps on every test building", () => {
  assert.ok(fixtures.length >= 10);
  const seen = new Set();
  for (const b of fixtures) {
    const v = registerVerdict(b);
    seen.add(v.code);
    const e = eligibility(b);
    if (!e.eligible) { assert.deepEqual([v.ok, v.code, v.reason], [false, e.code, e.reason]); continue; }
    const one = oneBuilding(b);
    if (!one.ok) { assert.deepEqual([v.ok, v.code], [false, "several_buildings"]); continue; }
    const kept = mainPiece(b), main = kept ? { ...b, ...kept } : b;
    assert.deepEqual(v.kept, kept);
    if (main.areaM2 < RULES.minAreaM2) { assert.equal(v.code, "small"); continue; }
    const room = roomForPanels(main);
    assert.deepEqual([v.ok, v.code], room.ok ? [true, "candidate"] : [false, "no_layout"]);
  }
  assert.ok(seen.has("candidate") && seen.has("residential"), `the test buildings gave only ${[...seen]}`);
  // Every code the register can answer has its words and its place among the checks.
  const all = fs.readFileSync(path.join(root, "src", "orbit", "guards.js"), "utf8");
  const from = all.indexOf("export function eligibility"), guards = all.slice(from, all.indexOf("// ----------", from));
  const codes = new Set([...guards.matchAll(/skip\("([a-z_]+)"/g)].map((m) => m[1]).concat(["several_buildings", "small", "no_layout", "candidate"]));
  assert.ok(codes.size >= 10, `only ${codes.size} codes were found in the rule`);
  for (const code of codes) assert.ok(VERDICTS.some((x) => x.code === code), `no words for the verdict ${code}`);
  for (const x of VERDICTS.filter((y) => y.code !== "candidate")) assert.equal(CHECKS.filter((c) => c.fails.includes(x.code)).length, 1, `${x.code} belongs to one check`);
  assert.deepEqual(checksOf("candidate").map((c) => c.state), ["passed", "passed", "passed", "passed"]);
  assert.deepEqual(checksOf("several_buildings").map((c) => c.state), ["passed", "passed", "failed", "not asked"]);
  assert.deepEqual(checksOf("residential").map((c) => c.state), ["failed", "not asked", "not asked", "not asked"]);
  // The checks stand in the order the code asks them.
  const at = (code) => guards.indexOf(`"${code}"`);
  assert.ok(at("bad_record") > 0 && at("bad_record") < at("residential") && at("residential") < at("not_in_use") && at("not_in_use") < at("small") && at("small") < at("too_large"), "the rule asks its questions in the order the sheet shows them");
  const verdict = all.slice(all.indexOf("export function registerVerdict"));
  assert.ok(verdict.indexOf("eligibility(") < verdict.indexOf("oneBuilding(") && verdict.indexOf("oneBuilding(") < verdict.indexOf("roomForPanels("));
});

test("the first figure is the estimate's own arithmetic on the default share, and only for a roof that may get a look", () => {
  const open = fixtures.find((b) => registerVerdict(b).ok);
  const j = judge(open, { yieldKwhPerKwp: 1500 });
  assert.equal(j.code, "candidate");
  const c = countedShare({ ...j.main, inspection: { usable_fraction: ASSUMPTIONS.usable_fraction } });
  const e = estimate({ areaM2: j.main.areaM2, usableFraction: c.counted, yieldKwhPerKwp: 1500 });
  assert.deepEqual(j.first, { share: c.counted, blocks: c.blocks, kwp: e.kwp, kwh: e.kwh_year, homes: e.homes });
  assert.ok(j.first.share <= INVENTORY.firstShare && j.first.share > 0);
  const home = fixtures.find((b) => registerVerdict(b).code === "residential");
  assert.equal(judge(home, { yieldKwhPerKwp: 1500 }).first, null);
  assert.equal(judge(open, {}).first, null, "no sun figure, no first figure");
});

test("room for trees on the register alone: an edge shared with a neighbour, open ground behind it, clear of buildings", () => {
  const lat = 41.2, lon = 1.2, m = metresPerDegree(lat);
  const poly = (ring) => ({ exterior: ring, interiors: [] });
  const roofRing = square(lat, lon, 40, 8, 30); // a 40 m roof near the west side of a 100 m plot
  const roof = { ref: "0000001AA0000A", polygons: [poly(roofRing)], centroid: { lat: lat + 50 / m.lat, lon: lon + 28 / m.lon } };
  const mine = { ref: "0000001AA0000A", areaM2: 10000, polygons: [poly(square(lat, lon, 100))] };
  const east = { ref: "0000002AA0000A", areaM2: 10000, polygons: [poly(square(lat, lon, 100, 100, 0))] };
  const t = treeRoom(roof, [mine, east], [roofRing]);
  assert.ok(t.room >= TREE_RULES.minLine && t.room <= TREE_RULES.maxTrees, `${t.room} spots`);
  assert.equal(t.spots.length, t.room);
  assert.equal(t.plotM2, 10000);
  assert.ok(Math.abs(t.openM2 - 8400) < 30, `${t.openM2} m2 open`);
  for (const [la, lo] of t.spots) {
    const x = (lo - lon) * m.lon, y = (la - lat) * m.lat;
    assert.ok(x > 100 - TREE_RULES.fenceInsetM - 1 && x < 100, `a spot ${x.toFixed(1)} m east: not along the shared edge`);
    assert.ok(y > 0 && y < 100);
  }
  // No neighbour: every edge is a street, and a line could block a gate.
  assert.equal(treeRoom(roof, [mine], [roofRing]).room, 0);
  // A building standing on the strip: no room there.
  const shed = square(lat, lon, 96, 88, 2).map(([la, lo], i) => (i === 1 || i === 2 ? [la, lon + 99 / m.lon] : [la, lo]));
  assert.equal(treeRoom(roof, [mine, east], [roofRing, shed]).room, 0);
  // The roof's plot is not among the plots read: nothing is claimed.
  assert.equal(treeRoom(roof, [east], [roofRing]), null);
});

test("packing an area loses nothing that is drawn, and its totals are counted one way", () => {
  const ring = square(41.2, 1.2, 250);
  const back = unpackRing(packRing(ring, [41.2, 1.2]), [41.2, 1.2]);
  for (let i = 0; i < ring.length; i++) assert.ok(Math.abs(back[i][0] - ring[i][0]) < 6e-7 && Math.abs(back[i][1] - ring[i][1]) < 6e-7);
  // An area made of the test buildings, with an outline around all of them.
  let minLat = Infinity, minLon = Infinity, maxLat = -Infinity, maxLon = -Infinity;
  for (const b of fixtures) (minLat = Math.min(minLat, b.bbox.minLat)), (maxLat = Math.max(maxLat, b.bbox.maxLat)), (minLon = Math.min(minLon, b.bbox.minLon)), (maxLon = Math.max(maxLon, b.bbox.maxLon));
  const outline = [[minLat - 1e-4, minLon - 1e-4], [minLat - 1e-4, maxLon + 1e-4], [maxLat + 1e-4, maxLon + 1e-4], [maxLat + 1e-4, minLon - 1e-4]];
  const place = { id: "pl-test", osmId: 1, name: "Test area", region: "es-ct", areaHa: 30, lat: (minLat + maxLat) / 2, lon: (minLon + maxLon) / 2 };
  const file = areaFile(place, outline, [...fixtures, ...fixtures], [], { yieldKwhPerKwp: 1500, readAt: "2026-12-04T00:00:00.000Z", tiles: 2 });
  const refs = new Set(fixtures.map((b) => b.ref || JSON.stringify(b.centroid)));
  assert.equal(file.b.length, refs.size, "a building answered by two windows is counted once");
  assert.equal(file.complete, true);
  const area = readArea(file);
  assert.deepEqual(totalsOf(area.buildings), file.totals);
  assert.deepEqual(indexLine(file).open, file.totals.open);
  assert.equal(file.totals.open + file.totals.homes + file.totals.refused, file.b.length);
  for (const b of area.buildings) {
    const src = fixtures.find((x) => x.ref === b.ref);
    if (!src) continue;
    assert.equal(b.code, registerVerdict(src).code);
    if (b.code !== "candidate") assert.ok(b.reason.length > 15 && !b.first, `${b.ref}: a refusal with its reason and no figure`);
    else assert.ok(b.first && b.polygons.length === 1, `${b.ref}: one roof and a first figure`);
  }
  // A building outside the outline is not of this area.
  const inner = [[minLat - 1e-4, minLon - 1e-4], [minLat - 1e-4, (minLon + maxLon) / 2], [maxLat + 1e-4, (minLon + maxLon) / 2], [maxLat + 1e-4, minLon - 1e-4]];
  assert.ok(areaFile(place, inner, fixtures, [], { yieldKwhPerKwp: 1500 }).b.length < file.b.length);
  // The sheet of a building: the same lines whoever asks.
  const open = area.buildings.find((b) => b.code === "candidate");
  const s = sheetOf(open);
  assert.equal(s.register.ok, true);
  assert.match(s.first.note, /^Before any look: \d+% of the roof assumed free/);
  assert.match(s.ai.text, /^Not looked at/);
  assert.equal(sheetOf(open, { id: "rf_x", status: "skipped", skipReason: "The roof already carries panels (most).", inspection: { panels: "most" } }).ai.state, "refused");
  assert.deepEqual(sheetOf(open, { id: "rf_x", status: "proposed", cardId: "c1", inspection: { panels: "none" }, estimate: { kwp: 120, homes: 40 } }, { cardStatus: "waiting for approval" }).card, { kwp: "120 kWp", rest: "40 homes · waiting for approval", roofId: "rf_x" });
  assert.equal(useLabel("4_3_publicServices"), "public services");
  assert.equal(verdictOf("candidate").group, "open");
});

// ---------- what ships ----------
const files = fs.existsSync(DIR) ? fs.readdirSync(DIR).filter((f) => /^pl-w\d+\.json$/.test(f)) : [];
const index = fs.existsSync(path.join(DIR, "index.json")) ? JSON.parse(fs.readFileSync(path.join(DIR, "index.json"), "utf8")) : null;

test("every shipped area adds up: its buildings lie inside its outline, its figures recompute, its index line is its own", { skip: !files.length && "no inventory has been read yet (npm run orbit:inventory)" }, () => {
  assert.ok(index, "the inventory has an index");
  const known = new Map(estates.map((e) => [e.id, e]));
  const lines = new Map(index.areas.map((a) => [a.id, a]));
  const sum = { buildings: 0, open: 0, kwp: 0, treeRoom: 0 };
  for (const f of files) {
    const raw = fs.readFileSync(path.join(DIR, f), "utf8");
    for (const bad of ["/Users/", "/home/", "/private/", "/tmp/", "file:", "ANTHROPIC", "sk-ant"]) assert.ok(!raw.includes(bad), `${f} names ${bad}`);
    const file = JSON.parse(raw), place = known.get(file.id);
    assert.ok(place, `${f}: an area the explorer does not find`);
    assert.equal(file.name, place.name);
    assert.match(file._about, /never edited by hand/);
    const area = readArea(file);
    assert.deepEqual(totalsOf(area.buildings), file.totals, `${f}: the totals`);
    const outline = outlineOf(shapeOf.get(place.osmId));
    assert.equal(area.outline.length, outline.length);
    const refs = new Set();
    for (const b of area.buildings) {
      assert.ok(VERDICTS.some((v) => v.code === b.code), `${f}: unknown verdict ${b.code}`);
      assert.ok(inOutline(outline, b.centroid[0], b.centroid[1]), `${f}: ${b.ref} lies outside the area`);
      if (b.ref) { assert.match(b.ref, /^[0-9A-Z]{14}$/); assert.ok(!refs.has(b.ref), `${f}: ${b.ref} twice`); refs.add(b.ref); }
      if (b.code === "candidate") {
        assert.equal(b.polygons.length, 1, `${f}: ${b.ref} is one roof`);
        assert.ok(b.areaM2 >= RULES.minAreaM2 && b.areaM2 <= RULES.maxAreaM2);
        if (b.first) {
          const e = estimate({ areaM2: b.areaM2, usableFraction: b.first.share, yieldKwhPerKwp: file.yieldKwhPerKwp });
          assert.deepEqual([b.first.kwp, b.first.kwh, b.first.homes], [e.kwp, e.kwh_year, e.homes], `${f}: ${b.ref}'s first figure`);
          assert.ok(b.first.share <= INVENTORY.firstShare + 1e-9 && b.first.blocks >= 1);
        }
        if (b.trees) {
          assert.equal(b.trees.spots.length, b.trees.room);
          assert.ok(b.trees.room === 0 || (b.trees.room >= TREE_RULES.minLine && b.trees.room <= TREE_RULES.maxTrees), `${f}: ${b.ref} has ${b.trees.room} spots`);
        }
      } else {
        assert.ok(b.reason.length > 15, `${f}: ${b.ref} is refused without a reason`);
        assert.ok(!b.first && !b.trees, `${f}: ${b.ref} is refused and still has a figure`);
      }
    }
    const line = lines.get(file.id);
    if (line) {
      assert.deepEqual([line.buildings, line.open, line.kwp, line.treeRoom, line.complete], [file.totals.buildings, file.totals.open, file.totals.kwp, file.totals.treeRoom, file.complete], `${f}: its line in the index`);
      for (const k of Object.keys(sum)) sum[k] += file.totals[k];
    }
  }
  // The index is the sum of the files it lists, and lists only files that exist.
  for (const a of index.areas) assert.ok(files.includes(`${a.id}.json`), `the index lists ${a.id}, which has no file`);
  if (index.areas.length === files.length) for (const k of Object.keys(sum)) assert.equal(index.totals[k], sum[k], `the index's ${k}`);
  assert.equal(index.areasFound, estates.length);
  assert.equal(index.rules.firstShare, INVENTORY.firstShare);
});

test("a building is judged the same way in the inventory and in the campaign of the sample run", { skip: !files.length && "no inventory has been read yet" }, () => {
  const { state } = JSON.parse(fs.readFileSync(path.join(root, "public", "orbit", "demo-state.json"), "utf8"));
  const onRegister = new Set(VERDICTS.filter((v) => v.code !== "candidate").map((v) => v.code));
  let compared = 0;
  for (const place of state.places.filter((p) => p.scanned)) {
    if (!files.includes(`${place.id}.json`)) continue;
    const area = readArea(JSON.parse(fs.readFileSync(path.join(DIR, `${place.id}.json`), "utf8")));
    const byRef = new Map(area.buildings.map((b) => [b.ref, b]));
    for (const r of state.roofs.filter((x) => x.placeId === place.id && x.ref)) {
      const b = byRef.get(r.ref);
      if (!b) continue; // the campaign reads a window around the area's middle, which may reach past its outline
      compared += 1;
      const refusedOnRegister = r.status === "skipped" && onRegister.has(r.skip?.code);
      assert.equal(b.code, refusedOnRegister ? r.skip.code : "candidate", `${r.ref}: the campaign says ${r.status} ${r.skip?.code || ""}, the inventory ${b.code}`);
      if (b.code === "candidate") assert.equal(b.areaM2, r.areaM2, `${r.ref}: the same roof, the same area`);
    }
  }
  assert.ok(compared >= 20, `only ${compared} buildings could be compared`);
});
