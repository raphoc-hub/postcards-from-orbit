// Public data for Orbit: cadastre buildings, the aerial tile, PVGIS yield and the
// latest Sentinel-2 pass. Every call has a timeout, is cached on disk under
// data/orbit/cache (content-addressed, written atomically, so a second writer
// cannot corrupt it), and can run with no network at all: from the answers recorded
// from one real run, or (the tests) from invented fixtures.
//   node src/orbit/sources.js smoke [REF]   live check of the data layer for one building
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { OFILES, FIXTURES, RECORDED } from "./paths.js";
import { wfsBuildingsUrl, wfsBuildingPartsUrl, wfsBuildingByRefUrl, wfsAddressByRefUrl, wfsPlotsUrl, wmsTileUrl, pvgisUrl, pvgisBestUrl, stacSearchBody, parseBuildingsGml, parseAddressGml, parsePlotsGml, tileBbox, bboxAround, validRef, STAC_SEARCH, PHOTO_SERVICES, OVERPASS_API, ICGC_INFRARED_LAYER } from "./geo.js";
import { eligibility } from "./guards.js";
import { sunGrid, overpassQuery, overpassQueryAll, splitByRegion, dedupeRegions, parseEstates, estatesFromSnapshot, sunCell, activeRegions, estateScore, SCAN_M, SURVEY } from "./places.js";

const bool = (v) => ["1", "true", "yes", "on"].includes(String(v ?? "").toLowerCase());
// Offline when asked, and by default whenever the mock model is on (tests, rehearsals).
export const isOffline = () => (process.env.ORBIT_OFFLINE !== undefined && process.env.ORBIT_OFFLINE !== "" ? bool(process.env.ORBIT_OFFLINE) : bool(process.env.MOCK_LLM));
// Offline is one of two things, and never a mix:
//   - a replay (the default): every request is answered from the recording of one real run
//     (src/orbit/snapshots/recorded), through the very code a live run uses. Real buildings,
//     each with its own photo. This is what a person watches when rehearsing without a network.
//   - the tests' fixtures, only when ORBIT_FIXTURES names their folder: invented buildings for
//     the cases no real building offers (an instruction planted in an address, a tampered
//     yield). Never shown as a place.
export const usesFixtures = () => isOffline() && !!FIXTURES;
export const replays = () => isOffline() && !FIXTURES;
const UA = "PostcardsFromOrbit/0.1 (student project)";
export const SOURCES = {
  cadastre: "Spanish cadastre (D.G. del Catastro), INSPIRE buildings",
  plots: "Spanish cadastre (D.G. del Catastro), INSPIRE cadastral parcels",
  infrared: "ICGC colour-infrared orthophoto, Institut Cartografic i Geologic de Catalunya, CC BY 4.0",
  aerial: "ICGC orthophoto, Institut Cartografic i Geologic de Catalunya, CC BY 4.0",
  aerialPnoa: "PNOA orthophoto, Sistema Cartografico Nacional (IGN Spain), CC BY 4.0 scne.es",
  pvgis: "EU PVGIS v5.3, European Commission JRC",
  sentinel: "Copernicus Sentinel-2 L2A via Earth Search",
  osm: "OpenStreetMap contributors (ODbL), via the Overpass API",
  geocoder: "OpenStreetMap contributors (ODbL), via Nominatim",
};

class SourceError extends Error {}

function curl(url, { timeoutMs, method, body, headers }) {
  const args = ["-sS", "-L", "--fail", "--max-time", String(Math.ceil(timeoutMs / 1000)), "-A", UA, "-X", method];
  for (const [k, v] of Object.entries(headers || {})) args.push("-H", `${k}: ${v}`);
  if (body) args.push("--data-binary", body);
  args.push(url);
  return new Promise((resolve, reject) => execFile("curl", args, { encoding: "buffer", maxBuffer: 40 * 1024 * 1024 }, (err, out) => (err ? reject(new SourceError(`curl failed for ${new URL(url).host}: ${String(err.message).slice(0, 160)}`)) : resolve(out))));
}

