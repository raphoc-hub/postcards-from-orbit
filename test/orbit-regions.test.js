// Opening more regions: the switch, one Overpass call for several regions, areas with
// no roofs left out, the photo service chosen by region, and one ranking across regions.
// No network: the recorded answer of 3 Dec 2026 and the fixtures are read from disk.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-regions-"));
process.env.DATA_DIR = dir;
process.env.MOCK_LLM = "1";
process.env.ORBIT_REGIONS = "all";
for (const k of ["ORBIT_OFFLINE", "ORBIT_FIXTURES"]) delete process.env[k];
process.env.ORBIT_FIXTURES = decodeURIComponent(new URL("../eval/orbit/fixtures", import.meta.url).pathname); // the tests' invented buildings, never the recorded real ones
const { REGIONS, regionOf, activeRegions, photoServiceOf, overpassQuery, overpassQueryAll, splitByRegion, hasNoRoofs, parseEstates, estatesToSnapshot, estatesFromSnapshot, sunCell } = await import("../src/orbit/places.js");
const { wmsTileUrl, PNOA_WMS, ICGC_WMS } = await import("../src/orbit/geo.js");
const { fetchTile, fetchEstatesAll, fetchYieldCells, SOURCES } = await import("../src/orbit/sources.js");
const { trailOf, trailLines, regionsLabel } = await import("../src/orbit/guards.js");
const { stageTask } = await import("../src/orbit/agents.js");
const { connectOrbit } = await import("../src/mcp/client.js");
const { step } = await import("../src/orbit/runner.js");
const { OFILES } = await import("../src/orbit/paths.js");
const { readJSON, readJSONL } = await import("../src/store.js");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const spain = JSON.parse(fs.readFileSync(path.join(ROOT, "src/orbit/snapshots/estates-spain.json"), "utf8"));
const reg = await connectOrbit();
after(async () => {
  await reg.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

const ring = (lat, lon, m = 1000) => {
  const d = m / 111195;
  return [{ lat, lon }, { lat, lon: lon + d }, { lat: lat + d, lon: lon + d }, { lat: lat + d, lon }];
};
const way = (id, tags, lat = 41.6, lon = -1) => ({ type: "way", id, geometry: ring(lat, lon), tags: { landuse: "industrial", ...tags } });

test("fifteen regions can be read, and each says what is open there and what was tested", () => {
  assert.equal(REGIONS.length, 15);
  assert.equal(new Set(REGIONS.map((r) => r.id)).size, 15);
  assert.equal(new Set(REGIONS.map((r) => r.iso)).size, 15);
  assert.equal(REGIONS[0].id, "catalonia", "Catalonia stays first: it is the default and the tested one");
  for (const r of REGIONS) {
    for (const k of ["id", "name", "iso", "country", "register", "photos", "photoService", "why"]) assert.ok(r[k], `${r.id} has ${k}`);
    assert.match(r.iso, /^ES-[A-Z]{2}$/);
    assert.ok(["icgc", "pnoa"].includes(r.photoService));
  }
  assert.deepEqual(REGIONS.filter((r) => r.tested).map((r) => r.id), ["catalonia"], "only Catalonia may say its photos were tested");
  for (const r of REGIONS.slice(1)) assert.match(r.why, /tested on Catalan photos only/, `${r.id} states the limit`);
  // The Basque Country and Navarre keep their own registers: the national service does not serve them.
  for (const iso of ["ES-PV", "ES-NC"]) assert.ok(!REGIONS.some((r) => r.iso === iso), `${iso} is not claimed`);
  assert.equal(regionOf("aragon").iso, "ES-AR");
  assert.equal(regionOf("nowhere"), null);
});

test("the switch: Catalonia unless told otherwise, and a typing mistake is an error", () => {
  for (const v of ["", "  ", "catalonia", "Catalonia"]) assert.deepEqual(activeRegions(v).map((r) => r.id), ["catalonia"], `"${v}" means the default`);
  assert.equal(activeRegions("all").length, 15);
  assert.equal(activeRegions("spain").length, 15);
  assert.deepEqual(activeRegions("aragon, ES-CT").map((r) => r.id), ["catalonia", "aragon"], "ids or ISO codes, in the list's own order");
  assert.throws(() => activeRegions("andalucia"), /no readable region: andalucia/);
  assert.throws(() => activeRegions("catalonia,basque-country"), /basque-country/);
  assert.equal(activeRegions().length, 15, "this test file runs with ORBIT_REGIONS=all");
});

test("one Overpass call lists several regions, and its answer is cut back into regions", () => {
  const isos = REGIONS.map((r) => r.iso);
  const q = overpassQueryAll(isos);
  for (const iso of isos) assert.equal(q.split(`"ISO3166-2"="${iso}"`).length - 1, 1, `${iso} is asked once`);
  assert.equal(q.split("out count;").length - 1, 15, "one count after each region");
  assert.match(q, /^\[out:json\]\[timeout:\d+\]/);
  assert.match(overpassQuery("ES-CT"), /^\[out:json\]\[timeout:120\];area\["ISO3166-2"="ES-CT"\]/, "the single-region query is unchanged");
  const three = REGIONS.slice(0, 3);
  const answer = { elements: [way(1, {}), way(2, {}), { type: "count", id: 0 }, { type: "count", id: 0 }, way(3, {}), { type: "count", id: 0 }] };
  const cut = splitByRegion(answer, three);
  assert.deepEqual(cut.map((c) => [c.region.id, c.elements.map((e) => e.id)]), [["catalonia", [1, 2]], ["andalusia", []], ["aragon", [3]]]);
  assert.throws(() => splitByRegion({ elements: [way(1, {}), { type: "count" }] }, three), /1 region blocks, 3 were asked/, "a truncated answer is refused, not mislabelled");
  assert.throws(() => splitByRegion({ elements: [] }, three), /0 region blocks/);
});

test("industrial land with no roofs is left out, by its tags and never by its name", () => {
  for (const tags of [{ industrial: "mine" }, { industrial: "quarry" }, { industrial: "salt_pond" }, { industrial: "refinery" }, { industrial: "power" }, { power: "plant" }, { "plant:source": "solar" }, { "plant:method": "photovoltaic" }, { "disused:power": "plant" }]) assert.equal(hasNoRoofs(tags), true, JSON.stringify(tags));
  for (const tags of [{}, { industrial: "logistics" }, { industrial: "warehouse" }, { industrial: "port" }, { name: "Planta Solar del Sur" }, { name: "Mina de Oro" }, undefined]) assert.equal(hasNoRoofs(tags), false, JSON.stringify(tags));
  const raw = { elements: [way(10, { name: "Logistics park" }), way(11, { name: "Solar field", power: "plant", "plant:source": "solar" }), way(12, { industrial: "mine" }), way(13, { industrial: "factory" })] };
  const left = {};
  assert.deepEqual(parseEstates(raw, { region: regionOf("aragon"), roofsOnly: true, left }).map((e) => e.osmId), [10, 13]);
  assert.equal(left.noRoofs, 2);
  assert.equal(parseEstates(raw, { region: regionOf("aragon") }).length, 4, "without the option nothing changes: the default path keeps its list");
  assert.equal(parseEstates(raw, { region: regionOf("aragon"), roofsOnly: true })[0].region, "aragon");
});

test("the recorded answer for Spain: fifteen regions, more than a thousand areas, cleaned on the way in", () => {
  const byRegion = estatesFromSnapshot(spain, REGIONS);
  assert.equal(byRegion.length, 15);
  const all = byRegion.flatMap((r) => r.estates);
  assert.ok(all.length > 1000, `more than a thousand areas, got ${all.length}`);
  assert.equal(new Set(all.map((e) => e.id)).size, all.length, "no area twice");
  for (const r of byRegion) {
    assert.ok(r.estates.length >= 10, `${r.region.id} has areas`);
    assert.equal(r.estates.length, spain.regions[r.region.iso].rows.length, "the recorded answer holds no area twice");
    for (let i = 1; i < r.estates.length; i++) assert.ok(r.estates[i - 1].areaHa >= r.estates[i].areaHa, "largest first");
    for (const e of r.estates) {
      assert.match(e.id, /^pl-w\d+$/);
      assert.equal(e.region, r.region.id);
      assert.ok(e.areaHa >= 20 && e.lat > 27 && e.lat < 44 && e.lon > -18.5 && e.lon < 4.6, `${e.name} lies in Spain`);
      assert.ok(!["mine", "quarry", "power", "refinery"].includes(e.kind), `${e.name} is not an area without roofs`);
      assert.ok(!/[<>\u0000-\u001f]/.test(e.name), "names are plain text");
      assert.deepEqual(Object.keys(e).sort(), ["areaHa", "country", "id", "kind", "lat", "lon", "name", "named", "osmId", "region"]);
    }
  }
  assert.ok(byRegion.reduce((n, r) => n + r.noRoofs, 0) > 50, "the areas left out are counted");
  assert.ok(all.some((e) => e.name === "Plataforma Logística de Zaragoza" && e.region === "aragon"), "found in the data, not typed");
  assert.ok(byRegion[0].estates.some((e) => e.name === "Zona Franca de Barcelona"));
  // Asked for one region only, the others are not returned; an unknown region gives nothing.
  assert.deepEqual(estatesFromSnapshot(spain, [regionOf("madrid")]).map((r) => r.region.id), ["madrid"]);
  assert.equal(estatesFromSnapshot({}, [regionOf("madrid")])[0].estates.length, 0);
});

test("a tampered recorded answer cannot bring in markup, odd kinds or broken numbers", () => {
  const snap = { osm_base: "x", regions: { "ES-AR": { noRoofs: "many", rows: [[7, "<img src=x onerror=alert(1)>  Park\u0000", "weapon", 41.6, -1, 50], ["8", "bad id", "", 41, -1, 30], [9, "no number", "", "41", -1, 30], [10, "", "logistics", 41.5, -0.9, 25], "junk"] } } };
  const [r] = estatesFromSnapshot(snap, [regionOf("aragon")]);
  assert.deepEqual(r.estates.map((e) => e.osmId), [7, 10]);
  assert.ok(!/[<>\u0000]/.test(r.estates[0].name));
  assert.equal(r.estates[0].kind, "", "a kind outside the known list is dropped");
  assert.equal(r.estates[1].named, false);
  assert.match(r.estates[1].name, /^Industrial area at 41\.500 N, 0\.900 W$/);
  assert.equal(r.noRoofs, 0);
  // Writing and reading back gives the same areas.
  const back = estatesFromSnapshot(estatesToSnapshot([r], { osmBase: "2026-12-03T11:34:33Z" }), [regionOf("aragon")])[0];
  assert.deepEqual(back.estates, r.estates);
});

test("the photo service follows the region, and each has its own address and credit", async () => {
  assert.equal(photoServiceOf("catalonia"), "icgc");
  for (const r of REGIONS.slice(1)) assert.equal(photoServiceOf(r.id), "pnoa");
  assert.equal(photoServiceOf(undefined), "icgc", "a roof with no known region keeps the default service");
  const b = { minLat: 41.63, minLon: -0.99, maxLat: 41.64, maxLon: -0.98 };
  const icgc = wmsTileUrl(b), pnoa = wmsTileUrl(b, { photos: "pnoa", width: 800, height: 600 });
  assert.ok(icgc.startsWith(`${ICGC_WMS}?`) && /LAYERS=ortofoto_color_provisional/.test(icgc), "the default is unchanged");
  assert.ok(pnoa.startsWith(`${PNOA_WMS}?`));
  assert.match(pnoa, /LAYERS=OI\.OrthoimageCoverage&/);
  assert.match(pnoa, /SRS=EPSG:4326&BBOX=-0\.99,41\.63,-0\.98,41\.64&WIDTH=800&HEIGHT=600&FORMAT=image\/jpeg$/, "lon,lat order, like the other service");
  assert.throws(() => wmsTileUrl(b, { photos: "elsewhere" }), /Unknown photo service/);
  const t1 = await fetchTile(b), t2 = await fetchTile(b, { photos: "pnoa" });
  assert.equal(t1.source, SOURCES.aerial);
  assert.equal(t1.service, "icgc");
  assert.equal(t2.source, SOURCES.aerialPnoa);
  assert.equal(t2.service, "pnoa");
  assert.match(t2.source, /PNOA.*CC BY 4\.0/);
  await assert.rejects(fetchTile(b, { photos: "elsewhere" }), /Unknown photo service/);
});

test("sun for many areas: one lookup per half-degree cell", async () => {
  assert.equal(sunCell(41.63, -0.98), "41.5_-1");
  assert.equal(sunCell(41.76, -0.98), "42_-1");
  assert.equal(sunCell(37.4, -5.9), sunCell(37.3, -6.1), "two areas near Seville share a cell");
  const cells = await fetchYieldCells([{ id: "a", lat: 41.63, lon: -0.98, areaHa: 30 }, { id: "b", lat: 41.6, lon: -1.02, areaHa: 90 }, { id: "c", lat: 37.4, lon: -5.9, areaHa: 40 }]);
  assert.equal(cells.size, 2);
  assert.ok(cells.get("41.5_-1").kwhPerKwp > 0);
});

test("the trail and the explorer's list name the regions honestly", () => {
  assert.equal(regionsLabel([{ name: "Catalonia" }]), "Catalonia");
  assert.equal(regionsLabel([{ name: "Aragon" }, { name: "Catalonia" }]), "Aragon and Catalonia");
  assert.equal(regionsLabel(REGIONS), "15 regions of Spain");
  const db = {
    campaign: { survey: { gridAsked: 96, gridLand: 33, regions: [{ id: "catalonia", name: "Catalonia", estates: 128 }, { id: "aragon", name: "Aragon", estates: 61 }, { id: "madrid", name: "the Madrid region", estates: 132 }] } },
    places: [{ id: "pl-w1", kind: "estate", region: "aragon", regionName: "Aragon", name: "Plataforma Logística de Zaragoza", rank: 1, areaHa: 900, score: 97, yieldKwhPerKwp: 1650, scannable: true }, { id: "pl-w2", kind: "estate", region: "catalonia", regionName: "Catalonia", name: "Zona Franca de Barcelona", rank: 2, areaHa: 562, score: 80, yieldKwhPerKwp: 1500, scannable: true }],
    roofs: [{ id: "r1", placeId: "pl-w1", inspection: {}, status: "estimated" }, { id: "r2", placeId: "pl-w1", status: "skipped" }],
  };
  const t = trailOf(db, db.roofs[0]);
  assert.equal(t.region, "3 regions of Spain");
  assert.equal(t.estates, 321, "ranked across the regions, so counted across them");
  assert.equal(trailLines(t)[1][1], "industrial areas found in 3 regions of Spain");
  const task = stageTask("scan", db);
  assert.match(task, /- pl-w1 \| Plataforma Logística de Zaragoza \| Aragon \| about 900 ha \| score 97 \| 1650 kWh per kWp a year \| scannable/);
  for (const line of task.split("\n").filter((l) => l.startsWith("- pl-"))) assert.match(line, /^- (pl-[a-z0-9-]+) \|.*\| scannable$/, "the list keeps the shape the rehearsal reads");
  // One region: the list and the trail stay as they were.
  const one = { ...db, campaign: { survey: { ...db.campaign.survey, regions: [db.campaign.survey.regions[0]] } }, places: [db.places[1]], roofs: [{ id: "r3", placeId: "pl-w2", inspection: {}, status: "estimated" }] };
  assert.equal(trailOf(one, one.roofs[0]).region, "Catalonia");
  assert.equal(trailOf(one, one.roofs[0]).estates, 128);
  assert.doesNotMatch(stageTask("scan", one), /\| Catalonia \|/);
});

test("offline, several regions: the fixtures stand for the first region and the others are empty", async () => {
  const found = await fetchEstatesAll(REGIONS);
  assert.equal(found.byRegion.length, 15);
  assert.ok(found.fixture);
  assert.ok(found.byRegion[0].estates.length > 0);
  assert.ok(found.byRegion.slice(1).every((r) => r.estates.length === 0));
});

test("a campaign with every region open: one ranking across regions, told in one line", async () => {
  assert.equal(await step(reg), "created");
  await step(reg); // rank
  let d = readJSON(OFILES.db, {});
  const s = d.campaign.survey;
  assert.equal(s.regions.length, 15);
  assert.deepEqual(s.regions.filter((r) => r.tested).map((r) => r.id), ["catalonia"]);
  const estates = d.places.filter((p) => p.kind === "estate");
  assert.ok(estates.length > 0);
  assert.deepEqual(estates.map((p) => p.rank), estates.map((_, i) => i + 1), "one ranking, best first");
  // Areas where the register shows almost no large roof are set aside: they come last and cannot be scanned.
  const live = estates.filter((p) => !p.setAside), aside = estates.filter((p) => p.setAside);
  for (let i = 1; i < live.length; i++) assert.ok(live[i - 1].score >= live[i].score);
  assert.deepEqual(estates.slice(live.length), aside, "set-aside areas come after every other");
  for (const p of live.slice(0, 25)) assert.ok(!p.yieldApprox && p.scannable && p.roofsSeen >= 3, `${p.name} has its own sun value and was looked up in the register`);
  // In the fixtures one area has a single large roof at its centre.
  assert.deepEqual(aside.map((p) => p.id), ["pl-mercabarna"]);
  assert.equal(aside[0].scannable, false);
  assert.match(aside[0].setAside, /^the building register shows one large roof at its centre$/);
  assert.equal(s.setAside, 1);
  const refused = await reg.call("scan_area", { placeId: "pl-mercabarna", why: "It is the largest." });
  assert.ok(refused.isError);
  assert.match(refused.data.error, /was set aside: the building register shows one large roof/);
  const log = readJSONL(OFILES.events);
  const ranked = log.filter((e) => e.kind === "rank_places");
  assert.equal(ranked.length, 1, "one line for all regions, not fifteen");
  assert.match(ranked[0].summary, /large industrial areas in 15 regions of Spain in OpenStreetMap.*Left out 1 of the best-scored where the building register shows almost no large roof\. Nobody typed this list\. Top: /);
  assert.ok(ranked[0].summary.length < 400, "the line is never cut short");
  assert.ok(log.some((e) => e.kind === "look_place" && e.ref === "pl-mercabarna" && /Set aside\.$/.test(e.summary)), "the explorer says which area it set aside, and why");
  const survey = log.find((e) => e.kind === "survey");
  assert.match(survey.summary, /Roofs can be read in 15 regions of Spain.*tested on Catalan photos only/);
  // Down to cards: the trail on a card counts the areas of every region.
  for (let i = 0; i < 12 && readJSON(OFILES.db, {}).campaign.stage !== "awaiting_approval"; i++) await step(reg);
  d = readJSON(OFILES.db, {});
  assert.equal(d.campaign.stage, "awaiting_approval");
  const carded = d.roofs.find((r) => r.trail);
  assert.ok(carded, "a card was proposed");
  assert.equal(carded.trail.region, "15 regions of Spain");
  assert.equal(carded.trail.estates, estates.length);
  assert.equal(carded.tile.service, "icgc", "the fixtures stand for Catalonia, so its photo service is used");
});
