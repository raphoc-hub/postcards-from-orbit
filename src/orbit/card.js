// The postcard: one HTML document with the two sides of a real card. The picture side is an
// inline SVG (aerial photo, cadastre outline, the blocks of panels the estimate counts) framed like
// a map plate with the photo's own coordinates. The back carries the estimate, a stamp and a
// postmark, the address lines, the capture note, the disclosure and a QR code to the roof page.
// No image libraries: the photo is referenced (or inlined as a data URI for print) and everything
// else is drawn as vectors. The three typefaces are embedded, so a saved print sheet needs
// nothing from the network. Every dynamic string is escaped.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import QRCode from "qrcode";
import { svgPath, toPixels } from "./geo.js";
import { planForRoof, geoBlocks } from "../../public/orbit/panel-plan.js";
import { displayFacts } from "./estimate.js";
import { treeSentence } from "../../public/orbit/tree-plan.js";
import { DISCLOSURE, OPT_OUT, ESTIMATE_NOTE, TRAIL_NOTE, recipientLine, trailLines } from "./guards.js";
import { printedRoofUrl } from "./cardkey.js";

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// QR code as an inline SVG group (pure JS, synchronous).
export function qrSvg(text, { px = 160 } = {}) {
  const qr = QRCode.create(String(text), { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  let d = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.modules.data[y * n + x]) d += `M${x + 2},${y + 2}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n + 4} ${n + 4}" width="${px}" height="${px}" role="img" aria-label="Code that opens this roof's page" shape-rendering="crispEdges"><rect width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
}

export const recipientOf = (roof) => recipientLine(roof.address || `cadastre reference ${roof.ref}`);
// On the card the address starts its own line, so a street's name is never cut from its kind ("C" for carrer).
const toLines = (roof) => {
  const to = recipientOf(roof), cut = to.indexOf(" at ");
  return cut < 0 ? esc(to) : `${esc(to.slice(0, cut + 3))}<br>${esc(to.slice(cut + 4))}`;
};

export function photoNote(tile) {
  const day = String(tile.fetchedAt || "").slice(0, 10);
  return tile.captureDate ? `Photo: ${tile.source}. Captured ${tile.captureDate}.` : `Photo: ${tile.source}. Capture date not published for this layer; retrieved ${day}.`;
}

// The plot's trees, in the card's small print: the one sentence every screen uses, and how it was read.
export function treeNote(roof) {
  const t = roof?.trees;
  if (!t?.plot) return "";
  return `${treeSentence(t).replace(/^Trees: /, "")} Counted by code on the infrared aerial photo of the plot (${Math.round(t.plot.areaM2).toLocaleString("en-GB")} m2 in the cadastre); no model was asked.`;
}

export function assumptionsNote(est) {
  const a = est.assumptions;
  const f = displayFacts(est);
  // When whole blocks cannot cover what the inspector judged usable, the estimate counts less, and says so.
  const l = est.layout;
  const share = l && l.counted < l.judged ? `${f.usable} of it counted (an AI judged ${Math.round(l.judged * 100)}% usable from the photo; whole blocks of panels, 1 m clear of every edge${l.steps ? " and of every step in the roof's height" : ""}${l.things ? ` and 0.5 m clear of the ${l.things === 1 ? "thing" : `${l.things} things`} the photo shows on the roof` : ""}, cover ${f.usable})` : `${f.usable} of it usable (judged by an AI from the photo)`;
  return `Assumptions: roof outline of ${f.area} from the cadastre; ${share}; ${a.kwp_per_m2} kWp of panels per m2; yield of ${f.yield} (EU PVGIS, ${a.tilt_deg} degree tilt, ${a.system_loss_pct}% losses); one home uses ${a.home_kwh_year.toLocaleString("en-GB")} kWh a year.`;
}

// The SVG picture. `href` is a URL or a data URI. The panels are the roof's one layout
// (public/orbit/panel-plan.js): whole blocks, 1 m clear of every edge, covering exactly the
// share of the roof the estimate counts. The same blocks are drawn on every screen and in the visit.
export function roofSvg(roof, href) {
  const { width: W, height: H, bbox } = roof.tile;
  const d = svgPath(roof.polygons, bbox, W, H);
  const u = Number(roof.estimate?.inputs?.usable_fraction);
  const plan = u > 0 ? planForRoof(roof.polygons, u, { steps: roof.steps, keepOut: Array.isArray(roof.keepOut) ? roof.keepOut : null }) : null;
  const r = (n) => Math.round(n * 10) / 10;
  const at = ([x, y]) => `${r(x)},${r(y)}`;
  let blocks = "", joints = "";
  for (const corners of geoBlocks(plan)) {
    const q = toPixels(corners, bbox, W, H);
    blocks += `M${q.map(at).join("L")}Z`;
    // the line along the middle of a block, where two rows of panels meet
    joints += `M${at([(q[0][0] + q[3][0]) / 2, (q[0][1] + q[3][1]) / 2])}L${at([(q[1][0] + q[2][0]) / 2, (q[1][1] + q[2][1]) / 2])}`;
  }
  const panels = blocks ? `<path class="panels" d="${blocks}" fill="#1e40c8" fill-opacity="0.9" stroke="#eef0ee" stroke-width="0.7"/><path class="joints" d="${joints}" fill="none" stroke="#eef0ee" stroke-opacity="0.55" stroke-width="0.6"/>` : "";
  // The new trees of the plot's plan, each drawn to the width its crown is assumed to reach
  // (the same points, from roof.trees.planned, on every screen and in the visit).
  const planned = roof.trees?.planned || [];
  const crownPx = ((roof.trees?.rules?.crownAtMaturityM || 3) / ((bbox.maxLat - bbox.minLat) * 111320)) * H;
  const trees = planned.length ? `<g class="trees" fill="#2f8f4e" fill-opacity="0.92" stroke="#eef0ee" stroke-width="${r(Math.max(1, W / 700))}">${toPixels(planned, bbox, W, H).map(([x, y]) => `<circle cx="${r(x)}" cy="${r(y)}" r="${r(crownPx)}"/>`).join("")}</g>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Aerial photo of the roof with the cadastre outline${blocks ? " and a possible panel layout" : ""}${planned.length ? " and a possible line of new trees" : ""}">
<image href="${esc(href)}" width="${W}" height="${H}" preserveAspectRatio="none"/>
${panels}
${trees}
<path d="${d}" fill="none" stroke="#c2187a" stroke-width="${r(Math.max(3, W / 260))}" stroke-linejoin="miter" fill-rule="evenodd"/>
</svg>`;
}

// ---------- the look (see public/orbit/system.css for the idea) ----------
const FONT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "public", "fonts");
const face = (family, weight, file) => {
  try {
    return `@font-face{font-family:"${family}";font-weight:${weight};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(FONT_DIR, file)).toString("base64")}) format("woff2")}`;
  } catch {
    return ""; // without the files the card falls back to the reader's own fonts
  }
};
const FONTS = [face("Barlow Condensed", 600, "barlow-condensed-latin-600-normal.woff2"), face("Barlow Condensed", 700, "barlow-condensed-latin-700-normal.woff2"), face("IBM Plex Mono", 400, "ibm-plex-mono-latin-400-normal.woff2"), face("IBM Plex Mono", 500, "ibm-plex-mono-latin-500-normal.woff2"), face("IBM Plex Sans", 400, "ibm-plex-sans-latin-400-normal.woff2")].join("");
const CSS = `${FONTS}
*{box-sizing:border-box}body{margin:0;background:#d7dad7;color:#101418;font:400 9.5px/1.4 "IBM Plex Sans",system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.card{display:block;margin:7mm auto;width:148mm}
.face{position:relative;width:148mm;height:105mm;margin:0 0 7mm;background:#eef0ee;overflow:hidden;box-shadow:0 1px 0 rgba(16,20,24,.25),0 5mm 9mm -6mm rgba(16,20,24,.5)}
.lab{font:700 9px/1.1 "Barlow Condensed","Arial Narrow",sans-serif;letter-spacing:.07em;text-transform:uppercase}
.num{font-family:"IBM Plex Mono",ui-monospace,monospace;font-variant-numeric:tabular-nums}
/* picture side */
.front .frame{position:absolute;left:4mm;right:4mm;top:4mm;bottom:13.5mm;border:.25mm solid #101418}
.front .frame::before{content:"";position:absolute;inset:.7mm;border:.2mm solid #101418}
.front .pic{position:absolute;left:5.2mm;right:5.2mm;top:5.2mm;bottom:5.2mm;overflow:hidden;background:#e3e6e3}
.front .pic svg{display:block;width:100%;height:100%}
.tk{position:absolute;font:400 5.6px/1 "IBM Plex Mono",ui-monospace,monospace;color:#474f58;white-space:nowrap}
.tk.t{top:1.9mm;transform:translateX(-50%)}.tk.b{bottom:1.9mm;transform:translateX(-50%)}
.tk.l{left:1.5mm;writing-mode:vertical-rl;transform:translateY(-50%) rotate(180deg)}.tk.r{right:1.5mm;writing-mode:vertical-rl;transform:translateY(-50%)}
.front .caption{position:absolute;left:4.6mm;right:4.6mm;bottom:3.2mm;height:8.4mm;display:flex;justify-content:space-between;align-items:center;gap:6mm}
.front .caption .lab{font-size:12.6px;line-height:1.08;letter-spacing:.02em;max-width:64%}
.front .caption .num{font-size:6.6px;letter-spacing:.04em;text-transform:uppercase;color:#474f58;text-align:right}
/* back */
.back{display:grid;grid-template-columns:1fr 1fr;grid-template-rows:1fr auto;padding:6mm 6.5mm 4.2mm}
.back .left{padding-right:6mm;border-right:.25mm solid #101418;min-width:0}
.back .right{position:relative;padding-left:6mm;display:flex;flex-direction:column;min-width:0}
.back h2{margin:0;padding-bottom:1.2mm;border-bottom:.25mm solid #101418;font:700 19px/1 "Barlow Condensed","Arial Narrow",sans-serif;letter-spacing:.02em;text-transform:uppercase}
.figures{margin:0}.figures div{display:flex;align-items:baseline;gap:3mm;padding:1.3mm 0 1.1mm;border-bottom:.2mm solid rgba(16,20,24,.22)}
.figures dd{margin:0;font:500 17px/1.05 "IBM Plex Mono",ui-monospace,monospace;letter-spacing:-.03em;white-space:nowrap}
.figures dt{order:2;font:400 7px/1.2 "IBM Plex Mono",ui-monospace,monospace;color:#474f58}
.line{margin:2.2mm 0 0;font-size:9.4px;line-height:1.36}
.line.est{color:#474f58;font-size:8px}
.go{display:flex;align-items:center;gap:3mm;margin-top:2.6mm}.go svg{width:17mm;height:17mm;display:block;flex:none}
.go p{margin:0;font-size:8px;line-height:1.35}.go .num{display:block;margin-top:1mm;font-size:6.2px;color:#474f58;overflow-wrap:anywhere}
.franking{position:relative;height:25mm;flex:none}
.stamp{position:absolute;right:0;top:0;width:17mm;height:22mm;padding:1.4mm;background:radial-gradient(circle at 1.1mm 1.1mm,transparent .5mm,#fbfcfb .56mm) -1.1mm -1.1mm/2.2mm 2.2mm}
.stamp div{height:100%;background:#c2187a;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:2mm 0 1.5mm}
.stamp svg{width:9.5mm;height:9.5mm}.stamp .lab{font-size:6px;letter-spacing:.14em}
.postmark{position:absolute;right:12.5mm;top:.5mm;width:21mm;height:21mm;transform:rotate(-9deg);color:#101418}
.postmark svg{width:100%;height:100%;display:block;overflow:visible}
.waves{position:absolute;right:1mm;top:6.5mm;width:21mm;height:9mm;color:#101418;opacity:.8}
.trail{margin:2.5mm 0 0;padding:1.6mm 0 0;border-top:.25mm solid #101418}
.trail h3{margin:0 0 1.4mm;font:700 8.2px/1 "Barlow Condensed","Arial Narrow",sans-serif;letter-spacing:.12em;text-transform:uppercase}
.trail ol{margin:0;padding:0;list-style:none;font:400 7.3px/1.55 "IBM Plex Mono",ui-monospace,monospace;color:#2f363d}
.trail li{display:grid;grid-template-columns:6.5mm 1fr;column-gap:1.6mm}
.trail li b{font-weight:500;color:#101418;text-align:right}
.trail li:last-child,.trail li:last-child b{color:#c2187a;font-weight:500}
.trail p{margin:1.4mm 0 0;font:500 7px/1.35 "IBM Plex Sans",sans-serif;color:#2f363d}
.to{margin:auto 0 0;font:400 8.6px/2.25 "IBM Plex Mono",ui-monospace,monospace;letter-spacing:.05em;text-transform:uppercase;background:linear-gradient(transparent calc(100% - .2mm),rgba(16,20,24,.5) 0) 0 0/100% 2.25em;overflow-wrap:anywhere}
.small{grid-column:1/-1;margin-top:3mm;padding-top:1.6mm;border-top:.25mm solid #101418;font-size:6px;line-height:1.38;color:#2f363d;columns:2;column-gap:6mm}
.small p{margin:0 0 .7mm;break-inside:avoid}.small b{font:700 6.6px/1 "Barlow Condensed","Arial Narrow",sans-serif;letter-spacing:.09em;text-transform:uppercase;color:#101418}
@media print{body{background:#fff}.card{margin:0}.face{margin:0;box-shadow:none;break-after:page;page-break-after:always}}@page{size:148mm 105mm;margin:0}`;

// A coordinate the way a map sheet prints it: 41°20'00.4"N.
function dms(deg, axis) {
  const hemi = axis === "lat" ? (deg >= 0 ? "N" : "S") : deg >= 0 ? "E" : "W";
  const a = Math.abs(deg);
  let d = Math.floor(a), m = Math.floor((a - d) * 60), sec = (((a - d) * 60 - m) * 60).toFixed(1);
  if (Number(sec) >= 60) { sec = "0.0"; m += 1; }
  if (m >= 60) { m = 0; d += 1; }
  return `${d}°${String(m).padStart(2, "0")}'${sec.padStart(4, "0")}"${hemi}`;
}
const GLYPH = `<svg viewBox="0 0 24 24" aria-hidden="true"><ellipse cx="12" cy="12" rx="10.2" ry="5" transform="rotate(-26 12 12)" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="19.9" cy="7" r="2.1" fill="currentColor"/></svg>`;
const WAVES = `<svg class="waves" viewBox="0 0 64 26" aria-hidden="true"><path d="M0 4q8-6 16 0t16 0 16 0 16 0M0 11q8-6 16 0t16 0 16 0 16 0M0 18q8-6 16 0t16 0 16 0 16 0M0 25q8-6 16 0t16 0 16 0 16 0" fill="none" stroke="currentColor" stroke-width="1.2"/></svg>`;
const postmark = (id) => `<span class="postmark" role="img" aria-label="Postcards from Orbit: an estimate, not a quote"><svg viewBox="0 0 100 100"><defs><path id="pm-${id}" d="M50 85a35 35 0 1 1 0 -70a35 35 0 1 1 0 70"/></defs><circle cx="50" cy="50" r="47.5" fill="none" stroke="currentColor" stroke-width="2.2"/><circle cx="50" cy="50" r="27" fill="none" stroke="currentColor" stroke-width="1"/><text font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="700" font-size="10.6" letter-spacing="1.6" fill="currentColor"><textPath href="#pm-${id}" startOffset="50%" text-anchor="middle">POSTCARDS FROM ORBIT</textPath></text><text x="50" y="50" text-anchor="middle" font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="700" font-size="12.5" letter-spacing=".6" fill="currentColor">ESTIMATE</text><text x="50" y="60" text-anchor="middle" font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="700" font-size="7.4" letter-spacing=".5" fill="currentColor">NOT A QUOTE</text></svg></span>`;

export function cardArticle(roof, { tileHref, roofUrl }) {
  const f = displayFacts(roof.estimate);
  const id = esc(roof.id);
  const [first, ...rest] = roof.text.lines;
  // The picture is cropped to the frame around its middle, so the coordinates are read off the part that shows.
  const { width: W, height: H, bbox } = roof.tile;
  const frameRatio = 129.6 / 77.1, cut = Math.max(0, (H - W / frameRatio) / 2) / H;
  const lon = (t) => bbox.minLon + t * (bbox.maxLon - bbox.minLon);
  const lat = (t) => bbox.maxLat - (cut + t * (1 - 2 * cut)) * (bbox.maxLat - bbox.minLat);
  const tk = (side, t) => (side === "t" || side === "b" ? `<span class="tk ${side}" style="left:calc(5.2mm + (100% - 10.4mm) * ${t})">${esc(dms(lon(t), "lon"))}</span>` : `<span class="tk ${side}" style="top:calc(5.2mm + (100% - 10.4mm) * ${t})">${esc(dms(lat(t), "lat"))}</span>`);
  const ticks = [0.1, 0.5, 0.9].map((t) => tk("t", t) + tk("b", t)).join("") + [0.18, 0.82].map((t) => tk("l", t) + tk("r", t)).join("");
  const mid = `${dms((bbox.minLat + bbox.maxLat) / 2, "lat")} ${dms((bbox.minLon + bbox.maxLon) / 2, "lon")}`;
  return `<article class="card" data-roof="${id}">
<section class="face front"><div class="frame"><div class="pic">${roofSvg(roof, tileHref)}</div>${ticks}</div>
<div class="caption"><span class="lab">${esc(first || "")}</span><span class="num">Cadastre ${esc(roof.ref || roof.id)} · ${esc(mid)}</span></div></section>
<section class="face back">
<div class="left"><h2>Estimate</h2>
<dl class="figures"><div><dt>of panels</dt><dd>${esc(f.kwp)}</dd></div><div><dt>of electricity</dt><dd>${esc(f.energy)}</dd></div><div><dt>for a year</dt><dd>${esc(f.homes)}</dd></div></dl>
${rest.map((l) => `<p class="line">${esc(l)}</p>`).join("\n")}
<p class="line est">${esc(ESTIMATE_NOTE)}</p>
<div class="go">${qrSvg(roofUrl)}<p>See how we got these numbers, or tell us to stop.<span class="num">${esc(roofUrl.replace(/^https?:\/\//, ""))}</span></p></div></div>
<div class="right"><div class="franking"><span class="stamp"><div>${GLYPH}<span class="lab">Postcard</span></div></span>${WAVES}${postmark(id)}</div>
${trailBlock(roof.trail)}<p class="to">${toLines(roof)}</p></div>
<div class="small"><p><b>Estimate</b> ${esc(assumptionsNote(roof.estimate))}</p>${treeNote(roof) ? `<p><b>Trees</b> ${esc(treeNote(roof))}</p>` : ""}<p>${esc(photoNote(roof.tile))} Outline: Spanish cadastre.</p><p>${esc(DISCLOSURE)}</p><p>${esc(OPT_OUT)}</p></div>
</section>
</article>`;
}

// How the explorer got to this roof, in the space a postcard leaves for a message.
function trailBlock(trail) {
  const rows = trailLines(trail);
  if (!rows.length) return "";
  return `<div class="trail"><h3>How this roof was found</h3><ol>${rows.map(([n, words]) => `<li><b>${esc(n.toLocaleString("en-GB"))}</b><span>${esc(words)}</span></li>`).join("")}</ol><p>${esc(TRAIL_NOTE)}</p></div>`;
}

export function renderCard(roof, { tileHref, roofUrl }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="icon" href="data:,"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Postcard: solar estimate for one roof</title><style>${CSS}</style></head><body>
${cardArticle(roof, { tileHref, roofUrl })}
</body></html>`;
}

export const tileDataUri = (file) => `data:image/jpeg;base64,${fs.readFileSync(file).toString("base64")}`;

// Print-ready sheet (one A6 page per card, photos inlined) plus the address list.
// Callers pass only what guards.exportable() returned.
export function renderExport(entries, { baseUrl }) {
  // The printed address carries the card's code (src/orbit/cardkey.js): only its recipient can opt out.
  const pages = entries.map(({ roof }) => cardArticle(roof, { tileHref: tileDataUri(roof.tile.file), roofUrl: printedRoofUrl(baseUrl, roof.id) }));
  const sheetHtml = `<!doctype html><html lang="en"><head><meta charset="utf-8"><link rel="icon" href="data:,"><title>Postcards from Orbit: print sheet (${entries.length} cards)</title><style>${CSS}</style></head><body>
${pages.join("\n")}
</body></html>`;
  const addresses = entries.map(({ card, roof }) => ({ cardId: card.id, roofId: roof.id, cadastreRef: roof.ref, recipient: recipientOf(roof), address: roof.address }));
  const q = (s) => `"${String(s ?? "").replace(/"/g, '""').replace(/^([=+\-@])/, "'$1")}"`;
  const csv = ["card_id,roof_id,cadastre_ref,recipient,address", ...addresses.map((a) => [a.cardId, a.roofId, a.cadastreRef, a.recipient, a.address].map(q).join(","))].join("\n") + "\n";
  return { sheetHtml, addresses, csv };
}
