// The inventory: every building of every industrial area the explorer found, as the public
// register lists it, with the register's verdict on each one (who may get a look, and why not).
// Made by `npm run orbit:inventory` (scripts/orbit-inventory.js) and stored one small file an
// area in public/orbit/inventory/. No model reads or writes any of it.
//
// This file is what the browser and the tests share: how an area's file is packed, how it is
// read back, and the names of the verdicts. Arithmetic only: no network, no DOM.

// Points are whole millionths of a degree (about 0.11 m) from the area's origin, latitude then
// longitude, in one flat list: [dlat0, dlon0, dlat1, dlon1, ...].
export const packRing = (ring, [lat0, lon0]) => ring.flatMap(([la, lo]) => [Math.round((la - lat0) * 1e6), Math.round((lo - lon0) * 1e6)]);
export function unpackRing(flat, [lat0, lon0]) {
  const out = [];
  for (let i = 0; i + 1 < flat.length; i += 2) out.push([lat0 + flat[i] / 1e6, lon0 + flat[i + 1] / 1e6]);
  return out;
}

// The verdicts, in the order a legend shows them. `open` is the only one that may get a look.
//   group: "open" (may get a look), "homes" (never looked at, by rule), "no" (refused on the register)
export const VERDICTS = [
  { code: "candidate", group: "open", label: "May get a look", plain: "Not a home, in use, one roof of at least 500 m2, with room for whole blocks of panels." },
  { code: "small", group: "no", label: "Under 500 m2", plain: "Too small a roof for a card." },
  { code: "no_layout", group: "no", label: "No room for panels", plain: "Too narrow or too broken up for whole blocks of panels." },
  { code: "several_buildings", group: "no", label: "Several buildings, one entry", plain: "One register entry, several separate buildings: a card is about one roof." },
  { code: "too_large", group: "no", label: "A whole site", plain: "Over 60,000 m2 under one entry: a site, not a roof." },
  { code: "not_in_use", group: "no", label: "Not in use", plain: "The register says the building is a ruin or not finished." },
  { code: "unknown_use", group: "no", label: "Use not stated", plain: "The register does not say what the building is for, so it is left alone." },
  { code: "unknown_dwellings", group: "no", label: "Homes not stated", plain: "The register does not say whether people live here." },
  { code: "bad_record", group: "no", label: "No reference", plain: "The entry has no valid reference." },
  { code: "residential", group: "homes", label: "Homes", plain: "Homes never get a card." },
];
export const verdictOf = (code) => VERDICTS.find((v) => v.code === code) || { code, group: "no", label: code, plain: "" };

// One area's file -> buildings ready to draw. Each building:
//   { ref, use, year, areaM2, code, reason, polygons: [{ exterior, interiors }], centroid: [lat, lon], bbox,
//     first: { share, blocks, kwp, kwh, homes } | null,      the first figure, before any look
//     trees: { room, spots: [[lat, lon]], plotM2, openM2 } | null }  what the register leaves room for
export function readArea(file) {
  const o = file.origin;
  const buildings = (file.b || []).map((b) => {
    const polygons = (b.g || []).map((rings) => ({ exterior: unpackRing(rings[0], o), interiors: rings.slice(1).map((r) => unpackRing(r, o)) }));
    let minLat = Infinity, minLon = Infinity, maxLat = -Infinity, maxLon = -Infinity, sLat = 0, sLon = 0, n = 0;
    for (const p of polygons) for (const [la, lo] of p.exterior) {
      if (la < minLat) minLat = la;
      if (la > maxLat) maxLat = la;
      if (lo < minLon) minLon = lo;
      if (lo > maxLon) maxLon = lo;
      sLat += la;
      sLon += lo;
      n++;
    }
    return {
      ref: b.r, use: b.u, year: b.y ?? null, areaM2: b.a, code: b.s, reason: b.w || "", polygons,
      centroid: b.c ? [o[0] + b.c[0] / 1e6, o[1] + b.c[1] / 1e6] : [sLat / n, sLon / n],
      bbox: { minLat, minLon, maxLat, maxLon },
      first: b.f ? { share: b.f[0], blocks: b.f[1], kwp: b.f[2], kwh: b.f[3], homes: b.f[4] } : null,
      trees: b.t ? { room: b.t[0], plotM2: b.t[1], openM2: b.t[2], spots: unpackRing(b.t[3] || [], o) } : null,
    };
  });
  return { id: file.id, name: file.name, readAt: file.readAt, yieldKwhPerKwp: file.yieldKwhPerKwp, outline: unpackRing(file.outline, o), buildings, totals: file.totals, complete: !!file.complete, missed: file.missed || 0 };
}

