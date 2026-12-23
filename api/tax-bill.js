// api/tax-bill.js — the current owner's property tax bill, by street address
// (Chris 2026-12-04). No model and no agent: two plain lookups.
//
//   GET /api/tax-bill?address=<street>&city=&county=&state=CA[&asmt=<digits>]
//
// 1. county: 27 California counties share one public tax-bill system
//    (Megabyte, *.mptsweb.com). Search by street address → the bill page →
//    every line with its rate. Free, no key. Hosts and county slugs come only
//    from our own table (src/data/caTaxBillLookup.js), never from the caller.
//    Alameda and Contra Costa have their own public sites (fixed hosts below):
//    the same idea, an address search and then the bill page.
// 2. zillow: anywhere else, or when the county has no match: the tax paid and
//    assessed value from the listing record's tax history (two RapidAPI calls,
//    the same ones the address search already makes).
//
// One lookup per address on demand, cached for a day. Never bulk.
// Rules and parsing live in src/lib/taxBill.js (tested there).

import { applyCors } from "./_cors.js";
import { rateLimited } from "./_ratelimit.js";
import { rapidFetch } from "./_rapid.js";
import { CA_CITY_COUNTY } from "../src/data/caCityCounty.js";
import { CA_TAX_BILL_LOOKUP } from "../src/data/caTaxBillLookup.js";
import {
  megabyteCounty, situsTerms, matchSitus, parseMegabyteBill, parseStreet, zillowTaxYear, cleanCounty,
  alamedaTerms, matchAlameda, parseAlamedaBill, contraCostaQuery, contraCostaApn, parseContraCostaBill, cleanPaid,
} from "../src/lib/taxBill.js";

export const config = { maxDuration: 30 };

const cache = new Map();
const CACHE_TTL = 24 * 60 * 60 * 1000;
const MISS_TTL = 60 * 60 * 1000;
const UA = "Mozilla/5.0 (compatible; MortgageBlueprint tax-bill lookup; +https://blueprint.realstack.app)";

const clean = (v, max) => String(v || "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

// One deadline per request, shared by every call it makes: a county site that
// never answers runs the budget down and the lookup ends as a miss, under
// maxDuration, instead of a 504. Each call gets the smaller of its own
// timeout and what is left.
const BUDGET_MS = 22000;
const left = (dl, ms) => Math.min(ms, dl - Date.now());

async function getText(url, ms = 9000, dl = Infinity) {
  const t = left(dl, ms);
  if (t < 200) return null;
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "text/html,application/json" }, signal: AbortSignal.timeout(t) });
    return r.ok ? await r.text() : null;
  } catch { return null; }
}

// The search answers with JSON inside a JSON string; "NOT ALLOWED" = no match.
async function megabyteSearch(mb, term, dl) {
  const raw = await getText(`https://${mb.host}/MBC/api/search/${mb.slug}/0000-CURR/situs/${encodeURIComponent(term)}`, 9000, dl);
  if (!raw) return null;
  try {
    let v = JSON.parse(raw);
    if (typeof v === "string") { if (v === "NOT ALLOWED") return []; v = JSON.parse(v); }
    const rows = v?.Table?.Row;
    if (!rows || rows.ReturnComments) return [];
    return Array.isArray(rows) ? rows : [rows];
  } catch { return null; }
}

async function megabyteBill(mb, c, dl) {
  const url = `https://${mb.host}/MBC/${mb.slug}/tax/main/${c.asmt}/${c.year}/${c.rollYear}`;
  const html = await getText(url, 9000, dl);
  const bill = html ? parseMegabyteBill(html) : null;
  return bill ? { ...bill, billUrl: url, apn: c.asmt } : null;
}

