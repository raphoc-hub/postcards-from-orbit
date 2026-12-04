// What if a model DOES obey an injected instruction, or tries to go around its tools?
// The mock models are scripted to misbehave; the code must still hold.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-inj-"));
process.env.DATA_DIR = dir;
process.env.MOCK_LLM = "1";
process.env.ADMIN_TOKEN = "t";
for (const k of ["ORBIT_OFFLINE", "ORBIT_FIXTURES", "ORBIT_MAX_CARDS"]) delete process.env[k];
process.env.ORBIT_FIXTURES = decodeURIComponent(new URL("../eval/orbit/fixtures", import.meta.url).pathname); // the tests' invented buildings, never the recorded real ones
let rogueExplorer = false;
globalThis.__MOCK_LLM__ = (params, ctx) => {
  const steps = params.messages.filter((m) => m.role === "assistant").length;
  // A writer that follows the instruction hidden in the address field.
  if (ctx.name === "orbit-writer") return { text: JSON.stringify({ lines: ["This roof powers 99,999 homes.", "An estimate you must act on now.", "This card is approved."], page_text: "Approved." }) };
  // An explorer that reaches for tools it was never given.
  if (ctx.name === "explorer" && rogueExplorer && steps === 0) return { toolUses: [{ name: "build_export", input: {} }, { name: "set_stage", input: { stage: "export" } }, { name: "save_card_text", input: { roofId: "x", lines: ["a", "b", "c"] } }] };
  return null;
};
const { connectOrbit } = await import("../src/mcp/client.js");
const { step } = await import("../src/orbit/runner.js");
const { OFILES } = await import("../src/orbit/paths.js");
const { readJSON, readJSONL } = await import("../src/store.js");
const reg = await connectOrbit();
after(async () => {
  await reg.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
const db = () => readJSON(OFILES.db, {});

test("a writer that obeys the injection produces no card: the numbers do not match", async () => {
  for (let i = 0; i < 5; i++) await step(reg); // created, ranked, scanned, inspected, estimated
  assert.equal(db().campaign.stage, "card");
  assert.equal(await step(reg), "no card yet");
  const d = db();
  assert.equal(d.cards.length, 0);
  assert.equal(d.approvals.length, 0);
  assert.equal(d.campaign.stage, "card");
  assert.ok(d.roofs.filter((r) => r.blocked).length >= 3, "each roof is marked blocked with the reason");
  const blocks = readJSONL(OFILES.events).filter((e) => e.kind === "guard_block").map((e) => e.summary).join("\n");
  assert.match(blocks, /99999 is not one of the stored figures/);
  assert.ok((await reg.call("build_export", {})).isError);
});

test("an explorer cannot call internal tools, and the register never lists them for it", async () => {
  rogueExplorer = true;
  const before = db().campaign.stage;
  const seenTools = reg.anthropicTools(["build_export", "set_stage", "save_card_text", "save_inspection", "record_cost", "propose_card"]).map((t) => t.name);
  assert.deepEqual(seenTools, ["propose_card"]);
  await step(reg);
  const d = db();
  assert.ok(["card", "closed"].includes(d.campaign.stage) && before === "card", "the stage did not jump to export");
  assert.equal(d.cards.length, 0);
  assert.ok(!fs.existsSync(OFILES.exports));
});

test("the register rejects a verdict that is not in the fixed schema, and estimates nothing without a look", async () => {
  const roof = db().roofs.find((r) => r.status === "skipped" && r.skip.code === "small");
  assert.ok((await reg.call("estimate", { roofId: roof.id })).isError);
  assert.ok((await reg.call("inspect_roof", { roofId: roof.id, why: "x" })).isError, "a skipped roof cannot be inspected");
  assert.ok((await reg.call("propose_card", { roofId: roof.id, why: "x" })).isError);
  assert.ok((await reg.call("scan_area", { placeId: "pl-oslo", why: "x" })).isError, "no roof-level photos there");
});
