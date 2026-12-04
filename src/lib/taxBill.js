// ─── The seller's property tax bill, pulled by address (Chris 2026-12-04) ────
// Pure helpers shared by api/tax-bill.js (the lookup) and the Tax breakdown
// (what the answer fills in). Two sources, in this order:
//
//   county  27 California counties publish every bill on one shared system
//           (Megabyte, *.mptsweb.com) with a search by street address and a
//           bill page that lists each line with its rate. A line with a rate
//           is part of the tax rate (the 1% plus voter-approved bonds); a line
//           with no rate is a fixed assessment. So the rate, the fixed
//           assessments and the total are read straight off the bill.
//   zillow  everywhere else: the tax paid and assessed value from the listing
//           record's tax history. The total is the bill; the fixed assessments
//           can only be estimated (total less assessed value × the city rate),
//           and are always shown as an estimate.
//
// Never invent a figure: when neither source has the home, nothing is filled.
import { CA_TAX_BILL_LOOKUP } from "../data/caTaxBillLookup.js";

// Megabyte counties whose search page has no "street address" option
// (checked 2026-12-04). They fall through to the second source.
const NO_ADDRESS_SEARCH = new Set(["Imperial", "Mono", "Monterey", "Shasta", "Yuba"]);

const MEGABYTE_RE = /^https:\/\/(common\d\.mptsweb\.com)\/mbc\/([a-z]+)\/tax\/search\/?$/i;

export const cleanCounty = (county) => String(county || "").replace(/\s+County$/i, "").trim();

/** A county name → its Megabyte host and slug, or null when it has no
 *  address search there. */
export function megabyteCounty(county) {
  const name = cleanCounty(county);
  if (!Object.prototype.hasOwnProperty.call(CA_TAX_BILL_LOOKUP, name) || NO_ADDRESS_SEARCH.has(name)) return null;
  const entry = CA_TAX_BILL_LOOKUP[name];
  const m = MEGABYTE_RE.exec(entry.url || "");
  return m ? { county: name, office: entry.office, host: m[1].toLowerCase(), slug: m[2].toLowerCase(), searchUrl: entry.url } : null;
}

const SUFFIXES = new Set(["ST", "STREET", "AVE", "AVENUE", "AV", "RD", "ROAD", "DR", "DRIVE", "LN", "LANE", "CT", "COURT", "PL", "PLACE", "BLVD", "BOULEVARD", "WAY", "WY", "CIR", "CIRCLE", "TER", "TERRACE", "PKWY", "PARKWAY", "HWY", "HIGHWAY", "TRL", "TRAIL", "LOOP", "SQ", "SQUARE", "ROW", "PATH", "RUN", "XING"]);
const DIRECTIONS = new Set(["N", "S", "E", "W", "NE", "NW", "SE", "SW", "NORTH", "SOUTH", "EAST", "WEST"]);
const UNIT_WORDS = new Set(["APT", "UNIT", "STE", "SUITE", "#", "NO"]);

/** "123 N Main St Apt 4, Napa, CA" → { number: "123", words: ["N","MAIN"],
 *  core: ["MAIN"], suffix: "ST", unit: "4" }, or null with no house number. */
