#!/usr/bin/env node
// Rival's register, served over MCP (stdio): one campaign against one target.
// Single writer of data/rival.json and data/events.jsonl. The dashboard only
// appends decisions (approvals, target pick); this server applies them.
import path from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { DATA_DIR, todayKey } from "../config.js";
import { FILES, readJSON, readJSONL, writeJSON, appendJSONL, id, latestDecisions, ensureDataDir } from "../store.js";
import { targetProblems } from "../rival/guards.js";

ensureDataDir();
const FILE = path.join(DATA_DIR, "rival.json");
const empty = () => ({ schema: "rival-1", campaign: null, approvals: [], appliedDecisions: [], costs: { usd: 0, calls: 0, searches: 0, byDay: {}, byAgent: {}, byModel: {} } });
let db = { ...empty(), ...readJSON(FILE, {}) };
const save = () => writeJSON(FILE, db);
save();
const now = () => new Date().toISOString();
function event(type, actor, summary, data = {}) {
  const e = { ts: now(), type, actor, summary: String(summary).slice(0, 400), data };
  appendJSONL(FILES.events, e);
  return e;
}
const ok = (o) => ({ content: [{ type: "text", text: JSON.stringify(o) }] });
const fail = (m) => ({ content: [{ type: "text", text: JSON.stringify({ error: m }) }], isError: true });
const camp = () => db.campaign;
function stage(name, note = "") {
  const c = camp();
  if (!c) return;
  c.stage = name;
  c.timeline.push({ at: now(), stage: name, note });
}

// Visits, sign-ups and pre-orders are logged by the dashboard; the register counts them.
function refreshMetrics() {
  const c = camp();
  if (!c?.build?.slug) return false;
  const m = { visits: 0, signups: 0, preorders: 0, bySource: {} };
  for (const e of readJSONL(FILES.rivalMetrics)) {
    if (e.slug !== c.build.slug || !(e.kind in m)) continue;
    m[e.kind] += 1;
    const src = e.source || "direct";
    m.bySource[src] ||= { visits: 0, signups: 0, preorders: 0 };
    m.bySource[src][e.kind] += 1;
  }
  const changed = JSON.stringify(m) !== JSON.stringify(c.metrics);
  if (changed) c.metrics = m;
  return changed;
}

function syncDecisions() {
  const decisions = latestDecisions();
  let changed = refreshMetrics();
  for (const [key, d] of decisions) {
    if (db.appliedDecisions.includes(key + d.ts)) continue;
    const a = db.approvals.find((x) => x.id === key);
    if (a && a.status === "pending" && ["approved", "rejected"].includes(d.decision)) {
      a.status = d.decision;
      a.decidedAt = d.ts;
      a.note = d.note || "";
      event("approval", "team", `${a.action.replace(/_/g, " ")} ${d.decision}${d.note ? `: ${d.note}` : ""}`, { approvalId: a.id, action: a.action });
      changed = true;
    }
    if (d.decision === "pick_target" && camp() && !camp().target) {
      const t = camp().shortlist[d.index];
      if (t) {
        camp().target = t;
        camp().startedAt = d.ts; // the 72-hour clock starts when the team picks
        stage("recon", `Target picked by the team: ${t.name}`);
        event("target", "team", `The team picked the target: ${t.name}. The 72-hour clock starts now.`, { target: t.name });
        changed = true;
      }
    }
    db.appliedDecisions.push(key + d.ts);
  }
  db.appliedDecisions = db.appliedDecisions.slice(-500);
  if (changed) save();
  return changed;
}

const server = new McpServer({ name: "rival-register", version: "0.1.0" });

server.registerTool("campaign_state", { description: "The current campaign: target, offer, pain map, strategy, build, launch, metrics and pending approvals. Call this first.", inputSchema: {} }, async () => {
  syncDecisions();
  const c = camp();
  if (!c) return ok({ campaign: null });
  return ok({ stage: c.stage, target: c.target, startedAt: c.startedAt, shortlist: c.shortlist.map(({ name, category, score }) => ({ name, category, score })), offer: c.offer, painMap: c.painMap ? { reviewedCount: c.painMap.reviewedCount, complaints: c.painMap.complaints.slice(0, 8).map(({ theme, count, severity }) => ({ theme, count, severity })) } : null, strategy: c.strategy, build: c.build && { slug: c.build.slug, ok: c.build.ok, problems: c.build.problems }, launch: c.launch, metrics: c.metrics, pendingApprovals: db.approvals.filter((a) => a.status === "pending").map(({ id, action, reason }) => ({ id, action, reason })), apiSpendUsd: Number(db.costs.usd.toFixed(4)) });
});

