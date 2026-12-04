// "Is your phone part of the patch gap?" The class demo's device check: a
// browser/OS version goes in, the actively exploited flaws (CISA KEV) it is still
// missing come out. Deterministic: KEV + NVD version ranges, no model call.
import { kevCatalog, nvdCve } from "./feeds.js";
import { assess, maxVersion } from "./versions.js";

// What we can check, mapped to NVD product names and KEV vendor/product filters.
export const PRODUCTS = {
  chrome: { label: "Chrome", cpe: "cpe:2.3:a:google:chrome", kev: [["Google", /chromium|chrome/i]] },
  edge: { label: "Edge", cpe: "cpe:2.3:a:microsoft:edge_chromium", kev: [["Google", /chromium/i], ["Microsoft", /edge/i]] },
  firefox: { label: "Firefox", cpe: "cpe:2.3:a:mozilla:firefox", kev: [["Mozilla", /firefox/i]] },
  safari: { label: "Safari", cpe: "cpe:2.3:a:apple:safari", kev: [["Apple", /multiple products|safari|webkit/i]] },
  ios: { label: "iOS", cpe: "cpe:2.3:o:apple:iphone_os", kev: [["Apple", /multiple products|ios/i]] },
  ipados: { label: "iPadOS", cpe: "cpe:2.3:o:apple:ipados", kev: [["Apple", /multiple products|ipados/i]] },
  macos: { label: "macOS", cpe: "cpe:2.3:o:apple:macos", kev: [["Apple", /multiple products|macos/i]] },
};

export const cleanVersion = (v) => String(v || "").trim().replace(/_/g, ".").match(/^\d+(\.\d+){0,3}/)?.[0] || "";

// Check one product/version. `limit` caps NVD lookups that are not cached yet.
export async function checkProduct(key, version, { since = "2025-01-01", nvd = nvdCve } = {}) {
  const p = PRODUCTS[key];
  const v = cleanVersion(version);
  if (!p || !v) return { product: key, version: v, checked: 0, exposed: [], fixTarget: null, skipped: true };
  const kev = await kevCatalog();
  const rows = kev.vulnerabilities.filter((k) => k.dateAdded >= since && p.kev.some(([vendor, re]) => k.vendorProject === vendor && re.test(k.product)));
  const exposed = [];
  let checked = 0;
  for (const k of rows) {
    const n = await nvd(k.cveID).catch(() => null);
    if (!n) continue;
    const r = assess({ cpe: p.cpe, version: v }, n.ranges);
    if (r.verdict === "unknown") continue;
    checked += 1;
    if (r.verdict === "affected") exposed.push({ cve: k.cveID, added: k.dateAdded, name: k.vulnerabilityName, fixedIn: r.fixedIn, ransomware: k.knownRansomwareCampaignUse === "Known" });
  }
  return { product: key, label: p.label, version: v, checked, exposed, fixTarget: maxVersion(exposed.map((e) => e.fixedIn)) };
}

// A device = browser + OS. Returns per-product results and a one-line verdict.
export async function checkDevice({ browser = {}, os = {} } = {}, opts = {}) {
  const parts = [];
  if (browser.name && PRODUCTS[browser.name]) parts.push(await checkProduct(browser.name, browser.version, opts));
  if (os.name && PRODUCTS[os.name]) parts.push(await checkProduct(os.name, os.version, opts));
  const exposed = parts.reduce((s, p) => s + p.exposed.length, 0);
  const advice = parts
    .filter((p) => p.exposed.length)
    .map((p) => `Install the latest ${p.label} update: ${p.exposed.length} actively exploited flaw${p.exposed.length > 1 ? "s are" : " is"} fixed in newer releases${p.fixTarget ? ` (NVD lists ${p.fixTarget} or later)` : ""}.`);
  return { parts, exposed, advice, checkedProducts: parts.filter((p) => !p.skipped).length };
}

// Pre-fetch NVD data for every checkable product so the class demo answers instantly.
export async function prewarm({ since = "2025-01-01", onProgress = () => {} } = {}) {
  const kev = await kevCatalog();
  const ids = new Set();
  for (const p of Object.values(PRODUCTS)) for (const k of kev.vulnerabilities) if (k.dateAdded >= since && p.kev.some(([vendor, re]) => k.vendorProject === vendor && re.test(k.product))) ids.add(k.cveID);
  let i = 0;
  for (const id of ids) {
    await nvdCve(id).catch(() => null);
    onProgress(++i, ids.size, id);
  }
  return ids.size;
}
