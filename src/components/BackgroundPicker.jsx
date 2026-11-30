import React from "react";
import { FONT } from "../lib/fonts.js";
import { BACKGROUNDS } from "../lib/backgrounds.js";

// Settings → Appearance → Background (2026-10-31). Named choices (the two
// brands, Blueprint and Plaid, then Match Ops) above a swatch grid of the Ops backgrounds.
// value: "default" | "ops" | a BACKGROUNDS id. showOps: signed-in LOs only.
const RIBBON_SWATCH = "linear-gradient(135deg, #38C6C6 0%, #F0C460 35%, #3B6BF5 65%, #8B7BF0 100%)";

export default function BackgroundPicker({ T, value, onChange, showOps, brand, onBrand }) {
  const chip = (key, label, sub, on = value === key, pick = () => onChange(key)) => {
    return (
      <button key={key} type="button" aria-pressed={on} onClick={pick}
        style={{ flex: "1 1 160px", textAlign: "left", padding: "10px 12px", borderRadius: 12, cursor: "pointer", fontFamily: FONT,
          background: on ? `${T.blue}12` : T.inputBg, border: on ? `2px solid ${T.blue}` : `1px solid ${T.separator}` }}>
        <div style={{ fontSize: 13, fontWeight: 700, color: on ? T.blue : T.text }}>{label}</div>
        <div style={{ fontSize: 11, color: T.textTertiary, marginTop: 2, lineHeight: 1.4 }}>{sub}</div>
      </button>
    );
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        {/* Two complete looks on the graph paper (Chris 2026-11-29): colors,
            banners, buttons and summary cards all follow the pick. */}
        {chip("blueprint", "Blueprint", "Grange blue banners and buttons, white summary cards", value === "default" && brand === "blueprint", () => onBrand("blueprint"))}
        {chip("plaid", "Plaid", "Navy banners, Plaid blue bands, rainbow-edged buttons", value === "default" && brand === "plaid", () => onBrand("plaid"))}
        {showOps && chip("ops", "Match Ops", "Whatever you picked in Ops → My Account → Appearance")}
      </div>
      <div role="radiogroup" aria-label="Background color" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(44px, 1fr))", gap: 8 }}>
        {BACKGROUNDS.map((b) => {
          const on = value === b.id;
          return (
            <button key={b.id} type="button" role="radio" aria-checked={on} aria-label={b.label} title={b.label} onClick={() => onChange(b.id)}
              style={{ height: 36, borderRadius: 10, cursor: "pointer", padding: 0,
                background: b.kind === "ribbons" ? RIBBON_SWATCH : b.css,
                border: on ? `3px solid ${T.blue}` : `1px solid ${T.separator}`,
                boxShadow: on ? `0 0 0 2px ${T.card} inset` : "none" }} />
          );
        })}
      </div>
    </div>
  );
}
