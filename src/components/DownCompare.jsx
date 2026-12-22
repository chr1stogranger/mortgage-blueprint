import React, { useEffect, useMemo, useState } from "react";
import { FONT, MONO } from "../lib/fonts.js";
import TabCard from "./TabCard.jsx";
import { useWidth } from "../lib/useWidth.js";
import { anchorRates, compareDowns, clientText, clientWhy, downLabel, parRung, costWords } from "../lib/downPricing.js";
import { sameRate } from "../lib/rateLock.js";

/* ═══════════════════════════════════════════════════════════════
   WHAT IF THEY PUT LESS DOWN? (Chris 2026-12-21, lib/downPricing.js)
   Every down payment that has its own priced sheet, side by side at one
   rate: points or credit on that loan, P&I, mortgage insurance, cash to
   close, the difference from the most down, and why each one costs what
   it does. Under it, a short text for the client.

   Loan officers only for now. It shows borrower prices only (the comp is
   already in them), never the lender's price or the comp.
   Every figure comes from compareDowns; nothing is worked out here.
   ═══════════════════════════════════════════════════════════════ */

const usd = (v) => (v < 0 ? "−" : "") + "$" + Math.abs(v).toLocaleString("en-US", Number.isInteger(Math.round(v * 100) / 100) ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const usd0 = (v) => (v < 0 ? "−" : "") + "$" + Math.round(Math.abs(v)).toLocaleString("en-US");
const signed = (v, f = usd0) => (Math.abs(v) < 0.5 ? "same" : `${v > 0 ? "+" : "−"}${f(Math.abs(v))}`);
const rate3 = (r) => `${(+r).toFixed(3)}%`;
const ptsWords = (p) => (p == null ? "" : Math.abs(p) < 0.005 ? "par" : p < 0 ? `${Math.abs(p).toFixed(3)} credit` : `${p.toFixed(3)} pts`);

export default function DownCompare({ T, cols, rate, term, miRate, cashAt, limits, first, price, lockLine, pmi, onUse, onText }) {
  const rates = useMemo(() => anchorRates(cols), [cols]);
  const [pick, setPick] = useState(null);
  const inUse = rates.find((r) => sameRate(r, rate));
  const anchor = pick != null && rates.some((r) => sameRate(r, pick)) ? pick : inUse ?? parRung(cols[0]?.rungs)?.rate ?? rates[0];
  const cmp = useMemo(() => (rates.length ? compareDowns({ cols, anchor, term, miRate, cashAt, limits }) : null), [cols, anchor, term, miRate, cashAt, limits, rates.length]);
  const built = useMemo(() => clientText({ cmp, first, price, lockLine, limits }), [cmp, first, price, lockLine, limits]);
  // An edit belongs to the comparison it was typed over; a new rate starts fresh.
  const [edit, setEdit] = useState({ of: "", v: null });
  const text = edit.of === built ? edit.v : null;
  const setText = (v) => setEdit({ of: built, v });
  const [copied, setCopied] = useState(false);
  // What Compare's email can carry: the why lines only. The figures are on
  // the email's board already, so the text below stays a text (Chris 2026-12-22).
  const said = useMemo(() => clientWhy({ cmp, price, lockLine }), [cmp, price, lockLine]);
  useEffect(() => { onText?.(said); }, [said]); // eslint-disable-line react-hooks/exhaustive-deps
  const [ref, w] = useWidth();
  const narrow = w > 0 && w < 620;

  if (!cmp) {
    return (
      <TabCard T={T} title="What if they put less down?" style={{ background: T.card, boxShadow: T.cardShadow, borderRadius: 18, marginBottom: 12 }}>
        <div style={{ padding: 16, fontSize: 13, color: T.textSecondary, fontFamily: FONT, lineHeight: 1.5 }}>The sheets for these down payments share no rate, so there is nothing to line up. Paste sheets that cover the same rates.</div>
      </TabCard>
    );
  }
  const { rows, base } = cmp;
  const copy = async () => { try { await navigator.clipboard.writeText(text ?? built); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* clipboard blocked: the box is selectable */ } };
  const cell = { padding: "7px 10px", textAlign: "right", borderBottom: `1px solid ${T.separator}`, fontSize: 13, color: T.text, whiteSpace: "nowrap" };
  const head = { ...cell, fontFamily: MONO, fontSize: 9.5, letterSpacing: "0.1em", textTransform: "uppercase", color: T.textTertiary, fontWeight: 600 };
  const sub = { display: "block", fontSize: 11, fontWeight: 500, color: T.textTertiary };
  const diff = (v) => <span style={{ ...sub, color: Math.abs(v) < 0.5 ? T.textTertiary : v > 0 ? T.orange : T.green, fontWeight: 600 }}>{signed(v)}</span>;
  const lines = [
    ["Loan", (x) => <><b>{usd0(x.loan)}</b><span style={{ ...sub, whiteSpace: "normal", lineHeight: 1.35, marginTop: 2 }}>{[x.cls, x.product].filter(Boolean).join(" · ") || "\u00a0"}</span></>],
    [`Cost at ${rate3(anchor)}`, (x) => (x.usd == null ? <span style={{ color: T.textTertiary }}>not on this sheet</span>
      : <><b style={{ color: x.usd < -49 ? T.green : T.text }}>{Math.abs(x.usd) < 50 ? "No points" : x.usd < 0 ? `${usd(-x.usd)} credit` : usd(x.usd)}</b><span style={sub}>{ptsWords(x.pts)}</span>{!x.base && x.dUsd != null && diff(x.dUsd)}</>)],
    ["Principal & interest", (x) => <b>{usd(x.pi)}</b>],
    ["Mortgage insurance", (x) => (x.mi > 0 ? <><b>{usd(x.mi)}</b><span style={sub}>{x.miPct.toFixed(2)}% a year</span></> : <span style={{ color: T.textTertiary }}>none</span>)],
    ["P&I + insurance", (x) => <><b>{usd(x.total)}</b>{!x.base && diff(x.dTotal)}</>],
    ...(rows.some((x) => x.cash != null) ? [["Cash to close", (x) => (x.cash == null ? "" : <><b>{usd0(x.cash)}</b>{!x.base && x.dCash != null && diff(x.dCash)}</>)]] : []),
    ["Closest to no points", (x) => (x.par ? <><b>{rate3(x.par.rate)}</b><span style={sub}>{costWords(x.par.usd)}</span></> : "")],
  ];
  const chip = (on) => ({ border: `1px solid ${on ? T.blue : T.inputBorder}`, background: on ? T.blue : "transparent", color: on ? "#fff" : T.textSecondary, borderRadius: 9999, padding: "5px 12px", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: FONT, whiteSpace: "nowrap", minHeight: 30 });
  const colHead = (x) => <>{downLabel(x.down)}{x.base && <span style={{ ...sub, fontFamily: FONT, letterSpacing: 0, textTransform: "none" }}>compared against</span>}</>;

  return (
    <TabCard T={T} title="What if they put less down?" figure={narrow ? undefined : `${rows.length} down payments`} style={{ background: T.card, boxShadow: T.cardShadow, borderRadius: 18, marginBottom: 12 }}>
      <div ref={ref} style={{ padding: narrow ? 12 : 16, fontFamily: FONT }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 10 }}>
          <span style={{ fontFamily: MONO, fontSize: 9.5, letterSpacing: "0.14em", fontWeight: 700, color: T.orange, border: `1px solid ${T.orange}66`, borderRadius: 9999, padding: "2px 8px" }}>LOAN OFFICERS ONLY</span>
          <span style={{ fontSize: 12.5, color: T.textSecondary }}>Same rate, each down payment on its own sheet:</span>
          <span role="group" aria-label="Rate to compare at" style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
            {rates.map((r) => <button key={r} type="button" aria-pressed={sameRate(r, anchor)} style={chip(sameRate(r, anchor))} onClick={() => setPick(r)}>{rate3(r)}</button>)}
          </span>
        </div>

        {narrow ? rows.map((x) => (
          <div key={x.down} style={{ border: `1px solid ${T.cardBorder}`, borderRadius: 12, padding: "10px 12px", marginBottom: 8 }}>
            <div style={{ fontSize: 14, fontWeight: 800, color: T.text, marginBottom: 4 }}>{downLabel(x.down)}{x.base && <span style={{ fontSize: 11, fontWeight: 600, color: T.textTertiary }}> · compared against</span>}</div>
            {lines.map(([label, draw]) => (
              <div key={label} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "5px 0", borderTop: `1px solid ${T.separator}`, fontSize: 13, color: T.text }}>
                <span style={{ color: T.textSecondary }}>{label}</span><span style={{ textAlign: "right" }}>{draw(x)}</span>
              </div>
            ))}
            {!x.base && x.why && <div style={{ fontSize: 12, color: T.textSecondary, lineHeight: 1.45, marginTop: 6 }}>{x.why}</div>}
          </div>
        )) : (
          <div style={{ overflowX: "auto" }}>
            {/* Equal columns, and the lender's product name wraps: every down payment on one screen (Chris 2026-12-22). */}
            <table style={{ borderCollapse: "collapse", width: "100%", tableLayout: "fixed", minWidth: 150 + rows.length * 130 }}>
              <thead><tr><th style={{ ...head, textAlign: "left", width: 150 }} />{rows.map((x) => <th key={x.down} style={{ ...head, color: x.base ? T.text : T.textTertiary, verticalAlign: "bottom" }}>{colHead(x)}</th>)}</tr></thead>
              <tbody>
                {lines.map(([label, draw]) => (
                  <tr key={label}><td style={{ ...cell, textAlign: "left", color: T.textSecondary, fontSize: 12.5 }}>{label}</td>{rows.map((x) => <td key={x.down} style={{ ...cell, verticalAlign: "top", background: x.base ? `${T.blue}0c` : "transparent" }}>{draw(x)}</td>)}</tr>
                ))}
                {onUse && <tr><td style={{ ...cell, borderBottom: "none" }} />{rows.map((x) => <td key={x.down} style={{ ...cell, borderBottom: "none" }}><button type="button" onClick={() => onUse(x, anchor)} style={{ background: "none", border: "none", padding: 0, color: T.blue, fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: FONT }}>Use {downLabel(x.down)}</button></td>)}</tr>}
              </tbody>
            </table>
          </div>
        )}

        {!narrow && (
          <div style={{ marginTop: 10 }}>
            {rows.filter((x) => !x.base && x.why).map((x) => (
              <div key={x.down} style={{ display: "flex", gap: 10, fontSize: 12.5, lineHeight: 1.5, color: T.textSecondary, padding: "3px 0" }}>
                <b style={{ color: T.text, minWidth: 74, flex: "none" }}>{downLabel(x.down)}</b><span>{x.why}</span>
              </div>
            ))}
          </div>
        )}

        <div style={{ fontSize: 11.5, color: T.textTertiary, lineHeight: 1.5, marginTop: 8 }}>
          Dollars are on each down payment's own loan. Differences are against {downLabel(base.down)}. {rows.some((x) => x.cash != null) ? "Cash to close moves the down payment, the points or credit, prepaid interest and a percent-based origination fee; title and escrow fees are held where they are. " : ""}
          {rows.some((x) => x.mi > 0) && pmi ? <>Mortgage insurance is from {pmi.source === "uwm" ? "UWM's rate card" : "the Radian card"}.{pmi.source !== "uwm" && pmi.setSource ? <> <button type="button" onClick={() => pmi.setSource("uwm")} style={{ background: "none", border: "none", padding: 0, color: T.blue, fontSize: 11.5, fontWeight: 700, cursor: "pointer", fontFamily: FONT }}>Use UWM's card on this scenario</button></> : null}</> : null}
        </div>

        {built && (
          <div style={{ marginTop: 14, borderTop: `1px solid ${T.separator}`, paddingTop: 12 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 6 }}>
              <span style={{ fontSize: 13.5, fontWeight: 700, color: T.text }}>A text for {first || "your client"}</span>
              <span style={{ flex: 1 }} />
              {text != null && <button type="button" onClick={() => setText(null)} style={{ background: "none", border: "none", padding: 0, color: T.textTertiary, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: FONT }}>Back to the written one</button>}
              <button type="button" onClick={copy} style={{ border: `1px solid ${T.blue}`, background: T.cta || T.blue, color: "#fff", borderRadius: 9999, padding: "6px 16px", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: FONT, minHeight: 32 }}>{copied ? "Copied" : "Copy"}</button>
            </div>
            <textarea aria-label="Text for the client" value={text ?? built} onChange={(e) => setText(e.target.value)} rows={narrow ? 14 : 9}
              style={{ width: "100%", boxSizing: "border-box", resize: "vertical", background: T.inputBg, border: `1px solid ${T.inputBorder}`, borderRadius: 12, padding: "10px 12px", color: T.text, fontSize: 13, lineHeight: 1.5, fontFamily: FONT, outline: "none" }} />
          </div>
        )}
      </div>
    </TabCard>
  );
}
