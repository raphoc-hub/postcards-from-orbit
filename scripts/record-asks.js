#!/usr/bin/env node
// Copies questions the live agent answered at the box into the public copy (public/orbit/asks-recorded.json).
//   npm run orbit:asks                 the latest answer to each question, answered or refused, plus the latest held one
//   npm run orbit:asks -- <askId> ...  exactly these, in this order
// The public copy has no agent behind it: these are shown there, each labelled "recorded from the live agent".
// Only the question, the answer, code's trail, the outcome, the cost and the day are kept. An answer that
// carries an address of the register, a link, an email or a salutation is never copied. Never edit the
// output by hand: run this again.
import fs from "node:fs";
import path from "node:path";
import { OFILES, PUBLIC_ORBIT } from "../src/orbit/paths.js";
import { refusalLine } from "../public/orbit/ask-rules.js";

const OUT = path.join(PUBLIC_ORBIT, "asks-recorded.json");
const db = JSON.parse(fs.readFileSync(OFILES.db, "utf8"));
const asks = db.asks || [];
const fold = (s) => String(s ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const day = (iso) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Madrid" });

// What must never leave the laptop: the register's addresses, links, emails, salutations.
const addresses = (db.roofs || []).map((r) => fold(r.address || "")).filter((a) => a.length >= 8);
function unsafe(a) {
  const all = [a.text, a.answer, ...(a.trail || [])].join(" ");
  if (/https?:\/\/|www\.|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(all)) return "a link or an email";
  if (/(?<![\p{L}])(?:[Dd]ear|[Ee]stimad[oa]s?|[Ss]ra?\.?|[Mm]rs?\.?|[Mm]s\.?|[Dd]on|[Dd]oña)\s+\p{Lu}[\p{L}]+/u.test(all)) return "a salutation";
  const f = fold(all);
  if (addresses.some((ad) => f.includes(ad))) return "an address of the register";
  return "";
}

const ids = process.argv.slice(2);
let chosen;
if (ids.length) {
  chosen = ids.map((id) => asks.find((a) => a.id === id) || (console.error(`No question ${id} in the register.`), process.exit(1)));
} else {
  // The latest answered or refused answer to each question, in the order they were last asked; then the latest held one,
  // so the public copy also shows code holding an answer back.
  const latest = new Map();
  for (const a of asks) if (["answered", "refused"].includes(a.status)) latest.set(fold(a.text), a);
  chosen = [...latest.values()].sort((a, b) => asks.indexOf(a) - asks.indexOf(b));
  const held = asks.findLast((a) => a.status === "held");
  if (held) chosen.push(held);
}

const out = [];
for (const a of chosen) {
  if (!["answered", "refused", "held"].includes(a.status)) {
    console.log(`  skipped ${a.id}: it is ${a.status}`);
    continue;
  }
  const rec = {
    text: a.text,
    outcome: a.status,
    answer: a.answer || (a.refused ? refusalLine(a.refused) : ""),
    trail: a.trail || [],
    ...(a.held ? { held: a.held } : {}),
    usd: a.usd ?? 0,
    day: day(a.answeredAt || a.at),
  };
  const why = unsafe(rec);
  if (why) {
    console.log(`  not copied ${a.id}: it carries ${why}`);
    continue;
  }
  out.push(rec);
  console.log(`  ${a.status.padEnd(8)} ${a.text}`);
}

fs.writeFileSync(OUT, `${JSON.stringify({ about: "Questions the live agent answered at the box on the presenting laptop, copied by scripts/record-asks.js (npm run orbit:asks). The public copy has no agent behind it.", asks: out }, null, 1)}\n`);
console.log(`\n${out.length} recorded in ${path.relative(process.cwd(), OUT)}`);
