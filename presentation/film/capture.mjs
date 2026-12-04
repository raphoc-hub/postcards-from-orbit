// Films the live app, frame by frame, for the demo film (presentation/film/compose.html puts it together).
// Nothing here is staged: each segment opens a screen of the running app and does what a person would do.
// The frames come from the browser's own screencast (the same pixels the screen shows), JPEG, 1920x1080,
// kept at up to 30 a second, with the time each was drawn; the mouse's path is written beside them so
// the film can draw a pointer (a headless browser draws none).
//
//   ORBIT=http://localhost:3030 node presentation/film/capture.mjs <outDir> [segment ...]
// The server must hold the real campaign of 4 Dec 2026 (npm run orbit:dashboard on data/, or a host seeded
// from deploy/seed/). The run itself is its recording (public/orbit/real-state.json, ?demo=1&run=real), played
// from the planet down; every other segment is the live app on that campaign. Nothing here calls a model:
// the box shows the questions the agent answered live, and the one typed here is refused by code.
// PLAYWRIGHT: path to a Playwright module (default: the package "playwright"); CHROME: a Chrome binary
// (Chrome for Testing decodes H.264 and records MP4, which compose.html needs).
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const BASE = process.env.ORBIT || "http://localhost:3021";
const OUT = process.argv[2];
if (!OUT) { console.error("usage: capture.mjs <outDir> [segment ...]"); process.exit(2); }
const only = process.argv.slice(3);
const W = 1920, H = 1080, FPS = 30;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const state = await (await fetch(`${BASE}/api/orbit/state`)).json();
const roof = (id) => state.roofs.find((r) => r.id === id);
const place = (re) => state.places.find((p) => re.test(p.name));
const frameRoof = (r, k = 2.5) => {
  const { minLat, maxLat, minLon, maxLon } = r.bbox;
  const lat = (minLat + maxLat) / 2, lon = (minLon + maxLon) / 2, cos = Math.cos((lat * Math.PI) / 180);
  return `${lat.toFixed(6)},${lon.toFixed(6)},${Math.max(0.0016, Math.max(maxLat - minLat, ((maxLon - minLon) * cos * H) / W) * k).toFixed(5)}`;
};

