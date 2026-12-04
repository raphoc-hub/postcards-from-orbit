// The inventory of one industrial area: every building the public register lists inside the
// area's outline, with the register's verdict on each (guards.registerVerdict: the function the
// campaign's own scan uses), a first figure for the roofs that may get a look, and what the
// register alone leaves room for along the plot's edge. Code only: no model reads a building,
// writes a reason or does a sum here. The reading itself (the network) is in
// scripts/orbit-inventory.js; this file is arithmetic, so the tests can reach all of it.
//
// What the inventory is not: a look. Nobody has seen these roofs. A roof that "may get a look"
// can still carry panels already, or skylights from end to end; only the campaign finds that
// out, one photo at a time. Every screen that shows a first figure says so.
import { metresPerDegree, bboxOfRings } from "./geo.js";
import { registerVerdict, countedShare } from "./guards.js";
import { estimate, ASSUMPTIONS, LIMITS } from "./estimate.js";
import { planTreeLine } from "./trees.js";
import { packRing, totalsOf } from "../../public/orbit/inventory.js";

export const INVENTORY = Object.freeze({
  tileM: 700, // the register is read in windows of at most this side
  firstShare: ASSUMPTIONS.usable_fraction, // the share assumed free before any look: the estimate's own default
  nearM: 40, // plots and buildings this close to a plot count for its trees
});

const r6 = (n) => Math.round(n * 1e6) / 1e6;

// The outline of an area as OpenStreetMap gives it: [[lat, lon], ...].
export const outlineOf = (element) => (element?.geometry || []).filter((p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lon)).map((p) => [p.lat, p.lon]);

// Is a point inside a ring of [lat, lon] points?
export function inOutline(ring, lat, lon) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [yi, xi] = ring[i], [yj, xj] = ring[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// The windows the register is asked for: a grid of cells of at most `sideM` over the outline's
// bounding box, keeping the cells the outline touches (its edge passes through, or the cell lies
// inside it). Together they cover the whole outline.
export function tilesOf(ring, sideM = INVENTORY.tileM) {
  if (!ring || ring.length < 3) return [];
  const b = bboxOfRings([ring]);
  const m = metresPerDegree((b.minLat + b.maxLat) / 2);
  const rows = Math.max(1, Math.ceil(((b.maxLat - b.minLat) * m.lat) / sideM)), cols = Math.max(1, Math.ceil(((b.maxLon - b.minLon) * m.lon) / sideM));
  const dLat = (b.maxLat - b.minLat) / rows, dLon = (b.maxLon - b.minLon) / cols;
  // The edge, walked in steps well under a cell's side.
  const edge = [];
  for (let i = 0; i < ring.length; i++) {
    const [la, lo] = ring[i], [lb, lp] = ring[(i + 1) % ring.length];
    const n = Math.max(1, Math.ceil(Math.hypot((lb - la) * m.lat, (lp - lo) * m.lon) / (sideM / 8)));
    for (let k = 0; k < n; k++) edge.push([la + ((lb - la) * k) / n, lo + ((lp - lo) * k) / n]);
  }
  const out = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const t = { minLat: b.minLat + r * dLat, minLon: b.minLon + c * dLon, maxLat: b.minLat + (r + 1) * dLat, maxLon: b.minLon + (c + 1) * dLon };
    let touches = edge.some(([la, lo]) => la >= t.minLat && la <= t.maxLat && lo >= t.minLon && lo <= t.maxLon);
    for (let i = 0; i <= 4 && !touches; i++) for (let j = 0; j <= 4 && !touches; j++) touches = inOutline(ring, t.minLat + (dLat * i) / 4, t.minLon + (dLon * j) / 4);
    // A hair wider than its cell, so that no building on a seam is missed (both sides answer with it; it is counted once).
    if (touches) out.push({ minLat: r6(t.minLat - 1e-5), minLon: r6(t.minLon - 1e-5), maxLat: r6(t.maxLat + 1e-5), maxLon: r6(t.maxLon + 1e-5) });
  }
  return out;
}

// A window that did not answer is asked again in four parts.
export function quarters(b) {
  const la = r6((b.minLat + b.maxLat) / 2), lo = r6((b.minLon + b.maxLon) / 2);
  return [
    { minLat: b.minLat, minLon: b.minLon, maxLat: la, maxLon: lo },
    { minLat: b.minLat, minLon: lo, maxLat: la, maxLon: b.maxLon },
    { minLat: la, minLon: b.minLon, maxLat: b.maxLat, maxLon: lo },
    { minLat: la, minLon: lo, maxLat: b.maxLat, maxLon: b.maxLon },
  ];
}

