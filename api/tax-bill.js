// api/tax-bill.js — the current owner's property tax bill, by street address
// (Chris 2026-12-04). No model and no agent: two plain lookups.
//
//   GET /api/tax-bill?address=<street>&city=&county=&state=CA[&asmt=<digits>]
//
// 1. county: 27 California counties share one public tax-bill system
//    (Megabyte, *.mptsweb.com). Search by street address → the bill page →
//    every line with its rate. Free, no key. Hosts and county slugs come only
//    from our own table (src/data/caTaxBillLookup.js), never from the caller.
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
import { megabyteCounty, situsTerms, matchSitus, parseMegabyteBill, parseStreet, zillowTaxYear, cleanCounty } from "../src/lib/taxBill.js";

export const config = { maxDuration: 30 };

const cache = new Map();
const CACHE_TTL = 24 * 60 * 60 * 1000;
const MISS_TTL = 60 * 60 * 1000;
const UA = "Mozilla/5.0 (compatible; MortgageBlueprint tax-bill lookup; +https://blueprint.realstack.app)";

const clean = (v, max) => String(v || "").replace(/[\u0000-\u001f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

async function getText(url, ms = 9000) {
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "text/html,application/json" }, signal: AbortSignal.timeout(ms) });
    return r.ok ? await r.text() : null;
  } catch { return null; }
}

// The search answers with JSON inside a JSON string; "NOT ALLOWED" = no match.
async function megabyteSearch(mb, term) {
  const raw = await getText(`https://${mb.host}/MBC/api/search/${mb.slug}/0000-CURR/situs/${encodeURIComponent(term)}`);
  if (!raw) return null;
  try {
    let v = JSON.parse(raw);
    if (typeof v === "string") { if (v === "NOT ALLOWED") return []; v = JSON.parse(v); }
    const rows = v?.Table?.Row;
    if (!rows || rows.ReturnComments) return [];
    return Array.isArray(rows) ? rows : [rows];
  } catch { return null; }
}

async function megabyteBill(mb, c) {
  const url = `https://${mb.host}/MBC/${mb.slug}/tax/main/${c.asmt}/${c.year}/${c.rollYear}`;
  const html = await getText(url);
  const bill = html ? parseMegabyteBill(html) : null;
  return bill ? { ...bill, billUrl: url, apn: c.asmt } : null;
}

async function countyLookup(mb, address, city, asmt) {
  let cands = [];
  let reached = false;
  for (const term of situsTerms(address)) {
    const rows = await megabyteSearch(mb, term);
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
  const bills = (await Promise.all(cands.slice(0, 4).map((c) => megabyteBill(mb, c)))).filter(Boolean);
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

async function zillowLookup(address, city, state) {
  const apiKey = process.env.RAPIDAPI_KEY;
  if (!apiKey) return null;
  const host = process.env.RAPIDAPI_HOST || "real-time-real-estate-data.p.rapidapi.com";
  const headers = { "X-RapidAPI-Key": apiKey, "X-RapidAPI-Host": host };
  const full = [address, city, state].filter(Boolean).join(", ");
  try {
    const sResp = await rapidFetch(`https://${host}/search?location=${encodeURIComponent(full)}`, { headers }, { timeoutMs: 9000 });
    const sRaw = await sResp.json().catch(() => null);
    const list = (sRaw && (Array.isArray(sRaw.data) ? sRaw.data : sRaw.data?.results)) || [];
    const num = parseStreet(address)?.number || "";
    const match = list.length === 1 ? list[0] : list.find((r) => String(r?.streetAddress || r?.address || "").trim().toUpperCase().startsWith(`${num} `));
    // A search for one home that answers with a different house number is a miss.
    if (!match?.zpid || !/^\d{1,12}$/.test(String(match.zpid))) return null;
    const got = String(match.streetAddress || match.address || "").trim().toUpperCase();
    if (num && got && !got.startsWith(`${num} `)) return null;
    const dResp = await rapidFetch(`https://${host}/property-details?zpid=${match.zpid}`, { headers }, { timeoutMs: 12000 });
    if (!dResp.ok) return null;
    const raw = await dResp.json().catch(() => null);
    const d = raw?.data || raw || {};
    const y = zillowTaxYear(d.taxHistory);
    return y ? { ...y, situs: clean(match.streetAddress || match.address || address, 120) } : null;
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
  const asmt = /^\d{6,14}$/.test(String(req.query.asmt || "")) ? String(req.query.asmt) : "";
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

  const mb = inCa ? megabyteCounty(county) : null;
  if (mb) {
    const r = await countyLookup(mb, address, city, asmt);
    if (r.pick) return send({ ok: false, reason: "pick", county: mb.county, candidates: r.pick });
    if (r.bill) {
      const b = r.bill;
      return send({
        ok: true, source: "county", county: mb.county, office: mb.office,
        year: b.year, situs: [b.situs, b.cityLine].filter(Boolean).join(", "), apn: b.apn,
        total: b.total, ratePct: b.ratePct, fixed: b.fixed, taxable: b.taxable,
        lines: b.lines.map((l) => ({ desc: l.desc, rate: l.rate, total: l.total })),
        billUrl: b.billUrl,
      });
    }
  }

  const z = await zillowLookup(address, city, state);
  if (z) return send({ ok: true, source: "zillow", year: z.year, situs: z.situs, total: z.total, assessed: z.assessed });
  // A provider hiccup should not be remembered as "no bill".
  return send({ ok: false, reason: "not_found", county: county || null }, false);
}
