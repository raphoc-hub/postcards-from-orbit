// The patch-gap engine: which actively exploited (and freshly published) flaws hit
// this company's software, how urgent each one is, and which version fixes it.
// Everything here is deterministic: public feeds plus version-range arithmetic.
// The model reasons on top of these facts; it never decides whether a version
// number falls inside a range.
import { kevCatalog, nvdCve, epss, osvQuery, nvdRecentForProduct } from "./feeds.js";
import { assess, maxVersion, parseCpe, compareVersions } from "./versions.js";
import { todayKey } from "./config.js";

// KEV entries whose vendor/product could concern one of our assets.
export function kevCandidates(kev, assets, { since = "2024-01-01" } = {}) {
  const out = new Map();
  for (const k of kev.vulnerabilities) {
    for (const a of assets) {
      const m = a.kev;
      if (!m) continue;
      if (k.dateAdded < (m.since || since)) continue;
      if (!m.vendors.some((v) => v.toLowerCase() === String(k.vendorProject).toLowerCase())) continue;
      if (!m.products.some((p) => new RegExp(p, "i").test(k.product))) continue;
      const e = out.get(k.cveID) || { kev: k, assetIds: [] };
      e.assetIds.push(a.id);
      out.set(k.cveID, e);
    }
  }
  return out;
}

export function priorityScore(f, asset, today = todayKey()) {
  let s = 0;
  if (f.exploited) s += 100;
  if (f.kev?.ransomware === "Known") s += 25;
  s += { internet: 30, "staff-devices": 15, internal: 5 }[asset?.exposure] || 0;
  s += { critical: 20, high: 12, medium: 6, low: 2 }[asset?.criticality] || 0;
  s += Math.round((f.epss || 0) * 40);
  s += Math.round((f.cvss || 0) * 2);
  if (f.kev?.dueDate && f.kev.dueDate < today) s += 10;
  return s;
}
export const priorityLabel = (score) => (score >= 165 ? "P1" : score >= 125 ? "P2" : "P3");

const cpePrefix = (a) => {
  const c = parseCpe(a.cpe);
  return c ? `cpe:2.3:${c.part}:${c.vendor}:${c.product}` : null;
};

