// The tree half of a plan. The trees that stand today are found in the infrared aerial photo; a
// line of new ones is placed by rule on the open ground of the roof's own plot. This file checks,
// on invented pictures and plots (no network, no model): the PNG reader; that crowns are found
// where they are and that lawns and planted roofs are not trees; that a new tree only ever stands
// where the rule allows (inside the plot, beside a neighbour and never on the street side, with
// open ground behind it, clear of buildings, of the roof, of standing trees, on empty ground);
// that the stored figures add up; and that the card, the sentence and the visit all show the same
// trees. The same rule on real plots is checked in test/orbit-replay.test.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

process.env.MOCK_LLM = "1";
const { decodePng, vegetationMask, depthOf, findCrowns, crownsOfWindow, planTreeLine, groundReader, treesOfPlot, treeProblems, distanceToRing, TREE_RULES } = await import("../src/orbit/trees.js");
const { treeSentence, treeShort, whyNoLine } = await import("../public/orbit/tree-plan.js");
const { encodePng, composeVisit, lightMap, treesOfVisit, NEW_TREE, TREES_DISCLOSURE } = await import("../src/orbit/visit-build.js");
const { roofSvg, treeNote, renderCard } = await import("../src/orbit/card.js");
const { parsePlotsGml, wfsPlotsUrl, wmsTileUrl, ICGC_INFRARED_LAYER } = await import("../src/orbit/geo.js");

// ---------- an invented infrared picture ----------
// Grey ground; a tree is a disc bright in near-infrared (red channel) and dark in red (green channel).
const GROUND = [118, 120, 122], LEAF = [205, 62, 70], SHADE = [40, 14, 16];
function picture(size, half, { trees = [], lawns = [], clutter = [] } = {}) {
  const mpp = (2 * half) / size, rgb = new Uint8Array(size * size * 3);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const X = x * mpp - half + mpp / 2, Z = y * mpp - half + mpp / 2;
    let c = GROUND;
    for (const [lx, lz, lw, lh] of lawns) if (X >= lx && X <= lx + lw && Z >= lz && Z <= lz + lh) c = LEAF;
    for (const [tx, tz, r] of trees) if (Math.hypot(X - tx, Z - tz) <= r) c = LEAF;
    // things standing on the ground: light and dark patches a metre or two wide
    for (const [cx, cz, cw, ch] of clutter) if (X >= cx && X <= cx + cw && Z >= cz && Z <= cz + ch) c = (Math.floor(X / 2) + Math.floor(Z / 2)) % 2 ? [235, 236, 238] : [30, 31, 33];
    rgb.set(c, (y * size + x) * 3);
  }
  return { width: size, height: size, rgb };
}
const rect = (x0, z0, x1, z1) => [[x0, z0], [x1, z0], [x1, z1], [x0, z1]];
const inside = (r, x, z) => r.reduce((c, a, i) => {
  const b = r[(i + 1) % r.length];
  return (a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0] ? !c : c;
}, false);