// ---------- one building ----------
// The register's verdict and, for a roof that may get a look, the first figure: the estimate's
// own arithmetic on the share whole blocks of panels cover when 60% of the roof is assumed free
// (the estimate's default before an inspector has spoken). Not a card's figure: no look was made.
export function judge(building, { yieldKwhPerKwp } = {}) {
  const v = registerVerdict(building);
  const main = v.kept ? { ...building, ...v.kept } : building;
  let first = null;
  if (v.ok && Number.isFinite(yieldKwhPerKwp)) {
    const c = countedShare({ ...main, inspection: { usable_fraction: INVENTORY.firstShare } });
    if (c.counted >= LIMITS.usable[0]) {
      const e = estimate({ areaM2: main.areaM2, usableFraction: c.counted, yieldKwhPerKwp });
      first = { share: c.counted, blocks: c.blocks, kwp: e.kwp, kwh: e.kwh_year, homes: e.homes };
    }
  }
  return { ok: v.ok, code: v.code, reason: v.reason, main, annexes: v.kept ? building.polygons.filter((p) => !main.polygons.includes(p)) : [], first };
}

// ---------- room for trees, on the register alone ----------
// The line of new trees a card may offer follows five rules (src/orbit/trees.js). Three of them
// need no photo: the spot is on an edge shared with another plot, open ground at least 9 m wide
// lies behind it, and no building stands within 5 m (10 m for the roof with the panels). This
// asks those three for one roof's plot. What comes out is room, not a plan: the infrared photo
// still has to show that nothing stands or grows there, and it refuses most of it.
//   plots      [{ ref, areaM2, polygons }] as the register gives them, around the roof
//   buildings  every building outline around the roof: [[lat, lon], ...] rings
// Returns { room, spots: [[lat, lon]], plotM2, openM2 }, or null when the roof's plot is not known.
export function treeRoom(main, plots = [], buildings = []) {
  const rings = (main?.polygons || []).map((p) => p.exterior).filter((r) => r?.length >= 3);
  if (!rings.length) return null;
  const lat0 = main.centroid?.lat ?? rings[0][0][0], lon0 = main.centroid?.lon ?? rings[0][0][1];
  const m = metresPerDegree(lat0);
  const toM = ([la, lo]) => [(lo - lon0) * m.lon, -(la - lat0) * m.lat];
  const toLatLon = ([x, z]) => [r6(lat0 - z / m.lat), r6(lon0 + x / m.lon)];
  const mid = toM(rings[0].reduce((s, p) => [s[0] + p[0] / rings[0].length, s[1] + p[1] / rings[0].length], [0, 0]));
  const inM = (ring, [x, z]) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, zi] = ring[i], [xj, zj] = ring[j];
      if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
    }
    return inside;
  };
  const area = (r) => Math.abs(r.reduce((s, p, i) => s + p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1], 0)) / 2;
  // Only what lies near the roof is put in metres: an area holds thousands of plots.
  const reach = 600 / m.lat, reachLon = 600 / m.lon;
  const nearby = (ring) => ring.some(([la, lo]) => Math.abs(la - lat0) < reach && Math.abs(lo - lon0) < reachLon);
  const pieces = plots.flatMap((p) => p.polygons.filter((q) => q?.exterior?.length >= 3 && nearby(q.exterior)).map((q) => ({ ref: p.ref, stated: p.polygons.length === 1 ? p.areaM2 : null, ring: q.exterior.map(toM) })));
  // The roof's own plot: the piece of its parcel it stands on, else the plot under its middle.
  const mine = pieces.filter((p) => p.ref === main.ref);
  const own = mine.find((p) => inM(p.ring, mid)) || mine.sort((a, b) => area(b.ring) - area(a.ring))[0] || pieces.find((p) => inM(p.ring, mid));
  if (!own) return null;
  const box = own.ring.reduce((b, [x, z]) => [Math.min(b[0], x), Math.min(b[1], z), Math.max(b[2], x), Math.max(b[3], z)], [Infinity, Infinity, -Infinity, -Infinity]);
  const close = (ring) => ring.some(([x, z]) => x > box[0] - INVENTORY.nearM && x < box[2] + INVENTORY.nearM && z > box[1] - INVENTORY.nearM && z < box[3] + INVENTORY.nearM);
  const neighbours = pieces.filter((p) => p !== own && close(p.ring)).map((p) => p.ring);
  const around = buildings.filter((r) => r?.length >= 3 && nearby(r)).map((r) => r.map(toM)).filter(close);
  const roof = rings.map((r) => r.map(toM));
  const plan = planTreeLine({ plot: own.ring, neighbours, buildings: around, roof });
  const spots = plan.lines.flatMap((l) => l.spots);
  const plotM2 = Math.round(own.stated ?? area(own.ring));
  const built = around.filter((b) => inM(own.ring, b.reduce((s, p) => [s[0] + p[0] / b.length, s[1] + p[1] / b.length], [0, 0]))).reduce((s, b) => s + area(b), 0);
  return { room: spots.length, spots: spots.map(toLatLon), plotM2, openM2: Math.max(0, Math.round(Math.min(plotM2, area(own.ring)) - built)) };
}

