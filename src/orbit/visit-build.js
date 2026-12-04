// The visit of one roof, built with no hand work and no image model.
//   Real:           the aerial photos (ICGC in Catalonia, the national PNOA service elsewhere in Spain)
//                   and the building outlines (Spanish cadastre, building parts).
//   Estimated:      building heights, from the register's floor counts.
//   Drawn by rule:  walls, light and shadows (worked out here once, for one fixed sun), the sky, and
//                   the panels: blocks laid along the roof's longest edge and sized to the estimate.
//   Trees:          the ones that stand today are real, found in the infrared photo of the same
//                   flight (src/orbit/trees.js); their height is estimated from the crown's width.
//                   New ones are the roof's stored plan, placed by rule, and grow with the plan.
// The page (public/orbit/visit.js, twin.js) reads what this writes: twin.json, visit.json, three
// photos and one picture of the shadows. It writes only inside its own folder, OFILES.sites/<id>/.
// No libraries; text from the register is treated as data and never reaches a model here.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { OFILES } from "./paths.js";
import { metresPerDegree } from "./geo.js";
import { cleanText } from "./guards.js";
import { fetchBuildingParts, fetchBuildings, fetchTile, SOURCES } from "./sources.js";
import { registerParts, footprintOf, boundaryRuns } from "./parts.js";
import { photoServiceOf } from "./places.js";
import { surveyTrees } from "./tree-survey.js"; // (that file imports this one back: both only call each other inside functions)
import { panelPlan, roofPlan, planForRoof } from "../../public/orbit/panel-plan.js";

// A visit's id is its folder name and part of its address: letters, digits, _ and - only.
export const validVisitId = (id) => typeof id === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]{5,39}$/.test(id);
// The only file names a visit folder may serve.
export const VISIT_FILES = new Set(["visit.json", "twin.json", "twin-today.jpg", "twin-context.jpg", "twin-detail-today.jpg", "twin-light.png"]);

export const SUN = { az: (255 * Math.PI) / 180, el: (27 * Math.PI) / 180 }; // a late-afternoon sun in the west-south-west
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const r2 = (v) => Math.round(v * 100) / 100;

// ---------- windows ----------
// Three square windows around the roof: the model (560 m), the land around it (2.4 km) and the
// close-up the plan covers. Local coordinates are metres east (x) and south (z) of the middle.
export function windowsFor(lat, lon, { half = 280, ctx = 1200, plan = 85 } = {}) {
  const m = metresPerDegree(lat);
  const box = (h) => ({ minLat: lat - h / m.lat, maxLat: lat + h / m.lat, minLon: lon - h / m.lon, maxLon: lon + h / m.lon });
  return { lat0: lat, lon0: lon, mlat: m.lat, mlon: m.lon, half, ctx, plan, core: box(half), context: box(ctx), detail: box(plan) };
}
const localOf = (win) => (lat, lon) => [(lon - win.lon0) * win.mlon, -(lat - win.lat0) * win.mlat];

