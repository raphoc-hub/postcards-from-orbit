import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rival-test-"));
process.env.DATA_DIR = dir;
process.env.MOCK_LLM = "1";
process.env.ADMIN_TOKEN = "t";
const { connectRival } = await import("../src/mcp/client.js");
const { step } = await import("../src/rival/runner.js");
const { FILES, appendJSONL, readJSON } = await import("../src/store.js");
const { createServer } = await import("../src/rival/http.js");
const reg = await connectRival();
const srv = createServer().listen(0);
const base = `http://127.0.0.1:${srv.address().port}`;
after(async () => {
  srv.close();
  await reg.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
const post = (p, body, h = {}) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json", ...h }, body: JSON.stringify(body) });

test("full campaign: nothing is public before the team approves the launch", async () => {
  await step(reg); // create
  await step(reg); // scout
  assert.equal((await post("/api/admin/pick", { index: 0 })).status, 401);
  assert.equal((await post("/api/admin/pick", { index: 0 }, { "x-admin-token": "t" })).status, 200);
  for (let i = 0; i < 3; i++) await step(reg); // recon, strategy, build
  const c = readJSON(FILES.rival, {}).campaign;
  assert.equal(c.stage, "awaiting_launch");
  assert.equal((await fetch(`${base}/r/${c.build.slug}/`)).status, 404);
  assert.equal((await fetch(`${base}/r/${c.build.slug}/?preview=1`)).status, 200);
  const apr = readJSON(FILES.rival, {}).approvals.find((a) => a.action === "launch");
  appendJSONL(FILES.decisions, { approvalId: apr.id, decision: "approved", ts: new Date().toISOString() });
  await step(reg);
  assert.equal(readJSON(FILES.rival, {}).campaign.stage, "live");
  const page = await (await fetch(`${base}/r/${c.build.slug}/`)).text();
  assert.ok(page.includes("Experimental product built autonomously by an AI agent"));
});

test("sign-ups need consent; votes are blind and one per person", async () => {
  const slug = readJSON(FILES.rival, {}).campaign.build.slug;
  assert.equal((await post(`/api/r/${slug}/signup`, { email: "x@example.org", consent: false })).status, 400);
  assert.equal((await post(`/api/r/${slug}/signup`, { email: "x@example.org", consent: true })).status, 200);
  const cards = await (await fetch(`${base}/api/vote/cards`)).json();
  assert.equal(cards.revealed, false);
  assert.ok(!JSON.stringify(cards).includes("/r/"), "no try-it link before the reveal");
  assert.equal((await post("/api/vote", { choice: "A" })).status, 200);
  assert.equal((await post("/api/vote", { choice: "B" })).status, 409);
  const s = await (await fetch(`${base}/api/state`)).json();
  assert.equal(s.metrics.signups, 1);
  assert.equal(s.votes.total, 1);
});
