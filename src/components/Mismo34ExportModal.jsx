import React, { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import Icon from "../Icon";
import { FONT } from "../lib/fonts.js";

/**
 * Mismo34ExportModal: download the open scenario as a Fannie Mae 3.4 file
 * (Chris 2026-12-07), so numbers worked up in Blueprint go into Arive without
 * retyping. Loan officers only. The file is built in the browser by
 * lib/mismo34Export.js and handed over as a download: nothing is uploaded.
 *
 * It says what is in the file and what is not before anything is saved: a
 * 3.4 file from here has no SSN, birth date or declarations, because
 * Blueprint never holds them.
 */
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

export default function Mismo34ExportModal({ open, onClose, build, T, fmt, scenarioName = "" }) {
  const result = useMemo(() => (open ? build() : null), [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const [saved, setSaved] = useState(false);
  if (!open || !result) return null;
  const c = result.counts;

  const download = () => {
    const blob = new Blob([result.xml], { type: "application/xml" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = result.fileName;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    setSaved(true);
  };

  const row = (name, value, sub) => (
    <div style={{ display: "flex", gap: 12, padding: "8px 0", borderBottom: `1px solid ${T.separator}`, fontFamily: FONT, alignItems: "baseline" }}>
      <div style={{ width: 84, flexShrink: 0, fontSize: 12.5, color: T.textTertiary }}>{name}</div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 13.5, fontWeight: 600, color: value ? T.text : T.textTertiary }}>{value || "None in this scenario"}</div>
        {sub && <div style={{ fontSize: 12, color: T.textTertiary, marginTop: 2, lineHeight: 1.45 }}>{sub}</div>}
      </div>
    </div>
  );
  const pillBtn = (primary) => ({
    width: "100%", padding: 13, borderRadius: 9999, fontFamily: FONT, fontWeight: 700, fontSize: 14, cursor: "pointer",
    display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
    border: primary ? "none" : `1px solid ${T.separator}`,
    background: primary ? (T.cta || T.blue) : "transparent",
    color: primary ? "#fff" : T.textSecondary,
  });
  const s = result.summary || {};

  return createPortal(
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", zIndex: 1300, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }} onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Download a Fannie Mae 3.4 file" style={{ background: T.card, borderRadius: 20, maxWidth: 500, width: "100%", padding: "20px 18px 22px", maxHeight: "86vh", overflowY: "auto", boxSizing: "border-box" }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
          <div style={{ fontSize: 17, fontWeight: 700, fontFamily: FONT, color: T.text, display: "flex", alignItems: "center", gap: 8 }}>
            <Icon name="download" size={17} /> Download a 3.4 file
          </div>
          <button aria-label="Close" onClick={onClose} style={{ background: T.pillBg, border: "none", borderRadius: 9999, width: 32, height: 32, cursor: "pointer", color: T.textSecondary, display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
            <Icon name="x" size={14} />
          </button>
        </div>
        <div style={{ fontSize: 12.5, color: T.textTertiary, fontFamily: FONT, marginBottom: 14, lineHeight: 1.5 }}>
          {scenarioName ? <><span style={{ color: T.textSecondary, fontWeight: 600 }}>{scenarioName}</span> as a </> : "This scenario as a "}
          <span style={{ color: T.textSecondary, fontWeight: 600 }}>Fannie Mae 3.4</span> file, the format Arive and other loan systems import.{" "}
          <span style={{ color: T.textSecondary, fontWeight: 600 }}>It is made on this device and holds your client's finances: nothing is uploaded.</span>
        </div>

        {!result.ok ? (
          <div style={{ fontSize: 13, color: T.red, fontWeight: 600, marginBottom: 14, fontFamily: FONT, lineHeight: 1.5 }}>{result.reason}</div>
        ) : (<>
          <div style={{ background: T.inputBg, borderRadius: 12, border: `1px solid ${T.inputBorder}`, padding: "4px 14px 6px", marginBottom: 12 }}>
            {row("Borrowers", s.borrowers)}
            {row("Loan",
              [s.purpose, s.loanType, s.noteAmount ? `${fmt(s.noteAmount)}${s.rate ? ` at ${s.rate}%` : ""}` : null].filter(Boolean).join(" · "),
              s.property || "No property address yet")}
            {row("Income", c.incomes ? `${plural(c.incomes, "income line", "income lines")} · ${fmt(s.incomeMonthly)}/mo` : "",
              [c.employers ? plural(c.employers, "employer", "employers") : null, c.incomes ? "each at the monthly figure the Blueprint qualifies on" : null].filter(Boolean).join(" · ") || null)}
            {row("Assets", c.assets ? `${plural(c.assets, "account", "accounts")} · ${fmt(s.assetTotal)}` : "")}
            {row("Debts", c.debts ? `${plural(c.debts, "debt", "debts")} · ${fmt(s.debtMonthly)}/mo` : "")}
            {row("REO", c.reos ? plural(c.reos, "property", "properties") : "")}
          </div>
          {result.notes.length > 0 && (
            <div style={{ fontSize: 12, color: T.textSecondary, fontFamily: FONT, lineHeight: 1.5, marginBottom: 12 }}>
              {result.notes.join(" ")}
            </div>
          )}
          <div style={{ fontSize: 12, color: T.textTertiary, fontFamily: FONT, lineHeight: 1.5, marginBottom: 14 }}>
            <span style={{ fontWeight: 600, color: T.textSecondary }}>Not in the file, because the Blueprint does not hold them:</span>{" "}
            {result.missing.join("; ")}. Those are typed in Arive or come from the client's application.
          </div>
          <button onClick={download} style={pillBtn(true)}>
            <Icon name="download" size={14} color="#fff" />{saved ? "Download again" : "Download the 3.4 file"}
          </button>
          {saved && (
            <div role="status" style={{ fontSize: 12.5, color: T.textSecondary, fontFamily: FONT, textAlign: "center", marginTop: 10, lineHeight: 1.5 }}>
              Saved as <span style={{ fontWeight: 600 }}>{result.fileName}</span>. In Arive, open the loan's ⋯ menu and pick Import MISMO 3.4. "Import Borrower" adds the people in this file as new borrowers, so on a loan that already has your client it makes a second one.
            </div>
          )}
        </>)}
        <button onClick={onClose} style={{ ...pillBtn(false), marginTop: 10 }}>{saved ? "Done" : "Cancel"}</button>
      </div>
    </div>
  , document.body);
}