// ---------- outlines ----------
const area2 = (r) => r.reduce((s, p, i) => s + p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1], 0);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
// Round to the centimetre, then drop repeated corners, so no wall is left with no length.
function clean(ring) {
  const o = [];
  for (const [x, z] of ring) {
    const p = [r2(x), r2(z)];
    if (!o.length || dist(o[o.length - 1], p) > 0.05) o.push(p);
  }
  while (o.length > 1 && dist(o[0], o[o.length - 1]) <= 0.05) o.pop();
  return o;
}
function inTri(p, a, b, c) {
  const d1 = cross(a, b, p), d2 = cross(b, c, p), d3 = cross(c, a, p);
  return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
}
// Triangles (flat list of corner indices) of a simple outline given counter-clockwise in (x, z).
export function earclip(r) {
  const idx = r.map((_, i) => i), tris = [];
  let guard = 0;
  while (idx.length > 3 && guard++ < 10000) {
    const n = idx.length;
    let done = false;
    for (let k = 0; k < n; k++) {
      const i = idx[(k - 1 + n) % n], j = idx[k], l = idx[(k + 1) % n];
      const a = r[i], b = r[j], c = r[l];
      if (cross(a, b, c) <= 1e-9) continue;
      if (idx.some((m) => m !== i && m !== j && m !== l && dist(r[m], a) > 1e-6 && dist(r[m], b) > 1e-6 && dist(r[m], c) > 1e-6 && inTri(r[m], a, b, c))) continue;
      tris.push(i, j, l);
      idx.splice(k, 1);
      done = true;
      break;
    }
    if (!done) {
      // a sliver or a repeated point: drop the flattest corner and go on
      let flat = 0, best = Infinity;
      for (let k = 0; k < n; k++) {
        const v = Math.abs(cross(r[idx[(k - 1 + n) % n]], r[idx[k]], r[idx[(k + 1) % n]]));
        if (v < best) (best = v), (flat = k);
      }
      idx.splice(flat, 1);
    }
  }
  if (idx.length === 3) tris.push(...idx);
  return tris;
}
// Heights are not in the register. One-floor halls are tall; other floors are about 3.4 m each.
export const heightOf = (floors, area) => (floors <= 1 ? (area > 800 ? 8.5 : 4.5) : Math.round((3.4 * floors + 1) * 10) / 10);

// The register's building parts -> what the model is made of. Ids are kept to plain characters.
//   footprints: outlines of buildings as the register's building layer draws them ([lat, lon]).
//   complete: they are all the buildings of the window; otherwise only the visited roof's own
//   outline is known (ownRef), and only its own parts can be checked against it.
// The register lists yards and open ground as parts too, some with no floor above the ground
// and some with one. Only what stands on a building's outline is drawn as a building.
export function parseParts(xml, win, { max = 1500, footprints = [], complete = false, ownRef = "" } = {}) {
  const local = localOf(win), parts = [];
  for (const part of registerParts(xml)) {
    if (part.floors < 1) continue; // nothing above the ground: a yard, a basement, a pool
    const fp = footprints.length ? footprintOf(part, footprints) : -1;
    if (fp < 0 && (complete || (ownRef && part.id.startsWith(`${ownRef}_`)))) continue;
    let ring = clean(part.exterior.map(([la, lo]) => local(la, lo)));
    if (ring.length < 3) continue;
    if (area2(ring) < 0) ring.reverse(); // counter-clockwise in (x, z)
    const area = Math.abs(area2(ring)) / 2;
    if (area < 12) continue; // sheds and slivers add nothing from the air
    if (ring.some(([x, z]) => Math.abs(x) > win.half * 3 || Math.abs(z) > win.half * 3)) continue; // far outside the window
    parts.push({ id: part.id, floors: part.floors, fp, area: Math.round(area), ring, tris: earclip(ring) });
    if (parts.length >= max) break;
  }
  // Heights. One floor says little (a hall or a hut), so the floor area decides: taken over the
  // whole building a part stands on, not part by part, which would invent steps in one roof.
  const group = (p) => (p.fp >= 0 ? `f${p.fp}` : `p${p.id}`), oneFloor = new Map();
  for (const p of parts) if (p.floors <= 1) oneFloor.set(group(p), (oneFloor.get(group(p)) || 0) + p.area);
  for (const p of parts) p.h = heightOf(p.floors, p.floors <= 1 ? oneFloor.get(group(p)) : p.area);
  // A wall only where there is open air or a lower roof beyond it: two parts of one level
  // meet without a wall, and read as one roof.
  const runs = boundaryRuns(parts.map((p) => ({ rings: [p.ring], level: p.h })));
  parts.forEach((p, i) => {
    p.walls = runs[i].filter((r) => r.other === null || r.other < p.h - 0.05).map((r) => [...r.a, ...r.b, r.s].map(r2));
    delete p.fp;
  });
  return parts;
}

