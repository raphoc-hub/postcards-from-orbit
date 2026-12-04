#!/usr/bin/env node
// Runs the whole system: the screens' server and the runner side by side, each started again if
// it stops. The one command a client needs (npm start; the Dockerfile's command on a host).
//   npm start                     on a laptop or a server, with Node 22.9 or later
// Then open /setup: paste the Anthropic API key (checked before it is kept), check the data
// sources, set the limits, and start the agent. Nothing spends money before a person starts it.
// On its first start, with an empty data folder, it copies deploy/seed/ in (npm run orbit:seed):
// the system then opens on the real campaign, recorded the way it ran, and a new campaign is one
// click away on the setup page. A fresh data folder starts with the agent not started.
// With a volume mounted at DATA_DIR that state survives a redeploy; without one, each deploy
// starts again from the seed.
// Settings come from the setup page first, then from the environment (.env, or the host's
// settings; the Dockerfile sets the ones that are not secret):
//   ANTHROPIC_API_KEY, ADMIN_TOKEN   optional secrets: the key can be pasted on the setup page instead,
//                                    and without ADMIN_TOKEN an admin key is made and printed here
//   DATA_DIR                         where everything is written (/data, a volume if there is one)
//   ORBIT_PUBLIC_ASK=1, TRUST_PROXY=1, BUDGET_USD, DAILY_BUDGET_USD, RESERVE_USD, ORBIT_MAX_ASKS
//   PORT                             given by the host (3000 by default)
// PUBLIC_DASHBOARD_URL (the address the cards' codes open) is taken from the host's own public
// name (RAILWAY_PUBLIC_DOMAIN, RENDER_EXTERNAL_URL) when it is not set.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SEED = path.join(ROOT, "deploy", "seed");
const MARK = "@DATA_DIR@";
const DATA = path.resolve(process.env.DATA_DIR || path.join(ROOT, "data"));
const say = (m) => console.log(`[host] ${new Date().toISOString()} ${m}`);
// A path as a person can find it: relative to where they started, unless that climbs out.
const shown = (f) => (path.relative(process.cwd(), f).startsWith("..") ? f : path.relative(process.cwd(), f) || f);

