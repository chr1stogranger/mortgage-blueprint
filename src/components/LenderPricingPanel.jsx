import React, { useEffect, useMemo, useRef, useState } from "react";
import { FONT, MONO } from "../lib/fonts.js";
import { apiUrl } from "../apiBase";
import Icon from "../Icon.jsx";
import UnitToggle from "./UnitToggle.jsx";
import { useWidth } from "../lib/useWidth.js";
import { toBase64, shrinkPhoto } from "../lib/useTaxBill.js";
import {
  parsePricingText, rowsFromReading, checkRows, priceForBorrower, compDollars, compPoints,
  loadComp, saveComp, loadSheet, saveSheet, offGrid,
} from "../lib/lenderPricing.js";

/* ═══════════════════════════════════════════════════════════════
   LENDER PRICING — paste the lender's rate table, add your comp
   (Chris 2026-12-15). Loan officers only; the borrower never gets
   this panel, the sheet or the comp.

   Paste the copied table (read by code), or paste / drop a screenshot
   (read by api/pricing-read.js, then checked row by row). Final Price
   + comp = what the borrower pays at each rate, and only that goes into
   the matrix (`rateLadder.rungs`). The sheet and the comp stay on this
   device (lib/lenderPricing.js).
   ═══════════════════════════════════════════════════════════════ */

const money = (v) => (v < 0 ? "−" : "") + "$" + Math.round(Math.abs(v)).toLocaleString("en-US");
const pts3 = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(3);
const usDate = (iso) => { const m = String(iso || "").match(/(\d{4})-(\d{2})-(\d{2})/); return m ? `${+m[2]}/${+m[3]}/${m[1]}` : ""; };
const KEEP = [[4, "4 either side of par"], [6, "6 either side of par"], [8, "8 either side of par"], [0, "Every rate"]];
const READ_WHY = {
  not_sheet: "That picture doesn't look like a rate table.", unclear: "The picture was too hard to read. Try a sharper screenshot, or copy the table as text.",
  file: "That file can't be read. Use a PNG or JPG screenshot.", busy: "The reader is busy. Try again in a minute, or copy the table as text.",
  off: "The screenshot reader isn't switched on. Copy the table as text instead.", error: "The reader didn't answer. Try again, or copy the table as text.",
};

