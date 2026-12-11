// The U.S. Census geocoder (free, no key): a street address to a point.
// Shared by fire-zone.js and flood-zone.js. Called with an address that came
// in a POST body, so it never lands in our own URLs or logs.
const GEOCODER = "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress";

export async function getJson(url, ms = 8000) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { signal: ctl.signal, headers: { "User-Agent": "RealStack Blueprint" } });
    return r.ok ? await r.json() : null;
  } finally { clearTimeout(t); }
}

/** { lng, lat, state, matched }, or null when the address can't be placed. Throws when the geocoder doesn't answer. */
export async function geocode(address) {
  const g = await getJson(`${GEOCODER}?${new URLSearchParams({ address, benchmark: "Public_AR_Current", format: "json" })}`);
  if (!g?.result) throw new Error("geocoder");
  const m = g.result.addressMatches?.[0];
  if (!m) return null;
  return { lng: m.coordinates.x, lat: m.coordinates.y, state: m.addressComponents?.state || null, matched: m.matchedAddress };
}
