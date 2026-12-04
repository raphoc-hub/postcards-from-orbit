// The panels of a roof. There is ONE layout (public/orbit/panel-plan.js) and every picture
// draws it: the printed card, the owner's page, the gallery, the desk, the projector, the visit.
// This file checks the rule itself by a second, independent method (distances measured point
// by point), that the estimate counts exactly what is drawn, that a roof with no room is
// refused, and that the server and the browser draw the same blocks. No network, no model.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-plan-"));
process.env.DATA_DIR = dir;
process.env.MOCK_LLM = "1";
for (const k of ["ORBIT_OFFLINE", "ORBIT_FIXTURES", "ORBIT_REGIONS", "ORBIT_EVAL"]) delete process.env[k];
process.env.ORBIT_FIXTURES = decodeURIComponent(new URL("../eval/orbit/fixtures", import.meta.url).pathname); // the tests' invented buildings, never the recorded real ones

const { panelPlan, roofPlan, blockCorners, planForRoof, geoBlocks, planSentence, BLOCK_SIZES, INSET_M } = await import("../public/orbit/panel-plan.js");
const { countedShare, roomForPanels, cardProblems, MIN_COUNTED_SHARE, RULES } = await import("../src/orbit/guards.js");
const { estimate } = await import("../src/orbit/estimate.js");
const { roofSvg, assumptionsNote } = await import("../src/orbit/card.js");

// ---------- shapes, in metres (x east, z south) ----------
const rectM = (x, z, w, h) => [[x, z], [x + w, z], [x + w, z + h], [x, z + h]];
const turn = (ring, a) => ring.map(([x, z]) => [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)]);
const one = (exterior, interiors = []) => [{ exterior, interiors }];
const area = (r) => Math.abs(r.reduce((s, p, i) => s + p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1], 0)) / 2;
const roofArea = (polys) => polys.reduce((s, p) => s + area(p.exterior) - (p.interiors || []).reduce((h, r) => h + area(r), 0), 0);
const inside = (ring, x, z) => {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};
const onRoof = (polys, x, z) => polys.some((p) => inside(p.exterior, x, z) && !(p.interiors || []).some((r) => inside(r, x, z)));
const distToSeg = (px, pz, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz;
  const t = l2 ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (pz - a[1]) * dz) / l2)) : 0;
  return Math.hypot(px - a[0] - t * dx, pz - a[1] - t * dz);
};
// The second method: walk round every block in 20 cm steps and measure how far each point is
// from every edge of the outline. Returns the smallest distance found.
function clearance(plan, polys) {
  const rings = polys.flatMap((p) => [p.exterior, ...(p.interiors || [])]);
  let min = Infinity;
  for (const c of blockCorners(plan)) {
    for (let i = 0; i < 4; i++) {
      const a = c[i], b = c[(i + 1) % 4], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.2);
      for (let k = 0; k < n; k++) {
        const x = a[0] + ((b[0] - a[0]) * k) / n, z = a[1] + ((b[1] - a[1]) * k) / n;
        assert.ok(onRoof(polys, x, z), `a block reaches off the roof at ${x.toFixed(1)}, ${z.toFixed(1)}`);
        for (const r of rings) for (let e = 0; e < r.length; e++) min = Math.min(min, distToSeg(x, z, r[e], r[(e + 1) % r.length]));
      }
    }
    // no corner of the outline, and so no small courtyard, lies inside a block
    for (const r of rings) for (const [x, z] of r) assert.ok(!inside(c, x, z), "a corner of the outline lies inside a block");
  }
  return min;
}
// Blocks are whole, clear of every edge, and their area is exactly the share the plan states.
function assertSound(plan, polys, label = "") {
  assert.ok(plan.blocks.length > 0, `${label}: blocks are drawn`);
  const min = clearance(plan, polys);
  assert.ok(min >= INSET_M - 0.02, `${label}: a block comes within ${min.toFixed(2)} m of an edge`);
  const drawn = plan.blocks.length * plan.pw * plan.ph, roof = roofArea(polys);
  assert.ok(Math.abs(drawn - plan.drawnShare * roof) < 0.5, `${label}: ${drawn.toFixed(1)} m2 drawn for a stated share of ${plan.drawnShare} of ${roof.toFixed(1)} m2`);
  assert.ok(plan.drawnShare <= plan.usable + 1e-9, `${label}: never more than the share asked for`);
  assert.ok(plan.ph <= plan.pw * 0.62, `${label}: a block is never deeper than its size allows`);
}

