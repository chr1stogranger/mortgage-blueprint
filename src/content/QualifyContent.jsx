import { pctText } from "../lib/pctText.js";
import { FONT, MONO } from "../lib/fonts.js";
import { blueFill } from "../lib/onColor.js";
import React from "react";
import { showSection } from "../lib/showSection.js";
import TabCard, { TabBand } from "../components/TabCard.jsx";
import Icon from "../Icon";
import { devCheckProps } from "../lib/devPropCheck.js";
import { getApplyUrl } from "../lib/applyUrl.js";
import { solveMaxPrice, solveScenarioPrice, maxDtiOverrideFor, MAX_DTI_EDITABLE_TYPES, MAX_DTI_INPUT_RANGE } from "../lib/affordability.js";
import { repayPillar, HELOC_RULES } from "../lib/nonQm.js";
import { DscrPanel, AssetProgramTable } from "../components/NonQmPanels.jsx";
import PillarHouse from "../components/PillarHouse.jsx";
import { useWidth } from "../lib/useWidth.js";
import { useShown, useCount, CountUp, DtiGauge } from "../components/Motion.jsx";
import { AMI_YEAR } from "../data/countyAmi.js";
// Area median income is its own card in the Debt-to-Income section (Chris
// 2026-12-02), not a column inside the summary table. Figures come from the engine
// (calc.amiAnnual, FHFA's county file in src/data/countyAmi.js).


// ─────────────────────────────────────────────────────────────────────────
// Debt to Income Summary — mirrors Christo's client-walkthrough spreadsheet.
// 2-column body (Income | Debts). Desktop: Qualifying Ratios beside it at the
// same height, the Area Median Income band across the full width under both.
// Phone: the ratios are the card's footer and AMI is a card under it.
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

// The section width from which area median income is the full-width band.
const AMI_BAND_MIN = 820;

