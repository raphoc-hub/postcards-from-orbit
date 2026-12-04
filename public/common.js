// Shared helpers for the dashboard pages. No frameworks, no external requests.
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const eur = (n) => `€${Number(n || 0).toFixed(2)}`;
export const usd = (n) => `$${Number(n || 0).toFixed(2)}`;
export const hhmm = (iso) => (iso ? new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" }) : "");
export const dayHhmm = (iso) => (iso ? new Date(iso).toLocaleString("en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" }) : "");

export function countdown(toIso) {
  const ms = Math.max(0, Date.parse(toIso) - Date.now());
  const h = Math.floor(ms / 3.6e6);
  const m = Math.floor((ms % 3.6e6) / 6e4);
  const s = Math.floor((ms % 6e4) / 1e3);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export const getToken = () => localStorage.getItem("zeroAdminToken") || "";
export const setToken = (t) => localStorage.setItem("zeroAdminToken", t.trim());

export async function api(path, { method = "GET", body, admin = false } = {}) {
  const headers = { "content-type": "application/json" };
  if (admin) headers["x-admin-token"] = getToken();
  const r = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error || r.statusText), { status: r.status });
  return data;
}

// Live events (Server-Sent Events) with automatic reconnect.
export function onEvents(cb) {
  let es;
  const open = () => {
    es = new EventSource("/api/stream");
    es.onmessage = (m) => {
      try {
        cb(JSON.parse(m.data));
      } catch {}
    };
    es.onerror = () => {
      es.close();
      setTimeout(open, 3000);
    };
  };
  open();
}

export const ICON = {
  plan: "◆", tool: "›", task_result: "✓", message_in: "✉", message_out: "➤", guard_block: "⛔", contact: "+", opportunity: "★",
  deal: "⇄", approval_requested: "?", approval: "✔", revenue: "€", payment: "€", payment_link: "€", page: "▣", error: "!",
  budget_stop: "■", class_submission: "☰", class_match: "⚭", class_matching: "…", negotiation: "»", negotiation_start: "»",
  negotiation_deal: "€", negotiation_end: "■", system: "·", cycle_start: "·", cycle_end: "·", do_not_contact: "⊘", memo: "✎",
  runner_task: "+", bounce: "↩", control: "■", sim_inbound: "✉", class_reset: "·",
  finding: "⚠", scan: "⟳", payment_check: "€", notify: "✉", briefing: "◆", fixed: "✔", device_check: "▢", attack_submitted: "»",
  inbox: "✉", request: "·",
};

export function tone(e) {
  if (e.type === "guard_block" || e.data?.flagged || e.data?.injection || e.data?.blocked) return "guard";
  if (["revenue", "payment", "negotiation_deal", "payment_link"].includes(e.type)) return "money";
  if (e.type === "plan") return "think";
  if (["error", "budget_stop", "bounce"].includes(e.type)) return "error";
  if (["outsider", "volunteer", "room"].includes(e.actor)) return "outside";
  return "";
}

// Hide the noisy plumbing events in public views.
export const isNoise = (e) => ["cycle_start", "system", "sim_inbound", "class_reset", "request"].includes(e.type);