test("a plain roof: whole blocks, 1 m clear of every edge, covering exactly the share asked", () => {
  const polys = one(rectM(0, 0, 60, 40));
  const plan = roofPlan(polys, 0.5);
  assertSound(plan, polys, "rectangle");
  assert.equal(plan.drawnShare, 0.5);
  assert.equal(plan.pw, BLOCK_SIZES[0].cw * 0.94, "the large block");
  assert.equal(plan.angle, 0, "rows along the long wall");
  assert.match(planSentence(plan), /cover about 50% of the roof, the share the estimate assumes/);
});

test("a roof that is not square to the map: the rows follow its longest wall", () => {
  for (const deg of [17, 30, 75, 120, 163]) {
    const a = (deg * Math.PI) / 180, polys = one(turn(rectM(0, 0, 90, 35), a));
    const plan = roofPlan(polys, 0.6);
    assertSound(plan, polys, `${deg} degrees`);
    const d = (((plan.angle * 180) / Math.PI - deg) % 180 + 180) % 180;
    assert.ok(Math.min(d, 180 - d) < 0.1, `rows at ${((plan.angle * 180) / Math.PI).toFixed(1)} degrees for a roof turned ${deg}`);
    assert.equal(plan.drawnShare, 0.6);
  }
});

test("an inner corner, a courtyard, a small opening, two parts side by side: no block crosses any of them", () => {
  const L = one([[0, 0], [70, 0], [70, 22], [31, 22], [31, 55], [0, 55]]);
  assertSound(roofPlan(L, 0.7), L, "L-shaped roof");
  const yard = one(rectM(0, 0, 80, 60), [rectM(25, 18, 30, 24)]);
  const withYard = roofPlan(yard, 0.7);
  assertSound(withYard, yard, "roof with a courtyard");
  for (const [x, z] of withYard.blocks) assert.ok(!(x > 24 && x < 56 && z > 17 && z < 43), "a block sits in the courtyard");
  // An opening smaller than a block, right where a block would otherwise sit.
  const opening = one(rectM(0, 0, 60, 40), [rectM(29.5, 19.5, 1, 1)]);
  const plain = roofPlan(one(rectM(0, 0, 60, 40)), 0.9), holed = roofPlan(opening, 0.9);
  assertSound(holed, opening, "roof with a small opening");
  assert.ok(holed.blocks.length < plain.blocks.length, "the block over the opening is left out");
  // Two halls 1.5 m apart: nothing may bridge the gap.
  const two = [{ exterior: rectM(0, 0, 50, 30), interiors: [] }, { exterior: rectM(51.5, 0, 40, 30), interiors: [] }];
  const both = roofPlan(two, 0.6);
  assertSound(both, two, "two parts");
  for (const [x] of both.blocks) assert.ok(x < 50 || x > 51.5, "a block's middle is in the gap");
});

