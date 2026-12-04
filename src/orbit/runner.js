#!/usr/bin/env node
// Orbit's campaign runner: a stage machine that advances one step at a time and
// waits for a human where it must (the batch approval).
//   rank -> scan -> inspect -> estimate -> card -> awaiting_approval -> export -> track
//   npm run orbit             run until the campaign is tracking (Ctrl+C to stop)
//   npm run orbit:once        advance one step and exit
//   npm run orbit -- --new    drop the current campaign and start a fresh one (the fetch cache is kept)
// Code moves the stages; the explorer only chooses inside a stage. Where a model
// might do nothing, a code fallback keeps the campaign moving.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CONFIG } from "../config.js";
import { readJSON, writeJSON, readControl, ensureDataDir, FILES } from "../store.js";
import { hasModelAccess, SETTINGS_FILES } from "../settings.js";
import { connectOrbit } from "../mcp/client.js";
import { BudgetExceeded } from "../llm.js";
import { OFILES } from "./paths.js";
import { runExplorer, inspectRoof, proposeCard, answerAsk } from "./agents.js";
import { usesFixtures, replays } from "./sources.js";
import { RULES, count } from "./guards.js";
import { buildVisit, hasVisit } from "./visit-build.js";
import { PUBLIC_ORBIT } from "./paths.js";
import fs from "node:fs";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const db = () => readJSON(OFILES.db, {});

// One visit per step, for each card that is before a person or past them: waiting for approval,
// approved, or sent to print. So the roof can be flown over while the batch waits, at the desk and
// on the projector. A card that was rejected or blocked gets none, and the server stops listing
// the visit of a card rejected afterwards (visitIndex in http.js).
// Code only (register outlines, aerial photos, panels drawn by rule): no model call, no cost.
// A failure is logged and the campaign goes on; a roof is tried twice at most.
export const VISIT_FOR = ["awaiting_approval", "approved", "exported"];
export async function buildNextVisit(register, st, { build = buildVisit } = {}) {
  const now = db();
  const cards = (now.cards || []).filter((c) => VISIT_FOR.includes(c.status));
  if (!cards.length) return null;
  const say = (kind, summary, ref = "") => register.call("log_event", { kind, actor: "runner", summary: summary.slice(0, 280), ref });
  if (usesFixtures()) {
    if (st.attempts.visitsOffline) return null;
    st.attempts.visitsOffline = 1;
    await say("visit_not_built", `Rehearsal on fixtures: no visit is built for the ${count(cards.length, "card")}, because the tests' invented buildings have no register parts and no photos of their own.`);
    return "visits are not built offline";
  }
  for (const c of cards) {
    const r = (now.roofs || []).find((x) => x.id === c.roofId);
    const key = `visit:${c.roofId}`;
    if (!r || hasVisit(r.id) || fs.existsSync(path.join(PUBLIC_ORBIT, "visit", r.id, "visit.json")) || (st.attempts[key] || 0) >= 2) continue;
    st.attempts[key] = (st.attempts[key] || 0) + 1;
    try {
      const v = await build(r, { place: (now.places || []).find((p) => p.id === r.placeId) || null });
      await say("visit_built", `Visit built for ${r.ref}: ${v.parts} building parts around it and ${v.blocks} blocks of panels drawn by rule on about ${Math.round(v.drawnShare * 100)}% of the roof. No image model.`, r.id);
      return `visit built for ${r.ref}`;
    } catch (err) {
      await say("visit_failed", `No visit for ${r.ref}${st.attempts[key] < 2 ? " yet" : ""}: ${String(err.message).slice(0, 160)}`, r.id);
      return `visit not built for ${r.ref}`;
    }
  }
  return null;
}

// What a campaign does after a round of looks. Kept apart and pure so that every case has a test:
// a campaign is never left in "inspect" with nothing more it can do. `n` is the round of looks in
// this place, `passed` the roofs that passed so far, `here` whether roofs of this place still wait
// for a look, `looks` the looks made, `looksLeft` and `morePlaces` whether the caps allow more.
export function afterLooks({ n, passed, here, looks, looksLeft, morePlaces, batchAim = RULES.batchAim }) {
  if (passed >= batchAim || (passed && !looksLeft)) return { to: "estimate" };
  if (here && looksLeft && n < 3) return { to: "wait" };
  if (!passed && !looksLeft) return { to: "closed", note: `none of the ${looks} roofs looked at passed inspection` };
  if (passed) return looksLeft && morePlaces ? { to: "scan", note: `only ${count(passed, "roof")} passed inspection so far: one more place` } : { to: "estimate" };
  return { to: "scan", note: here ? "no roof here passed inspection in three rounds of looks: look elsewhere" : "no roof here passed inspection: look elsewhere" };
}

