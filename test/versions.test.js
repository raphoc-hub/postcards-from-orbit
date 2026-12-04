import { test } from "node:test";
import assert from "node:assert/strict";
import { compareVersions, inRange, assess, maxVersion } from "../src/versions.js";

test("version ordering, including build numbers and pre-releases", () => {
  const cases = [["7.2", "7.2.0", 0], ["10.0.26100.9106", "10.0.26100.9711", -1], ["7.2.2-72806", "7.2-64570-4", 1], ["7.2.2-72806", "7.2.2-72806-1", -1], ["13.1-37.235", "14.1-43.56", -1], ["1.0.0-beta", "1.0.0", -1], ["8.9p1", "8.9", 1], ["157.0.8103.86", "157.0.8103.50", 1]];
  for (const [a, b, want] of cases) assert.equal(compareVersions(a, b), want, `${a} vs ${b}`);
});

test("ranges respect inclusive and exclusive bounds", () => {
  assert.ok(inRange("10.6.12", { versionEndExcluding: "10.6.23" }));
  assert.ok(!inRange("10.6.23", { versionEndExcluding: "10.6.23" }));
  assert.ok(inRange("10.3.0.18", { versionEndIncluding: "10.3.0.18" }));
  assert.ok(!inRange("11.0.1", { versionStartIncluding: "11.4.0", versionEndExcluding: "11.4.14" }));
});

test("assess: affected with the fix, not affected, product not listed, version-less entries", () => {
  const nas = { cpe: "cpe:2.3:o:synology:diskstation_manager", version: "7.2.2-72806" };
  const ranges = [
    { criteria: "cpe:2.3:o:synology:diskstation_manager:*:*:*:*:*:*:*:*", versionStartIncluding: "7.2", versionEndExcluding: "7.2-64570-4" },
    { criteria: "cpe:2.3:o:synology:diskstation_manager:*:*:*:*:*:*:*:*", versionStartIncluding: "7.2.2", versionEndExcluding: "7.2.2-72806-1" },
  ];
  assert.deepEqual([assess(nas, ranges).verdict, assess(nas, ranges).fixedIn], ["affected", "7.2.2-72806-1"]);
  assert.equal(assess({ ...nas, version: "7.2.2-72806-1" }, ranges).verdict, "not_affected");
  assert.equal(assess({ cpe: "cpe:2.3:o:microsoft:windows_11_24h2", version: "10.0.26100.9106" }, [{ criteria: "cpe:2.3:o:microsoft:windows_xp:-:sp3:*:*:*:*:*:*" }]).verdict, "not_affected");
  assert.equal(assess({ cpe: "cpe:2.3:a:microsoft:365_apps", version: "16.0.1" }, [{ criteria: "cpe:2.3:a:microsoft:365_apps:-:*:*:*:enterprise:*:*:*" }]).verdict, "unknown");
  assert.equal(assess(nas, []).verdict, "unknown");
  assert.equal(maxVersion(["7.13", "7.12", null]), "7.13");
});
