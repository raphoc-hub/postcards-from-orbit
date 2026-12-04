// The inventory on the projector: every building of every industrial area, drawn at its true place
// on the ground, between the aerial photographs and the campaign's own outlines.
//
// What this layer is: the public register, read by code before any look (public/orbit/inventory.js
// says how). So its ink is neutral: cobalt for a roof that may take panels (the colour of the
// panels on every other screen), chalk for what the register refuses, green for room for trees.
// Pink stays the AI's and is never used here. Nothing in this file moves the camera or writes to
// the campaign: it loads files, draws, and says which building is under a point.
import { readArea, verdictOf } from "./inventory.js";

const RAD = Math.PI / 180, M = 111320;
const BASE = new URL("./inventory/", import.meta.url);
const COBALT = "70, 116, 255", CHALK = "242, 244, 243", LEAF = "74, 222, 128", MARK = "255, 61, 165", VISIT = "255, 212, 0";

// Degrees of latitude in the picture's height. Closer than SHOW_BELOW (about 22 km of ground) the
// buildings show: from higher up a building is a speck, and an area is better told by its mark.
export const SHOW_BELOW = 0.2;
const LOAD_BELOW = 0.45;
const REVEAL_MS = 1500;

// An area's file, made ready to draw: every ring in metres east and south of the area's origin.
function prepare(file) {
  const a = readArea(file);
  const [lat0, lon0] = file.origin, mLon = M * Math.cos(lat0 * RAD);
  const X = (lo) => (lo - lon0) * mLon, Y = (la) => -(la - lat0) * M;
  const local = (ring) => ring.map(([la, lo]) => [X(lo), Y(la)]);
  let w = Infinity, s = -Infinity, e = -Infinity, n = Infinity, minLon = Infinity, minLat = Infinity, maxLon = -Infinity, maxLat = -Infinity;
  a.outlineM = local(a.outline);
  for (const [la, lo] of a.outline) {
    if (lo < minLon) minLon = lo;
    if (lo > maxLon) maxLon = lo;
    if (la < minLat) minLat = la;
    if (la > maxLat) maxLat = la;
  }
  for (const [x, y] of a.outlineM) {
    if (x < w) w = x;
    if (x > e) e = x;
    if (y < n) n = y;
    if (y > s) s = y;
  }
  a.lat0 = lat0; a.lon0 = lon0; a.mLon = mLon;
  a.bbox = [minLon, minLat, maxLon, maxLat];
  a.box = [w, n, e, s];
  a.byRef = new Map();
  for (const b of a.buildings) {
    b.areaId = a.id;
    b.group = verdictOf(b.code).group;
    b.rings = b.polygons.flatMap((p) => [local(p.exterior), ...p.interiors.map(local)]);
    b.cx = X(b.centroid[1]); b.cy = Y(b.centroid[0]);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const r of b.rings) for (const [x, y] of r) {
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    b.box = [x0, y0, x1, y1];
    b.at = e > w ? (b.cx - w) / (e - w) : 0; // where the reveal's line reaches it, west to east
    b.spots = b.trees ? b.trees.spots.map(([la, lo]) => [X(lo), Y(la)]) : [];
    if (b.ref) a.byRef.set(b.ref, b);
  }
  a.paths = null; a.pathsKey = "";
  a.shownAt = 0;
  return a;
}

