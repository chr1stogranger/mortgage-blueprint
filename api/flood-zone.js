// api/flood-zone.js — POST /api/flood-zone { address }: FEMA's flood zone at a
// street address (what each zone means is src/lib/floodZone.js).
//
// 1. U.S. Census geocoder turns the address into a point.
// 2. FEMA's National Flood Hazard Layer answers twice: the zone at the point,
//    and every zone within NEAR_M of it, because the point sits on the street
//    and a house on the water can be in a different zone from its road.
//
// Apart from fire-zone.js on purpose: FEMA's server is slow or down at times,
// and the fire zone should not wait for it. POST so the address stays out of
// URLs and logs; nothing is stored. Answers { kind, zone, near, matched }, or
// { kind: null, error: "not_found" } when the address can't be placed.

import { applyCors } from "./_cors.js";
import { rateLimited } from "./_ratelimit.js";
import { geocode, getJson } from "./_geocode.js";
import { classifyFlood, NEAR_M } from "../src/lib/floodZone.js";

// Geocode (8 s) plus FEMA's retry window (18 s) can run past the platform
// default, which would cut the lookup off mid-retry with a 504.
export const config = { maxDuration: 30 };

const NFHL = "https://hazards.fema.gov/arcgis/rest/services/public/NFHL/MapServer/28/query";

const cache = new Map(); // address -> { at, body }
const TTL = 24 * 60 * 60 * 1000;
const CACHE_MAX = 300;
// Per warm instance, capped the way fire-zone is: past the cap the stale entries go, then the oldest.
function remember(key, body) {
  cache.set(key, { at: Date.now(), body });
  if (cache.size > CACHE_MAX) {
    const now = Date.now();
    for (const [k, v] of cache) if (now - v.at > TTL) cache.delete(k);
    while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
  }
}

async function zones(lng, lat, meters) {
  const q = new URLSearchParams({
    geometry: `${lng},${lat}`, geometryType: "esriGeometryPoint", inSR: "4326",
    spatialRel: "esriSpatialRelIntersects", outFields: "FLD_ZONE,ZONE_SUBTY,SFHA_TF", returnGeometry: "false", f: "json",
  });
  // Only when there is a distance: distance=0 makes FEMA's server ignore the point.
  if (meters > 0) { q.set("distance", String(meters)); q.set("units", "esriSRUnit_Meter"); }
  // FEMA drops connections at random, in short bursts (seen 2026-12-11): a
  // failure is usually instant and a moment later it answers.
  const until = Date.now() + 18000;
  for (let i = 0; i < 6 && Date.now() < until; i++) {
    if (i) await new Promise((r) => setTimeout(r, 300 * i));
    const j = await getJson(`${NFHL}?${q}`, 9000).catch(() => null);
    if (Array.isArray(j?.features)) return j.features.map((f) => f.attributes || {});
  }
  throw new Error("fema");
}

export default async function handler(req, res) {
  if (applyCors(req, res, { methods: "POST, OPTIONS" })) return;
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") { res.status(405).json({ error: "method" }); return; }
  if (rateLimited(req, res, { limit: 30 })) return;

  let b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch { b = null; } }
  const address = typeof b?.address === "string" ? b.address.trim().replace(/\s+/g, " ").slice(0, 200) : "";
  if (address.length < 8) { res.status(400).json({ error: "address" }); return; }

  const key = address.toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) { res.status(200).json(hit.body); return; }

  try {
    const m = await geocode(address);
    if (!m) {
      const body = { kind: null, error: "not_found" };
      remember(key, body);
      res.status(200).json(body);
      return;
    }
    // Both or neither: "minimal" without the second look could be wrong.
    const [at, around] = await Promise.all([zones(m.lng, m.lat, 0), zones(m.lng, m.lat, NEAR_M)]);
    const body = { ...classifyFlood(at, around), matched: m.matched };
    remember(key, body);
    res.status(200).json(body);
  } catch {
    res.status(502).json({ error: "lookup_failed" });
  }
}