// ---------- the plan: panel blocks drawn by rule ----------
// The layout itself lives in public/orbit/panel-plan.js: the postcard, the owner's page, the
// gallery and the projector draw the very same blocks, so a visit never shows another plan.
export { panelPlan, roofPlan };

// ---------- light: shadows and shading, worked out once ----------
function fillRing(grid, size, ring, value) {
  let y0 = Infinity, y1 = -Infinity;
  for (const p of ring) (y0 = Math.min(y0, p[1])), (y1 = Math.max(y1, p[1]));
  for (let y = Math.max(0, Math.ceil(y0 - 0.5)); y <= Math.min(size - 1, Math.floor(y1 - 0.5)); y++) {
    const yc = y + 0.5, xs = [];
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i], b = ring[j];
      if (a[1] > yc !== b[1] > yc) xs.push(a[0] + ((yc - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
    }
    xs.sort((p, q) => p - q);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      for (let x = Math.max(0, Math.ceil(xs[k] - 0.5)); x <= Math.min(size - 1, Math.floor(xs[k + 1] - 0.5)); x++) grid[y * size + x] = value;
    }
  }
}
function blur(src, size, sigma) {
  const rad = Math.max(1, Math.ceil(sigma * 2.5)), k = [];
  let sum = 0;
  for (let i = -rad; i <= rad; i++) (k.push(Math.exp(-(i * i) / (2 * sigma * sigma))), (sum += k[k.length - 1]));
  const tmp = new Float32Array(size * size), out = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let s = 0;
    for (let i = -rad; i <= rad; i++) s += src[y * size + clamp(x + i, 0, size - 1)] * k[i + rad];
    tmp[y * size + x] = s / sum;
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let s = 0;
    for (let i = -rad; i <= rad; i++) s += tmp[clamp(y + i, 0, size - 1) * size + x] * k[i + rad];
    out[y * size + x] = s / sum;
  }
  return out;
}
// One picture for the whole model. Red: the height below which a point is in shadow (0.2 m steps),
// found by walking toward the sun and keeping the tallest thing that still stands above the falling
// ray. Green: how close a patch of ground is to a wall. Blue: the shadows of the trees a plan adds.
//   trees: [x, z, y0, radius, height, 1 if the plan adds it], as in twin.json. The trees that
//   stand today cast shadows with the buildings; the new ones only in the blue channel, so their
//   shade arrives with the plan.
export function lightMap(parts, half, { size = 1024, sun = SUN, trees = [] } = {}) {
  const mpp = (2 * half) / size, px = ([x, z]) => [(x + half) / mpp, (z + half) / mpp];
  const H = new Float32Array(size * size);
  let top = 0;
  for (const p of [...parts].sort((a, b) => a.h - b.h)) (fillRing(H, size, p.ring.map(px), p.h), (top = Math.max(top, p.h)));
  // A grid of heights with the crowns of some trees standing on it (a crown is a dome).
  const withCrowns = (base, wantNew) => {
    const C = Float32Array.from(base);
    let high = 0;
    for (const [x, z, y0, rad, th, isNew] of trees) {
      if (!!isNew !== wantNew || y0 > 0 || !(rad > 0)) continue;
      const [cx, cy] = px([x, z]), k = Math.ceil(rad / mpp) + 1;
      for (let y = Math.max(0, Math.floor(cy) - k); y <= Math.min(size - 1, Math.floor(cy) + k); y++) for (let xx = Math.max(0, Math.floor(cx) - k); xx <= Math.min(size - 1, Math.floor(cx) + k); xx++) {
        const d = Math.hypot(xx + 0.5 - cx, y + 0.5 - cy) * mpp;
        if (d >= rad) continue;
        const v = th - (d / rad) ** 2 * rad * 0.6;
        if (v > C[y * size + xx]) (C[y * size + xx] = v), (high = Math.max(high, v));
      }
    }
    return { C, high };
  };
  const dc = Math.sin(sun.az) / mpp, dr = -Math.cos(sun.az) / mpp, tan = Math.tan(sun.el), stepM = mpp * 0.8;
  const shadowOf = (C, highest) => {
    const S = new Float32Array(size * size);
    for (let i = 1; i * stepM * tan < highest; i++) {
      const t = i * stepM, drop = t * tan, oc = Math.round(dc * t), or = Math.round(dr * t);
      const ya = Math.max(0, -or), yb = Math.min(size, size - or), xa = Math.max(0, -oc), xb = Math.min(size, size - oc);
      for (let y = ya; y < yb; y++) {
        const row = y * size, from = (y + or) * size + oc;
        for (let x = xa; x < xb; x++) {
          const v = C[from + x] - drop;
          if (v > S[row + x]) S[row + x] = v;
        }
      }
    }
    return S;
  };
  const today = withCrowns(H, false);
  const S = shadowOf(today.C, Math.max(top, today.high));
  const soft = blur(S, size, 0.7);
  // The new trees alone, on bare ground: where their shade will fall.
  const added = withCrowns(new Float32Array(size * size), true);
  let shade = null;
  if (added.high > 0) {
    const sn = shadowOf(added.C, added.high);
    for (let i = 0; i < sn.length; i++) sn[i] = clamp(sn[i] / 0.8, 0, 1);
    shade = blur(sn, size, 1.0);
  }
  const mask = new Float32Array(size * size);
  for (let i = 0; i < mask.length; i++) mask[i] = H[i] > 0.5 ? 1 : 0;
  const near = blur(mask, size, 2.4 / mpp);
  const rgb = Buffer.alloc(size * size * 3);
  for (let i = 0; i < size * size; i++) {
    rgb[i * 3] = clamp(Math.floor(soft[i] / 0.2), 0, 255);
    rgb[i * 3 + 1] = H[i] < 0.5 ? clamp(Math.round(near[i] * 2 * 255), 0, 255) : 0;
    if (shade) rgb[i * 3 + 2] = clamp(Math.round(shade[i] * 255), 0, 255);
  }
  return { size, rgb, top };
}

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
// An 8-bit RGB picture as a PNG file. Each row is stored as its difference from the row above.
export function encodePng(width, height, rgb) {
  const stride = width * 3, raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const o = y * (stride + 1);
    raw[o] = y ? 2 : 0;
    for (let x = 0; x < stride; x++) raw[o + 1 + x] = y ? (rgb[y * stride + x] - rgb[(y - 1) * stride + x]) & 255 : rgb[x];
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]), out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", zlib.deflateSync(raw, { level: 9 })), chunk("IEND", Buffer.alloc(0))]);
}

