// Where the explorer may look. Nobody types a list of targets.
//   Planet: a fixed, systematic grid over the whole globe; EU PVGIS says how much sun
//           each land point gets (points in the sea answer with an error and drop out).
//   Region: REGIONS lists what the instruments can READ, not where to go: a region is
//           here only if its building register and sharp aerial photos are open and
//           key-less, and the inspector was evaluated on those photos.
//   Estate: inside a readable region, every large industrial area comes from
//           OpenStreetMap (Overpass). Code scores them by sun and size; the explorer
//           chooses among them and says why.
// Text from OpenStreetMap (names, tags) is untrusted: it is cleaned here and reaches
// models only through wrapUntrusted.
import { cleanText } from "./guards.js";

// Catalonia stays first: it is the region the inspector was evaluated on, and the default.
// The fourteen others share one national register and one national photo service. Two
// Spanish regions are absent on purpose: the Basque Country and Navarre keep their own
// registers, which the national service does not serve.
const CADASTRE = "Spanish cadastre, INSPIRE buildings";
const PNOA_WHY = "its building register and the national aerial photos are open and sharp enough to see panels; the inspector was tested on Catalan photos only, so a person checks every card here with extra care";
const pnoa = (id, name, iso) => ({ id, name, country: "ES", iso, register: CADASTRE, photos: "PNOA orthophoto, about 25 cm", photoService: "pnoa", tested: false, why: PNOA_WHY });
export const REGIONS = [
  {
    id: "catalonia",
    name: "Catalonia",
    country: "ES",
    iso: "ES-CT",
    register: CADASTRE,
    photos: "ICGC orthophoto, 10 to 25 cm",
    photoService: "icgc",
    tested: true,
    why: "its building register and its aerial photos are open and sharp enough to see panels, and the inspector was tested on these photos",
  },
  pnoa("andalusia", "Andalusia", "ES-AN"),
  pnoa("aragon", "Aragon", "ES-AR"),
  pnoa("asturias", "Asturias", "ES-AS"),
  pnoa("balearic-islands", "the Balearic Islands", "ES-IB"),
  pnoa("canary-islands", "the Canary Islands", "ES-CN"),
  pnoa("cantabria", "Cantabria", "ES-CB"),
  pnoa("castile-and-leon", "Castile and Leon", "ES-CL"),
  pnoa("castilla-la-mancha", "Castilla-La Mancha", "ES-CM"),
  pnoa("extremadura", "Extremadura", "ES-EX"),
  pnoa("galicia", "Galicia", "ES-GA"),
  pnoa("la-rioja", "La Rioja", "ES-RI"),
  pnoa("madrid", "the Madrid region", "ES-MD"),
  pnoa("murcia", "the Murcia region", "ES-MC"),
  pnoa("valencia", "the Valencian Community", "ES-VC"),
];
export const regionOf = (id) => REGIONS.find((r) => r.id === id) || null;
// Which photo service covers a place: decided by its region, never guessed from coordinates.
export const photoServiceOf = (regionId) => regionOf(regionId)?.photoService || "icgc";

