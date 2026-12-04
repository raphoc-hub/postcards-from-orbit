// The projector view. One camera ({lon, lat, h}: h is how many degrees of latitude fit in the
// stage's height) drives everything: a globe drawn on a canvas while far out, geo-referenced
// aerial photos while close, and the cadastre outlines on top. Events from /api/orbit/stream
// decide where the camera flies: world, country, town, one roof.
import { $, esc } from "../common.js";
import { getState, liveState, openStream, runDemo, feedItem, treeNote, roofFigure, wireImages, wmsUrl, fitBbox, ringsBbox, photoOk, inBbox, mPerDegLon, n0, pct, euro, energy, skipLabel, statusLabel, statusTone, humanise, clamp, creditText, planOf, planPaths, FORCE_DEMO, POLICY, scaleBar, dms, cardPostmark, stamp, keepRun, RUN, mountRunSwitch } from "./lib.js";
mountRunSwitch();
import { createInventory, SHOW_BELOW } from "./inventory-layer.js";
import { sheetOf, VERDICTS } from "./inventory.js";
import { mountAskBox } from "./ask-box.js";
import { panBy, zoomAbout, groundAt, markAt, placeCam, storyCam, viewBox, viewCovered, windowOf, shortName, placeInView, visitKey, groupNear, visitsCam, visitLinks } from "./steer.js";

const RAD = Math.PI / 180;
const M = 111320; // metres per degree of latitude
const stage = $("#stage"), canvas = $("#globe"), ctx = canvas.getContext("2d"), ground = $("#ground"), geo = $("#geo"), geoG = $("#geoG"), geoDefs = $("#geoDefs");
const frameC = $("#frame"), fx = frameC.getContext("2d");
// The inventory: every building of every area, read from the public register by code before any
// look (inventory-layer.js). `look` is what the viewer's pointer is on and what they chose there.
const inv = createInventory($("#inv"));
const look = { hover: null, pick: null, own: new Set(), ownKey: "", sheetKey: "", marked: new Map() };
// The two inks of the night screens (see system.css).
const CHALK = "242, 244, 243", MARK = "255, 61, 165", VISIT = "255, 212, 0";
let W = 0, H = 0, EM = 16, wide = true;
let state = null, isDemo = false;
const cam = { lon: -20, lat: 22, h: 127 };
const focus = { placeId: "", roofId: "", tourId: "", country: null };
// The viewer's hand. The story flies the camera until someone touches the picture; from then on
// the camera is theirs. The AI goes on working (its words, the log and the cards keep coming) but
// no longer moves the view, until "Follow the AI" hands the camera back.
//   pick: the place the viewer chose; hover: the place under the pointer; pending: the story's
//   latest camera move, kept for the way back; vx, vy: the glide after a drag, in pixels a millisecond.
const steer = { on: false, pick: "", hover: "", visit: [], pending: null, vx: 0, vy: 0, zoom: null, sig: "", still: 0, asked: false, floor: 0, country: null, countryKey: "" };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- the world: country outlines from a public topology file ----------
// From jsDelivr when the page's policy allows it; otherwise (or if that fails) from a copy next
// to this script, public/orbit/countries-110m.json, if someone has put one there.
const LOCAL_ATLAS = new URL("./countries-110m.json", import.meta.url).href;
const ATLAS = POLICY.jsdelivr ? ["https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json", LOCAL_ATLAS] : [LOCAL_ATLAS];
// Very rough outline of the Iberian peninsula, used only if no topology file can be loaded.
const IBERIA = [[-9.3, 43.2], [-8, 43.7], [-1.8, 43.4], [3.2, 42.4], [2.2, 41.4], [0.2, 40.7], [-0.3, 39.5], [0.2, 38.7], [-0.7, 37.6], [-2.2, 36.7], [-4.4, 36.7], [-5.6, 36], [-6.4, 36.7], [-7.4, 37.2], [-8.9, 37], [-9.5, 38.7], [-8.8, 41.2]];
let world = [], worldSource = "";

function prepRing(pts) {
  const n = pts.length;
  const lam = new Float64Array(n), sin = new Float64Array(n), cos = new Float64Array(n);
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < n; i++) {
    const l = pts[i][0] * RAD, p = pts[i][1] * RAD;
    lam[i] = l;
    sin[i] = Math.sin(p);
    cos[i] = Math.cos(p);
    x += cos[i] * Math.cos(l);
    y += cos[i] * Math.sin(l);
    z += sin[i];
  }
  const len = Math.hypot(x, y, z) || 1;
  x /= len; y /= len; z /= len;
  let minDot = 1;
  for (let i = 0; i < n; i++) minDot = Math.min(minDot, cos[i] * Math.cos(lam[i]) * x + cos[i] * Math.sin(lam[i]) * y + sin[i] * z);
  return { n, lam, sin, cos, c: [x, y, z], rad: Math.acos(clamp(minDot, -1, 1)), pts, bbox: ringsBbox([pts]) };
}
function decodeTopo(t) {
  const [sx, sy] = t.transform.scale, [tx, ty] = t.transform.translate;
  const arcs = t.arcs.map((a) => {
    let x = 0, y = 0;
    return a.map(([dx, dy]) => [(x += dx) * sx + tx, (y += dy) * sy + ty]);
  });
  const ring = (idxs) => {
    const out = [];
    for (const i of idxs) {
      const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i];
      for (let j = out.length ? 1 : 0; j < a.length; j++) out.push(a[j]);
    }
    return out;
  };
  return t.objects.countries.geometries.map((g) => {
    const polys = g.type === "Polygon" ? [g.arcs] : g.type === "MultiPolygon" ? g.arcs : [];
    return { name: String(g.properties?.name || ""), rings: polys.map((p) => prepRing(ring(p[0]))).filter((r) => r.n > 2) };
  });
}
async function loadWorld() {
  for (const url of ATLAS) {
    try {
      const r = await fetch(url, { referrerPolicy: "no-referrer", credentials: "omit" });
      if (!r.ok) continue;
      world = decodeTopo(await r.json());
      worldSource = "Map: Natural Earth via world-atlas, public domain";
      return;
    } catch {}
  }
  world = [{ name: "Iberian peninsula", rings: [prepRing(IBERIA)], rough: true }];
  worldSource = "";
}
const inRing = (pts, lon, lat) => {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i], [xj, yj] = pts[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};
function countryAt(lon, lat) {
  for (const c of world) for (const r of c.rings) if (inBbox(r.bbox, lon, lat) && inRing(r.pts, lon, lat)) return { name: c.name, ring: r, country: c };
  return null;
}

// ---------- camera ----------
const aspect = () => W / Math.max(1, H);
const levelOf = (h) => (h > 40 ? 0 : h > 3.2 ? 1 : h > 0.009 ? 2 : 3);
// Smooth zoom-and-pan (van Wijk and Nuij): pulls back before travelling far, then dives in.
function zoomPath(p0, p1) {
  const rho = Math.SQRT2, rho2 = 2, rho4 = 4;
  const [x0, y0, w0] = p0, [x1, y1, w1] = p1;
  const dx = x1 - x0, dy = y1 - y0, d2 = dx * dx + dy * dy;
  if (d2 < 1e-14 * Math.min(w0, w1) ** 2 || d2 < 1e-18) {
    const S = Math.log(w1 / w0) / rho;
    return { S: Math.abs(S), at: (t) => [x0 + t * dx, y0 + t * dy, w0 * Math.exp(rho * t * S)] };
  }
  const d1 = Math.sqrt(d2);
  const b0 = (w1 * w1 - w0 * w0 + rho4 * d2) / (2 * w0 * rho2 * d1), b1 = (w1 * w1 - w0 * w0 - rho4 * d2) / (2 * w1 * rho2 * d1);
  const r0 = -Math.asinh(b0), r1 = -Math.asinh(b1), S = (r1 - r0) / rho, c0 = Math.cosh(r0);
  return { S: Math.abs(S), at: (t) => {
    const s = t * S, u = (w0 / (rho2 * d1)) * (c0 * Math.tanh(rho * s + r0) - Math.sinh(r0));
    return [x0 + u * dx, y0 + u * dy, (w0 * c0) / Math.cosh(rho * s + r0)];
  } };
}
let flight = null;
function fly(target, { speed = 1 } = {}) {
  const t = { lon: target.lon, lat: clamp(target.lat, -80, 80), h: clamp(target.h, 0.0012, 127) };
  const kx = Math.max(0.2, Math.cos(t.lat * RAD));
  const dlon = ((t.lon - cam.lon + 540) % 360) - 180;
  const near = Math.abs(dlon) * kx + Math.abs(t.lat - cam.lat) < 0.02 * cam.h && Math.abs(Math.log(t.h / cam.h)) < 0.04;
  if (near) return Promise.resolve();
  const path = zoomPath([0, cam.lat, cam.h], [dlon * kx, t.lat, t.h]);
  const lon0 = cam.lon;
  return new Promise((resolve) => {
    flight?.done();
    const dur = clamp(path.S * 1050, 1100, 6500) / speed;
    const f = { t0: performance.now(), dur, at: (u) => {
      const [x, y, w] = path.at(u);
      return { lon: lon0 + x / kx, lat: y, h: Math.min(127, w) };
    } };
    // Animation frames stop while the tab is in the background; a timer still lands the
    // camera, so the queue of shots and the captions never stall behind a frozen flight.
    const timer = setTimeout(() => {
      if (flight === f) { Object.assign(cam, f.at(1)); flight = null; }
      resolve();
    }, dur + 600);
    f.done = () => { clearTimeout(timer); resolve(); };
    flight = f;
  });
}
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
function camFor(b, pad, minH) {
  const lat = (b[1] + b[3]) / 2;
  return { lon: (b[0] + b[2]) / 2, lat, h: Math.max(minH, Math.max(b[3] - b[1], ((b[2] - b[0]) * Math.cos(lat * RAD)) / aspect()) * pad) };
}

