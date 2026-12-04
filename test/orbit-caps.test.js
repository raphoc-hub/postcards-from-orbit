import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-caps-"));
process.env.DATA_DIR = dir;
process.env.MOCK_LLM = "1";
process.env.ORBIT_MAX_CARDS = "1";
process.env.BUDGET_USD = "1.05"; // with the USD 1 reserve, Orbit may spend 5 cents
process.env.RESERVE_USD = "1";
for (const k of ["ORBIT_OFFLINE", "ORBIT_FIXTURES"]) delete process.env[k];
process.env.ORBIT_FIXTURES = decodeURIComponent(new URL("../eval/orbit/fixtures", import.meta.url).pathname); // the tests' invented buildings, never the recorded real ones
const { connectOrbit } = await import("../src/mcp/client.js");
const { step } = await import("../src/orbit/runner.js");
const { OFILES } = await import("../src/orbit/paths.js");
const { orbitSpend, checkBudget } = await import("../src/orbit/agents.js");
const { BudgetExceeded } = await import("../src/llm.js");
const { readJSON } = await import("../src/store.js");
const reg = await connectOrbit();
after(async () => {
  await reg.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test("cards per campaign are capped, and the budget stop counts Orbit's own spend", async () => {
  let stopped = null;
  for (let i = 0; i < 8 && !stopped; i++) {
    try {
      await step(reg);
    } catch (e) {
      stopped = e;
    }
  }
  const d = readJSON(OFILES.db, {});
  assert.ok(d.cards.length <= 1, "never more cards than the cap");
  assert.ok(stopped instanceof BudgetExceeded, "the campaign stops when the budget is reached");
  assert.ok(orbitSpend().orbit > 0.05 && orbitSpend().total >= orbitSpend().orbit);
  assert.throws(() => checkBudget(), BudgetExceeded);
  await assert.rejects(step(reg), BudgetExceeded);
});