async function countyLookup(mb, address, city, asmt, dl) {
  let cands = [];
  let reached = false;
  for (const term of situsTerms(address)) {
    const rows = await megabyteSearch(mb, term, dl);
    if (rows === null) continue;
    reached = true;
    cands = matchSitus(rows, address);
    if (cands.length) break;
  }
  if (!reached) return { error: "unreachable" };
  if (asmt) cands = cands.filter((c) => c.asmt === asmt);
  if (!cands.length) return { miss: true };

  // The search has no city, and one county can hold two "1000 MAIN ST"s.
  // Read up to four bills and keep the ones in the right city.
  const bills = (await Promise.all(cands.slice(0, 4).map((c) => megabyteBill(mb, c, dl)))).filter(Boolean);
  if (!bills.length) return { error: "unreachable" };
  const want = city.toUpperCase();
  const inCity = want ? bills.filter((b) => b.cityLine.toUpperCase().startsWith(want)) : [];
  const pool = inCity.length ? inCity : bills;
  if (pool.length > 1 || cands.length > 4) {
    return { pick: pool.map((b) => ({ asmt: b.apn, situs: [b.situs, b.cityLine].filter(Boolean).join(", "), total: b.total })) };
  }
  // With a city given, a lone bill from another city may not be this home
  // (or the county files it under a neighbouring city): the person confirms.
  if (want && !inCity.length && bills[0].cityLine && !asmt) {
    return { pick: [{ asmt: bills[0].apn, situs: [bills[0].situs, bills[0].cityLine].filter(Boolean).join(", "), total: bills[0].total }] };
  }
  return { bill: pool[0] };
}

// ── Alameda County: its own site ──
// Search → pick the parcel → the site's account page → its bill page. The
// site keeps the chosen parcel in a session cookie and wants its own form
// token on each step, so the calls share a small cookie jar.
const AC = "https://propertytax.alamedacountyca.gov";

function cookieJar() {
  const c = new Map();
  return {
    take(r) {
      for (const sc of r.headers.getSetCookie?.() || []) {
        const kv = sc.split(";")[0];
        const i = kv.indexOf("=");
        if (i > 0) c.set(kv.slice(0, i).trim(), kv.slice(i + 1).trim());
      }
    },
    header: () => [...c].map(([k, v]) => `${k}=${v}`).join("; "),
  };
}

// One POST to Alameda's site, following its own redirects (same host only).
async function acPost(jar, path, { json, form, referer = "/search" }, dl) {
  let url = `${AC}${path}`;
  let init = {
    method: "POST",
    body: json ? JSON.stringify(json) : new URLSearchParams(form).toString(),
    headers: { "Content-Type": json ? "application/json" : "application/x-www-form-urlencoded", Accept: json ? "application/json" : "text/html" },
  };
  for (let hop = 0; hop < 5; hop++) {
    const t = left(dl, 9000);
    if (t < 200) return null;
    const r = await fetch(url, { ...init, redirect: "manual", signal: AbortSignal.timeout(t), headers: { ...init.headers, "User-Agent": UA, Origin: AC, Referer: `${AC}${referer}`, Cookie: jar.header() } });
    jar.take(r);
    if (r.status >= 300 && r.status < 400) {
      const next = new URL(r.headers.get("location") || "", url);
      if (next.origin !== AC) return null;
      url = next.href;
      init = { method: "GET", headers: { Accept: "text/html" } };
      continue;
    }
    return r.ok ? await r.text() : null;
  }
  return null;
}

