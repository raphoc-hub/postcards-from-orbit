// What a person sets on the setup page (/setup): the Anthropic API key, the money limits, the caps
// and whether visitors may ask the agent. Every process of the system reads them here (the screens'
// server, the runner, the register), so a change takes effect without a restart.
//
// Where a value comes from, in this order:
//   1. the setup page (DATA_DIR/orbit-settings.json, and the key in DATA_DIR/orbit-secrets.json)
//   2. the environment (.env on a laptop, the host's settings on a server)
//   3. the default written in src/config.js or src/orbit/guards.js
// The key file is readable by this user only (0600), is never sent back whole (only its last four
// characters), never copied into the public seed (scripts/orbit-seed.js packs named files only),
// and data/ is ignored by git and by the Docker build.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
// The same folder as DATA_DIR in src/config.js (that file imports this one, so it is worked out here).
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(ROOT, "data");
export const SETTINGS_FILES = {
  settings: path.join(DATA_DIR, "orbit-settings.json"),
  secrets: path.join(DATA_DIR, "orbit-secrets.json"),
};

// Read at most once a second per process: the rules are read in tight loops.
const cache = new Map();
function readCached(file) {
  const hit = cache.get(file);
  if (hit && Date.now() - hit.at < 1000) return hit.value;
  let value = {};
  try {
    const v = JSON.parse(fs.readFileSync(file, "utf8"));
    if (v && typeof v === "object" && !Array.isArray(v)) value = v;
  } catch {}
  cache.set(file, { at: Date.now(), value });
  return value;
}
function writeAtomic(file, obj, mode = 0o644) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(obj, null, 2)}\n`, { mode });
  fs.renameSync(tmp, file);
  fs.chmodSync(file, mode);
  cache.delete(file);
}
export const readSettings = () => readCached(SETTINGS_FILES.settings);
const readSecrets = () => readCached(SETTINGS_FILES.secrets);

// ---------- the limits ----------
// Each limit: its environment variable, its default, and the range a person may save.
export const LIMITS = {
  budgetUsd: { env: "BUDGET_USD", label: "Total budget (USD)", min: 0.5, max: 100_000, step: 0.5 },
  dailyUsd: { env: "DAILY_BUDGET_USD", label: "Daily budget (USD)", min: 0.1, max: 10_000, step: 0.1 },
  reserveUsd: { env: "RESERVE_USD", label: "Kept in reserve (USD)", min: 0, max: 10_000, step: 0.1 },
  maxCards: { env: "ORBIT_MAX_CARDS", label: "Cards a campaign may propose", min: 1, max: 200, step: 1, integer: true },
  maxAsks: { env: "ORBIT_MAX_ASKS", label: "Questions the agent answers a day", min: 0, max: 2000, step: 1, integer: true },
};
const fromEnv = (env) => (process.env[env] === undefined || process.env[env] === "" ? undefined : Number(process.env[env]));
// The value a limit has now, from the setup page, else the environment, else the default.
export function limit(name, fallback) {
  const saved = readSettings().limits?.[name];
  if (Number.isFinite(saved)) return saved;
  const env = fromEnv(LIMITS[name].env);
  return Number.isFinite(env) ? env : fallback;
}
export function limitSource(name) {
  if (Number.isFinite(readSettings().limits?.[name])) return "setup";
  return Number.isFinite(fromEnv(LIMITS[name].env)) ? "environment" : "default";
}

// Checks a set of limits as a whole, merged over the ones in force. Returns the problems in plain words.
export function limitProblems(next, current) {
  const out = [];
  const all = { ...current, ...next };
  for (const [k, v] of Object.entries(next)) {
    const spec = LIMITS[k];
    if (!spec) {
      out.push(`${k} is not a setting.`);
      continue;
    }
    if (typeof v !== "number" || !Number.isFinite(v)) out.push(`${spec.label}: a number, please.`);
    else if (v < spec.min || v > spec.max) out.push(`${spec.label}: between ${spec.min} and ${spec.max}.`);
    else if (spec.integer && !Number.isInteger(v)) out.push(`${spec.label}: a whole number.`);
  }
  if (!out.length) {
    if (all.dailyUsd > all.budgetUsd) out.push("The daily budget cannot be more than the total budget.");
    if (all.reserveUsd >= all.budgetUsd) out.push("The reserve must be less than the total budget, or nothing could ever be spent.");
  }
  return out;
}
export function saveLimits(next) {
  const s = readSettings();
  writeAtomic(SETTINGS_FILES.settings, { ...s, limits: { ...(s.limits || {}), ...next }, updatedAt: new Date().toISOString() });
}
// Forget what the setup page saved for these limits: the environment or the default applies again.
export function resetLimits(names = Object.keys(LIMITS)) {
  const s = readSettings();
  const limits = { ...(s.limits || {}) };
  for (const n of names) delete limits[n];
  writeAtomic(SETTINGS_FILES.settings, { ...s, limits, updatedAt: new Date().toISOString() });
}

// ---------- the box open to visitors ----------
const flag = (v) => ["1", "true", "yes", "on"].includes(String(v || "").toLowerCase());
export function publicAskSetting() {
  const saved = readSettings().publicAsk;
  if (typeof saved === "boolean") return { on: saved, source: "setup" };
  return { on: flag(process.env.ORBIT_PUBLIC_ASK), source: process.env.ORBIT_PUBLIC_ASK ? "environment" : "default" };
}
export function savePublicAsk(on) {
  const s = readSettings();
  writeAtomic(SETTINGS_FILES.settings, { ...s, publicAsk: !!on, updatedAt: new Date().toISOString() });
}

// ---------- the API key ----------
// The shape of an Anthropic API key. Checked before anything is saved or sent.
export const KEY_SHAPE = /^sk-ant-[A-Za-z0-9_-]{20,300}$/;
export function apiKey() {
  const saved = readSecrets().anthropicApiKey;
  if (typeof saved === "string" && KEY_SHAPE.test(saved)) return saved;
  return process.env.ANTHROPIC_API_KEY || "";
}
// Whether the models can be called at all: a key, or a token from the environment.
export const hasModelAccess = () => !!(apiKey() || process.env.ANTHROPIC_AUTH_TOKEN);
export function keyInfo() {
  const saved = readSecrets().anthropicApiKey;
  const fromSetup = typeof saved === "string" && KEY_SHAPE.test(saved);
  const key = apiKey();
  const check = readSettings().keyCheck || null;
  const ends = key ? key.slice(-4) : "";
  return {
    present: !!key || !!process.env.ANTHROPIC_AUTH_TOKEN,
    source: fromSetup ? "setup" : key ? "environment" : process.env.ANTHROPIC_AUTH_TOKEN ? "environment (token)" : null,
    endsWith: ends,
    savedAt: fromSetup ? readSecrets().savedAt || null : null,
    // The last check is shown only if it was made on the key in force now.
    check: check && check.endsWith === ends ? check : null,
    environmentKey: !!process.env.ANTHROPIC_API_KEY,
  };
}
export function saveKey(key) {
  if (!KEY_SHAPE.test(String(key || ""))) throw new Error("This does not look like an Anthropic API key (it starts with sk-ant-).");
  writeAtomic(SETTINGS_FILES.secrets, { anthropicApiKey: key, savedAt: new Date().toISOString() }, 0o600);
}
export function removeKey() {
  writeAtomic(SETTINGS_FILES.secrets, {}, 0o600);
  const s = readSettings();
  if (s.keyCheck) {
    delete s.keyCheck;
    writeAtomic(SETTINGS_FILES.settings, s);
  }
}
// What the last check of the key said (never the key itself).
export function saveKeyCheck(result) {
  const s = readSettings();
  writeAtomic(SETTINGS_FILES.settings, { ...s, keyCheck: { ...result, endsWith: apiKey().slice(-4), at: new Date().toISOString() } });
}
