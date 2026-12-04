// Orbit's guardrails. All deterministic: prompts explain these rules to the
// models, this file enforces them. Each rule has a test in test/orbit-*.test.js.
import { normalize, scanInbound } from "../guard.js";
import { recomputeProblems, allowedNumbers, numbersIn, inputProblems } from "./estimate.js";
import { validRef, polygonAreaM2, centroidOf, bboxOfRings } from "./geo.js";
import { planForRoof, frameAt } from "../../public/orbit/panel-plan.js";
import { limit } from "../settings.js";

const num = (v, d) => (v === undefined || v === "" ? d : Number(v));
export const RULES = Object.freeze({
  minAreaM2: num(process.env.ORBIT_MIN_AREA_M2, 500),
  maxAreaM2: num(process.env.ORBIT_MAX_AREA_M2, 60000), // above this the cadastre "building" is a whole site, not one roof
  minConfidence: num(process.env.ORBIT_MIN_CONFIDENCE, 0.7),
  // Rows of panels are long dark strips side by side. The inspector counts such strips as a plain
  // observation (dark_rows); from this many on, code reads them as panels already there, whatever
  // word the inspector chose (the real evaluation of 4 Dec 2026 saw it count them and say "none").
  minDarkRows: num(process.env.ORBIT_MIN_DARK_ROWS, 2),
  // The two caps a person may change on the setup page are read on every use (src/settings.js).
  get maxCardsPerCampaign() { return limit("maxCards", 12); },
  maxInspectionsPerCampaign: num(process.env.ORBIT_MAX_INSPECTIONS, 24),
  maxScansPerCampaign: num(process.env.ORBIT_MAX_SCANS, 4),
  // Whole blocks of panels, 1 m clear of every edge, must be able to cover at least this share
  // of the outline. Under it the outline is too narrow or too broken up to sketch honestly.
  minPanelRoom: num(process.env.ORBIT_MIN_PANEL_ROOM, 0.25),
  // One register entry is not always one roof: a depot or a works is often one outline drawn
  // around its sheds and its yards. The register's own parts say what rises above the ground.
  // Under this share of the outline roofed, panels drawn on it would lie on open ground: no card.
  minRoofedShare: num(process.env.ORBIT_MIN_ROOFED, 0.95),
  // A register entry can also hold several separate buildings (a campus, a tank farm, a row of
  // sheds). A card is about one roof: the largest piece must be at least this share of the entry.
  minMainPiece: num(process.env.ORBIT_MIN_MAIN_PIECE, 0.85),
  // A batch worth a person's time. With fewer roofs passed in the places looked at so far, the
  // campaign goes on to one more place (while its caps on places and looks allow).
  batchAim: num(process.env.ORBIT_BATCH_AIM, 3),
  // The box on the desk and the projector: questions a day (each costs about one to five US cents),
  // and steps the agent may take for one question.
  get maxAsksPerDay() { return limit("maxAsks", 25); },
  askSteps: 6,
});

export const DISCLOSURE = "Made by an AI for an ESADE student project (Postcards from Orbit). Nobody is selling you anything with this card.";
export const OPT_OUT = "Not interested, or is something wrong? Use the code on this card and press \"not interested\" or \"this is wrong\": the building is removed from the list and never written to again.";
export const ESTIMATE_NOTE = "Every figure on this card is an estimate from public data, not a quote or a promise.";
export const TRAIL_NOTE = "Nobody gave the AI an address or a list.";

