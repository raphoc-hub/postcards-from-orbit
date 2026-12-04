// Team console: approve or reject each batch of cards, export the print sheet and address
// list, stop everything with the kill switch, and watch the spend. Reads work without the
// admin token; every action needs it.
import { $, esc, dayHhmm, getToken, setToken } from "../common.js";
import { mountAskBox } from "./ask-box.js";
import { getState, normState, openStream, demoEvents, feedItem, roofFigure, wireImages, adminCall, n0, pct, euro, energy, skipLabel, statusLabel, statusTone, humanise, clamp, FORCE_DEMO, cardPostmark, keepRun, runLine, RUN, mountRunSwitch, liveLink } from "./lib.js";
mountRunSwitch();

let state = null, extra = {}, isDemo = false, unlocked = false, demoWhy = "";
const local = { approvals: {}, exported: false, killed: false }; // what was pressed while on sample data
const blobs = [];

const toast = (m) => {
  const t = $("#toast");
  t.textContent = m;
  t.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove("show"), 3200);
};

// Only touch the page when something changed, so a note being typed is never wiped by a refresh.
const last = new Map();
function setHtml(sel, html) {
  const key = html.replace(/\bpn\d+/g, "pn"); // the roof pictures get a fresh pattern id on every build
  if (last.get(sel) === key) return false;
  last.set(sel, key);
  $(sel).innerHTML = html;
  return true;
}

function cardRow(id, heldBy) {
  const c = state.cards.find((x) => x.id === id);
  if (!c) return `<div class="row"><div></div><div><p class="lead">${esc(id)}</p><p class="note">This card is no longer in the list.</p></div></div>`;
  const r = state.roofs.find((x) => x.id === c.roofId);
  const e = r?.estimate;
  const held = heldBy.get(c.id);
  const v = r?.inspection;
  return `<div class="row"><div class="thumb">${r ? roofFigure(r, { credit: false, bare: true, lazy: false }) : ""}</div><div>
    <p class="lead">${c.lines.map(esc).join(" ")}</p>
    ${e ? `<p class="sum num">${esc(n0(e.areaM2))} m2 x ${esc(pct(e.usable))} = ${esc(n0(e.kwp))} kWp · ${esc(energy(e.kwh))} a year · ${esc(n0(e.homes))} homes</p>` : ""}
    <p class="note">${[r ? `${humanise(r.use)}${r.year ? `, built ${r.year}` : ""}` : "", v ? `Inspector: ${v.roofType}, panels ${v.panels}, confidence ${v.confidence === null ? "–" : v.confidence.toFixed(2)}` : ""].filter(Boolean).map(esc).join(" · ")}</p>
    <p class="note">To the owner or manager of the building at ${r?.address ? esc(r.address) : `<i>no printable address on record</i>`}</p>
    ${r?.optedOut ? `<p class="flag">The owner opted out. This card will not be exported, whatever is decided here.</p>` : ""}
    ${held ? `<p class="flag">Held: ${esc(held)}</p>` : ""}
    <p class="note"><b class="num">${esc(c.code)}</b>${c.costEur === null ? "" : ` · model cost ${esc(euro(c.costEur))}`} · ${!isDemo && c.url ? `<a href="${esc(c.url)}" target="_blank" rel="noopener">see the card</a> · ` : ""}<a href="${esc(keepRun(c.roofUrl || `/roof/${encodeURIComponent(c.roofId)}`))}" target="_blank" rel="noopener">its public page</a></p>
  </div>${cardPostmark(c.status)}</div>`;
}

