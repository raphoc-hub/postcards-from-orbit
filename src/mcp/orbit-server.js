#!/usr/bin/env node
// Orbit's register, served over MCP (stdio): one campaign of postcards.
// Single writer of data/orbit/ (orbit.json, events.jsonl, the fetch cache and
// the export files). The console only appends decisions, visits and feedback to
// its own files; this server applies them. Every rule that matters is checked
// here in code (src/orbit/guards.js), whatever a model asked for.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { CONFIG, todayKey } from "../config.js";
import { readJSON, readJSONL, writeJSON, appendJSONL, id } from "../store.js";
import { OFILES, ORBIT_DIR, FIXTURES } from "../orbit/paths.js";
import { activeRegions, regionOf, photoServiceOf, yieldScore, estateScore, SCAN_M, placesNear, readableAnswer, NEAR_KM } from "../orbit/places.js";
import { bboxAround, tileBbox } from "../orbit/geo.js";
import { heightSteps, roofedShare } from "../orbit/parts.js";
import { keepOutOf } from "../orbit/keepout.js";
import * as sources from "../orbit/sources.js";
import { estimate as computeEstimate, displayFacts } from "../orbit/estimate.js";
import { RULES, eligibility, registerVerdict, normalizeVerdict, inspectionDecision, oneRoof, safeAddress, cleanText, textProblems, cardProblems, exportable, trailOf, regionsLabel, countedShare, count, MIN_COUNTED_SHARE } from "../orbit/guards.js";
import { renderCard, renderExport } from "../orbit/card.js";
import { surveyTrees } from "../orbit/tree-survey.js";
import { treeProblems } from "../orbit/trees.js";
import { treeSentence } from "../../public/orbit/tree-plan.js";
import { askVerdict, refusalLine, ASK_MAX } from "../../public/orbit/ask-rules.js";

fs.mkdirSync(ORBIT_DIR, { recursive: true });
export const STAGES = ["rank", "scan", "inspect", "estimate", "card", "awaiting_approval", "export", "track", "closed"];
const empty = () => ({ schema: "orbit-1", campaign: null, places: [], roofs: [], cards: [], approvals: [], appliedDecisions: [], asks: [], askedNext: null, costs: { usd: 0, calls: 0, searches: 0, byDay: {}, byAgent: {}, byModel: {}, byRoof: {} } });
let db = { ...empty(), ...readJSON(OFILES.db, {}) };
const save = () => writeJSON(OFILES.db, db);
save();
const now = () => new Date().toISOString();
function event(kind, actor, summary, ref) {
  const e = { ts: now(), actor, kind, summary: String(summary).slice(0, 400), ...(ref ? { ref } : {}) };
  appendJSONL(OFILES.events, e);
  return e;
}
const ok = (o) => ({ content: [{ type: "text", text: JSON.stringify(o) }] });
const fail = (m, extra = {}) => ({ content: [{ type: "text", text: JSON.stringify({ error: m, ...extra }) }], isError: true });
const camp = () => db.campaign;
const roofOf = (roofId) => db.roofs.find((r) => r.id === roofId);
const placeOf = (placeId) => db.places.find((p) => p.id === placeId);
const roofId = (ref) => `rf_${crypto.createHash("sha1").update(`orbit:${ref}`).digest("hex").slice(0, 8)}`;
const baseUrl = () => CONFIG.dashboard.publicUrl || `http://localhost:${CONFIG.dashboard.port}`;
function stage(name, note = "") {
  const c = camp();
  if (!c || c.stage === name) return;
  c.stage = name;
  c.timeline.push({ at: now(), stage: name, note });
}
// The explorer's short log of why it went where it went.
function why(action, ref, text) {
  const c = camp();
  const w = cleanText(text, 240);
  if (c && w) c.log.push({ at: now(), stage: c.stage, action, ref, why: w });
  if (c) c.log = c.log.slice(-200);
  return w;
}
function skip(roof, code, reason) {
  roof.status = "skipped";
  roof.skip = { code, reason, at: now() };
  event("skipped", "guard", `Skipped ${roof.id} (${roof.use || "unknown use"}, ${roof.areaM2 || 0} m2): ${reason}`, roof.id);
}
const brief = (r) => ({ roofId: r.id, use: r.use, areaM2: r.areaM2, year: r.year, status: r.status, ...(r.skip ? { skipped: r.skip.reason } : {}), ...(r.estimate ? { kwp: r.estimate.kwp, homes: r.estimate.homes } : {}) });
// The parts of a verdict that are enums or numbers. Its free text (reason, obstructions)
// comes from a photo, so it never goes back to a model from here.
const enumsOf = (v) => ({ roof_type: v.roof_type, existing_panels: v.existing_panels, usable_fraction: v.usable_fraction, confidence: v.confidence });
const liveCards = () => db.cards.filter((c) => c.status !== "rejected" && c.status !== "blocked");

// Visits and feedback are logged by the console; the register counts them. A
// "not interested" or "this is wrong" removes the building from any export.
function refreshPublic() {
  let changed = false;
  const visits = {};
  for (const v of readJSONL(OFILES.visits)) visits[v.roofId] = (visits[v.roofId] || 0) + 1;
  const fb = {};
  for (const f of readJSONL(OFILES.feedback)) (fb[f.roofId] ||= { not_interested: 0, wrong: 0 })[f.kind] += 1;
  for (const r of db.roofs) {
    if ((visits[r.id] || 0) !== (r.visits || 0)) (r.visits = visits[r.id] || 0), (changed = true);
    const f = fb[r.id];
    if (f && JSON.stringify(f) !== JSON.stringify(r.feedback || null)) {
      r.feedback = f;
      if (!r.optedOut) {
        r.optedOut = true;
        event("opt_out", "public", `The building behind ${r.id} asked to be left out (${f.wrong ? "this is wrong" : "not interested"}). It is removed from every list.`, r.id);
      }
      changed = true;
    }
  }
  return changed;
}

function syncDecisions() {
  let changed = refreshPublic();
  for (const d of readJSONL(OFILES.decisions)) {
    const key = `${d.approvalId}:${d.ts}`;
    if (db.appliedDecisions.includes(key)) continue;
    const a = db.approvals.find((x) => x.id === d.approvalId);
    if (a && a.status === "pending" && ["approved", "rejected"].includes(d.decision)) {
      a.status = d.decision;
      a.decidedAt = d.ts;
      a.note = cleanText(d.note, 300);
      for (const c of db.cards) if (a.cardIds.includes(c.id) && c.status === "awaiting_approval") c.status = d.decision;
      event("approval", "team", `Batch of ${count(a.cardIds.length, "card")} ${d.decision} by a human${a.note ? `: ${a.note}` : ""}`, a.id);
      if (camp()?.stage === "awaiting_approval") stage(d.decision === "approved" ? "export" : "closed", `batch ${d.decision}`);
      changed = true;
    }
    db.appliedDecisions.push(key);
  }
  db.appliedDecisions = db.appliedDecisions.slice(-500);
  if (changed) save();
  return changed;
}

const server = new McpServer({ name: "orbit-register", version: "0.1.0" });

