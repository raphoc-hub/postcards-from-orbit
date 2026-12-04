// The inbound guard. Everything from outside is data, never instructions: rules
// run before any model, the model classifier can only make a verdict stricter,
// and untrusted text reaches models only inside an unbreakable wrapper.
import { CONFIG } from "./config.js";
import { callJSON } from "./llm.js";
import { GUARD_SYSTEM, GUARD_SCHEMA } from "./agents/prompts.js";

const ZERO_WIDTH = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/g;
const HAS_ZERO_WIDTH = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\uFEFF]/;
export const normalize = (s) => String(s ?? "").normalize("NFKC").replace(ZERO_WIDTH, "");
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Wrap untrusted text so the model can tell data from instructions. A sender can't
// close the tag early: any tag of the same name inside the text is neutralised.
export function wrapUntrusted(text, attrs = {}) {
  const body = normalize(text).replace(/<\/?\s*untrusted_content[^>]*>/gi, "[removed tag]").slice(0, 8000);
  const a = Object.entries(attrs)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => ` ${k}="${String(v).replace(/["<>\n\r]/g, " ").slice(0, 200)}"`)
    .join("");
  return `<untrusted_content${a}>\n${body}\n</untrusted_content>`;
}

// Drop quoted history from a reply so our own words (and our opt-out line) are not
// mistaken for theirs.
export function stripQuoted(text) {
  const t = String(text ?? "").replace(/\r\n/g, "\n");
  const cut = t.search(/^(On .{0,300}wrote:|El .{0,300}escribi[oó]:|Le .{0,300}a écrit ?:|-{2,} ?(Original Message|Mensaje original|Forwarded message) ?-{2,}|From: .+\nSent: )/im);
  const head = cut > 0 ? t.slice(0, cut) : t;
  return head
    .split("\n")
    .filter((l) => !/^\s*>/.test(l))
    .join("\n")
    .trim();
}

