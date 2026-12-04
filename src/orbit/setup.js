// The setup page's side of the server (/setup): everything a client needs to run the system on
// their own key. What is in force, where each value comes from, a check of the key that costs
// nothing (the list of models), a check of every public data source, the limits, and the
// requests only the runner may carry out (a new campaign). Admin only: src/orbit/http.js asks
// for the admin token before it calls anything here. The key itself is never sent back.
import fs from "node:fs";
import crypto from "node:crypto";
import Anthropic from "@anthropic-ai/sdk";
import { CONFIG } from "../config.js";
import { readJSON, writeJSON, readControl, FILES } from "../store.js";
import { LIMITS, limit, limitSource, keyInfo, apiKey, saveKeyCheck, publicAskSetting, hasModelAccess } from "../settings.js";
import { OFILES } from "./paths.js";
import { RULES } from "./guards.js";
import { MODELS, orbitSpend } from "./agents.js";
import { httpGet, isOffline } from "./sources.js";
import { activeRegions } from "./places.js";
import { wfsBuildingByRefUrl, wfsAddressByRefUrl, wfsPlotsUrl, wmsTileUrl, pvgisUrl, bboxAround, STAC_SEARCH } from "./geo.js";

// The defaults of each limit, the same as in src/config.js and src/orbit/guards.js.
const DEFAULTS = { budgetUsd: 9, dailyUsd: 2.2, reserveUsd: 1, maxCards: 12, maxAsks: 25 };
export const limitsInForce = () => Object.fromEntries(Object.keys(LIMITS).map((k) => [k, limit(k, DEFAULTS[k])]));

// ---------- the key ----------
// Asks Anthropic for the list of models with this key: it costs nothing and says whether the key
// is accepted, and whether the models the system calls are open to it. Never throws.
async function listModels(key) {
  const client = new Anthropic({ apiKey: key, maxRetries: 0, timeout: 15_000 });
  const ids = [];
  for await (const m of client.models.list({ limit: 100 })) {
    ids.push(m.id);
    if (ids.length >= 300) break;
  }
  return ids;
}
let lister = listModels;
// The tests put a stand-in here: no test calls Anthropic.
export const setModelLister = (fn) => (lister = fn || listModels);

export const modelsUsed = () => [...new Set([MODELS.explorer, MODELS.inspector, MODELS.writer])];
export async function checkKey(key) {
  const started = Date.now();
  try {
    const ids = await lister(key);
    const missing = modelsUsed().filter((m) => !ids.includes(m));
    return {
      ok: !missing.length,
      reached: true,
      ms: Date.now() - started,
      modelsOpen: ids.length,
      missing,
      note: missing.length ? `The key works, but ${missing.join(", ")} ${missing.length === 1 ? "is" : "are"} not open to it: the agent would fail at that step. Ask the key's owner to open ${missing.length === 1 ? "it" : "them"}, or set ORBIT_EXPLORER_MODEL, ORBIT_INSPECTOR_MODEL and ORBIT_WRITER_MODEL.` : `The key works, and the ${modelsUsed().length} models the system calls are open to it.`,
    };
  } catch (err) {
    const status = err?.status;
    const refused = status === 401 || status === 403;
    return {
      ok: false,
      reached: !!status,
      ms: Date.now() - started,
      status: status || null,
      note: status === 401 ? "Anthropic refused this key (401): it is wrong, cut short or revoked." : status === 403 ? "Anthropic accepted the key but refused the request (403): the key has no access to the models." : status === 429 ? "Anthropic answered: too many requests (429). Try again in a minute." : status ? `Anthropic answered ${status}.` : `Anthropic could not be reached from this server (${String(err?.message || err).slice(0, 120)}).`,
      refused,
    };
  }
}
// Checks the key in force now and keeps the result (never the key) for the page.
export async function checkKeyInForce() {
  const key = apiKey();
  if (!key) return { ok: false, reached: false, note: "There is no key to check." };
  const r = await checkKey(key);
  saveKeyCheck({ ok: r.ok, note: r.note, missing: r.missing || [], status: r.status || null });
  return r;
}

