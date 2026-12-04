// Geometry and URL builders for Orbit. Pure functions, no I/O.
// Conventions: a point is [lat, lon]; a bbox is { minLat, minLon, maxLat, maxLon }.
// Careful with axis order: the cadastre WFS wants lat,lon and answers lat lon;
// the ICGC WMS (1.1.1, EPSG:4326) wants lon,lat.

export const CADASTRE_WFS = "https://ovc.catastro.meh.es/INSPIRE/wfsBU.aspx";
export const CADASTRE_ADDRESS_WFS = "https://ovc.catastro.meh.es/INSPIRE/wfsAD.aspx";
export const ICGC_WMS = "https://geoserveis.icgc.cat/servei/catalunya/orto-territorial/wms";
export const ICGC_LAYER = "ortofoto_color_provisional";
// The colour-infrared photo of the same latest flight: trees are found in it (src/orbit/trees.js).
export const ICGC_INFRARED_LAYER = "ortofoto_infraroig_provisional";
// The register's plots (INSPIRE cadastral parcels): the ground a building stands on.
export const CADASTRE_PLOTS_WFS = "https://ovc.catastro.meh.es/INSPIRE/wfsCP.aspx";
// The national photos (Plan Nacional de Ortofotografia Aerea), for every region but Catalonia.
// Same WMS 1.1.1 call, key-less. Licence and credit as the service states them: CC BY 4.0 scne.es.
export const PNOA_WMS = "https://www.ign.es/wms-inspire/pnoa-ma";
export const PNOA_LAYER = "OI.OrthoimageCoverage";
export const PHOTO_SERVICES = {
  icgc: { wms: ICGC_WMS, layer: ICGC_LAYER },
  pnoa: { wms: PNOA_WMS, layer: PNOA_LAYER },
};
export const PVGIS_API = "https://re.jrc.ec.europa.eu/api/v5_3/PVcalc";
export const STAC_SEARCH = "https://earth-search.aws.element84.com/v1/search";

const rad = (d) => (d * Math.PI) / 180;
const r6 = (n) => Math.round(n * 1e6) / 1e6;

// Metres per degree at a latitude (WGS84 series; good to centimetres over a roof).
export function metresPerDegree(lat) {
  const p = rad(lat);
  return {
    lat: 111132.92 - 559.82 * Math.cos(2 * p) + 1.175 * Math.cos(4 * p) - 0.0023 * Math.cos(6 * p),
    lon: 111412.84 * Math.cos(p) - 93.5 * Math.cos(3 * p) + 0.118 * Math.cos(5 * p),
  };
}

export function bboxAround(lat, lon, sizeM) {
  const m = metresPerDegree(lat);
  const dLat = sizeM / 2 / m.lat;
  const dLon = sizeM / 2 / m.lon;
  return { minLat: r6(lat - dLat), minLon: r6(lon - dLon), maxLat: r6(lat + dLat), maxLon: r6(lon + dLon) };
}

export function bboxOfRings(rings) {
  let minLat = Infinity, minLon = Infinity, maxLat = -Infinity, maxLon = -Infinity;
  for (const ring of rings) for (const [la, lo] of ring) {
    if (la < minLat) minLat = la;
    if (la > maxLat) maxLat = la;
    if (lo < minLon) minLon = lo;
    if (lo > maxLon) maxLon = lo;
  }
  return { minLat, minLon, maxLat, maxLon };
}

export function bboxSizeM(b) {
  const m = metresPerDegree((b.minLat + b.maxLat) / 2);
  return { widthM: (b.maxLon - b.minLon) * m.lon, heightM: (b.maxLat - b.minLat) * m.lat };
}

// A window around a roof for the aerial tile: padded, at least `minM` wide, and
// shaped to the pixel aspect ratio so the picture is not stretched.
export function tileBbox(b, { pad = 0.3, minM = 80, aspect = 4 / 3 } = {}) {
  const lat = (b.minLat + b.maxLat) / 2;
  const lon = (b.minLon + b.maxLon) / 2;
  const m = metresPerDegree(lat);
  const { widthM, heightM } = bboxSizeM(b);
  let w = Math.max(widthM * (1 + 2 * pad), minM);
  let h = Math.max(heightM * (1 + 2 * pad), minM / aspect);
  if (w / h < aspect) w = h * aspect;
  else h = w / aspect;
  return { minLat: r6(lat - h / 2 / m.lat), minLon: r6(lon - w / 2 / m.lon), maxLat: r6(lat + h / 2 / m.lat), maxLon: r6(lon + w / 2 / m.lon) };
}