server.registerTool(
  "propose_targets",
  {
    description: "Scout: submit 3-6 candidate target companies. Each must have a public website, a simple paid web product an AI can rebuild well in hours, many public complaints, and must not be a regulated sector or a tiny local business.",
    inputSchema: {
      targets: z.array(z.object({ name: z.string(), url: z.string(), category: z.string(), product: z.string().describe("What the paid product does, in one sentence"), why: z.string().describe("Why customers are unhappy, with evidence"), evidence: z.array(z.string()).describe("URLs you actually read"), rebuildability: z.number().describe("1-5: how well an AI can rebuild the core value in hours"), complaintVolume: z.number().describe("1-5"), harmlessness: z.number().describe("1-5: 5 = a large company a student experiment cannot hurt") })),
    },
  },
  async ({ targets }) => {
    if (!camp()) return fail("No campaign. The runner creates it.");
    const clean = [];
    for (const t of targets) {
      const p = targetProblems(t);
      if (p.length) {
        event("guard_block", "guard", `Rejected target ${t.name}: ${p[0]}`, {});
        continue;
      }
      clean.push({ ...t, score: Math.round((t.rebuildability * 2 + t.complaintVolume + t.harmlessness) * 10) / 10 });
    }
    camp().shortlist = clean.sort((a, b) => b.score - a.score).slice(0, 6);
    stage("awaiting_target", `${camp().shortlist.length} candidates proposed`);
    save();
    event("shortlist", "scout", `Proposed ${camp().shortlist.length} targets: ${camp().shortlist.map((t) => t.name).join(", ")}`, {});
    return ok({ accepted: camp().shortlist.length, rejected: targets.length - clean.length });
  },
);

server.registerTool(
  "save_offer",
  { description: "Recon: the target's current offer as customers see it.", inputSchema: { productName: z.string(), price: z.string(), features: z.array(z.string()), positioning: z.string(), audience: z.string(), sourceUrls: z.array(z.string()) } },
  async (o) => {
    if (!camp()?.target) return fail("No target picked yet.");
    camp().offer = { ...o, savedAt: now() };
    save();
    event("offer", "recon", `Mapped the target's offer: ${o.price}, ${o.features.length} features`, {});
    return ok({ saved: true });
  },
);

server.registerTool(
  "save_pain_map",
  {
    description: "Recon: what customers hate about the target, from public reviews and forums. Quotes must be short (under 25 words) and anonymous; never record reviewers' names.",
    inputSchema: {
      reviewedCount: z.number().describe("How many reviews/posts you actually read"),
      complaints: z.array(z.object({ theme: z.string(), count: z.number(), severity: z.enum(["high", "medium", "low"]), quotes: z.array(z.object({ text: z.string(), url: z.string() })) })),
      sources: z.array(z.string()),
    },
  },
  async (p) => {
    if (!camp()?.target) return fail("No target picked yet.");
    const complaints = p.complaints
      .map((c) => ({ ...c, quotes: c.quotes.slice(0, 3).map((q) => ({ text: q.text.split(/\s+/).slice(0, 25).join(" "), url: q.url })) }))
      .sort((a, b) => b.count - a.count);
    camp().painMap = { reviewedCount: p.reviewedCount, complaints, sources: p.sources.slice(0, 30), savedAt: now() };
    stage("strategy", `Pain map: ${complaints.length} themes from ${p.reviewedCount} reviews`);
    save();
    event("pain_map", "recon", `Read ${p.reviewedCount} public reviews. Top complaints: ${complaints.slice(0, 3).map((c) => c.theme).join("; ")}`, {});
    return ok({ saved: true, themes: complaints.length });
  },
);

