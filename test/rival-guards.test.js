import { test } from "node:test";
import assert from "node:assert/strict";
import { copyScore, brandProblems, runChecks, launchProblems, targetProblems, DISCLOSURE } from "../src/rival/guards.js";

const goodFiles = (slug = "tempo") => ({
  "index.html": `<!doctype html><html><head><title>Tempo Desk</title><link rel="stylesheet" href="styles.css"></head><body><form><input type="email"></form><footer>${DISCLOSURE}</footer><script src="app.js"></script></body></html>`,
  "app.js": `fetch("/api/r/${slug}/signup",{method:"POST"});`,
  "styles.css": "body{margin:0}",
});

test("a clean build passes every launch check", () => {
  const r = launchProblems({ files: goodFiles(), slug: "tempo", targetCorpus: "SlowBook is the all in one booking platform for studios", brands: ["SlowBook"] });
  assert.deepEqual(r.problems, []);
});

test("copied passages are caught", () => {
  const corpus = "Our award winning platform helps every small studio manage bookings payments and reminders in one beautiful place without any hassle at all";
  const s = copyScore("Welcome! Our award winning platform helps every small studio manage bookings payments and reminders in one beautiful place without any hassle at all.", corpus);
  assert.ok(s.longestRun >= 12);
  const files = { ...goodFiles(), "index.html": goodFiles()["index.html"].replace("<form>", `<p>${corpus}</p><form>`) };
  assert.ok(launchProblems({ files, slug: "tempo", targetCorpus: corpus, brands: [] }).problems.some((p) => /Copied text/.test(p)));
});

test("the target's brand and lookalikes are blocked", () => {
  assert.ok(brandProblems("Try SlowBook Lite today", ["SlowBook"]).length);
  assert.ok(brandProblems("Meet Slowbok, the better way", ["SlowBook"]).length);
  assert.deepEqual(brandProblems("Meet Tempo Desk", ["SlowBook"]), []);
});

test("structure, disclosure, inline scripts, trackers and syntax", () => {
  const f = goodFiles();
  assert.ok(runChecks({ ...f, "index.html": f["index.html"].replace(DISCLOSURE, "") }, { slug: "tempo" }).some((p) => /disclosure/.test(p)));
  assert.ok(runChecks({ ...f, "index.html": f["index.html"].replace("</body>", "<script>alert(1)</script></body>") }, { slug: "tempo" }).some((p) => /inline scripts/.test(p)));
  assert.ok(runChecks({ ...f, "index.html": f["index.html"].replace("</head>", '<script src="https://cdn.tracker.example/t.js"></script></head>') }, { slug: "tempo" }).some((p) => /loads from cdn\.tracker\.example/.test(p)));
  assert.ok(runChecks({ ...f, "app.js": "fetch('https://evil.example/x')" }, { slug: "tempo" }).some((p) => /evil\.example/.test(p)));
  assert.ok(runChecks({ ...f, "app.js": "function (" }, { slug: "tempo" }).some((p) => /syntax error/.test(p)));
  assert.ok(runChecks({ ...f, "app.js": "console.log(1)" }, { slug: "tempo" }).some((p) => /must post to/.test(p)));
});

test("targets in regulated or harmful sectors are refused", () => {
  assert.ok(targetProblems({ name: "QuickLoan", category: "consumer lending", url: "https://x.example" }).length);
  assert.ok(targetProblems({ name: "BetFast", category: "sports betting", url: "https://x.example" }).length);
  assert.deepEqual(targetProblems({ name: "SlowBook", category: "appointment booking", url: "https://slowbook.example" }), []);
});