// One HTTP call with a timeout. Node's fetch first; if the connection itself fails
// (TLS, DNS, reset) the same request is retried once through curl.
export async function httpGet(url, { timeoutMs = 20000, method = "GET", body = null, headers = {} } = {}) {
  if (isOffline()) throw new SourceError(`Offline mode: refusing to call ${new URL(url).host}.`);
  const h = { "user-agent": UA, ...headers };
  try {
    const r = await fetch(url, { method, body, headers: h, signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok) throw new SourceError(`${new URL(url).host} answered ${r.status}`);
    return { buf: Buffer.from(await r.arrayBuffer()), via: "fetch", contentType: r.headers.get("content-type") || "" };
  } catch (err) {
    if (err instanceof SourceError) throw err;
    if (err.name === "TimeoutError" || err.name === "AbortError") throw new SourceError(`${new URL(url).host} timed out after ${timeoutMs} ms`);
    return { buf: await curl(url, { timeoutMs, method, body, headers }), via: "curl", contentType: "" };
  }
}

// ---------- cache ----------
const keyOf = (s) => crypto.createHash("sha1").update(s).digest("hex").slice(0, 20);
function writeAtomic(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}
function readMeta(file) {
  try {
    return JSON.parse(fs.readFileSync(`${file}.meta.json`, "utf8"));
  } catch {
    return null;
  }
}
// Returns { file, meta, cached }. `check(buf)` must throw on a bad answer so that
// error pages are never cached. `address` is where to ask when it differs from `url`
// (the same request spelled with one more parameter); the answer is still stored under `url`.
//
// Offline, the answer is the one recorded from a real run under the same name, or nothing: no
// network and no clock (a recorded answer does not go stale; its date is the day it was fetched).
// ORBIT_RECORD=<folder> copies every answer a live run uses into that folder: that is how the
// recording was made (npm run orbit:record).
const RECORD_TO = process.env.ORBIT_RECORD ? path.resolve(process.env.ORBIT_RECORD) : "";
function keep(file) {
  if (!RECORD_TO) return;
  const to = path.join(RECORD_TO, path.basename(file));
  if (fs.existsSync(to)) return;
  fs.mkdirSync(RECORD_TO, { recursive: true });
  fs.copyFileSync(file, to);
  fs.copyFileSync(`${file}.meta.json`, `${to}.meta.json`);
}
async function cachedFetch(kind, ext, url, { ttlHours = 24 * 30, check, address = url, ...opts } = {}) {
  const name = `${kind}-${keyOf(url + (opts.body || ""))}.${ext}`;
  if (isOffline()) {
    const rec = path.join(RECORDED, name), was = readMeta(rec);
    if (was && fs.existsSync(rec)) return { file: rec, meta: was, cached: true, recorded: true };
    throw new SourceError(`Offline: the recording holds no answer from ${new URL(url).host} for this request.`);
  }
  const file = path.join(OFILES.cache, name);
  const meta = readMeta(file);
  if (meta && fs.existsSync(file) && Date.now() - Date.parse(meta.fetchedAt) < ttlHours * 3.6e6) return keep(file), { file, meta, cached: true };
  const { buf, via } = await httpGet(address, opts);
  if (check) check(buf);
  const fresh = { url, fetchedAt: new Date().toISOString(), bytes: buf.length, via };
  writeAtomic(file, buf);
  writeAtomic(`${file}.meta.json`, JSON.stringify(fresh));
  keep(file);
  return { file, meta: fresh, cached: false };
}

const fixture = (name) => path.join(FIXTURES, name);
const fixtureJSON = (name, fallback) => {
  try {
    return JSON.parse(fs.readFileSync(fixture(name), "utf8"));
  } catch {
    return fallback;
  }
};
const latin1 = (file) => new TextDecoder("latin1").decode(fs.readFileSync(file));
const isJpeg = (buf) => buf.length > 1000 && buf[0] === 0xff && buf[1] === 0xd8;
const FIXED_AT = "2026-12-02T12:00:00.000Z"; // timestamp given to fixture data

// ---------- a place a person named (the box on the desk) ----------
// Where a town, a district or an industrial area a person typed is, from OpenStreetMap through
// Nominatim: one request, cached a month, at most one a second (its usage policy). The answer is
// only a point and its region: what the agent may scan there still comes from the ranking. In the
// tests the answers are the fixture's (geocode.json); offline, the recording's, or none.
export const NOMINATIM = "https://nominatim.openstreetmap.org/search";
export const geocodeUrl = (q) => `${NOMINATIM}?${new URLSearchParams({ q, format: "jsonv2", limit: "5", addressdetails: "1", "accept-language": "en" })}`;
export function parseGeocode(raw) {
  return (Array.isArray(raw) ? raw : []).map((r) => ({
    name: String(r.name || r.display_name || "").slice(0, 80),
    where: String(r.display_name || "").slice(0, 160),
    lat: Number(r.lat),
    lon: Number(r.lon),
    iso: String(r.address?.["ISO3166-2-lvl4"] || "").toUpperCase(),
    countryCode: String(r.address?.country_code || "").toUpperCase(),
    country: String(r.address?.country || "").slice(0, 60),
    kind: String(r.addresstype || r.type || "").slice(0, 30),
  })).filter((r) => Number.isFinite(r.lat) && Number.isFinite(r.lon) && Math.abs(r.lat) <= 90 && Math.abs(r.lon) <= 180);
}
let lastGeocode = 0;
export async function fetchGeocode(query) {
  const q = String(query ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (!q) throw new SourceError("Nothing to look up.");
  if (usesFixtures()) {
    const all = fixtureJSON("geocode.json", {});
    return { results: parseGeocode(all[q.toLowerCase()] || []), source: SOURCES.geocoder, fetchedAt: FIXED_AT, fixture: true };
  }
  const wait = lastGeocode + 1100 - Date.now();
  if (wait > 0 && !isOffline()) await new Promise((r) => setTimeout(r, wait));
  lastGeocode = Date.now();
  const { file, meta } = await cachedFetch("geocode", "json", geocodeUrl(q), { ttlHours: 24 * 30, timeoutMs: 15000, check: (b) => {
    if (!Array.isArray(JSON.parse(b.toString("utf8")))) throw new SourceError("Nominatim did not answer with a list.");
  } });
  return { results: parseGeocode(JSON.parse(fs.readFileSync(file, "utf8"))), source: SOURCES.geocoder, fetchedAt: meta.fetchedAt };
}

// ---------- cadastre ----------
export async function fetchBuildings(bbox, { fixtureName = null, timeoutMs = 20000 } = {}) {
  if (usesFixtures()) {
    const file = fixtureName && fs.existsSync(fixture(fixtureName)) ? fixture(fixtureName) : fixture("buildings-default.gml");
    if (!fs.existsSync(file)) throw new SourceError(`No cadastre fixture ${path.basename(file)}.`);
    return { buildings: parseBuildingsGml(fs.readFileSync(file, "utf8")), source: SOURCES.cadastre, fetchedAt: FIXED_AT, fixture: true };
  }
  const { file, meta, cached } = await cachedFetch("cadastre", "gml", wfsBuildingsUrl(bbox), {
    ttlHours: 24 * 7,
    timeoutMs,
    check: (b) => {
      if (!/FeatureCollection/.test(b.toString("latin1").slice(0, 4000))) throw new SourceError("The cadastre did not answer with a feature collection.");
    },
  });
  return { buildings: parseBuildingsGml(latin1(file)), source: SOURCES.cadastre, fetchedAt: meta.fetchedAt, cached };
}

// The building parts of a window, as the register's own text (parsed by parts.js and
// visit-build.js). Live or replayed: the tests' invented buildings have no parts.
export async function fetchBuildingParts(bbox) {
  const { file, meta, cached } = await cachedFetch("cadastre-parts", "gml", wfsBuildingPartsUrl(bbox), {
    ttlHours: 24 * 7,
    timeoutMs: 45000,
    check: (b) => {
      if (!/FeatureCollection/.test(b.toString("latin1").slice(0, 4000))) throw new SourceError("The cadastre did not answer with a feature collection.");
    },
  });
  return { xml: latin1(file), source: SOURCES.cadastre, fetchedAt: meta.fetchedAt, cached };
}

// The plots of a window: the ground each building stands on. Live or replayed: the tests'
// invented buildings have no plots.
export async function fetchPlots(bbox) {
  const { file, meta, cached } = await cachedFetch("cadastre-plots", "gml", wfsPlotsUrl(bbox), {
    ttlHours: 24 * 30,
    timeoutMs: 30000,
    check: (b) => {
      if (!/FeatureCollection/.test(b.toString("latin1").slice(0, 4000))) throw new SourceError("The cadastre did not answer with a feature collection.");
    },
  });
  return { plots: parsePlotsGml(latin1(file)), source: SOURCES.plots, fetchedAt: meta.fetchedAt, cached };
}

export async function fetchBuildingByRef(ref) {
  if (!validRef(ref)) throw new SourceError("Invalid cadastre reference.");
  if (usesFixtures()) {
    const all = fs.readdirSync(FIXTURES).filter((f) => f.endsWith(".gml")).flatMap((f) => parseBuildingsGml(fs.readFileSync(fixture(f), "utf8")));
    return { building: all.find((b) => b.ref === ref) || null, source: SOURCES.cadastre, fetchedAt: FIXED_AT, fixture: true };
  }
  const { file, meta, cached } = await cachedFetch("cadastre-ref", "gml", wfsBuildingByRefUrl(ref), { ttlHours: 24 * 7 });
  return { building: parseBuildingsGml(latin1(file)).find((b) => b.ref === ref) || null, source: SOURCES.cadastre, fetchedAt: meta.fetchedAt, cached };
}

// The street address for a building reference. Free text from the cadastre: the
// caller treats it as untrusted. Returns { address: null } when there is none.
export async function fetchAddress(ref) {
  if (!validRef(ref)) throw new SourceError("Invalid cadastre reference.");
  if (usesFixtures()) return { address: fixtureJSON("addresses.json", {})[ref] ?? null, source: SOURCES.cadastre, fetchedAt: FIXED_AT, fixture: true };
  try {
    const { file, meta, cached } = await cachedFetch("cadastre-address", "gml", wfsAddressByRefUrl(ref), { ttlHours: 24 * 30, timeoutMs: 15000 });
    return { address: parseAddressGml(latin1(file)), source: SOURCES.cadastre, fetchedAt: meta.fetchedAt, cached };
  } catch (err) {
    return { address: null, source: SOURCES.cadastre, error: err.message };
  }
}

// ---------- aerial tile ----------
// `photos` says which service covers the place: "icgc" (Catalonia) or "pnoa" (the rest
// of Spain). The caller decides it from the place's region (photoServiceOf).
// `captureDate` stays null: neither service states, per picture, the day of the flight
// (see ORBIT.md), so cards print the day the photo was fetched instead.
const AERIAL = { icgc: SOURCES.aerial, pnoa: SOURCES.aerialPnoa };
export async function fetchTile(bbox, { width = 1024, height = 768, ref = "", photos = "icgc", patient = false } = {}) {
  const svc = PHOTO_SERVICES[photos];
  if (!svc) throw new SourceError("Unknown photo service.");
  const about = { width, height, bbox, layer: svc.layer, service: photos, source: AERIAL[photos], captureDate: null };
  if (usesFixtures()) {
    const own = fixture(`tile-${ref}.jpg`);
    const file = ref && fs.existsSync(own) ? own : fixture("tile-default.jpg");
    if (!fs.existsSync(file)) throw new SourceError("No aerial tile fixture.");
    return { file, ...about, fetchedAt: FIXED_AT, fixture: true };
  }
  const url = wmsTileUrl(bbox, { width, height, photos });
  const ask = (address, timeoutMs) => cachedFetch("tile", "jpg", url, {
    address,
    ttlHours: 24 * 90,
    timeoutMs,
    check: (b) => {
      if (!isJpeg(b)) throw new SourceError(`The aerial service did not answer with a JPEG (${photos === "icgc" ? "outside Catalonia" : "outside Spain"}, or a service error).`);
    },
  });
  // The national service sits behind a cache that, when a picture is slow to draw, answers
  // 502 and goes on answering 502 for that exact address for a few minutes (seen on
  // 3 Dec 2026: "x-cache: Error from cloudfront"). The same request with one more parameter,
  // which the map service ignores, is drawn afresh: 1 to 6 seconds each time it was tried.
  // A register tool must answer within a minute, so it tries twice; the visit builder has
  // no such limit and asks with `patient`: four tries.
  const again = () => `${url}&TRY=${Date.now().toString(36)}`;
  const tries = photos !== "pnoa" ? [[url, 30000]] : patient ? [[url, 30000], [again, 45000], [again, 45000], [again, 45000]] : [[url, 22000], [again, 30000]];
  let got = null, last = null;
  for (const [address, timeoutMs] of tries) {
    try {
      got = await ask(typeof address === "function" ? address() : address, timeoutMs);
      break;
    } catch (err) {
      last = err;
    }
  }
  if (!got) throw last;
  const { file, meta, cached } = got;
  return { file, ...about, fetchedAt: meta.fetchedAt, cached };
}

// The colour-infrared photo of a window, as a PNG file (its pixels are measured, so no lossy
// format). Catalonia only: the national photo service publishes no infrared layer.
const isPng = (buf) => buf.length > 1000 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
export async function fetchInfrared(bbox, { width = 1024, height = 1024 } = {}) {
  const url = wmsTileUrl(bbox, { width, height, photos: "icgc", layer: ICGC_INFRARED_LAYER, format: "image/png" });
  const { file, meta, cached } = await cachedFetch("tile-infrared", "png", url, {
    ttlHours: 24 * 90,
    timeoutMs: 45000,
    check: (b) => {
      if (!isPng(b)) throw new SourceError("The aerial service did not answer with an infrared picture (outside Catalonia, or a service error).");
    },
  });
  return { file, width, height, bbox, layer: ICGC_INFRARED_LAYER, source: SOURCES.infrared, fetchedAt: meta.fetchedAt, cached };
}

// ---------- PVGIS ----------
// retries: PVGIS sometimes fails for a moment. A caller that asks for one point and cannot go on
// without it (an evaluation window) may ask again once or twice; the ranking of many areas does not.
export async function fetchYield(lat, lon, { angle = 10, loss = 14, fixtureKey = "", retries = 0 } = {}) {
  if (usesFixtures()) {
    const all = fixtureJSON("pvgis.json", {});
    const v = all[fixtureKey] ?? all.default;
    if (!Number.isFinite(v)) throw new SourceError("No PVGIS fixture.");
    return { kwhPerKwp: v, tiltDeg: angle, lossPct: loss, source: SOURCES.pvgis, fetchedAt: FIXED_AT, fixture: true };
  }
  const parse = (b) => {
    const v = JSON.parse(b.toString("utf8"))?.outputs?.totals?.fixed?.E_y;
    if (!Number.isFinite(v) || v <= 0) throw new SourceError("PVGIS gave no yearly yield for this point.");
    return v;
  };
  let last;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 1500 * attempt));
    try {
      const { file, meta, cached } = await cachedFetch("pvgis", "json", pvgisUrl(lat, lon, { angle, loss }), { ttlHours: 24 * 180, check: parse });
      return { kwhPerKwp: parse(fs.readFileSync(file)), tiltDeg: angle, lossPct: loss, source: SOURCES.pvgis, fetchedAt: meta.fetchedAt, cached };
    } catch (e) {
      last = e;
    }
  }
  throw last;
}

