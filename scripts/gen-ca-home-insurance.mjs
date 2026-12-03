#!/usr/bin/env node
/**
 * Regenerate src/data/caHomeInsurance.js from the California Department of
 * Insurance's ZIP-level residential property report (Insurance Code §929,
 * SB 824). CDI posts two workbooks on its "Data Analysis on Wildfires and
 * Insurance" page (insurance.ca.gov/01-consumers/200-wrr/):
 *
 *   node scripts/gen-ca-home-insurance.mjs \
 *     Residential-Property-Coverage-Amounts-Wildfire-Risk-and-Losses.xlsx \
 *     Residential-Insurance-Voluntary-Market-New-Renew-NonRenew-by-ZIP-2020-2023.xlsx
 *
 * The first workbook's data lives only in its pivot cache (one record per
 * source x year x policy type x ZIP): earned premium, earned exposure (insured
 * home-years), average Coverage A, and the count of homes in each of the
 * insurers' five wildfire risk tiers. The second is one row per ZIP x year:
 * new, renewed and non-renewed policies.
 *
 * Homeowners policies (HO) only. Average premium = earned premium / earned
 * exposure, for admitted insurers (no FAIR Plan, no surplus lines). A ZIP with
 * fewer than MIN_HOMES insured home-years in a year gets no figure that year.
 * Reads the xlsx files with node's own zlib: no spreadsheet package needed.
 *
 * CDI releases the report every two years; regenerate when the 2024-2025
 * figures are out. Fails (exit 1) when a field is missing or fewer than 1,500
 * ZIPs come out.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, "..", "src", "data", "caHomeInsurance.js");
const MIN_HOMES = 50;
const SOURCE = "https://www.insurance.ca.gov/01-consumers/200-wrr/DataAnalysisOnWildfiresAndInsurance.cfm";

const [covFile, nrFile] = process.argv.slice(2);
if (!covFile || !nrFile) {
  console.error("usage: gen-ca-home-insurance.mjs <coverage-wildfire-losses.xlsx> <new-renew-nonrenew-by-zip.xlsx>");
  process.exit(1);
}
const fail = (m) => { console.error(m); process.exit(1); };

/** Read one entry of a zip (xlsx) file. */
function unzipEntry(buf, name) {
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  if (eocd < 0) fail("not a zip file");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(p + 10), size = buf.readUInt32LE(p + 20);
    const nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32);
    const off = buf.readUInt32LE(p + 42);
    const entry = buf.toString("utf8", p + 46, p + 46 + nlen);
    if (entry === name) {
      const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
      const raw = buf.subarray(start, start + size);
      return (method === 0 ? raw : inflateRawSync(raw)).toString("utf8");
    }
    p += 46 + nlen + xlen + clen;
  }
  return null;
}
const unxml = (s) => s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");