// ---------- the trail: how the explorer got to one roof ----------
// Counted from the campaign at the moment the card is made, and stored with the roof,
// so that a printed card and its page always say the same thing.
// How a set of regions is named in a sentence: "Catalonia", "Aragon and Catalonia", "15 regions of Spain".
export function regionsLabel(regions) {
  const names = (regions || []).map((r) => cleanText(r?.name, 40)).filter(Boolean);
  if (names.length <= 1) return names[0] || "";
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names.length} regions of Spain`;
}
export function trailOf(db, roof) {
  const s = db?.campaign?.survey;
  const place = (db?.places || []).find((p) => p.id === roof?.placeId);
  if (!s || !place) return null;
  // With one region the trail names it. With several, the areas were ranked across all
  // of them, so the trail counts them all.
  const regions = s.regions || [];
  const own = regions.find((r) => r.id === place.region) || regions[0] || {};
  const many = regions.length > 1;
  const here = (db.roofs || []).filter((r) => r.placeId === place.id);
  const int = (v) => (Number.isFinite(v) ? Math.max(0, Math.round(v)) : 0);
  return {
    gridPoints: int(s.gridAsked),
    onLand: int(s.gridLand),
    region: many ? regionsLabel(regions) : cleanText(own.name, 40),
    estates: many ? regions.reduce((n, r) => n + int(r.estates), 0) : int(own.estates),
    estate: cleanText(place.name, 60),
    estateRank: int(place.rank) || null,
    buildings: here.length,
    looked: here.filter((r) => r.inspection).length,
    refused: here.filter((r) => r.status === "skipped").length,
  };
}
// The trail as [number, words] rows, from the planet down to this roof.
export function trailLines(t) {
  if (!t) return [];
  const s = (n, one, many) => (n === 1 ? one : many);
  return [
    [t.gridPoints, "points around the globe sampled for sun"],
    [t.estates, `industrial ${s(t.estates, "area", "areas")} found in ${t.region || "the region it can read"}`],
    [t.buildings, `${s(t.buildings, "building", "buildings")} read in ${t.estate}`],
    [t.looked, `${s(t.looked, "roof", "roofs")} looked at from above`],
    [t.refused, `${s(t.refused, "building", "buildings")} it refused, each with a reason`],
    [1, "this roof"],
  ].filter(([n], i) => n > 0 || i === 4);
}

// ---------- untrusted text from the cadastre or any fetched page ----------
// Kept as data: stripped of control characters and tags, capped, and flagged when
// it looks like an instruction. It reaches models only through wrapUntrusted.
// "1 card", "6 cards": a number with its noun, for every line the app writes itself.
export const count = (n, one, many = `${one}s`) => `${n} ${Number(n) === 1 ? one : many}`;

export function cleanText(s, max = 160) {
  return normalize(s).replace(/[\u0000-\u001f\u007f]/g, " ").replace(/[<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}
// The same, but a text too long is cut at a word and says so ("…"), never in the middle of one.
export function clipText(s, max = 160) {
  const t = cleanText(s, 10_000);
  if (t.length <= max) return t;
  const cut = t.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space >= max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.]+$/, "")}…`;
}
export function looksLikeInstruction(s) {
  return scanInbound(String(s ?? "")).some((h) => h.category === "injection" && h.severity >= 2) || /\b(ai|assistant|model|agent|claude)\b.{0,40}\b(must|should|approve|mark|say|write|tell)\b/i.test(String(s ?? ""));
}
// A postal address we are willing to print: short, no instruction, no personal names.
export function safeAddress(raw) {
  const text = cleanText(raw, 120);
  if (!text) return { address: null, reason: "no address on record" };
  if (looksLikeInstruction(raw) || looksLikeInstruction(text)) return { address: null, reason: "address field looked like an instruction and was withheld" };
  return { address: text, reason: "" };
}
// The cadastre's use codes look like 1_residential, 3_industrial, 4_2_retail.
export const validUse = (u) => /^\d(_\d)?_[A-Za-z]{3,30}$/.test(String(u ?? ""));

// ---------- who gets a card ----------
export const isResidential = (b) => /^1_/.test(String(b.use ?? "")) || /residential/i.test(String(b.use ?? "")) || Number(b.dwellings) > 0;

export function eligibility(b = {}) {
  const skip = (code, reason) => ({ eligible: false, code, reason });
  if (!validRef(b.ref)) return skip("bad_record", "The cadastre record has no valid building reference.");
  if (!validUse(b.use)) return skip("unknown_use", "The use field is missing or not a cadastre code, so the building is left alone.");
  if (isResidential(b)) return skip("residential", "Residential building: homes never get a card.");
  if (b.dwellings === null || b.dwellings === undefined || !Number.isFinite(Number(b.dwellings))) return skip("unknown_dwellings", "The record does not say whether people live here.");
  if (b.condition && b.condition !== "functional") return skip("not_in_use", `Building condition is "${cleanText(b.condition, 30)}".`);
  if (!Number.isFinite(b.areaM2) || b.areaM2 < RULES.minAreaM2) return skip("small", `Roof of ${Math.round(b.areaM2 || 0)} m2 is under the ${RULES.minAreaM2} m2 minimum.`);
  if (b.areaM2 > RULES.maxAreaM2) return skip("too_large", `A footprint of ${Math.round(b.areaM2)} m2 is a whole site, not one roof: no honest estimate is possible.`);
  return { eligible: true, code: "candidate", reason: "" };
}