test("the PNG reader gives back the pixels that were written, whatever row filter the file uses", () => {
  const w = 37, h = 23, rgb = new Uint8Array(w * h * 3);
  for (let i = 0; i < rgb.length; i++) rgb[i] = (i * 31 + (i >> 3) * 7) & 255;
  assert.deepEqual(decodePng(encodePng(w, h, rgb)).rgb, rgb, "the project's own writer");
  // The same picture written with each of the five filters in turn, with and without an alpha channel.
  for (const ch of [3, 4]) {
    const stride = w * ch, px = new Uint8Array(stride * h);
    for (let i = 0; i < w * h; i++) (px.set(rgb.subarray(i * 3, i * 3 + 3), i * ch), ch === 4 && (px[i * ch + 3] = 255));
    const raw = Buffer.alloc((stride + 1) * h);
    for (let y = 0; y < h; y++) {
      const f = y % 5;
      raw[y * (stride + 1)] = f;
      for (let x = 0; x < stride; x++) {
        const cur = px[y * stride + x], a = x >= ch ? px[y * stride + x - ch] : 0, b = y ? px[(y - 1) * stride + x] : 0, c = x >= ch && y ? px[(y - 1) * stride + x - ch] : 0;
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
        raw[y * (stride + 1) + 1 + x] = (cur - pred) & 255;
      }
    }
    const chunk = (type, data) => {
      const out = Buffer.alloc(data.length + 12);
      out.writeUInt32BE(data.length, 0);
      out.write(type, 4, "ascii");
      data.copy(out, 8);
      out.writeUInt32BE(zlib.crc32(out.subarray(4, data.length + 8)), data.length + 8);
      return out;
    };
    const head = Buffer.alloc(13);
    head.writeUInt32BE(w, 0);
    head.writeUInt32BE(h, 4);
    head.set([8, ch === 4 ? 6 : 2, 0, 0, 0], 8);
    const idat = zlib.deflateSync(raw);
    // split the data over two chunks, as large files are
    const file = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", idat.subarray(0, 40)), chunk("IDAT", idat.subarray(40)), chunk("IEND", Buffer.alloc(0))]);
    assert.deepEqual(decodePng(file).rgb, rgb, `${ch} channels`);
  }
  assert.throws(() => decodePng(Buffer.from("not a picture at all, just some words that are long enough to be read as a file")), /Not a PNG/);
  assert.throws(() => decodePng(null), /Not a PNG/);
});

test("crowns are found where the trees are; a lawn, a wood and a planted roof are not trees", () => {
  const half = 100, size = 400; // half a metre a pixel, like the real photo
  const trees = [[-60, -60, 3], [-52, -60, 3], [-44, -60, 3], [10, 40, 2], [70, -20, 4.5]];
  const pic = picture(size, half, { trees: [...trees, [40, 60, 2.5]], lawns: [[-90, 20, 40, 40]] });
  const mask = vegetationMask(pic);
  assert.equal(mask[0], 0, "bare ground is not vegetation");
  const mpp = (2 * half) / size, found = findCrowns(mask, size, size, mpp).map((c) => ({ x: c.x * mpp - half + mpp / 2, z: c.y * mpp - half + mpp / 2, radM: c.radM }));
  for (const [x, z, r] of [...trees, [40, 60, 2.5]]) {
    const hit = found.filter((c) => Math.hypot(c.x - x, c.z - z) < 1.5);
    assert.equal(hit.length, 1, `the tree at ${x}, ${z} is found once`);
    assert.ok(Math.abs(hit[0].radM - r) <= 1, `its crown is about ${r} m (${hit[0].radM})`);
  }
  assert.equal(found.length, trees.length + 1, "and nothing else: the lawn gives no crown");
  assert.ok(!found.some((c) => c.x > -92 && c.x < -48 && c.z > 18 && c.z < 62), "no crown on or at the edge of the lawn");
  // A tree-like patch on a building is a planted roof: it does not stand up.
  const roofGarden = crownsOfWindow(pic, half, [rect(30, 50, 50, 70)]);
  assert.equal(roofGarden.crowns.length, trees.length);
  assert.ok(!roofGarden.crowns.some((c) => inside(rect(30, 50, 50, 70), c.x, c.z)));
  // Shadow is not vegetation, however red it leans.
  const dark = picture(40, 10, {});
  for (let i = 0; i < dark.rgb.length; i += 3) dark.rgb.set(SHADE, i);
  assert.equal(vegetationMask(dark).reduce((n, v) => n + v, 0), 0);
  // The depth of a patch: zero outside it, growing toward its middle.
  const d = depthOf(Uint8Array.from([0, 0, 0, 0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0, 0, 0, 0, 0, 0]), 5, 5);
  assert.equal(d[0], 0);
  assert.equal(d[6], 1);
  assert.equal(d[12], 2);
});

