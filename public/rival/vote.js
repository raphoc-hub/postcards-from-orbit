import { $, esc, api } from "../common.js";

let choice = null;
const card = (k, c) => `<div class="offer" data-k="${k}"><h2>Offer ${k}</h2><div class="p">${esc(c.price)}</div><p>${esc(c.promise)}</p><ul>${c.features.map((f) => `<li>${esc(f)}</li>`).join("")}</ul></div>`;

async function load() {
  try {
    const b = await api("/api/vote/cards");
    $("#cards").innerHTML = card("A", b.cards.A) + card("B", b.cards.B);
  } catch (e) {
    $("#cards").innerHTML = `<div class="note">${esc(e.message)}</div>`;
  }
}
document.addEventListener("click", (ev) => {
  const o = ev.target.closest(".offer");
  if (!o) return;
  choice = o.dataset.k;
  document.querySelectorAll(".offer").forEach((x) => x.classList.toggle("sel", x === o));
  $("#go").disabled = false;
});
$("#go").addEventListener("click", async () => {
  $("#go").disabled = true;
  try {
    const r = await api("/api/vote", { method: "POST", body: { choice, why: $("#why").value } });
    const v = r.results;
    $("#msg").innerHTML = `<div class="note ok">Thanks! The room so far: A ${v.total ? Math.round((100 * v.A) / v.total) : 0}% · B ${v.total ? Math.round((100 * v.B) / v.total) : 0}%. Watch the screen for the reveal.</div>`;
  } catch (e) {
    $("#msg").innerHTML = `<div class="note err">${esc(e.message)}</div>`;
  }
});
load();
