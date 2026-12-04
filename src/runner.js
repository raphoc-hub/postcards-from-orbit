#!/usr/bin/env node
// Vigía's heartbeat. Inside the live window and active hours it runs one
// cycle every CYCLE_MINUTES; between cycles it applies the team's decisions every
// 30 seconds and watches the kill switch (data/control.json {"killed": true}).
//
//   npm run vigia                run on schedule (inside LIVE_START..LIVE_END)
//   npm run vigia -- --once      one cycle now, then exit (ignores the schedule)
//   npm run vigia -- --force     run on a loop now, ignoring the schedule
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CONFIG, localHour, todayKey } from "./config.js";
import { FILES, readControl, readSpend, readJSON, readJSONL, writeJSON, ensureDataDir } from "./store.js";
import { syncInbox } from "./inbound.js";
import { connectLedger } from "./mcp/client.js";
import { runCycle } from "./agents/orchestrator.js";
import { BudgetExceeded } from "./llm.js";

const args = new Set(process.argv.slice(2));
const ONCE = args.has("--once");
const FORCE = args.has("--force") || ONCE;
const TICK_MS = 10_000;
const INBOX_POLL_MS = Number(process.env.INBOX_POLL_SECONDS || 30) * 1000;

let stopping = false;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Why the founder may or may not work right now.
export function scheduleStatus(now = new Date(), { force = false } = {}) {
  if (readControl().killed) return { run: false, why: "kill switch is on" };
  if (force) return { run: true, why: "forced" };
  if (now < new Date(CONFIG.schedule.liveStart)) return { run: false, why: `waiting for go-live (${CONFIG.schedule.liveStart})` };
  if (now > new Date(CONFIG.schedule.liveEnd)) return { run: false, why: "the live window is over" };
  const [from, to] = CONFIG.schedule.activeHours;
  const h = localHour(now);
  if (h < from || h >= to) return { run: false, why: `outside active hours (${from}:00-${to}:00 Madrid)` };
  return { run: true, why: "live" };
}

// Spread the daily budget across the active day: don't run ahead of the pace.
export function paceStatus(now = new Date()) {
  const today = readSpend(todayKey(now)).today;
  const [from, to] = CONFIG.schedule.activeHours;
  const minutes = Number(new Intl.DateTimeFormat("en-GB", { timeZone: CONFIG.timezone, minute: "2-digit" }).format(now));
  const fraction = Math.min(1, Math.max(0.15, (localHour(now) + minutes / 60 - from) / (to - from)));
  const allowed = CONFIG.budget.dailyUsd * fraction * 1.25;
  return { ok: today <= allowed, today, allowed };
}

function heartbeat(status, extra = {}) {
  ensureDataDir();
  writeJSON(FILES.heartbeat, { at: new Date().toISOString(), pid: process.pid, dryRun: CONFIG.dryRun, mockLLM: CONFIG.mockLLM, status, ...extra });
}

async function main() {
  const ledger = await connectLedger();
  const log = (type, summary, data = {}) => ledger.call("log_event", { type, actor: "runner", summary, data });
  const shutdown = async (signal) => {
    if (stopping) return;
    stopping = true;
    heartbeat("stopped", { signal });
    await log("system", `Runner stopped (${signal})`).catch(() => {});
    await ledger.close().catch(() => {});
    process.exit(0);
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));

  await log("system", `Vigía started: ${CONFIG.dryRun ? "DRY RUN" : "LIVE"}${CONFIG.mockLLM ? " with the mock model" : ""}; officer ${CONFIG.models.officer}, analysts ${CONFIG.models.worker}`);
  let cycle = readJSONL(FILES.events).filter((e) => e.type === "plan").length;
  let nextAt = 0;
  let failures = 0;
  let lastWhy = "";
  let lastInboxPoll = 0;
  const handled = { scanAt: readJSON(FILES.requests, {}).scanAt || "", briefAt: readJSON(FILES.requests, {}).briefAt || "" };

  while (!stopping) {
    await ledger.call("sync_decisions", {}).catch(() => {});
    const s = scheduleStatus(new Date(), { force: FORCE });
    if (!s.run) {
      if (s.why !== lastWhy) await log("system", `Paused: ${s.why}`);
      lastWhy = s.why;
      heartbeat("paused", { why: s.why });
      if (ONCE) break;
      await sleep(TICK_MS);
      continue;
    }
    lastWhy = "";
    // The team can ask for a scan or a briefing right now from the dashboard.
    const req = readJSON(FILES.requests, {});
    const forceScan = !!req.scanAt && req.scanAt > handled.scanAt;
    const forceBriefing = !!req.briefAt && req.briefAt > handled.briefAt;
    if (forceScan || forceBriefing) nextAt = 0;
    if (Date.now() < nextAt) {
      // Between cycles: keep the accounts-payable inbox fresh (cheap when empty).
      if (Date.now() - lastInboxPoll >= INBOX_POLL_MS) {
        lastInboxPoll = Date.now();
        try {
          const r = await syncInbox({ ledger, meter: ({ model, usd, searches, agent, task }) => ledger.call("record_cost", { model, usd, searches, agent, task: task || agent }) });
          if (r.processed.length) await log("inbox", `Handled ${r.processed.length} new email(s) between cycles`);
        } catch (err) {
          if (err instanceof BudgetExceeded) await log("budget_stop", err.message, { scope: err.scope });
          else await log("error", `Inbox poll failed: ${err.message}`.slice(0, 280));
        }
      }
      heartbeat("sleeping", { nextCycleAt: new Date(nextAt).toISOString(), cycle });
      await sleep(Math.min(TICK_MS, Math.max(1000, nextAt - Date.now())));
      continue;
    }
    const pace = paceStatus();
    if (!pace.ok && !ONCE) {
      await log("system", `Pacing: today's spend USD ${pace.today.toFixed(2)} is ahead of the budget pace (USD ${pace.allowed.toFixed(2)}); skipping this cycle`);
      nextAt = Date.now() + CONFIG.schedule.cycleMinutes * 60_000;
      continue;
    }

    cycle += 1;
    heartbeat("working", { cycle });
    try {
      await runCycle({ ledger, cycle, deps: { forceScan, forceBriefing } });
      if (forceScan) handled.scanAt = req.scanAt;
      if (forceBriefing) handled.briefAt = req.briefAt;
      failures = 0;
      nextAt = Date.now() + CONFIG.schedule.cycleMinutes * 60_000;
    } catch (err) {
      if (err instanceof BudgetExceeded) {
        await log("budget_stop", err.message, { scope: err.scope });
        if (err.scope === "total") {
          heartbeat("budget_exhausted", { message: err.message });
          break;
        }
        nextAt = Date.now() + 60 * 60_000; // daily cap: check again in an hour (it resets at midnight Madrid)
      } else {
        failures += 1;
        await log("error", `Cycle ${cycle} failed: ${err.message}`.slice(0, 280), { stack: String(err.stack || "").slice(0, 1500) });
        nextAt = Date.now() + (failures === 1 ? 10 : CONFIG.schedule.cycleMinutes) * 60_000; // one quick retry, then the normal rhythm
      }
    }
    heartbeat("idle", { cycle, nextCycleAt: new Date(nextAt).toISOString() });
    if (ONCE) break;
  }
  await ledger.close().catch(() => {});
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
