#!/usr/bin/env node
// Reads the inventory: every building of every industrial area the explorer finds in Catalonia.
//   npm run orbit:inventory                     all areas not read yet
//   npm run orbit:inventory -- --only pl-w123   one area (comma-separated ids)
//   npm run orbit:inventory -- --again          read again what is already there
//   npm run orbit:inventory -- --workers 2      how many areas at once (default 3)
// For each area it asks the Spanish cadastre for the buildings and the plots inside the area's
// OpenStreetMap outline (in windows of 700 m), asks EU PVGIS for the area's sun, and writes one
// file an area into public/orbit/inventory/, plus index.json. No model is called and no key is
// needed. The register answers slowly (about a sixth of a second a building), so the whole of
// Catalonia takes the best part of an hour; the run can be stopped and started again, and it
// goes on where it was. The arithmetic is in src/orbit/inventory.js.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "public", "orbit", "inventory");
const args = process.argv.slice(2);
const opt = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : null);
const only = opt("--only") ? new Set(opt("--only").split(",")) : null;
const again = args.includes("--again");
const workers = Math.max(1, Math.min(4, Number(opt("--workers")) || 3));

const sources = await import("../src/orbit/sources.js");
const { parseEstates, REGIONS } = await import("../src/orbit/places.js");
const { outlineOf, tilesOf, quarters, areaFile, indexLine, INVENTORY } = await import("../src/orbit/inventory.js");
const { RULES } = await import("../src/orbit/guards.js");
const { TREE_RULES } = await import("../src/orbit/trees.js");

if (sources.isOffline()) {
  console.error("The inventory reads the public register live. Run it through `npm run orbit:inventory` (it sets ORBIT_OFFLINE=0).");
  process.exit(1);
}

// The areas: the same list the campaign ranks (the stored Overpass answer, with its outlines).
const region = REGIONS[0];
const snap = JSON.parse(fs.readFileSync(path.join(ROOT, "src", "orbit", "snapshots", `estates-${region.iso}.json`), "utf8"));
const shapes = new Map(snap.elements.map((e) => [e.id, e]));
const areas = parseEstates(snap, { region }).map((p) => ({ ...p, outline: outlineOf(shapes.get(p.osmId)) })).filter((p) => p.outline.length >= 3);
fs.mkdirSync(OUT, { recursive: true });
const fileOf = (id) => path.join(OUT, `${id}.json`);
const readFile = (id) => {
  try {
    return JSON.parse(fs.readFileSync(fileOf(id), "utf8"));
  } catch {
    return null;
  }
};
function writeAtomic(file, text) {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}

function writeIndex() {
  const lines = areas.map((a) => readFile(a.id)).filter(Boolean).map(indexLine);
  const sum = (k) => lines.reduce((s, l) => s + (l[k] || 0), 0);
  const byCode = {};
  for (const l of lines) for (const [k, n] of Object.entries(l.byCode || {})) byCode[k] = (byCode[k] || 0) + n;
  const index = {
    _about: "The inventory's index: one line an industrial area, and what they add up to. Made by `npm run orbit:inventory`, never edited by hand. Every building of an area is in <id>.json beside this file. `kwp`, `kwh` and `homesPowered` add up first figures made before any look (60% of each roof assumed free, whole blocks of panels only); they are a ceiling to look under, not a forecast. `treeRoom` is room along plot edges on the register alone; the photo still decides, and it refuses most of it.",
    madeAt: new Date().toISOString(),
    region: region.id,
    areasFound: areas.length,
    areasRead: lines.length,
    rules: { minAreaM2: RULES.minAreaM2, maxAreaM2: RULES.maxAreaM2, minPanelRoom: RULES.minPanelRoom, minMainPiece: RULES.minMainPiece, firstShare: INVENTORY.firstShare, treeSpacingM: TREE_RULES.spacingM, treeMinLine: TREE_RULES.minLine },
    sources: "Buildings and plots: Spanish Directorate General for Cadastre (INSPIRE services). Outlines of the areas: (c) OpenStreetMap contributors, ODbL. Sun: EU PVGIS 5.3.",
    totals: { buildings: sum("buildings"), open: sum("open"), homes: sum("homes"), refused: sum("refused"), byCode, roofM2: sum("roofM2"), kwp: sum("kwp"), kwh: sum("kwh"), homesPowered: sum("homesPowered"), treeRoom: sum("treeRoom"), plotsWithRoom: sum("plotsWithRoom") },
    areas: lines,
  };
  writeAtomic(path.join(OUT, "index.json"), `${JSON.stringify(index)}\n`);
  return index;
}

