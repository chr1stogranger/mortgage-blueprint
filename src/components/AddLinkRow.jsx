import React from "react";
import { FONT } from "../lib/fonts.js";

/**
 * AddLinkRow: the quiet "+ Add …" row at the foot of a table card, with a
 * short hint beside it, the same as Income's "+ Add employer" and "+ Other
 * income" (Chris 2026-12-02: subtle, not a full-width dashed bar). Assets and
 * Monthly Debts use it once there is a row; the empty table keeps its big
 * button. `onImport` (loan officers only) puts the Fannie Mae 3.4 import link
 * on the right of the same row, and `onExport` the 3.4 download beside it.
 */
export default function AddLinkRow({ T, onClick, label, hint, onImport, onExport, wide = true }) {
  const link = { background: "none", border: "none", padding: 0, cursor: "pointer", fontSize: 13, fontWeight: 600, fontFamily: FONT };
  return (
    <div style={{ borderTop: `1px solid ${T.separator}`, padding: "10px 16px", display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
      <button type="button" onClick={onClick} style={{ ...link, color: T.blue }}>+ {label}</button>
      {hint && wide && <span style={{ fontSize: 12, color: T.textTertiary, fontFamily: FONT }}>{hint}</span>}
      {(onImport || onExport) && (
        <span style={{ marginLeft: "auto", display: "inline-flex", alignItems: "baseline", gap: 12, flexWrap: "wrap", justifyContent: "flex-end" }}>
          {onImport && (
            <button type="button" onClick={onImport} title="Fills Assets, Debts, and REO from the 1003 exported out of Arive"
              style={{ ...link, fontSize: 12, fontWeight: 500, color: T.textTertiary }}>
              Import a Fannie Mae 3.4 file
            </button>
          )}
          {onExport && (
            <button type="button" onClick={onExport} title="Downloads this scenario as a Fannie Mae 3.4 file to import into Arive"
              style={{ ...link, fontSize: 12, fontWeight: 500, color: T.textTertiary }}>
              Download a 3.4 file
            </button>
          )}
        </span>
      )}
    </div>
  );
}
