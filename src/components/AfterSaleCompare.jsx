import React, { useState } from "react";
import { FONT, MONO } from "../lib/fonts.js";
import { blueFill } from "../lib/onColor.js";
import { useWidth } from "../lib/useWidth.js";
import { afterSaleSentence } from "../lib/afterSale.js";
import { Seg } from "./SaleAfterCard.jsx";

/* Compare's "After the sale" block (Chris 2026-12-04, picked from the mockup
   in .claude/mockups/buy-sell-refi-in-compare.html, option B).

   Buy → Sell → After across the top, the way the old Workspace tab laid it
   out, then the short version and a table: At closing | Refinance | Recast.
   It is a view of the open scenario: every figure is `calc.afterSale`
   (lib/afterSale.js). It shows only while Seller Net says the old home sells
   after closing; the split is set there, never here. */

const rateText = (r) => `${Number(r).toFixed(3).replace(/0+$/, "").replace(/\.$/, "")}%`;
const pctText = (x) => `${(x * 100).toFixed(x * 100 % 1 > 0.05 && x * 100 % 1 < 0.95 ? 1 : 0)}%`;

export default function AfterSaleCompare({ T, isDesktop, fmt, v, salesPrice, privacy, openSellerNet }) {
  const [ref, width] = useWidth();
  const [pick, setPick] = useState(null); // narrow screens show one "after" column
  if (!v) return null;

  const across = width >= 760;
  const narrow = width > 0 && width < 560;
  const hasBoth = !!v.recast && !v.paidOff;
  const shown = pick || v.better;
  const afterKeys = !v.recast ? ["refi"] : narrow ? [shown === "recast" ? "recast" : "refi"] : ["refi", "recast"];
  const keys = ["closing", ...afterKeys];
  const C = { closing: v.closing, refi: v.refi, recast: v.recast };
  const rate = (r) => (privacy ? "•.••%" : rateText(r));
  const less = (k) => Math.round(v.closing.total) - Math.round(C[k].total);
  const bestOf = (get) => (hasBoth && afterKeys.length > 1 ? (get(v.refi) <= get(v.recast) ? "refi" : "recast") : null);
  const lead = v.better === "recast" && v.recast ? "recast" : "refi";
  const leadName = lead === "recast" ? "Recast" : "Refinance";

  const overline = { fontFamily: MONO, fontSize: 10, fontWeight: 600, letterSpacing: "0.15em", textTransform: "uppercase", color: T.textTertiary };
  const card = { background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 14, boxShadow: T.cardShadow };
  const stepBox = { ...card, padding: "14px 16px", minWidth: 0 };
  const stepBig = { fontSize: isDesktop ? 26 : 22, fontWeight: 800, fontFamily: FONT, letterSpacing: "-0.03em", lineHeight: 1.2, margin: "6px 0 6px" };
  const num = (n, bg) => <span style={{ width: 20, height: 20, borderRadius: 10, background: bg, color: "#fff", font: `700 11px ${FONT}`, display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{n}</span>;
  const kv = (label, value, color, first) => (
    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13, padding: "5px 0", borderTop: first ? "none" : `1px dashed ${T.separator}` }}>
      <span style={{ color: T.textSecondary }}>{label}</span><b style={{ fontWeight: 700, color: color || T.text, textAlign: "right" }}>{value}</b>
    </div>
  );
  const arrow = (
    <div aria-hidden="true" style={{ display: "flex", alignItems: "center", justifyContent: "center", color: T.textTertiary, padding: across ? 0 : "2px 0" }}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ transform: across ? "none" : "rotate(90deg)" }}><path d="M5 12h14M13 6l6 6-6 6" /></svg>
    </div>
  );
  const head = {
    closing: [v.closing.old ? "Both homes" : "As it closes", "At closing", null],
    refi: ["After the sale", "Refinance", `New ${Math.round(v.refi.termMonths / 12)}-year loan`],
    recast: ["After the sale", "Recast", "Same loan, same payoff date"],
  };
  const tiny = (text, color) => <span style={{ display: "block", fontSize: 11.5, fontWeight: color ? 700 : 500, color: color || T.textTertiary }}>{text}</span>;
  const costCell = (k) => k === "closing" ? "—" : C[k].cost == null
    ? <span style={{ color: T.textTertiary, fontWeight: 500 }}>Not entered</span>
    : <>{fmt(C[k].cost)}{tiny(k === "refi" ? "rolled into the loan" : "servicer fee, paid in cash")}</>;

  const rows = [
    { label: "Loan", cell: (k) => k !== "closing" && v.paidOff ? "Paid off" : <>{fmt(C[k].loan)}{k === "refi" && C[k].cost != null && !v.paidOff && tiny(`incl. ${fmt(C[k].cost)} costs`)}</> },
    { label: "Rate", cell: (k) => (k !== "closing" && v.paidOff ? "—" : rate(C[k].rate)) },
    { label: "Principal & interest", cell: (k) => fmt(C[k].pi), best: bestOf((c) => c.pi) },
    ...(v.closing.mi > 0 ? [{ label: "Mortgage insurance", cell: (k) => <>{fmt(C[k].mi)}{k === "recast" && v.recast.mi === 0 && !v.paidOff && tiny("once the servicer removes it")}</> }] : []),
    { label: "Taxes, insurance & HOA", cell: () => fmt(v.other) },
    ...(v.closing.old ? [{ label: "Old home payment", cell: (k) => (k === "closing" ? <>{fmt(v.closing.old)}{tiny("until it sells")}</> : fmt(0)) }] : []),
    { label: "Total each month", total: true, best: bestOf((c) => c.total), cell: (k) => <>{fmt(C[k].total)}{k !== "closing" && less(k) > 0 && tiny(`${fmt(less(k))} less`, T.green)}</> },
    { label: "Loan to value", cell: (k) => (privacy ? "••%" : k !== "closing" && v.paidOff ? "0%" : pctText(C[k].ltv)) },
    { label: "Cost to do it", cell: costCell },
    ...(v.keep + v.leftover > 0 ? [{ label: "Cash you keep", cell: (k) => (k === "closing" ? "—" : fmt(v.keep + v.leftover)) }] : []),
    ...(v.extra > 0 ? [{ label: "Added from savings", cell: (k) => (k === "closing" ? "—" : fmt(v.extra)) }] : []),
  ];
  const td = { textAlign: "right", padding: narrow ? "9px 8px" : "10px 14px", borderBottom: `1px solid ${T.separator}`, fontSize: narrow ? 13 : 14, fontFamily: FONT, verticalAlign: "top" };
  const sentence = afterSaleSentence(v, fmt);

  return (
    <div ref={ref} style={{ marginTop: 20, display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, padding: isDesktop ? "11px 16px" : "10px 14px", borderRadius: 12, background: blueFill(T, `linear-gradient(90deg, ${T.blue}, ${T.accentDeep})`), color: "#fff", fontFamily: FONT, fontWeight: 700, fontSize: 15, boxShadow: `0 8px 18px -10px ${T.accentDeep}b3` }}>
        <span style={{ width: 5, height: 5, borderRadius: 9, background: "currentColor", opacity: 0.75 }} />Buy, sell, then pay down
        {!narrow && <span style={{ fontFamily: MONO, fontSize: 10, letterSpacing: "0.15em", textTransform: "uppercase", opacity: 0.8, fontWeight: 600 }}>this option</span>}
        {openSellerNet && <button type="button" onClick={openSellerNet} style={{ marginLeft: "auto", font: `600 12px ${FONT}`, color: "#fff", background: "rgba(255,255,255,0.16)", border: "1px solid rgba(255,255,255,0.38)", borderRadius: 9999, padding: "5px 12px", cursor: "pointer", whiteSpace: "nowrap" }}>Change the split</button>}
      </div>

      {/* Buy → Sell → After */}
      <div style={{ display: "grid", gridTemplateColumns: across ? "minmax(0, 1fr) 28px minmax(0, 1fr) 28px minmax(0, 1.25fr)" : "minmax(0, 1fr)", alignItems: "stretch" }}>
        <div style={stepBox}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 700, fontFamily: FONT }}>{num(1, T.banner || T.blue)}Buy</div>
          <div style={stepBig}>{fmt(salesPrice)}</div>
          {kv("Loan", <>{fmt(v.closing.loan)} · {rate(v.closing.rate)}</>, null, true)}
          {kv("New home payment", fmt(v.closing.home))}
          {v.closing.old ? kv("Plus the old home", fmt(v.closing.old)) : null}
        </div>
        {arrow}
        <div style={stepBox}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 700, fontFamily: FONT }}>{num(2, T.banner || T.blue)}Sell the old home</div>
          <div style={stepBig}>{fmt(v.net)}</div>
          {kv("Net after tax", v.monthsSet ? `month ${v.months}` : "after closing", null, true)}
          {kv("To the new loan", fmt(v.apply), T.blue)}
          {kv(v.extra > 0 ? "Added from savings" : "You keep", fmt(v.extra > 0 ? v.extra : v.keep), T.green)}
        </div>
        {arrow}
        <div style={{ ...stepBox, borderColor: T.blue, background: T.subFoot ? `linear-gradient(180deg, ${T.subFoot}, ${T.card} 70%), ${T.card}` : T.card }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, fontWeight: 700, fontFamily: FONT }}>{num(3, T.blue)}After the sale{v.paidOff ? "" : ` · ${leadName}`}</div>
          <div style={{ ...stepBig, display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 10px" }}>
            {v.paidOff ? "Paid off" : fmt(C[lead].total)}
            {!v.paidOff && less(lead) > 0 && <span style={{ font: `700 12px ${FONT}`, letterSpacing: 0, color: T.green, background: `${T.green}1c`, borderRadius: 9999, padding: "3px 10px" }}>{fmt(less(lead))} less a month</span>}
          </div>
          {kv("New loan", v.paidOff ? fmt(0) : <>{fmt(C[lead].loan)} · {rate(C[lead].rate)}</>, null, true)}
          {kv("Loan to value", privacy ? "••%" : v.paidOff ? "0%" : pctText(C[lead].ltv))}
          {v.paidOff ? kv("Left over", fmt(v.leftover), T.green) : kv("Cost to do it", C[lead].cost == null ? "Not entered" : fmt(C[lead].cost))}
        </div>
      </div>

      {sentence.length > 0 && (
        <div style={{ background: T.glass, WebkitBackdropFilter: "blur(14px)", backdropFilter: "blur(14px)", border: `1px solid ${T.glassBorder}`, borderRadius: 14, boxShadow: T.glassShadow, padding: isDesktop ? "14px 18px" : "14px 16px" }}>
          <div style={{ fontSize: 11, letterSpacing: 1, textTransform: "uppercase", color: T.textTertiary, fontWeight: 700, fontFamily: FONT }}>The short version</div>
          <p style={{ margin: "6px 0 0", fontSize: isDesktop ? 15 : 14, lineHeight: 1.5, fontWeight: 500, color: T.text, fontFamily: FONT, textWrap: "pretty" }}>
            {sentence.map((p, i) => <span key={i} style={p.c ? { color: T[p.c], fontWeight: 700 } : p.b ? { fontWeight: 700 } : null}>{p.t}</span>)}
          </p>
        </div>
      )}

      <div style={{ ...card, padding: narrow ? "10px 8px 4px" : "8px 10px 6px" }}>
        {narrow && v.recast && (
          <div style={{ textAlign: "center", margin: "4px 0 8px" }}>
            <Seg T={T} label="Which way to use the proceeds" value={afterKeys[0]} onChange={setPick} options={[["refi", "Refinance"], ["recast", "Recast"]]} />
          </div>
        )}
        <table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed" }}>
          <thead>
            <tr>
              <th style={{ ...td, width: narrow ? "34%" : "26%", borderBottom: `2px solid ${T.banner || T.text}` }} />
              {keys.map((k) => (
                <th key={k} scope="col" style={{ ...td, verticalAlign: "bottom", fontWeight: 400, borderBottom: `2px solid ${T.banner || T.text}` }}>
                  <span style={{ display: "inline-block", fontFamily: MONO, fontSize: 9.5, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", borderRadius: 9999, padding: "2px 8px", marginBottom: 4, whiteSpace: "nowrap", background: k === "closing" ? T.pillBg : `${T.blue}1c`, color: k === "closing" ? T.textSecondary : T.blue }}>{head[k][0]}</span>
                  <div style={{ fontWeight: 800, fontSize: narrow ? 13 : 15, color: T.text }}>{head[k][1]}</div>
                  {head[k][2] && !narrow && <div style={{ fontSize: 12, color: T.textTertiary }}>{head[k][2]}</div>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.label} style={r.total ? { background: T.subFoot } : null}>
                <th scope="row" style={{ ...td, textAlign: "left", fontWeight: r.total ? 700 : 500, color: r.total ? T.text : T.textSecondary, borderBottom: i === rows.length - 1 ? "none" : td.borderBottom }}>{r.label}</th>
                {keys.map((k) => (
                  <td key={k} style={{ ...td, fontWeight: r.total || r.best === k ? 800 : 600, fontSize: r.total ? (narrow ? 14 : 16) : td.fontSize, color: r.best === k ? T.green : T.text, borderBottom: i === rows.length - 1 ? "none" : td.borderBottom }}>{r.cell(k)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ fontSize: 12, lineHeight: 1.5, color: T.textTertiary, fontFamily: FONT }}>
        Estimates, not a loan offer. The refinance is priced at {v.refi.rateFrom === "typed" ? "the rate typed in Seller Net" : v.refi.rateFrom === "market" ? "today's published rate" : "the purchase rate, until one is typed in Seller Net"}.
        {v.recast ? " A recast keeps the loan and its rate; whether one is offered, and the fee, is up to the servicer." : " This loan type cannot be recast."}
      </div>
    </div>
  );
}
