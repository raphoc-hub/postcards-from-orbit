#!/usr/bin/env node
// Vigía's security register, served over MCP (stdio): findings, fix plans,
// payment checks, approvals, briefings, costs and the public event log.
// Single writer of data/ledger.json and data/events.jsonl. Any MCP client
// (our runner, Claude Code, Claude Desktop) can connect to it.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { CONFIG, todayKey } from "../config.js";
import { FILES, readLedger, writeJSON, appendJSONL, id, latestDecisions, ensureDataDir } from "../store.js";
import { company, assetById } from "../company.js";

ensureDataDir();
let ledger = readLedger();
const save = () => writeJSON(FILES.ledger, ledger);
save();

function event(type, actor, summary, data = {}) {
  const e = { ts: new Date().toISOString(), type, actor, summary: String(summary).slice(0, 400), data };
  appendJSONL(FILES.events, e);
  return e;
}
const ok = (obj) => ({ content: [{ type: "text", text: JSON.stringify(obj) }] });
const fail = (msg) => ({ content: [{ type: "text", text: JSON.stringify({ error: msg }) }], isError: true });
const now = () => new Date().toISOString();
const hours = (a, b) => (Date.parse(b) - Date.parse(a)) / 3.6e6;

function counters(day = todayKey()) {
  ledger.counters[day] ||= {};
  return ledger.counters[day];
}
const approvalStatus = (a) => latestDecisions().get(a.id)?.decision || "pending";
const OPEN = new Set(["open", "plan_pending", "fix_approved"]);

// Apply the team's dashboard decisions to plans, risk decisions, callbacks and payments.
function syncDecisions() {
  const decisions = latestDecisions();
  let changed = false;
  for (const a of ledger.approvals) {
    const d = decisions.get(a.id);
    if (!d || a.appliedDecision === d.decision) continue;
    a.appliedDecision = d.decision;
    a.decidedAt = d.ts;
    changed = true;
    const p = a.payload || {};
    if (a.action === "apply_fix") {
      const plan = ledger.plans.find((x) => x.id === p.planId);
      if (plan) plan.status = d.decision === "approved" ? "approved" : "rejected";
      for (const f of ledger.findings.filter((x) => plan?.findingIds.includes(x.id) && OPEN.has(x.status))) f.status = d.decision === "approved" ? "fix_approved" : "open";
      event("approval", "team", `Fix plan ${d.decision} for ${p.assetName || p.assetId}${d.note ? `: ${d.note}` : ""}`, { planId: p.planId, decision: d.decision });
    } else if (a.action === "risk_decision") {
      for (const f of ledger.findings.filter((x) => p.findingIds?.includes(x.id))) if (d.decision === "approved") (f.status = p.decision), (f.closedAt = d.ts), (f.closeReason = p.reason);
      event("approval", "team", `Risk decision ${d.decision}: ${p.decision} for ${p.findingIds?.length || 0} finding(s)`, { decision: d.decision });
    } else if (a.action === "callback_verification") {
      const chk = ledger.paymentChecks.find((x) => x.id === p.checkId);
      if (chk) chk.status = d.decision === "approved" ? "verified_by_phone" : "fraud_confirmed";
      event("approval", "team", d.decision === "approved" ? `Call-back done: ${p.vendorName} confirmed the request by phone` : `Call-back: ${p.vendorName} did NOT send it. Fraud confirmed and stopped.`, { checkId: p.checkId, decision: d.decision, amount: chk?.amount, currency: chk?.currency });
    } else {
      event("approval", "team", `${a.action} ${d.decision}${d.note ? `: ${d.note}` : ""}`, { approvalId: a.id });
    }
  }
  // Fixes the team says it applied ("fixed:<planId>").
  for (const [key, d] of decisions) {
    if (d.decision !== "fixed" || ledger.fixedKeys.includes(key)) continue;
    ledger.fixedKeys.push(key);
    const plan = ledger.plans.find((x) => x.id === d.planId);
    if (plan) {
      plan.status = "applied";
      plan.appliedAt = d.ts;
      for (const f of ledger.findings.filter((x) => plan.findingIds.includes(x.id))) (f.status = "fixed"), (f.closedAt = d.ts), (f.closeReason = "fix applied by the team");
      event("fixed", "team", `Fix applied: ${plan.assetName} (${plan.findingIds.length} flaw(s) closed)`, { planId: plan.id });
      changed = true;
    }
  }
  if (changed) save();
  return changed;
}