server.registerTool("request_approval", { description: "Ask the team to approve something before it happens.", inputSchema: { action: z.string(), details: z.string(), reason: z.string() } }, async ({ action, details, reason }) => {
  const a = { id: id("apr"), action, payload: { details }, reason, status: "pending", createdAt: now() };
  db.approvals.push(a);
  save();
  event("approval_requested", "rival", `Approval needed: ${action.replace(/_/g, " ")}: ${reason}`, { approvalId: a.id });
  return ok({ approvalId: a.id, status: "pending" });
});

server.registerTool("check_approval", { description: "Has the team approved a request?", inputSchema: { approvalId: z.string() } }, async ({ approvalId }) => {
  syncDecisions();
  const a = db.approvals.find((x) => x.id === approvalId);
  return a ? ok({ approvalId, status: a.status, note: a.note || "" }) : fail("unknown approvalId");
});

// ---------- internal (runner, dashboard tooling) ----------
server.registerTool("create_campaign", { description: "Internal: start a campaign.", inputSchema: { target: z.record(z.string(), z.any()).optional() } }, async ({ target }) => {
  db.campaign = { id: id("camp"), createdAt: now(), stage: target ? "recon" : "shortlist", target: target || null, startedAt: target ? now() : null, shortlist: [], offer: null, painMap: null, strategy: null, build: null, launch: null, market: null, metrics: { visits: 0, signups: 0, preorders: 0, bySource: {} }, report: null, timeline: [{ at: now(), stage: target ? "recon" : "shortlist", note: "campaign created" }] };
  save();
  event("campaign", "runner", target ? `Campaign started against ${target.name}` : "Campaign started: the scout looks for a target", {});
  return ok({ campaignId: db.campaign.id });
});

for (const [name, key, nextStage, summary] of [
  ["set_strategy", "strategy", "build", (v) => `Strategy: "${v.name}", ${v.price}. Wedge: ${v.wedge}`],
  ["set_build", "build", null, (v) => (v.ok ? `Built the rival "${v.name || v.slug}": ${v.files.length} files, all checks passed` : `Build needs work: ${v.problems?.[0] || "checks failed"}`)],
  ["set_launch", "launch", "live", (v) => `The rival is LIVE at ${v.url}`],
  ["set_market", "market", null, (v) => `Market test plan: ${v.variants?.length || 0} message variants, budget EUR ${v.budgetEur ?? 0}`],
  ["set_report", "report", "reported", () => "Rival report written for the target company"],
]) {
  server.registerTool(name, { description: `Internal: save the ${key}.`, inputSchema: { value: z.record(z.string(), z.any()) } }, async ({ value }) => {
    if (!camp()) return fail("No campaign.");
    camp()[key] = { ...value, savedAt: now() };
    if (key === "build" && value.ok) stage("awaiting_launch", "build passed every guard");
    else if (nextStage) stage(nextStage);
    save();
    event(key, key === "strategy" ? "strategist" : key === "build" ? "builder" : key === "report" ? "reporter" : "rival", summary(value), { stage: camp().stage });
    return ok({ saved: true, stage: camp().stage });
  });
}

server.registerTool("log_event", { description: "Internal: public log line.", inputSchema: { type: z.string(), actor: z.string(), summary: z.string(), data: z.record(z.string(), z.any()).default({}) } }, async ({ type, actor, summary, data }) => ok(event(type, actor, summary, data)));

server.registerTool("record_cost", { description: "Internal: API spend.", inputSchema: { model: z.string(), usd: z.number(), searches: z.number().default(0), agent: z.string().default(""), task: z.string().default("") } }, async ({ model, usd, searches, agent }) => {
  const c = db.costs;
  const day = todayKey();
  c.usd += usd;
  c.calls += 1;
  c.searches += searches;
  c.byDay[day] = (c.byDay[day] || 0) + usd;
  c.byModel[model] = (c.byModel[model] || 0) + usd;
  if (agent) c.byAgent[agent] = (c.byAgent[agent] || 0) + usd;
  save();
  return ok({ totalUsd: c.usd });
});

server.registerTool("sync_decisions", { description: "Internal: apply the team's dashboard decisions.", inputSchema: {} }, async () => ok({ changed: syncDecisions() }));

await server.connect(new StdioServerTransport());
event("system", "register", "Rival register (MCP) started");
