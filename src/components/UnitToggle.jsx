import React from "react";
import { FONT } from "../lib/fonts.js";

// The $ | % switch beside a fee or credit: a dollar amount, or a percent that
// follows the loan (or the price). Used on the Costs tab and in Settings ▸
// Default fees, so the two read the same. `lg` is the Settings size.
export default function UnitToggle({ T, pct, onChange, label, dollarTitle = "Enter a dollar amount", pctTitle, lg = false }) {
  return (
    <span role="group" aria-label={label} style={{ display: "inline-flex", flexShrink: 0, border: `1px solid ${lg ? T.inputBorder : T.separator}`, borderRadius: 9999, overflow: "hidden" }}>
      {[["$", false], ["%", true]].map(([lab, isPct]) => {
        const on = !!pct === isPct;
        return (
          <button key={lab} type="button" aria-pressed={on} aria-label={isPct ? "Percent" : "Dollars"} title={isPct ? pctTitle : dollarTitle}
            onClick={() => { if (!on) onChange(isPct); }}
            style={{ border: "none", cursor: on ? "default" : "pointer", fontWeight: 700, fontFamily: FONT,
              ...(lg ? { width: 32, height: 32, padding: 0, fontSize: 13 } : { minHeight: 26, padding: "0 10px", fontSize: 11 }),
              background: on ? (T.cta || T.blue) : "transparent", color: on ? "#fff" : T.textSecondary }}>
            {lab}
          </button>
        );
      })}
    </span>
  );
}