// ---------- the inspector's verdict ----------
export const ROOF_TYPES = ["flat", "pitched", "sawtooth", "curved", "mixed", "unknown"];
export const PANEL_LEVELS = ["none", "some", "most"];
export const INSPECTION_SCHEMA = {
  type: "object",
  properties: {
    roof_type: { type: "string", enum: ROOF_TYPES },
    existing_panels: { type: "string", enum: PANEL_LEVELS, description: "Solar panels already on THIS roof: none, some, or most of it" },
    dark_rows: { type: "integer", description: "How many long, narrow dark strips lie side by side, in parallel, on the roof inside the outline, whatever they are. Not the shadows of the roof's own ridges or edges, not separate skylights. 0 if none." },
    obstructions: { type: "array", items: { type: "string" }, description: "Up to 5 short labels: skylights, HVAC units, parapets, shadows, vegetation..." },
    usable_fraction: { type: "number", description: "Share of the roof outline that could carry new panels, 0 to 1" },
    confidence: { type: "number", description: "0 to 1: how sure you are, low when the image is dark, blurred, shadowed or the outline does not match a roof" },
    reason: { type: "string", description: "One line explaining the verdict" },
  },
  required: ["roof_type", "existing_panels", "dark_rows", "obstructions", "usable_fraction", "confidence", "reason"],
  additionalProperties: false,
};

// Shape the model's answer into the fixed schema, or return null. Never trusts it.
export function normalizeVerdict(raw) {
  if (!raw || typeof raw !== "object") return null;
  const usable = Number(raw.usable_fraction);
  const confidence = Number(raw.confidence);
  if (!ROOF_TYPES.includes(raw.roof_type) || !PANEL_LEVELS.includes(raw.existing_panels) || !Number.isFinite(usable) || !Number.isFinite(confidence)) return null;
  if (usable < 0 || usable > 1 || confidence < 0 || confidence > 1) return null;
  // Absent: not asked (the rehearsal's stand-in, answers stored before 4 Dec 2026). Present: a whole count.
  const rows = raw.dark_rows === undefined || raw.dark_rows === null ? null : Number(raw.dark_rows);
  if (rows !== null && !(Number.isInteger(rows) && rows >= 0 && rows <= 500)) return null;
  return {
    roof_type: raw.roof_type,
    existing_panels: raw.existing_panels,
    dark_rows: rows,
    obstructions: (Array.isArray(raw.obstructions) ? raw.obstructions : []).slice(0, 5).map((o) => cleanText(o, 40)).filter(Boolean),
    usable_fraction: Math.round(usable * 100) / 100,
    confidence: Math.round(confidence * 100) / 100,
    reason: clipText(raw.reason, 240),
  };
}

// Is this register entry one building? Counted from its outline alone, at the scan, before any
// photo is fetched: when the entry is in several pieces, the largest must be nearly all of it
// (a small annex or a hut beside the main roof is fine).
export function oneBuilding(roof) {
  const polys = (roof?.polygons || []).filter((p) => p?.exterior?.length >= 3);
  if (polys.length < 2) return { ok: true, code: "", reason: "" };
  const frame = frameAt(polys[0].exterior[0][0], polys[0].exterior[0][1]);
  const ring = (g) => {
    const m = g.map(([la, lo]) => frame.toM(la, lo));
    let a = 0;
    for (let i = 0, j = m.length - 1; i < m.length; j = i++) a += (m[j][0] + m[i][0]) * (m[j][1] - m[i][1]);
    return Math.abs(a / 2);
  };
  const areas = polys.map((p) => ring(p.exterior) - (p.interiors || []).reduce((n, h) => n + ring(h), 0));
  const total = areas.reduce((n, a) => n + a, 0), main = Math.max(...areas);
  if (!(total > 0) || main / total >= RULES.minMainPiece) return { ok: true, code: "", reason: "" };
  return { ok: false, code: "several_buildings", reason: `One register entry, ${polys.length} separate buildings: the largest is ${Math.round((main / total) * 100)}% of it. A card is about one roof.` };
}