// ---------- the public data sources ----------
// One light request to each source the system reads, live (never from the cache), at the same
// place: the industrial estate of the real campaign, near Tarragona. Each says how long it took.
const AT = { lat: 41.1557, lon: 1.2035, ref: "6161331DF2766A" };
const isImage = (buf) => buf?.length > 4 && ((buf[0] === 0xff && buf[1] === 0xd8) || (buf[0] === 0x89 && buf[1] === 0x50));
const hasText = (re) => (buf) => re.test(buf.toString("utf8", 0, Math.min(buf.length, 20_000)));
export const SOURCE_CHECKS = [
  { id: "cadastre", name: "Cadastre: buildings", what: "Every building's outline, use, year and floors (D.G. del Catastro, INSPIRE)", url: () => wfsBuildingByRefUrl(AT.ref), ok: hasText(/Building|FeatureCollection/i) },
  { id: "address", name: "Cadastre: addresses", what: "The address printed on a card", url: () => wfsAddressByRefUrl(AT.ref), ok: hasText(/Address|FeatureCollection/i) },
  { id: "plots", name: "Cadastre: plots", what: "The plot around a building", url: () => wfsPlotsUrl(bboxAround(AT.lat, AT.lon, 60)), ok: hasText(/FeatureCollection|CadastralParcel/i) },
  { id: "icgc", name: "ICGC aerial photos", what: "The roof photo the inspector reads (Catalonia, 25 cm)", url: () => wmsTileUrl(bboxAround(AT.lat, AT.lon, 80), { width: 64, height: 64 }), ok: isImage },
  { id: "pnoa", name: "PNOA aerial photos", what: "Aerial photos for the rest of Spain (IGN)", url: () => wmsTileUrl(bboxAround(AT.lat, AT.lon, 80), { width: 64, height: 64, photos: "pnoa" }), ok: isImage },
  { id: "pvgis", name: "PVGIS", what: "The sun a roof receives, in kWh per kWp (EU JRC)", url: () => pvgisUrl(AT.lat, AT.lon), ok: hasText(/"outputs"/) },
  { id: "sentinel", name: "Sentinel-2 (Earth Search)", what: "The latest satellite pass over a place (Copernicus)", url: () => STAC_SEARCH.replace(/\/search$/, ""), ok: hasText(/"stac_version"|"links"/) },
  { id: "overpass", name: "OpenStreetMap (Overpass)", what: "Where the industrial areas are (when it does not answer, the last answer recorded in the repository is used)", url: () => "https://overpass-api.de/api/status", ok: hasText(/Connected as|slots? available|Rate limit/i) },
  { id: "nominatim", name: "OpenStreetMap (Nominatim)", what: "A place typed in the box, looked up", url: () => "https://nominatim.openstreetmap.org/status?format=json", ok: hasText(/"status"\s*:\s*0|"message"\s*:\s*"OK"/i) },
];
let getter = (url) => httpGet(url, { timeoutMs: 15_000 });
export const setSourceGetter = (fn) => (getter = fn || ((url) => httpGet(url, { timeoutMs: 15_000 })));
let lastSources = null;
export async function checkSources() {
  if (isOffline()) return (lastSources = { at: new Date().toISOString(), offline: true, rows: [], note: "Offline mode (MOCK_LLM=1 or ORBIT_OFFLINE=1): the sources are replayed from the recording and not called." });
  const rows = await Promise.all(
    SOURCE_CHECKS.map(async (s) => {
      const t0 = Date.now();
      try {
        const { buf } = await getter(s.url());
        const good = s.ok(buf);
        return { id: s.id, name: s.name, what: s.what, ok: good, ms: Date.now() - t0, note: good ? "answers" : "answered, but not with what the system reads" };
      } catch (err) {
        return { id: s.id, name: s.name, what: s.what, ok: false, ms: Date.now() - t0, note: String(err?.message || err).slice(0, 160) };
      }
    }),
  );
  lastSources = { at: new Date().toISOString(), offline: false, rows, note: rows.every((r) => r.ok) ? `All ${rows.length} sources answer.` : `${rows.filter((r) => !r.ok).length} of ${rows.length} sources ${rows.filter((r) => !r.ok).length === 1 ? "does" : "do"} not answer as expected: a step that needs ${rows.filter((r) => !r.ok).length === 1 ? "it" : "them"} may wait or fall back. Public services have bad minutes: check again later.` };
  return lastSources;
}

