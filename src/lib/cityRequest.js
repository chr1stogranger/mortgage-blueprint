import { apiUrl } from "../apiBase";

/**
 * "Request this city": ask for PricePoint's map of homes for sale to open in
 * a city it does not cover yet. POST /api/pp-city-request stores the request
 * with the email given (migration 030), emails us, and the person is emailed
 * when the city opens. Resolves true when the request was taken.
 */
export async function sendCityRequest({ city, state, zip, email, audience }) {
  try {
    const r = await fetch(apiUrl("/api/pp-city-request"), {
      method: "POST",
      // text/plain: a "simple" request, no CORS preflight (see uiEvent.js).
      headers: { "Content-Type": "text/plain;charset=UTF-8" },
      body: JSON.stringify({ city, state, zip, email, audience }),
    });
    return r.ok;
  } catch { return false; }
}

export const looksLikeEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(v || "").trim());
