// Public vulnerability feeds, cached on disk. No API keys needed (NVD_API_KEY is
// optional and only makes NVD faster).
//   CISA KEV   which flaws attackers are exploiting right now
//   FIRST EPSS probability a flaw gets exploited in the next 30 days
//   NVD        details, CVSS and machine-readable affected version ranges
//   CVE.org    the vendor's own affected-version data (fallback)
//   OSV        open-source package advisories (npm, PyPI, ...)
import fs from "node:fs";
import path from "node:path";
import { DATA_DIR } from "./config.js";

const CACHE = path.join(DATA_DIR, "cache");
const UA = "Vigia-AI-security-officer/0.2 (ESADE student project)";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function cacheFile(name) {
  fs.mkdirSync(CACHE, { recursive: true });
  return path.join(CACHE, name.replace(/[^a-zA-Z0-9._-]/g, "_"));
}
function readCache(name, maxAgeMs) {
  try {
    const f = cacheFile(name);
    if (Date.now() - fs.statSync(f).mtimeMs > maxAgeMs) return null;
    return JSON.parse(fs.readFileSync(f, "utf8"));
  } catch {
    return null;
  }
}
function writeCache(name, value) {
  const f = cacheFile(name);
  fs.writeFileSync(`${f}.tmp`, JSON.stringify(value));
  fs.renameSync(`${f}.tmp`, f);
  return value;
}

