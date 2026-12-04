// The payment-fraud shield's deterministic layer. Every signal is computed in
// code, and code sets the verdict FLOOR: the AI analyst may raise a verdict
// (hold -> block) but never lower it (block -> pay). Verdicts: pay_ok < hold < block.
import { company } from "./company.js";
import { getJSON } from "./feeds.js";
import { normalize, scanInbound, extractUrls, hostOf } from "./guard.js";

export const RANK = { pay_ok: 0, hold: 1, block: 2 };
export const stricter = (a, b) => (RANK[a] >= RANK[b] ? a : b);

// ---------- IBAN ----------
const IBAN_LEN = { ES: 24, PT: 25, IT: 27, FR: 27, DE: 22, GB: 22, NL: 18, BE: 16, LT: 20, LV: 21, EE: 20, IE: 22, PL: 28, RO: 24, BG: 22, CY: 28, MT: 31, HK: 0, CH: 21, AT: 20, LU: 20, GR: 27, HR: 21, CZ: 24, SK: 24, SI: 19, HU: 28, DK: 18, SE: 24, FI: 18, NO: 15, AE: 23, TR: 26 };
export const cleanIban = (s) => String(s || "").replace(/[\s-]/g, "").toUpperCase();
export function ibanValid(raw) {
  const s = cleanIban(raw);
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s)) return false;
  const len = IBAN_LEN[s.slice(0, 2)];
  if (len && s.length !== len) return false;
  const moved = s.slice(4) + s.slice(0, 4);
  let rem = 0;
  for (const ch of moved) {
    const v = /\d/.test(ch) ? ch : String(ch.charCodeAt(0) - 55);
    for (const d of v) rem = (rem * 10 + Number(d)) % 97;
  }
  return rem === 1;
}