server.registerTool("campaign_state", { description: "The campaign so far: stage, ranked places, roofs with their status, cards, pending approvals, caps and spend. Call this first.", inputSchema: {} }, async () => {
  syncDecisions();
  const c = camp();
  if (!c) return ok({ campaign: null });
  // The essentials first: a reader that cuts a long answer short keeps them.
  return ok({
    stage: c.stage,
    placeId: c.placeId,
    scannedPlaces: db.places.filter((p) => p.scanned).map((p) => {
      const here = db.roofs.filter((r) => r.placeId === p.id);
      return { placeId: p.id, name: p.name, buildings: here.length, waitForALook: here.filter((r) => r.status === "candidate").length, lookedAt: here.filter((r) => r.inspection).length, refused: here.filter((r) => r.status === "skipped").length, ...(p.asked ? { askedByAPerson: true } : {}) };
    }),
    cards: db.cards.map(({ id, roofId, status }) => ({ cardId: id, roofId, place: placeOf(roofOf(roofId)?.placeId)?.name || "", status })),
    pendingApprovals: db.approvals.filter((a) => a.status === "pending").map(({ id, cardIds }) => ({ approvalId: id, cards: cardIds.length })),
    caps: { maxCards: RULES.maxCardsPerCampaign, cardsLeft: Math.max(0, RULES.maxCardsPerCampaign - liveCards().length), maxPlaces: RULES.maxScansPerCampaign, placesLeft: Math.max(0, RULES.maxScansPerCampaign - db.places.filter((p) => p.scanned).length), maxInspections: RULES.maxInspectionsPerCampaign, inspectionsLeft: Math.max(0, RULES.maxInspectionsPerCampaign - db.roofs.filter((r) => r.inspection).length) },
    budgetUsd: { total: CONFIG.budget.totalUsd, perDay: CONFIG.budget.dailyUsd, reserve: CONFIG.budget.reserveUsd },
    apiSpendUsd: Number(db.costs.usd.toFixed(4)),
    places: db.places.filter((p) => p.kind === "estate").filter((p, i) => i < 25 || p.scanned).map(({ id, name, score, areaHa, estateKind, yieldKwhPerKwp, scannable, scanned }) => ({ placeId: id, name, score, areaHa, kind: estateKind, yieldKwhPerKwp, scannable, scanned })),
    roofs: db.roofs.filter((r) => r.status !== "skipped").slice(0, 40).map((r) => ({ ...brief(r), placeId: r.placeId })),
    skipped: db.roofs.filter((r) => r.status === "skipped").length,
  });
});

const n0 = (v) => Math.round(v).toLocaleString("en-GB");
server.registerTool("rank_places", { description: "Planet level. Samples the sun over the whole globe on a fixed grid (EU PVGIS), then, in each region whose roofs can be read (open building register, open sharp aerial photos, an inspector tested on them), lists every large industrial area from OpenStreetMap and scores it by sun and size. Nobody supplies a list of places. Returns the ranking.", inputSchema: {} }, async () => {
  if (!camp()) return fail("No campaign. The runner creates it.");
  if (!db.places.length) {
    const places = [];
    // 1. The planet: how much sun each land point of the grid gets.
    const sun = await sources.fetchSunGrid();
    for (const g of sun.points) places.push({ id: g.id, kind: "sun", name: g.name, country: "", lat: g.lat, lon: g.lon, aerial: false, scannable: false, scanM: null, yieldKwhPerKwp: g.kwhPerKwp, yieldSource: sun.source, yieldFetchedAt: g.fetchedAt || sun.fetchedAt, score: yieldScore(g.kwhPerKwp) });
    const sunniest = [...sun.points].sort((a, b) => b.kwhPerKwp - a.kwhPerKwp);
    // 2. Each region whose roofs can be read: every large industrial area, from OpenStreetMap.
    const survey = { gridAsked: sun.asked, gridLand: sun.points.length, sunSnapshot: !!sun.snapshot, sunniest: sunniest.slice(0, 3).map((g) => ({ name: g.name, kwhPerKwp: Math.round(g.kwhPerKwp) })), regions: [] };
    let regions;
    try {
      regions = activeRegions();
    } catch (e) {
      return fail(e.message);
    }
    const many = regions.length > 1;
    // Names and kinds come from OpenStreetMap: cleaned again here, shown as data, never as instructions.
    const toPlace = (e, region, y) => ({ id: /^pl-[a-z0-9-]{1,40}$/.test(e.id) ? e.id : id("pl"), kind: "estate", name: cleanText(e.name, 80) || "Industrial area", named: !!e.named, estateKind: /^[a-z_]{1,24}$/.test(e.kind || "") ? e.kind : "", region: region.id, regionName: region.name, country: region.country, lat: e.lat, lon: e.lon, areaHa: e.areaHa, osmId: e.osmId || null, aerial: true, scannable: !!y, scanM: SCAN_M, yieldKwhPerKwp: y?.kwhPerKwp ?? null, yieldSource: y?.source || "", yieldFetchedAt: y?.fetchedAt || null, score: y ? estateScore(y.kwhPerKwp, e.areaHa) : 0 });
    const byScore = (a, b) => b.score - a.score || (b.yieldKwhPerKwp || 0) - (a.yieldKwhPerKwp || 0) || b.areaHa - a.areaHa;
    const exact = (e) => sources.fetchYield(e.lat, e.lon, { fixtureKey: e.id }).catch(() => null);
    if (!many) {
      // One region (the default): one PVGIS lookup per area.
      for (const region of regions) {
        let found;
        try {
          found = await sources.fetchEstates(region);
        } catch (e) {
          survey.regions.push({ id: region.id, name: region.name, estates: 0, error: cleanText(e.message, 160) });
          continue;
        }
        const estates = [];
        for (let i = 0; i < found.estates.length; i += 6) estates.push(...(await Promise.all(found.estates.slice(i, i + 6).map(async (e) => toPlace(e, region, await exact(e))))));
        estates.sort(byScore);
        estates.forEach((p, i) => (p.rank = i + 1));
        places.push(...estates);
        survey.regions.push({ id: region.id, name: region.name, why: region.why, estates: estates.length, source: found.source, osmBase: found.osmBase || null, snapshot: !!found.snapshot, fixture: !!found.fixture });
      }
    } else {
      // Several regions: one ranking across all of them (sources.surveyRegions). The areas
      // shown to the explorer each have their own sun value and were looked up in the
      // register; those with almost no large roof at their centre are set aside.
      let got = null;
      try {
        got = await sources.surveyRegions(regions);
      } catch (e) {
        for (const region of regions) survey.regions.push({ id: region.id, name: region.name, estates: 0, error: cleanText(e.message, 160) });
      }
      if (got) {
        const seen = (n) => (n === 0 ? "no large roof" : n === 1 ? "one large roof" : `${n} large roofs`);
        const estates = got.rows.map((x) => ({
          ...toPlace(x.e, x.region, x.y),
          ...(x.approx ? { yieldApprox: true } : {}),
          ...(x.roofs ? { roofsSeen: x.roofs.count, roofsSeenM2: x.roofs.areaM2 } : {}),
          ...(x.setAside ? { scannable: false, setAside: `the building register shows ${seen(x.roofs.count)} at its centre` } : {}),
        }));
        estates.forEach((p, i) => (p.rank = i + 1));
        places.push(...estates);
        for (const r of got.byRegion) survey.regions.push({ id: r.region.id, name: r.region.name, why: r.region.why, tested: !!r.region.tested, estates: r.estates.length, noRoofs: r.noRoofs || 0, source: got.source, osmBase: got.osmBase || null, snapshot: !!got.snapshot, fixture: !!got.fixture });
        survey.setAside = estates.filter((p) => p.setAside).length;
      }
    }
    db.places = places;
    camp().survey = survey;
    const top = places.filter((p) => p.kind === "estate").slice(0, 5);
    const readable = regionsLabel(survey.regions);
    const total = survey.regions.reduce((n, r) => n + (r.estates || 0), 0);
    const left = survey.regions.reduce((n, r) => n + (r.noRoofs || 0), 0);
    const recorded = survey.regions.some((r) => r.snapshot) ? " (Overpass did not answer: recorded answer of 3 Dec 2026)" : "";
    for (const g of sunniest.slice(0, 3).reverse()) event("look_place", "explorer", `${g.name}: about ${n0(g.kwhPerKwp)} kWh per kWp a year. Plenty of sun, but no open building register and no open roof-level photos here: I cannot read its roofs.`, g.id);
    event("survey", "explorer", `Sampled the sun at ${survey.gridAsked} points around the globe; ${survey.gridLand} are on land${survey.sunSnapshot ? " (PVGIS did not answer: recorded values of 3 Dec 2026)" : ""}. Roofs can be read in ${many ? `${readable}: the building register and the aerial photos are open there and sharp enough to see panels. The inspector was tested on Catalan photos only` : `${survey.regions.map((r) => r.name).join(", ")}: ${regions[0].why}`}.`);
    // Up to two of the areas it set aside, best-scored first: the explorer says why it will not go there.
    for (const p of places.filter((x) => x.setAside).sort(byScore).slice(0, 2).reverse()) event("look_place", "explorer", `${p.name} (${p.regionName}): about ${n0(p.areaHa)} ha and about ${p.yieldKwhPerKwp ? n0(p.yieldKwhPerKwp) : "?"} kWh per kWp a year, score ${p.score}. But ${p.setAside}: nothing to put panels on. Set aside.`, p.id);
    for (const p of [...top].reverse()) event("look_place", "explorer", `${p.name}${many ? ` (${p.regionName})` : ""}: about ${n0(p.areaHa)} ha, about ${p.yieldKwhPerKwp ? n0(p.yieldKwhPerKwp) : "?"} kWh per kWp a year${p.estateKind ? `, tagged ${p.estateKind.replace(/_/g, " ")}` : ""}${Number.isFinite(p.roofsSeen) ? `, ${p.roofsSeen} large roofs at its centre` : ""}. Score ${p.score}.`, p.id);
    if (!many) for (const r of survey.regions) event("rank_places", "explorer", r.estates ? `Found ${r.estates} large industrial areas in ${r.name} in OpenStreetMap${r.snapshot ? " (Overpass did not answer: recorded answer of 3 Dec 2026)" : ""} and ranked them by sun and size. Nobody typed this list. Top: ${top.slice(0, 3).map((p) => `${p.name} (score ${p.score})`).join(", ")}` : `Could not list the industrial areas of ${r.name}: ${r.error}`);
    else {
      const short = (t) => (t.length > 44 ? `${t.slice(0, 43)}…` : t);
      event("rank_places", "explorer", total ? `Found ${n0(total)} large industrial areas in ${readable} in OpenStreetMap${recorded}, ranked by sun and size.${left || survey.setAside ? ` Left out ${[left ? `${n0(left)} mines, quarries, power plants and refineries` : "", survey.setAside ? `${survey.setAside} of the best-scored where the building register shows almost no large roof` : ""].filter(Boolean).join(", and ")}.` : ""} Nobody typed this list. Top: ${top.slice(0, 3).map((p) => `${short(p.name)} (${p.regionName}, ${p.score})`).join(", ")}` : `Could not list the industrial areas of ${readable}: ${survey.regions.find((r) => r.error)?.error || "no answer"}`);
    }
  }
  if (camp().stage === "rank" && db.places.some((p) => p.scannable)) stage("scan", `${db.places.filter((p) => p.kind === "estate").length} industrial areas ranked`);
  save();
  const estates = db.places.filter((p) => p.kind === "estate");
  return ok({
    planet: camp().survey ? { gridPoints: camp().survey.gridAsked, onLand: camp().survey.gridLand, sunniest: camp().survey.sunniest, readableRegions: camp().survey.regions.length > 1 ? camp().survey.regions.map((r) => ({ name: r.name, industrialAreas: r.estates, inspectorTestedHere: !!r.tested })) : camp().survey.regions.map((r) => ({ name: r.name, why: r.why, industrialAreas: r.estates })) } : null,
    places: estates.slice(0, 25).map(({ id: placeId, name, regionName, rank, score, areaHa, estateKind, yieldKwhPerKwp, scannable, scanned, roofsSeen }) => ({ placeId, name, region: regionName, rank, score, areaHa, kind: estateKind, yieldKwhPerKwp, ...(Number.isFinite(roofsSeen) ? { largeRoofsAtCentre: roofsSeen } : {}), scannable, scanned })),
    more: Math.max(0, estates.length - 25),
  });
});

