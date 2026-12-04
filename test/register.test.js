import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vigia-test-"));
process.env.DATA_DIR = dir;
process.env.MOCK_LLM = "1";
process.env.ADMIN_TOKEN = "test-token";
const { connectLedger, MODEL_VISIBLE } = await import("../src/mcp/client.js");
const { FILES, appendJSONL, readLedger } = await import("../src/store.js");
const { createServer } = await import("../src/server.js");
const ledger = await connectLedger();
after(async () => {
  await ledger.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

test("the model can't see internal tools", () => {
  for (const t of ["upsert_findings", "save_payment_check", "record_cost", "sync_decisions", "log_event", "create_approval"]) assert.ok(!MODEL_VISIBLE.has(t), t);
  assert.ok(ledger.anthropicTools(["upsert_findings", "security_state"]).every((t) => t.name === "security_state"));
});

test("plan -> approval -> human decision -> applied", async () => {
  const f = { id: "CVE-2026-1@nas-synology", cve: "CVE-2026-1", assetId: "nas-synology", source: "kev", exploited: true, verdict: "affected", fixedIn: "7.2.2-72806-1", kev: { dateAdded: "2026-11-18", ransomware: "Known" }, score: 200, priority: "P1", title: "t", description: "d" };
  const up = await ledger.call("upsert_findings", { findings: [f], scan: { kevVersion: "t" } });
  assert.equal(up.data.added, 1);
  const bad = await ledger.call("create_remediation_plan", { assetId: "nas-synology", findingIds: ["nope"], priority: "P1", summary: "s", steps: ["a"], exposureAssessment: "e", deadline: "2026-12-03" });
  assert.ok(bad.isError);
  const plan = await ledger.call("create_remediation_plan", { assetId: "nas-synology", findingIds: [f.id], priority: "P1", targetVersion: "7.2.2-72806-1", summary: "s", steps: ["a"], exposureAssessment: "e", deadline: "2026-12-03" });
  assert.equal(plan.data.status, "pending_approval");
  appendJSONL(FILES.decisions, { approvalId: plan.data.approvalId, decision: "approved", ts: new Date().toISOString() });
  await ledger.call("sync_decisions", {});
  assert.equal(readLedger().findings[0].status, "fix_approved");
  appendJSONL(FILES.decisions, { key: `fixed:${plan.data.planId}`, decision: "fixed", planId: plan.data.planId, ts: new Date().toISOString() });
  await ledger.call("sync_decisions", {});
  assert.equal(readLedger().findings[0].status, "fixed");
});

test("call-back rejected means fraud confirmed", async () => {
  const chk = await ledger.call("save_payment_check", { check: { verdict: "hold", floor: "hold", vendorName: "Ningbo Hearth Homeware Co., Ltd.", amount: 34020, currency: "USD" } });
  const apr = await ledger.call("create_approval", { action: "callback_verification", payload: { checkId: chk.data.checkId, vendorName: "Ningbo" }, reason: "bank change" });
  appendJSONL(FILES.decisions, { approvalId: apr.data.approvalId, decision: "rejected", ts: new Date().toISOString() });
  await ledger.call("sync_decisions", {});
  assert.equal(readLedger().paymentChecks.find((c) => c.id === chk.data.checkId).status, "fraud_confirmed");
});

test("dashboard: admin needs the token; public views leak no addresses", async () => {
  await ledger.call("log_message", { direction: "in", channel: "email", from: "x", summary: "from lily.chen@ningbohearth.example about money" });
  await ledger.call("log_event", { type: "note", actor: "t", summary: "contact secret.person@example.org now" });
  const srv = createServer().listen(0);
  const port = srv.address().port;
  const get = (p, h = {}) => fetch(`http://127.0.0.1:${port}${p}`, { headers: h });
  assert.equal((await get("/api/admin/state")).status, 401);
  assert.equal((await get("/api/admin/state", { "x-admin-token": "test-token" })).status, 200);
  const pub = JSON.stringify(await (await get("/api/events?limit=500")).json()) + JSON.stringify(await (await get("/api/state")).json());
  assert.ok(!/secret\.person@example\.org|lily\.chen@/.test(pub));
  assert.equal((await fetch(`http://127.0.0.1:${port}/api/class/attack`, { method: "POST", body: JSON.stringify({ fromEmail: "not-an-email", text: "pay me please now" }) })).status, 400);
  srv.close();
});