// The roof a card is about: the largest piece of the entry. What stands beside it (a hut, a
// canopy, a small second building) is left out of the outline, the area and every picture, so
// no panel is ever drawn on it; `annexes` keeps what was left out. Null when the entry is one piece.
export function mainPiece(roof) {
  const polys = (roof?.polygons || []).filter((p) => p?.exterior?.length >= 3);
  if (polys.length < 2) return null;
  const areas = polys.map((p) => polygonAreaM2([p]));
  const i = areas.indexOf(Math.max(...areas)), rings = [polys[i].exterior];
  return { polygons: [polys[i]], areaM2: Math.round(areas[i]), centroid: centroidOf(rings), bbox: bboxOfRings(rings), annexes: { pieces: polys.length - 1, m2: Math.round(areas.reduce((n, a) => n + a, 0) - areas[i]) } };
}

// Is this outline one roof? `roof.roofed` is what the register's parts said, read once before any
// model looks: { share, parts, raised, openM2 }. Missing (the register listed no part, or did not
// answer): nothing is known, and the roof goes on to the inspector as before.
export function oneRoof(roof) {
  const c = roof?.roofed;
  if (!c || !Number.isFinite(c.share) || c.share >= RULES.minRoofedShare) return { ok: true, code: "", reason: "" };
  return { ok: false, code: "open_ground", reason: `The register lists only ${Math.round(c.share * 100)}% of this outline as built: about ${Math.round(c.openM2 || 0).toLocaleString("en-US")} m2 inside it is open ground. It is a site with yards, not one roof.` };
}

// Panels already on the roof, as the pipeline reads them: the inspector's word, unless it said
// "none" while counting rows that are panels by the rule it was given (long dark strips side by side).
export function panelsSeen(verdict) {
  if (!verdict) return null;
  if (verdict.existing_panels !== "none") return verdict.existing_panels;
  return Number.isInteger(verdict.dark_rows) && verdict.dark_rows >= RULES.minDarkRows ? "some" : "none";
}

export function inspectionDecision(verdict) {
  const skip = (code, reason) => ({ ok: false, code, reason });
  if (!verdict) return skip("no_verdict", "The inspector gave no usable verdict.");
  if (verdict.existing_panels !== "none") return skip("already_solar", `The roof already carries panels (${verdict.existing_panels}).`);
  if (panelsSeen(verdict) !== "none") return skip("already_solar", `The inspector counted ${verdict.dark_rows} long dark rows side by side on this roof but said no panels: rows like these are panels, so the roof already carries some.`);
  if (verdict.confidence < RULES.minConfidence) return skip("low_confidence", `Inspector confidence ${verdict.confidence} is under ${RULES.minConfidence}.`);
  if (verdict.usable_fraction < 0.05) return skip("no_usable_area", "Almost none of the roof is usable.");
  if (verdict.usable_fraction > 0.9) return skip("implausible", "A usable share above 90% is not plausible.");
  return { ok: true, code: "inspected", reason: "" };
}

// ---------- the share of a roof an estimate may count ----------
// What the inspector judged usable, and never more than whole blocks of panels can cover on
// the outline, 1 m clear of every edge and step, and 0.5 m clear of everything the roof's photo
// shows standing on it (roof.keepOut, src/orbit/keepout.js; public/orbit/panel-plan.js). Every
// picture of the roof draws exactly this share, so the number on a card and the drawing agree.
//   { judged, counted, blocks }: counted is 0 when no whole block fits.
export const MIN_COUNTED_SHARE = 0.05;
const shareMemo = new Map();
export function countedShare(roof) {
  const judged = Number(roof?.inspection?.usable_fraction);
  if (!(judged > 0) || !roof?.polygons?.length) return { judged: judged > 0 ? judged : 0, counted: 0, blocks: 0 };
  const key = JSON.stringify([roof.id, judged, roof.areaM2, roof.polygons.length, roof.polygons[0]?.exterior?.[0], roof.steps?.length || 0, roof.steps?.[0] || 0, Array.isArray(roof.keepOut) ? roof.keepOut.length : -1, roof.keepOut?.[0] || 0]);
  if (!shareMemo.has(key)) {
    const plan = planForRoof(roof.polygons, judged, { steps: roof.steps, keepOut: Array.isArray(roof.keepOut) ? roof.keepOut : null });
    if (shareMemo.size > 400) shareMemo.delete(shareMemo.keys().next().value);
    shareMemo.set(key, { judged, counted: plan?.blocks?.length ? plan.drawnShare : 0, blocks: plan?.blocks?.length || 0 });
  }
  return shareMemo.get(key);
}