// ---------- an invented plot ----------
// 120 m wide, 80 m deep. The street runs along its south edge; neighbours stand on the other three
// sides. A hall leaves a 30 m yard on the east, a 5 m passage on the west, 12 m at the back (north).
const PLOT = rect(-60, -40, 60, 40);
const HALL = rect(-55, -28, 30, 22);
const NEIGHBOURS = [rect(60, -40, 160, 40), rect(-160, -40, -60, 40), rect(-60, -120, 60, -40)];
const plan = (over = {}, rules = {}) => planTreeLine({ plot: PLOT, neighbours: NEIGHBOURS, buildings: [HALL], roof: [HALL], crowns: [], ground: () => ({ green: false, busy: false }), ...over }, rules);

test("a line of new trees: only beside a neighbour, with open ground behind it, clear of everything", () => {
  const res = plan();
  const all = res.lines.flatMap((l) => l.spots);
  assert.ok(all.length >= TREE_RULES.minLine, "the east yard takes a line");
  assert.deepEqual([...new Set(res.lines.map((l) => l.side))], ["east"], "the east yard, and never the street side, the narrow passage or the strip under the roof's own wall");
  for (const l of res.lines) {
    assert.ok(l.trees >= TREE_RULES.minLine);
    assert.equal(l.lengthM, (l.trees - 1) * TREE_RULES.spacingM);
    assert.equal(l.spots.length, l.trees);
    for (let i = 1; i < l.spots.length; i++) assert.ok(Math.abs(Math.hypot(l.spots[i][0] - l.spots[i - 1][0], l.spots[i][1] - l.spots[i - 1][1]) - TREE_RULES.spacingM) < 0.2, "one tree every 8 m");
  }
  for (const [x, z] of all) {
    assert.ok(inside(PLOT, x, z), "inside the plot");
    assert.ok(Math.abs(distanceToRing(PLOT, x, z) - TREE_RULES.fenceInsetM) < 0.2, "2.5 m inside the fence");
    assert.ok(distanceToRing(HALL, x, z, { solid: true }) >= 10, "at least 10 m from the roof that gets the panels");
    assert.ok(z < 40 - 5, "not along the street");
  }
  // Every spot along the street edge was refused for that reason, the west passage as too narrow,
  // and the 12 m at the back as too close to the roof that gets the panels (trees would shade them).
  assert.ok(res.why.street >= 10);
  assert.ok(res.why.narrow >= 5);
  assert.ok(res.why.roof >= 8);
  for (const s of res.spots.filter((q) => q.side === "north" && q.x > -50 && q.x < 25)) assert.equal(s.why, "roof");
  // Behind a building that gets no panels, the same strip takes a line: 12 m is wide enough.
  assert.deepEqual([...new Set(plan({ roof: [] }).lines.map((l) => l.side))].sort(), ["east", "north"]);
  for (const s of res.spots.filter((q) => q.side === "south")) assert.equal(s.keep, false);
  for (const s of res.spots.filter((q) => q.side === "west" && q.z > -28 && q.z < 22)) assert.equal(s.keep, false, "the 5 m passage beside the hall");
  assert.ok(!res.lines.some((l) => l.side === "west" || l.side === "south"));
  // With no neighbour on the east either, that fence is a street too: nothing is left.
  assert.deepEqual(plan({ neighbours: NEIGHBOURS.slice(1) }).lines, []);
  assert.equal(plan({ neighbours: [] }).lines.length, 0, "a plot with streets all round gets no line");
});

