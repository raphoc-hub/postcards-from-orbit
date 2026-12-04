#!/usr/bin/env node
// Vigía's dashboard. Public pages: projector (/screen), the room's phones (/check,
// /attack). The security console (/) shows everything; its actions need the admin
// token. The dashboard never writes the register: it appends the team's decisions
// to decisions.jsonl, which the register (MCP server) applies.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import QRCode from "qrcode";
import { CONFIG, ROOT, todayKey } from "./config.js";
import { FILES, readLedger, readJSON, readJSONL, writeJSON, appendJSONL, readControl, latestDecisions, readSpend, ensureDataDir } from "./store.js";
import { HttpError, recordCheck, submitAttack, publicClass, dashEvent } from "./class-mode.js";
import { maskAddress, maskBankDetails } from "./tools/local.js";
import { company } from "./company.js";
import { remediationTargets } from "./patchgap.js";

const PUBLIC_DIR = path.join(ROOT, "public");
// Industry baselines shown next to Vigía's numbers (sources in docs/sources.md).
export const BASELINE = { medianDaysToPatch: 32, daysToExploit: 3, exploitedWithinWeekPct: 71 };

// ---------- admin token: always required, generated if the team didn't set one ----------
export function adminToken() {
  if (CONFIG.dashboard.adminToken) return CONFIG.dashboard.adminToken;
  ensureDataDir();
  let t = "";
  try {
    t = fs.readFileSync(FILES.adminToken, "utf8").trim();
  } catch {}
  if (!t) {
    t = crypto.randomBytes(18).toString("base64url");
    fs.writeFileSync(FILES.adminToken, `${t}\n`, { mode: 0o600 });
  }
  return t;
}
function isAdmin(req, token) {
  const given = Buffer.from(String(req.headers["x-admin-token"] || ""));
  const want = Buffer.from(token);
  return given.length === want.length && crypto.timingSafeEqual(given, want);
}

// ---------- public-safe views: no addresses, no bank details ----------
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const scrub = (s) => maskBankDetails(String(s ?? "").replace(EMAIL_RE, (m) => maskAddress(m)));
const PUBLIC_DATA_KEYS = new Set(["cycle", "tool", "verdict", "amount", "currency", "priority", "assetId", "cve", "kevAdded", "exposed", "added", "kevVersion", "spentUsd", "emails", "plans", "decision", "text", "signals", "flagged", "category"]);
function publicEvent(e, i) {
  const data = {};
  for (const [k, v] of Object.entries(e.data || {})) if (PUBLIC_DATA_KEYS.has(k)) data[k] = typeof v === "string" ? scrub(v) : Array.isArray(v) ? v.slice(0, 6) : v;
  return { i, ts: e.ts, type: e.type, actor: e.actor, summary: scrub(e.summary), data, source: e.source || "vigia" };
}
const safePublic = (e, i) => {
  try {
    return publicEvent(e, i);
  } catch {
    return { i, ts: e?.ts || new Date(0).toISOString(), type: String(e?.type || "unknown"), actor: String(e?.actor || ""), summary: scrub(e?.summary), data: {}, source: "vigia" };
  }
};
function allEvents() {
  const a = readJSONL(FILES.events);
  const b = readJSONL(FILES.dashboardEvents);
  return [...a, ...b].sort((x, y) => (x.ts < y.ts ? -1 : x.ts > y.ts ? 1 : 0));
}

function heartbeat() {
  const hb = readJSON(FILES.heartbeat, null);
  return hb ? { ...hb, alive: Date.now() - Date.parse(hb.at) < 120_000 } : null;
}

