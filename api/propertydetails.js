// api/propertydetails.js
// Vercel Serverless Function — fetches property photos + description from RapidAPI
// Endpoints:
//   /api/propertydetails?zpid=12345678                     — Zillow-sourced rows
//   /api/propertydetails?rcid=rc_...&address=Street,City…  — RentCast rows:
//     resolves the address to a Zillow zpid via /search, fetches details, and
//     PERSISTS photos/description/list_price into pp_property_pool so each
//     property is enriched at most once, ever.

import { listingAgent } from './_agent.js';
import { createClient } from "@supabase/supabase-js";
import { applyCors, isPrivileged } from "./_cors.js";
import { rateLimited } from "./_ratelimit.js";
import { handleAddressSearch } from "./_address.js";
import { MAX_PHOTOS, floorPlansFirst, redfinPhotosFromSpec } from "./_enrich.js";

export const config = { maxDuration: 30 };

// ─── In-memory cache (persists across warm invocations) ───
const cache = new Map();
const CACHE_TTL = 24 * 60 * 60 * 1000;
// Entries cached before the 100-photo cap (no photoCap tag) that hit the old
// 24 limit probably dropped photos (floor plans live at the end) — refetch
// once instead of serving the truncated set for another day.
const cappedAt24 = (d) => !d?.photoCap && Array.isArray(d?.photos) && d.photos.length === 24; // 24 hours — property details don't change often
// Negative-cache window for a FAILED enrichment. Without this, a row whose
// upstream call failed is never persisted, so the pp_property_pool short-circuit
// never engages and every later view re-bills the same doomed request. When the
// provider quota runs out that becomes self-sustaining: failure guarantees more
// failure, which is how the Redfin monthly quota went 85% → 100% in a day
// (2026-07-19/20). 6h is short enough that a transient blip self-heals.
const FAIL_TTL = 6 * 60 * 60 * 1000;

function getSupabaseAdmin() {
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key);
}

// Zillow serves maps.googleapis.com Street View as imgSrc for some homes —
// those 403 when hotlinked from our domain. Treat as no-photo.
// Listing-agent payload the client may see. Rows cached before 2026-10-11 carry
// the agent's phone and license number; strip them on the way out until the
// 24h TTL turns those rows over. Keep in step with api/_agent.js.
function publicAgent(agent) {
  if (!agent || typeof agent !== "object") return agent ?? null;
  const { phone, license, ...rest } = agent; // eslint-disable-line no-unused-vars
  return rest;
}

function isUsablePhoto(u) {
  return !!u && typeof u === "string" && !u.includes("maps.googleapis.com") && !u.includes("streetview");
}

// A sold condo's CURRENT Zillow page is often a for-rent listing (sell → re-rent).
// Without these guards we ingested $5,600/mo rent as "list price" on a $1.05M
// sale, and a lease-terms description, into the game card.
function isRentalText(text) {
  return !!text && /lease type|rent due|notice period|security deposit|monthly rent|per month|application fee|pet deposit/i.test(text);
}
// A believable SALE list price: real number, ≥ $50k, and within a plausible
// band of the known sold price (rents fail the ratio instantly).
function saneListPrice(lp, soldPrice) {
  if (!lp || lp < 50000) return null;
  if (soldPrice && (lp < soldPrice * 0.2 || lp > soldPrice * 5)) return null;
  if (soldPrice && lp === soldPrice) return null; // not a real anchor — would leak the answer
  return lp;
}

