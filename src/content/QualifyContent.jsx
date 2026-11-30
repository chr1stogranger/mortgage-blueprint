import { FONT } from "../lib/fonts.js";
import { blueFill } from "../lib/onColor.js";
import React from "react";
import Icon from "../Icon";
import { devCheckProps } from "../lib/devPropCheck.js";
import { getApplyUrl } from "../lib/applyUrl.js";
import { solveMaxPrice, solveScenarioPrice, maxDtiOverrideFor, MAX_DTI_EDITABLE_TYPES, MAX_DTI_INPUT_RANGE } from "../lib/affordability.js";
import { repayPillar, HELOC_RULES } from "../lib/nonQm.js";
import { DscrPanel, AssetProgramTable } from "../components/NonQmPanels.jsx";
// AMI lookup is no longer rendered in the Debt to Income Summary card. The
// old src/data/caAmi.js table was removed (recover from git history if needed).


// ─────────────────────────────────────────────────────────────────────────
// Debt to Income Summary — mirrors Christo's client-walkthrough spreadsheet.
// 3-column body (Income / Area Median Income / Debts) + Qualifying Ratios footer.
//
// MATH:
//   Income Min  = totalDebts ÷ maxDTI      → minimum monthly income to qualify
//   Income Δ    = currentIncome − Income Min   (negative = shortfall, red)
//   Debts Max   = currentIncome × maxDTI    → max debts allowed at current income
//   Debts Δ     = currentDebts − Debts Max  (positive = overshoot, red)
//   HTI         = housingPayment ÷ income   (front-end ratio)
//   DTI         = totalDebts ÷ income       (back-end ratio)
//
// HTI Max:  47% for FHA only — other programs (Conv/VA/Jumbo) have no front-end cap.
// DTI Max:  pulled from calc.maxDTI (program-specific).
// ─────────────────────────────────────────────────────────────────────────
// Max DTI cell in Qualifying Ratios. LOs click it to enter what AUS allows on
// this file. Blank or the program default clears the override; an out-of-range
// number is a typo, so the current value stays.
function MaxDtiEdit({ T, valuePct, defaultPct, loanType, onSet, onClear }) {
  const [draft, setDraft] = React.useState(null);
  const commit = () => {
    const n = parseFloat(draft);
    setDraft(null);
    if (isNaN(n) || Math.abs(n - defaultPct) < 0.005) onClear();
    else if (n >= MAX_DTI_INPUT_RANGE.min && n <= MAX_DTI_INPUT_RANGE.max) onSet(Math.round(n * 100) / 100);
  };
  const shared = { fontSize: 12, fontWeight: 600, color: T.blue, textAlign: "right", fontFamily: FONT };
  if (draft !== null) return (
    <input
      autoFocus
      type="text"
      inputMode="decimal"
      aria-label={`Max DTI for ${loanType}, percent`}
      value={draft}
      onFocus={(e) => e.target.select()}
      onChange={(e) => { const raw = e.target.value.replace(/[^0-9.]/g, ""); if (/^\d*\.?\d*$/.test(raw)) setDraft(raw); }}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === "Enter") commit(); if (e.key === "Escape") setDraft(null); }}
      style={{ ...shared, width: 56, justifySelf: "end", background: "transparent", border: `1px solid ${T.blue}`, borderRadius: 6, padding: "1px 4px", outline: "none" }}
    />
  );
  return (
    <button
      type="button"
      aria-label={`Change max DTI for ${loanType}, now ${valuePct.toFixed(2)} percent`}
      title="Change this when AUS caps the file differently"
      onClick={() => setDraft(String(valuePct))}
      style={{ ...shared, justifySelf: "end", display: "inline-flex", alignItems: "center", gap: 4, background: "none", border: "none", padding: 0, cursor: "pointer" }}
    >
      <Icon name="edit" size={11} />{valuePct.toFixed(2)}%
    </button>
  );
}

