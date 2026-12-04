// Projector view. Live by default; ?replay=1 replays the log (?speed=N, default 900x).
import { $, esc, hhmm, dayHhmm, api, onEvents, ICON, tone, isNoise } from "./common.js";

const params = new URLSearchParams(location.search);
const REPLAY = params.has("replay");
const SPEED = Number(params.get("speed")) || 900;

const money = (obj) => {
  const parts = Object.entries(obj || {}).filter(([, v]) => v > 0).map(([cur, v]) => `${cur === "EUR" ? "€" : cur === "USD" ? "$" : `${cur} `}${Math.round(v).toLocaleString("en-US")}`);
  return parts.length ? parts.join(" + ") : "€0";
};
const dur = (h) => (h === null || h === undefined ? "–" : h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `${h.toFixed(h < 10 ? 1 : 0)} h` : `${(h / 24).toFixed(1)} days`);
const VERDICT = { pay_ok: "cleared", hold: "held", block: "blocked" };

function renderState(s) {
  $("#mode").className = `pill ${s.mock ? "mock" : s.dryRun ? "dry" : "live"}`;
  $("#mode").textContent = s.mock ? "rehearsal" : s.dryRun ? "dry run" : "live";
  $("#tagline").textContent = `the AI security officer of ${s.company}, a company with no security team`;
  const r = s.runner;
  $("#dot").className = `dot ${r?.alive && !s.killed ? "on" : ""}`;
  $("#runner").textContent = s.killed ? "stopped by the team" : !r ? "not started" : !r.alive ? "offline" : r.status === "working" ? `working · cycle ${r.cycle}` : r.nextCycleAt ? `watching · next full check ${hhmm(r.nextCycleAt)}` : r.status;
  if (REPLAY) return;
  const p = s.posture;
  // Before any new CISA alert arrives on duty, show Vigía's own detection-to-plan time.
  const onDuty = p.medianHoursKevToPlan !== null;
  $("#ourWindow").textContent = onDuty ? dur(p.medianHoursKevToPlan) : dur(p.medianMinutesDetectToPlan === null ? null : p.medianMinutesDetectToPlan / 60);
  $("#ourWindow").nextElementSibling.textContent = onDuty ? `from CISA's alert to Vigía's fix plan (${p.newAlertsOnDuty} alert${p.newAlertsOnDuty === 1 ? "" : "s"} since it went on duty)` : "from detection to a fix plan ready for approval";
  $("#sOpen").textContent = p.openExploited;
  $("#sAssets").textContent = `${p.affectedAssets}/${p.assets}`;
  $("#sFixed").textContent = p.fixedOrClosed;
  $("#exposure").innerHTML = s.exposure.length
    ? s.exposure.slice(0, 6).map((t) => `<div class="row"><div><div class="name">${esc(t.name)}</div><div class="sub">${esc(t.current)} → ${esc(t.target || "vendor fix")} · ${t.exploited} exploited${t.ransomware ? " · ransomware" : ""}</div></div><span class="tag ${t.plan ? (t.priority || "p2").toLowerCase() : "muted"}">${t.plan ? `${t.priority} plan ${t.plan.replace("_", " ")}` : "analysing"}</span></div>`).join("")
    : `<div class="muted">No open exploited exposure.</div>`;
  const pay = s.payments;
  $("#stopped").textContent = money(pay.stopped);
  $("#pCleared").textContent = pay.cleared;
  $("#pHeld").textContent = pay.held;
  $("#pBlocked").textContent = pay.blocked;
  $("#checks").innerHTML = pay.recent.slice(0, 4).map((c) => `<div class="row"><div><div class="name">${esc(c.vendor)} ${c.amount ? `· ${c.currency === "EUR" ? "€" : "$"}${Math.round(c.amount).toLocaleString("en-US")}` : ""}</div><div class="sub">${esc(c.headline || "")}</div></div><span class="tag ${c.verdict}">${VERDICT[c.verdict]}</span></div>`).join("");
  $("#brief").innerHTML = s.briefing ? `<b>${esc(s.briefing.headline)}</b><p>${esc(s.briefing.text)}</p><p class="muted" style="margin-top:.4em">${dayHhmm(s.briefing.at)}</p>` : "<b>No briefing yet.</b>";
}

function renderClass(c) {
  $("#cChecks").textContent = c.checks;
  $("#cExposed").textContent = c.exposedDevices;
  $("#aTotal").textContent = c.attacks;
  $("#aBlocked").textContent = c.blocked;
  $("#aHeld").textContent = c.held;
  $("#aCleared").textContent = c.cleared;
}

const feed = $("#feed");
function push(e) {
  if (isNoise(e) || e.type === "tool") return;
  const li = document.createElement("li");
  li.className = e.type === "payment_check" ? (e.data?.verdict === "pay_ok" ? "money" : "guard") : e.type === "finding" ? "guard" : tone(e);
  li.innerHTML = `<span class="t">${hhmm(e.ts)}</span><span class="i">${ICON[e.type] || "·"}</span><span><span class="who">${esc(e.actor)}</span>${esc(e.summary)}</span>`;
  feed.prepend(li);
  while (feed.children.length > 40) feed.lastChild.remove();
}

async function refresh() {
  try {
    renderState(await api("/api/state"));
    renderClass(await api("/api/class"));
  } catch {}
}

async function replay() {
  $("#replayBar").hidden = false;
  $("#replayLabel").hidden = false;
  const { events } = await api("/api/events?limit=5000");
  const list = events.filter((e) => !isNoise(e) && e.type !== "tool");
  if (!list.length) return;
  const t0 = Date.parse(list[0].ts);
  const t1 = Date.parse(list.at(-1).ts);
  let k = 0;
  const started = performance.now();
  const frame = () => {
    const virtual = t0 + (performance.now() - started) * SPEED;
    while (k < list.length && Date.parse(list[k].ts) <= virtual) push(list[k++]);
    $("#replayBar i").style.width = `${Math.min(100, ((virtual - t0) / Math.max(1, t1 - t0)) * 100)}%`;
    $("#replayLabel").textContent = k < list.length ? dayHhmm(new Date(Math.min(virtual, t1)).toISOString()) : "end of replay";
    if (k < list.length) requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

refresh();
setInterval(refresh, 4000);
if (REPLAY) replay();
else
  onEvents((e) => {
    push(e);
    if (["payment_check", "finding", "plan", "briefing", "approval", "fixed", "scan", "device_check", "attack_submitted"].includes(e.type)) refresh();
  });
