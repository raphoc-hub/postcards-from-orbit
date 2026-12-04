// What the inspector is told about where the building is. A large building is often
// several parts in the cadastre. The inspector must hear about every part, largest
// first: with only the first one, panels on another part go unseen while the estimate
// still counts the whole footprint. No network, no model.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-outline-"));
process.env.DATA_DIR = dir;
process.env.MOCK_LLM = "1";
process.env.ORBIT_FIXTURES = decodeURIComponent(new URL("../eval/orbit/fixtures", import.meta.url).pathname); // the tests' invented buildings, never the recorded real ones
const { outlineText } = await import("../src/orbit/agents.js");
const { partsBySize, ringAreaM2 } = await import("../src/orbit/geo.js");
const { roofSvg } = await import("../src/orbit/card.js");
after(() => fs.rmSync(dir, { recursive: true, force: true }));

// A window of about 250 m x 190 m, as the inspector's picture is.
const bbox = { minLat: 41.64, maxLat: 41.6417, minLon: -1.001, maxLon: -0.998 };
const tile = { width: 1024, height: 768, bbox };
const rect = (lat, lon, dLat, dLon) => [[lat, lon], [lat, lon + dLon], [lat + dLat, lon + dLon], [lat + dLat, lon], [lat, lon]];
const small = { exterior: rect(41.6402, -1.0008, 0.0001, 0.0002), interiors: [] }; // an office wing, listed first by the register
const big = { exterior: rect(41.6405, -1.0005, 0.0008, 0.0016), interiors: [] }; // the hall
const mid = { exterior: rect(41.6403, -0.9987, 0.0004, 0.0005), interiors: [] };

test("parts come largest first, whatever the register's order, and the input is left alone", () => {
  const polygons = [small, big, mid];
  const sorted = partsBySize(polygons);
  assert.deepEqual(sorted, [big, mid, small]);
  assert.deepEqual(polygons, [small, big, mid]);
  assert.ok(ringAreaM2(big.exterior) > ringAreaM2(mid.exterior) && ringAreaM2(mid.exterior) > ringAreaM2(small.exterior));
  assert.deepEqual(partsBySize(undefined), []);
});

test("one part: the sentence the inspector always got", () => {
  const t = outlineText({ tile, polygons: [big] });
  assert.match(t, /^its outline in pixel coordinates \(x,y\) is: (\d+,\d+ ?)+$/);
  assert.ok(!t.includes("\n"));
});

test("several parts: every part is given, the hall before the office wing", () => {
  const t = outlineText({ tile, polygons: [small, big, mid] });
  assert.match(t, /^it is one register entry in 3 parts: judge them together as one roof\. The outline of each part/);
  const lines = t.split("\n").slice(1);
  assert.equal(lines.length, 3);
  const firstX = (line) => Number(line.replace(/^\d+: /, "").split(" ")[0].split(",")[0]);
  // The hall starts further right than the office wing, which the register listed first.
  assert.ok(/^1: /.test(lines[0]) && /^3: /.test(lines[2]));
  assert.ok(firstX(lines[0]) > firstX(lines[2]), "largest part first");
  // Every coordinate is inside the picture.
  for (const pair of lines.join(" ").match(/\d+,\d+/g)) {
    const [x, y] = pair.split(",").map(Number);
    assert.ok(x >= 0 && x <= 1024 && y >= 0 && y <= 768, pair);
  }
});

test("a building in very many parts: the eight largest, and the sentence says so", () => {
  const many = Array.from({ length: 11 }, (_, i) => ({ exterior: rect(41.6401 + i * 0.0001, -1.0009, 0.00005, 0.0001 + i * 0.0001), interiors: [] }));
  const t = outlineText({ tile, polygons: many });
  assert.match(t, /in 11 parts/);
  assert.match(t, /the 8 largest parts/);
  assert.equal(t.split("\n").length, 9);
});

test("the card's blocks of panels: the same whichever part the register lists first, each part's rows along its own walls", () => {
  // The hall is rotated: its walls are not level, while the small wing listed first is square to the picture.
  const a = [41.6405, -1.0005];
  const hall = { exterior: [a, [41.6409, -0.9990], [41.6414, -0.9992], [41.6410, -1.0007], a], interiors: [] };
  const roof = { id: "rf_outline01", ref: "0000000XX0000X", tile: { ...tile, file: "x.jpg" }, polygons: [small, hall], areaM2: 9000, estimate: { inputs: { usable_fraction: 0.6 } } };
  // Every block of the picture: where its middle is, and the direction of its long side, in degrees.
  const turn = (x) => ((Math.round(x) % 180) + 180) % 180;
  const blocksOf = (svg) => {
    const d = (svg.match(/<path class="panels" d="([^"]+)"/) || [])[1];
    assert.ok(d, "the card draws blocks of panels");
    return d.split("Z").filter(Boolean).map((b) => {
      const q = b.slice(1).split("L").map((s) => s.split(",").map(Number));
      return { x: Math.round((q[0][0] + q[2][0]) / 2), y: Math.round((q[0][1] + q[2][1]) / 2), dir: turn((Math.atan2(q[1][1] - q[0][1], q[1][0] - q[0][0]) * 180) / Math.PI) };
    });
  };
  const key = (b) => `${b.x},${b.y},${b.dir}`;
  const smallFirst = blocksOf(roofSvg(roof, "tile.jpg")), hallFirst = blocksOf(roofSvg({ ...roof, polygons: [hall, small] }, "tile.jpg"));
  assert.deepEqual(smallFirst.map(key).sort(), hallFirst.map(key).sort(), "the same blocks whichever part the register lists first");
  assert.ok(smallFirst.length > 20);
  // The hall's long wall, in the picture: its blocks run along it, not level with the picture.
  const px = ([lat, lon]) => [((lon - bbox.minLon) / (bbox.maxLon - bbox.minLon)) * tile.width, ((bbox.maxLat - lat) / (bbox.maxLat - bbox.minLat)) * tile.height];
  const [w0, w1] = [px(hall.exterior[0]), px(hall.exterior[1])];
  const wall = turn((Math.atan2(w1[1] - w0[1], w1[0] - w0[0]) * 180) / Math.PI);
  const onHall = smallFirst.filter((b) => Math.abs(b.dir - wall) <= 2 || Math.abs(b.dir - wall) >= 178);
  assert.ok(wall > 5 && wall < 175, "the hall is not level with the picture");
  assert.ok(onHall.length >= smallFirst.length - 4, `${onHall.length} of ${smallFirst.length} blocks run along the hall's long wall (${wall} degrees)`);
  // The office wing stands square to the picture: its own blocks are level with it, not turned like the hall's.
  const wingBox = small.exterior.map(px), xs = wingBox.map((p) => p[0]), ys = wingBox.map((p) => p[1]);
  const onWing = smallFirst.filter((b) => b.x > Math.min(...xs) && b.x < Math.max(...xs) && b.y > Math.min(...ys) && b.y < Math.max(...ys));
  assert.ok(onWing.length >= 1, "the wing carries blocks too");
  for (const b of onWing) assert.ok(b.dir <= 1 || b.dir >= 179 || Math.abs(b.dir - 90) <= 1, `a block on the wing is turned ${b.dir} degrees`);
  assert.doesNotMatch(roofSvg(roof, "tile.jpg"), /<pattern|<clipPath/);
});