function posture() {
  const open = ledger.findings.filter((f) => OPEN.has(f.status) && f.verdict === "affected");
  const exploited = open.filter((f) => f.exploited);
  const by = (p) => exploited.filter((f) => f.priority === p).length;
  const planned = ledger.findings.filter((f) => f.exploited && f.verdict === "affected" && f.planAt);
  const windows = planned.map((f) => hours(f.kev?.dateAdded ? `${f.kev.dateAdded}T00:00:00Z` : f.firstSeen, f.planAt)).filter((h) => h >= 0).sort((a, b) => a - b);
  const median = windows.length ? windows[Math.floor(windows.length / 2)] : null;
  return {
    openExploited: exploited.length,
    p1: by("P1"),
    p2: by("P2"),
    p3: by("P3"),
    openOther: open.length - exploited.length,
    affectedAssets: [...new Set(exploited.map((f) => f.assetId))].length,
    medianHoursKevToPlan: median,
    oldestOpenExploitedDays: exploited.length ? Math.max(...exploited.map((f) => hours(`${f.kev?.dateAdded || f.firstSeen.slice(0, 10)}T00:00:00Z`, now()) / 24)) : 0,
  };
}

const findingView = (f) => ({ id: f.id, cve: f.cve, assetId: f.assetId, asset: assetById(f.assetId)?.name || f.assetId, priority: f.priority, score: f.score, exploited: f.exploited, ransomware: f.kev?.ransomware === "Known", kevAdded: f.kev?.dateAdded || null, epss: f.epss, cvss: f.cvss, fixedIn: f.fixedIn, status: f.status, verdict: f.verdict, title: f.title, source: f.source, package: f.package });

const server = new McpServer({ name: "vigia-register", version: "0.3.0" });

server.registerTool(
  "security_state",
  { description: "Snapshot of the company's security posture: open actively-exploited flaws by priority, the riskiest open findings, fix plans waiting for approval, today's payment checks, pending approvals, and API spend. Call this first.", inputSchema: {} },
  async () => {
    syncDecisions();
    const open = ledger.findings.filter((f) => OPEN.has(f.status) && f.verdict === "affected").sort((a, b) => b.score - a.score);
    const today = todayKey();
    return ok({
      company: company().profile.name,
      now: now(),
      posture: posture(),
      topOpen: open.slice(0, 10).map(findingView),
      needsReview: ledger.findings.filter((f) => f.verdict === "unknown" && OPEN.has(f.status)).slice(0, 6).map(findingView),
      plansAwaitingApproval: ledger.plans.filter((p) => p.status === "pending_approval").map(({ id, assetName, targetVersion, priority }) => ({ id, assetName, targetVersion, priority })),
      paymentChecksToday: ledger.paymentChecks.filter((c) => c.createdAt.startsWith(today)).map(({ id, vendorName, verdict, amount, currency, status }) => ({ id, vendorName, verdict, amount, currency, status })),
      pendingApprovals: ledger.approvals.filter((a) => approvalStatus(a) === "pending").map(({ id, action, reason }) => ({ id, action, reason })),
      lastScan: ledger.scans.at(-1) || null,
      lastBriefing: ledger.briefings.at(-1)?.headline || null,
      apiSpendUsd: Number(ledger.costs.usd.toFixed(4)),
    });
  },
);

server.registerTool(
  "get_asset",
  { description: "One asset from the company inventory (what it is, version, exposure, owner, notes) with all its findings.", inputSchema: { assetId: z.string() } },
  async ({ assetId }) => {
    const a = assetById(assetId);
    if (!a) return fail(`Unknown assetId. Known: ${company().assets.map((x) => x.id).join(", ")}`);
    return ok({ asset: a, findings: ledger.findings.filter((f) => f.assetId === assetId).sort((x, y) => y.score - x.score).map(findingView), plans: ledger.plans.filter((p) => p.assetId === assetId) });
  },
);