export default function LenderPricingPanel({ T, loan, term, sheetId, rateLadder, setRateLadder, startOpen = false, onHide }) {
  const [sheet, setSheet] = useState(() => loadSheet(sheetId));
  const [comp, setComp] = useState(() => sheet?.comp || loadComp());
  const [keep, setKeep] = useState(() => sheet?.keep ?? 6);
  const [offRates, setOffRates] = useState(() => !!sheet?.offRates);
  const [open, setOpen] = useState(startOpen || !sheet);
  const [status, setStatus] = useState({ kind: "idle" });
  const [text, setText] = useState("");
  const [drag, setDrag] = useState(false);
  const fileRef = useRef(null);
  // A phone or a narrow card: lender and comp fold into one column so
  // "Borrower pays" is never pushed off the edge.
  const [boxRef, boxW] = useWidth();
  const narrow = boxW > 0 && boxW < 520;

  // Another scenario, another sheet.
  useEffect(() => {
    const s = loadSheet(sheetId);
    setSheet(s); setComp(s?.comp || loadComp()); setKeep(s?.keep ?? 6); setOffRates(!!s?.offRates);
    setOpen(startOpen || !s); setStatus({ kind: "idle" }); setText("");
  }, [sheetId]); // eslint-disable-line react-hooks/exhaustive-deps

  const sheetLoan = sheet?.sheetLoan || 0;
  const checkLoan = sheetLoan || loan;
  const checked = useMemo(() => (sheet ? checkRows(sheet.rows, { loan: checkLoan, termYears: term || 30 }) : []), [sheet, checkLoan, term]);
  const priced = useMemo(() => priceForBorrower(checked, { comp, loan, keep, offRates }), [checked, comp, loan, keep, offRates]);
  const leftOut = checked.filter((r) => !r.ok);
  const loanOff = sheetLoan > 0 && loan > 0 && Math.abs(sheetLoan - loan) > 1;

  const inMatrix = useMemo(() => {
    const a = (rateLadder?.rungs || []).map((r) => `${+r.rate}:${+r.pts}`).sort().join("|");
    const b = priced.rungs.map((r) => `${r.rate}:${r.pts}`).sort().join("|");
    return !!a && a === b;
  }, [rateLadder, priced]);

  const take = (parsed, source) => {
    if (!parsed.rows.length) { setStatus({ kind: "bad", msg: "No rate rows found. Copy the whole table, rate column first, or drop a screenshot of it." }); return; }
    const s = { ...parsed, source, comp, keep, offRates };
    setSheet(s); saveSheet(sheetId, s); setText(""); setStatus({ kind: "idle" });
  };

  const readImage = async (file) => {
    if (!file || !/^image\/(png|jpeg|webp)$/.test(file.type)) { setStatus({ kind: "bad", msg: READ_WHY.file }); return; }
    setStatus({ kind: "reading" });
    try {
      const blob = file.size > 900_000 ? await shrinkPhoto(file) : file;
      const r = await fetch(apiUrl("/api/pricing-read"), {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ file: await toBase64(blob), type: blob.type || file.type }),
      });
      const data = await r.json().catch(() => null);
      if (r.status === 429) return setStatus({ kind: "bad", msg: READ_WHY.busy });
      if (!data?.ok) return setStatus({ kind: "bad", msg: READ_WHY[data?.reason] || READ_WHY.error });
      take(rowsFromReading(data.reading), "screenshot");
    } catch {
      setStatus({ kind: "bad", msg: READ_WHY.error });
    }
  };

  const onPaste = (e) => {
    const file = [...(e.clipboardData?.files || [])].find((f) => f.type.startsWith("image/"));
    if (file) { e.preventDefault(); readImage(file); return; }
    const t = e.clipboardData?.getData("text/plain");
    if (t && /\d\.\d/.test(t)) { e.preventDefault(); take(parsePricingText(t, { loan }), "text"); }
  };
  const onDrop = (e) => {
    e.preventDefault(); setDrag(false);
    const file = [...(e.dataTransfer?.files || [])][0];
    if (file) readImage(file);
  };

  const setCompAnd = (c) => { setComp(c); if (sheet) { const s = { ...sheet, comp: c }; setSheet(s); saveSheet(sheetId, s); } };
  const setOpt = (patch) => { if (sheet) { const s = { ...sheet, ...patch }; setSheet(s); saveSheet(sheetId, s); } };
  const apply = () => {
    if (!priced.rungs.length) return;
    setRateLadder({ ...(rateLadder || {}), rungs: priced.rungs, baseAuto: true, baseIdx: 0, estimated: false, asOf: sheet?.asOf || rateLadder?.asOf || "" });
    setOpen(false);
  };
  const clear = () => { saveSheet(sheetId, null); setSheet(null); setOpen(true); };

  const cp = compPoints(comp, loan), cd = compDollars(comp, loan);
  const chip = (on, label, onClick) => (
    <button type="button" onClick={onClick} aria-pressed={on} style={{ border: `1px solid ${on ? T.blue : T.inputBorder}`, background: on ? `${T.blue}18` : "transparent", color: on ? T.blue : T.textSecondary, borderRadius: 9999, padding: "4px 11px", fontSize: 11.5, fontWeight: 700, cursor: "pointer", fontFamily: FONT, whiteSpace: "nowrap" }}>{label}</button>
  );
  const btn = (label, onClick, primary, disabled) => (
    <button type="button" onClick={onClick} disabled={disabled} style={{ border: `1px solid ${T.blue}`, background: primary ? (T.cta || T.blue) : "transparent", color: primary ? "#fff" : T.blue, borderRadius: 9999, padding: "6px 14px", fontSize: 12, fontWeight: 700, cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.5 : 1, fontFamily: FONT, whiteSpace: "nowrap" }}>{label}</button>
  );
  const tag = <span style={{ fontFamily: MONO, fontSize: 9.5, letterSpacing: "0.14em", fontWeight: 700, color: T.orange, border: `1px solid ${T.orange}66`, borderRadius: 9999, padding: "2px 8px", whiteSpace: "nowrap" }}>ONLY YOU</span>;
  // Off the screen before a screenshot or a screen share (Chris 2026-12-16).
  const hideBtn = onHide && (
    <button type="button" onClick={onHide} title="Take this off the screen before a screenshot or a screen share" style={{ display: "inline-flex", alignItems: "center", gap: 6, border: `1px solid ${T.inputBorder}`, background: "transparent", color: T.textSecondary, borderRadius: 9999, padding: "6px 14px", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: FONT, whiteSpace: "nowrap" }}><Icon name="eye-off" size={14} />Hide</button>
  );
  const sheetLine = sheet ? [sheet.lender, sheet.product, sheet.asOf ? `effective ${usDate(sheet.asOf)}` : "", sheetLoan ? `${money(sheetLoan)} loan` : ""].filter(Boolean).join(" · ") : "";

  /* ── Closed: one line under the matrix header ── */
  if (!open && sheet) {
    return (<div ref={boxRef}>
      <div className="bp-lp-line" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "9px 12px", borderRadius: 12, background: T.pillBg, border: `1px solid ${T.cardBorder}`, marginBottom: 10, fontFamily: FONT }}>
        {tag}
        <span style={{ fontSize: 12.5, color: T.textSecondary, flex: "1 1 240px", minWidth: 0 }}>
          <b style={{ color: T.text }}>Lender pricing</b> {sheetLine ? `· ${sheetLine}` : ""} · your comp <b style={{ color: T.text }}>{cp.toFixed(3)} pts ({money(cd)})</b>{inMatrix ? "" : <span style={{ color: T.orange }}> · matrix not updated</span>}
        </span>
        <span style={{ display: "inline-flex", gap: 8 }}>{hideBtn}{btn("Edit", () => setOpen(true))}</span>
      </div>
    </div>);
  }

  return (<div ref={boxRef}>
    <div style={{ border: `1px solid ${T.cardBorder}`, borderRadius: 14, padding: 14, marginBottom: 12, background: T.card, fontFamily: FONT }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 6 }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: T.text }}>Lender pricing</span>{tag}
        <span style={{ flex: 1 }} />
        {hideBtn}{sheet && btn("Close", () => setOpen(false))}
      </div>
      <div style={{ fontSize: 12, color: T.textSecondary, lineHeight: 1.5, marginBottom: 10 }}>
        The lender's Final Price plus your comp is what the borrower pays at each rate. Only that goes into the matrix: the sheet and your comp stay on this device, and the client never sees them.
      </div>

      {/* Paste zone */}
      <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={onDrop}
        style={{ border: `1.5px dashed ${drag ? T.blue : T.inputBorder}`, borderRadius: 12, padding: 10, background: drag ? `${T.blue}0d` : "transparent" }}>
        <textarea value={text} onChange={(e) => setText(e.target.value)} onPaste={onPaste} rows={sheet ? 2 : 3} aria-label="Paste the lender's rate table"
          placeholder={sheet ? "Paste a new sheet to replace this one" : "Copy the rate table on the lender's page and paste it here (Cmd+V). A screenshot works too: paste it or drop it here."}
          style={{ width: "100%", boxSizing: "border-box", resize: "vertical", background: T.inputBg, border: `1px solid ${T.inputBorder}`, borderRadius: 10, padding: "8px 10px", color: T.text, fontSize: 12.5, fontFamily: FONT, outline: "none" }} />
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 8 }}>
          {btn("Read the pasted text", () => take(parsePricingText(text, { loan }), "text"), false, !text.trim())}
          {btn("Choose a screenshot", () => fileRef.current?.click())}
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" style={{ display: "none" }} onChange={(e) => { readImage(e.target.files?.[0]); e.target.value = ""; }} />
          {status.kind === "reading" && <span style={{ fontSize: 12, color: T.textSecondary }}>Reading the screenshot…</span>}
          {status.kind === "bad" && <span style={{ fontSize: 12, color: T.red }}>{status.msg}</span>}
        </div>
      </div>

      {sheet && (<>
        <div style={{ fontSize: 12, color: T.textSecondary, marginTop: 10, lineHeight: 1.5 }}>
          {checked.length} rates read{sheet.source === "screenshot" ? " from the screenshot" : ""}{sheetLine ? ` · ${sheetLine}` : ""}
          {sheet.source === "screenshot" && <span style={{ color: T.textTertiary }}> · read by software, each row checked against its own dollar amount and P&amp;I</span>}
        </div>
        {loanOff && (
          <div style={{ marginTop: 8, padding: "8px 10px", borderRadius: 10, background: `${T.orange}14`, color: T.orange, fontSize: 12, fontWeight: 600, lineHeight: 1.45 }}>
            The sheet is priced on a {money(sheetLoan)} loan; this Blueprint's loan is {money(loan)}. Points carry over, but adjustments can change with the loan: reprice at {money(loan)} to be sure.
          </div>
        )}
        {leftOut.length > 0 && (
          <div style={{ marginTop: 8, fontSize: 12, color: T.red, lineHeight: 1.45 }}>
            Left out, didn't add up: {leftOut.map((r) => `${r.rate.toFixed(3)} (${r.problems.join(", ")})`).join("; ")}.
          </div>
        )}

        {/* Comp + options */}
        <div style={{ display: "flex", gap: "10px 18px", flexWrap: "wrap", alignItems: "center", marginTop: 12 }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <span style={{ fontSize: 12.5, fontWeight: 700, color: T.text }}>Your comp</span>
            <UnitToggle T={T} pct={comp.mode === "pts"} label="Comp in dollars or points" pctTitle="Points of the loan"
              onChange={(isPct) => setCompAnd(isPct ? { mode: "pts", pts: compPoints(comp, loan), usd: comp.usd } : { mode: "usd", usd: compDollars(comp, loan), pts: comp.pts })} />
            {comp.mode === "pts" ? (
              <CompBox T={T} value={comp.pts} decimals={3} width={70} suffix="pts" aria="Comp in points" onCommit={(v) => setCompAnd({ ...comp, pts: v })} />
            ) : (
              <CompBox T={T} value={comp.usd} decimals={0} width={90} prefix="$" aria="Comp in dollars" onCommit={(v) => setCompAnd({ ...comp, usd: v })} />
            )}
            <span style={{ fontSize: 12, color: T.textTertiary }}>{comp.mode === "pts" ? money(cd) : `${cp.toFixed(3)} pts`}</span>
          </span>
          <button type="button" onClick={() => saveComp(comp)} style={{ background: "none", border: "none", padding: 0, color: T.blue, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: FONT }}>Make this my usual comp</button>
          <span style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
            <select value={keep} onChange={(e) => { setKeep(+e.target.value); setOpt({ keep: +e.target.value }); }} aria-label="How many rates to show"
              style={{ background: T.inputBg, border: `1px solid ${T.inputBorder}`, borderRadius: 9999, padding: "4px 10px", color: T.text, fontSize: 12, fontWeight: 600, fontFamily: FONT }}>
              {KEEP.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            {checked.some((r) => offGrid(r.rate)) && chip(offRates, "Include odd rates (5.999)", () => { setOffRates(!offRates); setOpt({ offRates: !offRates }); })}
          </span>
        </div>

        {/* Preview: lender · comp · borrower */}
        <div style={{ overflowX: "auto", marginTop: 12 }}>
          <table style={{ borderCollapse: "collapse", width: "100%", fontSize: narrow ? 12 : 12.5 }}>
            <thead>
              <tr>{(narrow ? ["Rate", "Lender + comp", "Borrower pays"] : ["Rate", "Lender final", "+ Your comp", "Borrower pays", ""]).map((h, i) => (
                <th key={i} style={{ textAlign: i === 0 ? "left" : "right", padding: "5px 8px", fontFamily: MONO, fontSize: 9.5, letterSpacing: "0.1em", textTransform: "uppercase", color: T.textTertiary, borderBottom: `1px solid ${T.separator}`, fontWeight: 600 }}>{h}</th>
              ))}</tr>
            </thead>
            <tbody>
              {priced.rows.map((r) => {
                const par = priced.par && r.rate === priced.par.rate;
                return (
                  <tr key={r.rate} style={{ background: par ? `${T.blue}10` : "transparent" }}>
                    <td style={{ padding: narrow ? "5px 6px" : "5px 8px", fontWeight: 700, color: T.text, borderBottom: `1px solid ${T.separator}` }}>{r.rate.toFixed(3)}%</td>
                    {narrow ? (
                      <td style={{ padding: "5px 6px", textAlign: "right", color: T.textSecondary, borderBottom: `1px solid ${T.separator}`, whiteSpace: "nowrap" }}>{pts3(r.final)} <span style={{ color: T.textTertiary }}>{pts3(r.comp)}</span></td>
                    ) : (<>
                      <td style={{ padding: "5px 8px", textAlign: "right", color: T.textSecondary, borderBottom: `1px solid ${T.separator}` }}>{pts3(r.final)}</td>
                      <td style={{ padding: "5px 8px", textAlign: "right", color: T.textSecondary, borderBottom: `1px solid ${T.separator}` }}>{pts3(r.comp)}</td>
                    </>)}
                    <td style={{ padding: "5px 8px", textAlign: "right", fontWeight: 700, color: r.pts < 0 ? T.green : T.text, borderBottom: `1px solid ${T.separator}`, whiteSpace: "nowrap" }}>
                      {r.pts < 0 ? `${Math.abs(r.pts).toFixed(3)} credit` : `${r.pts.toFixed(3)} pts`}{narrow && par ? <span style={{ marginLeft: 5, padding: "1px 6px", borderRadius: 9999, background: T.cta || T.blue, color: "#fff", fontSize: 9, fontWeight: 800, letterSpacing: "0.08em" }}>PAR</span> : null}{narrow ? <br /> : " "}<span style={{ fontWeight: 500, color: T.textTertiary }}>{r.pts < 0 ? `${money(Math.abs(r.pts) * loan / 100)} back` : money(r.pts * loan / 100)}</span>
                    </td>
                    {!narrow && <td style={{ padding: "5px 8px", textAlign: "right", borderBottom: `1px solid ${T.separator}` }}>
                      {par && <span style={{ padding: "2px 8px", borderRadius: 9999, background: T.cta || T.blue, color: "#fff", fontSize: 10, fontWeight: 800, letterSpacing: "0.08em" }}>PAR</span>}
                    </td>}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginTop: 12 }}>
          {btn(inMatrix ? "In the matrix" : (rateLadder?.rungs || []).length ? "Update the matrix" : "Put in the matrix", apply, true, !priced.rungs.length || inMatrix)}
          <button type="button" onClick={clear} style={{ background: "none", border: "none", padding: 0, color: T.textTertiary, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: FONT }}>Remove this sheet</button>
          <span style={{ fontSize: 11.5, color: T.textTertiary }}>Replaces the rates in the matrix. Your client sees the rate and the points only.</span>
        </div>
      </>)}
    </div>
  </div>);
}

function CompBox({ T, value, decimals, width, prefix, suffix, aria, onCommit }) {
  const [edit, setEdit] = useState(null);
  const shown = isFinite(+value) ? (+value).toFixed(decimals) : "";
  const commit = () => { if (edit === null) return; const n = parseFloat(String(edit).replace(/[$,]/g, "")); onCommit(isFinite(n) ? n : 0); setEdit(null); };
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
      {prefix && <span style={{ fontSize: 12.5, color: T.textTertiary }}>{prefix}</span>}
      <input aria-label={aria} type="text" inputMode="decimal" value={edit === null ? shown : edit}
        onFocus={() => setEdit(String(value ?? ""))} onChange={(e) => setEdit(e.target.value)} onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
        style={{ width, minHeight: 32, background: T.inputBg, border: `1px solid ${T.inputBorder}`, borderRadius: 8, padding: "5px 8px", color: T.text, fontSize: 13, fontWeight: 700, fontFamily: FONT, textAlign: "right", outline: "none" }} />
      {suffix && <span style={{ fontSize: 11.5, color: T.textTertiary }}>{suffix}</span>}
    </span>
  );
}
