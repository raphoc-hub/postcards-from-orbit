// What a campaign does after a round of looks at roofs (afterLooks in src/orbit/runner.js).
// The rule under test: a campaign is never left in "inspect" with nothing more it can do. Found on
// 3 Dec 2026, when a rehearsal over all of Spain looked three times at a place of 59 roofs, passed
// none, and stopped with "inspect gave up" and no reason on any screen.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "orbit-after-looks-"));
process.env.DATA_DIR = dir;
process.env.MOCK_LLM = "1";
const { afterLooks } = await import("../src/orbit/runner.js");
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const ask = (o) => afterLooks({ n: 1, passed: 0, here: true, looks: 8, looksLeft: true, morePlaces: true, batchAim: 3, ...o });

test("a batch, or one roof with no look left, goes on to the estimate", () => {
  assert.deepEqual(ask({ passed: 3 }), { to: "estimate" });
  assert.deepEqual(ask({ passed: 5, n: 3 }), { to: "estimate" });
  assert.deepEqual(ask({ passed: 1, looksLeft: false, looks: 24 }), { to: "estimate" });
});

test("while roofs of this place wait for a look, the first two rounds keep looking here", () => {
  for (const n of [1, 2]) for (const passed of [0, 1, 2]) assert.deepEqual(ask({ n, passed }), { to: "wait" });
});

test("three rounds in one place with nothing passed: the campaign looks elsewhere, and says so", () => {
  const r = ask({ n: 3, passed: 0, here: true, looks: 0 });
  assert.equal(r.to, "scan");
  assert.match(r.note, /no roof here passed inspection in three rounds of looks: look elsewhere/);
  // A place with no roof left to look at is left at once.
  assert.deepEqual(ask({ n: 1, here: false }), { to: "scan", note: "no roof here passed inspection: look elsewhere" });
});

test("every look spent and nothing passed: the campaign is closed with the count, not left hanging", () => {
  for (const n of [1, 2, 3]) for (const here of [true, false]) for (const morePlaces of [true, false]) {
    assert.deepEqual(ask({ n, here, morePlaces, looksLeft: false, looks: 24 }), { to: "closed", note: "none of the 24 roofs looked at passed inspection" });
  }
});

test("fewer roofs than a batch: one more place while the caps allow, otherwise cards of what it has", () => {
  assert.deepEqual(ask({ n: 3, passed: 2 }), { to: "scan", note: "only 2 roofs passed inspection so far: one more place" });
  assert.deepEqual(ask({ n: 1, passed: 1, here: false }), { to: "scan", note: "only 1 roof passed inspection so far: one more place" });
  assert.deepEqual(ask({ n: 3, passed: 2, morePlaces: false }), { to: "estimate" });
  assert.deepEqual(ask({ n: 1, passed: 2, here: false, morePlaces: false }), { to: "estimate" });
});

test("whatever the case, round three decides: the campaign never waits a fourth time", () => {
  for (const passed of [0, 1, 2, 3, 4]) for (const here of [true, false]) for (const looksLeft of [true, false]) for (const morePlaces of [true, false]) {
    const r = ask({ n: 3, passed, here, looksLeft, morePlaces, looks: looksLeft ? 16 : 24 });
    assert.ok(["estimate", "scan", "closed"].includes(r.to), JSON.stringify({ passed, here, looksLeft, morePlaces, r }));
    if (r.to !== "estimate") assert.ok(r.note.length > 20, "a move away from the roofs carries its reason");
    if (r.to === "closed") assert.equal(passed, 0, "a campaign with a roof that passed is never closed here");
    if (!passed) assert.notEqual(r.to, "estimate", "nothing to estimate when nothing passed");
  }
});