async function alamedaLookup(address, city, asmt, dl) {
  try {
    const jar = cookieJar();
    // The search matches from the start of the address as the county writes
    // it, so each spelling is tried in turn ("524 NORTH L" finds nothing,
    // "524 N L" finds the home).
    const search = async (query) => {
      const raw = await acPost(jar, "/search", { json: { type: "address", query } }, dl);
      if (raw === null) return null;
      try { const d = JSON.parse(raw)?.data; return Array.isArray(d) ? d : []; } catch { return []; }
    };
    const { terms, guesses } = alamedaTerms(address);
    let cands = [];
    let reached = false;
    for (const term of terms) {
      const rows = await search(term);
      if (rows === null) continue;
      reached = true;
      cands = matchAlameda(rows, address, city);
      if (cands.length) break;
    }
    // No direction typed: read the street under every direction before
    // choosing, so "524 L St" never lands on N L when there is an S L too.
    if (reached && !cands.length && guesses.length) {
      const all = [];
      for (const term of guesses) { const rows = await search(term); if (rows) all.push(...rows); }
      cands = matchAlameda(all, address, city);
    }
    if (!reached) return { error: "unreachable" };
    if (asmt) cands = cands.filter((c) => c.asmt === asmt);
    if (!cands.length) return { miss: true };
    if (cands.length > 1) return { pick: cands.slice(0, 6).map((c) => ({ asmt: c.asmt, situs: [c.situs, c.city].filter(Boolean).join(", "), total: null })) };
    const c = cands[0];
    const tok = JSON.parse(await acPost(jar, "/api/csrf-token", { json: { intent: "account-summary" } }, dl) || "{}")?.token;
    if (!tok) return { error: "unreachable" };
    const summary = await acPost(jar, "/api/account-summary", { form: { address: c.address, apn: c.asmt, displayApn: "", csrfToken: tok } }, dl);
    const f = /name="taxType" value="([^"]+)"\s*\/?>\s*<input type="hidden" name="tracer" value="([^"]+)"\s*\/?>\s*<input type="hidden" name="rollYear" value="([^"]+)"\s*\/?>\s*<input type="hidden" name="csrfToken" value="([^"]+)"/.exec(summary || "");
    if (!f) return summary ? { miss: true } : { error: "unreachable" };
    const html = await acPost(jar, "/api/view-bill-link", { form: { taxType: f[1], tracer: f[2], rollYear: f[3], csrfToken: f[4] }, referer: "/account-summary" }, dl);
    const bill = html ? parseAlamedaBill(html) : null;
    if (!bill) return { error: "unreachable" };
    if (!(bill.total > 0)) return { miss: true }; // an exempt parcel bills $0
    // The bill page only opens from the site's own search, so that is the link.
    return { bill: { ...bill, apn: bill.apn || c.asmt, cityLine: bill.cityLine || c.city, billUrl: `${AC}/search` } };
  } catch (e) {
    console.error("[tax-bill] alameda lookup failed:", e.message);
    return { error: "unreachable" };
  }
}

// ── Contra Costa County: its own site ──
// The address search answers with one parcel, a list to choose from, or
// "not found"; the current-year bill page is filed under the parcel number.
const CC = "https://taxcolp.cccttc.us";

async function contraCostaLookup(address, city, asmt, dl) {
  try {
    let apn = contraCostaApn(asmt);
    if (!apn) {
      const q = contraCostaQuery(address, city);
      if (!q) return { miss: true };
      const t = left(dl, 12000);
      if (t < 200) return { error: "unreachable" };
      const ask = (query, ms) => fetch(`${CC}/api/lookup/address?${new URLSearchParams(query)}`, { headers: { "User-Agent": UA, Accept: "application/json", Referer: `${CC}/lookup/` }, signal: AbortSignal.timeout(ms) });
      let r = await ask(q, t);
      // Not found as typed: once more with the direction in its other
      // spelling ("North" ⇄ "N"). Never more than these two searches.
      if (r.status === 404) {
        const q2 = contraCostaQuery(address, city, { respelled: true });
        const t2 = left(dl, 12000);
        if (q2 && t2 > 200) r = await ask(q2, t2);
      }
      if (r.status === 404) return { miss: true };
      if (!r.ok) return { error: "unreachable" };
      const d = await r.json().catch(() => null);
      if (d?.responseType === "Address" && Array.isArray(d.addresses)) {
        const unit = parseStreet(address)?.unit || "";
        let rows = d.addresses.map((a) => ({ asmt: contraCostaApn(a?.apn), situs: clean(a?.address, 120) })).filter((a) => a.asmt);
        const withUnit = unit ? rows.filter((a) => a.situs.toUpperCase().split(",")[0].split(" ").includes(unit)) : [];
        if (withUnit.length) rows = withUnit;
        if (!rows.length) return { miss: true };
        if (rows.length > 1) return { pick: rows.slice(0, 6).map((a) => ({ ...a, total: null })) };
        apn = rows[0].asmt;
      } else {
        apn = contraCostaApn(d?.details?.apn);
      }
      if (!apn) return { miss: true };
    }
    const billUrl = `${CC}/PTS_TaxbillsHtmlCY?APN=${apn}`;
    const html = await getText(billUrl, 12000, dl);
    const bill = html ? parseContraCostaBill(html) : null;
    if (!bill) return html ? { miss: true } : { error: "unreachable" };
    if (!(bill.total > 0)) return { miss: true };
    return { bill: { ...bill, apn: bill.apn || apn, billUrl } };
  } catch (e) {
    console.error("[tax-bill] contra costa lookup failed:", e.message);
    return { error: "unreachable" };
  }
}