// ---------- globe ----------
let XS = new Float64Array(2048), YS = new Float64Array(2048), VIS = new Uint8Array(2048);
const stars = Array.from({ length: 140 }, (_, i) => [((i * 7919) % 1000) / 1000, ((i * 104729) % 997) / 997, 0.3 + ((i * 31) % 7) / 10]);
function projector() {
  const R = (H / cam.h) / RAD, l0 = cam.lon * RAD, p0 = cam.lat * RAD;
  const s0 = Math.sin(p0), c0 = Math.cos(p0);
  return { R, l0, s0, c0, cx: W / 2, cy: H / 2, view: [c0 * Math.cos(l0), c0 * Math.sin(l0), s0], maxAng: R * 0.98 > Math.hypot(W, H) / 2 ? Math.asin(clamp(Math.hypot(W, H) / 2 / R, 0, 1)) + 0.02 : Math.PI / 2 };
}
function projRing(r, P) {
  const d = P.view[0] * r.c[0] + P.view[1] * r.c[1] + P.view[2] * r.c[2];
  if (Math.acos(clamp(d, -1, 1)) - r.rad > P.maxAng) return false;
  if (r.n > XS.length) { XS = new Float64Array(r.n * 2); YS = new Float64Array(r.n * 2); VIS = new Uint8Array(r.n * 2); }
  let any = false;
  for (let i = 0; i < r.n; i++) {
    const dl = r.lam[i] - P.l0, cl = Math.cos(dl), sl = Math.sin(dl);
    let x = r.cos[i] * sl, y = P.c0 * r.sin[i] - P.s0 * r.cos[i] * cl;
    if (P.s0 * r.sin[i] + P.c0 * r.cos[i] * cl < 0) {
      // Behind the horizon: slide the point onto the limb so the fill stays inside the disc.
      const m = Math.hypot(x, y) || 1e-9;
      x /= m; y /= m;
      VIS[i] = 0;
    } else { VIS[i] = 1; any = true; }
    XS[i] = P.cx + P.R * x;
    YS[i] = P.cy - P.R * y;
  }
  return any;
}
function projPoint(lon, lat, P) {
  const dl = lon * RAD - P.l0, p = lat * RAD, cl = Math.cos(dl), sp = Math.sin(p), cp = Math.cos(p);
  const cosc = P.s0 * sp + P.c0 * cp * cl;
  return { x: P.cx + P.R * cp * Math.sin(dl), y: P.cy - P.R * (P.c0 * sp - P.s0 * cp * cl), depth: cosc, vis: cosc > 0.03 };
}
function landPaths(countries, P) {
  const fill = new Path2D(), line = new Path2D();
  for (const c of countries) for (const r of c.rings) {
    if (!projRing(r, P)) continue;
    fill.moveTo(XS[0], YS[0]);
    for (let i = 1; i < r.n; i++) fill.lineTo(XS[i], YS[i]);
    fill.closePath();
    for (let i = 0; i < r.n; i++) {
      const j = (i + 1) % r.n;
      if (VIS[i] && VIS[j]) { line.moveTo(XS[i], YS[i]); line.lineTo(XS[j], YS[j]); }
    }
  }
  return { fill, line };
}
function label(c, text, x, y, color, size = 0.74, weight = 600, mono = false) {
  c.font = mono ? `500 ${Math.round(EM * size)}px "IBM Plex Mono", ui-monospace, monospace` : `${weight} ${Math.round(EM * size * 1.18)}px "Barlow Condensed", "Arial Narrow", sans-serif`;
  c.lineWidth = 3.5;
  c.lineJoin = "round";
  c.strokeStyle = "rgba(10, 12, 15, .9)";
  c.strokeText(text, x, y);
  c.fillStyle = color;
  c.fillText(text, x, y);
}
function drawGlobe(now, alpha) {
  const P = projector(), { R, cx, cy } = P;
  const whole = R < Math.hypot(W, H);
  ctx.clearRect(0, 0, W, H);
  if (cam.h > 60) {
    ctx.fillStyle = `rgb(${CHALK})`;
    for (const [sx, sy, a] of stars) { ctx.globalAlpha = a * 0.28 * clamp((cam.h - 60) / 40, 0, 1); ctx.fillRect(sx * W, sy * H, 1, 1); }
    ctx.globalAlpha = 1;
  }
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.clip();
  const sea = ctx.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.05, cx, cy, R);
  sea.addColorStop(0, "#15191e");
  sea.addColorStop(1, "#0a0c0f");
  ctx.fillStyle = whole ? sea : "#0d1014";
  ctx.fillRect(0, 0, W, H);
  // graticule
  if (cam.h > 6) {
    const stepDeg = cam.h > 70 ? 30 : 10;
    ctx.beginPath();
    for (let lon = -180; lon < 180; lon += stepDeg) for (let lat = -80, pen = false; lat <= 80; lat += 5) {
      const q = projPoint(lon, lat, P);
      if (q.vis && pen) ctx.lineTo(q.x, q.y); else if (q.vis) ctx.moveTo(q.x, q.y);
      pen = q.vis;
    }
    for (let lat = -60; lat <= 60; lat += stepDeg) for (let lon = -180, pen = false; lon <= 180; lon += 5) {
      const q = projPoint(lon, lat, P);
      if (q.vis && pen) ctx.lineTo(q.x, q.y); else if (q.vis) ctx.moveTo(q.x, q.y);
      pen = q.vis;
    }
    ctx.strokeStyle = `rgba(${CHALK}, .09)`;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  const land = landPaths(world, P);
  ctx.fillStyle = "#23282f";
  ctx.fill(land.fill);
  ctx.strokeStyle = `rgba(${CHALK}, .42)`;
  ctx.lineWidth = 0.7;
  ctx.stroke(land.line);
  if (focus.country && cam.h < 60) {
    const hi = landPaths([focus.country], P);
    const a = clamp((60 - cam.h) / 30, 0, 1);
    ctx.fillStyle = `rgba(${CHALK}, ${0.16 * a})`;
    ctx.fill(hi.fill);
    ctx.strokeStyle = `rgba(${MARK}, ${0.95 * a})`;
    ctx.lineWidth = 1.6;
    ctx.stroke(hi.line);
  }
  if (whole) {
    const shade = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.3, cx, cy, R * 1.02);
    shade.addColorStop(0, "rgba(0, 0, 0, 0)");
    shade.addColorStop(1, "rgba(0, 0, 0, .6)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
  if (whole) { // the limb: one hairline
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7);
    ctx.strokeStyle = `rgba(${CHALK}, .55)`;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  canvas.style.opacity = alpha;
}

// ---------- every place the explorer found, at every height ----------
// Drawn on the frame's canvas, above the photographs, so the marks stay when the globe has given
// way to the ground. A dot for each industrial area (larger with its score), a ring for one set
// aside, a cross for a point of the world's sun grid. Pink is the AI's: where it looks, what it
// chose. What the viewer points at or chooses is ringed in white.
const INK = "rgba(10, 12, 15, .9)";
const marks = []; // what is on the picture now, for the pointer: [{ p, x, y, r, ai, depth }]
let uiBoxes = [], uiAt = -1e9;
let order = [], orderOf = null, orderKey = "", estateCount = 0;
const aiMark = (p) => (p.id === focus.tourId ? 2 : p.id === focus.placeId || p.status === "scanned" || p.status === "chosen" ? 1 : 0);
function placesInOrder() {
  const list = state?.places || [];
  const key = `${focus.tourId}|${focus.placeId}`;
  if (orderOf !== list || key !== orderKey) {
    orderOf = list; orderKey = key;
    // The least important first: what is drawn last lies on top.
    order = list.map((p) => { const ai = aiMark(p); return { p, ai, w: ai * 1e7 + (p.kind === "estate" ? 1e5 + (p.score || 0) * 100 - (p.rank || 0) / 100 : p.yieldKwh || 0) }; }).sort((a, b) => a.w - b.w);
    estateCount = list.filter((p) => p.kind === "estate").length;
  }
  return order;
}
function drawPlaces(now) {
  marks.length = 0;
  const list = placesInOrder();
  // Close to the ground a place is an area, not a point: its dot gives way to the photograph.
  const near = clamp((cam.h - 0.03) / 0.03, 0, 1);
  // 1: on the globe; 0: on the flat ground; in between, while one gives way to the other.
  const t = clamp((cam.h - 1.2) / 2.2, 0, 1), P = t > 0 ? projector() : null;
  const k = H / cam.h, kx = k * Math.cos(cam.lat * RAD), far = cam.h > 40;
  const base = EM * clamp(0.2 - 0.075 * Math.log10(cam.h), 0.075, 0.2);
  const dots = new Path2D(), rings = new Path2D(), loud = [], suns = [];
  let hovered = null, picked = null, sx = 0, sxx = 0, sy = 0, sn = 0;
  // Any point of the ground, on the picture (null on the far side of the globe).
  const put = (lon, lat) => {
    let x = 0, y = 0, depth = 1;
    if (P) { const q = projPoint(lon, lat, P); if (!q.vis) return null; x = q.x; y = q.y; depth = q.depth; }
    if (t < 1) { const gx = W / 2 + (((lon - cam.lon + 540) % 360) - 180) * kx, gy = H / 2 - (lat - cam.lat) * k; x = P ? gx + (x - gx) * t : gx; y = P ? gy + (y - gy) * t : gy; }
    return { x, y, depth };
  };
  for (const o of list) {
    const p = o.p;
    let x = 0, y = 0, depth = 1;
    if (P) {
      const q = projPoint(p.lon, p.lat, P);
      if (!q.vis) continue;
      x = q.x; y = q.y; depth = q.depth;
    }
    if (t < 1) {
      const gx = W / 2 + (((p.lon - cam.lon + 540) % 360) - 180) * kx, gy = H / 2 - (p.lat - cam.lat) * k;
      x = P ? gx + (x - gx) * t : gx;
      y = P ? gy + (y - gy) * t : gy;
    }
    const estate = p.kind === "estate";
    if (estate) { sx += x; sxx += x * x; sy += y; sn++; }
    if (x < -30 || y < -30 || x > W + 30 || y > H + 30) continue;
    const r = o.ai ? EM * (o.ai > 1 ? 0.42 : 0.36) : estate ? base * (0.75 + (p.score || 0) / 200) : EM * 0.24;
    const m = { p, x, y, r, ai: o.ai, depth };
    if (p.id === steer.hover) hovered = m;
    if (p.id === steer.pick) picked = m;
    if (near < 0.25) continue;
    marks.push(m);
    if (o.ai) loud.push(m);
    else if (!estate) suns.push(m);
    else if (p.setAside) { rings.moveTo(x + r, y); rings.arc(x, y, r, 0, 7); }
    else { dots.moveTo(x + r, y); dots.arc(x, y, r, 0, 7); }
  }
  // Lettering that stands on the picture (the masthead, the caption, the cards, the base line) keeps
  // its place: no name is written under it, and no cross of the sun grid, which would read as part of it.
  if (now - uiAt > 500) {
    uiAt = now;
    const sb = stage.getBoundingClientRect();
    uiBoxes = [...document.querySelectorAll(".mast > *, .south > *, .col > .verdict, .col > .logsec, #sheet")].filter((el) => !el.hidden && el.offsetWidth).map((el) => { const b = el.getBoundingClientRect(); return [b.left - sb.left - 6, b.top - sb.top - 4, b.width + 12, b.height + 8]; });
  }
  const underText = (x, y) => uiBoxes.some((b) => x > b[0] && x < b[0] + b[2] && y > b[1] && y < b[1] + b[3]);
  fx.save();
  fx.lineJoin = "round";
  fx.textAlign = "left";
  fx.textBaseline = "alphabetic";
  fx.shadowBlur = 0;
  // Where a visit exists: a white diamond frame, around whatever stands there. Visits that would
  // lie on one another are one mark. From roof height down the frame leaves: the roof is the picture.
  // Worked out here and drawn further down, so that no other place's name is written across a frame.
  const seeVisits = visits.length ? clamp((cam.h - 0.007) / 0.004, 0, 1) : 0;
  const frames = new Path2D(), vm = [], vr = EM * 0.62;
  if (seeVisits > 0) {
    const on = [];
    for (const v of visits) {
      const q = Number.isFinite(v.lat) && Number.isFinite(v.lon) ? put(v.lon, v.lat) : null;
      if (q && q.x > -30 && q.y > -30 && q.x < W + 30 && q.y < H + 30) on.push({ v, x: q.x, y: q.y, depth: q.depth });
    }
    for (const g of groupNear(on, vr * 2.1)) {
      const m = { vs: g.items.map((o) => o.v), id: `visit:${visitKey(g.items[0].v)}`, x: g.x, y: g.y, r: vr, depth: g.items[0].depth };
      if (m.id === steer.hover) hovered = m;
      vm.push(m);
      frames.moveTo(m.x, m.y - vr); frames.lineTo(m.x + vr, m.y); frames.lineTo(m.x, m.y + vr); frames.lineTo(m.x - vr, m.y); frames.closePath();
    }
  }
  // Names, the most important first, and only where a name does not sit on one already written.
  const taken = uiBoxes.slice();
  const free = (x, y, w, h) => {
    if (taken.some((b) => x < b[0] + b[2] && x + w > b[0] && y < b[1] + b[3] && y + h > b[1])) return false;
    taken.push([x, y, w, h]);
    return true;
  };
  const cut = (name) => (name.length > 30 ? `${name.slice(0, 28).trim()}…` : name);
  // A name stands to the right of its mark; where the edge of the picture would cut it, to the left.
  // A mark that is itself outside the picture gets no name.
  const named = (m, text, sub, color, size, weight) => {
    if (m.x < 0 || m.y < 0 || m.x > W || m.y > H) return false;
    let gap = m.r + EM * 0.35;
    const w = EM * size * 0.6 * Math.max(text.length, sub ? 9 : 0);
    const right = m.x + gap + w <= W - EM * 0.4;
    if (!right && m.x - gap - w < EM * 0.4) return false;
    // No name is written across a visit's frame. A name that would start inside one (the frame
    // stands on this place, or right beside it) starts at the frame's corner instead; a name that
    // would cross one further along is left out, and the next place gets its turn. The AI's own
    // marks always keep their names.
    if (!m.ai && seeVisits > 0.25) {
      const ty0 = m.y - EM * 0.8, th = EM * (sub ? 1.75 : 0.95);
      const across = (x0) => vm.find((v) => v !== m && x0 < v.x + v.r - 1 && x0 + w > v.x - v.r + 1 && ty0 < v.y + v.r - 1 && ty0 + th > v.y - v.r + 1);
      if (!right) { if (across(m.x - gap - w)) return false; }
      else {
        const v = across(m.x + gap);
        if (v) {
          if (v.x - v.r > m.x + gap + EM) return false;
          gap = v.x + v.r + EM * 0.3 - m.x;
          if (m.x + gap + w > W - EM * 0.4 || across(m.x + gap)) return false;
        }
      }
    }
    if (!free(right ? m.x - m.r : m.x - gap - w - EM * 0.15, m.y - EM * 0.8, w + gap + m.r + EM * 0.15, EM * (sub ? 1.75 : 0.95))) return false;
    const lx = right ? m.x + gap : m.x - gap;
    fx.textAlign = right ? "left" : "right";
    label(fx, text, lx, m.y - EM * 0.08, color, size, weight);
    if (sub) label(fx, sub, lx, m.y + EM * 0.82, `rgba(${CHALK}, .62)`, 0.6, 500, true);
    fx.textAlign = "left";
    return true;
  };
  if (marks.length) {
    fx.globalAlpha = near;
    const edged = base >= EM * 0.115; // a dark edge once a dot is large enough to carry one
    if (edged) { fx.lineWidth = 2.4; fx.strokeStyle = INK; fx.stroke(dots); }
    fx.fillStyle = edged ? `rgb(${CHALK})` : `rgba(${CHALK}, .82)`;
    fx.fill(dots);
    fx.lineWidth = 3.4; fx.strokeStyle = INK; fx.stroke(rings);
    fx.lineWidth = 1.3; fx.strokeStyle = `rgb(${CHALK})`; fx.stroke(rings);
    const arm = EM * 0.26;
    for (const m of suns) {
      if (underText(m.x, m.y)) continue;
      fx.globalAlpha = near * clamp(m.depth * 3, 0.25, 1);
      fx.beginPath(); fx.moveTo(m.x - arm, m.y); fx.lineTo(m.x + arm, m.y); fx.moveTo(m.x, m.y - arm); fx.lineTo(m.x, m.y + arm);
      fx.lineWidth = 3.6; fx.strokeStyle = INK; fx.stroke();
      fx.lineWidth = 1.4; fx.strokeStyle = `rgb(${CHALK})`; fx.stroke();
    }
    const pulse = (now % 1600) / 1600;
    for (const m of loud) {
      fx.globalAlpha = near * clamp(m.depth * 3, 0.25, 1);
      fx.beginPath(); fx.arc(m.x, m.y, m.r + EM * (0.3 + 1.1 * pulse), 0, 7);
      fx.strokeStyle = `rgba(${MARK}, ${0.85 * (1 - pulse)})`; fx.lineWidth = 1.5; fx.stroke();
      fx.beginPath(); fx.arc(m.x, m.y, m.r, 0, 7);
      fx.fillStyle = `rgb(${MARK})`; fx.fill();
      fx.lineWidth = 1.5; fx.strokeStyle = INK; fx.stroke();
    }
    fx.globalAlpha = near;
    for (let i = loud.length - 1; i >= 0; i--) { // the AI's own marks
      const m = loud[i], p = m.p, current = m.ai > 1;
      named(m, cut(shortName(p) || p.name).toUpperCase(), p.yieldKwh ? `${n0(p.yieldKwh)} kWh/kWp` : "", `rgb(${MARK})`, current ? 0.95 : 0.76, current ? 700 : 600);
    }
    // From far away the areas are one cluster: say how many they are, on the side where the sea leaves room.
    if (cam.h > 24 && sn > 1) {
      const tx = `${n0(estateCount)} INDUSTRIAL AREAS FOUND`, w = EM * 0.76 * 0.6 * tx.length;
      const cx = sx / sn, ly = sy / sn, reach = 1.6 * Math.sqrt(Math.max(0, sxx / sn - cx * cx)) + EM * 0.9;
      for (const lx of [cx - reach - w, cx + reach]) {
        if (lx < EM || lx + w > W - EM || ly < EM * 2 || ly > H - EM * 2 || !free(lx, ly - EM * 0.8, w, EM * 0.95)) continue;
        label(fx, tx, lx, ly + EM * 0.28, `rgb(${CHALK})`, 0.76, 600);
        break;
      }
    }
    // The world's sun grid shows its numbers from far away: together they are a sun map of the land.
    // Industrial areas are named once the view is a country's or closer: the best-scored first.
    let names = cam.h <= 6 ? 40 : cam.h <= 24 ? 8 : 0;
    for (let i = marks.length - 1; i >= 0; i--) {
      const m = marks[i], p = m.p;
      if (m.ai) continue;
      if (p.kind !== "estate") {
        if (!far || !p.yieldKwh) continue;
        const tx = `${n0(p.yieldKwh)}`, lx = m.x + m.r + EM * 0.3;
        if (!free(lx - m.r * 2, m.y - EM * 0.5, EM * 0.6 * 0.62 * tx.length + m.r * 2 + EM * 0.4, EM * 0.95)) continue;
        fx.globalAlpha = near * clamp(m.depth * 3, 0.25, 1);
        label(fx, tx, lx, m.y + EM * 0.22, `rgba(${CHALK}, .7)`, 0.62, 500, true);
        continue;
      }
      const full = names > 0 ? shortName(p) : "";
      if (!full) continue; // an area the map does not name stays a dot
      fx.globalAlpha = near;
      if (named(m, cut(full).toUpperCase(), p.yieldKwh && cam.h <= 6 ? `${n0(p.yieldKwh)} kWh/kWp` : "", `rgb(${CHALK})`, 0.76, 600)) names--;
    }
  }
  // The visits' frames, worked out above.
  if (seeVisits > 0) {
    fx.globalAlpha = seeVisits;
    fx.lineWidth = 3.8; fx.strokeStyle = INK; fx.stroke(frames);
    fx.lineWidth = 1.7; fx.strokeStyle = `rgb(${VISIT})`; fx.stroke(frames);
    if (cam.h <= 6) for (const m of vm) named(m, m.vs.length > 1 ? `${m.vs.length} VISITS` : "VISIT", "", `rgb(${VISIT})`, 0.66, 600);
    if (seeVisits > 0.25) marks.push(...vm);
  }
  // The viewer's own marks, in white: a ring on the place under the pointer; a ring with four
  // ticks on the place they chose and, once the camera is down, the window the AI reads there.
  fx.globalAlpha = 1;
  const ring = (m, ticks) => {
    const rr = m.r + EM * 0.34, out = rr + EM * 0.34;
    fx.beginPath(); fx.arc(m.x, m.y, rr, 0, 7);
    if (ticks) for (const [ux, uy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { fx.moveTo(m.x + ux * rr, m.y + uy * rr); fx.lineTo(m.x + ux * out, m.y + uy * out); }
    fx.lineWidth = 3.6; fx.strokeStyle = INK; fx.stroke();
    fx.lineWidth = 1.5; fx.strokeStyle = `rgb(${CHALK})`; fx.stroke();
  };
  if (picked) {
    if (near >= 0.25) ring(picked, true);
    // Not while one roof is the subject: from that close the window is two loose lines across the picture.
    const win = picked.p.kind === "estate" && cam.h < 0.6 && !focus.roofId ? windowOf(picked.p) : null;
    const x0 = win ? W / 2 + (win[0] - cam.lon) * kx : 0, y0 = win ? H / 2 - (win[3] - cam.lat) * k : 0;
    const ww = win ? (win[2] - win[0]) * kx : 0, wh = win ? (win[3] - win[1]) * k : 0;
    if (wh > 36) {
      fx.setLineDash([7, 5]);
      fx.lineWidth = 3.4; fx.strokeStyle = INK; fx.strokeRect(x0, y0, ww, wh);
      fx.lineWidth = 1.3; fx.strokeStyle = `rgb(${CHALK})`; fx.strokeRect(x0, y0, ww, wh);
      fx.setLineDash([]);
      // Its words stand above its top edge; below its bottom edge where the top is out of the
      // picture or under the masthead; nowhere if neither edge can carry them.
      const tx = `${n0(Math.round(((win[3] - win[1]) * M) / 10) * 10)} m window the AI ${picked.p.status === "scanned" ? "read" : "would read"}`;
      const tw = EM * 0.6 * 0.62 * tx.length, lx = clamp(x0, EM * 0.8, Math.max(EM * 0.8, Math.min(x0 + ww, W) - tw - EM * 0.8));
      const spot = [y0 - EM * 0.45, y0 + wh + EM * 1.05].find((y) => y > EM * 1.4 && y < H - EM * 0.8 && !underText(lx + EM, y - EM * 0.3) && !underText(lx + tw, y - EM * 0.3));
      if (spot !== undefined) label(fx, tx, lx, spot, `rgb(${CHALK})`, 0.6, 500, true);
    }
  }
  const shown = hovered && (hovered.vs ? seeVisits > 0.25 : near >= 0.25) ? hovered : null;
  if (shown) ring(shown, false);
  fx.restore();
  hoverTag(shown);
}
// The place under the pointer says what it is, beside the pointer.
const placeNote = (p) => (p.kind !== "estate" ? "A sample of the world's sun grid: the sun is known here, the roofs cannot be read." : p.status === "scanned" ? "The AI scanned this one in this run." : p.status === "chosen" ? "The AI chose this one." : p.setAside ? `Set aside: ${p.setAside}.` : "Not scanned in this run. It can be: open building register, open aerial photos.");
// The strip's two figures from the building register: of the area in view once its buildings are
// on the picture, of every area otherwise. And the legend, shown with the buildings.
let regKey = "";
function renderRegister() {
  if (!inv.index) return;
  const near = cam.h <= SHOW_BELOW, place = near ? viewPlace() : null, here = place ? inv.line(place.id) : null;
  // Until the explorer has found the areas, the register has nothing to say about them.
  const found = estateCount > 0;
  const key = `${here ? here.id : "all"}|${near && inv.areas.size ? 1 : 0}|${found}`;
  if (key === regKey) return;
  regKey = key;
  const t = here || inv.index.totals;
  $("#cBuild").textContent = found ? n0(t.buildings) : "–";
  $("#cOpen").textContent = found ? n0(t.open) : "–";
  $("#kBuild").textContent = here ? "Buildings here, in the register" : found ? `Buildings in the register, ${n0(inv.index.areasRead)} areas` : "Buildings in the register";
  $("#kOpen").textContent = here ? "May take panels, here" : "May take panels";
  $("#legend").hidden = !(near && inv.areas.size);
}
// What the building register holds for an area, read by code before any look (the inventory).
const areaLine = (a) => (a.buildings ? `On the register: ${n0(a.buildings)} ${a.buildings === 1 ? "building" : "buildings"} · ${n0(a.open)} the AI may look at${a.treeRoom ? ` · room for ${n0(a.treeRoom)} trees` : ""}` : "On the register: no building inside this outline.");
let tagKey = "";
function hoverTag(m) {
  const el = $("#placeTag");
  if (!m) { if (!el.hidden) { el.hidden = true; tagKey = ""; } return; }
  if (m.vs) {
    const key = `${m.id}|${m.vs.length}`;
    if (key !== tagKey) {
      tagKey = key;
      const v = m.vs[0], more = m.vs.length - 1;
      const what = v.auto ? "A visit of one roof, built by code from the building register and the aerial photo: the real block in 3D, with the plan drawn on the roof by rule." : "A visit prepared by hand: a 3D model of the real block and eye-level views to walk through. The eye-level views are generated, not photos.";
      el.innerHTML = `<b>${esc(more ? `${m.vs.length} visits here` : v.name)}</b><span>${esc(more ? m.vs.slice(0, 3).map((x) => x.name).join(" · ") + (more > 2 ? ` · and ${more - 2} more` : "") : what)}</span><span class="go">${more ? "Click to come closer" : "Click to go there"}</span>`;
      el.hidden = false;
    }
  } else {
  const p = m.p, estate = p.kind === "estate", read = estate ? inv.line(p.id) : null, key = `${p.id}|${p.status}|${estateCount}|${read ? read.buildings : ""}`;
  if (key !== tagKey) {
    tagKey = key;
    const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
    const facts = [estate ? cap(p.regionName) : "", estate && p.rank ? `rank ${n0(p.rank)} of ${n0(estateCount)}` : "", estate && p.score !== null ? `score ${n0(p.score)} of 100` : "", estate && p.areaHa ? `${n0(p.areaHa)} ha` : "", p.yieldKwh ? `${n0(p.yieldKwh)} kWh/kWp a year` : ""].filter(Boolean).join(" · ");
    el.innerHTML = `<b>${esc(p.name)}</b><span>${esc(facts)}</span>${read ? `<span class="reg">${esc(areaLine(read))}</span>` : ""}<span>${esc(placeNote(p))}</span><span class="go">${read && read.buildings ? "Click to go there and see every building" : "Click to go there"}</span>`;
    el.hidden = false;
  }
  }
  const onLeft = m.x > W - EM * 24;
  el.style.left = `${onLeft ? m.x - m.r - EM * 0.9 : m.x + m.r + EM * 0.9}px`;
  el.style.top = `${clamp(m.y, EM * 4, H - EM * 4)}px`;
  el.style.transform = `translate(${onLeft ? "-100%" : "0"}, -50%)`;
}

// ---------- aerial photo layers on the ground ----------
const layers = [];
// How many photographs of each kind stay on the ground: the ones used longest ago leave first.
const KEEP = [["roof:", 5], ["around:", 5], ["view:", 8], ["metro:", 6], ["town:", 6], ["district:", 6]];
let layerSeq = 0;
function addLayer(key, bbox, url, credit, fallback = null, askH = 0) {
  if (!url) return;
  const had = layers.find((l) => l.key === key);
  if (had) { had.seq = ++layerSeq; return; } // still wanted: it stays among the latest
  const el = new Image();
  const L = { key, bbox, hDeg: bbox[3] - bbox[1], el, ready: false, shownAt: 0, credit, op: -1, seq: ++layerSeq, askH };
  el.alt = "";
  el.decoding = "async";
  el.referrerPolicy = "no-referrer";
  el.addEventListener("load", () => { L.ready = true; L.nw = el.naturalWidth; L.nh = el.naturalHeight; L.shownAt = performance.now(); });
  el.addEventListener("error", () => {
    if (fallback) { el.src = fallback; fallback = null; }
    // A photo service now and then answers with an error for one request, and its cache then repeats
    // that error for the same address: ask once more, spelled with one more (ignored) parameter.
    else if (!L.again && /^https:/.test(url)) { L.again = true; setTimeout(() => { el.src = `${url}&TRY=${Date.now().toString(36)}`; }, 1500); }
    else L.failed = true;
  });
  el.src = url;
  const before = layers.findIndex((l) => l.hDeg < L.hDeg);
  if (before < 0) { layers.push(L); ground.append(el); } else { ground.insertBefore(el, layers[before].el); layers.splice(before, 0, L); }
  // The list is kept from the widest photo to the closest, so "oldest" is asked of each photo itself.
  for (const [kind, keep] of KEEP) {
    const mine = layers.filter((l) => l.key.startsWith(kind)).sort((a, b) => a.seq - b.seq);
    for (const old of mine.slice(0, Math.max(0, mine.length - keep))) { old.el.remove(); layers.splice(layers.indexOf(old), 1); }
  }
}
const VIGENT = "ICGC orthophoto of Catalonia, 2025 flight (Institut Cartografic i Geologic de Catalunya, CC BY 4.0)";
// Where a photo service has nothing (open sea, across a border) it paints this colour: the night
// screen's own, instead of a white block.
const NIGHT = "0A0C0F";
const siteRoofs = (place) => (state?.roofs || []).filter((r) => r.bbox && (r.placeId === place.id || (!r.placeId && Math.abs(r.lat - place.lat) < 0.1 && Math.abs(r.lon - place.lon) < 0.1)));
function siteBbox(place) {
  const rs = siteRoofs(place);
  // The roofs themselves when there are some: they are what is drawn. The place's own window otherwise.
  return rs.length ? [Math.min(...rs.map((r) => r.bbox[0])), Math.min(...rs.map((r) => r.bbox[1])), Math.max(...rs.map((r) => r.bbox[2])), Math.max(...rs.map((r) => r.bbox[3]))] : place.bbox || null;
}
// Where the place really is on the ground: the middle of its scanned roofs once there are some
// (in a rehearsal on fixtures the buildings are not where the place's name says).
function siteCentre(place) {
  const sb = siteBbox(place);
  return sb ? { lon: (sb[0] + sb[2]) / 2, lat: (sb[1] + sb[3]) / 2 } : { lon: place.lon, lat: place.lat };
}
const PNOA_VIEW = "PNOA orthophotos and Sentinel-2 imagery (Sistema Cartografico Nacional, IGN Spain, CC BY 4.0 scne.es)";
// The whole territory a photo service covers, cut out along its borders (the services return
// nothing outside it). Asked as soon as the first areas are known: it takes a few seconds to arrive.
function ensureLand(svc, lon) {
  if (svc === "pnoa") {
    if (!POLICY.pnoa) return;
    const canaries = lon < -12;
    const land = canaries ? [-18.4, 27.4, -13.2, 29.6] : [-9.7, 35.7, 4.7, 44.0];
    addLayer(canaries ? "canaries" : "spain", land, wmsUrl(land, 1280, canaries ? 616 : 963, { service: "pnoa", png: true }), PNOA_VIEW);
  } else if (POLICY.icgc) {
    const cat = [0.1, 40.45, 3.4, 42.95];
    addLayer("cat", cat, wmsUrl(cat, 768, 779, { layer: "ortofoto_color_vigent", png: true }), VIGENT);
  }
}
// Context photos around a place, straight from the open photo service of its region (no key):
// the ICGC for Catalonia, the national PNOA service for the rest of Spain.
function ensureSite(place) {
  const at = place && siteCentre(place);
  const svc = place?.photoService || "icgc";
  if (!place || !photoOk(svc, at.lon, at.lat)) return;
  const here = [at.lon, at.lat, at.lon, at.lat];
  const V = svc === "pnoa" ? { service: "pnoa", bg: NIGHT } : { layer: "ortofoto_color_vigent", bg: NIGHT }, credit = svc === "pnoa" ? PNOA_VIEW : VIGENT;
  ensureLand(svc, at.lon);
  const metro = fitBbox(here, 1.5, 0, 62000);
  addLayer(`metro:${place.id}`, metro, wmsUrl(metro, 1080, 720, { ...V, png: true }), credit);
  const town = fitBbox(here, 1.5, 0, 9000);
  addLayer(`town:${place.id}`, town, wmsUrl(town, 1280, 853, V), credit);
  const sb = siteBbox(place);
  if (sb) {
    const district = fitBbox(sb, 1.5, 0.3, 1400);
    addLayer(`district:${place.id}`, district, wmsUrl(district, 1440, 960, V), credit);
  }
}
function ensureRoof(roof) {
  const im = roof?.image;
  if (!im?.url) return;
  const credit = creditText(im).replace(/^Photo: /, "");
  addLayer(`roof:${roof.id}`, im.bbox, im.url, credit, im.fallback);
  // The picture fills the screen, which shows more ground than the roof's own photo covers. Ask the
  // same map service for the whole view at the same sharpness, so no seam shows around the roof.
  const c = roofCam(roof);
  if (!W || !photoOk(im.service, c.lon, c.lat)) return;
  const cos = Math.cos(c.lat * RAD), hw = ((c.h * aspect()) / cos / 2) * 1.14, hh = (c.h / 2) * 1.14;
  const b = [c.lon - hw, c.lat - hh, c.lon + hw, c.lat + hh];
  addLayer(`around:${roof.id}`, b, wmsUrl(b, 1600, Math.round((1600 * hh) / (hw * cos)), { service: im.service, bg: NIGHT }), credit);
}
// While the viewer steers, the ground wherever they stop gets its own photograph: one request to
// the open photo service of that territory (no key), sized to the picture, and only if no photo
// already on the ground covers the view sharply enough. Returns false when it should be asked again.
function ensureView(c) {
  if (!W || c.h > 12) return true;
  // The national photos cover every region, Catalonia included, so one service serves any view.
  if (!photoOk("pnoa", c.lon, c.lat)) return true;
  ensureLand("pnoa", c.lon);
  if (c.h > 2.6) return true; // from this far the picture of the whole territory is sharp enough
  const have = layers.filter((L) => !L.failed).map((L) => ({ bbox: L.bbox, hDeg: L.hDeg, px: L.nh || L.askH }));
  if (viewCovered(have, c, W, H)) return true;
  if (layers.filter((L) => L.key.startsWith("view:") && !L.ready && !L.failed).length >= 2) return false;
  const b = viewBox(c, W, H, 1.5), wpx = Math.min(2400, Math.round(W * 1.5)), hpx = Math.round((wpx * H) / W);
  addLayer(`view:${b.map((v) => v.toFixed(5)).join(",")}`, b, wmsUrl(b, wpx, hpx, { service: "pnoa", bg: NIGHT }), PNOA_VIEW, null, hpx);
  return true;
}
let creditNow = "", onPhoto = false;
function placeLayers(now) {
  const k = H / cam.h, kx = k * Math.cos(cam.lat * RAD);
  let top = null;
  for (const L of layers) {
    if (!L.ready) continue;
    const x = W / 2 + (L.bbox[0] - cam.lon) * kx, y = H / 2 - (L.bbox[3] - cam.lat) * k;
    const w = (L.bbox[2] - L.bbox[0]) * kx, h = L.hDeg * k;
    const ratio = L.hDeg / cam.h;
    const on = ratio > 0.16 && ratio < 48 && x < W && y < H && x + w > 0 && y + h > 0;
    const op = on ? clamp((ratio - 0.16) / 0.34, 0, 1) * clamp((now - L.shownAt) / 700, 0, 1) : 0;
    if (op > 0) {
      L.el.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) scale(${(w / L.nw).toFixed(5)}, ${(h / L.nh).toFixed(5)})`;
      if (op > 0.55 && x < W / 2 && y < H / 2 && x + w > W / 2 && y + h > H / 2) top = L;
    }
    if (op !== L.op) L.el.style.opacity = L.op = op;
  }
  const lvl = levelOf(cam.h), vb = viewBox(cam, W, H);
  const outlines = lvl >= 2 && cam.h < 0.6 && state?.roofs.some((r) => r.bbox && r.bbox[0] < vb[2] && r.bbox[2] > vb[0] && r.bbox[1] < vb[3] && r.bbox[3] > vb[1]) ? "Outlines: Spanish cadastre, INSPIRE buildings" : "";
  const text = top ? `Photo: ${top.credit}${outlines ? ` · ${outlines}` : ""}` : cam.h > 1.2 ? [worldSource, state?.places.some((p) => p.kind === "estate") ? "Industrial areas: © OpenStreetMap contributors" : ""].filter(Boolean).join(" · ") : `${outlines ? `${outlines} · ` : ""}No aerial photo loaded for this view`;
  if (text !== creditNow) { creditNow = text; $("#credit").textContent = text; $("#credit").hidden = !text; }
  // Over a photo the heads-up words get a dark plate (see orbit.css): bright roofs would wash them out.
  if (!!top !== onPhoto) { onPhoto = !!top; document.body.classList.toggle("onphoto", onPhoto); }
}

// ---------- cadastre outlines and the blocks of panels ----------
let anchor = null, geoKey = "", geoTint = "";
const seen = new Set(), seenPanels = new Set();
const cls = (s) => String(s).replace(/[^a-z_]/gi, "");
function renderGeo() {
  const roofs = (state?.roofs || []).filter((r) => r.rings.length);
  const key = roofs.map((r) => `${r.id}:${r.status}:${r.cardStatus}:${r.estimate ? 1 : 0}`).join("|") + `#${focus.roofId}#${visits.length}`;
  if (key === geoKey) return;
  geoKey = key;
  if (!roofs.length) { geoG.innerHTML = ""; geoDefs.innerHTML = ""; return; }
  if (!anchor || Math.abs(anchor.lat - roofs[0].lat) > 1 || Math.abs(anchor.lon - roofs[0].lon) > 1) anchor = { lon: roofs[0].lon, lat: roofs[0].lat, mLon: mPerDegLon(roofs[0].lat) };
  const pt = ([lon, lat]) => `${((lon - anchor.lon) * anchor.mLon).toFixed(1)},${(-(lat - anchor.lat) * M).toFixed(1)}`;
  let shapes = "", panels = "";
  roofs.forEach((r) => {
    const d = r.rings.map((ring) => `M${ring.map(pt).join("L")}Z`).join("");
    const st = ["proposed", "awaiting_approval", "approved", "exported"].includes(r.status) || r.cardId ? "proposed" : cls(r.status) || "candidate";
    // The same whole blocks as on the card and in the visit (planOf), never a pattern cut at the edge.
    const plan = r.estimate && st !== "skipped" ? planOf(r) : null;
    const tone = toneOf(r, !!plan?.blocks?.length);
    shapes += `<path class="b s-${st}${tone}${r.id === focus.roofId ? " focus" : ""}${seen.has(r.id) ? "" : " fresh"}" d="${d}" vector-effect="non-scaling-stroke"/>`;
    seen.add(r.id);
    if (plan?.blocks?.length) {
      const pp = planPaths(plan, pt);
      panels += `<g${seenPanels.has(r.id) ? "" : ' class="pfresh"'}><path class="pn" d="${pp.blocks}"/><path class="pj" d="${pp.joints}"/></g>`;
      seenPanels.add(r.id);
    }
  });
  geoDefs.innerHTML = "";
  geoG.innerHTML = `${shapes}<g id="geoPanels">${panels}</g>`;
}
function placeGeo() {
  const show = cam.h < 0.6 && anchor;
  geo.style.display = show ? "" : "none";
  if (!show) return;
  const k = H / cam.h, kx = k * Math.cos(cam.lat * RAD);
  const sx = kx / anchor.mLon, sy = k / M;
  geoG.setAttribute("transform", `matrix(${sx} 0 0 ${sy} ${W / 2 + (anchor.lon - cam.lon) * kx} ${H / 2 - (anchor.lat - cam.lat) * k})`);
  geo.style.opacity = clamp((0.6 - cam.h) / 0.45, 0, 1);
  // From far away a roof with panels is a filled shape; once its blocks can be told apart, the fill leaves.
  const tint = (clamp((1.7 - sy) / 1.1, 0, 1) * 0.62).toFixed(2);
  if (tint !== geoTint) { geoTint = tint; geo.style.setProperty("--tint", tint); }
  const gp = geoG.lastElementChild;
  if (gp) gp.style.display = sy > 0.9 ? "" : "none"; // panels only when a block is at least a few pixels
}

// ---------- heads-up display ----------
let hudKey = "";
// Which visits exist (see /visit). Read at the start and again when the run builds one; the screen
// works the same without them.
let visits = [], allVisits = [];
// The visit of one roof, if it has one: a visit names its roof by the campaign's id or by the register's reference.
const visitOfRoof = (r) => visits.find((v) => v.roofId && (v.roofId === r.id || v.roofId === r.ref)) || null;
// Pink: the AI put panels on this roof. Yellow: and its visit can be opened.
function toneOf(r, hasPlan) {
  const v = visitOfRoof(r);
  return v && (!v.auto || hasPlan) ? " visit" : hasPlan ? " plan" : "";
}
// Which visits can be opened now. A visit built by code belongs to a card of the campaign: the
// runner builds it while that card waits for a person, so a card still being written has none yet,
// and in the replay of the sample run it comes when the replay gets there, like everything else
// the run made. A visit prepared by hand is there whatever the campaign does.
function openVisits() {
  const roofs = new Map((state?.roofs || []).map((r) => [r.id, r]));
  const open = allVisits.filter((v) => {
    if (!v.auto) return true;
    const r = roofs.get(v.roofId);
    return r ? !!r.cardStatus && r.cardStatus !== "proposed" : !isDemo;
  });
  if (open.length === visits.length && open.every((v, i) => v === visits[i])) return;
  visits = open;
  hudKey = "";
}
const loadVisits = () => fetch("/assets/orbit/visit/index.json", { cache: "no-cache" }).then((r) => (r.ok ? r.json() : null)).then((v) => {
  allVisits = Array.isArray(v?.sites) ? v.sites : [];
  openVisits();
  // A visit prepared by hand names a building of the register: the inventory draws that one yellow.
  look.marked = new Map(allVisits.filter((x) => !x.auto && /^[0-9A-Z]{14}$/.test(String(x.roofId || ""))).map((x) => [x.roofId, "visit"]));
  renderGeo();
}).catch(() => {});
loadVisits();
function fmtSpan() {
  if (cam.h > 100) return "Earth · 12,742 km across";
  const km = cam.h * 111.32 * aspect();
  return `view about ${km >= 100 ? `${n0(Math.round(km / 10) * 10)} km` : km >= 10 ? `${n0(km)} km` : km >= 1 ? `${km.toFixed(1)} km` : `${n0(Math.round(km * 100) * 10)} m`} across`;
}
// The place the picture is about: the AI's while it has the camera. While the viewer steers: the
// one they chose, or else the nearest one in view once the camera is down (about 65 km of ground
// in the picture's height, or less).
let vpKey = "", vpHit = null;
function viewPlace() {
  if (!steer.on) return findPlace(focus.placeId);
  const own = findPlace(steer.pick);
  if (own || cam.h > 0.6) return own; // from higher up the picture is about a country, not one place
  const key = `${cam.lon.toFixed(4)}|${cam.lat.toFixed(4)}|${cam.h.toPrecision(3)}|${state?.places?.length || 0}`;
  if (key !== vpKey) { vpKey = key; vpHit = placeInView(state?.places || [], cam, aspect()); }
  return vpHit;
}
const GLYPH = {
  dot: '<svg viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="3.4" fill="currentColor"/></svg>',
  ring: '<svg viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="3" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>',
  cross: '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M5 .8v8.4M.8 5h8.4" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>',
  diamond: '<svg viewBox="0 0 10 10" aria-hidden="true"><path d="M5 .9 9.1 5 5 9.1.9 5z" fill="none" stroke="currentColor" stroke-width="1.4"/></svg>',
};
let lvKey = "", foundKey = "", chosenKey = "", linksKey = "~";
// The place the viewer chose, in the column: what the explorer knows about it.
function renderChosen() {
  const el = $("#chosen");
  const p = steer.on && !focus.roofId ? findPlace(steer.pick) : null;
  const key = p ? `${p.id}|${p.status}|${estateCount}` : "";
  if (key === chosenKey) return;
  chosenKey = key;
  el.hidden = !p;
  if (!p) return;
  const estate = p.kind === "estate";
  const rows = [
    estate && p.regionName ? ["Region", p.regionName.replace(/^the /, "")] : null,
    estate && p.rank ? ["Rank by sun and size", `${n0(p.rank)} of ${n0(estateCount)}`] : null,
    p.score !== null ? ["Score", `${n0(p.score)} of 100`] : null,
    estate && p.areaHa ? ["Size", `${n0(p.areaHa)} ha`] : null,
    p.yieldKwh ? ["Sun", `${n0(p.yieldKwh)} kWh/kWp a year`] : null,
    estate && p.roofsSeen !== null ? ["Large roofs at its centre", n0(p.roofsSeen)] : null,
  ].filter(Boolean);
  el.innerHTML = `<h2 class="h">Place you chose</h2><p class="pname">${esc(p.name)}</p><dl class="kv">${rows.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join("")}</dl><p class="reason">${esc(placeNote(p))}</p>`;
}
function hud() {
  const lvl = levelOf(cam.h), span = fmtSpan();
  const place = viewPlace();
  // While the viewer steers, the country named is the one under the middle of the picture.
  let country = focus.country?.name || "";
  if (steer.on) {
    const cell = cam.h / 20, ck = `${Math.round(cam.lon / cell)}|${Math.round(cam.lat / cell)}|${lvl}|${world.length}`;
    if (ck !== steer.countryKey) { steer.countryKey = ck; steer.country = lvl >= 1 ? countryAt(cam.lon, cam.lat)?.country || null : null; }
    country = steer.country?.name || "";
  }
  const ps = state?.places || [];
  const roof = state?.roofs.find((r) => r.id === focus.roofId) || null;
  const marked = cam.h > 0.045; // the places' marks are on the picture (see drawPlaces)
  // A photograph of the view the viewer stopped on takes the photo service two to ten seconds.
  const coming = steer.on && layers.some((L) => L.key.startsWith("view:") && !L.ready && !L.failed);
  const key = `${lvl}|${span}|${country}|${place?.id || ""}|${place?.pass?.datetime || ""}|${focus.roofId}|${visits.length}|${steer.on}|${steer.pick}|${ps.length}|${estateCount}|${marked}|${coming}|${steer.on && steer.visit.length ? `${steer.visit.join(",")}@${cam.lon.toFixed(4)},${cam.lat.toFixed(4)}` : ""}`;
  if (key === hudKey) return;
  hudKey = key;
  const pass = lvl >= 2 && place?.pass ? `Latest satellite pass here: ${place.pass.source ? place.pass.source.split(" via ")[0] : "Sentinel-2"}, ${place.pass.datetime.slice(0, 10)}${place.pass.cloud === null ? "" : `, ${Math.round(place.pass.cloud)}% cloud`}` : "";
  $("#pass").textContent = pass;
  $("#pass").hidden = !pass;
  // Where the camera is, coarse to fine. A level that has somewhere to go is also the way there.
  // An island the small world map does not draw has no country outline: name the place's own region then.
  const names = ["World", country || (place?.regionName || "").replace(/^the /, "") || "Country", place ? shortName(place) || "Unnamed area" : "Town", "One roof"];
  const can = [true, !!(country || place || estateCount), !!place, !!roof];
  // While the viewer steers, "here" stops at the last level there is something to name: no place
  // is "here" from 300 km up, and no roof before one is chosen.
  const here = steer.on ? Math.min(lvl, roof ? 3 : place ? 2 : 1) : lvl;
  const lk = `${here}|${names.join("|")}|${can.join("")}`;
  if (lk !== lvKey) {
    lvKey = lk;
    $("#levels").innerHTML = names.map((n, i) => `<li class="${i === here ? "now" : i < here ? "done" : ""}"><span${can[i] ? ` role="button" tabindex="0" data-level="${i}"` : ""}>${esc(n)}</span></li>`).join("");
  }
  // What the marks on the picture are, and how many.
  let areas = 0, aside = 0, suns = 0, scanned = 0;
  for (const p of ps) {
    if (p.kind === "sun") suns++;
    else if (p.kind === "estate") { if (p.setAside) aside++; else areas++; if (p.status === "scanned") scanned++; }
  }
  const fk = `${areas}|${aside}|${suns}|${scanned}|${marked}|${visits.length}`;
  if (fk !== foundKey) {
    foundKey = fk;
    const el = $("#found");
    el.hidden = !marked || !(areas + aside + suns + visits.length);
    el.innerHTML = [
      areas ? `<span>${GLYPH.dot}${esc(n0(areas))} industrial area${areas === 1 ? "" : "s"} to search</span>` : "",
      aside ? `<span>${GLYPH.ring}${esc(n0(aside))} set aside</span>` : "",
      suns ? `<span>${GLYPH.cross}${esc(n0(suns))} sun samples</span>` : "",
      scanned ? `<span class="ai">${GLYPH.dot}${esc(n0(scanned))} scanned by the AI</span>` : "",
      visits.length ? `<span class="vis">${GLYPH.diamond}${esc(n0(visits.length))} visit${visits.length === 1 ? "" : "s"} to open</span>` : "",
    ].join("");
  }
  // Who has the camera.
  $("#steerNote").textContent = steer.on ? "You have the camera." : "The AI has the camera. Drag the picture to look for yourself.";
  $("#steerNote").hidden = !steer.on && !marked;
  $("#followBtn").hidden = !steer.on;
  renderChosen();
  // Offer the visits there are where the camera is: the roof's own, the ones the viewer went to by
  // their mark, the one prepared by hand for this place. The words say which is which.
  // A roof the viewer chose has its sheet open, and the sheet carries its visit: it is not offered twice.
  const offers = visitLinks({ visits, lvl, roof: steer.on ? null : roof, place, chosen: steer.on ? steer.visit : [], cam, W, H });
  const vk = offers.map((o) => `${visitKey(o.v)}>${o.text}`).join("|");
  if (vk !== linksKey) {
    linksKey = vk;
    const box = $("#visitLinks");
    box.hidden = !offers.length;
    box.innerHTML = offers.map((o, i) => {
      const q = new URLSearchParams();
      if (o.v.id) q.set("site", o.v.id);
      if (FORCE_DEMO) q.set("demo", "1");
      return `<a class="btn${i ? "" : " solid"}" href="/visit${q.size ? `?${esc(q.toString())}` : ""}">${esc(o.text)} <span aria-hidden="true">&rarr;</span></a>`;
    }).join("");
  }
  $("#span").textContent = coming ? `${span} · a sharper photo is loading` : span;
  // A real scale bar: the longest round length that fits in about a sixth of the picture.
  const sc = $("#scale");
  sc.hidden = cam.h > 2.2;
  if (!sc.hidden) {
    // A sixth of a wide picture; on a narrow one that is too short for its three numbers, so up to a third.
    const sb = scaleBar(cam.h * M * aspect(), { share: clamp((EM * 8.5) / W, 0.17, 0.34) });
    sc.style.width = `${(sb.frac * W).toFixed(0)}px`;
    sc.querySelectorAll("b").forEach((b, i) => (b.textContent = sb.labels[i]));
  }
}

// ---------- the map frame: coordinates along the edges, drawn every frame ----------
const ARC = [0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 18000, 36000]; // tick steps, in seconds of arc
function drawFrame(now) {
  fx.clearRect(0, 0, W, H);
  drawPlaces(now);
  const a = clamp((2.4 - cam.h) / 1.1, 0, 1); // a globe has no neatline: the frame arrives with the first photographs
  if (a <= 0) return;
  const k = H / cam.h, kx = k * Math.cos(cam.lat * RAD);
  const lonSpan = W / kx, latSpan = cam.h;
  const step = (span, n) => ARC.find((s) => (span * 3600) / s <= n) || ARC[ARC.length - 1];
  const sLon = step(lonSpan, 7) / 3600, sLat = step(latSpan, 5) / 3600;
  const places = Math.min(sLon, sLat) * 3600 < 1 ? 1 : 0;
  const px = Math.max(9, Math.round(EM * 0.6)), t = EM * 0.55;
  fx.globalAlpha = a;
  fx.font = `500 ${px}px "IBM Plex Mono", ui-monospace, monospace`;
  fx.fillStyle = fx.strokeStyle = `rgb(${CHALK})`;
  fx.lineWidth = 1;
  fx.shadowColor = "rgba(0, 0, 0, .9)";
  fx.shadowBlur = 4;
  fx.beginPath();
  fx.textAlign = "center";
  for (let lon = Math.ceil((cam.lon - lonSpan / 2) / sLon) * sLon; lon < cam.lon + lonSpan / 2; lon += sLon) {
    const x = Math.round(W / 2 + (lon - cam.lon) * kx) + 0.5;
    if (x < EM * 7 || x > W - EM * 4) continue;
    fx.moveTo(x, 0); fx.lineTo(x, t); fx.moveTo(x, H); fx.lineTo(x, H - t);
    const text = dms(lon, "lon", places);
    fx.textBaseline = "top"; fx.fillText(text, x, t + 3);
    fx.textBaseline = "bottom"; fx.fillText(text, x, H - t - 3);
  }
  fx.textBaseline = "middle";
  for (let lat = Math.ceil((cam.lat - latSpan / 2) / sLat) * sLat; lat < cam.lat + latSpan / 2; lat += sLat) {
    const y = Math.round(H / 2 - (lat - cam.lat) * k) + 0.5;
    if (y < EM * 2.4 || y > H - EM * 2.4) continue;
    fx.moveTo(0, y); fx.lineTo(t, y); fx.moveTo(W, y); fx.lineTo(W - t, y);
    const text = dms(lat, "lat", places);
    fx.textAlign = "left"; fx.fillText(text, t + 4, y);
    fx.textAlign = "right"; fx.fillText(text, W - t - 4, y);
  }
  // corner crosses, like the register marks of a printed sheet
  for (const [x, y] of [[t + 1.5, t + 1.5], [W - t - 1.5, t + 1.5], [t + 1.5, H - t - 1.5], [W - t - 1.5, H - t - 1.5]]) { fx.moveTo(x - t * 0.7, y); fx.lineTo(x + t * 0.7, y); fx.moveTo(x, y - t * 0.7); fx.lineTo(x, y + t * 0.7); }
  fx.stroke();
  // The line from the building in view to its sheet: the same for a roof of the AI's and for any other.
  const sheet = $("#sheet");
  const subj = sheet.hidden || flight ? null : sheetSubject();
  if (subj && cam.h < SHOW_BELOW) {
    const rb = subj.roof ? subj.roof.image?.bbox || subj.roof.bbox : null;
    const at = look.pick ? [look.pick.centroid[1], look.pick.centroid[0]] : rb ? [(rb[0] + rb[2]) / 2, (rb[1] + rb[3]) / 2] : subj.b.centroid ? [subj.b.centroid[1], subj.b.centroid[0]] : null;
    const sb = stage.getBoundingClientRect(), r = sheet.getBoundingClientRect();
    const beside = r.left - sb.left > W * 0.4 && r.top - sb.top < H; // the sheet stands on the map, to the right
    if (at && beside) {
      const bx = W / 2 + (at[0] - cam.lon) * kx, by = H / 2 - (at[1] - cam.lat) * k;
      const tx = r.left - sb.left, ty = clamp(by, r.top - sb.top + EM, r.bottom - sb.top - EM);
      if (bx > 0 && by > 0 && bx < tx - 4 && by < H) {
        fx.beginPath(); fx.moveTo(bx, by); fx.lineTo(Math.max(bx, tx - EM * 2), ty); fx.lineTo(tx, ty); fx.stroke();
        fx.beginPath(); fx.arc(bx, by, 3, 0, 7); fx.fill();
      }
    }
  }
  fx.shadowBlur = 0;
  fx.globalAlpha = 1;
}
function say(e) {
  const el = $("#why");
  el.hidden = false;
  el.className = `why ${["skip", "error", "askguard"].includes(e.cls) ? "guard" : ""}`;
  el.innerHTML = `<span class="label">${esc(e.actor || "explorer")}</span><span class="txt">${esc(e.summary)}</span>`;
}

// ---------- the director: turns events into camera moves ----------
const shots = [];
let playing = false, lastShotKey = "";
const findRoof = (ref) => (ref ? state?.roofs.find((r) => r.id === ref || r.ref === ref || r.cardId === ref) || (state?.cards.find((c) => c.id === ref) && state.roofs.find((r) => r.id === state.cards.find((c) => c.id === ref).roofId)) : null) || null;
const findPlace = (ref) => (ref ? state?.places.find((p) => p.id === ref) : null) || null;
const currentPlace = () => findPlace(focus.placeId) || findPlace(state?.campaign.placeId) || state?.places.find((p) => p.status === "scanned" || p.status === "chosen") || null;
// The arithmetic is storyCam in steer.js, where the tests can reach it.
const tourCam = (place, region = false) => storyCam(state?.places || [], place, { region, fallbackLon: cam.lon });
function countryCam(place) {
  const c = countryAt(place.lon, place.lat);
  focus.country = c?.country || null;
  if (!c) return { lon: place.lon - 2.5, lat: place.lat - 1, h: 13 };
  const cc = camFor(c.ring.bbox, 1.3, 5);
  return { ...cc, h: clamp(cc.h, 5, 34) };
}
function roofCam(roof) {
  // Frame the photo itself with room around it for the lettering that sits on the picture.
  const b = roof.image?.bbox || (roof.bbox ? fitBbox(roof.bbox) : null);
  if (!b) return { lon: roof.lon, lat: roof.lat, h: 0.002 };
  const lat = (b[1] + b[3]) / 2, cos = Math.cos(lat * RAD), a = aspect();
  const h = Math.max((b[3] - b[1]) * 1.42, ((b[2] - b[0]) * cos) / (a * 0.62));
  return { lon: (b[0] + b[2]) / 2, lat: lat - h * 0.03, h };
}
function districtCam(place) {
  const sb = siteBbox(place);
  return sb ? camFor(sb, 1.3, 0.004) : { lon: place.lon, lat: place.lat, h: 0.012 };
}
// Never jump from the globe straight onto a roof: stop at the country and at the town on the way.
function* descent(place, finalLevel) {
  const at = siteCentre(place);
  if (levelOf(cam.h) < 1) yield { cam: countryCam(at), dwell: 1300 };
  else if (!focus.country) focus.country = countryAt(at.lon, at.lat)?.country || null;
  if (levelOf(cam.h) < 2 || cam.h > 0.5) yield { cam: { lon: at.lon, lat: at.lat, h: 0.3 }, dwell: finalLevel > 2 ? 900 : 1200 };
}
async function runShot(s) {
  const hurry = shots.length > 4 ? 0.45 : 1;
  // The viewer's hand comes first: once they hold the camera, the story no longer flies it.
  const go = async (c, dwell) => { if (steer.on) return; await fly(c, { speed: hurry < 1 ? 1.6 : 1 }); if (!steer.on) await sleep(dwell * hurry); };
  const roof = findRoof(s.roofId), place = findPlace(s.placeId) || (roof && findPlace(roof.placeId)) || (s.t !== "look" ? currentPlace() : null);
  if (s.e && !(s.t === "roof" && !roof)) say(s.e);
  if (steer.on) {
    // The AI's words still arrive and its pink marks still follow it (the place it looks at, the
    // one it chose, its country); the picture, and the roof in the column, stay the viewer's.
    if (s.t === "world") Object.assign(focus, { tourId: "", placeId: "", country: null });
    else if (s.t === "look" || s.t === "overview") focus.tourId = s.t === "look" && place ? place.id : "";
    else if (place) {
      const at = siteCentre(place);
      Object.assign(focus, { tourId: "", placeId: place.id, country: countryAt(at.lon, at.lat)?.country || focus.country });
    }
    return;
  }
  if (s.t === "world") {
    Object.assign(focus, { roofId: "", tourId: "", placeId: "", country: null });
    renderGeo();
    return go({ lon: tourCam(null).lon, lat: 24, h: 127 }, 1200);
  }
  if (s.t === "look" || s.t === "overview") {
    focus.roofId = ""; focus.tourId = s.t === "look" && place ? place.id : "";
    return go(tourCam(s.t === "look" ? place : null, !!s.region), s.t === "look" ? 650 : 1500);
  }
  if (!place && !roof) return;
  const site = place || { id: "", name: "", lon: roof.lon, lat: roof.lat };
  focus.tourId = "";
  focus.placeId = site.id;
  ensureSite(site);
  if (s.t === "site" || s.t === "pullback") {
    focus.roofId = "";
    renderGeo();
    for (const leg of descent(site, 2)) await go(leg.cam, leg.dwell);
    if (steer.on) return;
    ensureSite(site);
    return go(districtCam(site), s.t === "site" ? 2200 : 1500);
  }
  if (s.t === "roof" && roof) {
    ensureRoof(roof);
    for (const leg of descent(site, 3)) await go(leg.cam, leg.dwell);
    if (steer.on) return;
    focus.roofId = roof.id;
    renderGeo();
    return go(roofCam(roof), 1500);
  }
}
async function play() {
  if (playing) return;
  playing = true;
  while (shots.length) {
    if (shots.length > 9) { const i = shots.findIndex((x) => x.t === "look"); shots.splice(i >= 0 ? i : 0, 1); continue; }
    const s = shots.shift();
    try { await runShot(s); } catch (err) { console.error("shot failed", err); }
    if (steer.on) steer.pending = s; // where the story was, for when the viewer hands the camera back
  }
  playing = false;
}
function shoot(s) {
  const key = `${s.t}:${s.roofId || s.placeId || ""}`;
  // Several events about the same roof in a row: stay there, just change the caption.
  if (key === lastShotKey && s.t === "roof" && !shots.length && !flight && focus.roofId === s.roofId) { if (s.e) say(s.e); return; } // a look with no event (the page opening on a run) has nothing to say
  lastShotKey = key;
  shots.push(s);
  play();
}
function direct(e) {
  const roof = findRoof(e.ref), place = findPlace(e.ref);
  if (e.cls === "start") shoot({ t: "world", e });
  // A line about no one place: the globe, or, for the line that says the industrial areas were
  // found and ranked, all of them in one picture.
  else if (e.cls === "place") shoot(place ? { t: "look", placeId: place.id, e } : { t: "overview", region: /rank/.test(e.kind), e });
  else if (["scan", "choose", "country"].includes(e.cls)) shoot({ t: "site", placeId: place?.id || roof?.placeId || "", e });
  else if (["inspect", "estimate", "card"].includes(e.cls) && roof) shoot({ t: "roof", roofId: roof.id, e });
  else if (e.cls === "skip" && roof?.inspection) shoot({ t: "roof", roofId: roof.id, e }); // roofs set aside at the scan are only logged
  else if (["request", "approval", "export"].includes(e.cls)) shoot({ t: "pullback", e });
  else if (e.kind === "visit_built" && roof) shoot({ t: "roof", roofId: roof.id, e }); // go and stand over the roof that can now be visited
  else if (e.cls === "error" || e.cls === "ask" || e.cls === "askguard") say(e); // the box: a question, an answer, a refusal by code
}
// Where to look when the page opens in the middle of a run.
function autoShot() {
  if (!state) return false;
  const r = [...state.roofs].reverse().find((x) => x.cardId) || [...state.roofs].reverse().find((x) => x.inspection);
  const p = currentPlace() || (r && findPlace(r.placeId));
  if (r) shoot({ t: "roof", roofId: r.id });
  else if (p || state.roofs.length) shoot({ t: "site", placeId: p?.id || "" });
  else return false;
  return true;
}

// ---------- the viewer's hand: drag, zoom, choose ----------
const halt = () => { if (flight) { const f = flight; flight = null; f.done(); } };
// Take the camera: whatever flight is under way stops where it is.
function take() {
  halt();
  steer.vx = steer.vy = 0;
  steer.zoom = null;
  if (steer.on) return;
  steer.on = true;
  document.body.classList.add("steering");
  hudKey = "";
}
// Hand it back: the story goes on from its latest move.
function follow() {
  if (!steer.on) return;
  halt();
  pickBuilding(null);
  const s = steer.pending;
  Object.assign(steer, { on: false, pick: "", hover: "", visit: [], pending: null, vx: 0, vy: 0, zoom: null });
  document.body.classList.remove("steering");
  lastShotKey = "";
  hudKey = "";
  if (s) shoot({ ...s, e: null });
  else if (!autoShot()) shoot({ t: "overview" });
}
const placeView = (p) => (p.kind !== "estate" ? { lon: p.lon, lat: p.lat, h: 34 } : siteRoofs(p).length ? districtCam(p) : placeCam(p));
function pickPlace(p) {
  take();
  steer.pick = p.id;
  steer.visit = [];
  steer.hover = "";
  focus.roofId = "";
  renderGeo();
  hudKey = "";
  const c = placeView(p);
  if (p.kind === "estate") ensureSite(p);
  ensureView(c);
  fly(c);
}
function pickRoof(r) {
  take();
  steer.visit = [];
  if (r.placeId) steer.pick = r.placeId;
  focus.roofId = r.id;
  look.pick = null;
  ensureRoof(r);
  renderGeo();
  hudKey = "";
  fly(roofCam(r));
}
// A visit's mark: a roof of this run is chosen like any roof; anything else (a place's visit, a roof
// of another run, several visits close together) is flown to, and its links stand in the masthead.
function pickVisit(vs) {
  const only = vs.length === 1 && vs[0].roofId ? state?.roofs.find((r) => r.id === vs[0].roofId) : null;
  if (only) return pickRoof(only);
  const c = visitsCam(vs, W, H);
  if (!c) return;
  take();
  // One spot: its visits are offered in the masthead. Several spots: the camera only comes close
  // enough to tell them apart, and the viewer points at the one they want.
  steer.visit = c.one ? vs.map(visitKey) : [];
  steer.pick = "";
  steer.hover = "";
  focus.roofId = "";
  renderGeo();
  hudKey = "";
  // Already closer than a spot needs: stay at this height (the marks leave the picture below about 1 km).
  const to = { lon: c.lon, lat: c.lat, h: c.one ? clamp(cam.h, 0.012, c.h) : c.h };
  ensureView(to);
  fly(to);
}
// The levels above the picture are also the way to each of them.
function goLevel(i) {
  const place = viewPlace() || currentPlace(), roof = state?.roofs.find((r) => r.id === focus.roofId) || null;
  let c = null;
  if (i === 0) c = { lon: cam.lon, lat: 22, h: 127 };
  else if (i === 1) {
    const at = place ? siteCentre(place) : cam.h < 40 ? cam : null, hit = at ? countryAt(at.lon, at.lat) : null;
    const estates = (state?.places || []).filter((p) => p.kind === "estate");
    if (hit) { const cc = camFor(hit.ring.bbox, 1.3, 5); c = { ...cc, h: clamp(cc.h, 5, 34) }; }
    else if (estates.length) c = camFor([Math.min(...estates.map((p) => p.lon)), Math.min(...estates.map((p) => p.lat)), Math.max(...estates.map((p) => p.lon)), Math.max(...estates.map((p) => p.lat))], 1.25, 2.4);
  } else if (i === 2 && place) c = placeView(place);
  else if (i === 3 && roof) c = roofCam(roof);
  if (!c) return;
  take();
  if (i >= 2 && place?.kind === "estate") ensureSite(place);
  if (i === 3) ensureRoof(roof);
  ensureView(c);
  fly(c);
}
// The roof under a point of the picture (its outline in the register, openings left out).
function roofAt(x, y) {
  if (cam.h >= 0.6 || !state?.roofs.length) return null;
  const g = groundAt(cam, x, y, W, H);
  return state.roofs.find((r) => r.bbox && inBbox(r.bbox, g.lon, g.lat) && r.rings.filter((ring) => inRing(ring, g.lon, g.lat)).length % 2 === 1) || null;
}
// ---------- the inventory under the viewer's hand ----------
// The building of the inventory under a point of the picture (the campaign's own roofs answer first).
function buildingAt(x, y) {
  if (cam.h > SHOW_BELOW * 0.6) return null;
  const g = groundAt(cam, x, y, W, H);
  return inv.hit(g.lon, g.lat);
}
let bTagKey = "";
function buildingTag(b, x = 0, y = 0) {
  const el = $("#bTag");
  if (!b) { if (!el.hidden) { el.hidden = true; bTagKey = ""; } return; }
  if (b.ref + b.areaId !== bTagKey) {
    bTagKey = b.ref + b.areaId;
    const s = sheetOf(b);
    el.innerHTML = `<b>${esc(s.ref)}</b><span>${esc(s.facts.map((f) => f[1]).join(" · "))}</span><span>${esc(s.register.ok ? `May get a look${s.first ? `: first figure ${s.first.kwp}` : ""}` : `Refused on the register: ${s.register.label.toLowerCase()}`)}</span>`;
    el.hidden = false;
  }
  const onLeft = x > W - EM * 22;
  el.style.left = `${onLeft ? x - EM : x + EM}px`;
  el.style.top = `${clamp(y, EM * 4, H - EM * 4)}px`;
  el.style.transform = `translate(${onLeft ? "-100%" : "0"}, -50%)`;
}
// Choosing a building opens its sheet; choosing nothing (or the same one again) closes it.
function pickBuilding(b) {
  if (b && look.pick === b) b = null;
  if (!b && !look.pick) return;
  look.pick = b;
  look.sheetKey = "";
  if (b) {
    take(); buildingTag(null); look.hover = null;
    if (focus.roofId) { focus.roofId = ""; renderGeo(); hudKey = ""; } // the roof chosen before gives way
  }
}
// A roof of the campaign as the sheet needs it, when the register's file of its area is not on the page.
const REG_CODES = new Set(VERDICTS.map((v) => v.code));
const ofRoof = (r) => ({
  ref: r.ref || "", use: r.use, year: r.year || null, areaM2: r.areaM2 || 0, areaId: r.placeId || "",
  code: !r.inspection && REG_CODES.has(r.skipCode) ? r.skipCode : "candidate", reason: r.inspection ? "" : r.skipReason || "",
  first: null, trees: null, centroid: Number.isFinite(r.lat) && Number.isFinite(r.lon) ? [r.lat, r.lon] : null,
});
// What the sheet is about: the building the viewer chose, else the roof in view (the one the AI is
// on, or one of its roofs the viewer clicked). `brief` while the AI holds the camera.
function sheetSubject() {
  if (look.pick) return { b: look.pick, roof: look.pick.ref ? state?.roofs.find((r) => r.ref === look.pick.ref) || null : null, brief: false };
  const roof = focus.roofId ? state?.roofs.find((r) => r.id === focus.roofId) : null;
  if (!roof) return null;
  return { b: (roof.ref && inv.find(roof.ref)) || ofRoof(roof), roof, brief: !steer.on };
}
// What the AI did with a roof of its campaign: the inspector's answer, code's estimate, the outcome.
function aiPart(roof, s, brief) {
  const v = roof.inspection, e = roof.estimate;
  const card = state.cards.find((c) => c.roofId === roof.id);
  const refusedUnseen = !v && (roof.status === "skipped" || roof.status === "opted_out");
  let out = `<p class="outcome wait">${steer.on ? "The inspector has not looked at this roof." : "Looking at the photo…"}</p>`;
  if (roof.status === "skipped" || roof.status === "opted_out") out = `<p class="outcome no"><b>No card: ${esc(skipLabel(roof.skipCode))}</b>${esc(roof.skipReason)}</p>`;
  else if (card) out = `<p class="outcome ok"><b>Card ${esc(card.code)} · ${esc(statusLabel(card.status))}</b>Nothing is printed until a person approves it.${brief ? "" : ` <a href="${keepRun(`/roof/${encodeURIComponent(roof.id)}`)}">Open the owner's page</a>`}</p>`;
  else if (e) out = `<p class="outcome wait">Estimate ready. Writing the card…</p>`;
  else if (v && v.panels && v.panels !== "none") out = `<p class="outcome no"><b>Panels already there</b>Code sets this roof aside: no card.</p>`;
  else if (v) out = `<p class="outcome wait">Look finished. Code checks the rules, then estimates…</p>`;
  const verdict = v
    ? `<h3 class="h">The AI looked <small>inspector's verdict</small></h3><dl class="kv"><dt>Roof type</dt><dd>${esc(v.roofType)}</dd><dt>Panels already there</dt><dd class="${v.panels === "none" ? "" : "mark"}">${esc(v.panels)}</dd><dt>Usable share</dt><dd>${v.usable === null ? "–" : esc(pct(v.usable))}</dd><dt>Confidence</dt><dd>${v.confidence === null ? "–" : esc(v.confidence.toFixed(2))}</dd></dl><p class="said">${esc(v.reason)}${String(v.reason || "").length === 200 && !/[.!?…]$/.test(v.reason) ? "…" : ""}</p>`
    : `<h3 class="h">The AI</h3>${refusedUnseen && !brief ? `<p class="reason">${esc(s.ai.text)}</p>` : ""}`;
  const counted = e && e.judged !== null && e.usable !== null && e.judged > e.usable ? `Counts ${pct(e.usable)} of the roof, not ${pct(e.judged)}: that is what whole blocks of panels cover.` : "";
  const before = e && !brief && s.first ? `Before the look, the first figure was ${s.first.kwp}.` : "";
  const estimate = e ? `<h3 class="h">Estimate <small>code, not a model</small></h3><div class="figs3 num"><div><b>${esc(n0(e.kwp))}</b>kWp</div><div><b>${esc(energy(e.kwh))}</b>a year</div><div><b>${esc(n0(e.homes))}</b>homes</div></div>${counted || before ? `<p class="reason">${esc([counted, before].filter(Boolean).join(" "))}</p>` : ""}` : "";
  const links = [];
  const visit = brief ? null : visitOfRoof(roof);
  if (visit) {
    const q = new URLSearchParams();
    if (visit.id) q.set("site", visit.id);
    if (FORCE_DEMO) q.set("demo", "1");
    links.push(`<a class="btn solid" href="/visit${q.size ? `?${esc(q.toString())}` : ""}">${visit.auto ? "Fly over this roof after the plan" : "Walk on this roof after the plan"} <span aria-hidden="true">&rarr;</span></a>`);
  }
  // A roof the register refused before any photo: in the full sheet the register section already says why.
  return `${verdict}${estimate}${refusedUnseen && !brief ? "" : out}${links.length ? `<p class="go">${links.join("")}</p>` : ""}`;
}
// The sheet: what the register says of the building, the first figure, what the AI did with it.
function renderSheet() {
  const el = $("#sheet"), subj = sheetSubject();
  document.body.classList.toggle("hassheet", !!subj);
  if (!subj) { if (!el.hidden) { el.hidden = true; look.sheetKey = ""; fitRight(); } return; }
  const { b, roof, brief } = subj;
  const card = roof ? state.cards.find((c) => c.roofId === roof.id) : null;
  const key = `${b.areaId}|${b.ref}|${brief}|${roof ? `${roof.id}:${roof.status}:${roof.cardStatus}:${roof.estimate ? 1 : 0}:${roof.inspection ? 1 : 0}:${card?.status || ""}:${steer.on}:${visits.length}` : ""}|${inv.version}`;
  if (key === look.sheetKey) return;
  look.sheetKey = key;
  const s = sheetOf(b, roof, roof ? { treeNote: treeNote(roof), cardStatus: roof.cardStatus ? statusLabel(roof.cardStatus).toLowerCase() : "" } : {});
  const area = inv.area(b.areaId) || findPlace(b.areaId);
  const checks = s.register.checks.map((c) => `<li class="c-${c.state.replace(" ", "")}"><i></i>${esc(c.label)}${c.state === "not asked" ? " <small>not asked</small>" : ""}</li>`).join("");
  const head = `<p class="label">${roof ? "Roof on the AI's list" : "Building"}</p><h2 class="num">${esc(s.ref)}</h2><p class="where">${esc(area?.name || "")}</p>`;
  const trees = s.trees ? `<h3 class="h">Trees</h3><p class="reason">${esc(s.trees)}</p>` : "";
  const facts = `<p class="where one">${esc(s.facts.map(([k, v]) => (k === "Built" && /^\d+$/.test(v) ? `built ${v}` : v === "not stated" ? `${k.toLowerCase()} not stated` : v)).join(" · "))}</p>`;
  if (brief) {
    el.innerHTML = `${head}${facts}${aiPart(roof, s, true)}${roof.estimate ? trees : ""}`;
  } else {
    el.innerHTML = `<button class="x" type="button" data-close aria-label="Close">Close</button>${head}${facts}
    <h3 class="h">Register <small>${esc(s.register.label)}</small></h3><ul class="checks">${checks}</ul>${s.register.ok ? "" : `<p class="reason">${esc(s.register.text)}</p>`}
    ${s.first && !roof?.estimate ? `<h3 class="h">First figure <small>code, before any look</small></h3><p class="fig num"><b>${esc(s.first.kwp)}</b> ${esc(s.first.rest)}</p><p class="reason">${esc(s.first.note)}</p>` : ""}
    ${roof ? aiPart(roof, s, false) : `<h3 class="h">The AI</h3><p class="reason ai-${esc(s.ai.state)}">${esc(s.ai.text)}</p>`}
    ${trees}`;
  }
  el.classList.toggle("brief", brief);
  el.hidden = false;
  el.scrollTop = 0;
  fitRight();
}
// The right side of a wide screen: the sheet has the height it needs, the log what is left under
// it. With less than a few lines left, the log steps aside until the sheet closes.
function fitRight() {
  const el = $("#sheet"), lg = document.querySelector(".logsec");
  const stands = !el.hidden && getComputedStyle(el).position === "fixed";
  let hide = false, h = "";
  if (stands) {
    const r = el.getBoundingClientRect(), floor = window.innerHeight - EM * 2.4;
    const room = floor - r.bottom - EM * 1.2;
    hide = room < EM * 8.5;
    if (!hide && room < EM * 17.2) h = `${Math.floor(room)}px`;
  }
  document.body.classList.toggle("nolog", hide);
  if (lg.style.height !== h) lg.style.height = h;
}
// Closing the sheet lets go of what was chosen (a building, or one of the AI's roofs).
function closeSheet() {
  if (look.pick) return pickBuilding(null);
  if (focus.roofId) { take(); focus.roofId = ""; look.sheetKey = ""; renderGeo(); hudKey = ""; }
}
$("#sheet").addEventListener("click", (e) => { if (e.target.closest("[data-close]")) closeSheet(); });
$("#sheet").addEventListener("pointerdown", (e) => e.stopPropagation());
$("#sheet").addEventListener("wheel", (e) => e.stopPropagation());

const pointers = new Map();
let drag = null;
const local = (e) => { const b = stage.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
const setHover = (id) => { if (steer.hover !== id) steer.hover = id; };
stage.addEventListener("pointerdown", (e) => {
  if (e.pointerType === "mouse" && e.button !== 0) return;
  const [x, y] = local(e);
  pointers.set(e.pointerId, { x, y });
  try { stage.setPointerCapture(e.pointerId); } catch {}
  if (pointers.size === 1) drag = { x, y, x0: x, y0: y, moved: false, t: performance.now() };
  else { drag = null; take(); } // a second finger: the two of them zoom
});
stage.addEventListener("pointermove", (e) => {
  const [x, y] = local(e), p = pointers.get(e.pointerId);
  if (!p) { // nothing pressed: say what is under the pointer
    const m = markAt(marks, x, y, 7), r = m ? null : roofAt(x, y);
    setHover(m ? (m.vs ? m.id : m.p.id) : "");
    look.hover = m || r ? null : buildingAt(x, y);
    buildingTag(look.hover, x, y);
    stage.classList.toggle("over", !!m || !!r || !!look.hover);
    return;
  }
  if (pointers.size >= 2) {
    const [a, b] = [...pointers.values()], d0 = Math.hypot(a.x - b.x, a.y - b.y);
    p.x = x; p.y = y;
    const d1 = Math.hypot(a.x - b.x, a.y - b.y);
    if (d0 > 0 && d1 > 0) Object.assign(cam, zoomAbout(cam, d0 / d1, (a.x + b.x) / 2, (a.y + b.y) / 2, W, H));
    return;
  }
  p.x = x; p.y = y;
  if (!drag) return;
  if (!drag.moved && Math.hypot(x - drag.x0, y - drag.y0) < 4) return; // a press that does not travel is a click
  if (!drag.moved) { drag.moved = true; take(); setHover(""); look.hover = null; buildingTag(null); stage.classList.add("dragging"); }
  const now = performance.now(), dt = Math.max(1, now - drag.t), dx = x - drag.x, dy = y - drag.y;
  Object.assign(cam, panBy(cam, dx, dy, H));
  steer.vx = 0.6 * (dx / dt) + 0.4 * steer.vx;
  steer.vy = 0.6 * (dy / dt) + 0.4 * steer.vy;
  drag.x = x; drag.y = y; drag.t = now;
});
const release = (e) => {
  if (!pointers.delete(e.pointerId)) return;
  try { stage.releasePointerCapture(e.pointerId); } catch {}
  if (drag && !drag.moved && e.type === "pointerup") {
    const m = markAt(marks, drag.x0, drag.y0, 7), r = m ? null : roofAt(drag.x0, drag.y0);
    const b = m || r ? null : buildingAt(drag.x0, drag.y0);
    if (m?.vs) pickVisit(m.vs); else if (m) pickPlace(m.p); else if (r) pickRoof(r); else pickBuilding(b);
  } else if (drag?.moved && (e.type !== "pointerup" || performance.now() - drag.t > 90)) steer.vx = steer.vy = 0; // the hand had stopped: no glide
  if (pointers.size === 1) { const q = [...pointers.values()][0]; drag = { x: q.x, y: q.y, x0: q.x, y0: q.y, moved: true, t: performance.now() }; steer.vx = steer.vy = 0; }
  else if (!pointers.size) { drag = null; stage.classList.remove("dragging"); }
};
stage.addEventListener("pointerup", release);
stage.addEventListener("pointercancel", release);
stage.addEventListener("pointerleave", () => { if (!pointers.size) { setHover(""); look.hover = null; buildingTag(null); stage.classList.remove("over"); } });
stage.addEventListener("wheel", (e) => {
  e.preventDefault();
  const [x, y] = local(e);
  // A pinch on a trackpad arrives as a wheel with the control key held, in finer steps.
  const d = clamp(e.deltaY * (e.deltaMode === 1 ? 16 : 1), -240, 240) * (e.ctrlKey ? 0.011 : 0.0024), left = (steer.zoom?.left || 0) + d;
  take();
  steer.zoom = { px: x, py: y, left: clamp(left, -2.5, 2.5) };
}, { passive: false });
stage.addEventListener("dblclick", (e) => {
  const [x, y] = local(e);
  if (markAt(marks, x, y, 7) || roofAt(x, y)) return; // the two clicks already chose something
  take();
  steer.zoom = { px: x, py: y, left: Math.log(0.4) };
});
addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || "")) return;
  const step = Math.min(W, H) * 0.14;
  const pan = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
  if (pan) { take(); Object.assign(cam, panBy(cam, pan[0], pan[1], H)); }
  else if (e.key === "+" || e.key === "=") { take(); steer.zoom = { px: W / 2, py: H / 2, left: Math.log(0.6) }; }
  else if (e.key === "-" || e.key === "_") { take(); steer.zoom = { px: W / 2, py: H / 2, left: -Math.log(0.6) }; }
  else if (e.key === "Escape" && look.pick) pickBuilding(null);
  else if (e.key === "Escape" && steer.on) follow();
  else return;
  e.preventDefault();
});
$("#followBtn").addEventListener("click", follow);
const levelOfClick = (e) => { const el = e.target.closest?.("[data-level]"); if (el) { e.preventDefault(); goLevel(Number(el.dataset.level)); } };
$("#levels").addEventListener("click", levelOfClick);
$("#levels").addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") levelOfClick(e); });

// ---------- counters, cards, status ----------
const setNum = (sel, text) => {
  const el = $(sel);
  if (el.textContent === text) return;
  el.textContent = text;
  el.classList.remove("tick");
  void el.offsetWidth;
  el.classList.add("tick");
};
const minis = new Map();
// Only whole cards in the strip: the newest are on the left, and one that would be cut by the edge is left out.
function fitCards() {
  const row = $("#cards");
  for (const el of row.children) el.hidden = false;
  const edge = row.parentElement.getBoundingClientRect().right;
  for (const el of row.children) if (el.getBoundingClientRect().right > edge - 6) el.hidden = true;
}
addEventListener("resize", fitCards);
function renderCards() {
  const row = $("#cards");
  const cards = state.cards.filter((c) => c.status !== "blocked");
  if (!cards.length) {
    if (minis.size) { minis.clear(); row.innerHTML = ""; }
    $("#stripNote").textContent = "";
    return;
  }
  for (const id of [...minis.keys()]) if (!cards.some((c) => c.id === id)) { minis.get(id).el.remove(); minis.delete(id); }
  for (const c of cards) {
    const r = state.roofs.find((x) => x.id === c.roofId);
    const e = r?.estimate;
    const info = `${cardPostmark(c.status)}<p class="cap"><b class="num">${esc(c.code)}</b>${e ? `<span class="num">${esc(energy(e.kwh))} a year</span>` : ""}</p>`;
    let m = minis.get(c.id);
    if (!m) {
      const el = document.createElement("article");
      el.className = "pc";
      el.innerHTML = `${r ? roofFigure(r, { credit: false, lazy: false, bare: true }) : `<figure class="plate bare nophoto"><div class="frame"><div class="pic"></div></div></figure>`}<div class="info"></div>`;
      row.prepend(el);
      wireImages(el);
      m = { el, info: "" };
      minis.set(c.id, m);
    }
    if (m.info !== info) { m.info = info; m.el.querySelector(".info").innerHTML = info; }
  }
  fitCards();
  const by = (s) => cards.filter((c) => c.status === s).length;
  $("#stripNote").textContent = [`${cards.length} made`, by("approved") + by("exported") ? `${by("approved") + by("exported")} approved by a person` : "none approved yet", by("exported") ? `${by("exported")} exported for print` : ""].filter(Boolean).join(" · ");
}
function render() {
  const s = state, k = s.counters, c = s.campaign;
  openVisits();
  inv.known = new Set(s.places.filter((p) => p.kind === "estate").map((p) => p.id));
  $("#mode").className = isDemo || c.mock ? "" : "live";
  $("#mode").textContent = isDemo ? RUN.short : c.mock ? "rehearsal" : "live";
  $("#dot").className = `dot ${isDemo || (c.runnerAlive !== false && !c.killed && !["closed", "not started", ""].includes(c.status)) ? "on" : ""}`;
  $("#runner").textContent = isDemo ? (RUN.id === "real" ? "recorded" : "not live") : c.notStarted ? "not started yet" : c.killed ? "stopped by the team" : humanise(c.status) || "connected";
  setNum("#cPlaces", n0(k.places));
  setNum("#cRoofs", n0(k.inspected));
  setNum("#cCards", n0(k.proposed));
  setNum("#cSkipped", n0(k.skipped));
  setNum("#cCost", euro(s.spend.eur));
  $("#cPer").textContent = k.proposed && s.spend.perCardEur !== null ? `${euro(s.spend.perCardEur)} a card, plus about ${euro(s.spend.printPostEur)} to print and post` : "metered for every card";
  $("#reasons").innerHTML = Object.entries(k.byReason).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([code, n]) => `<dt>${esc(skipLabel(code))}</dt><dd>${esc(n0(n))}</dd>`).join("");
  $("#budgetBox").hidden = !s.spend.budgetEur;
  if (s.spend.budgetEur) $("#costBar").style.width = `${clamp((100 * s.spend.eur) / s.spend.budgetEur, 0, 100)}%`;
  renderCards();
  renderGeo();
  const ownKey = s.roofs.length + "|" + (s.roofs[0]?.id || "");
  if (ownKey !== look.ownKey) { look.ownKey = ownKey; look.own = new Set(s.roofs.filter((r) => r.rings.length && r.ref).map((r) => r.ref)); }
  look.sheetKey = "";
  const p = currentPlace();
  if (p && focus.placeId) ensureSite(p);
  // Several regions open: the country's own picture is asked for at once, before any area is chosen.
  const elsewhere = s.places.find((x) => x.kind === "estate" && x.photoService === "pnoa" && x.lon > -12);
  if (elsewhere) ensureLand("pnoa", elsewhere.lon);
}

