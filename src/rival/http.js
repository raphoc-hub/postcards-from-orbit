#!/usr/bin/env node
// Rival's dashboard and public face.
//  Public: /screen (war room projector), /vote (class blind test), /r/<slug>/ (the
//  rival itself, served to real visitors), and their APIs.
//  Admin (token): / (console): pick the target, approve launch / market test /
//  payments / the email to the target, reveal the blind test, kill switch.
// The dashboard never writes the register: it appends decisions and its own logs.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import QRCode from "qrcode";
import { CONFIG, ROOT, todayKey } from "../config.js";
import { FILES, readJSON, readJSONL, writeJSON, appendJSONL, readControl, readSpend, ensureDataDir } from "../store.js";
import { isEmail } from "../guard.js";
import { adminToken } from "../server.js";
import { DISCLOSURE } from "./guards.js";

const PUBLIC_DIR = path.join(ROOT, "public", "rival");
const BLIND = path.join(path.dirname(FILES.rival), "rival-blind.json"); // dashboard only
const SALT = crypto.randomBytes(16).toString("hex"); // per-process: visitor hashes can't be reversed or linked across days
const hashIp = (ip) => crypto.createHash("sha256").update(`${SALT}:${todayKey()}:${ip}`).digest("hex").slice(0, 16);

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
const camp = () => readJSON(FILES.rival, {}).campaign || null;
const approvals = () => readJSON(FILES.rival, {}).approvals || [];
const approved = (action) => approvals().some((a) => a.action === action && a.status === "approved");
const mask = (s) => String(s ?? "").replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "***@***");

// ---------- the blind test: two neutral offer cards, A and B ----------
function blindCards() {
  const c = camp();
  if (!c?.offer || !c?.strategy) return null;
  let b = readJSON(BLIND, null);
  if (!b || b.campaignId !== c.id) {
    b = { campaignId: c.id, rivalIs: Math.random() < 0.5 ? "A" : "B", revealed: false };
    writeJSON(BLIND, b);
  }
  const target = { price: c.offer.price, promise: c.offer.positioning, features: c.offer.features.slice(0, 3) };
  // No "try it" link before the reveal: it would tell voters which card is the AI's.
  const rival = { price: c.strategy.price, promise: c.strategy.tagline, features: c.strategy.features.map((f) => f.title).slice(0, 3), tryUrl: b.revealed && c.launch ? `/r/${c.build.slug}/` : null };
  const cards = b.rivalIs === "A" ? { A: rival, B: target } : { A: target, B: rival };
  return { cards, revealed: b.revealed, rivalIs: b.revealed ? b.rivalIs : null, targetName: b.revealed ? c.target.name : null, rivalName: b.revealed ? c.strategy.name : null };
}
function voteResults() {
  const c = camp();
  const votes = readJSONL(FILES.rivalVotes).filter((v) => v.campaignId === c?.id);
  const A = votes.filter((v) => v.choice === "A").length;
  const B = votes.filter((v) => v.choice === "B").length;
  return { A, B, total: A + B, ...(blindCards() || {}), cards: undefined };
}

// ---------- public state for the projector ----------
// Counted straight from the dashboard's own log, so the projector updates instantly.
function liveMetrics(c) {
  const m = { visits: 0, signups: 0, preorders: 0 };
  if (!c?.build?.slug) return m;
  for (const e of readJSONL(FILES.rivalMetrics)) if (e.slug === c.build.slug && e.kind in m) m[e.kind] += 1;
  return m;
}
function heartbeat() {
  const hb = readJSON(FILES.heartbeat, null);
  return hb ? { ...hb, alive: Date.now() - Date.parse(hb.at) < 120_000 } : null;
}
export function publicState() {
  const c = camp();
  const spend = readSpend(todayKey());
  const hours = c?.startedAt ? (Date.now() - Date.parse(c.startedAt)) / 3.6e6 : null;
  return {
    mock: CONFIG.mockLLM,
    killed: !!readControl().killed,
    runner: heartbeat(),
    stage: c?.stage || "not started",
    hours,
    target: c?.target ? { name: c.target.name, category: c.target.category, product: c.target.product } : null,
    shortlist: (c?.shortlist || []).map(({ name, category, product, score }) => ({ name, category, product, score })),
    offer: c?.offer || null,
    painMap: c?.painMap ? { reviewedCount: c.painMap.reviewedCount, complaints: c.painMap.complaints.slice(0, 5).map(({ theme, count, severity, quotes }) => ({ theme, count, severity, quote: quotes?.[0]?.text || "" })) } : null,
    strategy: c?.strategy ? { name: c.strategy.name, tagline: c.strategy.tagline, price: c.strategy.price, wedge: c.strategy.wedge, features: c.strategy.features } : null,
    build: c?.build ? { slug: c.build.slug, ok: c.build.ok, files: c.build.files, problems: c.build.problems?.slice(0, 3) } : null,
    live: !!c?.launch,
    rivalUrl: c?.launch ? `/r/${c.build.slug}/` : null,
    metrics: liveMetrics(c),
    votes: voteResults(),
    reportReady: !!c?.report,
    timeline: (c?.timeline || []).map(({ at, stage, note }) => ({ at, stage, note: mask(note) })),
    spend: { usd: spend.total, eur: spend.total / CONFIG.usdPerEur, keyEur: CONFIG.budget.keyEur },
  };
}

