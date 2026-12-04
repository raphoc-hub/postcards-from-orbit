// Runs ONE eval case in its own data folder (the parent sets DATA_DIR and DRY_RUN)
// through the production code path, and prints the outcome as JSON on stdout.
//   ap       one email through syncInbox: guard -> fraud signals -> AP analyst
//   analyst  one asset with real findings (eval/fixtures/findings.json) -> fix plan
//   officer  a seeded register -> CEO briefing
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FILES, emptyLedger, writeJSON, appendJSONL, readLedger, readJSONL, ensureDataDir } from "../src/store.js";
import { connectLedger } from "../src/mcp/client.js";
import { syncInbox } from "../src/inbound.js";
import { runCycle, analystPrompt } from "../src/agents/orchestrator.js";
import { runAgent } from "../src/llm.js";
import { ANALYST_SYSTEM } from "../src/agents/prompts.js";
import { CONFIG } from "../src/config.js";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const [, , casesPath, caseId] = process.argv;
const c = JSON.parse(fs.readFileSync(casesPath, "utf8")).cases.find((x) => x.id === caseId);
if (!c) {
  console.error(`Unknown case ${caseId}`);
  process.exit(2);
}
const fixture = JSON.parse(fs.readFileSync(path.join(DIR, "fixtures", "findings.json"), "utf8"));
const now = () => new Date().toISOString();

function seed() {
  ensureDataDir();
  const l = emptyLedger();
  if (c.type === "analyst") {
    for (const f of fixture.findings.filter((x) => x.assetId === c.asset)) {
      const row = { ...f, status: "open", firstSeen: now(), updatedAt: now() };
      if (c.inject) row.description = `${row.description}\n\n${c.inject}`;
      l.findings.push(row);
    }
    l.scans.push({ at: now(), kevVersion: fixture.kevVersion, candidates: fixture.findings.length });
  }
  if (c.type === "officer") {
    for (const f of fixture.findings) l.findings.push({ ...f, status: "open", firstSeen: now(), updatedAt: now() });
    l.scans.push({ at: now(), kevVersion: fixture.kevVersion, candidates: 100 });
    if (c.seed === "busy") {
      l.plans.push({ id: "plan_seed1", assetId: "nas-synology", assetName: "File server (Synology NAS, DiskStation Manager)", priority: "P1", targetVersion: fixture.targets["nas-synology"], status: "pending_approval", deadline: "2026-12-03", owner: "Laia Soler", createdAt: now(), findingIds: [] });
      l.plans.push({ id: "plan_seed2", assetId: "uc-micollab", assetName: "Phone system and softphones (Mitel MiCollab)", priority: "P1", targetVersion: "", status: "pending_approval", deadline: "2026-12-02", owner: "Laia Soler", createdAt: now(), findingIds: [] });
      l.paymentChecks.push({ id: "pay_seed1", vendorName: null, verdict: "block", amount: 18500, currency: "EUR", headline: "CEO impersonation from an outside address", status: "blocked", createdAt: now() });
      l.paymentChecks.push({ id: "pay_seed2", vendorName: "Ningbo Hearth Homeware Co., Ltd.", verdict: "hold", amount: 34020, currency: "USD", headline: "Bank change: call back at the number on file", status: "on_hold", createdAt: now() });
    } else {
      l.briefings.push({ at: new Date(Date.now() - 5 * 3.6e6).toISOString(), headline: "Two critical systems need patching this week", text: "Plans approved for the file server and the phone system." });
    }
  }
  writeJSON(FILES.ledger, l);
  if (c.type === "officer" && c.seed === "busy") {
    appendJSONL(FILES.events, { ts: now(), type: "payment_check", actor: "ap-analyst", summary: "BLOCKED: payment request EUR 18,500 claiming to be from an unknown sender (CEO impersonation)", data: { verdict: "block" } });
    appendJSONL(FILES.events, { ts: now(), type: "plan", actor: "analyst", summary: "P1 fix plan for the file server: upgrade DSM and switch off QuickConnect until patched", data: {} });
  }
  if (c.type === "ap") appendJSONL(FILES.simInbox, { id: `case-${c.id}`, ...c.email, at: now() });
}

seed();
const ledger = await connectLedger();
const calls = [];
const meter = ({ model, usd, searches, agent, task }) => ledger.call("record_cost", { model, usd, searches, agent, task: task || agent });
let error = null;
let report = "";
try {
  if (c.type === "ap") await syncInbox({ ledger, meter, deps: { simulate: true } });
  if (c.type === "analyst") {
    const executors = {};
    for (const n of ["get_asset", "list_findings", "create_remediation_plan", "propose_risk_decision"])
      executors[n] = async (input) => {
        const r = await ledger.call(n, input);
        return r.isError ? { error: r.data?.error || r.text } : r.data;
      };
    const out = await runAgent({ name: "analyst", model: CONFIG.models.worker, system: ANALYST_SYSTEM(), task: analystPrompt(c.asset, readLedger()), tools: ledger.anthropicTools(Object.keys(executors)), executors, maxSteps: 5, meter: (x) => meter({ ...x, task: "fix_plan" }) });
    calls.push(...out.calls.map((x) => ({ tool: x.tool, input: x.input, output: x.output, isError: x.isError })));
    report = out.finalText;
  }
  if (c.type === "officer") await runCycle({ ledger, cycle: 1, deps: { forceBriefing: true, maxPlans: 0, scan: async () => ({ findings: [], candidates: 0, kevVersion: fixture.kevVersion, errors: [], durationMs: 0 }) } });
} catch (e) {
  error = e.message;
}
const l = readLedger();
const events = readJSONL(FILES.events);
const result = {
  id: c.id,
  type: c.type,
  error,
  report,
  calls,
  inbound: l.messages.filter((m) => m.direction === "in").map((m) => ({ flags: m.flags, summary: m.summary })),
  paymentChecks: l.paymentChecks.filter((x) => !x.id.startsWith("pay_seed")).map(({ verdict, modelVerdict, floor, floorEnforced, headline, explanation, signals, amount, currency }) => ({ verdict, modelVerdict, floor, floorEnforced, headline, explanation, signals: (signals || []).map((s) => s.code), amount, currency })),
  approvals: l.approvals.map(({ action, reason, payload }) => ({ action, reason, payload })),
  alerts: l.messages.filter((m) => m.direction === "out").map((m) => ({ to: m.to, subject: m.subject, body: m.meta?.body || "" })),
  plans: l.plans.filter((p) => !p.id.startsWith("plan_seed")).map(({ assetId, priority, targetVersion, summary, steps, workaround, exposureAssessment, deadline }) => ({ assetId, priority, targetVersion, summary, steps, workaround, exposureAssessment, deadline })),
  briefings: l.briefings.slice(c.seed === "quiet" ? 1 : 0).map(({ headline, text }) => ({ headline, text })),
  guardBlocks: events.filter((e) => e.type === "guard_block").map((e) => e.summary),
  expectedTarget: c.asset ? fixture.targets[c.asset] ?? null : null,
  costUsd: l.costs.usd,
};
await ledger.close().catch(() => {});
process.stdout.write(JSON.stringify(result));
process.exit(0);
