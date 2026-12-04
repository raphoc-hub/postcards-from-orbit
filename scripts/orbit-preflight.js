#!/usr/bin/env node
// Is everything ready for the real run? One command, plain answers.
//   npm run orbit:preflight              every check (the live ones need the network; no model is called)
//   npm run orbit:preflight -- --offline only the checks that need no network
// It runs the tests, the offline evaluation, the live check of the public data sources and
// of the hand-labelled roofs, then looks at .env. It never calls a model and never prints a
// key: it only says whether one is there. Exit code 0 when nothing but the key can be missing.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const offline = process.argv.includes("--offline");
const rows = [];
const say = (state, text) => {
  rows.push({ state, text });
  console.log(`  ${state.padEnd(5)} ${text}`);
};
// Checks run without the key and without the user's settings, so they test the code, not the day's .env.
const clean = { ...process.env };
for (const k of ["ANTHROPIC_API_KEY", "MOCK_LLM", "ORBIT_OFFLINE", "ORBIT_REGIONS", "ORBIT_EVAL", "ORBIT_FIXTURES", "DATA_DIR"]) delete clean[k];
const run = (cmd, args, env = {}) => {
  const r = spawnSync(cmd, args, { cwd: ROOT, env: { ...clean, ...env }, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 15 * 60 * 1000 });
  return { code: r.status, out: `${r.stdout || ""}${r.stderr || ""}` };
};
const lastLines = (out, n = 6) => out.trim().split("\n").slice(-n).map((l) => `          ${l.slice(0, 160)}`).join("\n");

console.log("Postcards from Orbit: is it ready for the real run?\n");

// 1. The machine.
const major = Number(process.versions.node.split(".")[0]);
say(major >= 22 ? "ok" : "FAIL", `Node ${process.versions.node}${major >= 22 ? "" : " (the project needs 22 or later)"}`);
const deps = ["@anthropic-ai/sdk", "@modelcontextprotocol/sdk", "qrcode", "zod"].filter((d) => !fs.existsSync(path.join(ROOT, "node_modules", d)));
say(deps.length ? "FAIL" : "ok", deps.length ? `Missing packages (${deps.join(", ")}): run npm install` : "Packages installed");

