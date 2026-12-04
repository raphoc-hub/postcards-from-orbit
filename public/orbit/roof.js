// The public page behind a card's code. Mobile first, no trackers, nothing from third parties
// except the aerial photo when this site has no cached copy. Records one visit, and lets the
// owner say "not interested" or "this is wrong".
import { $, esc } from "../common.js";
import { getRoof, postVisit, postFeedback, roofFigure, wireImages, sumLines, n0, nd, pct, energy, skipLabel, humanise, treeNote, ORBIT_GLYPH, FORCE_DEMO, STATIC_COPY, keepRun, RUN, mountRunSwitch, liveLink } from "./lib.js";
// The page writes its own top bar: the switch between recorded runs joins it once it is there.
new MutationObserver(() => mountRunSwitch()).observe(document.body, { childList: true, subtree: true });

const page = $("#page");
const id = (location.pathname.match(/\/roof\/([\w-]{1,40})\/?$/) || [])[1] || new URLSearchParams(location.search).get("id") || "";
// The owner can see how the whole works: the map, every card, and how it works (not the desk, which is the team's).
const go = keepRun;
const KICKER = `<header class="bar"><span class="wordmark">${ORBIT_GLYPH}Postcards from Orbit</span><span class="runstate">A student project</span><nav class="links topnav push" aria-label="Screens"><a href="${go("/orbit")}">Map</a><a href="${go("/cards")}">Cards</a><a href="${go("/about")}">How it works</a></nav></header>`;
const DISCLOSURE = "An AI made this page and the card you received, for a student project at ESADE (Postcards from Orbit). Nobody is selling you anything with it.";
// A building the AI looked at but wrote no card for: nobody received anything, and the page says so.
const NO_CARD_DISCLOSURE = "An AI made this page, for a student project at ESADE (Postcards from Orbit). No card was made for this building, and nobody is selling you anything with it.";
const ANY_DISCLOSURE = "An AI makes these pages, for a student project at ESADE (Postcards from Orbit). Nobody is selling you anything with them.";
// What the banner of a recorded page says about the card, from the card's own status.
function recordedCard(r, hasCard) {
  if (!hasCard) return "a real building the AI looked at, which got no card.";
  const s = String(r.cardStatus || "").toLowerCase();
  if (/approved|exported|printed/.test(s)) return "a real building and a real card, approved by a person; the app sends nothing itself.";
  if (/rejected|blocked|held/.test(s)) return "a real building and a card that was held back, so it will never be printed.";
  return "a real building, a real card that waits for a person's approval and was not sent.";
}
const ESTIMATE_NOTE = "Every figure here is an estimate from public data, not a quote or a promise.";
const WRONG = ["The roof already has solar panels", "This is not the right building", "The numbers look wrong", "Something else"];

function assumptions(r) {
  const e = r.estimate, v = r.inspection;
  const items = [];
  if (e.areaM2 !== null) items.push(["Roof size", `${n0(e.areaM2)} m2`, "Measured from the building's outline in Spain's public building register (the cadastre), seen from above. Nobody measured it on site."]);
  const capped = e.judged !== null && e.judged > e.usable;
  const stepped = (r.steps?.length ? " and of every line where the building register records a change in the number of floors" : "") + (r.keepOut?.length ? ", and 0.5 m clear of every skylight, machine or panel that code finds standing on the roof in the same photo" : "");
  if (e.usable !== null) items.push(["Share of the roof that could carry panels", pct(e.usable), `An AI looked at the aerial photo and judged ${capped ? `${pct(e.judged)} of the roof` : "how much of the roof is"} free of skylights, machines and shade. ${capped ? `Whole blocks of panels, kept 1 m clear of every edge${stepped}, cover ${pct(e.usable)}: that is what the picture shows and what the estimate counts. ` : `The picture shows that share as blocks of panels, kept 1 m clear of every edge${stepped}. `}Nobody visited.${v?.reason ? ` What it noted: "${v.reason}"` : ""}`]);
  if (e.kwpPerM2 !== null) items.push(["Panel power", `${e.kwpPerM2} kWp for each square metre used`, "A common figure for today's panels."]);
  if (e.yieldKwh !== null) items.push(["Sunshine", `${nd(e.yieldKwh, 2)} kWh a year for each kWp`, `From PVGIS, the European Commission's solar calculator, for this location${e.tiltDeg !== null ? `, with panels tilted ${e.tiltDeg} degrees` : ""}${e.lossPct !== null ? ` and ${e.lossPct}% lost in cables and inverters` : ""}.`]);
  if (e.homeKwh !== null) items.push(["One home", `${n0(e.homeKwh)} kWh of electricity a year`, "Used only to turn the energy into something easy to picture."]);
  items.push(["Not checked", "structure, ownership, grid connection, permits, prices", "Whether the roof can carry the weight, who owns it and what it would cost are questions for a visit by a professional."]);
  return `<dl class="kv assume">${items.map(([name, value, why]) => `<dt>${esc(name)}<small>${esc(why)}</small></dt><dd>${esc(value)}</dd>`).join("")}</dl>`;
}

