// ─── The lenders a loan officer shops flips with (Chris 2026-12-04) ──────────
// The Flip Deal email goes to the loan officer, with every ticked lender in
// BCC: the way Peter sent 299 Franconia to five lenders, none seeing the
// others. The list is the loan officer's own, kept on the device, and ticks
// carry over to the next deal. Never built into the app: lender reps' emails
// are the loan officer's contacts, not ours to ship.

import { EMAIL_RE } from "./emailCc.js";

export const FLIP_CONTACTS_KEY = "bp_flip_lenders";

const low = (v) => String(v || "").trim().toLowerCase();

/** Saved list → [{ name, email, on }], valid emails only, no repeats. */
export function cleanContacts(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const x of list) {
    const email = low(x && x.email);
    if (!EMAIL_RE.test(email) || seen.has(email)) continue;
    seen.add(email);
    out.push({ name: String((x && x.name) || "").trim().slice(0, 80), email, on: !!(x && x.on) });
    if (out.length >= 60) break;
  }
  return out;
}

export function loadContacts() {
  try { return cleanContacts(JSON.parse(localStorage.getItem(FLIP_CONTACTS_KEY) || "[]")); } catch { return []; }
}
export function saveContacts(list) {
  const clean = cleanContacts(list);
  try { localStorage.setItem(FLIP_CONTACTS_KEY, JSON.stringify(clean)); } catch { /* private mode */ }
  return clean;
}

/**
 * Add one. Returns { list, error }: an invalid or repeated address is an
 * error, and a new lender starts ticked.
 */
export function addContact(list, { name, email }) {
  const e = low(email);
  if (!EMAIL_RE.test(e)) return { list, error: "Enter a valid email" };
  if (list.some((c) => c.email === e)) return { list, error: "Already on the list" };
  return { list: [...list, { name: String(name || "").trim().slice(0, 80), email: e, on: true }], error: "" };
}

/** "Name <email>" for a BCC header, or the bare email. */
export const bccOf = (list) => list.filter((c) => c.on).map((c) => c.email);