// Collect every non-empty string value for `key` in traversal (document)
// order. Redfin's detail payload carries listingRemarks in multiple places:
// the SUBJECT home's ~700-char truncated preview comes FIRST, its full text
// may appear later — but so do OTHER homes' remarks (similar-listings
// sections). So: take the first copy as the subject anchor, and upgrade to a
// longer copy ONLY if it starts with the same text (a longer version of the
// same remarks, never another home's).
// ─── Subject-verified extraction ───
// The payload embeds OTHER homes (similar-listings sections) carrying their
// own listingRemarks/price events, and traversal order is NOT a reliable
// "subject first" signal (3241 Briggs Ave briefly showed an Oakland 4-plex's
// remarks). Candidates are collected with the nearest ancestor propertyId +
// path; we only accept ones provably owned by the subject — else nothing.
const addrNorm = (a) => String(a || "").toLowerCase().replace(/[^a-z0-9]/g, "");
function collectRedfin(obj, out, ctxPid = null, ctxAddr = null, path = "", depth = 0, ctxHomeId = null) {
  if (!obj || typeof obj !== "object" || depth > 12) return out;
  const pid = obj.propertyId != null ? String(obj.propertyId) : ctxPid;
  // Nearest-ancestor street address is the ownership signal that holds
  // across Redfin's id spaces (search-sold propertyId != detail propertyId:
  // rf_1790168's own remarks appeared under pid 2008181).
  const ownAddr = obj.addressInfo?.formattedStreetLine
    || obj.streetLine?.value || (typeof obj.streetLine === "string" ? obj.streetLine : null);
  const addr = ownAddr ? addrNorm(ownAddr) : ctxAddr;
  // Canonical url ".../home/<id>" uses the SAME id space as our rf_ rows —
  // the strongest ownership signal (payload propertyId fields do not).
  const urlId = typeof obj.url === "string" ? (obj.url.match(/\/home\/(\d+)/) || [])[1] : null;
  const homeId = urlId || ctxHomeId;
  // marketingRemark (SINGULAR) is where properties/details keeps the
  // subject's own remarks: mainHouseInfo.marketingRemarks[].marketingRemark
  for (const k of ["listingRemarks", "marketingRemarks", "marketingRemark"]) {
    if (typeof obj[k] === "string" && obj[k].trim().length > 0) {
      out.remarks.push({ text: obj[k], pid, addr, homeId, path });
    }
  }
  const evt = obj.eventDescription || obj.event || obj.eventDescriptionFull || null;
  if (evt && /listed/i.test(String(evt))) {
    const price = Number(obj.price?.value ?? obj.price ?? 0);
    const date = Number(obj.eventDate ?? obj.date ?? 0);
    if (price > 0) out.listed.push({ price, date, pid, addr, homeId, path });
  }
  if (typeof obj.propertyType === "number" && (obj.propertyId != null || ownAddr)) {
    out.types.push({ type: obj.propertyType, pid: obj.propertyId != null ? String(obj.propertyId) : pid, addr, homeId, path });
  }
  for (const [k, v] of Object.entries(obj)) {
    collectRedfin(v, out, pid, addr, path + "/" + k, depth + 1, homeId);
  }
  return out;
}
// Same coding as sold-comps ingest (4 = Multi-family verified live)
const RF_TYPES = { 6: "Single Family", 3: "Condo", 13: "Townhouse", 4: "Multi-Family", 20: "Multi-Family", 7: "Manufactured", 8: "Manufactured" };
const SUBJECT_PATHS = /mainhouseinfo|abovethefold|propertyhistoryinfo|amphouseinfo/i;
function subjectFilter(cands, subjectPid, subjectAddr) {
  const own = cands.filter(c =>
    (c.homeId && subjectPid && c.homeId === subjectPid) ||
    (c.addr && subjectAddr && c.addr === subjectAddr) ||
    (c.pid && subjectPid && c.pid === subjectPid));
  if (own.length) return own;
  return cands.filter(c => SUBJECT_PATHS.test(c.path));
}
export default async function handler(req, res) {
  // Shared scoped CORS (now also covers the Capacitor native origins) + rate limit.
  if (applyCors(req, res)) return;
  if (rateLimited(req, res, { limit: 30 })) return;

  // Address-only call = Live "search any address" (A3). zpid/rcid calls fall
  // through to the normal detail flow below. Lives in _address.js — Hobby's
  // 12-function deployment cap is why it isn't its own route.
  if (req.query.address && !req.query.zpid && !req.query.rcid) {
    return handleAddressSearch(req, res);
  }

  const apiKey = process.env.RAPIDAPI_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "RAPIDAPI_KEY not configured" });
  }

  const apiHost = process.env.RAPIDAPI_HOST || "real-time-real-estate-data.p.rapidapi.com";
  let zpid = req.query.zpid;
  const rcid = req.query.rcid;
  const address = req.query.address;
  // fresh=1 bypasses L1, L2 AND the pp_property_pool short-circuit, forcing a
  // live upstream call — i.e. it spends quota on demand. sold-comps already
  // gates its equivalent flag behind isPrivileged; this route did not, leaving
  // an unauthenticated way to burn the RapidAPI plan at 30 req/min/IP.
  const skipCache = req.query.fresh === "1" && isPrivileged(req);
  if (!zpid && !(rcid && address)) {
    return res.status(400).json({ error: "zpid, or rcid + address, required" });
  }
  // zpid is interpolated into the upstream URL and used as a cache key, so it
  // must be a plain Zillow id (digits only) rather than "1&foo=bar".
  if (zpid && !/^\d{1,12}$/.test(String(zpid))) {
    return res.status(400).json({ error: "zpid must be numeric" });
  }
  // rc_ ids carry a RentCast address slug (commas, hyphens); rf_ ids a Redfin
  // property id. Reject control chars and URL metacharacters, cap the length.
  if (rcid && !/^(rc_|rf_)[A-Za-z0-9 _:.,#'-]{1,160}$/.test(String(rcid))) {
    return res.status(400).json({ error: "invalid rcid" });
  }

  // Cache key: rc_ id for RentCast rows (stable), zillow zpid otherwise.
  const cacheKey = rcid || zpid;

  // ─── Pending For Sale home that only Redfin lists (rf_, no pool row) ───
  // The client passes the search payload's photo range (?rfp=); build the
  // full bigphoto set from it and put floor plans after the hero. No provider
  // call; the URL (incl. rfp) is CDN-cached and L1 holds it per instance.
  if (!zpid && rcid && rcid.startsWith("rf_") && req.query.rfp) {
    const k = `rfp:${rcid}:${req.query.rfp}`;
    const hit = cache.get(k);
    if (hit && Date.now() - hit.timestamp < CACHE_TTL) {
      res.setHeader("Cache-Control", "s-maxage=86400, stale-while-revalidate=3600");
      return res.status(200).json({ ...hit.data, cached: true });
    }
    const built = redfinPhotosFromSpec(req.query.rfp);
    if (built.length > 0) {
      const photos = await floorPlansFirst(built);
      const out = { zpid: rcid, photos, description: "", photoCount: photos.length, photoCap: MAX_PHOTOS, floorPlansSorted: true, source: "redfin-photos" };
      cache.set(k, { data: out, timestamp: Date.now() });
      // Same eviction as the main path; these keys include the caller's spec,
      // so without it the L1 map only grows.
      if (cache.size > 200) {
        const now = Date.now();
        for (const [ck, v] of cache) if (now - v.timestamp > CACHE_TTL) cache.delete(ck);
      }
      res.setHeader("Cache-Control", "s-maxage=86400, stale-while-revalidate=3600");
      return res.status(200).json(out);
    }
  }

  // Check cache (skip if ?fresh=1, or if cached result has no photos — re-fetch to get real data)
  if (!skipCache) {
    // L1: in-memory (this lambda instance only)
    const cached = cache.get(cacheKey);
    // Entries cached before the listing-agent field (2026-10-09) re-fetch once.
    const preAgent = (data) => !rcid && data && data.agent === undefined;
    if (cached && Date.now() - cached.timestamp < CACHE_TTL && cached.data.photos?.length > 0 && !cappedAt24(cached.data) && !preAgent(cached.data)) {
      if (!cached.data.floorPlansSorted) cached.data = { ...cached.data, photos: await floorPlansFirst(cached.data.photos), floorPlansSorted: true };
      res.setHeader("Cache-Control", "s-maxage=86400, stale-while-revalidate=3600");
      return res.status(200).json({ ...cached.data, agent: publicAgent(cached.data.agent), cached: true });
    }
    // Clear stale/empty cached entries
    if (cached && (!cached.data.photos?.length || Date.now() - cached.timestamp > CACHE_TTL)) {
      cache.delete(cacheKey);
    }
    // L2: Supabase (migration 017) — survives cold starts and is shared across
    // instances. Without it every cold start re-billed the same RapidAPI
    // lookup; that was a live quota burner at 85% of the Redfin plan.
    // NOTE: supabase-js returns { error }, it does not throw — inspect it or
    // failures are silent.
    const supa = getSupabaseAdmin();
    if (supa) {
      try {
        const { data: row, error: readErr } = await supa
          .from("pp_details_cache")
          .select("data, updated_at")
          .eq("cache_key", cacheKey)
          .maybeSingle();
        const ageMs = row?.updated_at ? Date.now() - new Date(row.updated_at).getTime() : Infinity;
        if (readErr) {
          console.error(`[PropertyDetails] L2 read error (continuing): ${readErr.message}`);
        } else if (row?.data?.__enrichFailed && ageMs < FAIL_TTL) {
          // Last attempt failed recently — serve the degraded shape and do NOT
          // touch the provider. enrichPending tells the client this is a
          // "not yet", not a "this property has no data".
          console.error(`[PropertyDetails] negative-cache hit ${cacheKey} (${Math.round(ageMs / 60000)}m old) — skipping upstream`);
          res.setHeader("Cache-Control", "no-store");
          return res.status(200).json({
            zpid: String(cacheKey), photos: [], description: "", listPrice: null,
            photoCount: 0, enrichPending: true, source: "negative-cache",
          });
        } else if (row?.data?.photos?.length > 0 && ageMs < CACHE_TTL && !cappedAt24(row.data) && !preAgent(row.data)) {
          // Cached before floor-plan sorting: reorder on the way out (no
          // provider call) and write the sorted copy back.
          let data = row.data;
          if (!data.floorPlansSorted) {
            data = { ...data, photos: await floorPlansFirst(data.photos), floorPlansSorted: true };
            // Awaited: a fire-and-forget write can be frozen with the lambda, and
            // then every L2 hit re-sorts (up to 100 thumbnail fetches) until one lands.
            const { error: wbErr } = await supa.from("pp_details_cache").update({ data }).eq("cache_key", cacheKey);
            if (wbErr) console.error(`[PropertyDetails] floor-plan writeback failed: ${wbErr.message}`);
          }
          cache.set(cacheKey, { data, timestamp: Date.now() }); // re-warm L1
          res.setHeader("Cache-Control", "s-maxage=86400, stale-while-revalidate=3600");
          return res.status(200).json({ ...data, agent: publicAgent(data.agent), cached: true, cacheLayer: "supabase" });
        }
      } catch (e) {
        console.error(`[PropertyDetails] L2 read failed (continuing): ${e.message}`);
      }
    }
  } else {
    cache.delete(cacheKey);
  }

  // ─── RentCast row: check the pool for prior enrichment, else resolve address → zpid ───
  let rcSoldPrice = null; // known sale price for sanity-checking enriched list prices
  if (!zpid && rcid) {
    const supabase = getSupabaseAdmin();
    if (supabase) {
      const { data: rows } = await supabase
        .from("pp_property_pool")
        .select("photo, photos, description, list_price, sold_price, detail_url, address, zip, listing_id")
        .eq("zpid", rcid)
        .limit(1);
      const row = rows && rows[0];
      if (row) rcSoldPrice = row.sold_price || null;

      // ─── Redfin row (rf_): description via Redfin's own detail endpoint ───
      // Photos already came from search-sold; only the MLS listing remarks
      // are missing. One detail-by-url call, persisted, so each comp is
      // enriched at most once ever.
      if (rcid.startsWith("rf_")) {
        // description.length === 700 is the Redfin preview-cut signature —
        // rows persisted before the longest-copy fix are stuck mid-word;
        // let them fall through and re-enrich once.
        if (!skipCache && row?.description && row.description.length !== 700 && row.list_price !== row.sold_price) {
          const out = {
            zpid: rcid,
            photos: (row.photos || []).filter(isUsablePhoto),
            description: row.description,
            listPrice: saneListPrice(row.list_price, row.sold_price),
            photoCount: (row.photos || []).length,
            cached: true,
            source: "pool",
          };
          res.setHeader("Cache-Control", "s-maxage=86400, stale-while-revalidate=3600");
          return res.status(200).json(out);
        }
        let description = row?.description || "";
        let listedPrice; // undefined = no attempt made
        let fixedType = null;
        let upstreamOk = false;
        // properties/details is the SUBJECT-specific endpoint (verified: it
        // carries the home's own listingRemarks). It takes the canonical
        // url — NOT propertyId+listingId (that's main-info's signature; the
        // error body says "url is required"). detail-by-url (similar-homes
        // payload, only OTHER homes' remarks) remains abandoned.
        if (row?.detail_url) {
          const REDFIN_HOST = "redfin-com-data.p.rapidapi.com";
          try {
            // The endpoint expects the redfin PATH (example: "/WA/Camas/...
            // /home/18426094"), not a full https URL.
            const rfPath = String(row.detail_url).replace(/^https?:\/\/(www\.)?redfin\.com/, "");
            const dResp = await fetch(
              `https://${REDFIN_HOST}/properties/details?url=${encodeURIComponent(rfPath)}`,
              { headers: { "X-RapidAPI-Key": apiKey, "X-RapidAPI-Host": REDFIN_HOST } }
            );
            console.error(`[PropertyDetails] redfin detail ${rcid}: status=${dResp.status} quota-left=${dResp.headers.get("x-ratelimit-requests-remaining") || "?"}`);
            const dj = await dResp.json().catch(() => null);
            // Upstream failures ({status:false, "Service Temporarily
            // Unavailable"}) must NOT persist the attempted-sentinel — the
            // row keeps retrying on later views until a real payload lands.
            upstreamOk = !!(dj && dj.status !== false && dj.data);
            if (dj && JSON.stringify(dj).indexOf("listingRemarks") === -1) {
              console.error(`[PropertyDetails] details raw head ${rcid}: ${JSON.stringify(dj).slice(0, 400)}`);
            }
            const subjectPid = rcid.slice(3); // rf_<propertyId>
            const subjectAddr = addrNorm(row?.address);
            const collected = collectRedfin(dj, { remarks: [], listed: [], types: [] });
            let subjRemarks = subjectFilter(collected.remarks, subjectPid, subjectAddr);
            // properties/details is subject-scoped: if no candidate carries an
            // ownership signal, the payload's remarks ARE the subject's.
            if (subjRemarks.length === 0 && collected.remarks.length > 0) {
              const unowned = collected.remarks.filter(c => !c.homeId && !c.addr && !c.pid);
              if (unowned.length === collected.remarks.length) subjRemarks = collected.remarks;
            }
            // Longest subject-owned copy (short copies are truncated previews)
            description = subjRemarks.length
              ? subjRemarks.reduce((a, b) => (b.text.length > a.text.length ? b : a)).text
              : ""; // never keep an unverifiable description
            if (isRentalText(description)) description = "";
            // Most recent subject-owned "Listed" event = this sale cycle's list price
            const subjListed = subjectFilter(collected.listed, subjectPid, subjectAddr)
              .sort((a, b) => b.date - a.date);
            listedPrice = saneListPrice(subjListed[0]?.price || null, row?.sold_price);
            // Subject-verified property type — heals rows ingested under the
            // old (wrong) code mapping.
            const subjType = collected.types.find(t => (t.homeId && t.homeId === subjectPid) || (t.addr && t.addr === subjectAddr) || t.pid === subjectPid);
            if (subjType && RF_TYPES[subjType.type]) fixedType = RF_TYPES[subjType.type];
            console.error(`[PropertyDetails] redfin ${rcid}: remarks=${collected.remarks.length}/${subjRemarks.length} listed=${collected.listed.length}/${subjListed.length} price=${listedPrice || "none"} descLen=${description.length}`);
            if (subjRemarks.length === 0 && dj) {
              // TEMP diagnostic 2: enumerate remark/description-like keys anywhere
              const found = [];
              (function scan(o, path, depth) {
                if (!o || typeof o !== "object" || depth > 12 || found.length >= 10) return;
                for (const [k, v] of Object.entries(o)) {
                  if (/remark|story|description|abouthome|aboutthishome/i.test(k) && typeof v === "string" && v.trim().length > 60) {
                    found.push(`${k}@${(path + "/" + k).replace(/\/\d+/g, "/N").slice(-90)} len=${v.length} :: ${v.slice(0, 50)}`);
                  }
                  scan(v, path + "/" + k, depth + 1);
                }
              })(dj, "", 0);
              for (const f of found) console.error(`[PropertyDetails] desc-key ${f}`);
            }
            if (subjRemarks.length === 0 && collected.remarks.length > 0) {
              // TEMP diagnostic: surface where remarks actually live
              const seen = new Set();
              for (const c of collected.remarks) {
                const key = c.path.replace(/\/\d+/g, "/N");
                if (seen.has(key)) continue;
                seen.add(key);
                console.error(`[PropertyDetails] remark-path pid=${c.pid || "-"} homeId=${c.homeId || "-"} addr=${c.addr || "-"} len=${c.text.length} path=${key.slice(-120)} :: ${c.text.slice(0, 40)}`);
                if (seen.size >= 8) break;
              }
            }
          } catch (e) {
            console.error(`[PropertyDetails] redfin detail failed for ${rcid}: ${e.message}`);
          }
          if (upstreamOk) {
            try {
              // list_price: real listed price, or NULL as the "attempted, none
              // found" sentinel (ingest placeholder was list=sold).
              const patch = { description: description || " ", list_price: listedPrice || null };
              if (fixedType) patch.property_type = fixedType;
              await supabase.from("pp_property_pool").update(patch).eq("zpid", rcid);
            } catch (e) {
              console.error(`[PropertyDetails] persist failed for ${rcid}: ${e.message}`);
            }
          }
        }
        const out = {
          zpid: rcid,
          photos: (row?.photos || []).filter(isUsablePhoto),
          description,
          listPrice: listedPrice || null,
          photoCount: (row?.photos || []).length,
          source: "redfin-detail",
        };
        if (out.photos.length > 0) cache.set(cacheKey, { timestamp: Date.now(), data: out });

        // L2 write for Redfin rows. This branch returns here, well before the
        // pp_details_cache upsert further down, so rf_ rows — the MAJORITY of
        // the sold pool (154 of 250 Alameda) — were never covered by the L2
        // cache at all, and every cold start re-paid for them.
        //
        // On failure we persist a marker instead, which is what actually stops
        // the retry loop: pp_property_pool is only patched when upstreamOk, so
        // without this a failed row re-bills on every single view.
        try {
          const supaD = getSupabaseAdmin();
          if (supaD) {
            const payload = upstreamOk && (out.photos.length > 0 || description)
              ? out
              : { __enrichFailed: true, reason: upstreamOk ? "empty-payload" : "upstream-error" };
            const { error: wErr } = await supaD
              .from("pp_details_cache")
              .upsert({ cache_key: cacheKey, data: payload, updated_at: new Date().toISOString() },
                      { onConflict: "cache_key" });
            if (wErr) console.error(`[PropertyDetails] L2 write error (non-fatal): ${wErr.message}`);
            else console.error(`[PropertyDetails] L2 ${payload.__enrichFailed ? "NEGATIVE" : "cached"} ${cacheKey}${payload.__enrichFailed ? ` (${payload.reason})` : ` (${out.photos.length} photos)`}`);
          }
        } catch (e) {
          console.error(`[PropertyDetails] L2 write failed (non-fatal): ${e.message}`);
        }

        res.setHeader("Cache-Control", description ? "s-maxage=86400, stale-while-revalidate=3600" : "no-store");
        return res.status(200).json(out);
      }

      if (row && ((Array.isArray(row.photos) && row.photos.length > 0) || row.description)) {
        // Already enriched on a previous view — zero RapidAPI calls.
        const out = {
          zpid: rcid,
          photos: (row.photos || []).filter(isUsablePhoto),
          description: isRentalText(row.description) ? "" : (row.description || ""),
          listPrice: saneListPrice(row.list_price, row.sold_price),
          photoCount: (row.photos || []).length,
          cached: true,
          source: "pool",
        };
        res.setHeader("Cache-Control", "s-maxage=86400, stale-while-revalidate=3600");
        return res.status(200).json(out);
      }
    }
    // Resolve the address to a Zillow zpid. A full street address returns the
    // exact home (usually exactly 1 result).
    try {
      const sResp = await fetch(`https://${apiHost}/search?location=${encodeURIComponent(address)}`, {
        headers: { "X-RapidAPI-Key": apiKey, "X-RapidAPI-Host": apiHost },
      });
      const sRaw = await sResp.json().catch(() => null);
      const list = (sRaw && (Array.isArray(sRaw.data) ? sRaw.data : sRaw.data?.results)) || [];
      const streetNum = String(address).trim().split(/\s+/)[0];
      let match = null;
      if (list.length === 1) match = list[0];
      else if (list.length > 1) {
        match = list.find(r => String(r?.streetAddress || r?.address || "").trim().startsWith(streetNum)) || null;
      }
      if (!match || !match.zpid) {
        // No Zillow record for this address — nothing to enrich with.
        res.setHeader("Cache-Control", "no-store");
        return res.status(200).json({ zpid: rcid, photos: [], description: "", resolved: false });
      }
      zpid = String(match.zpid);
    } catch (e) {
      console.error(`[PropertyDetails] address resolve failed for ${rcid}:`, e.message);
      res.setHeader("Cache-Control", "no-store");
      return res.status(200).json({ zpid: rcid, photos: [], description: "", resolved: false });
    }
  }

  try {
    const url = `https://${apiHost}/property-details?zpid=${zpid}`;

    const response = await fetch(url, {
      method: "GET",
      headers: {
        "X-RapidAPI-Key": apiKey,
        "X-RapidAPI-Host": apiHost,
      },
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      console.error(`[PropertyDetails] API error ${response.status} for zpid=${zpid}: ${errText.slice(0, 200)}`);
      return res.status(response.status).json({ error: `API returned ${response.status}` });
    }

    const raw = await response.json();
    const d = raw.data || raw;

    // Debug mode: return ALL raw keys + sold-related fields
    if (req.query.debug === "1" && isPrivileged(req)) { // owner-only (L-2)
      const allKeys = Object.keys(d);
      const soldFields = {};
      for (const k of ["priceHistory","taxHistory","nearbyHomes","comps","recentlySold","nearbyProperties","dateSold","homeStatus","price","listPrice","zestimate","contingentListingType","homeStatusForHDP"]) {
        if (d[k] !== undefined) {
          const v = d[k];
          soldFields[k] = Array.isArray(v) ? { type: "array", length: v.length, first: v[0] } : typeof v === "object" && v ? { type: "object", keys: Object.keys(v) } : v;
        }
      }
      return res.status(200).json({ zpid, allKeys, keyCount: allKeys.length, soldFields, homeStatus: d.homeStatus, dateSold: d.dateSold });
    }

    // Diagnostic logging — what does the API actually return?
    const topKeys = Object.keys(d).slice(0, 20).join(", ");
    const photoField = d.photos ? `array(${d.photos.length})` : d.carouselPhotos ? `carousel(${d.carouselPhotos.length})` : d.responsivePhotos ? `responsive(${d.responsivePhotos.length})` : "none";
    const descField = d.description ? `${d.description.slice(0, 50)}...` : d.homeDescription ? `home:${d.homeDescription.slice(0, 50)}...` : "none";
    console.error(`[PropertyDetails] zpid=${zpid} keys=[${topKeys}] photos=${photoField} desc=${descField}`);
    if (d.photos && d.photos[0]) {
      console.error(`[PropertyDetails] First photo keys: ${Object.keys(d.photos[0]).join(", ")}`);
      if (d.photos[0].mixedSources) {
        console.error(`[PropertyDetails] mixedSources keys: ${Object.keys(d.photos[0].mixedSources).join(", ")}`);
      }
    }
    // Also log raw top-level keys if raw.data exists (to see full shape)
    if (raw.data) {
      console.error(`[PropertyDetails] raw top keys: ${Object.keys(raw).slice(0, 10).join(", ")}`);
    }

    // Extract photos (all of them, up to MAX_PHOTOS — floor plans live at the end)
    const photos = extractPhotos(d);

    // Extract description
    const description = d.description || d.homeDescription || "";

    // Extract year built
    const yearBuilt = d.yearBuilt || null;

    // Extract additional details useful for Live mode
    const lotSize = d.lotAreaValue ? (d.lotAreaUnit === "acres" ? Math.round(d.lotAreaValue * 43560) : Math.round(d.lotAreaValue)) : null;
    const homeType = d.homeType || null;
    const taxAssessedValue = d.taxAssessedValue || null;
    // Monthly HOA dues as the listing states them (PricePoint's Add to
    // Blueprint carries them over). Null when the listing does not say:
    // never a guess.
    const hoaRaw = d.monthlyHoaFee ?? d.resoFacts?.hoaFeeTotal ?? null;
    const hoaNum = typeof hoaRaw === "number" ? hoaRaw : parseFloat(String(hoaRaw ?? "").replace(/[^0-9.]/g, ""));
    const hoaMonthly = Number.isFinite(hoaNum) && hoaNum > 0 && hoaNum < 20000 ? Math.round(hoaNum) : null;
    const datePosted = d.datePosted || d.dateSold || null;

    // Extract list price (critical for sold listings where search API doesn't include it).
    // SALE listings only: "Listed for rent" events and rental d.price (when the
    // home's current Zillow page is a rental) must never become a list price.
    const isCurrentlyRental = d.homeStatus === "FOR_RENT" || isRentalText(d.description);
    const listPrice = isCurrentlyRental ? null : (d.price || d.listPrice || null);
    const priceHistory = d.priceHistory || [];
    let originalListPrice = null;
    for (const evt of priceHistory) {
      const ev = String(evt?.event || "");
      if (/rent/i.test(ev)) continue;                       // skip rental events
      if (ev === "Listed for sale" || /list/i.test(ev)) {
        originalListPrice = evt.price || null;
        break;
      }
    }
    // Sanity: must look like a sale price relative to the known sold price.
    originalListPrice = saneListPrice(originalListPrice, rcSoldPrice);

    // Most recent prior SALE date (priceHistory is newest-first). Powers the
    // Live card's "LAST SOLD ___ '__" pill — when this home last changed hands
    // is real guessing context. DATE ONLY: the prior sale PRICE is never
    // returned here, and for an already-sold Free Play row this date is the
    // same one that card already shows, so nothing new is revealed.
    let lastSoldDate = null;
    for (const evt of priceHistory) {
      const ev = String(evt?.event || "");
      if (/rent/i.test(ev)) continue;
      if (/sold/i.test(ev) && evt.date) { lastSoldDate = evt.date; break; }
    }
    if (!lastSoldDate && d.dateSold) {
      const ds = new Date(d.dateSold);
      if (!isNaN(ds.getTime())) lastSoldDate = ds.toISOString().split("T")[0];
    }

    // ── How long it took to go under contract ────────────────────────────────
    // The sold pool carries daysOnMarket: 0 for EVERY row (verified Alameda
    // 2026-07-19: 0 of 250 non-zero), so the "N DOM vs median" value row could
    // never render on a Sold card. priceHistory is the only place this exists.
    //
    // Prefer listed → PENDING (that's when the market actually said yes).
    // Fall back to listed → SOLD, which is the same signal plus the escrow
    // period, so the two are reported separately and labeled differently.
    // priceHistory is newest-first; walk it oldest-first for the LAST listing
    // event that precedes the sale.
    const dayGap = (aIso, bIso) => {
      const a = new Date(aIso), b = new Date(bIso);
      if (isNaN(a.getTime()) || isNaN(b.getTime())) return null;
      const days = Math.round((b - a) / 86400000);
      // Sanity: negative means the events are out of order; >3y is a stale
      // relist pairing, not this sale.
      return days >= 0 && days <= 1095 ? days : null;
    };
    const saleEvents = priceHistory.filter(e => e?.date && !/rent/i.test(String(e?.event || "")));
    const findDate = (re) => {
      const hit = saleEvents.find(e => re.test(String(e.event || "")));
      return hit ? hit.date : null;
    };
    const soldAt    = findDate(/sold/i);
    const pendingAt = findDate(/pending|contingent/i);
    // The listing event must PRECEDE the sale — take the newest one that does.
    const anchor = pendingAt || soldAt;
    const listedAt = anchor
      ? (saleEvents.filter(e => /listed for sale|^listed/i.test(String(e.event || "")) && new Date(e.date) <= new Date(anchor)).map(e => e.date)[0] || null)
      : null;
    const daysToPending = listedAt && pendingAt ? dayGap(listedAt, pendingAt) : null;
    const daysToSold    = listedAt && soldAt    ? dayGap(listedAt, soldAt)    : null;
    // One-line coverage probe: which events this provider actually returns.
    // Tells us whether "pending" is real data or whether we always fall back.
    console.error(`[PropertyDetails] timeline ${zpid || rcid}: events=[${saleEvents.map(e => e.event).slice(0, 6).join("|")}] listed=${listedAt} pending=${pendingAt} sold=${soldAt} -> toPending=${daysToPending} toSold=${daysToSold}`);

    // Floor-plan sort (thumbnail fetches) and the agent lookup (DRE + geocode)
    // are independent; run them together instead of one after the other.
    const [usablePhotos, agent] = await Promise.all([
      floorPlansFirst(photos.filter(isUsablePhoto)),
      rcid ? Promise.resolve(null) : listingAgent(d, {
        lat: d.latitude, lng: d.longitude,
        city: d.address?.city || d.city, state: d.address?.state || d.state,
      }).catch(e => { console.error(`[PropertyDetails] agent lookup failed: ${e.message}`); return null; }),
    ]);
    // Rental-listing text (lease terms, rent due dates) misleads the sold-price
    // game — drop it. The photos still show the property itself, so keep them.
    const cleanDescription = isRentalText(description) ? "" : description;

    const result = {
      zpid: String(d.zpid || zpid),
      photos: usablePhotos,
      description: cleanDescription,
      listPrice: originalListPrice || (rcid ? saneListPrice(listPrice, rcSoldPrice) : listPrice),
      zestimate: d.zestimate || null,
      // Exact pin + live status for homes opened from a link (whose payload
      // carries only rounded coords and no status). FOR_SALE / PENDING / SOLD …
      latitude: Number.isFinite(+d.latitude) && +d.latitude ? +d.latitude : null,
      longitude: Number.isFinite(+d.longitude) && +d.longitude ? +d.longitude : null,
      homeStatus: d.homeStatus || null,
      // Listing agent + local/out-of-town (RealTalk). See api/_agent.js.
      agent,
      yearBuilt,
      lotSize,
      homeType,
      taxAssessedValue,
      hoaMonthly,
      datePosted,
      lastSoldDate,
      // Listed → under contract. daysToPending is the real signal; daysToSold
      // is the fallback (same span plus escrow) and is labeled as such client-side.
      daysToPending,
      daysToSold,
      photoCount: usablePhotos.length,
      photoCap: MAX_PHOTOS,
      floorPlansSorted: true,
      cached: false,
    };

    // RentCast row: persist the enrichment into the pool so this property is
    // never enriched again (and future sold-comps reads include it inline).
    // Only sane sale prices and non-rental descriptions are ever persisted.
    if (rcid && (usablePhotos.length > 0 || cleanDescription)) {
      try {
        const supabase = getSupabaseAdmin();
        if (supabase) {
          const upd = {
            photos: usablePhotos.slice(0, MAX_PHOTOS),
            photo: usablePhotos[0] || null,
            description: cleanDescription || null,
          };
          if (originalListPrice) upd.list_price = originalListPrice;
          await supabase.from("pp_property_pool").update(upd).eq("zpid", rcid);
        }
      } catch (e) {
        console.error(`[PropertyDetails] pool persist failed for ${rcid}:`, e.message);
      }
    }

    // Only cache results that have actual content (photos or description)
    // Empty results should be re-fetched next time
    if (usablePhotos.length > 0 || cleanDescription) {
      cache.set(cacheKey, { data: result, timestamp: Date.now() });
      // L2 write (migration 017). Non-fatal: a missing table or a failed write
      // just means the next cold start pays for this lookup again, which is
      // exactly the old behavior.
      const supaW = getSupabaseAdmin();
      if (supaW) {
        try {
          const { error: upsertErr } = await supaW
            .from("pp_details_cache")
            .upsert(
              { cache_key: cacheKey, data: result, updated_at: new Date().toISOString() },
              { onConflict: "cache_key" }
            );
          if (upsertErr) console.error(`[PropertyDetails] L2 write error (non-fatal): ${upsertErr.message}`);
          else console.error(`[PropertyDetails] L2 cached ${cacheKey} (${usablePhotos.length} photos, desc ${cleanDescription ? "yes" : "no"})`);
        } catch (e) {
          console.error(`[PropertyDetails] L2 write failed (non-fatal): ${e.message}`);
        }
      }
    }
    // Evict old entries if cache grows too large
    if (cache.size > 200) {
      const now = Date.now();
      for (const [k, v] of cache) {
        if (now - v.timestamp > CACHE_TTL) cache.delete(k);
      }
    }

    // Only CDN-cache responses with real content; empty results get no-store so they're re-fetched
    if (usablePhotos.length > 0 || cleanDescription) {
      res.setHeader("Cache-Control", "s-maxage=86400, stale-while-revalidate=3600");
    } else {
      res.setHeader("Cache-Control", "no-store");
    }
    return res.status(200).json(result);
  } catch (err) {
    console.error("[PropertyDetails] Error:", err);
    return res.status(500).json({ error: err.message || "Failed to fetch property details" });
  }
}

function extractPhotos(d) {
  const urls = [];
  // Primary: photos array with mixedSources
  if (d.photos && Array.isArray(d.photos)) {
    for (let i = 0; i < d.photos.length && urls.length < MAX_PHOTOS; i++) {
      const jpegs = d.photos[i]?.mixedSources?.jpeg || [];
      // Pick the largest resolution available
      if (jpegs.length > 0) {
        urls.push(jpegs[jpegs.length - 1].url);
      }
    }
    if (urls.length > 0) return urls;
  }
  // Fallback: carouselPhotos
  if (d.carouselPhotos && Array.isArray(d.carouselPhotos)) {
    for (let j = 0; j < d.carouselPhotos.length && urls.length < MAX_PHOTOS; j++) {
      if (d.carouselPhotos[j].url) urls.push(d.carouselPhotos[j].url);
    }
    if (urls.length > 0) return urls;
  }
  // Fallback: responsivePhotos
  if (d.responsivePhotos && Array.isArray(d.responsivePhotos)) {
    for (let k = 0; k < d.responsivePhotos.length && urls.length < MAX_PHOTOS; k++) {
      const srcs = d.responsivePhotos[k]?.mixedSources?.jpeg || [];
      if (srcs.length > 0) urls.push(srcs[srcs.length - 1].url);
    }
    if (urls.length > 0) return urls;
  }
  // Last resort: single image
  if (d.imgSrc) return [d.imgSrc];
  return [];
}
