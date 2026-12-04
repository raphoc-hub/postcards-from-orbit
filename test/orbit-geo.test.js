import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { parseBuildingsGml, parsePosList, parseAddressGml, ringAreaM2, polygonAreaM2, bboxAround, bboxSizeM, tileBbox, wfsBuildingsUrl, wfsBuildingByRefUrl, wmsTileUrl, pvgisUrl, toPixels, svgPath, validRef } from "../src/orbit/geo.js";

const fx = (n) => fs.readFileSync(new URL(`../eval/orbit/fixtures/${n}`, import.meta.url), "utf8");

test("cadastre GML: the real answer for the sample building parses", () => {
  const [b, ...rest] = parseBuildingsGml(fx("sample-6161331DF2766A.gml"));
  assert.equal(rest.length, 0);
  assert.equal(b.ref, "6161331DF2766A");
  assert.equal(b.use, "4_2_retail");
  assert.equal(b.year, "1983");
  assert.equal(b.dwellings, 0);
  assert.equal(b.condition, "functional");
  assert.equal(b.grossFloorAreaM2, 19995);
  assert.equal(b.polygons[0].exterior.length, 6, "closing point dropped");
  assert.deepEqual(b.polygons[0].exterior[0], [41.331791, 2.114956], "posList is lat lon");
  // The hand-made sample says 13,588 m2; the ellipsoidal footprint is within 1% of it.
  assert.ok(Math.abs(b.areaM2 - 13588) / 13588 < 0.01, `area ${b.areaM2}`);
  assert.ok(b.centroid.lat > 41.33 && b.centroid.lat < 41.34 && b.centroid.lon > 2.11 && b.centroid.lon < 2.12);
});

test("cadastre GML: a window with several buildings, holes and bad rings", () => {
  const all = parseBuildingsGml(fx("buildings-default.gml"));
  assert.equal(all.length, 10);
  assert.ok(Math.abs(all[9].areaM2 - 570) < 6, `the canopy, about 3 m x 190 m, got ${all[9].areaM2}`);
  assert.deepEqual(all.slice(0, 4).map((b) => [b.use, b.dwellings]), [["3_industrial", 0], ["4_2_retail", 0], ["1_residential", 24], ["3_industrial", 0]]);
  assert.ok(Math.abs(all[0].areaM2 - 2400) < 12, `60 m x 40 m is about 2,400 m2, got ${all[0].areaM2}`);
  assert.equal(parsePosList("41.0 2.0 41.0"), null);
  assert.equal(parsePosList("410 2 41 2 41 3"), null, "latitude out of range");
  assert.deepEqual(parseBuildingsGml("<html>error</html>"), []);
  const sq = (s) => [[0, 0], [0, s], [s, s], [s, 0]];
  const withHole = polygonAreaM2([{ exterior: sq(0.001), interiors: [sq(0.0005)] }]);
  assert.ok(Math.abs(withHole / ringAreaM2(sq(0.001)) - 0.75) < 0.001, "a courtyard is subtracted");
});

test("cadastre address answer becomes one line", () => {
  const xml = `<ad:Address gml:id="x"><ad:designator><ad:LocatorDesignator><ad:designator>3</ad:designator></ad:LocatorDesignator></ad:designator></ad:Address><ad:ThoroughfareName gml:id="t"><ad:ThoroughfareNameValue><gn:text>CL LONGITUDINAL 6</gn:text></ad:ThoroughfareNameValue></ad:ThoroughfareName><ad:postCode>8040</ad:postCode><ad:AdminUnitName gml:id="a"><gn:text>BARCELONA</gn:text></ad:AdminUnitName>`;
  assert.equal(parseAddressGml(xml), "CL LONGITUDINAL 6 3, 08040 BARCELONA");
  assert.equal(parseAddressGml("<x/>"), null);
});

test("axis order: the cadastre takes lat,lon and the aerial service takes lon,lat", () => {
  const b = { minLat: 41.33, minLon: 2.11, maxLat: 41.34, maxLon: 2.12 };
  assert.match(wfsBuildingsUrl(b), /typeNames=BU:Building&srsName=EPSG:4326&bbox=41\.33,2\.11,41\.34,2\.12$/);
  assert.match(wmsTileUrl(b, { width: 1024, height: 768 }), /LAYERS=ortofoto_color_provisional&STYLES=&SRS=EPSG:4326&BBOX=2\.11,41\.33,2\.12,41\.34&WIDTH=1024&HEIGHT=768&FORMAT=image\/jpeg$/);
  assert.match(pvgisUrl(41.3332, 2.1157), /PVcalc\?lat=41\.3332&lon=2\.1157&peakpower=1&loss=14&angle=10&aspect=0&outputformat=json$/);
  assert.match(wfsBuildingByRefUrl("6161331DF2766A"), /refcat=6161331DF2766A/);
  assert.throws(() => wfsBuildingByRefUrl("6161331DF2766A&x=1"));
  assert.throws(() => wfsBuildingsUrl({ minLat: 41.34, minLon: 2.11, maxLat: 41.33, maxLon: 2.12 }));
  assert.ok(validRef("6161331DF2766A") && !validRef("6161331df2766a") && !validRef("../etc"));
});

test("windows and pixels", () => {
  const w = bboxSizeM(bboxAround(41.3332, 2.1157, 600));
  assert.ok(Math.abs(w.widthM - 600) < 1 && Math.abs(w.heightM - 600) < 1);
  const roof = { minLat: 41.331791, minLon: 2.11456, maxLat: 41.334577, maxLon: 2.116898 };
  const t = tileBbox(roof);
  const s = bboxSizeM(t);
  assert.ok(Math.abs(s.widthM / s.heightM - 4 / 3) < 0.01, "tile window is 4:3 so the photo is not stretched");
  assert.ok(t.minLat < roof.minLat && t.maxLon > roof.maxLon, "the roof sits inside its tile");
  assert.deepEqual(toPixels([[t.maxLat, t.minLon], [t.minLat, t.maxLon]], t, 1024, 768), [[0, 0], [1024, 768]]);
  assert.match(svgPath([{ exterior: [[t.maxLat, t.minLon], [t.minLat, t.maxLon], [t.minLat, t.minLon]], interiors: [] }], t, 100, 100), /^M0,0L100,100L0,100Z$/);
});
