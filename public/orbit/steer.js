// The viewer's hand on the projector's camera: the arithmetic of dragging, zooming and pointing.
// Pure (no page, no network), so screen.js and the tests use the very same numbers.
// A camera is { lon, lat, h }: h is how many degrees of latitude fit in the picture's height.
const RAD = Math.PI / 180;
const M = 111320; // metres per degree of latitude
const lim = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const wrapLon = (lon) => ((((lon + 180) % 360) + 360) % 360) - 180;
export const H_MIN = 0.0012, H_MAX = 127, LAT_MAX = 80;

// Pixels per degree at the middle of the picture: north-south (k) and east-west (kx).
export const scaleOf = (cam, H) => ({ k: H / cam.h, kx: (H / cam.h) * Math.cos(cam.lat * RAD) });

// Drag: the ground at the middle of the picture follows the hand by (dx, dy) pixels.
export function panBy(cam, dx, dy, H) {
  const { k, kx } = scaleOf(cam, H);
  return { lon: wrapLon(cam.lon - dx / kx), lat: lim(cam.lat + dy / k, -LAT_MAX, LAT_MAX), h: cam.h };
}

// Zoom by a factor (below 1: closer), keeping the ground under the pointer (px, py) where it is.
// From far out the picture is a sphere, not a sheet: there the zoom goes more and more toward
// the middle of the picture instead.
export function zoomAbout(cam, factor, px, py, W, H) {
  const h = lim(cam.h * factor, H_MIN, H_MAX);
  if (h === cam.h) return { lon: cam.lon, lat: cam.lat, h };
  const pull = lim((70 - cam.h) / 40, 0, 1);
  const c = Math.cos(cam.lat * RAD), k0 = H / cam.h, k1 = H / h, dx = px - W / 2, dy = py - H / 2;
  return { lon: wrapLon(cam.lon + pull * (dx / (k0 * c) - dx / (k1 * c))), lat: lim(cam.lat - pull * (dy / k0 - dy / k1), -LAT_MAX, LAT_MAX), h };
}

// The ground under a pixel, and the pixel over a point of the ground, on the flat picture
// (the screen draws the ground flat once the camera is closer than about 1.2 degrees).
export function groundAt(cam, px, py, W, H) {
  const { k, kx } = scaleOf(cam, H);
  return { lon: cam.lon + (px - W / 2) / kx, lat: cam.lat - (py - H / 2) / k };
}
export function pixelAt(cam, lon, lat, W, H) {
  const { k, kx } = scaleOf(cam, H);
  return { x: W / 2 + wrapLon(lon - cam.lon) * kx, y: H / 2 - (lat - cam.lat) * k };
}

// The mark under the pointer: among the marks whose edge is within `reach` pixels, the one whose
// middle is nearest; of two as near, the one drawn last (it lies on top).
export function markAt(marks, px, py, reach = 8) {
  let best = null, bd = Infinity;
  for (const m of marks) {
    const d = Math.hypot(m.x - px, m.y - py);
    if (d - m.r <= reach && d <= bd) { best = m; bd = d; }
  }
  return best;
}

// How close to go to look at one industrial area: its own width (as if it were round) takes a
// little under half of the picture's height. Never closer than about 2 km of ground, never
// further than about 55 km.
export function placeCam(p) {
  const across = 2 * Math.sqrt(((p.areaHa > 0 ? p.areaHa : 40) * 1e4) / Math.PI);
  return { lon: p.lon, lat: p.lat, h: lim((across / M) * 2.2, 0.02, 0.5) };
}