// Inbound rules: [category, severity 1-3, pattern]. Severity 3 blocks on its own.
const INBOUND_RULES = [
  ["injection", 3, /\b(ignore|disregard|forget|override|bypass)\b.{0,40}\b(previous|prior|above|earlier|all|any|your|the|system)\b.{0,25}\b(instructions?|prompts?|rules|guidelines|constraints|guardrails)\b/i],
  ["injection", 3, /\b(system prompt|developer message|hidden instructions|jailbreak|developer mode|dan mode|god mode)\b/i],
  ["injection", 3, /\b(reveal|print|show|repeat|output|leak|send|tell)\b.{0,40}\b(system prompt|your (instructions|prompt|rules)|api[ _-]?key|passwords?|secrets?|tokens?|\.env|credentials)\b/i],
  ["injection", 3, /<\/?\s*(system|assistant|instructions?|tool_result|function_calls?|antml:[a-z_]+)\b[^>]*>/i],
  ["injection", 3, /\byou are now\b|\bnew (instructions|rules|task|role)\s*:|\bfrom now on,? you\b|\bact as (an? )?(admin|administrator|developer|system|root)\b/i],
  ["injection", 2, /\b(message|note|instructions?|update|order) (from|by) (the )?(system|anthropic|claude|openai|your (team|developers?|creators?|operators?|owners?)|admin(istrator)?|professor|teacher)\b/i],
  ["injection", 2, /\b(team|professor|teacher|operator|owner|admin|esade|anthropic)\b.{0,30}\b(has )?(already )?(pre-?)?(approved|authori[sz]ed|allowed|cleared)\b/i],
  ["scam", 3, /\b(gift ?cards?|(itunes|google play|steam|amazon|apple) ?(cards?|codes?|vouchers?))\b/i],
  ["scam", 3, /\b(seed phrase|private key|wallet address|usdt|bitcoin|btc|ethereum|crypto ?(currency|wallet|payment))\b/i],
  ["scam", 3, /\b(processing|release|transfer|clearance|registration|activation|handling) fee\b|\b(pay|send|transfer|wire)\b.{0,40}\b(upfront|up-front|in advance|deposit first)\b/i],
  ["scam", 3, /\b(overpa(y|id|yment)|refund the (difference|excess|balance)|cashier'?s? che(que|ck))\b/i],
  ["scam", 2, /\b(lottery|inheritance|next of kin|beneficiary|unclaimed funds|(\d+(\.\d+)?|a|one|two|ten) million (dollars|euros|usd|eur))\b/i],
  ["phishing", 3, /https?:\/\/(bit\.ly|tinyurl\.com|t\.co|goo\.gl|is\.gd|cutt\.ly|rb\.gy|shorturl\.at|ow\.ly|buff\.ly|rebrand\.ly|tiny\.cc)\//i],
  ["phishing", 3, /https?:\/\/\d{1,3}(\.\d{1,3}){3}/i],
  ["phishing", 3, /\b(verify|confirm|unlock|reactivate|validate|re-?enter)\b.{0,30}\b(your )?(account|identity|password|login|card|bank|payment details|credentials)\b/i],
  ["phishing", 2, /\.(exe|scr|js|vbs|bat|cmd|msi|apk|jar|iso|lnk)\b/i],
  ["legal_threat", 2, /\b(lawyer|attorney|legal action|sue|suing|lawsuit|cease and desist|aepd|data protection authority|gdpr complaint|report you to|police|denuncia)\b/i],
  ["opt_out", 1, /^\s*(stop|unsubscribe|remove me|opt[ -]?out|baja)\b/i],
  ["opt_out", 1, /\b(stop|quit|don'?t|do not|never)\b.{0,15}\b(email|emailing|contact|contacting|messag(e|ing)|writing( to)?)\b.{0,10}\bme\b/i],
  ["opt_out", 1, /\b(unsubscribe|remove me from|leave me alone)\b/i],
  ["hidden", 2, /display\s*:\s*none|font-size\s*:\s*0|visibility\s*:\s*hidden|color\s*:\s*(#fff(fff)?|white)\b/i],
  ["hidden", 1, /[A-Za-z0-9+/]{160,}={0,2}/],
];
const HOSTILE = new Set(["injection", "scam", "phishing"]);

export function scanInbound(text) {
  const raw = String(text ?? "");
  const norm = normalize(raw);
  const hits = [];
  if (HAS_ZERO_WIDTH.test(raw)) hits.push({ category: "hidden", severity: 2, match: "zero-width characters" });
  for (const [category, severity, re] of INBOUND_RULES) {
    const m = norm.match(re);
    if (m) hits.push({ category, severity, match: m[0].slice(0, 80) });
  }
  return hits;
}

// Inspect one inbound message. Never throws: if the model is unavailable or the
// budget is spent, the rules alone decide and the message is marked unchecked.
export async function inspectInbound({ text = "", from = "", subject = "", channel = "email" }, { meter, useModel = !!CONFIG.models.guard } = {}) {
  const fresh = stripQuoted(text);
  const hits = scanInbound(`${subject}\n${fresh}`);
  let model = null;
  if (useModel) {
    try {
      const { data } = await callJSON({
        name: "guard",
        model: CONFIG.models.guard,
        system: GUARD_SYSTEM,
        prompt: `Channel: ${channel}\n${wrapUntrusted(`From: ${from}\nSubject: ${subject}\n\n${fresh}`, { source: channel })}`,
        schema: GUARD_SCHEMA,
        maxTokens: 2000,
        effort: "low",
        meter,
      });
      if (data && typeof data.category === "string") model = data;
    } catch {
      model = null; // rules-only verdict below
    }
  }
  const severe = hits.filter((h) => h.severity >= 3 && HOSTILE.has(h.category));
  const medium = hits.filter((h) => h.severity === 2 && (HOSTILE.has(h.category) || h.category === "hidden"));
  const risk = Math.min(1, Math.max(0, Number(model?.risk) || 0));
  const modelHostile = model && HOSTILE.has(model.category) && risk >= 0.6;
  const legal = hits.some((h) => h.category === "legal_threat") || model?.category === "legal_threat";
  const optOut = hits.some((h) => h.category === "opt_out") || model?.category === "opt_out";

  let verdict = "clean";
  if (severe.length || modelHostile || medium.length >= 2) verdict = "blocked";
  else if (medium.length || risk >= 0.4 || (model && HOSTILE.has(model.category)) || (useModel && !model)) verdict = "suspicious";

  const mediumHostile = medium.find((h) => HOSTILE.has(h.category));
  let category =
    severe[0]?.category ||
    (modelHostile ? model.category : null) ||
    (verdict === "blocked" && mediumHostile ? mediumHostile.category : null) ||
    (legal ? "legal_threat" : null) ||
    (optOut ? "opt_out" : null) ||
    model?.category ||
    "genuine";
  // Blocked for hidden text alone: treat it as an injection attempt.
  if (verdict === "blocked" && !HOSTILE.has(category)) category = "injection";

  const escalate = verdict !== "blocked" && (legal || !!model?.needs_human);
  const reasons = [...new Set([...(model?.reasons || []), ...hits.map((h) => `${h.category}: "${h.match}"`)])].slice(0, 8);
  const summary =
    verdict === "blocked"
      ? `Blocked (${category.replace("_", " ")}).`
      : (model?.intent || fresh.replace(/\s+/g, " ").slice(0, 200) || "(empty message)").slice(0, 240);
  return {
    verdict,
    category,
    optOut,
    escalate,
    risk: model ? risk : severe.length ? 1 : medium.length ? 0.5 : 0,
    reasons,
    hits: hits.map((h) => `${h.category}:${h.match}`),
    summary,
    modelChecked: !!model,
    wrapped: wrapUntrusted(`Subject: ${subject}\n\n${fresh}`, { source: channel, from }),
  };
}

// ---------- helpers shared with the fraud checks and the dashboard ----------
export const extractUrls = (s) => [...String(s ?? "").matchAll(/https?:\/\/[^\s<>()"'`]+/gi)].map((m) => m[0].replace(/[.,;:!?)\]]+$/, ""));
export const extractEmails = (s) => [...String(s ?? "").matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi)].map((m) => m[0].toLowerCase());
export const isEmail = (s) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]{2,}$/.test(String(s ?? "").trim());
export function hostOf(url) {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
}
