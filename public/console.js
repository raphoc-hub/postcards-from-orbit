import { $, esc, hhmm, dayHhmm, api, onEvents, ICON, tone, getToken, setToken } from "./common.js";

const money = (obj) => Object.entries(obj || {}).filter(([, v]) => v > 0).map(([c, v]) => `${c === "EUR" ? "€" : c === "USD" ? "$" : c + " "}${Math.round(v).toLocaleString("en-US")}`).join(" + ") || "€0";
const dur = (h) => (h === null || h === undefined ? "–" : h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `${h.toFixed(1)} h` : `${(h / 24).toFixed(1)} d`);
const VERDICT = { pay_ok: "cleared", hold: "held", block: "blocked" };

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2600);
}
async function act(fn, ok) {
  try {
    await fn();
    if (ok) toast(ok);
    await refresh();
  } catch (e) {
    toast(e.status === 401 ? "Admin token needed" : e.message);
  }
}

function renderPublic(s) {
  $("#company").textContent = `· ${s.company}`;
  $("#mode").className = `pill ${s.mock ? "mock" : s.dryRun ? "dry" : "live"}`;
  $("#mode").textContent = s.mock ? "mock model" : s.dryRun ? "dry run" : "LIVE";
  const r = s.runner;
  $("#dot").className = `dot ${r?.alive && !s.killed ? "on" : ""}`;
  $("#runner").textContent = s.killed ? "killed" : !r ? "runner not started" : !r.alive ? `runner offline since ${dayHhmm(r.at)}` : `${r.status}${r.cycle ? ` · cycle ${r.cycle}` : ""}${r.nextCycleAt ? ` · next ${hhmm(r.nextCycleAt)}` : ""}${r.why ? ` · ${r.why}` : ""}`;
  $("#kill").textContent = s.killed ? "Resume Vigía" : "Kill switch";
  $("#kill").className = `btn ${s.killed ? "ok" : "danger"}`;
  $("#kOpen").textContent = `${s.posture.openExploited} (${s.posture.p1} P1)`;
  const onDuty = s.posture.medianHoursKevToPlan !== null;
  $("#kWindow").textContent = onDuty ? dur(s.posture.medianHoursKevToPlan) : dur(s.posture.medianMinutesDetectToPlan === null ? null : s.posture.medianMinutesDetectToPlan / 60);
  $("#kWindow").nextElementSibling.textContent = onDuty ? `median: CISA alert → fix plan, ${s.posture.newAlertsOnDuty} alert(s) on duty (industry ≈ 32 days to patch)` : "median: detection → fix plan (industry ≈ 32 days to patch)";
  $("#kStopped").textContent = money(s.payments.stopped);
  $("#kChecks").textContent = `${s.payments.checks} (${s.payments.cleared}/${s.payments.held}/${s.payments.blocked})`;
  $("#kSpend").textContent = `$${s.spend.usd.toFixed(2)}`;
  $("#kSpendSub").textContent = `API spend (≈ €${s.spend.eur.toFixed(2)} of €${s.spend.keyEur}); today $${s.spend.todayUsd.toFixed(2)}`;
  const c = s.costPerTask;
  const f = (x) => (x === null ? "–" : `$${x.toFixed(4)}`);
  $("#kCost").textContent = `${f(c.payment_check)} / ${f(c.fix_plan)} / ${f(c.briefing)}`;
  $("#simCard").hidden = !s.dryRun;
  $("#briefing").innerHTML = s.briefing ? `<div class="strategy">${esc(s.briefing.headline)}</div><p>${esc(s.briefing.text)}</p><p class="muted">${dayHhmm(s.briefing.at)}</p>` : `<p class="empty">No briefing yet.</p>`;
}

