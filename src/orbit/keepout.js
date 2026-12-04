// What stands on a roof, read from the aerial photo by code: skylights, plant, vents, panels already
// there. The panels' layout (public/orbit/panel-plan.js) keeps 1 m clear of each of them, as it
// does of the roof's edges and of the lines where its height changes. No model is asked.
//
// The rule, in plain words:
//   - the photo is the one the inspector looked at (roof.tile), read in brightness only;
//   - the roof's own surface is what most of it looks like: the middle brightness of each
//     12 m square of the roof, at least 1.5 m inside its outline (so the edge, its shadow and
//     a register outline a little off the photo are not read as things on the roof);
//   - a thing on the roof is a patch of at least 0.5 m2 clearly lighter or darker than the
//     surface around it (skylights are lighter on a dark roof and darker on a white one): than its
//     own square's surface and than every neighbouring square's, so that where the roof changes
//     surface, the edge of one surface is not read as a thing standing on the other;
//   - a patch larger than 6% of the roof is a change of surface, not a thing standing on it,
//     and is left out;
//   - each thing is kept as tight boxes, one for each 3 m square it reaches, in latitude and
//     longitude (so a long line is a row of thin boxes, not one large box over free roof).
// It is a reading of one photo, not a survey: things smaller than about 0.7 m across, or of
// the same brightness as the roof, are not seen.
import fs from "node:fs";
import { decodeJpegLuma } from "./jpeg.js";

export const KEEPOUT_RULES = { cellM: 12, edgeM: 1.5, minPatchM2: 0.5, maxPatchShare: 0.06, minContrast: 26, spreads: 3.5, pieceM: 3 };