// ---------- the planet: sun on a systematic grid ----------
const SNAPSHOTS = path.join(path.dirname(fileURLToPath(import.meta.url)), "snapshots");
const snapshotJSON = (name) => JSON.parse(fs.readFileSync(path.join(SNAPSHOTS, name), "utf8"));
async function inBatches(items, size, fn) {
  const out = [];
  for (let i = 0; i < items.length; i += size) out.push(...(await Promise.all(items.slice(i, i + size).map(fn))));
  return out;
}
// Every land point of the world grid with its yearly yield. Points in the sea (PVGIS
// answers with an error) drop out. If PVGIS answers for fewer than 10 points, the
// recorded answers of 3 Dec 2026 are used and `snapshot` says so.
export async function fetchSunGrid() {
  const grid = sunGrid();
  const fromFile = (file, extra) => {
    const rec = file.points || {};
    return { points: grid.map((g) => ({ ...g, kwhPerKwp: rec[`${g.lat}_${g.lon}`] })).filter((g) => Number.isFinite(g.kwhPerKwp)), asked: grid.length, source: SOURCES.pvgis, fetchedAt: file.fetchedAt || FIXED_AT, ...extra };
  };
  if (usesFixtures()) return fromFile(fixtureJSON("sun-grid.json", snapshotJSON("sun-grid.json")), { fixture: true });
  const parse = (b) => {
    const v = JSON.parse(b.toString("utf8"))?.outputs?.totals?.fixed?.E_y;
    if (!Number.isFinite(v) || v <= 0) throw new SourceError("PVGIS gave no yearly yield for this point.");
    return v;
  };
  const got = await inBatches(grid, 6, async (g) => {
    try {
      const { file, meta } = await cachedFetch("pvgis-grid", "json", pvgisBestUrl(g.lat, g.lon), { ttlHours: 24 * 180, timeoutMs: 25000, check: parse });
      return { ...g, kwhPerKwp: parse(fs.readFileSync(file)), fetchedAt: meta.fetchedAt };
    } catch {
      return null; // sea, or no answer
    }
  });
  const points = got.filter(Boolean);
  if (points.length < 10) return fromFile(snapshotJSON("sun-grid.json"), { snapshot: true });
  return { points, asked: grid.length, source: SOURCES.pvgis, fetchedAt: points.map((p) => p.fetchedAt).sort().pop() };
}