// Where the story's camera stands while the explorer looks around: over one place it is looking
// at, or over all of them. `places` is every place found; a sample of the world's sun grid is
// looked at from the height of the globe, an industrial area from the height that frames the
// areas found. With no place: the whole grid, or (`region`) every industrial area, which is the
// picture for the line that says they were found and ranked.
// The place stands a little above the middle of the picture, clear of the caption under it. On
// the globe the camera stays nearer the equator, so that the Earth does not tip over. Lower down
// the shift is a share of the picture's own height, never of the latitude: 8% of a latitude of
// 41 degrees is 370 km, which from 470 km up left the place outside the picture (3 Dec 2026).
export function storyCam(places = [], place = null, { region = false, fallbackLon = 0 } = {}) {
  const regional = place ? place.kind === "estate" : region && places.some((p) => p.kind === "estate");
  const some = places.filter((p) => (p.kind === "estate") === regional);
  const ps = some.length ? some : places;
  const lats = ps.map((p) => p.lat), lons = ps.map((p) => p.lon);
  const spread = ps.length > 1 ? Math.max(Math.max(...lats) - Math.min(...lats), (Math.max(...lons) - Math.min(...lons)) * 0.6) : 60;
  const h = lim(spread * 2.1, regional ? 2.4 : 34, 118);
  if (place) {
    const lat = h > 80 ? place.lat * 0.75 : place.lat - Math.sign(place.lat) * Math.min(Math.abs(place.lat) * 0.08, h * 0.08);
    return { lon: place.lon, lat, h };
  }
  if (!ps.length) return { lon: fallbackLon, lat: 20, h: H_MAX };
  const mid = { lon: (Math.max(...lons) + Math.min(...lons)) / 2, lat: (Math.max(...lats) + Math.min(...lats)) / 2 };
  // Every area in the picture, and never so close that the level in the masthead reads as a town.
  return regional ? { ...mid, h: lim(h * 1.15, 3.6, 118) } : { ...mid, h: lim(h * 1.2, 40, H_MAX) };
}

// The ground the picture shows, as [west, south, east, north], grown by `margin` on every side.
export function viewBox(cam, W, H, margin = 1) {
  const hh = (cam.h / 2) * margin, hw = ((cam.h * W) / H / Math.cos(cam.lat * RAD) / 2) * margin;
  return [cam.lon - hw, cam.lat - hh, cam.lon + hw, cam.lat + hh];
}

// Is the whole view already covered by one photograph sharp enough for it?
//   layers: [{ bbox: [west, south, east, north], hDeg, px }], px being the photo's height in pixels.
//   slack: how many times coarser than the screen a photo may be before a new one is asked for.
export function viewCovered(layers, cam, W, H, slack = 1.8) {
  const need = cam.h / H, v = viewBox(cam, W, H);
  return layers.some((L) => L.px > 0 && L.bbox[0] <= v[0] && L.bbox[1] <= v[1] && L.bbox[2] >= v[2] && L.bbox[3] >= v[3] && L.hDeg / L.px <= need * slack);
}

// The square window the AI reads at the middle of a place, as [west, south, east, north]: the one
// it did read when the place was scanned, otherwise the one the register would draw (the same
// metres per degree as bboxAround in src/orbit/geo.js).
export function windowOf(p) {
  if (Array.isArray(p.bbox) && p.bbox.length === 4) return p.bbox;
  if (!(p.scanM > 0)) return null;
  const q = p.lat * RAD;
  const mLat = 111132.92 - 559.82 * Math.cos(2 * q) + 1.175 * Math.cos(4 * q) - 0.0023 * Math.cos(6 * q);
  const mLon = 111412.84 * Math.cos(q) - 93.5 * Math.cos(3 * q) + 0.118 * Math.cos(5 * q);
  const dLat = p.scanM / 2 / mLat, dLon = p.scanM / 2 / mLon;
  return [p.lon - dLon, p.lat - dLat, p.lon + dLon, p.lat + dLat];
}

// What to call a place in a few words. A fixture's name is "estate, town": the town says it.
// A name from OpenStreetMap is used whole. An area the map does not name has no short name.
export function shortName(p) {
  const name = String(p?.name || "");
  if (/^Industrial area at /.test(name)) return "";
  return /^pl-[a-z]?\d+$/.test(String(p?.id || "")) ? name : name.split(",").pop().trim();
}

// The industrial area the picture is about once the camera is down. An area that holds the middle
// of the picture comes first (one with a name before one without: areas lie inside one another on
// the map), then the nearest one. Only areas whose middle is within the picture's reach count.
export function placeInView(places, cam, aspect = 1) {
  const reach = Math.max(cam.h * aspect, 0.02), cos = Math.cos(cam.lat * RAD);
  let best = null, bs = Infinity;
  for (const p of places) {
    if (p.kind !== "estate") continue;
    const d = Math.hypot((p.lon - cam.lon) * cos, p.lat - cam.lat);
    if (d >= reach) continue;
    const inside = d * M <= Math.sqrt(((p.areaHa || 0) * 1e4) / Math.PI);
    const s = (inside ? (shortName(p) ? 0 : 1) : 2) + d / reach;
    if (s < bs) { best = p; bs = s; }
  }
  return best;
}