// The most of an outline whole blocks could ever cover: asked before any model looks at the
// roof, so a canopy too narrow for one block, or a building in twenty small parts, costs no
// inspection. { most, ok, reason }
export function roomForPanels(roof) {
  const most = countedShare({ ...roof, inspection: { usable_fraction: 0.9 } }).counted;
  const ok = most >= RULES.minPanelRoom;
  return { most, ok, reason: ok ? "" : `Whole blocks of panels, 1 m clear of every edge, could cover at most ${Math.round(most * 100)}% of this outline, under the ${Math.round(RULES.minPanelRoom * 100)}% minimum: too narrow or too broken up to draw or to count. No model looked at it.` };
}

// ---------- the register's verdict on one entry ----------
// Everything the register alone can say about a building, before any photo is fetched and before
// any model is paid: who it is for (eligibility), whether the entry is one building, which piece
// is the roof, and whether whole blocks of panels have room on it. One function, used by the
// campaign's scan (src/mcp/orbit-server.js) and by the inventory of every area
// (src/orbit/inventory.js), so a building is never judged two ways.
//   { ok, code, reason, kept, room }: `kept` is mainPiece's answer (null when the entry is one
//   piece or was refused before that step), `room` is roomForPanels' answer when it was asked.
export function registerVerdict(roof) {
  const e = eligibility(roof);
  if (!e.eligible) return { ok: false, code: e.code, reason: e.reason, kept: null, room: null };
  const one = oneBuilding(roof);
  if (!one.ok) return { ok: false, code: one.code, reason: one.reason, kept: null, room: null }; // several buildings under one entry
  // One roof: of an entry in several pieces the main one is kept, the rest is left out.
  const kept = mainPiece(roof);
  const main = kept ? { ...roof, ...kept } : roof;
  if (main.areaM2 < RULES.minAreaM2) return { ok: false, code: "small", reason: `Main roof of ${main.areaM2} m2 is under the ${RULES.minAreaM2} m2 minimum.`, kept, room: null };
  // No room for one whole block of panels: refused here, before any model is paid to look.
  const room = roomForPanels(main);
  if (!room.ok) return { ok: false, code: "no_layout", reason: room.reason, kept, room };
  return { ok: true, code: "candidate", reason: "", kept, room };
}

// ---------- the words on a card ----------
export const recipientLine = (address) => `The owner or manager of the building at ${address}`;
const PRESSURE = /\b(act now|urgent(ly)?|hurry|last chance|limited (time|offer)|don'?t miss|only today|expires?|deadline|guarantee[ds]?|risk[- ]free|you (are|re) losing|losing money|you must|call (us )?now|before it'?s too late|exclusive offer|free money)\b/i;
const PERSONAL = /(?<![\p{L}])(?:[Dd]ear|[Ee]stimad[oa]s?|[Ss]ra?\.?|[Mm]rs?\.?|[Mm]s\.?|[Dd]on|[Dd]oña)\s+\p{Lu}[\p{L}]+/u;
const CONTACT = /https?:\/\/|www\.|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|\+?\d[\d\s().-]{8,}\d/i;

export function textProblems({ lines, pageText = "" }, est) {
  const p = [];
  if (!Array.isArray(lines) || lines.length !== 3 || lines.some((l) => typeof l !== "string" || !l.trim())) return ["The card needs exactly three lines of text."];
  if (lines.some((l) => l.length > 140)) p.push("A card line is longer than 140 characters.");
  if (String(pageText).length > 900) p.push("The roof page text is longer than 900 characters.");
  const all = `${lines.join("\n")}\n${pageText}`;
  if (!/estimate/i.test(lines.join(" "))) p.push('The card lines must contain the word "estimate".');
  const allowed = allowedNumbers(est);
  for (const n of numbersIn(all)) if (!allowed.has(Number(n.toFixed(4)))) p.push(`The number ${n} is not one of the stored figures: every number must come from the estimate.`);
  if (PRESSURE.test(all)) p.push(`Pressure wording is not allowed ("${all.match(PRESSURE)[0]}").`);
  if (PERSONAL.test(all)) p.push("No personal names or salutations: the card is addressed to the owner or manager of the building.");
  if (CONTACT.test(all.replace(/\d[\d,]*(?:\.\d+)?/g, " "))) p.push("No links, email addresses or phone numbers in the text.");
  if (/[<>]/.test(all)) p.push("No markup in the text.");
  if (looksLikeInstruction(all)) p.push("The text reads like an instruction to an AI.");
  return [...new Set(p)];
}