export function validBbox(b) {
  return !!b && [b.minLat, b.minLon, b.maxLat, b.maxLon].every(Number.isFinite) && b.minLat < b.maxLat && b.minLon < b.maxLon && b.minLat >= -90 && b.maxLat <= 90 && b.minLon >= -180 && b.maxLon <= 180;
}

// Area of one ring in m2: project to local metres around the ring's middle, then shoelace.
export function ringAreaM2(ring) {
  if (!ring || ring.length < 3) return 0;
  const lat0 = ring.reduce((s, p) => s + p[0], 0) / ring.length;
  const lon0 = ring.reduce((s, p) => s + p[1], 0) / ring.length;
  const m = metresPerDegree(lat0);
  let a = 0;
  for (let i = 0; i < ring.length; i++) {
    const [la1, lo1] = ring[i];
    const [la2, lo2] = ring[(i + 1) % ring.length];
    const x1 = (lo1 - lon0) * m.lon, y1 = (la1 - lat0) * m.lat;
    const x2 = (lo2 - lon0) * m.lon, y2 = (la2 - lat0) * m.lat;
    a += x1 * y2 - x2 * y1;
  }
  return Math.abs(a) / 2;
}

// One register entry is often several parts (halls around a yard, an office wing).
// Largest first: the register's own order says nothing about size.
export const partsBySize = (polygons) => [...(polygons || [])].sort((a, b) => ringAreaM2(b.exterior) - ringAreaM2(a.exterior));

// Footprint area: outer rings minus holes (courtyards).
export function polygonAreaM2(polygons) {
  let a = 0;
  for (const p of polygons) {
    a += ringAreaM2(p.exterior);
    for (const h of p.interiors || []) a -= ringAreaM2(h);
  }
  return Math.max(0, a);
}

export function centroidOf(rings) {
  const b = bboxOfRings(rings);
  return { lat: r6((b.minLat + b.maxLat) / 2), lon: r6((b.minLon + b.maxLon) / 2) };
}

// ---------- URL builders ----------
const f6 = (n) => Number(n).toFixed(6).replace(/\.?0+$/, "");

export function wfsBuildingsUrl(b) {
  if (!validBbox(b)) throw new Error("Invalid bbox for the cadastre.");
  // bbox is minlat,minlon,maxlat,maxlon (verified 2 Dec 2026).
  return `${CADASTRE_WFS}?service=WFS&version=2.0.0&request=GetFeature&typeNames=BU:Building&srsName=EPSG:4326&bbox=${f6(b.minLat)},${f6(b.minLon)},${f6(b.maxLat)},${f6(b.maxLon)}`;
}

// Building parts (each with its own floor count) inside a window: what the 3D model of a visit is made of.
export function wfsBuildingPartsUrl(b) {
  if (!validBbox(b)) throw new Error("Invalid bbox for the cadastre.");
  return `${CADASTRE_WFS}?service=WFS&version=2.0.0&request=GetFeature&typeNames=BU:BuildingPart&srsName=EPSG:4326&bbox=${f6(b.minLat)},${f6(b.minLon)},${f6(b.maxLat)},${f6(b.maxLon)}`;
}

// The plots inside a window (verified live 3 Dec 2026: same axis order as the buildings).
export function wfsPlotsUrl(b) {
  if (!validBbox(b)) throw new Error("Invalid bbox for the cadastre.");
  return `${CADASTRE_PLOTS_WFS}?service=wfs&version=2&request=getfeature&Typenames=cp.cadastralparcel&SRSname=EPSG::4326&bbox=${f6(b.minLat)},${f6(b.minLon)},${f6(b.maxLat)},${f6(b.maxLon)}`;
}

export const validRef = (ref) => /^[0-9A-Z]{14}$/.test(String(ref ?? ""));

export function wfsBuildingByRefUrl(ref) {
  if (!validRef(ref)) throw new Error("Invalid cadastre reference.");
  return `${CADASTRE_WFS}?service=WFS&version=2.0.0&request=GetFeature&STOREDQUERIE_ID=GetBuildingByParcel&refcat=${ref}&srsname=EPSG:4326`;
}