// The address printed on a card carries its code (?k=): only the person who received the card can
// take the building off the list. Without it the page says how, and shows no button.
const cardCode = new URLSearchParams(location.search).get("k") || "";
function feedbackBlock(r, demo) {
  if (r.optedOut) return `<p class="done" role="status">This building has been taken off the list. It will not be written to.</p>`;
  if (!cardCode && !demo) return `<h2 class="h">Not for you, or not right?</h2>
    <p>If you received a card for this building, open the address printed on it (or scan its code): there, one button takes the building off the list for good. Only the card's recipient can do it, so nobody can take other people's buildings off.</p>`;
  return `<h2 class="h">Not for you, or not right?</h2>
    <p>Either button takes this building off the list for good. It will not be written to again.</p>
    <div class="actions2"><button class="btn solid" type="button" id="notInterested">Not interested</button><button class="btn" type="button" id="wrong" aria-expanded="false" aria-controls="choices">This is wrong</button></div>
    <div class="choices" id="choices" hidden><p class="note">What is wrong? One tap is enough.</p>${WRONG.map((w) => `<button class="btn" type="button" data-wrong="${esc(w)}">${esc(w)}</button>`).join("")}</div>
    <p class="done" id="result" role="status" hidden></p>`;
}

// How the explorer got from the planet to this roof. The rows are counted by the server.
function trailBlock(r) {
  if (!r.trail?.length) return "";
  return `<section class="trail"><h2 class="h">How the AI found this roof</h2>
    <p>${esc(r.trailNote || "Nobody gave the AI an address or a list.")} It started from the whole planet and narrowed down by itself. This is the path it took.</p>
    <ol class="trailrows num">${r.trail.map(([n, words]) => `<li><b>${esc(n0(n))}</b><span>${esc(words)}</span></li>`).join("")}</ol></section>`;
}

// The trees of the plot: what stands today and whether a line of new ones fits, with how it was read.
function treesBlock(r) {
  const t = r.trees;
  if (!t) return r.treesNote && r.estimate ? `<h2 class="h">Trees on this plot</h2><p>${esc(r.treesNote)}</p>` : "";
  const planted = t.planned.length;
  return `<h2 class="h">Trees on this plot</h2>
    <p>${esc(treeNote(r).replace(/^Trees: /, ""))}</p>
    <div class="figs"><div><b>${esc(n0(t.standing))}</b><span>${t.standing === 1 ? "tree" : "trees"} counted on the photo</span></div><div><b>${esc(n0(planted))}</b><span>new ${planted === 1 ? "tree" : "trees"} proposed</span></div>${t.plot.openM2 !== null ? `<div><b>${esc(n0(t.plot.openM2))} m2</b><span>open ground on the plot</span></div>` : ""}</div>
    <p class="note">How this was read: living leaves reflect infrared light, so each crown shows in the infrared aerial photo of the same flight; code counts the crowns that stand on the plot the register lists under this building (${esc(n0(t.plot.areaM2))} m2). A new tree is proposed only ${esc(String(t.rules.fenceInsetM))} m inside a fence shared with a neighbour, where no gate can be, with ${esc(String(t.rules.stripM))} m of open ground beside it, clear of buildings and of standing trees, and where the photo shows nothing standing. ${planted ? `Once grown, crowns ${esc(String(t.rules.crownAtMaturityM * 2))} m wide would shade about ${esc(n0(t.shadeM2))} m2. ` : ""}No AI model was asked, and nobody visited: positions are a sketch to check on site.</p>`;
}