// ---------- one area's file ----------
const cleanUse = (u) => (/^[\w]{1,40}$/.test(u || "") ? u : "unrecognised");
// One building as it is stored (short keys: an area holds hundreds, and the browser loads the file):
//   r reference, u use, y year, a m2 of what `g` draws, s verdict, w the reason of a refusal,
//   g outlines [[exterior, ...holes]] (the main roof for one that may get a look), x what stands
//   beside the main roof, c the middle, f first figure [share, blocks, kWp, kWh a year, homes],
//   t trees [room, plot m2, open m2, spots]
export function packBuilding(building, judged, trees, origin) {
  const rings = (polys) => polys.map((p) => [packRing(p.exterior, origin), ...(p.interiors || []).map((h) => packRing(h, origin))]);
  const shown = judged.ok ? judged.main : building;
  const out = { r: /^[0-9A-Z]{14}$/.test(building.ref || "") ? building.ref : "", u: cleanUse(building.use), a: Math.round(shown.areaM2 || 0), s: judged.code, g: rings(shown.polygons) };
  if (/^\d{4}$/.test(building.year || "")) out.y = Number(building.year);
  if (!judged.ok) out.w = judged.reason;
  if (judged.ok && judged.annexes.length) out.x = rings(judged.annexes);
  out.c = packRing([[shown.centroid.lat, shown.centroid.lon]], origin);
  if (judged.first) out.f = [judged.first.share, judged.first.blocks, judged.first.kwp, judged.first.kwh, judged.first.homes];
  if (judged.ok && trees) out.t = [trees.room, trees.plotM2, trees.openM2, packRing(trees.spots, origin)];
  return out;
}

// Everything the register answered for an area's windows -> the area's file.
//   place      { id, osmId, name, lat, lon, areaHa, region }
//   outline    [[lat, lon], ...]
//   buildings  what the register listed in the windows (parseBuildingsGml), any number of times
//   plots      what it listed as plots (parsePlotsGml); may be empty
export function areaFile(place, outline, buildings, plots, { yieldKwhPerKwp, readAt, tiles = 0, missed = 0, source = "" } = {}) {
  const origin = [r6(place.lat), r6(place.lon)];
  const seen = new Set(), inside = [], all = [];
  for (const b of buildings) {
    const key = b.ref || JSON.stringify(b.centroid);
    if (seen.has(key)) continue;
    seen.add(key);
    all.push(b);
    if (inOutline(outline, b.centroid.lat, b.centroid.lon)) inside.push(b);
  }
  const everyRing = all.flatMap((b) => b.polygons.map((p) => p.exterior));
  const seenPlot = new Set(), onePlot = plots.filter((p) => (seenPlot.has(p.ref) ? false : (seenPlot.add(p.ref), true)));
  const b = inside
    .sort((x, y) => y.areaM2 - x.areaM2 || String(x.ref).localeCompare(String(y.ref)))
    .map((building) => {
      const judged = judge(building, { yieldKwhPerKwp });
      const trees = judged.ok && onePlot.length ? treeRoom(judged.main, onePlot, everyRing) : null;
      return packBuilding(building, judged, trees, origin);
    });
  return {
    _about: "One industrial area of the inventory: every building the Spanish cadastre lists inside the area's OpenStreetMap outline, with the register's verdict on each (src/orbit/guards.js, registerVerdict). Made by `npm run orbit:inventory`, never edited by hand. Points are millionths of a degree from `origin`, latitude then longitude. `f` is a first figure before any look (60% of the roof assumed free, whole blocks of panels only): not a card's estimate. `t` is room for a line of trees on the register alone: the photo still decides. Keys: see src/orbit/inventory.js.",
    id: place.id, osmId: place.osmId, name: place.name, region: place.region, areaHa: place.areaHa,
    readAt, source, yieldKwhPerKwp, tiles, missed, complete: missed === 0,
    origin, outline: packRing(outline, origin),
    totals: totalsOf(b),
    b,
  };
}

// The line an area gets in the index: where it is and what its file adds up to.
export const indexLine = (file) => ({ id: file.id, name: file.name, lat: file.origin[0], lon: file.origin[1], areaHa: file.areaHa, readAt: file.readAt, complete: file.complete, missed: file.missed, yieldKwhPerKwp: file.yieldKwhPerKwp, ...file.totals });