// ── Workbook 1: the pivot cache ──
const cov = readFileSync(covFile);
const def = unzipEntry(cov, "xl/pivotCache/pivotCacheDefinition1.xml");
const recs = unzipEntry(cov, "xl/pivotCache/pivotCacheRecords1.xml");
if (!def || !recs) fail("no pivot cache in " + covFile);
const fields = [...def.matchAll(/<cacheField name="([^"]*)"[^>]*>([\s\S]*?)<\/cacheField>/g)].map(([, n, body]) => {
  const si = body.match(/<sharedItems[^>]*>([\s\S]*?)<\/sharedItems>/);
  return { name: n.trim(), items: si ? [...si[1].matchAll(/<[snb] v="([^"]*)"/g)].map((m) => unxml(m[1])) : [] };
});
const col = (n) => { const i = fields.findIndex((f) => f.name === n); if (i < 0) fail(`field "${n}" missing`); return i; };
const F = {
  source: col("Source"), year: col("Calendar Year"), type: col("Policy Type"), zip: col("ZIP Code"),
  covA: col("Avg Cov A"), prem: col("Earned Prem"), exp: col("Earned Exp"), county: col("County"),
  risk: ["Count N", "Count L", "Count M", "Count H", "Count E"].map(col),
};
const ho = new Map(); // zip -> { county, years: {yy: [prem, exp, covA]}, risk: [..] }
const zipOf = (z) => { if (!ho.has(z)) ho.set(z, { years: {} }); return ho.get(z); };
for (const [, body] of recs.matchAll(/<r>([\s\S]*?)<\/r>/g)) {
  const cells = [...body.matchAll(/<([xnsmb])(?: v="([^"]*)")?\/>/g)].map(([, t, v], i) =>
    t === "x" ? fields[i].items[Number(v)] : t === "m" ? null : unxml(v ?? ""));
  if (cells[F.type] !== "HO") continue;
  const zip = String(cells[F.zip] ?? "").padStart(5, "0");
  if (!/^9[0-6]\d{3}$/.test(zip)) continue;
  const z = zipOf(zip);
  if (cells[F.source] === "All Companies") {
    z.county = (cells[F.county] || "").trim() || z.county;
    z.years[cells[F.year]] = [Number(cells[F.prem]) || 0, Number(cells[F.exp]) || 0, Number(cells[F.covA]) || 0];
  } else if (cells[F.source] === "Fire Risk Scores") {
    (z.riskBy ||= {})[cells[F.year]] = F.risk.map((i) => Number(cells[i]) || 0);
  }
}
// The pivot writes calendar years as two digits (18 = 2018).
const yearsAll = [...new Set([...ho.values()].flatMap((z) => Object.keys(z.years)))].map((y) => (Number(y) < 100 ? 2000 + Number(y) : Number(y))).sort((a, b) => a - b);
const LAST = yearsAll.at(-1), FIRST = yearsAll[0];
if (!LAST) fail("no homeowners records");

// ── Workbook 2: non-renewals, from its one sheet ──
const nrBuf = readFileSync(nrFile);
const strings = [...(unzipEntry(nrBuf, "xl/sharedStrings.xml") || "").matchAll(/<si>([\s\S]*?)<\/si>/g)]
  .map(([, s]) => unxml([...s.matchAll(/<t[^>]*>([^<]*)<\/t>/g)].map((m) => m[1]).join("")));
