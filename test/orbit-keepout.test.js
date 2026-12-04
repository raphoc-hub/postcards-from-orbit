// What stands on a roof: skylights, plant, vents, the valleys between spans, panels already there.
// The code reads them from the aerial photo the inspector looked at (src/orbit/keepout.js, through
// the JPEG reader src/orbit/jpeg.js), and the one layout (public/orbit/panel-plan.js) keeps every
// block of panels 0.5 m clear of each of them. This file checks, with no network and no model:
//   - the JPEG reader reads the recorded photos at their size, and refuses what it cannot read;
//   - on a drawn roof, a lighter square is found where it is, and a change of surface is not read
//     as a thing standing on the roof;
//   - on every roof of the sample run, the boxes are those the code reads again from the recorded
//     photo, they lie on the roof, and no block of panels comes nearer than 0.5 m to any of them
//     (measured exactly, polygon to polygon, a second way);
//   - the card, the browser and the guard draw and count the same blocks.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

process.env.MOCK_LLM = "1";
globalThis.location ??= { search: "", pathname: "/", origin: "http://localhost", href: "http://localhost/" }; // the browser's lib reads it

const { decodeJpegLuma } = await import("../src/orbit/jpeg.js");
const { keepOutOf, KEEPOUT_RULES } = await import("../src/orbit/keepout.js");
const { planForRoof, blockCorners, THING_CLEAR_M, INSET_M } = await import("../public/orbit/panel-plan.js");
const { countedShare } = await import("../src/orbit/guards.js");
const { normRoof, planOf } = await import("../public/orbit/lib.js");

const REC = decodeURIComponent(new URL("../src/orbit/snapshots/recorded", import.meta.url).pathname);
const SAMPLE = JSON.parse(fs.readFileSync(new URL("../public/orbit/demo-state.json", import.meta.url), "utf8"));

// ---------- exact distance between two convex polygons, in metres ----------
const segDist = ([px, pz], [ax, az], [bx, bz]) => {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz;
  const t = l2 ? Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / l2)) : 0;
  return Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
};
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
const segsCross = (a, b, c, d) => cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0;
const insideConvex = (p, poly) => {
  let sign = 0;
  for (let i = 0; i < poly.length; i++) {
    const c = cross(poly[i], poly[(i + 1) % poly.length], p);
    if (Math.abs(c) < 1e-12) continue;
    if (!sign) sign = Math.sign(c);
    else if (Math.sign(c) !== sign) return false;
  }
  return true;
};
function polyDist(A, B) {
  for (const p of A) if (insideConvex(p, B)) return 0;
  for (const p of B) if (insideConvex(p, A)) return 0;
  let d = Infinity;
  for (let i = 0; i < A.length; i++) for (let j = 0; j < B.length; j++) {
    const a = A[i], a2 = A[(i + 1) % A.length], b = B[j], b2 = B[(j + 1) % B.length];
    if (segsCross(a, a2, b, b2)) return 0;
    d = Math.min(d, segDist(a, b, b2), segDist(a2, b, b2), segDist(b, a, a2), segDist(b2, a, a2));
  }
  return d;
}
const pointInRing = ([la, lo], ring) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ai, oi] = ring[i], [aj, oj] = ring[j];
    if (oi > lo !== oj > lo && la < ((aj - ai) * (lo - oi)) / (oj - oi) + ai) inside = !inside;
  }
  return inside;
};
// The nearest any block comes to any box (in the plan's own metres).
function nearest(plan, boxes) {
  const rects = boxes.map(([la1, lo1, la2, lo2]) => {
    const [x1, z1] = plan.frame.toM(la1, lo1), [x2, z2] = plan.frame.toM(la2, lo2);
    const x0 = Math.min(x1, x2), x3 = Math.max(x1, x2), z0 = Math.min(z1, z2), z3 = Math.max(z1, z2);
    return [[x0, z0], [x3, z0], [x3, z3], [x0, z3]];
  });
  let d = Infinity;
  for (const c of blockCorners(plan)) for (const r of rects) d = Math.min(d, polyDist(c, r));
  return d;
}

