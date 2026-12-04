// Which visits a folder holds, with Node alone (no package): the app's server (visit-build.js, visitIndex
// in http.js) and the static copy's build (scripts/build-static.js, which installs nothing) list them the same way.
import fs from "node:fs";
import path from "node:path";

// A visit's id is its folder name and part of its address: letters, digits, _ and - only.
export const validVisitId = (id) => typeof id === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]{5,39}$/.test(id);
// The only file names a visit folder may serve.
export const VISIT_FILES = new Set(["visit.json", "twin.json", "twin-today.jpg", "twin-context.jpg", "twin-detail-today.jpg", "twin-light.png"]);

// Plain text only, for a name shown on a page. The server passes its own, stricter cleanText.
const plain = (s, max) => String(s ?? "").normalize("NFKC").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

// The shipped visits, then every visit built in `base` (<id>/visit.json) that is not among them.
export function listVisitsIn(base, { shipped = [], clean = plain } = {}) {
  const out = [...shipped];
  let names = [];
  try {
    names = fs.readdirSync(base);
  } catch {}
  for (const id of names.sort()) {
    if (!validVisitId(id) || out.some((s) => s.id === id)) continue;
    try {
      const v = JSON.parse(fs.readFileSync(path.join(base, id, "visit.json"), "utf8"));
      out.push({ id, placeId: clean(v.placeId, 40), roofId: clean(v.roofId, 40) || id, name: clean(v.name, 90), lat: Number(v.lat) || null, lon: Number(v.lon) || null, auto: true });
    } catch {}
  }
  return out;
}