// Copies the seed into an empty data folder, putting the host's own path where the mark stands.
// A mark stands in the folder while the copy runs: a copy cut short (the host stopped mid-way) is
// made again whole at the next start, never left half done.
export const SEEDING = ".seeding";
export function seedInto(data, seed = SEED) {
  const mark = path.join(data, SEEDING);
  if (fs.existsSync(path.join(data, "orbit", "orbit.json")) && !fs.existsSync(mark)) return false;
  if (!fs.existsSync(path.join(seed, "orbit", "orbit.json"))) return false;
  fs.mkdirSync(data, { recursive: true });
  fs.writeFileSync(mark, `${new Date().toISOString()}\n`);
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  for (const from of walk(seed)) {
    const rel = path.relative(seed, from);
    if (rel === ".orbit-seed") continue;
    const to = path.join(data, rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    if (/\.(json|jsonl)$/.test(from)) fs.writeFileSync(to, fs.readFileSync(from, "utf8").split(MARK).join(data));
    else fs.copyFileSync(from, to);
  }
  fs.unlinkSync(mark);
  return true;
}

// The admin key, the same one the screens' server uses (src/server.js adminToken): ADMIN_TOKEN if
// it is set, else the one kept in the data folder, made on the first start (readable by this user only).
export function adminKeyOf(data, env = process.env) {
  if (env.ADMIN_TOKEN) return { token: env.ADMIN_TOKEN, from: "environment", made: false };
  const file = path.join(data, "admin-token.txt");
  let token = "";
  try {
    token = fs.readFileSync(file, "utf8").trim();
  } catch {}
  if (token) return { token, from: "file", made: false, file };
  token = crypto.randomBytes(18).toString("base64url");
  fs.writeFileSync(file, `${token}\n`, { mode: 0o600 });
  return { token, from: "file", made: true, file };
}

// A data folder that holds no stop switch yet is a new install: the agent waits for a person to
// start it on the setup page. A folder already in use is left as it is.
export function holdNewInstall(data, fresh) {
  const file = path.join(data, "control.json");
  if (!fresh || fs.existsSync(file)) return false;
  fs.writeFileSync(file, `${JSON.stringify({ killed: true, note: "not started", at: new Date().toISOString() }, null, 2)}\n`);
  return true;
}

function main() {
  fs.mkdirSync(DATA, { recursive: true });
  const fresh = !fs.existsSync(path.join(DATA, "orbit", "orbit.json")) || fs.existsSync(path.join(DATA, SEEDING));
  if (seedInto(DATA)) say(`seeded ${DATA} from deploy/seed (${fs.readFileSync(path.join(SEED, ".orbit-seed"), "utf8").trim()})`);
  else say(`data folder ${DATA} ${fresh ? "is new" : "already holds a campaign: kept as it is"}`);
  if (holdNewInstall(DATA, fresh)) say("new install: the agent is not started; start it on the setup page once the key is in");

  const host = process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : process.env.RENDER_EXTERNAL_URL || "";
  const port = process.env.PORT || "3000";
  const env = { ...process.env, DATA_DIR: DATA, PORT: port, PUBLIC_DASHBOARD_URL: process.env.PUBLIC_DASHBOARD_URL || host };
  const base = env.PUBLIC_DASHBOARD_URL || `http://localhost:${port}`;
  const admin = adminKeyOf(DATA, env);
  const keyIn = !!env.ANTHROPIC_API_KEY || fs.existsSync(path.join(DATA, "orbit-secrets.json")) && /sk-ant-/.test(fs.readFileSync(path.join(DATA, "orbit-secrets.json"), "utf8"));
  say(`setup page: ${base}/setup`);
  // Until the system is set up (a key in, the agent started once) the admin key is printed, so that
  // whoever started it can open the setup page, even on a host whose files they cannot read.
  // After that it is only said where the admin key is.
  let notStarted = false;
  try {
    notStarted = JSON.parse(fs.readFileSync(path.join(DATA, "control.json"), "utf8")).note === "not started";
  } catch {}
  if (admin.from === "environment") say("admin key: ADMIN_TOKEN from the environment");
  else if (!keyIn || notStarted || admin.made) say(`admin key${admin.made ? " (made now)" : ""}: ${admin.token}   (kept in ${shown(admin.file)}; set ADMIN_TOKEN to choose your own)`);
  else say(`admin key: in ${shown(admin.file)} (or set ADMIN_TOKEN)`);
  if (!keyIn) say("no API key yet: paste it on the setup page (or set ANTHROPIC_API_KEY). The screens run meanwhile; the agent waits.");

  const children = new Map();
  let stopping = false;
  const timers = new Set();
  const start = (name, file, wait = 0) => {
    if (stopping) return; // never start a child once the host was told to stop
    const child = spawn(process.execPath, [file], { cwd: ROOT, env, stdio: ["ignore", "inherit", "inherit"] });
    children.set(name, child);
    say(`${name} started (pid ${child.pid})`);
    child.on("exit", (code, signal) => {
      children.delete(name);
      if (stopping) return;
      // A child that stops is started again; one that keeps stopping fast waits longer each time (at most a minute).
      const next = Math.min(60_000, Math.max(2_000, wait * 2));
      say(`${name} stopped (${signal || `code ${code}`}): starting it again in ${next / 1000} s`);
      const t = setTimeout(() => (timers.delete(t), start(name, file, next)), next);
      timers.add(t);
    });
    // After a quiet minute the wait goes back to the shortest.
    setTimeout(() => { if (children.get(name) === child) wait = 0; }, 60_000).unref();
  };
  start("screens", path.join("src", "orbit", "http.js"));
  start("runner", path.join("src", "orbit", "runner.js"));

  const stop = (sig) => {
    stopping = true;
    say(`${sig}: stopping`);
    for (const t of timers) clearTimeout(t);
    for (const c of children.values()) c.kill("SIGTERM");
    setTimeout(() => process.exit(0), 5_000).unref();
  };
  process.on("SIGTERM", () => stop("SIGTERM"));
  process.on("SIGINT", () => stop("SIGINT"));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main();
