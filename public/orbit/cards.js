// Gallery: every card with its status, and every roof that was skipped with the reason.
import { $, esc } from "../common.js";
import { getState, openStream, roofFigure, wireImages, n0, pct, euro, energy, skipLabel, statusLabel, statusTone, cardGroup, humanise, treeBrief, FORCE_DEMO, cardPostmark, postmark, stamp, WAVES } from "./lib.js";

const FILTERS = [["all", "All"], ["proposed", "Waiting"], ["approved", "Approved"], ["exported", "Sent to print"], ["skipped", "Refused"]];
let state = null, isDemo = false, filter = "all", shown = "";
const q = FORCE_DEMO ? "?demo=1" : "";

// A proposed card, laid out as the postcard it will be: the picture, then the back with its stamp
// (face value: what the AI cost for this card), the address lines and a postmark that says where it stands.
function cardTile(c, r) {
  const e = r?.estimate;
  const group = cardGroup(c.status);
  const lines = c.lines.length ? c.lines : r?.lines || [];
  const roofHref = `${c.roofUrl || `/roof/${encodeURIComponent(c.roofId)}`}${q}`;
  const where = r?.address ? r.address.replace(/\s*\(cadastre reference [^)]*\)/i, "") : "address not on record";
  const facts = e ? `<div class="figs"><div><b>${esc(n0(e.kwp))} kWp</b><span>of panels</span></div><div><b>${esc(energy(e.kwh))}</b><span>a year</span></div><div><b>${esc(n0(e.homes))}</b><span>homes</span></div></div>` : "";
  const meta = [c.costEur === null ? "" : `model ${euro(c.costEur)} + about €1 print and post`, c.visits ? `${n0(c.visits)} visit${c.visits === 1 ? "" : "s"} to its page` : "", c.feedback && typeof c.feedback === "object" && (c.feedback.not_interested || c.feedback.wrong) ? "the owner answered" : ""].filter(Boolean).map(esc).join(" · ");
  return `<article class="gcard" data-group="${group}">
    <div class="postcard"><div class="face">${r ? roofFigure(r, { credit: false, bare: true, lazy: false }) : ""}</div><div class="back">
      <div class="franking">${stamp(c.costEur)}${WAVES}${cardPostmark(c.status)}</div>
      <p class="addr num">To the owner or manager<br>of the building at<br>${esc(where)}<br>Cadastre ${esc(r?.ref || "–")}</p>
    </div></div>
    <p class="lead">${lines.map(esc).join(" ")}</p>
    ${facts}
    <p class="note"><b class="num">${esc(c.code)}</b> · ${esc(statusLabel(c.status))}${r?.use ? ` · ${esc(humanise(r.use))}` : ""}${e ? ` · if ${esc(pct(e.usable))} of ${esc(n0(e.areaM2))} m2 carried panels` : ""}${r?.annexes?.pieces ? ` · main roof only: ${esc(n0(r.annexes.pieces))} small ${r.annexes.pieces === 1 ? "building" : "buildings"} beside it (${esc(n0(r.annexes.m2))} m2) left out` : ""}${r?.trees ? ` · ${esc(treeBrief(r))}` : ""}</p>
    <p class="note">${meta}${meta ? " · " : ""}<a href="${esc(roofHref)}">Its page</a>${!isDemo && c.url ? ` · <a href="${esc(c.url)}" target="_blank" rel="noopener">Print card</a>` : ""}</p>
  </article>`;
}
// A roof the AI refused: no postcard, a slip that says why.
function skipTile(r) {
  const v = r.inspection;
  const sub = [humanise(r.use) || "use not on record", r.year ? `built ${r.year}` : "", r.areaM2 ? `${n0(r.areaM2)} m2` : "", v ? `inspector: ${v.roofType}, panels ${v.panels}, confidence ${v.confidence === null ? "–" : v.confidence.toFixed(2)}` : "set aside at the scan, before any photo was looked at"].filter(Boolean).join(" · ");
  const why = r.status === "opted_out" ? "The owner asked to be left out" : skipLabel(r.skipCode);
  return `<article class="gcard refused" data-group="skipped">
    <div class="slip"><div class="face">${v ? roofFigure(r, { panels: false, credit: false, bare: true, lazy: false }) : `<div class="nolook">Not looked at</div>`}</div><div class="back">
      <p class="label">No card</p>
      <p class="reason">${esc(why)}</p>
      <p class="note">${esc(r.skipReason || "")}</p>
      ${postmark("Postcards from Orbit", ["not", "sent"], "refused")}
    </div></div>
    <p class="note"><b class="num">${esc(r.ref || r.id)}</b> · ${esc(sub)}</p>
  </article>`;
}

function render() {
  const cards = state.cards.filter((c) => c.status !== "blocked").sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  const skipped = state.roofs.filter((r) => r.status === "skipped" || r.status === "opted_out").sort((a, b) => (b.inspection ? 1 : 0) - (a.inspection ? 1 : 0));
  const count = { all: cards.length + skipped.length, skipped: skipped.length };
  for (const c of cards) count[cardGroup(c.status)] = (count[cardGroup(c.status)] || 0) + 1;
  $("#filters").innerHTML = FILTERS.map(([k, label]) => `<button type="button" data-f="${k}" aria-pressed="${k === filter}">${label}<b class="num">${n0(count[k] || 0)}</b></button>`).join("");
  const sig = JSON.stringify([filter, cards.map((c) => [c.id, c.status, c.costEur, c.visits, c.feedback]), skipped.map((r) => [r.id, r.status, r.skipCode])]);
  if (sig === shown) return;
  shown = sig;
  const roof = (id) => state.roofs.find((r) => r.id === id);
  const tiles = [...(filter === "skipped" ? [] : cards.filter((c) => filter === "all" || cardGroup(c.status) === filter).map((c) => cardTile(c, roof(c.roofId)))), ...(filter === "all" || filter === "skipped" ? skipped.map(skipTile) : [])];
  $("#grid").innerHTML = tiles.join("") || `<p class="empty">${count.all ? "Nothing with this status." : "No cards yet. They appear here as the explorer proposes them."}</p>`;
  wireImages($("#grid"));
}

async function refresh() {
  try {
    const got = await getState();
    state = got.state;
    isDemo = got.demo;
    $("#mode").className = isDemo || state.campaign.mock ? "" : "live";
    $("#mode").textContent = isDemo ? "sample data · nothing was sent" : state.campaign.mock ? "rehearsal" : "live";
    $("#demobar").hidden = !isDemo;
    if (isDemo) $("#demobar").textContent = `Sample data (${got.why}). These are real buildings from the public register, but this is not a live run and nothing was sent to anyone.`;
    render();
    return got;
  } catch (err) {
    $("#grid").innerHTML = `<p class="empty">The cards could not be loaded: ${esc(err.message)}</p>`;
    return null;
  }
}

$("#filters").addEventListener("click", (ev) => {
  const b = ev.target.closest("[data-f]");
  if (!b) return;
  filter = b.dataset.f;
  render();
});
const first = await refresh();
if (first && !first.demo) {
  let t;
  openStream(() => { clearTimeout(t); t = setTimeout(refresh, 400); });
  setInterval(refresh, 6000);
} else if (!FORCE_DEMO) setInterval(refresh, 15000); // the API may come up later