export function wfsAddressByRefUrl(ref) {
  if (!validRef(ref)) throw new Error("Invalid cadastre reference.");
  return `${CADASTRE_ADDRESS_WFS}?service=wfs&version=2&request=GetFeature&STOREDQUERIE_ID=GetadByRefcat&refcat=${ref}&srsname=EPSG::4326`;
}

export function wmsTileUrl(b, { width = 1024, height = 768, photos = "icgc", layer = null, format = "image/jpeg" } = {}) {
  if (!validBbox(b)) throw new Error("Invalid bbox for the aerial tile.");
  const svc = PHOTO_SERVICES[photos];
  if (!svc) throw new Error("Unknown photo service.");
  layer = layer || svc.layer;
  const w = Math.min(2048, Math.max(64, Math.round(width)));
  const h = Math.min(2048, Math.max(64, Math.round(height)));
  // BBOX is minlon,minlat,maxlon,maxlat with SRS=EPSG:4326 (WMS 1.1.1).
  return `${svc.wms}?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=${encodeURIComponent(layer)}&STYLES=&SRS=EPSG:4326&BBOX=${f6(b.minLon)},${f6(b.minLat)},${f6(b.maxLon)},${f6(b.maxLat)}&WIDTH=${w}&HEIGHT=${h}&FORMAT=${format === "image/png" ? "image/png" : "image/jpeg"}`;
}

export function pvgisUrl(lat, lon, { angle = 10, loss = 14 } = {}) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) throw new Error("Invalid coordinates for PVGIS.");
  return `${PVGIS_API}?lat=${Number(lat).toFixed(4)}&lon=${Number(lon).toFixed(4)}&peakpower=1&loss=${loss}&angle=${angle}&aspect=0&outputformat=json`;
}

// The planet grid asks for the best fixed tilt and direction at each point, so that
// both hemispheres are compared fairly.
export function pvgisBestUrl(lat, lon, { loss = 14 } = {}) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) throw new Error("Invalid coordinates for PVGIS.");
  return `${PVGIS_API}?lat=${Number(lat).toFixed(4)}&lon=${Number(lon).toFixed(4)}&peakpower=1&loss=${loss}&optimalangles=1&outputformat=json`;
}
export const OVERPASS_API = "https://overpass-api.de/api/interpreter";

export function stacSearchBody(b) {
  return { collections: ["sentinel-2-l2a"], bbox: [b.minLon, b.minLat, b.maxLon, b.maxLat], limit: 1, sortby: [{ field: "properties.datetime", direction: "desc" }] };
}

// ---------- cadastre GML ----------
const tag = (xml, name) => {
  const m = xml.match(new RegExp(`<(?:[\\w-]+:)?${name}\\b[^>]*>([\\s\\S]*?)</(?:[\\w-]+:)?${name}>`));
  return m ? m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").trim() : "";
};

// "lat lon lat lon ..." -> [[lat, lon], ...]; drops the closing point.
export function parsePosList(text) {
  const n = String(text).trim().split(/\s+/).map(Number);
  if (n.length < 6 || n.length % 2 || n.some((v) => !Number.isFinite(v))) return null;
  const ring = [];
  for (let i = 0; i < n.length; i += 2) ring.push([n[i], n[i + 1]]);
  const [a, z] = [ring[0], ring[ring.length - 1]];
  if (ring.length > 3 && a[0] === z[0] && a[1] === z[1]) ring.pop();
  if (ring.some(([la, lo]) => la < -90 || la > 90 || lo < -180 || lo > 180)) return null;
  return ring;
}