// The box on the desk and the projector: what a person typed waits in the console's file until the
// runner takes it, between two steps and during its pauses. Code refused what it must already (the
// register writes those with their reason); the rest goes to the agent, at most three at a time.
// A stop, a budget stop or a failure is said in place of an answer: nobody waits for nothing.
// Why the agent does nothing: the team stopped it, or nobody started it yet (a new install waits
// for a person to start it on the setup page; scripts/orbit-host.js writes that).
export const NOT_STARTED = "not started";
export const stoppedLine = (control = readControl()) => (control.note === NOT_STARTED ? "The agent is not started yet: the team starts it on the setup page." : "The team pressed stop: the agent answers nothing until it is released.");

// What the setup page asked of the runner. Only a new campaign so far: the campaign in force is
// copied whole into the archive (its register and its own log), its batch with it, unanswered;
// then the register starts a fresh one. A request made for a campaign that is no longer the one
// in force is not carried out. Runs whether or not the agent is stopped: it spends nothing.
export async function runCommand(register) {
  const cmd = readJSON(OFILES.command, null);
  if (!cmd?.id || readJSON(OFILES.commandDone, null)?.id === cmd.id) return null;
  const finish = (out) => (writeJSON(OFILES.commandDone, { id: cmd.id, kind: cmd.kind, askedAt: cmd.at, doneAt: new Date().toISOString(), ...out }), out);
  if (cmd.kind !== "new_campaign") return finish({ ok: false, note: `Unknown request: ${String(cmd.kind).slice(0, 40)}.` });
  const now = db();
  const old = now.campaign?.id || null;
  if ((cmd.replaces || null) !== old) return finish({ ok: false, note: `Not done: the request was for campaign ${cmd.replaces || "(none)"}, and ${old || "no campaign"} is in force now.` });
  let archived = null;
  if (old) {
    const dir = path.join(OFILES.archive, old);
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(OFILES.db, path.join(dir, "orbit.json"));
    const lines = fs.existsSync(OFILES.events) ? fs.readFileSync(OFILES.events, "utf8").split("\n").filter(Boolean) : [];
    const start = lines.findLastIndex((l) => {
      try {
        const e = JSON.parse(l);
        return e.kind === "campaign" && e.ref === old;
      } catch {
        return false;
      }
    });
    fs.writeFileSync(path.join(dir, "events.jsonl"), lines.length ? `${lines.slice(Math.max(0, start)).join("\n")}\n` : "");
    archived = old;
    const waiting = (now.approvals || []).filter((a) => a.status === "pending").length;
    await register.call("log_event", { kind: "campaign_archived", actor: "runner", summary: `The team started a new campaign from the setup page. Campaign ${old} is archived whole${waiting ? `, its ${count(waiting, "batch", "batches")} unanswered` : ""}.`, ref: old });
  }
  const made = await register.call("create_campaign", {});
  writeJSON(OFILES.runner, { campaignId: made.data.campaignId, attempts: {} });
  return finish({ ok: true, archived, campaignId: made.data.campaignId, note: archived ? `Campaign ${archived} archived; ${made.data.campaignId} started.` : `Campaign ${made.data.campaignId} started.` });
}

export async function answerAsks(register, { answer = answerAsk } = {}) {
  const got = await register.call("take_asks", {});
  const waiting = (got.data?.waiting || []).slice(0, 3);
  const meter = ({ model, usd, searches, agent }) => register.call("record_cost", { model, usd, searches: searches || 0, agent: agent || "explorer:ask", roofId: "" });
  for (const w of waiting) {
    const ask = { id: w.askId, text: w.text };
    if (readControl().killed) {
      await register.call("save_answer", { askId: ask.id, status: "stopped", answer: stoppedLine(), trail: [] });
      continue;
    }
    try {
      await answer({ register, meter, ask, shouldStop: () => !!readControl().killed });
    } catch (err) {
      const why = err instanceof BudgetExceeded ? `budget stop: ${err.message}` : `the agent failed: ${String(err.message).slice(0, 160)}`;
      await register.call("save_answer", { askId: ask.id, status: "failed", answer: why, trail: [] }).catch(() => {});
    }
  }
  return waiting.length;
}

