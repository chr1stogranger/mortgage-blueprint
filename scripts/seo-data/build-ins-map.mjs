#!/usr/bin/env node
/**
 * Build scripts/seo-data/ins-map-geo.json, the geometry behind the California
 * home insurance map (/home-insurance/california/). Hand-run, like
 * build-ca-map.mjs; the JSON is committed and copied as-is at build time.
 *
 *   node scripts/seo-data/build-ins-map.mjs
 *
 * - ZIP outlines: U.S. Census TIGERweb, 2020 ZIP Code Tabulation Areas, only
 *   the ZIPs src/data/caHomeInsurance.js has figures for (plus every other CA
 *   ZCTA drawn blank, so the state has no holes).
 * - Land: the Census cartographic state outline (500K, clipped to the
 *   shoreline), drawn under the ZIPs so land with no ZIP code (national
 *   forests, parks) reads as land, not water. The legal boundary runs three
 *   miles out to sea and across the bays: it painted the coast and San
 *   Francisco Bay as land.
 * - Around it: Oregon, Nevada, Arizona, Idaho and Utah from the same Census
 *   file and Mexico from Natural Earth (10m), drawn flat, so the only blue on
 *   the map is water. Lakes and reservoirs over LAKE_MIN_M2 from Census areal
 *   hydrography.
 * - Fire zones: CAL FIRE / State Fire Marshal Fire Hazard Severity Zones, the
 *   2025 zones on city and county land (LRA) and the zones on state land (SRA),
 *   Moderate / High / Very High. Slivers under MIN_FIRE_M2 are dropped.
 *
 * Everything is asked for in California Albers (EPSG:3310, meters) and written
 * at 1 unit = 100 m, y down, as compact relative SVG paths, so the browser
 * needs no projection code. City labels are projected here with the same
 * ellipsoidal Albers formulas.
 */
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { allInsuranceZips } from "../../src/data/caHomeInsurance.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, "ins-map-geo.json");
const UNIT_M = 100;
const ZCTA = "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/PUMA_TAD_TAZ_UGA_ZCTA/MapServer/1/query";
const STATE = "https://tigerweb.geo.census.gov/arcgis/rest/services/Generalized_ACS2023/State_County/MapServer/7/query"; // States 500K
const HYDRO = "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/Hydro/MapServer/1/query";
const MEXICO = "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson";
const NEIGHBORS = ["OR", "NV", "AZ", "ID", "UT"];
const LAKE_MIN_M2 = 8000000;  // 8 km² a piece
const CTX_OFFSET_M = 300;
const CALFIRE = "https://services1.arcgis.com/jUJYIo9tSA7EHvfZ/ArcGIS/rest/services";
const FIRE = [
  { url: `${CALFIRE}/FHSALRA25_v1_All/FeatureServer/0/query`, field: "FHSZ" },
  { url: `${CALFIRE}/FHSZSRA25_3/FeatureServer/0/query`, field: "xxFHSZSRA25_3_FHSZ" },
];
const MIN_FIRE_M2 = 1000000;  // 1 km²
const ZIP_OFFSET_M = 120;     // server-side generalization
const FIRE_OFFSET_M = 280;

async function getJson(url, params, tries = 3) {
  const u = `${url}?${new URLSearchParams(params)}`;
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(u);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      if (j.error) throw new Error(JSON.stringify(j.error));
      return j;
    } catch (e) {
      if (i >= tries) throw new Error(`${url}: ${e.message}`);
      await new Promise((ok) => setTimeout(ok, 1500 * i));
    }
  }
}
async function allFeatures(url, params, page) {
  const out = [];
  for (let offset = 0; ; offset += page) {
    const j = await getJson(url, { ...params, resultOffset: offset, resultRecordCount: page, f: "json", outSR: "3310" });
    out.push(...(j.features || []));
    process.stdout.write(`\r  ${url.split("/services/")[1].split("/")[0]}: ${out.length}`);
    if (!j.exceededTransferLimit && (j.features || []).length < page) break;
  }
  process.stdout.write("\n");
  return out;
}

