// The setup page: what a client needs to run the system on their own key. Unlock with the admin
// key, paste the Anthropic API key (the server checks it with Anthropic before it keeps it), check
// the public data sources, set the limits, start or stop the agent, start a new campaign.
// Every action goes through /api/admin/orbit/setup (src/orbit/http.js, src/orbit/setup.js). The
// page never holds the API key after it is sent: the field is emptied at once.
// On the public copy (no server) it says how to run the system instead.
import { $, esc, getToken, setToken } from "../common.js";
import { adminCall, STATIC_COPY, nd, clock, liveLink } from "./lib.js";

let status = null;
let busy = false;

const toast = (m) => {
  const t = $("#toast");
  t.textContent = m;
  t.classList.add("show");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => t.classList.remove("show"), 4200);
};
const kv = (rows) => rows.filter(Boolean).map(([k, v, cls = ""]) => `<dt>${esc(k)}</dt><dd class="${cls}">${v}</dd>`).join("");
const FROM = { setup: "this page", environment: "environment", default: "default", "environment (token)": "environment (token)" };
const usd = (n) => `$${nd(n, 2)}`;
const when = (iso) => (iso ? `${new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "Europe/Madrid" })} ${clock(iso)}` : "");

function setLocked(locked) {
  for (const el of document.querySelectorAll(".locked")) el.classList.toggle("is-locked", locked);
  for (const el of document.querySelectorAll(".locked button, .locked input")) el.disabled = locked;
  $("#tokenCard").hidden = !locked;
}

function renderKey(s) {
  const k = s.key;
  const check = k.check;
  $("#keyKv").innerHTML = kv([
    ["In force", k.present ? `${k.endsWith ? `<span class="num">sk-ant-…${esc(k.endsWith)}</span>` : "a token"} · ${esc(FROM[k.source] || k.source)}` : "none", k.present ? "" : "mark"],
    k.savedAt && ["Saved here", esc(when(k.savedAt))],
    ["Last check", check ? `${check.ok ? "passed" : "did not pass"} · ${esc(when(check.at))}` : k.present ? "not checked yet" : "–", check && !check.ok ? "mark" : ""],
    ["Models it calls", s.models.used.map((m) => `<span class="num">${esc(m)}</span>`).join("<br>")],
  ]);
  $("#keyNote").textContent = check?.note || (k.present ? "" : s.mode.mock ? "Rehearsal mode (MOCK_LLM=1): stand-in models, no key needed." : "No key yet: the screens run, the agent waits for one.");
  $("#checkKey").disabled = !k.present || busy;
  $("#removeKey").disabled = k.source !== "setup" || busy;
}

function renderSources(s) {
  const src = s.sources;
  if (!src) return;
  if (src.offline) {
    $("#sources").innerHTML = `<tbody><tr><td class="empty" colspan="4">${esc(src.note)}</td></tr></tbody>`;
    $("#sourcesNote").textContent = "";
    return;
  }
  $("#sources").innerHTML = `<thead><tr><th>Source</th><th>What the system reads there</th><th>Answer</th><th class="r">Time</th></tr></thead><tbody>${src.rows
    .map((r) => `<tr><td><b>${esc(r.name)}</b></td><td class="note">${esc(r.what)}</td><td class="${r.ok ? "" : "mark"}">${r.ok ? "answers" : esc(r.note)}</td><td class="r num">${esc(nd(r.ms / 1000, 1))} s</td></tr>`)
    .join("")}</tbody>`;
  $("#sourcesNote").textContent = `${src.note} Checked ${when(src.at)}.`;
}

function renderLimits(s) {
  const form = $("#limitsForm");
  // The form is drawn once and then only its sources are updated, so typing is never wiped.
  if (!form.dataset.drawn) {
    form.innerHTML = Object.entries(s.limits)
      .map(([k, l]) => `<label class="limit"><span class="label">${esc(l.label)}</span><input type="number" name="${esc(k)}" min="${l.min}" max="${l.max}" step="${l.step}" value="${l.value}" inputmode="decimal"><span class="note" data-src="${esc(k)}"></span></label>`)
      .join("");
    form.dataset.drawn = "1";
  }
  for (const [k, l] of Object.entries(s.limits)) {
    const src = form.querySelector(`[data-src="${k}"]`);
    if (src) src.textContent = `${FROM[l.source]}${l.source === "default" ? "" : ` · default ${l.default}`} · ${l.env}`;
    const input = form.querySelector(`[name="${k}"]`);
    if (input && document.activeElement !== input && !input.dataset.edited) input.value = l.value;
  }
  $("#publicAsk").checked = s.publicAsk.on;
  $("#publicAskNote").textContent = `${s.publicAsk.on ? "On" : "Off"} (${FROM[s.publicAsk.source]}). ${s.publicAsk.on ? "Anyone with the address may ask, within the daily cap above, and at most 3 a minute and 10 a day each. Code still refuses approving, sending, budgets, people and attempts to change the rules." : "Only someone with the admin key can ask, on the desk or the map."}`;
}