// ---------- the two files the page reads ----------
export const TREES_DISCLOSURE = "Real: where each tree stands, read off the infrared aerial photo. Estimated: its height, from the width of its crown.";
export const ABOVE_DISCLOSURE = "Real: the aerial photo and the building outlines, from public sources. Estimated: building heights, from the register's floor counts. Drawn by rule, not from photos: walls, light, shadows, the sky and the panels. The panels are a sketch sized to the estimate, not a design.";

// Everything about a visit that needs no network: the model and the page's words.
//   footprints: the outlines of the window's buildings from the register's building layer, or
//   null when they could not be read (then only the roof's own parts are checked, against its outline).
//   crowns: the trees that stand in the window today, { x, z, radM } in the window's metres
//   (src/orbit/trees.js), or null when they were not read. The new trees are the roof's own
//   stored plan (roof.trees.planned): the same points as on the card.
export const NEW_TREE = { rad: 2.6, height: 7 }; // a planted tree some years on, drawn smaller than a grown crown
export function treesOfVisit(roof, crowns, toM, half) {
  const out = [];
  for (const c of crowns || []) {
    if (Math.abs(c.x) > half - 2 || Math.abs(c.z) > half - 2) continue;
    const rad = clamp(c.radM * 1.25, 1.5, 4.2);
    out.push([c.x, c.z, 0, r2(rad), r2(3.2 + rad * 1.5), 0]);
  }
  for (const [la, lo] of roof?.trees?.planned || []) {
    const [x, z] = toM(la, lo);
    if (Math.abs(x) < half - 2 && Math.abs(z) < half - 2) out.push([Math.round(x * 10) / 10, Math.round(z * 10) / 10, 0, NEW_TREE.rad, NEW_TREE.height, 1]);
  }
  return out;
}