test("a building in several parts: every part that has room carries blocks, centred, along its own walls", () => {
  // A hall and, 12 m away, an annexe 13 m wide: with one grid for both, the annexe can fall between two columns and stay bare.
  const hall = { exterior: rectM(0, 0, 170, 38), interiors: [] }, annexe = { exterior: rectM(182, 3, 13, 45), interiors: [] };
  const both = roofPlan([hall, annexe], 0.9);
  assertSound(both, [hall, annexe], "hall and annexe");
  const onAnnexe = both.blocks.filter(([x]) => x > 182);
  assert.ok(onAnnexe.length >= 8, `${onAnnexe.length} blocks on the annexe`);
  // Centred: the field of blocks leaves about the same margin on both sides of each part.
  for (const [label, part, x0, x1, z0, z1] of [["hall", both.blocks.filter(([x]) => x < 170), 0, 170, 0, 38], ["annexe", onAnnexe, 182, 195, 3, 48]]) {
    const xs = part.map((b) => b[0]), zs = part.map((b) => b[1]);
    const left = Math.min(...xs) - both.pw / 2 - x0, right = x1 - (Math.max(...xs) + both.pw / 2), top = Math.min(...zs) - both.ph / 2 - z0, bottom = z1 - (Math.max(...zs) + both.ph / 2);
    assert.ok(Math.abs(left - right) <= 1 && Math.abs(top - bottom) <= 0.6, `${label}: margins ${left.toFixed(2)} / ${right.toFixed(2)} m across, ${top.toFixed(2)} / ${bottom.toFixed(2)} m along`);
  }
  // Both parts are square to each other: one direction for the whole building, no block carries its own.
  assert.ok(both.blocks.every((b) => b.length === 2));
  // A wing that stands at 35 degrees to the hall gets rows along its own long wall.
  const wing = { exterior: turn(rectM(0, 0, 60, 22), (35 * Math.PI) / 180).map(([x, z]) => [x + 190, z + 10]), interiors: [] };
  const angled = roofPlan([hall, wing], 0.9);
  assertSound(angled, [hall, wing], "hall and angled wing");
  const own = angled.blocks.filter((b) => b.length === 3);
  assert.ok(own.length >= 8 && own.every((b) => Math.abs(b[2] - (35 * Math.PI) / 180) < 0.001), `${own.length} blocks follow the wing's own wall`);
  assert.equal(angled.angle, 0, "the building's direction stays the hall's");
  // One hall that the register cut in two keeps one direction, whatever the longest wall of each piece.
  const cut = [{ exterior: rectM(0, 0, 60, 40), interiors: [] }, { exterior: rectM(60, 0, 38, 40), interiors: [] }];
  const one = roofPlan(cut, 0.9);
  assertSound(one, cut, "a hall in two pieces");
  assert.ok(one.blocks.every((b) => b.length === 2), "the second piece does not turn its rows");
  // The hall carries the same blocks whether it stands alone or beside a part far enough away.
  // (panelPlan: one size of block, so the comparison is like for like.)
  const alone = panelPlan([hall], 0.9).blocks, far = { exterior: rectM(400, 0, 60, 40), interiors: [] };
  assert.deepEqual(panelPlan([hall, far], 0.9).blocks.filter(([x]) => x < 170), alone);
});

test("when whole blocks cannot reach the share asked, the plan says what was reached, as a whole percent", () => {
  const polys = one(rectM(0, 0, 60, 40));
  const plan = roofPlan(polys, 0.9);
  assertSound(plan, polys, "full roof");
  assert.ok(plan.drawnShare < 0.9 && plan.drawnShare > 0.6, `reached ${plan.drawnShare}`);
  assert.equal(plan.drawnShare, Math.round(plan.drawnShare * 100) / 100, "a whole percent");
  assert.equal(plan.usable, 0.9);
  assert.match(planSentence(plan), new RegExp(`cover about ${Math.round(plan.drawnShare * 100)}% of the roof; the estimate assumes 90%, and that is all that fits in whole blocks`));
});

test("a small share: fewer blocks, spread over the roof, and still exactly that share", () => {
  const polys = one(rectM(0, 0, 60, 40));
  const plan = roofPlan(polys, 0.08);
  assertSound(plan, polys, "8%");
  assert.equal(plan.drawnShare, 0.08);
  assert.ok(plan.ph >= 1.2 - 1e-6, "blocks are not drawn as slivers");
  const xs = plan.blocks.map((b) => b[0]), zs = plan.blocks.map((b) => b[1]);
  assert.ok(Math.max(...xs) - Math.min(...xs) > 30 && Math.max(...zs) - Math.min(...zs) > 15, "spread across the roof, not bunched in a corner");
});

