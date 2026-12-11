/**
 * flyerContact — the contact card on a scanned flyer (Chris 2026-12-11).
 *
 * Someone scans a flyer and sees the home and its payment first. After a short
 * while, or once they change a number, a card asks for a name plus a phone or
 * an email: no sign-in. A flyer can also require it (Ops → Marketing →
 * "Require contact info"). Ops files the lead (POST /api/listing).
 *
 * Pure apart from the storage it is handed, so it can be unit-tested.
 */
const CARD_KEY = "bp_flyer_card";
const VISITOR_KEY = "bp_flyer_visitor";
/** How long the card waits when the visitor only looks. */
export const ASK_AFTER_MS = 20 * 1000;
/** How long after their last change it waits, so it never lands mid-drag. */
export const ASK_AFTER_EDIT_MS = 2500;
/** "Just looking" is respected this long on that flyer. */
export const SKIP_TTL_MS = 12 * 60 * 60 * 1000;

const store = () => { try { return window.localStorage; } catch { return null; } };
const readAll = (ls) => {
 try {
  const d = JSON.parse(ls?.getItem(CARD_KEY) || "{}");
  return d && typeof d === "object" && !Array.isArray(d) ? d : {};
 } catch { return {}; }
};

/** 'sent' | 'skipped' | null: what this device already answered on this flyer. */
export function cardState(token, ls = store(), now = Date.now()) {
 const e = readAll(ls)[token];
 if (e?.s === "sent") return "sent";
 return e?.s === "skipped" && now - e.at < SKIP_TTL_MS ? "skipped" : null;
}

/** Remember the answer. Keeps the newest 20 flyers. */
export function markCard(token, s, ls = store(), now = Date.now()) {
 if (!ls || !token) return;
 const all = { ...readAll(ls), [token]: { s, at: now } };
 const keep = Object.entries(all).sort((a, b) => (b[1]?.at || 0) - (a[1]?.at || 0)).slice(0, 20);
 try { ls.setItem(CARD_KEY, JSON.stringify(Object.fromEntries(keep))); } catch { /* private window */ }
}

/** A random id for this browser, so a reload is not counted as a second scan. */
export function visitorId(ls = store()) {
 const fresh = () => {
  const b = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
 };
 try {
  const had = ls?.getItem(VISITOR_KEY);
  if (had && /^[a-f0-9]{32}$/.test(had)) return had;
  const id = fresh();
  ls?.setItem(VISITOR_KEY, id);
  return id;
 } catch { return fresh(); }
}

/** (415) 555-2671 as it is typed; anything that is not a US number is left alone. */
export function typePhone(v) {
 const raw = String(v || "");
 if (/[^\d\s().+-]/.test(raw)) return raw.slice(0, 30);
 let d = raw.replace(/\D/g, "");
 if (d.length === 11 && d[0] === "1") d = d.slice(1);
 if (d.length > 10) return raw.slice(0, 30);
 if (d.length < 4) return d;
 if (d.length < 7) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
 return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

/** What is missing, as { field, error }, or null when it can be sent. Ops checks again. */
export function contactProblem({ name, phone, email } = {}) {
 if (!String(name || "").trim()) return { field: "name", error: "Enter your name." };
 const p = String(phone || "").trim(), e = String(email || "").trim();
 if (!p && !e) return { field: "reach", error: "Add a phone number or an email." };
 if (p && !/^1?[2-9]\d{9}$/.test(p.replace(/\D/g, ""))) return { field: "phone", error: "Check that phone number." };
 if (e && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) return { field: "email", error: "Check that email address." };
 return null;
}
