// Small pieces shared by the two VA sections (VA Eligibility, VA Residual
// Income): a pill set, a chip, a label / value line and the MONO overline.
import React from "react";
import { FONT, MONO } from "../lib/fonts.js";

/** A row of small pills. */
export function PillSet({ T, options, value, onPick, label, wide }) {
  return (
    <div role="radiogroup" aria-label={label} style={{ display: wide ? "grid" : "inline-flex", gridTemplateColumns: wide ? `repeat(${options.length}, minmax(0, 1fr))` : undefined, flexWrap: "wrap", gap: 4, padding: 3, borderRadius: wide ? 16 : 9999, background: T.pillBg, border: `1px solid ${T.inputBorder}` }}>
      {options.map((o) => {
        const on = value === o.key;
        return (
          <button key={o.key || "none"} type="button" role="radio" aria-checked={on} onClick={() => onPick(o.key)}
            style={{ border: "none", borderRadius: 9999, padding: "6px 13px", cursor: "pointer", fontFamily: FONT, fontSize: 12.5, fontWeight: 650, whiteSpace: "nowrap", background: on ? T.blue : "transparent", color: on ? "#fff" : T.textSecondary }}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Chip({ T, on, onClick, children }) {
  return (
    <button type="button" aria-pressed={!!on} onClick={onClick} style={{
      border: `1px solid ${on ? T.blue : T.inputBorder}`, background: on ? `${T.blue}14` : "transparent", color: on ? T.blue : T.textSecondary,
      borderRadius: 9999, padding: "5px 12px", fontSize: 12, fontWeight: 650, cursor: "pointer", fontFamily: FONT, margin: "0 6px 6px 0",
    }}>{children}</button>
  );
}

export function Line({ T, label, sub, right, total, indent, color }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: total ? "10px 0 6px" : "8px 0", paddingLeft: indent ? 12 : 0, borderTop: total ? `2px solid ${T.separator}` : "none", borderBottom: total ? "none" : `1px solid ${T.separator}`, fontFamily: FONT }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 13, color: total ? T.text : T.textSecondary, fontWeight: total ? 700 : 500, lineHeight: 1.35 }}>{label}</div>
        {sub && <div style={{ fontSize: 11.5, color: T.textTertiary, marginTop: 1, lineHeight: 1.4 }}>{sub}</div>}
      </div>
      <div style={{ flexShrink: 0, fontSize: total ? 15 : 13.5, fontWeight: total ? 800 : 650, color: color || T.text, textAlign: "right" }}>{right}</div>
    </div>
  );
}

export const Over = ({ T, children, color }) => <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: "0.15em", textTransform: "uppercase", fontWeight: 600, color: color || T.textTertiary }}>{children}</div>;
export const linkBtn = (T) => ({ border: "none", background: "none", padding: 0, color: T.blue, fontWeight: 650, fontSize: "inherit", cursor: "pointer", fontFamily: FONT });