function DebtToIncomeSummary({
  T, fmt, pct, isDesktop = true,
  calc, loanType,
  canEditMaxDti = false, maxDtiOverrides, setMaxDtiOverrides,
  incomes = [], subjectRentalIncome = 0, otherIncome = 0, otherIncome2 = 0,
  reos = [], debts = [], debtFree = false,
  propertyCounty = "", propertyState = "California", firstTimeBuyer = false,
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
  // The dial (Chris 2026-12-05): the needle swings to the ratio the first time
  // the section is on screen, the limit is a mark on the dial, and the figure
  // counts up with it. The area median income bar fills the same way.
  const [gaugeRef, gaugeShown] = useShown("dti-gauge");
  const dtiCount = useCount(personalDTI * 100, gaugeShown, 1300);
  const [amiRef, amiShown] = useShown("dti-ami");
  const [secRef, secW] = useWidth();

  // ─── Render helpers ───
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

  // The arithmetic behind Min, Max and Delta (Chris 2026-12-09: "I want the
  // math to be there", subtle): 10px gray, right-aligned, leading into the
  // figure it makes ("$20,000 × 50% =  $10,000"). If the column is too narrow
  // for both on one line the figure drops under the math, still right-aligned.
  // On a phone it never fits beside the figure (the Delta line pushed its
  // figure off the card), so there it is a right-aligned line of its own under
  // the figure. It only restates figures already in the table.
  const maxPctText = `${(maxDTI * 100).toFixed((maxDTI * 100) % 1 ? 2 : 0)}%`;
  const mathStyle = { fontSize: 10, fontWeight: 500, letterSpacing: 0, textTransform: "none", color: T.textTertiary, whiteSpace: "nowrap" };
  const math = (label, text) => ({ label, note: text });

  const Cell = ({ label, value, note, left, style, labelStyle, valueStyle }) => (
    <div style={{ ...rowStyle, boxSizing: "border-box", borderRight: left ? divider : "none", ...(note ? { columnGap: 10 } : null), ...(note && !isDesktop ? { flexWrap: "wrap" } : null), ...style }}>
      <span style={{ ...cellLabel, ...labelStyle }}>{label}</span>
      {note && isDesktop
        ? <span style={{ display: "flex", flexWrap: "wrap", justifyContent: "flex-end", alignItems: "baseline", columnGap: 7, minWidth: 0 }}>
            <span style={mathStyle}>{note} =</span>
            <span style={{ ...cellValue, ...valueStyle }}>{value}</span>
          </span>
        : <span style={{ ...cellValue, ...valueStyle }}>{value}</span>}
      {note && !isDesktop ? <span style={{ ...mathStyle, flexBasis: "100%", textAlign: "right", marginTop: 2 }}>= {note}</span> : null}
    </div>
  );

  const cardStyle = {
    background: T.card,
    border: `1px solid ${T.cardBorder}`,
    borderRadius: 14,
    overflow: "hidden",
    marginBottom: 16,
    boxShadow: `0 0 0 1px ${T.blue}10`,
  };
  const table = (<>

      {/* 2-column body — Income | Debts rendered as ONE grid so each row's two
          cells share a height (grid row = tallest cell). AMI is its own card. */}
      {/* flex: 1 lets the rows share out any extra height when the card is
          stretched to match Qualifying Ratios beside it (desktop). */}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 0, alignItems: "stretch", flex: 1 }}>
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
        {/* The year's figure rides on this line in small type (Chris
            2026-12-03): it had a row of its own, beside an annual debts figure
            nobody needs. On a narrow column it wraps under the label. */}
        <Cell left
          label={<>
            <span>Total Monthly Income</span>
            {totalAnnualIncome > 0 && (
              <span style={{ display: "inline-block", marginLeft: 8, fontSize: 11, fontWeight: 500, color: T.textSecondary, whiteSpace: "nowrap" }}>
                {fmt(totalAnnualIncome)}/yr
              </span>
            )}
          </>}
          value={fmt(totalMonthlyIncome)}
          style={{ ...totalRowStyle, borderRight: divider }} labelStyle={{ color: T.text }} valueStyle={{ color: T.text, fontWeight: 700 }} />
        <Cell label="Total Debts" value={fmt(totalDebts)}
          style={totalRowStyle} labelStyle={{ color: T.text }} valueStyle={{ color: T.text, fontWeight: 700 }} />

        {/* Min / Max */}
        <Cell left {...math("Min", `${fmt(totalDebts)} ÷ ${maxPctText}`)} value={fmt(incomeMin)}
          style={{ background: `${T.bg || "#fafafa"}`, padding: "10px 12px" }} labelStyle={{ fontSize: 11, color: T.textTertiary, letterSpacing: 0.6, textTransform: "uppercase" }} />
        <Cell {...math("Max", `${fmt(totalMonthlyIncome)} × ${maxPctText}`)} value={fmt(debtsMax)}
          style={{ background: `${T.bg || "#fafafa"}`, padding: "10px 12px" }} labelStyle={{ fontSize: 11, color: T.textTertiary, letterSpacing: 0.6, textTransform: "uppercase" }} />

        {/* Delta */}
        <Cell left {...math("Delta", `${fmt(totalMonthlyIncome)} − ${fmt(incomeMin)}`)} value={`${incomeDelta < 0 ? "−" : ""}${fmt(Math.abs(incomeDelta))}`}
          style={{ background: incomeDelta < 0 ? `${T.red}10` : `${T.green}10` }}
          labelStyle={{ fontSize: 11, letterSpacing: 0.6, textTransform: "uppercase", color: incomeDelta < 0 ? T.red : T.green, fontWeight: 700 }}
          valueStyle={{ color: incomeDelta < 0 ? T.red : T.green, fontWeight: 700 }} />
        <Cell {...math("Delta", `${fmt(totalDebts)} − ${fmt(debtsMax)}`)} value={`${debtsDelta > 0 ? "+" : ""}${fmt(debtsDelta)}`}
          style={{ background: debtsDelta > 0 ? `${T.red}10` : `${T.green}10` }}
          labelStyle={{ fontSize: 11, letterSpacing: 0.6, textTransform: "uppercase", color: debtsDelta > 0 ? T.red : T.green, fontWeight: 700 }}
          valueStyle={{ color: debtsDelta > 0 ? T.red : T.green, fontWeight: 700 }} />
      </div>

  </>);
  const ratioRows = (<>
      <div style={{ padding: "10px 16px", display: "grid", gridTemplateColumns: "1.4fr 0.8fr 0.8fr", gap: 6 }}>
        {/* Header row */}
        <div></div>
        <div style={{ fontSize: 10, fontWeight: 700, color: T.textTertiary, fontFamily: FONT, letterSpacing: 1, textTransform: "uppercase", textAlign: "right" }}>Personal</div>
        <div style={{ fontSize: 10, fontWeight: 700, color: T.textTertiary, fontFamily: FONT, letterSpacing: 1, textTransform: "uppercase", textAlign: "right" }}>Max</div>
        {/* HTI row */}
        <div style={{ fontSize: 12, color: T.textSecondary }}>Housing-to-Income (HTI)</div>
        <div style={{ fontSize: 12, fontWeight: 600, color: T.text, textAlign: "right", fontFamily: FONT }}>{(personalHTI * 100).toFixed(3)}%</div>
        <div style={{ fontSize: 12, fontWeight: 600, color: T.textSecondary, textAlign: "right", fontFamily: FONT }}>{maxHTI ? `${(maxHTI * 100).toFixed(2)}%` : "—"}</div>
        {/* DTI row */}
        <div style={{ fontSize: 12, color: T.textSecondary }}>Total Debt-to-Income (DTI)</div>
        <div style={{ fontSize: 12, fontWeight: 600, color: personalDTI > maxDTI ? T.red : T.text, textAlign: "right", fontFamily: FONT }}>{(personalDTI * 100).toFixed(3)}%</div>
        {maxDtiEditable
          ? <MaxDtiEdit T={T} valuePct={maxDTI * 100} defaultPct={defaultMaxPct} loanType={loanType} onSet={(v) => setMaxDtiOverrides({ ...(maxDtiOverrides || {}), [loanType]: v })} onClear={clearMaxDti} />
          : <div style={{ fontSize: 12, fontWeight: 600, color: T.textSecondary, textAlign: "right", fontFamily: FONT }}>{(maxDTI * 100).toFixed(2)}%</div>}
      </div>
      {maxDtiEditable && calc?.maxDTIOverridden && (
        <div style={{ padding: "0 16px 10px", fontSize: 11, color: T.textTertiary, textAlign: "right" }}>
          Set for this scenario. {calc?.loanTypeName || loanType} default is {defaultMaxPct.toFixed(defaultMaxPct % 1 ? 2 : 0)}%.{" "}
          <button type="button" onClick={clearMaxDti} style={{ background: "none", border: "none", padding: 0, color: T.blue, fontSize: 11, fontWeight: 600, cursor: "pointer", fontFamily: FONT }}>Reset</button>
        </div>
      )}
  </>);

  // ── Area median income: the limits, read against the year's income ──
  // Two lines matter (Chris 2026-12-02). 80% of the median is HomeReady: 3%
  // down without being a first-time buyer. The other is for first-time buyers
  // only: Fannie and Freddie waive their upfront pricing fees at or under 100%
  // of the median, 120% in a high-cost county (calc.fthbAmiPct). That one is a
  // pricing break, not the 3% down rule: a first-time buyer has no income
  // limit for 3% down. Nothing is worked out here beyond the percentages.
  const amiAnnual = Number(calc?.amiAnnual) || 0;
  const amiLimit = Number(calc?.homeReadyLimit) || Math.round(amiAnnual * 0.8);
  const amiCounty = String(propertyCounty || "").replace(/\s+[A-Z]{2}$/, "");
  const fthbPct = Number(calc?.fthbAmiPct) || 100;
  const fthbLimit = Number(calc?.fthbAmiLimit) || Math.round(amiAnnual * fthbPct / 100);
  const fthbSub = calc?.amiHighCost ? "first-time buyer limit, high-cost county" : "first-time buyer limit";
  const amiLevels = [
    { pct: 80, value: amiLimit, sub: "HomeReady limit", tick: "HomeReady limit", strong: true },
    { pct: 100, value: amiAnnual, sub: fthbPct === 100 ? fthbSub : "the median", tick: fthbPct === 100 ? "first-time buyer limit" : "the median", strong: fthbPct === 100 },
    { pct: 120, value: Math.round(amiAnnual * 1.2), sub: fthbPct === 120 ? fthbSub : null, tick: fthbPct === 120 ? "first-time buyer limit" : null, strong: fthbPct === 120 },
  ];
  const amiGap = amiLimit - totalAnnualIncome;
  const amiUnder = amiGap >= 0;
  const amiTone = amiUnder ? T.green : T.orange;
  const fthbGap = fthbLimit - totalAnnualIncome;
  const fthbUnder = fthbGap >= 0;
  // The bar is green while income is under the line that applies to this
  // buyer: the first-time buyer line for one, the 80% line for everyone else.
  const barTone = (firstTimeBuyer ? fthbUnder : amiUnder) ? T.green : T.orange;
  const threePct = !calc?.threePctEligible ? null
    : calc.threePctPath === "fthb" ? "3% down is open either way: a first-time buyer has no income limit for it."
    : calc.threePctPath === "homeready" ? "3% down is open through HomeReady."
    : "Over the 80% limit and not a first-time buyer, so the minimum down payment is 5%.";
  const amiNote = firstTimeBuyer
    ? <>{fthbUnder
        ? <>First-time buyer at or under {fthbPct}% of the median{calc?.amiHighCost ? " (high-cost county)" : ""}: Fannie and Freddie waive their upfront pricing fees.</>
        : <>Over the {fthbPct}% first-time buyer line{calc?.amiHighCost ? " (high-cost county)" : ""}, so the upfront pricing fees apply.</>}
        {threePct ? ` ${threePct}` : ""}</>
    : <>{threePct ? `${threePct} ` : ""}The {fthbPct}% line is a pricing break for first-time buyers only{calc?.amiHighCost ? " (120% because this is a high-cost county)" : ""}.</>;
  const amiScale = Math.max(amiAnnual * 1.2, totalAnnualIncome) * 1.06 || 1;
  const amiPos = (v) => `${Math.max(0, Math.min(100, (v / amiScale) * 100))}%`;
  const amiCard = (
    <TabCard T={T} title="Area Median Income" style={{ ...cardStyle, marginBottom: 0 }}>
      {amiAnnual <= 0 ? (
        <div style={{ padding: "14px 16px", fontSize: 12, color: T.textSecondary, lineHeight: 1.5 }}>
          {!amiCounty ? "Pick the property's county to see its area median income."
            : calc?.amiSplit ? `${amiCounty} County is split between two income areas, so the limit depends on the address. Look the address up in Fannie Mae's Area Median Income Lookup Tool.`
            : `No area median income on file for ${amiCounty} County.`}
        </div>
      ) : (<>
        <div style={{ padding: "14px 16px 12px" }}>
          <div style={{ fontSize: 12, color: T.textSecondary }}>
            {amiCounty ? `${amiCounty} County` : "This county"} <span style={{ color: T.textTertiary }}>FHFA {AMI_YEAR}</span>
          </div>
          {/* Where the year's income lands against the three lines. */}
          <div ref={amiRef} role="img" aria-label={`Total annual income ${fmt(totalAnnualIncome)} is ${Math.round((totalAnnualIncome / amiAnnual) * 100)} percent of the area median income`}
            style={{ position: "relative", height: 44, marginTop: 6 }}>
            <div style={{ position: "absolute", left: 0, right: 0, top: 22, height: 10, borderRadius: 99, background: T.ringTrack, overflow: "hidden" }}>
              <div className="bp-fill" style={{ height: "100%", width: amiShown ? amiPos(totalAnnualIncome) : 0, background: barTone, borderRadius: 99 }} />
            </div>
            {/* The marker that slides to where the household lands. */}
            {totalAnnualIncome > 0 && <span aria-hidden="true" className="bp-mark" style={{ position: "absolute", top: 18, left: amiShown ? amiPos(totalAnnualIncome) : 0, width: 18, height: 18, marginLeft: -9, borderRadius: "50%", boxSizing: "border-box", background: T.card, border: `3px solid ${barTone}`, boxShadow: "0 2px 6px rgba(11,37,69,0.3)", zIndex: 1 }} />}
            {amiLevels.map(l => (
              <div key={l.pct} style={{ position: "absolute", left: amiPos(l.value), top: 0, transform: "translateX(-50%)", display: "flex", flexDirection: "column", alignItems: "center" }}>
                <span style={{ fontFamily: MONO, fontSize: 10, fontWeight: 600, letterSpacing: "0.06em", color: l.strong ? T.text : T.textTertiary }}>{l.pct}%</span>
                <span style={{ width: l.strong ? 2 : 1, height: 24, marginTop: 2, background: l.strong ? T.text : T.textTertiary, opacity: l.strong ? 0.8 : 0.5 }} />
              </div>
            ))}
          </div>
          <div style={{ fontSize: 12, color: T.textSecondary, lineHeight: 1.5 }}>
            {totalAnnualIncome > 0
              ? <>Total annual income is <strong style={{ color: T.text }}>{Math.round((totalAnnualIncome / amiAnnual) * 100)}%</strong> of the median.</>
              : "Enter income to see where it lands."}
          </div>
        </div>
        <div style={{ borderTop: divider }}>
          {amiLevels.map(l => (
            <div key={l.pct} style={rowStyle}>
              <span style={cellLabel}>{l.pct}% AMI{l.sub ? <span style={{ color: T.textTertiary }}> {l.sub}</span> : null}</span>
              <span style={{ ...cellValue, fontWeight: l.strong ? 700 : 600 }}>{fmt(l.value)}</span>
            </div>
          ))}
          <div style={{ ...rowStyle, borderBottom: totalAnnualIncome > 0 ? rowStyle.borderBottom : "none" }}>
            <span style={cellLabel}>Total annual income</span>
            <span style={cellValue}>{fmt(totalAnnualIncome)}</span>
          </div>
          {totalAnnualIncome > 0 && (<>
            <div style={{ ...rowStyle, background: `${amiTone}10`, fontWeight: 700 }}>
              <span style={{ fontSize: 11, letterSpacing: 0.6, textTransform: "uppercase", color: amiTone }}>{amiUnder ? "Under the 80% limit" : "Over the 80% limit"}</span>
              <span style={{ color: amiTone, fontFamily: FONT }}>{fmt(Math.abs(amiGap))}</span>
            </div>
            <div style={{ ...rowStyle, background: `${fthbUnder ? T.green : T.orange}10`, fontWeight: 700 }}>
              <span style={{ fontSize: 11, letterSpacing: 0.6, textTransform: "uppercase", color: fthbUnder ? T.green : T.orange }}>{fthbUnder ? "Under" : "Over"} the {fthbPct}% first-time buyer limit</span>
              <span style={{ color: fthbUnder ? T.green : T.orange, fontFamily: FONT }}>{fmt(Math.abs(fthbGap))}</span>
            </div>
            <div style={{ padding: "9px 12px", fontSize: 11.5, color: T.textSecondary, lineHeight: 1.5 }}>{amiNote}</div>
          </>)}
        </div>
      </>)}
    </TabCard>
  );

  // Desktop, with room (Chris 2026-12-06): the same card laid on its side, the
  // full width of the section under the table and the ratios. As a third card
  // in the right-hand column it ran twice the height of the table beside it.
  // The bar is the card: each line's dollar figure sits under its tick, the
  // year's income is on the top line, and the two under / over answers sit
  // side by side at the foot. Income far past 120% stops at the end of the bar
  // so the three ticks keep room for their labels.
  const bandScale = Math.max(amiAnnual * 1.2, Math.min(totalAnnualIncome, amiAnnual * 1.45)) * 1.12 || 1;
  const bandPos = (v) => `${Math.max(0, Math.min(99, (v / bandScale) * 100))}%`;
  const gapCell = (under, label, gap, first) => {
    const tone = under ? T.green : T.orange;
    return (
      <div style={{ ...rowStyle, borderBottom: "none", borderRight: first ? divider : "none", padding: "11px 20px", gap: 12, background: `${tone}10`, fontWeight: 700 }}>
        <span style={{ fontSize: 11, letterSpacing: 0.6, textTransform: "uppercase", color: tone }}>{label}</span>
        <span style={{ color: tone, fontFamily: FONT, fontSize: 14 }}>{fmt(Math.abs(gap))}</span>
      </div>
    );
  };
  const amiBand = amiAnnual <= 0 ? amiCard : (
    <TabCard T={T} title="Area Median Income" style={{ ...cardStyle, marginBottom: 0 }}>
      <div style={{ padding: "16px 20px 14px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 16, flexWrap: "wrap", fontSize: 13, color: T.textSecondary }}>
          <span><strong style={{ color: T.text, fontWeight: 700 }}>{amiCounty ? `${amiCounty} County` : "This county"}</strong> <span style={{ color: T.textTertiary }}>FHFA {AMI_YEAR}</span></span>
          <span>Total annual income <strong style={{ color: T.text, fontWeight: 700 }}>{fmt(totalAnnualIncome)}</strong>, <strong style={{ color: T.text, fontWeight: 700 }}>{Math.round((totalAnnualIncome / amiAnnual) * 100)}%</strong> of the median</span>
        </div>
        <div ref={amiRef} role="img" aria-label={`Total annual income ${fmt(totalAnnualIncome)} is ${Math.round((totalAnnualIncome / amiAnnual) * 100)} percent of the area median income`}
          style={{ position: "relative", height: 84, marginTop: 12 }}>
          <div style={{ position: "absolute", left: 0, right: 0, top: 23, height: 12, borderRadius: 99, background: T.ringTrack, overflow: "hidden" }}>
            <div className="bp-fill" style={{ height: "100%", width: amiShown ? bandPos(totalAnnualIncome) : 0, background: barTone, borderRadius: 99 }} />
          </div>
          {totalAnnualIncome > 0 && <span aria-hidden="true" className="bp-mark" style={{ position: "absolute", top: 19, left: amiShown ? bandPos(totalAnnualIncome) : 0, width: 20, height: 20, marginLeft: -10, borderRadius: "50%", boxSizing: "border-box", background: T.card, border: `3px solid ${barTone}`, boxShadow: "0 2px 6px rgba(11,37,69,0.3)", zIndex: 1 }} />}
          {amiLevels.map(l => (
            <div key={l.pct} style={{ position: "absolute", left: bandPos(l.value), top: 0, transform: "translateX(-50%)", display: "flex", flexDirection: "column", alignItems: "center", whiteSpace: "nowrap" }}>
              <span style={{ fontFamily: MONO, fontSize: 10.5, fontWeight: 600, letterSpacing: "0.06em", color: l.strong ? T.text : T.textTertiary }}>{l.pct}%</span>
              <span style={{ width: l.strong ? 2 : 1, height: 26, marginTop: 2, background: l.strong ? T.text : T.textTertiary, opacity: l.strong ? 0.8 : 0.5 }} />
              <span style={{ marginTop: 5, fontSize: 14, fontWeight: l.strong ? 700 : 600, color: l.strong ? T.text : T.textSecondary, fontFamily: FONT }}>{fmt(l.value)}</span>
              {l.tick && <span style={{ fontSize: 11, color: T.textTertiary, marginTop: 1 }}>{l.tick}</span>}
            </div>
          ))}
        </div>
      </div>
      {totalAnnualIncome > 0 && (<>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", borderTop: divider }}>
          {gapCell(amiUnder, amiUnder ? "Under the 80% limit" : "Over the 80% limit", amiGap, true)}
          {gapCell(fthbUnder, `${fthbUnder ? "Under" : "Over"} the ${fthbPct}% first-time buyer limit`, fthbGap, false)}
        </div>
        <div style={{ padding: "10px 20px", fontSize: 12, color: T.textSecondary, lineHeight: 1.5, borderTop: divider }}>{amiNote}</div>
      </>)}
    </TabCard>
  );

  const dialOver = personalDTI > maxDTI;
  const dialMax = (maxDTI * 100).toFixed((maxDTI * 100) % 1 ? 2 : 0);
  const dial = (size) => (
    <div ref={gaugeRef} style={{ padding: "16px 16px 4px", textAlign: "center" }}>
      <DtiGauge T={T} value={personalDTI} max={maxDTI} maxLabel={dialMax} shown={gaugeShown} size={size} label={`Debt-to-income ${(personalDTI * 100).toFixed(1)} percent, against a ${dialMax} percent max`} />
      <div style={{ fontSize: 34, fontWeight: 800, fontFamily: FONT, letterSpacing: "-0.03em", lineHeight: 1, marginTop: 2, color: dialOver ? T.red : T.green }}>{dtiCount.toFixed(3)}%</div>
      <div style={{ fontSize: 13, color: T.textSecondary, marginTop: 4 }}>DTI, against a {dialMax}% max</div>
      {/* VA loans: residual income is the second test (Chris 2026-12-06). */}
      {calc.vaRes && calc.vaRes.verdict.key !== "none" && (
        <button type="button" onClick={() => showSection("overview-varesidual")}
          style={{ display: "inline-block", marginTop: 8, border: "none", background: "none", padding: 0, cursor: "pointer", fontFamily: FONT, fontSize: 13, color: T.textSecondary }}>
          {calc.vaRes.verdict.key === "incomplete"
            ? <>Residual income <b style={{ color: T.orange }}>needs square feet</b></>
            : <>Residual income <b style={{ color: calc.vaRes.verdict.key === "fail" ? T.red : calc.vaRes.verdict.key === "caution" ? T.orange : T.text }}>{fmt(calc.vaRes.residual)}</b> · VA needs {fmt(calc.vaRes.required)}</>}
          <span style={{ color: T.blue, fontWeight: 650, marginLeft: 6 }}>See it</span>
        </button>
      )}
    </div>
  );
  // Phones: one card, the ratios as its footer; the AMI card under it.
  if (!isDesktop) return (<>
    <TabCard T={T} title="Debt to Income Summary" style={cardStyle}>
      {table}
      {/* Qualifying Ratios: the same tab, inside the card */}
      <TabBand T={T} title="Qualifying Ratios" style={{ marginTop: 10 }} />
      {totalMonthlyIncome > 0 && dial(220)}
      {ratioRows}
    </TabCard>
    <div style={{ marginBottom: 16 }}>{amiCard}</div>
  </>);
  // Desktop (Chris 2026-12-06: "completely unbalanced"): the table and the
  // ratios side by side at ONE height, then area median income across the full
  // width under them. AMI used to be a third card stacked under the ratios, so
  // the right side ran more than twice as tall as the table. Where the section
  // is too narrow for the band's tick labels, AMI keeps its stacked card.
  // flexGrow on a TabCard makes its card fill the stretched wrapper.
  const over = personalDTI > maxDTI;
  return (
    <div ref={secRef} style={{ display: "grid", gap: 20, marginBottom: 16 }}>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1.5fr) minmax(0, 1fr)", gap: 20, alignItems: "stretch" }}>
        <TabCard T={T} title="Debt to Income Summary" style={{ ...cardStyle, marginBottom: 0, flexGrow: 1, display: "flex", flexDirection: "column" }}>{table}</TabCard>
        <TabCard T={T} title="Qualifying Ratios" style={{ ...cardStyle, marginBottom: 0, flexGrow: 1 }}>
          {dial(250)}
          <div style={{ padding: "6px 16px 10px", textAlign: "center" }}>
            <div style={{ fontSize: 12, color: T.textSecondary, lineHeight: 1.5 }}>
              {over
                ? <>Over by <strong style={{ color: T.text }}>{fmt(debtsDelta)}/mo</strong> of debt, or <strong style={{ color: T.text }}>{fmt(Math.abs(incomeDelta))}/mo</strong> of income short.</>
                : <>Room for <strong style={{ color: T.text }}>{fmt(Math.abs(debtsDelta))}/mo</strong> more debt at this income.</>}
            </div>
          </div>
          <div style={{ borderTop: `1px solid ${T.separator}` }}>{ratioRows}</div>
        </TabCard>
      </div>
      {secW >= AMI_BAND_MIN ? amiBand : amiCard}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────
// What Can I Qualify For? (Chris 2026-12-02: "the sides are uneven").
// It was a tall stack of four cards beside one short card. Now every row
// spans the section and splits evenly inside itself:
//   1. the headline band: the max price, why it stops there, the four figures
//      behind it and Apply to Calculator;
//   2. two cards of equal height: What sets your max | Quick scenarios;
//   3. Pre-Qualified vs Pre-Approved, the two halves side by side.
// Columns go by the section's measured width, not the window, so the Ops side
// panel and split view stack when they are narrow.
// ─────────────────────────────────────────────────────────────────
function QualifyFor({ T, isDesktop, calc, fmt, loanType, salesPrice, downPct, rate, term, propType, getHighBalLimit,
  affordIncome, affordDebts, affordDown, affordRate, affordTerm, affordLoanType, maxDtiOverrides,
  confirmAffordApply, setConfirmAffordApply, setSalesPrice, setDownPct, setRate, setTerm, setLoanType,
  userLoanTypeRef, setAutoJumboSwitch, setTab, setLoanLock, Card, Note, pillarsDone, applyUrl }) {
  const [ref, w] = useWidth();
  // The first time it is on screen the price climbs and the limit bars fill;
  // the limit that sets the max is ringed twice (Chris 2026-12-05).
  const [affRef, affShown, affFresh] = useShown("afford", 0.35);
  const wide = isDesktop && (w === 0 || w >= 760);
  const gap = wide ? 20 : 12;
  const card = { background: T.card, borderRadius: 16, boxShadow: T.cardShadow, overflow: "hidden", minWidth: 0, display: "flex", flexDirection: "column" };
  // Under a glass tab: what the card's bars mean, in one quiet line.
  const cardSub = (sub) => wide && sub ? <div style={{ padding: "12px 20px 0", fontSize: 11.5, color: T.textTertiary, fontFamily: FONT }}>{sub}</div> : null;
  // How much of a limit the max price uses: a full bar is a limit that binds.
  const meter = (v, on) => {
   const pctW = Math.max(0, Math.min(1, Number(v) || 0)) * 100;
   return (
    <div style={{ height: 4, borderRadius: 9999, background: T.separator, overflow: "hidden", marginTop: 9 }}>
     <div className="bp-fill" style={{ width: affShown ? `${pctW > 0 ? Math.max(2, pctW) : 0}%` : 0, height: "100%", borderRadius: 9999, background: on ? T.blue : `${T.blue}59` }} />
    </div>
   );
  };

  // The solver prices one DTI-qualified loan. DSCR, Asset Qualifier and a
  // 1st + HELOC qualify differently, so it stays out rather than mislead.
  const dtiLoan = calc.qualMethod === "dti" && loanType !== "HELOC";
  const body = !dtiLoan ? (
   <Note label="Not for this loan type" color={T.blue} title="What Can I Qualify For? works on DTI loans" style={{ marginTop: 0 }}>
    {calc.qualMethod === "dscr" ? "DSCR qualifies on the property's rent. Raise the rent or lower the loan to move the ratio."
     : calc.qualMethod === "assets" ? "Asset Qualifier qualifies on your accounts. The program table shows how much room each lender leaves."
     : "A 1st + HELOC splits the loan in two. Switch to Conventional to solve for a max price."}
   </Note>
  ) : (() => {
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
   const ccNonDown = (calc.cashNeeded || 0) - (calc.dp || 0) - ccFixed;
   const closingCostPct = salesPrice > 0 && calc.cashNeeded > 0 ? Math.max(0, ccNonDown) / salesPrice : 0.03;
   // The scenario's own minimum down (3% first-time buyer Conventional, etc.).
   // A VA loan with part of the entitlement in use: the solver works the down
   // payment out at each price from the entitlement left (lib/vaEntitlement.js
   // rule), so the scenario's percent at this one price is not passed.
   const vaEntLeft = affordLoanType === "VA" && loanType === "VA" && calc.vaEnt && !calc.vaEnt.full && calc.vaEnt.left != null && !calc.vaEnt.smallLoan ? calc.vaEnt.left : null;
   const minDownPct = vaEntLeft != null ? null : ["Conventional", "FHA", "VA", "Jumbo"].includes(affordLoanType) && affordLoanType === loanType && calc.minDPpct != null ? calc.minDPpct : null;
   const affordInputs = { monthlyIncome: affordIncome, monthlyDebts: affordDebts, cashAvailable: affordDown, rate: affordRate, termYears: affordTerm, loanType: affordLoanType, confLimit, effTaxRate, insMonthly: insMo, hoaMonthly: hoaMo, maxDtiPct: maxDtiOverrideFor(maxDtiOverrides, affordLoanType), closingCostPct, closingCostFixed: ccFixed, minDownPct, vaEntLeft };
   const solved = solveMaxPrice(affordInputs);
   // No income entered: point to the Income tab (same card style as the
   // "Add income to see DTI" prompt) instead of the debts-exceed warning.
   if (!solved.ok && solved.reason === "no-income") return (
    <div onClick={() => setTab("income")} style={{ borderRadius: 14, transition: "all 0.3s", cursor: "pointer" }}>
     <Note label="Qualify · needs income" color={T.orange} title="Add income to see what you qualify for" style={{ marginTop: 0 }}>{isDesktop ? "Click" : "Tap"} to go to the Income tab</Note>
    </div>
   );
   if (!solved.ok && solved.reason === "debts-exceed") return <Card style={{ marginBottom: 0 }}><div style={{ textAlign: "center", padding: 20, color: T.red, fontWeight: 600 }}>Your debts exceed your target DTI at this income level. Reduce debts or increase income.</div></Card>;
   // A $0 max with nothing set aside for closing is the same empty state: it
   // read "You qualify up to $0" (Chris 2026-12-04).
   if ((!solved.ok || !(solved.maxPrice > 0)) && !(affordDown > 0)) return (
    <div onClick={() => setTab("assets")} style={{ borderRadius: 14, transition: "all 0.3s", cursor: "pointer" }}>
     <Note label="Qualify · needs cash" color={T.orange} title="Add cash for closing to see what you qualify for" style={{ marginTop: 0 }}>{isDesktop ? "Click" : "Tap"} to go to the Assets tab</Note>
    </div>
   );
   if (!solved.ok) return <Card style={{ marginBottom: 0 }}><div style={{ textAlign: "center", padding: 20, color: T.red, fontWeight: 600 }}>{fmt(affordDown)} for closing doesn't cover the minimum down payment plus closing costs at any workable price.</div></Card>;
   const { maxPrice, dp: actualDP, loan: loanAmt, total: totalPmt, dpPct, dti: actualDTI, program: finalProg, isJumbo: hitsJumbo, limitedBy, jumboDownShort, maxConfPrice, closing: closingAtMax, maxPmt } = solved;
   const shownMaxDti = finalProg.maxDTI.toFixed(finalProg.maxDTI % 1 ? 2 : 0);
   const minDownAmt = maxPrice * finalProg.minDPpct / 100;
   // The four limits on the max, the ones that bind flagged, each with how
   // much of it this price uses. At the loan limit with cash to spare
   // (jumboDownShort) it is the limit and the cash that bind, not the
   // program's minimum down: the next loan up is Jumbo and needs 20%.
   const limits = [
    { key: "cash", label: "Cash to close", value: fmt(affordDown),
      sub: `${fmt(closingAtMax)} closing costs + ${fmt(actualDP)} down`, binds: limitedBy === "cash",
      // Every spare dollar goes down, so "cash used" is always all of it. The
      // bar shows what this price needs at the least: closing costs + minimum down.
      used: limitedBy === "cash" ? 1 : affordDown > 0 ? (closingAtMax + minDownAmt) / affordDown : 0 },
    { key: "dti", label: "Max DTI", value: `${shownMaxDti}%`,
      sub: `Up to ${fmt(maxPmt)}/mo for housing · this price ${fmt(totalPmt)}/mo`, binds: limitedBy === "dti",
      used: finalProg.maxDTI > 0 ? (actualDTI * 100) / finalProg.maxDTI : 0 },
    { key: "limit", label: "Loan limit", value: fmt(confLimit),
      sub: hitsJumbo ? `${fmt(loanAmt)} loan is Jumbo (over the ${affordLoanType} limit)` : jumboDownShort ? `${fmt(loanAmt)} loan · above this is Jumbo, 20% down` : `${fmt(loanAmt)} loan · above this is Jumbo`,
      binds: limitedBy === "jumbo" || !!jumboDownShort,
      used: confLimit > 0 ? loanAmt / confLimit : 0 },
    { key: "down", label: "Minimum down", value: `${+finalProg.minDPpct.toFixed(2)}%`,
      sub: `${fmt(minDownAmt)} at this price${finalProg.type !== affordLoanType ? ` (${finalProg.type})` : ""}`, binds: limitedBy === "cash" && !jumboDownShort,
      used: actualDP > 0 ? minDownAmt / actualDP : 0 },
   ];
   // An LO's cap replaces any row above it, so "Stretch (50%)" can't outrun a 45% AUS finding.
   const scenarioRows = (() => {
    const rows = [
     { label: "Conservative", dti: 36 },
     { label: "Standard", dti: 43 },
     { label: "Stretch", dti: 50 },
    ];
    const cap = affordInputs.maxDtiPct;
    if (!cap || cap >= 50) return rows;
    return [...rows.filter(r => r.dti < cap), { label: "Your max", dti: cap }];
   })().map(sc => ({ ...sc, q: solveScenarioPrice(affordInputs, sc.dti) })).filter(sc => sc.q);
   const topScenario = Math.max(1, ...scenarioRows.map(sc => sc.q.price));
   const applyMax = () => {
    // A locked loan would pull the down payment back to itself.
    if (setLoanLock) setLoanLock(null);
    setSalesPrice(maxPrice); setDownPct(Math.round(dpPct)); setRate(affordRate); setTerm(affordTerm);
    const effType = hitsJumbo ? "Jumbo" : affordLoanType;
    setLoanType(effType); userLoanTypeRef.current = effType; setAutoJumboSwitch(false); setConfirmAffordApply(false); setTab("calc");
   };
   const stats = [
    { label: "Down payment", value: fmt(actualDP), sub: `${dpPct.toFixed(1)}% down` },
    { label: "Loan amount", value: fmt(loanAmt), sub: hitsJumbo ? "Jumbo" : finalProg.type },
    { label: "Monthly payment", value: fmt(totalPmt), sub: `max ${fmt(maxPmt)}` },
    { label: "DTI", value: `${(actualDTI * 100).toFixed(2)}%`, sub: `max ${shownMaxDti}%` },
   ];
   const applyBtn = (
    <button onClick={() => setConfirmAffordApply(!confirmAffordApply)}
     style={{ background: "#fff", color: "#0B2545", border: "none", borderRadius: 9999, padding: "12px 22px", fontSize: 14, fontWeight: 700, cursor: "pointer", fontFamily: FONT, whiteSpace: "nowrap", width: wide ? "auto" : "100%", boxShadow: "0 2px 10px rgba(11,37,69,0.18)" }}>
     Apply to Calculator →
    </button>
   );
   const applyNote = <div style={{ fontSize: 11.5, color: "rgba(255,255,255,0.75)", lineHeight: 1.4, textAlign: wide ? "right" : "center" }}>Sets price, down payment, rate and term</div>;
   return (<>
    {/* 1. The headline band. Solid blue, white type (Christo 2026-09-23:
        "mega pop"): navy on a colored background, the Plaid band under Plaid. */}
    <div ref={affRef} style={{ background: blueFill(T, `linear-gradient(135deg, ${T.blue}, ${T.accentDeep})`), ...(T.plaid && !T.onColor && T.band.backgroundSize ? { backgroundSize: T.band.backgroundSize } : null), borderRadius: 20, color: "#fff", padding: wide ? "26px 30px 22px" : "20px 18px 18px", boxShadow: `0 10px 30px ${T.onColor ? "rgba(11,37,69,0.35)" : `${T.blue}40`}` }}>
     <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 24 }}>
      <div style={{ minWidth: 0, flex: 1, textAlign: wide ? "left" : "center" }}>
       <div style={{ fontFamily: MONO, fontSize: 11, fontWeight: 600, letterSpacing: "0.16em", textTransform: "uppercase", color: "rgba(255,255,255,0.78)" }}>You qualify up to</div>
       <div style={{ fontSize: wide ? (w >= 1000 || w === 0 ? 64 : 52) : 42, fontWeight: 800, fontFamily: FONT, letterSpacing: "-0.035em", lineHeight: 1.05, margin: wide ? "6px 0 10px" : "6px 0 8px" }}><CountUp value={maxPrice} shown={affShown} ms={1500} format={fmt} /></div>
       <div style={{ fontSize: 13.5, color: "rgba(255,255,255,0.92)", lineHeight: 1.5, maxWidth: 580, margin: wide ? 0 : "0 auto" }}>
        {limitedBy === "jumbo" ? <>Capped by the <b>{fmt(confLimit)}</b> high-balance loan limit, not DTI. A bigger loan is Jumbo: 20% down and a 43% max DTI, which this income doesn't clear.</>
         : jumboDownShort ? <>Capped at the <b>{fmt(confLimit)}</b> loan limit. A bigger loan is Jumbo, and its 20% down plus closing costs needs more than the {fmt(affordDown)} available.</>
         : limitedBy === "cash" ? <>Capped by cash to close: a higher price needs more than {fmt(affordDown)} for the {+finalProg.minDPpct.toFixed(2)}% minimum down plus closing costs{vaEntLeft != null ? " (above the $0-down max, most lenders want 25% of the difference)" : ""}.</>
         : <>Capped by the {shownMaxDti}% max DTI for {finalProg.type}.</>}
       </div>
       {hitsJumbo && (
        <div style={{ marginTop: 12, padding: "8px 14px", background: "rgba(255,255,255,0.16)", border: "1px solid rgba(255,255,255,0.25)", borderRadius: 10, display: "inline-block", textAlign: "left" }}>
         <div style={{ fontSize: 12, fontWeight: 700, color: "#fff" }}>Jumbo Loan Territory</div>
         <div style={{ fontSize: 11, color: "rgba(255,255,255,0.85)", marginTop: 2 }}>Loan exceeds {fmt(confLimit)} high-balance limit: requires 20% down + 43% max DTI</div>
        </div>
       )}
      </div>
      {wide && <div style={{ flexShrink: 0, display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8, paddingTop: 4 }}>{applyBtn}{applyNote}</div>}
     </div>
     <div style={{ marginTop: wide ? 22 : 16, paddingTop: wide ? 18 : 14, borderTop: "1px solid rgba(255,255,255,0.22)", display: "grid", gridTemplateColumns: wide ? "repeat(4, minmax(0, 1fr))" : "repeat(2, minmax(0, 1fr))", gap: wide ? 0 : "14px 16px" }}>
      {stats.map((st, i) => (
       <div key={st.label} style={{ minWidth: 0, ...(wide && i > 0 ? { borderLeft: "1px solid rgba(255,255,255,0.18)", paddingLeft: 22 } : null) }}>
        <div style={{ fontFamily: MONO, fontSize: 10, fontWeight: 600, letterSpacing: "0.14em", textTransform: "uppercase", color: "rgba(255,255,255,0.72)" }}>{st.label}</div>
        <div style={{ fontSize: wide ? 22 : 18, fontWeight: 700, fontFamily: FONT, letterSpacing: "-0.01em", marginTop: 3 }}>{st.value}</div>
        <div style={{ fontSize: 12, color: "rgba(255,255,255,0.78)", marginTop: 1 }}>{st.sub}</div>
       </div>
      ))}
     </div>
     {!wide && <div style={{ marginTop: 16, display: "grid", gap: 8 }}>{applyBtn}{applyNote}</div>}
    </div>

    {confirmAffordApply && (
     <div style={{ ...card, marginTop: 12, padding: wide ? "16px 20px" : 16, display: "block" }}>
      <div style={{ fontSize: 13, fontWeight: 600, color: T.orange, marginBottom: 10 }}>This will overwrite your current calculator inputs:</div>
      <div style={{ display: "grid", gridTemplateColumns: wide ? "repeat(5, minmax(0, 1fr))" : "1fr", gap: wide ? 16 : 6, background: T.pillBg, borderRadius: 10, padding: "12px 14px", fontSize: 12, lineHeight: 1.5, color: T.textSecondary }}>
       {[
        ["Purchase Price", fmt(salesPrice), fmt(maxPrice)],
        ["Down Payment", `${pctText(downPct)}%`, `${Math.round(dpPct)}%`],
        ["Rate", `${rate}%`, `${affordRate}%`],
        ["Term", `${term}yr`, `${affordTerm}yr`],
        ["Loan Type", loanType, hitsJumbo ? "Jumbo" : affordLoanType],
       ].map(([k, from, to]) => (
        <div key={k} style={{ minWidth: 0 }}>
         <div style={{ color: T.textTertiary }}>{k}</div>
         <div>{from} → <strong style={{ color: k === "Loan Type" && hitsJumbo ? T.orange : T.text }}>{to}</strong>{k === "Loan Type" && hitsJumbo ? <span style={{ fontSize: 10, color: T.orange }}> (auto-switched)</span> : null}</div>
        </div>
       ))}
      </div>
      <div style={{ display: "flex", gap: 10, justifyContent: wide ? "flex-end" : "center", marginTop: 12 }}>
       <button onClick={() => setConfirmAffordApply(false)}
        style={{ background: T.pillBg, color: T.textSecondary, border: `1px solid ${T.separator}`, borderRadius: 9999, padding: "10px 20px", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: FONT }}>Cancel</button>
       <button onClick={applyMax}
        style={{ background: T.green, color: "#FFF", border: "none", borderRadius: 9999, padding: "10px 20px", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: FONT }}>Confirm & Apply</button>
      </div>
     </div>
    )}

    {hitsJumbo && maxConfPrice > 0 && (
     <div style={{ ...card, marginTop: 12, padding: "14px 20px", flexDirection: "row", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
      <div style={{ minWidth: 0 }}>
       <div style={{ fontSize: 13, fontWeight: 600, color: T.blue }}>Max Before Jumbo</div>
       <div style={{ fontSize: 12, color: T.textTertiary }}>Stay under {fmt(confLimit)} high-balance limit · {affordLoanType} guidelines</div>
      </div>
      <div style={{ fontSize: 20, fontWeight: 700, color: T.blue, fontFamily: FONT, flexShrink: 0 }}>{fmt(maxConfPrice)}</div>
     </div>
    )}

    {/* 2. Two cards, one height. The three scenario rows share the height of
        the four limits, so the card bottoms line up. */}
    <div style={{ display: "grid", gridTemplateColumns: wide ? "minmax(0, 1fr) minmax(0, 1fr)" : "minmax(0, 1fr)", gap, marginTop: gap, alignItems: "stretch" }}>
     <TabCard T={T} title="What sets your max" style={card}>
      {cardSub("A full bar is a limit this price reaches")}
      <div style={{ padding: "4px 20px 8px", flex: 1, display: "flex", flexDirection: "column" }}>
       {limits.map((l, i) => (
        <div key={l.key} className={l.binds && affFresh ? "bp-bind" : undefined} style={{ "--bind": `${T.blue}73`, flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", padding: "13px 0", borderBottom: i < limits.length - 1 ? `1px solid ${T.separator}` : "none" }}>
         <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <div style={{ minWidth: 0 }}>
           <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span style={{ fontSize: 14, fontWeight: 600, color: T.text }}>{l.label}</span>
            {l.binds && <span style={{ fontFamily: MONO, fontSize: 9.5, fontWeight: 600, color: T.cta || T.blue, border: `1px solid ${T.cta || T.blue}`, borderRadius: 9999, padding: "2px 8px", textTransform: "uppercase", letterSpacing: "0.1em", whiteSpace: "nowrap" }}>Sets your max</span>}
           </div>
           <div style={{ fontSize: 12, color: T.textTertiary, marginTop: 2 }}>{l.sub}</div>
          </div>
          <div style={{ fontSize: 18, fontWeight: 700, color: T.text, fontFamily: FONT, flexShrink: 0 }}>{l.value}</div>
         </div>
         {meter(l.used, l.binds)}
        </div>
       ))}
      </div>
     </TabCard>
     <TabCard T={T} title="Quick scenarios" style={card}>
      {cardSub("The same file at each DTI ceiling")}
      <div style={{ padding: "4px 20px 8px", flex: 1, display: "flex", flexDirection: "column" }}>
       {scenarioRows.map((sc, si) => {
        const { price: qPrice, payment: qResult, maxHousing: mhp } = sc.q;
        return (
         <div key={sc.dti} style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", padding: "13px 0", borderBottom: si < scenarioRows.length - 1 ? `1px solid ${T.separator}` : "none" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
           <div style={{ minWidth: 0 }}>
            <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
             <span style={{ fontSize: 14, fontWeight: 600, color: T.text }}>{sc.label}</span>
             <span style={{ fontSize: 12, fontWeight: 600, color: T.textSecondary }}>{sc.dti}% DTI</span>
            </div>
            <div style={{ fontSize: 12, color: T.textTertiary, marginTop: 2 }}>Max housing {fmt(mhp)}/mo · payment {fmt(qResult.total)}/mo{qResult.isJumbo ? " · Jumbo" : ""}</div>
           </div>
           <div style={{ fontSize: 20, fontWeight: 700, color: T.text, fontFamily: FONT, flexShrink: 0 }}>{fmt(qPrice)}</div>
          </div>
          {meter(qPrice / topScenario, qPrice === maxPrice)}
         </div>
        );
       })}
      </div>
     </TabCard>
    </div>
   </>);
  })();

  return (
   <div ref={ref} style={{ marginTop: 4 }}>
    {body}
    {/* 3. Pre-Qualified vs Pre-Approved: what the number above is, and the next step. */}
    <div style={{ ...card, marginTop: gap, padding: wide ? "20px 24px 22px" : 18, display: "block" }}>
     <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 20 }}>
      <div style={{ minWidth: 0 }}>
       <div style={{ fontSize: 17, fontWeight: 800, color: T.text, fontFamily: FONT, letterSpacing: "-0.01em" }}>Pre-Qualified vs Pre-Approved</div>
       <div style={{ fontSize: 13, color: T.textSecondary, marginTop: 3 }}>{pillarsDone ? "You're pre-qualified. Here is what pre-approval adds." : "Understanding the difference between the two."}</div>
      </div>
      {applyUrl && wide && (
       <div style={{ flexShrink: 0, textAlign: "right" }}>
        <button onClick={() => window.open(applyUrl, "_blank")} style={{ background: T.cta || T.blue, color: "#fff", border: "none", borderRadius: 9999, padding: "12px 24px", fontSize: 14, fontWeight: 700, cursor: "pointer", fontFamily: FONT, whiteSpace: "nowrap" }}>Get Pre-Approved →</button>
        <div style={{ fontSize: 11.5, color: T.textTertiary, marginTop: 6 }}>Complete my application to lock in your approval</div>
       </div>
      )}
     </div>
     <div style={{ marginTop: 16, display: "grid", gridTemplateColumns: wide ? "minmax(0, 1fr) minmax(0, 1fr)" : "minmax(0, 1fr)", gap: wide ? 28 : 14 }}>
      <div style={{ borderLeft: `3px solid ${T.orange}`, paddingLeft: 14 }}>
       <div style={{ fontSize: 14, fontWeight: 700, color: T.orange, marginBottom: 3 }}>Pre-Qualified</div>
       <div style={{ fontSize: 13, color: T.textSecondary, lineHeight: 1.55 }}>Based on what you <strong style={{ color: T.text }}>tell</strong> the lender: income, assets, and debts as self-reported. A good starting point, but not verified.</div>
      </div>
      <div style={{ borderLeft: `3px solid ${T.green}`, paddingLeft: 14 }}>
       <div style={{ fontSize: 14, fontWeight: 700, color: T.green, marginBottom: 3 }}>Pre-Approved</div>
       <div style={{ fontSize: 13, color: T.textSecondary, lineHeight: 1.55 }}>Based on what you <strong style={{ color: T.text }}>show</strong> the lender: verified paystubs, bank statements, tax returns, and credit pull. Sellers take this seriously.</div>
      </div>
     </div>
     {applyUrl && !wide && (
      <div style={{ marginTop: 16, textAlign: "center" }}>
       <button onClick={() => window.open(applyUrl, "_blank")} style={{ background: T.cta || T.blue, color: "#fff", border: "none", borderRadius: 9999, padding: "13px 24px", fontSize: 15, fontWeight: 700, cursor: "pointer", fontFamily: FONT, width: "100%" }}>Get Pre-Approved →</button>
       <div style={{ fontSize: 11.5, color: T.textTertiary, marginTop: 6 }}>Complete my application to lock in your approval</div>
      </div>
     )}
    </div>
    {dtiLoan && calc.qualifyingIncome > 0 && (
     <div style={{ fontSize: 12, color: T.textTertiary, padding: "0 2px", marginTop: 12, fontFamily: FONT }}>
      Auto-filled from your calculator: income, debts, cash for closing, rate, term and loan type. Closing costs scale with price at this scenario's rate.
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
  part = null,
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
  // The Overview renders this three times, one section each (Chris
  // 2026-12-02): "pillars" (Pre-Qualified?: right under Monthly Payment on a
  // purchase, after Costs on a refinance), "dti" (Debt-to-Income) and
  // "afford" (What Can I Qualify For?). No `part` is the
  // standalone Qualify tab, which stacks all three.
  const show = (p) => !part || part === p;

  // A phone's pillar tile is about 60px wide: "$250K", not "$250,000".
  const tileUsd = (v) => isDesktop ? fmt(v) : v >= 999500 ? `$${parseFloat((v / 1e6).toFixed(2))}M` : v >= 10000 ? `$${Math.round(v / 1000)}K` : fmt(v);
  const checks = isRefi ? [
   { label: "FICO", ok: calc.ficoCheck === "Good!" ? true : calc.ficoCheck === "—" ? null : false, sub: creditScore > 0 ? `${creditScore} / ${calc.ficoMin}+` : "Enter score", icon: "bar-chart", fullLabel: "Credit Score (FICO)", detail: `Min ${calc.ficoMin} for ${loanType}. ${creditScore >= 740 ? "Excellent: best pricing tier." : creditScore >= calc.ficoMin ? `Meets minimum. 740+ unlocks better pricing.` : creditScore > 0 ? `Need ${calc.ficoMin - creditScore} more points.` : "Enter your middle FICO score."}`, action: "Edit credit score" },
   { ...repayPillar(calc, { fmt, pct, loanType }), icon: "scale" },
   calc.heloc && calc.heloc.standalone ? { label: "CLTV", ok: refiLtvCheck === "Good!" ? true : refiLtvCheck === "—" ? null : false, sub: calc.heloc.line.cltv > 0 ? `${pct(calc.heloc.line.cltv, 0)} / ${Math.round(HELOC_RULES.maxCltv * 100)}%` : "Enter home value", icon: "home", fullLabel: "Combined Loan-to-Value", detail: calc.heloc.line.cltv > 0 ? `First mortgage ${fmt(calc.heloc.firstBalance)} + HELOC line ${fmt(calc.heloc.line.line)} = ${pct(calc.heloc.line.cltv, 1)} of the home's value. Max ${Math.round(HELOC_RULES.maxCltv * 100)}%.` : "Enter the home value and current balance in Setup.", action: "Edit loan details" } :
   { label: "LTV", ok: refiLtvCheck === "Good!" ? true : refiLtvCheck === "—" ? null : false, sub: calc.refiNewLTV > 0 ? `${pct(calc.refiNewLTV, 0)}${calc.refiMaxLtv == null ? "" : ` / ${Math.round(calc.refiMaxLtv * 100)}%`}` : "Enter loan details", icon: "home", fullLabel: "Loan-to-Value", detail: calc.refiNewLTV > 0 ? `New LTV: ${pct(calc.refiNewLTV, 1)}. ${calc.refiMaxLtv == null ? `No LTV limit on ${calc.refiProgram === "irrrl" ? "a VA IRRRL" : "an FHA streamline"}.` : `Max ${Math.round(calc.refiMaxLtv * 100)}% for ${refiPurpose} refi.`} ${calc.refiNewLTV <= 0.80 ? "Below 80%: no PMI required." : ""}` : "Enter your current loan details in Setup to calculate LTV.", action: "Edit loan details" },
  ] : [
   { label: "FICO", ok: calc.ficoCheck === "Good!" ? true : calc.ficoCheck === "—" ? null : false, sub: creditScore > 0 ? `${creditScore} / ${calc.ficoMin}+` : "Enter score", icon: "bar-chart", fullLabel: "Credit Score (FICO)", detail: `Min ${calc.ficoMin} for ${loanType}. ${creditScore >= 740 ? "Excellent: best pricing tier." : creditScore >= calc.ficoMin ? `Meets minimum. 740+ unlocks better pricing.` : creditScore > 0 ? `Need ${calc.ficoMin - creditScore} more points.` : "Enter your middle FICO score."}`, action: "Edit credit score" },
   { label: "Down", ok: !isRefi && !(salesPrice > 0) ? null : calc.dpWarning === null, sub: `${+Number(downPct || 0).toFixed(2)}% / ${calc.minDPpct}%+`, icon: "home", fullLabel: "Down Payment", detail: `Min ${calc.minDPpct}%${loanType === "Conventional" && calc.threePctPath === "fthb" ? " (FTHB)" : loanType === "Conventional" && calc.threePctPath === "homeready" ? " (HomeReady)" : ""} for ${loanType}. Yours: ${+Number(downPct || 0).toFixed(2)}% = ${fmt(calc.dp)}. ${downPct >= 20 || calc.qualMethod === "flip" ? "No mortgage insurance required!" : `PMI required until 80% LTV.`}`, action: "Adjust down payment" },
   { ...repayPillar(calc, { fmt, pct, loanType }), icon: "scale" },
   { label: "Cash", ok: calc.cashCheck === "Good!" ? true : calc.cashCheck === "—" ? null : false, sub: calc.totalForClosing > 0 ? tileUsd(calc.totalForClosing) : "Add assets", icon: "dollar", fullLabel: "Cash to Close", detail: `Need ${fmt(calc.cashToClose)} (down payment + closing costs – credits). ${calc.totalForClosing > 0 ? `Have ${fmt(calc.totalForClosing)} verified. ${calc.totalForClosing >= calc.cashToClose ? "Fully funded!" : `Short ${fmt(calc.cashToClose - calc.totalForClosing)}.`}` : "Add assets to verify funds."}`, action: "Edit assets" },
   { label: "Reserves", ok: calc.resCheck === "Good!" ? true : calc.resCheck === "—" ? null : false, sub: calc.totalReserves > 0 ? tileUsd(calc.totalReserves) : "Add assets", icon: "landmark", fullLabel: "Reserves", detail: `${calc.qualMethod === "assets" ? "Built into each asset program's test, so none extra here" : `${calc.reserveMonths} months required (${loanType === "Jumbo" || loanType === "DSCR" ? loanType : "standard"}) = ${fmt(calc.reservesReq)}`}. ${calc.totalReserves > 0 ? `Have ${fmt(calc.totalReserves)}. ${calc.totalReserves >= calc.reservesReq ? "Fully funded!" : `Short ${fmt(calc.reservesReq - calc.totalReserves)}.`}` : "Add assets to verify reserves."}`, action: "Edit assets" },
  ];
  const good = checks.filter(c => c.ok === true).length;
  const pillarsDone = good === checks.length;
  // Every pillar builds a stage of the house; only a full set makes it a home.
  const built = pillarsDone ? 5 : Math.min(4, Math.round((good / checks.length) * 5));
  const stillOpen = checks.filter(c => c.ok !== true).map(c => c.label);
  const applyUrl = getApplyUrl();
  const status = (
   <div style={{ textAlign: isDesktop ? "left" : "center" }}>
    <div style={{ fontFamily: MONO, fontSize: 10.5, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: T.textTertiary }}>{good} of {checks.length} pillars cleared</div>
    <div style={{ fontSize: isDesktop ? 24 : 20, fontWeight: 800, fontFamily: FONT, letterSpacing: "-0.02em", color: pillarsDone ? T.green : T.text, marginTop: 2 }}>
     {pillarsDone ? (isRefi ? "Refi Qualified" : "Pre-Qualified") : good > 0 ? "Building the house" : "The plans are drawn"}
    </div>
    <div style={{ fontSize: 13, color: T.textSecondary, marginTop: 4, lineHeight: 1.45 }}>
     {pillarsDone
      ? <>Every pillar is in place, so the house is a home. <span style={{ color: T.textTertiary }}>Based on the information you provided.</span></>
      : <>Each pillar you clear builds more of it. Still open: <strong style={{ color: T.text }}>{stillOpen.join(", ")}</strong>.</>}
    </div>
   </div>
  );

  return (<>

 {/* ── PRE-QUALIFIED?: the five pillars and the house they build ── */}
 {show("pillars") && (
  <div style={isDesktop ? { display: "grid", gridTemplateColumns: "minmax(260px, 340px) minmax(0, 1fr)", gap: 20, alignItems: "center", marginTop: 4 } : { marginTop: 4 }}>
   <div style={{ background: T.card, border: `1px solid ${pillarsDone ? `${T.green}40` : T.cardBorder}`, borderRadius: 16, boxShadow: T.cardShadow, overflow: "hidden", transition: "border-color 0.6s" }}>
    <div style={{ background: `linear-gradient(180deg, ${T.blue}30, ${T.blue}0A)`, padding: isDesktop ? "4px 10px 0" : "2px 20px 0" }}>
     <PillarHouse built={built} style={{ maxWidth: 330, margin: "0 auto" }} />
    </div>
    {!isDesktop && <div style={{ padding: "12px 16px 14px" }}>{status}</div>}
   </div>
   <div style={{ minWidth: 0 }}>
    {isDesktop && <div style={{ marginBottom: 6 }}>{status}</div>}
    <StopLight hideBanner onPillarClick={handlePillarClick} checks={checks} />
   </div>
  </div>
 )}

 {/* ── DEBT-TO-INCOME (or the test this loan qualifies on instead) ── */}
 {show("dti") && (
  <div data-field="qualify-section" className={isPulse && isPulse("qualify-section")} onClick={() => markTouched && markTouched("qualify-section")} style={{ marginTop: part ? 4 : 16, borderRadius: 14 }}>
   {/* Asset Qualifier: the whole lender matrix, full width. It replaces DTI. */}
   {calc.qualMethod === "assets" && <AssetProgramTable T={T} calc={calc} fmt={fmt} isDesktop={isDesktop} />}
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
      firstTimeBuyer={!!firstTimeBuyer}
      debtFree={debtFree}
      propertyCounty={propertyCounty}
      propertyState={propertyState}
    />
   )}
   {calc.qualMethod === "dti" && calc.qualifyingIncome <= 0 && (
    <div data-field="qualify-needs-income" className={isPulse("qualify-needs-income")} onClick={() => setTab("income")} style={{ borderRadius: 14, transition: "all 0.3s", cursor: "pointer" }}>
     <Note label="DTI · needs income" color={T.orange} title="Add income to see DTI" style={{ marginTop: 0, marginBottom: 12 }}>{isDesktop ? "Click" : "Tap"} to go to the Income tab</Note>
    </div>
   )}
  </div>
 )}

 {/* ── WHAT CAN I QUALIFY FOR? (purchase only) ── */}
 {show("afford") && !isRefi && (<>
 {!part && (<>
  <div style={{ height: 2, background: `linear-gradient(90deg, transparent, ${T.blue}40, transparent)`, margin: "20px 0 8px" }} />
  <div style={{ marginTop: 12 }}>
   <Hero value="What Can I Qualify For?" label="Your max purchase price: cash to close, max DTI, loan limits and minimum down" color={T.blue} />
  </div>
 </>)}
 <QualifyFor {...{ T, isDesktop, calc, fmt, loanType, salesPrice, downPct, rate, term, propType, getHighBalLimit,
  affordIncome, affordDebts, affordDown, affordRate, affordTerm, affordLoanType, maxDtiOverrides,
  confirmAffordApply, setConfirmAffordApply, setSalesPrice, setDownPct, setRate, setTerm, setLoanType,
  userLoanTypeRef, setAutoJumboSwitch, setTab, setLoanLock: props.setLoanLock, Card, Note, pillarsDone, applyUrl }} />
 </>)}
 {!part && <GuidedNextButton />}
</>);
}
