// Writes presentation/deck/data/deck-data.js: every figure and every point the deck draws, read from the
// repo's own files and nowhere else. Run it again after `npm run orbit:inventory` or `npm run orbit:sample`.
//
//   node presentation/deck/build-data.mjs
//
// Sources: public/orbit/inventory/ (every building of every industrial area, with the register's verdict)
// and public/orbit/demo-state.json (the sample run: the recorded rehearsal on real buildings).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const INV = path.join(ROOT, "public/orbit/inventory");
const index = JSON.parse(fs.readFileSync(path.join(INV, "index.json"), "utf8"));
const demo = JSON.parse(fs.readFileSync(path.join(ROOT, "public/orbit/demo-state.json"), "utf8"));
const S = demo.state;

// The register's verdicts, in the order the deck colours them.
const CODES = ["candidate", "small", "several_buildings", "unknown_use", "not_in_use", "too_large", "residential"];
const round = (x, d = 5) => Math.round(x * 10 ** d) / 10 ** d;

// Fewer points on an outline, by keeping a point only when it is far enough from the last one kept.
const thin = (pts, minDeg) => { const out = []; for (const p of pts) { const q = out[out.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) >= minDeg) out.push(p); } return out; };

const areas = [], points = [];
const placeOf = new Map(S.places.filter((p) => p.kind !== "sun").map((p) => [p.id, p]));
for (const a of index.areas) {
  const f = JSON.parse(fs.readFileSync(path.join(INV, `${a.id}.json`), "utf8"));
  const [olat, olon] = f.origin;
  const abs = (lat, lon) => [olat + lat / 1e6, olon + lon / 1e6];
  const ring = [];
  for (let i = 0; i + 1 < (f.outline || []).length; i += 2) ring.push(abs(f.outline[i], f.outline[i + 1]));
  const p = placeOf.get(a.id) || {};
  areas.push({ id: a.id, name: a.name, lat: a.lat, lon: a.lon, ha: a.areaHa, sun: Math.round(a.yieldKwhPerKwp), score: p.score ?? null, rank: p.rank ?? null, scanned: !!p.scanned, buildings: a.buildings, open: a.open, homes: a.homes, refused: a.refused, kwp: a.kwp, outline: thin(ring, 0.0012).map(([y, x]) => [round(y), round(x)]) });
  for (const b of f.b) {
    const ring0 = b.g?.[0]?.[0] || [];
    let sy = 0, sx = 0, n = 0;
    for (let i = 0; i + 1 < ring0.length; i += 2) { sy += ring0[i]; sx += ring0[i + 1]; n++; }
    if (!n) continue;
    const [lat, lon] = abs(sy / n, sx / n);
    points.push(Math.round(lat * 1e5), Math.round(lon * 1e5), Math.max(0, CODES.indexOf(b.s)), Math.round(b.a || 0));
  }
}

// The sample run: what the AI did, in the order it did it.
const scanned = [...new Set(S.roofs.map((r) => r.placeId))].map((id) => { const p = placeOf.get(id); return { id, name: p.name, score: p.score, rank: p.rank, lat: p.lat, lon: p.lon }; });
const cardRoofs = S.cards.map((c) => {
  const r = S.roofs.find((x) => x.id === c.roofId), e = r.estimate;
  return { id: r.id, ref: r.ref, place: placeOf.get(r.placeId)?.name, use: r.use, year: r.year, area: r.areaM2, lat: round(r.centroid?.lat ?? (r.bbox.minLat + r.bbox.maxLat) / 2), lon: round(r.centroid?.lon ?? (r.bbox.minLon + r.bbox.maxLon) / 2), judged: e.layout.judged, counted: e.layout.counted, blocks: e.layout.blocks, steps: e.layout.steps, things: e.layout.things, kwp: e.kwp, gwh: e.gwh_year, homes: e.homes, sun: Math.round(e.inputs.pvgis_kwh_per_kwp), trees: r.trees?.standing ?? null, treeLine: (r.trees?.lines || []).reduce((s, l) => s + l.trees, 0), costEur: c.costEur, verdict: r.inspection && { type: r.inspection.roof_type, panels: r.inspection.existing_panels, usable: r.inspection.usable_fraction, confidence: r.inspection.confidence, reason: r.inspection.reason } };
});
const looked = S.roofs.filter((r) => r.inspection).map((r) => ({ id: r.id, ref: r.ref, panels: r.inspection.existing_panels, usable: r.inspection.usable_fraction, confidence: r.inspection.confidence, reason: r.inspection.reason, status: r.status }));

// One area drawn whole: every footprint of the area where most cards are, in metres from its middle.
const focusId = scanned[scanned.length - 1].id;
const ff = JSON.parse(fs.readFileSync(path.join(INV, `${focusId}.json`), "utf8"));
const [flat, flon] = ff.origin, kx = Math.cos((flat * Math.PI) / 180) * 111320, ky = 110540;
const cardRefs = new Map(cardRoofs.map((c) => [c.ref, c.id]));
const lookedRefs = new Set(looked.map((l) => l.ref));
const focus = { id: focusId, name: ff.name, buildings: ff.b.map((b) => ({ s: Math.max(0, CODES.indexOf(b.s)), a: Math.round(b.a || 0), card: cardRefs.has(b.r), looked: lookedRefs.has(b.r), rings: (b.g || []).map((poly) => { const r = poly[0] || []; const pts = []; for (let i = 0; i + 1 < r.length; i += 2) pts.push(Math.round((r[i + 1] / 1e6) * kx * 10) / 10, Math.round((r[i] / 1e6) * ky * 10) / 10); return pts; }) })) };

const out = {
  _about: "Made by presentation/deck/build-data.mjs from public/orbit/inventory/ and public/orbit/demo-state.json. Never edit by hand.",
  madeAt: new Date().toISOString(),
  codes: CODES,
  inventory: { madeAt: index.madeAt, totals: index.totals, areasFound: index.areasFound, areasRead: index.areasRead },
  areas,
  points, // flat: lat*1e5, lon*1e5, verdict index, roof m2
  focus,
  run: { company: S.campaign.company, mission: S.campaign.mission, survey: { gridAsked: S.campaign.survey.gridAsked, gridLand: S.campaign.survey.gridLand }, counters: S.counters, spend: S.spend, scanned, cards: cardRoofs, looked },
};
fs.mkdirSync(path.join(ROOT, "presentation/deck/data"), { recursive: true });
const file = path.join(ROOT, "presentation/deck/data/deck-data.js");
fs.writeFileSync(file, `// ${out._about}\nwindow.DECK = ${JSON.stringify(out)};\n`);
console.log(`${path.relative(ROOT, file)}: ${areas.length} areas, ${points.length / 4} buildings, ${cardRoofs.length} cards, ${looked.length} looks, ${(fs.statSync(file).size / 1024).toFixed(0)} KB`);