test("a narrow roof gets smaller blocks; a strip too thin for any block gets none", () => {
  const narrow = one(rectM(0, 0, 120, 5));
  assert.equal(panelPlan(narrow, 0.5).blocks.length, 0, "the large block does not fit in 5 m");
  const plan = roofPlan(narrow, 0.5);
  assertSound(plan, narrow, "5 m wide roof");
  assert.ok(plan.pw < 4, `smaller blocks, ${plan.pw} m wide`);
  // Large roofs keep the large block even when parts of them are narrow: the picture stays readable.
  const large = one([[0, 0], [200, 0], [200, 90], [100, 90], [100, 95], [0, 95]]);
  assert.equal(roofPlan(large, 0.9).pw, BLOCK_SIZES[0].cw * 0.94);
  const strip = one(rectM(0, 0, 200, 3));
  const none = roofPlan(strip, 0.6);
  assert.deepEqual([none.blocks.length, none.drawnShare, none.panelM2], [0, 0, 0]);
  assert.match(planSentence(none), /No whole block of panels fits/);
  assert.equal(roofPlan(one(rectM(0, 0, 6, 6)), 0.6).blocks.length, 0, "under 60 m2 there is nothing to plan");
});

test("sixty roofs of every shape and direction: sound each time, and asking for the counted share gives the same blocks", () => {
  let seed = 7;
  const rnd = () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  let drawn = 0, capped = 0;
  for (let i = 0; i < 60; i++) {
    const w = 8 + rnd() * 140, h = 5 + rnd() * 70, rot = rnd() * Math.PI;
    let ring;
    if (i % 3 === 0) ring = rectM(0, 0, w, h);
    else if (i % 3 === 1) { const nx = w * (0.3 + rnd() * 0.4), nz = h * (0.3 + rnd() * 0.4); ring = [[0, 0], [w, 0], [w, nz], [nx, nz], [nx, h], [0, h]]; }
    else { const a = w * 0.3, b = w * 0.7, d = h * (0.3 + rnd() * 0.4); ring = [[0, 0], [w, 0], [w, h], [b, h], [b, d], [a, d], [a, h], [0, h]]; }
    const polys = one(turn(ring, rot));
    const u = [0.9, 0.6, 0.35, 0.1][i % 4];
    const plan = roofPlan(polys, u);
    if (!plan.blocks.length) { assert.equal(plan.drawnShare, 0); continue; }
    drawn++;
    if (plan.drawnShare < u) capped++;
    assertSound(plan, polys, `roof ${i} (${w.toFixed(0)} x ${h.toFixed(0)} m, share ${u})`);
    // The estimate counts plan.drawnShare; every picture then asks for that share. Same blocks.
    const again = roofPlan(polys, plan.drawnShare);
    assert.equal(again.drawnShare, plan.drawnShare, `roof ${i}`);
    assert.deepEqual([again.blocks, again.pw, again.ph, again.angle], [plan.blocks, plan.pw, plan.ph, plan.angle], `roof ${i}: the same blocks`);
  }
  assert.ok(drawn >= 45 && capped >= 8, `${drawn} roofs drawn, ${capped} of them short of the share asked`);
});

