// Pictures of the running app for the deck, taken from the app itself: the printed card front and back,
// the aerial photos the inspector looked at, and the screens. Nothing is drawn by hand.
//
//   ORBIT=http://localhost:3021 node presentation/deck/grab-images.mjs
// The server must run a rehearsal (MOCK_LLM=1, see docs/orbit-runbook.md). PLAYWRIGHT and CHROME as for
// presentation/film/capture.mjs.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const BASE = process.env.ORBIT || "http://localhost:3021";
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), "img");
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const state = await (await fetch(`${BASE}/api/orbit/state`)).json();
const byRef = (ref) => state.roofs.find((r) => r.ref === ref);

// The aerial photos the inspector was shown: one roof that passed, two it skipped because panels already stand there.
// Sheet 8 now shows img/tile-real-card.jpg instead of tile-passed: the photo the real inspector passed on 4 Dec 2026
// (6883519CF4568S), copied once from that campaign's photo cache. It is not remade here.
const tiles = { "tile-passed": "6886503CF4568F", "tile-panels-most": "6757217DF2765H", "tile-panels-all": "6883508CF4568S" };
for (const [name, ref] of Object.entries(tiles)) {
  const r = byRef(ref);
  if (!r) { console.error(`no roof ${ref} in this campaign`); continue; }
  const res = await fetch(`${BASE}/api/orbit/tile/${r.id}.jpg`);
  if (!res.ok) { console.error(`tile ${r.id}: HTTP ${res.status}`); continue; }
  fs.writeFileSync(path.join(OUT, `${name}.jpg`), Buffer.from(await res.arrayBuffer()));
}

const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const problems = [];
const shoot = async (url, file, { w = 1600, h = 1000, scale = 2, waitMs = 2500, full = false, clip, before, el } = {}) => {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
  const p = await ctx.newPage();
  p.on("pageerror", (e) => problems.push(`${url}: ${e.message}`));
  p.on("console", (m) => { if (m.type() === "error") problems.push(`${url}: ${m.text()}`); });
  await p.goto(BASE + url);
  await wait(waitMs);
  if (before) await before(p);
  if (el) await p.locator(el).first().screenshot({ path: path.join(OUT, file), type: "jpeg", quality: 92 });
  else await p.screenshot({ path: path.join(OUT, file), fullPage: full, clip, type: "jpeg", quality: 90 });
  await ctx.close();
};
// ONLY=visit-clean2.jpg,desk.jpg retakes some pictures and leaves the others as they are.
const only = (process.env.ONLY || "").split(",").filter(Boolean);
const want = (file) => !only.length || only.includes(file);
// The card of the largest roof, as it would be printed.
const card = state.cards.find((c) => c.roofId === byRef("6886503CF4568F")?.id) || state.cards[0];
if (want("card-front.jpg")) await shoot(`/api/orbit/card/${card.id}`, "card-front.jpg", { w: 1400, h: 1000, el: ".face.front" });
if (want("card-back.jpg")) await shoot(`/api/orbit/card/${card.id}`, "card-back.jpg", { w: 1400, h: 1000, el: ".face.back" });
if (want("owner-page.jpg")) await shoot(`/roof/${card.roofId}`, "owner-page.jpg", { w: 1280, h: 1500, scale: 1.5 });
if (want("gallery.jpg")) await shoot("/cards", "gallery.jpg", { w: 1600, h: 1000, scale: 1.5 });
if (want("desk.jpg")) await shoot("/", "desk.jpg", { w: 1600, h: 1000, scale: 1.5 });
// A visit built by code, with the page's own bar, map and help hidden so the sheet shows the place alone.
// The sheet that shows it says it is a visit built by code.
const bare = async (p) => { await p.addStyleTag({ content: ".bar, #map, .foot, #spots, #vignette { display: none !important }" }); await wait(400); };
if (want("visit-clean2.jpg")) await shoot("/visit?site=rf_f3992eae", "visit-clean2.jpg", { w: 1920, h: 1080, scale: 1, waitMs: 9000, before: bare });
if (want("visit-clean.jpg")) await shoot("/visit?site=rf_c780ee37", "visit-clean.jpg", { w: 1920, h: 1080, scale: 1, waitMs: 12000, before: bare });
await b.close();
console.log(`pictures in ${path.relative(process.cwd(), OUT)}; ${problems.length} problems${problems.length ? ": " + problems.slice(0, 4).join(" | ") : ""}`);
