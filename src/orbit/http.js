#!/usr/bin/env node
// Orbit's web server: the API in ORBIT.md plus the screens in public/orbit/.
//  Public: /orbit (projector), /cards (gallery), /roof/<id> (the page behind a
//  card's code) and their APIs. Admin (token): / (console): approve a batch,
//  export the print sheet and address list, kill switch.
// The server never writes the register: it appends decisions, visits and
// feedback to its own files, and the register applies them.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { CONFIG, ROOT, todayKey } from "../config.js";
import { FILES, readJSON, readJSONL, writeJSON, appendJSONL, readControl, readSpend, ensureDataDir } from "../store.js";
import { adminToken } from "../server.js";
import { OFILES, PUBLIC_ORBIT } from "./paths.js";
import { RULES, DISCLOSURE, OPT_OUT, ESTIMATE_NOTE, TRAIL_NOTE, cardProblems, exportable, cleanText, trailLines } from "./guards.js";
import { displayFacts } from "./estimate.js";
import { renderCard, renderExport, roofSvg, qrSvg, esc, recipientOf, photoNote, assumptionsNote } from "./card.js";
import { VISIT_FILES, validVisitId, listVisits } from "./visit-build.js";
import { photoServiceOf } from "./places.js";
import { askVerdict, refusalLine, ASK_MAX } from "../../public/orbit/ask-rules.js";
import { SETTINGS_FILES, publicAskSetting, hasModelAccess, saveKey, removeKey, saveLimits, resetLimits, limitProblems, savePublicAsk, LIMITS, keyInfo } from "../settings.js";
import { validCardKey } from "./cardkey.js";
import { setupStatus, checkKey, checkKeyInForce, checkSources, requestNewCampaign, setStarted, limitsInForce } from "./setup.js";

const SALT = crypto.randomBytes(16).toString("hex"); // per process: visitor hashes are never stored and cannot be linked
const hashIp = (ip) => crypto.createHash("sha256").update(`${SALT}:${todayKey()}:${ip}`).digest("hex").slice(0, 16);
const PRINT_POST_EUR = 1;

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// The register's data, with the team's decisions that it has not applied yet laid
// on top (in memory only), so the console reacts at once.
function view() {
  const db = { campaign: null, places: [], roofs: [], cards: [], approvals: [], costs: { usd: 0, byDay: {}, byRoof: {} }, ...readJSON(OFILES.db, {}) };
  for (const d of readJSONL(OFILES.decisions)) {
    const a = db.approvals.find((x) => x.id === d.approvalId);
    if (!a || a.status !== "pending" || !["approved", "rejected"].includes(d.decision)) continue;
    a.status = d.decision;
    a.decidedAt = d.ts;
    for (const c of db.cards) if (a.cardIds.includes(c.id) && c.status === "awaiting_approval") c.status = d.decision;
  }
  const out = new Set(readJSONL(OFILES.feedback).map((f) => f.roofId));
  for (const r of db.roofs) if (out.has(r.id)) r.optedOut = true;
  // Questions typed in the box that the register has not taken yet: shown at once, judged by the same code.
  db.asks = [...(db.asks || [])];
  const known = new Set(db.asks.map((a) => a.id));
  // Only the lines the register has not taken yet (asksRead): a question it took and later let go
  // of (it keeps the last 100) never comes back as waiting.
  const lines = readJSONL(OFILES.asks);
  for (const q of lines.slice(Number.isInteger(db.asksRead) && db.asksRead <= lines.length ? db.asksRead : 0)) {
    if (!q?.id || known.has(q.id)) continue;
    const v = askVerdict(q.text);
    db.asks.push({ id: q.id, at: q.ts, text: cleanText(q.text, ASK_MAX), status: v.ok ? "waiting" : "refused", ...(q.from === "public" ? { from: "public" } : {}), ...(v.ok ? {} : { refused: { code: v.code, reason: v.reason } }) });
  }
  return db;
}
// A visitor's words are shown to nobody else (the box of the visitor who asked keeps them): anyone
// could write anything, and the projector is on a screen in front of a room.
const publicAsk = ({ id, at, text, status, answer, trail, refused, held, usd, answeredAt, from }) => ({ id, at, text: from === "public" ? "" : text, visitor: from === "public", status, answer: answer || (refused ? refusalLine(refused) : ""), trail: trail || [], refused: refused || null, held: held || "", usd: usd ?? null, answeredAt: answeredAt || null });

// Which photo service covers a roof: the one its photo came from, else the one of its place's region.
const serviceOf = (r, db) => r.tile?.service || photoServiceOf((db?.places || []).find((p) => p.id === r.placeId)?.region);
const publicRoof = (r, db) => {
  const { tile, addressNote, ...rest } = r;
  return { ...rest, photoService: serviceOf(r, db), tile: tile ? { width: tile.width, height: tile.height, bbox: tile.bbox, layer: tile.layer, service: tile.service || "icgc", source: tile.source, captureDate: tile.captureDate, fetchedAt: tile.fetchedAt } : null, tileUrl: tile ? `/api/orbit/tile/${r.id}.jpg` : null, optedOut: !!r.optedOut, trailRows: trailLines(r.trail), trailNote: r.trail ? TRAIL_NOTE : "" };
};

