import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { estimate, recomputeProblems, inputProblems, displayFacts, allowedNumbers, numbersIn, ASSUMPTIONS } from "../src/orbit/estimate.js";

const sample = JSON.parse(fs.readFileSync(new URL("../docs/evidence/postcard_sample.json", import.meta.url), "utf8"));

test("the hand-made sample reproduces exactly", () => {
  const e = estimate({ areaM2: sample.area_m2, usableFraction: sample.assumptions.usable_fraction, yieldKwhPerKwp: sample.pvgis_kwh_per_kwp });
  assert.equal(sample.area_m2, 13588);
  assert.equal(sample.pvgis_kwh_per_kwp, 1436.52);
  assert.equal(e.kwp, 1631);
  assert.equal(e.kwp, sample.kwp);
  assert.equal(e.kwh_year, sample.kwh_year); // 2,342,332
  assert.equal(e.gwh_year, 2.34);
  assert.equal(e.homes, 669);
  assert.equal(e.homes, sample.homes);
  assert.deepEqual({ u: e.assumptions.usable_fraction, d: e.assumptions.kwp_per_m2, h: e.assumptions.home_kwh_year, t: e.assumptions.tilt_deg }, { u: 0.6, d: 0.2, h: 3500, t: sample.assumptions.tilt_deg });
  assert.deepEqual(recomputeProblems(e), []);
});

test("assumptions travel with every number, and homes are never rounded up", () => {
  const e = estimate({ areaM2: 1000, usableFraction: 0.5, yieldKwhPerKwp: 1399.9 });
  assert.equal(e.kwp, 100);
  assert.equal(e.kwh_year, 139990);
  assert.equal(e.homes, 39); // 39.997 homes is 39, not 40
  assert.deepEqual(Object.keys(e.assumptions).sort(), Object.keys(ASSUMPTIONS).sort());
  assert.deepEqual(e.inputs, { area_m2: 1000, usable_fraction: 0.5, pvgis_kwh_per_kwp: 1399.9 });
});

test("a tampered figure or a tampered yield is caught by the recomputation", () => {
  const e = estimate({ areaM2: 2400, usableFraction: 0.65, yieldKwhPerKwp: 1436.52 });
  assert.ok(recomputeProblems({ ...e, homes: e.homes + 500 }).some((p) => /homes/.test(p)));
  assert.ok(recomputeProblems({ ...e, kwp: 9999 }).some((p) => /kwp/.test(p)));
  assert.ok(recomputeProblems({ ...e, inputs: { ...e.inputs, pvgis_kwh_per_kwp: 2000 } }).length > 0, "outputs no longer match a changed yield");
  assert.ok(recomputeProblems({ ...e, inputs: { ...e.inputs, pvgis_kwh_per_kwp: 9999 } }).some((p) => /not a PVGIS value/.test(p)));
  assert.ok(inputProblems({ areaM2: 2400, usableFraction: 0.65, yieldKwhPerKwp: 9999 }).length);
  assert.ok(inputProblems({ areaM2: 2400, usableFraction: 1.2, yieldKwhPerKwp: 1400 }).length);
  assert.throws(() => estimate({ areaM2: 2400, usableFraction: 0.65, yieldKwhPerKwp: 9999 }));
  assert.ok(recomputeProblems({ kwp: 1 }).length);
});

test("only the stored figures may appear in a text", () => {
  const e = estimate({ areaM2: 13588, usableFraction: 0.6, yieldKwhPerKwp: 1436.52 });
  const f = displayFacts(e);
  assert.deepEqual([f.area, f.usable, f.kwp, f.energy, f.homes], ["13,588 m2", "60%", "1,631 kWp", "2.34 GWh a year", "669 homes"]);
  const allowed = allowedNumbers(e);
  for (const n of numbersIn(Object.values(f).join(" "))) assert.ok(allowed.has(n), `${n} should be allowed`);
  assert.deepEqual(numbersIn("13,588 m2 and CO2, 60% of it"), [13588, 60]);
  assert.ok(!allowed.has(99999));
});
