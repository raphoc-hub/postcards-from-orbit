// The company Vigía protects, loaded from company/*.json (a designed, fictional
// company: see company/profile.json). Swap these files to protect another company.
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./config.js";

const DIR = process.env.COMPANY_DIR ? path.resolve(process.env.COMPANY_DIR) : path.join(ROOT, "company");
const read = (f) => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8"));

let cache = null;
export function company() {
  if (cache) return cache;
  const profile = read("profile.json");
  const { assets } = read("assets.json");
  const vendors = read("vendors.json");
  let sbom = { packages: [] };
  try {
    const pkg = read(path.join("portal", "package.json"));
    sbom = { name: pkg.name, runtime: pkg.engines?.node || "", packages: Object.entries(pkg.dependencies || {}).map(([name, version]) => ({ ecosystem: "npm", name, version: String(version).replace(/^[\^~=]/, "") })) };
  } catch {}
  cache = { dir: DIR, profile, assets, vendors: vendors.vendors, purchaseOrders: vendors.purchaseOrders, invoiceHistory: vendors.invoiceHistory, sbom };
  return cache;
}

export const assetById = (id) => company().assets.find((a) => a.id === id) || null;
export const vendorById = (id) => company().vendors.find((v) => v.id === id) || null;
export const internalDomain = () => company().profile.domain;
