import React, { useSyncExternalStore } from "react";
import { FONT } from "../lib/fonts.js";
import Icon from "../Icon.jsx";
import { loadPricingHidden, savePricingHidden } from "../lib/lenderPricing.js";

/* One Hide for everything that shows the loan officer's comp (Chris
   2026-12-16): the Lender pricing row in Rate & Points and the fee cap note in
   Down Payment Assistance. Hidden in one place, hidden in all of them, for a
   screenshot or a screen share. Anything new that shows the comp reads
   `useCompHidden` too. Kept on the device until an eye is tapped. */

const subs = new Set();
const subscribe = (fn) => {
  subs.add(fn); window.addEventListener("storage", fn);
  return () => { subs.delete(fn); window.removeEventListener("storage", fn); };
};
let blocked = null; // storage off: hold the answer for this visit
const read = () => blocked ?? loadPricingHidden();
export const setCompHidden = (on) => {
  savePricingHidden(on);
  blocked = loadPricingHidden() === on ? null : on;
  subs.forEach((fn) => fn());
};
export const useCompHidden = () => useSyncExternalStore(subscribe, read, () => false);

export function CompHideButton({ T }) {
  return (
    <button type="button" onClick={() => setCompHidden(true)} title="Take this off the screen before a screenshot or a screen share" style={{ display: "inline-flex", alignItems: "center", gap: 6, border: `1px solid ${T.inputBorder}`, background: "transparent", color: T.textSecondary, borderRadius: 9999, padding: "6px 14px", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: FONT, whiteSpace: "nowrap" }}><Icon name="eye-off" size={14} />Hide</button>
  );
}

// The way back. No words about comp: the client may be looking at this screen.
export function CompEye({ T, style }) {
  return <button type="button" className="bp-rl-eye" style={{ color: T.textTertiary, ...style }} onClick={() => setCompHidden(false)} aria-label="Show the hidden row" title="Show the hidden row"><Icon name="eye" size={16} /></button>;
}
