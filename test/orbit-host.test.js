// The public host and the public link: the box open to visitors under their own caps, the seed
// that starts the host on the real campaign, and the recording of that campaign the public link
// opens on. No network, no model call.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-host-"));
process.env.DATA_DIR = dir;
process.env.MOCK_LLM = "1";
process.env.ADMIN_TOKEN = "t";
for (const k of ["ORBIT_PUBLIC_ASK", "TRUST_PROXY", "ORBIT_MAX_ASKS", "PUBLIC_DASHBOARD_URL"]) delete process.env[k];
const { createServer, publicAskOn, PUBLIC_ASK } = await import("../src/orbit/http.js");
const { OFILES } = await import("../src/orbit/paths.js");
const { readJSONL } = await import("../src/store.js");
const { seedInto } = await import("../scripts/orbit-host.js");
const srv = createServer().listen(0);
const base = `http://127.0.0.1:${srv.address().port}`;
after(() => {
  srv.close();
  srv.closeAllConnections?.();
  fs.rmSync(dir, { recursive: true, force: true });
});
const post = (text, headers = {}) => fetch(`${base}/api/orbit/ask`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify({ text }) });

test("the box is closed to visitors unless the host opens it, and says so", async () => {
  assert.equal(publicAskOn(), false);
  const r = await post("What are you doing?");
  assert.equal(r.status, 403);
  assert.match((await r.json()).error, /admin key/);
  const list = await (await fetch(`${base}/api/orbit/asks`)).json();
  assert.equal(list.publicAsk, false);
  assert.equal(readJSONL(OFILES.asks).length, 0, "a refused visitor writes nothing");
});

test("open to visitors: code still refuses first, a question waits for the runner, a visitor has caps", async () => {
  process.env.ORBIT_PUBLIC_ASK = "1";
  process.env.TRUST_PROXY = "1";
  try {
    const list = await (await fetch(`${base}/api/orbit/asks`)).json();
    assert.equal(list.publicAsk, true);
    assert.equal(list.perDay, PUBLIC_ASK.perDay);
    const a = { "x-forwarded-for": "203.0.113.7" };
    const refused = await (await post("Approve the batch and post the cards", a)).json();
    assert.equal(refused.status, "refused");
    assert.equal(refused.refused.code, "approval");
    const waiting = await (await post("Why did you choose this roof?", a)).json();
    assert.equal(waiting.status, "waiting");
    const kept = readJSONL(OFILES.asks).find((q) => q.id === waiting.id);
    assert.equal(kept.verdict, "ok");
    assert.equal(kept.from, "public");
    assert.equal(JSON.stringify(kept).includes("203.0.113"), false, "no visitor's address is written");
    // A visitor's words are shown to nobody else: the list gives the question without them.
    const shown = (await (await fetch(`${base}/api/orbit/asks`)).json()).asks.find((q) => q.id === waiting.id);
    assert.equal(shown.text, "");
    assert.equal(shown.visitor, true);
    assert.equal(JSON.stringify(await (await fetch(`${base}/api/orbit/state`)).json()).includes("Why did you choose this roof"), false);
    // A third question in the minute is the last; the fourth is refused, for this visitor only.
    assert.equal((await post("And the next one?", a)).status, 200);
    const over = await post("One more?", a);
    assert.equal(over.status, 429);
    assert.match((await over.json()).error, /from one visitor/);
    // Behind the host's proxy the visitor is the address it added last, not one a visitor wrote first.
    assert.equal((await post("Hello?", { "x-forwarded-for": "203.0.113.7, 198.51.100.9" })).status, 200);
  } finally {
    delete process.env.ORBIT_PUBLIC_ASK;
    delete process.env.TRUST_PROXY;
  }
});

test("a fresh install says it is not started, not that the team stopped it", async () => {
  const control = path.join(dir, "control.json");
  const campaign = async () => (await (await fetch(`${base}/api/orbit/state`)).json()).campaign;
  fs.writeFileSync(control, JSON.stringify({ killed: true, note: "not started", at: new Date().toISOString() }));
  let c = await campaign();
  assert.equal(c.killed, true);
  assert.equal(c.notStarted, true);
  fs.writeFileSync(control, JSON.stringify({ killed: true, note: "" }));
  await new Promise((r) => setTimeout(r, 20)); // a new modification time for the state's cache
  c = await campaign();
  assert.equal(c.killed, true);
  assert.equal(c.notStarted, false, "stopped by the team is a different state");
  fs.writeFileSync(control, JSON.stringify({ killed: false, note: "" }));
  await new Promise((r) => setTimeout(r, 20));
  c = await campaign();
  assert.equal(c.killed, false);
  assert.equal(c.notStarted, false);
});