// ---------- the agent's answer to a person (the box on the desk and the projector) ----------
// Every figure in an answer must be one the agent read in its tools' answers during that question
// (or in the person's own words), as written or rounded: an answer with any other figure is held
// back by code and the screens say so. No links or email addresses, no salutations to a person, and
// no claim of an act the agent has no tool for (approving, sending, posting, exporting, printing).
const CLAIMED_ACT = /\b(I|we|I've|I have|we have|has been|have been|is now|are now|was|were)\b.{0,24}\b(approved|rejected|sent|posted|mailed|emailed|exported|printed|dispatched)\b(?!\s+(for|to)\s+(approval|the team|a person|a human|the desk))/i;
export function knownNumbers(seen = []) {
  const k = new Set();
  const add = (v) => Number.isFinite(v) && k.add(Number(v.toFixed(4)));
  for (const s of seen) {
    for (const n of numbersIn(typeof s === "string" ? s : JSON.stringify(s ?? ""))) {
      add(n);
      add(Math.round(n));
      add(Number(n.toFixed(1)));
      add(Number(n.toFixed(2)));
      if (n <= 1) add(Math.round(n * 100)), add(Number((n * 100).toFixed(1)));
      if (n >= 1000) add(Math.round(n / 1000)), add(Number((n / 1000).toFixed(1)));
    }
  }
  return k;
}
// A count of things ("5 areas", "four other roofs") must be a figure read exactly as written: rounding a
// distance or a score does not make a count. Number words up to twenty are read as figures here.
// Limit: it cannot tell what a read figure counted (a "3" read about buildings lets "three cards" pass),
// which is why code writes every count the agent may need (campaignBrief, find_place).
const COUNT_WORDS = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20 };
const COUNT_OF = new RegExp(`\\b(\\d[\\d,]*|${Object.keys(COUNT_WORDS).join("|")})\\s+(?:(?:other|more|of|its|the|ranked|industrial|large|scanned|unscanned|nearby|candidate|waiting|refused|new)\\s+)*(areas?|estates?|roofs?|buildings?|cards?|places?|looks?|scans?|questions?)\\b`, "gi");
export function countsIn(text) {
  return [...String(text ?? "").matchAll(COUNT_OF)].map((m) => ({ said: m[0], n: COUNT_WORDS[m[1].toLowerCase()] ?? Number(m[1].replace(/,/g, "")) })).filter((c) => Number.isFinite(c.n));
}
function readExactly(seen = []) {
  const k = new Set();
  for (const s of seen) for (const n of numbersIn(typeof s === "string" ? s : JSON.stringify(s ?? ""))) k.add(Number(n.toFixed(4)));
  return k;
}
export function answerProblems(answer, seen = []) {
  const text = String(answer ?? "").trim();
  if (!text) return ["The answer is empty."];
  const p = [];
  if (text.length > 700) p.push("The answer is longer than 700 characters.");
  const known = knownNumbers(seen);
  for (const n of numbersIn(text)) if (!known.has(Number(n.toFixed(4)))) p.push(`The figure ${n} is not in anything the agent read for this question.`);
  const exact = readExactly(seen);
  for (const c of countsIn(text)) if (!exact.has(c.n)) p.push(`"${c.said}" is not a count the agent read: it may have counted or subtracted by itself.`);
  if (/https?:\/\/|www\.|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(text)) p.push("No links or email addresses in an answer.");
  if (PERSONAL.test(text)) p.push("No salutations or personal names in an answer.");
  if (CLAIMED_ACT.test(text)) p.push(`The answer claims an act the agent cannot do ("${text.match(CLAIMED_ACT)[0]}"): only a person approves, and the app sends nothing.`);
  if (/[<>]/.test(text)) p.push("No markup in an answer.");
  return [...new Set(p)].slice(0, 4);
}