export async function step(register) {
  const meter = ({ model, usd, searches, agent, roofId }) => register.call("record_cost", { model, usd, searches: searches || 0, agent: agent || "", roofId: roofId || "" });
  const log = (kind, summary) => register.call("log_event", { kind, actor: "runner", summary, ref: "" });
  const shouldStop = () => !!readControl().killed;
  await register.call("sync_decisions", {});
  const st = readJSON(OFILES.runner, { campaignId: null, attempts: {} });
  const c = db().campaign;
  if (!c) {
    const made = await register.call("create_campaign", {});
    writeJSON(OFILES.runner, { campaignId: made.data.campaignId, attempts: {} });
    return "created";
  }
  if (st.campaignId !== c.id) (st.campaignId = c.id), (st.attempts = {});
  // A campaign is never continued in another mode: a rehearsal must not turn into real cards.
  const dataOf = (fixtures, recorded) => (fixtures ? "fixture" : recorded ? "recorded" : "live");
  if (!!c.mock !== !!CONFIG.mockLLM || dataOf(c.fixtures, c.recorded) !== dataOf(usesFixtures(), replays())) return `this campaign was made with ${c.mock ? "mock" : "real"} models on ${dataOf(c.fixtures, c.recorded)} data; start a fresh one: "New campaign" on the setup page, or npm run orbit -- --new`;
  const tries = (k) => (st.attempts[k] = (st.attempts[k] || 0) + 1);
  const done = (r) => (writeJSON(OFILES.runner, st), r);
  // A stage that keeps failing stops the runner. It says so once in the public log, so the screens
  // show why nothing moves, and what to do.
  const gaveUp = async (stage, n, limit) => {
    if (n === limit + 1) await log("runner_stopped", `The runner stopped: ${limit} tries of the ${stage} stage gave nothing. A data source may not answer: run npm run orbit:smoke, then start a fresh campaign with npm run orbit -- --new.`);
    return done(`${stage} gave up`);
  };
  const explore = (stage) => runExplorer({ register, meter, stage, shouldStop });

  switch (c.stage) {
    case "rank": {
      const n = tries("rank");
      if (n > 3) return gaveUp("rank", n, 3);
      await explore("rank");
      if (db().campaign.stage === "rank") await register.call("rank_places", {}); // the ranking is code, not a model's choice
      return done("ranked");
    }
    case "scan": {
      const n = tries("scan");
      // Roofs that passed in an earlier place are never lost because a further place could not be read.
      const passed = (db().roofs || []).filter((r) => r.status === "inspected").length;
      const settle = async (note) => (passed ? ((await register.call("set_stage", { stage: "estimate", note: `${count(passed, "roof")} passed inspection; ${note}` })), done(`inspected: ${note}`)) : null);
      if (n > 4) return (await settle("no further place could be scanned")) || gaveUp("scan", n, 4);
      // A place a person asked for when the last campaign could no longer look: this campaign starts there.
      const asked = db().askedNext;
      const there = asked && (db().places || []).find((p) => p.id === asked.placeId && p.scannable && !p.scanned && !p.setAside);
      if (n === 1 && there) {
        const r = await register.call("go_look", { placeId: there.id, why: `A person asked for ${there.name} during the last campaign.` });
        if (!r.isError && db().campaign.stage === "inspect") return done(`scanned ${there.name}, which a person asked for`);
      }
      await explore("scan");
      if (db().campaign.stage === "scan" && n >= 2) {
        const next = (db().places || []).find((p) => p.scannable && !p.scanned && !p.setAside);
        if (!next || (db().places || []).filter((p) => p.scanned).length >= RULES.maxScansPerCampaign) {
          // The reason is the true one: either nothing is left, or the cap on places is reached.
          const why = next ? `the ${RULES.maxScansPerCampaign} places a campaign may scan are scanned` : "no place is left to scan";
          const settled = await settle(why);
          if (settled) return settled;
          await register.call("set_stage", { stage: "closed", note: `no roof passed inspection, and ${why}` });
          await log("campaign_closed", `Campaign closed with no card: no roof passed inspection, and ${why}.`);
          return done(`closed: no roof passed inspection, and ${why}`);
        }
        await register.call("scan_area", { placeId: next.id, why: "Runner fallback: the highest-ranked place that can be scanned." });
      }
      return done(db().campaign.stage === "inspect" ? "scanned" : "scan found no roofs yet");
    }
    case "inspect": {
      const n = tries("inspect");
      if (n > 3) return gaveUp("inspect", n, 3); // not reached while the stage can be set: round three always decides
      await explore("inspect");
      let roofs = db().roofs || [];
      if (!roofs.some((r) => r.inspection) && n >= 2) {
        for (const r of roofs.filter((x) => x.status === "candidate").sort((a, b) => b.areaM2 - a.areaM2).slice(0, 3)) await inspectRoof({ register, meter, roofId: r.id, why: "Runner fallback: largest candidate roofs." });
        roofs = db().roofs || [];
      }
      // A batch worth a person's time is RULES.batchAim roofs. With fewer passed so far, the
      // campaign first looks at the roofs of this place nobody looked at yet, then goes on to
      // one more place, while its caps on places and looks allow. Then it makes cards of what it has.
      // A place where three rounds of looks pass nothing is left for the next one, and a campaign
      // whose looks are spent with nothing passed is closed with that reason: it never just stops.
      const passed = roofs.filter((r) => r.status === "inspected").length;
      const looks = roofs.filter((r) => r.inspection).length;
      const places = db().places || [];
      const next = afterLooks({
        n, passed, looks,
        here: roofs.some((r) => r.status === "candidate"),
        looksLeft: looks < RULES.maxInspectionsPerCampaign,
        morePlaces: places.filter((p) => p.scanned).length < RULES.maxScansPerCampaign && places.some((p) => p.scannable && !p.scanned && !p.setAside),
      });
      if (next.to === "wait") return done(passed ? `${count(passed, "roof")} passed so far: looking at the rest of this place` : "inspecting");
      if (next.to === "estimate") return (await register.call("set_stage", { stage: "estimate", note: `${count(passed, "roof")} passed inspection` })), done("inspected");
      if (next.to === "closed") return (await register.call("set_stage", { stage: "closed", note: next.note })), (await log("campaign_closed", `Campaign closed with no card: ${next.note}.`)), done(`closed: ${next.note}`);
      st.attempts.scan = 0;
      st.attempts.inspect = 0;
      await register.call("set_stage", { stage: "scan", note: next.note });
      // The decision to go and look somewhere else is the campaign's own: it is said on the screens.
      await log("look_elsewhere", passed ? `Only ${passed} of the ${looks} roofs looked at so far ${passed === 1 ? "passes" : "pass"}: not yet a batch worth a person's time. On to one more place.` : `${next.note[0].toUpperCase()}${next.note.slice(1).replace(/: look elsewhere$/, "")}. On to one more place.`);
      return done(passed ? `${count(passed, "roof")} passed so far: on to one more place` : "no roof passed inspection: back to scan");
    }
    case "estimate": {
      for (const r of (db().roofs || []).filter((x) => x.status === "inspected")) await register.call("estimate", { roofId: r.id }); // code only, no model
      await register.call("set_stage", { stage: "card", note: "estimates computed in code" });
      return done("estimated");
    }
    case "card": {
      const n = tries("card");
      if (n > 3) return (await register.call("set_stage", { stage: "closed", note: "no card passed the checks" })), done("closed: no card passed the checks");
      await explore("card");
      let now = db();
      if (!now.cards.length && n >= 2) {
        for (const r of now.roofs.filter((x) => x.status === "estimated").sort((a, b) => b.estimate.kwp - a.estimate.kwp).slice(0, 3)) await proposeCard({ register, meter, roofId: r.id, why: "Runner fallback: largest estimated roofs." });
        now = db();
      }
      if (now.cards.some((x) => x.status === "proposed")) await register.call("request_approval", { note: "The explorer proposed these cards. Nothing is printed or exported until a human approves." });
      return done(db().campaign.stage === "awaiting_approval" ? "cards proposed: waiting for a human" : "no card yet");
    }
    case "awaiting_approval": {
      // While the batch waits for a person, the visits of its cards are built, one per step.
      const built = shouldStop() ? null : await buildNextVisit(register, st);
      return done(built ? `${built}; waiting for a human to approve the batch` : "waiting for a human to approve the batch");
    }
    case "export": {
      const r = await register.call("build_export", {});
      if (r.isError) return (await log("export_held", r.data.error)), (await register.call("set_stage", { stage: "track", note: "nothing exportable" })), done(`export held: ${r.data.error}`);
      return done(`exported ${count(r.data.exported, "card")} for print and post`);
    }
    case "track": {
      const built = shouldStop() ? null : await buildNextVisit(register, st); // "stop everything" stops this too
      if (built) return done(built);
      const visits = (db().roofs || []).reduce((s, r) => s + (r.visits || 0), 0);
      return done(`tracking: ${count(visits, "visit")} to roof pages`);
    }
    default:
      return done(`stage ${c.stage}: nothing to do`);
  }
}