console.log("ZIP outlines (Census TIGERweb)");
const zctas = await allFeatures(ZCTA, {
  where: "ZCTA5 >= '90000' AND ZCTA5 <= '96199'", outFields: "ZCTA5", returnGeometry: "true",
  maxAllowableOffset: String(ZIP_OFFSET_M), geometryPrecision: "0", orderByFields: "ZCTA5",
}, 500);
console.log("State outline (Census TIGERweb)");
const stateFeats = await allFeatures(STATE, {
  where: "STUSAB = 'CA'", outFields: "STUSAB", returnGeometry: "true",
  maxAllowableOffset: String(ZIP_OFFSET_M), geometryPrecision: "0",
}, 10);
console.log("Neighboring states, lakes (Census), Mexico (Natural Earth)");
const ctxFeats = await allFeatures(STATE, {
  where: `STUSAB IN (${NEIGHBORS.map((n) => `'${n}'`).join(",")})`, outFields: "STUSAB", returnGeometry: "true",
  maxAllowableOffset: String(CTX_OFFSET_M), geometryPrecision: "0",
}, 10);
const lakeFeats = await allFeatures(HYDRO, {
  where: `MTFCC IN ('H2030','H2040') AND AREAWATER > ${LAKE_MIN_M2}`, outFields: "NAME", returnGeometry: "true",
  geometry: "-125,32,-113.5,42.5", geometryType: "esriGeometryEnvelope", inSR: "4326", spatialRel: "esriSpatialRelIntersects",
  maxAllowableOffset: String(ZIP_OFFSET_M), geometryPrecision: "0",
}, 200);
const mexicoLL = await (async () => {
  const r = await fetch(MEXICO);
  if (!r.ok) throw new Error(`Natural Earth: HTTP ${r.status}`);
  const f = (await r.json()).features.find((x) => x.properties.ADM0_A3 === "MEX");
  return f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
})();
console.log("Fire zones (CAL FIRE)");
const fires = [];
for (const f of FIRE) {
  const feats = await allFeatures(f.url, {
    where: `${f.field} >= 1 AND Shape__Area > ${MIN_FIRE_M2}`, outFields: f.field, returnGeometry: "true",
    maxAllowableOffset: String(FIRE_OFFSET_M), geometryPrecision: "0", orderByFields: "OBJECTID",
  }, 1000);
  for (const ft of feats) fires.push({ cls: Number(ft.attributes[f.field]), rings: ft.geometry?.rings || [] });
}

// ── Frame: the ZIPs set the bounds ──
let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
for (const z of zctas) for (const ring of z.geometry?.rings || []) for (const [x, y] of ring) {
  minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
}
const px = (x) => Math.round((x - minX) / UNIT_M);
const py = (y) => Math.round((maxY - y) / UNIT_M);

/** Esri rings (meters) -> SVG path with relative integer moves. */
function encode(rings) {
  let d = "";
  let cx = 0, cy = 0;
  for (const ring of rings) {
    const pts = [];
    for (const [x, y] of ring) {
      const p = [px(x), py(y)];
      const last = pts[pts.length - 1];
      if (!last || last[0] !== p[0] || last[1] !== p[1]) pts.push(p);
    }
    if (pts.length > 1 && pts[0][0] === pts[pts.length - 1][0] && pts[0][1] === pts[pts.length - 1][1]) pts.pop();
    if (pts.length < 3) continue;
    d += `${d ? "m" : "M"}${pts[0][0] - cx} ${pts[0][1] - cy}l`;
    cx = pts[0][0]; cy = pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      const dx = pts[i][0] - cx, dy = pts[i][1] - cy;
      d += `${i > 1 && dx >= 0 ? " " : ""}${dx}${dy >= 0 ? " " : ""}${dy}`;
      cx = pts[i][0]; cy = pts[i][1];
    }
    d += "z";
    cx = pts[0][0]; cy = pts[0][1];
  }
  return d;
}

// ── City labels: ellipsoidal Albers, EPSG:3310 (Snyder 14-3..14-4) ──
const A = 6378137, F = 1 / 298.257222101, E2 = 2 * F - F * F, E = Math.sqrt(E2);
const rad = (d) => (d * Math.PI) / 180;
const q = (p) => { const s = Math.sin(p); return (1 - E2) * (s / (1 - E2 * s * s) - (1 / (2 * E)) * Math.log((1 - E * s) / (1 + E * s))); };
const m = (p) => Math.cos(p) / Math.sqrt(1 - E2 * Math.sin(p) ** 2);
const [m1, m2, q1, q2, q0] = [m(rad(34)), m(rad(40.5)), q(rad(34)), q(rad(40.5)), q(0)];
const N = (m1 * m1 - m2 * m2) / (q2 - q1), C = m1 * m1 + N * q1, RHO0 = (A * Math.sqrt(C - N * q0)) / N;
const albers = (lng, lat) => {
  const rho = (A * Math.sqrt(C - N * q(rad(lat)))) / N, th = N * rad(lng + 120);
  return [rho * Math.sin(th), RHO0 - rho * Math.cos(th) - 4000000];
};
// Mexico, cut to the box around the border (Sutherland-Hodgman) and projected.
const BOX = { w: -119.5, e: -112, s: 29.5, n: 33.5 };
function clipRing(ring) {
  const edges = [
    [(p) => p[0] >= BOX.w, (a, b) => [BOX.w, a[1] + ((b[1] - a[1]) * (BOX.w - a[0])) / (b[0] - a[0])]],
    [(p) => p[0] <= BOX.e, (a, b) => [BOX.e, a[1] + ((b[1] - a[1]) * (BOX.e - a[0])) / (b[0] - a[0])]],
    [(p) => p[1] >= BOX.s, (a, b) => [a[0] + ((b[0] - a[0]) * (BOX.s - a[1])) / (b[1] - a[1]), BOX.s]],
    [(p) => p[1] <= BOX.n, (a, b) => [a[0] + ((b[0] - a[0]) * (BOX.n - a[1])) / (b[1] - a[1]), BOX.n]],
  ];
  let out = ring;
  for (const [inside, cut] of edges) {
    const src = out; out = [];
    for (let i = 0; i < src.length; i++) {
      const a = src[i], b = src[(i + 1) % src.length];
      if (inside(a)) { out.push(a); if (!inside(b)) out.push(cut(a, b)); }
      else if (inside(b)) out.push(cut(a, b));
    }
    if (!out.length) break;
  }
  return out;
}
const mexicoRings = mexicoLL.map((poly) => clipRing(poly[0])).filter((r) => r.length > 2).map((r) => r.map(([lng, lat]) => albers(lng, lat)));