// ---------- frame loop ----------
function resize() {
  const r = stage.getBoundingClientRect();
  if (!r.width || !r.height) return;
  W = r.width; H = r.height;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  frameC.width = canvas.width; frameC.height = canvas.height;
  fx.setTransform(dpr, 0, 0, dpr, 0, 0);
  inv.resize(W, H, dpr);
  geo.setAttribute("viewBox", `0 0 ${W} ${H}`);
  EM = parseFloat(getComputedStyle(stage).fontSize) || 16;
  look.sheetKey = ""; // the sheet and the log are fitted again to the new size
  wide = window.matchMedia("(min-width: 1101px)").matches;
  hudKey = "";
}
let last = 0, mapDark = false;
function frame(now) {
  requestAnimationFrame(frame);
  if (!W) return;
  const dt = Math.min(100, now - last);
  last = now;
  if (flight) {
    const t = clamp((now - flight.t0) / flight.dur, 0, 1);
    Object.assign(cam, flight.at(ease(t)));
    if (t >= 1) { const f = flight; flight = null; f.done(); }
  } else if (steer.on) {
    if (steer.zoom) { // the wheel's zoom arrives eased, over a few frames
      const z = steer.zoom, step = z.left * (1 - Math.exp(-dt / 80));
      Object.assign(cam, zoomAbout(cam, Math.exp(step), z.px, z.py, W, H));
      z.left -= step;
      if (Math.abs(z.left) < 0.002) steer.zoom = null;
    }
    if (!drag && (steer.vx || steer.vy)) { // let go while moving: the picture glides on and settles
      Object.assign(cam, panBy(cam, steer.vx * dt, steer.vy * dt, H));
      const f = Math.exp(-dt / 220);
      steer.vx *= f; steer.vy *= f;
      if (Math.hypot(steer.vx, steer.vy) < 0.01) steer.vx = steer.vy = 0;
    }
    // Pulled back so far that no roof can be seen: the verdict of the last one leaves the column.
    if (focus.roofId && cam.h > 0.3) { focus.roofId = ""; renderGeo(); }
    // Once the picture has been still for a moment, ask for the photograph of what it shows.
    const sig = `${cam.lon.toFixed(6)}|${cam.lat.toFixed(6)}|${cam.h.toPrecision(6)}`;
    if (sig !== steer.sig) { steer.sig = sig; steer.still = now; steer.asked = false; }
    else if (!steer.asked && now - steer.still > 350) steer.asked = ensureView(cam);
  } else if (cam.h > 110 && !playing) cam.lon += dt * 0.0022; // idle: the planet turns slowly
  cam.lon = ((cam.lon + 540) % 360) - 180;
  // The drawn globe gives way to the photographs. Where the viewer has gone and no photograph
  // exists (outside the territories the photo services cover), the drawn land stays.
  steer.floor = clamp(steer.floor + (steer.on && !onPhoto ? dt : -dt) / 450, 0, 1);
  const alpha = Math.max(clamp((cam.h - 1.2) / 2.2, 0, 1), steer.floor);
  if (alpha > 0) drawGlobe(now, alpha); else if (canvas.style.opacity !== "0") canvas.style.opacity = 0;
  placeLayers(now);
  const dark = cam.h > 0.0075 && cam.h < 2.6;
  if (dark !== mapDark) { mapDark = dark; document.body.classList.toggle("mapdark", dark); }
  inv.want(cam, viewBox(cam, W, H));
  inv.draw({ cam, now, own: look.own, marked: look.marked, hover: look.hover, pick: look.pick });
  renderRegister();
  placeGeo();
  hud();
  renderSheet();
  drawFrame(now);
}

