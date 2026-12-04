// The visit that code builds by itself for a card: the register's building parts, three aerial photos,
// a light picture computed here, and panels laid by rule. No network, no browser and no model: the
// register's answer is the one recorded in tools/visit-inputs/, and the photos are stand-ins.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-visit-"));
process.env.DATA_DIR = dir;
process.env.MOCK_LLM = "1"; // offline: any real fetch would be refused
process.env.ADMIN_TOKEN = "t";
for (const k of ["ORBIT_OFFLINE", "ORBIT_FIXTURES", "PUBLIC_DASHBOARD_URL"]) delete process.env[k];
process.env.ORBIT_FIXTURES = decodeURIComponent(new URL("../eval/orbit/fixtures", import.meta.url).pathname); // the tests' invented buildings, never the recorded real ones
const V = await import("../src/orbit/visit-build.js");
const { planForRoof } = await import("../public/orbit/panel-plan.js");
const { validVisitId, VISIT_FILES, panelPlan, earclip, encodePng, lightMap, composeVisit, composeWindow, buildVisit, listVisits, hasVisit, siteDir, SUN } = V;
const { planRects, buildMesh, FLOATS, PLAN_BLUE } = await import("../public/orbit/twin.js");
const { OFILES, PUBLIC_ORBIT } = await import("../src/orbit/paths.js");
const { createServer, visitIndex } = await import("../src/orbit/http.js");
const { buildNextVisit, VISIT_FOR } = await import("../src/orbit/runner.js");

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const recorded = path.join(root, "tools", "visit-inputs", "61613G2DF2766A");
const partsXml = fs.readFileSync(path.join(recorded, "parts.xml"), "latin1");
// The roof whose visit was prepared by hand, and its place, as the register gave them (kept beside its building parts).
const { roof, place } = JSON.parse(fs.readFileSync(path.join(recorded, "roof.json"), "utf8"));
const shippedDir = path.join(root, "public", "orbit", "visit");
const shipped = JSON.parse(fs.readFileSync(path.join(shippedDir, "index.json"), "utf8")).sites;

const srv = createServer().listen(0);
const base = `http://127.0.0.1:${srv.address().port}`;
after(() => {
  srv.close();
  srv.closeAllConnections?.();
  fs.rmSync(dir, { recursive: true, force: true });
});