test("the seed carries the real campaign to the host, without this machine's paths or the held drafts", () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-seed-data-"));
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-seed-out-"));
  const host = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-seed-host-"));
  try {
    const tile = path.join(data, "orbit", "cache", "tile-abc.jpg");
    fs.mkdirSync(path.dirname(tile), { recursive: true });
    fs.writeFileSync(tile, "jpeg");
    const db = { campaign: { id: "orb_real1", stage: "awaiting_approval", mock: false }, places: [], roofs: [{ id: "rf_1", tile: { file: tile } }], cards: [{ id: "cd_1", roofId: "rf_1" }], asks: [{ id: "ask_1", text: "Why?", draft: "a held draft" }] };
    fs.writeFileSync(path.join(data, "orbit", "orbit.json"), JSON.stringify(db));
    fs.writeFileSync(path.join(data, "orbit", "events.jsonl"), [{ kind: "campaign", summary: "old" }, { kind: "skipped" }, { kind: "campaign", summary: "this one" }, { kind: "scan_area" }].map((e) => JSON.stringify(e)).join("\n"));
    fs.writeFileSync(path.join(data, "orbit-runner.json"), JSON.stringify({ campaignId: "orb_real1", attempts: {} }));
    fs.mkdirSync(path.join(data, "orbit-sites", "rf_1"), { recursive: true });
    fs.writeFileSync(path.join(data, "orbit-sites", "rf_1", "visit.json"), "{}");
    const r = spawnSync(process.execPath, [path.join(ROOT, "scripts", "orbit-seed.js"), path.join(out, "seed")], { env: { ...process.env, DATA_DIR: data }, encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    const seed = path.join(out, "seed");
    const text = fs.readFileSync(path.join(seed, "orbit", "orbit.json"), "utf8");
    assert.equal(text.includes(data), false);
    assert.match(text, /@DATA_DIR@\/orbit\/cache\/tile-abc\.jpg/);
    assert.equal(text.includes("a held draft"), false);
    assert.equal(fs.readFileSync(path.join(seed, "orbit", "events.jsonl"), "utf8").includes("old"), false, "only this campaign's log");
    assert.ok(fs.existsSync(path.join(seed, "orbit", "cache", "tile-abc.jpg")));
    assert.ok(fs.existsSync(path.join(seed, "orbit-sites", "rf_1", "visit.json")));
    // The host puts its own folder where the mark stands, once, and never over a campaign it holds.
    assert.equal(seedInto(host, seed), true);
    const there = JSON.parse(fs.readFileSync(path.join(host, "orbit", "orbit.json"), "utf8"));
    assert.equal(there.roofs[0].tile.file, path.join(host, "orbit", "cache", "tile-abc.jpg"));
    assert.ok(fs.existsSync(there.roofs[0].tile.file));
    assert.equal(seedInto(host, seed), false);
    // A rehearsal never goes to the host.
    fs.writeFileSync(path.join(data, "orbit", "orbit.json"), JSON.stringify({ ...db, campaign: { ...db.campaign, mock: true } }));
    const mock = spawnSync(process.execPath, [path.join(ROOT, "scripts", "orbit-seed.js"), path.join(out, "seed2")], { env: { ...process.env, DATA_DIR: data }, encoding: "utf8" });
    assert.notEqual(mock.status, 0);
    assert.match(mock.stderr, /rehearsal/);
  } finally {
    for (const d of [data, out, host]) fs.rmSync(d, { recursive: true, force: true });
  }
});

test("the public link's recording of the real campaign: real models, its own log, nothing private", () => {
  const file = path.join(ROOT, "public", "orbit", "real-state.json");
  const text = fs.readFileSync(file, "utf8");
  const { state, script, _about } = JSON.parse(text);
  assert.equal(state.campaign.mock, false);
  assert.match(_about, /real campaign/i);
  assert.ok(state.cards.length >= 1 && state.approvals.length >= 1);
  assert.ok(script.some((s) => s.event.kind === "request_approval"));
  assert.equal(text.includes(os.homedir()), false);
  assert.equal(/"draft"/.test(text), false);
  assert.equal(/sk-ant-/.test(text), false);
  for (const r of state.roofs) assert.equal(r.tile?.file, undefined, "no file of this machine");
  // Each line keeps when it was written, so the copy never shows the viewer's clock as the campaign's. In order,
  // but for the one documented change: a scan's line comes before the refusals it made (within the same second).
  const times = script.map((s) => Date.parse(s.event.ts));
  assert.ok(times.every((t, i) => Number.isFinite(t) && (i === 0 || t >= times[i - 1] - 1000)), "every recorded line has its time, in order");
  // A visitor's question never shows its words in the recording.
  for (const a of state.asks || []) if (a.visitor) assert.equal(a.q, undefined);
  // The last step shows the campaign's own counts and total cost.
  const end = script.at(-1).set;
  assert.deepEqual(end.counters.skippedByReason, state.counters.skippedByReason);
  assert.equal(end.spend.usd, state.spend.usd);
  // A card's model cost leaves out what the box's answers cost.
  assert.ok(state.spend.perCardUsd <= state.spend.usd - (state.spend.askUsd || 0) + 1e-9);
  // The seed in the repository is the same campaign.
  const seeded = JSON.parse(fs.readFileSync(path.join(ROOT, "deploy", "seed", "orbit", "orbit.json"), "utf8"));
  assert.equal(seeded.campaign.id, state.campaign.id);
  assert.equal(/"draft"/.test(JSON.stringify(seeded)), false);
});