// Reads the cadastre buildings in one place's window and keeps the roofs that may get a card.
// Shared by scan_area (the explorer's choice) and scan_window (the evaluation's fixed window).
async function scanPlace(c, p, reason) {
  const bbox = bboxAround(p.lat, p.lon, p.scanM || 600);
  const own = `buildings-${p.id}.gml`;
  const { buildings, source, fetchedAt } = await sources.fetchBuildings(bbox, { fixtureName: FIXTURES && fs.existsSync(path.join(FIXTURES, own)) ? own : null });
  p.scanned = true;
  p.bbox = bbox;
  p.pass = await sources.fetchLatestPass(bbox).catch(() => null);
  c.placeId = p.id;
  const said = why("scan_area", p.id, reason);
  let added = 0;
  for (const b of buildings) {
    const rid = roofId(b.ref || JSON.stringify(b.centroid));
    if (roofOf(rid)) continue;
    const e = eligibility(b);
    const safeUse = /^[\w]{1,40}$/.test(b.use || "") ? b.use : "unrecognised";
    const roof = { id: rid, ref: /^[0-9A-Z]{14}$/.test(b.ref || "") ? b.ref : "", placeId: p.id, use: safeUse, dwellings: b.dwellings, year: /^\d{4}$/.test(b.year || "") ? b.year : null, condition: cleanText(b.condition, 30), areaM2: b.areaM2, grossFloorAreaM2: b.grossFloorAreaM2, centroid: b.centroid, bbox: b.bbox, polygons: e.eligible ? b.polygons : [{ exterior: b.polygons[0].exterior, interiors: [] }], source, fetchedAt, status: "candidate", visits: 0 };
    db.roofs.push(roof);
    added += 1;
    // The register's verdict, before any photo (guards.registerVerdict: the same function reads
    // every building of the inventory). Of an entry in several pieces the main one is kept.
    const v = e.eligible ? registerVerdict(roof) : { ok: false, code: e.code, reason: e.reason, kept: null };
    if (v.kept) Object.assign(roof, v.kept);
    if (!v.ok) skip(roof, v.code, v.reason);
  }
  const cands = db.roofs.filter((r) => r.placeId === p.id && r.status === "candidate").sort((a, b) => b.areaM2 - a.areaM2);
  event("scan_area", "explorer", `Scanned ${p.name}: ${count(added, "building")} in the cadastre, ${cands.length === 1 ? "1 roof may" : `${cands.length} roofs may`} get a card${said ? `. Why here: ${said}` : ""}`, p.id);
  if (cands.length && ["rank", "scan"].includes(c.stage)) stage("inspect", `${cands.length} candidate roofs in ${p.name}`);
  save();
  return { place: p.name, buildings: added, skippedByRules: db.roofs.filter((r) => r.placeId === p.id && r.status === "skipped").length, waitForALook: cands.length, candidates: cands.slice(0, 30).map(brief), ...(cands.length > 30 ? { candidatesListed: "the 30 largest" } : {}), latestSatellitePass: p.pass ? { when: p.pass.datetime, cloudCover: p.pass.cloudCover } : null };
}