const area = (r) => Math.abs(r.reduce((s, p, i) => s + p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1], 0)) / 2;
const inside = (r, x, z) => r.reduce((c, a, i) => {
  const b = r[(i + 1) % r.length];
  return (a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0] ? !c : c;
}, false);
const toSeg = ([x, z], a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
};
const toEdge = (ring, pt) => Math.min(...ring.map((a, i) => toSeg(pt, a, ring[(i + 1) % ring.length])));
// The four corners of every block of a plan, in metres.
const corners = (plan) => plan.blocks.flatMap(([x, z]) => {
  const c = Math.cos(plan.angle), s = Math.sin(plan.angle);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + (a * plan.pw * c - b * plan.ph * s) / 2, z + (a * plan.pw * s + b * plan.ph * c) / 2]);
});
const turned = (w, d, deg) => [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(([x, z]) => [x * Math.cos((deg * Math.PI) / 180) - z * Math.sin((deg * Math.PI) / 180), x * Math.sin((deg * Math.PI) / 180) + z * Math.cos((deg * Math.PI) / 180)]);
// Stand-ins for the two public sources.
const fakeParts = async () => ({ xml: partsXml, fetchedAt: "2026-12-03T00:00:00.000Z" });
const fakePhoto = async () => ({ file: path.join(recorded, "context.jpg"), fetchedAt: "2026-12-03T00:00:00.000Z" });
const strings = (o) => (typeof o === "string" ? [o] : o && typeof o === "object" ? Object.values(o).flatMap(strings) : []);

test("a visit's name is a plain id: nothing that could leave its folder", () => {
  for (const ok of ["rf_1a2b3c4d", "61613G2DF2766A", "pl-w214436111", "abcdef"]) assert.equal(validVisitId(ok), true, ok);
  for (const bad of ["", "..", "../x", "..%2f..%2fx", "a/bcdefg", "a\\bcdefg", "abc.json", "abcde", "_abcdefg", "-abcdefg", "abc defg", "a".repeat(41), "abcdef\n", null, undefined, 123456, ["abcdefg"]]) assert.equal(validVisitId(bad), false, String(bad));
  assert.throws(() => siteDir("../../etc"), /Invalid/);
  assert.equal(hasVisit("../../etc"), false);
  for (const f of VISIT_FILES) assert.match(f, /^[a-z-]+\.(json|jpg|png)$/);
});

test("panels by rule: whole blocks, inside the roof, away from its edges, and never more than the estimate assumes", () => {
  for (const [w, d, deg, usable] of [[60, 40, 0, 0.6], [60, 40, 30, 0.6], [90, 25, -70, 0.45], [48, 48, 12, 0.7]]) {
    const ring = turned(w, d, deg);
    const plan = panelPlan([{ exterior: ring, interiors: [] }], usable);
    assert.ok(plan.blocks.length >= 10, `${w} x ${d} m at ${deg} degrees: ${plan.blocks.length} blocks`);
    assert.equal(plan.roofM2, w * d);
    assert.ok(Math.abs(plan.drawnShare - usable) <= 0.01, `drew ${plan.drawnShare} of the roof for an estimate that assumes ${usable}`);
    assert.ok(Math.abs(plan.panelM2 - plan.blocks.length * plan.pw * plan.ph) <= plan.blocks.length * 0.1 + 1);
    // Rows run along the longest edge.
    const along = Math.atan2(ring[1][1] - ring[0][1], ring[1][0] - ring[0][0]);
    if (w > d) assert.ok(Math.abs(Math.sin(plan.angle - along)) < 1e-3, "rows follow the longest edge");
    for (const c of corners(plan)) {
      assert.ok(inside(ring, c[0], c[1]), "a block sticks out of the roof");
      assert.ok(toEdge(ring, c) >= 0.98, `a block is ${toEdge(ring, c).toFixed(2)} m from the edge`);
    }
    // No two blocks overlap: centres are at least one block apart along the rows or across them.
    const c = Math.cos(plan.angle), s = Math.sin(plan.angle);
    const uv = plan.blocks.map(([x, z]) => [x * c + z * s, -x * s + z * c]);
    for (let i = 0; i < uv.length; i++) for (let j = i + 1; j < uv.length; j++) assert.ok(Math.abs(uv[i][0] - uv[j][0]) >= plan.pw - 0.02 || Math.abs(uv[i][1] - uv[j][1]) >= plan.ph - 0.02, "two blocks overlap");
  }
});

test("panels by rule: a courtyard stays empty, a small share draws fewer blocks, and no roof means no plan", () => {
  const ring = turned(60, 40, 0), hole = turned(20, 12, 0);
  const plan = panelPlan([{ exterior: ring, interiors: [hole] }], 0.5);
  assert.equal(plan.roofM2, 60 * 40 - 20 * 12);
  for (const c of corners(plan)) assert.ok(!inside(hole, c[0], c[1]) && toEdge(hole, c) >= 0.98, "a block stands in the courtyard");
  // A small share is never drawn larger than it is.
  const full = panelPlan([{ exterior: ring, interiors: [] }], 0.6), few = panelPlan([{ exterior: ring, interiors: [] }], 0.08);
  assert.ok(few.blocks.length < full.blocks.length && few.blocks.length >= 1);
  assert.ok(few.drawnShare <= 0.09, `drew ${few.drawnShare} for an estimate that assumes 0.08`);
  // More than fits: the plan says what it reached instead of spilling over the edge.
  const much = panelPlan([{ exterior: ring, interiors: [] }], 0.9);
  assert.ok(much.drawnShare < 0.9 && much.ph <= 4.4);
  for (const c of corners(much)) assert.ok(inside(ring, c[0], c[1]));
  for (const none of [panelPlan([], 0.6), panelPlan([{ exterior: turned(6, 5, 0) }], 0.6), panelPlan([{ exterior: ring }], 0), panelPlan([{ exterior: ring }], "many"), panelPlan(null, 0.5)]) assert.deepEqual([none.blocks.length, none.drawnShare, none.panelM2], [0, 0, 0]);
});

test("the page draws each block where the plan put it", () => {
  const plan = { angle: 0.5, pw: 7, ph: 3, blocks: [[0, 0], [-50, 50], [25, -10]] };
  const r = planRects(plan, 1000, -50, -50, 50, 50);
  assert.deepEqual(r.map((b) => [b.cx, b.cy]), [[500, 500], [0, 1000], [750, 400]]);
  assert.deepEqual([r[0].w, r[0].h, r[0].angle], [70, 30, 0.5]);
  // A closer window (the roof's own picture) scales the same blocks up.
  assert.deepEqual(planRects(plan, 2048, -25, -25, 25, 25)[0], { cx: 1024, cy: 1024, w: 7 * 40.96, h: 3 * 40.96, angle: 0.5 });
  assert.deepEqual(planRects(null, 100, 0, 0, 1, 1), []);
  // The blue is dark enough for the model's shader to treat as glass, and it is not the card's pink.
  const [red, green, blue] = [1, 3, 5].map((i) => parseInt(PLAN_BLUE.slice(i, i + 2), 16) / 255);
  assert.ok(blue - Math.max(red, green) * 0.96 > 0.07 && 0.2126 * red + 0.7152 * green + 0.0722 * blue < 0.35);
});

test("roof triangles cover an outline exactly, whatever its shape", () => {
  const shapes = [turned(10, 6, 20), [[0, 0], [10, 0], [10, 4], [4, 4], [4, 10], [0, 10]], [[0, 0], [8, 0], [8, 8], [6, 8], [6, 2], [2, 2], [2, 8], [0, 8]]];
  for (const ring of shapes) {
    const tris = earclip(ring);
    assert.equal(tris.length, (ring.length - 2) * 3);
    let a = 0;
    for (let i = 0; i < tris.length; i += 3) a += area([ring[tris[i]], ring[tris[i + 1]], ring[tris[i + 2]]]);
    assert.ok(Math.abs(a - area(ring)) < 1e-6, `${a} against ${area(ring)}`);
  }
});

test("the light picture: a building throws its shadow away from the sun, and only there", () => {
  const box = { id: "x", floors: 3, h: 12, ring: [[-10, -10], [10, -10], [10, 10], [-10, 10]] };
  const { size, rgb, top } = lightMap([box], 64, { size: 256 });
  assert.equal(top, 12);
  assert.equal(rgb.length, size * size * 3);
  const at = (x, z) => rgb[(Math.round((z + 64) * 2) * size + Math.round((x + 64) * 2)) * 3];
  // The sun stands in the west-south-west, so the shadow falls to the east-north-east (north is -z).
  const away = [-Math.sin(SUN.az), Math.cos(SUN.az)];
  assert.ok(away[0] > 0.9 && away[1] < 0, "east, and a little north");
  const reach = box.h / Math.tan(SUN.el);
  assert.ok(at(10 + away[0] * reach * 0.5, away[1] * reach * 0.5) > 10, "no shadow behind the building");
  assert.equal(at(10 + away[0] * (reach + 12), away[1] * (reach + 12)), 0, "the shadow is longer than the sun allows");
  assert.equal(at(-10 - away[0] * 8, -away[1] * 8), 0, "a shadow on the sunny side");
  for (let i = 2; i < rgb.length; i += 3) if (rgb[i] !== 0) assert.fail("the third channel is kept empty for the page");
  // An empty block is a flat, unshaded ground.
  assert.ok(lightMap([], 64, { size: 64 }).rgb.every((v) => v === 0));
});

test("the picture file is a valid PNG that holds exactly the pixels it was given", () => {
  const w = 7, h = 5, rgb = Buffer.from(Array.from({ length: w * h * 3 }, (_, i) => (i * 37 + 11) % 256));
  const png = encodePng(w, h, rgb);
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  const chunks = [];
  for (let o = 8; o < png.length; ) {
    const len = png.readUInt32BE(o), type = png.toString("latin1", o + 4, o + 8), data = png.subarray(o + 8, o + 8 + len);
    if (zlib.crc32) assert.equal(png.readUInt32BE(o + 8 + len), zlib.crc32(png.subarray(o + 4, o + 8 + len)), `${type}: wrong checksum`);
    chunks.push({ type, data });
    o += 12 + len;
  }
  assert.deepEqual(chunks.map((c) => c.type), ["IHDR", "IDAT", "IEND"]);
  const head = chunks[0].data;
  assert.deepEqual([head.readUInt32BE(0), head.readUInt32BE(4), head[8], head[9], head[10], head[11], head[12]], [w, h, 8, 2, 0, 0, 0]);
  const raw = zlib.inflateSync(chunks[1].data), row = w * 3, out = Buffer.alloc(w * h * 3);
  assert.equal(raw.length, h * (row + 1));
  for (let y = 0; y < h; y++) {
    const f = raw[y * (row + 1)];
    assert.ok(f === 0 || f === 2, "only the two simplest filters are used");
    for (let x = 0; x < row; x++) out[y * row + x] = (raw[y * (row + 1) + 1 + x] + (f === 2 && y ? out[(y - 1) * row + x] : 0)) & 255;
  }
  assert.deepEqual(out, rgb);
});

test("a visit put together from the register's answer: the whole block, the plan on the right roof, and honest words", () => {
  const made = composeVisit(roof, partsXml, { place, lightSize: 256 });
  const { twin, visit, plan } = made;
  assert.ok(twin.parts.length >= 150, `${twin.parts.length} building parts: the model should hold the whole block`);
  for (const p of twin.parts) {
    assert.match(p.id, /^[0-9A-Z]{14}_part\d+$/, "parts keep their register id, and nothing else from the register's text");
    assert.ok(p.ring.length >= 3 && p.h > 2 && p.h < 60 && Number.isInteger(p.floors));
    assert.equal(p.tris.length, (p.ring.length - 2) * 3);
    assert.ok(p.ring.every(([x, z]) => Number.isFinite(x) && Number.isFinite(z) && Math.abs(x) < 2000 && Math.abs(z) < 2000));
  }
  // The roof of the card stands in the middle of the model, and it is the size the pipeline worked with.
  const own = twin.parts.filter((p) => p.id.startsWith(`${roof.ref}_`));
  assert.ok(own.length >= 1 && own.some((p) => Math.hypot(...p.ring[0]) < 80));
  assert.ok(Math.abs(plan.roofM2 - roof.areaM2) < 0.03 * roof.areaM2, `the plan sees ${plan.roofM2} m2, the pipeline ${roof.areaM2}`);
  // The plan: on this roof only, and the share the estimate assumes.
  assert.equal(plan.usable, roof.estimate.assumptions.usable_fraction);
  assert.ok(Math.abs(plan.drawnShare - plan.usable) <= 0.01);
  const outline = twin.plan.outline;
  for (const c of corners(twin.plan)) assert.ok(outline.some((r) => inside(r, c[0], c[1])), "a block of panels is off the roof");
  // They are the very blocks the card and every screen draw (the roof's one layout), moved into the visit's own frame.
  const laid = planForRoof(roof.polygons, plan.usable, { steps: roof.steps });
  assert.ok(roof.steps.length > 0, "this sample roof has changes of height in the register");
  assert.equal(twin.plan.blocks.length, laid.blocks.length);
  assert.deepEqual([twin.plan.pw, twin.plan.ph, twin.plan.angle, twin.plan.drawnShare], [laid.pw, laid.ph, laid.angle, laid.drawnShare]);
  laid.blocks.forEach((b, i) => {
    const [la, lo] = laid.frame.toLatLon(b);
    const x = (lo - made.win.lon0) * made.win.mlon, z = -(la - made.win.lat0) * made.win.mlat;
    assert.ok(Math.hypot(x - twin.plan.blocks[i][0], z - twin.plan.blocks[i][1]) < 0.02, `block ${i} is not where the card draws it`);
  });
  const w = twin.afterWindow;
  for (const r of outline) for (const [x, z] of r) assert.ok(x > w.x0 && x < w.x1 && z > w.z0 && z < w.z1, "the close picture must hold the whole roof");
  // Nothing in it comes from an image model, and nothing leads to an eye-level view.
  assert.deepEqual([twin.core.after, twin.detail.after, twin.sky.src, twin.sky.haze, twin.sky.rule], [undefined, undefined, undefined, undefined, true]);
  assert.deepEqual([twin.spots, twin.trees, visit.nodes, visit.map], [[], [], [], undefined]);
  for (const f of [twin.core.today, twin.context.src, twin.detail.today, twin.light, visit.twin]) assert.ok(VISIT_FILES.has(f), `${f} would not be served`);
  // The words: what is real, what is estimated, what is drawn; never "generated", which here means an image model.
  assert.equal(visit.auto, true);
  assert.match(visit.aboveDisclosure, /^Real: .*Estimated: .*Drawn by rule, not from photos: walls, light, shadows, the sky and the panels\..*a sketch sized to the estimate, not a design\. They cover about 66% of this roof/s);
  assert.match(visit.source.madeWith, /no image model, no hand work/);
  assert.match(twin.about, /not measured/);
  for (const s of [...strings(visit), twin.about]) assert.doesNotMatch(s, /generated|photo of your|\bAI\b|higgsfield/i, s);
  assert.deepEqual([visit.roofId, visit.placeId, visit.source.cadastreRef, visit.place], [roof.id, roof.placeId, roof.ref, place.name]);
  // The page can build its mesh from it.
  const m = buildMesh(twin);
  assert.ok(m.length / FLOATS > twin.parts.length * 6 && m.every(Number.isFinite));
  // The window that is fetched is the window the model uses.
  assert.deepEqual(composeWindow(roof), made.win);
});

test("no plan, no visit: a roof without an outline, an estimate or room for one block is refused with a reason", () => {
  assert.throws(() => composeVisit({ ...roof, polygons: [] }, partsXml), /no outline/);
  assert.throws(() => composeVisit({ ...roof, estimate: null, inspection: null }, partsXml), /no estimate/);
  assert.throws(() => composeVisit(roof, "<wfs:FeatureCollection></wfs:FeatureCollection>"), /no building parts/);
  assert.throws(() => composeVisit(roof, partsXml, { id: "../x" }), /Invalid visit id/);
  const { lat0, lon0 } = composeWindow(roof);
  const tiny = [[lat0, lon0], [lat0, lon0 + 0.00036], [lat0 + 0.000027, lon0 + 0.00036], [lat0 + 0.000027, lon0]]; // a strip about 30 m by 3 m: no block fits 1 m clear of both edges
  assert.throws(() => composeVisit({ ...roof, polygons: [{ exterior: tiny, interiors: [] }] }, partsXml), /No block of panels fits/);
});

test("building a visit writes its six files and nothing else, and never touches a visit prepared by hand", async () => {
  const out = path.join(dir, "built-one");
  const calls = [];
  const v = await buildVisit(roof, { place, outDir: out, fetchParts: async (b) => (calls.push(b), fakeParts()), fetchPhoto: async (b, size) => (calls.push({ ...b, ...size }), fakePhoto()) });
  assert.deepEqual(fs.readdirSync(out).sort(), [...VISIT_FILES].sort());
  assert.equal(calls.length, 4, "one question to the register and three photos");
  assert.deepEqual(calls.slice(1).map((c) => c.width), [2048, 1024, 1536]);
  assert.ok(calls.every((c) => c.minLat < c.maxLat && c.minLon < c.maxLon && c.maxLat - c.minLat < 0.03), "small windows around the roof, never a wide sweep");
  assert.ok(v.blocks > 50 && v.parts > 150 && v.bytes > 100000 && v.drawnShare === 0.66);
  const visit = JSON.parse(fs.readFileSync(path.join(out, "visit.json"), "utf8"));
  assert.deepEqual([visit.auto, visit.nodes, visit.source.fetchedAt.register], [true, [], "2026-12-03T00:00:00.000Z"]);
  assert.deepEqual([...fs.readFileSync(path.join(out, "twin-light.png")).subarray(1, 4)], [80, 78, 71]);
  // Built again, it replaces its own work.
  await buildVisit(roof, { place, outDir: out, fetchParts: fakeParts, fetchPhoto: fakePhoto });
  // A folder that holds a visit prepared by hand is left exactly as it is.
  const hand = path.join(dir, "by-hand");
  fs.mkdirSync(hand);
  fs.writeFileSync(path.join(hand, "visit.json"), '{"name":"by hand","nodes":[{"id":"roof"}]}');
  await assert.rejects(buildVisit(roof, { outDir: hand, fetchParts: fakeParts, fetchPhoto: fakePhoto }), /prepared by hand/);
  assert.deepEqual(fs.readdirSync(hand), ["visit.json"]);
  assert.match(fs.readFileSync(path.join(hand, "visit.json"), "utf8"), /by hand/);
  // The two shipped by hand are among those it would refuse.
  for (const s of shipped.filter((x) => !x.auto)) assert.notEqual(JSON.parse(fs.readFileSync(path.join(shippedDir, s.id, "visit.json"), "utf8")).auto, true);
});

test("a source that fails leaves no half-built visit behind", async () => {
  const out = path.join(dir, "failed");
  await assert.rejects(buildVisit(roof, { outDir: out, fetchParts: async () => { throw new Error("The cadastre did not answer."); }, fetchPhoto: fakePhoto }), /did not answer/);
  await assert.rejects(buildVisit(roof, { outDir: out, fetchParts: fakeParts, fetchPhoto: async () => { throw new Error("ICGC timed out."); } }), /timed out/);
  await assert.rejects(buildVisit(roof, { outDir: out, fetchParts: async () => ({ xml: "<wfs:FeatureCollection/>", fetchedAt: "" }), fetchPhoto: fakePhoto }), /no building parts/);
  assert.equal(fs.existsSync(path.join(out, "visit.json")), false);
  await assert.rejects(buildVisit(roof, { id: "../../x", outDir: out, fetchParts: fakeParts, fetchPhoto: fakePhoto }), /Invalid visit id/);
  // In tests the real sources are offline: a build with nothing injected fails instead of reaching out.
  await assert.rejects(buildVisit({ ...roof, id: "rf_offline1" }));
  assert.equal(hasVisit("rf_offline1"), false);
});

test("no visit built by code is shipped: each belongs to the campaign that built it", () => {
  // The visits a campaign builds live in its data folder (the recorded rehearsal builds six, and
  // test/orbit-replay.test.js checks each of them). The shipped ones are the two prepared by hand.
  assert.deepEqual(shipped.filter((s) => s.auto), []);
  assert.equal(shipped.length, 2);
  for (const d of fs.readdirSync(shippedDir, { withFileTypes: true }).filter((e) => e.isDirectory())) assert.ok(shipped.some((s) => s.id === d.name), `public/orbit/visit/${d.name} is not in the index`);
});

test("the list of visits: the shipped ones, then the ones built for this campaign, and nothing else", async () => {
  assert.deepEqual(listVisits({ shipped }), shipped, "nothing built yet");
  const id = "rf_1a2b3c4d";
  await buildVisit({ ...roof, id }, { place, fetchParts: fakeParts, fetchPhoto: fakePhoto });
  assert.equal(hasVisit(id), true);
  assert.equal(path.dirname(siteDir(id)), OFILES.sites);
  assert.ok(OFILES.sites.startsWith(dir), "built visits live in the data folder, not in the shipped files");
  // Things that are not visits: a half-built folder, a strange name, a stray file, a copy of a shipped id.
  fs.mkdirSync(path.join(OFILES.sites, "rf_halfbuilt"));
  fs.writeFileSync(path.join(OFILES.sites, "rf_halfbuilt", "twin.json"), "{}");
  fs.mkdirSync(path.join(OFILES.sites, "not a visit"));
  fs.writeFileSync(path.join(OFILES.sites, "not a visit", "visit.json"), "{}");
  fs.writeFileSync(path.join(OFILES.sites, "notes.txt"), "x");
  fs.mkdirSync(path.join(OFILES.sites, "61613G2DF2766A"));
  fs.writeFileSync(path.join(OFILES.sites, "61613G2DF2766A", "visit.json"), '{"name":"<b>copy</b>","roofId":"61613G2DF2766A"}');
  fs.mkdirSync(path.join(OFILES.sites, "rf_brokenjson"));
  fs.writeFileSync(path.join(OFILES.sites, "rf_brokenjson", "visit.json"), "{not json");
  const all = listVisits({ shipped });
  assert.deepEqual(all.slice(0, shipped.length), shipped);
  assert.deepEqual(all.slice(shipped.length), [{ id, placeId: roof.placeId, roofId: id, name: `${place.name} · after the plan`, lat: all.at(-1).lat, lon: all.at(-1).lon, auto: true }]);
  assert.ok(Math.abs(all.at(-1).lat - 41.33) < 0.05 && Math.abs(all.at(-1).lon - 2.12) < 0.05);
  assert.deepEqual(visitIndex().sites, all, "the server lists the same");
  assert.equal(all.filter((s) => s.id === "61613G2DF2766A").length, 1, "a shipped visit is never listed twice");
});

test("the server hands out a built visit at the address the page uses, and nothing around it", async () => {
  const id = "rf_1a2b3c4d";
  const index = await (await fetch(`${base}/assets/orbit/visit/index.json`)).json();
  assert.ok(index.sites.some((s) => s.id === id && s.roofId === id && s.auto === true));
  assert.equal(index.sites.filter((s) => !s.auto).length, 2, "the two prepared by hand are still listed");
  const visit = await (await fetch(`${base}/assets/orbit/visit/${id}/visit.json`)).json();
  assert.deepEqual([visit.roofId, visit.auto, visit.nodes], [id, true, []]);
  const twin = await (await fetch(`${base}/assets/orbit/visit/${id}/${visit.twin}`)).json();
  for (const [f, type] of [[twin.core.today, "image/jpeg"], [twin.context.src, "image/jpeg"], [twin.detail.today, "image/jpeg"], [twin.light, "image/png"]]) {
    const res = await fetch(`${base}/assets/orbit/visit/${id}/${f}`);
    assert.equal(res.status, 200, f);
    assert.match(res.headers.get("content-type"), new RegExp(type));
    assert.ok((await res.arrayBuffer()).byteLength > 1000);
  }
  assert.equal((await fetch(`${base}/visit?site=${id}`)).status, 200);
  // Only the six file names are served from the data folder, whatever else lies there.
  fs.writeFileSync(path.join(OFILES.sites, id, "notes.txt"), "private");
  fs.writeFileSync(path.join(OFILES.sites, id, "other.json"), "{}");
  for (const p of [`${id}/notes.txt`, `${id}/other.json`, `${id}/`, `${id}`, `${id}/visit.json/x`, "rf_halfbuilt/visit.json", "rf_nothere99/visit.json", "notes.txt", `${id}/..%2f..%2forbit%2forbit.json`, `..%2f${id}/visit.json`, `${id}/%2e%2e/notes.txt`, `..%2f..%2f..%2fpackage.json/visit.json`, "%2e%2e/%2e%2e/package.json"]) {
    const res = await fetch(`${base}/assets/orbit/visit/${p}`);
    const text = await res.text();
    assert.ok(res.status === 404 || res.status === 400, `${p} answered ${res.status}`);
    assert.doesNotMatch(text, /private|"scripts"|"campaign"/, `${p} leaked a file`);
  }
  // The visits prepared by hand are served as before, from the shipped files.
  for (const p of ["visit.json", "twin.json", "twin-after.jpg", "61613G2DF2766A/visit.json", "61613G2DF2766A/twin-after.jpg", "61613G2DF2766A/roof.jpg"]) assert.equal((await fetch(`${base}/assets/orbit/visit/${p}`)).status, 200, p);
  const hand = await (await fetch(`${base}/assets/orbit/visit/61613G2DF2766A/visit.json`)).json();
  assert.ok(hand.nodes.length >= 3 && hand.name !== "<b>copy</b>", "a folder of the same name in the data folder never replaces a shipped visit");
});

test("the pages cope with a visit that has no eye-level view", () => {
  const page = fs.readFileSync(path.join(root, "public", "orbit", "visit.js"), "utf8"), owner = fs.readFileSync(path.join(root, "public", "orbit", "roof.js"), "utf8");
  assert.match(page, /Tap a circle to land/, "the hint exists for visits with landing circles");
  assert.match(page, /spots\.length \? " Tap a circle to land\." : ""/, "and is left out when there is none");
  assert.match(owner, /site\.auto/);
  assert.match(owner, /drawn by rule to the size of the estimate: a sketch, not a design/);
  assert.match(owner, /generated views, not photos/, "the visits prepared by hand keep their own words");
});

// ---------- the runner: one visit per card that waits for a person or is past them ----------
const fakeRegister = () => {
  const calls = [];
  return { calls, call: async (name, args) => (calls.push({ name, ...args }), { data: {} }) };
};
const writeDb = (cards) => {
  fs.mkdirSync(path.dirname(OFILES.db), { recursive: true });
  fs.writeFileSync(OFILES.db, JSON.stringify({
    campaign: { id: "cp_test", stage: "track" },
    places: [place],
    roofs: ["rf_aaaaaaa1", "rf_aaaaaaa2", "rf_aaaaaaa3"].map((id, i) => ({ ...roof, id, ref: `000000${i}XX0000X` })),
    cards,
  }));
};
const online = async (fn) => {
  process.env.ORBIT_OFFLINE = "0";
  try {
    return await fn();
  } finally {
    delete process.env.ORBIT_OFFLINE;
  }
};

test("runner: a card gets no visit before it is put to a person, nor once it is rejected or blocked; a rehearsal on fixtures says once why it builds none", async () => {
  const reg = fakeRegister(), st = { attempts: {} };
  const built = [];
  const build = async (r) => (built.push(r.id), { parts: 1, blocks: 1, drawnShare: 0.5 });
  writeDb([{ id: "cd_1", roofId: "rf_aaaaaaa1", status: "proposed" }, { id: "cd_2", roofId: "rf_aaaaaaa2", status: "blocked" }, { id: "cd_3", roofId: "rf_aaaaaaa3", status: "rejected" }]);
  assert.equal(await online(() => buildNextVisit(reg, st, { build })), null, "proposed, blocked and rejected cards get no visit");
  assert.deepEqual(VISIT_FOR, ["awaiting_approval", "approved", "exported"]);
  writeDb([{ id: "cd_1", roofId: "rf_aaaaaaa1", status: "exported" }, { id: "cd_2", roofId: "rf_aaaaaaa2", status: "exported" }]);
  assert.equal(await buildNextVisit(reg, st, { build }), "visits are not built offline");
  assert.equal(await buildNextVisit(reg, st, { build }), null);
  assert.deepEqual(built, []);
  assert.equal(reg.calls.length, 1);
  assert.deepEqual([reg.calls[0].name, reg.calls[0].kind], ["log_event", "visit_not_built"]);
  assert.match(reg.calls[0].summary, /Rehearsal on fixtures: no visit is built for the 2 cards,/);
});

test("runner: a card waiting for a person gets its visit at once, and a card rejected afterwards is no longer offered one", async () => {
  const reg = fakeRegister(), st = { attempts: {} };
  const cards = [{ id: "cd_1", roofId: "rf_aaaaaaa1", status: "awaiting_approval" }, { id: "cd_2", roofId: "rf_aaaaaaa2", status: "approved" }, { id: "cd_3", roofId: "rf_aaaaaaa3", status: "rejected" }];
  writeDb(cards);
  const build = (r, opts) => buildVisit(r, { ...opts, fetchParts: fakeParts, fetchPhoto: fakePhoto });
  const steps = [];
  await online(async () => {
    for (let i = 0; i < 4; i++) steps.push(await buildNextVisit(reg, st, { build }));
  });
  assert.deepEqual(steps, ["visit built for 0000000XX0000X", "visit built for 0000001XX0000X", null, null], "one per step; the rejected card's roof is never built");
  assert.equal(hasVisit("rf_aaaaaaa1"), true);
  assert.equal(hasVisit("rf_aaaaaaa2"), true);
  assert.equal(hasVisit("rf_aaaaaaa3"), false);
  const listed = () => visitIndex().sites.filter((s) => s.auto && /^rf_aaaaaaa/.test(s.id)).map((s) => s.id);
  assert.deepEqual(listed(), ["rf_aaaaaaa1", "rf_aaaaaaa2"], "both can be opened while the batch waits");
  // The list also says which roofs have a page of their own: the campaign's, and not the roof of a
  // visit prepared by hand whose card belonged to an earlier campaign (its link would lead nowhere).
  assert.deepEqual(visitIndex().pages.filter((id) => /^rf_aaaaaaa/.test(id)), ["rf_aaaaaaa1", "rf_aaaaaaa2"]);
  assert.ok(visitIndex().sites.some((s) => s.roofId === "61613G2DF2766A") && !visitIndex().pages.includes("61613G2DF2766A"));
  const page = fs.readFileSync(path.join(PUBLIC_ORBIT, "visit.js"), "utf8");
  assert.match(page, /roofHasPage\(site\.roofId/, "the visit asks before it links to the roof's page");
  assert.match(fs.readFileSync(path.join(PUBLIC_ORBIT, "visit.html"), "utf8"), /id="numbers"[^>]*hidden/, "and the link is hidden until it knows");
  // The person rejects the first card: its visit stays on disk and is offered nowhere.
  writeDb([{ ...cards[0], status: "rejected" }, cards[1], cards[2]]);
  assert.deepEqual(listed(), ["rf_aaaaaaa2"]);
  // The visits that ship with the app are never hidden by a campaign's cards.
  assert.ok(visitIndex().sites.some((s) => !s.auto), "the visits prepared by hand are still listed");
  for (const id of ["rf_aaaaaaa1", "rf_aaaaaaa2"]) fs.rmSync(path.join(OFILES.sites, id), { recursive: true, force: true });
});

test("runner: each exported card gets its visit, one per step, and a failure never stops the campaign", async () => {
  const reg = fakeRegister(), st = { attempts: {} };
  writeDb([{ id: "cd_1", roofId: "rf_aaaaaaa1", status: "exported" }, { id: "cd_2", roofId: "rf_aaaaaaa2", status: "exported" }, { id: "cd_3", roofId: "rf_aaaaaaa3", status: "proposed" }, { id: "cd_4", roofId: "rf_gone0000", status: "exported" }]);
  const tried = [];
  // The first roof builds for real (with stand-in sources); the second one's sources fail.
  const build = async (r, opts) => {
    tried.push(r.id);
    if (r.id === "rf_aaaaaaa2") throw new Error("The cadastre did not answer in 45 s.");
    assert.equal(opts.place.id, place.id);
    return buildVisit(r, { ...opts, fetchParts: fakeParts, fetchPhoto: fakePhoto });
  };
  const steps = [];
  await online(async () => {
    for (let i = 0; i < 6; i++) steps.push(await buildNextVisit(reg, st, { build }));
  });
  assert.deepEqual(steps, ["visit built for 0000000XX0000X", "visit not built for 0000001XX0000X", "visit not built for 0000001XX0000X", null, null, null]);
  assert.deepEqual(tried, ["rf_aaaaaaa1", "rf_aaaaaaa2", "rf_aaaaaaa2"], "built once, tried twice, then left alone; a card not yet put to a person is never built");
  assert.deepEqual(reg.calls.map((c) => [c.kind, c.ref, c.actor]), [["visit_built", "rf_aaaaaaa1", "runner"], ["visit_failed", "rf_aaaaaaa2", "runner"], ["visit_failed", "rf_aaaaaaa2", "runner"]]);
  assert.match(reg.calls[0].summary, /^Visit built for 0000000XX0000X: \d+ building parts around it and \d+ blocks of panels drawn by rule on about 66% of the roof\. No image model\.$/);
  assert.match(reg.calls[1].summary, /^No visit for 0000001XX0000X yet: The cadastre did not answer/);
  assert.match(reg.calls[2].summary, /^No visit for 0000001XX0000X: /);
  for (const c of reg.calls) assert.ok(c.summary.length <= 280 && !/generated/i.test(c.summary));
  // The built visit is where the server looks for it, and the builder wrote nowhere else.
  assert.equal(hasVisit("rf_aaaaaaa1"), true);
  assert.equal(hasVisit("rf_aaaaaaa2"), false);
  assert.ok(visitIndex().sites.some((s) => s.id === "rf_aaaaaaa1" && s.roofId === "rf_aaaaaaa1"));
  assert.deepEqual(fs.readdirSync(path.join(dir, "orbit")).sort(), ["orbit.json"], "the register's folder holds only what this test wrote: the builder has its own folder");
  // A card whose roof already has a shipped visit is not built again.
  const reg2 = fakeRegister();
  fs.writeFileSync(OFILES.db, JSON.stringify({ campaign: {}, places: [place], roofs: [{ ...roof }], cards: [{ id: "cd_9", roofId: roof.id, status: "exported" }] }));
  assert.equal(await online(() => buildNextVisit(reg2, { attempts: {} }, { build })), null);
  assert.equal(reg2.calls.length, 0);
});
