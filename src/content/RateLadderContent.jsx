import { FONT } from "../lib/fonts.js";
import { todayLocal } from "../lib/today.js";
import React, { useMemo, useState } from "react";
import { devCheckProps } from "../lib/devPropCheck.js";
import { compareRungs, scaffoldRateLadder } from "../lib/finance.js";
import { buildLadderView, fmtRate as fmtPct3, ptsLabel, moLabel as mo } from "../lib/rateLadder.js";
import { starKey } from "../lib/rateShortlist.js";
import { useWidth } from "../lib/useWidth.js";
import { useSharedOpen } from "../lib/sharedOpen.js";
import PricingSource from "../components/PricingSource.jsx";
import { CompEye, CompHideButton, setCompHidden, useCompHidden } from "../components/CompHide.jsx";
import LenderPricingPanel from "../components/LenderPricingPanel.jsx";
import RateShortlist, { StarIcon } from "../components/RateShortlist.jsx";
import TabCard from "../components/TabCard.jsx";
import { LockIcon, RateLockForm } from "../components/LockedRateCard.jsx";
import { sheetMoved, rungFields } from "../lib/rateLock.js";
import { sheetNow, downColumns, misfitText, downLabel } from "../lib/downPricing.js";

/* ═══════════════════════════════════════════════════════════════
   RATE & POINTS BREAKEVEN — Overview section (Option A, table-first;
   Christo picked it from side-by-side mockups 2026-09-11).

   Buy the rate down, take a lender credit, or stay at par: every rung of
   the LO's rate-sheet ladder priced against a baseline, with the cash
   breakeven, the marginal step, a verdict band, and the position at the
   borrower's expected hold. Math lives in finance.js (computeRateLadder /
   compareRungs) — nothing is recomputed here.

   Two cards (Chris 2026-12-15): the shortlist of starred rates on top, which
   is all a client gets, and the matrix it is picked from under it, for the
   loan officer.

   State (persisted per scenario as `rateLadder`):
     { rungs: [{rate, pts}], baseIdx, holdYears, taxMode: "auto"|"manual"|"off",
       taxManualPct, asOf, ltvBand, estimated,
       stars: { "6.625": true|false } over the automatic ones,
       compareMode, hidePar, columns: "all" }
   ═══════════════════════════════════════════════════════════════ */

const money = (v) => (v < 0 ? "−" : "") + "$" + Math.round(Math.abs(v)).toLocaleString("en-US");
const money2 = (v) => (v < 0 ? "−" : "") + "$" + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Tiny numeric cell — commits on blur/Enter so a half-typed "6." never
// re-sorts the ladder under the cursor.
function NumCell({ T, value, onCommit, suffix, width = 78, step = 0.125, ariaLabel, decimals = null }) {
  const [edit, setEdit] = useState(null);
  // At rest, show sheet precision (7.000 / −0.500); editing shows the raw value.
  const shown = decimals !== null && isFinite(+value) ? (+value).toFixed(decimals) : value;
  const commit = () => { if (edit === null) return; const n = parseFloat(edit); if (isFinite(n)) onCommit(n); setEdit(null); };
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
      <input className="bp-rl-in" aria-label={ariaLabel} type="text" inputMode="decimal" value={edit === null ? shown : edit}
        onFocus={() => setEdit(String(value))} onChange={(e) => setEdit(e.target.value)} onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "ArrowUp") { e.preventDefault(); onCommit(+(value + step).toFixed(3)); } if (e.key === "ArrowDown") { e.preventDefault(); onCommit(+(value - step).toFixed(3)); } }}
        style={{ width, "--in-bg": T.inputBg, "--in-line": T.inputBorder, "--in-focus": T.blue, borderRadius: 8, padding: "5px 8px", color: T.text, fontSize: 13, fontWeight: 600, fontFamily: FONT, textAlign: "right", outline: "none" }} />
      {suffix && <span style={{ fontSize: 11, color: T.textTertiary, fontFamily: FONT }}>{suffix}</span>}
    </span>
  );
}

function Pill({ T, children, onClick, primary, disabled, title }) {
  return (
    <button onClick={onClick} disabled={disabled} title={title} style={{
      border: `1px solid ${primary ? T.blue : T.inputBorder}`, background: primary ? (T.cta || T.blue) : "transparent", color: primary ? "#fff" : T.blue,
      borderRadius: 9999, padding: "5px 12px", fontSize: 12, fontWeight: 700, cursor: disabled ? "not-allowed" : "pointer", fontFamily: FONT, whiteSpace: "nowrap", opacity: disabled ? 0.5 : 1,
    }}>{children}</button>
  );
}

// A two or three way switch, one pill lit.
function Seg({ T, label, value, options, onChange }) {
  return (
    <span role="group" aria-label={label} className="bp-rl-seg" style={{ background: T.pillBg }}>
      {options.map(([k, text]) => (
        <button key={k} type="button" onClick={() => onChange(k)} aria-pressed={value === k} style={{ background: value === k ? T.card : "transparent", color: value === k ? T.text : T.textSecondary, boxShadow: value === k ? "0 1px 3px rgba(11,37,69,0.22)" : "none" }}>{text}</button>
      ))}
    </span>
  );
}

/* ── Cumulative net benefit chart: one line per rung below the baseline, the
   shortlist's pick emphasized, the hold marked. Text takes theme tokens; only the
   emphasized mark carries the accent. ── */
