import { useEffect, useMemo, useRef, useState } from "react";
import { FONT, MONO } from "../lib/fonts.js";
import { useWidth } from "../lib/useWidth.js";
import {
  normalizeFlip, defaultArvPct, trackProfit, flipSchedule, flipHold, flipRehabMonths,
  FLIP_DOWN_PICKS, FLIP_FUND_PICKS, FLIP_IR_PICKS, FLIP_VESTING, FLIP_TRACK_KINDS,
} from "../lib/flip.js";
import { flipLenderEmail, flipLenderSubject } from "../lib/flipEmail.js";
import {
  SOW_DIVISIONS, SOW_PHASES, SOW_YES_NO, SOW_PERMITS, FLIP_CONDITIONS,
  sowTotals, sowDivision, lineTotal, linePhase, newLineId,
} from "../lib/flipScope.js";
import { FLIP_LENDERS, flipLender, flipProjects, lenderPatch, sheetAge } from "../lib/flipLenders.js";
import FlipLenderSend from "../components/FlipLenderSend.jsx";

// ── Flip Deal tab (Chris 2026-12-04) ──
// Kim Silverman's Fix & Flip intake form, as a Blueprint tab that shows up
// when the loan type is Fix & Flip. Two steps, like hers: Scenario (what goes
// to lenders, with a ready-to-paste email) and Deal Analysis (what the
// investor keeps after the sale).
//
// Nothing here is a second copy of a Blueprint figure. The price, rate,
// credit score, property type, address, closing date, broker points (Costs →
// Originator Comp) and broker fees (Costs → Processing Fee) are the
// Blueprint's own fields; the deal's fields are the scenario's `flip`, the
// same object the Side Notes workup edits; every ratio comes from lib/flip.js
// through calc.flip. A borrower reads it; the loan officer edits.

const usd = (v) => (v == null || !isFinite(v) ? "—" : `${v < 0 ? "−" : ""}$${Math.round(Math.abs(v)).toLocaleString("en-US")}`);
const pct1 = (r) => (r == null || !isFinite(r) ? "—" : `${(r * 100).toFixed(1)}%`);
const num = (text) => {
  const t = String(text).replace(/[$,%\s]/g, "");
  if (t === "") return null;
  const k = /k$/i.test(t) ? 1e3 : /m$/i.test(t) ? 1e6 : 1;
  const n = parseFloat(t.replace(/[km]$/i, "")) * k;
  return Number.isFinite(n) && n >= 0 ? n : null;
};

// Typed text stays in the field and goes up when the field is left, so a
// keystroke never re-renders the Blueprint. Module-level so a parent render
// never remounts a field mid-edit.
function NumField({ ctx, value, onSet, money, suffix, placeholder, aria, disabled }) {
  const { T, box, ro } = ctx;
  const [draft, setDraft] = useState(null);
  const shown = draft !== null ? draft : value == null ? "" : money ? Math.round(value).toLocaleString("en-US") : String(value);
  const commit = () => { if (draft === null) return; const n = num(draft); setDraft(null); if (n !== value) onSet(n); };
  const off = disabled || ro;
  return (
    <span style={{ ...box, display: "flex", alignItems: "center", gap: 4, opacity: off ? 0.85 : 1 }}>
      {money && <span style={{ color: T.textTertiary }}>$</span>}
      <input inputMode="decimal" aria-label={aria} value={shown} placeholder={placeholder} disabled={off}
        onChange={(e) => setDraft(e.target.value)} onBlur={commit}
        onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { setDraft(null); e.currentTarget.blur(); } }}
        style={{ flex: 1, minWidth: 0, border: "none", outline: "none", background: "transparent", color: T.text, fontFamily: FONT, fontSize: 14, fontWeight: 600, padding: 0 }} />
      {suffix && <span style={{ color: T.textTertiary, fontSize: 13 }}>{suffix}</span>}
    </span>
  );
}
function TextField({ ctx, value, onSet, placeholder, aria, area, disabled }) {
  const { box, ro } = ctx;
  const [draft, setDraft] = useState(null);
  const shown = draft !== null ? draft : value || "";
  const commit = () => { if (draft === null) return; const v = draft; setDraft(null); if (v !== value) onSet(v); };
  const off = disabled || ro;
  const common = { "aria-label": aria, value: shown, placeholder, disabled: off, onChange: (e) => setDraft(e.target.value), onBlur: commit };
  return area
    ? <textarea {...common} rows={4} style={{ ...box, resize: "vertical", lineHeight: 1.5 }} />
    : <input {...common} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }} style={box} />;
}

function makeUi(cx) {
    const Out = ({ v, note, tone }) => { const { T, box, outBox, line, ro, Card } = cx.current; return (
      <div style={{ ...outBox, color: tone || T.text }}><span>{v}</span>{note ? <span style={{ fontWeight: 500, fontSize: 12, color: T.textSecondary }}>{note}</span> : null}</div>
    ); };
    const Pick = ({ value, options, onSet, aria, disabled }) => { const { T, box, outBox, line, ro, Card } = cx.current; return (
      <select aria-label={aria} value={value} disabled={disabled || ro} onChange={(e) => onSet(e.target.value)} style={{ ...box, cursor: ro ? "default" : "pointer" }}>
        {options.map((o) => <option key={String(o.value)} value={o.value}>{o.label}</option>)}
      </select>
    ); };
    const Row = ({ label, hint, shared, children }) => { const { T, box, outBox, line, ro, Card } = cx.current; return (
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1.15fr)", gap: 12, alignItems: "center", padding: "7px 16px", borderTop: line, boxShadow: shared ? `inset 3px 0 0 ${T.blue}` : "none" }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: T.text, minWidth: 0 }}>
          {label}{hint ? <div style={{ fontSize: 12, fontWeight: 400, color: T.textSecondary }}>{hint}</div> : null}
        </div>
        <div style={{ minWidth: 0 }}>{children}</div>
      </div>
    ); };
    const Panel = ({ title, tag, children }) => { const { T, box, outBox, line, ro, Card } = cx.current; return (
      <Card pad="0px" style={{ overflow: "hidden" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, padding: "10px 16px", background: T.subHead, borderBottom: `1px solid ${T.subHeadBorder}` }}>
          <span style={{ fontSize: 14, fontWeight: 700, color: T.subHeadText }}>{title}</span>
          {tag ? <span style={{ fontFamily: MONO, fontSize: 10, letterSpacing: "0.1em", textTransform: "uppercase", color: T.textTertiary }}>{tag}</span> : null}
        </div>
        <div style={{ marginTop: -1 }}>{children}</div>
      </Card>
    ); };
    const Toggle = ({ value, options, onSet, aria }) => { const { T, box, outBox, line, ro, Card } = cx.current; return (
      <div role="group" aria-label={aria} style={{ display: "flex", gap: 6 }}>
        {options.map((o) => {
          const on = value === o.value;
          return (
            <button key={o.value} type="button" disabled={ro} onClick={() => onSet(o.value)}
              style={{ flex: 1, padding: "8px 10px", borderRadius: 9999, border: `1px solid ${on ? (T.cta || T.blue) : T.inputBorder}`, background: on ? (T.cta || T.blue) : "transparent", color: on ? "#fff" : T.text, fontFamily: FONT, fontWeight: 600, fontSize: 13, cursor: ro ? "default" : "pointer" }}>
              {o.label}
            </button>
          );
        })}
      </div>
    ); };

  return { Out, Pick, Row, Panel, Toggle };
}

