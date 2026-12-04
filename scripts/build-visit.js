#!/usr/bin/env node
// Build the visit of one roof by hand. The runner does this by itself for every card, while the
// batch waits for a person; this command is for a roof whose visit failed, or to build one again.
//   npm run orbit:visit -- <roofId>     a roof of the current campaign (data/orbit/orbit.json);
//                                       the visit goes to data/orbit-sites/<roofId>/
// Needs the network (Spanish cadastre and the photo service of the roof's region, all key-less). No
// model is called. A visit built by code is never shipped with the app (public/orbit/visit/ holds
// only the two prepared by hand): it belongs to the campaign whose roof it shows.
import path from "node:path";
import { ROOT } from "../src/config.js";
import { readJSON } from "../src/store.js";
import { OFILES } from "../src/orbit/paths.js";
import { buildVisit, validVisitId } from "../src/orbit/visit-build.js";

const id = process.argv.slice(2).find((a) => !a.startsWith("--"));
if (!validVisitId(id || "")) {
  console.error("Usage: npm run orbit:visit -- <roofId>");
  process.exit(1);
}
const db = readJSON(OFILES.db, {});
const roof = (db.roofs || []).find((r) => r.id === id);
if (!roof) {
  console.error(`No roof ${id} in ${path.relative(ROOT, OFILES.db)}.`);
  process.exit(1);
}
try {
  const place = (db.places || []).find((p) => p.id === roof.placeId) || null;
  const v = await buildVisit(roof, { place });
  console.log(`Visit built for ${roof.ref} in ${v.seconds} s: ${v.parts} building parts, ${v.blocks} blocks of panels on about ${Math.round(v.drawnShare * 100)}% of the roof (the estimate assumes ${Math.round(v.usable * 100)}%), ${(v.bytes / 1e6).toFixed(2)} MB.`);
  console.log(`Open /visit?site=${id}`);
} catch (err) {
  console.error(`No visit for ${id}: ${err.message}`);
  process.exit(1);
}