// ---------- from the register's coordinates ----------
const LAT = 41.64, LON = -1.0, MLAT = 111320, MLON = 111320 * Math.cos((LAT * Math.PI) / 180);
const geo = (ring) => ring.map(([x, z]) => [LAT - z / MLAT, LON + x / MLON]); // [lat, lon], as the register stores it
const bbox = { minLat: LAT - 0.0012, maxLat: LAT + 0.0005, minLon: LON - 0.0006, maxLon: LON + 0.0024 };
const tile = { width: 1024, height: 768, bbox, file: "x.jpg", source: "Test photo", fetchedAt: "2026-12-03T10:00:00Z" };
const verdict = (usable_fraction) => ({ roof_type: "flat", existing_panels: "none", obstructions: [], usable_fraction, confidence: 0.9, reason: "Clear flat roof." });
const yardRing = turn(rectM(0, 0, 80, 60), 0.3), yardHole = turn(rectM(25, 18, 30, 24), 0.3);
const roofs = {
  wide: { id: "rf_planwide1", ref: "1000001XM7110A", polygons: [{ exterior: geo(rectM(0, 0, 60, 40)), interiors: [] }], areaM2: 2400, inspection: verdict(0.5) },
  full: { id: "rf_planfull1", ref: "1000002XM7110A", polygons: [{ exterior: geo(yardRing), interiors: [geo(yardHole)] }], areaM2: 4080, inspection: verdict(0.9) },
  strip: { id: "rf_planstrip", ref: "1000003XM7110A", polygons: [{ exterior: geo(rectM(0, 70, 200, 3)), interiors: [] }], areaM2: 600, inspection: verdict(0.6) },
};
for (const r of Object.values(roofs)) Object.assign(r, { placeId: "pl-test", use: "3_industrial", dwellings: 0, condition: "functional", status: "inspected", tile, address: "CL EXAMPLE 1, 50197 ZARAGOZA" });

test("the estimate may count only what whole blocks cover", () => {
  assert.deepEqual(countedShare(roofs.wide), { judged: 0.5, counted: 0.5, blocks: countedShare(roofs.wide).blocks });
  const full = countedShare(roofs.full);
  assert.ok(full.counted < 0.9 && full.counted >= 0.5 && full.blocks > 20, `counted ${full.counted}`);
  assert.equal(full.counted, Math.round(full.counted * 100) / 100);
  assert.deepEqual(countedShare(roofs.strip), { judged: 0.6, counted: 0, blocks: 0 });
  assert.deepEqual(countedShare({ id: "x", inspection: verdict(0.6), polygons: [] }), { judged: 0.6, counted: 0, blocks: 0 });
  assert.deepEqual(countedShare({ id: "y", polygons: roofs.wide.polygons }), { judged: 0, counted: 0, blocks: 0 });
  assert.ok(MIN_COUNTED_SHARE >= 0.05);
  // Before any model looks: is there room at all? Asked at the scan, so a refusal costs nothing.
  assert.equal(RULES.minPanelRoom, 0.25);
  const wideRoom = roomForPanels(roofs.wide);
  assert.ok(wideRoom.ok && wideRoom.most > 0.6 && wideRoom.reason === "", JSON.stringify(wideRoom));
  const stripRoom = roomForPanels(roofs.strip);
  assert.deepEqual([stripRoom.ok, stripRoom.most], [false, 0]);
  assert.match(stripRoom.reason, /could cover at most 0% of this outline, under the 25% minimum: too narrow or too broken up to draw or to count\. No model looked at it\./);
  // A building the register holds as many small pieces: a few small blocks fit, far too few to stand for the roof.
  const pieces = Array.from({ length: 20 }, (_, i) => ({ exterior: geo(rectM((i % 5) * 9, 100 + Math.floor(i / 5) * 8, i === 0 ? 8.5 : 5, 6)), interiors: [] }));
  const broken = roomForPanels({ id: "rf_planbroke", polygons: pieces, areaM2: 621 });
  assert.ok(!broken.ok && broken.most < 0.25, JSON.stringify(broken));
  assert.equal(roomForPanels(roofs.full).ok, true);
  // A card whose estimate counts the inspector's 90% where 7x% fits is blocked, in code.
  const over = { ...roofs.full, estimate: estimate({ areaM2: 4080, usableFraction: 0.9, yieldKwhPerKwp: 1500 }) };
  assert.ok(cardProblems(over).some((p) => /share the inspector judged usable/.test(p)));
  const right = { ...roofs.full, estimate: estimate({ areaM2: 4080, usableFraction: full.counted, yieldKwhPerKwp: 1500 }) };
  assert.ok(!cardProblems(right).some((p) => /share the inspector judged usable/.test(p)));
});