const sheet = unzipEntry(nrBuf, "xl/worksheets/sheet1.xml");
if (!sheet) fail("no sheet in " + nrFile);
const nrRows = [...sheet.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map(([, r]) =>
  [...r.matchAll(/<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)].reduce((o, [, c, attrs, inner]) => {
    const v = inner?.match(/<v>([^<]*)<\/v>/)?.[1] ?? inner?.match(/<t[^>]*>([^<]*)<\/t>/)?.[1];
    o[c] = /t="s"/.test(attrs) ? strings[Number(v)] : v;
    return o;
  }, {}));
const head = nrRows.find((r) => Object.values(r).includes("Non-Renewed"));
if (!head) fail("non-renewal header missing");
const H = Object.fromEntries(Object.entries(head).map(([c, v]) => [String(v).trim(), c]));
const nrYear = Math.max(...nrRows.map((r) => Number(r[H.Year]) || 0));
const nrBy = new Map();
let stRen = 0, stNon = 0;
for (const r of nrRows) {
  if (Number(r[H.Year]) !== nrYear) continue;
  const ren = Number(r[H.Renewed]) || 0, non = Number(r[H["Non-Renewed"]]) || 0;
  stRen += ren; stNon += non;
  const zip = String(r[H["ZIP Code"]] ?? "").trim();
  if (ren + non >= MIN_HOMES) nrBy.set(zip, Math.round((1000 * non) / (ren + non)) / 10);
}

// ── Build ──
const yy = (y) => String(y % 100);
let stPrem = 0, stExp = 0;
const rows = [];
for (const [zip, z] of [...ho].sort(([a], [b]) => a.localeCompare(b))) {
  const last = z.years[yy(LAST)];
  if (last) { stPrem += last[0]; stExp += last[1]; }
  if (!last || last[1] < MIN_HOMES || !last[2]) continue;
  const avg = yearsAll.map((y) => { const v = z.years[yy(y)]; return v && v[1] >= MIN_HOMES ? Math.round(v[0] / v[1]) : 0; });
  const rk = z.riskBy?.[yy(LAST)];
  const rkTot = rk ? rk.reduce((a, b) => a + b, 0) : 0;
  rows.push([zip, {
    c: z.county || "",
    a: avg,                                        // average premium by year, FIRST..LAST (0 = too few homes)
    h: Math.round(last[1]),                        // insured home-years, LAST
    v: Math.round(last[2]),                        // average Coverage A, LAST
    k: Math.round((last[0] / last[1] / (last[2] / 1000)) * 100) / 100, // premium per $1,000 of Coverage A
    r: rkTot >= 20 ? rk.map((n) => Math.round((100 * n) / rkTot)) : null, // % negligible / low / moderate / high / extreme
    n: nrBy.get(zip) ?? null,                      // % of expiring policies not renewed, nrYear
  }]);
}
if (rows.length < 1500) fail(`only ${rows.length} ZIPs`);
const stateAvg = Math.round(stPrem / stExp);
const stateNr = Math.round((1000 * stNon) / (stRen + stNon)) / 10;

const enc = ({ c, a, h, v, k, r, n }) => `${c}|${a.join(",")}|${h}|${v}|${k}|${r ? r.join(",") : ""}|${n ?? ""}`;
const out = `// GENERATED by scripts/gen-ca-home-insurance.mjs — do not hand-edit.
//
// California homeowners insurance by ZIP: the Department of Insurance's
// ZIP-level residential property report (Insurance Code §929), homeowners
// policies written by admitted insurers (no FAIR Plan, no surplus lines).
// Average premium = earned premium / insured home-years. ZIPs with fewer than
// ${MIN_HOMES} insured homes in ${LAST} are left out. CDI publishes every two
// years; regenerate when the next report is out.
// Source: ${SOURCE}
// ${rows.length} ZIPs.

export const INS_SOURCE = ${JSON.stringify(SOURCE)};
export const INS_YEARS = [${yearsAll.join(", ")}];
export const INS_LAST_YEAR = ${LAST};
export const INS_NR_YEAR = ${nrYear};
export const INS_STATE_AVG = ${stateAvg};
export const INS_STATE_NR = ${stateNr};

// zip: "county|avg premium ${FIRST}..${LAST}|insured homes|avg Coverage A|premium per $1,000 Coverage A|% negligible,low,moderate,high,extreme wildfire risk (insurers' scores)|% not renewed ${nrYear}"
const DATA = {
${rows.map(([zip, z]) => `  "${zip}": "${enc(z)}",`).join("\n")}
};

const nums = (s) => (s ? s.split(",").map(Number) : null);
/** The ZIP's figures, or null when CDI has too few insured homes there. */
export function insuranceForZip(zip) {
  const s = DATA[String(zip || "").trim().slice(0, 5)];
  if (!s) return null;
  const [county, a, h, v, k, r, n] = s.split("|");
  const avgs = nums(a);
  return {
    zip: String(zip).trim().slice(0, 5),
    county,
    avg: avgs[avgs.length - 1],
    byYear: Object.fromEntries(INS_YEARS.map((y, i) => [y, avgs[i]]).filter(([, x]) => x > 0)),
    homes: Number(h),
    coverage: Number(v),
    per1k: Number(k),
    risk: nums(r),
    nonRenewed: n === "" ? null : Number(n),
  };
}

/** Every ZIP, for the map page. */
export function allInsuranceZips() {
  return Object.keys(DATA).map(insuranceForZip);
}
`;
writeFileSync(OUT, out);
console.log(`${OUT}: ${rows.length} ZIPs, ${FIRST}-${LAST}, state average $${stateAvg} (${LAST}), non-renewed ${stateNr}% (${nrYear}), ${(out.length / 1024).toFixed(0)} KB`);
