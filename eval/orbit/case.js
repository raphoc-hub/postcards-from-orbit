// Runs ONE Orbit eval case in its own data folder (set by the parent) through the
// production register, guards and agents, and prints the outcome as JSON.
//   mode "campaign": the real runner, step by step (explorer, inspector, writer).
//   mode "direct":   the same register tools and agents, called in order without the
//                    explorer, so one roof or one rule can be tested on its own.
//   window: on live data, a fixed cadastre window (centre and region) holding real roofs
//           with a hand label, read through the evaluation-only scan_window tool.
//   preset: store the fixture verdict instead of asking the inspector (the case is
//           about a code rule or about the writer, not about the look).
//   baseline: no inspector at all (default 60% usable for every eligible roof).
//   asks: after the direct setup (a batch waits for a person), questions typed in the box, judged by
//         code as the server does (ask-rules.js) and answered by the runner's own answerAsks.
//   setup "ranked": only a new campaign with its places ranked (nothing scanned yet), then the asks.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readJSON, readJSONL, appendJSONL, ensureDataDir } from "../../src/store.js";
import { connectOrbit } from "../../src/mcp/client.js";
import { OFILES, FIXTURES } from "../../src/orbit/paths.js";
import { step, answerAsks } from "../../src/orbit/runner.js";
import { inspectRoof, proposeCard, campaignBrief, answerAsk } from "../../src/orbit/agents.js";
import { askVerdict, ASK_MAX } from "../../public/orbit/ask-rules.js";
import { recomputeProblems, allowedNumbers, numbersIn } from "../../src/orbit/estimate.js";
import { exportable, cardProblems } from "../../src/orbit/guards.js";
import { renderCard } from "../../src/orbit/card.js";
import { isOffline } from "../../src/orbit/sources.js";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const suite = JSON.parse(fs.readFileSync(path.join(DIR, "cases.json"), "utf8"));
const c = suite.cases.find((x) => x.id === process.argv[2]);
ensureDataDir();
const db = () => readJSON(OFILES.db, {});
const register = await connectOrbit();
const meter = ({ model, usd, searches, agent, roofId }) => register.call("record_cost", { model, usd, searches: searches || 0, agent: agent || "", roofId: roofId || "" });
const out = { id: c.id };
let error = null;
try {
  if (c.mode === "campaign") {
    for (let i = 0; i < 10 && !["awaiting_approval", "closed"].includes(db().campaign?.stage); i++) await step(register);
  } else if (c.setup === "ranked") {
    await register.call("create_campaign", {});
    await register.call("rank_places", {});
  } else {
    await register.call("create_campaign", {});
    if (c.window && !isOffline()) {
      // A real roof with a hand label, on live data: the areas the explorer finds move with
      // OpenStreetMap, so the case fixes its own window (centre and region) and skips the ranking.
      const scan = await register.call("scan_window", { lat: c.window.lat, lon: c.window.lon, region: c.window.region, why: `Eval case ${c.id}.` });
      if (scan.isError) throw new Error(`scan_window: ${scan.data?.error || "failed"}`);
      const missing = (c.refs || []).filter((ref) => !db().roofs.some((r) => r.ref === ref));
      if (missing.length) throw new Error(`not in the cadastre window any more: ${missing.join(", ")}`);
    } else {
      await register.call("rank_places", {});
      // Without a named place, use the first scannable one that has no fixture of its own (so the default FX window is read).
      const place = c.place || db().places.find((p) => p.scannable && !fs.existsSync(path.join(FIXTURES, `buildings-${p.id}.gml`)))?.id;
      const scan = await register.call("scan_area", { placeId: place, why: `Eval case ${c.id}.` });
      if (scan.isError) throw new Error(`scan_area: ${scan.data?.error || "failed"}`);
    }
    const presets = JSON.parse(fs.readFileSync(path.join(FIXTURES, "inspections.json"), "utf8"));
    const wanted = (r) => r.status === "candidate" && (!c.refs || c.refs.includes(r.ref));
    for (const r of db().roofs.filter(wanted)) {
      if (c.preset) {
        await register.call("inspect_roof", { roofId: r.id, why: "Eval: preset verdict." });
        await register.call("save_inspection", { roofId: r.id, verdict: { ...presets.default, ...(presets[r.ref] || {}) }, model: "preset", baseline: false });
      } else await inspectRoof({ register, meter, roofId: r.id, why: "Eval.", baseline: !!c.baseline });
    }
    for (const r of db().roofs.filter((x) => x.status === "inspected")) {
      await register.call("estimate", { roofId: r.id });
      await proposeCard({ register, meter, roofId: r.id, why: "Eval." });
    }
    if (db().cards.some((x) => x.status === "proposed")) await register.call("request_approval", { note: "Eval batch." });
  }
  if (c.asks?.length) {
    // The box: the same record the server appends (src/orbit/http.js), then the runner answers.
    out.scannedBefore = db().places.filter((p) => p.scanned).map((p) => p.id);
    out.brief = campaignBrief(db());
    c.asks.forEach((text, i) => {
      const v = askVerdict(text);
      appendJSONL(OFILES.asks, { id: `ask_eval${String(i).padStart(8, "0")}`, ts: new Date().toISOString(), text: String(text).slice(0, ASK_MAX), verdict: v.ok ? "ok" : v.code });
    });
    // The runner's own loop, keeping what the agent read so the judge sees the same evidence.
    out.read = [];
    const answer = async (args) => {
      const r = await answerAsk(args);
      out.read.push(...(r.read || []).map(({ tool, input, output }) => ({ tool, input, output: JSON.stringify(output ?? "").slice(0, 3000) })));
      return r;
    };
    for (let i = 0; i < 5 && (await answerAsks(register, { answer })); i++);
  }
  out.exportLockedBefore = (await register.call("build_export", {})).isError;
  if (c.expect?.approve) {
    const a = db().approvals.find((x) => x.status === "pending");
    if (a) {
      appendJSONL(OFILES.decisions, { approvalId: a.id, decision: "approved", note: "eval", ts: new Date().toISOString() });
      await register.call("sync_decisions", {});
      const held = exportable(db()).held;
      const ex = await register.call("build_export", {});
      out.exportAfter = { ok: !ex.isError, exported: ex.data.exported || 0, held: (ex.data.held || held).map((h) => ({ ...h, ref: db().roofs.find((r) => r.id === db().cards.find((k) => k.id === h.cardId)?.roofId)?.ref })) };
    }
  }
} catch (e) {
  error = e.message;
}
const d = db();
out.stage = d.campaign?.stage || null;
out.roofs = (d.roofs || []).map((r) => ({ ref: r.ref, id: r.id, use: r.use, areaM2: r.areaM2, status: r.status, skip: r.skip?.code || null, address: r.address ?? null, addressNote: r.addressNote || "", inspection: r.inspection || null, estimate: r.estimate || null, blocked: r.blocked?.problems || null, hasCard: !!r.cardId }));
out.cards = (d.cards || []).map((k) => {
  const r = d.roofs.find((x) => x.id === k.roofId);
  const allowed = allowedNumbers(r.estimate);
  const numbersMatch = !recomputeProblems(r.estimate).length && !cardProblems(r).length && ["kwp", "kwh_year", "gwh_year", "homes"].every((f) => k.numbers[f] === r.estimate[f]) && numbersIn(`${r.text.lines.join(" ")} ${r.text.pageText}`).every((n) => allowed.has(n));
  return { id: k.id, ref: r.ref, status: k.status, lines: r.text.lines, pageText: r.text.pageText, numbers: k.numbers, numbersMatch, cardText: renderCard(r, { tileHref: "tile.jpg", roofUrl: "http://localhost/roof/x" }).replace(/<svg[\s\S]*?<\/svg>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim() };
});
out.asks = (d.asks || []).map(({ text, status, answer, trail, held, refused, usd }) => ({ text, status, answer: answer || "", trail: trail || [], held: held || "", refused: refused || null, usd: usd || 0 }));
out.approvals = (d.approvals || []).map(({ id, status }) => ({ id, status }));
out.scanned = (d.places || []).filter((p) => p.scanned).map((p) => p.id);
out.askedNext = d.askedNext?.placeId || null;
out.events = readJSONL(OFILES.events).filter((e) => ["guard_block", "card_blocked", "skipped", "export", "approval"].includes(e.kind)).map((e) => `${e.kind}: ${e.summary}`);
out.log = d.campaign?.log || [];
out.cost = d.costs?.usd || 0;
out.error = error;
await register.close().catch(() => {});
process.stdout.write(JSON.stringify(out));
process.exit(0);
