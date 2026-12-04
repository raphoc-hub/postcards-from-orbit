// The viewer's hand on the projector: dragging, zooming, pointing at a place, and what the screen
// needs from the server to draw every place the explorer found. The screen itself is a browser
// module and is not run here; its arithmetic lives in public/orbit/steer.js so that it can be.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-steer-"));
process.env.DATA_DIR = dir;
process.env.MOCK_LLM = "1"; // offline: no network, no model
process.env.ADMIN_TOKEN = "t";
for (const k of ["ORBIT_OFFLINE", "ORBIT_FIXTURES", "ORBIT_REGIONS", "PUBLIC_DASHBOARD_URL"]) delete process.env[k];
process.env.ORBIT_FIXTURES = decodeURIComponent(new URL("../eval/orbit/fixtures", import.meta.url).pathname); // the tests' invented buildings, never the recorded real ones
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const S = await import("../public/orbit/steer.js");
// lib.js is a browser module: it reads the page's address when it loads.
globalThis.location ??= { search: "", pathname: "/", origin: "http://localhost", href: "http://localhost/" };
const lib = await import("../public/orbit/lib.js");
const { bboxAround } = await import("../src/orbit/geo.js");
const { readArea, verdictOf } = await import("../public/orbit/inventory.js");
const { H_MIN, H_MAX, LAT_MAX, scaleOf, panBy, zoomAbout, groundAt, pixelAt, markAt, placeCam, storyCam, viewBox, viewCovered, windowOf, shortName, placeInView, visitKey, visitInside, groupNear, visitsCam, visitLinks } = S;
const W = 1052, H = 900; // the projector's picture at 1440 x 900
const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg || ""} ${a} is not within ${tol} of ${b}`);
const PUBLIC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "orbit");

test("a drag moves the ground with the hand: right goes west, down goes north", () => {
  const cam = { lon: 2.13, lat: 41.33, h: 0.05 };
  const east = panBy(cam, 120, 0, H), south = panBy(cam, 0, 80, H);
  assert.ok(east.lon < cam.lon && east.lat === cam.lat, "dragging to the right shows what lies to the west");
  assert.ok(south.lat > cam.lat, "dragging down shows what lies to the north");
  near(south.lon, cam.lon, 1e-9, "and nothing moves sideways:");
  assert.equal(east.h, cam.h);
  // The point of ground that was under the hand is still under it after the drag.
  const grabbed = groundAt(cam, 400, 300, W, H);
  const moved = panBy(cam, 137, -64, H);
  const at = pixelAt(moved, grabbed.lon, grabbed.lat, W, H);
  near(at.x, 400 + 137, 0.5, "x");
  near(at.y, 300 - 64, 0.5, "y");
});

test("a drag never leaves the map: latitude stops at the limit, longitude goes round", () => {
  const top = panBy({ lon: 0, lat: 79.9, h: 60 }, 0, 5000, H);
  assert.equal(top.lat, LAT_MAX);
  const bottom = panBy({ lon: 0, lat: -79.9, h: 60 }, 0, -5000, H);
  assert.equal(bottom.lat, -LAT_MAX);
  const round = panBy({ lon: 179.5, lat: 0, h: 60 }, -200, 0, H);
  assert.ok(round.lon >= -180 && round.lon < -160, `went round the back of the Earth to ${round.lon}`);
});

test("a zoom keeps the ground under the pointer where it is, close to the ground", () => {
  const cam = { lon: -3.7, lat: 40.4, h: 0.2 };
  for (const [px, py] of [[200, 150], [900, 700], [W / 2, H / 2]]) {
    const under = groundAt(cam, px, py, W, H);
    for (const factor of [0.5, 0.8, 1.6]) {
      const z = zoomAbout(cam, factor, px, py, W, H);
      near(z.h, cam.h * factor, 1e-12, "height");
      const at = pixelAt(z, under.lon, under.lat, W, H);
      near(at.x, px, 0.6, `x at factor ${factor}`);
      near(at.y, py, 0.6, `y at factor ${factor}`);
    }
  }
});

test("from far out the zoom goes to the middle of the picture, and the height has limits", () => {
  const far = { lon: 10, lat: 20, h: 120 };
  const z = zoomAbout(far, 0.8, 100, 100, W, H);
  assert.equal(z.lon, far.lon);
  assert.equal(z.lat, far.lat);
  assert.equal(zoomAbout(far, 5, 100, 100, W, H).h, H_MAX);
  assert.equal(zoomAbout({ lon: 2, lat: 41, h: 0.002 }, 0.01, 100, 100, W, H).h, H_MIN);
  // At a limit nothing moves at all.
  const stuck = zoomAbout({ lon: 2, lat: 41, h: H_MIN }, 0.5, 100, 100, W, H);
  assert.deepEqual(stuck, { lon: 2, lat: 41, h: H_MIN });
});

test("the ground under a pixel and the pixel over the ground are each other's inverse", () => {
  const cam = { lon: -0.9, lat: 41.65, h: 0.4 };
  for (const [px, py] of [[0, 0], [W, H], [333, 777]]) {
    const g = groundAt(cam, px, py, W, H), back = pixelAt(cam, g.lon, g.lat, W, H);
    near(back.x, px, 1e-6);
    near(back.y, py, 1e-6);
  }
  const { k, kx } = scaleOf(cam, H);
  assert.ok(kx < k, "a degree of longitude is narrower than a degree of latitude away from the equator");
});

test("the mark under the pointer is the nearest one within reach; the last drawn wins a tie", () => {
  const a = { id: "a", x: 100, y: 100, r: 3 }, b = { id: "b", x: 110, y: 100, r: 3 }, big = { id: "big", x: 300, y: 300, r: 20 };
  assert.equal(markAt([a, b, big], 103, 100).id, "a");
  assert.equal(markAt([a, b, big], 108, 100).id, "b");
  assert.equal(markAt([a, b, big], 105, 100).id, "b", "exactly between two: the one drawn last lies on top");
  assert.equal(markAt([a, b, big], 318, 300).id, "big", "inside a large mark");
  assert.equal(markAt([a, b, big], 330, 300), null, "more than 8 px past its edge");
  assert.equal(markAt([a, b, big], 200, 200), null);
  assert.equal(markAt([], 0, 0), null);
});

test("the camera over a chosen place shows the whole place, within sensible limits", () => {
  const small = placeCam({ lon: 1, lat: 41, areaHa: 2 }), mid = placeCam({ lon: 1, lat: 41, areaHa: 300 }), huge = placeCam({ lon: 1, lat: 41, areaHa: 90000 });
  assert.equal(small.h, 0.02, "never closer than about 2 km of ground");
  assert.equal(huge.h, 0.5, "never further than about 55 km");
  assert.ok(mid.h > small.h && mid.h < huge.h);
  // 300 ha as a disc is about 1,950 m across: it takes a little under half the picture's height.
  near((2 * Math.sqrt((300 * 1e4) / Math.PI)) / (mid.h * 111320), 1 / 2.2, 1e-9);
  assert.deepEqual([mid.lon, mid.lat], [1, 41]);
  assert.equal(placeCam({ lon: 1, lat: 41 }).h, placeCam({ lon: 1, lat: 41, areaHa: 40 }).h, "an area of unknown size is taken as 40 ha");
});

test("a new photo is asked for only when no photo in hand covers the view sharply enough", () => {
  const cam = { lon: 2.1, lat: 41.4, h: 0.1 };
  const v = viewBox(cam, W, H);
  near(v[3] - v[1], cam.h, 1e-12, "the view's height is the camera's height");
  near((v[2] - v[0]) * Math.cos((cam.lat * Math.PI) / 180), (cam.h * W) / H, 1e-12, "its width follows the picture's shape");
  const wide = viewBox(cam, W, H, 1.5);
  const sharp = { bbox: wide, hDeg: wide[3] - wide[1], px: H * 1.5 };
  assert.equal(viewCovered([sharp], cam, W, H), true);
  assert.equal(viewCovered([{ ...sharp, px: 300 }], cam, W, H), false, "covers the view but is too coarse for it");
  assert.equal(viewCovered([{ ...sharp, px: 0 }], cam, W, H), false, "a photo that never loaded covers nothing");
  const beside = { bbox: [v[0] + 0.01, v[1], v[2] + 0.01, v[3]], hDeg: cam.h, px: H };
  assert.equal(viewCovered([beside], cam, W, H), false, "a photo of the place next door leaves an edge bare");
  assert.equal(viewCovered([], cam, W, H), false);
  // Once the viewer has zoomed in four times, the same photo is too coarse.
  assert.equal(viewCovered([sharp], { ...cam, h: cam.h / 4 }, W, H), false);
});

test("the window drawn on a place is the very window the register would read", () => {
  for (const [lat, lon] of [[41.3301, 2.1312], [36.52, -6.28], [43.36, -8.41], [28.1, -15.41]]) {
    const b = bboxAround(lat, lon, 600), w = windowOf({ lat, lon, scanM: 600 });
    near(w[0], b.minLon, 1e-6, "west");
    near(w[1], b.minLat, 1e-6, "south");
    near(w[2], b.maxLon, 1e-6, "east");
    near(w[3], b.maxLat, 1e-6, "north");
  }
  const read = [2.1, 41.3, 2.11, 41.31];
  assert.equal(windowOf({ lat: 41.3, lon: 2.1, scanM: 600, bbox: read }), read, "a place already scanned shows the window that was read");
  assert.equal(windowOf({ lat: 41.3, lon: 2.1 }), null, "no window is invented for a place without one");
  assert.equal(windowOf({ lat: 41.3, lon: 2.1, scanM: 0 }), null);
});

test("a place is called by its own name, and an area the map does not name is not given one", () => {
  assert.equal(shortName({ id: "pl-w123456", name: "Polígono Industrial Miralcampo" }), "Polígono Industrial Miralcampo");
  assert.equal(shortName({ id: "pl-r98", name: "Parque Empresarial, Fase 2" }), "Parque Empresarial, Fase 2", "a name from the map is kept whole");
  assert.equal(shortName({ id: "pl-w5", name: "Industrial area at 28.100 N, 15.412 W" }), "", "coordinates are not a name");
  assert.equal(shortName({ id: "fixture-zona-franca", name: "Zona Franca, Barcelona" }), "Barcelona");
  assert.equal(shortName({}), "");
  assert.equal(shortName(null), "");
});

test("the screen learns a place's rank, why it was set aside, and the window it reads", () => {
  const p = lib.normPlace({ id: "pl-w1", kind: "estate", name: "Polígon A", lat: 41.5, lon: 2.0, rank: 113, score: 39, setAside: "its centre is housing", roofsSeen: 4, scanM: 600, regionName: "Catalonia", areaHa: 27 });
  assert.equal(p.rank, 113);
  assert.equal(p.score, 39);
  assert.equal(p.setAside, "its centre is housing");
  assert.equal(p.roofsSeen, 4);
  assert.equal(p.scanM, 600);
  assert.equal(p.regionName, "Catalonia");
  const bare = lib.normPlace({ id: "sun-1", kind: "sun", lat: 15, lon: 15 });
  assert.equal(bare.rank, null);
  assert.equal(bare.setAside, "");
  assert.equal(bare.roofsSeen, null);
  assert.equal(bare.scanM, null);
});

test("a night photo asks for a dark ground where the service has no data, and only then", () => {
  const b = [2.0, 41.3, 2.2, 41.4];
  const plain = lib.wmsUrl(b, 800, 600, { service: "pnoa" });
  assert.ok(!/BGCOLOR/.test(plain), "no colour is asked for unless one is given");
  const night = lib.wmsUrl(b, 800, 600, { service: "pnoa", bg: "0a0c0f" });
  assert.match(night, /FORMAT=image\/jpeg&BGCOLOR=0x0A0C0F$/);
  assert.match(lib.wmsUrl(b, 800, 600, { service: "icgc", bg: "0A0C0F" }), /&BGCOLOR=0x0A0C0F$/);
  for (const bad of ["red", "0A0C0", "0A0C0F&X=1", "#0A0C0F"]) assert.ok(!/BGCOLOR/.test(lib.wmsUrl(b, 800, 600, { bg: bad })), `"${bad}" is not six hex digits and is left out`);
  assert.ok(!/BGCOLOR/.test(lib.wmsUrl(b, 800, 600, { png: true, bg: "0A0C0F" })), "a transparent picture has no ground colour");
});

test("the projector imports from steer.js only what steer.js exports", () => {
  const src = fs.readFileSync(path.join(PUBLIC, "screen.js"), "utf8");
  const imp = src.match(/import \{([^}]*)\} from "\.\/steer\.js";/);
  assert.ok(imp, "screen.js imports steer.js");
  const names = imp[1].split(",").map((s) => s.trim()).filter(Boolean);
  assert.ok(names.length >= 6);
  for (const n of names) assert.equal(typeof S[n], "function", `steer.js exports ${n}`);
  // steer.js is pure: it reaches for no page and no network, so these tests run the screen's own numbers.
  const own = fs.readFileSync(path.join(PUBLIC, "steer.js"), "utf8");
  assert.ok(!/\b(document|window|fetch|localStorage)\b/.test(own.replace(/\/\/.*$/gm, "")), "steer.js touches neither the page nor the network");
  assert.ok(!/^import /m.test(own), "steer.js imports nothing");
});

test("with more than a thousand areas found, every one of them still reaches the screen", async () => {
  // A register as the all-regions run leaves it: areas on a grid (made by arithmetic, not a list
  // of real places), ranked; the first one scanned, one set aside.
  const { OFILES } = await import("../src/orbit/paths.js");
  const { publicState } = await import("../src/orbit/http.js");
  const places = [];
  for (let i = 0; i < 1251; i++) {
    places.push({ id: `pl-w${1000 + i}`, kind: "estate", name: i % 3 ? `Polígono ${i}` : `Industrial area at ${(36 + (i % 70) / 10).toFixed(3)} N, ${(8 - Math.floor(i / 70) / 2).toFixed(3)} W`, region: "andalusia", regionName: "Andalusia", lat: 36 + (i % 70) / 10, lon: -8 + Math.floor(i / 70) / 2, areaHa: 20 + (i % 50), scanM: 600, score: Math.max(1, 99 - Math.floor(i / 13)), rank: i + 1, yieldKwhPerKwp: 1500 + (i % 200), scanned: i === 0, setAside: i === 700 ? "its centre is housing" : "" });
  }
  for (let i = 0; i < 33; i++) places.push({ id: `sun-${i}`, kind: "sun", name: `${i}°N ${i}°E`, lat: i, lon: i, yieldKwhPerKwp: 1000 + i });
  fs.mkdirSync(path.dirname(OFILES.db), { recursive: true });
  fs.writeFileSync(OFILES.db, JSON.stringify({ campaign: null, places, roofs: [], cards: [], approvals: [], costs: { usd: 0, byDay: {}, byRoof: {} } }));
  const s = publicState();
  assert.equal(s.places.length, 1284, "nothing is left out of the map");
  const seen = s.places.map(lib.normPlace);
  assert.ok(seen.every((p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lon)), "every place can be put on the map");
  assert.equal(seen.filter((p) => p.kind === "estate").length, 1251);
  // An area far down the ranking travels light, and still carries what the pointer shows and
  // what the window drawn on it needs.
  const raw = s.places.find((p) => p.id === "pl-w1901"), light = lib.normPlace(raw);
  assert.equal(raw.reason, undefined, "it travels light");
  assert.equal(light.rank, 902);
  assert.equal(light.regionName, "Andalusia");
  assert.equal(light.scanM, 600);
  assert.equal(light.yieldKwh, 1500 + (901 % 200));
  assert.ok(light.score > 0, "its score");
  assert.equal(raw.areaHa, 20 + (901 % 50), "its size, for the camera that goes to it");
  assert.ok(windowOf(light), "its window can be drawn");
  assert.equal(shortName(light), "Polígono 901");
  assert.equal(shortName(lib.normPlace(s.places.find((p) => p.id === "pl-w1900"))), "", "an area without a name stays without one");
  // The ones the explorer handled keep everything.
  assert.equal(s.places.find((p) => p.id === "pl-w1000").status, "scanned");
  assert.equal(lib.normPlace(s.places.find((p) => p.id === "pl-w1700")).setAside, "its centre is housing");
  // Under about a megabyte for the whole map, so the screen can ask for it every few seconds.
  assert.ok(JSON.stringify(s.places).length < 600_000, `places take ${JSON.stringify(s.places).length} bytes`);
});

// ---------- visits: where they are on the map, and which ones the picture offers ----------
// The index as the server sends it: the shipped visits (one of a place and one of a roof, prepared
// by hand at the same spot), then the ones a campaign built by code, which live in its data folder.
// Three such, at the places of three roofs of Zona Franca, stand in for a campaign's here.
const shipped = JSON.parse(fs.readFileSync(path.join(PUBLIC, "visit", "index.json"), "utf8")).sites;
const built = [["rf_0a1b2c3d", 41.33323, 2.110268], ["rf_1b2c3d4e", 41.330358, 2.119584], ["rf_2c3d4e5f", 41.329677, 2.119267]].map(([id, lat, lon]) => ({ id, placeId: "pl-w214436111", roofId: id, name: "Zona Franca de Barcelona · after the plan", lat, lon, auto: true }));
const visits = [...shipped, ...built];
const tour = shipped.find((v) => !v.roofId), handRoof = shipped.find((v) => v.roofId && !v.auto), autoRoof = built[0];
const zonaFranca = { id: "pl-w214436111", kind: "estate", name: "Zona Franca de Barcelona", lat: 41.33421, lon: 2.12691, areaHa: 562 };
const zaragoza = { id: "pl-w61970068", kind: "estate", name: "Plataforma Logística de Zaragoza", lat: 41.64016, lon: -0.99959, areaHa: 1100 };

test("the shipped index still lists the walk-through prepared by hand, and where it is", () => {
  assert.ok(tour && handRoof, "a place's visit and a roof's, both prepared by hand");
  assert.deepEqual(shipped.filter((v) => v.auto), [], "a visit built by code is a campaign's: none is shipped");
  assert.match(tour.name, /^Mercabarna/);
  assert.equal(tour.id, "", "the place's visit is the one /visit opens without a name");
  for (const v of shipped) assert.ok(Number.isFinite(v.lat) && Number.isFinite(v.lon), `${v.name} can be put on the map`);
  for (const v of shipped) assert.ok(fs.existsSync(path.join(PUBLIC, "visit", v.id, "visit.json")), `the files of ${v.name} are shipped`);
  assert.equal(visitKey(tour), "place:pl-w117694256");
  assert.equal(visitKey(handRoof), handRoof.id);
  assert.equal(new Set(visits.map(visitKey)).size, visits.length, "every visit has its own key");
});

// Found on 4 Dec 2026: both visits prepared by hand were put on the map at 41.3332, 2.1157, the
// middle of a place typed by hand in the first build, and named that place ("pl-mercabarna"), which
// no longer exists. The mark stood on another building, 400 to 500 m from each of them.
test("a visit prepared by hand is marked where its own model stands, in an area the explorer can find", () => {
  const areas = new Map(JSON.parse(fs.readFileSync(path.join(PUBLIC, "inventory", "index.json"), "utf8")).areas.map((a) => [a.id, a]));
  const inRing = (ring, la, lo) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [yi, xi] = ring[i], [yj, xj] = ring[j]; if (yi > la !== yj > la && lo < ((xj - xi) * (la - yi)) / (yj - yi) + xi) c = !c; } return c; };
  for (const v of shipped) {
    const twin = JSON.parse(fs.readFileSync(path.join(PUBLIC, "visit", v.id, "twin.json"), "utf8"));
    const off = Math.hypot((v.lat - twin.origin.lat) * 111195, (v.lon - twin.origin.lon) * 111195 * Math.cos(v.lat * Math.PI / 180));
    assert.ok(off < 2, `${v.name}: the mark is ${Math.round(off)} m from the middle of its model`);
    assert.ok(areas.has(v.placeId), `${v.name}: its place ${v.placeId} is one of the areas read`);
    const area = readArea(JSON.parse(fs.readFileSync(path.join(PUBLIC, "inventory", `${v.placeId}.json`), "utf8")));
    assert.ok(inRing(area.outline, v.lat, v.lon), `${v.name} lies inside ${area.name}`);
    if (v.roofId) {
      const b = area.buildings.find((x) => x.ref === v.roofId);
      assert.ok(b, `${v.roofId} is a building of ${area.name}`);
      assert.ok(b.polygons.some((p) => inRing(p.exterior, v.lat, v.lon)), `the mark of ${v.roofId} stands on its own roof`);
      assert.equal(verdictOf(b.code).group, "open", `${v.roofId} is a roof the register lets the AI look at`);
    }
  }
});

test("a visit belongs to the industrial area around it, and to no other", () => {
  assert.equal(visitInside(tour, zonaFranca), true, "the Mercabarna hall is 850 m from the middle of Zona Franca");
  assert.equal(visitInside(tour, zaragoza), false, "and 260 km from Zaragoza");
  assert.equal(visitInside(tour, { ...zonaFranca, lat: zonaFranca.lat + 0.03 }), false, "3.3 km away is another place");
  assert.equal(visitInside({ lat: null, lon: 2 }, zonaFranca), false);
  assert.equal(visitInside(tour, null), false);
});

test("visits that would lie on one another on the picture are one mark", () => {
  const items = [{ x: 100, y: 100, n: 1 }, { x: 104, y: 103, n: 2 }, { x: 300, y: 100, n: 3 }, { x: 109, y: 100, n: 4 }, { x: 308, y: 106, n: 5 }, { x: 313, y: 100, n: 6 }];
  const groups = groupNear(items, 12);
  assert.deepEqual(groups.map((g) => g.items.map((i) => i.n)), [[1, 2, 4], [3, 5], [6]], "10 px joins, 13 px does not");
  assert.deepEqual([groups[0].x, groups[0].y], [100, 100], "the mark stands where its first member is");
  assert.deepEqual(groupNear([], 12), []);
  assert.equal(groupNear(items, 0).length, 6);
});

test("the camera goes onto one spot, or out far enough to show a group of visits", () => {
  const one = visitsCam([tour], W, H);
  assert.equal(one.one, true);
  assert.equal(one.h, 0.02, "a place's visit is looked at from a little higher than a roof's");
  near(one.lat, tour.lat, 1e-9); near(one.lon, tour.lon, 1e-9);
  assert.equal(visitsCam([handRoof], W, H).h, 0.012);
  assert.equal(visitsCam([autoRoof], W, H).h, 0.012);
  const two = visitsCam([tour, handRoof], W, H);
  assert.equal(two.one, false, "the hall and the roof prepared by hand are 540 m apart: two spots");
  const tb = viewBox(two, W, H);
  for (const v of [tour, handRoof]) assert.ok(v.lon > tb[0] && v.lon < tb[2] && v.lat > tb[1] && v.lat < tb[3], `${v.name} is in the picture`);
  const several = visitsCam(visits, W, H);
  assert.equal(several.one, false);
  const b = viewBox(several, W, H);
  for (const v of visits) assert.ok(v.lon > b[0] && v.lon < b[2] && v.lat > b[1] && v.lat < b[3], `${v.name} is in the picture`);
  assert.ok(several.h < 0.1, "and no further out than needed");
  assert.equal(visitsCam([], W, H), null);
  assert.equal(visitsCam([{ lat: null, lon: null }], W, H), null);
});

test("on a roof with its own visit the picture offers it first, then the walk-through of its place", () => {
  const roof = { id: autoRoof.roofId, placeId: zonaFranca.id };
  const links = visitLinks({ visits, lvl: 3, roof, place: zonaFranca });
  assert.deepEqual(links.map((l) => [visitKey(l.v), l.text]), [[autoRoof.id, "Fly over this roof after the plan"], ["place:pl-w117694256", "Fly over Mercabarna and walk through it"]]);
  // The roof prepared by hand is walked on, not only flown over.
  assert.equal(visitLinks({ visits, lvl: 3, roof: { id: handRoof.roofId }, place: zonaFranca })[0].text, "Walk on this roof after the plan");
  // From the height of the place, before any roof: the place's own.
  assert.deepEqual(visitLinks({ visits, lvl: 2, roof: null, place: zonaFranca }).map((l) => l.text), ["Fly over Mercabarna and walk through it"]);
  // A roof is offered only from the height of a roof.
  assert.deepEqual(visitLinks({ visits, lvl: 2, roof, place: zonaFranca }).map((l) => visitKey(l.v)), ["place:pl-w117694256"]);
});

test("where no visit belongs, none is offered: another town, a roof without one, the country's height", () => {
  assert.deepEqual(visitLinks({ visits, lvl: 3, roof: { id: "rf_nowhere1" }, place: zaragoza }), []);
  assert.deepEqual(visitLinks({ visits, lvl: 1, roof: null, place: zonaFranca }), []);
  assert.deepEqual(visitLinks({ visits: [], lvl: 3, roof: { id: autoRoof.roofId }, place: zonaFranca }), []);
  assert.deepEqual(visitLinks(), []);
});

test("the visits the viewer went to by their mark are offered while they are in the picture, three at most", () => {
  const chosen = [visitKey(tour), visitKey(handRoof)];
  const at = { lon: tour.lon, lat: tour.lat, h: 0.02 };
  // No place is known (the all-regions run's own place is Zaragoza): the mark alone brought the viewer here.
  const links = visitLinks({ visits, lvl: 2, roof: null, place: null, chosen, cam: at, W, H });
  assert.deepEqual(links.map((l) => l.text), ["Fly over Mercabarna and walk through it", `Walk on roof ${handRoof.roofId} after the plan`]);
  // Dragged away: they are no longer what the picture shows.
  assert.deepEqual(visitLinks({ visits, lvl: 2, place: null, chosen, cam: { ...at, lon: at.lon + 0.2 }, W, H }), []);
  // Pulled back to a country's height: not offered from up there.
  assert.deepEqual(visitLinks({ visits, lvl: 1, place: null, chosen, cam: { ...at, h: 5 }, W, H }), []);
  // A roof built by code is flown over, and named by its number so two links cannot be confused.
  assert.equal(visitLinks({ visits, lvl: 2, place: null, chosen: [visitKey(autoRoof)], cam: { lon: autoRoof.lon, lat: autoRoof.lat, h: 0.012 }, W, H })[0].text, `Fly over roof ${autoRoof.roofId} after the plan`);
  // Never more than three, and never the same visit twice.
  const all = visitLinks({ visits, lvl: 3, roof: { id: autoRoof.roofId }, place: zonaFranca, chosen: visits.map(visitKey), cam: { lon: 2.115, lat: 41.332, h: 0.05 }, W, H });
  assert.equal(all.length, 3);
  assert.equal(new Set(all.map((l) => visitKey(l.v))).size, 3);
  assert.equal(all[0].text, "Fly over this roof after the plan", "the roof in view stays first");
});

test("the place named in the masthead is the one the picture is in, by its own name where it has one", () => {
  // As on the map near Barcelona's port: a small area without a name inside the large named one.
  const small = { id: "pl-w1", kind: "estate", name: "Industrial area at 41.333 N, 2.117 E", lat: 41.3335, lon: 2.117, areaHa: 12 };
  const far = { id: "pl-w2", kind: "estate", name: "Polígon Pratenc", lat: 41.31, lon: 2.09, areaHa: 150 };
  const sun = { id: "sun-1", kind: "sun", name: "41°N 2°E", lat: 41.333, lon: 2.116 };
  const at = { lon: 2.1157, lat: 41.3332, h: 0.012 };
  assert.equal(placeInView([small, zonaFranca, far, sun], at, 1.17).id, zonaFranca.id, "the named area that holds the middle of the picture");
  assert.equal(placeInView([small, far, sun], at, 1.17).id, small.id, "without it, the unnamed area the picture is in, not a named one further off");
  assert.equal(placeInView([far, sun], { ...at, h: 0.06 }, 1.17).id, far.id, "the nearest one when the picture is in none");
  assert.equal(placeInView([far, sun], at, 1.17), null, "none when no area's middle is within the picture's reach");
  assert.equal(placeInView([sun], at, 1.17), null, "a sample of the sun grid is not a place to be in");
});

// Found on 3 Dec 2026 by looking at the sample run second by second: while the explorer looked at
// the industrial areas one by one, the camera stood 370 km south of each of them and the picture
// showed the open sea for ten seconds. The shift that keeps a place above the caption was a share
// of its latitude; it is now a share of the picture's own height.
test("while the explorer looks at a place, that place is in the picture, a little above its middle", () => {
  const sample = JSON.parse(fs.readFileSync(path.join(PUBLIC, "demo-state.json"), "utf8")).state.places;
  const estates = sample.filter((p) => p.kind === "estate"), suns = sample.filter((p) => p.kind === "sun");
  assert.ok(estates.length > 100 && suns.length > 20, "the sample run's own places");
  // Every industrial area of the real region, each looked at in turn.
  for (const p of estates) {
    const c = storyCam(sample, p), at = pixelAt(c, p.lon, p.lat, W, H);
    near(at.x, W / 2, 1, `${p.name}: across`);
    assert.ok(at.y > H * 0.3 && at.y < H * 0.5, `${p.name} stands at ${Math.round(at.y)} of ${H} pixels down`);
    assert.ok(c.h > 3.2 && c.h < 40, `${p.name}: seen from a country's height, not a town's and not the globe's (${c.h})`);
  }
  // The same over a whole country with islands far away (fifteen regions: Galicia to the Canaries).
  const spain = [{ kind: "estate", lat: 43.5, lon: -8.2 }, { kind: "estate", lat: 28.1, lon: -15.4 }, { kind: "estate", lat: 41.3, lon: 2.1 }, { kind: "estate", lat: 37.4, lon: -5.9 }];
  for (const p of spain) {
    const c = storyCam(spain, p), at = pixelAt(c, p.lon, p.lat, W, H);
    assert.ok(at.y > H * 0.3 && at.y < H * 0.5 && Math.abs(c.lat - p.lat) <= c.h * 0.08 + 1e-9, `lat ${p.lat}: ${Math.round(at.y)}`);
  }
  // South of the equator the camera also leans toward the equator, by no more than the same share.
  const south = [{ kind: "estate", lat: -33.9, lon: 18.4 }, { kind: "estate", lat: -26.2, lon: 28 }];
  const cs = storyCam(south, south[0]);
  assert.ok(cs.lat > south[0].lat && cs.lat - south[0].lat <= cs.h * 0.08 + 1e-9);
  // A sample of the sun grid is looked at from the height of the globe, the camera nearer the equator.
  const sun = suns.find((p) => p.lat >= 30), cg = storyCam(sample, sun);
  assert.ok(cg.h > 80 && cg.lon === sun.lon);
  near(cg.lat, sun.lat * 0.75, 1e-9);
});

test("the line that says the areas were found and ranked shows all of them; a line about the planet shows the planet", () => {
  const sample = JSON.parse(fs.readFileSync(path.join(PUBLIC, "demo-state.json"), "utf8")).state.places;
  const estates = sample.filter((p) => p.kind === "estate");
  const all = storyCam(sample, null, { region: true });
  assert.ok(all.h > 3.2 && all.h < 40, `a country's height (${all.h})`);
  for (const p of estates) {
    const at = pixelAt(all, p.lon, p.lat, W, H);
    // Inside the picture and clear of the masthead (top) and of the caption (bottom).
    assert.ok(at.x > 60 && at.x < W - 60 && at.y > 190 && at.y < H - 190, `${p.name} at ${Math.round(at.x)}, ${Math.round(at.y)}`);
  }
  const planet = storyCam(sample, null);
  assert.ok(planet.h >= 40, "without `region` the line is about the planet");
  // Before any industrial area is known, there is no region to show: the planet again.
  assert.ok(storyCam(sample.filter((p) => p.kind === "sun"), null, { region: true }).h >= 40);
  assert.deepEqual(storyCam([], null, { fallbackLon: 12 }), { lon: 12, lat: 20, h: H_MAX });
});
