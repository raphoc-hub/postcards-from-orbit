// The register's building parts. The Spanish cadastre lists every building as parts, each
// with its number of floors above ground. Two things are read from them:
//   - where the roof of one building changes height (heightSteps): no block of panels may
//     lie across such a line, so the one layout every picture uses keeps clear of them;
//   - what stands on the far side of each stretch of a part's outline (boundaryRuns): the
//     visit's model draws a wall only where there is open air or a lower roof beyond it.
//   - how much of a building's outline is roofed at all (roofedShare): a depot or a works is
//     often one register entry whose outline takes in its yards, and that is not one roof.
// Pure: the register's text in, lines out. No network here.
import { frameAt } from "../../public/orbit/panel-plan.js";

const inRing = (ring, x, y) => {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [ax, ay] = ring[i], [bx, by] = ring[j];
    if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) c = !c;
  }
  return c;
};
// Inside the outline and outside its openings. Works in any pair of coordinates.
export const inPoly = (poly, x, y) => inRing(poly.exterior, x, y) && !(poly.interiors || []).some((r) => inRing(r, x, y));

// Every part in the register's answer, as it is written: [lat, lon] points, floors above ground
// (0 for what does not rise above the ground: a yard, a basement, a pool).
export function registerParts(xml, { max = 4000 } = {}) {
  const out = [];
  const ringOf = (txt) => {
    const pos = String(txt || "").match(/<gml:posList[^>]*>([^<]+)/);
    const v = pos ? pos[1].trim().split(/\s+/).map(Number) : [];
    if (v.length < 6 || v.length % 2 || v.some((n) => !Number.isFinite(n))) return null;
    const r = [];
    for (let i = 0; i < v.length; i += 2) r.push([v[i], v[i + 1]]); // the register writes lat lon
    return r;
  };
  for (const m of String(xml ?? "").matchAll(/<bu-ext2d:BuildingPart\b[^>]*>([\s\S]*?)<\/bu-ext2d:BuildingPart>/g)) {
    const body = m[1];
    const id = ((body.match(/<base:localId>([^<]+)/) || [])[1] || "").replace(/[^0-9A-Za-z_]/g, "").slice(0, 40);
    const fl = body.match(/<bu-ext2d:numberOfFloorsAboveGround>(\d+)/);
    const floors = fl ? Math.min(60, Number(fl[1])) : 1;
    for (const p of body.matchAll(/<gml:PolygonPatch\b[^>]*>([\s\S]*?)<\/gml:PolygonPatch>/g)) {
      const exterior = ringOf((p[1].match(/<gml:exterior>([\s\S]*?)<\/gml:exterior>/) || [])[1]);
      if (!exterior) continue;
      const interiors = [...p[1].matchAll(/<gml:interior>([\s\S]*?)<\/gml:interior>/g)].map((h) => ringOf(h[1])).filter(Boolean);
      out.push({ id, floors, exterior, interiors });
      if (out.length >= max) return out;
    }
  }
  return out;
}

// A point certainly inside a shape (inside its outline, outside its openings): the middle of
// the widest stretch of a line drawn across it.
export function innerPoint(poly) {
  const rings = [poly.exterior, ...(poly.interiors || [])];
  const ys = poly.exterior.map((p) => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys);
  for (const f of [0.5, 0.37, 0.63, 0.21, 0.79]) {
    const y = y0 + (y1 - y0) * f, xs = [];
    for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [ax, ay] = r[i], [bx, by] = r[j];
      if ((ay > y) !== (by > y)) xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
    }
    xs.sort((a, b) => a - b);
    let best = null, width = 0;
    for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > width) (width = xs[i + 1] - xs[i]), (best = [(xs[i] + xs[i + 1]) / 2, y]);
    if (best) return best;
  }
  return null;
}

// Which of these footprints a part stands on (-1: none of them).
export function footprintOf(part, footprints) {
  const q = innerPoint(part);
  return q ? footprints.findIndex((f) => inPoly(f, q[0], q[1])) : -1;
}

