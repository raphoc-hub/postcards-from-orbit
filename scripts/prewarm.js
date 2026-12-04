// Fetch and cache everything the live demo needs, so nothing waits on NVD's rate limit:
// the company scan and the device check's browser/OS data.
import { prewarm } from "../src/devices.js";
import { company } from "../src/company.js";
import { scan } from "../src/patchgap.js";
import { CONFIG } from "../src/config.js";
const n = await prewarm({ onProgress: (i, total) => i % 10 === 0 && console.error(`  devices ${i}/${total}`) });
console.log(`Device check: ${n} exploited flaws cached.`);
const c = company();
const r = await scan({ assets: c.assets, sbom: c.sbom, since: CONFIG.schedule.kevSince, nvdNewDays: 7 });
console.log(`Company scan: ${r.candidates} exploited flaws checked, ${r.findings.filter((f) => f.verdict === "affected" && f.exploited).length} affect the company.`);