export function composeVisit(roof, partsXml, { id = roof?.id, place = null, builtAt = new Date().toISOString(), lightSize = 1024, footprints = null, crowns = null } = {}) {
  if (!validVisitId(id)) throw new Error("Invalid visit id.");
  const polys = (roof?.polygons || []).filter((p) => p?.exterior?.length >= 3);
  if (!polys.length) throw new Error("This roof has no outline in the register.");
  const usable = Number(roof.estimate?.assumptions?.usable_fraction ?? roof.estimate?.inputs?.usable_fraction ?? roof.inspection?.usable_fraction);
  if (!(usable > 0)) throw new Error("This roof has no estimate yet: there is no plan to show.");
  const win = composeWindow(roof), toM = localOf(win), lat = win.lat0, lon = win.lon0;
  const local = polys.map((p) => ({ exterior: clean(p.exterior.map(([la, lo]) => toM(la, lo))), interiors: (p.interiors || []).map((r) => clean(r.map(([la, lo]) => toM(la, lo)))).filter((r) => r.length >= 3) })).filter((p) => p.exterior.length >= 3);
  const parts = parseParts(partsXml, win, { footprints: [...polys, ...(footprints || [])], complete: Array.isArray(footprints), ownRef: roof.ref || "" });
  if (!parts.length) throw new Error("The register returned no building parts for this window.");
  // The roof's one layout, the same blocks as on the card and on every screen, moved into
  // this visit's own coordinates (metres east and south of the middle of its window).
  const { frame, ...laid } = planForRoof(polys, usable, { steps: roof.steps, keepOut: Array.isArray(roof.keepOut) ? roof.keepOut : null });
  const plan = { ...laid, blocks: laid.blocks.map((b) => [...toM(...frame.toLatLon(b)).map(r2), ...b.slice(2)]) };
  if (!plan.blocks.length) throw new Error("No block of panels fits on this roof's outline: no plan to show.");
  const trees = treesOfVisit(roof, crowns, toM, win.half);
  const standing = trees.filter((t) => !t[5]).length, added = trees.length - standing;
  const light = lightMap(parts, win.half, { size: lightSize, trees });
  const ref = cleanText(roof.ref, 20).replace(/[^0-9A-Za-z]/g, "");
  const placeName = cleanText(place?.name, 60) || "The block around this roof";
  // The photo service of the place's region; its credit is written into the visit.
  const aerial = photoServiceOf(place?.region) === "pnoa" ? SOURCES.aerialPnoa : SOURCES.aerial;
  const aerialShort = aerial.split(",")[0];
  const twin = {
    about: `3D model of the site for /visit, made by src/orbit/visit-build.js with no hand work and no image model. Outlines and floor counts: Spanish cadastre (INSPIRE building parts). Photos: ${aerial}. Heights are estimated from the floor counts, not measured. Wall surfaces, shadows (one fixed late-afternoon sun), the sky and the panels are drawn by rule.${crowns ? ` Trees stand where the infrared photo of the same flight shows a crown (${SOURCES.infrared}); their height is estimated from the crown's width.` : ""}`,
    origin: { lat: Math.round(lat * 1e6) / 1e6, lon: Math.round(lon * 1e6) / 1e6 },
    core: { half: win.half, today: "twin-today.jpg" },
    context: { half: win.ctx, src: "twin-context.jpg" },
    sky: { rule: true, sunLon: 0, sunAz: Math.round(SUN.az * 1e4) / 1e4, sunEl: Math.round(SUN.el * 1e4) / 1e4, floor: 0 },
    light: "twin-light.png",
    detail: { today: "twin-detail-today.jpg" },
    trees,
    afterWindow: { x0: -win.plan, z0: -win.plan, x1: win.plan, z1: win.plan },
    spots: [],
    plan: { ...plan, outline: local.map((p) => p.exterior) },
    parts,
  };
  const share = Math.round(plan.drawnShare * 100), wanted = Math.round(plan.usable * 100);
  const visit = {
    name: `${placeName} · after the plan`,
    place: placeName,
    placeId: cleanText(roof.placeId, 40),
    roofId: roof.id,
    auto: true,
    lat: twin.origin.lat,
    lon: twin.origin.lon,
    builtAt,
    twin: "twin.json",
    aboveDisclosure: `${ABOVE_DISCLOSURE} They cover about ${share}% of this roof${share < wanted ? `; the estimate assumes ${wanted}%, and that is all that fits on the outline in whole blocks` : ", the share the estimate assumes"}.${crowns ? ` ${TREES_DISCLOSURE}${added ? ` The ${added} new ${added === 1 ? "tree is" : "trees are"} a sketch placed by rule along the plot's fence.` : ""}` : ""}`,
    source: {
      cadastreRef: ref,
      part: `the whole building, about ${Math.round(plan.roofM2).toLocaleString("en-US")} m2 of roof seen from above`,
      aerial,
      madeWith: "Code only (src/orbit/visit-build.js): no image model, no hand work.",
      model: `${parts.length} building parts with floor counts from the Spanish cadastre (INSPIRE BU:BuildingPart) and aerial photos (${aerialShort}) of a ${win.half * 2} m window.`,
      plan: `${plan.blocks.length} blocks of panels, about ${plan.panelM2.toLocaleString("en-US")} m2, laid by rule along the roof's longest edge.`,
      ...(crowns ? { trees: `${standing.toLocaleString("en-US")} trees stand in the model where the infrared photo shows a crown (${SOURCES.infrared}).${added ? ` ${added} new ${added === 1 ? "tree" : "trees"}, placed by rule on the roof's own plot, grow with the plan.` : roof.trees ? " The rule found no free strip for a new line on this roof's plot, so the plan adds none." : ""}` } : {}),
    },
    nodes: [],
  };
  return { id, win, twin, visit, light, plan, parts: parts.length };
}

function writeAtomic(file, data) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}
export const siteDir = (id, base = OFILES.sites) => {
  if (!validVisitId(id)) throw new Error("Invalid visit id.");
  return path.join(base, id);
};
export const hasVisit = (id, base = OFILES.sites) => validVisitId(id) && fs.existsSync(path.join(base, id, "visit.json"));

// Fetch what a visit needs (live sources, cached on disk), work out the model and write the folder.
// visit.json is written last: a folder without it is not a visit yet and is never listed.
// fetchOutlines: the register's building layer for the same window (which parts are buildings).
// By default it is asked whenever the parts come from the register itself.
// fetchCrowns: the trees that stand in the window today. By default they are read from the
// infrared photo whenever the visit is built from the public sources themselves, in Catalonia
// (the only region that publishes it); a visit never fails for want of trees.
export async function buildVisit(roof, { id = roof?.id, place = null, outDir = null, fetchParts = fetchBuildingParts, fetchOutlines = fetchParts === fetchBuildingParts ? fetchBuildings : null, fetchPhoto = fetchTile, fetchCrowns = fetchParts === fetchBuildingParts && fetchPhoto === fetchTile ? (r) => surveyTrees(r).then((a) => a.crowns) : null, coreSize = 2048 } = {}) {
  if (!validVisitId(id)) throw new Error("Invalid visit id.");
  const t0 = Date.now();
  const dir = outDir || siteDir(id);
  // A visit prepared by hand is never overwritten: only a folder this builder made may be rebuilt.
  const there = path.join(dir, "visit.json");
  if (fs.existsSync(there)) {
    let auto = false;
    try {
      auto = JSON.parse(fs.readFileSync(there, "utf8")).auto === true;
    } catch {}
    if (!auto) throw new Error("this roof already has a visit prepared by hand; it is left as it is");
  }
  // The window depends only on the roof's outline, so it is known before anything is fetched.
  const probe = composeWindow(roof);
  const photos = photoServiceOf(place?.region);
  const [partsAns, footprints, core, context, detail, crowns] = await Promise.all([
    fetchParts(probe.core),
    fetchOutlines ? fetchOutlines(probe.core).then((a) => (a?.buildings || []).flatMap((b) => (b.polygons || []).filter((q) => q?.exterior?.length >= 3))).catch(() => null) : null,
    fetchPhoto(probe.core, { width: coreSize, height: coreSize, photos, patient: true }),
    fetchPhoto(probe.context, { width: 1024, height: 1024, photos, patient: true }),
    fetchPhoto(probe.detail, { width: 1536, height: 1536, photos, patient: true }), // the roof itself, sharp enough to fly close
    fetchCrowns && photos === "icgc" ? fetchCrowns(roof).catch(() => null) : null,
  ]);
  const made = composeVisit(roof, partsAns.xml, { id, place, footprints, crowns });
  fs.mkdirSync(dir, { recursive: true });
  const files = {
    "twin-today.jpg": fs.readFileSync(core.file),
    "twin-context.jpg": fs.readFileSync(context.file),
    "twin-detail-today.jpg": fs.readFileSync(detail.file),
    "twin-light.png": encodePng(made.light.size, made.light.size, made.light.rgb),
    "twin.json": Buffer.from(JSON.stringify(made.twin)),
  };
  made.visit.source.fetchedAt = { register: partsAns.fetchedAt, photos: core.fetchedAt };
  for (const [name, data] of Object.entries(files)) writeAtomic(path.join(dir, name), data);
  writeAtomic(path.join(dir, "visit.json"), JSON.stringify(made.visit, null, 1));
  const bytes = Object.values(files).reduce((s, b) => s + b.length, 0);
  return { id, dir, bytes, parts: made.parts, trees: made.twin.trees.length, blocks: made.plan.blocks.length, drawnShare: made.plan.drawnShare, usable: made.plan.usable, seconds: Math.round((Date.now() - t0) / 100) / 10 };
}

// The three windows of a roof, from its outline alone (the same ones composeVisit uses).
export function composeWindow(roof) {
  const polys = (roof?.polygons || []).filter((p) => p?.exterior?.length >= 3);
  if (!polys.length) throw new Error("This roof has no outline in the register.");
  const pts = polys.flatMap((p) => p.exterior);
  const lat = (Math.min(...pts.map((p) => p[0])) + Math.max(...pts.map((p) => p[0]))) / 2, lon = (Math.min(...pts.map((p) => p[1])) + Math.max(...pts.map((p) => p[1]))) / 2;
  const toM = localOf(windowsFor(lat, lon));
  const reach = Math.max(...pts.map(([la, lo]) => Math.max(...toM(la, lo).map(Math.abs))));
  return windowsFor(lat, lon, { plan: clamp(Math.ceil(reach + 30), 85, 220) });
}

// Every visit that exists: the ones shipped with the app and the ones built for this campaign.
export function listVisits({ shipped = [], base = OFILES.sites } = {}) {
  const out = [...shipped];
  let names = [];
  try {
    names = fs.readdirSync(base);
  } catch {}
  for (const id of names.sort()) {
    if (!validVisitId(id) || out.some((s) => s.id === id)) continue;
    try {
      const v = JSON.parse(fs.readFileSync(path.join(base, id, "visit.json"), "utf8"));
      out.push({ id, placeId: cleanText(v.placeId, 40), roofId: cleanText(v.roofId, 40) || id, name: cleanText(v.name, 90), lat: Number(v.lat) || null, lon: Number(v.lon) || null, auto: true });
    } catch {}
  }
  return out;
}