function BenefitChart({ T, ladder, holdYears, hotRate }) {
  const [hover, setHover] = useState(null);
  const W = 640, H = 260, L = 50, R = 74, TOP = 18, B = 32, MONTHS = 120;
  const series = ladder.rows.filter(r => !r.isBase && !r.dominated && r.rate < ladder.base.rate);
  if (!series.length) return <div style={{ fontSize: 12, color: T.textTertiary, fontFamily: FONT }}>Add a rate below the starting one to chart it.</div>;
  let ymin = 0, ymax = 0;
  series.forEach(s => { ymin = Math.min(ymin, -s.netCost); ymax = Math.max(ymax, MONTHS * (s.netDelta ?? s.delta) - s.netCost); });
  const pad = (ymax - ymin) * 0.06 || 100; ymin -= pad; ymax += pad;
  const x = m => L + (m / MONTHS) * (W - L - R);
  const y = v => TOP + (1 - (v - ymin) / (ymax - ymin)) * (H - TOP - B);
  const span = ymax - ymin, raw = span / 5, mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const stepV = [1, 2, 2.5, 5, 10].map(s => s * mag).find(s => span / s <= 6) || mag * 10;
  const yticks = []; for (let v = Math.ceil(ymin / stepV) * stepV; v <= ymax; v += stepV) yticks.push(Math.round(v));
  const hold = holdYears * 12;
  const hotIdx = (series.find(r => r.rate === hotRate) || { idx: -1 }).idx;
  const ordered = series.slice().sort((a, b) => (a.idx === hotIdx) - (b.idx === hotIdx));
  const labelYs = [];
  const muted = T.textTertiary;
  return (
    <div style={{ position: "relative" }}
      onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto", display: "block" }} role="img" aria-label="Cumulative net benefit of each rate versus the baseline, by months into the loan"
        onMouseMove={(e) => { const rect = e.currentTarget.getBoundingClientRect(); const px = (e.clientX - rect.left) / rect.width * W; const m = Math.max(0, Math.min(MONTHS, Math.round((px - L) / (W - L - R) * MONTHS))); setHover({ m, px: e.clientX - rect.left, py: e.clientY - rect.top, w: rect.width }); }}>
        {yticks.map(v => (
          <g key={v}>
            <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke={T.separator} strokeWidth="1" />
            <text x={L - 8} y={y(v) + 4} textAnchor="end" fontSize="11" fill={T.textTertiary} fontFamily={FONT}>{v === 0 ? "$0" : `${(v / 1000).toFixed(0)}k`}</text>
          </g>
        ))}
        {[0, 24, 48, 72, 96, 120].map(m => (
          <text key={m} x={x(m)} y={H - B + 18} textAnchor="middle" fontSize="11" fill={T.textTertiary} fontFamily={FONT}>{m === 0 ? "close" : `${m / 12} yr`}</text>
        ))}
        <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} stroke={muted} strokeWidth="1" />
        {hold <= MONTHS && (
          <g>
            <line x1={x(hold)} x2={x(hold)} y1={TOP} y2={H - B} stroke={T.textSecondary} strokeWidth="1" strokeDasharray="3 4" />
            <text x={x(hold)} y={TOP - 4} textAnchor="middle" fontSize="11" fontWeight="600" fill={T.textSecondary} fontFamily={FONT}>hold · {holdYears} yr</text>
          </g>
        )}
        {ordered.map(s => {
          const hot = s.idx === hotIdx;
          const pts = []; for (let m = 0; m <= MONTHS; m += 2) pts.push(`${x(m).toFixed(1)},${y(m * (s.netDelta ?? s.delta) - s.netCost).toFixed(1)}`);
          const ye = y(MONTHS * (s.netDelta ?? s.delta) - s.netCost);
          let ly = ye; labelYs.sort((a, b) => a - b).forEach(o => { if (Math.abs(ly - o) < 13) ly = o + 13; }); labelYs.push(ly);
          return (
            <g key={s.idx}>
              <polyline points={pts.join(" ")} fill="none" stroke={hot ? T.blue : muted} strokeWidth={hot ? 3 : 2} strokeLinejoin="round" strokeLinecap="round" opacity={hot ? 1 : 0.7} />
              <circle cx={x(MONTHS)} cy={ye} r={hot ? 5 : 3.5} fill={hot ? T.blue : muted} stroke={hot ? T.card : "none"} strokeWidth="2" />
              <text x={x(MONTHS) + 9} y={ly + 4} fontSize="11" fontWeight={hot ? 700 : 600} fill={hot ? T.text : T.textSecondary} fontFamily={FONT}>{fmtPct3(s.rate)}</text>
              {s.breakeven !== null && s.breakeven > 0 && s.breakeven <= MONTHS && (
                <circle cx={x(s.breakeven)} cy={y(0)} r={hot ? 4 : 3} fill={T.card} stroke={hot ? T.blue : muted} strokeWidth="2" />
              )}
            </g>
          );
        })}
        {hover && <line x1={x(hover.m)} x2={x(hover.m)} y1={TOP} y2={H - B} stroke={T.textTertiary} strokeWidth="1" opacity="0.6" />}
      </svg>
      {hover && (
        <div style={{ position: "absolute", left: Math.min(hover.px + 12, hover.w - 170), top: hover.py + 12, pointerEvents: "none", background: T.card, border: `1px solid ${T.cardBorder}`, boxShadow: T.cardShadow, borderRadius: 10, padding: "8px 10px", fontSize: 12, lineHeight: 1.5, minWidth: 150, fontFamily: FONT, color: T.text, zIndex: 2 }}>
          <b>Month {hover.m}</b> · year {(hover.m / 12).toFixed(1)}
          {series.slice().sort((a, b) => (MONTHS * (b.netDelta ?? b.delta) - b.netCost) - (MONTHS * (a.netDelta ?? a.delta) - a.netCost)).map(s => {
            const v = hover.m * (s.netDelta ?? s.delta) - s.netCost;
            return <div key={s.idx}>{fmtPct3(s.rate)}: <b style={{ color: v >= 0 ? T.green : T.red }}>{money(v)}</b></div>;
          })}
        </div>
      )}
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 11, color: T.textSecondary, marginTop: 6, fontFamily: FONT }}>
        <span><span style={{ display: "inline-block", width: 16, borderTop: `3px solid ${T.blue}`, verticalAlign: "middle", marginRight: 6 }} />Shortlist pick</span>
        <span><span style={{ display: "inline-block", width: 16, borderTop: `2px solid ${muted}`, verticalAlign: "middle", marginRight: 6 }} />Other rates</span>
        <span><span style={{ display: "inline-block", width: 16, borderTop: `1px dashed ${T.textSecondary}`, verticalAlign: "middle", marginRight: 6 }} />Your hold</span>
        <span>○ crosses $0 at breakeven</span>
      </div>
    </div>
  );
}

