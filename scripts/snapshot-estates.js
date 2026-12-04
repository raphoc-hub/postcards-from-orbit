// Rebuilds src/orbit/snapshots/estates-spain.json: the recorded answer used when
// Overpass does not answer while several regions are open (ORBIT_REGIONS=all).
//   npm run orbit:snapshot-estates
//   npm run orbit:snapshot-estates -- --from answer.json --order ES-AN,ES-AR,...
// Without arguments it asks Overpass once for every readable region (about 90 seconds,
// 4 MB). With --from it reads a saved answer to the same kind of query, whose regions
// came in the order given. Either way it keeps the areas of at least 20 ha that can
// have roofs and writes them in a compact form (about 80 KB). It refuses to write
// when Overpass did not answer. No model is called.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { REGIONS, estatesToSnapshot, splitByRegion, dedupeRegions, parseEstates } from "../src/orbit/places.js";
import { fetchEstatesAll } from "../src/orbit/sources.js";

const out = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "orbit", "snapshots", "estates-spain.json");
const arg = (name) => (process.argv.includes(name) ? process.argv[process.argv.indexOf(name) + 1] : null);

let found;
if (arg("--from")) {
  const order = String(arg("--order") || "").split(",").map((x) => x.trim()).filter(Boolean);
  const regions = order.map((iso) => REGIONS.find((r) => r.iso === iso));
  if (!order.length || regions.some((r) => !r)) throw new Error("--order must list the ISO codes of the saved answer's regions, in its order.");
  const raw = JSON.parse(fs.readFileSync(arg("--from"), "utf8"));
  const byIso = new Map(splitByRegion(raw, regions).map(({ region, elements }) => {
    const left = {};
    return [region.iso, { region, estates: parseEstates({ elements }, { region, max: 400, roofsOnly: true, left }), noRoofs: left.noRoofs || 0 }];
  }));
  found = { byRegion: dedupeRegions(REGIONS.filter((r) => byIso.has(r.iso)).map((r) => byIso.get(r.iso))), osmBase: raw.osm3s?.timestamp_osm_base || null };
} else {
  found = await fetchEstatesAll(REGIONS).catch((e) => ({ snapshot: true, error: e.message }));
  if (found.snapshot || found.fixture) {
    console.error(`Not written: Overpass did not answer (${found.error || "offline"}). Try again in a few minutes.`);
    process.exit(1);
  }
}
const snap = estatesToSnapshot(found.byRegion, { osmBase: found.osmBase });
fs.writeFileSync(out, `${JSON.stringify(snap)}\n`);
const total = found.byRegion.reduce((n, r) => n + r.estates.length, 0);
const left = found.byRegion.reduce((n, r) => n + r.noRoofs, 0);
console.log(JSON.stringify({ file: path.relative(process.cwd(), out), bytes: fs.statSync(out).size, osmDataOf: found.osmBase, regions: found.byRegion.length, industrialAreas: total, leftOutNoRoofs: left, perRegion: Object.fromEntries(found.byRegion.map((r) => [r.region.iso, r.estates.length])) }, null, 2));
