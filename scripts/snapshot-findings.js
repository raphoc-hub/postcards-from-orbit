// Freeze today's real scan (deterministic) as an eval fixture, so analyst cases
// are graded against known ground truth even after the feeds move on.
import fs from "node:fs";
import { company } from "../src/company.js";
import { scan, remediationTargets } from "../src/patchgap.js";
import { CONFIG } from "../src/config.js";
const c = company();
const r = await scan({ assets: c.assets, sbom: { packages: [] }, since: CONFIG.schedule.kevSince, nvdNewDays: 0 });
const affected = r.findings.filter((f) => f.verdict === "affected" && f.exploited);
const targets = Object.fromEntries(remediationTargets(affected, c.assets).map((t) => [t.assetId, t.target]));
fs.writeFileSync("eval/fixtures/findings.json", JSON.stringify({ about: `Real CISA KEV + NVD scan of the fictional company, frozen on ${new Date().toISOString().slice(0, 10)} (catalogue ${r.kevVersion}). Ground truth for the analyst cases.`, kevVersion: r.kevVersion, targets, findings: affected }, null, 1));
console.log(`fixture: ${affected.length} exploited findings on ${Object.keys(targets).length} assets`, targets);