// The register, started on a file that already holds three inspected roofs.
fs.mkdirSync(path.join(dir, "orbit"), { recursive: true });
fs.writeFileSync(path.join(dir, "orbit", "orbit.json"), JSON.stringify({
  schema: "orbit-1",
  campaign: { id: "cmp_plan", stage: "estimate", mock: true, fixtures: true, createdAt: "2026-12-03T10:00:00Z" },
  places: [{ id: "pl-test", kind: "estate", name: "Test estate", region: "aragon", lat: LAT, lon: LON, scanned: true, yieldKwhPerKwp: 1500, yieldSource: "test", yieldFetchedAt: "2026-12-03T10:00:00Z" }],
  roofs: Object.values(roofs),
}));
const { connectOrbit } = await import("../src/mcp/client.js");
const reg = await connectOrbit();
after(async () => {
  await reg.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
const db = () => JSON.parse(fs.readFileSync(path.join(dir, "orbit", "orbit.json"), "utf8"));
const events = () => fs.readFileSync(path.join(dir, "orbit", "events.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));

test("the register's estimate: the judged share when it fits, less when it does not, and a refusal when nothing fits", async () => {
  const wide = await reg.call("estimate", { roofId: roofs.wide.id });
  assert.equal(wide.isError, false, wide.text);
  let r = db().roofs.find((x) => x.id === roofs.wide.id);
  assert.equal(r.estimate.inputs.usable_fraction, 0.5);
  assert.deepEqual([r.estimate.layout.judged, r.estimate.layout.counted], [0.5, 0.5]);
  assert.equal(r.estimate.kwp, estimate({ areaM2: 2400, usableFraction: 0.5, yieldKwhPerKwp: 1500 }).kwp);
  assert.ok(!events().some((e) => e.ref === roofs.wide.id && e.kind === "guard_block"));

  const full = await reg.call("estimate", { roofId: roofs.full.id });
  assert.equal(full.isError, false, full.text);
  r = db().roofs.find((x) => x.id === roofs.full.id);
  const counted = countedShare(roofs.full).counted;
  assert.equal(r.estimate.inputs.usable_fraction, counted, "the estimate counts what is drawn");
  assert.deepEqual(r.estimate.layout, { judged: 0.9, counted, blocks: countedShare(roofs.full).blocks, steps: 0 });
  assert.equal(r.estimate.kwp, estimate({ areaM2: 4080, usableFraction: counted, yieldKwhPerKwp: 1500 }).kwp);
  assert.ok(r.estimate.kwp < estimate({ areaM2: 4080, usableFraction: 0.9, yieldKwhPerKwp: 1500 }).kwp);
  assert.equal(r.status, "estimated");
  assert.ok(events().some((e) => e.ref === roofs.full.id && e.kind === "guard_block" && new RegExp(`counts ${Math.round(counted * 100)}% of the roof, not the 90%`).test(e.summary)), "the log says the share was cut and why");
  assert.match(assumptionsNote(r.estimate), new RegExp(`${Math.round(counted * 100)}% of it counted \\(an AI judged 90% usable from the photo; whole blocks of panels, 1 m clear of every edge, cover ${Math.round(counted * 100)}%\\)`));
  assert.match(assumptionsNote(db().roofs.find((x) => x.id === roofs.wide.id).estimate), /50% of it usable \(judged by an AI from the photo\)/);
  assert.deepEqual(cardProblems({ ...r, text: null }).filter((p) => /share the inspector/.test(p)), []);

  const strip = await reg.call("estimate", { roofId: roofs.strip.id });
  assert.equal(strip.isError, true);
  assert.match(strip.data.error, /Whole blocks of panels, 1 m clear of every edge, cover 0% of this outline \(the inspector judged 60% usable\): too little to draw or to count\./);
  r = db().roofs.find((x) => x.id === roofs.strip.id);
  assert.deepEqual([r.status, r.skip.code, r.estimate], ["skipped", "no_layout", undefined]);
  // Refused for good: asking again does not bring it back, and no card can be made for it.
  assert.equal((await reg.call("estimate", { roofId: roofs.strip.id })).isError, true);
  const card = await reg.call("propose_card", { roofId: roofs.strip.id, why: "Test." });
  assert.equal(card.isError, true);
  assert.equal(db().cards.length, 0);
});

// ---------- the same blocks on the card and on every screen ----------
globalThis.location ??= { search: "", pathname: "/", origin: "http://localhost", href: "http://localhost/" };
const lib = await import("../public/orbit/lib.js");
const numbers = (d) => d.match(/-?\d+(?:\.\d+)?/g).map(Number);

test("the browser draws the blocks the card prints: same count, same places, for a plain roof and one with a courtyard", () => {
  for (const key of ["wide", "full"]) {
    const stored = db().roofs.find((x) => x.id === roofs[key].id);
    // What the server prints on the card.
    const svg = roofSvg(stored, "tile.jpg");
    const cardD = svg.match(/<path class="panels" d="([^"]+)"/)[1];
    // What a screen draws from the roof as the API sends it.
    const seen = lib.normRoof({ ...stored, tileUrl: `/api/orbit/tile/${stored.id}.jpg` });
    assert.equal(seen.parts.length, 1);
    assert.equal(seen.parts[0].interiors.length, key === "full" ? 1 : 0, "the browser knows which ring is a courtyard");
    assert.equal(seen.estimate.usable, stored.estimate.inputs.usable_fraction);
    assert.equal(seen.estimate.judged, stored.estimate.layout.judged);
    const plan = lib.planOf(seen), serverPlan = planForRoof(stored.polygons, stored.estimate.inputs.usable_fraction);
    assert.equal(plan.blocks.length, serverPlan.blocks.length, `${key}: the same number of blocks`);
    assert.equal(plan.drawnShare, stored.estimate.inputs.usable_fraction, `${key}: the share drawn is the share counted`);
    const a = geoBlocks(plan).flat(2), b = geoBlocks(serverPlan).flat(2);
    assert.ok(a.every((v, i) => Math.abs(v - b[i]) < 1e-7), `${key}: the same corners, to a centimetre`);
    const fig = lib.roofFigure(seen, { bare: true, credit: false, lazy: false });
    const figD = fig.match(/<path class="panels" d="([^"]+)"/)[1];
    const x = numbers(cardD), y = numbers(figD);
    assert.equal(x.length, y.length);
    assert.equal(x.length, plan.blocks.length * 8);
    assert.ok(x.every((v, i) => Math.abs(v - y[i]) <= 0.11), `${key}: the screen's blocks are the card's, pixel for pixel`);
    assert.doesNotMatch(fig, /<pattern|url\(#/);
    assert.match(fig, /<path class="joints" d="M/);
    // Every corner of every block is on the roof in the register's own coordinates.
    const ring = stored.polygons[0].exterior.map(([la, lo]) => [lo, la]), holes = stored.polygons[0].interiors.map((h) => h.map(([la, lo]) => [lo, la]));
    for (const [la, lo] of geoBlocks(plan).flat()) assert.ok(inside(ring, lo, la) && !holes.some((h) => inside(h, lo, la)), `${key}: a block corner is off the roof`);
  }
  // A skipped roof and a roof not looked at yet show no panels at all.
  const strip = lib.normRoof({ ...db().roofs.find((x) => x.id === roofs.strip.id), tileUrl: "/api/orbit/tile/rf_planstrip.jpg" });
  assert.doesNotMatch(lib.roofFigure(strip, { bare: true }), /class="panels"/);
  assert.deepEqual([strip.status, strip.skipCode, lib.skipLabel(strip.skipCode)], ["skipped", "no_layout", "No room for whole blocks of panels"]);
  const fresh = lib.normRoof({ ...roofs.wide, status: "candidate", inspection: null, estimate: null, tileUrl: "/api/orbit/tile/rf_planwide1.jpg" });
  assert.doesNotMatch(lib.roofFigure(fresh, { bare: true }), /class="panels"/);
});
