// The code printed with each card's address (its QR code and its written link carry it): only the
// person who received the card can take the building off the list. Anyone can see a roof's page,
// but a "not interested" or "this is wrong" without the card's code is refused, so nobody can opt
// out the buildings of others. The code is an HMAC of the roof's id under a secret made once and
// kept in the data folder (readable by this user only), so it can be checked without storing it.
// The public screens never show it: only the print sheet a person exports from the desk does.
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { DATA_DIR } from "../config.js";

const FILE = path.join(DATA_DIR, "orbit-card-secret.txt");
let secret = "";
function readSecret() {
  if (secret) return secret;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  try {
    // Made by whichever process needs it first (the register or the screens); never replaced.
    fs.writeFileSync(FILE, `${crypto.randomBytes(32).toString("base64url")}\n`, { mode: 0o600, flag: "wx" });
  } catch (err) {
    if (err.code !== "EEXIST") throw err;
  }
  secret = fs.readFileSync(FILE, "utf8").trim();
  return secret;
}
export const cardKey = (roofId) => crypto.createHmac("sha256", readSecret()).update(`roof:${roofId}`).digest("base64url").slice(0, 12);
export function validCardKey(roofId, k) {
  const given = Buffer.from(String(k || ""));
  const want = Buffer.from(cardKey(roofId));
  return given.length === want.length && crypto.timingSafeEqual(given, want);
}
// The address printed on a card: the roof's page, with the card's code.
export const printedRoofUrl = (baseUrl, roofId) => `${baseUrl}/roof/${roofId}?k=${cardKey(roofId)}`;