async function main() {
  ensureDataDir();
  const once = process.argv.includes("--once");
  // Without a key the runner waits for one (a person adds it on the setup page): it does not stop.
  const needKey = () => !CONFIG.mockLLM && !hasModelAccess();
  if (once && needKey()) {
    console.error("No API key. Add it on the setup page (/setup) or as ANTHROPIC_API_KEY in .env, or rehearse offline with MOCK_LLM=1.");
    process.exit(1);
  }
  const register = await connectOrbit();
  if (process.argv.includes("--new")) {
    const made = await register.call("create_campaign", {});
    writeJSON(OFILES.runner, { campaignId: made.data.campaignId, attempts: {} });
  }
  const stop = async () => {
    await register.close().catch(() => {});
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
  // What a person can change while the runner waits: a question in the box, a request from the
  // setup page, the stop switch, the key. A pause ends early when any of them changes.
  const watched = [OFILES.asks, OFILES.command, FILES.control, SETTINGS_FILES.secrets];
  const stamp = () => watched.map((f) => {
    try {
      const s = fs.statSync(f);
      return `${s.size}:${s.mtimeMs}`;
    } catch {
      return "-";
    }
  }).join("|");
  const nap = async (ms) => {
    const was = stamp();
    for (let t = 0; t < ms && stamp() === was; t += 500) await sleep(500);
  };
  let saidNoKey = false;
  // The log says a state when it changes, and again every quarter of an hour while it holds: a
  // runner held at the batch for a day writes a few dozen lines, not one every 15 seconds.
  // Liveness is the heartbeat file, written on every turn.
  let said = { line: "", at: 0 };
  for (;;) {
    let result;
    const done = await runCommand(register).catch((err) => ({ ok: false, note: `the request failed: ${err.message}` }));
    if (done) console.log(`[orbit] setup request: ${done.note}`);
    if (needKey()) {
      result = "waiting for an API key: add it on the setup page";
      if (!saidNoKey) console.log("[orbit] No API key yet: add it on the setup page (/setup) or as ANTHROPIC_API_KEY in .env. The runner waits for it.");
      saidNoKey = true;
    } else {
      saidNoKey = false;
      await answerAsks(register).catch((err) => console.error(`[orbit] questions: ${err.message}`));
      const control = readControl();
      result = control.note === NOT_STARTED ? "paused: not started yet (setup page)" : "paused: kill switch";
      if (!control.killed) {
        try {
          result = await step(register);
        } catch (err) {
          result = err instanceof BudgetExceeded ? `budget stop: ${err.message}` : `error: ${err.message}`;
          await register.call("log_event", { kind: err instanceof BudgetExceeded ? "budget_stop" : "error", actor: "runner", summary: result.slice(0, 280), ref: "" }).catch(() => {});
        }
      }
    }
    writeJSON(OFILES.heartbeat, { at: new Date().toISOString(), pid: process.pid, status: result, stage: db().campaign?.stage || null, mock: CONFIG.mockLLM });
    const line = `[orbit] ${db().campaign?.stage || "-"}: ${result}`;
    if (line !== said.line || Date.now() - said.at >= 15 * 60_000) {
      console.log(line);
      said = { line, at: Date.now() };
    }
    if (once) break;
    // Idle states wait up to 15 s (a person's action wakes it at once); a step that did something,
    // such as a visit just built while the batch waits, goes on at once with the next one.
    await nap(/waiting|tracking|paused|gave up|budget|closed|nothing to do|start a fresh one/.test(result) && !/^visit built/.test(result) ? 15_000 : 1_000);
  }
  await register.close().catch(() => {});
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main().catch((e) => (console.error(e), process.exit(1)));