const MATRIX_MAX_PTS = 3;

export default function RateLadderContent(props) {
  if (import.meta.env.DEV) devCheckProps("RateLadderContent", props, ["T", "calc", "isRefi", "rate", "setRate", "term", "setDiscountPts", "setLenderCredit", "rateLadder", "setRateLadder", "Card"]);
  const { T, calc, isRefi, rate, setRate, term, setDiscountPts, setLenderCredit, rateLadder, setRateLadder, Card } = props;
  // A full lender sheet runs past 11 points. The matrix opens on the rates up
  // to 3 points of buydown; "Show more rates" brings the rest (Chris 2026-12-22).
  const [moreRates, setMoreRates] = useSharedOpen("ratepts.more");
  // The lender's sheet + the loan officer's comp (Chris 2026-12-15): signed-in
  // loan officers only, never a borrower, flyer or read-only page. Only the
  // borrower's price at each rate reaches the scenario.
  // Hidden (one switch with Down Payment Assistance, CompHide.jsx), an eye
  // with no words on it brings it back.
  const hasPricing = !!(props.canAdjustRate && props.pricingSheetId);
  const pricingHidden = useCompHidden();
  const pricingEye = hasPricing && pricingHidden && <CompEye T={T} />;
  // Hiding the row also hid the only way to add a sheet (Chris 2026-12-17: "i
  // dont see where i can put a screenshot"). A plain Rate sheet button stays,
  // with no word about comp on it.
  const [sheetTick, setSheetTick] = useState(0);
  const sheetBtn = hasPricing && pricingHidden && (
    <Pill T={T} onClick={() => { if (rateLadder?.book && props.openPricingTab) { props.openPricingTab(); return; } setSheetTick((n) => n + 1); setCompHidden(false); }} title="Add or change the lender's rate sheet: a screenshot or the copied table">Rate sheet</Pill>
  );
  // Pulled from the file's Pricing tab: the sheets and the comp live there.
  const sw = hasPricing ? props.pricingSwitch || null : null;
  const fromBook = hasPricing && !!rateLadder?.book && !!props.openPricingTab;
  const sourceLine = (words) => (
    <div className="bp-lp-line" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", padding: "9px 12px", borderRadius: 12, background: T.pillBg, border: `1px solid ${T.cardBorder}`, marginBottom: 10, fontFamily: FONT }}>
      <span style={{ fontSize: 12.5, color: T.textSecondary, flex: "1 1 240px", minWidth: 0 }}>{words}</span>
      <span style={{ display: "inline-flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}><PricingSource T={T} sw={sw} /><CompHideButton T={T} />{props.openPricingTab && <Pill T={T} onClick={props.openPricingTab}>Open Pricing</Pill>}</span>
    </div>
  );
  const pricing = fromBook && !pricingHidden ? sourceLine(<><b style={{ color: T.text }}>Lender pricing</b> · pulled from this file's Pricing tab{rateLadder?.product ? ` · ${rateLadder.product}` : ""}{props.escrowAddOn ? (props.escrowAddOn.on ? ` · no escrows: the lender's ${props.escrowAddOn.pts.toFixed(3)} add-on is in these prices` : ` · tax and insurance in the payment: the lender's ${props.escrowAddOn.pts.toFixed(3)} escrow add-on is off`) : ""}</>)
  : sw?.manual && !pricingHidden ? (
    <>
      {sourceLine(<><b style={{ color: T.text }}>Manual pricing</b> · this scenario's rates and points are typed here, not pulled from the Pricing tab</>)}
      <LenderPricingPanel T={T} loan={calc?.loan || 0} term={term} sheetId={props.pricingSheetId} rateLadder={rateLadder} setRateLadder={setRateLadder} openTick={sheetTick}
        price={props.pricingNow ? props.pricingPrice || 0 : 0} limits={props.pricingLimits} />
    </>
  ) : hasPricing && !pricingHidden ? (
    <LenderPricingPanel T={T} loan={calc?.loan || 0} term={term} sheetId={props.pricingSheetId} rateLadder={rateLadder} setRateLadder={setRateLadder} openTick={sheetTick}
      price={props.pricingNow ? props.pricingPrice || 0 : 0} limits={props.pricingLimits} />
  ) : null;

  const L = rateLadder || {};
  const rungs = L.rungs || [];
  const holdYears = L.holdYears || 5;
  const taxMode = L.taxMode || "auto";
  // How each row's breakeven is measured (Chris 2026-12-15): against the rate
  // above it, top to bottom like his sheet (the default), or straight
  // against par. Saved with the ladder, so a follower sees the same view.
  const cmpMode = L.compareMode === "par" ? "par" : "above";
  const patch = (p) => setRateLadder({ ...L, ...p });

  // Shared view-model (also feeds the Share card and the PDF page) — same
  // tax basis, same rows, same shortlist on every surface.
  const view = useMemo(() => buildLadderView({ calc, term, isRefi, rateLadder }), [calc, term, isRefi, rateLadder]);
  const { loan, tax, ladder, ltvNow, ltvDrift } = view;
  // A sheet is priced for one down payment (lib/downPricing.js, Chris
  // 2026-12-21). At another one the shortlist is that down payment's own
  // sheet, or nothing: never this one. The matrix stays the loan officer's
  // working sheet; `L` and `rungs` are always the saved ladder.
  const nowAt = props.pricingNow || null;
  const eff = useMemo(() => sheetNow(rateLadder, nowAt), [rateLadder, nowAt]);
  const effView = useMemo(() => (eff.source === "alt" ? buildLadderView({ calc, term, isRefi, rateLadder: { ...eff.ladder, holdYears: rateLadder?.holdYears } }) : null), [eff, calc, term, isRefi, rateLadder?.holdYears]);
  const short = eff.misfit ? null : (effView || view).short;
  const taxRate = tax.taxRate, deductPct = tax.deductPct, taxLabel = tax.label, taxNote = tax.note;

  // Locking (Chris 2026-12-15, lib/rateLock.js): one lock for the whole
  // sheet, the loan officer's. Every rate on it stays usable.
  const lockApi = props.rateLockApi, lock = lockApi?.lock || null, canLock = !!lockApi?.canLock;
  const [locking, setLocking] = useState(false);
  const newerSheet = sheetMoved(lock, rungs);

  const [cmp, setCmp] = useState({ a: -1, b: -1 }); // -1 = par → the shortlist's pick
  const [wRef, width] = useWidth();

  // Stars: automatic until tapped; a tap that lands back on the automatic
  // answer drops the override, so it keeps following the pricing.
  const setStar = (r, on) => {
    const k = starKey(r), stars = { ...(L.stars || {}) };
    if ((short?.auto || []).includes(k) === on) delete stars[k]; else stars[k] = on;
    patch({ stars });
  };
  const isStarred = (r) => (short?.starred || []).includes(starKey(r.rate));

  // ── Ladder editing (sorted rows index the SAME order finance.js sorts, so
  //    idx maps back to a rung by value, not position) ──
  const setRungs = (next) => patch({ rungs: next, estimated: false, baseIdx: Math.min(L.baseIdx || 0, Math.max(0, next.length - 1)) });
  const findRung = (row) => rungs.findIndex(r => +r.rate === row.rate && +r.pts === row.pts);
  const updateRung = (row, field, val) => { const i = findRung(row); if (i < 0) return; setRungs(rungs.map((r, j) => j === i ? { ...r, [field]: val } : r)); };
  const removeRung = (row) => { const i = findRung(row); if (i < 0) return; setRungs(rungs.filter((_, j) => j !== i)); };
  // Ladders run long in practice (10+ rungs, several credit options, off-rates
  // like 6.49 or 6.999) — both adders just extend the ends; every cell stays
  // free-typed and the ladder re-sorts by rate.
  const addRung = () => {
    const lowest = rungs.length ? Math.min(...rungs.map(r => +r.rate)) : (rate || 6.5);
    const lowestPts = rungs.length ? Math.max(...rungs.map(r => +r.pts)) : 0;
    setRungs([...rungs, { rate: +(lowest - 0.125).toFixed(3), pts: +(lowestPts + 0.45).toFixed(3) }]);
  };
  const addCreditRung = () => {
    const highest = rungs.length ? Math.max(...rungs.map(r => +r.rate)) : (rate || 6.5);
    const highestPts = rungs.length ? Math.min(...rungs.map(r => +r.pts)) : 0;
    setRungs([...rungs, { rate: +(highest + 0.125).toFixed(3), pts: +(highestPts - 0.40).toFixed(3) }]);
  };
  const scaffold = () => {
    const s = scaffoldRateLadder(rate || 6.5);
    patch({ rungs: s, baseAuto: true, estimated: true, asOf: L.asOf || todayLocal() });
  };
  const applyRung = (row) => {
    const f = rungFields(row, loan);
    setRate(f.rate); setDiscountPts(f.discountPts); setLenderCredit(f.lenderCredit);
  };

  /* ─────────────── Empty state ─────────────── */
  const client = !!props.isBorrower;
  if (!rungs.length && client) {
    return <Card><div style={{ fontSize: 13.5, color: T.textSecondary, lineHeight: 1.55, fontFamily: FONT }}>Your loan officer hasn't added rate options yet.</div></Card>;
  }
  const Note = props.Note;
  const guard = (title, body, color) => (Note
    ? <Note label="Rates · down payment" color={color} title={title} style={{ margin: "0 0 12px" }}>{body}</Note>
    : <Card><div style={{ fontSize: 13.5, color: T.textSecondary, lineHeight: 1.55, fontFamily: FONT }}><b style={{ color: T.text }}>{title}.</b> {body}</div></Card>);
  if (client && eff.misfit) return guard("Rates for this down payment are on the way", misfitText(eff.priced, nowAt, { client: true, lo: props.rateLockApi?.loFirst }), T.orange);
  if (!rungs.length) {
    return (<>
      {pricing && <Card>{pricing}</Card>}
      <Card>
        <div style={{ fontSize: 15, fontWeight: 700, color: T.text, fontFamily: FONT }}>Price the ladder</div>
        <div style={{ fontSize: 13, color: T.textSecondary, lineHeight: 1.55, marginTop: 6, maxWidth: 560, fontFamily: FONT }}>
          Enter the rate-sheet rungs around {fmtPct3(rate || 6.5)}: each rate and what it costs in points, negative for a lender credit. Or scaffold an estimated ladder now and paste real pricing over it.
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
          <Pill T={T} primary onClick={scaffold}>Scaffold around {fmtPct3(rate || 6.5)}</Pill>
          <Pill T={T} onClick={() => { patch({ rungs: [{ rate: rate || 6.5, pts: 0 }], baseIdx: 0 }); }}>Start from par</Pill>
          {sheetBtn}{pricingEye}
        </div>
      </Card>
    </>);
  }

  const shortlist = short && (
    <RateShortlist T={T} short={short} holdYears={holdYears} onHold={(y) => patch({ holdYears: y })} onUse={applyRung} currentRate={+rate || 0}
      client={client} locked={client || !newerSheet ? props.rateLockText : ""} taxOn={taxRate > 0} asOf={L.asOf} estimated={!!L.estimated}
      {...(client || effView ? {} : { onUnstar: (r) => setStar(r, false), onStar: (r) => setStar(r, true), onAuto: () => patch({ stars: {} }) })} />
  );
  // A client gets the shortlist, never the matrix it came from.
  if (client) return shortlist;

  // ── Matrix helpers ──
  // "The rate above" mode: every row compares to the rate one step above it,
  // the sheet's "Compare to" column, via finance.js's marginal `step`.
  // "Par" mode: every row compares to the starting rate (the row's own figures).
  const termMonths = (term || 30) * 12;
  const ROI_YEARS = [...new Set([5, 10, 20, 30, holdYears])].sort((a, b) => a - b);
  const roiAt = (v, years) => (v && v.netCost > 0 ? (Math.min(years * 12, termMonths) * v.netDelta - v.netCost) / v.netCost : null);
  const pctCell = (x) => (x === null || !isFinite(x) ? "—" : `${(x * 100).toFixed(1)}%`);
  const showTax = taxRate > 0;
  const full = L.columns === "all";
  const byPar = cmpMode === "par";
  const parOn = !L.hidePar;
  const narrow = width > 0 && width < 700;
  const rows = ladder.rows;
  // Kept on the short list whatever they cost: a starred rate, par, the rate in use.
  const pastCap = (r) => Number(r.pts) > MATRIX_MAX_PTS + 1e-9 && !isStarred(r) && !r.isBase && Math.abs(Number(r.rate) - Number(rate)) > 0.0005;
  const hiddenCount = rows.filter(pastCap).length;
  const shownRows = moreRates ? rows : rows.filter((r) => !pastCap(r));
  const base = ladder.base;
  const baseName = L.baseAuto === false ? "Start" : "Par";
  const BAND = (key) => ({ free: T.green, nobrainer: T.green, sense: T.green, situational: T.orange, hold: T.red }[key] || T.textTertiary);
  const bandBg = (key) => `${BAND(key)}${{ free: "38", nobrainer: "38", sense: "20", situational: "2b", hold: "1c" }[key] || "14"}`;

  // What a row is measured against, and what that comes to.
  const against = (r) => (byPar ? (r.isBase ? null : r) : r.step);
  const fromRate = (r) => (byPar ? base?.rate : r.stepFrom);
  const isCredit = (v) => !!v && v.cost < 0;
  // Par view only: a credit runs the other way, so it goes by the hold.
  const monthsPill = (v) => {
    if (!v) return null;
    const credit = isCredit(v), good = credit && v.breakeven !== null && v.breakeven >= holdYears * 12;
    return (
      <span className="bp-rl-mo" style={{ background: credit ? (good ? `${T.green}20` : `${T.red}1c`) : bandBg(v.band.key), color: T.text }}
        title={credit ? "Months the credit covers the higher payment: take it if they'll sell or refinance before then" : "Months until the lower payment pays back the cost"}>
        {credit && <small>covers </small>}{mo(v.breakeven)}
      </span>
    );
  };
  const cost = (v) => (isCredit(v) ? `${money(Math.abs(v.cost))} back` : money(v.cost));
  const saves = (v) => `${v.delta >= 0 ? "" : "+"}${money2(Math.abs(v.delta))}`;
  const closing = (r) => { const c = loan * r.pts / 100; return Math.abs(c) < 0.5 ? "$0" : c < 0 ? `${money(-c)} back` : money(c); };

  const star = (r) => r.dominated ? <span className="bp-rl-star" aria-hidden /> : (
    <button type="button" className={`bp-rl-star${isStarred(r) ? " on" : ""}`} style={{ color: isStarred(r) ? T.blue : T.textTertiary }} onClick={() => setStar(r.rate, !isStarred(r))}
      aria-pressed={isStarred(r)} aria-label={`${fmtPct3(r.rate)} on the client's shortlist`} title={isStarred(r) ? "On the client's shortlist" : "Put it on the client's shortlist"}><StarIcon on={isStarred(r)} size={18} /></button>
  );
  const cells = (r) => (<>
    <NumCell T={T} value={r.rate} onCommit={(v) => updateRung(r, "rate", v)} suffix="%" width={62} ariaLabel="Rate" decimals={3} />
    <NumCell T={T} value={r.pts} onCommit={(v) => updateRung(r, "pts", v)} width={66} step={0.125} ariaLabel="Points (negative for a lender credit)" decimals={3} />
  </>);
  const drop = (r) => <button type="button" className="bp-rl-x" style={{ color: T.textTertiary }} onClick={() => removeRung(r)} aria-label={`Remove ${fmtPct3(r.rate)}`} title="Remove this rate">×</button>;
  const use = (r) => {
    const on = Math.abs((+rate || 0) - r.rate) < 0.0005;
    return r.dominated ? null : <button type="button" className="bp-rl-use" style={{ color: on ? T.textTertiary : T.blue }} disabled={on} onClick={() => applyRung(r)} title={on ? "The rate in this Blueprint" : `Use ${fmtPct3(r.rate)} in this Blueprint`}>{on ? "In use" : "Use"}</button>;
  };
  const parTag = (r) => parOn && r.isBase && <span className="bp-rl-par" style={{ color: T.blue, borderColor: `${T.blue}66` }}>{baseName}</span>;
  const rowClass = (r) => `bp-rl-row${r.dominated ? " skip" : ""}${isStarred(r) ? " star" : ""}${parOn && r.isBase ? " par" : ""}`;
  const skipText = (r) => `Skip: ${fmtPct3(r.dominatedBy)} is lower and costs less`;
  const startText = byPar ? "Every other rate is compared to this one" : "Top rate: the comparison starts here";

  // ── Any two rates ──
  const ai = cmp.a < 0 ? (base ? base.idx : 0) : Math.min(cmp.a, rows.length - 1);
  const pickIdx = rows.findIndex((r) => short?.best && r.rate === short.best.rate && !r.dominated);
  const bi = cmp.b >= 0 ? Math.min(cmp.b, rows.length - 1) : pickIdx >= 0 && pickIdx !== ai ? pickIdx : rows.length - 1;
  const multi = rows.length > 1 && ai !== bi ? compareRungs(rows[ai], rows[bi], { loan, termYears: term || 30, taxRate, deductPct, pointsDeductible: !isRefi, holdMonths: holdYears * 12 }) : null;
  const pickRate = (value, onChange, label) => (
    <select value={value} onChange={(e) => onChange(+e.target.value)} aria-label={label} style={{ background: T.inputBg, border: `1px solid ${T.inputBorder}`, borderRadius: 10, padding: "7px 10px", minHeight: 36, color: T.text, fontSize: 13.5, fontWeight: 700, fontFamily: FONT }}>
      {rows.map((r) => <option key={r.idx} value={r.idx}>{fmtPct3(r.rate)}</option>)}
    </select>
  );

  const td = (children, style, className, key) => <td key={key} className={className} style={style}>{children}</td>;
  const spanAll = full ? (showTax ? 8 : 6) + 2 + ROI_YEARS.length : 4;

  const table = (
    <div className="bp-rl-scroll">
      <table style={{ minWidth: full ? (showTax ? 1180 : 1040) : 700 }}>
        <thead><tr>
          <th className="first">Rate <span>and points</span></th>
          <th>Payment</th>
          <th>At closing</th>
          <th className="gap">{byPar ? "Against" : "Rate above"}</th>
          {full && <th>Points more</th>}
          <th>Costs more</th>
          <th>Saves a month</th>
          {full && showTax && <th>Cost after tax</th>}
          {full && showTax && <th>Lost write-off</th>}
          <th>Breaks even{showTax && <span> after tax</span>}</th>
          {full && <th className="gap">Saves a year</th>}
          {full && <th>Return a year</th>}
          {full && ROI_YEARS.map((y) => <th key={y} style={y === holdYears ? { color: T.blue } : undefined}>{y} yr</th>)}
          <th />
        </tr></thead>
        <tbody>
          {shownRows.map((r) => {
            const v = against(r), up = { color: T.green };
            return (
              <tr key={r.idx} className={rowClass(r)}>
                <td className="first"><span className="bp-rl-cells">{star(r)}{cells(r)}{parTag(r)}</span></td>
                {td(money2(r.pi))}
                {td(closing(r), r.pts < 0 ? up : undefined)}
                {r.dominated || !v ? <td colSpan={spanAll} className="gap note">{r.dominated ? skipText(r) : startText}</td> : (<>
                  {td(fmtPct3(fromRate(r)), { color: T.textTertiary }, "gap")}
                  {full && td(`${(v.cost / loan * 100).toFixed(3)}`)}
                  {td(cost(v), isCredit(v) ? up : undefined)}
                  {td(saves(v), { color: v.delta >= 0 ? T.green : T.red })}
                  {full && showTax && td(isCredit(v) ? `${money(Math.abs(v.netCost))} back` : money(v.netCost))}
                  {full && showTax && td(`${v.writeOffMonthly >= 0 ? "−" : "+"}${money2(Math.abs(v.writeOffMonthly))}`, { color: T.textTertiary })}
                  {td(monthsPill(v))}
                  {full && td(money(v.netDelta * 12), undefined, "gap")}
                  {full && td(v.netCost > 0 ? pctCell(v.netDelta * 12 / v.netCost) : "—")}
                  {full && ROI_YEARS.map((y) => { const x = roiAt(v, y); return td(pctCell(x), { color: x === null ? T.textTertiary : x >= 0 ? T.green : T.red, fontWeight: y === holdYears ? 700 : 500 }, undefined, y); })}
                </>)}
                <td className="end"><span>{use(r)}{drop(r)}</span></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  // A phone reads the same row as two lines; nothing scrolls sideways.
  const list = (
    <div className="bp-rl-list">
      {shownRows.map((r) => {
        const v = against(r);
        return (
          <div key={r.idx} className={rowClass(r)}>
            <div className="l1"><span className="bp-rl-cells">{star(r)}{cells(r)}</span><span className="r">{!r.dominated && monthsPill(v)}{drop(r)}</span></div>
            <div className="l2">
              <span>{parTag(r)}{r.dominated ? skipText(r) : <><b>{money2(r.pi)}</b> · {r.pts < 0 ? <em style={{ color: T.green }}>{closing(r)}</em> : closing(r)}{v ? <><br />{cost(v)}{isCredit(v) ? "" : " more"}, {v.delta >= 0 ? "saves" : "adds"} {money2(Math.abs(v.delta))}/mo</> : <><br />{startText}</>}</>}</span>
              {use(r)}
            </div>
          </div>
        );
      })}
    </div>
  );

  // Every down payment with a sheet of its own, side by side (loan officers).
  const dc = props.downCompare || null;
  const downCols = dc ? downColumns(rateLadder, lock && !newerSheet ? lock.sheet : null) : [];
  return (
    <div>
      {eff.misfit && guard("Your client is not shown these rates", misfitText(eff.priced, nowAt), T.orange)}
      {effView && guard(`At ${downLabel(nowAt.down)} your client sees the ${downLabel(eff.priced.down)} sheet`,
        `It is the sheet priced on a $${Math.round(eff.priced.loan).toLocaleString("en-US")} loan${eff.priced.cls ? ` (${eff.priced.cls})` : ""}. The matrix below is still the ${downLabel(rateLadder.priced.down)} sheet.`, T.blue)}
      {shortlist}
      {/* "What if they put less down?" lives at the foot of Compare (Chris 2026-12-22). */}
      {downCols.length > 1 && props.openCompare && (
        <div style={{ fontSize: 12.5, color: T.textSecondary, fontFamily: FONT, margin: "0 2px 12px" }}>
          {downCols.length} down payments are priced on this file. <button type="button" onClick={props.openCompare} style={{ background: "none", border: "none", padding: 0, color: T.blue, fontSize: 12.5, fontWeight: 700, cursor: "pointer", fontFamily: FONT }}>What if they put less down? is on Compare</button>
        </div>
      )}

      {/* ═══ The breakeven matrix ═══ */}
      <TabCard T={T} title="Breakeven matrix" figure={money(loan)} sub="loan" style={{ background: T.card, boxShadow: T.cardShadow, borderRadius: 18, marginBottom: 12 }}>
        <div ref={wRef} className="bp-rl" style={{ "--rl-ink": T.text, "--rl-sub": T.textSecondary, "--rl-dim": T.textTertiary, "--rl-line": T.separator, "--rl-card": T.card, "--rl-blue": T.blue, "--rl-tint": T.pillBg }}>
          {pricing && <div className="bp-rl-pad">{pricing}</div>}
          <div className="bp-rl-bar">
            <label><span>Compare to</span><Seg T={T} label="Compare each rate to" value={cmpMode} onChange={(k) => patch({ compareMode: k })} options={[["above", "Rate above"], ["par", "Par"]]} /></label>
            <label><span>Columns</span><Seg T={T} label="Columns" value={full ? "all" : "key"} onChange={(k) => patch({ columns: k })} options={[["key", "Key figures"], ["all", "Tax and return"]]} /></label>
            <span className="bp-rl-tail"><button type="button" className="bp-rl-toggle" role="switch" aria-checked={parOn} onClick={() => patch({ hidePar: parOn })} style={{ color: T.textSecondary }}>
              <i style={{ background: parOn ? T.blue : T.inputBorder }} aria-hidden /> Highlight {baseName.toLowerCase()}
            </button>{sheetBtn}{pricingEye}</span>
            {lock && !newerSheet ? <span className="bp-rl-lock" style={{ color: T.blue }}><LockIcon size={14} />{props.rateLockText || "Rate sheet locked"}</span>
              : canLock && !locking && lockApi.sheetCount > 0 ? <button type="button" className="bp-rl-lock" style={{ color: T.blue }} onClick={() => setLocking(true)}><LockIcon size={14} open />Lock this sheet</button> : null}
          </div>
          {L.estimated && <div className="bp-rl-pad" style={{ fontSize: 12, fontWeight: 600, color: T.orange }}>Estimated pricing. {hasPricing ? pricingHidden ? "Tap Rate sheet to add a screenshot of the lender's pricing, or type over it." : "Add the lender's rate sheet above, or type over it." : "Type the rate sheet over it."}</div>}
          {canLock && locking && <div className="bp-rl-pad"><RateLockForm T={T} relock api={lockApi} onDone={() => setLocking(false)} /></div>}
          {lock && newerSheet && <div className="bp-rl-pad" style={{ fontSize: 12.5, lineHeight: 1.45, color: T.textSecondary }}><b style={{ color: T.text }}>These rates are not the locked sheet.</b> {props.rateLockText || "An earlier sheet is locked"}. Your client still sees that one.{canLock && !locking && lockApi.sheetCount ? " Lock this sheet to replace it." : ""}</div>}
          {narrow && !full ? list : table}
          <div className="bp-rl-add">
            {hiddenCount > 0 && <button type="button" aria-expanded={!!moreRates} onClick={() => setMoreRates(!moreRates)} title={`Rates over ${MATRIX_MAX_PTS} points of buydown`}>{moreRates ? "Show fewer rates" : `Show more rates (${hiddenCount})`}</button>}
            <button type="button" onClick={addCreditRung}>+ Higher rate</button>
            <button type="button" onClick={addRung}>+ Lower rate</button>
            <button type="button" onClick={scaffold} title="Replace with an estimated ⅛-step ladder around the scenario rate">Fill ⅛ steps</button>
            <span className="key">
              {[["nobrainer", "Under 24 mo", "No-brainer"], ["sense", "24 to 36", "Makes sense"], ["situational", "36 to 48", "Situational"], ["hold", "48+", "Long-term hold"]].map(([k, when, label]) => (
                <span key={k} title={label}><i style={{ background: bandBg(k), boxShadow: `inset 0 0 0 1px ${BAND(k)}55` }} />{label} <small>{when}</small></span>
              ))}
            </span>
          </div>

          {rows.length > 1 && (
            <div className="bp-rl-two">
              <div className="pick"><span>{narrow ? "Compare" : "Compare any two"}</span>{pickRate(ai, (a) => setCmp({ ...cmp, a }), "From rate")}<span>to</span>{pickRate(bi, (b) => setCmp({ ...cmp, b }), "To rate")}</div>
              {multi ? (
                <div className="out">
                  <span><b>{money(Math.abs(multi.cost))}</b> {isCredit(multi) ? "back" : "more"} at closing</span>
                  <span><b>{money2(Math.abs(multi.delta))}</b> {multi.delta >= 0 ? "saved" : "more"} a month</span>
                  {full && multi.netCost > 0 && ROI_YEARS.map((y) => <span key={y}><b>{pctCell(roiAt(multi, y))}</b> at {y} yr</span>)}
                  {monthsPill(multi)}
                </div>
              ) : <div className="out"><span>Pick two different rates</span></div>}
            </div>
          )}
          <div className="bp-rl-foot">
            {byPar ? `Each rate is measured straight against ${baseName.toLowerCase()}. A credit reads "covers": how many months it pays the higher payment, green when that outlasts the ${holdYears}-year hold.` : "Each rate is measured against the one above it: what it costs more, or the credit it gives up, ÷ what it saves a month."}{showTax ? " Breaks even is after tax: the lower payment also means less interest to write off, so it runs longer than the plain division." : ""} {isRefi ? "Points on a refinance deduct over the life of the loan, so no upfront write-off is credited." : showTax ? "Points paid on a purchase deduct in the year you close; giving up a credit pays no points, so it gets no tax savings." : ""}{full ? " Return = (savings − cost) ÷ cost." : ""}
          </div>
        </div>
      </TabCard>

      {/* ═══ LO details: tax basis, starting rate, pricing context, chart ═══ */}
      <details style={{ marginTop: 4 }}>
        <summary style={{ cursor: "pointer", fontSize: 12.5, fontWeight: 700, color: T.blue, fontFamily: FONT, padding: "8px 2px" }}>Tax basis, pricing details &amp; chart <span style={{ fontWeight: 500, color: T.textSecondary }}>· {taxLabel}{showTax ? " after tax" : ""}</span></summary>
        <Card>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 6 }}>
            <span style={{ fontSize: 12, color: T.textSecondary, fontFamily: FONT }}>Tax</span>
            <Seg T={T} label="Tax basis" value={taxMode} onChange={(m) => patch({ taxMode: m })} options={[["auto", "After tax"], ["manual", "Type a bracket"], ["off", "No tax"]]} />
            {taxMode === "manual" && <NumCell T={T} value={+L.taxManualPct || 0} onCommit={(v) => patch({ taxManualPct: v })} suffix="%" width={60} step={1} ariaLabel="Manual tax bracket" />}
          </div>
          <div style={{ fontSize: 11.5, color: T.textTertiary, lineHeight: 1.5, marginBottom: 14, fontFamily: FONT }}>{taxLabel} · {taxNote}{isRefi ? " · refi points get no upfront write-off" : ""}</div>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <span style={{ fontSize: 12, color: T.textSecondary, fontFamily: FONT }}>Starting rate</span>
            <select value={L.baseAuto === false ? (base ? base.idx : 0) : "auto"} onChange={(e) => e.target.value === "auto" ? patch({ baseAuto: true }) : patch({ baseIdx: +e.target.value, baseAuto: false })} aria-label="Starting rate"
              style={{ background: T.inputBg, border: `1px solid ${T.inputBorder}`, borderRadius: 10, padding: "6px 10px", color: T.text, fontSize: 12.5, fontWeight: 700, fontFamily: FONT }}>
              <option value="auto">Par (automatic)</option>
              {rows.map(r => <option key={r.idx} value={r.idx}>{fmtPct3(r.rate)} · {ptsLabel(r.pts)}</option>)}
            </select>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 10px", borderRadius: 9999, background: T.pillBg, fontSize: 11, fontWeight: 600, color: T.textSecondary, fontFamily: FONT }}>
              Pricing as of <input type="date" value={L.asOf || ""} onChange={(e) => patch({ asOf: e.target.value })} aria-label="Pricing as-of date" style={{ background: "transparent", border: "none", color: T.text, fontFamily: FONT, fontSize: 11, fontWeight: 700 }} />
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "4px 10px", borderRadius: 9999, background: ltvDrift ? `${T.orange}18` : T.pillBg, fontSize: 11, fontWeight: 600, color: ltvDrift ? T.orange : T.textSecondary, fontFamily: FONT }}>
              Rate-sheet LTV band <input type="text" placeholder="70.01–75%" value={L.ltvBand || ""} onChange={(e) => patch({ ltvBand: e.target.value })} aria-label="Rate-sheet LTV band" style={{ width: 84, background: "transparent", border: "none", borderBottom: `1px dashed ${T.inputBorder}`, color: T.text, fontFamily: FONT, fontSize: 11, fontWeight: 700, outline: "none" }} />
              {ltvNow > 0 && <span>· today {ltvNow.toFixed(1)}%{ltvDrift ? ": outside this band, reprice" : ""}</span>}
            </span>
          </div>
          {base && (
            <div style={{ marginTop: 14 }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: T.text, marginBottom: 10, fontFamily: FONT }}>Net benefit over time vs {fmtPct3(base.rate)}</div>
              <BenefitChart T={T} ladder={ladder} holdYears={Math.min(holdYears, 10)} hotRate={short?.best?.rate} />
            </div>
          )}
        </Card>
      </details>
    </div>
  );
}