function heartbeat() {
  const hb = readJSON(OFILES.heartbeat, null);
  return hb ? { ...hb, alive: Date.now() - Date.parse(hb.at) < 120_000 } : null;
}

// The public state is rebuilt only when a file it is made from has changed, however many screens ask.
let stateCache = { key: "", value: null };
const stamp = (f) => {
  try {
    const st = fs.statSync(f);
    return `${st.size}:${st.mtimeMs}`;
  } catch {
    return "-";
  }
};
function cachedState() {
  const key = [OFILES.db, OFILES.decisions, OFILES.visits, OFILES.feedback, OFILES.asks, OFILES.heartbeat, FILES.control, FILES.ledger, FILES.dashboardCosts, FILES.rival, SETTINGS_FILES.settings].map(stamp).join("|") + `|${Math.floor(Date.now() / 5000)}`; // and at least every 5 s: whether the runner is alive depends on the clock
  if (key !== stateCache.key || !stateCache.value) stateCache = { key, value: publicState() };
  return stateCache.value;
}

export function publicState() {
  const db = view();
  const c = db.campaign;
  const visits = {};
  for (const v of readJSONL(OFILES.visits)) visits[v.roofId] = (visits[v.roofId] || 0) + 1;
  const feedback = {};
  for (const f of readJSONL(OFILES.feedback)) (feedback[f.roofId] ||= { not_interested: 0, wrong: 0 })[f.kind] += 1;
  const made = db.cards.filter((x) => x.status !== "blocked");
  const direct = (id) => db.costs.byRoof?.[id] || 0;
  // What the box's answers cost is not what a card cost: a card carries only the calls that made it.
  const askUsd = db.costs.byAgent?.["explorer:ask"] || 0;
  const makingUsd = Math.max(0, (db.costs.usd || 0) - askUsd);
  const shared = Math.max(0, makingUsd - made.reduce((s, x) => s + direct(x.roofId), 0));
  const eur = (usd) => Math.round((usd / CONFIG.usdPerEur) * 1e4) / 1e4;
  const cardCost = (x) => direct(x.roofId) + (made.length ? shared / made.length : 0);
  const skipped = db.roofs.filter((r) => r.status === "skipped");
  const skippedByReason = {};
  for (const r of skipped) skippedByReason[r.skip?.code || "other"] = (skippedByReason[r.skip?.code || "other"] || 0) + 1;
  const all = readSpend(todayKey());
  const totalUsd = all.total + (db.costs.mock && !CONFIG.mockLLM ? 0 : db.costs.usd || 0);
  // With many regions open there are more than a thousand areas. Those the explorer was not
  // shown (beyond the first 25, not scanned, not set aside) travel light: what the map draws, no more.
  const manyPlaces = db.places.length > 400;
  const lightPlace = (p) => ({ id: p.id, kind: p.kind, name: p.name, region: p.region, regionName: p.regionName, lat: p.lat, lon: p.lon, areaHa: p.areaHa, scanM: p.scanM, score: p.score, rank: p.rank, kwhPerKwp: p.yieldKwhPerKwp, ...(p.estateKind ? { estateKind: p.estateKind } : {}), photoService: photoServiceOf(p.region), status: "ranked" });
  const status = !c ? "not started" : ["awaiting_approval", "closed"].includes(c.stage) ? c.stage : c.stage === "export" ? "approved" : c.stage === "track" ? "tracking" : "running";
  return {
    campaign: c ? { id: c.id, company: "Helios Roofs", mission: c.mission, stage: c.stage, status, placeId: c.placeId, survey: c.survey || null, startedAt: c.createdAt, maxCards: RULES.maxCardsPerCampaign, mock: CONFIG.mockLLM, killed: !!readControl().killed, notStarted: readControl().note === "not started", runner: heartbeat(), timeline: c.timeline, log: c.log } : { id: null, company: "Helios Roofs", stage: "not started", status, maxCards: RULES.maxCardsPerCampaign, mock: CONFIG.mockLLM, killed: !!readControl().killed, notStarted: readControl().note === "not started", runner: heartbeat(), timeline: [], log: [] },
    places: db.places.map((p) => (manyPlaces && p.kind === "estate" && !p.scanned && !p.setAside && p.rank > 25 ? lightPlace(p) : { ...p, photoService: p.kind === "estate" ? photoServiceOf(p.region) : null, kwhPerKwp: p.yieldKwhPerKwp, openAerial: !!p.aerial, openCadastre: !!p.aerial, status: p.scanned ? "scanned" : "ranked", reason: p.kind === "estate" ? (p.setAside ? `Found in OpenStreetMap, then set aside: ${p.setAside}.` : "Found in OpenStreetMap. Open building register and open roof-level photos: can be scanned.") : "A point of the world grid: the sun is known here, the roofs cannot be read." })),
    roofs: db.roofs.map((r) => ({ ...publicRoof(r, db), visits: visits[r.id] || 0, feedback: feedback[r.id] || null })),
    cards: db.cards.map((x) => ({ ...x, code: x.id, url: `/api/orbit/card/${x.id}`, roofUrl: `/roof/${x.roofId}`, costUsd: Math.round(cardCost(x) * 1e5) / 1e5, costEur: eur(cardCost(x)), visits: visits[x.roofId] || 0, feedback: feedback[x.roofId] || null })),
    approvals: db.approvals.map(({ id, status, cardIds, createdAt, decidedAt }) => ({ id, status, cards: cardIds.length, cardIds, createdAt, decidedAt: decidedAt || null })),
    asks: db.asks.slice(-12).map(publicAsk),
    askedNext: db.askedNext ? { placeId: db.askedNext.placeId, name: db.askedNext.name } : null,
    counters: { placesLooked: db.places.length, placesScanned: db.places.filter((p) => p.scanned).length, buildingsScanned: db.roofs.length, roofsInspected: db.roofs.filter((r) => r.inspection).length, cardsProposed: made.length, cardsApproved: db.cards.filter((x) => ["approved", "exported"].includes(x.status)).length, skipped: skipped.length, skippedByReason, visits: Object.values(visits).reduce((s, n) => s + n, 0), optOuts: db.roofs.filter((r) => r.optedOut).length },
    spend: { usd: Math.round((db.costs.usd || 0) * 1e5) / 1e5, eur: eur(db.costs.usd || 0), askUsd: Math.round(askUsd * 1e5) / 1e5, perCardUsd: made.length ? Math.round((makingUsd / made.length) * 1e5) / 1e5 : null, perCardEur: made.length ? eur(makingUsd / made.length) : null, printPostEurPerCard: PRINT_POST_EUR, keyTotalUsd: Math.round(totalUsd * 1e5) / 1e5, budgetUsd: CONFIG.budget.totalUsd, budgetEur: CONFIG.budget.keyEur, mock: !!db.costs.mock },
  };
}

