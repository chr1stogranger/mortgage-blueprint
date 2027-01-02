/**
 * AriveCosts — what an Arive file says about costs, on the import screens
 * (Chris 2027-01-01). Two parts:
 *  · "From Arive": the facts that came over (tax, insurance, HOA, credits).
 *  · "Use the fees from Arive": a checkbox, off until ticked, over each fee
 *    that differs from the loan officer's own, both amounts shown.
 * The rules are lib/ariveCosts.js; this only draws them.
 *
 * Props: T, list (ariveFacts().list), fees (ariveFees()), use, onUse,
 *   check (ariveCashCheck(), or null), disabled
 */
import React from "react";
import { FONT, MONO } from "../lib/fonts.js";

const money = (v) => `${v < 0 ? "-" : ""}$${Math.abs(Math.round(v)).toLocaleString("en-US")}`;
const points = (p) => `${Number(p.toFixed(3))} ${p === 1 ? "point" : "points"}`;

export default function AriveCosts({ T, list = [], fees = null, use = false, onUse, check = null, disabled = false }) {
  const rows = fees?.rows || [];
  if (!list.length && !fees?.any && !check) return null;
  const micro = { fontFamily: MONO, fontSize: 10, letterSpacing: "0.12em", textTransform: "uppercase", color: T.textTertiary, fontWeight: 600 };
  const small = { fontFamily: FONT, fontSize: 12, color: T.textTertiary, lineHeight: 1.5 };
  const mine = check ? check.mine + (use ? fees?.change || 0 : 0) : 0;
  const apart = check ? mine - check.arive : 0;
  const box = { background: T.inputBg, borderRadius: 12, border: `1px solid ${T.inputBorder}`, padding: "10px 14px", marginBottom: 12 };
  const line = (key, label, value) => (
    <div key={key} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "5px 0", fontFamily: FONT, fontSize: 13.5, color: T.text }}>
      <span style={{ color: T.textSecondary }}>{label}</span>
      <span style={{ fontWeight: 600, whiteSpace: "nowrap" }}>{value}</span>
    </div>
  );
  return (
    <>
      {list.length > 0 && (
        <div style={box} data-arive="facts">
          <div style={{ ...micro, marginBottom: 4 }}>From Arive</div>
          {list.map((r) => line(r.key, r.label, `${money(r.amount)}${r.per}`))}
        </div>
      )}
      {rows.length > 0 && (
        <div style={{ ...box, ...(use ? { borderColor: T.blue } : {}) }} data-arive="fees">
          <label style={{ display: "flex", alignItems: "center", gap: 12, minHeight: 44, cursor: disabled ? "default" : "pointer" }}>
            <input type="checkbox" checked={use} disabled={disabled} onChange={(e) => onUse?.(e.target.checked)}
              style={{ width: 20, height: 20, margin: 0, flexShrink: 0, accentColor: T.blue, cursor: "inherit" }} />
            <span style={{ fontFamily: FONT, fontSize: 14, fontWeight: 700, color: T.text }}>
              Use the fees from Arive
              <span style={{ ...small, display: "block", fontWeight: 500 }}>{use ? "These replace yours. Every other fee stays." : "Off: your default fees stay."}</span>
            </span>
          </label>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) auto auto", columnGap: 18, rowGap: 6, alignItems: "baseline", borderTop: `1px solid ${T.separator}`, marginTop: 6, paddingTop: 8, fontFamily: FONT, fontSize: 13.5 }}>
            <span /><span style={{ ...micro, textAlign: "right" }}>Yours</span><span style={{ ...micro, textAlign: "right" }}>Arive</span>
            {rows.map((r) => (
              <React.Fragment key={r.key}>
                <span style={{ color: T.textSecondary }}>{r.label}{r.pct ? <span style={{ ...small, display: "block" }}>{points(r.pct)}</span> : null}</span>
                <span style={{ textAlign: "right", fontWeight: use ? 500 : 700, color: use ? T.textTertiary : T.text, textDecoration: use ? "line-through" : "none" }}>{money(r.mine)}</span>
                <span style={{ textAlign: "right", fontWeight: use ? 700 : 500, color: use ? T.text : T.textTertiary }}>{money(r.arive)}</span>
              </React.Fragment>
            ))}
          </div>
        </div>
      )}
      {fees?.any && rows.length === 0 && <div style={{ ...small, marginBottom: 12 }}>The fees on the Arive file already match yours.</div>}
      {check && (
        <div style={box} data-arive="cash">
          <div style={{ ...micro, marginBottom: 4 }}>Cash to close</div>
          {line("a", "Arive", money(check.arive))}
          {line("b", "This Blueprint", money(mine))}
          <div style={{ ...small, marginTop: 2 }}>
            {Math.abs(apart) < 1 ? "They match." : `${money(Math.abs(apart))} ${apart > 0 ? "higher" : "lower"} here.`}
            {check.lessEmd ? " Both are after the earnest money." : ""}
          </div>
        </div>
      )}
    </>
  );
}