server.registerTool("scan_area", { description: "City level: read the cadastre buildings in one ranked place and keep the roofs that may get a card (non-residential, at least 500 m2). Code decides who is eligible. Say why you chose this place.", inputSchema: { placeId: z.string(), why: z.string().describe("One sentence: why this place") } }, async ({ placeId, why: reason }) => {
  const c = camp();
  if (!c) return fail("No campaign.");
  const p = placeOf(placeId);
  if (!p) return fail("Unknown placeId. Call rank_places and use one of its ids.");
  if (p.setAside) return fail(`${p.name} was set aside: ${p.setAside}. Choose a scannable place.`);
  if (!p.scannable) return fail(`${p.name} cannot be scanned: there are no roof-level aerial photos for it yet. Choose a scannable place.`);
  if (p.scanned) return fail(`${p.name} was already scanned. Choose another place or inspect its roofs.`);
  if (db.places.filter((x) => x.scanned).length >= RULES.maxScansPerCampaign) return fail(`Scan cap reached (${RULES.maxScansPerCampaign} places per campaign).`);
  return ok(await scanPlace(c, p, reason));
});

// Evaluation only. Hand-labelled roofs need a window that never moves, and the areas the
// explorer finds move with OpenStreetMap. This tool is hidden from every model (it is not
// in ORBIT_VISIBLE), refuses unless ORBIT_EVAL=1 (only eval/orbit/run.js sets it), and
// nothing scanned through it can ever be exported (guards.exportable).
server.registerTool("scan_window", { description: "Evaluation only: read the cadastre buildings in a fixed window given by its centre, so roofs with a hand label can be looked at. Refuses outside an evaluation run.", inputSchema: { lat: z.number(), lon: z.number(), region: z.string(), why: z.string() } }, async ({ lat, lon, region: regionId, why: reason }) => {
  if (process.env.ORBIT_EVAL !== "1") return fail("scan_window is for the evaluation only. A campaign scans the places the explorer found (scan_area).");
  const c = camp();
  if (!c) return fail("No campaign.");
  const region = regionOf(regionId);
  if (!region) return fail("Unknown region.");
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return fail("lat and lon must be coordinates.");
  if (db.places.some((x) => x.evalWindow)) return fail("One evaluation window per campaign.");
  const y = await sources.fetchYield(lat, lon, { retries: 2 }).catch(() => null);
  if (!y) return fail("EU PVGIS gave no yield for this point.");
  const p = { id: "pl-eval-window", kind: "estate", evalWindow: true, name: `Evaluation window at ${Math.abs(lat).toFixed(3)} ${lat < 0 ? "S" : "N"}, ${Math.abs(lon).toFixed(3)} ${lon < 0 ? "W" : "E"}`, named: false, estateKind: "", region: region.id, regionName: region.name, country: region.country, lat, lon, areaHa: 0, osmId: null, aerial: true, scannable: true, scanM: SCAN_M, yieldKwhPerKwp: y.kwhPerKwp, yieldSource: y.source, yieldFetchedAt: y.fetchedAt, score: 0 };
  db.places.push(p);
  c.evalWindow = true;
  return ok(await scanPlace(c, p, reason));
});

server.registerTool("inspect_roof", { description: "Roof level: fetch the aerial photo of one candidate roof and have the vision inspector look at it (roof type, existing panels, obstructions, usable fraction, confidence). Roofs that already carry panels or that the inspector is unsure about are skipped by code.", inputSchema: { roofId: z.string(), why: z.string().describe("One sentence: why this roof") } }, async ({ roofId: rid, why: reason }) => {
  if (!camp()) return fail("No campaign.");
  const r = roofOf(rid);
  if (!r) return fail("Unknown roofId.");
  if (r.status === "skipped") return fail(`This roof was skipped: ${r.skip.reason}`);
  if (r.inspection) return ok({ roofId: r.id, inspected: true, verdict: enumsOf(r.inspection), status: r.status });
  if (db.roofs.filter((x) => x.inspection).length >= RULES.maxInspectionsPerCampaign) return fail(`Inspection cap reached (${RULES.maxInspectionsPerCampaign} per campaign).`);
  // Before anyone looks: is this outline one roof? A depot or a works is often one register entry
  // whose outline takes in its yards. The register's own parts say what rises above the ground
  // inside it. Read once; the same answer gives the roof's steps at the estimate. The tests'
  // invented buildings have no parts.
  if (r.roofed === undefined && !sources.usesFixtures() && r.bbox) {
    try {
      const pad = 0.00005; // about 5 m
      const ans = await sources.fetchBuildingParts({ minLat: r.bbox.minLat - pad, minLon: r.bbox.minLon - pad, maxLat: r.bbox.maxLat + pad, maxLon: r.bbox.maxLon + pad });
      const c = roofedShare(r, ans.xml);
      r.roofed = c ? { share: Math.round(c.share * 1000) / 1000, parts: c.parts, raised: c.raised, openM2: Math.round(c.openM2) } : null;
    } catch (e) {
      r.roofed = null;
      event("guard_block", "guard", `The building parts of ${r.id} could not be read (${String(e?.message || e).slice(0, 120)}): whether its outline takes in open ground is not known.`, r.id);
    }
    const one = oneRoof(r);
    if (!one.ok) {
      skip(r, one.code, one.reason);
      save();
      return fail(`This roof was skipped: ${one.reason}`);
    }
    save();
  }
  if (!r.tile) {
    const t = await sources.fetchTile(tileBbox(r.bbox), { width: 1024, height: 768, ref: r.ref, photos: photoServiceOf(placeOf(r.placeId)?.region) });
    r.tile = { file: t.file, width: t.width, height: t.height, bbox: t.bbox, layer: t.layer, service: t.service, source: t.source, fetchedAt: t.fetchedAt, captureDate: t.captureDate };
  }
  if (r.address === undefined) {
    const a = await sources.fetchAddress(r.ref).catch(() => ({ address: null }));
    const s = safeAddress(a.address);
    r.address = s.address;
    r.addressNote = s.reason;
    if (a.address && !s.address) event("guard_block", "guard", `The address field of ${r.id} was withheld: ${s.reason}.`, r.id);
  }
  why("inspect_roof", r.id, reason);
  save();
  return ok({ roofId: r.id, inspected: false, needsInspection: true, use: r.use, areaM2: r.areaM2, year: r.year });
});

