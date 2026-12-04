import { $, esc, api } from "./common.js";

// Best-effort detection; the user can correct anything before checking.
async function detect() {
  const ua = navigator.userAgent;
  const out = { browser: "", bver: "", os: "", over: "" };
  const ch = navigator.userAgentData;
  if (ch?.getHighEntropyValues) {
    try {
      const h = await ch.getHighEntropyValues(["fullVersionList", "platformVersion"]);
      const edge = h.fullVersionList?.find((b) => /Microsoft Edge/i.test(b.brand));
      const chrome = h.fullVersionList?.find((b) => /Google Chrome/i.test(b.brand));
      if (edge) Object.assign(out, { browser: "edge", bver: edge.version });
      else if (chrome) Object.assign(out, { browser: "chrome", bver: chrome.version });
      if (/mac/i.test(ch.platform || "") && h.platformVersion) Object.assign(out, { os: "macos", over: h.platformVersion });
    } catch {}
  }
  if (!out.browser) {
    const ff = ua.match(/Firefox\/([\d.]+)/);
    const crios = ua.match(/CriOS\/([\d.]+)/);
    const safari = !/Chrome|CriOS|FxiOS|Edg/.test(ua) && ua.match(/Version\/([\d.]+).*Safari/);
    if (ff) Object.assign(out, { browser: "firefox", bver: ff[1] });
    else if (crios) Object.assign(out, { browser: "chrome", bver: crios[1] });
    else if (safari) Object.assign(out, { browser: "safari", bver: safari[1] });
    else {
      const c = ua.match(/Chrome\/([\d.]+)/);
      if (c) Object.assign(out, { browser: "chrome", bver: c[1] });
    }
  }
  if (!out.os && /iPhone/.test(ua)) out.os = "ios";
  if (!out.os && /iPad/.test(ua)) out.os = "ipados";
  // On iOS, Safari's version follows the system version (26.1 on iOS 26.1).
  if ((out.os === "ios" || out.os === "ipados") && out.browser === "safari") out.over = out.bver;
  return out;
}

detect().then((d) => {
  $("#browser").value = d.browser;
  $("#bver").value = d.bver;
  $("#os").value = d.os;
  $("#over").value = d.over;
});

$("#go").addEventListener("click", async () => {
  const btn = $("#go");
  btn.disabled = true;
  $("#out").innerHTML = `<div class="note">Checking against the CISA list of actively exploited flaws…</div>`;
  try {
    const r = await api("/api/class/check", { method: "POST", body: { browser: { name: $("#browser").value, version: $("#bver").value }, os: { name: $("#os").value, version: $("#over").value } } });
    const lines = r.parts.map((p) => `<li><b>${esc(p.label)} ${esc(p.version)}</b>: ${p.exposed.length ? `missing fixes for <b>${p.exposed.length}</b> actively exploited flaw${p.exposed.length > 1 ? "s" : ""} (${p.exposed.slice(0, 3).map((e) => esc(e.cve)).join(", ")}${p.exposed.length > 3 ? "…" : ""})` : `no known exploited flaw open (checked ${p.checked})`}</li>`).join("");
    $("#out").innerHTML = `<div class="result ${r.exposed ? "bad" : "good"}"><div class="big">${r.exposed ? `${r.exposed} exploited flaw${r.exposed > 1 ? "s" : ""} open` : "You're up to date"}</div><ul>${lines}</ul>${r.advice.length ? `<div class="note err">${r.advice.map(esc).join("<br>")}</div>` : ""}</div>`;
  } catch (e) {
    $("#out").innerHTML = `<div class="note err">${esc(e.message)}</div>`;
  } finally {
    btn.disabled = false;
  }
});
