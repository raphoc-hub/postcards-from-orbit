// Shared code for the Orbit screens: reading the API (with a demo fallback), turning
// whatever shape the API answers into one tolerant internal shape, geometry for the
// map imagery, and the roof picture (aerial photo + cadastre outline + panel pattern).
// Everything that comes from the API is escaped with esc() before it reaches innerHTML.
import { esc, api, getToken } from "../common.js";
import { planForRoof, geoBlocks, planSentence } from "./panel-plan.js";
import { treeSentence, treeShort } from "./tree-plan.js";

const qs = new URLSearchParams(location.search);
// The public copy of the platform (scripts/build-static.js, the Vercel link) marks its pages: no server
// stands behind it, so the screens show the sample run without asking for one.
// (Tests import this file under Node, where there is no document.)
export const STATIC_COPY = typeof document !== "undefined" && !!document.querySelector('meta[name="orbit-copy"][content="static"]');
export const FORCE_DEMO = STATIC_COPY || (qs.has("demo") && qs.get("demo") !== "0");
// The public host, where the agent, its box and the desk run live (docs/orbit-runbook.md, 5e). Wherever
// the public copy says it has no agent behind it, it points there.
export const LIVE_HOST = "https://postcards-from-orbit-production.up.railway.app";
export const LIVE_NAME = LIVE_HOST.replace(/^https:\/\//, "");
export function liveLink(el, lead = " Live, with the agent:") {
  if (!STATIC_COPY || !el || el.querySelector("a.livelink")) return el;
  const a = document.createElement("a");
  a.className = "livelink";
  a.href = `${LIVE_HOST}/orbit`;
  a.textContent = LIVE_NAME;
  el.append(`${lead} `, a, ".");
  return el;
}
// Which recorded run a page with no server behind it shows. Both are made by code, never by hand:
// the real campaign (real-state.json, `npm run orbit:real`: the real models, their real answers and
// costs) and the sample run (demo-state.json, `npm run orbit:sample`: the same code on recorded
// public data, with stand-in models). The public copy opens on the real campaign; ?run=sample shows
// the sample. On the laptop ?demo=1 is the sample run, as before, and ?demo=1&run=real the real one.
export const RUNS = {
  real: { id: "real", file: "real-state.json", name: "The real campaign", short: "real campaign", when: "4 December 2026", what: "real models, real buildings and real costs, recorded" },
  sample: { id: "sample", file: "demo-state.json", name: "The sample run", short: "sample run", when: "", what: "real buildings, stand-in models" },
};
const runAsked = qs.get("run") === "sample" || qs.get("run") === "real" ? qs.get("run") : "";
export const RUN = RUNS[runAsked || (STATIC_COPY ? "real" : "sample")];
// The other run, for the switch on every page.
export const OTHER_RUN = RUN.id === "real" ? RUNS.sample : RUNS.real;
export function runHref(run, href = location.pathname) {
  const u = new URL(href, location.href);
  if (!STATIC_COPY) u.searchParams.set("demo", "1");
  if (run.id === (STATIC_COPY ? "real" : "sample")) u.searchParams.delete("run");
  else u.searchParams.set("run", run.id);
  return `${u.pathname}${u.search}`;
}
// In a recorded session the fixed links between the screens keep the run, so one click never drops you into another one.
if (FORCE_DEMO) for (const a of document.querySelectorAll('a[href="/"], a[href="/orbit"], a[href="/cards"], a[href="/visit"], a[href="/about"]')) a.href = runHref(RUN, a.getAttribute("href"));
const DEMO_URL = new URL(`./${RUN.file}`, import.meta.url);
// A link to another screen that keeps the recorded run this page shows.
export const keepRun = (href) => (FORCE_DEMO ? runHref(RUN, href) : href);
// One line that says what the page shows when no server stands behind it.
export function runLine(why) {
  return RUN.id === "real"
    ? `${RUN.name} of ${RUN.when}, recorded (${why}): ${RUN.what}. Read-only; its batch waits for a person, and nothing was sent to anyone.`
    : `${RUN.name} (${why}): ${RUN.what}. Not a live run; nothing was sent to anyone.`;
}
// The switch between the two recorded runs, put in the top bar of every page that shows one.
export function mountRunSwitch() {
  if (!FORCE_DEMO || typeof document === "undefined") return;
  const nav = document.querySelector(".topnav");
  if (!nav || nav.querySelector(".runswitch")) return;
  const a = document.createElement("a");
  a.className = "runswitch";
  a.href = runHref(OTHER_RUN);
  a.textContent = OTHER_RUN.id === "real" ? "Real campaign" : "Sample run";
  a.title = `Now: ${RUN.name.toLowerCase()} (${RUN.what}). Switch to ${OTHER_RUN.name.toLowerCase()} (${OTHER_RUN.what}).`;
  nav.prepend(a);
}

// What this page's Content-Security-Policy lets us load from other hosts, read once from the
// page's own response headers. Under a strict policy the screens then simply do not ask for
// the aerial photos or the jsDelivr map file, instead of filling the console with blocked requests.
async function readPolicy() {
  const out = { icgc: true, pnoa: true, jsdelivr: true };
  try {
    const r = await fetch(location.pathname, { cache: "force-cache" });
    const csp = r.headers.get("content-security-policy");
    if (csp) {
      const all = csp.split(";").map((d) => d.trim());
      const dir = (name) => all.find((d) => d.startsWith(`${name} `)) ?? all.find((d) => d.startsWith("default-src ")) ?? "";
      const allows = (d, host) => !d || /\s(\*|https:)(\s|$)/.test(d) || d.includes(host);
      out.icgc = allows(dir("img-src"), "geoserveis.icgc.cat");
      out.pnoa = allows(dir("img-src"), "www.ign.es");
      out.jsdelivr = allows(dir("connect-src"), "cdn.jsdelivr.net");
    }
  } catch {}
  return out;
}
export const POLICY = await readPolicy();

// ---------- small helpers ----------
const arr = (v) => (Array.isArray(v) ? v : []);
const num = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const pick = (o, ...keys) => {
  for (const k of keys) {
    const v = k.split(".").reduce((a, p) => (a === null || a === undefined ? undefined : a[p]), o);
    if (v !== undefined && v !== null && v !== "") return v;
  }
  return undefined;
};
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
export const n0 = (n) => Number(n || 0).toLocaleString("en-GB", { maximumFractionDigits: 0 });
export const nd = (n, d = 2) => Number(n || 0).toLocaleString("en-GB", { minimumFractionDigits: d, maximumFractionDigits: d });
export const pct = (f) => `${n0(Number(f || 0) * 100)}%`;
// Euros: cents for real amounts, a third decimal for the tiny per-card model costs.
export const euro = (n) => {
  const v = Number(n || 0);
  return `€${v > 0 && v < 0.1 ? v.toFixed(3) : v.toFixed(2)}`;
};
export const energy = (kwh) => (kwh >= 1e6 ? `${nd(kwh / 1e6, 2)} GWh` : `${n0(Math.round(kwh / 1000))} MWh`);
export const clock = (iso) => (iso ? new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", timeZone: "Europe/Madrid" }) : "");
// Links and image addresses taken from the API are only used when they point at this site.
export const safePath = (u) => (typeof u === "string" && /^\/(?!\/)/.test(u) ? u : "");
export const humanise = (s) => String(s ?? "").replace(/^[\d_]+/, "").replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").toLowerCase();

export const SKIP_LABEL = {
  residential: "Homes: never written to",
  small: "Roof under 500 m2",
  already_solar: "Already has panels",
  low_confidence: "Photo not clear enough",
  unknown_use: "Use not on record",
  unknown_dwellings: "Unclear if people live there",
  not_in_use: "Building not in use",
  bad_record: "Bad register record",
  no_verdict: "No inspector verdict",
  no_usable_area: "Hardly any usable roof",
  no_layout: "No room for whole blocks of panels",
  open_ground: "A site with yards, not one roof",
  several_buildings: "Several buildings, not one roof",
  not_looked: "Rehearsal: photo not looked at",
  implausible: "Verdict not plausible",
  opted_out: "Owner opted out",
  mismatch: "Numbers did not match",
  cap: "Campaign cap reached",
};
export const skipLabel = (code) => SKIP_LABEL[code] || humanise(code) || "Skipped";
export const STATUS_LABEL = { proposed: "Proposed", awaiting_approval: "Waiting for a person", approved: "Approved", exported: "Exported for print", rejected: "Rejected", blocked: "Blocked by a check", skipped: "Skipped", candidate: "Candidate", inspected: "Inspected", estimated: "Estimated", opted_out: "Opted out", pending: "Waiting for a person" };
export const statusLabel = (s) => STATUS_LABEL[s] || humanise(s) || "Unknown";
// Tag colours reuse the classes app.css already has (.tag.ok / .hold / .block / .muted).
export const statusTone = (s) => ({ proposed: "hold", awaiting_approval: "hold", pending: "hold", approved: "ok", exported: "ok", rejected: "block", blocked: "block", skipped: "block", opted_out: "block" })[s] || "muted";
// The four groups the gallery filters on.
export const cardGroup = (s) => (["proposed", "awaiting_approval", "pending"].includes(s) ? "proposed" : s === "approved" ? "approved" : s === "exported" ? "exported" : "other");

// ---------- geometry ----------
const M_PER_DEG = 111320;
export const mPerDegLon = (lat) => M_PER_DEG * Math.cos((lat * Math.PI) / 180);
export const mPerDegLat = () => M_PER_DEG;
export const ICGC_WMS = "https://geoserveis.icgc.cat/servei/catalunya/orto-territorial/wms";
export const ICGC_NAME = "ICGC orthophoto, Institut Cartografic i Geologic de Catalunya, CC BY 4.0";
// Catalonia, the only place the ICGC photos cover: [west, south, east, north].
export const CATALONIA = [0.15, 40.5, 3.35, 42.9];
// The national photos (PNOA), for the rest of Spain, islands included. Same kind of call, no key.
export const PNOA_WMS = "https://www.ign.es/wms-inspire/pnoa-ma";
export const PNOA_NAME = "PNOA orthophoto, Sistema Cartografico Nacional (IGN Spain), CC BY 4.0 scne.es";
export const SPAIN = [-18.3, 27.5, 4.6, 43.95];
export const inBbox = (b, lon, lat) => lon >= b[0] && lon <= b[2] && lat >= b[1] && lat <= b[3];
// The server says which service covers a place or a roof ("icgc" or "pnoa"), from its region.
export const photoService = (v) => (v === "pnoa" ? "pnoa" : "icgc");
// May this page ask that service for a photo of this point?
export const photoOk = (service, lon, lat) => lon !== null && lat !== null && (photoService(service) === "pnoa" ? POLICY.pnoa && inBbox(SPAIN, lon, lat) : POLICY.icgc && inBbox(CATALONIA, lon, lat));

// WMS 1.1.1 with EPSG:4326 wants BBOX=minlon,minlat,maxlon,maxlat (see ORBIT.md).
// bg: the colour ("RRGGBB") the service paints where it has no photo (open sea, across a border).
// Without it a JPEG comes back white there; the night screens ask for their own dark instead.
export function wmsUrl(b, width, height, { layer = "ortofoto_color_provisional", png = false, service = "icgc", bg = "" } = {}) {
  const f = (v) => Number(v).toFixed(6);
  const pnoa = photoService(service) === "pnoa";
  if (pnoa) layer = "OI.OrthoimageCoverage";
  return `${pnoa ? PNOA_WMS : ICGC_WMS}?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=${encodeURIComponent(layer)}&STYLES=&SRS=EPSG:4326&BBOX=${f(b[0])},${f(b[1])},${f(b[2])},${f(b[3])}&WIDTH=${Math.round(width)}&HEIGHT=${Math.round(height)}&FORMAT=${png ? "image/png&TRANSPARENT=TRUE" : `image/jpeg${/^[0-9A-Fa-f]{6}$/.test(bg) ? `&BGCOLOR=0x${bg.toUpperCase()}` : ""}`}`;
}

// Any bbox spelling -> [west, south, east, north], or null.
export function normBbox(b) {
  if (!b) return null;
  let out = null;
  if (Array.isArray(b) && b.length === 4) out = b.map(Number);
  else if (typeof b === "object") {
    const w = num(pick(b, "minLon", "west", "w", "minlon", "min_lon", "xmin"));
    const s = num(pick(b, "minLat", "south", "s", "minlat", "min_lat", "ymin"));
    const e = num(pick(b, "maxLon", "east", "e", "maxlon", "max_lon", "xmax"));
    const n = num(pick(b, "maxLat", "north", "n", "maxlat", "max_lat", "ymax"));
    out = [w, s, e, n];
  }
  if (!out || out.some((v) => v === null || !Number.isFinite(v)) || out[0] >= out[2] || out[1] >= out[3]) return null;
  return out;
}

export function ringsBbox(rings) {
  let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
  for (const ring of rings) for (const [lon, lat] of ring) {
    if (lon < w) w = lon;
    if (lon > e) e = lon;
    if (lat < s) s = lat;
    if (lat > n) n = lat;
  }
  return Number.isFinite(w) ? [w, s, e, n] : null;
}

// Grow a bbox by `pad` (share of its size on each side) and shape it to width/height = aspect on the ground.
export function fitBbox(b, aspect = 4 / 3, pad = 0.3, minM = 80) {
  const lat = (b[1] + b[3]) / 2, lon = (b[0] + b[2]) / 2;
  const mLon = mPerDegLon(lat);
  let w = Math.max((b[2] - b[0]) * mLon * (1 + 2 * pad), minM);
  let h = Math.max((b[3] - b[1]) * M_PER_DEG * (1 + 2 * pad), minM / aspect);
  if (w / h < aspect) w = h * aspect;
  else h = w / aspect;
  return [lon - w / 2 / mLon, lat - h / 2 / M_PER_DEG, lon + w / 2 / mLon, lat + h / 2 / M_PER_DEG];
}
export const bboxWidthM = (b) => (b[2] - b[0]) * mPerDegLon((b[1] + b[3]) / 2);

// One point in any spelling -> [lon, lat]. Arrays are read as [lat, lon] (the backend's
// convention) unless `lonFirst` says otherwise.
function normPoint(p, lonFirst) {
  if (Array.isArray(p)) {
    const a = Number(p[0]), b = Number(p[1]);
    if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
    return lonFirst ? [a, b] : [b, a];
  }
  if (p && typeof p === "object") {
    const lat = num(pick(p, "lat", "latitude", "y")), lon = num(pick(p, "lon", "lng", "longitude", "x"));
    return lat === null || lon === null ? null : [lon, lat];
  }
  return null;
}
function normRing(ring, lonFirst) {
  const out = arr(ring).map((p) => normPoint(p, lonFirst)).filter(Boolean);
  return out.length >= 3 ? out : null;
}
// Outline in any of the shapes a backend might send -> list of rings ([lon, lat] points),
// exteriors and holes together (drawn with the even-odd rule).
// `parts`, when given, is filled with the same outline as [{ exterior, interiors }]: which ring
// is a courtyard matters to the panel layout, and a flat list of rings no longer says it.
function normRings(raw, hint, parts = []) {
  const rings = [];
  // hole: the ring is a courtyard of the part before it; otherwise it starts a new part
  const add = (ring, lonFirst, hole = false) => {
    const r = normRing(ring, lonFirst);
    if (!r) return;
    rings.push(r);
    if (hole && parts.length) parts[parts.length - 1].interiors.push(r);
    else parts.push({ exterior: r, interiors: [] });
  };
  const polys = pick(raw, "polygons");
  if (Array.isArray(polys)) {
    for (const p of polys) {
      if (p && !Array.isArray(p) && p.exterior) {
        const before = parts.length;
        add(p.exterior, false);
        if (parts.length > before) for (const h of arr(p.interiors)) add(h, false, true);
      } else if (Array.isArray(p) && Array.isArray(p[0]) && Array.isArray(p[0][0])) p.forEach((r, i) => add(r, false, i > 0));
      else add(p, false);
    }
  }
  const geo = pick(raw, "geometry", "geojson");
  if (!rings.length && geo?.coordinates) {
    const c = geo.coordinates;
    if (geo.type === "MultiPolygon") for (const poly of c) poly.forEach((r, i) => add(r, true, i > 0));
    else c.forEach((r, i) => add(r, true, i > 0));
  }
  if (!rings.length) {
    const o = pick(raw, "outline", "ring", "exterior", "polygon", "pts", "points");
    if (Array.isArray(o) && o.length) {
      const nested = Array.isArray(o[0]) && Array.isArray(o[0][0]);
      const first = nested ? o[0][0] : o[0];
      // [lat, lon] by default; flip when the first number cannot be a latitude or the hint says so.
      let lonFirst = Array.isArray(first) && Math.abs(Number(first[0])) > 90;
      if (hint && Array.isArray(first) && !lonFirst) lonFirst = Math.abs(first[0] - hint.lon) + Math.abs(first[1] - hint.lat) < Math.abs(first[1] - hint.lon) + Math.abs(first[0] - hint.lat);
      if (nested) for (const r of o) add(r, lonFirst);
      else add(o, lonFirst);
    }
  }
  return rings;
}

// ---------- normalisers ----------
export function normPlace(raw) {
  if (!raw || typeof raw !== "object") return null;
  const c = pick(raw, "center", "centre", "centroid", "location", "coords");
  const pt = c ? normPoint(c, Array.isArray(c) && Math.abs(Number(c[0])) > 90) : null;
  const lat = num(pick(raw, "lat", "latitude")) ?? pt?.[1] ?? null;
  const lon = num(pick(raw, "lon", "lng", "longitude")) ?? pt?.[0] ?? null;
  if (lat === null || lon === null) return null;
  const y = pick(raw, "kwhPerKwp", "yield.kwhPerKwp", "yieldKwhPerKwp", "pvgis_kwh_per_kwp", "yield_kwh_per_kwp", "pvgis", "yield");
  return {
    id: String(pick(raw, "id", "slug", "name") ?? ""),
    name: String(pick(raw, "name", "label", "id") ?? ""),
    country: String(pick(raw, "country", "countryName") ?? ""),
    lat, lon,
    yieldKwh: typeof y === "object" ? null : num(y),
    score: num(pick(raw, "score", "rank")),
    // Its place in the explorer's ranking, why it was set aside (if it was), how many large roofs
    // the register showed at its centre (when the explorer looked), the side of the window it reads.
    rank: num(raw.rank),
    setAside: String(raw.setAside ?? ""),
    roofsSeen: num(raw.roofsSeen),
    scanM: num(raw.scanM),
    // "sun": a point of the world grid; "estate": an industrial area found in OpenStreetMap.
    kind: ["sun", "estate"].includes(raw.kind) ? raw.kind : "",
    region: String(pick(raw, "region") ?? ""),
    regionName: String(pick(raw, "regionName") ?? ""),
    photoService: photoService(raw.photoService),
    estateKind: String(pick(raw, "estateKind") ?? "").replace(/[^a-z_]/g, "").replace(/_/g, " "),
    areaHa: num(pick(raw, "areaHa")),
    status: String(pick(raw, "status", "state") ?? "ranked"),
    reason: String(pick(raw, "reason", "why", "note") ?? ""),
    bbox: normBbox(pick(raw, "bbox", "scanBbox", "area")),
    // Latest satellite pass over the place, when the API reports one.
    pass: raw.pass && typeof raw.pass === "object" && raw.pass.datetime ? { datetime: String(raw.pass.datetime), cloud: num(pick(raw.pass, "cloudCover", "cloud_cover")), source: String(pick(raw.pass, "source") ?? "") } : null,
  };
}

function normInspection(v) {
  if (!v || typeof v !== "object") return null;
  return {
    roofType: String(pick(v, "roof_type", "roofType", "type") ?? "unknown"),
    panels: String(pick(v, "existing_panels", "existingPanels", "panels") ?? "unknown"),
    obstructions: arr(pick(v, "obstructions")).map(String).slice(0, 5),
    usable: num(pick(v, "usable_fraction", "usableFraction", "usable")),
    confidence: num(pick(v, "confidence")),
    reason: String(pick(v, "reason", "why") ?? ""),
  };
}

function normEstimate(e, roof) {
  if (!e || typeof e !== "object") return null;
  const a = pick(e, "assumptions") || pick(roof, "assumptions") || {};
  const kwh = num(pick(e, "kwh_year", "kwhYear", "kwh"));
  const kwp = num(pick(e, "kwp", "kWp"));
  if (kwh === null && kwp === null) return null;
  return {
    kwp, kwh,
    homes: num(pick(e, "homes")),
    areaM2: num(pick(e, "inputs.area_m2", "inputs.areaM2", "area_m2", "areaM2")) ?? num(pick(roof, "areaM2", "area_m2")),
    usable: num(pick(e, "inputs.usable_fraction", "inputs.usableFraction")) ?? num(pick(a, "usable_fraction", "usableFraction")),
    // what the inspector judged usable, when whole blocks of panels cover less and the estimate counts less
    judged: num(pick(e, "layout.judged")),
    yieldKwh: num(pick(e, "inputs.pvgis_kwh_per_kwp", "inputs.yieldKwhPerKwp", "pvgis_kwh_per_kwp")) ?? num(pick(a, "pvgis_kwh_per_kwp")) ?? num(pick(roof, "yield.kwhPerKwp", "pvgis_kwh_per_kwp")),
    kwpPerM2: num(pick(a, "kwp_per_m2", "kwpPerM2")),
    homeKwh: num(pick(a, "home_kwh_year", "homeKwhYear")),
    tiltDeg: num(pick(a, "tilt_deg", "tiltDeg")) ?? num(pick(roof, "yield.tiltDeg")),
    lossPct: num(pick(a, "system_loss_pct", "systemLossPct")) ?? num(pick(roof, "yield.lossPct")),
  };
}

// The trees of the roof's plot, as the server stored them (src/orbit/trees.js): counts, the
// lines of new trees and their points as [lat, lon]. Anything malformed is dropped.
function normTrees(t) {
  if (!t || typeof t !== "object" || !t.plot) return null;
  const lines = arr(t.lines).filter((l) => l && Number.isFinite(Number(l.trees))).slice(0, 12).map((l) => ({ side: String(l.side ?? "").replace(/[^a-z-]/g, "").slice(0, 12), trees: Number(l.trees), lengthM: num(l.lengthM) ?? 0 }));
  const why = {};
  for (const [k, v] of Object.entries(t.why && typeof t.why === "object" ? t.why : {})) if (/^[a-z]{3,10}$/.test(k) && Number.isFinite(Number(v))) why[k] = Number(v);
  const R = t.rules && typeof t.rules === "object" ? t.rules : {};
  return {
    plot: { ref: String(t.plot.ref ?? "").replace(/[^0-9A-Za-z]/g, "").slice(0, 20), areaM2: num(t.plot.areaM2), openM2: num(t.plot.openM2) },
    standing: Math.max(0, Math.round(num(t.standing) ?? 0)),
    planned: arr(t.planned).filter((p) => Array.isArray(p) && Number.isFinite(Number(p[0])) && Number.isFinite(Number(p[1]))).slice(0, 80).map((p) => [Number(p[0]), Number(p[1])]),
    lines, why, tried: num(t.tried) ?? 0, shadeM2: num(t.shadeM2) ?? 0,
    rules: { spacingM: num(R.spacingM) ?? 8, stripM: num(R.stripM) ?? 9, crownAtMaturityM: num(R.crownAtMaturityM) ?? 3, fenceInsetM: num(R.fenceInsetM) ?? 2.5 },
    source: String(t.source ?? "").slice(0, 200),
  };
}
export const treeNote = (roof) => (roof?.trees ? treeSentence(roof.trees) : "");
export const treeBrief = (roof) => (roof?.trees ? treeShort(roof.trees) : "");

export function normRoof(raw, { demo = false } = {}) {
  if (!raw || typeof raw !== "object") return null;
  const id = String(pick(raw, "id", "ref", "reference") ?? "");
  const cen = pick(raw, "centroid", "center", "centre");
  const cpt = cen ? normPoint(cen, Array.isArray(cen) && Math.abs(Number(cen[0])) > 90) : null;
  const hint = cpt ? { lon: cpt[0], lat: cpt[1] } : num(raw.lat) !== null && num(pick(raw, "lon", "lng")) !== null ? { lon: num(pick(raw, "lon", "lng")), lat: num(raw.lat) } : null;
  const parts = [];
  const rings = normRings(raw, hint, parts);
  const bbox = (rings.length ? ringsBbox(rings) : null) || normBbox(raw.bbox);
  const lon = hint?.lon ?? (bbox ? (bbox[0] + bbox[2]) / 2 : null);
  const lat = hint?.lat ?? (bbox ? (bbox[1] + bbox[3]) / 2 : null);
  const inspection = normInspection(pick(raw, "inspection", "verdict"));
  const estimate = normEstimate(pick(raw, "estimate"), raw);
  const skip = pick(raw, "skip", "skipped");
  const skipCode = String((skip && typeof skip === "object" ? pick(skip, "code", "kind") : null) ?? pick(raw, "skipCode", "skip_code", "skipKind") ?? "");
  const skipReason = String((skip && typeof skip === "object" ? pick(skip, "reason", "why") : typeof skip === "string" ? skip : null) ?? pick(raw, "skipReason", "skip_reason", "reason") ?? "");
  let status = String(pick(raw, "status", "state") ?? "");
  if (!status) status = skipCode || skipReason ? "skipped" : raw.cardId ? "proposed" : estimate ? "estimated" : inspection ? "inspected" : "candidate";
  if (raw.optedOut) status = "opted_out";

  // The picture. Prefer the cached tile the inspector looked at (same origin); it can only be
  // overlaid when the API says which bbox it covers. Otherwise ask the ICGC for our own window.
  const t = pick(raw, "tile") || {};
  const tb = normBbox(pick(t, "bbox")) || normBbox(pick(raw, "tileBbox", "tile_bbox"));
  const own = bbox ? fitBbox(bbox) : lat !== null ? fitBbox([lon, lat, lon, lat], 4 / 3, 0, 160) : null;
  const tw = num(pick(t, "width", "w")) || 1024, th = num(pick(t, "height", "h")) || 768;
  const service = photoService(pick(t, "service") ?? raw.photoService);
  const direct = (b, w, h) => wmsUrl(b, w, h, { service, layer: String(pick(t, "layer") ?? "ortofoto_color_provisional") });
  const covered = photoOk(service, lon, lat);
  let image = null;
  const given = pick(raw, "tileUrl", "tile_url", "tile.url");
  const tileUrl = safePath(given) ? given : !demo && id && pick(raw, "tile") ? `/api/orbit/tile/${encodeURIComponent(id)}.jpg` : null;
  if (tileUrl && tb) image = { url: tileUrl, bbox: tb, w: tw, h: th, fallback: covered ? direct(tb, tw, th) : null };
  // The sample run has no server behind it: it asks the photo service for the very window the inspector looked at.
  else if (demo && tb && covered) image = { url: direct(tb, tw, th), bbox: tb, w: tw, h: th, fallback: null };
  else if (own && covered) image = { url: direct(own, 1024, 768), bbox: own, w: 1024, h: 768, fallback: null };
  else if (own) image = { url: null, bbox: own, w: 1024, h: 768, fallback: null };
  if (image) {
    image.service = service;
    image.source = String(pick(t, "source", "attribution") ?? (image.url && !tileUrl ? (service === "pnoa" ? PNOA_NAME : ICGC_NAME) : ""));
    image.captureDate = pick(t, "captureDate", "capture_date", "captured", "date") ?? null;
  }
  const text = pick(raw, "text") || {};
  return {
    id, ref: String(pick(raw, "ref", "reference", "id") ?? ""),
    placeId: String(pick(raw, "placeId", "place_id", "place") ?? ""),
    use: String(pick(raw, "use", "currentUse") ?? ""),
    year: pick(raw, "year") ? String(raw.year) : "",
    dwellings: num(pick(raw, "dwellings", "numberOfDwellings")),
    areaM2: num(pick(raw, "areaM2", "area_m2", "area")) ?? estimate?.areaM2 ?? null,
    rings, parts, steps: Array.isArray(raw.steps) ? raw.steps : [], keepOut: Array.isArray(raw.keepOut) ? raw.keepOut : null, bbox, lon, lat, status, skipCode, skipReason, inspection, estimate, image,
    yieldSource: String(pick(raw, "yield.source") ?? ""),
    lines: arr(pick(text, "lines") ?? pick(raw, "lines")).map(String).slice(0, 3),
    // How the explorer got to this roof: [number, words] rows made by the server, never by a model.
    trail: arr(raw.trailRows).filter((x) => Array.isArray(x) && x.length === 2 && Number.isFinite(Number(x[0]))).slice(0, 8).map(([n, w]) => [Number(n), String(w).slice(0, 120)]),
    trailNote: String(raw.trailNote ?? "").slice(0, 120),
    pageText: String(pick(text, "pageText", "page_text") ?? pick(raw, "pageText") ?? ""),
    address: String(pick(raw, "address") ?? ""),
    cardId: String(pick(raw, "cardId", "card_id", "card.id", "card.code") ?? ""),
    cardStatus: String(pick(raw, "cardStatus", "card_status", "card.status") ?? ""),
    optedOut: !!raw.optedOut,
    blocked: arr(pick(raw, "blocked.problems")).map(String),
    trees: normTrees(raw.trees),
    treesNote: String(raw.treesNote ?? "").slice(0, 200),
    visits: num(pick(raw, "visits")),
    notes: {},
  };
}

export function normCard(raw) {
  if (!raw || typeof raw !== "object") return null;
  return {
    id: String(pick(raw, "id", "code") ?? ""),
    code: String(pick(raw, "code", "id") ?? ""),
    roofId: String(pick(raw, "roofId", "roof_id", "roof", "ref") ?? ""),
    status: String(pick(raw, "status", "state") ?? "proposed"),
    lines: arr(pick(raw, "lines", "text.lines")).map(String).slice(0, 3),
    costEur: num(pick(raw, "costEur", "cost_eur", "cost.eur", "modelCostEur", "cost")),
    createdAt: pick(raw, "createdAt", "created_at", "ts") ?? null,
    visits: num(pick(raw, "visits", "visitCount")),
    feedback: pick(raw, "feedback") ?? null,
    approvalId: String(pick(raw, "approvalId", "approval_id") ?? ""),
    url: safePath(pick(raw, "url", "cardUrl")),
    roofUrl: safePath(pick(raw, "roofUrl", "roof_url")),
  };
}

export function normState(raw, { demo = false } = {}) {
  const s = raw && typeof raw === "object" ? (raw.state && typeof raw.state === "object" && !raw.places ? raw.state : raw) : {};
  const places = arr(s.places).map(normPlace).filter(Boolean);
  const roofs = arr(s.roofs).map((r) => normRoof(r, { demo })).filter(Boolean);
  const cards = arr(s.cards).map(normCard).filter(Boolean);
  const roofById = new Map(roofs.map((r) => [r.id, r]));
  for (const c of cards) {
    const r = roofById.get(c.roofId) || roofs.find((x) => x.cardId === c.id || x.ref === c.roofId);
    if (!r) continue;
    c.roofId = r.id;
    if (!r.cardId) r.cardId = c.id;
    r.cardStatus = c.status;
    if (!c.lines.length) c.lines = r.lines;
  }
  const k = s.counters && typeof s.counters === "object" ? s.counters : {};
  const byReasonRaw = pick(k, "skippedByReason", "skipped_by_reason", "skipReasons", "skips", "skippedBy") ?? (typeof k.skipped === "object" ? k.skipped : null);
  let byReason = {};
  if (byReasonRaw && typeof byReasonRaw === "object" && !Array.isArray(byReasonRaw)) for (const [code, n] of Object.entries(byReasonRaw)) if (num(n)) byReason[code] = num(n);
  if (!Object.keys(byReason).length) for (const r of roofs) if (r.status === "skipped") byReason[r.skipCode || "skipped"] = (byReason[r.skipCode || "skipped"] || 0) + 1;
  const skippedTotal = Object.values(byReason).reduce((a, b) => a + b, 0);
  const counters = {
    places: num(pick(k, "placesLooked", "placesLookedAt", "places_looked", "places", "ranked")) ?? places.filter((p) => p.status !== "ranked").length,
    buildings: num(pick(k, "buildingsScanned", "buildings", "scanned")),
    inspected: num(pick(k, "roofsInspected", "roofs_inspected", "inspected", "inspections")) ?? roofs.filter((r) => r.inspection).length,
    proposed: num(pick(k, "cardsProposed", "cards_proposed", "proposed", "cards")) ?? cards.length,
    approved: num(pick(k, "cardsApproved", "cards_approved", "approved")) ?? cards.filter((x) => ["approved", "exported"].includes(x.status)).length,
    visits: num(pick(k, "visits")),
    optOuts: num(pick(k, "optOuts", "opt_outs")),
    skipped: (typeof k.skipped === "number" ? k.skipped : num(pick(k, "skippedTotal", "skipped_total"))) ?? skippedTotal,
    byReason,
  };
  const sp = typeof s.spend === "number" ? { eur: s.spend } : s.spend && typeof s.spend === "object" ? s.spend : {};
  const eur = num(pick(sp, "eur", "costEur", "totalEur", "cost_eur", "total")) ?? 0;
  const spend = {
    eur,
    budgetEur: num(pick(sp, "budgetEur", "keyEur", "capEur", "budget_eur", "budget")),
    perCardEur: num(pick(sp, "perCardEur", "per_card_eur", "eurPerCard")) ?? (counters.proposed ? eur / counters.proposed : null),
    printPostEur: num(pick(sp, "printPostEurPerCard", "printPostEur")) ?? 1,
  };
  const c = s.campaign && typeof s.campaign === "object" ? s.campaign : {};
  const campaign = {
    id: String(pick(c, "id") ?? ""),
    company: String(pick(c, "company", "companyName") ?? ""),
    status: String(pick(c, "status", "stage", "state") ?? ""),
    mock: !!pick(c, "mock", "mockLlm"),
    stage: String(pick(c, "stage") ?? ""),
    mission: String(pick(c, "mission") ?? ""),
    placeId: String(pick(c, "placeId", "place_id") ?? ""),
    killed: !!pick(c, "killed", "stopped") || !!s.killed,
    notStarted: !!pick(c, "notStarted"), // a fresh install, held until the team starts it on the setup page
    maxCards: num(pick(c, "maxCards", "max_cards", "cap")),
    runnerAlive: pick(c, "runner.alive", "runnerAlive") ?? pick(s, "runner.alive") ?? null,
    runnerStatus: String(pick(c, "runner.status") ?? ""),
  };
  const approvals = arr(s.approvals).filter((a) => a && typeof a === "object").map((a) => ({ id: String(pick(a, "id") ?? ""), status: String(pick(a, "status") ?? "pending"), action: String(pick(a, "action") ?? ""), cardIds: arr(pick(a, "cardIds", "cards")).map(String), reason: String(pick(a, "reason", "note") ?? ""), createdAt: pick(a, "createdAt", "ts") ?? null }));
  return { campaign, places, roofs, cards, counters, spend, approvals, demo };
}

// ---------- events ----------
export function classify(kind) {
  const k = String(kind || "").toLowerCase();
  // The box where a person asks the agent: the question, the answer, and what code refused or held back.
  if (/^(ask|answer)/.test(k)) return /refus|held/.test(k) ? "askguard" : "ask";
  if (/skip|guard|block|reject|opt_?out|denied|refus/.test(k)) return "skip";
  if (/error|fail|budget|kill|stop/.test(k)) return "error";
  if (/request_approval|approval_request/.test(k)) return "request";
  if (/approv|decision/.test(k)) return "approval";
  if (/export/.test(k)) return "export";
  if (/visit|feedback/.test(k)) return "public";
  if (/card|propos|writ|text/.test(k)) return "card";
  if (/estimat/.test(k)) return "estimate";
  if (/inspect|tile|verdict|roof/.test(k)) return "inspect";
  if (/scan|area|cadastre|building/.test(k)) return "scan";
  if (/country/.test(k)) return "country";
  if (/campaign|start/.test(k)) return "start";
  if (/choose|chose|select|pick|zoom|go_?to|travel/.test(k)) return "choose";
  if (/rank|place|look|yield|planet|score|world/.test(k)) return "place";
  return "other";
}
export function normEvent(e) {
  const kind = String(pick(e, "kind", "type") ?? "");
  return { ts: pick(e, "ts", "time") ?? new Date().toISOString(), actor: String(pick(e, "actor") ?? ""), kind, cls: classify(kind), summary: String(pick(e, "summary", "message", "text") ?? ""), ref: pick(e, "ref", "data.ref") !== undefined ? String(pick(e, "ref", "data.ref")) : "" };
}
export const eventTone = (e) => ({ askguard: "guard", ask: "think", skip: "guard", error: "guard", card: "money", approval: "money", export: "money", place: "think", choose: "think", country: "think" })[e.cls] || "";
export function feedItem(e) {
  const li = document.createElement("li");
  li.className = eventTone(e);
  li.innerHTML = `<span class="t">${esc(clock(e.ts).slice(0, 5))}</span><span><span class="who">${esc(e.actor)}</span>${esc(e.summary)}</span>`;
  return li;
}

// Live events (SSE) with reconnect. Returns a function that closes the stream.
export function openStream(onEvent, onStatus = () => {}) {
  let es, closed = false, timer;
  const open = () => {
    es = new EventSource("/api/orbit/stream");
    es.onopen = () => onStatus(true);
    es.onmessage = (m) => {
      try {
        onEvent(normEvent(JSON.parse(m.data)));
      } catch {}
    };
    es.onerror = () => {
      es.close();
      onStatus(false);
      if (!closed) timer = setTimeout(open, 3000);
    };
  };
  open();
  return () => {
    closed = true;
    clearTimeout(timer);
    es?.close();
  };
}

// ---------- data access, with the demo fallback ----------
let demoPromise;
export const loadDemo = () => (demoPromise ||= fetch(DEMO_URL).then((r) => {
  if (!r.ok) throw new Error("The demo data file is missing.");
  return r.json();
}));

// { demo, why, state }. Falls back to the sample data when the API cannot be reached.
export async function getState() {
  if (!FORCE_DEMO) {
    try {
      return { demo: false, why: "", state: normState(await api("/api/orbit/state")) };
    } catch {}
  }
  const d = await loadDemo();
  return { demo: true, run: RUN, why: STATIC_COPY ? "the public copy, with no server behind it" : FORCE_DEMO ? "asked for with ?demo=1" : "the API did not answer", state: normState(d.state, { demo: true }) };
}
export async function liveState() {
  return normState(await api("/api/orbit/state"));
}

// Every scripted event at once, as if it had happened over the last minutes (cards, console).
export async function demoEvents() {
  const d = await loadDemo();
  const total = d.script.reduce((s, x) => s + x.wait, 0);
  let t = Date.now() - total * 1000;
  // A recorded campaign keeps the time each line was written (Madrid time); the sample run is timed back from now.
  return d.script.map((x) => { const at = new Date((t += x.wait * 1000)).toISOString(); return normEvent({ ...x.event, ts: x.event.ts || at }); });
}

// The sample state as it looked after some of the scripted steps.
function demoView(base, p) {
  const s = structuredClone(base);
  s.roofs = s.roofs.filter((r) => (p.roofStage[r.id] || 0) >= 1).map((r) => {
    const stage = p.roofStage[r.id];
    if (stage >= 4) return r;
    const setAsideAtScan = r.skip && !r.inspection;
    delete r.cardId;
    delete r.text;
    if (stage < 3) (delete r.estimate, delete r.trees, delete r.treesNote); // the trees are read with the estimate
    if (setAsideAtScan) return r;
    delete r.skip;
    if (stage < 2) delete r.inspection;
    r.status = stage >= 3 ? "estimated" : stage >= 2 ? "inspected" : "candidate";
    return r;
  });
  s.cards = s.cards.filter((c) => p.cards.has(c.id)).map((c) => ({ ...c, status: p.cardStatus[c.id] || "proposed" }));
  s.places = s.places.filter((pl) => p.places.has(pl.id)).map((pl) => ({ ...pl, status: p.place[pl.id] || "ranked", scanned: p.place[pl.id] === "scanned" }));
  s.approvals = arr(s.approvals).filter((a) => p.approvals.has(a.id)).map((a) => ({ ...a, status: p.approvalStatus[a.id] || "pending" }));
  s.counters = p.counters;
  s.spend = { ...s.spend, ...p.spend, perCardEur: undefined };
  s.campaign = { ...s.campaign, ...p.campaign };
  return normState(s, { demo: true });
}

// Replays the scripted run for the projector: onState(state) then onEvent(event), step by step,
// then starts again. Returns a function that stops it.
// ?speed=2 plays it twice as fast (for a recording), ?speed=0.5 half as fast.
const DEMO_SPEED = Math.min(8, Math.max(0.25, Number(qs.get("speed")) || 1));
// `hold` is asked once the run has ended and its last picture has stood for `pause` seconds:
// while it answers true the finished run stays (the projector holds it while a viewer has the camera).
// The sample run. from "end": the finished run at once (its log filled, no camera moves), which is
// how the projector opens; from "start": the story from the planet down, played once, which the
// viewer asks for ("Watch the run"). It then stays finished: it never starts again by itself.
// loop: true brings back the old endless replay (kept for a kiosk; nothing uses it).
export function runDemo({ onState, onEvent, onLoop = () => {}, onDone = () => {}, speed = DEMO_SPEED, pause = 14, hold = () => false, from = "start", loop = false }) {
  let stopped = false, timer;
  const sleep = (s) => new Promise((res) => (timer = setTimeout(res, (s * 1000) / speed)));
  (async () => {
    const d = await loadDemo();
    for (let round = 0; !stopped; round++) {
      const instant = round === 0 && from === "end";
      const p = { roofStage: {}, cards: new Set(), cardStatus: {}, places: new Set(), place: {}, approvals: new Set(), approvalStatus: {}, counters: { placesLooked: 0, roofsInspected: 0, cardsProposed: 0, skipped: 0, skippedByReason: {} }, spend: { eur: 0 }, campaign: { stage: "not started", status: "not started", placeId: null } };
      onLoop(round, { instant });
      if (!instant) onState(demoView(d.state, p));
      for (const step of d.script) {
        if (!instant) await sleep(step.wait);
        if (stopped) return;
        const set = step.set || {};
        Object.assign(p.roofStage, set.roofStage);
        Object.assign(p.cardStatus, set.cardStatus);
        Object.assign(p.place, set.place);
        Object.assign(p.approvalStatus, set.approvalStatus);
        for (const id of arr(set.showCards)) p.cards.add(id);
        for (const id of arr(set.showPlaces)) p.places.add(id);
        for (const id of arr(set.showApprovals)) p.approvals.add(id);
        if (set.counters) p.counters = set.counters;
        if (set.spend) p.spend = set.spend;
        if (set.campaign) p.campaign = { ...p.campaign, ...set.campaign };
        if (!instant) onState(demoView(d.state, p));
        onEvent(normEvent({ ...step.event, ts: step.event.ts || new Date().toISOString() }), { instant });
      }
      if (instant) onState(demoView(d.state, p));
      onDone({ instant });
      if (!loop) return;
      await sleep(pause);
      while (!stopped && hold()) await new Promise((res) => (timer = setTimeout(res, 400)));
    }
  })().catch((e) => console.error("demo replay failed", e));
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}

// One roof for the public page: by roof id, cadastre reference or card code.
export async function getRoof(id) {
  if (!FORCE_DEMO && id) {
    try {
      const r = await fetch(`/api/orbit/roof/${encodeURIComponent(id)}`, { headers: { accept: "application/json" } });
      const isJson = /json/.test(r.headers.get("content-type") || "");
      if (r.ok && isJson) {
        const raw = await r.json();
        // The API answers { roof, estimate, text, card, cardStatus, skipped, notes }; fold it into one roof.
        const body = raw?.roof && typeof raw.roof === "object" ? { ...raw.roof, estimate: raw.estimate ?? raw.roof.estimate, text: raw.text ?? raw.roof.text, skip: raw.skipped ?? raw.roof.skip, card: raw.card ?? raw.roof.card, cardStatus: raw.cardStatus ?? raw.roof.cardStatus } : raw;
        const roof = normRoof(body);
        if (roof) {
          if (!roof.cardId && body?.card?.id) roof.cardId = String(body.card.id);
          const n = raw?.notes && typeof raw.notes === "object" ? raw.notes : {};
          roof.notes = { disclosure: String(n.disclosure ?? ""), optOut: String(n.optOut ?? ""), estimate: String(n.estimate ?? ""), recipient: String(n.recipient ?? ""), photo: String(n.photo ?? "") };
        }
        return { demo: false, roof, status: 200 };
      }
      // A JSON "no such roof" from the real API is an answer, not a reason to show sample data.
      if (isJson && r.status >= 400 && r.status < 500) return { demo: false, roof: null, status: r.status };
    } catch {}
  }
  const d = await loadDemo();
  const state = normState(d.state, { demo: true });
  const key = String(id || "").toUpperCase();
  const card = state.cards.find((c) => c.id.toUpperCase() === key || c.code.toUpperCase() === key);
  const roof = state.roofs.find((r) => r.id.toUpperCase() === key || r.cardId.toUpperCase() === key) || (card && state.roofs.find((r) => r.id === card.roofId)) || (FORCE_DEMO && !id ? state.roofs.find((r) => r.cardId) : null);
  return { demo: true, roof: roof || null, status: roof ? 200 : 404 };
}

// ---------- the roof picture ----------
let uid = 0;
const ringPath = (ring, b, w, h) => `M${ring.map(([lon, lat]) => `${(((lon - b[0]) / (b[2] - b[0])) * w).toFixed(1)},${(((b[3] - lat) / (b[3] - b[1])) * h).toFixed(1)}`).join("L")}Z`;
export const roofPath = (rings, b, w, h) => rings.map((r) => ringPath(r, b, w, h)).join("");

// The panels of a roof: the one layout every picture draws (see panel-plan.js). Whole blocks
// in rows, 1 m clear of every edge and of every line where the roof changes height (roof.steps,
// from the register's floor counts) and 0.5 m clear of everything its photo shows standing on it
// (roof.keepOut, read by code once the AI looked), covering exactly the share of the roof the
// estimate counts. Worked out once per roof and share.
const plans = new Map();
export function planOf(roof) {
  const usable = roof?.estimate?.usable ?? roof?.inspection?.usable;
  if (!roof?.parts?.length || !(usable > 0)) return null;
  const key = `${roof.id}|${usable}|${roof.parts.length}|${roof.parts[0].exterior.length}|${roof.steps?.length || 0}|${roof.keepOut ? roof.keepOut.length : "-"}`;
  if (!plans.has(key)) {
    if (plans.size > 300) plans.delete(plans.keys().next().value);
    plans.set(key, planForRoof(roof.parts, usable, { lonFirst: true, steps: roof.steps, keepOut: roof.keepOut }));
  }
  return plans.get(key);
}
// The blocks as one SVG path. `pt` turns a [lon, lat] point into "x,y" in the picture's own units.
// joints: the line along the middle of each block, where two rows of panels meet.
export function planPaths(plan, pt) {
  let blocks = "", joints = "";
  for (const c of geoBlocks(plan)) {
    const q = c.map(([lat, lon]) => pt([lon, lat]));
    blocks += `M${q.join("L")}Z`;
    const mid = (i, j) => pt([(c[i][1] + c[j][1]) / 2, (c[i][0] + c[j][0]) / 2]);
    joints += `M${mid(0, 3)}L${mid(1, 2)}`;
  }
  return { blocks, joints };
}
export const planNote = (roof) => planSentence(planOf(roof));

export function creditText(image) {
  if (!image) return "";
  const src = image.source || "source not provided";
  const date = image.captureDate ? `captured ${String(image.captureDate).slice(0, 10)}` : "capture date not provided";
  return `Photo: ${src} · ${date}`;
}

// ---------- map and postal parts ----------
// A coordinate the way a map sheet prints it: 41°20'00.4"N.
export function dms(deg, axis, places = 1) {
  const hemi = axis === "lat" ? (deg >= 0 ? "N" : "S") : deg >= 0 ? "E" : "W";
  const a = Math.abs(deg), d = Math.floor(a), mf = (a - d) * 60, m = Math.floor(mf);
  let sec = ((mf - m) * 60).toFixed(places), mm = m, dd = d;
  if (Number(sec) >= 60) { sec = (0).toFixed(places); mm += 1; }
  if (mm >= 60) { mm = 0; dd += 1; }
  return `${dd}°${String(mm).padStart(2, "0")}'${sec.padStart(places ? places + 3 : 2, "0")}"${hemi}`;
}
// A scale bar for a picture of a known width: the longest round length that fits in about a third of it.
export function scaleBar(widthM, { share = 0.34 } = {}) {
  const max = widthM * share;
  const nice = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000, 1000000];
  const len = [...nice].reverse().find((n) => n <= max) || nice[0];
  const unit = len >= 1000 ? "km" : "m", k = len >= 1000 ? 1000 : 1;
  return { len, frac: len / widthM, labels: ["0", String(len / 2 / k), `${len / k} ${unit}`] };
}
export const ORBIT_GLYPH = `<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="12" rx="10.2" ry="5" transform="rotate(-26 12 12)" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="19.9" cy="7" r="2.1" fill="currentColor"/></svg>`;
// A postmark: a ring with lettering round it, and one or two words in the middle.
export function postmark(around, middle = [], cls = "") {
  const id = `pm${++uid}`;
  const mid = middle.filter(Boolean).slice(0, 2);
  // Middle lines are squeezed to the inner ring when they are long, so no lettering ever crosses it.
  const line = (m, i) => {
    const size = mid.length === 1 ? 12.5 : i === 0 ? 11.5 : 8.6, y = mid.length === 1 ? 54 : 48 + i * 11;
    const fit = m.length * size * 0.5 > 44 ? ' textLength="44" lengthAdjust="spacingAndGlyphs"' : "";
    return `<text x="50" y="${y}" text-anchor="middle"${fit} font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="700" font-size="${size}" letter-spacing=".6" fill="currentColor">${esc(m.toUpperCase())}</text>`;
  };
  return `<span class="postmark ${cls}" role="img" aria-label="${esc([around, ...mid].join(", "))}"><svg viewBox="0 0 100 100"><defs><path id="${id}" d="M50 85a35 35 0 1 1 0 -70a35 35 0 1 1 0 70"/></defs><circle cx="50" cy="50" r="47.5" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="50" cy="50" r="27" fill="none" stroke="currentColor" stroke-width="1"/><text font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="700" font-size="10.6" letter-spacing="1.5" fill="currentColor"><textPath href="#${id}" startOffset="50%" text-anchor="middle">${esc(around.toUpperCase())}</textPath></text>${mid.map(line).join("")}</svg></span>`;
}
// What has happened to a card, as its postmark.
export function cardPostmark(status) {
  const group = cardGroup(status);
  if (group === "approved") return postmark("Postcards from Orbit", ["approved", "by a person"]);
  if (group === "exported") return postmark("Postcards from Orbit", ["sent to", "print"]);
  if (group === "proposed") return postmark("Nothing is printed yet", ["waiting", "for a person"], "waiting");
  return postmark("Postcards from Orbit", [statusLabel(status)], "waiting");
}
// The wavy lines a sorting office prints across a stamp.
export const WAVES = `<svg class="waves" viewBox="0 0 64 26" aria-hidden="true"><path d="M0 4q8-6 16 0t16 0 16 0 16 0M0 11q8-6 16 0t16 0 16 0 16 0M0 18q8-6 16 0t16 0 16 0 16 0M0 25q8-6 16 0t16 0 16 0 16 0" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>`;
// A stamp whose face value is what the AI cost for this one card.
export const stamp = (costEur, cls = "") => `<span class="stamp ${cls}" title="What the AI model cost for this card"><div>${ORBIT_GLYPH}<b>${costEur === null || costEur === undefined ? "–" : esc(euro(costEur))}</b><small>model cost</small></div></span>`;

// Aerial photo + cadastre outline + panel pattern, framed as a plate, as an HTML string. Its margin
// carries the photo's real coordinates and its caption a real scale bar. Call wireImages(root)
// after inserting it so a failed photo falls back gracefully (no inline handlers: CSP).
// bare: only the picture, with no frame, coordinates or caption (for small postcards).
export function roofFigure(roof, { panels = true, credit = true, lazy = true, bare = false } = {}) {
  const im = roof?.image;
  if (!im) return `<figure class="plate nophoto${bare ? " bare" : ""}"><div class="frame"><div class="pic"><div class="ph">No photo for this building</div></div></div></figure>`;
  const { w, h, bbox } = im;
  const d = roof.rings.length ? roofPath(roof.rings, bbox, w, h) : "";
  const skipped = roof.status === "skipped" || roof.status === "opted_out";
  const draw = panels && !skipped && d && roof.status !== "candidate";
  const widthM = bboxWidthM(bbox);
  // The panels: the same whole blocks as on the printed card and in the visit (planOf).
  const plan = draw ? planOf(roof) : null;
  const px = ([lon, lat]) => `${(((lon - bbox[0]) / (bbox[2] - bbox[0])) * w).toFixed(1)},${(((bbox[3] - lat) / (bbox[3] - bbox[1])) * h).toFixed(1)}`;
  const pp = plan?.blocks?.length ? planPaths(plan, px) : null;
  // The new trees of the plot's plan: the same points as on the printed card and in the visit,
  // each drawn to the width its crown is assumed to reach.
  const planted = draw && pp ? roof.trees?.planned || [] : [];
  const crownPx = (((roof.trees?.rules?.crownAtMaturityM || 3) / ((bbox[3] - bbox[1]) * 111320)) * h).toFixed(1);
  const dots = planted.length ? `<g class="trees">${planted.map(([lat, lon]) => { const [x, y] = px([lon, lat]).split(","); return `<circle cx="${x}" cy="${y}" r="${crownPx}"/>`; }).join("")}</g>` : "";
  const over = `<svg class="over" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Aerial photo with the building outline${pp ? " and a possible panel layout" : ""}${dots ? " and a possible line of new trees" : ""}">${pp ? `<path class="panels" d="${pp.blocks}"/><path class="joints" d="${pp.joints}"/>` : ""}${dots}${d ? `<path class="outline${skipped ? " no" : pp ? "" : " plain"}" d="${d}" fill-rule="evenodd"/>` : ""}</svg>`;
  const img = im.url ? `<img alt="" ${lazy ? 'loading="lazy" ' : ""}decoding="async" referrerpolicy="no-referrer" src="${esc(im.url)}"${im.fallback ? ` data-fallback="${esc(im.fallback)}"` : ""}>` : "";
  const ph = im.url ? "" : `<div class="ph">${POLICY[photoService(im.service)] ? "No open aerial photo here" : "Aerial photo not loaded: this server's content policy only allows its own cached tiles"}</div>`;
  let ticks = "", cap = "";
  if (!bare) {
    // The picture is cropped to 4:3 around its middle, so the coordinates are read off the part that shows.
    const shownH = (w * 3) / 4, cut = Math.max(0, (h - shownH) / 2) / h;
    const lat = (f) => bbox[3] - (cut + f * (1 - 2 * cut)) * (bbox[3] - bbox[1]);
    const lon = (f) => bbox[0] + f * (bbox[2] - bbox[0]);
    const tk = (side, f, text) => `<span class="tk ${side}" style="--p:${f}"><i>${esc(text)}</i></span>`;
    ticks = [0.12, 0.5, 0.88].map((f) => tk("t", f, dms(lon(f), "lon")) + tk("b", f, dms(lon(f), "lon"))).join("") + [0.15, 0.85].map((f) => tk("l", f, dms(lat(f), "lat")) + tk("r", f, dms(lat(f), "lat"))).join("");
    const sb = scaleBar(widthM);
    cap = credit ? `<figcaption><span>${esc(creditText(im))}${roof.ref ? ` · cadastre ${esc(roof.ref)}` : ""}</span><span class="scalebar" style="width:${(sb.frac * 100).toFixed(1)}%"><span>${sb.labels.map(esc).map((x) => `<b>${x}</b>`).join("")}</span><i></i></span></figcaption>` : "";
  }
  return `<figure class="plate${bare ? " bare" : ""}${im.url ? "" : " nophoto"}"><div class="frame"><div class="pic">${img}${ph}${over}</div>${ticks}</div>${cap}</figure>`;
}
export function wireImages(root = document) {
  for (const img of root.querySelectorAll(".plate img:not([data-wired])")) {
    img.dataset.wired = "1";
    img.addEventListener("error", () => {
      const fb = img.dataset.fallback;
      if (fb && img.src !== fb) {
        delete img.dataset.fallback;
        img.src = fb;
      } else img.closest(".plate")?.classList.add("broken");
    });
  }
}

// ---------- writes ----------
const demoWrite = async () => ({ ok: true, demo: true });
export const postVisit = (id, demo) => (demo ? demoWrite() : api(`/api/orbit/visit/${encodeURIComponent(id)}`, { method: "POST", body: {} }));
export const postFeedback = (id, body, demo) => (demo ? demoWrite() : api(`/api/orbit/feedback/${encodeURIComponent(id)}`, { method: "POST", body }));
// Admin calls keep the whole answer, because a refusal carries details the console shows
// (for example which cards an export held back). { ok, status, data, reachable }.
export async function adminCall(method, path, body) {
  try {
    const r = await fetch(path, { method, headers: { "content-type": "application/json", "x-admin-token": getToken() }, body: body === undefined ? undefined : JSON.stringify(body) });
    const isJson = /json/.test(r.headers.get("content-type") || "");
    const data = isJson ? await r.json().catch(() => ({})) : {};
    return { ok: r.ok && isJson, status: r.status, data, reachable: isJson };
  } catch {
    return { ok: false, status: 0, data: {}, reachable: false };
  }
}

// The plain-words sum behind an estimate, used by the roof page and the gallery.
export function sumLines(e) {
  if (!e || e.areaM2 === null || e.usable === null) return [];
  const out = [];
  if (e.kwpPerM2 !== null && e.kwp !== null) out.push(`${n0(e.areaM2)} m2 of roof x ${pct(e.usable)} usable x ${e.kwpPerM2} kWp per m2 = ${n0(e.kwp)} kWp of panels`);
  if (e.yieldKwh !== null && e.kwh !== null) out.push(`x ${nd(e.yieldKwh, 2)} kWh per kWp a year = ${n0(e.kwh)} kWh a year`);
  if (e.homeKwh !== null && e.homes !== null) out.push(`/ ${n0(e.homeKwh)} kWh per home = about ${n0(e.homes)} homes`);
  return out;
}

export { esc };
