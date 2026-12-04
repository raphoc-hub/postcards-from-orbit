// The public link (Vercel) is a static copy of the screens on the sample run: scripts/build-static.js
// builds it, vercel.json maps the app's addresses onto it. Checked here without network: every address
// lands on a file, every file a page loads is in the copy, the security policy is the app server's own,
// and nothing of a real campaign is in it.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { APP_CSP } from "../src/orbit/http.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-static-"));
execFileSync(process.execPath, [path.join(ROOT, "scripts", "build-static.js"), OUT], { stdio: "ignore" });
const vercel = JSON.parse(fs.readFileSync(path.join(ROOT, "vercel.json"), "utf8"));
const inOut = (url) => fs.existsSync(path.join(OUT, decodeURIComponent(url.split(/[?#]/)[0])));

test("the public link's build needs Node alone: Vercel installs no package", () => {
  assert.match(vercel.installCommand, /nothing to install/);
  const seen = new Set();
  const walk = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    const text = fs.readFileSync(file, "utf8");
    for (const m of text.matchAll(/^\s*(?:import|export)\s[^;]*?from\s+"([^"]+)"|^\s*import\s+"([^"]+)"/gm)) {
      const spec = m[1] || m[2];
      if (spec.startsWith(".")) walk(path.resolve(path.dirname(file), spec));
      else assert.match(spec, /^node:/, `${path.relative(ROOT, file)} imports the package "${spec}", which the public link's build does not have`);
    }
  };
  walk(path.join(ROOT, "scripts", "build-static.js"));
  assert.ok(seen.size >= 2, "the build's own imports were followed");
});

test("the public link: every address of the app lands on a file of the static copy", () => {
  assert.equal(vercel.outputDirectory, "dist");
  assert.match(vercel.buildCommand, /scripts\/build-static\.js/);
  const dest = Object.fromEntries(vercel.rewrites.map((r) => [r.source, r.destination]));
  // The same pages as the app's server (PAGES in src/orbit/http.js).
  assert.equal(dest["/"], "/assets/orbit/console.html");
  assert.equal(dest["/orbit"], "/assets/orbit/screen.html");
  assert.equal(dest["/cards"], "/assets/orbit/cards.html");
  assert.equal(dest["/roof/:id"], "/assets/orbit/roof.html");
  assert.equal(dest["/visit"], "/assets/orbit/visit.html");
  assert.equal(dest["/about"], "/assets/orbit/about.html");
  assert.equal(dest["/setup"], "/assets/orbit/setup.html");
  for (const r of vercel.rewrites) if (!r.destination.includes(":")) assert.ok(inOut(r.destination), `${r.source} -> ${r.destination}: no such file`);
  assert.ok(inOut("/assets/orbit/screen.js"), "/orbit/:path* has files to land on");
  // The demo film plays in a browser at /film, from the copy itself (the security policy allows only its own media).
  assert.equal(dest["/film"], "/film/index.html");
  assert.match(fs.readFileSync(path.join(OUT, "film", "index.html"), "utf8"), /<video[^>]+src="\/film\/postcards-from-orbit-film\.mp4"/);
  assert.equal(fs.statSync(path.join(OUT, "film", "postcards-from-orbit-film.mp4")).size, fs.statSync(path.join(ROOT, "presentation", "media", "postcards-from-orbit-film-light.mp4")).size);
});

test("the public link: every file the pages and their scripts load is in the copy", () => {
  const dir = path.join(OUT, "assets", "orbit");
  const wanted = new Set();
  for (const f of fs.readdirSync(dir).filter((f) => /\.(html|js|css)$/.test(f))) {
    const text = fs.readFileSync(path.join(dir, f), "utf8");
    for (const m of text.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)) wanted.add(m[1]);
    for (const m of text.matchAll(/["'(](\/assets\/[^"'`)$]+\.(?:js|css|json|woff2|jpg|png))["')]/g)) wanted.add(m[1]);
    for (const m of text.matchAll(/from "(\.\.?\/[^"]+)"/g)) wanted.add(path.posix.join("/assets/orbit", m[1]));
  }
  assert.ok(wanted.size > 15, `only ${wanted.size} files found to check`);
  for (const url of wanted) assert.ok(inOut(url), `${url} is loaded by a page but missing from the static copy`);
  const index = JSON.parse(fs.readFileSync(path.join(dir, "visit", "index.json"), "utf8"));
  assert.ok(index.sites.length >= 2 && Array.isArray(index.pages), "the visits' list, with its pages");
  for (const s of index.sites.filter((s) => s.id)) assert.ok(fs.existsSync(path.join(dir, "visit", s.id, "visit.json")), `visit ${s.id} listed but not shipped`);
  // The real campaign's card has its visit in the copy (from the host's seed), with a link to its roof's page.
  const real = JSON.parse(fs.readFileSync(path.join(ROOT, "public", "orbit", "real-state.json"), "utf8")).state;
  for (const c of real.cards.filter((c) => !["rejected", "blocked"].includes(c.status))) {
    assert.ok(index.sites.some((s) => s.roofId === c.roofId && s.id), `the real card's roof ${c.roofId} has no visit in the copy`);
    assert.ok(index.pages.includes(c.roofId), `the visit of ${c.roofId} links to no page`);
    assert.ok(fs.existsSync(path.join(dir, "visit", c.roofId, "twin.json")), `the 3D model of ${c.roofId}'s visit is missing`);
  }
});

test("the public link: the app server's own security policy, not for search engines, no campaign data", () => {
  const all = vercel.headers.find((h) => h.source === "/(.*)").headers;
  const get = (k) => all.find((h) => h.key.toLowerCase() === k)?.value;
  assert.equal(get("content-security-policy"), APP_CSP, "vercel.json must send the same policy as src/orbit/http.js");
  assert.match(get("x-robots-tag"), /noindex/);
  assert.equal(fs.readFileSync(path.join(OUT, "robots.txt"), "utf8"), "User-agent: *\nDisallow: /\n");
  assert.ok(fs.existsSync(path.join(OUT, "assets", "orbit", "demo-state.json")), "the sample run the screens fall back to");
  for (const page of ["console", "screen", "cards", "roof", "visit", "about", "setup"]) {
    const html = fs.readFileSync(path.join(OUT, "assets", "orbit", `${page}.html`), "utf8");
    assert.equal(html.split('<meta name="orbit-copy" content="static">').length, 2, `${page}.html is marked as the public copy once`);
    assert.ok(!fs.readFileSync(path.join(ROOT, "public", "orbit", `${page}.html`), "utf8").includes("orbit-copy"), `the app's own ${page}.html stays unmarked`);
  }
  assert.match(fs.readFileSync(path.join(ROOT, "public", "orbit", "lib.js"), "utf8"), /STATIC_COPY = typeof document !== "undefined" && !!document\.querySelector\('meta\[name="orbit-copy"\]\[content="static"\]'\)/);
  const files = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) (e.isDirectory() ? walk : (p) => files.push(path.relative(OUT, p)))(path.join(d, e.name)); };
  walk(OUT);
  assert.ok(!files.some((f) => /(^|\/)(data|orbit-sites|exports)\//.test(f) || /\.env|admin-token|events\.jsonl|orbit\.json$/.test(f)), "no campaign data, no secrets");
  assert.ok(!files.some((f) => /^assets\/(index|screen|attack|check)\.html$/.test(f)), "only Orbit's screens: the earlier builds' pages stay off the link");
  fs.rmSync(OUT, { recursive: true, force: true });
});
