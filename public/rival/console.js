import { $, esc, hhmm, dayHhmm, api, onEvents, getToken, setToken } from "../common.js";

const toast = (m) => {
  const t = $("#toast");
  t.textContent = m;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2600);
};
const act = async (fn, ok) => {
  try {
    await fn();
    if (ok) toast(ok);
    refresh();
  } catch (e) {
    toast(e.status === 401 ? "Admin token needed" : e.message);
  }
};
const dur = (h) => (h === null ? "–" : `${Math.floor(h)}h ${String(Math.floor((h % 1) * 60)).padStart(2, "0")}m`);
const LABEL = { launch: "Publish the rival for real visitors", market_test: "Run the market test", payment_link: "Open pre-orders (payment link)", email_target: "Send the report to the target (a teammate sends it)" };

function render(a) {
  $("#tokenCard").hidden = true;
  $("#stage").textContent = `· stage: ${a.stage}${a.target ? ` · target: ${a.target.name}` : ""}`;
  $("#dot").className = `dot ${a.runner?.alive && !a.killed ? "on" : ""}`;
  $("#runner").textContent = a.killed ? "killed" : a.runner ? a.runner.status : "runner not started";
  $("#kill").textContent = a.killed ? "Resume" : "Kill switch";
  $("#kClock").textContent = dur(a.hours);
  $("#kSign").textContent = a.metrics.signups;
  $("#kVis").textContent = a.metrics.visits;
  $("#kPre").textContent = a.metrics.preorders;
  $("#kVotes").textContent = a.votes?.total ? `${a.votes.A} / ${a.votes.B}` : "–";
  $("#kCost").textContent = `€${a.spend.eur.toFixed(2)}`;
  $("#preview").href = a.build ? `/r/${a.build.slug}/?preview=1` : "#";
  $("#shortlist").innerHTML = a.stage === "awaiting_target" && a.shortlistFull.length
    ? a.shortlistFull.map((t, i) => `<div class="item"><div class="meta">score ${t.score} · ${esc(t.category)}</div><b>${esc(t.name)}</b> <a href="${esc(t.url)}" target="_blank" rel="noopener">site</a><br>${esc(t.product)}<br><span class="muted">${esc(t.why)}</span><div class="actions"><button class="btn ok" data-pick="${i}">Attack this one</button></div></div>`).join("")
    : a.target ? `<p><b>${esc(a.target.name)}</b> · ${esc(a.target.product || "")}</p>` : `<p class="empty">The scout hasn't proposed targets yet.</p>`;
  const pending = a.approvals.filter((x) => x.status === "pending");
  $("#approvals").innerHTML = pending.length
    ? pending.map((x) => `<div class="item"><div class="meta">${dayHhmm(x.createdAt)} · ${esc(x.reason)}</div><b>${esc(LABEL[x.action] || x.action)}</b><pre style="white-space:pre-wrap;font-size:12px">${esc(x.payload?.details || "")}</pre><input type="text" placeholder="note (optional)" data-note="${x.id}"><div class="actions"><button class="btn ok" data-approve="${x.id}">Approve</button><button class="btn no" data-reject="${x.id}">Reject</button></div></div>`).join("")
    : `<p class="empty">Nothing waiting.</p>`;
  $("#pain").innerHTML = a.painMapFull ? `<p class="muted">${a.painMapFull.reviewedCount} reviews read</p>${a.painMapFull.complaints.slice(0, 6).map((c) => `<div class="item"><b>${esc(c.theme)}</b> · ${c.count}× · ${c.severity}<br>${c.quotes.map((q) => `<span class="muted">“${esc(q.text)}” <a href="${esc(q.url)}" target="_blank" rel="noopener">source</a></span>`).join("<br>")}</div>`).join("")}` : `<p class="empty">–</p>`;
  $("#rival").innerHTML = a.strategy ? `<div class="strategy">${esc(a.strategy.name)}: ${esc(a.strategy.tagline)}</div><p>${esc(a.strategy.price)} · wedge: ${esc(a.strategy.wedge)}</p><ul>${a.strategy.features.map((f) => `<li><b>${esc(f.title)}</b>: fixes “${esc(f.fixes)}”</li>`).join("")}</ul>${a.build ? `<p class="muted">Build: ${a.build.ok ? "all checks passed" : `needs work: ${esc((a.build.problems || [])[0] || "")}`} · ${esc((a.build.files || []).join(", "))}</p>` : ""}${a.market ? `<p class="muted">Market plan: ${a.market.variants.length} messages, budget €${a.market.budgetEur}</p>` : ""}` : `<p class="empty">–</p>`;
  $("#reportBox").innerHTML = a.report ? `<pre style="white-space:pre-wrap;font-size:12.5px">${esc(a.report.reportMarkdown)}</pre><p class="muted">Email draft: ${esc(a.report.emailSubject)}</p>` : `<p class="empty">Not written yet.</p>`;
  $("#setup").innerHTML = `Public URL: ${esc(a.publicUrl)}<br>Payment link: ${a.paymentLinkConfigured ? "configured" : "not set (sign-ups only)"}<br>Sign-ups stored locally: ${a.signups}`;
}

async function refresh() {
  if (!getToken()) return;
  try {
    render(await api("/api/admin/state", { admin: true }));
  } catch (e) {
    if (e.status === 401) ($("#tokenCard").hidden = false), toast("Token rejected");
  }
}
document.addEventListener("click", (ev) => {
  const t = ev.target;
  if (t.dataset.pick) act(() => api("/api/admin/pick", { method: "POST", admin: true, body: { index: Number(t.dataset.pick) } }), "Target picked: the clock starts");
  if (t.dataset.approve || t.dataset.reject) {
    const id = t.dataset.approve || t.dataset.reject;
    act(() => api("/api/admin/decision", { method: "POST", admin: true, body: { approvalId: id, decision: t.dataset.approve ? "approved" : "rejected", note: document.querySelector(`[data-note="${id}"]`)?.value || "" } }), "Recorded");
  }
});
$("#saveToken").addEventListener("click", () => (setToken($("#token").value), refresh()));
$("#report").addEventListener("click", () => act(() => api("/api/admin/request", { method: "POST", admin: true, body: { report: true } }), "Report requested"));
$("#reveal").addEventListener("click", () => act(() => api("/api/admin/reveal", { method: "POST", admin: true, body: { revealed: true } }), "Revealed on the war room"));
$("#kill").addEventListener("click", () => {
  const on = $("#kill").textContent === "Kill switch";
  if (on && !confirm("Stop Rival now?")) return;
  act(() => api("/api/admin/control", { method: "POST", admin: true, body: { killed: on } }), on ? "Stopped" : "Resumed");
});
const feed = $("#feed");
onEvents((e) => {
  const li = document.createElement("li");
  li.innerHTML = `<span class="t">${hhmm(e.ts)}</span><span class="i">›</span><span><span class="who">${esc(e.actor)}</span>${esc(e.summary)}</span>`;
  feed.prepend(li);
  while (feed.children.length > 200) feed.lastChild.remove();
  refresh();
});
refresh();
setInterval(refresh, 8000);