// roof: { polygons: [{ exterior: [[lat, lon], ...], interiors }], tile: { file, bbox } }
// img (optional): an already decoded { width, height, data }
// returns { boxes: [[lat1, lon1, lat2, lon2], ...], pixelM, seen (things), leftOut (changes of surface), roofPx, surface, limit }
//   or null when the photo cannot be read
export function keepOutOf(roof, img = null) {
  const tile = roof?.tile;
  if (!tile?.bbox || !roof?.polygons?.length) return null;
  if (!img) {
    if (!tile.file || !fs.existsSync(tile.file)) return null;
    try { img = decodeJpegLuma(fs.readFileSync(tile.file)); } catch { return null; }
  }
  const { width: W, height: H, data } = img;
  const { minLat, minLon, maxLat, maxLon } = tile.bbox;
  const mPerLat = 111320, mPerLon = 111320 * Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180);
  const pxX = ((maxLon - minLon) * mPerLon) / W, pxY = ((maxLat - minLat) * mPerLat) / H;
  const pixelM = (pxX + pxY) / 2;
  const toPx = ([la, lo]) => [((lo - minLon) / (maxLon - minLon)) * W, ((maxLat - la) / (maxLat - minLat)) * H];
  const rings = roof.polygons.map((p) => ({ ext: p.exterior.map(toPx), holes: (p.interiors || []).filter((r) => r?.length >= 3).map((r) => r.map(toPx)) }));
  let x0 = W, x1 = 0, y0 = H, y1 = 0;
  for (const r of rings) for (const [x, y] of r.ext) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(W - 1, Math.ceil(x1)); y1 = Math.min(H - 1, Math.ceil(y1));
  if (x1 <= x0 || y1 <= y0) return null;
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
  // Inside the outline: row by row, where the rings cross the middle of the row (even-odd per part).
  const inside = new Uint8Array(bw * bh);
  for (let j = 0; j < bh; j++) {
    const y = y0 + j + 0.5;
    for (const r of rings) {
      const xs = [];
      for (const ring of [r.ext, ...r.holes]) for (let i = 0, k = ring.length - 1; i < ring.length; k = i++) {
        const [ax, ay] = ring[i], [bx, by] = ring[k];
        if (ay > y !== by > y) xs.push(ax + ((y - ay) * (bx - ax)) / (by - ay));
      }
      xs.sort((a, b) => a - b);
      for (let q = 0; q + 1 < xs.length; q += 2) {
        const a = Math.max(0, Math.ceil(xs[q] - 0.5 - x0)), b = Math.min(bw - 1, Math.floor(xs[q + 1] - 0.5 - x0));
        for (let i = a; i <= b; i++) inside[j * bw + i] = 1;
      }
    }
  }
  // At least edgeM inside: the outline's band is not read (a square erosion, rows then columns).
  const e = Math.max(1, Math.round(KEEPOUT_RULES.edgeM / pixelM));
  const erode = (src, horizontal) => {
    const out = new Uint8Array(src.length);
    const n = horizontal ? bw : bh, m = horizontal ? bh : bw;
    for (let a = 0; a < m; a++) {
      let run = 0;
      const idx = (b) => (horizontal ? a * bw + b : b * bw + a);
      const ok = new Uint8Array(n);
      for (let b = 0; b < n; b++) { run = src[idx(b)] ? run + 1 : 0; if (run > 2 * e) ok[b - e] = 1; }
      for (let b = 0; b < n; b++) if (ok[b]) out[idx(b)] = 1;
    }
    return out;
  };
  const core = erode(erode(inside, true), false);
  let roofPx = 0;
  for (const v of core) roofPx += v;
  if (roofPx < 200) return { boxes: [], pixelM: r3(pixelM), seen: 0, leftOut: 0, roofPx };
  // The surface: the middle brightness of each cell of the roof.
  const cell = Math.max(8, Math.round(KEEPOUT_RULES.cellM / pixelM));
  const cw = Math.ceil(bw / cell), ch = Math.ceil(bh / cell);
  const hist = Array.from({ length: cw * ch }, () => new Uint32Array(256));
  const all = new Uint32Array(256);
  for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) if (core[j * bw + i]) {
    const v = data[(y0 + j) * W + x0 + i];
    hist[Math.floor(j / cell) * cw + Math.floor(i / cell)][v]++;
    all[v]++;
  }
  const median = (h) => { const n = h.reduce((s, c) => s + c, 0); let s = 0; for (let v = 0; v < 256; v++) { s += h[v]; if (s * 2 >= n) return v; } return 128; };
  const whole = median(all);
  const filled = hist.map((h) => h.reduce((s, c) => s + c, 0) >= cell * cell * 0.25);
  const ref = hist.map((h, k) => (filled[k] ? median(h) : whole));
  // The surfaces a pixel is compared with: its own square's and every filled neighbouring square's.
  const around = ref.map((own, k) => {
    const ci = k % cw, cj = (k - ci) / cw, refs = [own];
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const i = ci + di, j = cj + dj;
      if ((di || dj) && i >= 0 && j >= 0 && i < cw && j < ch && filled[j * cw + i]) refs.push(ref[j * cw + i]);
    }
    return refs;
  });
  // How much the surface itself varies: the middle of the distances from its own reference.
  const dev = new Uint32Array(256);
  for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) if (core[j * bw + i]) dev[Math.min(255, Math.abs(data[(y0 + j) * W + x0 + i] - ref[Math.floor(j / cell) * cw + Math.floor(i / cell)]))]++;
  const spread = median(dev) * 1.4826;
  const limit = Math.max(KEEPOUT_RULES.minContrast, KEEPOUT_RULES.spreads * spread);
  const odd = new Uint8Array(bw * bh);
  for (let j = 0; j < bh; j++) for (let i = 0; i < bw; i++) {
    if (!core[j * bw + i]) continue;
    const v = data[(y0 + j) * W + x0 + i];
    if (around[Math.floor(j / cell) * cw + Math.floor(i / cell)].every((r) => Math.abs(v - r) > limit)) odd[j * bw + i] = 1;
  }
  // Patches: pixels that touch (8 neighbours).
  const minPx = Math.max(3, Math.ceil(KEEPOUT_RULES.minPatchM2 / (pixelM * pixelM))), maxPx = roofPx * KEEPOUT_RULES.maxPatchShare;
  const seenAt = new Uint8Array(bw * bh), stack = [];
  const boxes = [], patches = [];
  let leftOut = 0;
  for (let s = 0; s < odd.length; s++) {
    if (!odd[s] || seenAt[s]) continue;
    let n = 0, a0 = bw, a1 = 0, b0 = bh, b1 = 0;
    stack.push(s); seenAt[s] = 1;
    while (stack.length) {
      const p = stack.pop(), pi = p % bw, pj = (p - pi) / bw;
      n++;
      if (pi < a0) a0 = pi; if (pi > a1) a1 = pi; if (pj < b0) b0 = pj; if (pj > b1) b1 = pj;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const qi = pi + di, qj = pj + dj;
        if (qi < 0 || qj < 0 || qi >= bw || qj >= bh) continue;
        const q = qj * bw + qi;
        if (odd[q] && !seenAt[q]) { seenAt[q] = 1; stack.push(q); }
      }
    }
    if (n < minPx) continue;
    if (n > maxPx) { leftOut++; continue; }
    patches.push(s);
  }
  // Each patch as tight boxes, one for each square of `pieceM` it reaches, so a long thin line (the
  // valley between two spans of a roof) does not become one large box over free roof.
  const lonOf = (x) => minLon + ((x0 + x) / W) * (maxLon - minLon), latOf = (y) => maxLat - ((y0 + y) / H) * (maxLat - minLat);
  const piece = Math.max(4, Math.round(KEEPOUT_RULES.pieceM / pixelM));
  const label = new Int32Array(bw * bh).fill(-1);
  patches.forEach((s, k) => {
    stack.push(s); label[s] = k;
    const bins = new Map();
    while (stack.length) {
      const p = stack.pop(), pi = p % bw, pj = (p - pi) / bw;
      const key = Math.floor(pj / piece) * 100000 + Math.floor(pi / piece);
      const bx = bins.get(key);
      if (!bx) bins.set(key, [pi, pi, pj, pj]);
      else { if (pi < bx[0]) bx[0] = pi; if (pi > bx[1]) bx[1] = pi; if (pj < bx[2]) bx[2] = pj; if (pj > bx[3]) bx[3] = pj; }
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const qi = pi + di, qj = pj + dj;
        if (qi < 0 || qj < 0 || qi >= bw || qj >= bh) continue;
        const q = qj * bw + qi;
        if (odd[q] && label[q] < 0) { label[q] = k; stack.push(q); }
      }
    }
    for (const [a0, a1, b0, b1] of bins.values()) boxes.push([r6(latOf(b1 + 1)), r6(lonOf(a0)), r6(latOf(b0)), r6(lonOf(a1 + 1))]);
  });
  const seen = patches.length;
  return { boxes, pixelM: r3(pixelM), seen, leftOut, roofPx, surface: whole, limit: Math.round(limit) };
}
const r6 = (v) => Math.round(v * 1e6) / 1e6;
const r3 = (v) => Math.round(v * 1e3) / 1e3;
