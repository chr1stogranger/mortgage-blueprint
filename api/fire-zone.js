// api/fire-zone.js — POST /api/fire-zone { address }: the CAL FIRE Fire Hazard
// Severity Zone at a California street address (src/lib/homeInsurance.js).
//
// 1. U.S. Census geocoder turns the address into a point (free, no key).
// 2. CAL FIRE's own ArcGIS layers answer which zone holds the point: the 2025
//    zones on land cities and counties manage (LRA) and the zones on state land
//    (SRA). Federal land and anything outside both reads as "not in a zone".
//
// POST so the address stays out of URLs and logs; nothing is stored. The
// visitor's IP never reaches the state's servers. Answers
// { zone: 0-3, label, area, matched }, or { zone: null, error } when the
// address can't be placed (a normal answer while someone is still typing).

import { applyCors } from "./_cors.js";
import { rateLimited } from "./_ratelimit.js";

const GEOCODER = "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress";
const CALFIRE = "https://services1.arcgis.com/jUJYIo9tSA7EHvfZ/ArcGIS/rest/services";
const LRA = `${CALFIRE}/FHSALRA25_v1_All/FeatureServer/0/query`;
const SRA = `${CALFIRE}/FHSZSRA25_3/FeatureServer/0/query`;
const LABELS = { 0: "Not in a zone", 1: "Moderate", 2: "High", 3: "Very High" };

const cache = new Map(); // address -> { at, body }
const TTL = 24 * 60 * 60 * 1000;
const CACHE_MAX = 300;
// Per warm instance, capped the way tax-bill is: past the cap the stale entries go, then the oldest.
function remember(key, body) {
  cache.set(key, { at: Date.now(), status: 200, body });
  if (cache.size > CACHE_MAX) {
    const now = Date.now();
    for (const [k, v] of cache) if (now - v.at > TTL) cache.delete(k);
    while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
  }
}

async function getJson(url, ms = 8000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { "User-Agent": "RealStack Blueprint" } });
    return r.ok ? await r.json() : null;
  } finally { clearTimeout(t); }
}

async function zoneAt(layer, lng, lat) {
  const q = new URLSearchParams({
    geometry: `${lng},${lat}`, geometryType: "esriGeometryPoint", inSR: "4326",
    spatialRel: "esriSpatialRelIntersects", outFields: "*", returnGeometry: "false", f: "json",
  });
  const j = await getJson(`${layer}?${q}`);
  if (!j || j.error) throw new Error("calfire");
  // Field names differ between the two layers (the SRA one is prefixed).
  for (const f of j.features || []) {
    const a = f.attributes || {};
    const k = Object.keys(a).find((x) => /(^|_)FHSZ$/.test(x));
    const v = Number(a[k]);
    if (v >= 1 && v <= 3) return v;
  }
  return 0;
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
  if (hit && Date.now() - hit.at < TTL) { res.status(hit.status).json(hit.body); return; }

  try {
    const g = await getJson(`${GEOCODER}?${new URLSearchParams({ address, benchmark: "Public_AR_Current", format: "json" })}`);
    const m = g?.result?.addressMatches?.[0];
    if (!m) {
      const body = { zone: null, error: "not_found" };
      remember(key, body);
      res.status(200).json(body);
      return;
    }
    const st = m.addressComponents?.state;
    if (st && st !== "CA") { res.status(200).json({ zone: null, error: "not_california" }); return; }
    const { x: lng, y: lat } = m.coordinates;
    const [lra, sra] = await Promise.all([zoneAt(LRA, lng, lat), zoneAt(SRA, lng, lat)]);
    const zone = Math.max(lra, sra);
    const body = { zone, label: LABELS[zone], area: zone ? (sra >= lra ? "SRA" : "LRA") : null, matched: m.matchedAddress };
    remember(key, body);
    res.status(200).json(body);
  } catch {
    res.status(502).json({ error: "lookup_failed" });
  }
}
