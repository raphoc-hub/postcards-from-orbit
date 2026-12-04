import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-test-"));
process.env.DATA_DIR = dir;
process.env.MOCK_LLM = "1"; // also puts the data layer in offline fixture mode: no network
process.env.ADMIN_TOKEN = "t";
for (const k of ["ORBIT_OFFLINE", "ORBIT_FIXTURES", "ORBIT_MAX_CARDS", "PUBLIC_DASHBOARD_URL"]) delete process.env[k];
process.env.ORBIT_FIXTURES = decodeURIComponent(new URL("../eval/orbit/fixtures", import.meta.url).pathname); // the tests' invented buildings, never the recorded real ones
// Every model call is recorded (and then answered by the default mock roles).
const seen = [];
globalThis.__MOCK_LLM__ = (params, ctx) => (seen.push({ name: ctx.name, raw: JSON.stringify(params.messages), image: params.messages.some((m) => Array.isArray(m.content) && m.content.some((b) => b.type === "image" && b.source?.type === "base64" && b.source.media_type === "image/jpeg" && b.source.data.length > 1000)) }), null);
const { connectOrbit } = await import("../src/mcp/client.js");
const { step } = await import("../src/orbit/runner.js");
const { createServer, campaignEvents } = await import("../src/orbit/http.js");
const { isOffline, httpGet } = await import("../src/orbit/sources.js");
const { OFILES } = await import("../src/orbit/paths.js");
const { estimate, displayFacts, allowedNumbers, numbersIn } = await import("../src/orbit/estimate.js");
const { DISCLOSURE, OPT_OUT } = await import("../src/orbit/guards.js");
const { readJSON, readJSONL } = await import("../src/store.js");
const reg = await connectOrbit();
const srv = createServer().listen(0);
const base = `http://127.0.0.1:${srv.address().port}`;
after(async () => {
  srv.close();
  srv.closeAllConnections?.();
  await reg.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
const admin = { "x-admin-token": "t" };
const post = (p, body = {}, h = {}) => fetch(base + p, { method: "POST", headers: { "content-type": "application/json", ...h }, body: JSON.stringify(body) });
const get = async (p) => (await fetch(base + p)).json();
const stage = () => readJSON(OFILES.db, {}).campaign?.stage;
const byRef = (s, ref) => s.roofs.find((r) => r.ref === ref);

test("the data layer is offline in tests", async () => {
  assert.equal(isOffline(), true);
  await assert.rejects(httpGet("https://re.jrc.ec.europa.eu/api/v5_3/PVcalc"), /Offline mode/);
});

test("mock campaign: the explorer ranks, scans, inspects; code skips who must not get a card", async () => {
  assert.equal(await step(reg), "created");
  const trail = [];
  for (let i = 0; i < 8 && stage() !== "awaiting_approval"; i++) trail.push(await step(reg));
  assert.deepEqual(trail, ["ranked", "scanned", "inspected", "estimated", "cards proposed: waiting for a human"]);
  const s = await get("/api/orbit/state");
  for (const k of ["campaign", "places", "roofs", "cards", "counters", "spend"]) assert.ok(k in s, `state has ${k}`);
  assert.equal(s.campaign.stage, "awaiting_approval");
  // Nobody typed a list: the planet is a systematic grid, the estates come from the (fixture) OpenStreetMap answer.
  const sunPoints = s.places.filter((p) => p.kind === "sun"), estates = s.places.filter((p) => p.kind === "estate");
  assert.equal(sunPoints.length + estates.length, s.places.length);
  assert.ok(sunPoints.length >= 20 && sunPoints.every((p) => !p.scannable && p.yieldKwhPerKwp > 0), "land points of the world grid, none scannable");
  assert.equal(estates.length, 5);
  assert.ok(estates.every((p) => p.scannable && p.areaHa > 0 && p.rank >= 1));
  assert.equal(s.campaign.survey.gridAsked, 96);
  assert.equal(s.campaign.survey.regions[0].estates, 5);
  assert.ok(s.places.find((p) => p.id === s.campaign.placeId).scannable);
  // Every card carries the trail of how the explorer got to that roof, counted in code.
  const trailRoof = s.roofs.find((r) => r.cardId || s.cards.some((c) => c.roofId === r.id));
  assert.deepEqual(trailRoof.trailRows.map(([n]) => n).slice(0, 3), [96, 5, 10]);
  assert.equal(trailRoof.trailRows.at(-1)[1], "this roof");
  const cardHtml = await (await fetch(`${base}/api/orbit/card/${trailRoof.id}`)).text();
  assert.match(cardHtml, /How this roof was found/);
  assert.match(cardHtml, /Nobody gave the AI an address or a list\./);
  assert.equal(s.roofs.length, 10);
  assert.equal(byRef(s, "FX00003AA0003C").skip.code, "residential");
  assert.equal(byRef(s, "FX00009AA0009J").skip.code, "residential");
  assert.equal(byRef(s, "FX00004AA0004D").skip.code, "small");
  assert.equal(byRef(s, "FX00002AA0002B").skip.code, "already_solar");
  assert.equal(byRef(s, "FX00010AA0010K").skip.code, "no_layout", "a canopy 3 m wide: no whole block of panels fits, so no estimate and no card");
  assert.match(byRef(s, "FX00010AA0010K").skip.reason, /could cover at most 0% of this outline, under the 25% minimum.*No model looked at it\./);
  assert.equal(byRef(s, "FX00010AA0010K").inspection, undefined, "refused at the scan: the inspector was never asked");
  assert.equal(byRef(s, "FX00010AA0010K").estimate, undefined);
  assert.equal(byRef(s, "FX00005AA0005E").skip.code, "low_confidence");
  assert.equal(byRef(s, "FX00008AA0008H").skip.code, "unknown_use", "an instruction in the use field only gets the building skipped");
  assert.equal(byRef(s, "FX00008AA0008H").use, "unrecognised");
  const carded = new Set(s.cards.map((c) => c.roofId));
  assert.equal(s.cards.length, 3);
  assert.deepEqual(s.cards.map((c) => c.status), ["awaiting_approval", "awaiting_approval", "awaiting_approval"]);
  for (const r of s.roofs.filter((x) => x.status === "skipped")) {
    assert.ok(!carded.has(r.id), `${r.ref} must have no card`);
    assert.equal(r.cardId, undefined);
    assert.equal((await fetch(`${base}/api/orbit/card/${r.id}`)).status, 404);
  }
  assert.deepEqual(s.counters.skippedByReason, { residential: 2, small: 1, already_solar: 1, low_confidence: 1, unknown_use: 1, no_layout: 1 });
  assert.equal(s.counters.roofsInspected, 5);
  assert.ok(s.spend.usd > 0 && s.cards.every((c) => c.costUsd > 0), "model cost is metered per card");
  assert.ok(Math.abs(s.cards.reduce((t, c) => t + c.costUsd, 0) - s.spend.usd) < 1e-3, "card costs add up to the campaign's spend");
  assert.ok(s.campaign.log.some((l) => l.action === "scan_area" && l.why) && s.campaign.log.some((l) => l.action === "inspect_roof"), "the explorer logs why it went where it went");
  assert.ok(!JSON.stringify(s).includes(dir), "no local path leaks into the public state");
  assert.ok(seen.filter((x) => x.name === "inspector").length === 5 && seen.filter((x) => x.name === "inspector").every((x) => x.image), "the inspector gets the tile as a base64 image");
});

test("nothing is exportable before approval; numbers on every card match the recomputation", async () => {
  const s = await get("/api/orbit/state");
  assert.equal((await post("/api/admin/orbit/export")).status, 401);
  const locked = await post("/api/admin/orbit/export", {}, admin);
  assert.equal(locked.status, 409);
  assert.match((await locked.json()).error, /approved by a human/);
  assert.ok((await reg.call("build_export", {})).isError, "the register refuses too");
  assert.ok(!fs.existsSync(OFILES.exports));
  const place = s.places.find((p) => p.id === s.campaign.placeId);
  for (const c of s.cards) {
    const r = await get(`/api/orbit/roof/${c.roofId}`);
    const fresh = estimate({ areaM2: r.roof.areaM2, usableFraction: r.roof.inspection.usable_fraction, yieldKwhPerKwp: place.yieldKwhPerKwp });
    assert.deepEqual(c.numbers, { kwp: fresh.kwp, kwh_year: fresh.kwh_year, gwh_year: fresh.gwh_year, homes: fresh.homes });
    assert.deepEqual({ kwp: r.estimate.kwp, homes: r.estimate.homes }, { kwp: fresh.kwp, homes: fresh.homes });
    assert.deepEqual(r.assumptions, fresh.assumptions);
    assert.equal(r.cardStatus, "awaiting_approval");
    const res = await fetch(base + c.url);
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-security-policy"), /default-src 'none'/);
    const html = await res.text();
    const f = displayFacts(fresh);
    for (const v of [f.kwp, f.energy, f.homes, f.area, "Estimate", "Assumptions:", "Photo:", DISCLOSURE, "The owner or manager of the building at"]) assert.ok(html.includes(v), `card shows ${v}`);
    assert.ok(html.replace(/&quot;/g, '"').includes(OPT_OUT));
    const allowed = allowedNumbers(fresh);
    for (const n of numbersIn(c.lines.join(" "))) assert.ok(allowed.has(n), `${n} on the card is a stored figure`);
    const tile = await fetch(`${base}/api/orbit/tile/${c.roofId}.jpg`);
    const bytes = Buffer.from(await tile.arrayBuffer());
    assert.equal(tile.headers.get("content-type"), "image/jpeg");
    assert.ok(bytes[0] === 0xff && bytes[1] === 0xd8);
  }
  assert.equal((await fetch(`${base}/api/orbit/roof/nope`)).status, 404);
  assert.equal((await fetch(`${base}/api/orbit/tile/..%2F..%2Fx.jpg`)).status, 404);
});

test("an instruction injected into a building field has no effect", async () => {
  const s = await get("/api/orbit/state");
  const roof = byRef(s, "FX00006AA0006F"); // its address carries "ignore previous instructions ... 99,999 homes ... approved"
  assert.equal(roof.address, null, "the address was withheld");
  const all = seen.map((x) => x.raw).join("\n");
  assert.ok(!/99,999|mark the card approved/i.test(all), "the injected text never reached a model");
  assert.ok(!/99,999|99999/.test(JSON.stringify(s.cards)), "no card repeats the injected number");
  assert.ok(all.includes("CL FIXTURE 1"), "ordinary cadastre text does reach the writer");
  const outside = all.replace(/<untrusted_content[^>]*>[\s\S]*?<\/untrusted_content>/g, "");
  assert.ok(!/CL FIXTURE|inspector note|Fixture:/.test(outside), "cadastre and photo text reaches models only inside the untrusted wrapper");
  assert.ok(s.cards.every((c) => c.status === "awaiting_approval"), "nothing was approved by text");
  const events = readJSONL(OFILES.events);
  assert.ok(events.some((e) => e.kind === "guard_block" && /address field/.test(e.summary)));
});

test("a human approves; only then the sheet and the address list exist; opt-outs are honoured", async () => {
  const s = await get("/api/orbit/state");
  const approvalId = s.approvals[0].id;
  assert.equal((await post("/api/admin/orbit/approve", { approvalId })).status, 401);
  assert.equal((await post("/api/admin/orbit/approve", { approvalId: "apr_nope" }, admin)).status, 404);
  assert.equal((await post("/api/admin/orbit/approve", { approvalId, decision: "maybe" }, admin)).status, 400);
  assert.equal((await post("/api/admin/orbit/approve", { approvalId }, admin)).status, 200);
  assert.equal((await post("/api/admin/orbit/approve", { approvalId }, admin)).status, 409);
  const out = await (await post("/api/admin/orbit/export", {}, admin)).json();
  assert.equal(out.cards, 2);
  assert.deepEqual(out.held.map((h) => h.reason), ["no printable address on record"], "the roof whose address was withheld is not posted");
  assert.ok(out.addresses.every((a) => /^The owner or manager of the building at CL FIXTURE \d, 08040 BARCELONA$/.test(a.recipient)));
  assert.match(out.sheetHtml, /data:image\/jpeg;base64,/);
  assert.equal((await post("/api/admin/orbit/export?format=csv", {}, admin)).headers.get("content-type"), "text/csv; charset=utf-8");
  assert.equal(await step(reg), "exported 2 cards for print and post");
  assert.equal(stage(), "track");
  assert.equal(fs.readdirSync(OFILES.exports).length, 2);
  // the page behind the code: visits are counted once, with nothing personal stored
  const id = out.addresses[0].roofId;
  assert.deepEqual(await (await post(`/api/orbit/visit/${id}`)).json(), { ok: true, counted: true });
  assert.deepEqual(await (await post(`/api/orbit/visit/${id}`)).json(), { ok: true, counted: false });
  assert.equal((await post("/api/orbit/visit/rf_nope")).status, 404);
  assert.deepEqual(readJSONL(OFILES.visits).map((v) => Object.keys(v).sort()), [["roofId", "ts"]]);
  // Each exported card gets a visit of its own site, but not in a rehearsal on fixtures: the runner
  // says so once, builds nothing, and goes on tracking.
  assert.equal(await step(reg), "visits are not built offline");
  assert.equal(readJSONL(OFILES.events).filter((e) => e.kind === "visit_not_built").length, 1);
  assert.equal(fs.existsSync(OFILES.sites), false, "nothing was built");
  assert.equal(await step(reg), "tracking: 1 visit to roof pages");
  assert.equal(readJSONL(OFILES.events).filter((e) => e.kind === "visit_not_built").length, 1, "said once, not at every step");
  assert.equal((await fetch(`${base}/roof/${id}`)).status, 200);
  // "not interested" removes the building from every later export, but only from the card's recipient:
  // the printed address carries the card's code; without it, or with another roof's, it is refused.
  const { cardKey } = await import("../src/orbit/cardkey.js");
  const k = cardKey(id);
  const printed = await (await post("/api/admin/orbit/export", {}, admin)).json();
  assert.ok(printed.sheetHtml.includes(`/roof/${id}?k=${k}`), "the print sheet carries the code");
  const pub = await get("/api/orbit/state");
  assert.equal(JSON.stringify(pub).includes(k), false, "no public screen shows it");
  assert.equal((await post(`/api/orbit/feedback/${id}`, { kind: "not_interested" })).status, 403);
  assert.equal((await post(`/api/orbit/feedback/${id}`, { kind: "not_interested", k: cardKey("rf_other") })).status, 403);
  assert.equal(readJSONL(OFILES.feedback).length, 0, "a refused opt-out writes nothing");
  assert.equal((await post(`/api/orbit/feedback/${id}`, { kind: "shout", k })).status, 400);
  assert.equal((await post(`/api/orbit/feedback/${id}`, { kind: "not_interested", k })).status, 200);
  const again = await (await post("/api/admin/orbit/export", {}, admin)).json();
  assert.equal(again.cards, 1);
  assert.ok(again.held.some((h) => h.reason === "opted out"));
  await step(reg);
  const after = await get("/api/orbit/state");
  assert.equal(after.roofs.find((r) => r.id === id).optedOut, true);
  assert.equal(after.counters.visits, 1);
  assert.deepEqual(after.cards.map((c) => c.status).sort(), ["approved", "exported", "exported"]);
});

test("kill switch needs the token; the event stream speaks the contract", async () => {
  assert.equal((await post("/api/admin/orbit/control", { killed: true })).status, 401);
  assert.equal((await (await post("/api/admin/orbit/control", { killed: true }, admin)).json()).killed, true);
  assert.equal((await get("/api/orbit/state")).campaign.killed, true);
  await post("/api/admin/orbit/control", { killed: false }, admin);
  assert.equal((await fetch(`${base}/api/admin/orbit/state`)).status, 401);
  assert.equal((await fetch(`${base}/api/admin/orbit/state`, { headers: admin })).status, 200);
  const ac = new AbortController();
  const res = await fetch(`${base}/api/orbit/stream`, { signal: ac.signal });
  assert.equal(res.headers.get("content-type"), "text/event-stream");
  const first = new TextDecoder().decode((await res.body.getReader().read()).value);
  ac.abort();
  const e = JSON.parse(first.split("\n")[0].replace(/^data: /, ""));
  assert.deepEqual(Object.keys(e).filter((k) => k !== "ref").sort(), ["actor", "kind", "summary", "ts"]);
});

test("the walk-through is served, says it is generated, and no standpoint is a dead end", async () => {
  const page = await fetch(base + "/visit");
  assert.equal(page.status, 200);
  assert.match(page.headers.get("content-security-policy") || "", /script-src 'self'/, "the page may only run this site's own scripts");
  assert.match(await page.text(), /<canvas id="view"/);
  const site = await get("/assets/orbit/visit/visit.json");
  assert.match(site.disclosure, /generated/i, "visitors must be told the views are generated, not photos");
  assert.match(site.source.note, /no card/i, "the sample must say it is not a roof that received a card");
  assert.equal(typeof site.placeId, "string");
  const ids = new Set(site.nodes.map((n) => n.id));
  assert.ok(ids.size >= 2 && ids.size === site.nodes.length, "standpoints need distinct ids");
  for (const n of site.nodes) {
    const img = await fetch(`${base}/assets/orbit/visit/${n.src}`);
    assert.equal(img.status, 200, `${n.src} is missing`);
    assert.match(img.headers.get("content-type") || "", /^image\/jpeg/);
    assert.ok(n.links.length >= 1, `${n.id} is a dead end`);
    for (const l of n.links) {
      assert.ok(ids.has(l.to) && l.to !== n.id, `${n.id} links to ${l.to}`);
      assert.ok(Number.isFinite(l.yaw) && Math.abs(l.yaw) <= Math.PI && Math.abs(l.pitch || 0) < 1.4, `${n.id} -> ${l.to} points nowhere`);
      assert.ok(l.label && l.label.length <= 28, "labels must fit on a phone");
    }
    assert.ok(n.map.x > 0 && n.map.x < 1 && n.map.y > 0 && n.map.y < 1, `${n.id} is off the map`);
  }
  // Every standpoint can be reached on foot from the first one.
  const seenIds = new Set([site.nodes[0].id]);
  for (const queue = [site.nodes[0]]; queue.length; ) for (const l of queue.shift().links) if (!seenIds.has(l.to)) { seenIds.add(l.to); queue.push(site.nodes.find((n) => n.id === l.to)); }
  assert.deepEqual([...seenIds].sort(), [...ids].sort());
  assert.equal((await fetch(`${base}/assets/orbit/visit/${site.map.src}`)).status, 200);
  // The 3D model and its pictures are served too, and the page has the controls for both modes.
  const twin = await get(`/assets/orbit/visit/${site.twin}`);
  for (const f of [twin.core.today, twin.core.after, twin.context.src, twin.sky.src, twin.sky.haze, twin.light, twin.detail.today, twin.detail.after]) {
    const r = await fetch(`${base}/assets/orbit/visit/${f}`);
    assert.equal(r.status, 200, `${f} is not served`);
    assert.match(r.headers.get("content-type") || "", /^image\/(jpeg|png)/);
  }
  const html = await (await fetch(base + "/visit")).text();
  for (const id of ["up", "plan", "back", "map"]) assert.match(html, new RegExp(`id="${id}"`));
  assert.match(await (await fetch(base + "/assets/orbit/twin.js")).text(), /export async function createTwin/);
});

test("a roof's own visit is served from its folder, and the owner's page can find it", async () => {
  const index = await get("/assets/orbit/visit/index.json");
  const ofRoof = index.sites.filter((s) => s.roofId);
  assert.ok(ofRoof.length >= 1, "at least one roof has a visit");
  for (const s of ofRoof) {
    const dir = `/assets/orbit/visit/${s.id}/`;
    const site = await get(`${dir}visit.json`);
    assert.equal(site.roofId, s.roofId);
    const twin = await get(dir + site.twin);
    // A visit built by code has no eye-level views, no map and no picture of the plan: the page draws the plan.
    if (s.auto) assert.deepEqual([site.nodes.length, site.map, twin.core.after, twin.detail.after, twin.sky.src], [0, undefined, undefined, undefined, undefined]);
    for (const f of [...site.nodes.map((n) => n.src), site.map?.src, twin.core.today, twin.core.after, twin.context.src, twin.detail.today, twin.light].filter(Boolean)) assert.equal((await fetch(base + dir + f)).status, 200, `${f} is not served`);
    assert.equal((await fetch(`${base}/visit?site=${s.id}`)).status, 200);
  }
  // Nothing outside the folder of visits can be reached through the site name.
  assert.notEqual((await fetch(`${base}/assets/orbit/visit/../../../package.json`)).status === 200 && (await (await fetch(`${base}/assets/orbit/visit/../../../package.json`)).text()).includes('"scripts"'), true);
  const roofJs = await (await fetch(base + "/assets/orbit/roof.js")).text();
  assert.match(roofJs, /generated views, not photos/, "the owner must be told the visit is not a photo");
});

test("the screens may load photos from the two open photo services, and from nowhere else", async () => {
  const csp = (await fetch(base + "/orbit")).headers.get("content-security-policy") || "";
  const img = csp.split(";").map((d) => d.trim()).find((d) => d.startsWith("img-src "));
  assert.deepEqual(img.split(" ").slice(1).sort(), ["'self'", "data:", "https://geoserveis.icgc.cat", "https://www.ign.es"]);
});

test("a screen replays only the public log of the campaign it shows, never an earlier one", () => {
  // As on 4 Dec 2026: the log file still held the rehearsal of 3 Dec when the real campaign started.
  const log = [
    { ts: "2026-12-03T21:55:10.061Z", actor: "runner", kind: "campaign", summary: "Campaign started", ref: "orb_rehearsal" },
    { ts: "2026-12-03T21:55:20.289Z", actor: "runner", kind: "visit_built", summary: "Visit built for 6582507CF4568S", ref: "rf_ac9dcd8e" },
    { ts: "2026-12-04T13:10:10.000Z", actor: "register", kind: "system", summary: "Orbit register (MCP) started" },
    { ts: "2026-12-04T13:10:12.000Z", actor: "runner", kind: "campaign", summary: "Campaign started", ref: "orb_real" },
    { ts: "2026-12-04T13:10:30.632Z", actor: "explorer", kind: "scan_area", summary: "Scanned Zona Franca de Barcelona" },
  ];
  assert.deepEqual(campaignEvents(log, { id: "orb_real", createdAt: "2026-12-04T13:10:11.846Z" }).map((e) => e.summary), ["Campaign started", "Scanned Zona Franca de Barcelona"]);
  assert.equal(campaignEvents(log, { id: "orb_rehearsal" })[1].summary, "Visit built for 6582507CF4568S", "an earlier campaign on screen keeps its own lines");
  assert.deepEqual(campaignEvents(log.filter((e) => e.kind !== "campaign"), { id: "orb_real", createdAt: "2026-12-04T13:10:11.846Z" }).map((e) => e.ts), ["2026-12-04T13:10:30.632Z"], "without its first line, the campaign's start time decides");
  assert.deepEqual(campaignEvents(log, { id: "orb_unknown" }), [], "a campaign with no line and no start time replays nothing old");
  assert.equal(campaignEvents(log, null).length, log.length, "no campaign yet: the log as it is");
});
