// The estimate. Code only: no model ever does this arithmetic.
//   kWp   = roof area x usable fraction x panel density
//   kWh   = kWp x PVGIS yearly yield (kWh per kWp)
//   homes = kWh / yearly use of one home
// Every number is stored with the inputs and assumptions that produced it, so it
// can be recomputed and checked before anything is shown (guards.js).

export const ASSUMPTIONS = Object.freeze({
  usable_fraction: 0.6, // default share of the roof that can carry panels; the inspector may lower or raise it
  kwp_per_m2: 0.2, // panel density
  home_kwh_year: 3500, // yearly electricity use of one home
  tilt_deg: 10, // panel tilt used for the PVGIS yield
  system_loss_pct: 14, // PVGIS system losses
});

export const LIMITS = Object.freeze({
  yield: [500, 2400], // kWh per kWp per year; outside this PVGIS was not the source
  usable: [0.05, 0.9],
  area: [1, 2_000_000],
});

export function inputProblems({ areaM2, usableFraction, yieldKwhPerKwp }) {
  const p = [];
  const within = (v, [lo, hi]) => Number.isFinite(v) && v >= lo && v <= hi;
  if (!within(areaM2, LIMITS.area)) p.push(`Roof area ${areaM2} m2 is not plausible.`);
  if (!within(usableFraction, LIMITS.usable)) p.push(`Usable fraction ${usableFraction} is outside ${LIMITS.usable[0]} to ${LIMITS.usable[1]}.`);
  if (!within(yieldKwhPerKwp, LIMITS.yield)) p.push(`Solar yield ${yieldKwhPerKwp} kWh/kWp is outside ${LIMITS.yield[0]} to ${LIMITS.yield[1]}: not a PVGIS value.`);
  return p;
}

export function estimate({ areaM2, usableFraction = ASSUMPTIONS.usable_fraction, yieldKwhPerKwp, assumptions = {} }) {
  const a = { ...ASSUMPTIONS, ...assumptions, usable_fraction: usableFraction };
  const problems = inputProblems({ areaM2, usableFraction, yieldKwhPerKwp });
  if (problems.length) throw new Error(problems.join(" "));
  const kwpRaw = areaM2 * usableFraction * a.kwp_per_m2;
  const kwh = Math.round(kwpRaw * yieldKwhPerKwp);
  return {
    inputs: { area_m2: areaM2, usable_fraction: usableFraction, pvgis_kwh_per_kwp: yieldKwhPerKwp },
    assumptions: a,
    kwp: Math.round(kwpRaw),
    kwh_year: kwh,
    gwh_year: Math.round(kwh / 1e4) / 100,
    homes: Math.floor(kwh / a.home_kwh_year), // rounded down: never overstate
  };
}

// Recompute from the stored inputs and compare with the stored outputs.
export function recomputeProblems(stored) {
  if (!stored?.inputs || !stored?.assumptions) return ["The estimate has no stored inputs."];
  let fresh;
  try {
    fresh = estimate({ areaM2: stored.inputs.area_m2, usableFraction: stored.inputs.usable_fraction, yieldKwhPerKwp: stored.inputs.pvgis_kwh_per_kwp, assumptions: stored.assumptions });
  } catch (e) {
    return [e.message];
  }
  const p = [];
  for (const k of ["kwp", "kwh_year", "gwh_year", "homes"]) if (stored[k] !== fresh[k]) p.push(`${k} is ${stored[k]} but the recomputation gives ${fresh[k]}.`);
  return p;
}

const en = (n, d = 0) => Number(n).toLocaleString("en-GB", { minimumFractionDigits: d, maximumFractionDigits: d });

// The only number strings that may appear on a card or roof page.
export function displayFacts(est) {
  const big = est.kwh_year >= 1e6;
  return {
    area: `${en(est.inputs.area_m2)} m2`,
    usable: `${en(est.inputs.usable_fraction * 100)}%`,
    kwp: `${en(est.kwp)} kWp`,
    energy: big ? `${en(est.gwh_year, 2)} GWh a year` : `${en(est.kwh_year / 1000)} MWh a year`,
    kwh: `${en(est.kwh_year)} kWh a year`,
    homes: `${en(est.homes)} homes`,
    yield: `${en(est.inputs.pvgis_kwh_per_kwp, 2)} kWh per kWp a year`,
  };
}

// Every numeric value a text about this estimate may contain.
export function allowedNumbers(est) {
  const a = est.assumptions;
  const vals = [est.inputs.area_m2, est.inputs.usable_fraction * 100, est.inputs.usable_fraction, est.kwp, est.kwh_year, est.gwh_year, Math.round(est.kwh_year / 1000), Math.round(est.kwp / 10) / 100, est.homes, est.inputs.pvgis_kwh_per_kwp, Math.round(est.inputs.pvgis_kwh_per_kwp), a.kwp_per_m2, a.home_kwh_year, a.tilt_deg, a.system_loss_pct];
  return new Set(vals.map((v) => Number(Number(v).toFixed(4))));
}

// Numbers found in a text ("1,631", "2.34", "60%"), parsed in English notation.
// Digits glued to a letter (the 2 of "m2") are units, not figures.
export function numbersIn(text) {
  return [...String(text ?? "").matchAll(/(?<![A-Za-z\d.,])\d[\d,]*(?:\.\d+)?/g)].map((m) => Number(m[0].replace(/,/g, ""))).filter(Number.isFinite);
}