// Full scan. `nvdNewDays` > 0 also looks for brand-new (not yet exploited) CVEs.
export async function scan({ assets, sbom = { packages: [] }, since = "2024-01-01", nvdNewDays = 0, onProgress = () => {} }) {
  const started = Date.now();
  const kev = await kevCatalog();
  const cands = kevCandidates(kev, assets, { since });
  const findings = [];
  const errors = [];
  let i = 0;
  for (const [cve, { kev: k, assetIds }] of cands) {
    i += 1;
    let n = null;
    try {
      n = await nvdCve(cve);
    } catch (e) {
      errors.push(`${cve}: ${e.message}`);
    }
    for (const id of assetIds) {
      const a = assets.find((x) => x.id === id);
      const r = n ? assess(a, n.ranges) : { verdict: "unknown", fixedIn: null };
      findings.push({
        id: `${cve}@${a.id}`,
        cve,
        assetId: a.id,
        source: "kev",
        exploited: true,
        verdict: r.verdict,
        fixedIn: r.fixedIn,
        kev: { dateAdded: k.dateAdded, dueDate: k.dueDate, ransomware: k.knownRansomwareCampaignUse, requiredAction: k.requiredAction, name: k.vulnerabilityName },
        cvss: n?.cvss?.score ?? null,
        severity: n?.cvss?.severity ?? null,
        title: k.vulnerabilityName,
        description: (n?.description || k.shortDescription || "").slice(0, 1200),
        published: n?.published || null,
        references: n?.references?.slice(0, 4) || [],
      });
    }
    onProgress({ step: "kev", done: i, total: cands.size, cve });
  }

  if (nvdNewDays > 0) {
    for (const a of assets.filter((x) => x.watchNew && x.cpe)) {
      let recent = [];
      try {
        recent = await nvdRecentForProduct(cpePrefix(a), { days: nvdNewDays });
      } catch (e) {
        errors.push(`${a.id} recent: ${e.message}`);
      }
      for (const n of recent) {
        if (cands.has(n.id) || !(n.cvss?.score >= 7)) continue;
        const r = assess(a, n.ranges);
        if (r.verdict !== "affected") continue;
        findings.push({ id: `${n.id}@${a.id}`, cve: n.id, assetId: a.id, source: "nvd-new", exploited: false, verdict: r.verdict, fixedIn: r.fixedIn, kev: null, cvss: n.cvss.score, severity: n.cvss.severity, title: n.description.slice(0, 90), description: n.description.slice(0, 1200), published: n.published, references: n.references.slice(0, 4) });
      }
      onProgress({ step: "nvd-new", asset: a.id });
    }
  }

  if (sbom.packages?.length) {
    try {
      const kevIds = new Set(kev.vulnerabilities.map((k) => k.cveID));
      for (const pkg of await osvQuery(sbom.packages)) {
        for (const v of pkg.vulns) {
          const cve = v.aliases.find((x) => x.startsWith("CVE-")) || v.id;
          const fixes = v.fixed.filter((x) => compareVersions(x, pkg.version) > 0);
          findings.push({ id: `${v.id}@portal:${pkg.name}`, cve, assetId: "portal-app", package: { name: pkg.name, version: pkg.version }, source: "osv", exploited: kevIds.has(cve), verdict: "affected", fixedIn: fixes.length ? fixes.reduce((x, y) => (compareVersions(x, y) <= 0 ? x : y)) : null, kev: null, cvss: null, severity: v.severity, title: `${pkg.name} ${pkg.version}: ${v.summary}`.slice(0, 160), description: v.details, published: v.published, references: [`https://osv.dev/vulnerability/${v.id}`] });
        }
      }
      onProgress({ step: "osv" });
    } catch (e) {
      errors.push(`osv: ${e.message}`);
    }
  }

  // End-of-life runtimes: no security fixes at all, whatever the feeds say.
  for (const a of assets.filter((x) => x.runtime?.endOfLife && x.runtime.endOfLife < todayKey())) {
    findings.push({ id: `EOL-${a.runtime.name}-${a.runtime.version}@${a.id}`, cve: `EOL-${a.runtime.name}`, assetId: a.id, source: "eol", exploited: false, verdict: "affected", fixedIn: null, kev: null, cvss: 7.5, severity: "HIGH", title: `${a.runtime.name} ${a.runtime.version} reached end of life on ${a.runtime.endOfLife}: it gets no security fixes`, description: `${a.runtime.name} ${a.runtime.version} has been unsupported since ${a.runtime.endOfLife}. New vulnerabilities in it will never be fixed. Move to a supported release line.`, published: a.runtime.endOfLife, references: [] });
  }

  // Exploit probability for everything with a CVE id, then a priority per finding.
  const ids = [...new Set(findings.map((f) => f.cve).filter((c) => c.startsWith("CVE-")))];
  let scores = new Map();
  try {
    scores = await epss(ids);
  } catch (e) {
    errors.push(`epss: ${e.message}`);
  }
  for (const f of findings) {
    const e = scores.get(f.cve);
    f.epss = e?.epss ?? null;
    f.epssPercentile = e?.percentile ?? null;
    const asset = assets.find((a) => a.id === f.assetId) || { exposure: "internal", criticality: "high" };
    f.score = priorityScore(f, asset);
    f.priority = priorityLabel(f.score);
  }
  return { kevVersion: kev.catalogVersion, kevReleased: kev.dateReleased, candidates: cands.size, findings, errors, durationMs: Date.now() - started };
}

// One remediation target per asset: the lowest version that clears every
// affecting flaw we know a fixed version for.
export function remediationTargets(findings, assets) {
  const out = [];
  for (const a of assets) {
    const fs = findings.filter((f) => f.assetId === a.id && f.verdict === "affected");
    if (!fs.length) continue;
    const exploited = fs.filter((f) => f.exploited);
    const sbom = fs.some((f) => f.package);
    const packages = [...new Set(fs.filter((f) => f.package).map((f) => f.package.name))];
    out.push({
      assetId: a.id,
      name: a.name,
      current: a.version,
      // Package findings have one fix per package, not one version for the asset.
      target: sbom ? `${packages.length} package upgrade${packages.length === 1 ? "" : "s"}` : maxVersion(fs.map((f) => f.fixedIn)),
      packages: sbom ? packages : undefined,
      count: fs.length,
      exploited: exploited.length,
      ransomware: exploited.some((f) => f.kev?.ransomware === "Known"),
      topScore: Math.max(...fs.map((f) => f.score || 0)),
      cves: fs.map((f) => f.cve),
    });
  }
  return out.sort((x, y) => y.topScore - x.topScore);
}