// ---------- data ----------
const feed = $("#feed");
function log(e) {
  if (e.kind === "system") return;
  feed.prepend(feedItem(e));
  while (feed.children.length > 14) feed.lastChild.remove();
}
// The log on the map shows whole lines only: a line that does not fit in its box is left out,
// never cut in half. Measured on the layout (not on the rising animation's transform).
function fitFeed() {
  const room = feed.clientHeight;
  if (!room || getComputedStyle(feed).overflowY !== "hidden") { for (const li of feed.children) li.hidden = false; return; }
  for (const li of feed.children) li.hidden = false;
  const base = feed.offsetParent === null ? 0 : feed.offsetTop;
  let full = false;
  for (const li of feed.children) {
    const top = li.offsetParent === feed ? li.offsetTop : li.offsetTop - base;
    if (full || top + li.offsetHeight > room + 0.5) { li.hidden = true; full = true; }
  }
}
let fitting = 0;
const fitSoon = () => { cancelAnimationFrame(fitting); fitting = requestAnimationFrame(fitFeed); };
new MutationObserver(fitSoon).observe(feed, { childList: true });
new ResizeObserver(fitSoon).observe(feed);
async function startLive(first) {
  state = first;
  render();
  const opened = Date.now();
  let burst = null, autoDone = false;
  const refresh = async () => {
    try { state = await liveState(); render(); } catch {}
  };
  openStream(async (e) => {
    log(e);
    // The stream first replays recent history: log it, then look at where the run is now.
    if (Date.parse(e.ts) < opened - 4000) {
      clearTimeout(burst);
      burst = setTimeout(() => { autoDone = true; autoShot(); }, 600);
      return;
    }
    await refresh();
    if (e.kind === "visit_built") await loadVisits();
    direct(e);
  });
  setTimeout(() => { if (!autoDone && !shots.length && !playing) autoShot(); }, 2500);
  setInterval(refresh, 4000);
}
// The sample run opens finished: its log filled, the camera on its latest card, no flight. "Watch
// the run" plays the story from the planet down once; it then stays finished, and never starts
// again by itself (a projector that loops the same animation hides what is there to look at).
let stopDemo = null;
function startDemo(from = "end") {
  isDemo = true;
  stopDemo?.();
  const btn = $("#replay");
  btn.hidden = false;
  btn.textContent = from === "end" ? "Watch the run" : "Skip to the end";
  btn.onclick = () => startDemo(from === "end" ? "start" : "end");
  stopDemo = runDemo({
    from,
    onLoop: () => {
      shots.length = 0;
      lastShotKey = "";
      Object.assign(focus, { placeId: "", roofId: "", tourId: "", country: null });
      seen.clear(); seenPanels.clear();
      geoKey = "";
      feed.replaceChildren();
      $("#why").hidden = true;
      steer.pending = null;
      if (from === "start" && steer.on) follow();
      if (from === "start") fly({ lon: -10, lat: 24, h: 127 });
    },
    onState: (s) => { state = s; render(); },
    onEvent: (e, { instant } = {}) => { log(e); if (!instant) direct(e); },
    onDone: ({ instant }) => {
      if (instant) {
        // Straight over the latest card's roof: no flight from the planet on opening.
        const r = [...state.roofs].reverse().find((x) => x.cardId);
        if (r && !steer.on) { Object.assign(cam, roofCam(r)); ensureView(cam); }
        autoShot();
        say({ actor: "explorer", cls: "card", summary: RUN.id === "real" ? `The real campaign of ${RUN.when}, recorded: real models, real costs, one card waiting for a person. Watch the run to see it from the planet down, ask the agent, or take the camera.` : "The sample run, finished. Watch the run to see it from the planet down, ask the agent, or take the camera." });
      }
      btn.textContent = "Watch the run";
      btn.onclick = () => startDemo("start");
    },
  });
  // If the real API comes up while the sample is shown, switch to it.
  if (!FORCE_DEMO && !startDemo.polling) startDemo.polling = setInterval(async () => { try { await liveState(); location.reload(); } catch {} }, 20000);
}

