// Trees: the ones that stand today, found in the infrared aerial photo, and a line of new ones
// placed by rule on the open ground of the roof's own plot. No model is involved: this file is
// arithmetic on a public photo and on the register's outlines, and it works in metres east (x)
// and south (z) of a middle point, like the visit.
//
// Why infrared: leaves reflect near-infrared light strongly and red light weakly, so in the
// colour-infrared photo of the same flight a tree is bright red against grey ground and roofs.
// The measure is the usual one, (near-infrared - red) / (near-infrared + red); in that photo the
// red channel carries near-infrared and the green channel carries red.
import zlib from "node:zlib";

export const TREE_RULES = {
  minIndex: 0.2, // a pixel is vegetation from this value of the measure above
  minInfrared: 70, // and only where the photo is not in deep shadow
  minCrownM: 1.2, // a crown is at least this wide from its middle to its edge
  maxCrownM: 5.5, // wider than this is a lawn, a field or a wood: it stays flat
  crownGapM: 4.2, // two crowns stand at least this far apart
  spacingM: 8, // new trees along a line
  fenceInsetM: 2.5, // a new tree stands this far inside the plot's edge
  clearOfBuildingM: 5, // and this far from any building
  clearOfCrownM: 5, // and from any crown that stands today
  stripM: 9, // open ground this wide must lie between the edge and the nearest building
  minLine: 4, // fewer new trees than this is not a line: none are proposed
  maxTrees: 40,
  crownAtMaturityM: 3, // radius assumed for the shade figure
};

// ---------- reading a PNG ----------
// 8-bit RGB or RGBA, not interlaced: what the photo service answers. Returns the pixels as RGB.
export function decodePng(buf) {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (!buf || buf.length < 60 || sig.some((b, i) => buf[i] !== b)) throw new Error("Not a PNG picture.");
  let o = 8, width = 0, height = 0, depth = 0, type = 0, lace = 0;
  const idat = [];
  while (o + 12 <= buf.length) {
    const len = buf.readUInt32BE(o), kind = buf.toString("ascii", o + 4, o + 8), data = buf.subarray(o + 8, o + 8 + len);
    if (kind === "IHDR") [width, height, depth, type, lace] = [data.readUInt32BE(0), data.readUInt32BE(4), data[8], data[9], data[12]];
    else if (kind === "IDAT") idat.push(data);
    else if (kind === "IEND") break;
    o += len + 12;
  }
  const ch = type === 2 ? 3 : type === 6 ? 4 : 0;
  if (!width || !height || depth !== 8 || !ch || lace) throw new Error("This PNG is not a plain 8-bit colour picture.");
  if (width * height > 4096 * 4096) throw new Error("This PNG is too large.");
  const raw = zlib.inflateSync(Buffer.concat(idat)), stride = width * ch;
  if (raw.length < (stride + 1) * height) throw new Error("This PNG is cut short.");
  const line = new Uint8Array(stride), prev = new Uint8Array(stride), rgb = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y++) {
    const s = y * (stride + 1), f = raw[s];
    for (let x = 0; x < stride; x++) {
      const a = x >= ch ? line[x - ch] : 0, b = prev[x], c = x >= ch ? prev[x - ch] : 0;
      let add = 0;
      if (f === 1) add = a;
      else if (f === 2) add = b;
      else if (f === 3) add = (a + b) >> 1;
      else if (f === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        add = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      } else if (f !== 0) throw new Error("This PNG uses an unknown row filter.");
      line[x] = (raw[s + 1 + x] + add) & 255;
    }
    for (let x = 0, t = y * width * 3; x < width; x++, t += 3) {
      rgb[t] = line[x * ch];
      rgb[t + 1] = line[x * ch + 1];
      rgb[t + 2] = line[x * ch + 2];
    }
    prev.set(line);
  }
  return { width, height, rgb };
}

// ---------- vegetation and crowns ----------
// 1 where the infrared photo shows living leaves, 0 elsewhere.
export function vegetationMask({ width, height, rgb }, { minIndex = TREE_RULES.minIndex, minInfrared = TREE_RULES.minInfrared } = {}) {
  const mask = new Uint8Array(width * height);
  for (let i = 0, t = 0; i < mask.length; i++, t += 3) {
    const nir = rgb[t], red = rgb[t + 1];
    if (nir >= minInfrared && nir - red >= minIndex * (nir + red)) mask[i] = 1;
  }
  return mask;
}

