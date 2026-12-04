// Run the patch-gap scan against live public feeds and print what it finds.
// Deterministic (no model calls). Warms the feed cache in data/cache for the runner.
//   node scripts/scan-now.js [--since 2025-01-01] [--new-days 7]
import { company } from "../src/company.js";
import { scan, remediationTargets } from "../src/patchgap.js";
import { CONFIG } from "../src/config.js";
const arg = (k, d) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : d);
const c = company();
const res = await scan({ assets: c.assets, sbom: c.sbom, since: arg("--since", CONFIG.schedule.kevSince), nvdNewDays: Number(arg("--new-days", 7)), onProgress: (p) => p.step === "kev" && p.done % 10 === 0 && console.error(`  ${p.done}/${p.total}`) });
const aff = res.findings.filter((f) => f.verdict === "affected");
console.log(`KEV catalogue ${res.kevVersion} · ${res.candidates} candidate exploited flaws · ${res.findings.length} checks · ${aff.length} affected (${aff.filter((f) => f.exploited).length} exploited) · ${res.findings.filter((f) => f.verdict === "unknown").length} need review · ${(res.durationMs / 1000).toFixed(0)} s`);
if (res.errors.length) console.log("errors:", res.errors.slice(0, 5));
console.log("\nBy asset (code-computed fix target):");
for (const t of remediationTargets(res.findings, c.assets)) console.log(`  ${t.name.padEnd(52)} ${t.current.padEnd(18)} -> ${String(t.target).padEnd(16)} ${t.count} flaws, ${t.exploited} exploited${t.ransomware ? ", RANSOMWARE" : ""}, top score ${t.topScore}`);
console.log("\nTop 15 findings:");
for (const f of aff.sort((a, b) => b.score - a.score).slice(0, 15)) console.log(`  ${f.priority} ${String(f.score).padStart(3)} ${f.cve.padEnd(17)} ${f.assetId.padEnd(14)} ${f.exploited ? `KEV ${f.kev?.dateAdded || "(via OSV alias)"}` : "new        "} cvss ${f.cvss ?? "-"} epss ${f.epss ?? "-"} fixed ${f.fixedIn ?? "?"} | ${f.title.slice(0, 60)}`);
console.log("\nNeeds review (no machine-readable version data):", res.findings.filter((f) => f.verdict === "unknown").map((f) => `${f.cve}@${f.assetId}`).join(", ") || "none");
console.log("Not affected (checked and clean):", [...new Set(res.findings.filter((f) => f.verdict === "not_affected").map((f) => f.assetId))].join(", "));
