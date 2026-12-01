/**
 * flyerLead — a flyer scan that turns into a saved Blueprint.
 *
 * Someone scans a flyer's QR (`?listing=<token>`), sees its scenarios, and
 * signs in to save them. Ops then files them with the flyer's loan officer and
 * gives them their own Blueprint holding those scenarios
 * (`collab?resource=account&action=flyer-lead`). From then on it works like
 * every shared Blueprint: it is the one they land in when they sign in.
 *
 * Sign-in can leave the page (Google, or an emailed link opened later), so the
 * flyer they were looking at is remembered here for a short while and also
 * rides the sign-in redirect as `?flyer=<token>`.
 *
 * Pure apart from the storage it is handed, so it can be unit-tested.
 */
import { LISTING_TOKEN_RE } from "./listingPrefill.js";

const KEY = "bp_flyer_pending";
/** How long an unfinished sign-in still counts as "saving this flyer". */
export const PENDING_TTL_MS = 2 * 60 * 60 * 1000;

const store = () => { try { return window.localStorage; } catch { return null; } };

/** Remember the flyer a visitor is signing in to save. */
export function setPendingFlyer(flyer, ls = store(), now = Date.now()) {
 const token = flyer?.token;
 if (!ls || !token || !LISTING_TOKEN_RE.test(token)) return false;
 try {
  ls.setItem(KEY, JSON.stringify({ token, loName: String(flyer.loName || "").slice(0, 120), at: now }));
  return true;
 } catch { return false; }
}

/** The flyer waiting on a sign-in, or null (none, expired, or unreadable). */
export function readPendingFlyer(ls = store(), now = Date.now()) {
 if (!ls) return null;
 try {
  const raw = ls.getItem(KEY);
  if (!raw) return null;
  const p = JSON.parse(raw);
  const fresh = p && LISTING_TOKEN_RE.test(p.token) && Number.isFinite(p.at) && now - p.at >= 0 && now - p.at < PENDING_TTL_MS;
  if (!fresh) { ls.removeItem(KEY); return null; }
  return { token: p.token, loName: typeof p.loName === "string" ? p.loName : "" };
 } catch { return null; }
}

export function clearPendingFlyer(ls = store()) {
 try { ls?.removeItem(KEY); } catch { /* private window */ }
}

/** `?flyer=<token>` on a sign-in redirect. Anything that is not a token is ignored. */
export function readFlyerParam(search) {
 try {
  const t = new URLSearchParams(search || "").get("flyer");
  return t && LISTING_TOKEN_RE.test(t) ? t : null;
 } catch { return null; }
}

/** The flyer a listing payload stands for (never a chat plan or a place link). */
export function flyerOfListing(listing) {
 if (!listing || listing.kind || !LISTING_TOKEN_RE.test(String(listing.token || ""))) return null;
 return { token: listing.token, loName: String(listing.lo?.name || "") };
}

/**
 * What to send Ops: one scenario per flyer column. A column the visitor
 * already changed on this device keeps their numbers (`saved(name)` returns
 * that state, or null); an untouched one is the flyer's own.
 */
export function flyerScenarioPayload(plans, saved = () => null) {
 const out = [];
 for (const p of Array.isArray(plans) ? plans : []) {
  if (!p?.name || !p.fresh || typeof p.fresh !== "object") continue;
  let mine = null;
  try { mine = saved(p.name); } catch { mine = null; }
  const ok = mine && typeof mine === "object" && !Array.isArray(mine);
  out.push({ name: p.name, state_data: ok ? mine : p.fresh });
 }
 return out.slice(0, 3);
}

/** First name for the "shares your name and email with …" line. */
export function loFirstName(name) {
 return String(name || "").trim().split(/\s+/)[0] || "the loan officer";
}