test("no new tree where one stands, where the ground is green or in use, or where a line would be a stump", () => {
  const base = plan(), east = base.lines.find((l) => l.side === "east");
  // Trees already along the east fence: nothing is added there.
  const planted = plan({ crowns: east.spots.map(([x, z]) => ({ x, z, radM: 2 })) });
  assert.ok(!planted.lines.some((l) => l.side === "east"));
  assert.ok(planted.why.tree >= east.trees);
  // The photo shows the ground in use, or green already.
  assert.equal(plan({ ground: () => ({ green: false, busy: true }) }).lines.length, 0);
  assert.ok(plan({ ground: () => ({ green: false, busy: true }) }).why.busy > 0);
  assert.equal(plan({ ground: () => ({ green: true, busy: false }) }).lines.length, 0);
  // A building in the yard splits the fence into stretches too short to be a line.
  const sheds = [];
  for (let z = -34; z < 40; z += 20) sheds.push(rect(48, z, 56, z + 8));
  assert.ok(!plan({ buildings: [HALL, ...sheds] }).lines.some((l) => l.side === "east"), "a row of sheds along the fence leaves no line");
  // The cap holds, and a wider strip can be asked for.
  assert.ok(plan({}, { maxTrees: 6 }).lines.reduce((s, l) => s + l.trees, 0) <= 6);
  assert.equal(plan({}, { stripM: 35 }).lines.length, 0, "a yard of 30 m is not 35");
  assert.ok(!plan({ roof: [] }, { stripM: 15 }).lines.some((l) => l.side === "north"), "12 m at the back is not 15");
  assert.deepEqual(planTreeLine({ plot: null }).lines, []);
});

test("the ground under a future crown is read from the photo: bare ground is free, things standing there are not", () => {
  const half = 100, size = 400;
  const pic = picture(size, half, { clutter: [[20, -20, 30, 40]], lawns: [[-80, -80, 30, 30]] });
  const read = groundReader(pic, vegetationMask(pic), half);
  assert.deepEqual([read(-20, 50).green, read(-20, 50).busy], [false, false], "bare ground");
  assert.equal(read(35, 0).busy, true, "lorries and pallets");
  assert.equal(read(-65, -65).green, true, "a lawn");
  assert.equal(read(500, 500).busy, true, "outside the photo nothing is known, so nothing is planted");
});

// ---------- the whole thing on one plot ----------
const half = 100, toLatLon = ([x, z]) => [41.2 - z / 111000, 1.5 + x / 83000], toM = (la, lo) => [(lo - 1.5) * 83000, -(la - 41.2) * 111000];
const STANDING = [[-40, 32, 3], [-30, 32, 3], [-20, 32, 3], [90, 0, 3]]; // three in the car park by the street, one next door
const survey = (over = {}) => treesOfPlot({ ref: "PLOT1", picture: picture(400, half, { trees: STANDING }), half, plots: [{ ref: "PLOT1", areaM2: 9600, ring: PLOT }, ...NEIGHBOURS.map((ring, i) => ({ ref: `N${i}`, areaM2: 8000, ring }))], buildings: [HALL], roofRings: [HALL], toLatLon, ...over });

