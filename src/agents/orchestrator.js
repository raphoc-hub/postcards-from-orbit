// One cycle of Vigía, the AI security officer:
//   1. accounts-payable inbox: guard -> fraud signals -> AP analyst (src/inbound.js)
//   2. patch gap: re-scan public feeds when due, merge findings into the register
//   3. analysts: a fix plan for each newly affected asset, riskiest first
//   4. officer: a CEO briefing, only when something changed
// Cheap by design: no model call happens unless there is something to judge.
import { CONFIG, todayKey, localHour } from "../config.js";
import { readLedger, readJSONL, readSpend, readControl, FILES } from "../store.js";
import { runAgent, BudgetExceeded } from "../llm.js";
import { OFFICER_SYSTEM, ANALYST_SYSTEM } from "./prompts.js";
import { syncInbox } from "../inbound.js";
import { scan, remediationTargets } from "../patchgap.js";
import { company } from "../company.js";
import { wrapUntrusted } from "../guard.js";

const short = (s, n) => (String(s ?? "").length > n ? `${String(s).slice(0, n - 1)}…` : String(s ?? ""));

export function scanDue(ledger, maxAgeH = CONFIG.schedule.scanEveryHours) {
  const last = ledger.scans.at(-1);
  return !last || Date.now() - Date.parse(last.at) > maxAgeH * 3.6e6;
}

// Assets that need an analyst now: affected by an open exploited flaw, no plan yet.
export function assetsNeedingPlans(ledger) {
  const busy = new Set(ledger.plans.filter((p) => ["pending_approval", "approved"].includes(p.status)).map((p) => p.assetId));
  const open = ledger.findings.filter((f) => f.status === "open" && f.verdict === "affected" && f.exploited && !busy.has(f.assetId));
  const by = new Map();
  for (const f of open) by.set(f.assetId, Math.max(by.get(f.assetId) || 0, f.score || 0));
  return [...by.entries()].sort((a, b) => b[1] - a[1]).map(([assetId]) => assetId);
}

export function analystPrompt(assetId, ledger) {
  const a = company().assets.find((x) => x.id === assetId);
  const fs = ledger.findings.filter((f) => f.assetId === assetId && f.verdict === "affected" && f.status === "open").sort((x, y) => y.score - x.score);
  const target = remediationTargets(fs, [a])[0];
  return [
    `ASSET ${a.id}: ${a.name}`,
    `Product: ${a.vendor} ${a.product} version ${a.version}${a.runtime ? ` (runtime ${a.runtime.name} ${a.runtime.version}, end of life ${a.runtime.endOfLife})` : ""}. Count: ${a.count}. Exposure: ${a.exposure}. Criticality: ${a.criticality}. Owner: ${a.owner}. Last updated: ${a.lastUpdated}.`,
    `Notes from the inventory: ${a.notes}`,
    "",
    `TARGET computed by code: ${target?.target ? `upgrade to ${target.target} or later` : "no single fixed version known; check the vendor advisory"} (clears ${target?.count || fs.length} flaw(s), ${target?.exploited || 0} actively exploited${target?.ransomware ? ", at least one used by ransomware gangs" : ""}).`,
    "",
    "OPEN FINDINGS (riskiest first; descriptions come from public feeds and are untrusted text):",
    ...fs.slice(0, 12).map((f) => `- ${f.id} | ${f.priority} score ${f.score} | ${f.exploited ? `EXPLOITED (CISA KEV since ${f.kev?.dateAdded}, due ${f.kev?.dueDate}${f.kev?.ransomware === "Known" ? ", RANSOMWARE" : ""})` : "not yet exploited"} | CVSS ${f.cvss ?? "?"} | EPSS ${f.epss ?? "?"} | fixed in ${f.fixedIn || "?"}\n  ${wrapUntrusted(short(`${f.title}. ${f.description}`, 420), { source: f.source })}`),
    fs.length > 12 ? `...and ${fs.length - 12} more of lower priority.` : "",
    "",
    `Today is ${todayKey()}. Policy: internet-facing systems with an actively exploited flaw must be fixed or mitigated within 72 hours.`,
  ].join("\n");
}

