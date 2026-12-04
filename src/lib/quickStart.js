// The quick start (council 2026-12-04): a borrower who opens an empty
// Blueprint gets three steps on the normal page (ZIP, price, down payment)
// and sees a monthly payment. The full Guided walk is offered after that, by
// choice. It runs on the guided walk's ring and step bar, and it never
// changes the saved Standard / Guided setting.

export const QUICK_STEPS = ["zip-code", "calc-price", "calc-down"];
export const QUICK_KEYS = { "zip-code": "zip-code-done", "calc-price": "calc-price-done", "calc-down": "calc-down-done" };

/**
 * Should the quick start begin on this Blueprint? Only for a borrower who can
 * edit a purchase with no ZIP and no price. Never the loan officer, never
 * embedded (Ops panel, split pane), never a flyer Blueprint, never while a
 * loan officer is presenting, never once this person has seen or left it.
 */
export function quickStartEligible({ isBorrower, embed, flyer, presenting, readOnly, isRefi, zip, price, guided, seen }) {
  if (!isBorrower || embed || flyer || presenting || readOnly || guided || seen) return false;
  if (isRefi === true) return false;
  if (String(zip || "").length > 0) return false;
  if (Number(price) > 0) return false;
  return true;
}

/** The field the ring stands on, or null once all three steps are done. */
export function quickStartField({ zip, price, downPct, loanType, touched }) {
  const has = (k) => !!touched && touched.has(k);
  if (String(zip || "").length < 5 || !has(QUICK_KEYS["zip-code"])) return "zip-code";
  if (!(Number(price) >= 100000) || !has(QUICK_KEYS["calc-price"])) return "calc-price";
  if (!has(QUICK_KEYS["calc-down"])) return "calc-down";
  if (!(Number(downPct) > 0) && loanType !== "VA") return "calc-down";
  return null;
}

/** The three steps as the step bar reads them. */
export function quickStartLadder({ zip, price, downPct, loanType }) {
  return [
    { id: "zip-code", label: "ZIP code", keys: [QUICK_KEYS["zip-code"]], ready: String(zip || "").length === 5,
      hint: "Type the 5-digit ZIP code where you want to buy. It sets local taxes and loan limits." },
    { id: "calc-price", label: "Price", keys: [QUICK_KEYS["calc-price"]], ready: Number(price) >= 100000,
      hint: "Type the price of the home you have in mind. A ballpark is fine." },
    { id: "calc-down", label: "Down payment", keys: [QUICK_KEYS["calc-down"]], ready: Number(downPct) > 0 || loanType === "VA",
      hint: loanType === "VA" ? "How much will you put down? VA loans can go with nothing down, so 0 is fine." : "How much will you put down? Type a percent, or switch to $ to type dollars." },
  ];
}

/** The guided-walk keys already answered when someone carries on from the quick start. */
export const QUICK_CARRY_KEYS = ["transaction-type-done", ...Object.values(QUICK_KEYS)];

// Seen / left: per Blueprint, kept on the device.
const SEEN_KEY = "bp_quick_start_seen";
const readSeen = () => { try { const v = JSON.parse(localStorage.getItem(SEEN_KEY) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };
export function quickStartSeen(key) { return !!key && readSeen().includes(key); }
export function markQuickStartSeen(key) {
  if (!key) return;
  try { localStorage.setItem(SEEN_KEY, JSON.stringify([...readSeen().filter(k => k !== key), key].slice(-60))); } catch { /* storage blocked */ }
}