function DebtToIncomeSummary({
  T, fmt, pct, isDesktop = true,
  calc, loanType,
  canEditMaxDti = false, maxDtiOverrides, setMaxDtiOverrides,
  incomes = [], subjectRentalIncome = 0, otherIncome = 0, otherIncome2 = 0,
  reos = [], debts = [], debtFree = false,
  propertyCounty = "", propertyState = "California",
}) {
  // ── Income & debts — straight from the engine (Christo 2026-09-24) ──
  // This block used to re-add everything itself and drifted from the header:
  // it took calc.totalPayment (which is ALREADY housing + debts + REO) as
  // "housing", then added the debts and REO on top again, and read REO
  // fields that don't exist (r.taxes vs r.reoTax). Result: 49.6% here vs the
  // header's 40.1%. Now each row is an engine term and the totals ARE
  // calc.qualifyingIncome / calc.totalPayment, so DTI = calc.yourDTI.
  const employmentIncome = Number(calc?.employmentMonthlyIncome) || 0;
  const otherTotal = (Number(otherIncome) || 0) + (Number(otherIncome2) || 0);
  const investmentIncome = Number(calc?.reoPositiveIncome) || 0;
  const totalMonthlyIncome = Number(calc?.qualifyingIncome) || 0;
  // Subject-property rent as it qualifies (75%): whatever the engine adds
  // beyond employment, other income and REO net income.
  const subjectPropIncome = Math.max(0, totalMonthlyIncome - employmentIncome - otherTotal - investmentIncome);
  const totalAnnualIncome = totalMonthlyIncome * 12;

  const totalDebts = Number(calc?.totalPayment) || 0;
  const monthlyLiabilities = Number(calc?.totalMonthlyDebts) || 0;
  const primarySecondaryHomeExpenses = Number(calc?.reoPrimaryDebt) || 0;
  const investmentReNet = Math.max(0, (Number(calc?.reoNegativeDebt) || 0) - primarySecondaryHomeExpenses);
  // Housing as DTI counts it (investment purchases net 75% of subject rent).
  const newHousingPiti = Math.max(0, totalDebts - monthlyLiabilities - (Number(calc?.reoNegativeDebt) || 0));
  const totalAnnualDebts = totalDebts * 12;

  // ── Qualifying caps & deltas ──
  // calc.maxDTI is ALREADY a 0–1 fraction (e.g. 0.50 for Conventional) —
  // don't divide by 100 again. The old `/ 100` turned 0.50 into 0.005,
  // which displayed as "0.50%" and blew up Income Min (debts ÷ 0.005).
  const maxDTI = Number(calc?.maxDTI) || 0.5;
  const isFHA = loanType === "FHA";
  const maxHTI = isFHA ? 0.47 : null;                  // FHA front-end cap
  const defaultMaxPct = (Number(calc?.maxDTIDefault) || 0.5) * 100;
  const maxDtiEditable = canEditMaxDti && !!setMaxDtiOverrides && MAX_DTI_EDITABLE_TYPES.includes(loanType);
  const clearMaxDti = () => { const next = { ...(maxDtiOverrides || {}) }; delete next[loanType]; setMaxDtiOverrides(next); };

  const incomeMin = totalDebts > 0 ? totalDebts / maxDTI : 0;
  const incomeDelta = totalMonthlyIncome - incomeMin;
  const debtsMax = totalMonthlyIncome * maxDTI;
  const debtsDelta = totalDebts - debtsMax;

  // Personal ratios
  const personalHTI = totalMonthlyIncome > 0 ? newHousingPiti / totalMonthlyIncome : 0;
  const personalDTI = totalMonthlyIncome > 0 ? totalDebts / totalMonthlyIncome : 0;

  // ─── Render helpers ───
  // Headers (Debt to Income Summary / Qualifying Ratios) use the same soft
  // light-indigo tint + indigo text treatment as the Payment Breakdown header
  // in CalculatorContent so all sub-section banners read consistently.
  const headerStyle = {
    background: T.subHead,
    color: T.subHeadText,
    borderBottom: `1px solid ${T.subHeadBorder}`,
    padding: "10px 16px",
    fontSize: 11,
    fontWeight: 700,
    fontFamily: FONT,
    letterSpacing: 1.5,
    textTransform: "uppercase",
    textAlign: "center",
  };
  const subHeaderStyle = {
    background: `${T.blue}12`,
    padding: "8px 12px",
    fontSize: 10,
    fontWeight: 700,
    fontFamily: FONT,
    color: T.blue,
    letterSpacing: 1.2,
    textTransform: "uppercase",
    borderBottom: `1px solid ${T.separator}`,
    textAlign: "center",
  };
  const rowStyle = {
    display: "flex", justifyContent: "space-between", alignItems: "center",
    padding: "8px 12px", borderBottom: `1px solid ${T.separator}`,
    fontSize: 12, fontFamily: FONT,
  };
  const totalRowStyle = {
    ...rowStyle,
    // minHeight keeps both green Total bands the same height. On mobile the
    // income label "Total Monthly Income" wraps to two lines while "Total Debts"
    // stays one line — without this the Debts band only reaches ~2/3 of the
    // Income band's height. (Christo 2026-06-02.)
    minHeight: 48,
    boxSizing: "border-box",
    // Soft blue to match the table's blue header system — totals are facts,
    // not a pass/fail signal, so they don't get the qualification green.
    background: `${T.blue}0d`,
    fontWeight: 700,
    color: T.text,
  };
  const cellLabel = { color: T.textSecondary };
  const cellValue = { color: T.text, fontWeight: 600, fontFamily: FONT };
  const divider = `1px solid ${T.separator}`;

  // The Income and Debts line items, paired row-by-row. Rendered into ONE grid
  // (below) in row-major order so each grid row sizes to the TALLER of its two
  // cells — this is what actually keeps the columns aligned when one label wraps
  // to 3 lines ("Monthly Employment Income") and the other to 2 ("New Housing
  // PITI Payment"). A per-cell minHeight floor can't do this: if a single cell
  // exceeds the floor, only that column grows. (Christo 2026-07-03, grid rewrite.)
  const lineItemPairs = [
    { l: { label: "Monthly Employment Income",  value: employmentIncome },  r: { label: "New Housing PITI Payment",     value: newHousingPiti } },
    { l: { label: "Subject Property Income",     value: subjectPropIncome }, r: { label: "Monthly Liabilities (Credit)", value: monthlyLiabilities } },
    { l: { label: "Investment Property Income",  value: investmentIncome },  r: { label: "Primary & Secondary Home",     value: primarySecondaryHomeExpenses } },
    { l: { label: "Other Monthly Income",        value: otherTotal },        r: { label: isDesktop ? "Investment Real Estate Net" : "Invest. Real Estate Net", value: investmentReNet } },
  ];

  // A single label/value grid cell. `left` adds the vertical divider.
  const Cell = ({ label, value, left, style, labelStyle, valueStyle }) => (
    <div style={{ ...rowStyle, boxSizing: "border-box", borderRight: left ? divider : "none", ...style }}>
      <span style={{ ...cellLabel, ...labelStyle }}>{label}</span>
      <span style={{ ...cellValue, ...valueStyle }}>{value}</span>
    </div>
  );

  return (
    <div style={{
      background: T.card,
      border: `1px solid ${T.cardBorder}`,
      borderRadius: 14,
      overflow: "hidden",
      marginBottom: 16,
      boxShadow: `0 0 0 1px ${T.blue}10`,
    }}>
      {/* Top header band */}
      {/* Title on the Plaid band, white type (Chris 2026-11-29). */}
      <div style={T.plaid ? { ...headerStyle, ...T.band, boxShadow: "none", borderBottom: "none" } : headerStyle}>Debt to Income Summary</div>

      {/* 2-column body — Income | Debts rendered as ONE grid so each row's two
          cells share a height (grid row = tallest cell). AMI removed per Christo. */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 0, alignItems: "stretch" }}>
        {/* Sub-headers */}
        <div style={{ ...subHeaderStyle, borderRight: divider }}>Income</div>
        <div style={subHeaderStyle}>Debts</div>

        {/* Line items — interleaved left/right so grid keeps them aligned */}
        {lineItemPairs.map((p, i) => (
          <React.Fragment key={i}>
            <Cell left label={p.l.label} value={fmt(p.l.value)} />
            <Cell label={p.r.label} value={fmt(p.r.value)} />
          </React.Fragment>
        ))}

        {/* Totals (green band) */}
        <Cell left label="Total Monthly Income" value={fmt(totalMonthlyIncome)}
          style={{ ...totalRowStyle, borderRight: divider }} labelStyle={{ color: T.text }} valueStyle={{ color: T.text, fontWeight: 700 }} />
        <Cell label="Total Debts" value={fmt(totalDebts)}
          style={totalRowStyle} labelStyle={{ color: T.text }} valueStyle={{ color: T.text, fontWeight: 700 }} />

        {/* Total Annual */}
        <Cell left label="Total Annual" value={fmt(totalAnnualIncome)}
          style={{ background: `${T.blue}06` }} labelStyle={{ fontSize: 11, color: T.textSecondary, fontWeight: 600 }} valueStyle={{ fontSize: 11, color: T.textSecondary, fontWeight: 600 }} />
        <Cell label="Total Annual" value={fmt(totalAnnualDebts)}
          style={{ background: `${T.blue}06` }} labelStyle={{ fontSize: 11, color: T.textSecondary, fontWeight: 600 }} valueStyle={{ fontSize: 11, color: T.textSecondary, fontWeight: 600 }} />

        {/* Min / Max */}
        <Cell left label="Min" value={fmt(incomeMin)}
          style={{ background: `${T.bg || "#fafafa"}`, padding: "10px 12px" }} labelStyle={{ fontSize: 11, color: T.textTertiary, letterSpacing: 0.6, textTransform: "uppercase" }} />
        <Cell label="Max" value={fmt(debtsMax)}
          style={{ background: `${T.bg || "#fafafa"}`, padding: "10px 12px" }} labelStyle={{ fontSize: 11, color: T.textTertiary, letterSpacing: 0.6, textTransform: "uppercase" }} />

        {/* Delta */}
        <Cell left label="Delta" value={`${incomeDelta < 0 ? "−" : ""}${fmt(Math.abs(incomeDelta))}`}
          style={{ background: incomeDelta < 0 ? `${T.red}10` : `${T.green}10` }}
          labelStyle={{ fontSize: 11, letterSpacing: 0.6, textTransform: "uppercase", color: incomeDelta < 0 ? T.red : T.green, fontWeight: 700 }}
          valueStyle={{ color: incomeDelta < 0 ? T.red : T.green, fontWeight: 700 }} />
        <Cell label="Delta" value={`${debtsDelta > 0 ? "+" : ""}${fmt(debtsDelta)}`}
          style={{ background: debtsDelta > 0 ? `${T.red}10` : `${T.green}10` }}
          labelStyle={{ fontSize: 11, letterSpacing: 0.6, textTransform: "uppercase", color: debtsDelta > 0 ? T.red : T.green, fontWeight: 700 }}
          valueStyle={{ color: debtsDelta > 0 ? T.red : T.green, fontWeight: 700 }} />
      </div>

      {/* Qualifying Ratios footer — same soft tint as the top header */}
      <div style={{
        background: T.subHead,
        color: T.subHeadText,
        borderTop: `1px solid ${T.subHeadBorder}`,
        padding: "8px 16px",
        fontSize: 11,
        fontWeight: 700,
        fontFamily: FONT,
        letterSpacing: 1.5,
        textTransform: "uppercase",
        textAlign: "center",
      }}>Qualifying Ratios</div>
      <div style={{ padding: "10px 16px", display: "grid", gridTemplateColumns: "1.4fr 0.8fr 0.8fr", gap: 6 }}>
        {/* Header row */}
        <div></div>
        <div style={{ fontSize: 10, fontWeight: 700, color: T.textTertiary, fontFamily: FONT, letterSpacing: 1, textTransform: "uppercase", textAlign: "right" }}>Personal</div>
        <div style={{ fontSize: 10, fontWeight: 700, color: T.textTertiary, fontFamily: FONT, letterSpacing: 1, textTransform: "uppercase", textAlign: "right" }}>Max</div>
        {/* HTI row */}
        <div style={{ fontSize: 12, color: T.textSecondary }}>Housing-to-Income (HTI)</div>
        <div style={{ fontSize: 12, fontWeight: 600, color: T.text, textAlign: "right", fontFamily: FONT }}>{(personalHTI * 100).toFixed(2)}%</div>
        <div style={{ fontSize: 12, fontWeight: 600, color: T.textSecondary, textAlign: "right", fontFamily: FONT }}>{maxHTI ? `${(maxHTI * 100).toFixed(2)}%` : "—"}</div>
        {/* DTI row */}
        <div style={{ fontSize: 12, color: T.textSecondary }}>Total Debt-to-Income (DTI)</div>
        <div style={{ fontSize: 12, fontWeight: 600, color: personalDTI > maxDTI ? T.red : T.text, textAlign: "right", fontFamily: FONT }}>{(personalDTI * 100).toFixed(2)}%</div>
        {maxDtiEditable
          ? <MaxDtiEdit T={T} valuePct={maxDTI * 100} defaultPct={defaultMaxPct} loanType={loanType} onSet={(v) => setMaxDtiOverrides({ ...(maxDtiOverrides || {}), [loanType]: v })} onClear={clearMaxDti} />
          : <div style={{ fontSize: 12, fontWeight: 600, color: T.textSecondary, textAlign: "right", fontFamily: FONT }}>{(maxDTI * 100).toFixed(2)}%</div>}
      </div>
      {maxDtiEditable && calc?.maxDTIOverridden && (
        <div style={{ padding: "0 16px 10px", fontSize: 11, color: T.textTertiary, textAlign: "right" }}>
          Set for this scenario. {loanType} default is {defaultMaxPct.toFixed(defaultMaxPct % 1 ? 2 : 0)}%.{" "}
          <button type="button" onClick={clearMaxDti} style={{ background: "none", border: "none", padding: 0, color: T.blue, fontSize: 11, fontWeight: 600, cursor: "pointer", fontFamily: FONT }}>Reset</button>
        </div>
      )}
    </div>
  );
}

