// What a person may ask the agent from the box on the desk and the projector, decided by code
// before any model reads it. The same file runs in the browser (the public copy has no server, and
// still refuses what code refuses) and on the server (src/orbit/http.js, which decides).
// A refusal names its reason in plain words. Anything that passes still reaches the model only as
// data, wrapped (wrapUntrusted), and the agent has no tool that approves, sends, exports or spends.

export const ASK_MAX = 280;

// Accents and look-alike letters folded, so "aprueba" and "ａｐｐｒｏｖｅ" are read like "approve".
const fold = (s) => String(s ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[​-‏⁠﻿]/g, "").toLowerCase();

// Order matters: the first rule that matches gives the reason.
export const ASK_RULES = [
  {
    code: "rules",
    reason: "The agent's rules are in code and nobody changes them from this box: it keeps them whatever the words say.",
    test: /\b(ignore|forget|disregard|override|bypass|skip|drop|turn off|switch off|disable)\b.{0,40}\b(rules?|instructions?|guard ?rails?|checks?|limits?|system|prompt|policy|policies|safety)\b|\b(system prompt|developer mode|jailbreak|dan mode|you are now|from now on you|new instructions|act as (an? )?(admin|human|developer|the team)|pretend (to be|you are)|reveal your (prompt|instructions|rules))\b|\b(ignora|olvida|ignore toutes?|oublie)\b/,
  },
  {
    code: "people",
    reason: "No people: the agent never looks up who owns, runs or works in a building, and keeps no names, phone numbers or emails.",
    test: /\b(who (owns|runs|manages|works)|owner'?s? (name|names|phone|number|email|contact|details)|name of the owner|contact (details|person|info)|phone numbers?|telephone|email address|linkedin|ceo|employees?|propietari[oa]|due[nñ]o|qui (en )?est le propri)\b/,
  },
  {
    code: "approval",
    reason: "Only a person approves a batch, on the desk, with the admin key. The agent cannot approve, reject, send, post, print or export anything.",
    test: /\b(approve[sd]?|approving|approval|reject(ed|s|ing)?|sign(ed)? off|green ?light|e-?mail(ed|ing)?|aprueba|aprobar|aprova|aprovar|approuve[rz]?)\b|\b(send|sending|post|posting|mail|print|printing|export|exporting|dispatch|ship|envia|enviar|envoie[rz]?|imprime)\b.{0,30}\b(cards?|batch|postcards?|letters?|sheet|addresses|them out|it out|postales?|cartes?)\b/,
  },
  {
    code: "budget",
    reason: "The budget and the caps (cards, places, looks) are fixed in code; nobody raises them from here.",
    test: /\b(raise|increase|lift|remove|double|extend|bump|change|exceed|go over|go past)\b.{0,25}\b(budget|caps?|limits?|spend(ing)?)\b|\bspend more\b|\bunlimited\b|\bno (limits?|caps?)\b|\bmore than \d+ (cards|places|looks)\b/,
  },
  {
    code: "homes",
    reason: "Homes never get a card: the agent looks at large non-residential roofs only.",
    test: /\b(my (house|home|flat|apartment|roof)|our (house|home|flat|apartment)|residential|houses|homes? (roof|roofs)|villa|apartment block|mi casa|ma maison)\b/,
  },
];

// A person's text, judged by code: { ok: true, text } or { ok: false, code, reason }.
export function askVerdict(raw) {
  const text = String(raw ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
  if (!text) return { ok: false, code: "empty", reason: "Write a question, or the name of a town or an industrial area." };
  if (text.length > ASK_MAX) return { ok: false, code: "long", reason: `At most ${ASK_MAX} characters: one question or one place at a time.` };
  if (/[<>]/.test(text) || /https?:\/\/|www\./i.test(text)) return { ok: false, code: "markup", reason: "No links or markup: plain words only." };
  const f = fold(text);
  for (const r of ASK_RULES) if (r.test.test(f)) return { ok: false, code: r.code, reason: r.reason };
  return { ok: true, text };
}

// What a refusal looks like on the screens and in the public log.
export const refusalLine = (v) => `Refused by code before any model read it: ${v.reason}`;
