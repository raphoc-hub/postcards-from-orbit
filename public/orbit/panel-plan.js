// ONE layout for the panels of a roof. Every picture of a roof draws these same blocks:
// the printed postcard and the owner's page (src/orbit/card.js), the gallery, the desk and
// the projector (lib.js, screen.js), and the visit (src/orbit/visit-build.js). The server
// imports this very file, so the pictures cannot drift apart. Pure functions, no imports.
//
// The rule, in plain words:
//   - blocks of panels in straight rows along the roof's longest wall; a building in several
//     parts gets its rows part by part, each part's rows centred on it, and a part that
//     stands at an angle to the rest gets rows along its own longest wall;
//   - a block is drawn only if it sits WHOLE on the roof, at least `inset` metres (1 m)
//     clear of every edge of the outline, courtyards and the joints between parts included;
//   - together the blocks cover the share of the roof the estimate assumes, never more;
//     when whole blocks cannot reach that share, `drawnShare` says what was reached;
//   - once the roof's photo has been read (src/orbit/keepout.js), a block also keeps 0.5 m clear
//     of everything the photo shows standing on the roof: skylights, plant, vents, panels already
//     there, the valleys between the spans of the roof. The rows may then also run across the
//     longest wall, when that fits more whole blocks between those things (a roof built in spans
//     takes its rows along the spans);
//   - it is a sketch sized to the estimate, not a design: what the photo does not show (a thing
//     smaller than about 0.7 m, or as bright as the roof) is not avoided.
//
// Coordinates are local metres: x to the east, z to the south (the way a picture is drawn).

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const r2 = (v) => Math.round(v * 100) / 100;
const area2 = (r) => r.reduce((s, p, i) => s + p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1], 0);
const inRing = (ring, x, z) => {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = ring[i], b = ring[j];
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
};
// Does the segment (ax, ay)-(bx, by) touch the box [x0, x1] x [y0, y1]? (Liang-Barsky.)
function segHitsBox(ax, ay, bx, by, x0, y0, x1, y1) {
  let t0 = 0, t1 = 1;
  const dx = bx - ax, dy = by - ay;
  for (const [p, q] of [[-dx, ax - x0], [dx, x1 - ax], [-dy, ay - y0], [dy, y1 - ay]]) {
    if (p === 0) {
      if (q < 0) return false;
    } else {
      const t = q / p;
      if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
      else { if (t < t0) return false; if (t < t1) t1 = t; }
    }
  }
  return true;
}

// Block sizes, largest first. The first is a block of about twelve panels; the smaller ones
// are for roofs made of narrow parts, where a large block finds no room.
export const BLOCK_SIZES = [{ cw: 7.5, ch: 4.4 }, { cw: 3.75, ch: 2.2 }, { cw: 2.5, ch: 1.5 }];
export const INSET_M = 1;
// How far a block keeps from a thing the roof's photo shows (a skylight, plant, a valley).
export const THING_CLEAR_M = 0.5;