server.registerTool(
  "list_findings",
  {
    description: "Findings filtered by status, asset or priority, riskiest first.",
    inputSchema: { status: z.enum(["open", "all", "closed"]).default("open"), assetId: z.string().optional(), priority: z.enum(["P1", "P2", "P3"]).optional(), exploitedOnly: z.boolean().default(false), limit: z.number().default(20) },
  },
  async ({ status, assetId, priority, exploitedOnly, limit }) => {
    let fs = ledger.findings.filter((f) => f.verdict !== "not_affected");
    if (status === "open") fs = fs.filter((f) => OPEN.has(f.status));
    if (status === "closed") fs = fs.filter((f) => !OPEN.has(f.status));
    if (assetId) fs = fs.filter((f) => f.assetId === assetId);
    if (priority) fs = fs.filter((f) => f.priority === priority);
    if (exploitedOnly) fs = fs.filter((f) => f.exploited);
    return ok({ total: fs.length, findings: fs.sort((a, b) => b.score - a.score).slice(0, Math.min(50, limit)).map(findingView) });
  },
);

server.registerTool(
  "create_remediation_plan",
  {
    description: "Write the fix plan for one asset: target version, concrete steps, a workaround if patching must wait, and your exposure assessment. It goes to the IT owner for approval; Vigía never changes systems itself.",
    inputSchema: {
      assetId: z.string(),
      findingIds: z.array(z.string()),
      priority: z.enum(["P1", "P2", "P3"]),
      targetVersion: z.string().default(""),
      summary: z.string().describe("Two sentences for a non-expert: what is wrong and what to do"),
      steps: z.array(z.string()),
      workaround: z.string().default(""),
      exposureAssessment: z.string().describe("Is the vulnerable part actually used and reachable here? Why?"),
      deadline: z.string().describe("ISO date by which it must be done"),
    },
  },
  async (input) => {
    const a = assetById(input.assetId);
    if (!a) return fail("Unknown assetId.");
    const fs = ledger.findings.filter((f) => input.findingIds.includes(f.id) && f.assetId === input.assetId);
    if (!fs.length) return fail("None of those findingIds belong to this asset. Use get_asset to see them.");
    if (ledger.plans.some((p) => p.assetId === input.assetId && p.status === "pending_approval")) return fail("A plan for this asset is already waiting for approval.");
    const plan = { ...input, findingIds: fs.map((f) => f.id), id: id("plan"), assetName: a.name, owner: a.owner, status: "pending_approval", createdAt: now() };
    const apr = { id: id("apr"), action: "apply_fix", payload: { planId: plan.id, assetId: a.id, assetName: a.name, targetVersion: plan.targetVersion, priority: plan.priority, summary: plan.summary, steps: plan.steps, workaround: plan.workaround, deadline: plan.deadline, findings: fs.length }, reason: `${plan.priority}: ${fs.filter((f) => f.exploited).length} actively exploited flaw(s) on ${a.name}`, requestedBy: "vigia", createdAt: now() };
    plan.approvalId = apr.id;
    ledger.plans.push(plan);
    ledger.approvals.push(apr);
    for (const f of fs) {
      if (f.status === "open") f.status = "plan_pending";
      f.planAt ||= now();
    }
    save();
    event("plan", "analyst", `${plan.priority} fix plan for ${a.name}: ${plan.targetVersion ? `upgrade to ${plan.targetVersion}` : "mitigate"}. ${plan.summary}`, { planId: plan.id, assetId: a.id, priority: plan.priority, findings: fs.length });
    return ok({ planId: plan.id, approvalId: apr.id, status: plan.status });
  },
);

server.registerTool(
  "propose_risk_decision",
  {
    description: "Propose closing findings without patching: 'not_exploitable_here' (the vulnerable part is not used or not reachable) or 'accept_risk'. A human must approve; until then the findings stay open.",
    inputSchema: { findingIds: z.array(z.string()), decision: z.enum(["not_exploitable_here", "accept_risk"]), reason: z.string() },
  },
  async ({ findingIds, decision, reason }) => {
    const fs = ledger.findings.filter((f) => findingIds.includes(f.id));
    if (!fs.length) return fail("Unknown findingIds.");
    const apr = { id: id("apr"), action: "risk_decision", payload: { findingIds: fs.map((f) => f.id), decision, reason, cves: fs.map((f) => f.cve) }, reason: `${decision.replace(/_/g, " ")}: ${reason}`.slice(0, 300), requestedBy: "vigia", createdAt: now() };
    ledger.approvals.push(apr);
    save();
    event("approval_requested", "analyst", `Asks the team to approve "${decision.replace(/_/g, " ")}" for ${fs.length} finding(s)`, { approvalId: apr.id });
    return ok({ approvalId: apr.id, status: "pending" });
  },
);

