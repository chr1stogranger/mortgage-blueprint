#!/usr/bin/env node
/**
 * Build scripts/seo-data/ins-flood-geo.json, the FEMA flood zones laid over
 * the California home insurance map (/home-insurance/california/). Hand-run,
 * like build-ins-map.mjs; the JSON is committed and copied as-is at build
 * time. It is its own file so the page loads it only when someone turns the
 * flood layer on.
 *
 *   node scripts/seo-data/build-ins-flood.mjs
 *
 * - Source: FEMA National Flood Hazard Layer (NFHL), Flood Hazard Zones
 *   (layer 28), California map panels (DFIRM_ID 06...).
 * - Classes:
 *     1  0.2% a year (zone X, shaded): moderate, insurance not required
 *     2  1% a year (zones A, AE, AH, AO, AR, A99): the Special Flood Hazard
 *        Area, where a federally backed mortgage requires flood insurance
 *     3  1% a year with waves (zones V, VE): coastal high hazard
 * - Pieces under MIN_DEG2 (about 0.2 km²) are dropped: they are invisible on
 *   the statewide map and would double the file.
 * - Drawn in the same frame as ins-map-geo.json (California Albers, 1 unit =
 *   100 m, y down). That file's origin is recovered from its city labels,
 *   which build-ins-map.mjs projects with the formulas below.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const GEO = JSON.parse(readFileSync(path.join(here, "ins-map-geo.json"), "utf8"));
const OUT = path.join(here, "ins-flood-geo.json");
const UNIT_M = 100;
const NFHL = "https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28/query";
const MIN_DEG2 = 0.00002;   // layer area is in square degrees (NAD83): ~0.2 km² in California
const OFFSET_M = 150;       // server-side generalization
const PAGE = 250;

// ── the ins-map frame: ellipsoidal Albers, EPSG:3310 (same as build-ins-map.mjs) ──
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
// City coordinates as build-ins-map.mjs lists them (name -> lng, lat).
const CITY_LL = {
  "Los Angeles": [-118.2437, 34.0522], "San Diego": [-117.1611, 32.7157], "San Jose": [-121.8863, 37.3382],
  "San Francisco": [-122.4194, 37.7749], "Fresno": [-119.7871, 36.7378], "Sacramento": [-121.4944, 38.5816],
  "Redding": [-122.3917, 40.5865], "Eureka": [-124.1637, 40.8021], "Palm Springs": [-116.5453, 33.8303],
  "Truckee": [-120.1833, 39.3280], "Bakersfield": [-119.0187, 35.3733], "Chico": [-121.8375, 39.7285],
};
let sx = 0, sy = 0, n = 0;
for (const c of GEO.cities) {
  const ll = CITY_LL[c.name];
  if (!ll) continue;
  const [x, y] = albers(...ll);
  sx += x - c.x * UNIT_M; sy += y + c.y * UNIT_M; n++;
}
if (n < 6) throw new Error("build-ins-flood: could not find the city labels in ins-map-geo.json");
const minX = sx / n, maxY = sy / n;
const px = (x) => Math.round((x - minX) / UNIT_M);
const py = (y) => Math.round((maxY - y) / UNIT_M);

async function getJson(params, tries = 6) {
  const u = `${NFHL}?${new URLSearchParams(params)}`;
  for (let i = 1; ; i++) {
    try {
      const r = await fetch(u);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      if (j.error) throw new Error(JSON.stringify(j.error));
      return j;
    } catch (e) {
      if (i >= tries) throw new Error(`NFHL: ${e.message}`);
      await new Promise((ok) => setTimeout(ok, 2000 * i));
    }
  }
}
async function allFeatures(where, label) {
  const out = [];
  for (let offset = 0; ; offset += PAGE) {
    const j = await getJson({
      where, outFields: "FLD_ZONE,ZONE_SUBTY", returnGeometry: "true", outSR: "3310",
      maxAllowableOffset: String(OFFSET_M), geometryPrecision: "0", orderByFields: "OBJECTID",
      resultOffset: offset, resultRecordCount: PAGE, f: "json",
    });
    out.push(...(j.features || []));
    process.stdout.write(`\r  ${label}: ${out.length}`);
    if (!j.exceededTransferLimit && (j.features || []).length < PAGE) break;
  }
  process.stdout.write("\n");
  return out;
}

/** Esri rings (meters) -> SVG path with relative integer moves (as build-ins-map.mjs). */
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

const CA = "DFIRM_ID LIKE '06%'";
const BIG = `SHAPE.STArea() > ${MIN_DEG2}`;
console.log("Flood zones (FEMA NFHL)");
const sets = [
  [1, `${CA} AND ${BIG} AND FLD_ZONE = 'X' AND ZONE_SUBTY LIKE '0.2 PCT%'`, "0.2% (moderate)"],
  [2, `${CA} AND ${BIG} AND SFHA_TF = 'T' AND FLD_ZONE LIKE 'A%'`, "1% (A zones)"],
  [3, `${CA} AND ${BIG} AND SFHA_TF = 'T' AND FLD_ZONE LIKE 'V%'`, "1% coastal (V zones)"],
];
const flood = { 1: [], 2: [], 3: [] };
for (const [cls, where, label] of sets) {
  for (const ft of await allFeatures(where, label)) {
    const d = encode(ft.geometry?.rings || []);
    if (d) flood[cls].push(d);
  }
}
const out = {
  source: "FEMA National Flood Hazard Layer (NFHL), Flood Hazard Zones, California",
  built: new Date().toISOString().slice(0, 10),
  flood,
};
writeFileSync(OUT, JSON.stringify(out));
const kb = (s) => `${(JSON.stringify(s).length / 1024).toFixed(0)} KB`;
console.log(`${OUT}: ${flood[1].length}/${flood[2].length}/${flood[3].length} (0.2% / A / V); ${kb(out)}`);
