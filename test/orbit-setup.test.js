// The setup page (/setup): a client plugs in their own key and runs the whole system. The key is
// checked before it is kept, kept readable by this user only and never sent back; the limits are
// checked as a whole and take effect at once in every process; the agent cannot start without a
// key; a new campaign needs the id of the one it archives; the runner carries it out and keeps the
// old one whole. No network, no model call: the checks of the key and of the sources run on stand-ins.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-setup-"));
process.env.DATA_DIR = dir;
process.env.ADMIN_TOKEN = "admin-t";
for (const k of ["MOCK_LLM", "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "ORBIT_PUBLIC_ASK", "BUDGET_USD", "DAILY_BUDGET_USD", "RESERVE_USD", "ORBIT_MAX_CARDS", "ORBIT_MAX_ASKS", "ORBIT_OFFLINE"]) delete process.env[k];
const { createServer } = await import("../src/orbit/http.js");
const settings = await import("../src/settings.js");
const { setModelLister, setSourceGetter, SOURCE_CHECKS, modelsUsed } = await import("../src/orbit/setup.js");
const { CONFIG } = await import("../src/config.js");
const { RULES } = await import("../src/orbit/guards.js");
const { OFILES } = await import("../src/orbit/paths.js");
const { runCommand, stoppedLine } = await import("../src/orbit/runner.js");
const { holdNewInstall, adminKeyOf, seedInto, SEEDING } = await import("../scripts/orbit-host.js");

const srv = createServer().listen(0);
const base = `http://127.0.0.1:${srv.address().port}`;
after(() => {
  srv.close();
  srv.closeAllConnections?.();
  fs.rmSync(dir, { recursive: true, force: true });
});
const call = async (method, p, body, token = "admin-t") => {
  const r = await fetch(`${base}${p}`, { method, headers: { "content-type": "application/json", ...(token ? { "x-admin-token": token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: r.status, data: await r.json().catch(() => ({})), text: "" };
};
const KEY = `sk-ant-api03-${"A".repeat(40)}wxyz`;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test("the setup page is served, and its API answers only with the admin key", async () => {
  const page = await fetch(`${base}/setup`);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Anthropic API key/);
  assert.equal((await call("GET", "/api/admin/orbit/setup", undefined, "")).status, 401);
  assert.equal((await call("GET", "/api/admin/orbit/setup", undefined, "wrong")).status, 401);
  const s = await call("GET", "/api/admin/orbit/setup");
  assert.equal(s.status, 200);
  assert.equal(s.data.key.present, false);
  assert.equal(s.data.next.step, "key", "the first thing to do is the key");
  assert.deepEqual(s.data.models.used, modelsUsed());
});

test("without a key the agent cannot be started, and a question is not kept", async () => {
  const r = await call("POST", "/api/admin/orbit/setup/start", { start: true });
  assert.equal(r.status, 409);
  assert.match(r.data.error, /API key first/);
  // The desk's switch says the same.
  assert.equal((await call("POST", "/api/admin/orbit/control", { killed: false })).status, 409);
  const ask = await call("POST", "/api/admin/orbit/ask", { text: "What are you doing?" });
  assert.equal(ask.status, 503);
  assert.match(ask.data.error, /no API key yet/);
  assert.equal(fs.existsSync(OFILES.asks), false, "nothing written");
});

test("a key is checked with Anthropic before it is kept: refused, cut short or unreachable keys are not saved", async () => {
  setModelLister(async () => {
    throw Object.assign(new Error("invalid x-api-key"), { status: 401 });
  });
  const refused = await call("POST", "/api/admin/orbit/setup/key", { key: KEY });
  assert.equal(refused.status, 400);
  assert.equal(refused.data.saved, false);
  assert.match(refused.data.error, /refused this key/);
  assert.equal(fs.existsSync(settings.SETTINGS_FILES.secrets), false);
  setModelLister(async () => {
    throw new Error("getaddrinfo ENOTFOUND api.anthropic.com");
  });
  const away = await call("POST", "/api/admin/orbit/setup/key", { key: KEY });
  assert.equal(away.status, 400);
  assert.match(away.data.error, /could not be reached/);
  // Not the shape of a key: never sent anywhere.
  let asked = 0;
  setModelLister(async () => (asked++, []));
  for (const bad of ["hello", "sk-ant-short", `${KEY} `.repeat(2), `sk-ant-${"a".repeat(30)}<script>`]) assert.equal((await call("POST", "/api/admin/orbit/setup/key", { key: bad })).status, 400);
  assert.equal(asked, 0);
  assert.equal(fs.existsSync(settings.SETTINGS_FILES.secrets), false);
});

test("a good key is kept readable by this user only, used at once, and never sent back", async () => {
  setModelLister(async (key) => (assert.equal(key, KEY), [...modelsUsed(), "claude-other"]));
  const r = await call("POST", "/api/admin/orbit/setup/key", { key: KEY });
  assert.equal(r.status, 200);
  assert.equal(r.data.saved, true);
  assert.equal(r.data.check.ok, true);
  assert.equal(r.data.key.endsWith, "wxyz");
  assert.equal(JSON.stringify(r.data).includes(KEY), false, "the key never comes back");
  assert.equal(fs.statSync(settings.SETTINGS_FILES.secrets).mode & 0o777, 0o600);
  assert.equal(settings.apiKey(), KEY);
  const s = await call("GET", "/api/admin/orbit/setup");
  assert.equal(JSON.stringify(s.data).includes(KEY), false);
  assert.equal(s.data.key.source, "setup");
  assert.equal(s.data.key.check.ok, true);
  // A key saved here wins over the environment's; removing it gives the environment's back.
  process.env.ANTHROPIC_API_KEY = `sk-ant-api03-${"E".repeat(40)}envk`;
  try {
    assert.equal(settings.apiKey(), KEY);
    const gone = await call("DELETE", "/api/admin/orbit/setup/key");
    assert.equal(gone.status, 200);
    assert.equal(gone.data.key.source, "environment");
    assert.equal(gone.data.key.endsWith, "envk");
    assert.equal(gone.data.key.check, null, "the check of another key is not shown for this one");
  } finally {
    delete process.env.ANTHROPIC_API_KEY;
  }
  assert.equal(settings.apiKey(), "");
  await call("POST", "/api/admin/orbit/setup/key", { key: KEY });
  // A key that works but lacks a model the system calls is kept, and says what is missing.
  setModelLister(async () => ["claude-other"]);
  const check = await call("POST", "/api/admin/orbit/setup/key/check", {});
  assert.equal(check.data.check.ok, false);
  assert.match(check.data.check.note, /not open to it/);
  assert.equal((await call("GET", "/api/admin/orbit/setup")).data.next.step, "key");
  setModelLister(async () => modelsUsed());
  await call("POST", "/api/admin/orbit/setup/key/check", {});
});

test("limits: this page, then the environment, then the default; checked as a whole; in force at once", async () => {
  assert.equal(CONFIG.budget.totalUsd, 9);
  process.env.BUDGET_USD = "4";
  assert.equal(CONFIG.budget.totalUsd, 4, "the environment over the default");
  const bad = await call("POST", "/api/admin/orbit/setup/limits", { limits: { dailyUsd: 50 } });
  assert.equal(bad.status, 400);
  assert.match(bad.data.error, /daily budget cannot be more than the total/);
  assert.equal((await call("POST", "/api/admin/orbit/setup/limits", { limits: { reserveUsd: 4 } })).status, 400, "a reserve as large as the budget");
  assert.equal((await call("POST", "/api/admin/orbit/setup/limits", { limits: { maxCards: 2.5 } })).status, 400);
  assert.equal((await call("POST", "/api/admin/orbit/setup/limits", { limits: { maxCards: "lots" } })).status, 400);
  assert.equal((await call("POST", "/api/admin/orbit/setup/limits", { limits: { secret: 1 } })).status, 400);
  const ok = await call("POST", "/api/admin/orbit/setup/limits", { limits: { budgetUsd: 20, dailyUsd: 3, maxCards: 5, maxAsks: 7 } });
  assert.equal(ok.status, 200);
  await wait(1100); // each process reads the file at most once a second
  assert.equal(CONFIG.budget.totalUsd, 20, "this page over the environment");
  assert.equal(CONFIG.budget.dailyUsd, 3);
  assert.equal(RULES.maxCardsPerCampaign, 5);
  assert.equal(RULES.maxAsksPerDay, 7);
  const s = (await call("GET", "/api/admin/orbit/setup")).data;
  assert.equal(s.limits.budgetUsd.source, "setup");
  assert.equal(s.limits.reserveUsd.source, "default");
  const reset = await call("POST", "/api/admin/orbit/setup/limits", { reset: ["budgetUsd", "dailyUsd", "maxCards", "maxAsks"] });
  assert.equal(reset.status, 200);
  await wait(1100);
  assert.equal(CONFIG.budget.totalUsd, 4);
  assert.equal(RULES.maxCardsPerCampaign, 12);
  delete process.env.BUDGET_USD;
});

test("the box can be opened to visitors from the page, and closed again", async () => {
  const asks = async () => (await (await fetch(`${base}/api/orbit/asks`)).json()).publicAsk;
  assert.equal(await asks(), false);
  await call("POST", "/api/admin/orbit/setup/public-ask", { on: true });
  await wait(1100);
  assert.equal(await asks(), true);
  const r = await fetch(`${base}/api/orbit/ask`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: "Why this roof?" }) });
  assert.equal(r.status, 200);
  await call("POST", "/api/admin/orbit/setup/public-ask", { on: false });
  await wait(1100);
  assert.equal(await asks(), false);
});

test("the sources are each asked once, live, and a wrong answer is told apart from no answer", async () => {
  const seen = [];
  setSourceGetter(async (url) => {
    seen.push(new URL(url).host);
    if (url.includes("pvgis") || url.includes("re.jrc")) throw new Error("re.jrc.ec.europa.eu timed out after 15000 ms");
    if (url.includes("REQUEST=GetMap")) return { buf: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]) };
    if (url.includes("overpass")) return { buf: Buffer.from("Connected as: 1\n2 slots available now.") };
    if (url.includes("nominatim")) return { buf: Buffer.from('{"status":0,"message":"OK"}') };
    if (url.includes("earth-search")) return { buf: Buffer.from('{"stac_version":"1.0.0"}') };
    if (url.includes("wfsAD")) return { buf: Buffer.from("<html>Service unavailable</html>") };
    return { buf: Buffer.from("<wfs:FeatureCollection><bu:Building/></wfs:FeatureCollection>") };
  });
  const r = await call("POST", "/api/admin/orbit/setup/sources", {});
  assert.equal(r.status, 200);
  assert.equal(r.data.rows.length, SOURCE_CHECKS.length);
  assert.equal(seen.length, SOURCE_CHECKS.length);
  const row = (id) => r.data.rows.find((x) => x.id === id);
  assert.equal(row("cadastre").ok, true);
  assert.equal(row("icgc").ok, true);
  assert.equal(row("pvgis").ok, false);
  assert.match(row("pvgis").note, /timed out/);
  assert.equal(row("address").ok, false);
  assert.match(row("address").note, /not with what the system reads/);
  assert.match(r.data.note, /2 of 9 sources do not answer/);
  assert.equal((await call("POST", "/api/admin/orbit/setup/sources", {})).status, 200);
  assert.equal((await call("POST", "/api/admin/orbit/setup/sources", {})).status, 429, "not hammered");
  assert.equal((await call("GET", "/api/admin/orbit/setup")).data.sources.rows.length, SOURCE_CHECKS.length);
});