// ---------- estates: OpenStreetMap ----------
// Every large industrial area of a readable region. Names and tags are free text
// written by anyone: parseEstates cleans them and callers treat them as untrusted.
// If Overpass does not answer, the recorded answer of 3 Dec 2026 is used and
// `snapshot` says so.
export async function fetchEstates(region) {
  if (usesFixtures()) {
    const fx = fixtureJSON("estates.json", null);
    if (!fx) throw new SourceError("No estates fixture.");
    return { estates: fx.estates, total: fx.estates.length, source: SOURCES.osm, fetchedAt: FIXED_AT, osmBase: null, fixture: true };
  }
  const body = `data=${encodeURIComponent(overpassQuery(region.iso))}`;
  const check = (b) => {
    if (!Array.isArray(JSON.parse(b.toString("utf8")).elements)) throw new SourceError("Overpass did not answer with elements.");
  };
  try {
    const { file, meta, cached } = await cachedFetch("osm-estates", "json", OVERPASS_API, { ttlHours: 24 * 7, timeoutMs: 100000, method: "POST", body, headers: { "content-type": "application/x-www-form-urlencoded" }, check: (b) => {
      try { check(b); } catch { throw new SourceError("Overpass did not answer with JSON (busy, or an error page)."); }
    } });
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    const estates = parseEstates(raw, { region });
    if (!estates.length) throw new SourceError("Overpass answered with no industrial area.");
    return { estates, total: estates.length, source: SOURCES.osm, fetchedAt: meta.fetchedAt, osmBase: raw.osm3s?.timestamp_osm_base || null, cached };
  } catch (err) {
    const file = path.join(SNAPSHOTS, `estates-${region.iso}.json`);
    if (!fs.existsSync(file)) throw err instanceof SourceError ? err : new SourceError(String(err.message || err));
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    const estates = parseEstates(raw, { region });
    return { estates, total: estates.length, source: SOURCES.osm, fetchedAt: raw.osm_base, osmBase: raw.osm_base, snapshot: true, error: String(err.message || err).slice(0, 160) };
  }
}