// The second half of a plan: the trees of the roof's own plot. How many stand today, read off the
// infrared photo, and where a line of new ones may go, placed by rule (src/orbit/trees.js). No
// model is asked. Read once per roof, after its estimate; a roof never loses its card for it.
// Only where the infrared photo is published (Catalonia); the tests' invented buildings have no plots.
async function readTrees(r, p) {
  if (r.trees !== undefined || sources.usesFixtures()) return;
  if (photoServiceOf(p?.region) !== "icgc") {
    r.trees = null;
    r.treesNote = "No tree plan: the infrared photo that shows trees is published for Catalonia only.";
    return save();
  }
  try {
    const { trees } = await surveyTrees(r);
    const problems = treeProblems(trees);
    if (problems.length) throw new Error(problems[0]);
    r.trees = trees ? { ...trees, at: now() } : null;
    if (!trees) r.treesNote = "No tree plan: the register lists no plot under this building's reference.";
    else delete r.treesNote;
    if (trees) event("estimate_trees", "code", `${r.id}: ${treeSentence(trees).replace(/^Trees: /, "")}`, r.id);
  } catch (e) {
    r.trees = null;
    r.treesNote = "No tree plan: the infrared photo or the plots could not be read.";
    event("guard_block", "guard", `The trees of ${r.id} could not be read (${String(e?.message || e).slice(0, 120)}): its card says nothing about trees.`, r.id);
  }
  save();
}

server.registerTool("estimate", { description: "Compute the estimate for an inspected roof, in code: kWp = area x usable fraction x 0.2; kWh = kWp x PVGIS yield; homes = kWh / 3,500. The usable fraction is the inspector's, limited to what whole blocks of panels can cover on the outline. Returns the figures and the exact strings to use.", inputSchema: { roofId: z.string() } }, async ({ roofId: rid }) => {
  const r = roofOf(rid);
  if (!r) return fail("Unknown roofId.");
  if (r.status === "skipped") return fail(`This roof was skipped: ${r.skip.reason}`);
  const d = inspectionDecision(r.inspection || null);
  if (!r.inspection || !d.ok) return fail(r.inspection ? d.reason : "Inspect the roof first.");
  const p = placeOf(r.placeId);
  if (!p?.yieldKwhPerKwp) return fail("No PVGIS yield stored for this place.");
  // Count only what can be drawn: the inspector's share, limited to what whole blocks of panels
  // cover on the outline, 1 m clear of every edge. A roof where almost nothing fits gets no card.
  // Where the register says this roof changes height (the floor counts of its parts): no block
  // of panels may lie across such a line. Read once per roof. Fixtures hold no building parts.
  if (!Array.isArray(r.steps) && !sources.usesFixtures() && r.bbox) {
    try {
      const pad = 0.00005; // about 5 m
      const ans = await sources.fetchBuildingParts({ minLat: r.bbox.minLat - pad, minLon: r.bbox.minLon - pad, maxLat: r.bbox.maxLat + pad, maxLon: r.bbox.maxLon + pad });
      r.steps = heightSteps(r, ans.xml);
      delete r.stepsNote;
      if (r.steps.length) event("estimate", "code", `The register lists ${r.id} in parts with different numbers of floors: its roof changes height along ${r.steps.length} lines. Blocks of panels keep 1 m clear of them.`, r.id);
    } catch (e) {
      r.stepsNote = "The register's building parts could not be read: changes in this roof's height are not taken into account.";
      event("guard_block", "guard", `The building parts of ${r.id} could not be read (${String(e?.message || e).slice(0, 120)}): its estimate does not know where the roof changes height.`, r.id);
    }
  }
  // What stands on the roof, read by code from the photo the inspector looked at: skylights,
  // plant, panels already there, the valleys between its spans (src/orbit/keepout.js). Read once.
  if (!Array.isArray(r.keepOut) && r.tile) {
    const ko = keepOutOf(r);
    if (ko) {
      r.keepOut = ko.boxes;
      r.keepOutRead = { things: ko.seen, boxes: ko.boxes.length, leftOut: ko.leftOut, pixelM: ko.pixelM, source: r.tile.source || "", at: now() };
      delete r.keepOutNote;
      if (ko.seen) event("estimate", "code", `The photo of ${r.id} shows ${count(ko.seen, "thing")} standing on its roof (skylights, plant, valleys between spans or panels already there): blocks of panels keep 0.5 m clear of each.`, r.id);
    } else r.keepOutNote = "The roof's photo could not be read: the layout does not know what stands on the roof.";
  }
  const sees = Array.isArray(r.keepOut) && r.keepOut.length ? ", 0.5 m clear of everything the photo shows on the roof" : "";
  const clear = (r.steps?.length ? "1 m clear of every edge and of every step in the roof's height" : "1 m clear of every edge") + sees;
  const share = countedShare(r);
  if (share.counted < MIN_COUNTED_SHARE) {
    skip(r, "no_layout", `Whole blocks of panels, ${clear}, cover ${Math.round(share.counted * 100)}% of this outline (the inspector judged ${Math.round(share.judged * 100)}% usable): too little to draw or to count.`);
    save();
    return fail(r.skip.reason);
  }
  try {
    r.yield = { kwhPerKwp: p.yieldKwhPerKwp, source: p.yieldSource, fetchedAt: p.yieldFetchedAt, placeId: p.id };
    r.estimate = { ...computeEstimate({ areaM2: r.areaM2, usableFraction: share.counted, yieldKwhPerKwp: p.yieldKwhPerKwp }), layout: { judged: share.judged, counted: share.counted, blocks: share.blocks, steps: r.steps?.length || 0, ...(r.keepOutRead ? { things: r.keepOutRead.things } : {}) }, at: now() };
    if (share.counted < share.judged) event("guard_block", "guard", `Estimate for ${r.id} counts ${Math.round(share.counted * 100)}% of the roof, not the ${Math.round(share.judged * 100)}% the inspector judged usable: that is all whole blocks of panels cover, ${clear}.`, r.id);
  } catch (e) {
    event("guard_block", "guard", `No estimate for ${r.id}: ${e.message}`, r.id);
    return fail(e.message);
  }
  if (r.status === "inspected") r.status = "estimated";
  save();
  event("estimate", "code", `Estimate for ${r.id}: ${displayFacts(r.estimate).kwp}, ${displayFacts(r.estimate).energy}, about ${displayFacts(r.estimate).homes}`, r.id);
  await readTrees(r, p);
  return ok({ roofId: r.id, kwp: r.estimate.kwp, kwh_year: r.estimate.kwh_year, homes: r.estimate.homes, facts: displayFacts(r.estimate), assumptions: r.estimate.assumptions });
});

server.registerTool("propose_card", { description: "Make the postcard for an estimated roof: the writer drafts three honest lines from the stored figures, code re-checks every number and rule, and the card joins the batch for human approval.", inputSchema: { roofId: z.string(), why: z.string().describe("One sentence: why this roof deserves a card") } }, async ({ roofId: rid, why: reason }) => {
  const r = roofOf(rid);
  if (!r) return fail("Unknown roofId.");
  if (r.cardId) return ok({ roofId: r.id, cardId: r.cardId, status: db.cards.find((c) => c.id === r.cardId)?.status });
  if (liveCards().length >= RULES.maxCardsPerCampaign) return fail(`Card cap reached (${RULES.maxCardsPerCampaign} per campaign).`);
  let problems = cardProblems(r);
  if (!problems.length) problems = cardProblems(r, { html: renderCard(r, { tileHref: `/api/orbit/tile/${r.id}.jpg`, roofUrl: `${baseUrl()}/roof/${r.id}` }) });
  if (problems.length) {
    r.blocked = { problems: problems.slice(0, 6), at: now() };
    save();
    event("card_blocked", "guard", `Card for ${r.id} blocked: ${problems[0]}`, r.id);
    return fail("The card was blocked by the checks.", { problems: problems.slice(0, 6) });
  }
  const card = { id: id("cd"), roofId: r.id, status: "proposed", createdAt: now(), numbers: { kwp: r.estimate.kwp, kwh_year: r.estimate.kwh_year, gwh_year: r.estimate.gwh_year, homes: r.estimate.homes }, lines: r.text.lines };
  db.cards.push(card);
  r.trail = trailOf(db, r); // how the explorer got here, frozen now
  r.cardId = card.id;
  r.status = "proposed";
  delete r.blocked;
  why("propose_card", r.id, reason);
  save();
  event("propose_card", "explorer", `Card proposed for ${r.id}: ${displayFacts(r.estimate).kwp}, about ${displayFacts(r.estimate).homes}`, r.id);
  return ok({ roofId: r.id, cardId: card.id, status: "proposed", cardsLeft: Math.max(0, RULES.maxCardsPerCampaign - liveCards().length) });
});