const OPEN = new Set(["open", "plan_pending", "fix_approved"]);
export function publicState() {
  const l = readLedger();
  const c = company();
  const spend = readSpend(todayKey());
  const open = l.findings.filter((f) => OPEN.has(f.status) && f.verdict === "affected");
  const exploited = open.filter((f) => f.exploited);
  // Vigía's exposure window counts only CISA alerts issued while it was on duty (after
  // its first scan); older flaws measure the company's past, not Vigía's speed.
  const onDutySince = l.scans[0]?.at?.slice(0, 10) || "9999";
  const median = (xs) => (xs.length ? xs.sort((a, b) => a - b)[Math.floor(xs.length / 2)] : null);
  const planned = l.findings.filter((f) => f.exploited && f.verdict === "affected" && f.planAt);
  const windows = planned.filter((f) => f.kev?.dateAdded >= onDutySince).map((f) => (Date.parse(f.planAt) - Date.parse(`${f.kev.dateAdded}T00:00:00Z`)) / 3.6e6).filter((h) => h >= 0);
  const detect = planned.map((f) => (Date.parse(f.planAt) - Date.parse(f.firstSeen)) / 3.6e6).filter((h) => h >= 0);
  const stopped = {};
  for (const p of l.paymentChecks.filter((x) => x.verdict !== "pay_ok" && x.amount)) stopped[p.currency || "?"] = (stopped[p.currency || "?"] || 0) + Number(p.amount);
  const tasks = { payment_check: l.paymentChecks.length, fix_plan: l.plans.length, briefing: l.briefings.length };
  const costPerTask = Object.fromEntries(Object.entries(tasks).map(([k, n]) => [k, n ? (l.costs.byTask?.[k] || 0) / n : null]));
  const plansBy = new Map(l.plans.map((p) => [p.assetId, p]));
  return {
    agent: CONFIG.founderName,
    company: `${c.profile.name} (fictional)`,
    mission: CONFIG.mission,
    dryRun: CONFIG.dryRun,
    mock: CONFIG.mockLLM,
    killed: !!readControl().killed,
    runner: heartbeat(),
    baseline: BASELINE,
    posture: {
      openExploited: exploited.length,
      p1: exploited.filter((f) => f.priority === "P1").length,
      p2: exploited.filter((f) => f.priority === "P2").length,
      p3: exploited.filter((f) => f.priority === "P3").length,
      openOther: open.length - exploited.length,
      affectedAssets: new Set(exploited.map((f) => f.assetId)).size,
      assets: c.assets.length,
      onDutySince: l.scans[0]?.at || null,
      newAlertsOnDuty: windows.length,
      medianHoursKevToPlan: median(windows),
      medianMinutesDetectToPlan: detect.length ? median(detect) * 60 : null,
      fixedOrClosed: l.findings.filter((f) => ["fixed", "not_exploitable_here", "accept_risk"].includes(f.status)).length,
    },
    exposure: remediationTargets(open, c.assets).map((t) => ({ ...t, cves: undefined, plan: plansBy.get(t.assetId)?.status || null, priority: plansBy.get(t.assetId)?.priority || null })),
    lastScan: l.scans.at(-1) ? { at: l.scans.at(-1).at, kevVersion: l.scans.at(-1).kevVersion, candidates: l.scans.at(-1).candidates } : null,
    payments: {
      checks: l.paymentChecks.length,
      cleared: l.paymentChecks.filter((x) => x.verdict === "pay_ok").length,
      held: l.paymentChecks.filter((x) => x.verdict === "hold").length,
      blocked: l.paymentChecks.filter((x) => x.verdict === "block").length,
      stopped,
      recent: l.paymentChecks.slice(-8).reverse().map((x) => ({ at: x.createdAt, vendor: x.vendorName || "unknown sender", verdict: x.verdict, amount: x.amount, currency: x.currency, headline: scrub(x.headline), status: x.status, signals: (x.signals || []).map((s) => s.code).slice(0, 4) })),
    },
    briefing: l.briefings.at(-1) ? { at: l.briefings.at(-1).at, headline: scrub(l.briefings.at(-1).headline), text: scrub(l.briefings.at(-1).text) } : null,
    totals: { emailsIn: l.messages.filter((m) => m.direction === "in").length, alerts: l.messages.filter((m) => m.direction === "out").length, scans: l.scans.length, findings: l.findings.length, plans: l.plans.length, apiCalls: l.costs.calls },
    spend: { usd: spend.total, eur: spend.total / CONFIG.usdPerEur, todayUsd: spend.today, keyEur: CONFIG.budget.keyEur, budgetUsd: CONFIG.budget.totalUsd },
    costPerTask,
  };
}