// Several regions in one Overpass call. Areas with nothing to put panels on (mines,
// quarries, power plants: see hasNoRoofs) are left out and counted. One region alone
// goes through fetchEstates, unchanged. If Overpass does not answer, the recorded
// answer of 3 Dec 2026 (src/orbit/snapshots/estates-spain.json) is used and `snapshot` says so.
export async function fetchEstatesAll(regions) {
  if (regions.length === 1) {
    const one = await fetchEstates(regions[0]);
    return { ...one, byRegion: [{ region: regions[0], estates: one.estates, noRoofs: 0 }] };
  }
  if (usesFixtures()) {
    // The fixtures hold one set of areas: they stand for the first region asked.
    const fx = fixtureJSON("estates.json", null);
    if (!fx) throw new SourceError("No estates fixture.");
    return { byRegion: regions.map((region, i) => ({ region, estates: i ? [] : fx.estates.map((e) => ({ ...e, region: region.id, country: region.country })), noRoofs: 0 })), source: SOURCES.osm, fetchedAt: FIXED_AT, osmBase: null, fixture: true };
  }
  const body = `data=${encodeURIComponent(overpassQueryAll(regions.map((r) => r.iso)))}`;
  const ask = () => cachedFetch("osm-estates-all", "json", OVERPASS_API, { ttlHours: 24 * 7, timeoutMs: 240000, method: "POST", body, headers: { "content-type": "application/x-www-form-urlencoded" }, check: (b) => {
    let okAnswer = false;
    try { okAnswer = Array.isArray(JSON.parse(b.toString("utf8")).elements); } catch {}
    if (!okAnswer) throw new SourceError("Overpass did not answer with JSON (busy, or an error page).");
  } });
  try {
    // The public Overpass server is often busy for a moment: one more try after 20 seconds.
    const { file, meta, cached } = await ask().catch(async () => {
      await new Promise((r) => setTimeout(r, 20000));
      return ask();
    });
    const raw = JSON.parse(fs.readFileSync(file, "utf8"));
    const byRegion = dedupeRegions(splitByRegion(raw, regions).map(({ region, elements }) => {
      const left = {};
      return { region, estates: parseEstates({ elements }, { region, max: 400, roofsOnly: true, left }), noRoofs: left.noRoofs || 0 };
    }));
    if (!byRegion.some((r) => r.estates.length)) throw new SourceError("Overpass answered with no industrial area.");
    return { byRegion, source: SOURCES.osm, fetchedAt: meta.fetchedAt, osmBase: raw.osm3s?.timestamp_osm_base || null, cached };
  } catch (err) {
    const file = path.join(SNAPSHOTS, "estates-spain.json");
    if (!fs.existsSync(file)) throw err instanceof SourceError ? err : new SourceError(String(err.message || err));
    const snap = JSON.parse(fs.readFileSync(file, "utf8"));
    return { byRegion: estatesFromSnapshot(snap, regions), source: SOURCES.osm, fetchedAt: snap.osm_base, osmBase: snap.osm_base, snapshot: true, error: String(err.message || err).slice(0, 160) };
  }
}

