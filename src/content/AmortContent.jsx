import { FONT } from "../lib/fonts.js";
import React, { useState, useRef, useLayoutEffect } from "react";
import { useSharedOpen } from "../lib/sharedOpen.js";
import EquityCharts from "../components/EquityCharts.jsx";
import { useTween } from "../lib/useTween.js";
import { devCheckProps } from "../lib/devPropCheck.js";


// How many monthly rows a phone shows before the user taps "Show all".
// Desktop shows every month in a box that scrolls inside itself.
const MONTHLY_COLLAPSED_ROWS = 30;

export default function AmortContent(props) {
  // Dev-only guard for curated-props drift (see src/lib/devPropCheck.js).
  if (import.meta.env.DEV) devCheckProps("AmortContent", props, ["T", "isDesktop", "calc", "fmt", "extraPayment", "setExtraPayment", "amortView", "setAmortView", "term", "rate", "salesPrice", "appreciationRate", "setAppreciationRate", "isPulse", "markTouched", "Hero", "Card", "Inp", "Tab", "MRow", "GuidedNextButton"]);
  const {
  T, isDesktop, calc, fmt,
  extraPayment, setExtraPayment,
  amortView, setAmortView,
  term, rate, salesPrice,
  appreciationRate, setAppreciationRate,
  isPulse, markTouched,
  Hero, Card, Inp, Tab, MRow,
  GuidedNextButton,
} = props;

  // Local collapse state for the Monthly schedule. We default to collapsed
  // every time the component mounts — long tables are intimidating and the
  // user can opt in to the full list with one tap. State resets on
  // unmount/remount which matches the rest of the calc UI (no persistence
  // through getState/loadState).
  const [showAllMonthly, setShowAllMonthly] = useSharedOpen("amort.all");
  // Equity moved out of the tab strip to always show on the left
  // (Christo 2026-09-23); a scenario saved on the old "equity" tab lands on
  // the monthly table instead.
  const view = amortView === "equity" ? "monthly" : amortView;
  // Desktop: the charts column shows in full (no inner scroll) and the
  // monthly table is a box of the same height that scrolls inside itself,
  // header pinned, so the charts stay beside the numbers (Christo
  // 2026-11-23). Phones keep the collapsed list + "Show all" button: a
  // scrolling box inside a scrolling page is awkward under a thumb.
  const leftRef = useRef(null);
  const rightRef = useRef(null);
  const tableRef = useRef(null);
  const [tableH, setTableH] = useState(null);
  useLayoutEffect(() => {
   if (!isDesktop) { setTableH(null); return; }
   const left = leftRef.current;
   if (!left) return;
   const measure = () => {
    const right = rightRef.current, table = tableRef.current;
    if (!right || !table) return; // yearly view: keep the last height
    const leftH = left.getBoundingClientRect().height;
    if (!leftH) return; // hidden tab, nothing to measure yet
    // Whatever sits above the table (tabs + CSV row), plus the 12px the
    // charts column's last Card leaves under itself.
    const above = table.getBoundingClientRect().top - right.getBoundingClientRect().top;
    const h = Math.max(320, Math.round(leftH - above - 12));
    setTableH(prev => (prev === h ? prev : h));
   };
   measure();
   const ro = new ResizeObserver(measure);
   ro.observe(left);
   return () => ro.disconnect();
  }, [isDesktop, view]);
  const boxed = isDesktop && tableH;
  // The headline counts to its new figure when the loan changes.
  const totalInt = useTween(calc.totalIntWithExtra, 500);
  const payoffMonths = calc.amortSchedule.length;
  const payoffSpan = [Math.floor(payoffMonths / 12) > 0 && `${Math.floor(payoffMonths / 12)} yr`, payoffMonths % 12 > 0 && `${payoffMonths % 12} mo`].filter(Boolean).join(" ");
  const payoffDate = calc.lastPayDate instanceof Date ? calc.lastPayDate.toLocaleDateString("en-US", { month: "short", year: "numeric" }) : "";
  const hasExtra = (Number(extraPayment) || 0) > 0;
  // Opaque green panel: tint composited over the solid card so the
  // blueprint canvas doesn't read through (the old 8%-alpha fill over the
  // 50% glass card was hard to read and "distracting" — Christo 2026-09-23).
  const greenPanel = `linear-gradient(${T.green}1f, ${T.green}1f), ${T.card}`;
  return (<>
 <div style={isDesktop ? { display: "flex", gap: 24, marginTop: 20, alignItems: "flex-start" } : {}}>
 {/* ── LEFT: Hero + Summary + Charts, always shown in full (no inner
     scroll, Christo 2026-11-23) ── */}
 <div ref={leftRef} style={isDesktop ? { flex: "0 1 42%", minWidth: 0 } : {}}>
 <div style={isDesktop ? { marginBottom: 16 } : { marginTop: 20, marginBottom: 16 }}>
  {/* The Plaid headline band, same as the other tabs' summary totals. */}
  <Card plaid pad={18} style={{ marginBottom: 0 }}>
   <div style={{ fontSize: 28, fontWeight: 700, fontFamily: FONT, color: T.plaid ? "#fff" : T.blue, letterSpacing: "-0.02em", lineHeight: 1.15 }}>{fmt(totalInt)}</div>
   <div style={{ fontSize: 13, fontWeight: 500, color: T.plaid ? "rgba(255,255,255,0.88)" : T.textSecondary, marginTop: 4, fontFamily: FONT }}>
    Total Interest{calc.intSaved > 100 && <span style={{ color: T.sumLab }}> · Save {fmt(calc.intSaved)}</span>}
   </div>
  </Card>
 </div>
 <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, margin: isDesktop ? "0 0 12px" : "16px 0" }}>
  <Card pad={14} style={{ height: "100%", boxSizing: "border-box", marginBottom: 0 }}>
   <div style={{ fontSize: 12, color: T.textTertiary, fontWeight: 500 }}>Payoff</div>
   <div style={{ fontSize: 36, fontWeight: 700, fontFamily: FONT, letterSpacing: "-0.03em", lineHeight: 1.1, marginTop: 2 }}>{payoffMonths} <span style={{ fontSize: 16, fontWeight: 600, color: T.textTertiary, letterSpacing: 0 }}>mo</span></div>
   <div style={{ fontSize: 12, color: T.textSecondary, marginTop: 4 }}>{payoffSpan}{payoffDate ? ` · paid off ${payoffDate}` : ""}</div>
   {calc.monthsSaved > 0 && <div style={{ fontSize: 13, color: T.green, fontWeight: 600, marginTop: 4 }}>{calc.monthsSaved} months saved</div>}
  </Card>
  {/* Extra payment — the amount alone drives it (toggle retired
      2026-09-23: $0 already means "no extra payment"). */}
  <div data-field="amort-section" className={isPulse("amort-section")} onFocus={() => markTouched("amort-section")} onClick={() => markTouched("amort-section")} style={{ borderRadius: 14, transition: "all 0.3s" }}>
  <Card pad={14} style={{ height: "100%", boxSizing: "border-box", marginBottom: 0 }}>
   <Inp label="Monthly Extra Payment" value={extraPayment} onChange={setExtraPayment} sm tip="Additional principal paid each month beyond your required payment. Reduces total interest and shortens your loan term. Leave at $0 for none." />
  </Card>
  </div>
 </div>
 {hasExtra && calc.intSaved > 100 && (
  <Card style={{ background: greenPanel, border: `1px solid ${T.green}40` }}>
   <div style={{ fontSize: 15, fontWeight: 600, color: T.green, marginBottom: 10 }}>With Extra Payments</div>
   <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
    {[["Interest Saved", fmt(calc.intSaved)], ["Time Saved", `${calc.monthsSaved} months`]].map(([label, value]) => (
     <div key={label} style={{ minWidth: 0 }}>
      <div style={{ fontSize: 13, color: T.textSecondary, fontWeight: 500 }}>{label}</div>
      <div style={{ fontSize: 28, fontWeight: 700, color: T.green, fontFamily: FONT, letterSpacing: "-0.03em", lineHeight: 1.15, marginTop: 2 }}>{value}</div>
     </div>
    ))}
   </div>
  </Card>
 )}
 <EquityCharts T={T} calc={calc} fmt={fmt} salesPrice={salesPrice} appreciationRate={appreciationRate} setAppreciationRate={setAppreciationRate} Card={Card} />
 </div>{/* end amort left column */}
 {/* ── RIGHT: Schedule table, a scrolling box as tall as the charts column ── */}
 <div ref={rightRef} style={isDesktop ? { flex: "1 1 0", minWidth: 0 } : {}}>
 <div style={{ display: "flex", gap: 4, marginBottom: 12, flexWrap: "wrap" }}>
  {["monthly","yearly"].map(v => <Tab key={v} label={v.charAt(0).toUpperCase() + v.slice(1)} active={view === v} onClick={() => setAmortView(v)} />)}
  <button onClick={() => {
   const rows = [["Month","Payment","Interest","Principal","Extra","Balance"]];
   calc.amortSchedule.forEach(d => rows.push([d.m, (d.int + d.prin + (d.extra||0)).toFixed(2), d.int.toFixed(2), d.prin.toFixed(2), (d.extra||0).toFixed(2), d.bal.toFixed(2)]));
   const csv = rows.map(r => r.join(",")).join("\n");
   const blob = new Blob([csv], { type: "text/csv" });
   const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `amortization-${term}yr-${rate}pct.csv`; a.click();
  }} style={{ background: "none", border: `1px solid ${T.separator}`, borderRadius: 10, padding: "6px 10px", fontSize: 11, color: T.textSecondary, cursor: "pointer", fontFamily: FONT, marginLeft: "auto" }}>
   ⬇ CSV
  </button>
 </div>
 {view === "yearly" && (
  <Card pad={12}>
   <div style={{ display: "grid", gridTemplateColumns: "0.7fr 1fr 1fr 1fr 1.2fr", gap: 0, fontSize: 11, color: T.textTertiary, fontWeight: 600, paddingBottom: 8, borderBottom: `1px solid ${T.separator}` }}>
    <span>Year</span><span style={{textAlign:"right"}}>Interest</span><span style={{textAlign:"right"}}>Principal</span><span style={{textAlign:"right"}}>Total</span><span style={{textAlign:"right"}}>Balance</span>
   </div>
   {calc.yearlyData.map((d, i) => (
    <div key={i} style={{ display: "grid", gridTemplateColumns: "0.7fr 1fr 1fr 1fr 1.2fr", gap: 0, fontSize: 12, padding: "8px 0", borderBottom: `1px solid ${T.separator}`, fontFamily: FONT }}>
     <span style={{ color: T.textSecondary }}>{d.year}</span>
     <span style={{ textAlign: "right", color: T.blue }}>{fmt(d.int)}</span>
     <span style={{ textAlign: "right", color: T.green }}>{fmt(d.prin)}</span>
     <span style={{ textAlign: "right" }}>{fmt(d.int + d.prin)}</span>
     <span style={{ textAlign: "right", color: T.textSecondary }}>{fmt(d.bal)}</span>
    </div>
   ))}
  </Card>
 )}
 {view === "monthly" && (() => {
  const totalMonths = calc.amortSchedule.length;
  const limit = boxed || showAllMonthly ? totalMonths : Math.min(MONTHLY_COLLAPSED_ROWS, totalMonths);
  const visible = calc.amortSchedule.slice(0, limit);
  const hiddenCount = totalMonths - limit;
  return (
   <div ref={tableRef} style={boxed ? { height: tableH, marginBottom: 12 } : undefined}>
   <Card pad={12} style={boxed ? { height: "100%", boxSizing: "border-box", marginBottom: 0, display: "flex", flexDirection: "column" } : undefined}>
    <div data-amort-scroll="" style={boxed ? { flex: 1, minHeight: 0, overflowY: "auto" } : undefined}>
    <div style={{ display: "grid", gridTemplateColumns: "0.5fr 1fr 1fr 1fr 0.8fr 1.2fr", gap: 0, fontSize: 11, color: T.textTertiary, fontWeight: 600, paddingBottom: 8, borderBottom: `1px solid ${T.separator}`, ...(boxed ? { position: "sticky", top: 0, background: T.card, zIndex: 1 } : {}) }}>
     <span>#</span><span style={{textAlign:"right"}}>P&I</span><span style={{textAlign:"right"}}>Interest</span><span style={{textAlign:"right"}}>Principal</span><span style={{textAlign:"right"}}>Extra</span><span style={{textAlign:"right"}}>Balance</span>
    </div>
    {visible.map((d, i) => (
     <div key={i} style={{ display: "grid", gridTemplateColumns: "0.5fr 1fr 1fr 1fr 0.8fr 1.2fr", gap: 0, fontSize: 11, padding: "6px 0", borderBottom: `1px solid ${T.separator}`, fontFamily: FONT }}>
      <span style={{ color: T.textTertiary }}>{d.m}</span>
      <span style={{ textAlign: "right", color: T.text, fontWeight: 600 }}>{fmt(d.int + d.prin)}</span>
      <span style={{ textAlign: "right", color: T.blue }}>{fmt(d.int)}</span>
      <span style={{ textAlign: "right", color: T.green }}>{fmt(d.prin)}</span>
      <span style={{ textAlign: "right", color: T.orange }}>{d.extra > 0 ? fmt(d.extra) : "—"}</span>
      <span style={{ textAlign: "right", color: T.textSecondary }}>{fmt(d.bal)}</span>
     </div>
    ))}
    {/* Expand / collapse toggle. Hidden when the schedule is already short
        enough that everything fits within the collapsed limit. */}
    {!boxed && totalMonths > MONTHLY_COLLAPSED_ROWS && (
     <button
      onClick={() => setShowAllMonthly(v => !v)}
      style={{
       width: "100%", marginTop: 12, padding: "10px 12px",
       background: `${T.blue}10`,
       border: `1px solid ${T.blue}30`,
       borderRadius: 10, color: T.blue,
       fontFamily: FONT, fontWeight: 600, fontSize: 12,
       cursor: "pointer",
       display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
      }}
     >
      {showAllMonthly
       ? `Collapse to first ${MONTHLY_COLLAPSED_ROWS} months`
       : `Show all ${totalMonths} months · ${hiddenCount} more`}
      <span style={{ fontSize: 14, lineHeight: 1 }}>{showAllMonthly ? "▴" : "▾"}</span>
     </button>
    )}
    </div>
   </Card>
   </div>
  );
 })()}
 </div>{/* end amort right column */}
 </div>{/* end amort desktop flex wrapper */}
 <GuidedNextButton />
</>);
}