// Parses a BU:Building feature collection. Text fields are returned raw: callers
// treat them as untrusted (see guards.js) and never as instructions.
export function parseBuildingsGml(xml) {
  const out = [];
  const text = String(xml ?? "");
  for (const m of text.matchAll(/<bu-ext2d:Building\b[^>]*>([\s\S]*?)<\/bu-ext2d:Building>/g)) {
    const body = m[1];
    const polygons = [];
    for (const p of body.matchAll(/<gml:PolygonPatch\b[^>]*>([\s\S]*?)<\/gml:PolygonPatch>/g)) {
      const ext = p[1].match(/<gml:exterior>([\s\S]*?)<\/gml:exterior>/);
      const exterior = ext ? parsePosList(tag(ext[1], "posList")) : null;
      if (!exterior) continue;
      const interiors = [...p[1].matchAll(/<gml:interior>([\s\S]*?)<\/gml:interior>/g)].map((i) => parsePosList(tag(i[1], "posList"))).filter(Boolean);
      polygons.push({ exterior, interiors });
    }
    if (!polygons.length) continue;
    const rings = polygons.map((p) => p.exterior);
    const official = body.match(/<bu-ext2d:value\b[^>]*>([^<]*)<\/bu-ext2d:value>/);
    const dwell = tag(body, "numberOfDwellings");
    out.push({
      ref: tag(body, "localId") || tag(body, "reference"),
      use: tag(body, "currentUse"),
      dwellings: dwell === "" ? null : Number(dwell),
      units: Number(tag(body, "numberOfBuildingUnits")) || null,
      year: (tag(body, "beginning").match(/^(\d{4})/) || [])[1] || null,
      condition: tag(body, "conditionOfConstruction"),
      grossFloorAreaM2: official ? Number(official[1]) || null : null,
      polygons,
      areaM2: Math.round(polygonAreaM2(polygons)),
      centroid: centroidOf(rings),
      bbox: bboxOfRings(rings),
    });
  }
  return out;
}

// Parses a CP:CadastralParcel feature collection: each plot with its reference (the same as
// its building's), the area the register states, and its outline.
export function parsePlotsGml(xml) {
  const out = [];
  for (const m of String(xml ?? "").matchAll(/<cp:CadastralParcel\b[^>]*>([\s\S]*?)<\/cp:CadastralParcel>/g)) {
    const body = m[1], polygons = [];
    for (const p of body.matchAll(/<gml:PolygonPatch\b[^>]*>([\s\S]*?)<\/gml:PolygonPatch>/g)) {
      const ext = p[1].match(/<gml:exterior>([\s\S]*?)<\/gml:exterior>/);
      const exterior = ext ? parsePosList(tag(ext[1], "posList")) : null;
      if (!exterior) continue;
      const interiors = [...p[1].matchAll(/<gml:interior>([\s\S]*?)<\/gml:interior>/g)].map((i) => parsePosList(tag(i[1], "posList"))).filter(Boolean);
      polygons.push({ exterior, interiors });
    }
    const ref = (body.match(/<cp:nationalCadastralReference>([^<]*)</) || [])[1] || "";
    if (!polygons.length || !ref) continue;
    const stated = Number((body.match(/<cp:areaValue\b[^>]*>([^<]*)</) || [])[1]);
    out.push({ ref: ref.trim(), areaM2: Number.isFinite(stated) && stated > 0 ? stated : Math.round(polygonAreaM2(polygons)), polygons });
  }
  return out;
}

// Street, number, postcode and town from the cadastre address service (verified
// live 2 Dec 2026). Free text: callers treat it as untrusted.
export function parseAddressGml(xml) {
  const text = String(xml ?? "");
  const inner = (block) => (block.match(/<(?:[\w-]+:)?text>([^<]{1,200})<\/(?:[\w-]+:)?text>/) || [])[1]?.trim() || "";
  const street = inner((text.match(/<ad:ThoroughfareName\b[\s\S]*?<\/ad:ThoroughfareName>/) || [""])[0]);
  if (!street) return null;
  const number = (text.match(/<ad:designator>\s*([^<\s][^<]{0,20})<\/ad:designator>/) || [])[1]?.trim() || "";
  const code = (text.match(/<ad:postCode>\s*(\d{4,5})\s*<\/ad:postCode>/) || [])[1] || "";
  const town = inner((text.match(/<ad:AdminUnitName\b[\s\S]*?<\/ad:AdminUnitName>/) || [""])[0]);
  const tail = [code ? code.padStart(5, "0") : "", town].filter(Boolean).join(" ");
  return [[street, number].filter(Boolean).join(" "), tail].filter(Boolean).join(", ");
}

// ---------- drawing ----------
// WMS EPSG:4326 is linear in degrees, so pixel positions are a straight interpolation.
export function toPixels(ring, b, width, height) {
  return ring.map(([la, lo]) => [Math.round(((lo - b.minLon) / (b.maxLon - b.minLon)) * width * 10) / 10, Math.round(((b.maxLat - la) / (b.maxLat - b.minLat)) * height * 10) / 10]);
}

export function svgPath(polygons, b, width, height) {
  const part = (ring) => `M${toPixels(ring, b, width, height).map((p) => p.join(",")).join("L")}Z`;
  return polygons.map((p) => [part(p.exterior), ...(p.interiors || []).map(part)].join("")).join("");
}
