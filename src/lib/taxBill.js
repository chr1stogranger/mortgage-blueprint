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
//           Alameda and Contra Costa run their own sites; each has an address
//           search and a bill page that totals the rate and the fixed
//           charges, read the same way (parseAlamedaBill, parseContraCostaBill).
//   zillow  everywhere else: the tax paid and assessed value from the listing
//           record's tax history. The total is the bill; the fixed assessments
//           can only be estimated (total less assessed value × the city rate),
//           and are always shown as an estimate.
//
//   upload  a bill the person drops in (PDF or photo), read by a small model
//           (api/tax-bill-read.js). The model only copies what is printed;
//           billFromReading below checks that the figures add up before
//           anything is filled, and drops what does not.
//
// Never invent a figure: when no source has the home, nothing is filled.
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
// A county writes "524 N L ST" where an address picker writes "524 North L
// Street" (Chris 2026-12-08: the spelled-out one found no bill). Every search
// tries both spellings.
const DIR_SHORT = { NORTH: "N", SOUTH: "S", EAST: "E", WEST: "W", NORTHEAST: "NE", NORTHWEST: "NW", SOUTHEAST: "SE", SOUTHWEST: "SW" };
const DIR_LONG = { N: "NORTH", S: "SOUTH", E: "EAST", W: "WEST" };
const SUFFIX_SHORT = { STREET: "ST", AVENUE: "AVE", AV: "AVE", ROAD: "RD", DRIVE: "DR", LANE: "LN", COURT: "CT", PLACE: "PL", BOULEVARD: "BLVD", WY: "WAY", CIRCLE: "CIR", TERRACE: "TER", PARKWAY: "PKWY", HIGHWAY: "HWY", TRAIL: "TRL", SQUARE: "SQ" };
const isDirAt = (words, i) => DIRECTIONS.has(words[i]) && words.length > 1 && (i === 0 || i === words.length - 1);
const respell = (words, map) => words.map((w, i) => (isDirAt(words, i) && map[w]) || w);
const uniq = (list) => list.filter((t, i, a) => t && a.indexOf(t) === i);
/** The direction a street carries ("N" for "North L St"), "" when none. */
const dirOf = (words) => { const i = words.findIndex((_, k) => isDirAt(words, k)); return i < 0 ? "" : (DIR_SHORT[words[i]] || words[i]); };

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
  const core = p.core.join(" ");
  const terms = [
    fit(`${p.number} ${p.words.join(" ")}`),
    fit(`${p.number} ${respell(p.words, DIR_SHORT).join(" ")}`),
    fit(`${p.number} ${core}`),
    fit(`${core}${p.suffix ? ` ${p.suffix}` : ""}`),
    fit(`${core}${p.suffix ? ` ${SUFFIX_SHORT[p.suffix] || p.suffix}` : ""}`),
    fit(core),
  ];
  return uniq(terms).filter((t) => t.length >= 6);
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