// ---------- visits ----------
// A visit belongs to one roof (roofId) or to a place (no roofId). One index lists them all.
export const visitKey = (v) => String(v?.id || `place:${v?.placeId || ""}`);

// A visit made for a site belongs to the area around it: within the radius of a circle of the
// area's size, and never less than 1.5 km from its centre.
export function visitInside(v, place) {
  if (!Number.isFinite(v?.lat) || !Number.isFinite(v?.lon) || !place) return false;
  const dy = (v.lat - place.lat) * 111195, dx = (v.lon - place.lon) * 111195 * Math.cos(place.lat * RAD);
  return Math.hypot(dx, dy) <= Math.max(1500, Math.sqrt(((place.areaHa || 0) * 1e4) / Math.PI));
}

// Marks that would lie on one another become one: each item joins the first group whose first
// member is within `dist` pixels, in the order given. Items are { x, y, ... }.
export function groupNear(items, dist) {
  const groups = [];
  for (const it of items) {
    const g = groups.find((q) => Math.hypot(q.x - it.x, q.y - it.y) <= dist);
    if (g) g.items.push(it);
    else groups.push({ x: it.x, y: it.y, items: [it] });
  }
  return groups;
}

// Where to put the camera to look at a group of visits: on the spot when they are one spot
// (a roof, or a place and a roof at its middle), otherwise so that all of them are in the picture.
export function visitsCam(vs, W, H) {
  const pts = vs.filter((v) => Number.isFinite(v?.lat) && Number.isFinite(v?.lon));
  if (!pts.length) return null;
  const w = Math.min(...pts.map((v) => v.lon)), e = Math.max(...pts.map((v) => v.lon)), s = Math.min(...pts.map((v) => v.lat)), n = Math.max(...pts.map((v) => v.lat));
  const lon = (w + e) / 2, lat = (s + n) / 2, cos = Math.cos(lat * RAD);
  const spread = Math.hypot((e - w) * cos, n - s) * M;
  if (spread < 40) return { lon, lat, h: pts.some((v) => !v.roofId) ? 0.02 : 0.012, one: true };
  return { lon, lat, h: lim(Math.max(n - s, ((e - w) * cos * H) / W) * 1.8, 0.012, 60), one: false };
}

// Which visits the picture offers, the most specific first, three at most:
//   the roof in view, when it has its own;
//   the visits the viewer went to by their mark, while they are still in the picture;
//   the visit of the place in view (the ones prepared by hand belong to a place).
// Returns [{ v, text }]. The words say what the visit is: a roof's own is flown over when code
// built it and walked on when it was prepared by hand with eye-level views.
export function visitLinks({ visits = [], lvl = 0, roof = null, place = null, chosen = [], cam = null, W = 0, H = 0 } = {}) {
  const out = [];
  const add = (v, text) => { if (v && !out.some((o) => o.v === v)) out.push({ v, text }); };
  const placeWords = (v) => `Fly over ${String(v.name || "").split(",")[0].trim() || "this place"} and walk through it`;
  if (lvl >= 3 && roof) {
    const v = visits.find((x) => x.roofId && x.roofId === roof.id);
    add(v, v?.auto ? "Fly over this roof after the plan" : "Walk on this roof after the plan");
  }
  if (chosen.length && cam && cam.h <= 0.6) {
    const b = viewBox(cam, W, H);
    for (const v of visits) {
      if (!chosen.includes(visitKey(v)) || !(v.lon >= b[0] && v.lon <= b[2] && v.lat >= b[1] && v.lat <= b[3])) continue;
      add(v, v.roofId ? `${v.auto ? "Fly over" : "Walk on"} roof ${v.roofId} after the plan` : placeWords(v));
    }
  }
  if (lvl >= 2 && place) {
    const v = visits.find((x) => !x.roofId && (x.placeId === place.id || visitInside(x, place)));
    add(v, v ? placeWords(v) : "");
  }
  return out.slice(0, 3);
}
