// A compact number box that commits on blur or Enter, so a half-typed "3,2"
// never re-runs a worksheet under the cursor. Shared by the VA sections.
// `value` null / "" shows empty (a blank input never reads as $0);
// `onCommit(null)` when it is cleared and `allowBlank` is set.
import React, { useState } from "react";
import { FONT } from "../lib/fonts.js";
import { groupDigits, liveComma, restoreCaret } from "../lib/liveComma.js";

export default function MoneyCell({ T, value, onCommit, prefix, suffix, width = 96, decimals = 0, ariaLabel, disabled, placeholder, align = "right", allowBlank = false }) {
  const [edit, setEdit] = useState(null);
  const blank = value === null || value === undefined || value === "" || !isFinite(+value);
  const fmt = (v) => (v === null || v === undefined || v === "" || !isFinite(+v)) ? "" : (+v).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: decimals });
  const commit = () => {
    if (edit === null) return;
    const raw = String(edit).replace(/[^0-9.-]/g, "");
    const n = parseFloat(raw);
    onCommit(raw === "" && allowBlank ? null : isFinite(n) ? n : 0);
    setEdit(null);
  };
  return (
    <span className="bp-mcell" style={{ display: "inline-flex", alignItems: "center", gap: 4, background: disabled ? "transparent" : T.inputBg, border: `1px solid ${disabled ? "transparent" : T.inputBorder}`, borderRadius: 9, padding: disabled ? "4px 0" : "5px 9px", opacity: disabled ? 0.85 : 1 }}>
      {prefix && <span style={{ fontSize: 12.5, color: T.textTertiary, fontFamily: FONT }}>{prefix}</span>}
      <input aria-label={ariaLabel} type="text" inputMode="decimal" disabled={disabled} placeholder={placeholder}
        value={edit === null ? fmt(value) : edit}
        onFocus={() => setEdit(blank ? "" : groupDigits(String(value)))} onChange={(e) => { const r = liveComma(e); setEdit(r.text); restoreCaret(e.target, r.caret); }} onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
        style={{ width, background: "transparent", border: "none", outline: "none", color: T.text, fontSize: 13.5, fontWeight: 650, fontFamily: FONT, textAlign: align, fontVariantNumeric: "tabular-nums", padding: 0 }} />
      {suffix && <span style={{ fontSize: 11.5, color: T.textTertiary, fontFamily: FONT, whiteSpace: "nowrap" }}>{suffix}</span>}
    </span>
  );
}