// What lies on the far side of each stretch of each part's outline.
//   parts: [{ rings: [[[x, z], ...], ...], level }] in metres (first ring: the outline; the others: openings)
//   returns, part by part, [{ ring, a, b, s, other }]: the stretch from a to b (s: metres along
//   the ring at a) and the highest level standing on its far side, or null where no part stands.
export function boundaryRuns(parts, { stepM = 1.5, off = 0.3 } = {}) {
  const boxes = parts.map((p) => {
    const xs = p.rings[0].map((q) => q[0]), zs = p.rings[0].map((q) => q[1]);
    return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
  });
  const has = (i, x, z) => x >= boxes[i][0] && x <= boxes[i][2] && z >= boxes[i][1] && z <= boxes[i][3] && inRing(parts[i].rings[0], x, z) && !parts[i].rings.slice(1).some((r) => inRing(r, x, z));
  return parts.map((p, pi) => {
    const runs = [];
    p.rings.forEach((ring, ri) => {
      let s = 0;
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i], b = ring[(i + 1) % ring.length];
        const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
        if (l < 1e-6) continue;
        const nx = dz / l, nz = -dx / l, n = Math.max(1, Math.ceil(l / stepM));
        const at = (t) => [a[0] + dx * t, a[1] + dz * t];
        let open = null;
        for (let k = 0; k <= n; k++) {
          let other = null;
          if (k < n) {
            const [x, z] = at((k + 0.5) / n);
            // The far side is the one that is not this part itself.
            const far = has(pi, x + nx * off, z + nz * off) && !has(pi, x - nx * off, z - nz * off) ? -1 : 1;
            const fx = x + far * nx * off, fz = z + far * nz * off;
            for (let j = 0; j < parts.length; j++) if (j !== pi && has(j, fx, fz)) other = other === null ? parts[j].level : Math.max(other, parts[j].level);
          }
          if (open && (k === n || other !== open.other)) {
            runs.push({ ring: ri, a: at(open.k / n), b: at(k / n), s: s + (l * open.k) / n, other: open.other });
            open = null;
          }
          if (k < n && !open) open = { k, other };
        }
        s += l;
      }
    });
    return runs;
  });
}

// How much of one building's outline the register says is roofed: the share of the outline lying
// under one of the building's own parts that rise above the ground. Counted on a grid of points
// (about 12,000 of them), so parts written twice or lying on one another change nothing.
//   roof: { ref, polygons } as the register gives them; xml: the register's parts around it.
//   returns { share, parts, raised, areaM2, openM2 }, or null when the register lists no part
//   of this building (then nothing is known).
export function roofedShare(roof, xml, { points = 12000 } = {}) {
  const polys = (roof?.polygons || []).filter((p) => p?.exterior?.length >= 3);
  if (!polys.length || !roof?.ref) return null;
  const own = registerParts(xml).filter((p) => p.id.startsWith(`${roof.ref}_`));
  if (!own.length) return null;
  const [lat0, lon0] = polys[0].exterior[0];
  const frame = frameAt(lat0, lon0);
  const m = (ring) => ring.map(([la, lo]) => frame.toM(la, lo));
  const boxed = (p) => {
    const q = { exterior: m(p.exterior), interiors: (p.interiors || []).map(m) };
    const xs = q.exterior.map((v) => v[0]), ys = q.exterior.map((v) => v[1]);
    return { ...q, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
  };
  const has = (q, x, y) => x >= q.box[0] && x <= q.box[2] && y >= q.box[1] && y <= q.box[3] && inPoly(q, x, y);
  const outline = polys.map(boxed), raised = own.filter((p) => p.floors >= 1).map(boxed);
  const x0 = Math.min(...outline.map((q) => q.box[0])), y0 = Math.min(...outline.map((q) => q.box[1]));
  const x1 = Math.max(...outline.map((q) => q.box[2])), y1 = Math.max(...outline.map((q) => q.box[3]));
  const step = Math.max(0.5, Math.sqrt(((x1 - x0) * (y1 - y0)) / points));
  let inside = 0, roofed = 0;
  for (let y = y0 + step / 2; y < y1; y += step) for (let x = x0 + step / 2; x < x1; x += step) {
    if (!outline.some((q) => has(q, x, y))) continue;
    inside += 1;
    if (raised.some((q) => has(q, x, y))) roofed += 1;
  }
  if (!inside) return null;
  return { share: roofed / inside, parts: own.length, raised: raised.length, areaM2: inside * step * step, openM2: (inside - roofed) * step * step };
}

// The lines on one roof where the register records a change in the number of floors.
//   roof: { ref, polygons } as the register gives them; xml: the register's parts around it.
//   returns [[lat1, lon1, lat2, lon2], ...], each to about a centimetre.
export const MAX_STEPS = 600;
export function heightSteps(roof, xml) {
  const polys = (roof?.polygons || []).filter((p) => p?.exterior?.length >= 3);
  if (!polys.length || !roof?.ref) return [];
  // This building's own parts that rise above the ground and stand on its outline.
  const own = registerParts(xml).filter((p) => p.id.startsWith(`${roof.ref}_`) && p.floors >= 1 && footprintOf(p, polys) >= 0);
  if (own.length < 2) return [];
  const [lat0, lon0] = polys[0].exterior[0];
  const frame = frameAt(lat0, lon0);
  const m = (ring) => ring.map(([la, lo]) => frame.toM(la, lo));
  const parts = own.map((p) => ({ rings: [m(p.exterior), ...p.interiors.map(m)], level: p.floors }));
  const out = [];
  boundaryRuns(parts).forEach((runs, i) => {
    for (const r of runs) {
      // Each line is taken once, from its higher side.
      if (r.other === null || r.other >= parts[i].level || Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]) < 0.2) continue;
      const A = frame.toLatLon(r.a), B = frame.toLatLon(r.b);
      if (out.length < MAX_STEPS) out.push([A[0], A[1], B[0], B[1]].map((v) => Math.round(v * 1e7) / 1e7));
    }
  });
  return out;
}