// ---------- the JPEG reader ----------
test("the JPEG reader reads every recorded photo at the size its file states", () => {
  const tiles = fs.readdirSync(REC).filter((f) => /^tile-.*\.jpg$/.test(f));
  assert.ok(tiles.length >= 10, `recorded photos: ${tiles.length}`);
  let read = 0;
  for (const f of tiles.slice(0, 12)) {
    const buf = fs.readFileSync(path.join(REC, f));
    // the frame header's own width and height
    let i = 2, w = 0, h = 0;
    while (i < buf.length) { const m = buf[i + 1]; if (m === 0xc0 || m === 0xc1) { h = buf.readUInt16BE(i + 5); w = buf.readUInt16BE(i + 7); break; } i += 2 + buf.readUInt16BE(i + 2); }
    const img = decodeJpegLuma(buf);
    assert.equal(img.width, w, f);
    assert.equal(img.height, h, f);
    assert.equal(img.data.length, w * h, f);
    // an aerial photo: neither blank nor saturated, with real variation
    let sum = 0, sq = 0;
    for (let k = 0; k < img.data.length; k += 97) { sum += img.data[k]; sq += img.data[k] ** 2; }
    const n = Math.ceil(img.data.length / 97), mean = sum / n, sd = Math.sqrt(sq / n - mean * mean);
    assert.ok(mean > 30 && mean < 230 && sd > 8, `${f}: mean ${mean.toFixed(0)}, spread ${sd.toFixed(0)}`);
    read++;
  }
  assert.equal(read, Math.min(12, tiles.length));
  assert.throws(() => decodeJpegLuma(Buffer.from("not a photo")), /not a JPEG/);
});

// ---------- a drawn roof ----------
// A flat roof of 60 m x 40 m drawn at 0.25 m a pixel: a grey surface with fine noise, one lighter
// square of 2 m (a skylight) and one darker strip that covers a fifth of the roof (a change of
// surface, not a thing standing on it).
function drawnRoof() {
  const LAT = 41.33, LON = 2.12, MLAT = 111320, MLON = 111320 * Math.cos((LAT * Math.PI) / 180);
  const px = 0.25, W = 320, H = 240; // 80 m x 60 m of photo
  const bbox = { minLat: LAT - (H * px) / MLAT, maxLat: LAT, minLon: LON, maxLon: LON + (W * px) / MLON };
  const at = (x, z) => [LAT - z / MLAT, LON + x / MLON]; // metres from the photo's top left
  const data = new Uint8Array(W * H);
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) data[y * W + x] = 110 + Math.round((rnd() - 0.5) * 8);
  const fill = (x0, z0, x1, z1, v) => { for (let y = Math.round(z0 / px); y < Math.round(z1 / px); y++) for (let x = Math.round(x0 / px); x < Math.round(x1 / px); x++) data[y * W + x] = v; };
  fill(30, 25, 32, 27, 220); // the skylight: 2 m x 2 m, from 30 to 32 m east, 25 to 27 m south
  fill(10, 10, 22, 50, 60); // the darker strip: 12 m x 40 m, a fifth of the roof
  const exterior = [at(10, 10), at(70, 10), at(70, 50), at(10, 50)];
  return { roof: { polygons: [{ exterior, interiors: [] }], tile: { bbox } }, img: { width: W, height: H, data }, at, MLAT, MLON, LAT, LON };
}

test("on a drawn roof the code finds the lighter square where it is, and does not read a change of surface as a thing", () => {
  const { roof, img, at } = drawnRoof();
  const k = keepOutOf(roof, img);
  assert.ok(k, "the photo is read");
  assert.equal(k.seen, 1, "one thing on the roof: the skylight, not the darker strip nor its edge");
  assert.equal(k.leftOut, 0, "nothing large enough to be left out was even read as odd");
  // the boxes cover the skylight, within a pixel, and nothing else
  const [n, w] = at(30, 25), [s, e] = at(32, 27);
  const lat0 = Math.min(...k.boxes.map((b) => b[0])), lon0 = Math.min(...k.boxes.map((b) => b[1]));
  const lat1 = Math.max(...k.boxes.map((b) => b[2])), lon1 = Math.max(...k.boxes.map((b) => b[3]));
  const tol = 0.3 / 111320 / 0.75; // about a pixel, in degrees
  assert.ok(Math.abs(lat0 - s) < tol && Math.abs(lat1 - n) < tol, "north and south sides");
  assert.ok(Math.abs(lon0 - w) < tol * 1.4 && Math.abs(lon1 - e) < tol * 1.4, "west and east sides");
  // a thing of 2 m in a square of 3 m pieces: at most four boxes
  assert.ok(k.boxes.length >= 1 && k.boxes.length <= 4, `${k.boxes.length} boxes`);
  assert.equal(KEEPOUT_RULES.minPatchM2, 0.5);
});