const OWN_SITE = { "Alameda": alamedaLookup, "Contra Costa": contraCostaLookup };

// The listing record's own spelling of the address ("524 N L St" for a typed
// "524 North L Street"), and its id.
async function zillowFind(address, city, state, dl) {
  const apiKey = process.env.RAPIDAPI_KEY;
  if (!apiKey) return null;
  const host = process.env.RAPIDAPI_HOST || "real-time-real-estate-data.p.rapidapi.com";
  const headers = { "X-RapidAPI-Key": apiKey, "X-RapidAPI-Host": host };
  const full = [address, city, state].filter(Boolean).join(", ");
  if (left(dl, 9000) < 1500) return null;
  try {
    const sResp = await rapidFetch(`https://${host}/search?location=${encodeURIComponent(full)}`, { headers }, { timeoutMs: left(dl, 9000) });
    const sRaw = await sResp.json().catch(() => null);
    const list = (sRaw && (Array.isArray(sRaw.data) ? sRaw.data : sRaw.data?.results)) || [];
    const num = parseStreet(address)?.number || "";
    const match = list.length === 1 ? list[0] : list.find((r) => String(r?.streetAddress || r?.address || "").trim().toUpperCase().startsWith(`${num} `));
    // A search for one home that answers with a different house number is a miss.
    if (!match?.zpid || !/^\d{1,12}$/.test(String(match.zpid))) return null;
    const got = String(match.streetAddress || match.address || "").trim().toUpperCase();
    if (num && got && !got.startsWith(`${num} `)) return null;
    return { zpid: String(match.zpid), street: clean(match.streetAddress || match.address || address, 120) };
  } catch (e) {
    console.error("[tax-bill] zillow search failed:", e.message);
    return null;
  }
}