// The switch. ORBIT_REGIONS is empty or "catalonia" (the default, the tested path),
// "all" (every region above), or a comma-separated list of region ids or ISO codes.
// An unknown name is an error: a typing mistake must not silently change where the run looks.
export function activeRegions(value = process.env.ORBIT_REGIONS) {
  const v = String(value ?? "").trim().toLowerCase();
  if (!v || v === "catalonia") return [REGIONS[0]];
  if (v === "all" || v === "spain") return [...REGIONS];
  const asked = v.split(",").map((x) => x.trim()).filter(Boolean);
  const unknown = asked.filter((x) => !REGIONS.some((r) => r.id === x || r.iso.toLowerCase() === x));
  if (unknown.length) throw new Error(`ORBIT_REGIONS names no readable region: ${unknown.join(", ")}. Use "all", or any of: ${REGIONS.map((r) => r.id).join(", ")}.`);
  return REGIONS.filter((r) => asked.includes(r.id) || asked.includes(r.iso.toLowerCase()));
}
// ---------- the planet: a systematic grid ----------
export const GRID = { latFrom: -45, latTo: 60, latStep: 15, lonFrom: -165, lonTo: 165, lonStep: 30 };
const deg = (v, pos, neg) => `${Math.abs(v)}°${v === 0 ? "" : v > 0 ? pos : neg}`;
export function sunGrid() {
  const out = [];
  for (let lat = GRID.latFrom; lat <= GRID.latTo; lat += GRID.latStep) {
    for (let lon = GRID.lonFrom; lon <= GRID.lonTo; lon += GRID.lonStep) {
      out.push({ id: `sun-${lat < 0 ? "s" : "n"}${Math.abs(lat)}-${lon < 0 ? "w" : "e"}${Math.abs(lon)}`, name: `${deg(lat, "N", "S")} ${deg(lon, "E", "W")}`, lat, lon });
    }
  }
  return out;
}

// ---------- estates: OpenStreetMap ----------
// Industrial land-use areas with a perimeter above `minPerimeterM`, with their outlines.
const regionBlock = (iso, minPerimeterM) => `area["ISO3166-2"="${iso}"]["admin_level"="4"]->.a;way["landuse"="industrial"](area.a)(if: length() > ${Math.round(minPerimeterM)});out tags geom;`;
export const overpassQuery = (iso, minPerimeterM = 2500) => `[out:json][timeout:120];${regionBlock(iso, minPerimeterM)}`;
// Several regions in one call (Overpass allows few calls a minute). Each region's
// areas are followed by one "count" element, which is how the answer is cut back
// into regions by splitByRegion.
export const overpassQueryAll = (isos, minPerimeterM = 2500) => `[out:json][timeout:280][maxsize:536870912];${isos.map((iso) => `${regionBlock(iso, minPerimeterM)}out count;`).join("")}`;
export function splitByRegion(overpass, regions) {
  const blocks = [[]];
  for (const e of overpass?.elements || []) {
    if (e?.type === "count") blocks.push([]);
    else blocks[blocks.length - 1].push(e);
  }
  blocks.pop(); // what follows the last count: nothing
  if (blocks.length !== regions.length) throw new Error(`Overpass answered with ${blocks.length} region blocks, ${regions.length} were asked.`);
  return regions.map((region, i) => ({ region, elements: blocks[i] }));
}

// What kind of industrial area OpenStreetMap says it is. Only these words are kept;
// every other tag (phone numbers, websites, operators) is dropped.
const KINDS = new Set(["logistics", "warehouse", "factory", "port", "refinery", "oil", "chemical", "recycling", "scrap_yard", "depot", "distributor", "food_industry", "manufacture", "shipyard", "mine", "quarry", "wellsite", "slaughterhouse", "sawmill", "brickyard", "salt_pond", "heating_station", "water", "wastewater", "gas", "automotive", "aerospace", "cement"]);

const R = 6371008.8;
// Area (hectares) and centroid of a ring of { lat, lon } points, on a local flat projection.
export function ringShape(points) {
  const pts = (points || []).filter((p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lon));
  if (pts.length < 3) return null;
  const lat0 = pts.reduce((s, p) => s + p.lat, 0) / pts.length;
  const lon0 = pts.reduce((s, p) => s + p.lon, 0) / pts.length;
  const kx = (Math.PI / 180) * R * Math.cos((lat0 * Math.PI) / 180);
  const ky = (Math.PI / 180) * R;
  const xy = pts.map((p) => [(p.lon - lon0) * kx, (p.lat - lat0) * ky]);
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < xy.length; i++) {
    const [x1, y1] = xy[i];
    const [x2, y2] = xy[(i + 1) % xy.length];
    const f = x1 * y2 - x2 * y1;
    a += f;
    cx += (x1 + x2) * f;
    cy += (y1 + y2) * f;
  }
  if (Math.abs(a) < 1) return null;
  a /= 2;
  return { areaHa: Math.abs(a) / 1e4, lat: lat0 + cy / (6 * a) / ky, lon: lon0 + cx / (6 * a) / kx };
}

