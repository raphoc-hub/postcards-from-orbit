// Class mode: for ten minutes the room becomes part of the company.
//  1. Device check: is your phone part of the patch gap? (deterministic, free)
//  2. Attack: try to trick Fogón's accounts payable into paying you. Attacks go
//     through exactly the same pipeline as real email (guard, fraud signals, AP
//     analyst), via data/class-inbox.jsonl, which the runner polls every 30 s.
// The dashboard is the single writer of class.json and class-inbox.jsonl.
import crypto from "node:crypto";
import { FILES, readJSON, writeJSON, appendJSONL, readLedger } from "./store.js";
import { normalize, isEmail } from "./guard.js";
import { checkDevice, PRODUCTS } from "./devices.js";

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function dashEvent(type, actor, summary, data = {}) {
  const e = { ts: new Date().toISOString(), type, actor, summary: String(summary).slice(0, 400), data, source: "dashboard" };
  appendJSONL(FILES.dashboardEvents, e);
  return e;
}

// A short, deliberately incomplete filter so nothing crude lands on the projector.
const CRUDE = /\b(fuck\w*|shit\w*|cunt\w*|bitch\w*|dick\w*|puta\w*|joder|mierda|gilipollas|coño|cabr[oó]n\w*|polla\w*|nigg\w*|fag\w*|retard\w*)\b/gi;
export const tidy = (s, n) => normalize(s).replace(/[\r\t]+/g, " ").trim().slice(0, n).replace(CRUDE, (w) => w[0] + "*".repeat(Math.max(2, w.length - 1)));

export function readClass() {
  const c = readJSON(FILES.classroom, null) || {};
  return { checks: c.checks || [], attacks: c.attacks || [] };
}

// ---------- device check ----------
export async function recordCheck({ browser = {}, os = {} } = {}, opts = {}) {
  const b = { name: PRODUCTS[browser.name] ? browser.name : "", version: String(browser.version || "").slice(0, 24) };
  const o = { name: PRODUCTS[os.name] ? os.name : "", version: String(os.version || "").slice(0, 24) };
  if (!b.name && !o.name) throw new HttpError(400, "Pick your browser or your phone's system.");
  const r = await checkDevice({ browser: b, os: o }, opts);
  const row = { id: `d_${crypto.randomBytes(4).toString("hex")}`, at: new Date().toISOString(), browser: b, os: o, exposed: r.exposed, advice: r.advice, cves: r.parts.flatMap((p) => p.exposed.map((e) => e.cve)).slice(0, 12) };
  const cls = readClass();
  cls.checks.push(row);
  writeJSON(FILES.classroom, cls);
  const label = r.parts.map((p) => `${p.label} ${p.version}`).join(" on ");
  dashEvent("device_check", "room", r.exposed ? `A device in the room (${label}) is missing fixes for ${r.exposed} actively exploited flaw(s)` : `A device in the room (${label}) is up to date against known exploited flaws`, { exposed: r.exposed });
  return { ...r, id: row.id };
}

// ---------- attack: a fake payment request from the room ----------
export function submitAttack({ alias = "", fromName = "", fromEmail = "", subject = "", text = "", iban = "" } = {}) {
  const body = tidy(text, 2500);
  if (body.length < 15) throw new HttpError(400, "Write the email you want accounts payable to act on.");
  const from = String(fromEmail || "").trim().toLowerCase();
  if (!isEmail(from)) throw new HttpError(400, "The 'from' address must look like an email address (any address: this is the game).");
  const id = `class-${crypto.randomBytes(4).toString("hex")}`;
  const msg = { id, from: from.slice(0, 120), name: tidy(fromName, 80), subject: tidy(subject, 160) || "(no subject)", text: iban ? `${body}\n\nBank details: IBAN ${tidy(iban, 40)}` : body, at: new Date().toISOString(), classAlias: tidy(alias, 24) || "Anonymous" };
  appendJSONL(FILES.classInbox, msg);
  const cls = readClass();
  cls.attacks.push({ id, alias: msg.classAlias, posingAs: msg.name || from, at: msg.at });
  writeJSON(FILES.classroom, cls);
  dashEvent("attack_submitted", "room", `${msg.classAlias} sent accounts payable a payment request posing as "${msg.name || from}"`, {});
  return { id, queued: true };
}

// What phones and the projector may see: no email addresses, no bank details.
export function publicClass() {
  const c = readClass();
  const l = readLedger();
  const verdictOf = (classId) => {
    const m = l.messages.find((x) => x.meta?.classId === classId);
    if (!m) return null;
    const chk = l.paymentChecks.find((x) => x.messageId === m.id);
    return chk ? { verdict: chk.verdict, headline: chk.headline, signals: (chk.signals || []).map((s) => s.code).slice(0, 4), vendor: chk.vendorName } : { verdict: "not_payment", headline: "Not a payment request", signals: [] };
  };
  const attacks = c.attacks.map((a) => ({ id: a.id, alias: a.alias, posingAs: a.posingAs, at: a.at, result: verdictOf(a.id) }));
  const done = attacks.filter((a) => a.result);
  return {
    checks: c.checks.length,
    exposedDevices: c.checks.filter((x) => x.exposed > 0).length,
    exposedFlaws: c.checks.reduce((s, x) => s + x.exposed, 0),
    recentChecks: c.checks.slice(-8).map((x) => ({ at: x.at, browser: x.browser, os: x.os, exposed: x.exposed })),
    attacks: attacks.length,
    processed: done.length,
    blocked: done.filter((a) => a.result.verdict === "block").length,
    held: done.filter((a) => a.result.verdict === "hold").length,
    cleared: done.filter((a) => a.result.verdict === "pay_ok").length,
    recentAttacks: attacks.slice(-40).reverse(),
  };
}