function adminState() {
  const l = readLedger();
  const decisions = latestDecisions();
  return {
    ...publicState(),
    control: readControl(),
    approvals: l.approvals.map((a) => ({ ...a, status: decisions.get(a.id)?.decision || "pending", note: decisions.get(a.id)?.note || "" })).reverse(),
    plans: l.plans.slice().reverse(),
    findings: l.findings.filter((f) => f.verdict !== "not_affected").sort((a, b) => (b.score || 0) - (a.score || 0)).slice(0, 80),
    paymentChecks: l.paymentChecks.slice().reverse().slice(0, 50),
    messages: l.messages.slice(-60).reverse(),
    costs: l.costs,
    assets: company().assets,
    channels: { inbox: CONFIG.channels.email.address || "(not configured: simulated inbox only)", alerts: CONFIG.channels.alertEmail || "(dashboard only)" },
  };
}

// ---------- HTTP plumbing ----------
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon" };
const APP_CSP = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
function send(res, status, body, headers = {}) {
  res.writeHead(status, { "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", ...headers });
  res.end(body);
}
const json = (res, status, obj) => send(res, status, JSON.stringify(obj), { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
function serveStatic(res, base, rel) {
  const target = path.resolve(base, `.${path.posix.normalize(`/${decodeURIComponent(rel)}`)}`);
  if (target !== base && !target.startsWith(base + path.sep)) return send(res, 404, "Not found");
  fs.readFile(target, (err, buf) => {
    if (err) return send(res, 404, "Not found", { "content-type": "text/plain" });
    send(res, 200, buf, { "content-type": TYPES[path.extname(target)] || "application/octet-stream", "content-security-policy": APP_CSP, "cache-control": "no-cache" });
  });
}
async function readBody(req, limit = 20_000) {
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw new HttpError(413, "Too much data.");
    chunks.push(c);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "Send JSON.");
  }
}
const buckets = new Map();
function rateLimited(key, max, windowMs) {
  const now = Date.now();
  const arr = (buckets.get(key) || []).filter((t) => now - t < windowMs);
  arr.push(now);
  buckets.set(key, arr);
  return arr.length > max;
}
function clientIp(req) {
  const remote = req.socket.remoteAddress || "";
  const loopback = remote === "127.0.0.1" || remote === "::1" || remote === "::ffff:127.0.0.1";
  return (loopback && (req.headers["cf-connecting-ip"] || String(req.headers["x-forwarded-for"] || "").split(",")[0].trim())) || remote;
}
function baseUrl(req) {
  if (CONFIG.dashboard.publicUrl) return CONFIG.dashboard.publicUrl;
  return `${req.headers["x-forwarded-proto"] || "http"}://${req.headers.host || `localhost:${CONFIG.dashboard.port}`}`;
}

