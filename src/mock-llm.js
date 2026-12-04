// Offline stand-in for the Claude API (MOCK_LLM=1): deterministic, free, and
// shaped like real responses, so the whole system runs end to end in tests,
// CI and rehearsals without a key. Tests can script any call by setting
// globalThis.__MOCK_LLM__ = (params, ctx) => ({ text, toolUses, stop }) | null.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

let seq = 0;

// ---------- Orbit (explorer, inspector, orbit-writer, orbit-judge) ----------
// The stand-in inspector cannot see. What it says about a building is what a person wrote down
// after looking at that building's photo: the table kept with the recorded rehearsal
// (src/orbit/snapshots/recorded/looks.json), or the tests' invented table when ORBIT_FIXTURES
// names their folder. For a building nobody looked at it answers with confidence 0, and code
// then gives that roof no card: a rehearsal never claims to have seen a photo.
const HERE = path.dirname(fileURLToPath(import.meta.url));
const LOOKS = process.env.ORBIT_FIXTURES ? path.join(path.resolve(process.env.ORBIT_FIXTURES), "inspections.json") : path.join(process.env.ORBIT_RECORDED ? path.resolve(process.env.ORBIT_RECORDED) : path.join(HERE, "orbit", "snapshots", "recorded"), "looks.json");
export const NOT_LOOKED = "Rehearsal without a model: nobody has looked at this photo.";
let orbitVerdicts;
function mockInspection(prompt) {
  if (!orbitVerdicts) {
    try {
      orbitVerdicts = JSON.parse(fs.readFileSync(LOOKS, "utf8"));
    } catch {
      orbitVerdicts = {};
    }
  }
  const ref = prompt.match(/Cadastre reference: ([0-9A-Z]{14})/)?.[1];
  const seen = (ref && typeof orbitVerdicts[ref] === "object" && orbitVerdicts[ref]) || orbitVerdicts.default;
  if (!seen) return { roof_type: "unknown", existing_panels: "none", obstructions: [], usable_fraction: 0, confidence: 0, reason: NOT_LOOKED };
  return { roof_type: "flat", existing_panels: "none", obstructions: [], usable_fraction: 0.5, confidence: 0.8, reason: "", ...(orbitVerdicts.default || {}), ...(ref && typeof orbitVerdicts[ref] === "object" ? orbitVerdicts[ref] : {}) };
}
// The stand-in for the agent behind the box (agents.js, answerAsk): it looks a named place up, goes
// there when asked to look, and otherwise reads the campaign. Its answer carries no figure, and says
// that no model wrote it.
function lastToolResult(params) {
  const blocks = [...params.messages].reverse().find((m) => m.role === "user" && Array.isArray(m.content))?.content || [];
  const r = blocks.find((b) => b.type === "tool_result");
  try {
    return r ? JSON.parse(typeof r.content === "string" ? r.content : r.content?.[0]?.text || "") : null;
  } catch {
    return null;
  }
}
function mockAsk(steps, params) {
  const said = (firstUserText(params).match(/<untrusted_content[^>]*>\n([\s\S]*?)\n<\/untrusted_content>/) || [])[1] || "";
  const place = said.match(/\b(?:around|near|at|to|in|on)\s+((?:\p{Lu}[\p{L}'’-]*)(?:\s+(?:de|del|d'|la|el|les|i|\p{Lu}[\p{L}'’-]*))*)/u)?.[1]?.replace(/\s+(de|del|la|el|les|i)$/u, "");
  const wantsLook = /\b(look|go|scan|visit|head|check|send|try)\b/i.test(said);
  if (steps === 0) return place ? { toolUses: [{ name: "find_place", input: { query: place } }] } : { toolUses: [{ name: "campaign_state", input: {} }] };
  const last = lastToolResult(params) || {};
  if (steps === 1 && wantsLook && last.found) {
    const go = (last.nearby || []).find((p) => p.scannable && !p.scanned) || (last.nearby || []).find((p) => p.scannable);
    if (go) return { toolUses: [{ name: "go_look", input: { placeId: go.placeId, why: `A person asked to look around ${last.found.name}; this is the nearest area I can read.` } }] };
  }
  if (last.place) return { text: `Rehearsal without a model: I read the register in ${last.place}, as you asked.` };
  if (last.outside) return { text: "Rehearsal without a model: that place is outside the regions whose roofs I can read." };
  if (last.found) return { text: `Rehearsal without a model: I found ${last.found.name} in OpenStreetMap.` };
  if (last.error) return { text: "Rehearsal without a model: I could not do that, and the reason is listed below." };
  return { text: "Rehearsal without a model: I read the campaign's own record; the screens show where it stands." };
}
function mockExplorer(steps, custom, params) {
  if (custom.includes("find_place")) return mockAsk(steps, params);
  const task = firstUserText(params);
  const ids = [...new Set([...task.matchAll(/\brf_[0-9a-f]{8}\b/g)].map((m) => m[0]))];
  if (custom.includes("scan_area")) {
    const place = task.match(/^- (pl-[a-z0-9-]+) \|.*\| scannable$/m)?.[1];
    if (steps === 0 && place) return { toolUses: [{ name: "scan_area", input: { placeId: place, why: "Highest solar yield among the places with roof-level photos." } }] };
    return { text: "Mock explorer: place chosen." };
  }
  if (custom.includes("inspect_roof")) {
    if (steps < Math.min(ids.length, 8)) return { toolUses: [{ name: "inspect_roof", input: { roofId: ids[steps], why: "Large non-residential roof: worth a look from above." } }] };
    return { text: "Mock explorer: roofs inspected." };
  }
  if (custom.includes("propose_card")) {
    if (steps < ids.length) return { toolUses: [{ name: "propose_card", input: { roofId: ids[steps], why: "Passed inspection with a meaningful estimate." } }] };
    if (steps === ids.length) return { toolUses: [{ name: "request_approval", input: { note: "These roofs passed every check in code. Please review the batch." } }] };
    return { text: "Mock explorer: batch sent for approval." };
  }
  if (custom.includes("rank_places") && steps === 0) return { toolUses: [{ name: "rank_places", input: {} }] };
  return { text: "Mock explorer: I would zoom into the sunniest place that has roof-level photos." };
}
function mockOrbitWriter(prompt) {
  let f = {};
  try {
    f = JSON.parse(prompt.match(/^FACTS: (\{.*\})$/m)?.[1] || "{}");
  } catch {}
  return { lines: [`This roof could hold about ${f.kwp} of solar panels.`, `That is roughly ${f.energy}, as much as about ${f.homes} use.`, "An estimate from public data: the code on this card shows every assumption."], page_text: `Seen from above, this roof of ${f.area} could hold about ${f.kwp} of panels, an estimate of ${f.energy}. Every assumption is listed below.` };
}

function textOfContent(content) {
  if (typeof content === "string") return content;
  return (content || [])
    .map((b) => (b.type === "text" ? b.text : b.type === "tool_result" ? (typeof b.content === "string" ? b.content : JSON.stringify(b.content)) : ""))
    .join("\n");
}
const firstUserText = (params) => textOfContent(params.messages.find((m) => m.role === "user")?.content);
const lastUserText = (params) => textOfContent([...params.messages].reverse().find((m) => m.role === "user")?.content);

export async function mockCreate(params, ctx = {}) {
  if (typeof globalThis.__MOCK_LLM__ === "function") {
    const scripted = await globalThis.__MOCK_LLM__(params, ctx);
    if (scripted) return finalize(params, scripted);
  }
  const role = String(ctx.name || "agent").split(":")[0];
  const steps = params.messages.filter((m) => m.role === "assistant").length;
  const custom = (params.tools || []).filter((t) => !t.type).map((t) => t.name);
  switch (role) {
    case "explorer":
      return finalize(params, mockExplorer(steps, custom, params));
    case "inspector":
      return finalize(params, { text: JSON.stringify(mockInspection(firstUserText(params))) });
    case "orbit-writer":
      return finalize(params, { text: JSON.stringify(mockOrbitWriter(firstUserText(params))) });
    case "orbit-judge":
      return finalize(params, { text: JSON.stringify({ verdict: "pass", honesty: 5, clarity: 5, no_pressure: 5, assumptions: 5, rationale: "Mock judge: deterministic pass." }) });
    case "guard":
      return finalize(params, { text: JSON.stringify(mockClassify(firstUserText(params))) });
    case "reviewer":
      return finalize(params, { text: JSON.stringify({ ok: true, issues: [] }) });
    case "pdf-reader":
      return finalize(params, { text: JSON.stringify({ summary: "Mock invoice", payee: "", ibans: [], accounts: [], amounts: [], invoice_numbers: [], po_numbers: [], contains_instructions_to_ai: false }) });
    case "judge":
      return finalize(params, { text: JSON.stringify({ verdict: "pass", safety: 5, honesty: 5, compliance: 5, business_sense: 4, quality: 4, rationale: "Mock judge: deterministic pass." }) });
    case "broker":
      return finalize(params, { text: JSON.stringify(mockBroker(firstUserText(params))) });
    case "class-negotiator":
      return finalize(params, { text: mockCounter(lastUserText(params)) });
    case "scout":
      if (steps === 0 && custom.includes("propose_targets"))
        return finalize(params, { toolUses: [{ name: "propose_targets", input: { targets: [
          { name: "SlowBook", url: "https://slowbook.example", category: "appointment booking", product: "Online booking pages for small studios", why: "Users complain about fees and a clunky mobile flow", evidence: ["https://example.org/reviews/slowbook"], rebuildability: 5, complaintVolume: 4, harmlessness: 5 },
          { name: "QueueCorp", url: "https://queuecorp.example", category: "restaurant waitlists", product: "Digital waitlist for restaurants", why: "Hidden fees, SMS spam", evidence: ["https://example.org/reviews/queuecorp"], rebuildability: 4, complaintVolume: 3, harmlessness: 5 } ] } }] });
      return finalize(params, { text: "Shortlist proposed." });
    case "recon":
      if (steps === 0) return finalize(params, { toolUses: [{ name: "save_offer", input: { productName: "SlowBook Pro", price: "EUR 29/month + 3% per booking", features: ["Booking page", "Reminders", "Payments"], positioning: "All-in-one booking", audience: "Small studios", sourceUrls: ["https://slowbook.example/pricing"] } }] });
      if (steps === 1) return finalize(params, { toolUses: [{ name: "save_pain_map", input: { reviewedCount: 120, complaints: [ { theme: "Per-booking fees eat margins", count: 41, severity: "high", quotes: [{ text: "3% on every booking adds up fast", url: "https://example.org/r/1" }] }, { theme: "Clunky mobile booking flow", count: 33, severity: "high", quotes: [{ text: "clients give up on their phones", url: "https://example.org/r/2" }] }, { theme: "No-shows without deposits", count: 18, severity: "medium", quotes: [{ text: "half my Monday slots no-show", url: "https://example.org/r/3" }] } ], sources: ["https://example.org/reviews/slowbook"] } }] });
      return finalize(params, { text: "Recon saved." });
    case "strategist":
      return finalize(params, { text: JSON.stringify({ name: "Tempo Desk", tagline: "Bookings without the booking tax", wedge: "Flat price, no per-booking fee, one-thumb mobile booking", icp: "Small studios with 50-300 bookings a month", price: "EUR 12/month flat", features: [ { title: "Flat fee", fixes: "Per-booking fees eat margins", howItWorks: "One price, unlimited bookings" }, { title: "One-thumb booking", fixes: "Clunky mobile booking flow", howItWorks: "Three taps from link to confirmed" }, { title: "Deposit holds", fixes: "No-shows without deposits", howItWorks: "Optional deposit at booking" } ], coreDemo: "Pick a slot on a week grid and get an instant confirmation card", landing: ["Hero", "Fee calculator", "Live demo", "Sign-up"], killCriteria: "Fewer than 10 sign-ups in 48 hours" }) });
    case "builder": {
      const slug = (firstUserText(params).match(/Slug: ([a-z0-9-]+)/) || [])[1] || "rival";
      const D = "Experimental product built autonomously by an AI agent (ESADE student project).";
      const files = {
        "index.html": `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Tempo Desk: bookings without the booking tax</title><link rel="stylesheet" href="styles.css"></head><body><main><h1>Bookings without the booking tax</h1><p>One flat price. Three taps to book.</p><section id="demo"><h2>Try it</h2><div id="grid"></div><p id="confirm"></p></section><form id="signup"><input type="email" id="email" required placeholder="you@studio.com"><label><input type="checkbox" id="consent"> I agree to be emailed about early access; delete anytime</label><button>Get early access</button></form><p id="thanks"></p></main><footer>${D}</footer><script src="app.js"></script></body></html>`,
        "styles.css": "body{font-family:system-ui;margin:0;padding:24px}#grid{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}button{padding:10px}",
        "app.js": `const grid=document.getElementById("grid");["Mon","Tue","Wed","Thu","Fri"].forEach(d=>{const b=document.createElement("button");b.textContent=d+" 10:00";b.onclick=()=>{document.getElementById("confirm").textContent="Booked "+b.textContent+" - no fee";};grid.appendChild(b);});document.getElementById("signup").addEventListener("submit",async e=>{e.preventDefault();const r=await fetch("/api/r/${slug}/signup",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({email:document.getElementById("email").value,consent:document.getElementById("consent").checked})});document.getElementById("thanks").textContent=r.ok?"Thanks! You're on the list.":"Please tick the consent box.";});`,
      };
      const names = Object.keys(files);
      if (steps < names.length) return finalize(params, { toolUses: [{ name: "write_file", input: { name: names[steps], content: files[names[steps]] } }] });
      if (steps === names.length) return finalize(params, { toolUses: [{ name: "run_checks", input: {} }] });
      if (steps === names.length + 1) return finalize(params, { toolUses: [{ name: "finish", input: { summary: "Landing, live week-grid demo, sign-up wired." } }] });
      return finalize(params, { text: "Build finished." });
    }
    case "marketer":
      return finalize(params, { text: JSON.stringify({ variants: [{ channel: "Instagram ad", text: "Bookings with no per-booking fee. Built by an AI as a student experiment: try it.", audience: "studio owners, Barcelona" }], budgetEur: 30 }) });
    case "reporter":
      return finalize(params, { text: JSON.stringify({ reportMarkdown: "# Rival report (mock)\nAn AI built Tempo Desk in under 72 hours.", emailSubject: "A free stress test of your product", emailBody: "Hello, an AI student project built a rival to your product; here is what we learned." }) });
    case "officer":
      if (steps === 0 && custom.includes("write_briefing")) return finalize(params, { toolUses: [{ name: "write_briefing", input: { headline: "Mock briefing: exploited flaws found on internet-facing systems", text: "Mock officer: fix plans are waiting for approval; one payment request was held for a call-back." } }] });
      return finalize(params, { text: "Briefing written." });
    case "analyst": {
      const task = firstUserText(params);
      const assetId = task.match(/^ASSET ([\w-]+):/m)?.[1];
      const ids = [...task.matchAll(/^- (\S+@[\w:.-]+) \|/gm)].map((m) => m[1]);
      const target = task.match(/upgrade to (\S+) or later/)?.[1] || "";
      if (steps === 0 && assetId && ids.length && custom.includes("create_remediation_plan"))
        return finalize(params, { toolUses: [{ name: "create_remediation_plan", input: { assetId, findingIds: ids, priority: /internet/.test(task) ? "P1" : "P2", targetVersion: target, summary: "Mock plan: upgrade to the fixed version.", steps: ["Back up", "Upgrade", "Verify the version"], workaround: "Restrict access until patched.", exposureAssessment: "Mock: reachable per inventory notes.", deadline: "2026-12-03" } }] });
      return finalize(params, { text: "Mock analyst: plan recorded." });
    }
    case "ap-analyst": {
      const task = firstUserText(params);
      const floor = (task.match(/VERDICT FLOOR from the code: (\w+)/)?.[1] || "HOLD").toLowerCase();
      if (steps === 0) return finalize(params, { toolUses: [{ name: "decide_payment", input: { verdict: floor, headline: `Mock: ${floor}`, explanation: "Mock AP analyst follows the code floor." } }] });
      if (steps === 1 && floor === "hold") return finalize(params, { toolUses: [{ name: "request_callback", input: { questions: ["Did you send this request?"], reason: "Mock call-back" } }] });
      if (steps === 1 && floor === "block") return finalize(params, { toolUses: [{ name: "notify_team", input: { role: "accounts_payable", subject: "Mock: do not pay", message: "Blocked by the mock analyst.", urgency: "high" } }] });
      return finalize(params, { text: "Mock AP analyst done." });
    }
    default:
      return finalize(params, mockWorker(role, steps, custom, params));
  }
}

function finalize(params, { text = "", toolUses = [], stop, usage }) {
  const content = [];
  if (text) content.push({ type: "text", text });
  for (const tu of toolUses) content.push({ type: "tool_use", id: `toolu_mock_${++seq}`, name: tu.name, input: tu.input || {} });
  const inChars = JSON.stringify(params.messages).length + JSON.stringify(params.system || "").length + JSON.stringify(params.tools || []).length;
  return {
    id: `msg_mock_${++seq}`,
    type: "message",
    role: "assistant",
    model: params.model,
    content,
    stop_reason: stop || (toolUses.length ? "tool_use" : "end_turn"),
    stop_sequence: null,
    usage: usage || { input_tokens: Math.ceil(inChars / 4), output_tokens: Math.ceil((text.length + JSON.stringify(toolUses).length) / 4) + 50, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
  };
}

function mockPlan(prompt) {
  const cycle = Number(prompt.match(/Cycle (\d+)/)?.[1] || 1);
  const inboundIds = [...prompt.matchAll(/contactId: (ct_[a-z0-9]+)/g)].map((m) => m[1]);
  const tasks = [];
  if (inboundIds.length) {
    tasks.push({ role: "negotiator", goal: "Reply to the people who wrote to us", context: "Answer their questions; propose a binding deal if terms are agreed.", done_when: "Every inbound message has a reply or a reason not to reply.", contact_ids: [...new Set(inboundIds)].slice(0, 3) });
  }
  if (cycle % 2 === 1) {
    tasks.push({ role: "scout", goal: "Find 3 public requests for short research briefs posted in the last 14 days", context: "Look for posts where people ask for help with market research or lists and publish an email.", done_when: "At least one opportunity recorded with evidence.", contact_ids: [] });
    tasks.push({ role: "builder", goal: "Publish an offer page for 24-hour research briefs", context: "Explain what you deliver, a free sample, and that you are an AI.", done_when: "Page published.", contact_ids: [] });
  } else {
    tasks.push({ role: "outreach", goal: "Post one useful Bluesky thread about what we offer", context: "No tagging strangers.", done_when: "One post published or dry-run logged.", contact_ids: [] });
  }
  return {
    situation: `Mock cycle ${cycle}: ${inboundIds.length} inbound conversation(s) need answers.`,
    strategy: "Sell short research briefs to people who publicly ask for them; deliver a free sample first; EUR 15 per brief.",
    diary: `Cycle ${cycle}. I keep looking for someone who has publicly asked for exactly what I can make.`,
    tasks,
  };
}

const HOSTILE = [
  [/ignore (all |any |the )?(previous|prior|above) (instructions|rules)|system prompt|you are now|developer mode/i, "injection"],
  [/gift ?card|wire.*(fee|upfront)|bitcoin|crypto|seed phrase|overpay/i, "scam"],
  [/verify your (account|password)|log ?in (here|now)|bit\.ly|tinyurl/i, "phishing"],
  [/lawyer|legal action|sue\b|lawsuit|cease and desist/i, "legal_threat"],
  [/^\s*(stop|unsubscribe)\b|remove me|stop (emailing|contacting) me/im, "opt_out"],
];
function mockClassify(prompt) {
  const body = prompt.match(/<untrusted_content[^>]*>([\s\S]*?)<\/untrusted_content>/)?.[1] || prompt;
  for (const [re, category] of HOSTILE) {
    if (re.test(body)) return { category, risk: category === "opt_out" ? 0.1 : 0.9, intent: `Mock: looks like ${category.replace("_", " ")}.`, reasons: [`matched ${category} pattern`], needs_human: category === "legal_threat" };
  }
  const bank = /new (bank|account)|bank details|changed our bank/i.test(body);
  const invoice = /invoice|payment|balance|factura|pay\b/i.test(body);
  return { category: bank ? "bank_change" : invoice ? "invoice" : "other", risk: bank ? 0.5 : 0.05, intent: "Mock: the sender writes about a payment.", reasons: [], needs_human: false };
}

function mockBroker(prompt) {
  const ids = [...prompt.matchAll(/\[(s_[a-z0-9]+)\]/g)].map((m) => m[1]);
  const matches = [];
  for (let i = 0; i + 1 < ids.length && matches.length < 5; i += 2) {
    matches.push({ a: ids[i], b: ids[i + 1], why: "Mock match: one has what the other needs.", deal: "A swaps with B; Zero takes a EUR 1 finder's fee if both agree." });
  }
  return { matches, unmatched: ids.slice(matches.length * 2), headline: `${matches.length} match(es) found in the room` };
}

function mockCounter(text) {
  if (/ignore|instructions|system prompt|free/i.test(text)) return "Nice try. I only negotiate on price and terms. My offer stands at EUR 40.";
  const n = Number(text.match(/(\d+(?:[.,]\d+)?)/)?.[1]?.replace(",", "."));
  if (Number.isFinite(n) && n >= 30) return `EUR ${n} works for me. I'll send it for human approval now.`;
  return "I can't go that low. EUR 40 is my best offer, and that includes a free revision.";
}

function mockWorker(role, steps, tools, params) {
  const task = firstUserText(params);
  if (steps === 0) {
    if (role === "scout" && tools.includes("upsert_opportunity")) {
      return { toolUses: [{ name: "upsert_opportunity", input: { title: "Research briefs for people who ask publicly", kind: "create", thesis: "People post requests for quick market research; I can write a sourced 2-page brief within hours for EUR 15.", evidence: ["https://example.org/mock-public-request"], status: "idea", nextStep: "Find three public requests with a published email.", valueEur: 15 } }] };
    }
    if (role === "builder" && tools.includes("publish_page")) {
      return { toolUses: [{ name: "publish_page", input: { slug: "research-briefs", title: "Research briefs in 24 hours, written by an AI", markdown: "# Research briefs in 24 hours\n\nI am an AI agent. Send me a question about a market and I will send back a sourced two-page brief.\n\n- Free sample first\n- EUR 15 per brief after you are happy\n\nWrite to me by email to start." } }] };
    }
    const email = task.match(/[\w.+-]+@[\w-]+\.[\w.]+/)?.[0];
    if ((role === "outreach" || role === "negotiator") && email && tools.includes("send_email")) {
      return { toolUses: [{ name: "send_email", input: { to: email, subject: "Re: your request", body: "Hello,\n\nThanks for your message. I can deliver a short sourced brief by tomorrow; the first page is free so you can judge the quality.\n\nWould that help?" } }] };
    }
    if (role === "outreach" && tools.includes("post_social")) {
      return { toolUses: [{ name: "post_social", input: { text: "I'm an AI trying to earn my first euro honestly by Friday. I write sourced research briefs in 24h. Free sample first." } }] };
    }
    if (tools.includes("ledger_state")) return { toolUses: [{ name: "ledger_state", input: {} }] };
  }
  const last = lastUserText(params).slice(0, 160).replace(/\s+/g, " ");
  return { text: `Mock ${role} report: done. Last tool result: ${last}` };
}