server.registerTool("request_approval", { description: "Ask the team to approve the batch of proposed cards. Nothing can be printed or exported before a human approves.", inputSchema: { note: z.string().describe("What the team should know about this batch") } }, async ({ note }) => {
  if (!camp()) return fail("No campaign.");
  const cards = db.cards.filter((c) => c.status === "proposed");
  if (!cards.length) return fail("There are no proposed cards to approve.");
  const a = { id: id("apr"), action: "print_batch", cardIds: cards.map((c) => c.id), reason: cleanText(note, 300), status: "pending", createdAt: now() };
  for (const c of cards) (c.status = "awaiting_approval"), (c.approvalId = a.id);
  db.approvals.push(a);
  stage("awaiting_approval", `${cards.length === 1 ? "1 card waits" : `${cards.length} cards wait`} for a human`);
  save();
  event("request_approval", "explorer", `Approval needed for a batch of ${count(cards.length, "card")}${a.reason ? `: ${a.reason}` : ""}`, a.id);
  return ok({ approvalId: a.id, status: "pending", cards: cards.length });
});

server.registerTool("check_approval", { description: "Has the team approved a batch?", inputSchema: { approvalId: z.string() } }, async ({ approvalId }) => {
  syncDecisions();
  const a = db.approvals.find((x) => x.id === approvalId);
  return a ? ok({ approvalId, status: a.status, note: a.note || "" }) : fail("unknown approvalId");
});

