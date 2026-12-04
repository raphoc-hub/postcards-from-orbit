// The evaluation's fixed window. Roofs with a hand label must be reached on live data,
// where the areas the explorer finds move with OpenStreetMap, so the evaluation scans a
// window by its centre (scan_window). This file checks that the tool stays out of every
// model's reach, refuses outside an evaluation, that nothing scanned through it can be
// exported, and that every real-roof case in eval/orbit/cases.json names its window and
// agrees with its hand label. No network.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
const dirPlain = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-evalwin-a-"));
const dirEval = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-evalwin-b-"));
process.env.MOCK_LLM = "1";
for (const k of ["ORBIT_OFFLINE", "ORBIT_FIXTURES", "ORBIT_REGIONS", "ORBIT_EVAL"]) delete process.env[k];
process.env.ORBIT_FIXTURES = decodeURIComponent(new URL("../eval/orbit/fixtures", import.meta.url).pathname); // the tests' invented buildings, never the recorded real ones
process.env.DATA_DIR = dirPlain;
const { connectOrbit, ORBIT_VISIBLE } = await import("../src/mcp/client.js");
const { exportable } = await import("../src/orbit/guards.js");
const { REGIONS } = await import("../src/orbit/places.js");
// Two registers: an ordinary one, and one started the way eval/orbit/run.js starts it.
const plain = await connectOrbit();
process.env.DATA_DIR = dirEval;
process.env.ORBIT_EVAL = "1";
const evalReg = await connectOrbit();
delete process.env.ORBIT_EVAL;
process.env.DATA_DIR = dirPlain;
after(async () => {
  await plain.close();
  await evalReg.close();
  fs.rmSync(dirPlain, { recursive: true, force: true });
  fs.rmSync(dirEval, { recursive: true, force: true });
});
const dbOf = (dir) => JSON.parse(fs.readFileSync(path.join(dir, "orbit", "orbit.json"), "utf8"));
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const suite = JSON.parse(fs.readFileSync(path.join(ROOT, "eval/orbit/cases.json"), "utf8"));
const WINDOW = { lat: 41.3332, lon: 2.1157, region: "catalonia", why: "Test." };

test("no model can see the window tool", () => {
  assert.ok(plain.toolNames.includes("scan_window"), "the register has the tool");
  assert.ok(!ORBIT_VISIBLE.has("scan_window"));
  assert.ok(plain.anthropicTools(plain.toolNames).every((t) => t.name !== "scan_window"));
});

test("outside an evaluation the window tool refuses and writes nothing", async () => {
  await plain.call("create_campaign", {});
  const r = await plain.call("scan_window", WINDOW);
  assert.equal(r.isError, true);
  assert.match(r.data.error, /evaluation only/);
  const db = dbOf(dirPlain);
  assert.equal(db.places.length, 0);
  assert.equal(db.roofs.length, 0);
});

test("in an evaluation: a bad region or bad coordinates are refused, one window is scanned, a second is refused", async () => {
  await evalReg.call("create_campaign", {});
  const badRegion = await evalReg.call("scan_window", { ...WINDOW, region: "atlantis" });
  assert.equal(badRegion.isError, true);
  assert.match(badRegion.data.error, /Unknown region/);
  const badPoint = await evalReg.call("scan_window", { ...WINDOW, lat: 141 });
  assert.equal(badPoint.isError, true);
  assert.equal(dbOf(dirEval).places.length, 0);

  const r = await evalReg.call("scan_window", WINDOW);
  assert.equal(r.isError, false, r.text);
  assert.ok(r.data.candidates.length > 0, "the window holds candidate roofs");
  const db = dbOf(dirEval);
  const windows = db.places.filter((p) => p.evalWindow);
  assert.equal(windows.length, 1);
  const p = windows[0];
  assert.equal(p.region, "catalonia");
  assert.equal(p.scanned, true);
  assert.ok(p.yieldKwhPerKwp > 0, "its own sun value, so an estimate can be made");
  assert.match(p.name, /^Evaluation window at 41\.333 N, 2\.116 E$/);
  assert.equal(db.campaign.evalWindow, true);
  assert.equal(db.campaign.stage, "inspect");
  assert.ok(db.roofs.every((x) => x.placeId === p.id));

  const again = await evalReg.call("scan_window", { ...WINDOW, lat: 41.4 });
  assert.equal(again.isError, true);
  assert.match(again.data.error, /One evaluation window/);
});

test("a card for a roof reached through an evaluation window is never exported", () => {
  const roof = { id: "rf_x", placeId: "pl-eval-window", address: "CL EXAMPLE 1, 08000 BARCELONA" };
  const db = { campaign: { mock: false, fixtures: false }, places: [{ id: "pl-eval-window", evalWindow: true }], roofs: [roof], cards: [{ id: "cd_x", roofId: "rf_x", status: "approved" }], approvals: [{ action: "print_batch", status: "approved", cardIds: ["cd_x"] }] };
  const { cards, held } = exportable(db);
  assert.equal(cards.length, 0);
  assert.equal(held.length, 1);
  assert.match(held[0].reason, /evaluation window/);
});

test("every case on real roofs names its window, and agrees with the hand labels", () => {
  const labels = new Map(suite.todo_hand_labels.labelled.map((t) => [t.ref, t]));
  const real = suite.cases.filter((c) => c.realOnly);
  assert.ok(real.length >= 6);
  for (const c of [...real, suite.cases.find((x) => x.id === "inspect-real-solar-roof")]) {
    assert.ok(c.window, `${c.id}: a window`);
    assert.ok(Number.isFinite(c.window.lat) && Number.isFinite(c.window.lon), `${c.id}: coordinates`);
    assert.ok(REGIONS.some((r) => r.id === c.window.region), `${c.id}: a region the instruments can read`);
    assert.ok(c.refs?.length, `${c.id}: its roofs`);
    for (const ref of c.refs) {
      const label = labels.get(ref);
      assert.ok(label, `${c.id}: ${ref} has a hand label`);
      // A roof code must refuse before any photo (several buildings, open ground) is checked by that refusal.
      if (["several_buildings", "open_ground"].includes(c.expect.skip?.[ref])) { assert.ok(c.expect.noCardFor?.includes(ref), `${c.id}: ${ref} gets no card`); continue; }
      const want = c.expect.labels?.[ref];
      assert.ok(want, `${c.id}: ${ref} is checked`);
      if (label.existing_panels === "none") assert.equal(want.existing_panels, "none", `${c.id}: ${ref}`);
      else assert.equal(want.panels_not, "none", `${c.id}: ${ref}`);
    }
  }
  // Both photo services are covered: Catalan photos and the national ones.
  const regions = new Set(real.map((c) => c.window.region));
  assert.ok(regions.has("catalonia"));
  assert.ok([...regions].some((id) => REGIONS.find((r) => r.id === id).photoService === "pnoa"), "at least one case on national photos");
  // No case goes live through a place id: live ids come from OpenStreetMap and move.
  assert.ok(suite.cases.filter((c) => c.realOnly).every((c) => !c.place || c.window));
});