test("with a key the agent starts and stops; a new install waits for a person to start it", async () => {
  assert.equal(holdNewInstall(dir, true), true);
  assert.equal(holdNewInstall(dir, true), false, "never over a switch already there");
  const s = (await call("GET", "/api/admin/orbit/setup")).data;
  assert.equal(s.agent.notStarted, true);
  assert.match(stoppedLine(), /not started yet/);
  const on = await call("POST", "/api/admin/orbit/setup/start", { start: true });
  assert.equal(on.status, 200);
  assert.equal(on.data.control.killed, false);
  assert.match(stoppedLine({ killed: true }), /pressed stop/);
  const off = await call("POST", "/api/admin/orbit/setup/start", { start: false });
  assert.equal(off.data.control.killed, true);
});

test("a new campaign: asked with the id of the one it archives, carried out by the runner, the old one kept whole", async () => {
  fs.mkdirSync(path.dirname(OFILES.db), { recursive: true });
  fs.writeFileSync(OFILES.db, JSON.stringify({ campaign: { id: "orb_old1", stage: "awaiting_approval" }, places: [], roofs: [], cards: [{ id: "cd_1" }], approvals: [{ id: "apr_1", status: "pending" }] }));
  fs.writeFileSync(OFILES.events, [{ kind: "campaign", ref: "orb_before" }, { kind: "x" }, { kind: "campaign", ref: "orb_old1" }, { kind: "request_approval" }].map((e) => JSON.stringify(e)).join("\n") + "\n");
  assert.equal((await call("POST", "/api/admin/orbit/setup/new-campaign", {})).status, 400);
  assert.equal((await call("POST", "/api/admin/orbit/setup/new-campaign", { confirm: "orb_other" })).status, 400);
  const asked = await call("POST", "/api/admin/orbit/setup/new-campaign", { confirm: "orb_old1" });
  assert.equal(asked.status, 200);
  assert.equal(asked.data.command.replaces, "orb_old1");
  assert.equal((await call("POST", "/api/admin/orbit/setup/new-campaign", { confirm: "orb_old1" })).status, 409, "one request at a time");
  const calls = [];
  const register = { call: async (name, args) => (calls.push([name, args]), name === "create_campaign" ? { data: { campaignId: "orb_new1" } } : { data: {} }) };
  const done = await runCommand(register);
  assert.equal(done.ok, true);
  assert.equal(done.archived, "orb_old1");
  assert.deepEqual(calls.map((c) => c[0]), ["log_event", "create_campaign"]);
  assert.match(calls[0][1].summary, /1 batch unanswered/);
  const kept = JSON.parse(fs.readFileSync(path.join(OFILES.archive, "orb_old1", "orbit.json"), "utf8"));
  assert.equal(kept.campaign.id, "orb_old1");
  assert.equal(kept.approvals[0].status, "pending", "archived as it was");
  const log = fs.readFileSync(path.join(OFILES.archive, "orb_old1", "events.jsonl"), "utf8");
  assert.equal(log.includes("orb_before"), false, "only that campaign's own log");
  assert.equal(JSON.parse(fs.readFileSync(OFILES.runner, "utf8")).campaignId, "orb_new1");
  assert.equal(await runCommand(register), null, "carried out once");
  const s = (await call("GET", "/api/admin/orbit/setup")).data;
  assert.equal(s.command.pending, null);
  assert.equal(s.command.last.ok, true);
  assert.deepEqual(s.archive, ["orb_old1"]);
  // A request made for a campaign that is no longer in force is not carried out.
  fs.writeFileSync(OFILES.command, JSON.stringify({ id: "cmd_stale", kind: "new_campaign", replaces: "orb_gone", at: new Date().toISOString() }));
  const stale = await runCommand(register);
  assert.equal(stale.ok, false);
  assert.match(stale.note, /orb_gone/);
});

