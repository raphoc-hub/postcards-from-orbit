import { $, esc, hhmm, api, onEvents } from "../common.js";

const STAGES = [["shortlist", "Scout"], ["awaiting_target", "Target"], ["recon", "Recon"], ["strategy", "Strategy"], ["build", "Build"], ["awaiting_launch", "Approve"], ["live", "Live"], ["reported", "Report"]];
const dur = (h) => (h === null ? "–" : `${String(Math.floor(h)).padStart(2, "0")}h ${String(Math.floor((h % 1) * 60)).padStart(2, "0")}m`);
let lastSlug = null;
let state = null;

function render(s) {
  state = s;
  $("#mode").className = `pill ${s.mock ? "mock" : "live"}`;
  $("#mode").textContent = s.mock ? "rehearsal" : "live";
  $("#dot").className = `dot ${s.runner?.alive && !s.killed ? "on" : ""}`;
  $("#runner").textContent = s.killed ? "stopped by the team" : s.runner ? s.runner.status : "not started";
  const idx = STAGES.findIndex(([k]) => k === s.stage);
  $("#stages").innerHTML = STAGES.map(([k, label], i) => `<span class="st ${i < idx ? "done" : i === idx ? "now" : ""}">${label}</span>`).join("");
  $("#tName").textContent = s.target?.name || "the target";
  $("#tagline").textContent = s.target ? `an AI is building a competitor to ${s.target.name}, live` : "the AI that builds your next competitor, before a real one does";
  $("#reviewed").textContent = s.painMap ? `from ${s.painMap.reviewedCount} public reviews` : "";
  if (s.painMap) $("#pains").innerHTML = s.painMap.complaints.slice(0, 4).map((c) => `<div class="row"><div><div class="name">${esc(c.theme)}</div><div class="sub">“${esc(c.quote)}”</div></div><span class="tag ${c.severity === "high" ? "block" : "hold"}">${c.count}×</span></div>`).join("");
  $("#offer").innerHTML = s.offer ? `<b>${esc(s.offer.price)}</b> · ${esc(s.offer.positioning)}` : "–";
  if (s.strategy) {
    $("#rName").textContent = s.strategy.name;
    $("#rTag").textContent = s.strategy.tagline;
    $("#rPrice").textContent = s.strategy.price;
  }
  if (s.rivalUrl && s.rivalUrl !== lastSlug) {
    lastSlug = s.rivalUrl;
    $("#preview").src = s.rivalUrl;
    $("#noPreview").hidden = true;
  }
  $("#mVisits").textContent = s.metrics.visits;
  $("#mSignups").textContent = s.metrics.signups;
  $("#mPre").textContent = s.metrics.preorders;
  const v = s.votes || { A: 0, B: 0, total: 0 };
  const pa = v.total ? Math.round((100 * v.A) / v.total) : 0;
  $("#vA").textContent = `${pa}%`;
  $("#vB").textContent = `${v.total ? 100 - pa : 0}%`;
  $("#vBar").style.width = `${pa}%`;
  $("#vTotal").textContent = `${v.total} vote${v.total === 1 ? "" : "s"}`;
  $("#lA").textContent = v.revealed ? (v.rivalIs === "A" ? `A · ${v.rivalName} (AI)` : `A · ${v.targetName}`) : "A";
  $("#lB").textContent = v.revealed ? (v.rivalIs === "B" ? `B · ${v.rivalName} (AI)` : `B · ${v.targetName}`) : "B";
  $("#cost").textContent = `€${s.spend.eur.toFixed(2)} of €${s.spend.keyEur}`;
  $("#costBar").style.width = `${Math.min(100, (100 * s.spend.eur) / s.spend.keyEur)}%`;
}

setInterval(() => state && ($("#clock").textContent = dur(state.hours === null ? null : state.hours + 0)), 1000);
const feed = $("#feed");
onEvents((e) => {
  if (["system", "tool"].includes(e.type)) return;
  const li = document.createElement("li");
  li.className = ["guard_block", "error"].includes(e.type) ? "guard" : ["signup", "preorder", "launch"].includes(e.type) ? "money" : ["strategy", "build"].includes(e.type) ? "think" : "";
  li.innerHTML = `<span class="t">${hhmm(e.ts)}</span><span class="i">›</span><span><span class="who">${esc(e.actor)}</span>${esc(e.summary)}</span>`;
  feed.prepend(li);
  while (feed.children.length > 12) feed.lastChild.remove();
});
const tick = async () => {
  try {
    render(await api("/api/state"));
  } catch {}
};
tick();
setInterval(tick, 3000);