// ── Paid or not, each installment (Chris 2026-12-23) ──
// Every county page states it per installment in its own words ("PAID",
// "DUE", "PAY BY 04/10/2027"). Only a word the page prints is read: anything
// else is null, "the page does not say", never a guess.
/** A status as a bill prints it → "paid" | "unpaid" | null. */
export function paidWord(s) {
  const t = String(s || "").toUpperCase().replace(/\s+/g, " ").trim();
  if (/\b(NOT PAID|UNPAID|DUE|PAY BY|PAYABLE|DELINQ|LATE|OPEN)/.test(t)) return "unpaid";
  return /\bPAID\b/.test(t) ? "paid" : null;
}
const NO_PAID = Object.freeze({ first: null, second: null });
const paidMark = (v) => (v === "paid" || v === "unpaid" ? v : null);
/** { first, second } → the same with anything but a real mark as null. */
export const cleanPaid = (p) => ({ first: paidMark(p?.first), second: paidMark(p?.second) });
/** "1st installment paid · 2nd installment not paid", "" when neither is stated. */
export function paidLine(p) {
  const say = (v, n) => (v === "paid" ? `${n} installment paid` : v === "unpaid" ? `${n} installment not paid` : "");
  return [say(p?.first, "1st"), say(p?.second, "2nd")].filter(Boolean).join(" · ");
}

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
  // "1st Installment" heading, then its own list: Paid Status = PAID | DUE.
  const status = (nth) => new RegExp(`${nth}\\s*<sup>[^<]*<\\/sup>\\s*Installment\\s*<\\/p>[\\s\\S]{0,400}?<dt>\\s*Paid Status\\s*<\\/dt>\\s*<dd>([^<]*)<\\/dd>`, "i").exec(page);
  return {
    paid: { first: paidWord(status(1)?.[1]), second: paidWord(status(2)?.[1]) },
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

// ── Alameda County (propertytax.alamedacountyca.gov) ──
// Its search suggests "2000 SHATTUCK AVE, BERKELEY, CA 94704-1117" with the
// parcel number, matching from the start of the address as the county writes it.

/** The search term: house number and street name, no suffix ("Avenue" would
 *  miss the county's "AVE"). */
export function alamedaTerm(street) {
  const p = parseStreet(street);
  return p ? `${p.number} ${p.words.join(" ")}`.slice(0, 40) : "";
}

/** Every search to try, in order: as typed, the direction abbreviated
 *  ("NORTH" → "N"), spelled out, and left off. The county's search matches
 *  from the start of the address as the county writes it, so "524 NORTH L"
 *  finds nothing where "524 N L" finds the home. `guesses` are for a street
 *  typed with no direction at all ("524 L St"): the same street under each
 *  one, all read before anything is chosen. */
export function alamedaTerms(street) {
  const p = parseStreet(street);
  if (!p) return { terms: [], guesses: [] };
  const mk = (words) => `${p.number} ${words.join(" ")}`.slice(0, 40);
  const terms = uniq([mk(p.words), mk(respell(p.words, DIR_SHORT)), mk(respell(p.words, DIR_LONG)), mk(p.core)]);
  const guesses = dirOf(p.words) ? [] : ["N", "S", "E", "W"].map((d) => mk([d, ...p.core]));
  return { terms, guesses };
}

/** Suggestions → the parcels at this number and street (and city, and unit). */
export function matchAlameda(rows, street, city) {
  const p = parseStreet(street);
  if (!p) return [];
  const want = String(city || "").trim().toUpperCase();
  const seen = new Set();
  let out = [];
  for (const r of Array.isArray(rows) ? rows : []) {
    const apn = String(r?.apn || "").trim();
    // Alameda's map books carry a letter ("37A-3157-44", "48D-7282-5").
    if (!/^\d[\dA-Z-]{2,18}$/i.test(apn) || seen.has(apn)) continue;
    const [line = "", cityPart = ""] = String(r?.address || "").toUpperCase().split(",").map((x) => x.replace(/\s+/g, " ").trim());
    const words = line.split(" ");
    if (words[0] !== p.number || !p.core.every((w) => words.includes(w))) continue;
    // "524 S L St" typed is never "524 N L ST": a direction on both must agree.
    const typedDir = dirOf(p.words);
    const rowDir = DIRECTIONS.has(words[1]) && (words.length > 3 || (words.length === 3 && !SUFFIXES.has(words[2]))) ? (DIR_SHORT[words[1]] || words[1]) : "";
    if (typedDir && rowDir && typedDir !== rowDir) continue;
    seen.add(apn);
    out.push({ asmt: apn, situs: line, city: cityPart, address: String(r.address) });
  }
  const inCity = want ? out.filter((c) => c.city === want) : [];
  if (inCity.length) out = inCity;
  if (out.length > 1) {
    // "1 LAKESIDE DR 1001": the unit is the last word. No unit typed → the
    // parcel with no unit, when there is exactly one.
    const tail = (c) => c.situs.split(" ").slice(1);
    if (p.unit) { const u = out.filter((c) => tail(c).includes(p.unit)); if (u.length) return u; }
    else {
      const plain = out.filter((c) => { const t = tail(c); const last = t[t.length - 1]; return SUFFIXES.has(last) || p.core.includes(last); });
      if (plain.length === 1) return plain;
    }
  }
  return out;
}

/** Alameda's bill page → the same shape as a Megabyte bill, or null. */
export function parseAlamedaBill(html) {
  const t = text(String(html || "").replace(/<(script|style)[\s\S]*?<\/\1>/gi, " "));
  const av = /TOTAL AD VALOREM TAX \(AV TAX\)\s*([\d.]+)\s*%\s*\$\s*([\d,.]+)/i.exec(t);
  if (!av) return null;
  const fx = /Total Fixed Charges and\/or Special Assessments\s*\$\s*([\d,.]+)/i.exec(t);
  const year = /Tax Year:\s*(\d{4})\s*-/i.exec(t);
  const loc = /Location of Property:\s*(.*?)\s*Date of Assess/i.exec(t);
  const val = /TOTAL AD VALOREM TAX\s*\$\s*([\d,.]+)\s*[\d.]+\s*%/i.exec(t);
  const apn = /Parcel Number:\s*(\d[\dA-Z-]*)/i.exec(t);
  // "First Installment Second Installment Total Amount Billed PAID NOV 3, 2026
  // $x PAY BY 04/10/2027 $x $x": the words before each installment's amount.
  const inst = /First Installment\s+Second Installment\s+Total Amount Billed\s+([^$]{0,40})\$\s*[\d,.]+\s+([^$]{0,40})\$/i.exec(t);
  const [situs = "", cityLine = ""] = (loc ? loc[1] : "").split(",").map((x) => x.trim());
  const adValorem = money(av[2]);
  const fixed = fx ? money(fx[1]) : 0;
  return {
    lines: [], total: round2(adValorem + fixed), ratePct: money(av[1]), fixed: round2(fixed),
    paid: inst ? { first: paidWord(inst[1]), second: paidWord(inst[2]) } : { ...NO_PAID },
    taxable: val ? Math.round(money(val[1])) : null,
    situs, cityLine, year: year ? Number(year[1]) : null, apn: apn ? apn[1] : "",
  };
}

// ── Contra Costa County (taxcolp.cccttc.us) ──
// Its search wants the street, a suffix code and a city code from its own lists.
const CC_CITIES = { "ALAMO": "ALAMO", "AMADOR VALLEY": "AMVAL", "ANTIOCH": "ANT", "BAY POINT": "BAYPT", "BRIONES": "BRINS", "BETHEL ISLAND": "BTHIS", "BRENTWOOD": "BRTWD", "BYRON": "BYRON", "CANYON": "CANYN", "CLAYTON": "CLYTN", "CLYDE": "CLYDE", "CONCORD": "CNCD", "COWELL": "CWELL", "CROCKETT": "CRCKT", "DANVILLE": "DAN", "DIABLO": "DBLO", "DISCOVERY BAY": "DISBY", "DUBLIN": "DBLN", "EL CERRITO": "ELCER", "EL SOBRANTE": "ELSOB", "HERCULES": "HERC", "KENSINGTON": "KNSTN", "KNIGHTSEN": "KNTSN", "LAFAYETTE": "LAF", "LIVERMORE": "LIVAL", "MARTINEZ": "MRTNZ", "MORAGA": "MRGA", "OAKLEY": "OKLY", "ORINDA": "ORNDA", "PACHECO": "PACH", "PINOLE": "PNOLE", "PITTSBURG": "PITTS", "PLEASANT HILL": "PLHL", "PLEASANTON": "PLSTN", "PORT CHICAGO": "PTCHI", "PORT COSTA": "PTCOS", "RHEEM VALLEY": "RMVAL", "RICHMOND": "RCHMD", "RODEO": "RODEO", "SAN PABLO": "SNPAB", "SAN RAMON": "SNRMN", "SELBY": "SELBY", "ST MARYS": "STMRY", "WALNUT CREEK": "WALCR" };
const CC_SUFFIX = { AVE: "AVE", AVENUE: "AVE", AV: "AVE", BLVD: "BLVD", BOULEVARD: "BLVD", CIR: "CIR", CIRCLE: "CIR", CT: "CT", COURT: "CT", DR: "DR", DRIVE: "DR", HWY: "HWY", HIGHWAY: "HWY", LN: "LN", LANE: "LN", LOOP: "LOOP", PATH: "PATH", PKWY: "PKWY", PARKWAY: "PKWY", PL: "PL", PLACE: "PL", RD: "RD", ROAD: "RD", SQ: "SQ", SQUARE: "SQ", ST: "ST", STREET: "ST", TER: "TER", TERRACE: "TER", WAY: "WAY", WY: "WAY" };

/** Street and city → the search's own fields, or null when the city is not
 *  on the county's list or the street has no number. The county writes
 *  "MT DIABLO", so "MOUNT" goes in as "MT". */
export function contraCostaQuery(street, city, { respelled = false } = {}) {
  let p = parseStreet(street);
  // The second try: the direction in its other spelling ("North" ⇄ "N").
  // Null when there is nothing to respell.
  if (p && respelled) {
    const short = respell(p.words, DIR_SHORT);
    const other = short.join(" ") !== p.words.join(" ") ? short : respell(p.words, DIR_LONG);
    if (other.join(" ") === p.words.join(" ")) return null;
    p = { ...p, words: other };
  }
  const code = CC_CITIES[String(city || "").trim().toUpperCase().replace(/\./g, "")];
  if (!p || !code) return null;
  const hasCode = Object.prototype.hasOwnProperty.call(CC_SUFFIX, p.suffix);
  const words = hasCode || !p.suffix ? p.words : [...p.words, p.suffix];
  return { street: `${p.number} ${words.map((w) => (w === "MOUNT" ? "MT" : w)).join(" ")}`.slice(0, 40), suffix: hasCode ? CC_SUFFIX[p.suffix] : "", city: code };
}

/** "243-020-038-2" → "243-020-038", what the bill page is filed under. */
export const contraCostaApn = (apn) => {
  const m = /^(\d{3})-?(\d{3})-?(\d{3})(?:-?\d)?$/.exec(String(apn || "").trim());
  return m ? `${m[1]}-${m[2]}-${m[3]}` : "";
};

/** Contra Costa's current-year bill page → the Megabyte bill shape, or null. */
export function parseContraCostaBill(html) {
  const t = text(String(html || "").replace(/<(script|style)[\s\S]*?<\/\1>/gi, " "));
  const av = /Total ad valorem taxes \(Tax rate:\s*([\d.]+)\s*\):\s*\$\s*([\d,.]+)/i.exec(t);
  if (!av) return null;
  const fx = /Total special taxes and assessments:\s*\$\s*([\d,.]+)/i.exec(t);
  const addr = /Property address\s+(.*?)\s+Assessor parcel number/i.exec(t);
  const net = /Net taxable value as of Jan 1, (\d{4})\s*\$\s*([\d,]+)/i.exec(t);
  const apn = /Assessor parcel number \(APN\)\s*([\d-]+)/i.exec(t);
  // "First installment Status PAID Notice ...": the word after Status.
  const status = (nth) => new RegExp(`${nth} installment\\s+Status\\s+(NOT\\s+PAID|[A-Z-]+)`, "i").exec(t)?.[1];
  const [situs = "", cityLine = ""] = (addr ? addr[1] : "").split(",").map((x) => x.trim());
  const adValorem = money(av[2]);
  const fixed = fx ? money(fx[1]) : 0;
  return {
    lines: [], total: round2(adValorem + fixed), ratePct: money(av[1]), fixed: round2(fixed),
    paid: { first: paidWord(status("First")), second: paidWord(status("Second")) },
    taxable: net ? Math.round(money(net[2])) : null,
    situs, cityLine, year: net ? Number(net[1]) : null, apn: apn ? apn[1] : "",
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

// ── A bill the person dropped in ──
// What the reader is asked to copy off the page. Every field is required and
// may be null: a blank is always better than a guess.
export const BILL_READING_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["kind", "tax_year_start", "county", "situs", "city", "apn", "net_taxable_value", "lines", "ad_valorem_rate_pct", "ad_valorem_tax", "fixed_charges", "total_tax", "first_installment_status", "second_installment_status"],
  properties: {
    kind: { type: "string", enum: ["annual_secured", "supplemental", "other_tax_bill", "not_a_tax_bill"], description: "annual_secured = the regular yearly secured property tax bill. supplemental = a supplemental or escape bill. other_tax_bill = unsecured, delinquent or redemption notice, or a payment receipt without the breakdown." },
    tax_year_start: { type: ["integer", "null"], description: "First calendar year of the fiscal tax year: 2026 for 2026-27" },
    county: { type: ["string", "null"], description: "County name without the word County" },
    situs: { type: ["string", "null"], description: "Street address of the property taxed (not the mailing address), street line only" },
    city: { type: ["string", "null"], description: "City of the property, if printed" },
    apn: { type: ["string", "null"], description: "Assessor's parcel number as printed" },
    net_taxable_value: { type: ["number", "null"], description: "Net taxable value after exemptions, dollars" },
    lines: {
      type: "array",
      description: "Every levy line on the bill, in order. Empty when the bill does not itemize.",
      items: {
        type: "object", additionalProperties: false, required: ["description", "rate_pct", "amount"],
        properties: {
          description: { type: "string" },
          rate_pct: { type: ["number", "null"], description: "The line's tax rate as a percent of value (1.0 for the 1% general levy). null for a fixed charge, special assessment or parcel tax that has no rate." },
          amount: { type: "number", description: "Full-year dollars for this line" },
        },
      },
    },
    ad_valorem_rate_pct: { type: ["number", "null"], description: "Total ad valorem tax rate as a percent of value, as printed (1.2313 for 1.2313%). null if not printed." },
    ad_valorem_tax: { type: ["number", "null"], description: "Total ad valorem (rate-based) tax for the year, as printed. null if not printed." },
    fixed_charges: { type: ["number", "null"], description: "Total fixed charges, special assessments and parcel taxes for the year, as printed. null if not printed." },
    total_tax: { type: ["number", "null"], description: "Total tax for the full year (both installments), before penalties, costs or payments." },
    first_installment_status: { type: "string", enum: ["paid", "unpaid", "not_stated"], description: "paid only when the page itself prints that the first installment was paid: a PAID stamp or status, a paid date, or a payment received for it. unpaid when the page prints it as due, unpaid or delinquent, or shows a balance still owed on it. not_stated when the page does not say either way: a bill as first mailed, with only amounts and due dates, is not_stated." },
    second_installment_status: { type: "string", enum: ["paid", "unpaid", "not_stated"], description: "The same, for the second installment." },
  },
};

const near = (a, b, tol) => Math.abs(a - b) <= tol;
const num = (v) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null);

/**
 * The reader's answer → a bill, or { reason } when it is not usable.
 *   not_bill    not a property tax bill
 *   wrong_bill  a supplemental, unsecured or delinquent bill
 *   unclear     no yearly total could be read
 * A figure is kept only when the page backs it twice: the rate-based tax and
 * the fixed charges must add up to the total (else only the total is filled),
 * and the rate must explain the rate-based tax on the taxable value (else the
 * rate is left alone). `address` is the home on screen; `situsMatch` is false
 * when the bill's house number is a different one.
 */
export function billFromReading(reading, address) {
  const r = reading && typeof reading === "object" ? reading : {};
  if (r.kind === "not_a_tax_bill" || !r.kind) return { reason: "not_bill" };
  if (r.kind !== "annual_secured") return { reason: "wrong_bill" };
  const lines = (Array.isArray(r.lines) ? r.lines : [])
    .map((l) => ({ desc: String(l?.description || "").slice(0, 80), rate: num(l?.rate_pct) || 0, total: num(l?.amount) }))
    .filter((l) => l.total !== null).slice(0, 200);
  const rated = lines.filter((l) => l.rate > 0);
  const lineAv = rated.length ? round2(rated.reduce((s, l) => s + l.total, 0)) : null;
  const lineFixed = lines.length ? round2(lines.filter((l) => !(l.rate > 0)).reduce((s, l) => s + l.total, 0)) : null;
  const lineSum = lines.length ? round2(lines.reduce((s, l) => s + l.total, 0)) : null;

  let total = num(r.total_tax);
  if (!(total > 0) && lineSum > 0 && rated.length) total = lineSum;
  if (!(total > 0)) return { reason: "unclear" };
  const tol = Math.max(1, total * 0.005);

  // The split into rate-based tax and fixed charges, from the printed totals
  // or from the lines, whichever adds up to the bill.
  let adValorem = null;
  let fixed = null;
  const pAv = num(r.ad_valorem_tax);
  const pFx = num(r.fixed_charges);
  if (pAv !== null && pFx !== null && near(pAv + pFx, total, tol)) { adValorem = pAv; fixed = pFx; }
  else if (lineAv !== null && near(lineSum, total, tol)) { adValorem = lineAv; fixed = lineFixed; }
  else if (pAv !== null && lineFixed !== null && near(pAv + lineFixed, total, tol)) { adValorem = pAv; fixed = lineFixed; }

  // The rate, kept only when it explains the rate-based tax on the value.
  const taxable = num(r.net_taxable_value) > 0 ? Math.round(r.net_taxable_value) : null;
  let ratePct = num(r.ad_valorem_rate_pct) || (rated.length ? Math.round(rated.reduce((s, l) => s + l.rate, 0) * 1e6) / 1e6 : null);
  if (!(ratePct > 0) || adValorem === null) ratePct = null;
  else if (taxable && !near((adValorem / taxable) * 100, ratePct, 0.03)) ratePct = null;

  const situs = String(r.situs || "").replace(/\s+/g, " ").trim().toUpperCase().slice(0, 80);
  const want = parseStreet(address);
  const got = /^(\d+[A-Z]?)\b/.exec(situs);
  const year = Number.isInteger(r.tax_year_start) && r.tax_year_start > 1990 && r.tax_year_start < 2100 ? r.tax_year_start : null;
  return {
    bill: {
      lines, total: round2(total), ratePct, fixed: fixed === null ? null : round2(fixed), taxable,
      situs, cityLine: String(r.city || "").replace(/\s+/g, " ").trim().toUpperCase().slice(0, 40),
      year, apn: String(r.apn || "").replace(/[^0-9A-Za-z-]/g, "").slice(0, 24),
      county: cleanCounty(String(r.county || "").replace(/[^A-Za-z .'-]/g, "")).slice(0, 40),
      situsMatch: want && got ? got[1] === want.number : null,
      paid: cleanPaid({ first: r.first_installment_status, second: r.second_installment_status }),
    },
  };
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
  const sellerTaxes = round2(Number(bill.total)); // to the cent, as the bill prints it (Chris 2026-12-15)
  if (bill.source === "county" || bill.source === "upload") {
    return {
      sellerTaxes,
      // A dropped bill whose split did not add up fills the total only.
      fixed: bill.source === "upload" && bill.fixed == null ? null : round2(Number(bill.fixed) || 0), // to the cent, as the bill prints it
      ratePct: Number(bill.ratePct) >= 1 && Number(bill.ratePct) < 3 ? Math.round(Number(bill.ratePct) * 1e4) / 1e4 : null,
      estimate: false,
    };
  }
  // Total less what the rate explains is what the fixed charges must be. Kept
  // only when it lands in a believable range; otherwise the total stands alone.
  // In a county whose bills can be read, a listing record means the county's
  // search had no bill under this address: no estimate is filled over that
  // (Chris 2026-12-08: an estimate read as the bill, and was wrong).
  let fixed = null;
  const rate = Number(cityRatePct);
  if (!bill.countyMiss && Number(bill.assessed) > 0 && rate >= 1 && rate < 3) {
    const est = Number(bill.total) - Number(bill.assessed) * (rate / 100);
    if (est >= 0 && est <= Number(bill.total) * 0.5) fixed = Math.round(est / 10) * 10;
  }
  return { sellerTaxes, fixed, ratePct: null, estimate: true };
}

// ── The pull, kept on the Notes page (Chris 2026-12-04) ──
// Each pull by the loan officer leaves a text block on the scenario's Notes
// page: what the bill said (the fixed assessments as one subtotal, never line
// by line: Chris 2026-12-04), where it came from and when. Figures only, a few hundred bytes; the file itself is never
// kept. Pulling the same bill again rewrites its block instead of adding one.
const usd2 = (n) => `$${Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const usd0 = (n) => `$${Math.round(Number(n)).toLocaleString("en-US")}`;

/** The note for a pulled bill. Its first line names the bill and is how a
 *  later pull of the same bill finds it. */
export function billNoteText(bill, fields, now = new Date()) {
  if (!bill || !fields) return "";
  const day = now.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  const record = bill.source === "zillow";
  const head = [record ? `Tax record ${bill.year || ""}`.trim() : `Tax bill ${taxYearLabel(bill.year)}`.trim(), bill.situs, bill.apn ? `APN ${bill.apn}` : ""].filter(Boolean).join(" · ");
  const figures = [
    `${usd2(bill.total)} a year`,
    fields.ratePct ? `rate ${fields.ratePct.toFixed(4)}%` : "",
    record
      ? (fields.fixed !== null ? `fixed assessments about ${usd0(fields.fixed)} (worked out, not on the record)` : "")
      : (bill.fixed != null ? `fixed assessments ${usd2(bill.fixed)}` : ""),
    record ? (bill.assessed ? `assessed value ${usd0(bill.assessed)}` : "") : (bill.taxable ? `taxable value ${usd0(bill.taxable)}` : ""),
  ].filter(Boolean).join(" · ");
  const from = bill.source === "county" ? `${bill.county} County's bill`
    : bill.source === "upload" ? "a bill added here, read by software (check it against the bill)"
    : "the listing record's tax history";
  const paid = record ? "" : paidLine(bill.paid);
  return [
    head,
    figures,
    paid ? `${paid} (as the bill showed it that day)` : "",
    `Source: ${from}, pulled ${day}`,
    bill.source === "county" && bill.billUrl ? bill.billUrl : "",
  ].filter(Boolean).join("\n");
}

const firstLine = (t) => String(t || "").split("\n")[0].trim();

/** Put the note on the page: over the block for the same bill when there is
 *  one, else at the end. `was` is what Undo needs to take it back. */
export function upsertBillNote(blocks, text, id) {
  const list = Array.isArray(blocks) ? blocks : [];
  const head = firstLine(text);
  if (!head) return { blocks: list, was: null };
  const i = list.findIndex((b) => b?.type === "text" && firstLine(b.text) === head);
  if (i >= 0) return { blocks: list.map((b, k) => (k === i ? { ...b, text } : b)), was: { id: list[i].id, text: list[i].text } };
  return { blocks: [...list, { id, type: "text", text }], was: { id, text: null } };
}

/** Undo: the block goes, or gets back the text it had. A block the person
 *  has edited since is left alone. */
export function revertBillNote(blocks, was, text) {
  const list = Array.isArray(blocks) ? blocks : [];
  if (!was) return list;
  const b = list.find((x) => x?.id === was.id);
  if (!b || b.text !== text) return list;
  return was.text === null ? list.filter((x) => x.id !== was.id) : list.map((x) => (x.id === was.id ? { ...x, text: was.text } : x));
}