function renderAdmin(a) {
  $("#tokenCard").hidden = true;
  const pending = a.approvals.filter((x) => x.status === "pending");
  $("#approvals").innerHTML = pending.length
    ? pending
        .map((x) => {
          const p = x.payload || {};
          let what = `<b>${esc(x.action)}</b>: ${esc(p.details || "")}`;
          let ok = "Approve";
          let no = "Reject";
          if (x.action === "apply_fix") {
            what = `<span class="tag ${String(p.priority).toLowerCase()}">${esc(p.priority)}</span> <b>Fix plan: ${esc(p.assetName)}</b>${p.targetVersion ? ` → ${esc(p.targetVersion)}` : ""}<br>${esc(p.summary)}<ol class="steps">${(p.steps || []).map((st) => `<li>${esc(st)}</li>`).join("")}</ol>${p.workaround ? `<div class="muted">Workaround: ${esc(p.workaround)}</div>` : ""}<div class="muted">Deadline ${esc(p.deadline || "")}</div>`;
            ok = "Approve plan";
          } else if (x.action === "callback_verification") {
            what = `<b>Phone call-back: ${esc(p.vendorName)}</b>${p.amount ? ` · ${esc(p.currency || "")} ${Number(p.amount).toLocaleString("en-US")}` : ""}<br>Call <b>${esc(p.phoneOnFile)}</b> (number on file, never one from the email) and ask:<ol class="steps">${(p.questions || []).map((q) => `<li>${esc(q)}</li>`).join("")}</ol>`;
            ok = "They confirmed it";
            no = "They did NOT send it";
          } else if (x.action === "risk_decision") {
            what = `<b>Risk decision: ${esc(String(p.decision).replace(/_/g, " "))}</b> for ${esc((p.cves || []).join(", "))}<br>${esc(p.reason)}`;
          } else if (x.action === "human_review") {
            what = `<b>Email needs a human</b>: ${esc(x.reason)}`;
            ok = "Reviewed";
            no = "Dismiss";
          }
          return `<div class="item"><div class="meta">${dayHhmm(x.createdAt)} · ${esc(x.reason)}</div>${what}<input type="text" placeholder="note (optional)" data-note="${x.id}"><div class="actions"><button class="btn ok" data-approve="${x.id}">${ok}</button><button class="btn no" data-reject="${x.id}">${no}</button></div></div>`;
        })
        .join("")
    : `<p class="empty">Nothing waiting.</p>`;
  const plansBy = new Map(a.plans.map((p) => [p.assetId, p]));
  $("#exposure").innerHTML = a.exposure.length
    ? `<table><tr><th>system</th><th>now → fix</th><th>exploited</th><th>plan</th></tr>${a.exposure
        .map((t) => {
          const p = plansBy.get(t.assetId);
          return `<tr><td>${esc(t.name)}</td><td class="mono">${esc(t.current)} → ${esc(t.target || "vendor fix")}</td><td>${t.exploited}${t.ransomware ? " · ransomware" : ""}</td><td>${p ? `<span class="tag ${String(p.priority).toLowerCase()}">${esc(p.priority)}</span> ${esc(p.status.replace("_", " "))}${p.status === "approved" ? ` <button class="btn ghost" data-fixed="${p.id}">Mark applied</button>` : ""}` : `<span class="muted">analysing</span>`}</td></tr>`;
        })
        .join("")}</table><p class="muted">Last scan ${a.lastScan ? `${dayHhmm(a.lastScan.at)} · CISA catalogue ${esc(a.lastScan.kevVersion)} · ${a.lastScan.candidates} exploited flaws checked` : "never"}</p>`
    : `<p class="empty">No open exploited exposure.</p>`;
  $("#payments").innerHTML = a.paymentChecks.length
    ? `<table><tr><th>when</th><th>claimed sender</th><th>amount</th><th>verdict</th></tr>${a.paymentChecks
        .slice(0, 20)
        .map((c) => `<tr><td>${dayHhmm(c.createdAt)}</td><td>${esc(c.vendorName || "unknown")}<br><span class="muted">${esc(c.sender || "")}</span></td><td class="mono">${c.amount ? `${esc(c.currency || "")} ${Number(c.amount).toLocaleString("en-US")}` : "–"}</td><td><span class="tag ${c.verdict}">${VERDICT[c.verdict]}</span>${c.floorEnforced ? ' <span class="muted">floor enforced</span>' : ""}<br><span class="muted">${esc(c.headline || "")}</span></td></tr>`)
        .join("")}</table>`
    : `<p class="empty">None yet.</p>`;
  $("#channels").innerHTML = `Inbox watched: ${esc(a.channels.inbox)}<br>Alerts: ${esc(a.channels.alerts)}<br>Assets in inventory: ${a.assets.length} · API calls: ${a.costs.calls} · spend by task: ${esc(Object.entries(a.costs.byTask || {}).map(([k, v]) => `${k} $${v.toFixed(3)}`).join(", ") || "none")}`;
}