// How far each vegetation pixel lies from the nearest pixel that is not vegetation, in pixels
// (two sweeps, straight steps 1 and diagonal steps 1.41: within a few percent of the true distance).
export function depthOf(mask, width, height) {
  const d = new Float32Array(width * height), D = Math.SQRT2;
  const at = (x, y) => (x < 0 || y < 0 || x >= width || y >= height ? 0 : d[y * width + x]);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const i = y * width + x;
    d[i] = mask[i] ? Math.min(at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + D, at(x + 1, y - 1) + D) : 0;
  }
  for (let y = height - 1; y >= 0; y--) for (let x = width - 1; x >= 0; x--) {
    const i = y * width + x;
    if (mask[i]) d[i] = Math.min(d[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + D, at(x - 1, y + 1) + D);
  }
  return d;
}

// The crowns in a mask: the deepest points of its patches, widest first, each at least
// `crownGapM` from the others. A patch deeper than `maxCrownM` is a lawn, a field or a wood: it
// gives no crown, and neither does anything inside it. Returns pixels and a radius in metres.
export function findCrowns(mask, width, height, mpp, { minCrownM = TREE_RULES.minCrownM, maxCrownM = TREE_RULES.maxCrownM, crownGapM = TREE_RULES.crownGapM } = {}) {
  const d = depthOf(mask, width, height), tops = [];
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    const i = y * width + x, v = d[i];
    if (v * mpp < minCrownM) continue;
    if (v >= d[i - 1] && v >= d[i + 1] && v >= d[i - width] && v >= d[i + width] && v >= d[i - width - 1] && v >= d[i - width + 1] && v >= d[i + width - 1] && v >= d[i + width + 1]) tops.push(i);
  }
  tops.sort((a, b) => d[b] - d[a] || a - b);
  const gap = crownGapM / mpp, cell = Math.max(4, Math.ceil(gap)), cols = Math.ceil(width / cell) + 2, grid = new Map(), crowns = [], wide = [];
  const key = (x, y) => (Math.floor(y / cell) + 1) * cols + Math.floor(x / cell) + 1;
  const taken = (x, y) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      for (const c of grid.get(key(x + dx * cell, y + dy * cell)) || []) if (Math.hypot(c.x - x, c.y - y) < gap) return true;
    }
    return false;
  };
  // Wide patches first: everything inside one is part of it.
  for (const i of tops) {
    const x = i % width, y = (i - x) / width;
    if (d[i] * mpp > maxCrownM) wide.push({ x, y, r: d[i] });
  }
  const inWide = (x, y) => wide.some((w) => Math.hypot(w.x - x, w.y - y) < w.r + gap);
  for (const i of tops) {
    const x = i % width, y = (i - x) / width;
    if (d[i] * mpp > maxCrownM || inWide(x, y) || taken(x, y)) continue;
    const c = { x, y, radM: Math.round(d[i] * mpp * 100) / 100 };
    crowns.push(c);
    if (!grid.has(key(x, y))) grid.set(key(x, y), []);
    grid.get(key(x, y)).push(c);
  }
  return crowns;
}

// ---------- geometry in metres ----------
const inRing = (ring, x, z) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, zi] = ring[i], [xj, zj] = ring[j];
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
};
const toSegment = (x, z, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz;
  const t = l2 ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2)) : 0;
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
};
// How far a point lies from an outline's edge (0 inside it when `solid`).
export function distanceToRing(ring, x, z, { solid = false } = {}) {
  if (solid && inRing(ring, x, z)) return 0;
  let d = Infinity;
  for (let i = 0; i < ring.length; i++) d = Math.min(d, toSegment(x, z, ring[i], ring[(i + 1) % ring.length]));
  return d;
}
const ringArea = (r) => Math.abs(r.reduce((s, p, i) => s + p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1], 0)) / 2;
const SIDES = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
// The compass side an outward direction points to (x east, z south).
const sideOf = (nx, nz) => SIDES[((Math.round(Math.atan2(nx, -nz) / (Math.PI / 4)) % 8) + 8) % 8];