test("on the drawn roof the layout keeps 0.5 m clear of the skylight, which a layout without the photo covers", () => {
  const { roof, img } = drawnRoof();
  const k = keepOutOf(roof, img);
  const without = planForRoof(roof.polygons, 0.7, {});
  const withPhoto = planForRoof(roof.polygons, 0.7, { keepOut: k.boxes });
  assert.equal(nearest(without, k.boxes), 0, "without the photo a block lies on the skylight");
  const d = nearest(withPhoto, k.boxes);
  assert.ok(d >= THING_CLEAR_M - 1e-6, `nearest block to the skylight: ${d.toFixed(3)} m`);
  assert.ok(withPhoto.blocks.length > 0 && withPhoto.drawnShare > 0.4, `still ${withPhoto.drawnShare} of the roof`);
  assert.equal(withPhoto.keepOut, k.boxes.length, "the plan says how many boxes it kept clear of");
  assert.equal(without.keepOut, null, "a roof whose photo was not read says so");
  assert.equal(INSET_M, 1);
});

// ---------- every roof of the sample run ----------
const roofs = SAMPLE.state.roofs.filter((r) => r.cardId);
const tileFor = (r) => {
  const b = r.tile?.bbox;
  if (!b) return null;
  for (const f of fs.readdirSync(REC).filter((x) => /^tile-.*\.jpg\.meta\.json$/.test(x))) {
    const m = JSON.parse(fs.readFileSync(path.join(REC, f), "utf8"));
    const bb = /BBOX=([-\d.]+),([-\d.]+),([-\d.]+),([-\d.]+)/.exec(m.url || "");
    if (!bb) continue;
    const [minLon, minLat, maxLon, maxLat] = bb.slice(1).map(Number); // WMS 1.1.1, EPSG:4326: lon first
    if ([minLon - b.minLon, minLat - b.minLat, maxLon - b.maxLon, maxLat - b.maxLat].every((v) => Math.abs(v) < 1e-6)) return path.join(REC, f.replace(/\.meta\.json$/, ""));
  }
  return null;
};

test("every roof with a card in the sample run had its photo read, and its boxes are what the code reads again from the recording", () => {
  assert.equal(roofs.length, 6, "six cards");
  for (const r of roofs) {
    assert.ok(Array.isArray(r.keepOut) && r.keepOut.length > 0, `${r.id}: boxes`);
    assert.equal(r.keepOutRead.boxes, r.keepOut.length, `${r.id}: the note matches`);
    const file = tileFor(r);
    assert.ok(file && fs.existsSync(file), `${r.id}: its recorded photo`);
    const again = keepOutOf({ ...r, tile: { ...r.tile, file } });
    assert.deepEqual(again.boxes, r.keepOut, `${r.id}: read again, the same boxes`);
    assert.equal(again.seen, r.keepOutRead.things, `${r.id}: the same things`);
    // every box is on the roof: its middle lies inside the outline
    for (const [la1, lo1, la2, lo2] of r.keepOut) {
      const mid = [(la1 + la2) / 2, (lo1 + lo2) / 2];
      assert.ok(r.polygons.some((p) => pointInRing(mid, p.exterior)), `${r.id}: a box off the roof at ${mid}`);
    }
  }
});

test("on every roof of the sample run no block comes nearer than 0.5 m to anything the photo shows", () => {
  for (const r of roofs) {
    const plan = planForRoof(r.polygons, r.inspection.usable_fraction, { steps: r.steps, keepOut: r.keepOut });
    assert.ok(plan.blocks.length > 0, `${r.id}: blocks`);
    const d = nearest(plan, r.keepOut);
    assert.ok(d >= THING_CLEAR_M - 1e-6, `${r.id}: a block ${d.toFixed(5)} m from a thing on the roof`);
    assert.ok(plan.drawnShare <= r.inspection.usable_fraction + 1e-9, `${r.id}: never more than the inspector judged`);
  }
});

test("the card, the browser and the guard draw and count the same blocks, photo included", () => {
  for (const r of roofs) {
    const server = planForRoof(r.polygons, r.inspection.usable_fraction, { steps: r.steps, keepOut: r.keepOut });
    const browser = planOf(normRoof(r, { demo: true }));
    assert.ok(browser, `${r.id}: the browser has a plan`);
    assert.equal(browser.blocks.length, server.blocks.length, `${r.id}: same number of blocks`);
    assert.deepEqual(blockCorners(browser).flat(2).map((v) => v.toFixed(4)), blockCorners(server).flat(2).map((v) => v.toFixed(4)), `${r.id}: same blocks`);
    assert.equal(countedShare(r).counted, server.drawnShare, `${r.id}: the guard counts what is drawn`);
    assert.equal(r.estimate.layout.counted, server.drawnShare, `${r.id}: the estimate counted what is drawn`);
    assert.equal(r.estimate.layout.things, r.keepOutRead.things, `${r.id}: the estimate says how many things it kept clear of`);
  }
});