server.registerTool(
  "request_approval",
  { description: "Ask the team to approve or review anything unusual before acting.", inputSchema: { action: z.string(), details: z.string(), reason: z.string() } },
  async ({ action, details, reason }) => {
    const a = { id: id("apr"), action, payload: { details }, reason, requestedBy: "vigia", createdAt: now() };
    ledger.approvals.push(a);
    save();
    event("approval_requested", "vigia", `Approval needed: ${action}: ${reason}`, { approvalId: a.id });
    return ok({ approvalId: a.id, status: "pending" });
  },
);

server.registerTool(
  "check_approval",
  { description: "Has the team approved or rejected a request?", inputSchema: { approvalId: z.string() } },
  async ({ approvalId }) => {
    syncDecisions();
    const a = ledger.approvals.find((x) => x.id === approvalId);
    if (!a) return fail("unknown approvalId");
    return ok({ approvalId, status: approvalStatus(a), note: latestDecisions().get(approvalId)?.note || "" });
  },
);

server.registerTool(
  "write_briefing",
  { description: "The security briefing for the CEO: a one-line headline and at most 150 words on what changed, what Vigía did, and what needs a human today.", inputSchema: { headline: z.string(), text: z.string() } },
  async ({ headline, text }) => {
    ledger.briefings.push({ at: now(), headline, text });
    save();
    event("briefing", "officer", headline, { text: text.slice(0, 1200) });
    return ok({ saved: true });
  },
);

// ---------- internal tools (runner and dashboard tooling; never shown to the model) ----------
server.registerTool(
  "upsert_findings",
  { description: "Internal: merge a scan's findings into the register.", inputSchema: { findings: z.array(z.record(z.string(), z.any())), scan: z.record(z.string(), z.any()).default({}) } },
  async ({ findings, scan }) => {
    const seen = new Set();
    const added = [];
    let changedVerdict = 0;
    for (const f of findings) {
      seen.add(f.id);
      const old = ledger.findings.find((x) => x.id === f.id);
      if (!old) {
        const row = { ...f, status: f.verdict === "not_affected" ? "not_affected" : "open", firstSeen: now(), updatedAt: now() };
        ledger.findings.push(row);
        if (row.verdict === "affected" && row.exploited) added.push(row);
      } else {
        if (old.verdict !== f.verdict) changedVerdict += 1;
        const keep = { status: old.status, firstSeen: old.firstSeen, planAt: old.planAt, closedAt: old.closedAt, closeReason: old.closeReason };
        Object.assign(old, f, keep, { updatedAt: now() });
        // The inventory moved past the fix: close it.
        if (f.verdict === "not_affected" && OPEN.has(old.status)) (old.status = "fixed"), (old.closedAt = now()), (old.closeReason = "no longer affected (version updated)");
      }
    }
    const s = { at: now(), ...scan, findings: findings.length, affected: findings.filter((f) => f.verdict === "affected").length, exploitedAffected: findings.filter((f) => f.verdict === "affected" && f.exploited).length, newExploited: added.length };
    ledger.scans.push(s);
    ledger.scans = ledger.scans.slice(-200);
    save();
    for (const f of added.sort((a, b) => b.score - a.score).slice(0, 12)) event("finding", "scanner", `${f.priority}: ${f.cve} (${f.title}) affects ${assetById(f.assetId)?.name || f.assetId}${f.kev?.ransomware === "Known" ? ". Used by ransomware gangs." : ""}`, { cve: f.cve, assetId: f.assetId, priority: f.priority, kevAdded: f.kev?.dateAdded });
    if (added.length > 12) event("finding", "scanner", `...and ${added.length - 12} more actively exploited flaw(s)`, {});
    return ok({ added: added.length, changedVerdict, total: ledger.findings.length, posture: posture() });
  },
);