// The box: ask the agent, or tell it where to look. It stands where the sheet and the log stand.
const askPanel = $("#askPanel"), askOpen = $("#askOpen");
const box = mountAskBox($("#askBox"), {
  onAnswer: (a) => say({ actor: a.status === "answered" ? "explorer" : "guard", cls: a.status === "answered" ? "ask" : "askguard", summary: a.answer }),
});
const showAsk = (on) => {
  askPanel.hidden = !on;
  askOpen.setAttribute("aria-expanded", String(on));
  document.body.classList.toggle("asking", on);
  try { localStorage.setItem("orbitAsk", on ? "1" : "0"); } catch {}
  if (on) box.focus();
};
askOpen.addEventListener("click", () => showAsk(askPanel.hidden));
$("#askClose").addEventListener("click", () => showAsk(false));
addEventListener("keydown", (e) => { if (e.key === "Escape" && !askPanel.hidden) showAsk(false); });
try { if (localStorage.getItem("orbitAsk") === "1") showAsk(true); } catch {}

new ResizeObserver(resize).observe(stage);
document.fonts?.ready.then(() => { look.sheetKey = ""; }); // the sheet is measured again once its typefaces are in
resize();
requestAnimationFrame(frame);
loadWorld();
// ?at=41.162,1.173,0.03 opens the picture over a place of the viewer's choosing (latitude,
// longitude, degrees of latitude in the picture's height). It only moves the camera: the AI's
// campaign goes on as it would, and "Follow the AI" hands the camera back.
const at = (new URLSearchParams(location.search).get("at") || "").split(",").map(Number);
if (at.length === 3 && at.every(Number.isFinite) && Math.abs(at[0]) <= 80 && Math.abs(at[1]) <= 180 && at[2] > 0) {
  take();
  Object.assign(cam, { lat: at[0], lon: at[1], h: clamp(at[2], 0.0012, 127) });
  ensureView(cam);
}
const first = await getState();
isDemo = first.demo;
if (first.demo) startDemo(); else startLive(first.state);