export default function FlipDealContent({
  T, isDesktop, calc, flip, setFlip, readOnly,
  salesPrice, setSalesPrice, rate, setRate, creditScore, setCreditScore,
  propType, setPropType, PROP_TYPES, propertyAddress, setPropertyAddress,
  closingMonth, setClosingMonth, closingDay, setClosingDay, closingYear, setClosingYear,
  processingFee, setProcessingFee, propertyState, lo, Card, Sec, Note,
  setDiscountPts, setUnderwritingFee,   // a lender preset's points and flat fees go to Costs
  canSend = false, signature = "", borrowerId, authEmail = "",
}) {
  const [step, setStep] = useState("scenario");
  const [addDiv, setAddDiv] = useState("demo");
  const [ref, width] = useWidth();
  const f = normalizeFlip(flip);
  const view = calc?.flip || {};
  const s = view.sizing || null;
  const cash = view.cash || null;
  const exit = view.exit || null;
  const monthly = view.interest?.monthly || 0;
  const refi = f.txn === "refi";
  const ro = readOnly || !setFlip;
  const set = (patch) => { if (!ro) setFlip(patch); };
  const two = width >= 980;
  const line = `1px solid ${T.separator}`;

  // ── controls ──
  const box = { width: "100%", boxSizing: "border-box", background: T.inputBg, border: `1px solid ${T.inputBorder}`, borderRadius: 10, padding: "8px 11px", fontFamily: FONT, fontSize: 14, color: T.text, minHeight: 38 };
  const outBox = { ...box, background: T.subFoot, border: "1px solid transparent", fontWeight: 700, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, whiteSpace: "nowrap" };
  const ctx = { T, box, ro };
  // The row, card and toggle pieces keep one identity for the life of the tab
  // (made once, reading the latest theme through a ref), so a Blueprint
  // render never remounts a field someone is typing in.
  const cx = useRef(null);
  cx.current = { T, box, outBox, line, ro, Card };
  const { Out, Pick, Row, Panel, Toggle } = useMemo(() => makeUi(cx), []);

  // ── shared Blueprint fields ──
  const pad2 = (n) => String(n).padStart(2, "0");
  const coeIso = closingYear && closingMonth && closingDay ? `${closingYear}-${pad2(closingMonth)}-${pad2(closingDay)}` : "";
  const coeShown = coeIso ? `${pad2(closingMonth)}/${pad2(closingDay)}/${closingYear}` : "";
  const setCoe = (v) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v || "");
    if (!m || ro) return;
    setClosingYear(+m[1]); setClosingMonth(+m[2]); setClosingDay(+m[3]);
  };
  const arvPct = f.arvPct ?? defaultArvPct(propertyState);
  const asIsPctKey = refi ? "refiAsIsPct" : "asIsPct";
  const pickTxn = (v) => {
    if (v === f.txn) return;
    // The price paid is what the investor bought it for: carry it over once.
    set(v === "refi" && f.origPrice == null && salesPrice > 0 ? { txn: v, origPrice: salesPrice } : { txn: v });
  };
  const downOptions = [{ value: "", label: "Max loan (lowest limit)" }, ...FLIP_DOWN_PICKS.map((p) => ({ value: String(p), label: `${p}%` }))];
  if (f.downReq != null && !FLIP_DOWN_PICKS.includes(f.downReq)) downOptions.push({ value: String(f.downReq), label: `${f.downReq}%` });
  const fundOptions = FLIP_FUND_PICKS.map((p) => ({ value: String(p), label: `${p}%` }));
  if (!FLIP_FUND_PICKS.includes(f.rehabFundPct)) fundOptions.push({ value: String(f.rehabFundPct), label: `${f.rehabFundPct}%` });

  const emailArgs = {
    flip, sizing: s, price: salesPrice, rate, creditScore, propType, address: propertyAddress, coe: coeShown,
    brokerFees: processingFee, lo,
  };
  const email = flipLenderEmail(emailArgs);
  const emailBody = flipLenderEmail({ ...emailArgs, signoff: false });

  // ── Lender preset (lib/flipLenders.js) ──
  const lender = flipLender(f.lender);
  const projects = flipProjects(f.exp);
  const fico = Number(creditScore) || 0;
  const pickLender = (id) => {
    const l = flipLender(id);
    set(lenderPatch(l, { exp: f.exp, fico }));
    if (l) {
      if (setDiscountPts) setDiscountPts(l.origPts);
      if (setUnderwritingFee) setUnderwritingFee(l.lenderFees);
    }
  };
  // The LTC tier follows experience and credit while a lender is picked. A
  // percent typed by hand stays until experience or credit moves the tier.
  const tier = lender ? lender.ltc({ projects, fico }) : null;
  const lastTier = useRef(null);
  useEffect(() => {
    const was = lastTier.current;
    lastTier.current = tier;
    if (ro || tier == null || was == null || was === tier || f.ltcPct === tier) return;
    set({ ltcPct: tier });
  }, [tier]); // eslint-disable-line react-hooks/exhaustive-deps
  const lenderInfo = lender && (() => {
    const age = sheetAge(lender.sheet);
    const bits = [
      `LTC ${lender.ltcNote}`, `ARV ${lender.arvPct ? `${lender.arvPct}%` : "70% (65% judicial)"}`,
      `Rates ${lender.rates}`, `Term ${lender.terms}`,
      `${lender.origPts}% origination + $${lender.lenderFees.toLocaleString("en-US")} fees (in Costs)`,
      lender.drawFeeNote ? `Draws ${lender.drawFeeNote}` : null,
      lender.irMax ? `Interest reserve up to ${lender.irMax} months` : null,
      lender.minFico ? `${lender.minFico}+ credit` : null,
      lender.loanMin ? `$${lender.loanMin / 1000}K – $${lender.loanMax / 1e6}M loans` : null,
    ].filter(Boolean);
    const outside = s && ((lender.loanMin && s.loan < lender.loanMin) || (lender.loanMax && s.loan > lender.loanMax));
    return (
      <div style={{ borderTop: line, padding: "9px 16px 11px", fontSize: 12.5, color: T.textSecondary, lineHeight: 1.55, background: T.subFoot }}>
        <div style={{ color: age.stale ? T.orange : T.textSecondary, fontWeight: 600 }}>
          {`${lender.name}'s sheet of ${age.label}${age.stale ? ": over a year old, ask for a current one" : ""}`}
        </div>
        <div>{bits.join(" · ")}</div>
        {tier != null && lender.ltcNote.includes("projects") && <div>{`${projects} project${projects === 1 ? "" : "s"} in 36 months at ${fico || "no"} credit: ${tier}% LTC.`}</div>}
        {lender.minFico && fico > 0 && fico < lender.minFico && <div style={{ color: T.red, fontWeight: 600 }}>{`Credit is under ${lender.name}'s ${lender.minFico} minimum.`}</div>}
        {outside && <div style={{ color: T.red, fontWeight: 600 }}>{`The loan is outside ${lender.name}'s $${lender.loanMin / 1000}K – $${lender.loanMax / 1e6}M range.`}</div>}
        {lender.notes.map((n) => <div key={n}>{n}</div>)}
      </div>
    );
  })();

  // ── Condition: what a lender calls ground-up (Nextres, BluFin on 299 Franconia) ──
  const groundUp = f.condition === "lot";
  const conditionNotes = (groundUp || f.stalled) && Note ? (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, marginBottom: 12 }}>
      {groundUp && (
        <Note color={T.orange} title="This is ground-up construction, not a fix & flip">
          With only a foundation or a vacant lot, lenders size it as ground-up: register it under the lender's construction program or it comes back ineligible. They want plans, permits, a general contractor package and a line-item budget, and some won't lend to a first-time builder.
        </Note>
      )}
      {f.stalled && (
        <Note color={T.orange} title="Stalled construction">
          Work someone started and stopped is its own risk: some lenders won't lend on it at all. Expect questions on why it stopped, liens from unpaid trades, and whether the permits are still open.
        </Note>
      )}
    </div>
  ) : null;

  // The budget is typed here until the scope of work has a priced line; then
  // the scope of work is the budget (lib/flip.js normalizeFlip).
  const budgetField = (aria) => (f.rehabFromSow
    ? <button type="button" onClick={() => setStep("scope")} style={{ ...outBox, width: "100%", cursor: "pointer", color: T.text, fontFamily: FONT, fontSize: 14 }}>
        <span>{usd(f.rehab)}</span><span style={{ fontWeight: 600, fontSize: 12, color: T.blue }}>Scope of work</span>
      </button>
    : <NumField ctx={ctx} money value={f.rehab} onSet={(n) => set({ rehab: n })} aria={aria} />);

  // ── Scenario: Deal & loan structure ──
  const structure = (
    <Panel title="Deal & loan structure" tag={refi ? "Fix & Flip · Refinance" : "Fix & Flip · Purchase"}>
      <Row label="Lender" hint="Sets the limits, term, reserves and fees">
        <Pick aria="Lender" value={f.lender} onSet={pickLender}
          options={[{ value: "", label: "Terms typed by hand" }, ...FLIP_LENDERS.map((l) => ({ value: l.id, label: `${l.name} (${sheetAge(l.sheet).label})` }))]} />
      </Row>
      {lenderInfo}
      <Row label="Transaction" hint={refi ? "Owns it now (bought with cash or a loan)" : null}>
        <Toggle aria="Transaction" value={f.txn} onSet={pickTxn} options={[{ value: "purchase", label: "Purchase" }, { value: "refi", label: "Refinance" }]} />
      </Row>
      {refi ? (<>
        <Row label="As-Is Value" hint="Current value, per appraisal or BPO" shared><NumField ctx={ctx} money value={salesPrice || null} onSet={(n) => setSalesPrice(n || 0)} aria="As-is value" /></Row>
        <Row label="Original Purchase Price"><NumField ctx={ctx} money value={f.origPrice} onSet={(n) => set({ origPrice: n })} aria="Original purchase price" /></Row>
        <Row label="Date Acquired" hint="Seasoning"><input type="date" aria-label="Date acquired" value={f.acquired} disabled={ro} onChange={(e) => set({ acquired: e.target.value })} style={box} /></Row>
        <Row label="Existing Loan Payoff" hint="$0 if bought with cash"><NumField ctx={ctx} money value={f.payoff} onSet={(n) => set({ payoff: n })} placeholder="0" aria="Existing loan payoff" /></Row>
        <Row label="Cash-Out Requested" hint="Blank: the most the limits allow"><NumField ctx={ctx} money value={f.cashOut} onSet={(n) => set({ cashOut: n })} placeholder={s ? Math.round(Math.max(0, s.max - s.holdback - s.payoff)).toLocaleString("en-US") : ""} aria="Cash-out requested" /></Row>
        <Row label="Renovation Completed" hint="Spent to date"><NumField ctx={ctx} money value={f.rehabDone} onSet={(n) => set({ rehabDone: n })} placeholder="0" aria="Renovation completed" /></Row>
        <Row label="Base Loan Amount" hint="Payoff + cash out"><Out v={s ? usd(s.base) : "—"} note={s ? `${pct1(s.ltv)} of as-is` : null} /></Row>
        <Row label="Remaining Renovation" hint={f.rehabFromSow ? "From the scope of work" : "Still to be funded"}>{budgetField("Remaining renovation")}</Row>
      </>) : (<>
        <Row label="Purchase Price" shared><NumField ctx={ctx} money value={salesPrice || null} onSet={(n) => setSalesPrice(n || 0)} aria="Purchase price" /></Row>
        <Row label="Down Payment" hint="Percent of purchase price">
          <Pick aria="Down payment" value={f.downReq == null ? "" : String(f.downReq)} options={downOptions} onSet={(v) => set({ downReq: v === "" ? null : Number(v), loanReq: null })} />
        </Row>
        <Row label="Down Payment ($)"><Out v={s ? usd(s.down) : "—"} note={s ? `${(Math.round(s.downPct * 100) / 100)}%` : null} /></Row>
        <Row label="Base Loan Amount" hint="Funds at closing"><Out v={s ? usd(s.base) : "—"} note={s ? `${pct1(s.ltv)} LTV` : null} /></Row>
        <Row label="Renovation Budget" hint={f.rehabFromSow ? "From the scope of work" : "Or build it line by line in step 2"}>{budgetField("Renovation budget")}</Row>
      </>)}
      <Row label="Rehab Funding" hint="Percent the lender funds in draws">
        <Pick aria="Rehab funding" value={String(f.rehabFundPct)} options={fundOptions} onSet={(v) => set({ rehabFundPct: Number(v) })} />
      </Row>
      <Row label="Lender-Funded Rehab" hint="Held back, paid in draws"><Out v={s ? usd(s.lenderRehab) : "—"} /></Row>
      <Row label="Borrower-Funded Rehab" hint="Paid out of pocket"><Out v={s ? usd(s.borrowerRehab) : "—"} /></Row>
      <Row label="Total Loan Requested" hint={refi ? "Base loan + remaining renovation" : "Base loan + renovation"}>
        <Out v={s ? usd(s.loan) : "—"} note={s ? `${pct1(s.ltc)} LTC` : null} tone={s && s.overMax ? T.red : null} />
      </Row>
      <Row label="ARV" hint="After-repair value"><NumField ctx={ctx} money value={f.arv} onSet={(n) => set({ arv: n })} aria="After-repair value" /></Row>
      <Row label="LTARV" hint="Total loan ÷ ARV"><Out v={s ? pct1(s.arvLtv) : "—"} /></Row>
      <Row label="LTCARV" hint={refi ? "(Price paid + all renovation) ÷ ARV" : "(Purchase price + renovation) ÷ ARV"}><Out v={s ? pct1(s.ltcArv) : "—"} /></Row>
      <Row label="Minimum ARV Needed" hint={`Total loan ÷ ${arvPct}%`}><Out v={s ? usd(s.minArv) : "—"} /></Row>
      <Row label="Term">
        <Pick aria="Term" value={String(f.months)} options={[6, 9, 12, 13, 18, 24].map((m) => ({ value: String(m), label: `${m} months` }))} onSet={(v) => set({ months: Number(v) })} />
      </Row>
      <Row label="Rate" hint="The lender's quote; 10% until typed" shared>
        <NumField ctx={ctx} value={rate || null} suffix="%" onSet={(n) => n != null && setRate(n)} aria="Interest rate" disabled={!setRate} />
      </Row>
      <Row label="Interest Reserves (IR)" hint="Months of interest held back">
        <Pick aria="Interest reserves" value={String(f.irMonths)} options={FLIP_IR_PICKS.map((m) => ({ value: String(m), label: m ? `${m} months` : "None" }))} onSet={(v) => set({ irMonths: Number(v) })} />
      </Row>
      {limits()}
      {s && (
        <div style={{ borderTop: line, padding: "10px 16px 12px", background: T.subFoot }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 14 }}>
            <span style={{ fontWeight: 600 }}>{refi ? (calc.cashToClose < 0 ? "Cash back at closing" : "Cash to close") : "Cash to close"}</span>
            <span style={{ fontWeight: 800 }}>{usd(Math.abs(calc.cashToClose || 0))}</span>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: 13, color: T.textSecondary, marginTop: 3 }}>
            <span>{`Payment ${usd(monthly)}/mo interest-only${f.irMonths ? `, $0 the first ${f.irMonths} months (the reserve pays it)` : ""}`}</span>
            {cash ? <span style={{ whiteSpace: "nowrap" }}>{`Assets needed ${usd(cash.total)}`}</span> : null}
          </div>
          {refi && <div style={{ fontSize: 12, color: T.textTertiary, marginTop: 6 }}>Closing costs are Blueprint's purchase-shaped estimate: on a refinance take out the owner's title policy and transfer tax in Costs.</div>}
        </div>
      )}
    </Panel>
  );

  function limits() {
    const bars = [
      { key: "ltc", pct: "ltcPct", label: "of cost", val: f.ltcPct },
      { key: "arv", pct: "arvPct", label: "of ARV", val: arvPct },
      { key: "asis", pct: asIsPctKey, label: "as-is + rehab", val: f[asIsPctKey] },
    ];
    const top = s ? Math.max(...s.tests.map((t) => t.max), s.request || 0) : 1;
    return (
      <div style={{ borderTop: line, padding: "10px 16px 12px" }}>
        <div style={{ fontSize: 13, color: T.textSecondary, marginBottom: 6 }}>Will a lender do it? The most it will lend is the lowest of these (set each to the lender's terms):</div>
        {bars.map((b) => {
          const t = s ? s.tests.find((x) => x.key === b.key) : null;
          const bind = s && s.binding === b.key;
          return (
            <div key={b.key} style={{ display: "grid", gridTemplateColumns: "150px minmax(0,1fr) 92px", gap: 10, alignItems: "center", margin: "5px 0", fontSize: 13 }}>
              <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ width: 70 }}><NumField ctx={ctx} value={b.val} suffix="%" onSet={(n) => set({ [b.pct]: n })} aria={`Percent ${b.label}`} /></span>{b.label}
              </span>
              <span aria-hidden="true" style={{ height: 8, borderRadius: 4, background: T.ringTrack, overflow: "hidden" }}>
                {t ? <span style={{ display: "block", height: 8, borderRadius: 4, width: `${Math.max(2, (t.max / top) * 100)}%`, background: bind ? T.blue : T.textTertiary, opacity: bind ? 1 : 0.45 }} /> : null}
              </span>
              <span style={{ textAlign: "right", fontWeight: bind ? 800 : 600, color: bind ? T.blue : T.text }}>{t ? usd(t.max) : "—"}</span>
            </div>
          );
        })}
        <div style={{ fontSize: 13, marginTop: 6 }}>
          {!s ? <span style={{ color: T.textSecondary }}>Enter the renovation budget and ARV to size it.</span>
            : s.overMax ? <span style={{ color: T.red, fontWeight: 600 }}>{`Over the max by ${usd(s.short)}. The loan is cut back to ${usd(s.max)}${refi ? "" : `, so the down payment is ${usd(s.down)}`}.`}</span>
            : s.asked ? <span><strong style={{ color: T.green }}>Fits.</strong>{` ${usd(s.room)} of room under the ${s.tests.find((x) => x.key === s.binding).label} limit.`}</span>
            : <span style={{ color: T.textSecondary }}>{`No ${refi ? "cash-out" : "down payment"} picked, so this is the most it can be.`}</span>}
        </div>
      </div>
    );
  }

  // ── Scenario: the rest ──
  const e = f.exp;
  const setExp = (k, v) => set({ exp: { ...e, [k]: v } });
  const track = f.track;
  const setTrack = (i, patch) => set({ track: track.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const borrower = (
    <Panel title="Borrower & experience">
      <Row label="Credit Score" hint="Mid FICO" shared><NumField ctx={ctx} value={creditScore || null} onSet={(n) => n != null && setCreditScore(Math.round(n))} aria="Credit score" disabled={!setCreditScore} /></Row>
      <Row label="Flips Completed" hint="Last 36 months"><NumField ctx={ctx} value={e.flips} onSet={(n) => setExp("flips", n)} aria="Flips completed" /></Row>
      <Row label="Refi-Holds Completed" hint="Last 36 months"><NumField ctx={ctx} value={e.refiHolds} onSet={(n) => setExp("refiHolds", n)} aria="Refi-holds completed" /></Row>
      <Row label="Years Investing"><NumField ctx={ctx} value={e.years} onSet={(n) => setExp("years", n)} aria="Years investing" /></Row>
      <Row label="Ground-Up Projects" hint="Completed"><NumField ctx={ctx} value={e.groundUp} onSet={(n) => setExp("groundUp", n)} aria="Ground-up projects" /></Row>
      <Row label="Rentals Owned" hint="Currently held"><NumField ctx={ctx} value={e.rentals} onSet={(n) => setExp("rentals", n)} aria="Rentals owned" /></Row>
      <Row label="Licenses & Team" hint="GC, agent, in-house crew"><TextField ctx={ctx} value={e.team} onSet={(v) => setExp("team", v)} placeholder="Licensed GC, in-house crew" aria="Licenses and team" /></Row>
      <div style={{ borderTop: line, padding: "10px 16px 4px", fontSize: 14, fontWeight: 600 }}>
        Track record <span style={{ fontWeight: 400, fontSize: 12, color: T.textSecondary }}>Flips, refi-holds, listed, pending sales and work in progress</span>
      </div>
      {track.map((r, i) => {
        const p = trackProfit(r);
        return (
          <div key={i} style={{ padding: "6px 16px 10px", borderTop: i ? line : "none", display: "grid", gridTemplateColumns: "repeat(6, minmax(0,1fr))", gap: 6 }}>
            <div style={{ gridColumn: "span 4" }}><TextField ctx={ctx} value={r.address} onSet={(v) => setTrack(i, { address: v })} placeholder="Address" aria="Project address" /></div>
            <div style={{ gridColumn: "span 2" }}><Pick aria="Project type" value={r.kind} options={FLIP_TRACK_KINDS.map((k) => ({ value: k, label: k }))} onSet={(v) => setTrack(i, { kind: v })} /></div>
            <div style={{ gridColumn: "span 2" }}><NumField ctx={ctx} money value={r.purchase} onSet={(n) => setTrack(i, { purchase: n })} placeholder="Purchase" aria="Project purchase price" /></div>
            <div style={{ gridColumn: "span 2" }}><NumField ctx={ctx} money value={r.rehab} onSet={(n) => setTrack(i, { rehab: n })} placeholder="Rehab" aria="Project rehab" /></div>
            <div style={{ gridColumn: "span 2" }}><NumField ctx={ctx} money value={r.sold} onSet={(n) => setTrack(i, { sold: n })} placeholder="Sold" aria="Project sale price" /></div>
            <div style={{ gridColumn: "span 2" }}><NumField ctx={ctx} value={r.months} suffix="mo" onSet={(n) => setTrack(i, { months: n })} placeholder="Months" aria="Project months" /></div>
            <div style={{ gridColumn: "span 3", alignSelf: "center", fontSize: 13, color: T.textSecondary }}>Profit <strong style={{ color: p == null ? T.textTertiary : p >= 0 ? T.green : T.red }}>{p == null ? "—" : usd(p)}</strong></div>
            {!ro && <button type="button" onClick={() => set({ track: track.filter((_, j) => j !== i) })} style={{ gridColumn: "span 1", background: "none", border: "none", color: T.textTertiary, cursor: "pointer", fontFamily: FONT, fontSize: 13 }} aria-label="Remove project">Remove</button>}
          </div>
        );
      })}
      {!ro && (
        <button type="button" onClick={() => set({ track: [...track, { address: "", kind: "Flip", purchase: null, rehab: null, sold: null, months: null }] })}
          style={{ display: "block", width: "100%", textAlign: "left", padding: "10px 16px", borderTop: line, borderLeft: "none", borderRight: "none", borderBottom: "none", background: "none", color: T.blue, fontFamily: FONT, fontWeight: 600, fontSize: 13, cursor: "pointer" }}>
          + Add project <span style={{ fontWeight: 400, color: T.textSecondary }}>{track.length ? "" : "lenders price on recent flips"}</span>
        </button>
      )}
    </Panel>
  );
  const vesting = (
    <Panel title="Vesting & property">
      <Row label="Vesting"><Pick aria="Vesting" value={f.vesting} options={[{ value: "", label: "Not set" }, ...FLIP_VESTING.map((v) => ({ value: v, label: v }))]} onSet={(v) => set({ vesting: v })} /></Row>
      <Row label="Entity Name"><TextField ctx={ctx} value={f.entity} onSet={(v) => set({ entity: v })} placeholder="Oak Street Holdings LLC" aria="Entity name" /></Row>
      <Row label="Property Type" shared><Pick aria="Property type" value={propType} options={PROP_TYPES.map((p) => ({ value: p, label: p }))} onSet={(v) => setPropType && setPropType(v)} disabled={!setPropType} /></Row>
      <Row label="Property Address" shared><TextField ctx={ctx} value={propertyAddress} onSet={(v) => setPropertyAddress && setPropertyAddress(v)} placeholder="Street, City, State ZIP" aria="Property address" disabled={!setPropertyAddress} /></Row>
      <Row label="COE" hint="Close of escrow" shared><input type="date" aria-label="Close of escrow" value={coeIso} disabled={ro} onChange={(ev) => setCoe(ev.target.value)} style={box} /></Row>
    </Panel>
  );
  const project = (
    <Panel title="Project description" tag="Scope · exit">
      <div style={{ padding: "10px 16px 14px" }}>
        <TextField ctx={ctx} area value={f.desc} onSet={(v) => set({ desc: v })} aria="Project description"
          placeholder="3bd/2ba, 1,650 sq ft. Full interior: kitchen, both baths, flooring, roof. 4 to 5 month rehab, then list for sale. Comps support the ARV." />
      </div>
    </Panel>
  );
  const broker = (
    <Panel title="Broker compensation">
      <Row label="Broker Points" hint="Costs → Originator Comp" shared>
        <NumField ctx={ctx} value={f.brokerPts} suffix="pts" onSet={(n) => set({ brokerPts: n })} aria="Broker points" />
      </Row>
      <Row label="Broker Points ($)" hint="On the loan amount"><Out v={s && f.brokerPts != null ? usd((s.loan * f.brokerPts) / 100) : "—"} /></Row>
      <Row label="Broker Fees" hint="Costs → Processing Fee" shared>
        <NumField ctx={ctx} money value={processingFee} onSet={(n) => setProcessingFee && setProcessingFee(n || 0)} aria="Broker fees" disabled={!setProcessingFee} />
      </Row>
    </Panel>
  );
  // Loan officers send it from the tab; a client never sees the lender email.
  const emailCard = canSend ? (
    <Panel title="Email to lenders" tag="To you · lenders in BCC">
      <FlipLenderSend T={T} scenarioText={emailBody} fullText={email}
        subjectDefault={flipLenderSubject({ flip, sizing: s, address: propertyAddress })}
        lo={lo} signature={signature} borrowerId={borrowerId} authEmail={authEmail} />
    </Panel>
  ) : null;

  // ── Scope of Work (step 2) ──
  const sow = f.sow;
  const sowT = sowTotals(sow);
  const setSow = (patch) => set({ sow: { ...sow, ...patch } });
  const setLine = (id, patch) => setSow({ lines: sow.lines.map((l) => (l.id === id ? { ...l, ...patch } : l)) });
  const addLine = (div) => setSow({ lines: [...sow.lines, { id: newLineId(), div, desc: "", labor: null, material: null, phase: null }] });
  const yn = (key, list, aria) => (
    <Pick aria={aria} value={sow[key]} options={[{ value: "", label: "Not answered" }, ...list.map((v) => ({ value: v, label: v }))]} onSet={(v) => setSow({ [key]: v })} />
  );
  const projectSummary = (
    <Panel title="Project summary" tag="What the lender asks first">
      <Row label="Condition today" hint="Ground-up if only a foundation or lot">
        <Pick aria="Property condition" value={f.condition} options={[{ value: "", label: "Not set" }, ...FLIP_CONDITIONS]} onSet={(v) => set({ condition: v })} />
      </Row>
      <Row label="Stalled construction?" hint="Someone started and stopped">
        <Toggle aria="Stalled construction" value={f.stalled ? "y" : "n"} onSet={(v) => set({ stalled: v === "y" })} options={[{ value: "n", label: "No" }, { value: "y", label: "Yes" }]} />
      </Row>
      <Row label="Adding square footage?">{yn("addSqft", SOW_YES_NO, "Adding square footage")}</Row>
      {sow.addSqft === "Yes" && <Row label="How many sq ft"><NumField ctx={ctx} value={sow.sqft} suffix="sq ft" onSet={(n) => setSow({ sqft: n })} aria="Square feet added" /></Row>}
      <Row label="Change to the footprint?">{yn("footprint", SOW_YES_NO, "Change to the building footprint")}</Row>
      <Row label="Permits in place?">{yn("permits", SOW_PERMITS, "Permits in place")}</Row>
      <Row label="Third-party general contractor?">{yn("gc", SOW_YES_NO, "Third-party general contractor")}</Row>
      {sow.gc === "Yes" && <>
        <Row label="Contractor"><TextField ctx={ctx} value={sow.gcName} onSet={(v) => setSow({ gcName: v })} placeholder="Company, license #" aria="Contractor name" /></Row>
        <Row label="Contractor phone / email"><TextField ctx={ctx} value={sow.gcContact} onSet={(v) => setSow({ gcContact: v })} placeholder="(415) 555-0100 · name@contractor.com" aria="Contractor phone or email" /></Row>
      </>}
    </Panel>
  );

  const narrow = width < 640;
  const cols = narrow ? "minmax(0,1fr) minmax(0,1fr)" : "minmax(0,2.4fr) 112px 112px 100px 118px 28px";
  const head = { fontFamily: MONO, fontSize: 10, letterSpacing: "0.1em", textTransform: "uppercase", color: T.textTertiary };
  const lineRow = (l) => {
    const d = sowDivision(l.div);
    return (
      <div key={l.id} style={{ display: "grid", gridTemplateColumns: cols, gap: 6, alignItems: "center", padding: "6px 16px", borderTop: line }}>
        <div style={narrow ? { gridColumn: "1 / -1" } : null}><TextField ctx={ctx} value={l.desc} onSet={(v) => setLine(l.id, { desc: v })} placeholder={d.hint} aria={`${d.label} line description`} /></div>
        <NumField ctx={ctx} money value={l.labor} onSet={(n) => setLine(l.id, { labor: n })} placeholder="Labor" aria={`${d.label} labor`} />
        <NumField ctx={ctx} money value={l.material} onSet={(n) => setLine(l.id, { material: n })} placeholder="Materials" aria={`${d.label} materials`} />
        <div style={{ textAlign: "right", fontWeight: 700, fontSize: 14 }}>{lineTotal(l) > 0 ? usd(lineTotal(l)) : "—"}</div>
        <Pick aria={`${d.label} draw`} value={l.phase ? String(l.phase) : ""} onSet={(v) => setLine(l.id, { phase: v ? Number(v) : null })}
          options={[{ value: "", label: d.spread ? "Every draw" : `Draw: ${SOW_PHASES[d.phase - 1].label.split(" ")[0]}` }, ...SOW_PHASES.map((p) => ({ value: String(p.n), label: `${p.n}. ${p.label}` }))]} />
        {!ro ? (
          <button type="button" aria-label={`Remove ${l.desc || d.label} line`} onClick={() => setSow({ lines: sow.lines.filter((x) => x.id !== l.id) })}
            style={{ background: "none", border: "none", color: T.textTertiary, cursor: "pointer", fontSize: 16, padding: 0 }}>×</button>
        ) : <span />}
      </div>
    );
  };
  const lineItems = (
    <Panel title="Line items" tag={sowT.count ? `${sowT.count} priced · ${usd(sowT.total)}` : "By trade, in build order"}>
      <div style={{ padding: "9px 16px", fontSize: 13, color: T.textSecondary, lineHeight: 1.5 }}>
        One line per thing an inspector can walk in and see. Say what and how much: "Replace 14 double-hung vinyl windows", not "Windows". Labor and materials apart where you have them.
      </div>
      {!narrow && sow.lines.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: cols, gap: 6, padding: "6px 16px", borderTop: line, ...head }}>
          <span>Description</span><span>Labor</span><span>Materials</span><span style={{ textAlign: "right" }}>Total</span><span>Paid in</span><span />
        </div>
      )}
      {sowT.byDiv.map((d) => (
        <div key={d.key}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "8px 16px 4px", borderTop: line, background: T.subFoot }}>
            <span style={{ fontSize: 13, fontWeight: 700, color: T.subHeadText || T.text }}>{d.label}</span>
            <span style={{ fontSize: 13, fontWeight: 700 }}>{d.total > 0 ? usd(d.total) : ""}</span>
          </div>
          {d.rows.map(lineRow)}
        </div>
      ))}
      {!ro && (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", padding: "10px 16px", borderTop: line }}>
          <span style={{ width: 230, maxWidth: "100%" }}>
            <Pick aria="Trade for the new line" value={addDiv} onSet={setAddDiv} options={SOW_DIVISIONS.map((d) => ({ value: d.key, label: d.label }))} />
          </span>
          <button type="button" onClick={() => addLine(addDiv)}
            style={{ background: "none", border: "none", color: T.blue, fontFamily: FONT, fontWeight: 600, fontSize: 13, cursor: "pointer", padding: "6px 0" }}>
            + Add line <span style={{ fontWeight: 400, color: T.textSecondary }}>{sowDivision(addDiv).hint}</span>
          </button>
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) auto", gap: "6px 12px", alignItems: "center", padding: "10px 16px", borderTop: line, fontSize: 14 }}>
        <span>Line items{sowT.labor > 0 && sowT.material > 0 ? <span style={{ color: T.textSecondary, fontSize: 12.5 }}>{` · labor ${usd(sowT.labor)}, materials ${usd(sowT.material)}`}</span> : null}</span>
        <span style={{ fontWeight: 600, textAlign: "right" }}>{usd(sowT.lines)}</span>
        <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ width: 82 }}><NumField ctx={ctx} value={sow.contPct} suffix="%" onSet={(n) => setSow({ contPct: n ?? 0 })} aria="Contingency percent" /></span>
          contingency <span style={{ color: T.textSecondary, fontSize: 12.5 }}>for what demo turns up (5 to 10%)</span>
        </span>
        <span style={{ fontWeight: 600, textAlign: "right" }}>{usd(sowT.contingency)}</span>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "11px 16px", borderTop: line, background: T.subFoot, fontSize: 16, fontWeight: 800 }}>
        <span>{refi ? "Remaining renovation" : "Renovation budget"}</span><span>{sowT.count ? usd(sowT.total) : "—"}</span>
      </div>
      {sowT.count > 0 && sowT.soft > 0 && (
        <div style={{ padding: "6px 16px 0", fontSize: 12.5, color: T.textSecondary }}>{`Soft costs ${usd(sowT.soft)} (${Math.round((sowT.soft / sowT.total) * 1000) / 10}% of the budget).`}</div>
      )}
      {sowT.flags.length > 0 && Note && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, padding: "10px 16px 14px" }}>
          {sowT.flags.map((x) => <Note key={x.key} color={x.tone === "orange" ? T.orange : T.blue}>{x.text}</Note>)}
        </div>
      )}
      {!sowT.count && (
        <div style={{ padding: "8px 16px 12px", fontSize: 12.5, color: T.textSecondary }}>
          {f.rehab ? `Until a line has a cost, the budget is the ${usd(f.rehab)} typed in the Scenario step.` : "The first priced line becomes the renovation budget."}
        </div>
      )}
    </Panel>
  );

  // ── Draws and interest ──
  const draws = s ? flipSchedule({ sizing: s, flip: f }) : [];
  const hold = flipHold(f);
  const rehabBy = flipRehabMonths(f);
  const drawTotal = draws.reduce((a, d) => a + d.amount, 0);
  const rehabOpts = Array.from({ length: Math.max(1, hold) }, (_, i) => i + 1);
  const drawPanel = (
    <Panel title="Draw schedule" tag={draws.length ? `${draws.length} draws · ${usd(drawTotal)}` : "The holdback, paid out"}>
      <div style={{ padding: "9px 16px", fontSize: 13, color: T.textSecondary, lineHeight: 1.5 }}>
        The lender holds back its share of the rehab and pays it after an inspector checks each phase. {sowT.count ? "One draw per phase with work in it; general conditions and contingency spread across them." : "With no line items yet, the budget splits into equal draws."}
      </div>
      <Row label="Rehab done by" hint={f.rehabMonths ? "Typed" : `Assumed: 3 months before the ${hold}-month sale`}>
        <Pick aria="Rehab done by month" value={String(rehabBy)} onSet={(v) => set({ rehabMonths: Number(v) === Math.max(1, hold - 3) ? null : Number(v) })}
          options={rehabOpts.map((m) => ({ value: String(m), label: `Month ${m}` }))} />
      </Row>
      {!sowT.count && (
        <Row label="Number of draws">
          <Pick aria="Number of draws" value={String(f.drawCount)} onSet={(v) => set({ drawCount: Number(v) })} options={[1, 2, 3, 4, 5, 6, 8].map((n) => ({ value: String(n), label: String(n) }))} />
        </Row>
      )}
      <Row label="Inspection fee" hint={lender && lender.drawFeeNote ? `${lender.name}: ${lender.drawFeeNote}` : "Per draw"}>
        <NumField ctx={ctx} money value={f.drawFee} onSet={(n) => set({ drawFee: n })} placeholder="0" aria="Inspection fee per draw" />
      </Row>
      {draws.length > 0 ? (<>
        <div style={{ display: "grid", gridTemplateColumns: "28px minmax(0,1fr) 70px 110px", gap: 8, padding: "6px 16px", borderTop: line, ...head }}>
          <span>#</span><span>Phase</span><span>Month</span><span style={{ textAlign: "right" }}>Lender pays</span>
        </div>
        {draws.map((d) => (
          <div key={d.n} style={{ display: "grid", gridTemplateColumns: "28px minmax(0,1fr) 70px 110px", gap: 8, padding: "7px 16px", borderTop: line, fontSize: 14, alignItems: "baseline" }}>
            <span style={{ fontWeight: 700 }}>{d.n}</span>
            <span style={{ minWidth: 0 }}>{d.label}{d.items.length ? <span style={{ display: "block", fontSize: 12, color: T.textSecondary, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{d.items.join(", ")}</span> : null}</span>
            <span>{d.month}</span>
            <span style={{ textAlign: "right", fontWeight: 600 }}>{usd(d.amount)}</span>
          </div>
        ))}
        <div style={{ padding: "8px 16px 12px", borderTop: line, fontSize: 12.5, color: T.textSecondary }}>
          {`${f.rehabFundPct}% of each phase is the lender's; the investor pays the rest as the work goes.`}
          {f.drawFee ? ` ${draws.length} inspections at ${usd(f.drawFee)}: ${usd(f.drawFee * draws.length)}.` : ""}
        </div>
      </>) : (
        <div style={{ padding: "10px 16px 12px", borderTop: line, fontSize: 13, color: T.textSecondary }}>Enter the price, renovation budget and ARV to lay out the draws.</div>
      )}
    </Panel>
  );
  const interestPanel = (
    <Panel title="Interest" tag="Interest-only">
      <Row label="Charged on" hint={lender && lender.interestOn ? `${lender.name}: ${lender.interestOn === "full" ? "the whole loan" : "money drawn"}` : "Ask the lender"}>
        <Toggle aria="Interest charged on" value={f.interestOn} onSet={(v) => set({ interestOn: v })}
          options={[{ value: "full", label: "Whole loan" }, { value: "drawn", label: "Money drawn" }]} />
      </Row>
      {exit ? (
        <div style={{ padding: "9px 16px 12px", borderTop: line, fontSize: 13, color: T.textSecondary, lineHeight: 1.55 }}>
          {f.interestOn === "drawn" && exit.drawn
            ? `${usd(exit.interest)} over ${exit.hold} months: ${usd(exit.firstMonth)} the first month, ${usd(monthly)} once every draw is out. On the whole loan it would be ${usd(exit.fullInterest)}.`
            : `${usd(monthly)} a month on the whole ${usd(s.loan)} from closing: ${usd(exit.interest)} over ${exit.hold} months. Most lenders charge it this way (Park Place does).`}
        </div>
      ) : null}
    </Panel>
  );

  // ── Deal Analysis ──
  const sum = (k, v) => (
    <div key={k} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: "6px 16px", borderTop: line, fontSize: 14 }}>
      <span style={{ color: T.textSecondary }}>{k}</span><span style={{ fontWeight: 600, textAlign: "right" }}>{v}</span>
    </div>
  );
  const expTxt = [e.flips != null ? `${e.flips} flips` : null, e.refiHolds != null ? `${e.refiHolds} refi-holds` : null, e.years != null ? `${e.years} yrs` : null].filter(Boolean).join(" · ");
  const summary = (
    <Panel title="Deal summary" tag="From the Scenario step">
      {sum("Loan program", `Fix & Flip ${refi ? "Refinance" : "Purchase"}`)}
      {sum("Property", [propType, propertyAddress].filter(Boolean).join(" · ") || "—")}
      {sum(refi ? "As-is value" : "Purchase price", usd(salesPrice))}
      {!refi && sum("Down payment", s ? `${Math.round(s.downPct * 100) / 100}% · ${usd(s.down)}` : "—")}
      {refi && sum("Payoff · cash out", s ? `${usd(s.payoff)} · ${usd(s.cashOut)}` : "—")}
      {sum("Renovation · funded", f.rehab ? `${usd(f.rehab)} · ${f.rehabFundPct}%` : "—")}
      {sum("Total loan", s ? `${usd(s.loan)} · ${pct1(s.ltc)} LTC` : "—")}
      {sum("ARV · LTARV", f.arv ? `${usd(f.arv)} · ${s ? pct1(s.arvLtv) : "—"}` : "—")}
      {sum("Term · reserves", `${f.months} months · ${f.irMonths ? `${f.irMonths} mo IR` : "no IR"}`)}
      {sum("Experience", expTxt || "—")}
    </Panel>
  );
  const holdOpts = [3, 4, 5, 6, 7, 8, 9, 10, 12, 15, 18, 24];
  if (!holdOpts.includes(f.months)) holdOpts.push(f.months);
  const assumptions = (
    <Panel title="Sale & holding assumptions">
      <Row label="Agent Fees" hint="Percent of ARV"><NumField ctx={ctx} value={f.agentPct} suffix="%" onSet={(n) => set({ agentPct: n ?? 0 })} aria="Agent fees percent" /></Row>
      <Row label="Seller Closing Costs" hint="Escrow, title, transfer tax · % of ARV"><NumField ctx={ctx} value={f.closePct} suffix="%" onSet={(n) => set({ closePct: n ?? 0 })} aria="Seller closing costs percent" /></Row>
      <Row label="Hold Period" hint="Closing to sale">
        <Pick aria="Hold period" value={String(f.holdMonths || f.months)} options={holdOpts.sort((a, b) => a - b).map((m) => ({ value: String(m), label: `${m} months${m === f.months && !f.holdMonths ? " (the term)" : ""}` }))}
          onSet={(v) => set({ holdMonths: Number(v) === f.months ? null : Number(v) })} />
      </Row>
      <Row label="Interest Rate" hint="Interest-only on the total loan" shared><NumField ctx={ctx} value={rate || null} suffix="%" onSet={(n) => n != null && setRate(n)} aria="Interest rate" disabled={!setRate} /></Row>
      <Row label="Other Holding Costs" hint="Taxes, insurance, utilities · a month"><NumField ctx={ctx} money value={f.holdingMo} onSet={(n) => set({ holdingMo: n })} placeholder="0" aria="Other holding costs" /></Row>
    </Panel>
  );
  const pl = (k, v, strong) => (
    <div key={k} style={{ display: "flex", justifyContent: "space-between", gap: 10, padding: strong ? "11px 16px" : "7px 16px", borderTop: line, fontSize: strong ? 16 : 14, fontWeight: strong ? 800 : 500, background: strong ? T.subFoot : "transparent" }}>
      <span>{k}</span><span style={{ whiteSpace: "nowrap", color: strong ? (v >= 0 ? (T.sumGood || T.green) : T.red) : v < 0 ? T.text : T.text }}>{usd(v)}</span>
    </div>
  );
  const profit = (
    <Panel title="Projected net profit" tag="Sale at the ARV">
      {!exit ? (
        <div style={{ padding: "12px 16px", fontSize: 14, color: T.textSecondary }}>{`Enter the ${refi ? "as-is value" : "purchase price"}, renovation budget and ARV to see the projected profit.`}</div>
      ) : (<>
        {pl("Sale price (ARV)", exit.sale)}
        {pl(`Agent fees (${f.agentPct}%)`, -exit.agent)}
        {pl(`Seller closing costs (${f.closePct}%)`, -exit.closing)}
        {pl("Loan payoff", -exit.payoff)}
        {pl(`Interest, ${exit.hold} months${exit.drawn ? " (on money drawn)" : ""}`, -exit.interest)}
        {exit.drawFees > 0 && pl(`Draw inspections (${exit.draws.length})`, -exit.drawFees)}
        {exit.holding > 0 && pl(`Holding costs, ${exit.hold} months`, -exit.holding)}
        {pl(refi ? "Cash in the house (paid, less cash back now)" : `Cash to close${s && s.borrowerRehab > 0 ? " + rehab paid" : ""}`, -exit.cashIn)}
        {pl("Projected net profit", exit.profit, true)}
        <div style={{ padding: "8px 16px 12px", fontSize: 12.5, color: T.textSecondary, borderTop: line }}>
          {exit.returnOnCash != null ? `${Math.round(exit.returnOnCash * 100)}% on the investor's ${usd(exit.cashIn + exit.interest + exit.holding + exit.drawFees)}. ` : ""}
          An estimate for the client, selling at the ARV. Lender points are in the closing costs.
        </div>
      </>)}
    </Panel>
  );

  const stepBtn = (k, n, label) => {
    const on = step === k;
    return (
      <button key={k} type="button" onClick={() => setStep(k)} aria-pressed={on}
        style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "7px 16px", borderRadius: 9999, border: "none", background: on ? T.blue : "transparent", color: on ? "#fff" : T.textSecondary, fontFamily: FONT, fontWeight: 600, fontSize: 14, cursor: "pointer" }}>
        <span style={{ width: 20, height: 20, borderRadius: 10, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 12, background: on ? "rgba(255,255,255,0.25)" : T.pillBg }}>{n}</span>{label}
      </button>
    );
  };
  const col = { display: "flex", flexDirection: "column", minWidth: 0 };
  return (
    <div ref={ref} style={{ fontFamily: FONT, color: T.text }}>
      <Sec hero title="Flip Deal">
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap", margin: "0 0 12px" }}>
          <div style={{ display: "inline-flex", background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 9999, padding: 3 }}>
            {stepBtn("scenario", 1, "Scenario")}{stepBtn("scope", 2, "Scope of Work")}{stepBtn("analysis", 3, "Deal Analysis")}
          </div>
          <span style={{ fontSize: 13, color: T.textSecondary }}>
            {step === "scenario" ? "The deal, the investor and the email to lenders. Fields with a blue edge are the Blueprint's own."
              : step === "scope" ? "The rehab budget line by line, the way lenders want it, and the draws it pays out in."
              : "The same numbers, as the client's profit if it sells at the ARV."}
          </span>
        </div>
        {conditionNotes}
        {step === "scenario" ? (<>
          <div style={{ display: "grid", gridTemplateColumns: two ? "minmax(0,1.1fr) minmax(0,1fr)" : "minmax(0,1fr)", gap: 14, alignItems: "start" }}>
            <div style={col}>{structure}</div>
            <div style={col}>{borrower}{vesting}{project}{broker}</div>
          </div>
          {emailCard}
        </>) : step === "scope" ? (<>
          {lineItems}
          <div style={{ display: "grid", gridTemplateColumns: two ? "minmax(0,1fr) minmax(0,1fr)" : "minmax(0,1fr)", gap: 14, alignItems: "start" }}>
            <div style={col}>{drawPanel}{interestPanel}</div>
            <div style={col}>{projectSummary}</div>
          </div>
        </>) : (
          <div style={{ display: "grid", gridTemplateColumns: two ? "minmax(0,1fr) minmax(0,1fr)" : "minmax(0,1fr)", gap: 14, alignItems: "start" }}>
            <div style={col}>{summary}</div>
            <div style={col}>{assumptions}{profit}</div>
          </div>
        )}
        {!isDesktop && <div style={{ height: 8 }} />}
      </Sec>
    </div>
  );
}