async function zillowDetails(found, dl) {
  const apiKey = process.env.RAPIDAPI_KEY;
  if (!apiKey || !found) return null;
  const host = process.env.RAPIDAPI_HOST || "real-time-real-estate-data.p.rapidapi.com";
  const headers = { "X-RapidAPI-Key": apiKey, "X-RapidAPI-Host": host };
  try {
    if (left(dl, 12000) < 1500) return null;
    const dResp = await rapidFetch(`https://${host}/property-details?zpid=${found.zpid}`, { headers }, { timeoutMs: left(dl, 12000) });
    if (!dResp.ok) return null;
    const raw = await dResp.json().catch(() => null);
    const d = raw?.data || raw || {};
    const y = zillowTaxYear(d.taxHistory);
    return y ? { ...y, situs: found.street } : null;
  } catch (e) {
    console.error("[tax-bill] zillow lookup failed:", e.message);
    return null;
  }
}

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (rateLimited(req, res, { limit: 12 })) return;

  const typed = clean(req.query.address, 160);
  // A free-typed address ("12 Oak St, Napa, CA 94559") carries its own city
  // and state; a picked one arrives as the street with city and state beside it.
  const [street, typedCity = "", typedTail = ""] = typed.split(",").map((p) => p.trim());
  const address = street.slice(0, 120);
  const city = clean(req.query.city, 60) || clean(typedCity, 60);
  const state = clean(req.query.state, 20) || (/^([A-Za-z]{2})\b/.exec(typedTail)?.[1] || "");
  const inCa = /^(CA|CALIFORNIA)$/i.test(state);
  const cityKey = Object.keys(CA_CITY_COUNTY).find((k) => k.toLowerCase() === city.toLowerCase());
  const county = cleanCounty(clean(req.query.county, 60)) || (inCa && cityKey ? cleanCounty(CA_CITY_COUNTY[cityKey]) : "");
  // A parcel picked from a list: digits on the shared system, digits and
  // dashes on Alameda's and Contra Costa's own sites.
  const asmt = /^\d[\dA-Za-z-]{2,19}$/.test(String(req.query.asmt || "")) ? String(req.query.asmt) : "";
  if (!parseStreet(address)) return res.status(400).json({ ok: false, reason: "address" });

  const key = [address, city, county, state, asmt].join("|").toUpperCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < (hit.data.ok ? CACHE_TTL : MISS_TTL)) {
    res.setHeader("Cache-Control", hit.data.ok ? "s-maxage=86400, stale-while-revalidate=3600" : "no-store");
    return res.status(200).json(hit.data);
  }
  const send = (data, remember = true) => {
    if (remember) {
      cache.set(key, { data, at: Date.now() });
      if (cache.size > 300) { const now = Date.now(); for (const [k, v] of cache) if (now - v.at > MISS_TTL) cache.delete(k); }
    }
    res.setHeader("Cache-Control", data.ok ? "s-maxage=86400, stale-while-revalidate=3600" : "no-store");
    return res.status(200).json(data);
  };

  const dl = Date.now() + BUDGET_MS;
  const mb = inCa ? megabyteCounty(county) : null;
  const own = inCa && Object.prototype.hasOwnProperty.call(OWN_SITE, county) ? OWN_SITE[county] : null;
  const name = mb ? mb.county : county;
  const askCounty = (street) => (mb ? countyLookup(mb, street, city, asmt, dl) : own(street, city, asmt, dl));
  const sendCounty = (r) => {
    if (r.pick) return send({ ok: false, reason: "pick", county: name, candidates: r.pick });
    const b = r.bill;
    return send({
      ok: true, source: "county", county: name, office: mb ? mb.office : CA_TAX_BILL_LOOKUP[county].office,
      year: b.year, situs: [b.situs, b.cityLine].filter(Boolean).join(", "), apn: b.apn,
      total: b.total, ratePct: b.ratePct, fixed: b.fixed, taxable: b.taxable,
      lines: b.lines.map((l) => ({ desc: l.desc, rate: l.rate, total: l.total })),
      // Paid or not, each installment, as the county's page says today.
      paid: cleanPaid(b.paid),
      billUrl: b.billUrl,
    });
  };
  // The county answered and had no bill under this address (not "the site
  // was down"): whatever comes next is not the bill, and says so.
  let countyMiss = false;
  if (mb || own) {
    const r = await askCounty(address);
    if (r.pick || r.bill) return sendCounty(r);
    countyMiss = !!r.miss;
  }

  const found = await zillowFind(address, city, state, dl);
  // The listing record spells the address its own way. When that differs from
  // what was typed, the county gets one more search under that spelling
  // before any estimate is offered.
  if (found && countyMiss) {
    const spell = (v) => { const p = parseStreet(v); return p ? `${p.number} ${p.words.join(" ")} ${p.suffix}` : ""; };
    if (spell(found.street) && spell(found.street) !== spell(address)) {
      const r2 = await askCounty(found.street);
      if (r2.pick || r2.bill) return sendCounty(r2);
    }
  }
  const z = await zillowDetails(found, dl);
  if (z) return send({ ok: true, source: "zillow", year: z.year, situs: z.situs, total: z.total, assessed: z.assessed, ...(countyMiss ? { countyMiss: name } : {}) });
  // A provider hiccup should not be remembered as "no bill".
  return send({ ok: false, reason: "not_found", county: county || null }, false);
}
