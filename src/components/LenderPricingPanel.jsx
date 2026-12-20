import React, { useEffect, useMemo, useRef, useState } from "react";
import { FONT, MONO } from "../lib/fonts.js";
import { apiUrl } from "../apiBase";
import { CompHideButton } from "./CompHide.jsx";
import UnitToggle from "./UnitToggle.jsx";
import { useWidth } from "../lib/useWidth.js";
import { toBase64, shrinkPhoto } from "../lib/useTaxBill.js";
import {
  parsePricingText, rowsFromReading, checkRows, priceForBorrower, compDollars, compPoints,
  compSettled, lenderPaid, loadComp, saveComp, offGrid,
} from "../lib/lenderPricing.js";
import { useLenderSheet } from "../lib/useLenderSheet.js";

/* ═══════════════════════════════════════════════════════════════
   LENDER PRICING — paste the lender's rate table, add your comp
   (Chris 2026-12-15). Loan officers only; the borrower never gets
   this panel, the sheet or the comp.

   Paste the copied table (read by code), or paste / drop a screenshot
   (read by api/pricing-read.js, then checked row by row). Final Price
   + comp = what the borrower pays at each rate, and only that goes into
   the matrix (`rateLadder.rungs`). The sheet and the comp are saved on the
   file for the book's loan officers (lib/useLenderSheet.js), never on the
   scenario.

   A sheet fills the matrix by itself (Chris 2026-12-17: Peter's was read and
   never put in, and nobody knew) when the matrix is empty or estimated and
   the comp is settled. Otherwise an orange line on top says it is not in yet.
   ═══════════════════════════════════════════════════════════════ */

const money = (v) => (v < 0 ? "−" : "") + "$" + Math.round(Math.abs(v)).toLocaleString("en-US");
const pts3 = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(3);
const usDate = (iso) => { const m = String(iso || "").match(/(\d{4})-(\d{2})-(\d{2})/); return m ? `${+m[2]}/${+m[3]}/${m[1]}` : ""; };
const KEEP = [[4, "4 either side of par"], [6, "6 either side of par"], [8, "8 either side of par"], [0, "Every rate"]];
const noteBox = (c) => ({ marginTop: 8, padding: "8px 10px", borderRadius: 10, background: `${c}14`, color: c, fontSize: 12, fontWeight: 600, lineHeight: 1.45 });
const READ_WHY = {
  not_sheet: "That picture doesn't look like a rate table.", unclear: "The picture was too hard to read. Try a sharper screenshot, or copy the table as text.",
  file: "That file can't be read. Use a PNG or JPG screenshot.", busy: "The reader is busy. Try again in a minute, or copy the table as text.",
  off: "The screenshot reader isn't switched on. Copy the table as text instead.", error: "The reader didn't answer. Try again, or copy the table as text.",
};

