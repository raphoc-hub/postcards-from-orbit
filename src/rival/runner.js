#!/usr/bin/env node
// Rival's campaign runner: a stage machine that advances one step at a time and
// waits for humans where it must (target pick, launch, market test, email).
//   npm run rival             run until the campaign is reported (Ctrl+C to stop)
//   npm run rival -- --once   advance one step and exit
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CONFIG } from "../config.js";
import { FILES, readJSON, writeJSON, readControl, ensureDataDir } from "../store.js";
import { connectRival } from "../mcp/client.js";
import { BudgetExceeded } from "../llm.js";
import { runScout, fetchCorpus, runRecon, runStrategist, runBuilder, runMarketer, runReporter } from "./agents.js";

const STATE = path.join(path.dirname(FILES.rival), "rival-runner.json");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function step(register, deps = {}) {
  const meter = ({ model, usd, searches, agent, task }) => register.call("record_cost", { model, usd, searches, agent, task: task || agent });
  const log = (type, summary) => register.call("log_event", { type, actor: "runner", summary, data: {} });
  await register.call("sync_decisions", {});
  const st = readJSON(STATE, { attempts: {}, handled: {} });
  const c = readJSON(FILES.rival, {}).campaign;
  const tries = (k) => (st.attempts[k] = (st.attempts[k] || 0) + 1);
  const done = (r) => (writeJSON(STATE, st), r);

  if (!c) {
    await register.call("create_campaign", deps.target ? { target: deps.target } : {});
    return done("created");
  }
  const req = readJSON(FILES.requests, {});
  switch (c.stage) {
    case "shortlist":
      if (tries("scout") > 3) return done("scout gave up");
      await runScout({ register, meter });
      return done("scouted");
    case "awaiting_target":
      return done("waiting for the team to pick a target");
    case "recon":
      if (tries("recon") > 3) return done("recon gave up");
      await fetchCorpus(c.target, deps.fetch);
      await runRecon({ register, meter });
      return done("recon");
    case "strategy":
      if (tries("strategy") > 3) return done("strategy gave up");
      await runStrategist({ register, meter });
      return done("strategy");
    case "build": {
      if (tries("build") > 3) return done("build gave up");
      const b = await runBuilder({ register, meter });
      if (!b.ok) await log("error", `Build attempt ${st.attempts.build} did not pass the checks: ${b.problems[0] || b.stop}`);
      return done(b.ok ? "built" : "build failed");
    }
    case "awaiting_launch": {
      const db = readJSON(FILES.rival, {});
      const launch = db.approvals.filter((a) => a.action === "launch").at(-1);
      if (launch?.status === "approved") {
        const base = CONFIG.dashboard.publicUrl || `http://localhost:${CONFIG.dashboard.port}`;
        await register.call("set_launch", { value: { url: `${base}/r/${c.build.slug}/`, slug: c.build.slug, approvedAt: launch.decidedAt } });
        await runMarketer({ register, meter });
        return done("launched");
      }
      if (launch?.status === "rejected" && !st.handled[launch.id]) {
        st.handled[launch.id] = true;
        await log("system", `Launch rejected by the team${launch.note ? `: ${launch.note}` : ""}. Rebuilding with the note.`);
        await register.call("set_build", { value: { ...c.build, ok: false, problems: [`Team note: ${launch.note || "rejected"}`] } });
        return done("rebuild requested");
      }
      return done("waiting for launch approval");
    }
    case "live":
      if (req.reportAt && req.reportAt > (st.handled.reportAt || "")) {
        st.handled.reportAt = req.reportAt;
        await runReporter({ register, meter, votes: deps.votes || null });
        return done("reported");
      }
      return done("live: measuring real demand");
    default:
      return done(`stage ${c.stage}: nothing to do`);
  }
}

async function main() {
  ensureDataDir();
  const once = process.argv.includes("--once");
  const register = await connectRival();
  const stop = async () => {
    await register.close().catch(() => {});
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  for (;;) {
    let result = "paused: kill switch";
    if (!readControl().killed) {
      try {
        result = await step(register);
      } catch (err) {
        result = err instanceof BudgetExceeded ? `budget stop: ${err.message}` : `error: ${err.message}`;
        await register.call("log_event", { type: err instanceof BudgetExceeded ? "budget_stop" : "error", actor: "runner", summary: result.slice(0, 280), data: {} }).catch(() => {});
      }
    }
    writeJSON(FILES.heartbeat, { at: new Date().toISOString(), pid: process.pid, status: result, mock: CONFIG.mockLLM });
    if (once) break;
    await sleep(/waiting|live|paused|gave up|budget/.test(result) ? 15_000 : 1_000);
  }
  await register.close().catch(() => {});
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main().catch((e) => (console.error(e), process.exit(1)));