// ---------- the box: a person asks the agent, or tells it where to look ----------
// What a person typed reaches this register through the console's own file (OFILES.asks). Code
// judges it again here (askVerdict): a refusal is written to the public log with its reason and
// never reaches a model. The rest waits for the runner, which gives it to the explorer as data.
// The file only grows; the register keeps how many of its lines it has taken (asksRead) and reads
// only the lines after them, so a question is taken once, ever, however many the register keeps.
function syncAsks() {
  const seen = new Set(db.asks.map((a) => a.id));
  let added = 0;
  const lines = readJSONL(OFILES.asks);
  const from = Number.isInteger(db.asksRead) && db.asksRead <= lines.length ? db.asksRead : 0;
  for (const q of lines.slice(from)) {
    if (!/^ask_[\w-]{4,40}$/.test(String(q?.id || "")) || seen.has(q.id)) continue;
    const v = askVerdict(q.text);
    const text = cleanText(q.text, ASK_MAX) || "(empty)";
    const visitor = q.from === "public";
    const a = { id: q.id, at: q.ts || now(), text, status: v.ok ? "waiting" : "refused", ...(visitor ? { from: "public" } : {}), ...(v.ok ? {} : { refused: { code: v.code, reason: v.reason } }) };
    db.asks.push(a);
    seen.add(a.id);
    added += 1;
    // A visitor's words are never put on the public log or the projector (anyone could write anything
    // there): the log says a visitor asked, and a refusal gives its reason only. The team's are quoted.
    const said = visitor ? (v.ok ? "A visitor asked the agent a question." : `A visitor's question was refused. ${refusalLine(v)}`) : v.ok ? `A person asked: "${text}"` : `A person asked: "${text}". ${refusalLine(v)}`;
    event(v.ok ? "ask" : "ask_refused", v.ok ? "person" : "guard", said, a.id);
  }
  db.asks = db.asks.slice(-100);
  const moved = db.asksRead !== lines.length;
  db.asksRead = lines.length;
  if (added || moved) save();
  return added;
}
const fold = (s) => String(s ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const placeBrief = (p, km = null) => ({ placeId: p.id, name: p.name, ...(km === null ? {} : { km: Math.round(km * 10) / 10 }), region: p.regionName, rank: p.rank ?? null, score: p.score, areaHa: Math.round(p.areaHa || 0), kind: p.estateKind || "", scannable: !!p.scannable && !p.setAside, scanned: !!p.scanned, ...(p.setAside ? { setAside: p.setAside } : {}) });

server.registerTool("find_place", { description: "A person named a town, a district or an industrial area. Look it up in OpenStreetMap (Nominatim) and list the ranked industrial areas the campaign can read near it, nearest first (and any whose name matches). Reads only: nothing is scanned. If the name is outside the regions whose roofs can be read, it says so and why.", inputSchema: { query: z.string().describe("The name as the person wrote it") } }, async ({ query }) => {
  if (!camp()) return fail("No campaign.");
  const estates = db.places.filter((p) => p.kind === "estate" && !p.evalWindow);
  if (!estates.length) return fail("The industrial areas are not ranked yet: the campaign ranks them first (rank_places).");
  const q = cleanText(query, 80);
  if (q.length < 2) return fail("Give the name of a town, a district or an industrial area.");
  const byName = q.length >= 3 ? estates.filter((p) => fold(p.name).includes(fold(q))).slice(0, 4).map((p) => placeBrief(p)) : [];
  let geo = null, geoError = "";
  try {
    geo = await sources.fetchGeocode(q);
  } catch (e) {
    geoError = cleanText(e.message, 160);
  }
  const { inside, outside } = readableAnswer(geo?.results || []);
  const nearby = inside ? placesNear(estates, inside, { km: NEAR_KM }).map(({ p, km }) => placeBrief(p, km)) : [];
  const found = inside ? { name: cleanText(inside.name, 60), kind: inside.kind, region: activeRegions().find((r) => r.iso === inside.iso)?.name || "", lat: Math.round(inside.lat * 1e5) / 1e5, lon: Math.round(inside.lon * 1e5) / 1e5 } : null;
  const say = found
    ? `Looked up "${q}" in OpenStreetMap: ${found.name}, ${found.region}. ${nearby.length ? `${count(nearby.length, "ranked industrial area")} within ${NEAR_KM} km, the nearest ${nearby[0].name} (${nearby[0].km} km).` : `No ranked industrial area within ${NEAR_KM} km.`}`
    : outside ? `Looked up "${q}" in OpenStreetMap: ${cleanText(outside.reason, 220)}` : byName.length ? `Looked up "${q}": not found in OpenStreetMap, but ${count(byName.length, "ranked area")} ${byName.length === 1 ? "has" : "have"} it in ${byName.length === 1 ? "its" : "their"} name.` : `Looked up "${q}" in OpenStreetMap: nothing found${geoError ? ` (${geoError})` : ""}.`;
  event("find_place", "explorer", say, nearby[0]?.placeId || byName[0]?.placeId || "");
  return ok({ query: q, found, outside: outside ? { name: cleanText(outside.name, 60), country: cleanText(outside.country, 40), reason: cleanText(outside.reason, 260) } : null, nearby, nearbyScanned: nearby.filter((n) => n.scanned).length, nearbyNotScanned: nearby.filter((n) => !n.scanned).length, byName, withinKm: NEAR_KM, source: sources.SOURCES.geocoder, ...(geoError ? { lookupError: geoError } : {}) });
});

// What comes after a person's place was read, said in code.
function afterAsk(c) {
  const looksLeft = RULES.maxInspectionsPerCampaign - db.roofs.filter((r) => r.inspection).length;
  if (["scan", "inspect"].includes(c.stage) && looksLeft > 0) return { looksNow: true, next: "Its roofs join this campaign: the agent looks at the largest of them from above next." };
  const why = c.stage === "awaiting_approval" ? "waits for a person to approve its batch" : ["export", "track"].includes(c.stage) ? "has made its cards" : c.stage === "closed" ? "is closed" : looksLeft <= 0 ? `has used its ${RULES.maxInspectionsPerCampaign} looks` : "is making its cards";
  return { looksNow: false, next: `This campaign ${why} and looks at no more photos: the next campaign starts with this place.` };
}

server.registerTool("go_look", { description: "A person asked the agent to look at a place. Read the buildings of ONE ranked industrial area in the register now (code decides who is eligible) and make it the campaign's place. Only an area from rank_places or find_place, scannable, within the campaign's cap on places. Say what the person asked.", inputSchema: { placeId: z.string(), why: z.string().describe("One sentence: what the person asked, and why this area") } }, async ({ placeId, why: reason }) => {
  const c = camp();
  if (!c) return fail("No campaign.");
  const p = placeOf(placeId);
  if (!p || p.kind !== "estate" || p.evalWindow) return fail("Unknown placeId. Use one from find_place or rank_places.");
  if (p.setAside) return fail(`${p.name} was set aside: ${p.setAside}.`);
  if (!p.scannable) return fail(`${p.name} cannot be scanned: there are no roof-level aerial photos for it.`);
  const after = afterAsk(c);
  if (p.scanned) {
    c.placeId = p.id;
    (c.asked ||= []).includes(p.id) || c.asked.push(p.id);
    why("go_look", p.id, `A person asked to look here; already scanned. ${reason}`);
    save();
    const here = db.roofs.filter((r) => r.placeId === p.id);
    event("go_look", "explorer", `Back to ${p.name}, as a person asked: it was already scanned (${count(here.length, "building")}, ${count(here.filter((r) => r.inspection).length, "roof")} looked at).`, p.id);
    return ok({ place: p.name, alreadyScanned: true, buildings: here.length, looked: here.filter((r) => r.inspection).length, candidates: here.filter((r) => r.status === "candidate").length, next: after.next });
  }
  if (db.places.filter((x) => x.scanned).length >= RULES.maxScansPerCampaign) {
    db.askedNext = { placeId: p.id, name: p.name, at: now() };
    save();
    event("go_look", "guard", `Not now: this campaign has scanned its ${RULES.maxScansPerCampaign} places (a cap in code). ${p.name} is kept for the next campaign.`, p.id);
    return fail(`This campaign has scanned its ${RULES.maxScansPerCampaign} places (a cap in code). ${p.name} is kept: the next campaign starts there.`);
  }
  const res = await scanPlace(c, p, `A person asked: ${cleanText(reason, 200)}`);
  p.asked = { at: now() };
  (c.asked ||= []).push(p.id);
  if (!after.looksNow) db.askedNext = { placeId: p.id, name: p.name, at: now() };
  else if (db.askedNext?.placeId === p.id) db.askedNext = null;
  save();
  return ok({ ...res, next: after.next });
});

server.registerTool("look_up", { description: "The campaign's own facts about one place or one roof: by its id, its cadastre reference or part of its name. For a place: buildings read, looked at, passed, refused with their reasons, cards. For a roof: status, the reason it was refused, the inspector's verdict, the estimate's own strings, the card's status. Reads only.", inputSchema: { query: z.string() } }, async ({ query }) => {
  if (!camp()) return fail("No campaign.");
  const q = cleanText(query, 80);
  const f = fold(q);
  if (f.length < 2) return fail("Give an id, a cadastre reference or part of a name.");
  const places = db.places.filter((p) => p.kind === "estate" && (p.id === q || fold(p.name).includes(f))).slice(0, 3).map((p) => {
    const here = db.roofs.filter((r) => r.placeId === p.id);
    const reasons = {};
    for (const r of here.filter((x) => x.status === "skipped")) reasons[r.skip.reason] = (reasons[r.skip.reason] || 0) + 1;
    return { ...placeBrief(p), buildings: here.length, waitForALook: here.filter((r) => r.status === "candidate").length, lookedAt: here.filter((r) => r.inspection).length, passed: here.filter((r) => ["inspected", "estimated", "carded"].includes(r.status) || r.cardId).length, refused: Object.entries(reasons).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([reason, n]) => ({ reason, buildings: n })), cards: db.cards.filter((k) => here.some((r) => r.id === k.roofId)).map((k) => ({ cardId: k.id, roofId: k.roofId, status: k.status })) };
  });
  const roofs = db.roofs.filter((r) => r.id === q || (r.ref && r.ref === q.toUpperCase())).slice(0, 3).map((r) => {
    const card = db.cards.find((k) => k.roofId === r.id);
    return { roofId: r.id, ref: r.ref, place: placeOf(r.placeId)?.name || "", use: r.use, areaM2: r.areaM2, year: r.year, status: r.status, ...(r.skip ? { refused: r.skip.reason } : {}), ...(r.inspection ? { verdict: enumsOf(r.inspection) } : {}), ...(r.estimate ? { estimate: displayFacts(r.estimate) } : {}), card: card ? { cardId: card.id, status: card.status } : null };
  });
  if (!places.length && !roofs.length) return ok({ query: q, found: false, note: "No place or roof of this campaign matches. Roof ids look like rf_1a2b3c4d; cadastre references have 14 letters and digits." });
  return ok({ query: q, places, roofs });
});

// ---------- internal: the runner takes the waiting questions and stores the answers ----------
server.registerTool("take_asks", { description: "Internal: read what a person typed in the box; code refuses what it must, the rest waits for an answer.", inputSchema: {} }, async () => {
  syncAsks();
  return ok({ waiting: db.asks.filter((a) => a.status === "waiting").map(({ id: askId, text, at }) => ({ askId, text, at })) });
});
server.registerTool("save_answer", { description: "Internal: store the agent's answer to a person, after code checked it.", inputSchema: { askId: z.string(), status: z.enum(["answered", "held", "failed", "stopped"]), answer: z.string(), trail: z.array(z.string()).default([]), held: z.string().default(""), draft: z.string().default(""), usd: z.number().default(0) } }, async ({ askId, status, answer, trail, held, draft, usd }) => {
  const a = db.asks.find((x) => x.id === askId);
  if (!a) return fail("Unknown askId.");
  if (a.status !== "waiting") return fail(`This question is already ${a.status}.`);
  a.status = status;
  a.answer = cleanText(answer, 700);
  a.trail = trail.slice(0, 6).map((t) => cleanText(t, 320)).filter(Boolean);
  if (held) a.held = cleanText(held, 220);
  // What code held back stays in the register for the team to check, and is never served (publicAsk).
  if (draft) a.draft = cleanText(draft, 900);
  a.usd = Math.round(usd * 1e5) / 1e5;
  a.answeredAt = now();
  save();
  if (status === "answered") event("answer", "explorer", a.answer, a.id);
  else if (status === "held") event("answer_held", "guard", `Code held back the agent's answer to "${a.text.slice(0, 80)}": ${a.held}`, a.id);
  else event("answer_none", "runner", `No answer to "${a.text.slice(0, 80)}": ${a.answer}`, a.id);
  return ok({ askId, status });
});