function render() {
  const s = state, k = s.counters, c = s.campaign;
  const can = unlocked || isDemo;
  $("#demobar").hidden = !isDemo;
  if (isDemo) liveLink(Object.assign($("#demobar"), { textContent: `${runLine(demoWhy)} Buttons work here so the flow can be rehearsed, but nothing is sent or saved.` }));
  $("#stage").textContent = ` · ${humanise(c.stage || c.status) || "not started"}${c.mock ? " · rehearsal (mock model)" : ""}`;
  $("#dot").className = `dot ${!c.killed && (isDemo || c.runnerAlive) ? "on" : ""}`;
 $("#runner").textContent = c.notStarted && !isDemo ? "not started yet: start it on the setup page" : c.killed ? "stopped by the team" : isDemo ? `${RUN.short} · nothing is sent` : c.runnerAlive ? `runner: ${c.runnerStatus || "alive"}` : "runner not running";
  $("#kill").textContent = c.notStarted && !isDemo ? "Start" : c.killed ? "Resume" : "Stop everything";
  $("#kill").disabled = $("#export").disabled = !can;
  $("#tokenCard").hidden = unlocked || isDemo; // sample data needs no token
  $("#tokenHint").textContent = isDemo ? "Recorded data: no token is needed and nothing is sent." : "The admin key: ADMIN_TOKEN (in .env or the host's settings), or the one npm start printed (admin-token.txt in the data folder). Without it this page only reads.";
  $("#token").disabled = $("#saveToken").disabled = isDemo;
  $("#kPlaces").textContent = n0(k.places);
  $("#kBuildings").textContent = k.buildings === null ? "–" : n0(k.buildings);
  $("#kRoofs").textContent = n0(k.inspected);
  $("#kCards").textContent = n0(k.proposed);
  $("#kCap").textContent = c.maxCards === null ? "–" : n0(c.maxCards);
  $("#kApproved").textContent = n0(k.approved);
  $("#kSkipped").textContent = n0(k.skipped);
  $("#kCost").textContent = euro(s.spend.eur);

  const heldBy = new Map((extra.held || []).map((h) => [String(h.cardId), String(h.reason || "")]));
  const pending = s.approvals.filter((a) => a.status === "pending");
  const loose = s.cards.filter((x) => x.status === "proposed");
  if (setHtml("#approvals", (pending.length
    ? pending.map((a) => `<div class="batch"><p class="batchhead label">Batch ${esc(a.id)} · ${a.cardIds.length} card${a.cardIds.length === 1 ? "" : "s"} · ${esc(dayHhmm(a.createdAt))}${a.reason ? ` · ${esc(a.reason)}` : ""}</p>${a.cardIds.map((id) => cardRow(id, heldBy)).join("")}<input type="text" maxlength="300" placeholder="Note for the record (optional)" data-note="${esc(a.id)}" aria-label="Note for batch ${esc(a.id)}"><div class="actions"><button class="btn solid" type="button" data-approve="${esc(a.id)}"${can ? "" : " disabled"}>Approve this batch</button><button class="btn" type="button" data-reject="${esc(a.id)}"${can ? "" : " disabled"}>Reject</button><span class="note">Nothing is printed until a person approves.</span></div></div>`).join("")
    : `<p class="empty">Nothing waiting.</p>`)
    + (loose.length ? `<div class="batch"><p class="batchhead label">Proposed by the explorer, not yet sent for approval</p>${loose.map((x) => cardRow(x.id, heldBy)).join("")}</div>` : ""))) wireImages($("#approvals"));

  const sp = s.spend;
  const made = s.cards.filter((x) => x.status !== "blocked");
  setHtml("#spend", `<dl class="kv"><dt>Model cost so far</dt><dd>${esc(euro(sp.eur))}</dd>${sp.budgetEur ? `<dt>The key holds</dt><dd>${esc(euro(sp.budgetEur))}</dd>` : ""}${sp.perCardEur === null ? "" : `<dt>Model cost a card</dt><dd>${esc(euro(sp.perCardEur))}</dd><dt>Print and post a card, about</dt><dd>${esc(euro(sp.printPostEur))}</dd><dt>One card, all in, about</dt><dd>${esc(euro(sp.perCardEur + sp.printPostEur))}</dd>`}</dl>${sp.budgetEur ? `<div class="budget"><i id="spendBar"></i></div>` : ""}
    ${sp.perCardEur === null ? `<p class="note">No card yet, so no cost per card.</p>` : ""}
    ${made.length ? `<dl class="kv small">${made.map((x) => `<dt>${esc(x.code)} · ${esc(statusLabel(x.status))}</dt><dd>${x.costEur === null ? "–" : esc(euro(x.costEur))}</dd>`).join("")}</dl>` : ""}`);
  if (sp.budgetEur) $("#spendBar").style.width = `${clamp((100 * sp.eur) / sp.budgetEur, 0, 100)}%`;

  const blocked = extra.blocked || [];
  setHtml("#held", heldBy.size || blocked.length
    ? [...heldBy].map(([id, why]) => `<div class="entry"><p class="lead"><b class="num">${esc(id)}</b> cannot be exported</p><p class="note">${esc(why)}</p></div>`).join("") + blocked.map((b) => `<div class="entry"><p class="lead"><b class="num">${esc(b.roofId)}</b> card blocked</p><p class="note">${(b.problems || []).map(esc).join("<br>")}</p></div>`).join("")
    : `<p class="empty">Nothing held.</p>`);

  const reasons = Object.entries(k.byReason).sort((a, b) => b[1] - a[1]);
  setHtml("#skipped", reasons.length ? `<dl class="kv">${reasons.map(([code, n]) => `<dt>${esc(skipLabel(code))}</dt><dd>${esc(n0(n))}</dd>`).join("")}</dl>` : `<p class="empty">Nothing refused yet.</p>`);

  const fb = extra.feedback || [];
  setHtml("#feedback", fb.length ? fb.slice(-12).reverse().map((f) => `<div class="entry"><p class="lead">${f.kind === "wrong" ? "This is wrong" : "Not interested"}</p><p class="note">${esc(dayHhmm(f.ts))} · <span class="num">${esc(f.roofId)}</span>${f.note ? ` · ${esc(f.note)}` : ""}</p></div>`).join("") : `<p class="empty">${k.visits ? `${esc(n0(k.visits))} page visit${k.visits === 1 ? "" : "s"} so far, no answers.` : "None yet."}</p>`);
}