export async function getJSON(url, { method = "GET", body, timeout = 30_000, headers = {}, fetchImpl = globalThis.fetch } = {}) {
  for (let attempt = 1; ; attempt++) {
    let res;
    try {
      res = await fetchImpl(url, { method, headers: { "user-agent": UA, accept: "application/json", ...(body ? { "content-type": "application/json" } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(timeout) });
    } catch (err) {
      if (attempt >= 3) throw new Error(`${new URL(url).host}: ${err.message}`);
      await sleep(2000 * attempt);
      continue;
    }
    if (res.status === 404) return null;
    if ((res.status === 429 || res.status === 403 || res.status >= 500) && attempt < 4) {
      await sleep(6000 * attempt); // NVD answers 403/429 when rate-limited
      continue;
    }
    if (!res.ok) throw new Error(`${new URL(url).host}: HTTP ${res.status}`);
    return res.json();
  }
}

// ---------- CISA KEV ----------
export async function kevCatalog({ maxAgeMs = 6 * 3600_000, fetchImpl } = {}) {
  const hit = readCache("kev.json", maxAgeMs);
  if (hit) return hit;
  const d = await getJSON("https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json", { timeout: 60_000, fetchImpl });
  return writeCache("kev.json", { catalogVersion: d.catalogVersion, dateReleased: d.dateReleased, fetchedAt: new Date().toISOString(), vulnerabilities: d.vulnerabilities });
}

// ---------- FIRST EPSS ----------
export async function epss(cves, { maxAgeMs = 12 * 3600_000, fetchImpl } = {}) {
  const out = new Map();
  const missing = [];
  for (const c of new Set(cves)) {
    const hit = readCache(`epss-${c}.json`, maxAgeMs);
    if (hit) out.set(c, hit);
    else missing.push(c);
  }
  for (let i = 0; i < missing.length; i += 50) {
    const batch = missing.slice(i, i + 50);
    const d = await getJSON(`https://api.first.org/data/v1/epss?cve=${batch.join(",")}`, { fetchImpl });
    for (const row of d?.data || []) {
      const v = { epss: Number(row.epss), percentile: Number(row.percentile), date: row.date };
      out.set(row.cve, writeCache(`epss-${row.cve}.json`, v));
    }
  }
  return out;
}

// ---------- NVD ----------
let lastNvdCall = 0;
async function nvdThrottle() {
  const gap = process.env.NVD_API_KEY ? 700 : 6500; // public limit: 5 requests / 30 s
  const wait = lastNvdCall + gap - Date.now();
  if (wait > 0) await sleep(wait);
  lastNvdCall = Date.now();
}

export function normalizeNvd(v) {
  if (!v) return null;
  const desc = (v.descriptions || []).find((d) => d.lang === "en")?.value || "";
  const m = v.metrics || {};
  let cvss = null;
  for (const k of ["cvssMetricV40", "cvssMetricV31", "cvssMetricV30", "cvssMetricV2"]) {
    const row = (m[k] || []).find((x) => x.type === "Primary") || (m[k] || [])[0];
    if (row) {
      cvss = { version: row.cvssData.version, score: row.cvssData.baseScore, severity: row.cvssData.baseSeverity || row.baseSeverity || null, vector: row.cvssData.vectorString };
      break;
    }
  }
  const ranges = [];
  for (const conf of v.configurations || [])
    for (const node of conf.nodes || [])
      for (const cm of node.cpeMatch || [])
        if (cm.vulnerable) ranges.push(Object.fromEntries(Object.entries(cm).filter(([k]) => ["criteria", "versionStartIncluding", "versionStartExcluding", "versionEndIncluding", "versionEndExcluding"].includes(k))));
  return {
    id: v.id,
    published: v.published,
    lastModified: v.lastModified,
    status: v.vulnStatus,
    description: desc,
    cvss,
    cwes: [...new Set((v.weaknesses || []).flatMap((w) => (w.description || []).map((d) => d.value)))],
    ranges,
    references: (v.references || []).slice(0, 8).map((r) => r.url),
  };
}

export async function nvdCve(cveId, { maxAgeMs = 3 * 24 * 3600_000, fetchImpl } = {}) {
  const hit = readCache(`nvd-${cveId}.json`, maxAgeMs);
  if (hit) return hit;
  await nvdThrottle();
  const headers = process.env.NVD_API_KEY ? { apiKey: process.env.NVD_API_KEY } : {};
  const d = await getJSON(`https://services.nvd.nist.gov/rest/json/cves/2.0?cveId=${encodeURIComponent(cveId)}`, { headers, fetchImpl });
  const n = normalizeNvd(d?.vulnerabilities?.[0]?.cve);
  return n ? writeCache(`nvd-${cveId}.json`, n) : null;
}

// New CVEs for one product (any severity) published in a window of at most 120 days.
export async function nvdRecentForProduct(cpePrefix, { days = 7, fetchImpl } = {}) {
  const end = new Date();
  const start = new Date(end.getTime() - days * 24 * 3600_000);
  const name = `nvdrecent-${cpePrefix}-${end.toISOString().slice(0, 13)}.json`;
  const hit = readCache(name, 3 * 3600_000);
  if (hit) return hit;
  await nvdThrottle();
  const headers = process.env.NVD_API_KEY ? { apiKey: process.env.NVD_API_KEY } : {};
  const q = new URLSearchParams({ virtualMatchString: cpePrefix, pubStartDate: start.toISOString().replace("Z", ""), pubEndDate: end.toISOString().replace("Z", "") });
  const d = await getJSON(`https://services.nvd.nist.gov/rest/json/cves/2.0?${q}`, { headers, fetchImpl });
  const list = (d?.vulnerabilities || []).map((x) => normalizeNvd(x.cve)).filter(Boolean);
  for (const n of list) writeCache(`nvd-${n.id}.json`, n);
  return writeCache(name, list);
}

// ---------- CVE.org (vendor data; used when NVD has no ranges yet) ----------
export async function cveOrg(cveId, { maxAgeMs = 3 * 24 * 3600_000, fetchImpl } = {}) {
  const hit = readCache(`cveorg-${cveId}.json`, maxAgeMs);
  if (hit) return hit;
  const d = await getJSON(`https://cveawg.mitre.org/api/cve/${encodeURIComponent(cveId)}`, { fetchImpl });
  const cna = d?.containers?.cna;
  if (!cna) return null;
  return writeCache(`cveorg-${cveId}.json`, { id: cveId, affected: cna.affected || [], description: (cna.descriptions || []).find((x) => x.lang?.startsWith("en"))?.value || "" });
}

// ---------- OSV (open-source packages) ----------
export async function osvQuery(packages, { maxAgeMs = 12 * 3600_000, fetchImpl } = {}) {
  const key = `osv-${packages.map((p) => `${p.ecosystem}:${p.name}@${p.version}`).join(",")}`.slice(0, 180);
  const hit = readCache(`${key}.json`, maxAgeMs);
  if (hit) return hit;
  const d = await getJSON("https://api.osv.dev/v1/querybatch", { method: "POST", body: { queries: packages.map((p) => ({ package: { name: p.name, ecosystem: p.ecosystem }, version: p.version })) }, fetchImpl });
  const result = [];
  for (let i = 0; i < packages.length; i++) {
    const ids = (d?.results?.[i]?.vulns || []).map((v) => v.id);
    const vulns = [];
    for (const id of ids) {
      const v = readCache(`osvvuln-${id}.json`, 7 * 24 * 3600_000) || writeCache(`osvvuln-${id}.json`, await getJSON(`https://api.osv.dev/v1/vulns/${encodeURIComponent(id)}`, { fetchImpl }));
      if (!v) continue;
      const affected = (v.affected || []).find((a) => a.package?.name === packages[i].name) || {};
      const fixed = (affected.ranges || []).flatMap((r) => (r.events || []).map((e) => e.fixed).filter(Boolean));
      vulns.push({ id: v.id, aliases: v.aliases || [], summary: v.summary || "", details: String(v.details || "").slice(0, 1200), severity: v.database_specific?.severity || null, fixed, published: v.published });
    }
    result.push({ ...packages[i], vulns });
  }
  return writeCache(`${key}.json`, result);
}
