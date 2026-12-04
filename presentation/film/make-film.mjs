// Puts the demo film together: compose.html, served with the filmed frames (capture.mjs), the generated
// shots and the score, draws timeline.json on one canvas and writes it as MP4 (H.264 and AAC).
//
//   node presentation/film/make-film.mjs <framesDir> --render <out.mp4>              the whole film, frame by frame (use this)
//   node presentation/film/make-film.mjs <framesDir> --still 3,40.5,90 <outDir>   stills of the film at those seconds, for checking
//   node presentation/film/make-film.mjs <framesDir> --record <out.mp4>              the whole film, in real time (older way)
// --render draws frame n only once all it shows is ready and timestamps it n/30 s, encodes with the
// browser's own encoders (WebCodecs) and writes the file with mp4.mjs: the result does not depend on the
// machine's pace. --record captures the canvas in real time: a busy machine shows late pictures and can
// drop sound, so it reports both and fails when a picture stands still for more than three frames.
// FILM_MBPS: video bit rate (default 12). PLAYWRIGHT and CHROME as for capture.mjs (Chrome for Testing: it decodes and records H.264).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT || "playwright");
const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const [FRAMES, mode, arg, outDir] = process.argv.slice(2);
if (!FRAMES || !["--still", "--record", "--render"].includes(mode)) { console.error("usage: make-film.mjs <framesDir> --render <out.mp4> | --still <t,t,...> <outDir> | --record <out.mp4>"); process.exit(2); }
// localhost, so that the page is a secure context: WebCodecs exists only there
const ORIGIN = "http://localhost:47801";
const MOUNTS = { film: HERE, frames: FRAMES, media: path.join(ROOT, "presentation/media"), fonts: path.join(ROOT, "public/fonts") };
const TYPES = { ".html": "text/html", ".json": "application/json", ".jpg": "image/jpeg", ".mp4": "video/mp4", ".mp3": "audio/mpeg", ".woff2": "font/woff2", ".png": "image/png" };