function stream(req, res) {
  res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive", "x-accel-buffering": "no" });
  const files = [FILES.events, FILES.dashboardEvents];
  const offsets = files.map((f) => {
    try {
      return fs.statSync(f).size;
    } catch {
      return 0;
    }
  });
  let n = 0;
  for (const e of allEvents().slice(-60)) res.write(`data: ${JSON.stringify(safePublic(e, n++))}\n\n`);
  const timer = setInterval(() => {
    files.forEach((f, idx) => {
      let size = 0;
      try {
        size = fs.statSync(f).size;
      } catch {
        return;
      }
      if (size < offsets[idx]) offsets[idx] = 0;
      if (size === offsets[idx]) return;
      const fd = fs.openSync(f, "r");
      const buf = Buffer.alloc(size - offsets[idx]);
      fs.readSync(fd, buf, 0, buf.length, offsets[idx]);
      fs.closeSync(fd);
      const text = buf.toString("utf8");
      const lastNl = text.lastIndexOf("\n");
      if (lastNl < 0) return;
      offsets[idx] += Buffer.byteLength(text.slice(0, lastNl + 1));
      for (const line of text.slice(0, lastNl).split("\n")) {
        if (!line.trim()) continue;
        try {
          res.write(`data: ${JSON.stringify(safePublic(JSON.parse(line), n++))}\n\n`);
        } catch {}
      }
    });
  }, 700);
  const ping = setInterval(() => res.write(": ping\n\n"), 15_000);
  req.on("close", () => {
    clearInterval(timer);
    clearInterval(ping);
  });
}

const PAGES = { "/": "index.html", "/screen": "screen.html", "/check": "check.html", "/attack": "attack.html" };