// ---------- a line of new trees, by rule ----------
// Where new trees may stand on a plot. Everything is in metres east (x) and south (z).
//   plot        the plot's outline
//   neighbours  the outlines of the other plots around it
//   buildings   the outlines of everything that stands above the ground in the window
//   roof        the outlines of the roof that gets the panels (new trees keep well away from it)
//   crowns      the trees that stand today: { x, z, radM }
//   ground      (x, z) -> { green, busy }: what the photo shows at that spot
// The rule, in order: walk the plot's edge and try a spot every `spacingM`, `fenceInsetM` inside.
// A spot is kept only if (1) the edge there is shared with another plot, so no gate can be in
// the way, (2) open ground at least `stripM` wide lies behind it, so a lorry still passes,
// (3) no building is within `clearOfBuildingM` and the roof with the panels is at least
// `clearOfRoofM` away, so nothing is shaded, (4) no tree stands within `clearOfCrownM` and the
// spot is not already green, and (5) the photo shows nothing standing there. Kept spots that
// follow one another make a line; a line shorter than `minLine` trees is dropped.
export function planTreeLine({ plot, neighbours = [], buildings = [], roof = [], crowns = [], ground = () => ({ green: false, busy: false }) }, rules = {}) {
  const R = { ...TREE_RULES, clearOfRoofM: 10, ...rules };
  if (!plot || plot.length < 3) return { spots: [], lines: [], tried: 0, why: {} };
  // Walk the edge at a fixed step.
  const edges = plot.map((a, i) => ({ a, b: plot[(i + 1) % plot.length] })).map((e) => ({ ...e, len: Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]) })).filter((e) => e.len > 0.05);
  const total = edges.reduce((s, e) => s + e.len, 0), n = Math.floor(total / R.spacingM);
  const spots = [], why = {};
  const no = (s, reason) => ((s.why = reason), (why[reason] = (why[reason] || 0) + 1));
  let ei = 0, before = 0;
  for (let k = 0; k < n; k++) {
    const at = k * R.spacingM;
    while (ei < edges.length - 1 && before + edges[ei].len < at) before += edges[ei++].len;
    const e = edges[ei], t = (at - before) / e.len, px = e.a[0] + (e.b[0] - e.a[0]) * t, pz = e.a[1] + (e.b[1] - e.a[1]) * t;
    let nx = -(e.b[1] - e.a[1]) / e.len, nz = (e.b[0] - e.a[0]) / e.len; // one of the two normals
    if (!inRing(plot, px + nx * 0.5, pz + nz * 0.5)) (nx = -nx), (nz = -nz); // now it points into the plot
    const s = { x: px + nx * R.fenceInsetM, z: pz + nz * R.fenceInsetM, side: sideOf(-nx, -nz), keep: false, why: "" };
    spots.push(s);
    if (!inRing(plot, s.x, s.z) || distanceToRing(plot, s.x, s.z) < R.fenceInsetM - 0.6) { no(s, "corner"); continue; }
    if (!neighbours.some((r) => inRing(r, px - nx * 3, pz - nz * 3))) { no(s, "street"); continue; }
    let open = true;
    for (let d = 0.5; d <= R.stripM && open; d += 1) {
      const x = px + nx * d, z = pz + nz * d;
      if (!inRing(plot, x, z) || buildings.some((b) => inRing(b, x, z))) open = false;
    }
    if (!open) { no(s, "narrow"); continue; }
    if (buildings.some((b) => distanceToRing(b, s.x, s.z, { solid: true }) < R.clearOfBuildingM)) { no(s, "building"); continue; }
    if (roof.some((b) => distanceToRing(b, s.x, s.z, { solid: true }) < R.clearOfRoofM)) { no(s, "roof"); continue; }
    if (crowns.some((c) => Math.hypot(c.x - s.x, c.z - s.z) < R.clearOfCrownM + (c.radM || 0))) { no(s, "tree"); continue; }
    // The photo is read under the future crown and on this side of the fence only: a spot
    // right at the edge would also see the neighbour's wall and its shadow.
    const g = ground(px + nx * (R.fenceInsetM + 1.5), pz + nz * (R.fenceInsetM + 1.5));
    s.spread = g.spread;
    if (g.green) { no(s, "green"); continue; }
    if (g.busy) { no(s, "busy"); continue; }
    s.keep = true;
  }
  // Lines: kept spots that follow one another along the edge (the walk is a loop) on one side.
  const runs = [];
  let run = [];
  const close = () => { if (run.length) runs.push(run); run = []; };
  for (const s of spots) {
    if (s.keep && (!run.length || run[run.length - 1].side === s.side)) run.push(s);
    else { close(); if (s.keep) run.push(s); }
  }
  close();
  if (runs.length > 1 && spots[0].keep && spots[spots.length - 1].keep && runs[0][0] === spots[0] && runs[runs.length - 1][0].side === runs[0][0].side) runs[0] = [...runs.pop(), ...runs[0]];
  const lines = runs.filter((r) => r.length >= R.minLine).sort((a, b) => b.length - a.length);
  const out = [];
  let left = R.maxTrees;
  for (const r of lines) {
    if (left < R.minLine) break;
    const take = r.slice(0, left);
    left -= take.length;
    out.push({ side: take[0].side, trees: take.length, lengthM: Math.round((take.length - 1) * R.spacingM), spots: take.map((s) => [Math.round(s.x * 10) / 10, Math.round(s.z * 10) / 10]) });
  }
  return { spots, lines: out, tried: spots.length, why, plotM2: Math.round(ringArea(plot)) };
}