const CITIES = [
  ["Los Angeles", -118.2437, 34.0522, 1], ["San Diego", -117.1611, 32.7157, 1], ["San Jose", -121.8863, 37.3382, 1],
  ["San Francisco", -122.4194, 37.7749, 1], ["Fresno", -119.7871, 36.7378, 1], ["Sacramento", -121.4944, 38.5816, 1],
  ["Oakland", -122.2712, 37.8044, 3], ["Bakersfield", -119.0187, 35.3733, 1], ["Riverside", -117.3962, 33.9533, 2],
  ["Santa Rosa", -122.7141, 38.4404, 2], ["Redding", -122.3917, 40.5865, 1], ["Eureka", -124.1637, 40.8021, 1],
  ["Santa Barbara", -119.6982, 34.4208, 2], ["Palm Springs", -116.5453, 33.8303, 2], ["Truckee", -120.1833, 39.3280, 2],
  ["Chico", -121.8375, 39.7285, 2], ["Monterey", -121.8947, 36.6002, 2], ["San Luis Obispo", -120.6596, 35.2828, 2],
  ["Malibu", -118.7798, 34.0259, 3], ["Berkeley", -122.2730, 37.8715, 3], ["Paradise", -121.6219, 39.7596, 3],
  ["Irvine", -117.8265, 33.6846, 3], ["Pasadena", -118.1445, 34.1478, 3], ["Napa", -122.2869, 38.2975, 2],
  ["Stockton", -121.2908, 37.9577, 2], ["Modesto", -120.9969, 37.6391, 2], ["South Lake Tahoe", -119.9772, 38.9399, 2],
  ["Ventura", -119.2290, 34.2746, 2], ["Temecula", -117.1484, 33.4936, 3], ["Santa Cruz", -122.0308, 36.9741, 2],
].map(([name, lng, lat, rank]) => { const [x, y] = albers(lng, lat); return { name, x: px(x), y: py(y), rank }; });

// Names on the map outside California, and on the water.
const PLACES = [
  ["Pacific Ocean", -124.9, 37.3, "sea"], ["Nevada", -117.2, 39.3, "land"], ["Oregon", -121.4, 42.45, "land"],
  ["Arizona", -113.9, 34.2, "land"], ["Mexico", -116.1, 32.2, "land"],
].map(([name, lng, lat, kind]) => { const [x, y] = albers(lng, lat); return { name, x: px(x), y: py(y), kind }; });

const have = new Set(allInsuranceZips().map((z) => z.zip));
const zips = zctas.map((z) => ({ z: z.attributes.ZCTA5, d: encode(z.geometry?.rings || []) })).filter((z) => z.d);
const fireBy = { 1: [], 2: [], 3: [] };
for (const f of fires) if (fireBy[f.cls]) { const d = encode(f.rings); if (d) fireBy[f.cls].push(d); }
const out = {
  source: "U.S. Census Bureau TIGERweb 2020 ZIP Code Tabulation Areas, 2023 cartographic state boundaries and areal hydrography; Natural Earth (Mexico); CAL FIRE Office of the State Fire Marshal Fire Hazard Severity Zones (LRA 2025, SRA)",
  width: px(maxX), height: py(minY),
  land: encode(stateFeats.flatMap((f) => f.geometry?.rings || [])),
  around: encode([...ctxFeats.flatMap((f) => f.geometry?.rings || []), ...mexicoRings]),
  lakes: encode(lakeFeats.flatMap((f) => f.geometry?.rings || [])),
  places: PLACES,
  zips, fire: fireBy, cities: CITIES,
};
writeFileSync(OUT, JSON.stringify(out));
const kb = (s) => `${(JSON.stringify(s).length / 1024).toFixed(0)} KB`;
console.log(`${OUT}: ${zips.length} ZIPs (${zips.filter((z) => have.has(z.z)).length} with figures), fire ${fireBy[1].length}/${fireBy[2].length}/${fireBy[3].length} (mod/high/very high); zips ${kb(zips)}, fire ${kb(fireBy)}, total ${kb(out)}`);