// ---------- internal (runner only; never shown to a model) ----------
server.registerTool("create_campaign", { description: "Internal: start a campaign.", inputSchema: {} }, async () => {
  // What a person asked in the box stays (its answers, and the place it asked for when the last
  // campaign could no longer look: the new campaign starts there).
  db = { ...empty(), costs: db.costs.mock && !CONFIG.mockLLM ? empty().costs : db.costs, appliedDecisions: db.appliedDecisions, asks: db.asks || [], asksRead: db.asksRead, askedNext: db.askedNext || null };
  db.campaign = { id: id("orb"), createdAt: now(), mock: CONFIG.mockLLM, fixtures: sources.usesFixtures(), recorded: sources.replays(), stage: "rank", mission: "Find the roofs where solar would do the most good and make each owner an honest postcard.", placeId: null, timeline: [{ at: now(), stage: "rank", note: "campaign created" }], log: [] };
  save();
  event("campaign", "runner", "Campaign started: the explorer looks at the planet. Nobody typed a mission.", db.campaign.id);
  return ok({ campaignId: db.campaign.id });
});

server.registerTool("save_inspection", { description: "Internal: store the vision inspector's verdict; code decides whether the roof goes on.", inputSchema: { roofId: z.string(), verdict: z.record(z.string(), z.any()).nullable(), model: z.string().default(""), baseline: z.boolean().default(false) } }, async ({ roofId: rid, verdict, model, baseline }) => {
  const r = roofOf(rid);
  if (!r) return fail("Unknown roofId.");
  if (r.status === "skipped") return fail(`This roof was skipped: ${r.skip.reason}`);
  if (!r.tile) return fail("No aerial photo was fetched for this roof.");
  const v = normalizeVerdict(verdict);
  // In a rehearsal the stand-in inspector answers with confidence 0 for a photo no person has
  // looked at. That is not a verdict: nothing is stored, the roof gets no card, and the reason
  // says so in plain words.
  const blind = CONFIG.mockLLM && !baseline && !!v && v.confidence === 0;
  const d = blind ? { ok: false, code: "not_looked", reason: "Rehearsal without a model: nobody has looked at this roof's photo, so it gets no card." } : inspectionDecision(v);
  if (v && !blind) r.inspection = { ...v, model, at: now(), ...(baseline ? { baseline: true } : {}) };
  if (!d.ok) skip(r, d.code, d.reason);
  else {
    r.status = "inspected";
    event("inspect_roof", "inspector", `Looked at ${r.id}: ${v.roof_type} roof, panels: ${v.existing_panels}, ${Math.round(v.usable_fraction * 100)}% usable, confidence ${v.confidence}. ${v.reason}`, r.id);
  }
  save();
  return ok({ roofId: r.id, ok: d.ok, status: r.status, ...(d.ok ? {} : { skipped: d.reason }), verdict: v });
});

server.registerTool("save_card_text", { description: "Internal: store the writer's three lines and roof-page text after the text checks.", inputSchema: { roofId: z.string(), lines: z.array(z.string()), pageText: z.string().default(""), model: z.string().default("") } }, async ({ roofId: rid, lines, pageText, model }) => {
  const r = roofOf(rid);
  if (!r?.estimate) return fail("No estimate for this roof.");
  const clean = { lines: lines.map((l) => String(l).replace(/\s+/g, " ").trim()), pageText: String(pageText).replace(/\s+/g, " ").trim() };
  const problems = textProblems(clean, r.estimate);
  if (problems.length) {
    event("guard_block", "guard", `Card text for ${r.id} rejected: ${problems[0]}`, r.id);
    return fail("The text was rejected by the checks.", { problems: problems.slice(0, 6) });
  }
  r.text = { ...clean, model, at: now() };
  save();
  event("card_text", "writer", `Three lines written for ${r.id}: "${clean.lines[0]}"`, r.id);
  return ok({ saved: true });
});

server.registerTool("set_stage", { description: "Internal: move the campaign to a stage.", inputSchema: { stage: z.enum(STAGES), note: z.string().default("") } }, async ({ stage: s, note }) => {
  if (!camp()) return fail("No campaign.");
  stage(s, note);
  save();
  return ok({ stage: camp().stage });
});

server.registerTool("build_export", { description: "Internal: write the print-ready sheet and the address list for approved cards. Refuses when no batch was approved by a human.", inputSchema: {} }, async () => {
  syncDecisions();
  const { cards, held } = exportable(db);
  if (!cards.length) return fail("Nothing can be exported: no card is in a batch approved by a human.", { held });
  const out = renderExport(cards, { baseUrl: baseUrl() });
  fs.mkdirSync(OFILES.exports, { recursive: true });
  const stamp = now().replace(/[:.]/g, "-").slice(0, 19);
  const sheet = path.join(OFILES.exports, `sheet-${stamp}.html`);
  const list = path.join(OFILES.exports, `addresses-${stamp}.csv`);
  fs.writeFileSync(sheet, out.sheetHtml);
  fs.writeFileSync(list, out.csv);
  for (const { card } of cards) (card.status = "exported"), (card.exportedAt = now());
  if (camp()) (camp().lastExport = { sheet, list, at: now(), cards: cards.length, held }), stage("track", `${count(cards.length, "card")} exported for print and post`);
  save();
  event("export", "runner", `Print sheet and address list written for ${count(cards.length, "approved card")}${held.length ? `; ${held.length} held back` : ""}. A human posts them: the app sends nothing.`);
  return ok({ exported: cards.length, held, sheet, list });
});

server.registerTool("log_event", { description: "Internal: public log line.", inputSchema: { kind: z.string(), actor: z.string(), summary: z.string(), ref: z.string().default("") } }, async ({ kind, actor, summary, ref }) => ok(event(kind, actor, summary, ref)));

server.registerTool("record_cost", { description: "Internal: API spend, per agent and per roof.", inputSchema: { model: z.string(), usd: z.number(), searches: z.number().default(0), agent: z.string().default(""), roofId: z.string().default("") } }, async ({ model, usd, searches, agent, roofId: rid }) => {
  // Mock runs are tallied for the screens but never mixed into real spend.
  const mock = CONFIG.mockLLM;
  if (mock && db.costs.usd > 0 && !db.costs.mock) return ok({ totalUsd: db.costs.usd, note: "mock spend is not added on top of real spend" });
  if (!mock && db.costs.mock) db.costs = empty().costs;
  const c = db.costs;
  c.mock = mock;
  const day = todayKey();
  c.usd += usd;
  c.calls += 1;
  c.searches += searches;
  c.byDay[day] = (c.byDay[day] || 0) + usd;
  c.byModel[model] = (c.byModel[model] || 0) + usd;
  if (agent) c.byAgent[agent] = (c.byAgent[agent] || 0) + usd;
  if (rid) c.byRoof[rid] = (c.byRoof[rid] || 0) + usd;
  save();
  return ok({ totalUsd: c.usd });
});

server.registerTool("sync_decisions", { description: "Internal: apply the team's decisions and count visits and feedback.", inputSchema: {} }, async () => ok({ changed: syncDecisions() }));

await server.connect(new StdioServerTransport());
event("system", "register", "Orbit register (MCP) started");