// The blocks for one size of block.
//   polygons: [{ exterior: [[x, z], ...], interiors: [[[x, z], ...], ...] }] in local metres.
//   returns { angle, pw, ph, blocks: [[x, z] centre, ...], roofM2, panelM2, usable, drawnShare }
//   A block on a part that stands at an angle to the building is [x, z, its own angle].
//   steps: [[x1, z1, x2, z2], ...], the lines where the roof changes height. A block stays as
//   clear of them as of an edge: no block of panels lies across a step.
//   keepOut: [[x0, z0, x1, z1], ...], boxes (local metres, x0 < x1, z0 < z1) the photo shows on the
//   roof. A block keeps as clear of them as of an edge.
//   turn: true lays the rows across the longest wall instead of along it.
//   packRows: each row packed on its own (once the photo has been read), not one grid for the part.
export function panelPlan(polygons, usable, { cw = 7.5, ch = 4.4, inset = INSET_M, thingClear = THING_CLEAR_M, starts = [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875], steps = [], keepOut = [], turn = false, packRows = false } = {}) {
  const polys = (polygons || []).filter((p) => p?.exterior?.length >= 3);
  const roofM2 = polys.reduce((s, p) => s + Math.abs(area2(p.exterior)) / 2 - (p.interiors || []).reduce((h, r) => h + Math.abs(area2(r)) / 2, 0), 0);
  const u = clamp(Number(usable) || 0, 0, 0.9);
  const none = { angle: 0, pw: 0, ph: 0, blocks: [], roofM2: Math.round(roofM2), panelM2: 0, usable: u, drawnShare: 0 };
  if (!polys.length || roofM2 < 60 || u <= 0) return none;
  // Rows follow the longest wall of the building.
  const wallAngle = (rings) => {
    let best = 0, angle = 0;
    for (const ring of rings) for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      const l = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (l > best) (best = l), (angle = Math.atan2(b[1] - a[1], b[0] - a[0]));
    }
    if (angle > Math.PI / 2) angle -= Math.PI;
    if (angle <= -Math.PI / 2) angle += Math.PI;
    return angle;
  };
  const turned = (a) => { let t = a + Math.PI / 2; if (t > Math.PI / 2) t -= Math.PI; return t; };
  const angle = turn ? turned(wallAngle(polys.map((p) => p.exterior))) : wallAngle(polys.map((p) => p.exterior));
  const pw = cw * 0.94, full = ch * 0.97;
  // The whole outline in the frame of some rows, where every block is an upright rectangle.
  const frames = new Map();
  const frameOf = (ang) => {
    if (frames.has(ang)) return frames.get(ang);
    const cos = Math.cos(ang), sin = Math.sin(ang);
    const fwd = ([x, z]) => [x * cos + z * sin, -x * sin + z * cos];
    const back = ([a, b]) => [a * cos - b * sin, a * sin + b * cos];
    const F = polys.map((p) => ({ exterior: p.exterior.map(fwd), interiors: (p.interiors || []).filter((r) => r?.length >= 3).map((r) => r.map(fwd)) }));
    // Each edge carries the clearance a block keeps from it (its ninth value).
    const edges = [];
    for (const p of F) for (const ring of [p.exterior, ...p.interiors]) for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length];
      edges.push([a[0], a[1], b[0], b[1], Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1]), inset]);
    }
    const line = (p, q, clear) => {
      const a = fwd(p), b = fwd(q);
      edges.push([a[0], a[1], b[0], b[1], Math.min(a[0], b[0]), Math.max(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[1], b[1]), clear]);
    };
    for (const st of steps || []) {
      if (!Array.isArray(st) || st.length < 4 || !st.slice(0, 4).every(Number.isFinite)) continue;
      line([st[0], st[1]], [st[2], st[3]], inset);
    }
    // A thing on the roof is its four sides: a block that comes within `thingClear` of any side,
    // or that holds the thing whole, touches it (a side lying inside a block touches the block).
    // The blocks' middles are written to the centimetre, so a thing is kept a centimetre further.
    const tc = thingClear + 0.01;
    for (const k of keepOut || []) {
      if (!Array.isArray(k) || k.length < 4 || !k.slice(0, 4).every(Number.isFinite)) continue;
      const [x0, z0, x1, z1] = k;
      line([x0, z0], [x1, z0], tc); line([x1, z0], [x1, z1], tc); line([x1, z1], [x0, z1], tc); line([x0, z1], [x0, z0], tc);
    }
    const fr = { F, edges, back };
    frames.set(ang, fr);
    return fr;
  };
  let blocks = [];
  // Part by part: each part of the building gets its own rows.
  polys.forEach((poly, pi) => {
    // A part square to the building (within 8 degrees) keeps the building's direction, so
    // one hall drawn as several parts reads as one field; a part at an angle follows its own wall.
    let ang = polys.length > 1 ? (turn ? turned(wallAngle([poly.exterior])) : wallAngle([poly.exterior])) : angle;
    const off = Math.abs((((ang - angle) % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2));
    if (Math.min(off, Math.PI / 2 - off) < 0.14) ang = angle;
    const { F, edges, back } = frameOf(ang);
    const part = F[pi];
    const inPart = (a, b) => inRing(part.exterior, a, b) && !part.interiors.some((r) => inRing(r, a, b));
    const u0 = Math.min(...part.exterior.map((p) => p[0])), u1 = Math.max(...part.exterior.map((p) => p[0])), v0 = Math.min(...part.exterior.map((p) => p[1])), v1 = Math.max(...part.exterior.map((p) => p[1]));
    // The grid may start anywhere: try several starting points; keep the one that fits most
    // blocks and, among those, the one whose blocks sit most evenly in the part (centred).
    let best = [], bestOff = Infinity;
    // Once the photo has been read, each row is packed on its own, the way an installer slides a
    // row along to pass between skylights: from one end, every block goes as far towards that end
    // as it can without touching anything, the next one a block's length further.
    if (packRows) for (const dv of starts) {
      const got = [];
      let b0 = Infinity, b1 = -Infinity, a0 = Infinity, a1 = -Infinity;
      for (let b = v0 + dv * ch + ch / 2; b + full / 2 <= v1; b += ch) {
        // Where along the row a block's middle may not be: near any edge, step or thing that
        // crosses the row. Each is kept at its own clearance c: the block grown by c on every side,
        // in the rows' own frame, holds every point nearer than c, so the clearance holds whatever
        // the angle between the rows and the thing.
        const bad = [];
        for (const e of edges) {
          const c = e[8], y0 = b - full / 2 - c, y1 = b + full / 2 + c;
          if (e[7] < y0 || e[6] > y1) continue;
          let xa = e[0], xb = e[2];
          if (e[1] !== e[3]) {
            const t0 = (y0 - e[1]) / (e[3] - e[1]), t1 = (y1 - e[1]) / (e[3] - e[1]);
            const ta = Math.max(0, Math.min(t0, t1)), tb = Math.min(1, Math.max(t0, t1));
            if (ta > tb) continue;
            xa = e[0] + (e[2] - e[0]) * ta; xb = e[0] + (e[2] - e[0]) * tb;
          }
          bad.push([Math.min(xa, xb) - c - pw / 2, Math.max(xa, xb) + c + pw / 2]);
        }
        bad.sort((p, q) => p[0] - q[0]);
        const merged = [];
        for (const iv of bad) { const last = merged[merged.length - 1]; if (last && iv[0] <= last[1]) last[1] = Math.max(last[1], iv[1]); else merged.push(iv.slice()); }
        let a = u0, k = 0;
        while (a + pw / 2 <= u1) {
          while (k < merged.length && merged[k][1] < a) k++;
          if (k < merged.length && merged[k][0] <= a) { a = merged[k][1] + 0.01; continue; }
          if (!inPart(a, b)) { a += 0.25; continue; }
          got.push([a, b]);
          if (a < a0) a0 = a; if (a > a1) a1 = a; if (b < b0) b0 = b; if (b > b1) b1 = b;
          a += cw;
        }
      }
      if (!got.length || got.length < best.length) continue;
      const offCentre = Math.abs((b0 + b1) / 2 - (v0 + v1) / 2) / ch;
      if (got.length > best.length || offCentre < bestOff - 1e-9) (best = got), (bestOff = offCentre);
    }
    else for (const du of starts) for (const dv of starts) {
      const got = [];
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (let b = v0 + dv * ch + ch / 2; b + full / 2 <= v1; b += ch) {
        // Only the edges that pass near this row can touch one of its blocks.
        const y0 = b - full / 2 - inset, y1 = b + full / 2 + inset;
        const near = edges.filter((e) => e[7] >= y0 && e[6] <= y1);
        for (let a = u0 + du * cw + cw / 2; a + pw / 2 <= u1; a += cw) {
          // Whole on the roof: no edge of the outline and no step in its height comes within `inset` of the block (a thing on the roof, within its own clearance), and its middle is on this part.
          if (near.some((e) => { const c = e[8], x0 = a - pw / 2 - c, x1 = a + pw / 2 + c; return e[5] >= x0 && e[4] <= x1 && segHitsBox(e[0], e[1], e[2], e[3], x0, b - full / 2 - c, x1, b + full / 2 + c); })) continue;
          if (!inPart(a, b)) continue;
          got.push([a, b]);
          if (a < a0) a0 = a; if (a > a1) a1 = a; if (b < b0) b0 = b; if (b > b1) b1 = b;
        }
      }
      if (!got.length || got.length < best.length) continue;
      const offCentre = Math.abs((a0 + a1) / 2 - (u0 + u1) / 2) / cw + Math.abs((b0 + b1) / 2 - (v0 + v1) / 2) / ch;
      if (got.length > best.length || offCentre < bestOff - 1e-9) (best = got), (bestOff = offCentre);
    }
    for (const c of best) blocks.push(ang === angle ? back(c) : [...back(c), Math.round(ang * 1e4) / 1e4]);
  });
  if (!blocks.length) return none;
  // Never draw more than the estimate assumes: when the share is small, very thin blocks
  // would be needed, so fewer blocks are kept instead (evenly, across the whole roof).
  const thin = Math.min(1.2, full * 0.55);
  const want = Math.max(1, Math.floor((u * roofM2) / (pw * thin)));
  if (want < blocks.length) blocks = Array.from({ length: want }, (_, i) => blocks[Math.floor(((i + 0.5) * blocks.length) / want)]);
  // The share drawn is the share asked for, or, when whole blocks cannot reach it, what fits,
  // cut down to a whole percent. The depth of the blocks then follows, so the blue area is
  // exactly that share of the roof: the picture never shows more than the estimate counts.
  const maxShare = (blocks.length * pw * full) / roofM2;
  const share = u <= maxShare ? u : Math.floor(maxShare * 100 + 1e-9) / 100;
  if (share < 0.01) return none;
  const ph = (share * roofM2) / (blocks.length * pw);
  const r4 = (v) => Math.round(v * 1e4) / 1e4;
  return { angle: r4(angle), pw: r4(pw), ph: r4(ph), blocks: blocks.map(([x, z, own]) => (own === undefined ? [r2(x), r2(z)] : [r2(x), r2(z), own])), roofM2: Math.round(roofM2), panelM2: Math.round(share * roofM2), usable: u, drawnShare: share };
}