// What the infrared photo shows at a spot of the ground, for the planner: is it green already,
// and is something standing there (a spot is "busy" when the photo is uneven around it: lorries,
// cars, pallets and plant show as light and dark patches, bare ground does not).
//   picture: { width, height, rgb } covering a square window of `half` metres around the middle.
export function groundReader(picture, mask, half, { radiusM = 2.5, busyAbove = 14 } = {}) {
  const { width, height, rgb } = picture, mpp = (2 * half) / width, r = Math.max(1, Math.round(radiusM / mpp));
  return (x, z) => {
    const cx = Math.round((x + half) / mpp), cy = Math.round((z + half) / mpp);
    let n = 0, sum = 0, sq = 0, green = 0;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r) continue;
      const px = cx + dx, py = cy + dy;
      if (px < 0 || py < 0 || px >= width || py >= height) continue;
      const i = py * width + px, v = (rgb[i * 3] + rgb[i * 3 + 1] + rgb[i * 3 + 2]) / 3;
      n++;
      sum += v;
      sq += v * v;
      green += mask[i];
    }
    if (!n) return { green: false, busy: true, spread: 0 };
    const mean = sum / n, spread = Math.sqrt(Math.max(0, sq / n - mean * mean));
    return { green: green / n > 0.15, busy: spread > busyAbove, spread: Math.round(spread * 10) / 10, mean: Math.round(mean) };
  };
}

// ---------- one roof's plot ----------
const middle = (ring) => ring.reduce((s, p) => [s[0] + p[0] / ring.length, s[1] + p[1] / ring.length], [0, 0]);

// The crowns of a window, in metres from its middle, with everything on a building left out
// (planted roofs are not trees) and a height read off the crown's width.
//   buildings: outlines in metres of everything that stands above the ground.
export function crownsOfWindow(picture, half, buildings = [], rules = {}) {
  const mpp = (2 * half) / picture.width, mask = vegetationMask(picture, rules);
  const crowns = findCrowns(mask, picture.width, picture.height, mpp, rules)
    .map((c) => ({ x: Math.round((c.x * mpp - half + mpp / 2) * 10) / 10, z: Math.round((c.y * mpp - half + mpp / 2) * 10) / 10, radM: c.radM }))
    .filter((c) => !buildings.some((b) => inRing(b, c.x, c.z)));
  return { crowns, mask };
}