function show({ roof: r, demo }) {
  const e = r.estimate, im = r.image;
  const n = r.notes || {};
  const to = n.recipient || `The owner or manager of the building${r.address ? ` at ${r.address}` : r.ref ? ` with cadastre reference ${r.ref}` : ""}`;
  const head = e ? "This is your roof, seen from above." : "This building did not get a card.";
  const hasCard = Boolean(e && r.cardId);
  const onCard = e ? r.lines.filter((l) => l.trim() && l.trim() !== head) : [];
  const big = e ? energy(e.kwh).split(" ") : [];
  const estimate = e
    ? `<section class="est"><h2 class="h">Estimate</h2>
        <div class="bigrow"><p class="big num">${esc(big[0])}<span> ${esc(big.slice(1).join(" "))}</span></p><p class="then">of electricity a year, if ${esc(pct(e.usable))} of this roof carried solar panels.</p></div>
        <div class="figs"><div><b>${esc(n0(e.areaM2))} m2</b><span>roof, from above</span></div><div><b>${esc(n0(e.kwp))} kWp</b><span>of panels</span></div>${e.homes !== null ? `<div><b>${esc(n0(e.homes))}</b><span>homes' yearly use</span></div>` : ""}</div>
      </section>
      ${r.pageText ? `<p class="said">${esc(r.pageText)}</p>` : ""}
      <h2 class="h">How we got these numbers</h2>
      <p>Every number above comes from the list below. Change one assumption and the result changes with it.</p>
      ${assumptions(r)}
      ${sumLines(e).length ? `<div class="sum num" aria-label="The sum">${sumLines(e).map((l) => `<div>${esc(l)}</div>`).join("")}</div>` : ""}
      ${treesBlock(r)}`
    : `<p>${r.status === "skipped" ? `No card was made for this building. ${esc(skipLabel(r.skipCode))}: ${esc(r.skipReason)}` : "There is no estimate for this building yet."}</p>`;
  const local = im?.url && im.url.startsWith("/");
  page.innerHTML = `${demo ? `<div class="demobar">${RUN.id === "real" ? `Recorded page of the real campaign of ${RUN.when}: ${recordedCard(r, hasCard)}` : `Sample page: a real building from the public register, ${hasCard ? "but not a live card" : "which got no card"}.`} Nothing you press here is sent.</div>` : ""}
    ${KICKER}
    <h1>${esc(head)}</h1>
    ${roofFigure(r, { lazy: false })}
    <p class="to">${esc(to)}${r.use ? ` · ${esc(humanise(r.use))} building${r.year ? `, built ${esc(r.year)}` : ""}` : ""}</p>
    ${onCard.length ? `<p class="oncard"><span class="label">On your card</span>${onCard.map(esc).join(" ")}</p>` : ""}
    ${estimate}
    ${trailBlock(r)}
    <div class="disclose">
      <p><b>${esc(hasCard ? DISCLOSURE : NO_CARD_DISCLOSURE)}</b></p>
      <p>${esc(n.estimate || ESTIMATE_NOTE)}</p>
      <p>We looked at a building, not at people. This page counts how many times it is opened and stores nothing about you.</p>
    </div>
    <div id="visitBox"></div>
    ${feedbackBlock(r, demo)}
    <p class="fine">Sources: building outline and use from the Spanish cadastre (D.G. del Catastro). ${esc(im?.source ? `Aerial photo: ${im.source}${im.captureDate ? `, captured ${String(im.captureDate).slice(0, 10)}` : ", capture date not provided"}.` : "")} Solar yield from EU PVGIS (European Commission, JRC). This page uses no cookies and no trackers${im?.url ? (local ? ", and loads nothing from other sites" : "; the only thing it loads from another site is the aerial photo, from the ICGC map service") : ""}.</p>`;
  liveLink(page.querySelector(".demobar"));
  wireImages(page);
  wire(r, demo);
  offerVisit(r, demo);
  // One visit per page load. The server counts it without storing who it was, and nothing
  // is kept in this browser (no cookie, no local storage).
  postVisit(r.id, demo).catch(() => {});
}

// If a visit was made for this roof, offer it. The words "generated views" stay next to the button:
// what the owner will see there is a picture of the plan, not a photo of their building.
async function offerVisit(r, demo) {
  try {
    const res = await fetch("/assets/orbit/visit/index.json");
    if (!res.ok) return;
    const site = ((await res.json()).sites || []).find((v) => v.roofId && v.roofId === r.id);
    if (!site || !/^[A-Za-z0-9][A-Za-z0-9_-]{5,39}$/.test(site.id) || !r.estimate) return;
    const q = new URLSearchParams({ site: site.id });
    if (demo) q.set("demo", "1");
    // A visit built by code has no eye-level scenes and no generated picture: its words say so.
    const words = site.auto
      ? `<p>Fly over a 3D model of your building and the block around it, and watch the panels arrive.</p>
      <p class="note">The model is built from the public building register and aerial photo. The panels are drawn by rule to the size of the estimate: a sketch, not a design.</p>`
      : `<p>Fly over a 3D model of your building, watch the panels arrive, then land and look around on the roof.</p>
      <p class="note">The model is built from the public building register and aerial photo. The plan and the eye-level scenes are generated views, not photos, and not a design.</p>`;
    $("#visitBox").innerHTML = `<section class="visitbox"><div><h2>See it before it exists</h2>
      ${words}</div>
      <a class="btn" href="/visit?${esc(q.toString())}">Visit your roof after the plan</a></section>`;
  } catch { /* the page is complete without it */ }
}

function wire(r, demo) {
  const result = $("#result");
  const done = (ok, text) => {
    result.hidden = false;
    result.className = `done${ok ? "" : " err"}`;
    result.textContent = text;
    for (const b of page.querySelectorAll(".actions2 .btn, .choices .btn")) b.disabled = ok;
    if (ok) $("#choices").hidden = true;
  };
  const send = async (body, thanks) => {
    for (const b of page.querySelectorAll(".actions2 .btn, .choices .btn")) b.disabled = true;
    try {
      await postFeedback(r.id, { ...body, k: cardCode }, demo);
      done(true, demo ? `${thanks} (Recorded page: nothing was sent.)` : thanks);
    } catch (err) {
      done(false, err.status === 429 ? "Too many tries in a short time. Please wait a minute and try again." : err.status === 403 ? "This address does not carry your card's code: open the address printed on the card, or scan its code." : "That did not go through. Please try again.");
    }
  };
  $("#notInterested")?.addEventListener("click", () => send({ kind: "not_interested" }, "Done. This building is off the list and will not be written to again."));
  $("#wrong")?.addEventListener("click", () => {
    const box = $("#choices");
    box.hidden = !box.hidden;
    $("#wrong").setAttribute("aria-expanded", String(!box.hidden));
  });
  $("#choices")?.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-wrong]");
    if (b) send({ kind: "wrong", note: b.dataset.wrong }, "Thank you. The team will see your note, and this building is off the list and will not be written to again.");
  });
}

try {
  const got = await getRoof(id);
  if (got.roof) show(got);
  else page.innerHTML = `${KICKER}<h1>We could not find this roof.</h1><p>Check the code on your card and type it again. If the building asked to be left out, its page is gone on purpose.</p><p class="fine">${esc(ANY_DISCLOSURE)}</p>`;
} catch (err) {
  page.innerHTML = `${KICKER}<h1>This page could not be loaded.</h1><p>Please try again in a moment.</p><p class="fine">${esc(err.message)}</p>`;
}