// The layout every picture uses. Large blocks first. A smaller block is used only when it
// brings the drawing clearly closer to the share asked for (roofs made of narrow parts), and
// only on roofs small enough for that to stay readable and quick.
const SMALLER_UP_TO_M2 = [Infinity, 15000, 3000];
// Once the photo has been read, the middle size may be used on a roof of any size: between
// skylights a block of 3.75 m often fits where one of 7.5 m does not.
const SMALLER_UP_TO_M2_READ = [Infinity, Infinity, 3000];
// Once the photo has been read (keepOut given, even empty), the rows are also tried across the
// longest wall, and the way that fits more is kept (along the wall when both fit the same).
export function roofPlan(polygons, usable, { inset = INSET_M, sizes = BLOCK_SIZES, steps = [], keepOut = null } = {}) {
  let best = null;
  const read = Array.isArray(keepOut), turns = read ? [false, true] : [false];
  for (const [i, s] of sizes.entries()) {
    if (best && best.roofM2 > ((read ? SMALLER_UP_TO_M2_READ : SMALLER_UP_TO_M2)[i] ?? 0)) break;
    let p = null;
    for (const turn of turns) {
      const q = panelPlan(polygons, usable, { ...s, inset, steps, keepOut: keepOut || [], turn, packRows: read, ...(i ? { starts: [0, 0.25, 0.5, 0.75] } : {}) });
      if (!p || q.drawnShare > p.drawnShare + 1e-9 || (q.drawnShare >= p.drawnShare - 1e-9 && q.blocks.length > p.blocks.length)) p = q;
    }
    if (!best || p.drawnShare >= best.drawnShare + 0.02) best = p;
    if (best.blocks.length && best.drawnShare >= best.usable - 1e-9) break;
  }
  return best;
}

