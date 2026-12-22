import React from "react";
import { FONT } from "../lib/fonts.js";

/* Rate sheet | Manual: where one scenario's rates and points come from
   (Chris 2026-12-22). Rate sheet = the file's Pricing tab, the sheet that fits
   this loan. Manual = what the loan officer types; nothing is pulled.
   `sw` is `pricingSwitch` from MortgageBlueprint.jsx: { manual, set }. */
export default function PricingSource({ T, sw }) {
  if (!sw) return null;
  const seg = (on, label, title, onClick) => (
    <button type="button" role="radio" aria-checked={on} title={title} onClick={on ? undefined : onClick}
      style={{ border: "none", borderRadius: 9999, padding: "6px 13px", minHeight: 32, fontSize: 12.5, fontWeight: 700, fontFamily: FONT, cursor: on ? "default" : "pointer", whiteSpace: "nowrap", background: on ? T.blue : "transparent", color: on ? "#fff" : T.textSecondary }}>{label}</button>
  );
  return (
    <span role="radiogroup" aria-label="Where this scenario's rates and points come from" style={{ display: "inline-flex", padding: 2, borderRadius: 9999, background: T.inputBg, border: `1px solid ${T.inputBorder}` }}>
      {seg(!sw.manual, "Rate sheet", "Rates and points come from the Pricing tab's sheet for this loan", () => sw.set(false))}
      {seg(sw.manual, "Manual", "Type this scenario's rates and points yourself; nothing is pulled", () => sw.set(true))}
    </span>
  );
}
