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
 * - Land: the Census state outline, drawn under the ZIPs so land with no ZIP
 *   code (national forests, parks) reads as land, not water.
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
const STATE = "https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/State_County/MapServer/0/query";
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

const have = new Set(allInsuranceZips().map((z) => z.zip));
const zips = zctas.map((z) => ({ z: z.attributes.ZCTA5, d: encode(z.geometry?.rings || []) })).filter((z) => z.d);
const fireBy = { 1: [], 2: [], 3: [] };
for (const f of fires) if (fireBy[f.cls]) { const d = encode(f.rings); if (d) fireBy[f.cls].push(d); }
const out = {
  source: "U.S. Census Bureau TIGERweb 2020 ZIP Code Tabulation Areas and state boundary; CAL FIRE Office of the State Fire Marshal Fire Hazard Severity Zones (LRA 2025, SRA)",
  width: px(maxX), height: py(minY),
  land: encode(stateFeats.flatMap((f) => f.geometry?.rings || [])),
  zips, fire: fireBy, cities: CITIES,
};
writeFileSync(OUT, JSON.stringify(out));
const kb = (s) => `${(JSON.stringify(s).length / 1024).toFixed(0)} KB`;
console.log(`${OUT}: ${zips.length} ZIPs (${zips.filter((z) => have.has(z.z)).length} with figures), fire ${fireBy[1].length}/${fireBy[2].length}/${fireBy[3].length} (mod/high/very high); zips ${kb(zips)}, fire ${kb(fireBy)}, total ${kb(out)}`);