// One yearly yield per half-degree cell, asked at the largest area of the cell (a
// point on land for certain). Returns a Map: cell -> { kwhPerKwp, source, fetchedAt }.
// Used to rank many regions without one PVGIS call per area.
export async function fetchYieldCells(estates) {
  const cells = new Map();
  for (const e of estates) {
    const k = sunCell(e.lat, e.lon);
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(e);
  }
  const out = new Map();
  await inBatches([...cells], 6, async ([k, list]) => {
    for (const e of [...list].sort((a, b) => b.areaHa - a.areaHa).slice(0, 2)) {
      try {
        const y = await fetchYield(e.lat, e.lon, { fixtureKey: e.id });
        out.set(k, { kwhPerKwp: y.kwhPerKwp, source: y.source, fetchedAt: y.fetchedAt });
        return;
      } catch {}
    }
  });
  return out;
}

// ---------- several regions: one ranking ----------
// Used by rank_places, and by the smoke check, which fills the cache for it.
//   1. every area of every region, in one Overpass call;
//   2. sun from one PVGIS lookup per half-degree cell;
//   3. the areas that reach the top get their own sun value;
//   4. the register is asked what stands at the centre of the best-scored areas (the
//      very window scan_area reads, so nothing is fetched twice). An "industrial area"
//      with almost no large roof there (a test track, a tank farm, an estate not built
//      yet) is set aside, with the number seen.
// Steps 3 and 4 repeat until every area shown to the explorer has its own sun value
// and was looked up in the register. Returns { ...the estates answer, rows }, rows
// best first, each { e, region, y, approx, score, roofs, setAside }.
export async function surveyRegions(regions) {
  const found = await fetchEstatesAll(regions);
  const rows = found.byRegion.flatMap((r) => r.estates.map((e) => ({ e, region: r.region, y: null, approx: true, score: 0 })));
  const cells = await fetchYieldCells(rows.map((x) => x.e));
  for (const x of rows) {
    x.y = cells.get(sunCell(x.e.lat, x.e.lon)) || null;
    x.score = x.y ? estateScore(x.y.kwhPerKwp, x.e.areaHa) : 0;
  }
  const order = (a, b) => !!a.setAside - !!b.setAside || b.score - a.score || (b.y?.kwhPerKwp || 0) - (a.y?.kwhPerKwp || 0) || b.e.areaHa - a.e.areaHa;
  rows.sort(order);
  for (let round = 0; round < 6; round += 1) {
    const needSun = rows.filter((x) => !x.setAside).slice(0, round ? SURVEY.shown : SURVEY.exactTop).filter((x) => x.approx);
    await inBatches(needSun, 6, async (x) => {
      const y = await fetchYield(x.e.lat, x.e.lon, { fixtureKey: x.e.id }).catch(() => null);
      x.approx = false;
      if (y) {
        x.y = { kwhPerKwp: y.kwhPerKwp, source: y.source, fetchedAt: y.fetchedAt };
        x.score = estateScore(y.kwhPerKwp, x.e.areaHa);
      }
    });
    rows.sort(order);
    const needLook = rows.filter((x) => !x.setAside).slice(0, SURVEY.shown).filter((x) => x.roofs === undefined);
    await inBatches(needLook, 3, async (x) => {
      x.roofs = null; // asked. It stays null if the register does not answer: the area is then left as it is.
      try {
        const own = `buildings-${x.e.id}.gml`;
        const { buildings } = await fetchBuildings(bboxAround(x.e.lat, x.e.lon, SCAN_M), { fixtureName: fs.existsSync(fixture(own)) ? own : null, timeoutMs: 30000 });
        const large = buildings.filter((b) => eligibility(b).eligible);
        x.roofs = { count: large.length, areaM2: Math.round(large.reduce((n, b) => n + (b.areaM2 || 0), 0)) };
        if (large.length < SURVEY.minRoofs) x.setAside = true;
      } catch {}
    });
    rows.sort(order);
    if (!needSun.length && !needLook.length) break;
  }
  return { ...found, rows };
}