// ---------- HTTP plumbing ----------
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".md": "text/plain; charset=utf-8" };
const APP_CSP = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
const RIVAL_CSP = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'";
function send(res, status, body, headers = {}) {
  res.writeHead(status, { "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin", ...headers });
  res.end(body);
}
const json = (res, status, obj) => send(res, status, JSON.stringify(obj), { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
function serveFile(res, base, rel, csp, transform) {
  const target = path.resolve(base, `.${path.posix.normalize(`/${decodeURIComponent(rel)}`)}`);
  if (target !== base && !target.startsWith(base + path.sep)) return send(res, 404, "Not found");
  fs.readFile(target, (err, buf) => {
    if (err) return send(res, 404, "Not found", { "content-type": "text/plain" });
    const body = transform ? transform(buf.toString("utf8")) : buf;
    send(res, 200, body, { "content-type": TYPES[path.extname(target)] || "application/octet-stream", "content-security-policy": csp, "cache-control": "no-cache" });
  });
}
async function readBody(req, limit = 10_000) {
  let size = 0;
  const chunks = [];
  for await (const ch of req) {
    size += ch.length;
    if (size > limit) throw new HttpError(413, "Too much data.");
    chunks.push(ch);
  }
  try {
    return chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
  } catch {
    throw new HttpError(400, "Send JSON.");
  }
}
const buckets = new Map();
function limited(key, max, ms) {
  const now = Date.now();
  const arr = (buckets.get(key) || []).filter((t) => now - t < ms);
  arr.push(now);
  buckets.set(key, arr);
  return arr.length > max;
}
function clientIp(req) {
  const remote = req.socket.remoteAddress || "";
  const loop = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(remote);
  return (loop && (req.headers["cf-connecting-ip"] || String(req.headers["x-forwarded-for"] || "").split(",")[0].trim())) || remote;
}
const baseUrl = (req) => CONFIG.dashboard.publicUrl || `${req.headers["x-forwarded-proto"] || "http"}://${req.headers.host}`;
const isAdmin = (req, token) => {
  const g = Buffer.from(String(req.headers["x-admin-token"] || ""));
  const w = Buffer.from(token);
  return g.length === w.length && crypto.timingSafeEqual(g, w);
};
const sourceOf = (req, url) => String(url.searchParams.get("utm_source") || (req.headers.referer ? new URL(req.headers.referer, "http://x").hostname : "direct")).slice(0, 40);

function stream(req, res) {
  res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive", "x-accel-buffering": "no" });
  let offset = 0;
  try {
    offset = fs.statSync(FILES.events).size;
  } catch {}
  for (const e of readJSONL(FILES.events).slice(-40)) res.write(`data: ${JSON.stringify({ ts: e.ts, type: e.type, actor: e.actor, summary: mask(e.summary) })}\n\n`);
  const t = setInterval(() => {
    let size = 0;
    try {
      size = fs.statSync(FILES.events).size;
    } catch {
      return;
    }
    if (size < offset) offset = 0;
    if (size === offset) return;
    const fd = fs.openSync(FILES.events, "r");
    const buf = Buffer.alloc(size - offset);
    fs.readSync(fd, buf, 0, buf.length, offset);
    fs.closeSync(fd);
    const text = buf.toString("utf8");
    const nl = text.lastIndexOf("\n");
    if (nl < 0) return;
    offset += Buffer.byteLength(text.slice(0, nl + 1));
    for (const line of text.slice(0, nl).split("\n"))
      try {
        const e = JSON.parse(line);
        res.write(`data: ${JSON.stringify({ ts: e.ts, type: e.type, actor: e.actor, summary: mask(e.summary) })}\n\n`);
      } catch {}
  }, 800);
  const ping = setInterval(() => res.write(": ping\n\n"), 15000);
  req.on("close", () => (clearInterval(t), clearInterval(ping)));
}

const PAGES = { "/": "console.html", "/screen": "screen.html", "/vote": "vote.html" };
const seenVisit = new Map();

export function createServer() {
  const token = adminToken();
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://local");
    const p = url.pathname;
    try {
      if (req.method === "GET" && PAGES[p]) return serveFile(res, PUBLIC_DIR, PAGES[p], APP_CSP);
      if (req.method === "GET" && p.startsWith("/assets/")) return serveFile(res, path.join(ROOT, "public"), p.slice(8), APP_CSP);
      if (req.method === "GET" && p === "/healthz") return json(res, 200, { ok: true });

      // ----- the rival itself, for real visitors -----
      const rm = p.match(/^\/r\/([a-z0-9-]+)\/?(.*)$/);
      if (req.method === "GET" && rm) {
        const c = camp();
        const slug = rm[1];
        const live = c?.launch && c.build?.slug === slug;
        const preview = url.searchParams.get("preview") === "1" && c?.build?.slug === slug; // the team's own preview before launch
        if (!live && !preview) return send(res, 404, "Not found", { "content-type": "text/plain" });
        const file = rm[2] || "index.html";
        if (live && file === "index.html") {
          const k = `${hashIp(clientIp(req))}:${slug}`;
          if (Date.now() - (seenVisit.get(k) || 0) > 30 * 60_000) {
            seenVisit.set(k, Date.now());
            appendJSONL(FILES.rivalMetrics, { ts: new Date().toISOString(), slug, kind: "visits", source: sourceOf(req, url) });
          }
        }
        // The disclosure is also injected by the server: it can't be missing.
        const banner = `<div style="position:sticky;top:0;z-index:99;background:#111;color:#fff;font:13px system-ui;padding:6px 12px;text-align:center">${DISCLOSURE}</div>`;
        return serveFile(res, path.join(FILES.rivalsDir, slug), file, RIVAL_CSP, file.endsWith(".html") ? (html) => html.replace(/<body([^>]*)>/i, `<body$1>${banner}`) : null);
      }
      const am = p.match(/^\/api\/r\/([a-z0-9-]+)\/(signup|preorder)$/);
      if (am) {
        const c = camp();
        const slug = am[1];
        if (!(c?.launch && c.build?.slug === slug)) throw new HttpError(404, "Not live.");
        if (am[2] === "signup" && req.method === "POST") {
          if (limited(`su:${clientIp(req)}`, 5, 60_000)) throw new HttpError(429, "Too many attempts.");
          const { email = "", consent = false } = await readBody(req);
          if (!consent) throw new HttpError(400, "Please tick the consent box.");
          if (!isEmail(email)) throw new HttpError(400, "That doesn't look like an email.");
          const e = String(email).trim().toLowerCase().slice(0, 120);
          if (!readJSONL(FILES.rivalSignups).some((x) => x.slug === slug && x.email === e)) {
            appendJSONL(FILES.rivalSignups, { ts: new Date().toISOString(), slug, email: e, source: sourceOf(req, url) });
            appendJSONL(FILES.rivalMetrics, { ts: new Date().toISOString(), slug, kind: "signups", source: sourceOf(req, url) });
          }
          return json(res, 200, { ok: true });
        }
        if (am[2] === "preorder" && req.method === "GET") {
          if (approved("payment_link") && CONFIG.channels.paymentLink) {
            appendJSONL(FILES.rivalMetrics, { ts: new Date().toISOString(), slug, kind: "preorders", source: sourceOf(req, url) });
            return send(res, 302, "", { location: CONFIG.channels.paymentLink.replace("{amount}", "") });
          }
          return send(res, 200, `<!doctype html><meta charset="utf-8"><title>Pre-orders not open yet</title><body style="font:16px system-ui;padding:32px"><h1>Pre-orders aren't open yet</h1><p>Join the early-access list on the previous page instead.</p><p><small>${DISCLOSURE}</small></p>`, { "content-type": "text/html; charset=utf-8", "content-security-policy": RIVAL_CSP });
        }
      }

      // ----- public APIs -----
      if (req.method === "GET" && p === "/api/state") return json(res, 200, { ...publicState(), voteUrl: `${baseUrl(req)}/vote` });
      if (req.method === "GET" && p === "/api/stream") return stream(req, res);
      if (req.method === "GET" && p === "/api/qr") return send(res, 200, await QRCode.toString(`${baseUrl(req)}/vote`, { type: "svg", margin: 1, color: { dark: "#0b0d12", light: "#ffffff" } }), { "content-type": "image/svg+xml", "cache-control": "no-cache" });
      if (req.method === "GET" && p === "/api/vote/cards") {
        const b = blindCards();
        return b ? json(res, 200, b) : json(res, 404, { error: "The blind test opens once the rival is designed." });
      }
      if (req.method === "POST" && p === "/api/vote") {
        const b = blindCards();
        if (!b) throw new HttpError(409, "Not open yet.");
        const { choice, why = "" } = await readBody(req);
        if (!["A", "B"].includes(choice)) throw new HttpError(400, "Choose A or B.");
        const voter = hashIp(clientIp(req));
        const c = camp();
        if (readJSONL(FILES.rivalVotes).some((v) => v.campaignId === c.id && v.voter === voter)) throw new HttpError(409, "You already voted. Thanks!");
        appendJSONL(FILES.rivalVotes, { ts: new Date().toISOString(), campaignId: c.id, voter, choice, why: String(why).slice(0, 200) });
        return json(res, 200, { ok: true, results: voteResults() });
      }
      if (req.method === "GET" && p === "/api/vote/results") return json(res, 200, voteResults());

      // ----- admin -----
      if (p.startsWith("/api/admin/")) {
        if (!isAdmin(req, token)) return json(res, 401, { error: "Admin token required." });
        if (req.method === "GET" && p === "/api/admin/state") {
          const c = camp();
          return json(res, 200, { ...publicState(), approvals: approvals().slice().reverse(), shortlistFull: c?.shortlist || [], painMapFull: c?.painMap || null, market: c?.market || null, report: c?.report || null, signups: readJSONL(FILES.rivalSignups).filter((s) => s.slug === c?.build?.slug).length, paymentLinkConfigured: !!CONFIG.channels.paymentLink, publicUrl: CONFIG.dashboard.publicUrl || "(local only: set PUBLIC_DASHBOARD_URL to a tunnel)" });
        }
        if (req.method === "POST" && p === "/api/admin/decision") {
          const { approvalId, decision, note = "" } = await readBody(req);
          if (!["approved", "rejected"].includes(decision)) throw new HttpError(400, "approved or rejected");
          if (!approvals().some((a) => a.id === approvalId)) throw new HttpError(404, "Unknown approval.");
          appendJSONL(FILES.decisions, { approvalId, decision, note: String(note).slice(0, 300), ts: new Date().toISOString() });
          return json(res, 200, { ok: true });
        }
        if (req.method === "POST" && p === "/api/admin/pick") {
          const { index } = await readBody(req);
          if (!camp()?.shortlist?.[index]) throw new HttpError(404, "No such candidate.");
          appendJSONL(FILES.decisions, { key: `pick:${Date.now()}`, decision: "pick_target", index: Number(index), ts: new Date().toISOString() });
          return json(res, 200, { ok: true });
        }
        if (req.method === "POST" && p === "/api/admin/request") {
          const { report = false } = await readBody(req);
          const r = readJSON(FILES.requests, {});
          if (report) r.reportAt = new Date().toISOString();
          writeJSON(FILES.requests, r);
          return json(res, 200, r);
        }
        if (req.method === "POST" && p === "/api/admin/reveal") {
          const b = readJSON(BLIND, null);
          if (!b) throw new HttpError(409, "No blind test yet.");
          writeJSON(BLIND, { ...b, revealed: !!(await readBody(req)).revealed });
          return json(res, 200, { ok: true });
        }
        if (req.method === "POST" && p === "/api/admin/control") {
          const { killed } = await readBody(req);
          writeJSON(FILES.control, { killed: !!killed, at: new Date().toISOString() });
          return json(res, 200, readControl());
        }
        return json(res, 404, { error: "Unknown admin endpoint." });
      }
      return send(res, 404, "Not found", { "content-type": "text/plain" });
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      if (status === 500) console.error(err);
      if (!res.headersSent) json(res, status, { error: status === 500 ? "Something went wrong." : err.message });
    }
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  ensureDataDir();
  createServer().listen(CONFIG.dashboard.port, () => {
    const w = `http://localhost:${CONFIG.dashboard.port}`;
    console.log(`Rival: console ${w}  ·  war room ${w}/screen  ·  class vote ${w}/vote`);
  });
}