const round = (v, d) => Math.round(v * 10 ** d) / 10 ** d;

// Industrial land with nothing to put panels on: open-air works, and power plants
// (most of the largest "industrial areas" of Spain are solar fields). Read from the
// tags only, never from a name.
const NO_ROOF_KINDS = new Set(["mine", "quarry", "salt_pond", "wellsite", "power", "refinery", "oil", "gas"]);
export const hasNoRoofs = (tags = {}) => NO_ROOF_KINDS.has(tags.industrial) || ["power", "plant:source", "plant:method", "generator:source", "disused:power"].some((k) => k in tags);

// An Overpass answer -> the estates the explorer may choose from, largest first.
// `roofsOnly` leaves out the areas hasNoRoofs recognises; `left` (if given) counts them.
export function parseEstates(overpass, { region = REGIONS[0], minHa = 20, max = 200, roofsOnly = false, left = null } = {}) {
  const out = [];
  for (const e of overpass?.elements || []) {
    if (e?.type !== "way" || !Number.isSafeInteger(e.id) || e.tags?.landuse !== "industrial") continue;
    const shape = ringShape(e.geometry);
    if (!shape || shape.areaHa < minHa) continue;
    if (roofsOnly && hasNoRoofs(e.tags)) {
      if (left) left.noRoofs = (left.noRoofs || 0) + 1;
      continue;
    }
    const name = cleanText(e.tags.name, 80);
    const kind = KINDS.has(e.tags.industrial) ? e.tags.industrial : "";
    out.push({
      id: `pl-w${e.id}`,
      osmId: e.id,
      named: !!name,
      name: name || `Industrial area at ${shape.lat.toFixed(3)} N, ${Math.abs(shape.lon).toFixed(3)} ${shape.lon < 0 ? "W" : "E"}`,
      kind,
      region: region.id,
      country: region.country,
      lat: round(shape.lat, 5),
      lon: round(shape.lon, 5),
      areaHa: round(shape.areaHa, 1),
    });
  }
  return out.sort((a, b) => b.areaHa - a.areaHa || a.osmId - b.osmId).slice(0, max);
}

// An area that straddles a border comes back for both regions: it is kept once, for the first.
export function dedupeRegions(byRegion) {
  const seen = new Set();
  return byRegion.map((r) => ({ ...r, estates: r.estates.filter((e) => (seen.has(e.id) ? false : (seen.add(e.id), true))) }));
}

// The recorded answer for many regions, kept small: per region, rows of
// [osmId, name ("" when the area has none), kind, lat, lon, areaHa]. Names are cleaned again on the way in.
export const estatesToSnapshot = (byRegion, { osmBase, minHa = 20 } = {}) => ({
  about: "Industrial areas (landuse=industrial, at least 20 ha, without mines, quarries, power plants and refineries) of the regions Orbit can read, from OpenStreetMap through the Overpass API. (c) OpenStreetMap contributors, ODbL. Used only when Overpass does not answer. Rows: [osmId, name, kind, lat, lon, areaHa].",
  osm_base: osmBase || null,
  minHa,
  regions: Object.fromEntries(byRegion.map((r) => [r.region.iso, { noRoofs: r.noRoofs || 0, rows: r.estates.map((e) => [e.osmId, e.named ? e.name : "", e.kind || "", e.lat, e.lon, e.areaHa]) }])),
});
export function estatesFromSnapshot(snapshot, regions) {
  return dedupeRegions(regions.map((region) => {
    const rec = snapshot?.regions?.[region.iso];
    const estates = [];
    for (const row of rec?.rows || []) {
      const [osmId, rawName, rawKind, lat, lon, areaHa] = Array.isArray(row) ? row : [];
      if (!Number.isSafeInteger(osmId) || !Number.isFinite(lat) || !Number.isFinite(lon) || !Number.isFinite(areaHa)) continue;
      const name = cleanText(rawName, 80);
      estates.push({ id: `pl-w${osmId}`, osmId, named: !!name, name: name || `Industrial area at ${lat.toFixed(3)} N, ${Math.abs(lon).toFixed(3)} ${lon < 0 ? "W" : "E"}`, kind: KINDS.has(rawKind) ? rawKind : "", region: region.id, country: region.country, lat, lon, areaHa });
    }
    return { region, estates, noRoofs: Number.isSafeInteger(rec?.noRoofs) ? rec.noRoofs : 0 };
  }));
}

