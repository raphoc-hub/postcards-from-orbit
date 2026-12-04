// The visits' data: for every site prepared by hand, the 3D model built from the building register and
// the eye-level views. (Visits built by code alone are checked in orbit-visit-auto.test.js.)
// No network and no browser: the files on disk and the pure geometry code are checked directly.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildMesh, eyeOf, LIMITS, FLOATS, RIM, CROWN_VERTS, TRUNK_VERTS } from "../public/orbit/twin.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "public", "orbit", "visit");
const index = JSON.parse(fs.readFileSync(path.join(root, "index.json"), "utf8"));
const ringArea = (r) => Math.abs(r.reduce((s, p, i) => s + p[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * p[1], 0)) / 2;
const inside = (r, x, z) => r.reduce((c, a, i) => {
  const b = r[(i + 1) % r.length];
  return (a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0] ? !c : c;
}, false);
const sites = index.sites.map((entry) => {
  const dir = path.join(root, entry.id);
  const site = JSON.parse(fs.readFileSync(path.join(dir, "visit.json"), "utf8"));
  return { entry, dir, site, twin: JSON.parse(fs.readFileSync(path.join(dir, site.twin), "utf8")), label: entry.id || "the first site" };
});

test("the list of visits matches what is on disk", () => {
  assert.equal(sites.filter((s) => !s.entry.auto).length, 2, "prepared by hand: one visit of a place and one of a roof that has a card");
  assert.equal(index.sites.filter((s) => s.id === "").length, 1, "exactly one site lives at the top");
  for (const { entry, site } of sites) {
    assert.match(entry.id, /^([0-9A-Z]{14})?$/, "a site folder is a cadastre reference");
    assert.equal(site.placeId, entry.placeId);
    assert.equal(site.roofId ?? null, entry.roofId);
    if (entry.roofId) {
      assert.equal(entry.id, entry.roofId, "a roof's visit lives in the folder named after the roof");
      assert.equal(site.source.cadastreRef, entry.roofId);
    }
  }
});

for (const { entry, dir, site, twin, label } of sites.filter((s) => !s.entry.auto)) {
  test(`${label}: every building part of the model is a valid solid`, () => {
    assert.ok(twin.parts.length >= 50, "the model should hold the whole block, not one building");
    for (const p of twin.parts) {
      assert.match(p.id, /^[0-9A-Z]{14}_part\d+$/, "parts keep their register id");
      assert.ok(p.ring.length >= 3 && p.h > 2 && p.h < 40, `${p.id}: ${p.ring.length} corners, ${p.h} m`);
      assert.equal(p.tris.length % 3, 0);
      assert.equal(p.tris.length / 3, p.ring.length - 2, `${p.id}: a roof of n corners needs n - 2 triangles`);
      assert.ok(p.tris.every((i) => Number.isInteger(i) && i >= 0 && i < p.ring.length));
      // The roof triangles cover the outline exactly: no gap and no overlap.
      let a = 0;
      for (let i = 0; i < p.tris.length; i += 3) a += ringArea([p.ring[p.tris[i]], p.ring[p.tris[i + 1]], p.ring[p.tris[i + 2]]]);
      assert.ok(Math.abs(a - ringArea(p.ring)) <= 0.01 * ringArea(p.ring) + 0.5, `${p.id}: roof ${a.toFixed(1)} m2 against outline ${ringArea(p.ring).toFixed(1)} m2`);
      assert.ok(p.ring.every(([x, z]) => Math.abs(x) < 2000 && Math.abs(z) < 2000), `${p.id} is far outside the window`);
    }
  });

  test(`${label}: the roof view stands on the building the visit is about`, () => {
    const roof = twin.spots.find((s) => s.id === "roof");
    const under = twin.parts.filter((p) => inside(p.ring, roof.x, roof.z));
    assert.equal(under.length, 1, "the roof standpoint must stand on exactly one building part");
    assert.ok(under[0].id.startsWith(`${site.source.cadastreRef}_`), "and that part belongs to the register entry the page names");
    assert.equal(roof.y, under[0].h, "the view stands at roof height");
    if (!entry.id) {
      const a = ringArea(under[0].ring);
      assert.ok(a > 27000 && a < 28500, `the hall is ${Math.round(a)} m2; the register outline gives about 27,700`);
    } else {
      // The whole building (all its parts) is about the size the pipeline works with: 3,233 m2.
      const all = twin.parts.filter((p) => p.id.startsWith(`${entry.roofId}_`)).reduce((s, p) => s + ringArea(p.ring), 0);
      assert.ok(all > 3000 && all < 3500, `the building is ${Math.round(all)} m2 in the model`);
    }
  });

  test(`${label}: each standpoint stands in the model where its eye-level view is, and none is a dead end`, () => {
    assert.deepEqual(twin.spots.map((s) => s.id).sort(), site.nodes.map((n) => n.id).sort());
    const ids = new Set(site.nodes.map((n) => n.id));
    for (const s of twin.spots) {
      assert.ok(Math.abs(s.x) < twin.core.half && Math.abs(s.z) < twin.core.half, `${s.id} is outside the sharp photo`);
      assert.ok(s.y >= 0 && s.y < 40);
    }
    assert.equal(twin.spots.find((s) => s.id === "street").y, 0, "the street view stands on the ground");
    for (const n of site.nodes) {
      assert.ok(fs.statSync(path.join(dir, n.src)).size > 100000, `${n.src} is missing or empty`);
      assert.ok(n.short && n.short.length <= 14, `${n.id} needs a short name for its landing circle`);
      assert.ok(n.links.length >= 1, `${n.id} is a dead end`);
      for (const l of n.links) {
        assert.ok(ids.has(l.to) && l.to !== n.id, `${n.id} links to ${l.to}`);
        assert.ok(Number.isFinite(l.yaw) && Math.abs(l.yaw) <= Math.PI && Math.abs(l.pitch || 0) < 1.4);
        assert.ok(l.label && l.label.length <= 28, "labels must fit on a phone");
      }
      assert.ok(n.map.x > 0 && n.map.x < 1 && n.map.y > 0 && n.map.y < 1, `${n.id} is off the map`);
    }
    const seen = new Set([site.nodes[0].id]);
    for (const queue = [site.nodes[0]]; queue.length; ) for (const l of queue.shift().links) if (!seen.has(l.to)) { seen.add(l.to); queue.push(site.nodes.find((n) => n.id === l.to)); }
    assert.deepEqual([...seen].sort(), [...ids].sort(), "every standpoint can be reached on foot");
  });

  test(`${label}: the pictures exist and the page tells real from generated`, () => {
    for (const f of [twin.core.today, twin.core.after, twin.context.src, twin.sky.src, twin.sky.haze, twin.light, twin.detail.today, twin.detail.after, site.map.src]) assert.ok(fs.statSync(path.join(dir, f)).size > 100, `${f} is missing`);
    assert.match(site.aboveDisclosure, /Real:.*Estimated:.*Drawn by rule.*Generated/s);
    assert.match(site.disclosure, /generated/i);
    assert.match(twin.about, /not measured/);
    assert.match(site.source.note, entry.roofId ? /worked out by the pipeline/ : /no card/i);
    assert.ok(twin.sky.sunEl > 0.3 && twin.sky.sunEl < 0.7, "the sun is low but up");
  });

  test(`${label}: the mesh has the ground, every roof, every wall and every tree, with outward walls`, () => {
    const m = buildMesh(twin);
    const corners = twin.parts.reduce((s, p) => s + p.ring.length, 0);
    const roofTris = twin.parts.reduce((s, p) => s + p.tris.length / 3, 0);
    const onGround = twin.trees.filter((t) => t[2] === 0).length;
    assert.equal(m.length / FLOATS, 6 + roofTris * 3 + corners * 6 + twin.trees.length * CROWN_VERTS + onGround * TRUNK_VERTS);
    assert.ok(m.every(Number.isFinite));
    // Walls: level, unit-length normals that point out of their part (a step along the normal leaves the
    // outline, a step against it enters), rising to a rim above the roof.
    let v = 6;
    for (const p of twin.parts) {
      v += p.tris.length;
      let top = 0;
      for (let i = 0; i < p.ring.length; i++, v += 6) {
        const [x, , z, nx, ny, nz, kind, floors, , h] = m.subarray(v * FLOATS, v * FLOATS + FLOATS);
        assert.equal(kind, 2);
        assert.equal(ny, 0);
        assert.equal(floors, p.floors);
        assert.ok(Math.abs(h - p.h) < 1e-4);
        assert.ok(Math.abs(Math.hypot(nx, nz) - 1) < 1e-3, `${p.id}: wall ${i} has no length`);
        const b = p.ring[(i + 1) % p.ring.length];
        const mx = (x + b[0]) / 2, mz = (z + b[1]) / 2;
        if (Math.hypot(b[0] - x, b[1] - z) > 0.5) {
          assert.ok(!inside(p.ring, mx + nx * 0.04, mz + nz * 0.04), `${p.id}: wall ${i} faces inward`);
          assert.ok(inside(p.ring, mx - nx * 0.04, mz - nz * 0.04), `${p.id}: wall ${i} faces inward`);
        }
        top = Math.max(top, m[(v + 2) * FLOATS + 1]);
      }
      assert.ok(Math.abs(top - (p.h + RIM)) < 1e-3, `${p.id}: walls end in a rim above the roof`);
    }
    // Trees: a crown stays near its foot and above it; only static things have no offset.
    for (let i = 0; i < twin.trees.length; i++) {
      const [x, z, y0, rad, th, isNew] = twin.trees[i];
      const [px, py, pz, , , , kind, , , added, ox, oy, oz] = m.subarray(v * FLOATS, v * FLOATS + FLOATS);
      assert.equal(kind, 3);
      assert.deepEqual([px, py, pz].map((n) => Math.round(n * 10) / 10), [x, y0, z]);
      assert.equal(added, isNew);
      assert.ok(Math.hypot(ox, oz) <= rad * 1.3 && oy > 0 && oy <= Math.max(th, rad * 2) * 1.3, `tree ${i} has a corner at ${[ox, oy, oz].map((n) => n.toFixed(1))}`);
      v += CROWN_VERTS + (y0 === 0 ? TRUNK_VERTS : 0);
    }
    assert.equal(v, m.length / FLOATS);
  });

  test(`${label}: trees stand on open ground or on a roof, and the plan adds some`, () => {
    assert.ok(twin.trees.length >= 40, "the plan adds trees and the photo already has some");
    assert.ok(twin.trees.some((t) => t[5] === 1) && twin.trees.some((t) => t[5] === 0));
    let wrong = 0;
    for (const [x, z, y0, rad, th] of twin.trees) {
      assert.ok(rad >= 0.5 && rad <= 4.5 && th >= 0.6 && th <= 11, `tree of radius ${rad} and height ${th}`); // roof shrubs are the small ones
      if ((y0 > 0) !== twin.parts.some((p) => inside(p.ring, x, z))) wrong += 1;
    }
    assert.ok(wrong <= 3, `${wrong} trees float or are buried`); // the picture grid is 0.27 m, so a crown on an outline may fall either side
    // The plan's new trees are inside the window the plan covers.
    const w = twin.afterWindow;
    for (const [x, z, , , , isNew] of twin.trees) if (isNew) assert.ok(x > w.x0 - 3 && x < w.x1 + 3 && z > w.z0 - 3 && z < w.z1 + 3, "a new tree stands outside the plan");
  });
}

test("the camera sits above the ground, behind what it looks at", () => {
  const eye = eyeOf({ tx: 10, ty: 0, tz: -20, yaw: 0, pitch: LIMITS.pitchMin, dist: LIMITS.distMin });
  assert.ok(eye[1] > 5, "never below the ground");
  assert.ok(eye[2] > -20, "looking north means standing to the south");
  const east = eyeOf({ tx: 0, ty: 0, tz: 0, yaw: Math.PI / 2, pitch: 0.7, dist: 100 });
  assert.ok(east[0] < -50 && Math.abs(east[2]) < 1e-6, "looking east means standing to the west");
});