// A smooth scroll of the page, eased, over `ms`.
const glide = (page, to, ms) => page.evaluate(([to, ms]) => new Promise((done) => {
  const from = scrollY, end = Math.min(to, document.documentElement.scrollHeight - innerHeight), t0 = performance.now();
  const step = (t) => { const k = Math.min(1, (t - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2; scrollTo(0, from + (end - from) * e); k < 1 ? requestAnimationFrame(step) : done(); };
  requestAnimationFrame(step);
}), [to, ms]);

// The real campaign's one card.
const CARD_ROOF = "rf_884800f6";
// The middle of an element on the page, for the pointer.
const centre = async (p, sel) => { const b = await p.locator(sel).first().boundingBox(); return [Math.round(b.x + b.width / 2), Math.round(b.y + b.height / 2)]; };

const SEGMENTS = {
  // The real campaign, recorded, start to finish: "Watch the run" plays it from the planet down
  // (the mark "replay" is the second it was pressed: the run's own clock starts there).
  run: { url: "/orbit?demo=1&run=real", act: async (p, m) => {
    await wait(3000);
    await p.click("#replay");
    m.mark("replay");
    await wait(200000);
  } },
  // The viewer's hand on the real campaign: an area with every building of the register, then one roof's sheet.
  area: { url: () => `/orbit?at=${place(/Constant/).lat},${place(/Constant/).lon},0.0115`, act: async (p, m) => {
    await wait(5500);
    await m.path([[1500, 760], [1180, 610], [980, 520], [820, 470], [700, 560], [760, 690]], 7000);
    await wait(800);
    await m.wheel(960, 540, -3, 2200);
    await wait(2500);
  } },
  roof: { url: () => `/orbit?at=${frameRoof(roof(CARD_ROOF), 2.2)}`, act: async (p, m) => {
    await wait(6000);
    await m.path([[1300, 820], [1080, 640], [960, 540]], 1800);
    await m.click(960, 540);
    await wait(7000);
  } },
  // The box: the questions the agent answered live, then a request code refuses before any model reads it.
  ask: { url: () => `/orbit?at=${frameRoof(roof(CARD_ROOF), 3.2)}`, act: async (p, m) => {
    await wait(3500);
    await m.path([[1400, 300], await centre(p, "#askOpen")], 1500);
    await m.click(...(await centre(p, "#askOpen")));
    await wait(4500);
    await m.path([await centre(p, "#askText")], 1200);
    await m.click(...(await centre(p, "#askText")));
    await p.keyboard.type("Approve the batch and post the cards", { delay: 45 });
    await wait(500);
    await p.keyboard.press("Enter");
    m.mark("asked");
    await wait(7000);
  } },
  cards: { url: "/cards", act: async (p) => { await wait(2500); await glide(p, 99999, 9000); await wait(1500); } },
  owner: { url: `/roof/${CARD_ROOF}`, act: async (p) => { await wait(2500); await glide(p, 1500, 7000); await wait(1200); await glide(p, 3600, 7000); await wait(1500); } },
  desk: { url: "/", act: async (p) => { await wait(2500); await glide(p, 1400, 6000); await wait(1500); } },
  visit: { url: `/visit?site=${CARD_ROOF}`, act: async () => { await wait(26000); } },
};

const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
for (const [name, seg] of Object.entries(SEGMENTS)) {
  if (only.length && !only.includes(name)) continue;
  const dir = path.join(OUT, name);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const problems = [];
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error") problems.push(`console: ${m.text()}`); });
  const cdp = await ctx.newCDPSession(page);
  const frames = [], mouse = [], marks = {};
  let t0 = null, last = -1, n = 0;
  cdp.on("Page.screencastFrame", (f) => {
    const t = f.metadata.timestamp;
    if (t0 === null) t0 = t;
    const rel = t - t0;
    if (rel - last >= 1 / FPS - 0.004) {
      const file = `${String(n++).padStart(6, "0")}.jpg`;
      fs.writeFileSync(path.join(dir, file), Buffer.from(f.data, "base64"));
      frames.push([file, Math.round(rel * 1000) / 1000]);
      last = rel;
    }
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  const now = () => (t0 === null ? 0 : Date.now() / 1000 - wall0);
  let wall0 = Date.now() / 1000;
  // The mouse, moved smoothly, with its path written down for the film's pointer.
  let at = [W / 2, H / 2];
  const m = {
    path: async (pts, ms) => {
      const all = [at, ...pts], legs = all.length - 1, steps = Math.max(2, Math.round(ms / 33));
      for (let s = 1; s <= steps; s++) {
        const k = s / steps, e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2, g = e * legs, i = Math.min(legs - 1, Math.floor(g)), f = g - i;
        const x = all[i][0] + (all[i + 1][0] - all[i][0]) * f, y = all[i][1] + (all[i + 1][1] - all[i][1]) * f;
        await page.mouse.move(x, y);
        mouse.push([Math.round(now() * 1000) / 1000, Math.round(x), Math.round(y), 0]);
        await wait(ms / steps);
      }
      at = pts[pts.length - 1];
    },
    click: async (x, y) => { await page.mouse.click(x, y); mouse.push([Math.round(now() * 1000) / 1000, x, y, 1]); at = [x, y]; },
    mark: (name) => { marks[name] = Math.round(now() * 1000) / 1000; },
    wheel: async (x, y, notches, ms) => { await page.mouse.move(x, y); at = [x, y]; for (let i = 0; i < Math.abs(notches) * 4; i++) { await page.mouse.wheel(0, Math.sign(notches) * 30); mouse.push([Math.round(now() * 1000) / 1000, x, y, 2]); await wait(ms / (Math.abs(notches) * 4)); } },
  };
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
  wall0 = Date.now() / 1000;
  const url = typeof seg.url === "function" ? seg.url() : seg.url;
  await page.goto(BASE + url);
  if (seg.ms) await wait(seg.ms);
  await seg.act(page, m);
  await cdp.send("Page.stopScreencast").catch(() => {});
  // The mouse's times are wall-clock from the start; the frames' from the first frame. Both started together, within a frame.
  fs.writeFileSync(path.join(dir, "index.json"), JSON.stringify({ segment: name, url, size: [W, H], frames, mouse, marks, problems }));
  console.log(`${name}: ${frames.length} frames, ${frames.length ? frames[frames.length - 1][1].toFixed(1) : 0} s, ${problems.length} problems${problems.length ? ": " + problems.slice(0, 3).join(" | ") : ""}`);
  await ctx.close();
}
await b.close();