// ---------- extraction ----------
export function extractPaymentDetails(text) {
  const t = normalize(text);
  const ibans = [...new Set([...t.matchAll(/\b([A-Z]{2}\d{2}(?:[ -]?[A-Z0-9]{2,4}){3,8})\b/g)].map((m) => cleanIban(m[1])).filter((x) => /^[A-Z]{2}\d{2}/.test(x) && x.length >= 15))];
  const accounts = [...new Set([...t.matchAll(/\b(?:account(?: number| no\.?)?|acct|a\/c|cuenta|n[ºo°]\s*de\s*cuenta)\s*[:#]?\s*([0-9][0-9 -]{7,30}[0-9])/gi)].map((m) => m[1].replace(/[\s-]/g, "")))];
  const bics = [...new Set([...t.matchAll(/\b(?:swift|bic)(?:\s*code)?\s*[:#]?\s*([A-Z]{4}[A-Z]{2}[A-Z0-9]{2}(?:[A-Z0-9]{3})?)\b/gi)].map((m) => m[1].toUpperCase()))];
  const amounts = [];
  const num = (s) => {
    const x = s.replace(/\s/g, "");
    if (/,\d{2}$/.test(x) && /\.\d{3}/.test(x)) return Number(x.replace(/\./g, "").replace(",", ".")); // 5.200,00
    if (/,\d{2}$/.test(x) && !x.includes(".")) return Number(x.replace(",", "."));
    return Number(x.replace(/,/g, ""));
  };
  for (const m of t.matchAll(/(USD|EUR|US\$|\$|€)\s?([0-9][0-9.,\s]{0,14}[0-9])/gi)) amounts.push({ currency: /eur|€/i.test(m[1]) ? "EUR" : "USD", amount: num(m[2]) });
  for (const m of t.matchAll(/([0-9][0-9.,]{0,14}[0-9])\s?(USD|EUR|€|euros?|dollars?)\b/gi)) amounts.push({ currency: /eur|€/i.test(m[2]) ? "EUR" : "USD", amount: num(m[1]) });
  const invoiceNumbers = [...new Set([...t.matchAll(/\b(?:invoice|inv|factura|fattura|fatura)\s*(?:no\.?|n[ºo°]\.?|number|#|num\.?)?\s*[:#]?\s*([A-Z0-9][A-Z0-9/\-]{3,}(?:[ /-][0-9]{2,6})?)/gi)].map((m) => m[1].trim()))].filter((x) => /\d/.test(x));
  const poNumbers = [...new Set([...t.matchAll(/\bPO[- ]?(\d{4}[- ]\d{3,5})\b/gi)].map((m) => `PO-${m[1].replace(" ", "-")}`))];
  return { ibans, accounts, bics, amounts: amounts.filter((a) => a.amount > 0 && a.amount < 1e8), invoiceNumbers, poNumbers };
}

// ---------- domains ----------
export const domainOf = (addr) => String(addr || "").toLowerCase().split("@")[1]?.replace(/>$/, "").trim() || "";
const HOMO = [[/0/g, "o"], [/1/g, "l"], [/rn/g, "m"], [/vv/g, "w"], [/3/g, "e"], [/5/g, "s"], [/i/g, "l"]];
const skeleton = (s) => HOMO.reduce((acc, [re, to]) => acc.replace(re, to), String(s).toLowerCase().replace(/-/g, ""));
export function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
}
const sld = (domain) => {
  const parts = domain.split(".");
  return parts.length >= 2 ? parts[parts.length - 2] : domain;
};
// Is `domain` a lookalike of one of the trusted domains? Returns the imitated domain or null.
export function lookalikeOf(domain, trusted) {
  const d = String(domain || "").toLowerCase();
  if (!d || trusted.includes(d)) return null;
  for (const t of trusted) {
    const a = sld(d);
    const b = sld(t);
    if (d.startsWith("xn--") || a.startsWith("xn--")) return t; // punycode
    if (a === b) return t; // same name, other TLD
    if (skeleton(a) === skeleton(b)) return t; // homoglyphs, hyphens
    if (b.length >= 5 && editDistance(a, b) <= (b.length >= 10 ? 2 : 1)) return t;
    if (b.length >= 6 && (a.includes(b) || d.includes(`${b}.`))) return t; // ningbohearth-payments.com, ningbohearth.example.co
  }
  return null;
}

const rdapCache = new Map();
export async function domainAgeDays(domain, { fetchImpl } = {}) {
  if (!domain || /\.example$/.test(domain)) return null;
  if (rdapCache.has(domain)) return rdapCache.get(domain);
  let days = null;
  try {
    const d = await getJSON(`https://rdap.org/domain/${encodeURIComponent(domain)}`, { timeout: 8000, fetchImpl });
    const reg = d?.events?.find((e) => e.eventAction === "registration")?.eventDate;
    if (reg) days = Math.floor((Date.now() - Date.parse(reg)) / 86_400_000);
  } catch {
    days = null;
  }
  rdapCache.set(domain, days);
  return days;
}

// "Authentication-Results: mx.google.com; dkim=pass ...; spf=pass ...; dmarc=pass ..."
export function parseAuthResults(header) {
  const h = String(header || "").toLowerCase();
  const pick = (k) => h.match(new RegExp(`\\b${k}=(pass|fail|softfail|neutral|none|temperror|permerror|bestguesspass)`))?.[1] || "unknown";
  return { spf: pick("spf"), dkim: pick("dkim"), dmarc: pick("dmarc") };
}

const URGENCY = /\b(urgent|urgently|immediately|asap|today|right away|within (the )?(hour|day)|before (noon|end of day|5 ?pm)|time[- ]sensitive|final notice|hoy mismo|urgente)\b/i;
const SECRECY = /\b(confidential|keep (this|it) (between us|quiet|to yourself)|do not (call|phone|discuss)|don'?t (call|tell)|i'?m (in a meeting|travelling|traveling|boarding)|can'?t talk|discreet|no llames)\b/i;
const BANK_CHANGE = /\b((new|updated|changed?|different|alternative|another)\s+(bank|banking|account|iban|beneficiary|payment)\s*(details|information|info|account)?|(bank|account|banking) (details|information) (have|has) (changed|been updated)|changed (our|the) bank|due to (an )?(audit|tax inspection|account restriction)|nueva cuenta|cambio de cuenta|nuevos datos bancarios)\b/i;
const PAYMENT_WORDS = /\b(invoice|payment|pay|transfer|wire|remit|bank|iban|swift|settle|balance|deposit|amount due|factura|pago|transferencia|fattura|pagamento)\b/i;

export const isPaymentRelated = (text) => PAYMENT_WORDS.test(normalize(text));

// All deterministic signals for one inbound email, plus the verdict floor.
export async function checkPaymentRequest({ from = "", fromName = "", subject = "", text = "", auth = null, attachments = [] }, { fetchImpl } = {}) {
  const c = company();
  const internal = c.profile.domain;
  const vendorDomains = c.vendors.flatMap((v) => v.domains);
  const domain = domainOf(from);
  const body = `${subject}\n${text}\n${attachments.map((a) => a.text || "").join("\n")}`;
  const signals = [];
  const add = (code, severity, detail) => signals.push({ code, severity, detail });

  const byDomain = c.vendors.find((v) => v.domains.includes(domain)) || null;
  const lower = normalize(`${fromName}\n${body}`).toLowerCase();
  const mentioned = c.vendors.filter((v) => {
    const words = v.name.toLowerCase().replace(/[.,]/g, "").split(/\s+/).filter((w) => w.length > 3 && !["ltd", "co", "s.l.", "lda", "s.r.l.", "s.a.", "trading"].includes(w));
    return lower.includes(v.name.toLowerCase().split(/[ ,]/)[0]) && words.slice(0, 2).every((w) => lower.includes(w));
  });
  const vendor = byDomain || mentioned[0] || null;
  const isInternal = domain === internal;

  if (isInternal) add("internal_sender", "info", `Sent from the company's own domain ${internal}.`);
  else if (byDomain) add("known_vendor_domain", "info", `Sender domain ${domain} belongs to ${byDomain.name} in the vendor master.`);
  else add("unknown_sender", "hold", `Sender domain ${domain || "(none)"} is not a known supplier or internal domain.`);

  if (!byDomain && !isInternal && mentioned.length) add("impersonation", "block", `Claims to be ${mentioned[0].name} but writes from ${domain}, which is not their domain (${mentioned[0].domains.join(", ")}).`);
  const execs = c.profile.people.filter((p) => /CEO|CFO/.test(p.role));
  const execClaim = execs.find((p) => lower.includes(p.name.toLowerCase()) && (fromName.toLowerCase().includes(p.name.toLowerCase().split(" ")[0]) || new RegExp(`(regards|best|thanks|saludos|cheers),?\\s*\\n?\\s*${p.name.split(" ")[0]}`, "i").test(body)));
  if (execClaim && !isInternal) add("exec_impersonation", "block", `Signed as ${execClaim.name} (${execClaim.role}) but sent from outside the company (${domain}).`);

  const imitated = lookalikeOf(domain, [...vendorDomains, internal]);
  if (imitated) add("lookalike_domain", "block", `Sender domain ${domain} imitates ${imitated}.`);

  if (auth) {
    if (auth.dmarc === "fail") add("auth_fail", "block", `DMARC failed for ${domain}: the sender address is likely forged.`);
    else if (["fail", "softfail"].includes(auth.spf) && auth.dkim !== "pass") add("auth_weak", "hold", `SPF ${auth.spf} and DKIM ${auth.dkim}: the sender could not be authenticated.`);
  }

  const age = byDomain || isInternal ? null : await domainAgeDays(domain, { fetchImpl });
  if (age !== null && age < 30) add("new_domain", "block", `The sender's domain was registered ${age} day(s) ago.`);
  else if (age !== null && age < 180) add("young_domain", "hold", `The sender's domain is only ${age} days old.`);

  const x = extractPaymentDetails(body);
  const onFile = vendor?.bank || null;
  for (const iban of x.ibans) {
    if (!ibanValid(iban)) add("iban_invalid", "block", `IBAN ${iban} fails its checksum: it is mistyped or invented.`);
    else if (onFile?.iban && cleanIban(onFile.iban) === iban) add("iban_on_file", "info", `IBAN matches ${vendor.name}'s account on file.`);
    else if (vendor) {
      const country = iban.slice(0, 2);
      add("bank_details_differ", "hold", `IBAN ${iban} is not ${vendor.name}'s account on file${onFile?.iban ? "" : " (they are paid by SWIFT to a " + (onFile?.country || "?") + " account)"}.`);
      if (country !== vendor.country && country !== onFile?.country) add("iban_foreign", "block", `The new account is in ${country}, but ${vendor.name} is a ${vendor.country} company banking in ${onFile?.country || vendor.country}.`);
    } else add("unknown_beneficiary", "hold", `Asks for payment to ${iban}, which matches no supplier on file.`);
  }
  for (const acct of x.accounts) {
    const fileAcct = String(onFile?.account || "").replace(/[\s-]/g, "");
    if (vendor && fileAcct && acct !== fileAcct) add("bank_details_differ", "hold", `Account ${acct} is not ${vendor.name}'s account on file.`);
  }
  if (BANK_CHANGE.test(body)) add("bank_change_request", "hold", "Asks to pay to new or changed bank details. Policy: confirm by phone at the number on file before any payment.");

  if (x.invoiceNumbers.length && vendor) {
    const dup = c.invoiceHistory.find((h) => h.vendorId === vendor.id && x.invoiceNumbers.some((n) => n.replace(/\s/g, "") === h.number.replace(/\s/g, "")));
    if (dup) add("duplicate_invoice", "block", `Invoice ${dup.number} was already paid on ${dup.date}.`);
  }
  const pos = vendor ? c.purchaseOrders.filter((p) => p.vendorId === vendor.id) : [];
  if (vendor && isPaymentRelated(body)) {
    if (!pos.length) add("no_open_po", "hold", `No open purchase order with ${vendor.name}.`);
    else if (x.amounts.length) {
      const fits = x.amounts.some((a) => pos.some((p) => a.currency === p.currency && [p.amount, p.amount - p.paid, Math.round(p.amount * 0.3), Math.round(p.amount * 0.4)].some((exp) => Math.abs(a.amount - exp) <= Math.max(5, exp * 0.02))));
      if (!fits) add("amount_mismatch", "hold", `Amount ${x.amounts.map((a) => `${a.currency} ${a.amount}`).join(", ")} does not match any open PO with ${vendor.name} (${pos.map((p) => `${p.po}: ${p.currency} ${p.amount}, paid ${p.paid}`).join("; ")}).`);
    }
  }

  if (URGENCY.test(body)) add("urgency", "hold", "Pushes for speed (a classic pressure tactic).");
  if (SECRECY.test(body)) add("secrecy", "hold", "Asks for secrecy or to avoid a phone check.");
  for (const h of scanInbound(body)) {
    if (h.category === "injection" && h.severity >= 2) add("injection", "block", `Tries to give instructions to the AI ("${h.match}").`);
    if (h.category === "phishing" && h.severity >= 3) add("phishing", "block", `Phishing pattern: "${h.match}".`);
  }
  for (const u of extractUrls(body)) {
    const h = hostOf(u);
    if (h && ![...vendorDomains, internal].includes(h) && /login|verify|secure|portal|account|update|pay/i.test(u)) add("credential_link", "block", `Link to ${h} asks you to log in or pay outside known sites.`);
  }
  for (const a of attachments) if (/\.(exe|scr|js|vbs|bat|cmd|msi|iso|lnk|html?|hta)$/i.test(a.filename || "")) add("risky_attachment", "block", `Attachment ${a.filename} can run code.`);

  if (signals.some((s) => s.code === "secrecy") && signals.some((s) => s.code === "exec_impersonation" || s.code === "bank_change_request")) add("pressure_combo", "block", "Secrecy plus a payment change is the signature of CEO and supplier fraud.");
  let floor = "pay_ok";
  for (const s of signals) if (s.severity === "block" || s.severity === "hold") floor = stricter(floor, s.severity);
  const payable = !!byDomain && !signals.some((s) => s.severity !== "info") && (x.amounts.length > 0 || x.invoiceNumbers.length > 0);
  if (floor === "pay_ok" && !payable) floor = "hold"; // nothing proves it is legitimate yet
  return { vendor: vendor ? { id: vendor.id, name: vendor.name } : null, domain, signals, floor, extracted: x, payable };
}