// The four corners of every block, in the same local metres as the outline.
export function blockCorners(plan) {
  if (!plan?.blocks?.length) return [];
  const hw = plan.pw / 2, hh = plan.ph / 2;
  return plan.blocks.map(([cx, cz, own]) => {
    const ang = own ?? plan.angle, cos = Math.cos(ang), sin = Math.sin(ang);
    const at = (a, b) => [cx + a * cos - b * sin, cz + a * sin + b * cos];
    return [at(-hw, -hh), at(hw, -hh), at(hw, hh), at(-hw, hh)];
  });
}

// ---------- from the register's coordinates ----------
const M_PER_DEG_LAT = 111320;
// A local frame in metres around a point: x east, z south.
export function frameAt(lat0, lon0) {
  const mlon = M_PER_DEG_LAT * Math.cos((lat0 * Math.PI) / 180);
  return { lat0, lon0, toM: (lat, lon) => [(lon - lon0) * mlon, -(lat - lat0) * M_PER_DEG_LAT], toLatLon: ([x, z]) => [lat0 - z / M_PER_DEG_LAT, lon0 + x / mlon] };
}
// The layout of a roof given as the register gives it.
//   parts: [{ exterior: [[lat, lon], ...], interiors: [...] }]   (lonFirst: the points are [lon, lat])
//   steps: [[lat1, lon1, lat2, lon2], ...], the lines where the register records a change in the
//   number of floors (always latitude first, whatever lonFirst says).
//   keepOut: [[lat1, lon1, lat2, lon2], ...], boxes around what the roof's photo shows standing on
//   it (roof.keepOut, src/orbit/keepout.js; always latitude first). null: the photo was not read.
//   returns the plan plus { frame } so a picture can place the blocks: see geoBlocks.
export function planForRoof(parts, usable, { lonFirst = false, steps = [], keepOut = null } = {}) {
  const pt = (p) => (lonFirst ? [Number(p[1]), Number(p[0])] : [Number(p[0]), Number(p[1])]);
  const polys = (parts || []).filter((p) => p?.exterior?.length >= 3);
  if (!polys.length) return null;
  const first = polys.flatMap((p) => p.exterior.map(pt));
  const lat0 = first.reduce((s, p) => s + p[0], 0) / first.length, lon0 = first.reduce((s, p) => s + p[1], 0) / first.length;
  const frame = frameAt(lat0, lon0);
  const local = polys.map((p) => ({ exterior: p.exterior.map((q) => frame.toM(...pt(q))), interiors: (p.interiors || []).filter((r) => r?.length >= 3).map((r) => r.map((q) => frame.toM(...pt(q)))) }));
  const lines = (Array.isArray(steps) ? steps : []).filter((s) => Array.isArray(s) && s.length >= 4 && s.slice(0, 4).every((v) => Number.isFinite(Number(v)))).map((s) => [...frame.toM(Number(s[0]), Number(s[1])), ...frame.toM(Number(s[2]), Number(s[3]))]);
  // A block keeps INSET_M (1 m) clear of an edge or a step, and THING_CLEAR_M (0.5 m) clear of
  // each box around a thing the photo shows (panelPlan keeps each at its own clearance).
  const boxes = Array.isArray(keepOut)
    ? keepOut.filter((k) => Array.isArray(k) && k.length >= 4 && k.slice(0, 4).every((v) => Number.isFinite(Number(v)))).map((k) => {
        const a = frame.toM(Number(k[0]), Number(k[1])), b = frame.toM(Number(k[2]), Number(k[3]));
        return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
      })
    : null;
  return { ...roofPlan(local, usable, { steps: lines, keepOut: boxes }), steps: lines.length, keepOut: boxes ? boxes.length : null, frame };
}
// Every block of a roof's plan as four [lat, lon] corners.
export const geoBlocks = (plan) => (plan?.frame ? blockCorners(plan).map((c) => c.map(plan.frame.toLatLon)) : []);
// What a page says about how much of the roof the sketch covers.
export function planSentence(plan) {
  if (!plan?.blocks?.length) return "No whole block of panels fits on this outline, so no panels are drawn.";
  const share = Math.round(plan.drawnShare * 100), wanted = Math.round(plan.usable * 100);
  return share >= wanted - 1 ? `The blocks drawn cover about ${wanted}% of the roof, the share the estimate assumes.` : `The blocks drawn cover about ${share}% of the roof; the estimate assumes ${wanted}%, and that is all that fits in whole blocks.`;
}