export default function QualifyContent(props) {
  // Dev-only guard for curated-props drift (see src/lib/devPropCheck.js).
  if (import.meta.env.DEV) devCheckProps("QualifyContent", props, ["T", "maxDtiOverrides", "setMaxDtiOverrides", "canEditMaxDti", "isDesktop", "calc", "fmt", "pct", "isRefi", "loanType", "firstTimeBuyer", "downPct", "setDownPct", "creditScore", "setCreditScore", "refiPurpose", "refiLtvCheck", "allGood", "someGood", "refiPillarCount", "purchPillarCount", "setTab", "handlePillarClick", "isPulse", "isTabUnlocked", "markTouched", "affordIncome", "affordDebts", "affordDown", "affordTerm", "affordRate", "affordLoanType", "affordTargetDTI", "setAffordTargetDTI", "debts", "debtFree", "salesPrice", "setSalesPrice", "rate", "setRate", "term", "setTerm", "setLoanType", "userLoanTypeRef", "setAutoJumboSwitch", "confirmAffordApply", "setConfirmAffordApply", "getHighBalLimit", "propType", "StopLight", "Card", "Sec", "Inp", "Note", "Progress", "Hero", "MRow", "GuidedNextButton"]);
  const {
  T, isDesktop, calc, fmt, pct,
  isRefi, loanType, firstTimeBuyer, downPct, setDownPct,
  creditScore, setCreditScore,
  refiPurpose, refiLtvCheck,
  allGood, someGood, refiPillarCount, purchPillarCount,
  setTab, handlePillarClick,
  isPulse, isTabUnlocked, markTouched,
  affordIncome: _propAffordIncome, affordDebts: _propAffordDebts, affordDown: _propAffordDown,
  affordTerm: _propAffordTerm, affordRate: _propAffordRate, affordLoanType: _propAffordLoanType,
  affordTargetDTI, setAffordTargetDTI,
  debts, debtFree,
  salesPrice, setSalesPrice, rate, setRate, term, setTerm,
  setLoanType, userLoanTypeRef, setAutoJumboSwitch,
  confirmAffordApply, setConfirmAffordApply,
  getHighBalLimit, propType,
  // New props for the Debt to Income Summary block (replaces old DTI bar).
  incomes = [], subjectRentalIncome = 0, otherIncome = 0, otherIncome2 = 0,
  reos = [], propertyCounty = "", propertyState = "California",
  StopLight, Card, Sec, Inp, Note, Progress, Hero, MRow,
  GuidedNextButton,
  maxDtiOverrides, setMaxDtiOverrides, canEditMaxDti = false,
} = props;

  // Affordability inputs: prefer the synced state (when user lands on Qualify/Overview the parent's
  // useEffect copies calc.X into these), but fall back to live calc values so the calc never
  // reports "debts exceed DTI" just because the sync hasn't run yet (data loads async on first render).
  const affordIncome = _propAffordIncome > 0 ? _propAffordIncome : Math.round(calc.qualifyingIncome || 0);
  const affordDebts = _propAffordDebts > 0 ? _propAffordDebts : Math.round((calc.totalMonthlyDebts || 0) + (calc.reoNegativeDebt || 0));
  const affordDown = _propAffordDown > 0 ? _propAffordDown : (calc.totalForClosing || 0);
  const affordRate = _propAffordRate > 0 ? _propAffordRate : rate;
  const affordTerm = _propAffordTerm > 0 ? _propAffordTerm : term;
  const affordLoanType = _propAffordLoanType || loanType;
  return (<>

 {/* Header: Qualification + Full Details link */}
 <div data-field="qualify-section" className={isPulse && isPulse("qualify-section")} onClick={() => markTouched && markTouched("qualify-section")} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 8, marginBottom: 12 }}>
  <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: T.text, letterSpacing: "-0.02em", fontFamily: FONT }}>Qualification</h2>
  <a onClick={(e) => { e.preventDefault(); document.getElementById("qualify-details")?.scrollIntoView({ behavior: "smooth", block: "start" }); }}
   style={{ fontSize: 13, fontWeight: 600, color: T.blue, cursor: "pointer", fontFamily: FONT, textDecoration: "none" }}>Full Details →</a>
 </div>

 {/* 5 Pillars (StopLight) — moved ABOVE FICO Score per Christo's spec.
     hideBanner because we render our own PRE-QUALIFIED celebration card below. */}
 <div>
  <StopLight hideBanner onPillarClick={handlePillarClick} checks={isRefi ? [
   { label: "FICO", ok: calc.ficoCheck === "Good!" ? true : calc.ficoCheck === "—" ? null : false, sub: creditScore > 0 ? `${creditScore} / ${calc.ficoMin}+` : "Enter score", icon: "bar-chart", fullLabel: "Credit Score (FICO)", detail: `Min ${calc.ficoMin} for ${loanType}. ${creditScore >= 740 ? "Excellent: best pricing tier." : creditScore >= calc.ficoMin ? `Meets minimum. 740+ unlocks better pricing.` : creditScore > 0 ? `Need ${calc.ficoMin - creditScore} more points.` : "Enter your middle FICO score."}`, action: "Edit credit score" },
   { ...repayPillar(calc, { fmt, pct, loanType }), icon: "scale" },
   calc.heloc && calc.heloc.standalone ? { label: "CLTV", ok: refiLtvCheck === "Good!" ? true : refiLtvCheck === "—" ? null : false, sub: calc.heloc.line.cltv > 0 ? `${pct(calc.heloc.line.cltv, 0)} / ${Math.round(HELOC_RULES.maxCltv * 100)}%` : "Enter home value", icon: "home", fullLabel: "Combined Loan-to-Value", detail: calc.heloc.line.cltv > 0 ? `First mortgage ${fmt(calc.heloc.firstBalance)} + HELOC line ${fmt(calc.heloc.line.line)} = ${pct(calc.heloc.line.cltv, 1)} of the home's value. Max ${Math.round(HELOC_RULES.maxCltv * 100)}%.` : "Enter the home value and current balance in Setup.", action: "Edit loan details" } :
   { label: "LTV", ok: refiLtvCheck === "Good!" ? true : refiLtvCheck === "—" ? null : false, sub: calc.refiNewLTV > 0 ? `${pct(calc.refiNewLTV, 0)} / ${refiPurpose === "Cash-Out" ? "80%" : "95%"}` : "Enter loan details", icon: "home", fullLabel: "Loan-to-Value", detail: calc.refiNewLTV > 0 ? `New LTV: ${pct(calc.refiNewLTV, 1)}. Max ${refiPurpose === "Cash-Out" ? "80%" : "95%"} for ${refiPurpose} refi. ${calc.refiNewLTV <= 0.80 ? "Below 80%: no PMI required." : ""}` : "Enter your current loan details in Setup to calculate LTV.", action: "Edit loan details" },
  ] : [
   { label: "FICO", ok: calc.ficoCheck === "Good!" ? true : calc.ficoCheck === "—" ? null : false, sub: creditScore > 0 ? `${creditScore} / ${calc.ficoMin}+` : "Enter score", icon: "bar-chart", fullLabel: "Credit Score (FICO)", detail: `Min ${calc.ficoMin} for ${loanType}. ${creditScore >= 740 ? "Excellent: best pricing tier." : creditScore >= calc.ficoMin ? `Meets minimum. 740+ unlocks better pricing.` : creditScore > 0 ? `Need ${calc.ficoMin - creditScore} more points.` : "Enter your middle FICO score."}`, action: "Edit credit score" },
   { label: "Down", ok: !isRefi && !(salesPrice > 0) ? null : calc.dpWarning === null, sub: `${downPct}% / ${calc.minDPpct}%+`, icon: "home", fullLabel: "Down Payment", detail: `Min ${calc.minDPpct}%${loanType === "Conventional" && calc.threePctPath === "fthb" ? " (FTHB)" : loanType === "Conventional" && calc.threePctPath === "homeready" ? " (HomeReady)" : ""} for ${loanType}. Yours: ${downPct}% = ${fmt(calc.dp)}. ${downPct >= 20 ? "No mortgage insurance required!" : `PMI required until 80% LTV.`}`, action: "Adjust down payment" },
   { ...repayPillar(calc, { fmt, pct, loanType }), icon: "scale" },
   { label: "Cash", ok: calc.cashCheck === "Good!" ? true : calc.cashCheck === "—" ? null : false, sub: calc.totalForClosing > 0 ? `${fmt(calc.totalForClosing)}` : "Add assets", icon: "dollar", fullLabel: "Cash to Close", detail: `Need ${fmt(calc.cashToClose)} (down payment + closing costs – credits). ${calc.totalForClosing > 0 ? `Have ${fmt(calc.totalForClosing)} verified. ${calc.totalForClosing >= calc.cashToClose ? "Fully funded!" : `Short ${fmt(calc.cashToClose - calc.totalForClosing)}.`}` : "Add assets to verify funds."}`, action: "Edit assets" },
   { label: "Reserves", ok: calc.resCheck === "Good!" ? true : calc.resCheck === "—" ? null : false, sub: calc.totalReserves > 0 ? `${fmt(calc.totalReserves)}` : "Add assets", icon: "landmark", fullLabel: "Reserves", detail: `${calc.qualMethod === "assets" ? "Built into each asset program's test, so none extra here" : `${calc.reserveMonths} months required (${loanType === "Jumbo" || loanType === "DSCR" ? loanType : "standard"}) = ${fmt(calc.reservesReq)}`}. ${calc.totalReserves > 0 ? `Have ${fmt(calc.totalReserves)}. ${calc.totalReserves >= calc.reservesReq ? "Fully funded!" : `Short ${fmt(calc.reservesReq - calc.totalReserves)}.`}` : "Add assets to verify reserves."}`, action: "Edit assets" },
  ]} />
 </div>

 {/* FICO Score — slider + numeric input. Moved BELOW pillars per Christo's spec. */}
 <div style={{ marginTop: 16 }}>
  <Card>
   <div style={{ fontSize: 11, fontWeight: 600, color: T.textTertiary, fontFamily: FONT, letterSpacing: 1.2, textTransform: "uppercase", marginBottom: 10 }}>FICO Score</div>
   <div data-field="qualify-fico" className={isPulse("qualify-fico")} style={{ display: "flex", alignItems: "center", gap: isDesktop ? 14 : 8 }}>
    <input type="text" inputMode="numeric" aria-label="Credit score" value={creditScore === 0 ? "" : creditScore} placeholder="720"
     onChange={e => { const v = e.target.value.replace(/\D/g, ""); if (v === "") { setCreditScore(0); return; } const n = Math.min(parseInt(v, 10), 850); setCreditScore(n); }}
     onBlur={() => { if (creditScore > 0 && creditScore < 300) setCreditScore(300); }}
     /* Explicit width + minWidth 0: a text input's intrinsic min width beat
        the 62px flex-basis on mobile, ballooning the box and crushing the
        slider down to a lone thumb under the badge (Christo 2026-09-23). */
     style={{ flex: isDesktop ? "0 0 90px" : "0 0 62px", width: isDesktop ? 90 : 62, minWidth: 0, boxSizing: "border-box", background: T.inputBg, borderRadius: 12, border: `1px solid ${T.inputBorder}`, padding: isDesktop ? "10px 14px" : "10px 6px", color: T.text, fontSize: isDesktop ? 17 : 16, fontWeight: 600, fontFamily: FONT, outline: "none", textAlign: "center", letterSpacing: "normal", fontVariantNumeric: "tabular-nums" }} />
    <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
     <input type="range" aria-label="Credit score" min={300} max={850} step={1} value={creditScore || 650}
      onChange={e => setCreditScore(parseInt(e.target.value, 10))}
      style={{ width: "100%", height: 6, appearance: "none", WebkitAppearance: "none", background: `linear-gradient(to right, ${T.red} 0%, ${T.orange} 30%, ${T.green} 70%, ${T.green} 100%)`, borderRadius: 3, outline: "none", cursor: "pointer", accentColor: T.blue }} />
     {/* 300/850 scale shown on desktop only — on the narrow mobile slider the
         two labels collide ("300850"), so we hide them. (Christo 2026-06-02.) */}
     {isDesktop && (
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 9, color: T.textTertiary, fontFamily: FONT, letterSpacing: 0.5 }}>
       <span>300</span>
       <span>850</span>
      </div>
     )}
    </div>
    {creditScore > 0 && (
     <div style={{ flexShrink: 0, background: creditScore >= calc.ficoMin ? `${T.green}18` : `${T.red}18`, color: creditScore >= calc.ficoMin ? T.green : T.red, borderRadius: 9999, padding: isDesktop ? "5px 12px" : "4px 9px", fontSize: isDesktop ? 12 : 11, fontWeight: 700, fontFamily: FONT, whiteSpace: "nowrap" }}>
      {creditScore} / {calc.ficoMin}+ {creditScore >= calc.ficoMin ? "✓" : "✗"}
     </div>
    )}
   </div>
   {creditScore > 0 && creditScore < calc.ficoMin && <Note color={T.red}>Min score for {loanType}: <strong>{calc.ficoMin}</strong>. Need {calc.ficoMin - creditScore} more points.</Note>}
   {creditScore >= 740 && <Note color={T.green}>Excellent credit. Qualifies for best pricing.</Note>}
   {creditScore >= calc.ficoMin && creditScore < 740 && <Note color={T.orange}>Meets minimum. 740+ unlocks better pricing tiers.</Note>}
  </Card>
 </div>

 {/* PRE-QUALIFIED celebration hero — only when allGood. Sits between FICO and the
     2-col body so the 'all green' state visually celebrates the pillars + FICO. */}
 {/* White card, not a green wash (Christo 2026-07-19) — the trophy and the
     green headline carry the celebration. */}
 {allGood && (
  <Card style={{ marginTop: 16, background: T.card, border: `1px solid ${T.green}33`, textAlign: "center", padding: "22px 20px" }}>
   <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 12, marginBottom: 4 }}>
    <Icon name="trophy" size={28} style={{ color: T.green }} />
    <div style={{ fontSize: 22, fontWeight: 800, color: T.green, fontFamily: FONT, letterSpacing: "0.02em" }}>{isRefi ? "REFI QUALIFIED" : "PRE-QUALIFIED"}</div>
   </div>
   <div style={{ fontSize: 14, color: T.textSecondary, marginTop: 6 }}>{isRefi ? "All 3 pillars cleared!" : "All 5 pillars cleared!"}</div>
   <div style={{ fontSize: 12, color: T.textTertiary, fontStyle: "italic", marginTop: 2 }}>Based on the information you provided.</div>
   <button onClick={() => isRefi ? setTab("refi") : (getApplyUrl() && window.open(getApplyUrl(), "_blank"))}
    style={{ marginTop: 16, padding: "12px 28px", background: "linear-gradient(135deg, #4a90d9, #3a7dc4)", border: "none", borderRadius: 14, cursor: "pointer", boxShadow: "0 4px 16px rgba(74,144,217,0.35)", ...(T.plaid ? T.band : null) }}>
    <div style={{ fontSize: 14, fontWeight: 700, color: "#fff", fontFamily: FONT }}>{isRefi ? "View Refi Summary →" : "Get Pre-Approved →"}</div>
    <div style={{ fontSize: 11, color: "rgba(255,255,255,0.7)", marginTop: 2 }}>{isRefi ? "See your savings breakdown" : "Complete my application to lock in your approval"}</div>
   </button>
  </Card>
 )}

 {/* Asset Qualifier: the whole lender matrix, full width — it replaces DTI. */}
 {calc.qualMethod === "assets" && <div style={{ marginTop: 16 }}><AssetProgramTable T={T} calc={calc} fmt={fmt} isDesktop={isDesktop} /></div>}

 <div style={isDesktop ? { display: "flex", gap: 24, alignItems: "flex-start", marginTop: 16 } : {}}>
 {/* ── LEFT column: DTI bar + Pre-Qualified vs Pre-Approved education ── */}
 <div style={isDesktop ? { flex: "1 1 0", minWidth: 0 } : {}}>
 {/* Debt to Income Summary — full breakdown matching Christo's spreadsheet.
     Replaces the old compact DTI bar + 'Min income needed' caption. */}
 {calc.qualMethod === "dscr" && <DscrPanel T={T} calc={calc} fmt={fmt} />}
 {calc.qualMethod === "dti" && calc.qualifyingIncome > 0 && (
  <DebtToIncomeSummary
    T={T} fmt={fmt} pct={pct} isDesktop={isDesktop}
    calc={calc} loanType={loanType}
    canEditMaxDti={canEditMaxDti} maxDtiOverrides={maxDtiOverrides} setMaxDtiOverrides={setMaxDtiOverrides}
    incomes={incomes}
    subjectRentalIncome={subjectRentalIncome}
    otherIncome={otherIncome}
    otherIncome2={otherIncome2}
    reos={reos}
    debts={debts}
    debtFree={debtFree}
    propertyCounty={propertyCounty}
    propertyState={propertyState}
  />
 )}
 {/* Pre-Qualified vs Pre-Approved education box — always visible on purchase loans
     (was previously gated on allGood). Title/subtitle adapt to qualification state. */}
 {!isRefi && (
  <Card style={{ marginTop: 12, padding: 20, textAlign: "center" }}>
   <div style={{ fontSize: 16, fontWeight: 800, color: T.text, fontFamily: FONT, letterSpacing: "0.02em" }}>{allGood ? "PRE-QUALIFIED" : "PRE-QUALIFIED vs PRE-APPROVED"}</div>
   <div style={{ fontSize: 13, color: T.textSecondary, marginTop: 4 }}>{allGood ? "All 5 pillars cleared. Based on the information you provided." : "Understanding the difference between the two."}</div>
   <div style={{ marginTop: 14, padding: "14px 16px", background: T.pillBg, borderRadius: 12, textAlign: "left" }}>
    <div style={{ display: "flex", gap: 10, marginBottom: 10 }}>
     <span style={{ fontSize: 22, flexShrink: 0 }}></span>
     <div>
      <div style={{ fontSize: 13, fontWeight: 700, color: T.orange, marginBottom: 2 }}>Pre-Qualified</div>
      <div style={{ fontSize: 12, color: T.textSecondary, lineHeight: 1.5 }}>Based on what you <strong style={{ color: T.text }}>tell</strong> the lender: income, assets, and debts as self-reported. A good starting point, but not verified.</div>
     </div>
    </div>
    <div style={{ display: "flex", gap: 10 }}>
     <span style={{ fontSize: 22, flexShrink: 0 }}></span>
     <div>
      <div style={{ fontSize: 13, fontWeight: 700, color: T.green, marginBottom: 2 }}>Pre-Approved</div>
      <div style={{ fontSize: 12, color: T.textSecondary, lineHeight: 1.5 }}>Based on what you <strong style={{ color: T.text }}>show</strong> the lender: verified paystubs, bank statements, tax returns, and credit pull. Sellers take this seriously.</div>
     </div>
    </div>
   </div>
   {getApplyUrl() && (
   <button onClick={() => window.open(getApplyUrl(), "_blank")} style={{ marginTop: 14, width: "100%", padding: "14px 20px", background: "linear-gradient(135deg, #4a90d9, #3a7dc4)", border: "none", borderRadius: 14, cursor: "pointer", boxShadow: "0 4px 16px rgba(74,144,217,0.35)", ...(T.plaid ? T.band : null) }}>
    <div style={{ fontSize: 15, fontWeight: 700, color: "#fff", fontFamily: FONT }}>Get Pre-Approved →</div>
    <div style={{ fontSize: 11, color: "rgba(255,255,255,0.7)", marginTop: 2 }}>Complete my application to lock in your approval</div>
   </button>
   )}
  </Card>
 )}
 {calc.qualMethod === "dti" && calc.qualifyingIncome <= 0 && (
  <div data-field="qualify-needs-income" className={isPulse("qualify-needs-income")} onClick={() => setTab("income")} style={{ borderRadius: 14, transition: "all 0.3s", cursor: "pointer" }}>
   <Note color={T.orange} title="Add income to see DTI" style={{ marginTop: 0, marginBottom: 12 }}>{isDesktop ? "Click" : "Tap"} to go to the Income tab</Note>
  </div>
 )}
 {!isRefi && (calc.qualifyingIncome > 0 || calc.qualMethod !== "dti") && calc.totalForClosing <= 0 && (
  <div data-field="qualify-needs-assets" className={isPulse("qualify-needs-assets")} onClick={() => setTab("assets")} style={{ borderRadius: 14, transition: "all 0.3s", cursor: "pointer" }}>
   <Note color={T.orange} title="Add assets to verify cash to close" style={{ marginTop: 0, marginBottom: 12 }}>{isDesktop ? "Click" : "Tap"} to go to the Assets tab</Note>
  </div>
 )}
 </div>{/* end qualify left column */}
 {/* ── RIGHT: Afford section — scrollable 50% ── */}
 <div style={isDesktop ? { flex: "1 1 0", minWidth: 0 } : {}}>
 {/* ── AFFORD SECTION (merged) — purchase only ── */}
 {/* The solver prices one DTI-qualified loan. DSCR, Asset Qualifier and a
     1st + HELOC qualify differently, so it stays out rather than mislead. */}
 {!isRefi && (calc.qualMethod !== "dti" || loanType === "HELOC") && (
  <Note color={T.blue} title="What Can I Qualify For? works on DTI loans" style={{ marginTop: 20 }}>
   {calc.qualMethod === "dscr" ? "DSCR qualifies on the property's rent. Raise the rent or lower the loan to move the ratio."
    : calc.qualMethod === "assets" ? "Asset Qualifier qualifies on your accounts. The program table shows how much room each lender leaves."
    : "A 1st + HELOC splits the loan in two. Switch to Conventional to solve for a max price."}
  </Note>
 )}
 {!isRefi && calc.qualMethod === "dti" && loanType !== "HELOC" && <>
 <div style={{ height: 2, background: `linear-gradient(90deg, transparent, ${T.blue}40, transparent)`, margin: "20px 0 8px" }} />
 <div style={{ marginTop: 12 }}>
  <Hero value="What Can I Qualify For?" label="Your max purchase price: cash to close, max DTI, loan limits and minimum down" color={T.blue} />
 </div>
 {calc.qualifyingIncome > 0 && (
  <div style={{ fontSize: 12, color: T.textTertiary, padding: "0 2px", marginBottom: 12, fontFamily: FONT }}>
   Auto-filled from your calculator: income, debts, cash for closing, rate, term and loan type. Closing costs scale with price at this scenario's rate.
  </div>
 )}
 {(() => {
  const confLimit = getHighBalLimit(propType);
  // Price the escrow the way the calculator does (Christo 2026-09-24): the
  // flat 1.25% tax + 0.35% insurance guesses priced $1.648M at $10,086/mo
  // while the calculator said $10,461. Tax scales with price at this
  // scenario's effective rate; insurance and HOA carry over as entered.
  const effTaxRate = salesPrice > 0 && calc.monthlyTax > 0 ? (calc.monthlyTax * 12) / salesPrice : 0.0125;
  const insMo = calc.ins > 0 ? calc.ins : null;
  const hoaMo = Math.max(0, (calc.housingPayment || 0) - (calc.pi || 0) - (calc.monthlyTax || 0) - (calc.ins || 0) - (calc.monthlyMI || 0));
  // Solver math lives in lib/affordability.js (shared with the MCP server).
  // Closing costs + prepaids come out of the cash before the down payment
  // (Christo 2026-11-29). Priced off this scenario: everything in cash to
  // close except the down payment, as a share of price, plus debts paid off
  // at escrow as a fixed amount. No price yet → 3%.
  const ccFixed = Math.max(0, calc.payoffAtClosing || 0);
  const ccNonDown = (calc.cashToClose || 0) - (calc.dp || 0) - ccFixed;
  const closingCostPct = salesPrice > 0 && calc.cashToClose > 0 ? Math.max(0, ccNonDown) / salesPrice : 0.03;
  // The scenario's own minimum down (3% first-time buyer Conventional, etc.).
  const minDownPct = ["Conventional", "FHA", "VA", "Jumbo"].includes(affordLoanType) && affordLoanType === loanType && calc.minDPpct != null ? calc.minDPpct : null;
  const affordInputs = { monthlyIncome: affordIncome, monthlyDebts: affordDebts, cashAvailable: affordDown, rate: affordRate, termYears: affordTerm, loanType: affordLoanType, confLimit, effTaxRate, insMonthly: insMo, hoaMonthly: hoaMo, maxDtiPct: maxDtiOverrideFor(maxDtiOverrides, affordLoanType), closingCostPct, closingCostFixed: ccFixed, minDownPct };
  const solved = solveMaxPrice(affordInputs);
  // No income entered: point to the Income tab (same card style as the
  // "Add income to see DTI" prompt) instead of the debts-exceed warning.
  if (!solved.ok && solved.reason === "no-income") return (
   <div onClick={() => setTab("income")} style={{ borderRadius: 14, transition: "all 0.3s", cursor: "pointer" }}>
    <Note color={T.orange} title="Add income to see what you qualify for" style={{ marginTop: 0 }}>{isDesktop ? "Click" : "Tap"} to go to the Income tab</Note>
   </div>
  );
  if (!solved.ok && solved.reason === "debts-exceed") return <Card><div style={{ textAlign: "center", padding: 20, color: T.red, fontWeight: 600 }}>Your debts exceed your target DTI at this income level. Reduce debts or increase income.</div></Card>;
  if (!solved.ok && !(affordDown > 0)) return (
   <div onClick={() => setTab("assets")} style={{ borderRadius: 14, transition: "all 0.3s", cursor: "pointer" }}>
    <Note color={T.orange} title="Add cash for closing to see what you qualify for" style={{ marginTop: 0 }}>{isDesktop ? "Click" : "Tap"} to go to the Assets tab</Note>
   </div>
  );
  if (!solved.ok) return <Card><div style={{ textAlign: "center", padding: 20, color: T.red, fontWeight: 600 }}>{fmt(affordDown)} for closing doesn't cover the minimum down payment plus closing costs at any workable price.</div></Card>;
  const { maxPrice, dp: actualDP, loan: loanAmt, total: totalPmt, dpPct, dti: actualDTI, program: finalProg, isJumbo: hitsJumbo, limitedBy, maxConfPrice, closing: closingAtMax, maxPmt } = solved;
  const shownMaxDti = finalProg.maxDTI.toFixed(finalProg.maxDTI % 1 ? 2 : 0);
  // The four limits on the max, with the one that binds flagged.
  const limits = [
   { key: "cash", label: "Cash to close", value: fmt(affordDown),
     sub: `${fmt(closingAtMax)} closing costs + ${fmt(actualDP)} down`, binds: limitedBy === "cash" },
   { key: "dti", label: "Max DTI", value: `${shownMaxDti}%`,
     sub: `Up to ${fmt(maxPmt)}/mo for housing · this price ${fmt(totalPmt)}/mo`, binds: limitedBy === "dti" },
   { key: "limit", label: "Loan limit", value: fmt(confLimit),
     sub: hitsJumbo ? `${fmt(loanAmt)} loan is Jumbo (over the ${affordLoanType} limit)` : `${fmt(loanAmt)} loan · above this is Jumbo`, binds: limitedBy === "jumbo" },
   { key: "down", label: "Minimum down", value: `${finalProg.minDPpct}%`,
     sub: `${fmt(maxPrice * finalProg.minDPpct / 100)} at this price${finalProg.type !== affordLoanType ? ` (${finalProg.type})` : ""}`, binds: limitedBy === "cash" },
  ];
  return (<>
   <Sec title="Your Maximum Purchase Price">
    {/* Solid Grange-blue hero, white type (Christo 2026-09-23: "mega pop").
        The pale tint read as just another card over the background canvas. */}
    <Card style={{ background: blueFill(T, `linear-gradient(135deg, ${T.blue}, ${T.accentDeep})`), border: "none", boxShadow: `0 10px 30px ${T.onColor ? "rgba(11,37,69,0.35)" : `${T.blue}40`}` }}>
     <div style={{ textAlign: "center", padding: "14px 0" }}>
      <div style={{ fontSize: 11, fontWeight: 700, color: "rgba(255,255,255,0.8)", textTransform: "uppercase", letterSpacing: 1.5 }}>You Qualify Up To</div>
      <div style={{ fontSize: isDesktop ? 48 : 40, fontWeight: 800, color: "#fff", fontFamily: FONT, letterSpacing: "-0.03em", lineHeight: 1.1, margin: "8px 0" }}>{fmt(maxPrice)}</div>
      <div style={{ fontSize: 13, color: "rgba(255,255,255,0.85)" }}>with {fmt(actualDP)} down ({dpPct.toFixed(1)}%) · {fmt(loanAmt)} loan · {fmt(totalPmt)}/mo · {(actualDTI * 100).toFixed(1)}% DTI</div>
      <div style={{ fontSize: 12, color: "rgba(255,255,255,0.9)", marginTop: 8, maxWidth: 520, marginLeft: "auto", marginRight: "auto", lineHeight: 1.5 }}>
       {limitedBy === "jumbo" ? <>Capped by the <b>{fmt(confLimit)}</b> high-balance loan limit, not DTI. A bigger loan is Jumbo: 20% down and a 43% max DTI, which this income doesn't clear.</>
        : limitedBy === "cash" ? <>Capped by cash to close: a higher price needs more than {fmt(affordDown)} for the {finalProg.minDPpct}% minimum down plus closing costs.</>
        : <>Capped by the {shownMaxDti}% max DTI for {finalProg.type}.</>}
      </div>
      {hitsJumbo && (
       <div style={{ marginTop: 12, padding: "8px 14px", background: "rgba(255,255,255,0.16)", border: "1px solid rgba(255,255,255,0.25)", borderRadius: 10, display: "inline-block" }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: "#fff" }}>Jumbo Loan Territory</div>
        <div style={{ fontSize: 11, color: "rgba(255,255,255,0.85)", marginTop: 2 }}>Loan exceeds {fmt(confLimit)} high-balance limit: requires 20% down + 43% max DTI</div>
       </div>
      )}
     </div>
    </Card>
    {hitsJumbo && maxConfPrice > 0 && (
     <Card style={{ marginTop: 8, background: `${T.blue}08` }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
       <div>
        <div style={{ fontSize: 12, fontWeight: 600, color: T.blue }}>Max Before Jumbo</div>
        <div style={{ fontSize: 11, color: T.textTertiary }}>Stay under {fmt(confLimit)} high-balance limit · {affordLoanType} guidelines</div>
       </div>
       <div style={{ fontSize: 18, fontWeight: 700, color: T.blue, fontFamily: FONT }}>{fmt(maxConfPrice)}</div>
      </div>
     </Card>
    )}
   </Sec>
   <Sec title="What Sets Your Max">
    <Card>
     {limits.map((l, i) => (
      <div key={l.key} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "10px 0", borderBottom: i < limits.length - 1 ? `1px solid ${T.separator}` : "none" }}>
       <div style={{ minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
         <span style={{ fontSize: 13, fontWeight: 600, color: T.text }}>{l.label}</span>
         {l.binds && <span style={{ fontSize: 10, fontWeight: 700, color: T.cta || T.blue, border: `1px solid ${T.cta || T.blue}`, borderRadius: 9999, padding: "1px 8px", textTransform: "uppercase", letterSpacing: "0.06em" }}>Sets your max</span>}
        </div>
        <div style={{ fontSize: 11, color: T.textTertiary, marginTop: 2 }}>{l.sub}</div>
       </div>
       <div style={{ fontSize: 16, fontWeight: 700, color: T.text, fontFamily: FONT, flexShrink: 0 }}>{l.value}</div>
      </div>
     ))}
    </Card>
   </Sec>
   <div id="qualify-details" />
   {/* "Estimated Monthly Payment" block removed per Christo — the new Debt to Income
       Summary at the top of Qualify covers the same data with the spreadsheet layout. */}
   <Sec title="Quick Scenarios">
    <Card>
     {(() => {
      // An LO's cap replaces any row above it, so "Stretch (50%)" can't outrun a 45% AUS finding.
      const rows = [
       { label: "Conservative (36% DTI)", dti: 36 },
       { label: "Standard (43% DTI)", dti: 43 },
       { label: "Stretch (50% DTI)", dti: 50 },
      ];
      const cap = affordInputs.maxDtiPct;
      if (!cap || cap >= 50) return rows;
      const kept = rows.filter(r => r.dti < cap);
      return [...kept, { label: `Your max (${cap}% DTI)`, dti: cap }];
     })().map((sc, si, list) => {
      const q = solveScenarioPrice(affordInputs, sc.dti);
      if (!q) return null;
      const { price: qPrice, payment: qResult, maxHousing: mhp } = q;
      const isQJumbo = qResult.isJumbo;
      return (
       <div key={si} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 0", borderBottom: si < list.length - 1 ? `1px solid ${T.separator}` : "none" }}>
        <div>
         <div style={{ fontSize: 13, fontWeight: 600, color: T.text }}>{sc.label}</div>
         <div style={{ fontSize: 11, color: T.textTertiary }}>Max housing: {fmt(mhp)}/mo · Pmt: {fmt(qResult.total)}/mo{isQJumbo ? " · Jumbo" : ""}</div>
        </div>
        <div style={{ fontSize: 17, fontWeight: 700, color: T.text, fontFamily: FONT }}>{fmt(qPrice)}</div>
       </div>
      );
     })}
    </Card>
   </Sec>
   <Card style={{ marginTop: 8 }}>
    <div style={{ textAlign: "center", padding: 8 }}>
     {!confirmAffordApply ? (
      <button onClick={() => setConfirmAffordApply(true)}
       style={{ background: T.cta || T.blue, color: "#FFF", border: "none", borderRadius: 12, padding: "12px 24px", fontSize: 14, fontWeight: 600, cursor: "pointer", fontFamily: FONT }}>
       Apply to Calculator →
      </button>
     ) : (
      <div>
       <div style={{ fontSize: 13, fontWeight: 600, color: T.orange, marginBottom: 10 }}>This will overwrite your current calculator inputs:</div>
       <div style={{ textAlign: "left", background: T.pillBg, borderRadius: 10, padding: "10px 14px", marginBottom: 12, fontSize: 12, lineHeight: 1.8, color: T.textSecondary }}>
        <div>Purchase Price: {fmt(salesPrice)} → <strong style={{ color: T.text }}>{fmt(maxPrice)}</strong></div>
        <div>Down Payment: {downPct}% → <strong style={{ color: T.text }}>{Math.round(dpPct)}%</strong></div>
        <div>Rate: {rate}% → <strong style={{ color: T.text }}>{affordRate}%</strong></div>
        <div>Term: {term}yr → <strong style={{ color: T.text }}>{affordTerm}yr</strong></div>
        <div>Loan Type: {loanType} → <strong style={{ color: hitsJumbo ? T.orange : T.text }}>{hitsJumbo ? "Jumbo" : affordLoanType}</strong>{hitsJumbo ? <span style={{ fontSize: 10, color: T.orange }}> (auto-switched)</span> : null}</div>
       </div>
       <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
        <button onClick={() => setConfirmAffordApply(false)}
         style={{ background: T.pillBg, color: T.textSecondary, border: `1px solid ${T.separator}`, borderRadius: 10, padding: "10px 20px", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: FONT }}>Cancel</button>
        <button onClick={() => { setSalesPrice(maxPrice); setDownPct(Math.round(dpPct)); setRate(affordRate); setTerm(affordTerm); const effType = hitsJumbo ? "Jumbo" : affordLoanType; setLoanType(effType); userLoanTypeRef.current = effType; setAutoJumboSwitch(false); setConfirmAffordApply(false); setTab("calc"); }}
         style={{ background: T.green, color: "#FFF", border: "none", borderRadius: 10, padding: "10px 20px", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: FONT }}>Confirm & Apply</button>
       </div>
      </div>
     )}
     <div style={{ fontSize: 11, color: T.textTertiary, marginTop: 8 }}>Sets purchase price, down payment, rate & term on the Calculator tab</div>
    </div>
   </Card>
  </>);
 })()}
 </>}
 </div>{/* end qualify right column */}
 </div>{/* end qualify desktop flex wrapper */}
 <GuidedNextButton />
</>);
}
