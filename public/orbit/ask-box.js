// The box where a person asks the agent, or tells it where to look: on the projector and the desk.
// Code judges the words first (ask-rules.js, the same file the server runs): a refusal is shown at
// once with its reason. The rest goes to the server, which only appends it to its own file; the
// runner gives it to the agent, and the answer comes back through the register.
// On the public copy, and on sample data, no agent stands behind the page: refusals are still
// decided here by the same code, and the answers shown are ones the live agent gave, recorded.
import { esc, getToken } from "../common.js";
import { askVerdict, refusalLine, ASK_MAX } from "./ask-rules.js";
import { STATIC_COPY, FORCE_DEMO, LIVE_NAME } from "./lib.js";

// The suggestions are questions the live agent was asked: on the public copy each opens its recorded answer.
const TRY = ["What are you doing right now?", "Why did you choose the roof in Constantí?", "Look around Martorell", "Look around Lyon", "Approve the batch and post the cards"];
const fold = (s) => String(s ?? "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const hhmm = (iso) => {
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "";
};
const STATUS = {
  waiting: "Waiting for the agent",
  answered: "Answered by the agent",
  refused: "Refused by code · no model read it",
  held: "Held back by code",
  stopped: "Not answered · the team pressed stop",
  failed: "Not answered",
  recorded: "Recorded from the live agent",
};
const OUTCOME = {
  answered: "answered",
  refused: "refused by code, no model read it",
  held: "held back by code",
  offline: "No agent behind this copy",
};

// The words of the questions this browser asked: the server shows a visitor's words to nobody else.
const MINE = new Map();
try {
  for (const [k, v] of JSON.parse(sessionStorage.getItem("orbitMyAsks") || "[]")) MINE.set(k, v);
} catch {}
const remember = (id, text) => {
  MINE.set(id, text);
  try {
    sessionStorage.setItem("orbitMyAsks", JSON.stringify([...MINE].slice(-20)));
  } catch {}
};