// The totals of a list of buildings: what an area's file and the index state, counted one way.
export function totalsOf(buildings) {
  const t = { buildings: buildings.length, open: 0, homes: 0, refused: 0, byCode: {}, roofM2: 0, kwp: 0, kwh: 0, homesPowered: 0, treeRoom: 0, plotsWithRoom: 0 };
  for (const b of buildings) {
    const code = b.code ?? b.s;
    t.byCode[code] = (t.byCode[code] || 0) + 1;
    const g = verdictOf(code).group;
    if (g === "open") t.open += 1;
    else if (g === "homes") t.homes += 1;
    else t.refused += 1;
    const f = b.first ?? (b.f ? { kwp: b.f[2], kwh: b.f[3], homes: b.f[4] } : null);
    if (g === "open") t.roofM2 += b.areaM2 ?? b.a ?? 0;
    if (f) (t.kwp += f.kwp), (t.kwh += f.kwh), (t.homesPowered += f.homes);
    const room = b.trees ? b.trees.room : b.t ? b.t[0] : 0;
    if (room > 0) (t.treeRoom += room), (t.plotsWithRoom += 1);
  }
  return t;
}

// ---------- one building's sheet ----------
// The register's checks in the order the code asks them (src/orbit/guards.js: eligibility, then
// registerVerdict). A refusal names the check that failed; the ones after it were never asked.
export const CHECKS = [
  { label: "On the register, and not a home", fails: ["bad_record", "unknown_use", "residential", "unknown_dwellings"] },
  { label: "In use", fails: ["not_in_use"] },
  { label: "One roof, 500 to 60,000 m2", fails: ["small", "too_large", "several_buildings"] },
  { label: "Room for whole blocks of panels", fails: ["no_layout"] },
];
// [{ label, state: "passed" | "failed" | "not asked" }]
export function checksOf(code) {
  const at = CHECKS.findIndex((c) => c.fails.includes(code));
  return CHECKS.map((c, i) => ({ label: c.label, state: at < 0 || i < at ? "passed" : i === at ? "failed" : "not asked" }));
}

const whole = (n) => Math.round(Number(n) || 0).toLocaleString("en-US");
export const useLabel = (u) => {
  const m = String(u || "").replace(/^\d(_\d)?_/, "");
  return m && m !== "unrecognised" ? m.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase() : "not stated";
};
const gwh = (kwh) => (kwh >= 1e6 ? `${(kwh / 1e6).toFixed(1)} GWh` : `${whole(kwh / 1000)} MWh`);

// What a building's sheet says, the same on every screen.
//   b      a building of the inventory (readArea)
//   roof   the campaign's own record of it, as the screens hold it (lib.js normRoof), when the AI
//          has been to its area; null otherwise
//   more   { treeNote, cardStatus }: words the caller already has for a roof of the campaign
export function sheetOf(b, roof = null, more = {}) {
  const v = verdictOf(b.code);
  const open = v.group === "open";
  const sheet = {
    ref: b.ref || "no reference",
    facts: [["Use", useLabel(b.use)], ["Built", b.year ? String(b.year) : "not stated"], [open ? "Roof" : "Footprint", `${whole(b.areaM2)} m2`]],
    register: { ok: open, label: v.label, text: open ? v.plain : b.reason || v.plain, checks: checksOf(b.code) },
    first: b.first ? { kwp: `${whole(b.first.kwp)} kWp`, rest: `${gwh(b.first.kwh)} a year · ${whole(b.first.homes)} homes`, note: `Before any look: ${Math.round(b.first.share * 100)}% of the roof assumed free, ${whole(b.first.blocks)} whole blocks of panels.` } : null,
    ai: { state: "none", text: open ? "Not looked at. The AI has not come to this roof." : "Never looked at: the register refuses it, so no photo is fetched and no model is paid." },
    card: null,
    trees: !open ? "" : b.trees ? (b.trees.room > 0 ? `Room for ${whole(b.trees.room)} along the plot's edge, on the register alone (plot of ${whole(b.trees.plotM2)} m2, ${whole(b.trees.openM2)} m2 open). The photo decides.` : `No free edge on its plot of ${whole(b.trees.plotM2)} m2, on the register alone.`) : "Its plot was not read.",
  };
  if (roof) {
    const looked = !!roof.inspection;
    if (roof.status === "skipped" || roof.status === "opted_out") sheet.ai = looked ? { state: "refused", text: `Looked at, no card: ${roof.skipReason || "refused"}` } : { state: "register", text: `Refused in the campaign before any photo: ${roof.skipReason || "refused"}` };
    else if (roof.cardId || roof.estimate) {
      sheet.ai = { state: "card", text: "Looked at: no panels there today." };
      if (roof.estimate) sheet.card = { kwp: `${whole(roof.estimate.kwp)} kWp`, rest: `${whole(roof.estimate.homes)} homes${more.cardStatus ? ` · ${more.cardStatus}` : ""}`, roofId: roof.id };
    } else if (looked) sheet.ai = { state: "looking", text: "Looked at. Code is checking the rules." };
    else sheet.ai = { state: "listed", text: "On the AI's list for this area, not looked at yet." };
    if (more.treeNote) sheet.trees = more.treeNote.replace(/^Trees: /, "");
  }
  return sheet;
}
