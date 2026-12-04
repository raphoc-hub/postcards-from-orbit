#!/usr/bin/env node
// Runs the whole system on a public host (the Dockerfile's command): the screens' server and the
// runner side by side, each started again if it stops.
//   node scripts/orbit-host.js
// On its first start, with an empty data folder, it copies deploy/seed/ in (npm run orbit:seed):
// the host then opens on the real campaign and lives on by itself. With a volume mounted at
// DATA_DIR that state survives a redeploy; without one, each deploy starts again from the seed.
// Settings come from the host's environment (the Dockerfile sets the ones that are not secret):
//   ANTHROPIC_API_KEY, ADMIN_TOKEN   secrets, set by a person in the host's settings, never in git
//   DATA_DIR                         where the register writes (/data, a volume if there is one)
//   ORBIT_PUBLIC_ASK=1, TRUST_PROXY=1, BUDGET_USD, DAILY_BUDGET_USD, RESERVE_USD, ORBIT_MAX_ASKS
//   PORT                             given by the host
// PUBLIC_DASHBOARD_URL (the address the cards' codes open) is taken from the host's own public
// name (RAILWAY_PUBLIC_DOMAIN, RENDER_EXTERNAL_URL) when it is not set.
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SEED = path.join(ROOT, "deploy", "seed");
const MARK = "@DATA_DIR@";
const DATA = path.resolve(process.env.DATA_DIR || path.join(ROOT, "data"));
const say = (m) => console.log(`[host] ${new Date().toISOString()} ${m}`);

// Copies the seed into an empty data folder, putting the host's own path where the mark stands.
export function seedInto(data, seed = SEED) {
  if (fs.existsSync(path.join(data, "orbit", "orbit.json"))) return false;
  if (!fs.existsSync(path.join(seed, "orbit", "orbit.json"))) return false;
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  for (const from of walk(seed)) {
    const rel = path.relative(seed, from);
    if (rel === ".orbit-seed") continue;
    const to = path.join(data, rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    if (/\.(json|jsonl)$/.test(from)) fs.writeFileSync(to, fs.readFileSync(from, "utf8").split(MARK).join(data));
    else fs.copyFileSync(from, to);
  }
  return true;
}

function main() {
  fs.mkdirSync(DATA, { recursive: true });
  if (seedInto(DATA)) say(`seeded ${DATA} from deploy/seed (${fs.readFileSync(path.join(SEED, ".orbit-seed"), "utf8").trim()})`);
  else say(`data folder ${DATA} already holds a campaign: kept as it is`);

  const host = process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : process.env.RENDER_EXTERNAL_URL || "";
  const env = { ...process.env, DATA_DIR: DATA, PUBLIC_DASHBOARD_URL: process.env.PUBLIC_DASHBOARD_URL || host };
  if (!env.ADMIN_TOKEN) say("ADMIN_TOKEN is not set: the desk makes its own and keeps it in the data folder (data/admin-token.txt). Set it in the host's settings.");
  if (!env.ANTHROPIC_API_KEY) say("ANTHROPIC_API_KEY is not set: the screens run, the agent does not answer until it is set in the host's settings.");

  const children = new Map();
  let stopping = false;
  const start = (name, file, wait = 0) => {
    const child = spawn(process.execPath, [file], { cwd: ROOT, env, stdio: ["ignore", "inherit", "inherit"] });
    children.set(name, child);
    say(`${name} started (pid ${child.pid})`);
    child.on("exit", (code, signal) => {
      children.delete(name);
      if (stopping) return;
      // A child that stops is started again; one that keeps stopping fast waits longer each time (at most a minute).
      const next = Math.min(60_000, Math.max(2_000, wait * 2));
      say(`${name} stopped (${signal || `code ${code}`}): starting it again in ${next / 1000} s`);
      setTimeout(() => start(name, file, next), next);
    });
    // After a quiet minute the wait goes back to the shortest.
    setTimeout(() => { if (children.get(name) === child) wait = 0; }, 60_000).unref();
  };
  start("screens", path.join("src", "orbit", "http.js"));
  start("runner", path.join("src", "orbit", "runner.js"));

  const stop = (sig) => {
    stopping = true;
    say(`${sig}: stopping`);
    for (const c of children.values()) c.kill("SIGTERM");
    setTimeout(() => process.exit(0), 5_000).unref();
  };
  process.on("SIGTERM", () => stop("SIGTERM"));
  process.on("SIGINT", () => stop("SIGINT"));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) main();