function applyLocal() {
  for (const a of state.approvals) {
    const d = local.approvals[a.id];
    if (!d) continue;
    a.status = d;
    for (const c of state.cards) if (a.cardIds.includes(c.id) && c.status === "awaiting_approval") c.status = d;
  }
  if (local.exported) for (const c of state.cards) if (c.status === "approved") c.status = "exported";
  state.campaign.killed = local.killed;
  state.counters.approved = state.cards.filter((c) => ["approved", "exported"].includes(c.status)).length;
}

async function refresh() {
  if (!FORCE_DEMO && getToken()) {
    const r = await adminCall("GET", "/api/admin/orbit/state");
    if (r.ok) {
      state = normState(r.data);
      extra = { held: r.data.held || [], blocked: r.data.blocked || [], feedback: r.data.feedback || [] };
      unlocked = true;
      isDemo = false;
      return render();
    }
    if (r.status === 401) {
      unlocked = false;
      if (!refresh.warned) toast("The token was rejected");
      refresh.warned = true;
    }
  }
  const got = await getState();
  state = got.state;
  isDemo = got.demo;
  demoWhy = got.why;
  if (!isDemo) unlocked = false;
  else applyLocal();
  render();
}

async function decide(approvalId, decision) {
  const note = document.querySelector(`[data-note="${CSS.escape(approvalId)}"]`)?.value || "";
  if (decision === "rejected" && !confirm("Reject this batch? Its cards will not be printed.")) return;
  if (isDemo) {
    local.approvals[approvalId] = decision;
    toast(`Recorded data: batch ${decision} on this page only. Nothing was sent.`);
    return refresh();
  }
  const r = await adminCall("POST", "/api/admin/orbit/approve", { approvalId, decision, note });
  toast(r.ok ? `Batch ${decision}` : r.status === 401 ? "Admin token needed" : r.data.error || "That did not work");
  refresh();
}

