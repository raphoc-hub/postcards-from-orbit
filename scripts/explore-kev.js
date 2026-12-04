// One-off exploration: real affected-version ranges for exploited flaws in a typical SME stack.
import { kevCatalog, nvdCve } from "../src/feeds.js";
import { parseCpe } from "../src/versions.js";
const want = [["Fortinet", /fortios/i], ["Microsoft", /windows|win32k|office|outlook|excel|word/i], ["Google", /chromium|chrome/i], ["Apple", /multiple products|ios/i], ["Mitel", /micollab/i], ["Drupal", /core/i], ["RARLAB", /winrar/i], ["7-Zip", /7-zip/i], ["Synology", /diskstation|dsm/i], ["Veeam", /backup/i]];
const kev = await kevCatalog();
const rows = kev.vulnerabilities.filter((k) => k.dateAdded >= (process.argv[2] || "2025-06-01") && want.some(([v, re]) => k.vendorProject === v && re.test(k.product)));
console.log(`KEV ${kev.catalogVersion}: ${rows.length} candidate entries`);
const interesting = /windows_11_2[34]h2|^office$|365_apps|chrome$|iphone_os|micollab|^drupal$|fortios|winrar|7-zip|diskstation_manager|veeam_backup/;
for (const k of rows.sort((a, b) => (a.dateAdded < b.dateAdded ? -1 : 1))) {
  const n = await nvdCve(k.cveID).catch((e) => ({ error: e.message }));
  const ranges = (n?.ranges || []).map((r) => ({ ...parseCpe(r.criteria), ...r })).filter((r) => interesting.test(r.product));
  const summary = [...new Set(ranges.map((r) => `${r.product}${r.version !== "*" ? "=" + r.version : ""}${r.versionStartIncluding ? " >=" + r.versionStartIncluding : ""}${r.versionEndExcluding ? " <" + r.versionEndExcluding : ""}${r.versionEndIncluding ? " <=" + r.versionEndIncluding : ""}`))].slice(0, 6);
  console.log(`${k.dateAdded} ${k.cveID} ${k.vendorProject}/${k.product} cvss=${n?.cvss?.score ?? "?"} ransomware=${k.knownRansomwareCampaignUse} :: ${summary.join(" | ") || (n?.error ? "ERR " + n.error : "no matching cpe")}`);
}