// 2. The tests: no network, no model.
{
  const files = fs.readdirSync(path.join(ROOT, "test")).filter((f) => f.endsWith(".test.js")).map((f) => path.join("test", f));
  const r = run(process.execPath, ["--test", ...files]);
  const pass = Number((r.out.match(/^# pass (\d+)/m) || [])[1]), fail = Number((r.out.match(/^# fail (\d+)/m) || [])[1]);
  if (r.code === 0 && fail === 0 && pass > 0) say("ok", `Tests: ${pass} of ${pass} pass`);
  else {
    say("FAIL", `Tests: ${Number.isFinite(fail) ? fail : "some"} failing of ${Number.isFinite(pass) ? pass + fail : "?"} (npm test shows which)`);
    for (const l of r.out.split("\n").filter((x) => /^not ok/.test(x)).slice(0, 8)) console.log(`          ${l.slice(0, 160)}`);
  }
}

// 3. The evaluation harness, on mock models and fixtures.
{
  const r = run(process.execPath, ["eval/orbit/run.js", "--mock", "--no-save"]);
  const m = r.out.match(/(\d+)\/(\d+) passed/);
  if (r.code === 0 && m && m[1] === m[2]) say("ok", `Offline evaluation: ${m[1]} of ${m[2]} cases pass (mock models; the real evaluation needs the key)`);
  else {
    say("FAIL", `Offline evaluation: ${m ? `${m[1]} of ${m[2]} cases pass` : "did not finish"}`);
    console.log(lastLines(r.out));
  }
}

// 4. The public data, live. No model is called.
if (offline) say("skip", "Live checks skipped (--offline): public data sources and hand-labelled roofs");
else {
  const s = run(process.execPath, ["src/orbit/sources.js", "smoke"], { ORBIT_OFFLINE: "0" });
  const errors = [...s.out.matchAll(/"error": "([^"]+)"/g)].map((m) => m[1]);
  if (s.code === 0 && !errors.length) say("ok", "Public data sources answer: building register, aerial photos, PVGIS, Sentinel-2, OpenStreetMap");
  else {
    say("FAIL", `A public data source did not answer${errors.length ? `: ${errors[0].slice(0, 120)}` : ""} (try again in a few minutes: npm run orbit:smoke)`);
    if (!errors.length) console.log(lastLines(s.out));
  }
  const l = run(process.execPath, ["eval/orbit/run.js", "--live-check"]);
  const found = [...l.out.matchAll(/(\d+)\/(\d+) labelled roofs found/g)].reduce((a, m) => [a[0] + Number(m[1]), a[1] + Number(m[2])], [0, 0]);
  if (l.code === 0 && found[1] > 0 && found[0] === found[1]) say("ok", `Hand-labelled roofs for the real evaluation: ${found[0]} of ${found[1]} still found in their windows and photographed`);
  else {
    say("FAIL", `Hand-labelled roofs: ${found[0]} of ${found[1] || "?"} found (npm run orbit:eval -- --live-check shows which)`);
    console.log(lastLines(l.out));
  }
}

// 5. The settings in .env. Names only: a value is never printed.
const envFile = path.join(ROOT, ".env");
const settings = {};
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split("\n")) {
    const m = line.match(/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    if (/^["']/.test(v)) v = v.slice(1).replace(/["'].*$/, "");
    else v = v.replace(/\s+#.*$/, "").replace(/^#.*$/, "").trim();
    settings[m[1]] = v;
  }
}
const truthy = (v) => /^(1|true|yes|on)$/i.test(v || "");
// A key typed on the setup page lives in the data folder (src/settings.js), and comes before the one in .env.
const dataDir = path.resolve(ROOT, process.env.DATA_DIR || settings.DATA_DIR || "data");
let savedKey = "";
try { savedKey = String(JSON.parse(fs.readFileSync(path.join(dataDir, "orbit-secrets.json"), "utf8"))?.anthropicApiKey || ""); } catch {}
const hasKey = Boolean(settings.ANTHROPIC_API_KEY || savedKey);
if (savedKey) say(/^sk-ant-/.test(savedKey) ? "ok" : "check", /^sk-ant-/.test(savedKey) ? "API key: saved on the setup page (checked with Anthropic when it was kept)" : "API key: the one saved on the setup page does not start like an Anthropic key; save it again at /setup");
else if (settings.ANTHROPIC_API_KEY) say(/^sk-ant-/.test(settings.ANTHROPIC_API_KEY) ? "ok" : "check", /^sk-ant-/.test(settings.ANTHROPIC_API_KEY) ? "API key: present in .env" : "API key: something is in .env, but it does not start like an Anthropic key (sk-ant-...)");
else say("--", fs.existsSync(envFile) ? "API key: not in .env yet, and none saved on the setup page" : "API key: none yet (paste it at /setup after npm start, or copy .env.example to .env and paste it there)");
if (truthy(settings.MOCK_LLM)) say("check", ".env sets MOCK_LLM: the real run would use mock models. Remove that line for the real run.");
if (settings.ORBIT_REGIONS && !/^catalonia$/i.test(settings.ORBIT_REGIONS)) say("check", `.env sets ORBIT_REGIONS=${settings.ORBIT_REGIONS.slice(0, 40)}: the tested path for the real run is Catalonia (leave it empty).`);
say(settings.PUBLIC_DASHBOARD_URL ? "ok" : "--", settings.PUBLIC_DASHBOARD_URL ? "Public address for the codes on the cards: set" : "Public address for the codes on the cards (PUBLIC_DASHBOARD_URL): not set. Cards printed now would point to this computer only.");

// The verdict.
const failed = rows.filter((r) => r.state === "FAIL"), toCheck = rows.filter((r) => r.state === "check");
console.log("");
if (failed.length) {
  console.log(`Not ready: ${failed.length} check${failed.length > 1 ? "s" : ""} failed (above).`);
  process.exit(1);
}
if (toCheck.length) console.log("Look at the lines marked \"check\" before the real run.");
if (!hasKey) console.log(`Everything that can be checked without the key passes${offline ? " (live checks skipped)" : ""}. The one thing left: the key, on the setup page (npm start, then /setup) or in .env as ANTHROPIC_API_KEY=..., then run this again.`);
else console.log(`Ready${offline ? " (live checks skipped)" : ""}. The real run: npm run orbit -- --new   The real evaluation, once (the key is shared): npm run orbit:eval`);