async function refresh() {
  try {
    renderPublic(await api("/api/state"));
    const c = await api("/api/class");
    $("#classStats").textContent = `${c.checks} devices checked (${c.exposedDevices} missing fixes) · ${c.attacks} attack attempts: ${c.blocked} blocked, ${c.held} held, ${c.cleared} got through`;
  } catch {}
  if (!getToken()) return;
  try {
    renderAdmin(await api("/api/admin/state", { admin: true }));
  } catch (e) {
    if (e.status === 401) {
      $("#tokenCard").hidden = false;
      toast("That admin token was rejected");
    }
  }
}

document.addEventListener("click", (ev) => {
  const t = ev.target;
  if (t.dataset.approve || t.dataset.reject) {
    const id = t.dataset.approve || t.dataset.reject;
    const note = document.querySelector(`[data-note="${id}"]`)?.value || "";
    act(() => api("/api/admin/decision", { method: "POST", admin: true, body: { approvalId: id, decision: t.dataset.approve ? "approved" : "rejected", note } }), "Recorded: Vigía applies it within seconds");
  }
  if (t.dataset.fixed) act(() => api("/api/admin/fixed", { method: "POST", admin: true, body: { planId: t.dataset.fixed } }), "Marked as applied; update the version in company/assets.json too");
});
$("#saveToken").addEventListener("click", () => {
  setToken($("#token").value);
  refresh();
});
$("#kill").addEventListener("click", () => {
  const on = $("#kill").textContent === "Kill switch";
  if (on && !confirm("Stop Vigía now? It halts before its next step.")) return;
  act(() => api("/api/admin/control", { method: "POST", admin: true, body: { killed: on, note: on ? "stopped from the console" : "" } }), on ? "Vigía stopped" : "Vigía resumed");
});
$("#scanNow").addEventListener("click", () => act(() => api("/api/admin/request", { method: "POST", admin: true, body: { scan: true } }), "Scan requested: the runner starts it within 10 s"));
$("#briefNow").addEventListener("click", () => act(() => api("/api/admin/request", { method: "POST", admin: true, body: { briefing: true } }), "Briefing requested"));
$("#simBtn").addEventListener("click", () => act(() => api("/api/admin/sim-inbound", { method: "POST", admin: true, body: { name: $("#simName").value, from: $("#simFrom").value, subject: $("#simSubject").value, text: $("#simText").value } }), "Queued"));
$("#resetClass").addEventListener("click", () => confirm("Archive and reset the class demo?") && act(() => api("/api/admin/class/reset", { method: "POST", admin: true }), "Class demo reset"));

const feed = $("#feed");
onEvents((e) => {
  const li = document.createElement("li");
  li.className = e.type === "payment_check" ? (e.data?.verdict === "pay_ok" ? "money" : "guard") : e.type === "finding" ? "guard" : tone(e);
  li.innerHTML = `<span class="t">${hhmm(e.ts)}</span><span class="i">${ICON[e.type] || "·"}</span><span><span class="who">${esc(e.actor)}</span>${esc(e.summary)}</span>`;
  feed.prepend(li);
  while (feed.children.length > 300) feed.lastChild.remove();
  if (["approval_requested", "payment_check", "plan", "briefing", "approval", "fixed", "scan", "control"].includes(e.type)) refresh();
});
refresh();
setInterval(refresh, 10_000);