// One window, asked again in four parts when the register does not answer (twice at most).
async function readWindow(ask, bbox, depth = 0) {
  try {
    return { got: await ask(bbox), missed: 0 };
  } catch (err) {
    if (depth >= 2) return { got: [], missed: 1 / 4 ** depth, error: String(err.message || err).slice(0, 120) };
    const out = { got: [], missed: 0 };
    for (const q of quarters(bbox)) {
      const part = await readWindow(ask, q, depth + 1);
      out.got.push(...part.got);
      out.missed += part.missed;
      if (part.error) out.error = part.error;
    }
    return out;
  }
}

async function readArea(place) {
  const t0 = Date.now();
  const tiles = tilesOf(place.outline);
  const buildings = [], plots = [];
  let missed = 0, plotsMissed = 0, lastError = "";
  for (const tile of tiles) {
    const b = await readWindow(async (bbox) => (await sources.fetchBuildings(bbox, { timeoutMs: 80000 })).buildings, tile);
    buildings.push(...b.got);
    missed += b.missed;
    if (b.error) lastError = b.error;
    const p = await readWindow(async (bbox) => (await sources.fetchPlots(bbox)).plots, tile, 1);
    plots.push(...p.got);
    plotsMissed += p.missed;
  }
  const sun = await sources.fetchYield(place.lat, place.lon, { retries: 2 }).catch(() => null);
  const file = areaFile(place, place.outline, buildings, plots, { yieldKwhPerKwp: sun?.kwhPerKwp ?? null, readAt: new Date().toISOString(), tiles: tiles.length, missed: Math.round(missed * 100) / 100, source: "Spanish cadastre (INSPIRE), EU PVGIS, OpenStreetMap" });
  if (plotsMissed) file.plotsMissed = Math.round(plotsMissed * 100) / 100;
  writeAtomic(fileOf(place.id), `${JSON.stringify(file)}\n`);
  const t = file.totals;
  console.log(`  ${file.complete ? "ok  " : "part"}  ${place.name.slice(0, 44).padEnd(44)} ${String(tiles.length).padStart(3)} windows  ${String(t.buildings).padStart(5)} buildings  ${String(t.open).padStart(4)} may get a look  ${String(Math.round(t.kwp / 100) / 10).padStart(6)} MWp first figure  ${String(t.treeRoom).padStart(4)} tree spots  ${Math.round((Date.now() - t0) / 1000)} s${file.complete ? "" : `  (${lastError})`}`);
  return file;
}

const todo = areas.filter((a) => (!only || only.has(a.id)) && (again || !readFile(a.id)?.complete));
console.log(`Postcards from Orbit: the inventory of ${region.name}\n  ${areas.length} areas found, ${areas.filter((a) => readFile(a.id)?.complete).length} already read, ${todo.length} to read now, ${workers} at a time\n`);
let next = 0, done = 0;
await Promise.all(Array.from({ length: workers }, async () => {
  while (next < todo.length) {
    const place = todo[next++];
    try {
      await readArea(place);
    } catch (err) {
      console.log(`  fail  ${place.name.slice(0, 44).padEnd(44)} ${String(err.message || err).slice(0, 140)}`);
    }
    done += 1;
    if (done % 5 === 0 || done === todo.length) writeIndex();
  }
}));
const index = writeIndex();
const T = index.totals;
console.log(`\n  ${index.areasRead} of ${index.areasFound} areas read: ${T.buildings.toLocaleString("en-US")} buildings, ${T.open.toLocaleString("en-US")} may get a look, first figure ${(T.kwp / 1000).toFixed(1)} MWp, room for ${T.treeRoom.toLocaleString("en-US")} trees on the register alone`);
const part = index.areas.filter((a) => !a.complete);
if (part.length) console.log(`  ${part.length} areas are not complete (a window did not answer): run the command again to finish them.`);
