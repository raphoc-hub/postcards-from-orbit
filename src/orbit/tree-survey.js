// Reads the trees of one roof's plot from the public sources: the infrared photo of the roof's
// window, the register's plots and its building parts. The arithmetic is in trees.js; this file
// only fetches and puts things in the window's own metres. Catalonia only: the infrared photo is
// published there and nowhere else in Spain as an open map service.
import fs from "node:fs";
import { decodePng, treesOfPlot } from "./trees.js";
import { composeWindow, parseParts } from "./visit-build.js";
import * as sources from "./sources.js";

export const TREE_PHOTO_PX = 1024; // a 560 m window: about 0.55 m a pixel, enough for a crown

export async function surveyTrees(roof, { fetchPlots = sources.fetchPlots, fetchParts = sources.fetchBuildingParts, fetchOutlines = sources.fetchBuildings, fetchInfrared = sources.fetchInfrared, rules = {} } = {}) {
  const win = composeWindow(roof);
  const toM = (la, lo) => [(lo - win.lon0) * win.mlon, -(la - win.lat0) * win.mlat];
  const toLatLon = ([x, z]) => [win.lat0 - z / win.mlat, win.lon0 + x / win.mlon];
  const [plotsAns, partsAns, outlines, ir] = await Promise.all([
    fetchPlots(win.core),
    fetchParts(win.core),
    fetchOutlines(win.core).then((a) => (a?.buildings || []).flatMap((b) => (b.polygons || []).filter((q) => q?.exterior?.length >= 3))).catch(() => null),
    fetchInfrared(win.core, { width: TREE_PHOTO_PX, height: TREE_PHOTO_PX }),
  ]);
  const picture = decodePng(fs.readFileSync(ir.file));
  const roofPolys = (roof.polygons || []).filter((p) => p?.exterior?.length >= 3);
  const buildings = parseParts(partsAns.xml, win, { footprints: [...roofPolys, ...(outlines || [])], complete: Array.isArray(outlines), ownRef: roof.ref || "" }).map((p) => p.ring);
  // A plot may be in several pieces: the piece the roof stands on is the one that counts.
  const roofRings = roofPolys.map((p) => p.exterior.map(([la, lo]) => toM(la, lo)));
  const plots = (plotsAns.plots || []).flatMap((p) => p.polygons.map((q) => ({ ref: p.ref, areaM2: p.polygons.length === 1 ? p.areaM2 : null, ring: q.exterior.map(([la, lo]) => toM(la, lo)) })));
  for (const p of plots) if (p.areaM2 === null) p.areaM2 = Math.abs(p.ring.reduce((s, a, i) => s + a[0] * p.ring[(i + 1) % p.ring.length][1] - p.ring[(i + 1) % p.ring.length][0] * a[1], 0)) / 2;
  const mine = plots.filter((p) => p.ref === roof.ref);
  if (mine.length > 1) {
    const mid = roofRings[0].reduce((s, q) => [s[0] + q[0] / roofRings[0].length, s[1] + q[1] / roofRings[0].length], [0, 0]);
    const inside = (ring, [x, z]) => { let ins = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, zi] = ring[i], [xj, zj] = ring[j]; if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) ins = !ins; } return ins; };
    const keep = mine.find((p) => inside(p.ring, mid)) || mine.sort((a, b) => b.areaM2 - a.areaM2)[0];
    for (const p of mine) if (p !== keep) p.ref = `${p.ref}#`;
  }
  const { trees, crowns } = treesOfPlot({ ref: roof.ref, picture, half: win.half, plots, buildings, roofRings, toLatLon }, rules);
  if (trees) Object.assign(trees, { source: `${ir.source}; ${plotsAns.source}`, fetchedAt: ir.fetchedAt, pixelM: Math.round(((2 * win.half) / picture.width) * 100) / 100 });
  return { trees, crowns, win };
}