test("a malformed address is a bad request, and the server stays up", async () => {
  const net = await import("node:net");
  const raw = (line) =>
    new Promise((resolve) => {
      const sock = net.connect(srv.address().port, "127.0.0.1", () => sock.write(`GET ${line} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`));
      let out = "";
      sock.on("data", (d) => (out += d));
      sock.on("end", () => resolve(out));
      sock.on("error", () => resolve(out));
    });
  for (const bad of ["//", "/\\"]) assert.match(await raw(bad), /^HTTP\/1\.1 (400|404)/);
  assert.equal((await fetch(`${base}/healthz`)).status, 200);
});

test("the host: an admin key made once and kept, and a copy of the seed cut short is made again whole", () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-host2-"));
  const seed = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-seed2-"));
  try {
    const a = adminKeyOf(data, {});
    assert.equal(a.made, true);
    assert.equal(fs.statSync(path.join(data, "admin-token.txt")).mode & 0o777, 0o600);
    assert.equal(adminKeyOf(data, {}).token, a.token);
    assert.equal(adminKeyOf(data, {}).made, false);
    assert.equal(adminKeyOf(data, { ADMIN_TOKEN: "mine" }).token, "mine");
    fs.mkdirSync(path.join(seed, "orbit"), { recursive: true });
    fs.writeFileSync(path.join(seed, "orbit", "orbit.json"), JSON.stringify({ campaign: { id: "orb_s" } }));
    fs.writeFileSync(path.join(seed, "orbit", "photo.jpg"), "jpeg");
    // A copy cut short: the register is there, the mark too, the photo is not.
    fs.mkdirSync(path.join(data, "orbit"), { recursive: true });
    fs.writeFileSync(path.join(data, "orbit", "orbit.json"), "{}");
    fs.writeFileSync(path.join(data, SEEDING), "");
    assert.equal(seedInto(data, seed), true);
    assert.ok(fs.existsSync(path.join(data, "orbit", "photo.jpg")));
    assert.equal(fs.existsSync(path.join(data, SEEDING)), false);
    assert.equal(seedInto(data, seed), false);
  } finally {
    for (const d of [data, seed]) fs.rmSync(d, { recursive: true, force: true });
  }
});