function showExport(d, ok) {
  for (const u of blobs.splice(0)) URL.revokeObjectURL(u);
  const held = (d.held || []).map((h) => `<p class="flag">Held: ${esc(h.cardId)}: ${esc(h.reason)}</p>`).join("");
  if (!ok) return ($("#exportBox").innerHTML = `<p class="flag">${esc(d.error || "The export did not work.")}</p>${held}`);
  let links = "";
  if (d.sheetHtml && d.csv !== undefined) {
    const sheet = URL.createObjectURL(new Blob([d.sheetHtml], { type: "text/html" }));
    const csv = URL.createObjectURL(new Blob([d.csv], { type: "text/csv" }));
    blobs.push(sheet, csv);
    links = `<div class="actions"><a class="btn solid" href="${sheet}" target="_blank" rel="noopener">Open the print sheet</a><a class="btn" href="${sheet}" download="orbit-print-sheet.html">Save the print sheet</a><a class="btn" href="${csv}" download="orbit-addresses.csv">Save the address list</a></div>`;
  }
  $("#exportBox").innerHTML = `<p class="lead">${esc(n0(d.cards))} card${d.cards === 1 ? "" : "s"} ready to print.</p><p class="note">${esc(d.note || "Print and post by hand: the app sends nothing.")}</p>${links}${(d.addresses || []).map((a) => `<p class="note"><b class="num">${esc(a.cardId)}</b> ${esc(a.recipient)}</p>`).join("")}${held}`;
}
async function exportNow() {
  if (isDemo) {
    const ready = state.cards.filter((c) => c.status === "approved");
    if (!ready.length) return showExport({ error: "Nothing can be exported: no card is in a batch approved by a person." }, false);
    local.exported = true;
    showExport({ cards: ready.length, note: "Recorded data: no file was written. With the real app, the print sheet and the address list appear here.", addresses: ready.map((c) => ({ cardId: c.code, recipient: `The owner or manager of the building at ${state.roofs.find((r) => r.id === c.roofId)?.address || "(no address)"}` })) }, true);
    return refresh();
  }
  $("#export").disabled = true;
  const r = await adminCall("POST", "/api/admin/orbit/export", {});
  if (r.status === 401) toast("Admin token needed");
  else showExport(r.data, r.ok);
  refresh();
}
async function kill() {
  const stop = !state.campaign.killed;
  if (stop && !confirm("Stop Orbit now? No model call and no step will run until you resume.")) return;
  if (isDemo) {
    local.killed = stop;
    toast(`Recorded data: ${stop ? "stopped" : "resumed"} on this page only. Nothing was sent.`);
    return refresh();
  }
  const r = await adminCall("POST", "/api/admin/orbit/control", { killed: stop });
  toast(r.ok ? (stop ? "Stopped" : state.campaign.notStarted ? "Started" : "Resumed") : r.status === 401 ? "Admin token needed" : r.data.error || "That did not work");
  refresh();
}

document.addEventListener("click", (ev) => {
  const t = ev.target.closest("[data-approve], [data-reject]");
  if (t) decide(t.dataset.approve || t.dataset.reject, t.dataset.approve ? "approved" : "rejected");
});
$("#saveToken").addEventListener("click", () => { setToken($("#token").value); $("#token").value = ""; refresh.warned = false; refresh(); });
$("#token").addEventListener("keydown", (ev) => { if (ev.key === "Enter") $("#saveToken").click(); });
$("#export").addEventListener("click", exportNow);
$("#kill").addEventListener("click", kill);

const feed = $("#feed");
const add = (e) => {
  if (e.kind === "system") return;
  feed.prepend(feedItem(e));
  while (feed.children.length > 200) feed.lastChild.remove();
};
await refresh();
if (isDemo) {
  for (const e of await demoEvents()) add(e);
  if (!FORCE_DEMO) setInterval(refresh, 15000); // the API may come up later
} else {
  let t;
  openStream((e) => { add(e); clearTimeout(t); t = setTimeout(refresh, 400); });
  setInterval(refresh, 8000);
}

// The box: ask the agent, or tell it where to look (ask-box.js). Its answers also reach the log.
mountAskBox($("#askBox"), { max: 5 });