export function parseStreet(street) {
  const first = String(street || "").split(",")[0].toUpperCase().replace(/#/g, " # ").replace(/[^A-Z0-9# ]/g, " ");
  const tokens = first.split(/\s+/).filter(Boolean);
  if (!tokens.length || !/^\d+[A-Z]?$/.test(tokens[0])) return null;
  const number = tokens[0];
  let rest = tokens.slice(1);
  let unit = "";
  const u = rest.findIndex((t) => UNIT_WORDS.has(t));
  if (u >= 0) { unit = rest.slice(u + 1).join("").replace(/#/g, ""); rest = rest.slice(0, u); }
  let suffix = "";
  if (rest.length > 1 && SUFFIXES.has(rest[rest.length - 1])) { suffix = rest[rest.length - 1]; rest = rest.slice(0, -1); }
  const core = rest.filter((t, i) => !(DIRECTIONS.has(t) && rest.length > 1 && (i === 0 || i === rest.length - 1)));
  if (!core.length) return null;
  return { number, words: rest, core, suffix, unit };
}

/** The search terms to try, most exact first. The county's search is a
 *  "contains" match on 6 to 20 letters, digits and spaces. */
export function situsTerms(street) {
  const p = parseStreet(street);
  if (!p) return [];
  const fit = (s) => s.slice(0, 20).trim();
  const terms = [fit(`${p.number} ${p.words.join(" ")}`), fit(`${p.number} ${p.core.join(" ")}`)];
  const name = fit(`${p.core.join(" ")}${p.suffix ? ` ${p.suffix}` : ""}`);
  terms.push(name);
  return terms.filter((t, i, a) => t.length >= 6 && a.indexOf(t) === i);
}

/** Search rows → the current secured bills at this house number and street. */
export function matchSitus(rows, street) {
  const p = parseStreet(street);
  if (!p) return [];
  const seen = new Set();
  const out = [];
  for (const r of Array.isArray(rows) ? rows : [rows]) {
    if (!r || r.RollCategory !== "CS" || !/^\d{6,14}$/.test(String(r.Asmt || ""))) continue;
    const situs = String(r.Situs1 || "").toUpperCase().replace(/\s+/g, " ").trim();
    const words = situs.split(" ");
    if (words[0] !== p.number) continue;
    if (!p.core.every((w) => words.includes(w))) continue;
    if (seen.has(r.Asmt)) continue;
    seen.add(r.Asmt);
    out.push({ asmt: String(r.Asmt), year: String(r.Taxyear || ""), rollYear: /^\d{4}$/.test(String(r.RollYear || "")) ? String(r.RollYear) : "0000", situs });
  }
  // A unit typed in the address narrows a condo building to its one bill.
  if (p.unit && out.length > 1) {
    const withUnit = out.filter((c) => c.situs.split(" ").slice(1).includes(p.unit) || c.situs.endsWith(`#${p.unit}`));
    if (withUnit.length) return withUnit;
  }
  return out;
}

const money = (s) => {
  const n = Number(String(s || "").replace(/[^0-9.-]/g, ""));
  return Number.isFinite(n) ? n : 0;
};
const text = (s) => String(s || "").replace(/<[^>]*>/g, " ").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
const round2 = (n) => Math.round(n * 100) / 100;

/** A Megabyte bill page → its lines and what they add up to, or null when the
 *  page has no tax lines (not a bill). */
export function parseMegabyteBill(html) {
  const page = String(html || "");
  const lines = [];
  const re = /<dt>\s*Tax Code\s*<\/dt>\s*<dd>([^<]*)<\/dd>\s*<dt>\s*Description\s*<\/dt>\s*<dd>([^<]*)<\/dd>\s*<dt>\s*Rate\s*<\/dt>\s*<dd>([^<]*)<\/dd>[\s\S]*?<dt>\s*Total\s*<\/dt>\s*<dd>([^<]*)<\/dd>/gi;
  let m;
  while ((m = re.exec(page)) && lines.length < 200) {
    lines.push({ code: text(m[1]), desc: text(m[2]), rate: money(m[3]), total: money(m[4]) });
  }
  if (!lines.length) return null;
  const adValorem = lines.filter((l) => l.rate > 0);
  const fixedLines = lines.filter((l) => !(l.rate > 0));
  const total = round2(lines.reduce((s, l) => s + l.total, 0));
  const ratePct = Math.round(adValorem.reduce((s, l) => s + l.rate, 0) * 1e6) / 1e6;
  const base = adValorem.find((l) => Math.abs(l.rate - 1) < 1e-6);
  const addr = /<dt>\s*Address\s*<\/dt>\s*<dd>([^<]*)<\/dd>(?:\s*<dt>\s*<\/dt>\s*<dd>([^<]*)<\/dd>)?/i.exec(page);
  const year = /<dt>\s*Tax Year\s*<\/dt>\s*<dd>\s*(\d{4})\s*<\/dd>/i.exec(page);
  return {
    lines,
    total,
    ratePct,
    fixed: round2(fixedLines.reduce((s, l) => s + l.total, 0)),
    // The 1% line is 1% of the taxable value, so the value is that line × 100.
    taxable: base ? Math.round(base.total * 100) : null,
    situs: addr ? text(addr[1]) : "",
    cityLine: addr ? text(addr[2]) : "",
    year: year ? Number(year[1]) : null,
  };
}

/** The listing record's tax history → the most recent year with tax paid. */
export function zillowTaxYear(taxHistory) {
  const rows = (Array.isArray(taxHistory) ? taxHistory : [])
    .map((r) => ({ time: Number(r?.time), paid: Number(r?.taxPaid), value: Number(r?.value) }))
    .filter((r) => Number.isFinite(r.time) && r.paid > 0)
    .sort((a, b) => b.time - a.time);
  if (!rows.length) return null;
  const r = rows[0];
  return { year: new Date(r.time).getUTCFullYear(), total: round2(r.paid), assessed: r.value > 0 ? Math.round(r.value) : null };
}

/** A fiscal tax year as people say it: 2026 → "2026-27". */
export const taxYearLabel = (year) => (Number.isFinite(Number(year)) && Number(year) > 1900 ? `${year}-${String((Number(year) + 1) % 100).padStart(2, "0")}` : "");

/**
 * What a pulled bill fills in.
 *   sellerTaxes  the bill's yearly total (Side Notes' supplemental estimate)
 *   fixed        fixed assessments, $/yr
 *   ratePct      the tax rate in percent, county bills only
 *   estimate     true when `fixed` is worked out, not read off the bill
 * cityRatePct is the Blueprint's own rate for the city, used only to estimate.
 */
export function billToFields(bill, { cityRatePct } = {}) {
  if (!bill || !(Number(bill.total) > 0)) return null;
  const sellerTaxes = Math.round(Number(bill.total));
  if (bill.source === "county") {
    return {
      sellerTaxes,
      fixed: Math.round(Number(bill.fixed) || 0),
      ratePct: Number(bill.ratePct) >= 1 && Number(bill.ratePct) < 3 ? Math.round(Number(bill.ratePct) * 1e4) / 1e4 : null,
      estimate: false,
    };
  }
  // Total less what the rate explains is what the fixed charges must be. Kept
  // only when it lands in a believable range; otherwise the total stands alone.
  let fixed = null;
  const rate = Number(cityRatePct);
  if (Number(bill.assessed) > 0 && rate >= 1 && rate < 3) {
    const est = Number(bill.total) - Number(bill.assessed) * (rate / 100);
    if (est >= 0 && est <= Number(bill.total) * 0.5) fixed = Math.round(est / 10) * 10;
  }
  return { sellerTaxes, fixed, ratePct: null, estimate: true };
}