function renderAgent(s) {
  const a = s.agent;
  const r = a.runner;
  const state = !r?.alive ? "runner not running" : a.notStarted ? "not started" : a.killed ? "stopped" : "running";
  $("#agentKv").innerHTML = kv([
    ["Agent", esc(state), a.killed || !r?.alive ? "mark" : ""],
    ["Runner says", r ? esc(r.status || "–") : "nothing yet"],
    r && ["Last heartbeat", esc(when(r.at))],
    ["Data", s.mode.offline ? "recorded answers (offline rehearsal)" : "live public sources"],
    ["Models", s.mode.mock ? "stand-ins (rehearsal: no money)" : "Anthropic, on the key above"],
  ]);
  const label = a.killed ? "Start the agent" : "Stop the agent";
  for (const b of [$("#start"), $("#start2")]) {
    b.textContent = label;
    b.className = `btn ${a.killed ? "solid" : "stop"}`;
    b.disabled = busy || !getToken() || (a.killed && !a.ready);
    b.title = a.killed && !a.ready ? "Add the API key first" : "";
  }
}

function renderSide(s) {
  const c = s.campaign;
  $("#campaignKv").innerHTML = c
    ? kv([
        ["Campaign", `<span class="num">${esc(c.id)}</span>`],
        ["Stage", esc(c.stage.replace(/_/g, " "))],
        ["Started", esc(when(c.startedAt))],
        ["Industrial areas found", esc(c.places)],
        ["Places scanned", esc(c.scanned)],
        ["Buildings read", esc(c.roofs)],
        ["Roofs looked at", esc(c.looked)],
        ["Cards", esc(c.cards)],
        ["Batches waiting", esc(c.waiting), c.waiting ? "mark" : ""],
        c.mock && ["Made with", "stand-in models (rehearsal)"],
      ])
    : kv([["Campaign", "none yet: the agent starts one when it starts"]]);
  const cmd = s.command;
  $("#commandNote").textContent = cmd.pending ? `Waiting for the runner: new campaign asked ${when(cmd.pending.at)}.` : cmd.last ? `Last request (${when(cmd.last.doneAt)}): ${cmd.last.note}` : "";
  $("#confirmId").placeholder = c ? c.id : "no campaign in force";
  $("#newCampaign").disabled = busy || !!cmd.pending || !getToken();
  $("#archiveNote").textContent = s.archive.length ? `Archived: ${s.archive.join(", ")}.` : "";
  const sp = s.spend;
  const L = Object.fromEntries(Object.entries(s.limits).map(([k, l]) => [k, l.value]));
  $("#spendKv").innerHTML = kv([
    ["Spent on models", `${usd(sp.totalUsd)} of ${usd(L.budgetUsd)}`],
    ["Today", `${usd(sp.todayUsd)} of ${usd(L.dailyUsd)}`],
    ["Kept in reserve", usd(L.reserveUsd)],
    ["Left to spend", usd(sp.usableUsd), sp.usableUsd <= 0 ? "mark" : ""],
  ]);
  $("#modeKv").innerHTML = kv([
    ["Mode", s.mode.mock ? "rehearsal" : "real models"],
    ["Region", esc(s.mode.regions.join(", ") || "–")],
    ["Places a campaign", esc(s.mode.maxScans)],
    ["Looks a campaign", esc(s.mode.maxLooks)],
    ["Admin key from", s.mode.adminTokenFrom === "environment" ? "ADMIN_TOKEN" : "admin-token.txt"],
    ["Cards point to", s.mode.publicUrl ? esc(s.mode.publicUrl.replace(/^https?:\/\//, "")) : "this machine"],
  ]);
}

function render() {
  const s = status;
  $("#next").textContent = s.next.text;
  $("#nextNote").innerHTML = s.next.step === "desk" ? ' · <a href="/">open the desk</a>' : "";
  $("#dot").className = `dot ${s.agent.runner?.alive && !s.agent.killed ? "on" : ""}`;
  renderKey(s);
  renderSources(s);
  renderLimits(s);
  renderAgent(s);
  renderSide(s);
}

async function refresh() {
  if (!getToken()) {
    setLocked(true);
    $("#next").textContent = "Unlock with the admin key";
    return;
  }
  const r = await adminCall("GET", "/api/admin/orbit/setup");
  if (r.status === 401) {
    setLocked(true);
    $("#next").textContent = "The admin key was refused";
    if (!refresh.warned) toast("The admin key was refused");
    refresh.warned = true;
    return;
  }
  if (!r.ok) {
    $("#next").textContent = r.reachable ? r.data.error || "The server answered with an error" : "The server does not answer";
    return;
  }
  refresh.warned = false;
  setLocked(false);
  status = r.data;
  render();
}

// One action at a time; the page is redrawn from the server's answer.
async function act(fn) {
  if (busy) return;
  busy = true;
  document.body.classList.add("busy");
  try {
    await fn();
  } finally {
    busy = false;
    document.body.classList.remove("busy");
    await refresh();
  }
}
const fail = (r) => toast(r.status === 401 ? "The admin key was refused" : r.data?.error || (r.reachable ? "That did not work" : "The server does not answer"));

$("#saveToken").addEventListener("click", () => {
  setToken($("#token").value);
  $("#token").value = "";
  refresh();
});
$("#token").addEventListener("keydown", (ev) => ev.key === "Enter" && $("#saveToken").click());

$("#saveKey").addEventListener("click", () =>
  act(async () => {
    const key = $("#apikey").value.trim();
    $("#apikey").value = ""; // the page keeps nothing
    if (!key) return toast("Paste the key first");
    toast("Checking the key with Anthropic…");
    const r = await adminCall("POST", "/api/admin/orbit/setup/key", { key });
    if (r.ok) toast(`Key saved. ${r.data.check.note}`);
    else fail(r);
  }),
);
$("#apikey").addEventListener("keydown", (ev) => ev.key === "Enter" && $("#saveKey").click());
$("#checkKey").addEventListener("click", () =>
  act(async () => {
    const r = await adminCall("POST", "/api/admin/orbit/setup/key/check", {});
    r.ok ? toast(r.data.check.note) : fail(r);
  }),
);
$("#removeKey").addEventListener("click", () =>
  act(async () => {
    if (!confirm("Remove the key saved on this page? The agent stops calling models until a key is back.")) return;
    const r = await adminCall("DELETE", "/api/admin/orbit/setup/key");
    r.ok ? toast(r.data.note) : fail(r);
  }),
);
$("#checkSources").addEventListener("click", () =>
  act(async () => {
    $("#sourcesNote").textContent = "Asking each source…";
    const r = await adminCall("POST", "/api/admin/orbit/setup/sources", {});
    r.ok ? toast(r.data.note) : fail(r);
  }),
);
$("#limitsForm").addEventListener("input", (ev) => {
  if (ev.target.name) ev.target.dataset.edited = "1";
  $("#limitsError").hidden = true;
});
$("#saveLimits").addEventListener("click", () =>
  act(async () => {
    const limits = {};
    for (const input of $("#limitsForm").querySelectorAll("input[name]")) if (input.dataset.edited) limits[input.name] = Number(input.value);
    if (!Object.keys(limits).length) return toast("Nothing changed");
    const r = await adminCall("POST", "/api/admin/orbit/setup/limits", { limits });
    if (r.ok) {
      for (const input of $("#limitsForm").querySelectorAll("input[name]")) delete input.dataset.edited;
      toast("Limits saved: in force now");
    } else {
      $("#limitsError").textContent = r.data?.error || "Not saved";
      $("#limitsError").hidden = false;
    }
  }),
);
$("#resetLimits").addEventListener("click", () =>
  act(async () => {
    if (!confirm("Forget the limits saved on this page? The environment's values, or the defaults, apply again.")) return;
    const r = await adminCall("POST", "/api/admin/orbit/setup/limits", { reset: Object.keys(status.limits) });
    if (r.ok) {
      for (const input of $("#limitsForm").querySelectorAll("input[name]")) delete input.dataset.edited;
      toast("Back to the environment and defaults");
    } else fail(r);
  }),
);
$("#publicAsk").addEventListener("change", (ev) =>
  act(async () => {
    const on = ev.target.checked;
    if (on && !confirm("Let anyone with the address ask the agent? Each answer costs money, within the daily cap.")) return;
    const r = await adminCall("POST", "/api/admin/orbit/setup/public-ask", { on });
    r.ok ? toast(on ? "Visitors may ask" : "Only the team may ask") : fail(r);
  }),
);
const startStop = () =>
  act(async () => {
    const start = !!status?.agent.killed;
    if (!start && !confirm("Stop the agent now? No model call and no step runs until it is started again.")) return;
    const r = await adminCall("POST", "/api/admin/orbit/setup/start", { start });
    r.ok ? toast(start ? "Agent started" : "Agent stopped") : fail(r);
  });
$("#start").addEventListener("click", startStop);
$("#start2").addEventListener("click", startStop);
$("#newCampaign").addEventListener("click", () =>
  act(async () => {
    const id = status?.campaign?.id;
    const typed = $("#confirmId").value.trim();
    if (id && typed !== id) return toast(`Type ${id} to confirm`);
    const r = await adminCall("POST", "/api/admin/orbit/setup/new-campaign", { confirm: typed });
    if (r.ok) {
      $("#confirmId").value = "";
      toast(r.data.note);
    } else fail(r);
  }),
);

if (STATIC_COPY) {
  $("#selfhost").hidden = false;
  $("#live").hidden = true;
  $("#start").hidden = true;
  $("#next").textContent = "Public copy: nothing to set here";
  liveLink($("#liveNote"), "The live system, with the agent and its box, set up by the team:");
} else {
  await refresh();
  setInterval(() => !busy && document.visibilityState === "visible" && refresh(), 5000);
}