const b = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ["--autoplay-policy=no-user-gesture-required", "--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const ctx = await b.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
await ctx.route(`${ORIGIN}/**`, async (route) => {
  const u = new URL(route.request().url());
  const [, mount, ...rest] = decodeURIComponent(u.pathname).split("/");
  const base = MOUNTS[mount], file = base && path.resolve(base, rest.join("/"));
  if (!file || !file.startsWith(path.resolve(base)) || !fs.existsSync(file)) { console.error(`not found: ${u.pathname}`); return route.fulfill({ status: 404, body: "not found" }); }
  const type = TYPES[path.extname(file)] || "application/octet-stream", size = fs.statSync(file).size;
  const range = /bytes=(\d+)-(\d*)/.exec(route.request().headers().range || "");
  if (range) {
    const start = +range[1], end = range[2] ? Math.min(+range[2], size - 1) : size - 1;
    const fd = fs.openSync(file, "r"), body = Buffer.alloc(end - start + 1); fs.readSync(fd, body, 0, body.length, start); fs.closeSync(fd);
    return route.fulfill({ status: 206, body, headers: { "content-type": type, "content-range": `bytes ${start}-${end}/${size}`, "accept-ranges": "bytes", "content-length": String(body.length) } });
  }
  return route.fulfill({ status: 200, body: fs.readFileSync(file), headers: { "content-type": type, "accept-ranges": "bytes" } });
});
const page = await ctx.newPage();
page.on("pageerror", (e) => console.error("pageerror:", e.message));
page.on("console", (m) => { if (m.type() === "error") console.error("console:", m.text()); });
let out = null;
await page.exposeFunction("saveChunk", (b64) => fs.appendFileSync(out, Buffer.from(b64, "base64")));
await page.goto(`${ORIGIN}/film/compose.html`);
await page.waitForFunction(() => window.ready === true, null, { timeout: 120000 });

if (mode === "--still") {
  fs.mkdirSync(outDir, { recursive: true });
  for (const t of arg.split(",").map(Number)) {
    await page.evaluate((t) => window.preview(t), t);
    await page.screenshot({ path: path.join(outDir, `still-${String(t.toFixed(1)).padStart(6, "0")}.png`) });
  }
  console.log(`stills in ${outDir}`);
} else if (mode === "--render") {
  const out = path.resolve(arg), FPS = 30;
  const audio = { rate: 48000, channels: 2, bitrate: 192000, asc: null, samples: [], priming: 0 };
  const video = { width: 1920, height: 1080, fps: FPS, avcC: null, samples: [] };
  await page.exposeFunction("saveAudio", (b64, meta, cfg) => {
    const all = Buffer.from(b64, "base64"); let o = 0;
    for (const [ts, dur, n] of meta) { audio.samples.push({ ts, frames: Math.round((dur * audio.rate) / 1e6), data: all.subarray(o, o + n) }); o += n; }
    if (cfg) audio.asc = Buffer.from(cfg, "base64");
    // An AAC encoder starts with priming frames, timestamped before zero: the edit list skips them.
    audio.priming = Math.max(0, Math.round((-audio.samples[0].ts * audio.rate) / 1e6));
  });
  await page.exposeFunction("saveVideo", (b64, meta, cfg) => {
    const all = Buffer.from(b64, "base64"); let o = 0;
    for (const [ts, key, n] of meta) { video.samples.push({ ts, key: !!key, data: all.subarray(o, o + n) }); o += n; }
    if (cfg) video.avcC = Buffer.from(cfg, "base64");
  });
  await page.exposeFunction("progress", (n, N, s) => process.stdout.write(`  frame ${n} of ${N}, ${s.toFixed(0)} s\n`));
  const r = await page.evaluate(({ mbps, fps, seconds }) => window.render(mbps, fps, seconds), { mbps: Number(process.env.FILM_MBPS || 12), fps: FPS, seconds: Number(process.env.FILM_SECONDS || 0) });
  const fail = [];
  if (!video.avcC) fail.push("no H.264 configuration from the encoder");
  if (!audio.asc) fail.push("no AAC configuration from the encoder");
  if (r.reordered) fail.push(`${r.reordered} frames came out of order (B-frames): this writer has no ctts`);
  if (video.samples.length !== r.frames) fail.push(`${video.samples.length} frames encoded for ${r.frames} drawn`);
  if (video.samples.some((s, i) => s.ts !== Math.round((i * 1e6) / FPS))) fail.push("a frame's time is not n/30 s");
  if (r.stale) fail.push(`${r.stale} pictures of the app drawn late`);
  if (fail.length) { console.error(fail.join("\n")); process.exit(1); }
  const w = (await import("./mp4.mjs")).writeMp4(out, video, audio);
  console.log(`rendered ${out}: ${(w.bytes / 1e6).toFixed(1)} MB, ${r.frames} frames at ${FPS} fps (${w.videoSeconds.toFixed(3)} s), sound ${w.audioSeconds.toFixed(3)} s less ${audio.priming} priming samples, ${w.keyframes} key frames, ${r.wall} s to render, 0 pictures late`);
} else {
  out = path.resolve(arg);
  fs.writeFileSync(out, Buffer.alloc(0));
  const r = await page.evaluate((mbps) => window.record(mbps), Number(process.env.FILM_MBPS || 12));
  console.log(`recorded ${out}: ${(fs.statSync(out).size / 1e6).toFixed(1)} MB, ${r.frames} frames drawn for ${r.seconds} s, ${r.late} slow, ${r.errors} failed, ${r.stale} pictures of the app drawn late`);
  // A late picture is drawn with the nearest earlier frame of its clip: a run of them is a picture that stands still.
  for (const c of r.clips) console.log(`  late: clip at ${c.at} s (${c.seg}): ${c.late} of ${c.drawn}, longest run ${c.worst}`);
  if (r.clips.some((c) => c.worst > 3)) { console.error("some pictures stood still for more than 3 frames: record again"); process.exitCode = 1; }
}
await b.close();