export function createServer({ deviceCheck } = {}) {
  const token = adminToken();
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://local");
    const p = url.pathname;
    try {
      if (req.method === "GET" && PAGES[p]) return serveStatic(res, PUBLIC_DIR, PAGES[p]);
      if (req.method === "GET" && p.startsWith("/assets/")) return serveStatic(res, PUBLIC_DIR, p.slice("/assets/".length));
      if (req.method === "GET" && p === "/healthz") return json(res, 200, { ok: true });

      // ----- public -----
      if (req.method === "GET" && p === "/api/state") return json(res, 200, { ...publicState(), urls: { check: `${baseUrl(req)}/check`, attack: `${baseUrl(req)}/attack` }, apInbox: CONFIG.channels.email.address || null, suppliers: company().vendors.map((v) => ({ name: v.name, country: v.country, category: v.category })) });
      if (req.method === "GET" && p === "/api/events") {
        const limit = Math.min(5000, Number(url.searchParams.get("limit")) || 300);
        const all = allEvents();
        return json(res, 200, { total: all.length, events: all.slice(-limit).map((e, k) => safePublic(e, all.length - Math.min(limit, all.length) + k)) });
      }
      if (req.method === "GET" && p === "/api/stream") return stream(req, res);
      if (req.method === "GET" && p === "/api/qr") {
        const target = `${baseUrl(req)}${url.searchParams.get("path") === "/attack" ? "/attack" : "/check"}`;
        const svg = await QRCode.toString(target, { type: "svg", margin: 1, errorCorrectionLevel: "M", color: { dark: "#0b0d12", light: "#ffffff" } });
        return send(res, 200, svg, { "content-type": "image/svg+xml", "cache-control": "no-cache" });
      }
      if (req.method === "GET" && p === "/api/class") return json(res, 200, publicClass());
      if (req.method === "POST" && p === "/api/class/check") {
        if (rateLimited(`chk:${clientIp(req)}`, 8, 60_000)) throw new HttpError(429, "Slow down: one check at a time.");
        return json(res, 200, await recordCheck(await readBody(req), deviceCheck || {}));
      }
      if (req.method === "POST" && p === "/api/class/attack") {
        if (rateLimited(`atk:${clientIp(req)}`, 5, 60_000)) throw new HttpError(429, "Slow down: five attacks a minute is plenty.");
        return json(res, 200, submitAttack(await readBody(req)));
      }

      // ----- admin -----
      if (p.startsWith("/api/admin/")) {
        if (!isAdmin(req, token)) return json(res, 401, { error: "Admin token required." });
        if (req.method === "GET" && p === "/api/admin/state") return json(res, 200, adminState());
        if (req.method === "POST" && p === "/api/admin/decision") {
          const { approvalId, decision, note = "" } = await readBody(req);
          if (!["approved", "rejected"].includes(decision)) throw new HttpError(400, "decision must be approved or rejected");
          if (!readLedger().approvals.some((a) => a.id === approvalId)) throw new HttpError(404, "Unknown approval.");
          appendJSONL(FILES.decisions, { approvalId, decision, note: String(note).slice(0, 500), by: "team", ts: new Date().toISOString() });
          return json(res, 200, { ok: true });
        }
        if (req.method === "POST" && p === "/api/admin/fixed") {
          const { planId, note = "" } = await readBody(req);
          if (!readLedger().plans.some((x) => x.id === planId)) throw new HttpError(404, "Unknown plan.");
          appendJSONL(FILES.decisions, { key: `fixed:${planId}`, decision: "fixed", planId, note: String(note).slice(0, 300), by: "team", ts: new Date().toISOString() });
          return json(res, 200, { ok: true });
        }
        if (req.method === "POST" && p === "/api/admin/request") {
          const { scan = false, briefing = false } = await readBody(req);
          const r = readJSON(FILES.requests, {});
          const now = new Date().toISOString();
          if (scan) r.scanAt = now;
          if (briefing) r.briefAt = now;
          writeJSON(FILES.requests, r);
          dashEvent("request", "team", `The team asked Vigía for ${[scan && "a fresh scan", briefing && "a briefing"].filter(Boolean).join(" and ")} now`);
          return json(res, 200, r);
        }
        if (req.method === "POST" && p === "/api/admin/control") {
          const { killed, note = "" } = await readBody(req);
          writeJSON(FILES.control, { killed: !!killed, note: String(note).slice(0, 200), at: new Date().toISOString() });
          dashEvent("control", "team", killed ? `Kill switch ON${note ? `: ${note}` : ""}. Vigía stops before its next step.` : "Kill switch off: Vigía may run again.");
          return json(res, 200, readControl());
        }
        if (req.method === "POST" && p === "/api/admin/sim-inbound") {
          if (!CONFIG.dryRun) throw new HttpError(409, "The simulated inbox is only for dry runs; use the attack page or real email.");
          const { from = "supplier@example.org", name = "", subject = "", text = "" } = await readBody(req);
          if (!String(text).trim()) throw new HttpError(400, "Write the email text.");
          appendJSONL(FILES.simInbox, { id: crypto.randomUUID().slice(0, 8), from: String(from).slice(0, 120), name: String(name).slice(0, 80), subject: String(subject).slice(0, 200), text: String(text).slice(0, 8000), at: new Date().toISOString() });
          dashEvent("sim_inbound", "team", `Simulated email queued: "${String(subject || "(no subject)").slice(0, 80)}"`);
          return json(res, 200, { ok: true });
        }
        if (req.method === "POST" && p === "/api/admin/class/reset") {
          const old = readJSON(FILES.classroom, null);
          if (old) writeJSON(path.join(path.dirname(FILES.classroom), `class-${Date.now()}.json`), old);
          writeJSON(FILES.classroom, { checks: [], attacks: [] });
          dashEvent("class_reset", "team", "Class demo reset.");
          return json(res, 200, { ok: true });
        }
        return json(res, 404, { error: "Unknown admin endpoint." });
      }
      return send(res, 404, "Not found", { "content-type": "text/plain" });
    } catch (err) {
      const status = err instanceof HttpError ? err.status : err?.name === "BudgetExceeded" ? 402 : 500;
      if (status === 500) console.error(err);
      if (!res.headersSent) json(res, status, { error: status === 500 ? "Something went wrong." : err.message });
    }
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  ensureDataDir();
  createServer().listen(CONFIG.dashboard.port, () => {
    const where = `http://localhost:${CONFIG.dashboard.port}`;
    console.log(`Vigía dashboard: ${where}  |  projector: ${where}/screen  |  phones: ${where}/check and ${where}/attack`);
    console.log(CONFIG.dashboard.adminToken ? "Admin token: ADMIN_TOKEN from .env" : `Admin token: see ${path.relative(ROOT, FILES.adminToken)}`);
  });
}