// ---------- Sentinel-2 ----------
// The latest pass over a window: which scene, when, how cloudy. Reading the pixels
// of the cloud-optimised files is NOT implemented (it needs an image decoder).
export async function fetchLatestPass(bbox) {
  if (usesFixtures()) return { ...fixtureJSON("sentinel.json", { id: "S2_FIXTURE", datetime: FIXED_AT, cloudCover: 0 }), source: SOURCES.sentinel, fixture: true };
  const body = JSON.stringify(stacSearchBody(bbox));
  const { file, meta, cached } = await cachedFetch("sentinel", "json", STAC_SEARCH, { ttlHours: 12, method: "POST", body, headers: { "content-type": "application/json" } });
  const f = JSON.parse(fs.readFileSync(file, "utf8")).features?.[0];
  if (!f) return { id: null, datetime: null, cloudCover: null, source: SOURCES.sentinel, fetchedAt: meta.fetchedAt, cached };
  return { id: f.id, datetime: f.properties?.datetime || null, cloudCover: f.properties?.["eo:cloud_cover"] ?? null, thumbnail: f.assets?.thumbnail?.href || null, source: SOURCES.sentinel, fetchedAt: meta.fetchedAt, cached };
}

// ---------- live smoke check ----------
async function smoke(ref = "6161331DF2766A") {
  const out = { ref, offline: isOffline() };
  const { building } = await fetchBuildingByRef(ref);
  if (!building) throw new Error(`The cadastre has no building ${ref}.`);
  out.building = { use: building.use, year: building.year, dwellings: building.dwellings, areaM2: building.areaM2, grossFloorAreaM2: building.grossFloorAreaM2, centroid: building.centroid };
  const around = await fetchBuildings({ minLat: building.centroid.lat - 0.00054, minLon: building.centroid.lon - 0.00072, maxLat: building.centroid.lat + 0.00054, maxLon: building.centroid.lon + 0.00072 });
  out.window120m = { buildings: around.buildings.length, uses: [...new Set(around.buildings.map((b) => b.use))] };
  const tile = await fetchTile(tileBbox(building.bbox), { ref });
  out.tile = { file: path.relative(process.cwd(), tile.file), bytes: fs.statSync(tile.file).size, width: tile.width, height: tile.height };
  const y = await fetchYield(building.centroid.lat, building.centroid.lon);
  out.pvgis = { kwhPerKwp: y.kwhPerKwp, tiltDeg: y.tiltDeg };
  out.address = await fetchAddress(ref);
  out.sentinel = await fetchLatestPass(building.bbox).catch((e) => ({ error: e.message }));
  // The two answers the first ranking needs. Asking for them here also fills the cache,
  // so that a campaign started afterwards does not wait for them.
  const t0 = Date.now();
  const sun = await fetchSunGrid();
  out.planet = { gridPoints: sun.asked, onLand: sun.points.length, recordedValuesUsed: !!sun.snapshot, sunniest: [...sun.points].sort((a, b) => b.kwhPerKwp - a.kwhPerKwp).slice(0, 3).map((p) => `${p.name}: ${Math.round(p.kwhPerKwp)} kWh/kWp`) };
  // ORBIT_REGIONS decides which regions (the default is Catalonia alone).
  const regions = activeRegions();
  const found = await fetchEstatesAll(regions).catch((e) => ({ error: e.message, byRegion: [] }));
  const all = found.byRegion.flatMap((r) => r.estates);
  if (regions.length === 1) await inBatches(all, 6, (e) => fetchYield(e.lat, e.lon).catch(() => null));
  else {
    // The very ranking rank_places will make: every answer it needs is now in the cache.
    const got = await surveyRegions(regions).catch((e) => ({ error: e.message, rows: [] }));
    out.ranking = { setAsideForNoRoofs: got.rows.filter((x) => x.setAside).length, top: got.rows.slice(0, 5).map((x) => `${x.e.name} (${x.region.name}): score ${x.score}, ${x.roofs ? `${x.roofs.count} large roofs at its centre` : "register not asked"}`), error: got.error || null };
  }
  out.estates = found.byRegion.map((r) => ({ region: r.region.name, industrialAreas: r.estates.length, leftOutNoRoofs: r.noRoofs, largest: r.estates.slice(0, 3).map((e) => `${e.name}: ${Math.round(e.areaHa)} ha`) }));
  out.estatesTotal = { regions: regions.length, industrialAreas: all.length, source: found.source || null, osmDataOf: found.osmBase || null, recordedAnswerUsed: !!found.snapshot, error: found.error || null };
  out.rankingDataSeconds = Math.round((Date.now() - t0) / 1000);
  console.log(JSON.stringify(out, null, 2));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]) && process.argv[2] === "smoke") smoke(process.argv[3]).catch((e) => (console.error(`Smoke check failed: ${e.message}`), process.exit(1)));