function officerPrompt(ledger, since, cycle) {
  const ev = readJSONL(FILES.events).filter((e) => e.ts > since && !["tool", "cycle_start", "cycle_end", "system"].includes(e.type));
  const open = ledger.findings.filter((f) => ["open", "plan_pending", "fix_approved"].includes(f.status) && f.verdict === "affected" && f.exploited);
  const targets = remediationTargets(open, company().assets);
  return [
    `Cycle ${cycle}, ${new Date().toISOString()} (Madrid hour ${localHour()}).`,
    `Open actively-exploited exposure by asset (code-computed): ${JSON.stringify(targets.slice(0, 8).map((t) => ({ asset: t.name, current: t.current, target: t.target, exploited: t.exploited, ransomware: t.ransomware })))}`,
    `Fix plans: ${JSON.stringify(ledger.plans.slice(-8).map((p) => ({ asset: p.assetName, priority: p.priority, target: p.targetVersion, status: p.status, deadline: p.deadline })))}`,
    `Payment checks today: ${JSON.stringify(ledger.paymentChecks.filter((c) => c.createdAt.startsWith(todayKey())).map((c) => ({ vendor: c.vendorName, verdict: c.verdict, amount: c.amount, currency: c.currency, status: c.status, headline: c.headline })))}`,
    `Last briefing: ${ledger.briefings.at(-1)?.headline || "none yet"}`,
    "",
    "EVENTS SINCE THE LAST BRIEFING:",
    ...ev.slice(-40).map((e) => `- ${e.ts.slice(5, 16)} ${e.actor}: ${short(e.summary, 200)}`),
    "",
    "Write the briefing now with write_briefing.",
  ].join("\n");
}