server.registerTool(
  "save_payment_check",
  { description: "Internal: store a payment-request check (the verdict floor is enforced by the caller).", inputSchema: { check: z.record(z.string(), z.any()) } },
  async ({ check }) => {
    const c = { ...check, id: id("pay"), createdAt: now(), status: check.verdict === "pay_ok" ? "cleared" : check.verdict === "hold" ? "on_hold" : "blocked" };
    ledger.paymentChecks.push(c);
    save();
    const amt = c.amount ? ` ${c.currency || ""} ${Number(c.amount).toLocaleString("en-US")}` : "";
    const label = { pay_ok: "Cleared", hold: "HELD for a call-back", block: "BLOCKED" }[c.verdict];
    const who = (c.vendorName || "an unknown sender").replace(/\.$/, "");
    event("payment_check", "ap-analyst", `${label}: payment request${amt} ${c.verdict === "pay_ok" ? "from" : "claiming to be from"} ${who}. ${c.headline || ""}`.trim(), { checkId: c.id, verdict: c.verdict, amount: c.amount || 0, currency: c.currency || "", signals: (c.signals || []).map((s) => s.code) });
    return ok({ checkId: c.id, status: c.status });
  },
);

server.registerTool(
  "create_approval",
  { description: "Internal: create a structured approval (call-backs, alerts) for the team.", inputSchema: { action: z.string(), payload: z.record(z.string(), z.any()).default({}), reason: z.string(), summary: z.string().default("") } },
  async ({ action, payload, reason, summary }) => {
    const a = { id: id("apr"), action, payload, reason, requestedBy: "vigia", createdAt: now() };
    ledger.approvals.push(a);
    if (action === "callback_verification") {
      const chk = ledger.paymentChecks.find((x) => x.id === payload.checkId);
      if (chk) chk.callbackApprovalId = a.id;
    }
    save();
    event("approval_requested", "ap-analyst", summary || `Approval needed: ${action}: ${reason}`, { approvalId: a.id, action });
    return ok({ approvalId: a.id, status: "pending" });
  },
);

server.registerTool(
  "log_message",
  {
    description: "Internal: record an inbound email or an internal notification.",
    inputSchema: { direction: z.enum(["in", "out"]), channel: z.string(), from: z.string().default(""), to: z.string().default(""), subject: z.string().default(""), summary: z.string(), flags: z.array(z.string()).default([]), meta: z.record(z.string(), z.any()).default({}) },
  },
  async (input) => {
    const m = { ...input, id: id("msg"), at: now() };
    ledger.messages.push(m);
    save();
    event(input.direction === "in" ? "message_in" : "notify", input.direction === "in" ? "outsider" : "vigia", `${input.direction === "in" ? "Email to accounts payable" : `Alert to ${input.to}`}: ${input.summary}`, { messageId: m.id, flags: input.flags });
    return ok({ id: m.id });
  },
);

server.registerTool(
  "log_event",
  { description: "Internal: append an event to the public log.", inputSchema: { type: z.string(), actor: z.string(), summary: z.string(), data: z.record(z.string(), z.any()).default({}) } },
  async ({ type, actor, summary, data }) => ok(event(type, actor, summary, data)),
);

server.registerTool(
  "record_cost",
  { description: "Internal: add API spend.", inputSchema: { model: z.string(), usd: z.number(), searches: z.number().default(0), agent: z.string().default(""), task: z.string().default("") } },
  async ({ model, usd, searches, agent, task }) => {
    const day = todayKey();
    const c = ledger.costs;
    c.usd += usd;
    c.calls += 1;
    c.searches += searches;
    c.byModel[model] = (c.byModel[model] || 0) + usd;
    c.byDay[day] = (c.byDay[day] || 0) + usd;
    c.byAgent ||= {};
    if (agent) c.byAgent[agent] = (c.byAgent[agent] || 0) + usd;
    c.byTask ||= {};
    if (task) c.byTask[task] = (c.byTask[task] || 0) + usd;
    counters(day).searches = (counters(day).searches || 0) + searches;
    save();
    return ok({ totalUsd: c.usd, todayUsd: c.byDay[day] });
  },
);

server.registerTool(
  "bump_counter",
  { description: "Internal: increment a daily counter.", inputSchema: { name: z.string(), by: z.number().default(1) } },
  async ({ name, by }) => {
    const c = counters();
    c[name] = (c[name] || 0) + by;
    save();
    return ok(c);
  },
);

server.registerTool(
  "sync_decisions",
  { description: "Internal: apply the team's dashboard decisions to the register.", inputSchema: {} },
  async () => ok({ changed: syncDecisions() }),
);

const transport = new StdioServerTransport();
await server.connect(transport);
event("system", "register", "Security register (MCP) started");