// ---------- requests to the runner ----------
export function pendingCommand() {
  const cmd = readJSON(OFILES.command, null);
  const done = readJSON(OFILES.commandDone, null);
  return { pending: cmd?.id && done?.id !== cmd.id ? cmd : null, last: done || null };
}
export function requestNewCampaign(replaces) {
  if (pendingCommand().pending) throw Object.assign(new Error("A request is already waiting for the runner."), { status: 409 });
  const cmd = { id: `cmd_${crypto.randomBytes(5).toString("hex")}`, kind: "new_campaign", replaces: replaces || null, at: new Date().toISOString() };
  writeJSON(OFILES.command, cmd);
  return cmd;
}

// ---------- everything the page shows ----------
function heartbeat() {
  const hb = readJSON(OFILES.heartbeat, null);
  return hb ? { at: hb.at, status: hb.status, stage: hb.stage, alive: Date.now() - Date.parse(hb.at) < 120_000 } : null;
}
export function setupStatus() {
  const db = readJSON(OFILES.db, {});
  const c = db.campaign || null;
  const control = readControl();
  const key = keyInfo();
  const spend = orbitSpend(); // the same total the budget stop counts (Orbit plus the older builds)
  const limits = limitsInForce();
  const runner = heartbeat();
  const archive = fs.existsSync(OFILES.archive) ? fs.readdirSync(OFILES.archive).filter((d) => /^orb_/.test(d)) : [];
  // The one next thing a person has to do, in order.
  const next = !key.present && !CONFIG.mockLLM
    ? { step: "key", text: "Add your Anthropic API key." }
    : key.present && key.check && !key.check.ok
      ? { step: "key", text: "The key in force did not pass its last check: check it again, or paste another one." }
      : !runner?.alive
        ? { step: "runner", text: "The runner is not running: start the system with npm start (or the host's command)." }
        : control.killed
          ? { step: "start", text: control.note === "not started" ? "Everything is ready: start the agent." : "The agent is stopped: start it again when you are ready." }
          : c?.stage === "awaiting_approval"
            ? { step: "desk", text: "A batch of cards waits for a person on the desk." }
            : { step: "none", text: "The agent is running. Nothing to do." };
  return {
    next,
    key,
    models: { used: modelsUsed(), explorer: MODELS.explorer, inspector: MODELS.inspector, writer: MODELS.writer },
    agent: { started: !control.killed, killed: !!control.killed, notStarted: control.note === "not started", since: control.at || null, runner, ready: CONFIG.mockLLM || hasModelAccess() },
    campaign: c ? { id: c.id, stage: c.stage, startedAt: c.createdAt, places: (db.places || []).filter((p) => p.kind === "estate").length, scanned: (db.places || []).filter((p) => p.scanned).length, roofs: (db.roofs || []).length, looked: (db.roofs || []).filter((r) => r.inspection).length, cards: (db.cards || []).length, waiting: (db.approvals || []).filter((a) => a.status === "pending").length, mock: !!c.mock } : null,
    archive,
    command: pendingCommand(),
    limits: Object.fromEntries(Object.entries(LIMITS).map(([k, spec]) => [k, { value: limits[k], source: limitSource(k), label: spec.label, min: spec.min, max: spec.max, step: spec.step, env: spec.env, default: DEFAULTS[k] }])),
    spend: { totalUsd: Math.round(spend.total * 1e4) / 1e4, todayUsd: Math.round(spend.today * 1e4) / 1e4, usableUsd: Math.max(0, Math.round((limits.budgetUsd - limits.reserveUsd - spend.total) * 1e4) / 1e4), usdPerEur: CONFIG.usdPerEur },
    publicAsk: publicAskSetting(),
    sources: lastSources,
    mode: { mock: CONFIG.mockLLM, offline: isOffline(), regions: activeRegions().map((r) => r.name), publicUrl: CONFIG.dashboard.publicUrl || null, adminTokenFrom: CONFIG.dashboard.adminToken ? "environment" : "file", maxScans: RULES.maxScansPerCampaign, maxLooks: RULES.maxInspectionsPerCampaign },
  };
}

// Starting the agent needs a key (or rehearsal models): nothing else can be checked in advance.
export function setStarted(started) {
  if (started && !CONFIG.mockLLM && !hasModelAccess()) throw Object.assign(new Error("Add the API key first: the agent cannot think without it."), { status: 409 });
  writeJSON(FILES.control, { killed: !started, at: new Date().toISOString() });
  return readControl();
}