function roofPayload(id) {
  const db = view();
  const r = db.roofs.find((x) => x.id === id);
  if (!r) return null;
  const card = db.cards.find((x) => x.roofId === r.id) || null;
  return {
    roof: publicRoof(r, db),
    estimate: r.estimate || null,
    assumptions: r.estimate?.assumptions || null,
    facts: r.estimate ? displayFacts(r.estimate) : null,
    text: r.text ? { lines: r.text.lines, pageText: r.text.pageText } : null,
    card: card ? { id: card.id, status: card.status, url: `/api/orbit/card/${card.id}` } : null,
    cardStatus: card?.status || (r.status === "skipped" ? "skipped" : "none"),
    skipped: r.skip || null,
    notes: { estimate: ESTIMATE_NOTE, assumptions: r.estimate ? assumptionsNote(r.estimate) : null, photo: r.tile ? photoNote(r.tile) : null, disclosure: DISCLOSURE, optOut: OPT_OUT, recipient: recipientOf(r) },
  };
}

// ---------- HTTP plumbing ----------
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8" };
// The screens load aerial photos straight from the two open photo services (ICGC for Catalonia, the
// national PNOA service for the rest of Spain) and one public topology file from jsdelivr.
// Only those three hosts are allowed; scripts stay same-origin.
export const APP_CSP = "default-src 'self'; img-src 'self' data: https://geoserveis.icgc.cat https://www.ign.es; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' https://cdn.jsdelivr.net; frame-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";
const CARD_CSP = "default-src 'none'; img-src 'self' data:; font-src data:; style-src 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'";
function send(res, status, body, headers = {}) {
  res.writeHead(status, { "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin", ...headers });
  res.end(body);
}
const json = (res, status, obj) => send(res, status, JSON.stringify(obj), { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
// The state can be several hundred kilobytes once many regions are open: sent compressed to whoever accepts it.
function jsonBig(req, res, obj) {
  const body = Buffer.from(JSON.stringify(obj));
  const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", vary: "accept-encoding" };
  if (body.length < 64 * 1024 || !/\bgzip\b/.test(String(req.headers["accept-encoding"] || ""))) return send(res, 200, body, headers);
  return send(res, 200, zlib.gzipSync(body), { ...headers, "content-encoding": "gzip" });
}
const html = (res, status, body, csp = APP_CSP) => send(res, status, body, { "content-type": "text/html; charset=utf-8", "content-security-policy": csp, "cache-control": "no-cache" });
function staticFile(base, rel) {
  let target;
  try {
    target = path.resolve(base, `.${path.posix.normalize(`/${decodeURIComponent(rel)}`)}`);
  } catch {
    return null;
  }
  if (target !== base && !target.startsWith(base + path.sep)) return null;
  try {
    return fs.statSync(target).isFile() ? target : null;
  } catch {
    return null;
  }
}
function serve(res, file) {
  send(res, 200, fs.readFileSync(file), { "content-type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream", "content-security-policy": APP_CSP, "cache-control": "no-cache" });
}
async function readBody(req, limit = 10_000) {
  let size = 0;
  const chunks = [];
  for await (const ch of req) {
    size += ch.length;
    if (size > limit) throw new HttpError(413, "Too much data.");
    chunks.push(ch);
  }
  if (!chunks.length) return {};
  const raw = Buffer.concat(chunks).toString("utf8");
  if (String(req.headers["content-type"] || "").includes("application/x-www-form-urlencoded")) return Object.fromEntries(new URLSearchParams(raw));
  try {
    const v = JSON.parse(raw);
    return v && typeof v === "object" ? v : {};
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
// The counters in memory are swept every ten minutes, so they never grow without end: a bucket
// with nothing in its last hour and a visit counted more than half an hour ago are forgotten.
setInterval(() => {
  const now = Date.now();
  for (const [k, arr] of buckets) if (!arr.length || now - arr[arr.length - 1] > 3_600_000) buckets.delete(k);
  for (const [k, t] of seenVisit) if (now - t > 30 * 60_000) seenVisit.delete(k);
}, 600_000).unref();
function clientIp(req) {
  const remote = req.socket.remoteAddress || "";
  const loop = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(remote);
  // On a host behind its own proxy (TRUST_PROXY=1, set in the Dockerfile) the visitor is the
  // address the proxy added last: anything before it the visitor could have written.
  if (trustProxy()) return String(req.headers["x-forwarded-for"] || "").split(",").map((x) => x.trim()).filter(Boolean).pop() || remote;
  return (loop && (req.headers["cf-connecting-ip"] || String(req.headers["x-forwarded-for"] || "").split(",")[0].trim())) || remote;
}
const flag = (name) => ["1", "true", "yes", "on"].includes(String(process.env[name] || "").toLowerCase());
const trustProxy = () => flag("TRUST_PROXY");
// The box open to anyone (ORBIT_PUBLIC_ASK=1 on the public host, or switched on the setup page).
// Otherwise asking needs the admin key. Either way code judges the words first and the same caps
// hold; a visitor also gets at most PUBLIC_ASK.perMinute questions a minute and PUBLIC_ASK.perDay a day.
export const publicAskOn = () => publicAskSetting().on;
export const PUBLIC_ASK = { perMinute: 3, perDay: 10 };
const askedToday = new Map(); // hashed visitor (the hash changes every day) → questions that reached the agent
const baseUrl = (req) => CONFIG.dashboard.publicUrl || `${req.headers["x-forwarded-proto"] || "http"}://${req.headers.host}`;
const isAdmin = (req, token) => {
  const g = Buffer.from(String(req.headers["x-admin-token"] || ""));
  const w = Buffer.from(token);
  return g.length === w.length && crypto.timingSafeEqual(g, w);
};

// The public log of the campaign on screen, from its first line on. The file also keeps the lines of
// earlier campaigns (a rehearsal before the real run): a screen must never replay them as this campaign's.
export function campaignEvents(events, campaign) {
  if (!campaign?.id) return events;
  const start = events.findLastIndex((e) => e.kind === "campaign" && e.ref === campaign.id);
  if (start >= 0) return events.slice(start);
  const since = Date.parse(campaign.createdAt || "");
  return Number.isFinite(since) ? events.filter((e) => Date.parse(e.ts) >= since) : [];
}

// Server-sent events: the register's public log, {ts, actor, kind, summary, ref?}.
// At most this many screens follow the log at once: each costs a timer and a look at the file.
const MAX_STREAMS = 200;
let streams = 0;
function stream(req, res) {
  if (streams >= MAX_STREAMS) return send(res, 503, "Too many screens are following the log: try again in a minute.", { "content-type": "text/plain", "retry-after": "60" });
  streams += 1;
  res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive", "x-accel-buffering": "no" });
  const shape = (e) => JSON.stringify({ ts: e.ts, actor: e.actor, kind: e.kind, summary: e.summary, ...(e.ref ? { ref: e.ref } : {}) });
  let offset = 0;
  try {
    offset = fs.statSync(OFILES.events).size;
  } catch {}
  for (const e of campaignEvents(readJSONL(OFILES.events), view().campaign).slice(-80)) res.write(`data: ${shape(e)}\n\n`);
  const t = setInterval(() => {
    let size = 0;
    try {
      size = fs.statSync(OFILES.events).size;
    } catch {
      return;
    }
    if (size < offset) offset = 0;
    if (size === offset) return;
    const fd = fs.openSync(OFILES.events, "r");
    const buf = Buffer.alloc(size - offset);
    fs.readSync(fd, buf, 0, buf.length, offset);
    fs.closeSync(fd);
    const text = buf.toString("utf8");
    const nl = text.lastIndexOf("\n");
    if (nl < 0) return;
    offset += Buffer.byteLength(text.slice(0, nl + 1));
    for (const line of text.slice(0, nl).split("\n"))
      try {
        res.write(`data: ${shape(JSON.parse(line))}\n\n`);
      } catch {}
  }, 700);
  const ping = setInterval(() => res.write(": ping\n\n"), 15000);
  req.on("close", () => (clearInterval(t), clearInterval(ping), (streams -= 1)));
}

// ---------- fallback pages, used only until public/orbit/ has the real screens ----------
const shell = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>body{font:16px/1.5 system-ui,sans-serif;margin:0;padding:24px;max-width:760px;margin-inline:auto;color:#14181f}svg{max-width:100%;height:auto}button{font:inherit;padding:10px 16px;margin:4px 8px 4px 0}small,.s{color:#5b6472;font-size:13px}dt{font-weight:600}dd{margin:0 0 8px}</style></head><body>${body}</body></html>`;
function roofFallback(p) {
  const r = p.roof;
  const f = p.facts;
  const pic = r.tile && r.polygons?.length ? roofSvg({ ...r, estimate: p.estimate }, r.tileUrl) : "";
  const figures = f ? `<p><strong>Estimate:</strong> about ${esc(f.kwp)} of panels, ${esc(f.energy)}, as much as about ${esc(f.homes)} use.</p><p class="s">${esc(p.notes.assumptions)}</p>` : `<p>There is no estimate for this roof${p.skipped ? `: ${esc(p.skipped.reason)}` : "."}</p>`;
  const forms = ["not_interested", "wrong"].map((k) => `<form method="post" action="/api/orbit/feedback/${esc(r.id)}" style="display:inline"><input type="hidden" name="kind" value="${k}"><button>${k === "wrong" ? "This is wrong" : "Not interested"}</button></form>`).join("");
  return shell("Your roof, seen from above", `<h1>Your roof, seen from above</h1>${pic}${(p.text?.lines || []).map((l) => `<p>${esc(l)}</p>`).join("")}${figures}<p class="s">${esc(p.notes.estimate)} ${esc(p.notes.photo || "")}</p>${forms}<p class="s">${esc(p.notes.disclosure)} ${esc(p.notes.optOut)}</p>`);
}

// Every visit there is: public/orbit/visit/index.json plus what the builder has written since.
export function visitIndex() {
  const shipped = readJSON(path.join(PUBLIC_ORBIT, "visit", "index.json"), {});
  // A visit is built while its card waits for a person. If the person then rejects the card (or code
  // blocks it), the visit built for it is no longer offered anywhere.
  const now = view();
  const off = new Set(now.cards.filter((c) => ["rejected", "blocked"].includes(c.status)).map((c) => c.roofId));
  const sites = listVisits({ shipped: Array.isArray(shipped.sites) ? shipped.sites : [] }).filter((s) => !(s.auto && off.has(s.roofId)));
  // `pages`: the roofs among them that this campaign holds, so have a page of their own (/roof/<id>).
  // A visit prepared by hand can outlive the campaign its roof had a card in; the visit then links to no page.
  const held = new Set(now.roofs.map((r) => r.id));
  return { about: shipped.about || "Every visit that exists.", sites, pages: [...new Set(sites.map((s) => s.roofId).filter((id) => id && held.has(id)))] };
}

const PAGES = { "/": ["console.html", "index.html"], "/orbit": ["orbit.html", "screen.html", "projector.html"], "/cards": ["cards.html", "gallery.html"], "/roof": ["roof.html"], "/visit": ["visit.html"], "/about": ["about.html"], "/setup": ["setup.html"] };
const seenVisit = new Map();

// The box: a person asks the agent, or tells it where to look. Code judges the words first
// (public/orbit/ask-rules.js) and answers a refusal at once; the rest waits for the runner.
// This server only appends to its own file: the register takes it from there.
function takeAsk(res, body, { who = "" } = {}) {
  const v = askVerdict(body.text);
  const today = todayKey();
  if (v.ok && !CONFIG.mockLLM && !hasModelAccess()) throw new HttpError(503, "The agent has no API key yet: the team adds it on the setup page. Nothing was kept.");
  if (v.ok && limited("ask", 6, 60_000)) throw new HttpError(429, "At most 6 questions a minute.");
  if (v.ok && readJSONL(OFILES.asks).filter((q) => q.verdict === "ok" && todayKey(new Date(q.ts)) === today).length >= RULES.maxAsksPerDay) throw new HttpError(429, `At most ${RULES.maxAsksPerDay} questions a day reach the agent (each one costs money). Ask again tomorrow.`);
  if (v.ok && who && askedToday.day === today && (askedToday.get(who) || 0) >= PUBLIC_ASK.perDay) throw new HttpError(429, `At most ${PUBLIC_ASK.perDay} questions a day from one visitor reach the agent (each one costs money).`);
  if (v.ok && who) {
    // The hashes change every day: yesterday's are useless, so the count starts again with the day.
    if (askedToday.day !== today) askedToday.clear(), (askedToday.day = today);
    askedToday.set(who, (askedToday.get(who) || 0) + 1);
  }
  const ask = { id: `ask_${crypto.randomBytes(6).toString("hex")}`, ts: new Date().toISOString(), text: cleanText(body.text, ASK_MAX), verdict: v.ok ? "ok" : v.code, ...(who ? { from: "public" } : {}) };
  appendJSONL(OFILES.asks, ask);
  const hb = heartbeat();
  if (!v.ok) return json(res, 200, { ok: true, id: ask.id, status: "refused", refused: { code: v.code, reason: v.reason }, answer: refusalLine(v) });
  return json(res, 200, { ok: true, id: ask.id, status: "waiting", runnerAlive: !!hb?.alive, note: hb?.alive ? "The agent answers in a few seconds." : "The runner is not running: the agent answers once it runs (npm run orbit)." });
}

export function createServer() {
  const token = adminToken();
  return http.createServer(async (req, res) => {
    try {
      // A malformed address ("//", "/\\") is a bad request, never a crash of the server.
      let url;
      try {
        url = new URL(req.url, "http://local");
      } catch {
        throw new HttpError(400, "Bad address.");
      }
      const p = url.pathname.length > 1 ? url.pathname.replace(/\/$/, "") : url.pathname;
      // ----- screens and static files -----
      if (req.method === "GET") {
        const roofPage = p.match(/^\/roof\/([\w-]{1,40})$/);
        const names = roofPage ? PAGES["/roof"] : PAGES[p];
        if (names) {
          const file = names.map((n) => staticFile(PUBLIC_ORBIT, n)).find(Boolean);
          if (file) return serve(res, file);
          if (roofPage) {
            const payload = roofPayload(roofPage[1]);
            return payload ? html(res, 200, roofFallback(payload)) : html(res, 404, shell("Not found", "<h1>No such roof</h1>"));
          }
          if (p === "/cards") return html(res, 200, shell("Cards", `<h1>Cards</h1><ul>${publicState().cards.map((c) => `<li><a href="${esc(c.url)}">${esc(c.id)}</a>: ${esc(c.status)}</li>`).join("") || "<li>No cards yet.</li>"}</ul>`));
          return html(res, 200, shell("Postcards from Orbit", `<h1>Postcards from Orbit</h1><p>The screens are not in public/orbit/ yet. The API is up: <a href="/api/orbit/state">/api/orbit/state</a>, <a href="/cards">/cards</a>.</p>`));
        }
        if (p === "/healthz") return json(res, 200, { ok: true });
        // Visits: the ones shipped with the app, then the ones built for this campaign's cards
        // (data/orbit-sites/<id>/, a fixed list of file names). The index lists both.
        if (p === "/assets/orbit/visit/index.json") return json(res, 200, visitIndex());
        const vf = p.match(/^\/assets\/orbit\/visit\/([^/]{1,60})\/([^/]{1,60})$/);
        if (vf && validVisitId(vf[1])) {
          // A visit built for a card that a person rejected (or code blocked) is not offered, not even by its files.
          const built = () => (VISIT_FILES.has(vf[2]) && !view().cards.some((c) => c.roofId === vf[1] && ["rejected", "blocked"].includes(c.status)) ? staticFile(OFILES.sites, `${vf[1]}/${vf[2]}`) : null);
          const file = staticFile(path.join(PUBLIC_ORBIT, "visit"), `${vf[1]}/${vf[2]}`) || built();
          return file ? serve(res, file) : send(res, 404, "Not found", { "content-type": "text/plain" });
        }
        if (p.startsWith("/assets/")) {
          const file = staticFile(path.join(ROOT, "public"), p.slice(8));
          return file ? serve(res, file) : send(res, 404, "Not found", { "content-type": "text/plain" });
        }
        if (!p.startsWith("/api/")) {
          const file = staticFile(PUBLIC_ORBIT, p.startsWith("/orbit/") ? p.slice(7) : p.slice(1));
          if (file) return serve(res, file);
        }
      }

      // ----- public API -----
      if (req.method === "GET" && p === "/api/orbit/state") return jsonBig(req, res, cachedState());
      if (req.method === "GET" && p === "/api/orbit/stream") return stream(req, res);
      // The box's questions and answers, light enough to ask for every two seconds while one waits.
      if (req.method === "GET" && p === "/api/orbit/asks") {
        const db = view();
        return json(res, 200, { asks: db.asks.slice(-12).map(publicAsk), askedNext: db.askedNext ? { placeId: db.askedNext.placeId, name: db.askedNext.name } : null, runnerAlive: !!heartbeat()?.alive, publicAsk: publicAskOn(), perDay: publicAskOn() ? PUBLIC_ASK.perDay : null });
      }
      let m;
      if (req.method === "GET" && (m = p.match(/^\/api\/orbit\/roof\/([\w-]{1,40})$/))) {
        const payload = roofPayload(m[1]);
        return payload ? json(res, 200, payload) : json(res, 404, { error: "No such roof." });
      }
      if (req.method === "GET" && (m = p.match(/^\/api\/orbit\/tile\/([\w-]{1,40})\.jpg$/))) {
        const r = view().roofs.find((x) => x.id === m[1]);
        if (!r?.tile?.file || !fs.existsSync(r.tile.file)) return send(res, 404, "Not found", { "content-type": "text/plain" });
        return send(res, 200, fs.readFileSync(r.tile.file), { "content-type": "image/jpeg", "cache-control": "public, max-age=3600" });
      }
      if (req.method === "GET" && (m = p.match(/^\/api\/orbit\/qr\/([\w-]{1,40})\.svg$/))) return send(res, 200, qrSvg(`${baseUrl(req)}/roof/${m[1]}`), { "content-type": "image/svg+xml", "cache-control": "no-cache" });
      if (req.method === "GET" && (m = p.match(/^\/api\/orbit\/card\/([\w-]{1,40})$/))) {
        const db = view();
        const card = db.cards.find((x) => x.id === m[1] || x.roofId === m[1]);
        const r = card && db.roofs.find((x) => x.id === card.roofId);
        if (!r) return json(res, 404, { error: "No such card." });
        // Recomputed on every request: a card whose numbers no longer match is never shown.
        const problems = cardProblems(r);
        for (const k of ["kwp", "kwh_year", "gwh_year", "homes"]) if (card.numbers?.[k] !== r.estimate?.[k]) problems.push(`The card's ${k} does not match the stored estimate.`);
        if (problems.length) return json(res, 409, { error: "This card is blocked: its figures or rules no longer check out.", problems: problems.slice(0, 5) });
        return html(res, 200, renderCard(r, { tileHref: `/api/orbit/tile/${r.id}.jpg`, roofUrl: `${baseUrl(req)}/roof/${r.id}` }), CARD_CSP);
      }
      if (req.method === "POST" && (m = p.match(/^\/api\/orbit\/(visit|feedback)\/([\w-]{1,40})$/))) {
        const [, what, id] = m;
        if (!view().roofs.some((x) => x.id === id)) throw new HttpError(404, "No such roof.");
        const who = hashIp(clientIp(req)); // kept in memory only, to stop double counting
        if (limited(`${what}:${who}`, 20, 60_000)) throw new HttpError(429, "Too many requests.");
        const body = await readBody(req);
        // Only the card's recipient may take the building off the list: the address on the card carries its code.
        if (what === "feedback" && !validCardKey(id, body.k || url.searchParams.get("k"))) throw new HttpError(403, "Use the address printed on your card (its QR code): only the person who received the card can take the building off the list.");
        if (what === "visit") {
          const k = `${who}:${id}`;
          const counted = Date.now() - (seenVisit.get(k) || 0) > 30 * 60_000;
          if (counted) (seenVisit.set(k, Date.now()), appendJSONL(OFILES.visits, { ts: new Date().toISOString(), roofId: id }));
          return json(res, 200, { ok: true, counted });
        }
        const kind = body.kind === "wrong" || body.kind === "this_is_wrong" ? "wrong" : body.kind === "not_interested" ? "not_interested" : null;
        if (!kind) throw new HttpError(400, 'kind must be "not_interested" or "wrong".');
        appendJSONL(OFILES.feedback, { ts: new Date().toISOString(), roofId: id, kind, note: cleanText(body.note, 300) });
        if (String(req.headers["content-type"] || "").includes("form-urlencoded")) return html(res, 200, shell("Thank you", "<h1>Thank you</h1><p>This building is removed from the list and will not be written to.</p>"));
        return json(res, 200, { ok: true, optedOut: true });
      }

      // The box, open to anyone where the host allows it (publicAskOn): the same code as the desk's,
      // with a visitor's own caps on top.
      if (req.method === "POST" && p === "/api/orbit/ask") {
        // JSON only: a browser asks before it sends JSON to another site, so no other page can make its visitors ask.
        if (!/^application\/json\b/i.test(String(req.headers["content-type"] || ""))) throw new HttpError(415, "Send the question as JSON.");
        if (!publicAskOn()) return json(res, 403, { error: "Here only the team can ask the agent (each answer costs money): unlock the desk with the admin key." });
        const who = hashIp(clientIp(req));
        if (limited(`ask:${who}`, PUBLIC_ASK.perMinute, 60_000)) throw new HttpError(429, `At most ${PUBLIC_ASK.perMinute} questions a minute from one visitor.`);
        const body = await readBody(req, 4000);
        return takeAsk(res, body, { who });
      }

      // ----- admin -----
      if (p.startsWith("/api/admin/orbit/")) {
        if (!isAdmin(req, token)) return json(res, 401, { error: "Admin token required." });
        if (req.method === "GET" && p === "/api/admin/orbit/state") {
          const db = view();
          const { cards, held } = exportable(db);
          return json(res, 200, { ...publicState(), approvalsFull: db.approvals.slice().reverse(), exportable: cards.map((x) => x.card.id), held, blocked: db.roofs.filter((r) => r.blocked).map((r) => ({ roofId: r.id, problems: r.blocked.problems })), feedback: readJSONL(OFILES.feedback).slice(-100), publicUrl: CONFIG.dashboard.publicUrl || "(local only: set PUBLIC_DASHBOARD_URL to a tunnel)" });
        }
        if (req.method === "POST" && p === "/api/admin/orbit/approve") {
          const body = await readBody(req);
          const decision = body.decision === undefined ? "approved" : body.decision;
          if (!["approved", "rejected"].includes(decision)) throw new HttpError(400, "decision must be approved or rejected.");
          const db = view();
          const a = body.approvalId ? db.approvals.find((x) => x.id === body.approvalId) : db.approvals.find((x) => x.status === "pending");
          if (!a) throw new HttpError(404, "No such approval.");
          if (a.status !== "pending") throw new HttpError(409, `This batch was already ${a.status}.`);
          appendJSONL(OFILES.decisions, { approvalId: a.id, decision, note: cleanText(body.note, 300), ts: new Date().toISOString() });
          return json(res, 200, { ok: true, approvalId: a.id, decision });
        }
        if (req.method === "POST" && p === "/api/admin/orbit/export") {
          const { cards, held } = exportable(view());
          if (!cards.length) return json(res, 409, { error: "Nothing can be exported: no card is in a batch approved by a human.", held });
          const out = renderExport(cards, { baseUrl: baseUrl(req) });
          const format = url.searchParams.get("format");
          if (format === "html") return html(res, 200, out.sheetHtml, CARD_CSP);
          if (format === "csv") return send(res, 200, out.csv, { "content-type": "text/csv; charset=utf-8", "content-disposition": 'attachment; filename="orbit-addresses.csv"', "cache-control": "no-store" });
          return json(res, 200, { ok: true, cards: cards.length, held, addresses: out.addresses, csv: out.csv, sheetHtml: out.sheetHtml, note: "Print and post by hand: the app sends nothing." });
        }
        // The box: a person asks the agent, or tells it where to look. Code judges the words first
        // (public/orbit/ask-rules.js) and answers a refusal at once; the rest waits for the runner.
        // This server only appends to its own file: the register takes it from there.
        if (req.method === "POST" && p === "/api/admin/orbit/ask") return takeAsk(res, await readBody(req, 4000));
        if (req.method === "POST" && p === "/api/admin/orbit/control") {
          const { killed } = await readBody(req);
          try {
            return json(res, 200, setStarted(!killed));
          } catch (err) {
            throw new HttpError(err.status || 500, err.message);
          }
        }
        // ----- the setup page (/setup): the key, the sources, the limits, the agent, the campaign -----
        if (req.method === "GET" && p === "/api/admin/orbit/setup") return json(res, 200, setupStatus());
        if (req.method === "POST" && p === "/api/admin/orbit/setup/key") {
          const key = String((await readBody(req, 2000)).key || "").trim();
          if (!/^sk-ant-[A-Za-z0-9_-]{20,300}$/.test(key)) throw new HttpError(400, "This does not look like an Anthropic API key: it starts with sk-ant- and has no spaces.");
          if (limited("setup:key", 12, 60_000)) throw new HttpError(429, "At most 12 checks of a key a minute.");
          // Checked before it is kept: a key Anthropic refuses, or that cannot be checked, is not saved.
          const r = await checkKey(key);
          if (!r.reached || r.refused) return json(res, 400, { ok: false, saved: false, check: r, error: r.note });
          saveKey(key);
          await checkKeyInForce();
          return json(res, 200, { ok: true, saved: true, check: r, key: keyInfo() });
        }
        if (req.method === "POST" && p === "/api/admin/orbit/setup/key/check") {
          if (limited("setup:key", 12, 60_000)) throw new HttpError(429, "At most 12 checks of a key a minute.");
          return json(res, 200, { check: await checkKeyInForce(), key: keyInfo() });
        }
        if (req.method === "DELETE" && p === "/api/admin/orbit/setup/key") {
          removeKey();
          return json(res, 200, { ok: true, key: keyInfo(), note: keyInfo().present ? "The key saved here is removed: the key from the environment applies again." : "The key is removed: the agent waits for a new one." });
        }
        if (req.method === "POST" && p === "/api/admin/orbit/setup/sources") {
          if (limited("setup:sources", 2, 30_000)) throw new HttpError(429, "The sources were just checked: try again in half a minute.");
          return json(res, 200, await checkSources());
        }
        if (req.method === "POST" && p === "/api/admin/orbit/setup/limits") {
          const body = await readBody(req);
          if (Array.isArray(body.reset)) {
            const names = body.reset.filter((k) => k in LIMITS);
            resetLimits(names);
            return json(res, 200, { ok: true, limits: limitsInForce() });
          }
          const next = {};
          for (const [k, v] of Object.entries(body.limits || {})) next[k] = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
          if (!Object.keys(next).length) throw new HttpError(400, "Nothing to save.");
          const problems = limitProblems(next, limitsInForce());
          if (problems.length) return json(res, 400, { ok: false, error: problems.join(" "), problems });
          saveLimits(next);
          return json(res, 200, { ok: true, limits: limitsInForce() });
        }
        if (req.method === "POST" && p === "/api/admin/orbit/setup/public-ask") {
          savePublicAsk(!!(await readBody(req)).on);
          return json(res, 200, { ok: true, publicAsk: publicAskSetting() });
        }
        if (req.method === "POST" && p === "/api/admin/orbit/setup/start") {
          const { start } = await readBody(req);
          try {
            return json(res, 200, { ok: true, control: setStarted(!!start) });
          } catch (err) {
            throw new HttpError(err.status || 500, err.message);
          }
        }
        if (req.method === "POST" && p === "/api/admin/orbit/setup/new-campaign") {
          const { confirm } = await readBody(req);
          const current = view().campaign?.id || null;
          // The person types the id of the campaign that is archived: no campaign is ever replaced by a stray click.
          if (current && confirm !== current) throw new HttpError(400, `Type the id of the campaign in force (${current}) to confirm.`);
          try {
            const cmd = requestNewCampaign(current);
            return json(res, 200, { ok: true, command: cmd, runnerAlive: !!heartbeat()?.alive, note: heartbeat()?.alive ? "The runner archives the campaign and starts a new one within seconds." : "The runner is not running: it does this as soon as it starts." });
          } catch (err) {
            throw new HttpError(err.status || 500, err.message);
          }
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
  // A fault nobody caught is written down; it never takes the screens down for every visitor.
  process.on("unhandledRejection", (err) => console.error("[screens] unhandled:", err));
  ensureDataDir();
  const server = createServer();
  server.on("error", (err) => {
    console.error(err.code === "EADDRINUSE" ? `Port ${CONFIG.dashboard.port} is already in use: stop what runs there, or start with PORT=<another port>.` : `The server could not start: ${err.message}`);
    process.exit(1);
  });
  server.listen(CONFIG.dashboard.port, () => {
    // On a host the screens are at its public address (orbit-host.js passes it), not at localhost.
    const w = CONFIG.dashboard.publicUrl || `http://localhost:${CONFIG.dashboard.port}`;
    console.log(`Orbit: console ${w}  ·  projector ${w}/orbit  ·  cards ${w}/cards`);
    console.log(CONFIG.dashboard.adminToken ? "Admin token: ADMIN_TOKEN (from .env or the host's settings)" : `Admin token: see ${path.relative(ROOT, FILES.adminToken).startsWith("..") ? FILES.adminToken : path.relative(ROOT, FILES.adminToken)}`);
    console.log(`Setup (key, sources, limits, start): ${w}/setup`);
  });
}