const trace = (path, rings) => {
  for (const r of rings) {
    if (r.length < 3) continue;
    path.moveTo(r[0][0], r[0][1]);
    for (let i = 1; i < r.length; i++) path.lineTo(r[i][0], r[i][1]);
    path.closePath();
  }
};
const inRings = (rings, x, y) => {
  let inside = false;
  for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

export function createInventory(canvas) {
  const g = canvas.getContext("2d");
  const inv = { index: null, lines: new Map(), areas: new Map(), loading: new Set(), missing: new Set(), version: 0 };
  let W = 0, H = 0, dpr = 1;

  inv.ready = fetch(new URL("index.json", BASE), { cache: "no-cache" })
    .then((r) => (r.ok ? r.json() : null))
    .then((j) => {
      if (!j?.areas) return;
      inv.index = j;
      inv.lines = new Map(j.areas.map((a) => [a.id, a]));
      inv.version++;
    })
    .catch(() => {});

  inv.resize = (w, h, ratio) => {
    W = w; H = h; dpr = ratio;
    canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
  };

  function load(id) {
    if (inv.areas.has(id) || inv.loading.has(id) || inv.missing.has(id)) return;
    inv.loading.add(id);
    fetch(new URL(`${encodeURIComponent(id)}.json`, BASE))
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("no file"))))
      .then((file) => { inv.areas.set(id, prepare(file)); inv.version++; })
      .catch(() => inv.missing.add(id))
      .finally(() => inv.loading.delete(id));
  }
  // The areas the picture shows are asked for, nearest the middle first, a few at a time.
  inv.want = (cam, vb) => {
    if (!inv.index || cam.h > LOAD_BELOW || inv.loading.size >= 4) return;
    // An area reaches up to a few kilometres from its middle: one whose middle is just outside the picture is asked for too.
    const padX = (vb[2] - vb[0]) * 0.15 + 0.04, padY = (vb[3] - vb[1]) * 0.15 + 0.03;
    const near = inv.index.areas
      .filter((a) => knows(a.id) && !inv.areas.has(a.id) && !inv.loading.has(a.id) && !inv.missing.has(a.id) && a.lon > vb[0] - padX && a.lon < vb[2] + padX && a.lat > vb[1] - padY && a.lat < vb[3] + padY)
      .sort((p, q) => Math.hypot(p.lon - cam.lon, p.lat - cam.lat) - Math.hypot(q.lon - cam.lon, q.lat - cam.lat));
    for (const a of near.slice(0, 4 - inv.loading.size)) load(a.id);
  };
  inv.load = load;
  inv.area = (id) => inv.areas.get(id) || null;
  inv.line = (id) => inv.lines.get(id) || null;

  // The areas the explorer has found so far (null: all of them). The buildings of an area it has
  // not found yet are not shown: on this screen nothing is known before the AI knows it.
  inv.known = null;
  const knows = (id) => !inv.known || inv.known.has(id);
  // The building under a point of the ground, the smallest when several overlap.
  inv.hit = (lon, lat) => {
    let best = null;
    for (const a of inv.areas.values()) {
      if (!knows(a.id) || lon < a.bbox[0] || lon > a.bbox[2] || lat < a.bbox[1] || lat > a.bbox[3]) continue;
      const x = (lon - a.lon0) * a.mLon, y = -(lat - a.lat0) * M;
      for (const b of a.buildings) {
        if (x < b.box[0] || x > b.box[2] || y < b.box[1] || y > b.box[3] || !inRings(b.rings, x, y)) continue;
        if (!best || b.areaM2 < best.areaM2) best = b;
      }
    }
    return best;
  };
  inv.find = (ref) => {
    for (const a of inv.areas.values()) { const b = a.byRef.get(ref); if (b) return b; }
    return null;
  };

  // One path a group for an area, cut once: the buildings the campaign draws itself are left out.
  function pathsOf(a, own, marked) {
    const key = `${own.size}|${marked.size}`;
    if (a.paths && a.pathsKey === key) return a.paths;
    const p = { open: new Path2D(), no: new Path2D(), homes: new Path2D(), outline: new Path2D() };
    for (const b of a.buildings) if (!own.has(b.ref) && !marked.has(b.ref)) trace(p[b.group], b.rings);
    trace(p.outline, [a.outlineM]);
    a.paths = p; a.pathsKey = key;
    return p;
  }

  // Draws the buildings of every loaded area in the picture.
  //   own: references the campaign's own layer draws (so no outline is drawn twice)
  //   marked: reference -> "plan" (the AI put panels on it: pink) or "visit" (and its visit can be
  //           opened: yellow), for buildings the campaign's own layer does not draw
  //   hover, pick: the building under the pointer and the one the viewer chose
  inv.draw = ({ cam, now, own = new Set(), marked = new Map(), hover = null, pick = null }) => {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    if (!W || cam.h > SHOW_BELOW || !inv.areas.size) return 0;
    const k = H / cam.h, kx = k * Math.cos(cam.lat * RAD);
    const fade = Math.min(1, (SHOW_BELOW - cam.h) / (SHOW_BELOW * 0.45));
    const hw = W / 2 / kx, hh = H / 2 / k;
    let drawn = 0;
    const inView = [...inv.areas.values()].filter((a) => knows(a.id) && !(a.bbox[2] < cam.lon - hw || a.bbox[0] > cam.lon + hw || a.bbox[3] < cam.lat - hh || a.bbox[1] > cam.lat + hh));
    // The ground outside the areas is dimmed a little: what the register was read for stands out.
    if (inView.length) {
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const veil = new Path2D();
      veil.rect(0, 0, W, H);
      for (const a of inView) {
        const sx = kx / a.mLon, sy = k / M, ox = W / 2 + (a.lon0 - cam.lon) * kx, oy = H / 2 - (a.lat0 - cam.lat) * k;
        const r = a.outlineM;
        veil.moveTo(ox + r[0][0] * sx, oy + r[0][1] * sy);
        for (let i = 1; i < r.length; i++) veil.lineTo(ox + r[i][0] * sx, oy + r[i][1] * sy);
        veil.closePath();
      }
      g.fillStyle = `rgba(6, 8, 11, ${0.42 * fade})`;
      g.fill(veil, "evenodd");
    }
    for (const a of inView) {
      const sx = kx / a.mLon, sy = k / M;
      const ox = W / 2 + (a.lon0 - cam.lon) * kx, oy = H / 2 - (a.lat0 - cam.lat) * k;
      g.setTransform(dpr * sx, 0, 0, dpr * sy, dpr * ox, dpr * oy);
      const px = 1 / sx; // one screen pixel, in metres
      if (!a.shownAt) a.shownAt = now;
      const t = (now - a.shownAt) / REVEAL_MS;
      g.lineJoin = "miter";
      // The area's own outline, as OpenStreetMap draws it.
      const p = pathsOf(a, own, marked);
      g.setLineDash([6 * px, 5 * px]);
      g.lineWidth = px;
      g.strokeStyle = `rgba(${CHALK}, ${0.5 * fade})`;
      g.stroke(p.outline);
      g.setLineDash([]);
      const small = sx < 0.12; // from far away a building is a few pixels: fills carry the picture
      if (t >= 1.15) {
        g.fillStyle = `rgba(${CHALK}, ${(small ? 0.2 : 0.06) * fade})`;
        g.fill(p.no, "evenodd");
        g.fillStyle = `rgba(${COBALT}, ${(small ? 0.85 : 0.34) * fade})`;
        g.fill(p.open, "evenodd");
        if (!small) {
          g.lineWidth = 0.9 * px;
          g.strokeStyle = `rgba(${CHALK}, ${0.5 * fade})`;
          g.stroke(p.no);
          g.setLineDash([2 * px, 3 * px]);
          g.strokeStyle = `rgba(${CHALK}, ${0.34 * fade})`;
          g.stroke(p.homes);
          g.setLineDash([]);
          g.lineWidth = 1.3 * px;
          g.strokeStyle = `rgba(${COBALT}, ${0.98 * fade})`;
          g.stroke(p.open);
        }
      } else {
        // The first time an area shows, its buildings come in west to east behind one thin line:
        // the register being laid on the photograph.
        const [w, n, e, s] = a.box, line = w + (e - w) * Math.min(1, t);
        for (const b of a.buildings) {
          if (own.has(b.ref) || marked.has(b.ref) || b.at > t) continue;
          const just = Math.max(0, 1 - (t - b.at) / 0.12); // 1 as the line passes, 0 a moment later
          const one = new Path2D();
          trace(one, b.rings);
          if (b.group === "open") {
            g.fillStyle = `rgba(${COBALT}, ${(small ? 0.85 : 0.34 + 0.4 * just) * fade})`;
            g.fill(one, "evenodd");
            g.lineWidth = (1.3 + just) * px;
            g.strokeStyle = just > 0 ? `rgba(${CHALK}, ${fade})` : `rgba(${COBALT}, ${0.98 * fade})`;
            if (!small) g.stroke(one);
          } else {
            g.fillStyle = `rgba(${CHALK}, ${(small ? 0.2 : 0.06 + 0.2 * just) * fade})`;
            g.fill(one, "evenodd");
            g.lineWidth = 0.9 * px;
            g.strokeStyle = `rgba(${CHALK}, ${(b.group === "homes" ? 0.34 : 0.5) * fade})`;
            if (!small) g.stroke(one);
          }
        }
        if (t < 1) {
          g.lineWidth = px;
          g.strokeStyle = `rgba(${CHALK}, ${0.85 * fade})`;
          g.beginPath();
          g.moveTo(line, n);
          g.lineTo(line, s);
          g.stroke();
        }
      }
      // Pink: the AI put panels on this roof. Yellow: and its visit can be opened.
      if (marked.size) for (const b of a.buildings) {
        const tone = marked.get(b.ref);
        if (!tone || own.has(b.ref) || (t < 1.15 && b.at > t)) continue;
        const one = new Path2D(), c = tone === "visit" ? VISIT : MARK;
        trace(one, b.rings);
        g.fillStyle = `rgba(${c}, ${(small ? 0.9 : Math.min(0.62, Math.max(0, (1.7 - sx) / 1.1) * 0.62)) * fade})`;
        g.fill(one, "evenodd");
        g.lineWidth = 2.2 * px;
        g.strokeStyle = `rgba(${c}, ${fade})`;
        if (!small) g.stroke(one);
      }
      // Room for trees: one ring a spot, at the size of a young crown, once they can be told apart.
      if (sx > 0.42) {
        const r = Math.max(1.6, 1.5 * px);
        g.lineWidth = 1.1 * px;
        g.strokeStyle = `rgba(${LEAF}, ${0.95 * fade * Math.min(1, (sx - 0.42) / 0.2)})`;
        g.beginPath();
        for (const b of a.buildings) {
          if (!b.spots.length || (t < 1.15 && b.at > t)) continue;
          for (const [x, y] of b.spots) { g.moveTo(x + r, y); g.arc(x, y, r, 0, Math.PI * 2); }
        }
        g.stroke();
      }
      // The viewer's own ink: what the pointer is on, and what was chosen.
      for (const [b, wpx] of [[hover, 1.6], [pick, 2.4]]) {
        if (!b || b.areaId !== a.id) continue;
        const one = new Path2D();
        trace(one, b.rings);
        g.lineWidth = wpx * px;
        g.strokeStyle = `rgba(${CHALK}, 1)`;
        g.stroke(one);
      }
      drawn += a.buildings.length;
    }
    return drawn;
  };

  return inv;
}