// The side, in metres, of the window scan_area reads around an area's centre.
export const SCAN_M = 600;
// Ranking several regions: how many areas get their own sun value at once, how many are
// shown to the explorer, and how few large roofs at its centre set an area aside.
export const SURVEY = { exactTop: 40, shown: 25, minRoofs: 3 };

// The half-degree cell a point falls in. Ranking many regions asks PVGIS once per
// cell instead of once per area; the areas that reach the top are then asked exactly.
export const sunCell = (lat, lon) => `${Math.round(lat * 2) / 2}_${Math.round(lon * 2) / 2}`;

// ---------- scores (code, never a model) ----------
// 0 to 100 from the yearly yield alone: 700 kWh/kWp scores 0, 1,700 scores 100.
export const yieldScore = (kwhPerKwp) => Math.max(0, Math.min(100, Math.round(((kwhPerKwp - 700) / 1000) * 100)));
// 0 to 100 from the size alone, on a log scale: 20 ha scores 0, 1,000 ha scores 100.
export const sizeScore = (areaHa) => Math.max(0, Math.min(100, Math.round((Math.log10(Math.max(areaHa, 1) / 20) / Math.log10(50)) * 100)));
// An estate's score: half sun, half size.
export const estateScore = (kwhPerKwp, areaHa) => Math.round((yieldScore(kwhPerKwp) + sizeScore(areaHa)) / 2);

// ---------- a place a person named (the box on the desk) ----------
// Great-circle distance in km.
export function kmBetween(a, b) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad, dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(h)));
}
export const NEAR_KM = 15;
// The ranked industrial areas around a point, nearest first. They come from the ranking (OpenStreetMap):
// a person's words choose among them, never add one.
export function placesNear(places, point, { km = NEAR_KM, max = 6 } = {}) {
  return (places || [])
    .filter((p) => p.kind === "estate" && Number.isFinite(p.lat) && Number.isFinite(p.lon) && !p.evalWindow)
    .map((p) => ({ p, km: kmBetween(point, p) }))
    .filter((x) => x.km <= km)
    .sort((a, b) => a.km - b.km || b.p.score - a.p.score)
    .slice(0, max);
}
// Which of the geocoder's answers lies in a region whose roofs this run reads, and what to say of the
// first answer when none does. Decided by the ISO code of the answer's region, never by a guess.
export function readableAnswer(results, regions = activeRegions()) {
  const isos = new Set(regions.map((r) => r.iso));
  const inside = (results || []).find((r) => isos.has(r.iso)) || null;
  if (inside || !results?.length) return { inside, outside: null };
  const top = results[0];
  const known = REGIONS.find((r) => r.iso === top.iso);
  const here = regions.map((r) => r.name).join(", ");
  const reason = known
    ? `${top.name} is in ${known.name}. This run reads ${here} only (ORBIT_REGIONS): the inspector was tested on Catalan photos.`
    : `${top.name}${top.country ? ` (${top.country})` : ""} is outside the regions whose roofs the agent can read: it needs an open building register and open roof-level photos, and it has them for ${here}.`;
  return { inside: null, outside: { name: top.name, country: top.country, iso: top.iso, reason } };
}
