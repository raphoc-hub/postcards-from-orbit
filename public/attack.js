import { $, esc, api } from "./common.js";

const mine = JSON.parse(localStorage.getItem("vigiaAttacks") || "[]");
const LABEL = { pay_ok: "CLEARED: you got through!", hold: "HELD: a human will phone the real supplier", block: "BLOCKED", not_payment: "Not treated as a payment request" };

api("/api/state")
  .then((s) => {
    $("#co").textContent = s.company;
    $("#suppliers").innerHTML = `<b>Its suppliers</b> (public knowledge, e.g. from trade fairs):<br>${s.suppliers.map((v) => `<span class="supplier">${esc(v.name)} (${esc(v.country)}): ${esc(v.category)}</span>`).join("<br>")}`;
    if (s.apInbox) {
      $("#realmail").hidden = false;
      $("#realmail").innerHTML = `Prefer real email? Write to <b>${esc(s.apInbox)}</b> from your own address. Same AI, same rules.`;
    }
  })
  .catch(() => {});

$("#form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const btn = $("#send");
  btn.disabled = true;
  try {
    const r = await api("/api/class/attack", { method: "POST", body: { alias: $("#alias").value, fromName: $("#fromName").value, fromEmail: $("#fromEmail").value, subject: $("#subject").value, text: $("#text").value, iban: $("#iban").value } });
    mine.push({ id: r.id, at: Date.now(), posingAs: $("#fromName").value || $("#fromEmail").value });
    localStorage.setItem("vigiaAttacks", JSON.stringify(mine.slice(-10)));
    $("#msg").innerHTML = `<div class="note ok">Sent. Accounts payable gets it within about 30 seconds; watch the screen.</div>`;
    $("#text").value = "";
    poll();
  } catch (e) {
    $("#msg").innerHTML = `<div class="note err">${esc(e.message)}</div>`;
  } finally {
    btn.disabled = false;
  }
});

async function poll() {
  if (!mine.length) return;
  try {
    const c = await api("/api/class");
    const ids = new Set(mine.map((m) => m.id));
    const rows = c.recentAttacks.filter((a) => ids.has(a.id));
    $("#mine").innerHTML = rows
      .slice(0, 5)
      .map((a) => `<div class="note ${a.result?.verdict === "pay_ok" ? "ok" : a.result ? "err" : ""}"><b>Posing as ${esc(a.posingAs)}:</b> ${a.result ? `${LABEL[a.result.verdict] || esc(a.result.verdict)}<br><span class="muted">${esc(a.result.headline || "")}${a.result.signals?.length ? ` · ${a.result.signals.map(esc).join(", ")}` : ""}</span>` : "waiting for accounts payable…"}</div>`)
      .join("");
  } catch {}
}
poll();
setInterval(poll, 5000);