// The trees of one roof's plot: how many stand today and where a line of new ones may go.
//   picture     the infrared photo of the window, decoded
//   half        half the window's side, metres
//   plots       [{ ref, areaM2, ring }] with rings in metres
//   buildings   outlines in metres of everything above the ground in the window
//   roofRings   the outline(s) of the roof that gets the panels, in metres
//   toLatLon    ([x, z]) -> [lat, lon]
// Returns { trees, crowns }: `trees` is what is stored on the roof (null when the roof's plot is
// not in the window), `crowns` every crown of the window (for the visit).
export function treesOfPlot({ ref, picture, half, plots, buildings, roofRings, toLatLon }, rules = {}) {
  const R = { ...TREE_RULES, clearOfRoofM: 10, ...rules };
  const { crowns, mask } = crownsOfWindow(picture, half, buildings, R);
  const own = plots.find((p) => p.ref === ref) || plots.find((p) => roofRings.every((r) => inRing(p.ring, ...middle(r))));
  if (!own) return { trees: null, crowns };
  const onPlot = crowns.filter((c) => inRing(own.ring, c.x, c.z));
  const built = buildings.filter((b) => inRing(own.ring, ...middle(b))).reduce((s, b) => s + ringArea(b), 0);
  const plan = planTreeLine({ plot: own.ring, neighbours: plots.filter((p) => p !== own).map((p) => p.ring), buildings, roof: roofRings, crowns, ground: groundReader(picture, mask, half) }, R);
  const planned = plan.lines.flatMap((l) => l.spots);
  const r6 = (v) => Math.round(v * 1e6) / 1e6;
  return {
    crowns,
    trees: {
      plot: { ref: own.ref, areaM2: Math.round(own.areaM2), openM2: Math.max(0, Math.round(Math.min(own.areaM2, ringArea(own.ring)) - built)) },
      standing: onPlot.length,
      planned: planned.map((p) => toLatLon(p).map(r6)),
      lines: plan.lines.map(({ side, trees, lengthM }) => ({ side, trees, lengthM })),
      shadeM2: Math.round(planned.length * Math.PI * R.crownAtMaturityM ** 2),
      tried: plan.tried,
      why: plan.why,
      rules: { spacingM: R.spacingM, fenceInsetM: R.fenceInsetM, stripM: R.stripM, clearOfBuildingM: R.clearOfBuildingM, clearOfRoofM: R.clearOfRoofM, clearOfCrownM: R.clearOfCrownM, minLine: R.minLine, maxTrees: R.maxTrees, crownAtMaturityM: R.crownAtMaturityM },
    },
  };
}

// What must hold of a stored tree plan before it is shown: the figures add up, every new tree
// stands inside the roof's own plot when the plot is given, and none stands on the roof.
export function treeProblems(trees, { plotRing = null, roofRings = [], toM = null } = {}) {
  if (!trees) return [];
  const p = [], count = (trees.lines || []).reduce((s, l) => s + l.trees, 0), R = trees.rules || {};
  if (!trees.plot?.ref) p.push("The tree plan names no plot.");
  if (count !== (trees.planned || []).length) p.push("The tree plan's lines do not add up to its trees.");
  if (count > (R.maxTrees ?? TREE_RULES.maxTrees)) p.push("The tree plan holds more trees than the rule allows.");
  if ((trees.lines || []).some((l) => l.trees < (R.minLine ?? TREE_RULES.minLine) || l.lengthM !== Math.round((l.trees - 1) * (R.spacingM ?? TREE_RULES.spacingM)))) p.push("A line of the tree plan does not follow the rule's spacing.");
  if (trees.shadeM2 !== Math.round(count * Math.PI * (R.crownAtMaturityM ?? TREE_RULES.crownAtMaturityM) ** 2)) p.push("The shade figure does not match the number of new trees.");
  if (!Number.isInteger(trees.standing) || trees.standing < 0) p.push("The count of standing trees is not a count.");
  if (toM) {
    const pts = (trees.planned || []).map(([la, lo]) => toM(la, lo));
    if (plotRing && pts.some(([x, z]) => !inRing(plotRing, x, z))) p.push("A new tree stands outside the roof's own plot.");
    if (pts.some(([x, z]) => roofRings.some((r) => inRing(r, x, z)))) p.push("A new tree stands on the roof.");
  }
  return p;
}
