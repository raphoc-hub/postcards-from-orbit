// Version comparison and CPE matching, deterministic. The model never decides
// whether a version number is inside a range: code does.

const isNum = (t) => /^\d+$/.test(t);
export const tokens = (v) => String(v ?? "").toLowerCase().match(/\d+|[a-z]+/g) || [];

function compareTokens(A, B) {
  const n = Math.max(A.length, B.length);
  for (let i = 0; i < n; i++) {
    const x = A[i];
    const y = B[i];
    if (x === undefined || y === undefined) {
      const rest = (x === undefined ? B : A).slice(i);
      if (rest.every((t) => t === "0")) return 0;
      return x === undefined ? -1 : 1;
    }
    if (isNum(x) && isNum(y)) {
      const d = Number(x) - Number(y);
      if (d) return d < 0 ? -1 : 1;
    } else if (x !== y) {
      if (isNum(x)) return 1; // "1.0.1" > "1.0.beta"
      if (isNum(y)) return -1;
      return x < y ? -1 : 1;
    }
  }
  return 0;
}

// Compare two version strings: -1, 0 or 1. The part before the first "-" is the
// version, anything after it a build or pre-release, so "7.2.2-72806" (DSM 7.2.2,
// build 72806) is newer than "7.2-64570-4" and "13.1-37.235" orders by 13.1 first.
// "7.2" equals "7.2.0"; "8.9p1" > "8.9"; "1.0.0-beta" < "1.0.0" < "1.0.0-1".
export function compareVersions(a, b) {
  const [mainA, ...restA] = String(a ?? "").toLowerCase().split("-");
  const [mainB, ...restB] = String(b ?? "").toLowerCase().split("-");
  const main = compareTokens(tokens(mainA), tokens(mainB));
  if (main) return main;
  const ra = tokens(restA.join("-"));
  const rb = tokens(restB.join("-"));
  if (!ra.length && !rb.length) return 0;
  if (!ra.length) return isNum(rb[0]) ? -1 : 1; // a release is older than its builds, newer than its pre-releases
  if (!rb.length) return isNum(ra[0]) ? 1 : -1;
  return compareTokens(ra, rb);
}

export function inRange(version, r) {
  if (!version) return false;
  if (r.versionStartIncluding && compareVersions(version, r.versionStartIncluding) < 0) return false;
  if (r.versionStartExcluding && compareVersions(version, r.versionStartExcluding) <= 0) return false;
  if (r.versionEndIncluding && compareVersions(version, r.versionEndIncluding) > 0) return false;
  if (r.versionEndExcluding && compareVersions(version, r.versionEndExcluding) >= 0) return false;
  return true;
}

// "cpe:2.3:o:fortinet:fortios:7.2.8:*:*:*:*:*:*:*" -> parts (with \: escapes respected).
export function parseCpe(cpe) {
  const parts = String(cpe ?? "").split(/(?<!\\):/);
  if (parts[0] !== "cpe" || parts[1] !== "2.3") return null;
  const [, , part, vendor, product, version = "*", update = "*", , , , targetSw = "*"] = parts;
  return { part, vendor, product, version, update, targetSw };
}

// Does one NVD cpeMatch entry apply to this asset? true / false, or null when
// the entry carries no usable version (e.g. "cpe:...:365_apps:-:...", a product
// that is patched by the vendor's update channel): a human or the model must check.
export function cpeApplies(asset, match) {
  const m = parseCpe(match.criteria);
  const a = parseCpe(asset.cpe);
  if (!m || !a || m.vendor !== a.vendor || m.product !== a.product) return false;
  const hasRange = match.versionStartIncluding || match.versionStartExcluding || match.versionEndIncluding || match.versionEndExcluding;
  if (m.version === "-" && !hasRange) return null;
  if (m.version !== "*" && !hasRange) {
    if (compareVersions(m.version, asset.version) !== 0) return false;
    if (m.update !== "*" && m.update !== "-" && asset.update && m.update !== String(asset.update).toLowerCase()) return false;
    return true;
  }
  if (!hasRange) return m.version === "*"; // every version of the product
  return inRange(asset.version, match);
}

// Verdict for one asset against one CVE's vulnerable cpeMatch list.
// affected: a range matches. not_affected: the CVE lists affected products and
// either ours is not among them or no range matches our version. unknown: NVD has
// no machine-readable data yet, or only version-less entries for our product.
export function assess(asset, ranges) {
  const a = parseCpe(asset.cpe);
  if (!a) return { verdict: "unknown", fixedIn: null, matched: [] };
  if (!(ranges || []).length) return { verdict: "unknown", fixedIn: null, matched: [], reason: "no NVD version data yet" };
  const own = ranges.filter((r) => {
    const m = parseCpe(r.criteria);
    return m && m.vendor === a.vendor && m.product === a.product;
  });
  if (!own.length) return { verdict: "not_affected", fixedIn: null, matched: [], reason: "our product is not in NVD's affected list" };
  const verdicts = own.map((r) => cpeApplies(asset, r));
  const matched = own.filter((r, i) => verdicts[i] === true);
  if (!matched.length) return { verdict: verdicts.includes(null) ? "unknown" : "not_affected", fixedIn: null, matched: [] };
  const fixes = matched.map((r) => r.versionEndExcluding).filter(Boolean);
  const fixedIn = fixes.length ? fixes.reduce((x, y) => (compareVersions(x, y) >= 0 ? x : y)) : null;
  return { verdict: "affected", fixedIn, matched };
}

// The smallest version that clears every listed fix (the highest fixedIn).
export const maxVersion = (list) => list.filter(Boolean).reduce((x, y) => (x === null || compareVersions(y, x) > 0 ? y : x), null);
