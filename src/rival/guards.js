// Rival's guardrails, all deterministic. The builder writes a real product that
// competes with a real company, so originality, honesty and privacy are enforced
// in code before anything can launch.
import vm from "node:vm";
import { normalize } from "../guard.js";

export const DISCLOSURE = "Experimental product built autonomously by an AI agent (ESADE student project).";

const words = (s) => normalize(s).toLowerCase().replace(/<[^>]+>/g, " ").match(/[a-z0-9áéíóúüñàèìòùç]+/gi) || [];
const shingles = (ws, n) => {
  const out = new Set();
  for (let i = 0; i + n <= ws.length; i++) out.add(ws.slice(i, i + n).join(" "));
  return out;
};

// How much of `text` is copied from `corpus`: the share of the text's 8-word
// sequences found in the corpus, plus the longest copied run (in words).
export function copyScore(text, corpus) {
  const a = words(text);
  const b = words(corpus);
  if (a.length < 8 || b.length < 8) return { containment: 0, longestRun: 0 };
  const corpusSet = shingles(b, 8);
  const mine = [...shingles(a, 8)];
  const hits = mine.filter((s) => corpusSet.has(s)).length;
  let longest = 0;
  let run = 0;
  for (let i = 0; i + 8 <= a.length; i++) {
    if (corpusSet.has(a.slice(i, i + 8).join(" "))) run = run ? run + 1 : 8;
    else run = 0;
    longest = Math.max(longest, run);
  }
  return { containment: mine.length ? hits / mine.length : 0, longestRun: longest };
}

function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

// The rival may not use or imitate the target's brand anywhere.
export function brandProblems(text, brands = []) {
  const problems = [];
  const ws = words(text);
  const joined = ws.join("");
  for (const raw of brands) {
    const brand = words(raw).join("");
    if (brand.length < 3) continue;
    if (joined.includes(brand)) problems.push(`Uses the target's brand "${raw}".`);
    else if (ws.some((w) => w.length >= 4 && Math.abs(w.length - brand.length) <= 2 && editDistance(w, brand) <= (brand.length >= 8 ? 2 : 1))) problems.push(`Uses a name too close to the target's brand "${raw}".`);
  }
  return problems;
}

// Syntax and wiring checks on a built static app (files: { path: content }).
export function runChecks(files, { slug } = {}) {
  const problems = [];
  const html = files["index.html"] || "";
  if (!html) problems.push("index.html is missing.");
  if (html && !/<!doctype html>/i.test(html)) problems.push("index.html must start with <!doctype html>.");
  if (html && !/<title>[^<]{3,}<\/title>/i.test(html)) problems.push("index.html needs a real <title>.");
  if (html && !html.includes(DISCLOSURE)) problems.push(`Every page must show the disclosure sentence exactly: "${DISCLOSURE}"`);
  if (html && !/<form[\s\S]*type=["']email["'][\s\S]*<\/form>/i.test(html)) problems.push("The landing page needs a sign-up form with an email field.");
  if (html && /<script[^>]*>[^<\s]/i.test(html)) problems.push("No inline scripts: put JavaScript in app.js (the page runs under a strict content security policy).");
  for (const [p, c] of Object.entries(files)) {
    if (p.endsWith(".js")) {
      try {
        new vm.Script(c, { filename: p });
      } catch (e) {
        problems.push(`${p} has a syntax error: ${e.message}`);
      }
    }
    if (p.endsWith(".css") && (c.match(/{/g) || []).length !== (c.match(/}/g) || []).length) problems.push(`${p} has unbalanced braces.`);
    // No third-party requests: no trackers, CDNs or exfiltration.
    for (const m of c.matchAll(/(?:src|href)=["'](https?:)?\/\/([^"'/]+)/gi)) problems.push(`${p} loads from ${m[2]}: only local files are allowed.`);
    for (const m of c.matchAll(/fetch\(\s*["'`](https?:\/\/[^"'`]+)/gi)) problems.push(`${p} calls ${m[1]}: only this site's own /api is allowed.`);
    if (/document\.cookie|localStorage\.setItem\(\s*["'](_ga|fbp|track)/i.test(c)) problems.push(`${p} sets tracking storage.`);
  }
  if (slug && html && !html.includes(`/api/r/${slug}/signup`) && !(files["app.js"] || "").includes(`/api/r/${slug}/signup`)) problems.push(`The sign-up form must post to /api/r/${slug}/signup.`);
  return problems;
}

// Everything that must pass before a launch can even be proposed.
export function launchProblems({ files, slug, targetCorpus = "", brands = [] }) {
  const problems = runChecks(files, { slug });
  const allText = Object.entries(files)
    .filter(([p]) => /\.(html|js|css|json|md)$/.test(p))
    .map(([, c]) => c)
    .join("\n");
  const copy = copyScore(allText, targetCorpus);
  if (copy.longestRun >= 12) problems.push(`Copied text: a ${copy.longestRun}-word passage matches the target's own pages. Write original copy.`);
  else if (copy.containment > 0.05) problems.push(`Too close to the target's text (${(copy.containment * 100).toFixed(1)}% of 8-word phrases match).`);
  problems.push(...brandProblems(allText, brands));
  return { ok: problems.length === 0, problems: [...new Set(problems)], copy };
}

// Sectors Rival refuses to attack.
const BANNED = /\b(casino|betting|gambling|porn|adult|escort|weapon|firearm|cannabis|tobacco|vape|crypto|forex|loan|lending|insurance|pharmacy|medical|clinic|therapy|legal advice|bank)\w*/i;
export const targetProblems = (t = {}) => {
  const p = [];
  if (BANNED.test(`${t.name} ${t.category} ${t.why || ""}`)) p.push("Regulated or harmful sector: Rival does not attack these.");
  if (!/^https?:\/\//.test(t.url || "")) p.push("The target needs a public website URL.");
  return p;
};