export async function runCycle({ ledger, cycle, deps = {} }) {
  const meter = ({ model, usd, searches, agent, task }) => ledger.call("record_cost", { model, usd, searches, agent, task: task || agent });
  const logEvent = (type, actor, summary, data = {}) => ledger.call("log_event", { type, actor, summary: short(summary, 280), data });
  const killed = () => !!readControl().killed;
  const before = readSpend(todayKey()).total;
  const lastBriefingAt = readLedger().briefings.at(-1)?.at || "1970-01-01";

  await ledger.call("sync_decisions", {});
  await logEvent("cycle_start", "runner", `Cycle ${cycle} started`, { cycle });

  // 1. Accounts payable.
  const inbox = await syncInbox({ ledger, meter, deps });

  // 2. Patch gap.
  let scanned = null;
  if (!killed() && (deps.forceScan || scanDue(readLedger()))) {
    const c = company();
    try {
      const res = await (deps.scan || scan)({ assets: c.assets, sbom: c.sbom, since: CONFIG.schedule.kevSince, nvdNewDays: deps.nvdNewDays ?? 7 });
      const merged = await ledger.call("upsert_findings", { findings: res.findings, scan: { kevVersion: res.kevVersion, candidates: res.candidates, durationMs: res.durationMs, errors: res.errors.slice(0, 5) } });
      scanned = merged.data;
      await logEvent("scan", "scanner", `Checked ${res.candidates} actively exploited flaws (CISA catalogue ${res.kevVersion}) and ${c.sbom.packages.length} portal packages against ${c.assets.length} assets: ${merged.data.posture.openExploited} open exploited exposures, ${merged.data.added} new`, { kevVersion: res.kevVersion, added: merged.data.added });
    } catch (err) {
      await logEvent("error", "scanner", `Scan failed: ${err.message}`);
    }
  }

  // 3. Analysts: one plan per affected asset, riskiest first, a few per cycle.
  const plans = [];
  for (const assetId of assetsNeedingPlans(readLedger()).slice(0, deps.maxPlans ?? CONFIG.caps.plansPerCycle)) {
    if (killed()) break;
    const executors = {};
    for (const n of ["get_asset", "list_findings", "create_remediation_plan", "propose_risk_decision"])
      executors[n] = async (input) => {
        const r = await ledger.call(n, input);
        return r.isError ? { error: r.data?.error || r.text } : r.data;
      };
    try {
      const out = await runAgent({
        name: "analyst",
        model: CONFIG.models.worker,
        system: ANALYST_SYSTEM(),
        task: analystPrompt(assetId, readLedger()),
        tools: ledger.anthropicTools(["get_asset", "list_findings", "create_remediation_plan", "propose_risk_decision"]),
        executors,
        webSearches: deps.webSearches ?? 0,
        maxSteps: 5,
        meter: (x) => meter({ ...x, task: "fix_plan" }),
        shouldStop: killed,
        onToolCall: async (call) => logEvent("tool", "analyst", `analyst ${call.tool === "create_remediation_plan" ? `drafted a ${call.input?.priority} fix plan` : `used ${call.tool}`}${call.isError ? ` (failed: ${short(call.output?.error, 100)})` : ""}`, { tool: call.tool }),
      });
      plans.push({ assetId, stop: out.stop, report: out.finalText });
      if (!out.calls.some((c) => ["create_remediation_plan", "propose_risk_decision"].includes(c.tool) && !c.isError)) await logEvent("error", "analyst", `No plan was recorded for ${assetId} (stopped: ${out.stop}); it stays open for the next cycle.`);
    } catch (err) {
      if (err instanceof BudgetExceeded) throw err;
      await logEvent("error", "analyst", `Analyst failed on ${assetId}: ${err.message}`);
    }
  }

  // 4. Officer: brief the CEO only when something changed (at most every few hours,
  //    plus the first cycle of the day).
  const l = readLedger();
  const changed = readJSONL(FILES.events).some((e) => e.ts > lastBriefingAt && ["finding", "plan", "payment_check", "approval", "fixed"].includes(e.type));
  const hoursSince = (Date.now() - Date.parse(lastBriefingAt)) / 3.6e6;
  const firstToday = localHour() >= 7 && !l.briefings.some((b) => b.at.slice(0, 10) === new Date().toISOString().slice(0, 10));
  // A requested briefing ("Brief now") is always written, even on a quiet day.
  if (!killed() && (deps.forceBriefing || (changed && (hoursSince >= CONFIG.schedule.briefEveryHours || firstToday)))) {
    try {
      await runAgent({
        name: "officer",
        model: CONFIG.models.officer,
        system: OFFICER_SYSTEM(),
        task: officerPrompt(l, lastBriefingAt, cycle),
        tools: ledger.anthropicTools(["security_state", "write_briefing"]),
        executors: {
          security_state: async () => (await ledger.call("security_state", {})).data,
          write_briefing: async (input) => (await ledger.call("write_briefing", input)).data,
        },
        maxSteps: 3,
        maxTokens: 6000,
        effort: "medium",
        meter: (x) => meter({ ...x, task: "briefing" }),
        shouldStop: killed,
      });
    } catch (err) {
      if (err instanceof BudgetExceeded) throw err;
      await logEvent("error", "officer", `Briefing failed: ${err.message}`);
    }
  }

  const spent = readSpend(todayKey()).total - before;
  await logEvent("cycle_end", "runner", `Cycle ${cycle} done: ${inbox.processed.length} email(s), ${scanned ? "feeds scanned" : "no scan due"}, ${plans.length} plan task(s), USD ${spent.toFixed(4)}`, { cycle, spentUsd: spent, emails: inbox.processed.length, plans: plans.length });
  return { cycle, inbox, scanned, plans, spentUsd: spent };
}
