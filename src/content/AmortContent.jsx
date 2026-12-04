import { FONT } from "../lib/fonts.js";
import React, { useState, useRef, useLayoutEffect } from "react";
import { useSharedOpen } from "../lib/sharedOpen.js";
import { devCheckProps } from "../lib/devPropCheck.js";


// How many monthly rows a phone shows before the user taps "Show all".
// Desktop shows every month in a box that scrolls inside itself.
const MONTHLY_COLLAPSED_ROWS = 30;

export default function AmortContent(props) {
  // Dev-only guard for curated-props drift (see src/lib/devPropCheck.js).
  if (import.meta.env.DEV) devCheckProps("AmortContent", props, ["T", "isDesktop", "calc", "fmt", "extraPayment", "setExtraPayment", "amortView", "setAmortView", "term", "rate", "salesPrice", "appreciationRate", "setAppreciationRate", "isPulse", "markTouched", "Hero", "Card", "Inp", "Tab", "MRow", "AmortChart", "GuidedNextButton"]);
  const {
  T, isDesktop, calc, fmt,
  extraPayment, setExtraPayment,
  amortView, setAmortView,
  term, rate, salesPrice,
  appreciationRate, setAppreciationRate,
  isPulse, markTouched,
  Hero, Card, Inp, Tab, MRow, AmortChart,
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
  const hasExtra = (Number(extraPayment) || 0) > 0;
  // Opaque green panel: tint composited over the solid card so the
  // blueprint canvas doesn't read through (the old 8%-alpha fill over the
  // 50% glass card was hard to read and "distracting" — Christo 2026-09-23).
  const greenPanel = `linear-gradient(${T.green}1f, ${T.green}1f), ${T.card}`;
 const equityBlock = (() => {
  const appRate = (appreciationRate || 3) / 100;
  const data = calc.yearlyData.map((d, i) => {
   const homeVal = salesPrice * Math.pow(1 + appRate, d.year);
   const equity = homeVal - d.bal;
   const prinPaid = calc.loan - d.bal;
   const appreciation = homeVal - salesPrice;
   return { year: d.year, homeVal, equity, bal: d.bal, prinPaid, appreciation, dp: calc.dp };
  });
  if (data.length === 0) return null;
  const maxVal = Math.max(...data.map(d => d.homeVal));
  const W = 440, H = 260, pad = { t: 16, r: 16, b: 32, l: 52 };
  const cW = W - pad.l - pad.r, cH = H - pad.t - pad.b;
  const xStep = cW / (data.length - 1 || 1);
  const y = v => pad.t + cH - (maxVal > 0 ? (v / maxVal) * cH : 0);
  const valPath = data.map((d, i) => `${i === 0 ? "M" : "L"}${pad.l + i * xStep},${y(d.homeVal)}`).join(" ");
  const balPath = data.map((d, i) => `${i === 0 ? "M" : "L"}${pad.l + i * xStep},${y(d.bal)}`).join(" ");
  const eqArea = valPath + " " + data.slice().reverse().map((d, i) => `L${pad.l + (data.length - 1 - i) * xStep},${y(d.bal)}`).join(" ") + " Z";
  const ticks = [0, 1, 2, 3, 4].map(i => maxVal * i / 4);
  const yr5 = data.find(d => d.year === 5);
  const yr10 = data.find(d => d.year === 10);
  const last = data[data.length - 1];
  return (<>
   <Card pad={14}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, gap: 8, flexWrap: "wrap" }}>
     <div style={{ fontSize: 13, fontWeight: 600 }}>Equity Growth</div>
     <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <span style={{ fontSize: 11, color: T.textSecondary }}>Appreciation</span>
      <div style={{ display: "flex", alignItems: "center", background: T.inputBg, borderRadius: 8, overflow: "hidden" }}>
       <button aria-label="Lower appreciation rate" onClick={() => setAppreciationRate(Math.max(0, (appreciationRate || 3) - 0.5))} style={{ background: "none", border: "none", color: T.textSecondary, fontSize: 14, fontWeight: 700, cursor: "pointer", padding: "4px 8px", fontFamily: FONT }}>−</button>
       <span style={{ fontSize: 13, fontWeight: 700, color: T.green, minWidth: 36, textAlign: "center", fontFamily: FONT }}>{appreciationRate || 3}%</span>
       <button aria-label="Raise appreciation rate" onClick={() => setAppreciationRate(Math.min(15, (appreciationRate || 3) + 0.5))} style={{ background: "none", border: "none", color: T.textSecondary, fontSize: 14, fontWeight: 700, cursor: "pointer", padding: "4px 8px", fontFamily: FONT }}>+</button>
      </div>
     </div>
    </div>
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", display: "block" }}>
     {ticks.map((t, i) => (<g key={i}><line x1={pad.l} y1={y(t)} x2={W - pad.r} y2={y(t)} stroke={T.separator} strokeWidth="0.5" />
      <text x={pad.l - 6} y={y(t) + 3} textAnchor="end" fill={T.textTertiary} fontSize="8" fontFamily={FONT}>{t >= 1e6 ? `${(t/1e6).toFixed(1)}M` : t >= 1000 ? `${(t/1000).toFixed(0)}k` : t.toFixed(0)}</text></g>))}
     <path d={eqArea} fill={T.green} opacity="0.15" />
     <path d={valPath} fill="none" stroke={T.green} strokeWidth="2" />
     <path d={balPath} fill="none" stroke={T.orange} strokeWidth="2" strokeDasharray="4,3" />
     {data.filter((_, i) => i % Math.max(1, Math.floor(data.length / 6)) === 0 || i === data.length - 1).map((d, idx) => (
      <text key={idx} x={pad.l + data.indexOf(d) * xStep} y={H - 8} textAnchor="middle" fill={T.textTertiary} fontSize="9" fontFamily={FONT}>Yr {d.year}</text>
     ))}
     <rect x={W - 140} y={pad.t} width={124} height={42} rx={8} fill={T.card} opacity="0.95" />
     <circle cx={W - 128} cy={pad.t + 12} r={4} fill={T.green} /><text x={W - 120} y={pad.t + 16} fill={T.textSecondary} fontSize="9" fontFamily={FONT}>Home Value</text>
     <circle cx={W - 128} cy={pad.t + 26} r={4} fill={T.orange} /><text x={W - 120} y={pad.t + 30} fill={T.textSecondary} fontSize="9" fontFamily={FONT}>Loan Balance</text>
     <text x={W - 120} y={pad.t + 40} fill={T.green} fontSize="8" fontFamily={FONT} opacity="0.7">Shaded = Equity</text>
    </svg>
   </Card>
   <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginTop: 8 }}>
    {[yr5 && { label: "Year 5", eq: yr5.equity }, yr10 && { label: "Year 10", eq: yr10.equity }, last && { label: `Year ${last.year}`, eq: last.equity }].filter(Boolean).map((d, i) => (
     <Card key={i} pad={12}>
      <div style={{ fontSize: 10, color: T.textTertiary }}>{d.label}</div>
      <div style={{ fontSize: 16, fontWeight: 700, color: T.green, fontFamily: FONT }}>{fmt(d.eq, true)}</div>
     </Card>
    ))}
   </div>
   {last && (
    <Card style={{ marginTop: 8, background: greenPanel, border: `1px solid ${T.green}40` }}>
     <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8, color: T.green }}>Equity Breakdown at Payoff</div>
     <MRow label="Down Payment" value={fmt(calc.dp)} />
     <MRow label="Principal Paid" value={fmt(last.prinPaid)} />
     <MRow label="Appreciation" value={fmt(last.appreciation)} color={T.green} />
     <MRow label="Total Equity" value={fmt(last.equity)} bold color={T.green} />
    </Card>
   )}
  </>);
 })();

  return (<>
 <div style={isDesktop ? { display: "flex", gap: 24, marginTop: 20, alignItems: "flex-start" } : {}}>
 {/* ── LEFT: Hero + Summary + Charts, always shown in full (no inner
     scroll, Christo 2026-11-23) ── */}
 <div ref={leftRef} style={isDesktop ? { flex: "0 1 42%", minWidth: 0 } : {}}>
 <div style={isDesktop ? { marginBottom: 16 } : { marginTop: 20, marginBottom: 16 }}>
  {/* The Plaid headline band, same as the other tabs' summary totals. */}
  <Card plaid pad={18} style={{ marginBottom: 0 }}>
   <div style={{ fontSize: 28, fontWeight: 700, fontFamily: FONT, color: T.plaid ? "#fff" : T.blue, letterSpacing: "-0.02em", lineHeight: 1.15 }}>{fmt(calc.totalIntWithExtra)}</div>
   <div style={{ fontSize: 13, fontWeight: 500, color: T.plaid ? "rgba(255,255,255,0.88)" : T.textSecondary, marginTop: 4, fontFamily: FONT }}>
    Total Interest{calc.intSaved > 100 && <span style={{ color: T.sumLab }}> · Save {fmt(calc.intSaved)}</span>}
   </div>
  </Card>
 </div>
 <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, margin: isDesktop ? "0 0 12px" : "16px 0" }}>
  <Card pad={14} style={{ height: "100%", boxSizing: "border-box", marginBottom: 0 }}>
   <div style={{ fontSize: 11, color: T.textTertiary, fontWeight: 500 }}>Payoff</div>
   <div style={{ fontSize: 22, fontWeight: 700, fontFamily: FONT, letterSpacing: "-0.03em" }}>{calc.amortSchedule.length} <span style={{ fontSize: 13, color: T.textTertiary }}>mo</span></div>
   {calc.monthsSaved > 0 && <div style={{ fontSize: 11, color: T.green, fontWeight: 600 }}>{calc.monthsSaved} months saved</div>}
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
   <div style={{ fontSize: 13, fontWeight: 600, color: T.green, marginBottom: 4 }}>With Extra Payments</div>
   <MRow label="Interest Saved" value={fmt(calc.intSaved)} color={T.green} bold />
   <MRow label="Time Saved" value={`${calc.monthsSaved} months`} color={T.green} bold />
  </Card>
 )}
 <div style={{ marginBottom: 12 }}>{equityBlock}</div>
 <Card><AmortChart /></Card>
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