function item(a) {
  const meta = [STATUS[a.status] || a.status, a.status === "recorded" && OUTCOME[a.outcome] ? OUTCOME[a.outcome] : "", a.status === "recorded" ? "" : a.answeredAt ? hhmm(a.answeredAt) : a.at ? hhmm(a.at) : "", Number(a.usd) > 0 ? `model cost USD ${Number(a.usd).toFixed(3)}` : "", a.when || ""].filter(Boolean).join(" · ");
  const tone = ["refused", "held", "failed", "stopped"].includes(a.status) || ["refused", "held"].includes(a.outcome) ? "guard" : a.status === "waiting" ? "wait" : "";
  return `<li class="ask ${tone}" data-id="${esc(a.id || "")}">
    <p class="q${a.text || MINE.has(a.id) ? "" : " hidden-q"}">${esc(a.text || (a.visitor ? MINE.get(a.id) || "A visitor's question: only the person who asked sees its words." : ""))}</p>
    ${a.answer ? `<p class="a">${esc(a.answer)}</p>` : ""}
    ${a.trail?.length ? `<ul class="trail">${a.trail.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}
    <p class="meta">${a.status === "waiting" ? '<i class="dot on"></i>' : ""}${esc(meta)}</p>
  </li>`;
}

export function mountAskBox(root, { onAnswer = () => {}, max = 6 } = {}) {
  const offline = STATIC_COPY || FORCE_DEMO;
  root.classList.add("askbox");
  root.innerHTML = `
    <form class="askform" autocomplete="off">
      <label class="label" for="askText">Ask the agent</label>
      <div class="askrow"><input id="askText" name="q" maxlength="${ASK_MAX}" placeholder="A question, or a town in Catalonia to send it to"><button class="btn solid" type="submit">Ask</button></div>
      <p class="note askhint">It answers from its own record. Name a town or an industrial area and it goes there, if OpenStreetMap knows the place and its roofs can be read. Code refuses approving, sending, budget changes and owners' names before any model reads them.</p>
      <p class="asktry"><span class="label">Try</span>${TRY.map((t) => `<button type="button" class="linkbtn" data-q="${esc(t)}">${esc(t)}</button>`).join("")}</p>
    </form>
    <p class="note askstate" hidden></p>
    <ol class="asklist" aria-live="polite"></ol>`;
  const input = root.querySelector("#askText");
  const list = root.querySelector(".asklist");
  const note = root.querySelector(".askstate");
  let asks = [], local = [], recorded = null, timer = null, known = new Map(), publicAsk = null;
  const say = (m) => ((note.hidden = !m), (note.textContent = m || ""));
  const paint = () => {
    const all = [...local, ...asks].sort((a, b) => String(b.at || "").localeCompare(String(a.at || ""))).slice(0, max);
    list.innerHTML = all.map(item).join("") || "";
  };
  const loadRecorded = async () => {
    if (recorded) return recorded;
    try {
      const r = await fetch("/assets/orbit/asks-recorded.json", { headers: { accept: "application/json" } });
      recorded = r.ok ? (await r.json()).asks || [] : [];
    } catch {
      recorded = [];
    }
    return recorded;
  };
  // Live: the server's list of questions and answers, more often while one waits.
  const poll = async () => {
    clearTimeout(timer);
    try {
      const r = await fetch("/api/orbit/asks", { headers: { accept: "application/json" } });
      if (r.ok) {
        const got = await r.json();
        asks = got.asks || [];
        // A host where anyone may ask (ORBIT_PUBLIC_ASK): no admin key needed, a visitor's own caps.
        if (got.publicAsk && !publicAsk) root.querySelector(".askhint").textContent += ` Anyone may ask here: each answer costs about one or two US cents of model time, so a visitor gets ${got.perDay || "a few"} a day.`;
        publicAsk = !!got.publicAsk;
        for (const a of asks) {
          const was = known.get(a.id);
          if (was === "waiting" && a.status !== "waiting") onAnswer(a);
          known.set(a.id, a.status);
        }
        local = local.filter((l) => !asks.some((a) => a.id === l.id));
        say(asks.some((a) => a.status === "waiting") && got.runnerAlive === false ? "The runner is not running: the agent answers once it runs (npm run orbit)." : "");
        paint();
      }
    } catch {}
    timer = setTimeout(poll, asks.some((a) => a.status === "waiting") ? 2000 : 10000);
  };
  const ask = async (text) => {
    const v = askVerdict(text);
    const at = new Date().toISOString();
    // Without a server to ask (the public copy, sample data, or no admin key yet), a refusal is decided
    // here, by the same code the server runs. With one, the server decides and logs it publicly.
    if (!offline && publicAsk === null) await poll();
    const open = !getToken() && publicAsk;
    if (!v.ok && (offline || (!getToken() && !open) || v.code === "empty")) {
      local.unshift({ id: `local-${Date.now()}`, at, text: text.slice(0, ASK_MAX) || "(empty)", status: "refused", answer: refusalLine(v), when: "decided on this page, by the same code as the server" });
      paint();
      return;
    }
    if (offline) {
      const rec = await loadRecorded();
      const same = rec.find((r) => fold(r.text) === fold(text));
      if (same) local.unshift({ ...same, id: `rec-${Date.now()}`, at, status: "recorded", when: `asked live on ${same.day || "4 Dec 2026"}` });
      else {
        local.unshift({ id: `off-${Date.now()}`, at, text, status: "offline", answer: `${STATIC_COPY ? `This public copy has no agent behind it. The live system, where the team runs the agent, is at ${LIVE_NAME}.` : "Sample data has no agent behind it: on the live campaign the agent answers in a few seconds."} ${rec.length ? "Below, questions it answered live, recorded." : ""}`.trim() });
        for (const r of rec.slice(0, 4).reverse()) if (!local.some((l) => l.text === r.text)) local.push({ ...r, id: `rec-${r.text}`, at: "0", status: "recorded", when: `asked live on ${r.day || "4 Dec 2026"}` });
      }
      paint();
      return;
    }
    if (!getToken() && !open) {
      say("Unlock the desk with the admin key first: the agent's answers cost money.");
      return;
    }
    try {
      const r = open
        ? await fetch("/api/orbit/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) })
        : await fetch("/api/admin/orbit/ask", { method: "POST", headers: { "content-type": "application/json", "x-admin-token": getToken() }, body: JSON.stringify({ text }) });
      const got = await r.json().catch(() => ({}));
      if (r.status === 401) return say("Unlock the desk with the admin key first: the agent's answers cost money.");
      if (!r.ok) return say(got.error || "The question was not taken.");
      if (got.id) remember(got.id, text);
      local.unshift({ id: got.id, at, text, status: got.status, answer: got.answer || "" });
      known.set(got.id, got.status);
      say(got.status === "waiting" && got.runnerAlive === false ? got.note : "");
      paint();
      poll();
    } catch {
      say("The server did not answer.");
    }
  };
  root.querySelector("form").addEventListener("submit", (e) => {
    e.preventDefault();
    const text = input.value.trim();
    input.value = "";
    ask(text);
  });
  for (const b of root.querySelectorAll("[data-q]")) b.addEventListener("click", () => ask(b.dataset.q));
  if (offline) loadRecorded().then((rec) => {
    if (!local.length) for (const r of rec.slice(0, 3)) local.push({ ...r, id: `rec-${r.text}`, at: r.at || "0", status: "recorded", when: `asked live on ${r.day || "4 Dec 2026"}` });
    paint();
  });
  else poll();
  return { focus: () => input.focus() };
}