test("one plot's trees: counted on the plot only, new ones stored as points, and the figures add up", () => {
  const { trees, crowns } = survey();
  assert.equal(crowns.length, 4, "every crown of the window, for the visit");
  assert.equal(trees.standing, 3, "the neighbour's tree is not this plot's");
  assert.deepEqual(trees.plot, { ref: "PLOT1", areaM2: 9600, openM2: 9600 - 85 * 50 });
  const count = trees.lines.reduce((s, l) => s + l.trees, 0);
  assert.ok(count >= TREE_RULES.minLine);
  assert.equal(trees.planned.length, count);
  assert.equal(trees.shadeM2, Math.round(count * Math.PI * 9));
  for (const [la, lo] of trees.planned) assert.ok(inside(PLOT, ...toM(la, lo)), "stored as places on the Earth, inside the plot");
  assert.deepEqual(treeProblems(trees, { plotRing: PLOT, roofRings: [HALL], toM }), []);
  // Anything that no longer adds up is caught.
  assert.match(treeProblems({ ...trees, planned: trees.planned.slice(1) })[0], /do not add up/);
  assert.match(treeProblems({ ...trees, shadeM2: trees.shadeM2 + 50 })[0], /shade figure/);
  assert.match(treeProblems({ ...trees, lines: trees.lines.map((l) => ({ ...l, lengthM: l.lengthM + 8 })) })[0], /spacing/);
  assert.match(treeProblems({ ...trees, planned: [toLatLon([200, 0]), ...trees.planned.slice(1)] }, { plotRing: PLOT, roofRings: [HALL], toM })[0], /outside the roof's own plot/);
  assert.match(treeProblems({ ...trees, planned: [toLatLon([0, 0]), ...trees.planned.slice(1)] }, { plotRing: PLOT, roofRings: [HALL], toM })[0], /on the roof/);
  assert.deepEqual(treeProblems(null), [], "a roof with no tree plan is not a problem");
  // A roof whose plot the register does not list gets no plan, and says so by having none.
  assert.equal(survey({ ref: "ELSEWHERE", roofRings: [rect(300, 300, 320, 320)] }).trees, null);
});

test("one sentence for every screen, and it says why when no line is proposed", () => {
  const { trees } = survey();
  const count = trees.planned.length, metres = trees.lines.reduce((s, l) => s + l.lengthM, 0);
  const said = treeSentence(trees);
  assert.match(said, /^Trees: 3 trees stand on this plot today\. /);
  assert.equal(trees.lines.length, 1);
  assert.ok(said.includes(`${count} new ones fit in a line along its east fence (${metres} m, one every 8 m), on open ground beside a neighbour, where no gate can be`), said);
  const two = { ...trees, lines: [{ side: "east", trees: 9, lengthM: 64 }, { side: "north", trees: 5, lengthM: 32 }] };
  assert.ok(treeSentence(two).includes("14 new ones fit in 2 lines along its east and north fences (96 m, one every 8 m)"), treeSentence(two));
  assert.match(said, /a sketch by rule, to be checked on site\.$/);
  assert.match(treeShort(trees), new RegExp(`^${count} new trees along the fence, 3 standing today$`));
  // No room: the reason the rule gave most often, in plain words.
  const none = survey({ plots: [{ ref: "PLOT1", areaM2: 9600, ring: PLOT }] }).trees; // streets all round
  assert.equal(none.planned.length, 0);
  assert.equal(treeSentence(none), "Trees: 3 trees stand on this plot today. No new line is proposed: its open ground is on the street side, where a line could block a gate.");
  assert.equal(treeShort(none), "3 trees on the plot today, no room for a new line");
  assert.match(whyNoLine({ why: { narrow: 40, street: 20 }, tried: 62, rules: { stripM: 9 } }), /^less than 9 m of open ground lies between its fences and its buildings, and elsewhere its open ground is on the street side/);
  assert.match(treeSentence({ ...none, standing: 0 }), /^Trees: No tree stands on this plot today\./);
  assert.match(treeSentence({ ...none, standing: 1 }), /^Trees: 1 tree stands on this plot today\./);
  assert.match(treeSentence({ ...none, standing: 30 }), /^Trees: About 30 trees stand/, "touching crowns are hard to tell apart: a large count is given as about");
  assert.equal(treeSentence(null), "");
  // No dashes, no arithmetic left to the reader, no model named as the author.
  for (const s of [said, treeSentence(none)]) assert.doesNotMatch(s, /[–—]|AI|model/);
});

// ---------- the same trees on the card and in the visit ----------
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const realRoof = JSON.parse(fs.readFileSync(path.join(root, "tools", "visit-inputs", "61613G2DF2766A", "roof.json"), "utf8")).roof;
const partsXml = fs.readFileSync(path.join(root, "tools", "visit-inputs", "61613G2DF2766A", "parts.xml"), "latin1");

test("the printed card draws exactly the stored trees and carries the sentence; without a plan it says nothing", () => {
  const b = { minLat: 41.199, maxLat: 41.201, minLon: 1.4985, maxLon: 1.5015 };
  const ringLL = (r) => r.map(toLatLon);
  const { trees } = survey();
  const roof = { id: "rf_tree0001", ref: "PLOT1", polygons: [{ exterior: ringLL(HALL), interiors: [] }], steps: [], tile: { width: 1024, height: 768, bbox: b, source: "ICGC orthophoto", fetchedAt: "2026-12-03T10:00:00.000Z" }, estimate: { inputs: { usable_fraction: 0.5 } }, trees };
  const svg = roofSvg(roof, "tile.jpg");
  const dots = [...svg.matchAll(/<circle cx="([\d.]+)" cy="([\d.]+)" r="([\d.]+)"\/>/g)];
  assert.equal(dots.length, trees.planned.length, "one dot for each new tree");
  trees.planned.forEach(([la, lo], i) => {
    assert.ok(Math.abs(Number(dots[i][1]) - ((lo - b.minLon) / (b.maxLon - b.minLon)) * 1024) < 0.2 && Math.abs(Number(dots[i][2]) - ((b.maxLat - la) / (b.maxLat - b.minLat)) * 768) < 0.2, "at the tree's own place in the photo");
  });
  // Drawn to the width the crown is assumed to reach: 3 m of radius in the photo's own scale.
  assert.ok(Math.abs(Number(dots[0][3]) - (3 / (0.002 * 111320)) * 768) < 0.2);
  assert.match(svg, /a possible line of new trees/);
  assert.match(treeNote(roof), /^3 trees stand on this plot today\. .* Counted by code on the infrared aerial photo of the plot \(9,600 m2 in the cadastre\); no model was asked\.$/);
  // No plan, no dots, no words.
  const bare = roofSvg({ ...roof, trees: null }, "tile.jpg");
  assert.doesNotMatch(bare, /<circle|trees/);
  assert.equal(treeNote({ ...roof, trees: null }), "");
  assert.equal(treeNote({}), "");
  // A plot with no room: no dots, and the card says why.
  const none = { ...trees, planned: [], lines: [], shadeM2: 0, why: { narrow: 30 }, tried: 40 };
  assert.doesNotMatch(roofSvg({ ...roof, trees: none }, "tile.jpg"), /<circle/);
  assert.match(treeNote({ ...roof, trees: none }), /No new line is proposed: less than 9 m of open ground/);
});

test("a visit stands the real trees up and grows the card's new ones, with their shade arriving with the plan", () => {
  const crowns = [{ x: -150, z: 120, radM: 2.4 }, { x: -140, z: 120, radM: 3.1 }, { x: 400, z: 0, radM: 3 }]; // the last is outside the window
  const bare = composeVisit(realRoof, partsXml, { lightSize: 256 });
  assert.deepEqual(bare.twin.trees, [], "no crowns read: no trees, as before");
  assert.doesNotMatch(bare.visit.aboveDisclosure, /tree/i);
  const win = bare.win, at = ([x, z]) => [win.lat0 - z / win.mlat, win.lon0 + x / win.mlon];
  const planned = [[-200, 150], [-192, 150], [-184, 150], [-176, 150]].map(at);
  const made = composeVisit({ ...realRoof, trees: { plot: { ref: realRoof.ref }, planned } }, partsXml, { lightSize: 256, crowns });
  const old = made.twin.trees.filter((t) => !t[5]), fresh = made.twin.trees.filter((t) => t[5]);
  assert.equal(old.length, 2, "the crowns inside the window stand; the one outside does not");
  assert.deepEqual(old.map((t) => [t[0], t[1]]), [[-150, 120], [-140, 120]]);
  for (const t of old) assert.ok(t[3] >= 1.5 && t[3] <= 4.2 && t[4] > t[3] * 1.5, "a height read off the crown's width");
  assert.equal(fresh.length, 4, "the card's four new trees");
  fresh.forEach((t, i) => assert.ok(Math.hypot(t[0] - [-200, -192, -184, -176][i], t[1] - 150) < 0.15 && t[3] === NEW_TREE.rad && t[4] === NEW_TREE.height));
  assert.deepEqual(treesOfVisit({ trees: { planned } }, crowns, (la, lo) => [(lo - win.lon0) * win.mlon, -(la - win.lat0) * win.mlat], win.half).length, 6);
  // The words say what is real and what is not.
  assert.ok(made.visit.aboveDisclosure.includes(TREES_DISCLOSURE));
  assert.match(made.visit.aboveDisclosure, /The 4 new trees are a sketch placed by rule along the plot's fence\./);
  assert.match(made.visit.source.trees, /^2 trees stand in the model where the infrared photo shows a crown .* 4 new trees, placed by rule on the roof's own plot, grow with the plan\.$/);
  assert.match(made.twin.about, /Trees stand where the infrared photo of the same flight shows a crown/);
  // The light: the new trees' shade is kept apart (blue), so it arrives with the plan.
  const blue = (l) => { let n = 0; for (let i = 2; i < l.rgb.length; i += 3) n += l.rgb[i] > 40 ? 1 : 0; return n; };
  assert.equal(blue(bare.light), 0);
  assert.ok(blue(made.light) > 0, "shade of the new trees");
  const parts = [{ ring: rect(-10, -10, 10, 10), h: 8 }];
  const without = lightMap(parts, 100, { size: 200 }), withTree = lightMap(parts, 100, { size: 200, trees: [[60, 60, 0, 3, 8, 0]] });
  let more = 0;
  for (let i = 0; i < without.rgb.length; i += 3) if (withTree.rgb[i] > without.rgb[i]) more++;
  assert.ok(more > 20, "a tree that stands today casts a shadow with the buildings");
  assert.equal(blue(withTree), 0, "and none in the plan's own channel");
});

test("the two new requests are well formed: plots from the register, the infrared layer as a PNG", () => {
  const b = { minLat: 41.16, minLon: 1.17, maxLat: 41.165, maxLon: 1.176 };
  assert.equal(wfsPlotsUrl(b), "https://ovc.catastro.meh.es/INSPIRE/wfsCP.aspx?service=wfs&version=2&request=getfeature&Typenames=cp.cadastralparcel&SRSname=EPSG::4326&bbox=41.16,1.17,41.165,1.176");
  assert.throws(() => wfsPlotsUrl({ minLat: 1, minLon: 2 }), /Invalid bbox/);
  const url = wmsTileUrl(b, { width: 1024, height: 1024, layer: ICGC_INFRARED_LAYER, format: "image/png" });
  assert.match(url, /LAYERS=ortofoto_infraroig_provisional&/);
  assert.match(url, /FORMAT=image\/png$/);
  assert.match(wmsTileUrl(b), /FORMAT=image\/jpeg$/, "the colour photo is still asked for as before");
  assert.match(wmsTileUrl(b, { format: "text/html" }), /FORMAT=image\/jpeg$/, "and no other format can be slipped in");
  const xml = `<FeatureCollection><member><cp:CadastralParcel gml:id="ES.SDGC.CP.1234567AB1234C"><cp:areaValue uom="m2">1022</cp:areaValue><cp:geometry><gml:MultiSurface><gml:surfaceMember><gml:Surface><gml:patches><gml:PolygonPatch><gml:exterior><gml:LinearRing><gml:posList srsDimension="2" count="5">41.1 1.1 41.1 1.2 41.2 1.2 41.2 1.1 41.1 1.1</gml:posList></gml:LinearRing></gml:exterior></gml:PolygonPatch></gml:patches></gml:Surface></gml:surfaceMember></gml:MultiSurface></cp:geometry><cp:nationalCadastralReference>1234567AB1234C</cp:nationalCadastralReference></cp:CadastralParcel></member><member><cp:CadastralParcel><cp:areaValue uom="m2">5</cp:areaValue></cp:CadastralParcel></member></FeatureCollection>`;
  const plots = parsePlotsGml(xml);
  assert.equal(plots.length, 1, "a plot with no outline or no reference is left out");
  assert.deepEqual([plots[0].ref, plots[0].areaM2, plots[0].polygons[0].exterior.length], ["1234567AB1234C", 1022, 4]);
  assert.deepEqual(parsePlotsGml(""), []);
});