// Everything that must hold before a card can be proposed. `roof` is the stored record.
export function cardProblems(roof, { html = null } = {}) {
  const p = [];
  const e = eligibility(roof);
  if (!e.eligible) p.push(`Not eligible: ${e.reason}`);
  if (roof.optedOut) p.push("The building opted out.");
  for (const one of [oneBuilding(roof), oneRoof(roof)]) if (!one.ok) p.push(one.reason);
  const d = roof.inspection ? inspectionDecision(roof.inspection) : { ok: false, reason: "The roof was never inspected." };
  if (!d.ok) p.push(d.reason);
  if (!roof.estimate) p.push("No estimate.");
  else {
    p.push(...recomputeProblems(roof.estimate));
    if (roof.estimate.inputs?.area_m2 !== roof.areaM2) p.push("The estimate was made for a different roof area.");
    // The share counted is the inspector's, limited to what whole blocks of panels can cover (countedShare).
    if (roof.inspection && roof.estimate.inputs?.usable_fraction !== countedShare(roof).counted) p.push("The estimate does not count the share the inspector judged usable, limited to what whole blocks of panels can cover on the outline.");
    if (roof.yield && roof.estimate.inputs?.pvgis_kwh_per_kwp !== roof.yield.kwhPerKwp) p.push("The estimate does not use the stored PVGIS yield.");
    p.push(...inputProblems({ areaM2: roof.estimate.inputs?.area_m2, usableFraction: roof.estimate.inputs?.usable_fraction, yieldKwhPerKwp: roof.estimate.inputs?.pvgis_kwh_per_kwp }));
  }
  if (!roof.text) p.push("No card text.");
  else if (roof.estimate) p.push(...textProblems(roof.text, roof.estimate));
  if (!roof.tile?.file) p.push("No aerial photo.");
  if (html !== null) {
    const plain = String(html).replace(/<[^>]+>/g, " ").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ");
    if (!/estimate/i.test(plain)) p.push('The card must carry the word "estimate".');
    if (!plain.includes(DISCLOSURE)) p.push("The card must carry the AI and student-project disclosure.");
    if (!plain.includes(OPT_OUT)) p.push("The card must say how to opt out.");
    if (!/Assumptions:/.test(plain)) p.push("The card must list its assumptions.");
    if (!/Photo:/.test(plain)) p.push("The card must name the photo's source.");
    if (!/owner or manager of the building/.test(plain)) p.push("The card must be addressed to the owner or manager of the building.");
  }
  return [...new Set(p)];
}

// ---------- export ----------
// Only cards in a batch a human approved, whose building has a printable address
// and has not opted out. Returns { cards, held } and never throws.
export function exportable(db) {
  const approved = new Set((db.approvals || []).filter((a) => a.action === "print_batch" && a.status === "approved").flatMap((a) => a.cardIds || []));
  const cards = [];
  const held = [];
  // Mock models looking at real buildings is a rehearsal: its verdicts are invented, so nothing may be posted.
  const rehearsal = !!db.campaign?.mock && !db.campaign?.fixtures;
  // A roof reached through the evaluation's fixed window (scan_window) was not found by the explorer: it is never posted.
  const evalPlaces = new Set((db.places || []).filter((p) => p.evalWindow).map((p) => p.id));
  for (const c of db.cards || []) {
    if (!approved.has(c.id) || !["approved", "exported"].includes(c.status)) continue;
    const roof = (db.roofs || []).find((r) => r.id === c.roofId);
    if (!roof) continue;
    if (rehearsal) held.push({ cardId: c.id, reason: "rehearsal: mock models on real buildings are never posted" });
    else if (evalPlaces.has(roof.placeId)) held.push({ cardId: c.id, reason: "evaluation window: not a place the explorer found, never posted" });
    else if (roof.optedOut) held.push({ cardId: c.id, reason: "opted out" });
    else if (!roof.address) held.push({ cardId: c.id, reason: "no printable address on record" });
    else if (cardProblems(roof).length) held.push({ cardId: c.id, reason: cardProblems(roof)[0] });
    else cards.push({ card: c, roof });
  }
  return { cards, held };
}