export default function LenderPricingPanel({ T, loan, term, sheetId, rateLadder, setRateLadder, openTick = 0 }) {
  const saved = useLenderSheet(sheetId);
  const { sheet, where } = saved;
  const [usual, setUsual] = useState(loadComp);       // before there is a sheet
  const comp = sheet?.comp || usual, keep = sheet?.keep ?? 6, offRates = !!sheet?.offRates;
  const [openPick, setOpen] = useState(openTick ? true : null); // null: open while there is no sheet
  const open = openPick ?? !sheet;
  const [status, setStatus] = useState({ kind: "idle" });
  const [text, setText] = useState("");
  const [drag, setDrag] = useState(false);
  const fileRef = useRef(null);
  // A phone or a narrow card: lender and comp fold into one column so
  // "Borrower pays" is never pushed off the edge.
  const [boxRef, boxW] = useWidth();
  const narrow = boxW > 0 && boxW < 520;

  // Another scenario, another sheet.
  const idRef = useRef(sheetId);
  useEffect(() => {
    if (idRef.current === sheetId) return;
    idRef.current = sheetId;
    setUsual(loadComp()); setOpen(null); setStatus({ kind: "idle" }); setText("");
  }, [sheetId]);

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

  const intoMatrix = (rungs, asOf) => setRateLadder({ ...(rateLadder || {}), rungs, baseAuto: true, baseIdx: 0, estimated: false, asOf: asOf || rateLadder?.asOf || "" });
  // A matrix that shows this sheet follows its comp and options. Other real
  // pricing already in there is replaced by a tap, never by itself.
  const fillable = !(rateLadder?.rungs || []).length || !!rateLadder?.estimated;
  const fill = (s, follow) => {
    if (!(fillable || follow) || !compSettled(s.comp, loan)) return;
    const { rungs } = priceForBorrower(checkRows(s.rows, { loan: s.sheetLoan || loan, termYears: term || 30 }), { comp: s.comp, loan, keep: s.keep ?? 6, offRates: !!s.offRates });
    if (rungs.length) intoMatrix(rungs, s.asOf);
  };
  const take = (parsed, source) => {
    if (!parsed.rows.length) { setStatus({ kind: "bad", msg: "No rate rows found. Copy the whole table, rate column first, or drop a screenshot of it." }); return; }
    const s = { ...parsed, source, comp, keep, offRates };
    saved.replace(s); fill(s); setOpen(true); setText(""); setStatus({ kind: "idle" });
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

  const setOpt = (patch) => { if (!sheet) return; const s = { ...sheet, ...patch }; saved.save(s); fill(s, inMatrix); };
  const setCompAnd = (c) => { if (!sheet) { setUsual(c); return; } const s = { ...sheet, comp: c }; saved.save(s); fill(s, inMatrix); };
  const apply = () => { if (priced.rungs.length) { intoMatrix(priced.rungs, sheet?.asOf); setOpen(false); } };
  const clear = () => { saved.save(null); setOpen(null); };

  const cp = compPoints(comp, loan), cd = compDollars(comp, loan), byLender = lenderPaid(comp);
  const shared = where === "file" && !saved.mine;
  const chip = (on, label, onClick) => (
    <button type="button" onClick={onClick} aria-pressed={on} style={{ border: `1px solid ${on ? T.blue : T.inputBorder}`, background: on ? `${T.blue}18` : "transparent", color: on ? T.blue : T.textSecondary, borderRadius: 9999, padding: "4px 11px", fontSize: 11.5, fontWeight: 700, cursor: "pointer", fontFamily: FONT, whiteSpace: "nowrap" }}>{label}</button>
  );
  const btn = (label, onClick, primary, disabled) => (
    <button type="button" onClick={onClick} disabled={disabled} style={{ border: `1px solid ${T.blue}`, background: primary ? (T.cta || T.blue) : "transparent", color: primary ? "#fff" : T.blue, borderRadius: 9999, padding: "6px 14px", fontSize: 12, fontWeight: 700, cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.5 : 1, fontFamily: FONT, whiteSpace: "nowrap" }}>{label}</button>
  );
  const tag = <span style={{ fontFamily: MONO, fontSize: 9.5, letterSpacing: "0.14em", fontWeight: 700, color: T.orange, border: `1px solid ${T.orange}66`, borderRadius: 9999, padding: "2px 8px", whiteSpace: "nowrap" }}>{shared ? "LOAN OFFICERS ONLY" : "ONLY YOU"}</span>;
  const hideBtn = <CompHideButton T={T} />;
  const when = saved.at ? new Date(saved.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";
  const anyChecked = checked.some((r) => r.checked);
  const compLine = byLender ? `lender paid comp ${cp.toFixed(3)} pts (${money(cd)}), in the price` : `comp ${cp.toFixed(3)} pts (${money(cd)})`;
  const sheetLine = sheet ? [sheet.lender, sheet.product, sheet.asOf ? `effective ${usDate(sheet.asOf)}` : "", sheetLoan ? `${money(sheetLoan)} loan` : ""].filter(Boolean).join(" · ") : "";

  if (where === "loading") return <div ref={boxRef} style={{ fontSize: 12.5, color: T.textTertiary, fontFamily: FONT, padding: "4px 0 10px" }}>Looking for a saved rate sheet…</div>;

  /* ── Closed: one line under the matrix header ── */
  if (!open && sheet) {
    return (<div ref={boxRef}>
      <div className="bp-lp-line" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "9px 12px", borderRadius: 12, background: T.pillBg, border: `1px solid ${T.cardBorder}`, marginBottom: 10, fontFamily: FONT }}>
        {tag}
        <span style={{ fontSize: 12.5, color: T.textSecondary, flex: "1 1 240px", minWidth: 0 }}>
          <b style={{ color: T.text }}>Lender pricing</b> {sheetLine ? `· ${sheetLine}` : ""} · {compLine}{shared && saved.by ? ` · ${saved.by}, ${when}` : ""}{inMatrix ? "" : <span style={{ color: T.orange }}> · not what the matrix shows</span>}
        </span>
        <span style={{ display: "inline-flex", gap: 8 }}>{hideBtn}{btn("Edit or replace", () => setOpen(true), !inMatrix)}</span>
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
        The lender's Final Price plus your comp is what the borrower pays at each rate. Only that goes into the matrix. {shared ? "The sheet and the comp are saved on this file for the loan officers in this book" : "The sheet and your comp stay on this device"}, and the client never sees them.
      </div>

      {saved.note && <div role="status" style={{ ...noteBox(T.orange), marginTop: 0, marginBottom: 10 }}>{saved.note}</div>}
      {saved.mine && where === "file" && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 10, fontSize: 12.5, color: T.textSecondary }}>
          <span style={{ flex: "1 1 240px" }}>This sheet is on your device only. Sharing it lets the other loan officers in this book see and change it, comp included.</span>
          {btn("Share with the loan officers", saved.share, true)}
        </div>
      )}
      {sheet && !inMatrix && priced.rungs.length > 0 && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 10, padding: "9px 12px", borderRadius: 10, border: `1px solid ${T.orange}66`, background: `${T.orange}10` }}>
          <span style={{ flex: "1 1 240px", fontSize: 12.5, fontWeight: 600, color: T.text, lineHeight: 1.45 }}>
            {compSettled(comp, loan) ? "These rates are not in the matrix yet." : "These rates are not in the matrix yet. Set the comp below first, or mark it lender paid."}
          </span>
          {btn("Put in the matrix", apply, true)}
        </div>
      )}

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
          {shared && saved.by ? ` · saved by ${saved.by}, ${when}` : ""}
          {sheet.source === "screenshot" && <span style={{ color: anyChecked ? T.textTertiary : T.orange }}> · read by software, {anyChecked ? <>rows checked against their own dollar amount and P&amp;I</> : "with no dollar amounts to check it against: compare it to the sheet"}</span>}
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
            <span style={{ fontSize: 12.5, fontWeight: 700, color: T.text }}>Comp</span>
            <UnitToggle T={T} pct={comp.mode === "pts"} label="Comp in dollars or points" pctTitle="Points of the loan"
              onChange={(isPct) => setCompAnd(isPct ? { ...comp, mode: "pts", pts: compPoints(comp, loan) } : { ...comp, mode: "usd", usd: compDollars(comp, loan) })} />
            {comp.mode === "pts" ? (
              <CompBox T={T} value={comp.pts} decimals={3} width={70} suffix="pts" aria="Comp in points" onCommit={(v) => setCompAnd({ ...comp, pts: v })} />
            ) : (
              <CompBox T={T} value={comp.usd} decimals={0} width={90} prefix="$" aria="Comp in dollars" onCommit={(v) => setCompAnd({ ...comp, usd: v })} />
            )}
            <span style={{ fontSize: 12, color: T.textTertiary }}>{comp.mode === "pts" ? money(cd) : `${cp.toFixed(3)} pts`}</span>
          </span>
          <span role="group" aria-label="Who pays the comp" style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
            {chip(!byLender, "Add to the price", () => setCompAnd({ ...comp, paidBy: "borrower" }))}
            {chip(byLender, "Lender paid", () => setCompAnd({ ...comp, paidBy: "lender" }))}
          </span>
          <button type="button" onClick={() => saveComp(comp)} style={{ background: "none", border: "none", padding: 0, color: T.blue, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: FONT }}>Make this my usual comp</button>
          <span style={{ display: "inline-flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
            <select value={keep} onChange={(e) => setOpt({ keep: +e.target.value })} aria-label="How many rates to show"
              style={{ background: T.inputBg, border: `1px solid ${T.inputBorder}`, borderRadius: 9999, padding: "4px 10px", color: T.text, fontSize: 12, fontWeight: 600, fontFamily: FONT }}>
              {KEEP.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
            {checked.some((r) => offGrid(r.rate)) && chip(offRates, "Include odd rates (5.999)", () => setOpt({ offRates: !offRates }))}
          </span>
        </div>

        {byLender && <div style={{ fontSize: 12, color: T.textSecondary, marginTop: 8, lineHeight: 1.45 }}>The lender pays the comp out of its price, so nothing is added: the borrower's price is the sheet's price. If the lender priced this sheet before comp, pick Add to the price.</div>}

        {/* Preview: lender · comp · borrower */}
        <div style={{ overflowX: "auto", marginTop: 12 }}>
          <table style={{ borderCollapse: "collapse", width: "100%", fontSize: narrow ? 12 : 12.5 }}>
            <thead>
              <tr>{(narrow ? ["Rate", byLender ? "Lender" : "Lender + comp", "Borrower pays"] : ["Rate", "Lender final", byLender ? "Comp" : "+ Comp", "Borrower pays", ""]).map((h, i) => (
                <th key={i} style={{ textAlign: i === 0 ? "left" : "right", padding: "5px 8px", fontFamily: MONO, fontSize: 9.5, letterSpacing: "0.1em", textTransform: "uppercase", color: T.textTertiary, borderBottom: `1px solid ${T.separator}`, fontWeight: 600 }}>{h}</th>
              ))}</tr>
            </thead>
            <tbody>
              {priced.rows.map((r) => {
                const par = priced.par && r.rate === priced.par.rate;
                return (
                  <tr key={r.rate} style={{ background: par ? `${T.blue}10` : "transparent" }}>
                    <td style={{ textAlign: "left", padding: narrow ? "5px 6px" : "5px 8px", fontWeight: 700, color: T.text, borderBottom: `1px solid ${T.separator}` }}>{r.rate.toFixed(3)}%</td>
                    {narrow ? (
                      <td style={{ padding: "5px 6px", textAlign: "right", color: T.textSecondary, borderBottom: `1px solid ${T.separator}`, whiteSpace: "nowrap" }}>{pts3(r.final)} {!byLender && <span style={{ color: T.textTertiary }}>{pts3(r.comp)}</span>}</td>
                    ) : (<>
                      <td style={{ padding: "5px 8px", textAlign: "right", color: T.textSecondary, borderBottom: `1px solid ${T.separator}` }}>{pts3(r.final)}</td>
                      <td style={{ padding: "5px 8px", textAlign: "right", color: T.textSecondary, borderBottom: `1px solid ${T.separator}` }}>{byLender ? "in the price" : pts3(r.comp)}</td>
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
