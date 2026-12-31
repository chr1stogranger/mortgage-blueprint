import { FONT, MONO } from "../lib/fonts.js";
import { washOn } from "../lib/onColor.js";
import React from "react";
import { stateBrackets } from "../lib/finance.js";
import { devCheckProps } from "../lib/devPropCheck.js";
import NetPaymentLadder from "../components/NetPaymentLadder";
import SchedEInputs from "../components/SchedEInputs";
import PassiveLossNote from "../components/PassiveLossNote";
import { TaxHero, WriteOffExample, CapMeter, ReturnCard, RateTiles, Rise } from "../components/TaxShow";
import { stateHomeNote } from "../lib/stateHome";
import { useWidth } from "../lib/useWidth.js";
import TabCard from "../components/TabCard.jsx";


export default function TaxContent(props) {
  // Dev-only guard for curated-props drift (see src/lib/devPropCheck.js).
  if (import.meta.env.DEV) devCheckProps("TaxContent", props, ["T", "isDesktop", "calc", "fmt", "taxIncomeOverride", "setTaxIncomeOverride", "loanPurpose", "subjectRentalIncome", "appreciationRate", "setAppreciationRate", "assessedLand", "setAssessedLand", "assessedImprovements", "setAssessedImprovements", "rentalSharePctOverride", "setRentalSharePctOverride", "schedEVacancyPct", "setSchedEVacancyPct", "schedEMgmtPct", "setSchedEMgmtPct", "occupiedUnits", "setOccupiedUnits", "propType", "married", "setMarried", "FILING_STATUSES", "taxState", "setTaxState", "STATE_NAMES", "STATE_TAX", "FED_BRACKETS", "FED_STD_DEDUCTION", "showFedBrackets", "setShowFedBrackets", "showStateBrackets", "setShowStateBrackets", "isPulse", "markTouched", "setTab", "Hero", "Card", "Sec", "Inp", "Sel", "Note", "MRow", "InfoTip", "GuidedNextButton"]);
  const {
  T, isDesktop, calc: calcIn, fmt,
  taxIncomeOverride = null, setTaxIncomeOverride = null,
  loanPurpose, subjectRentalIncome, appreciationRate, setAppreciationRate,
  assessedLand, setAssessedLand, assessedImprovements, setAssessedImprovements,
  rentalSharePctOverride, setRentalSharePctOverride,
  schedEVacancyPct, setSchedEVacancyPct, schedEMgmtPct, setSchedEMgmtPct, propType,
  occupiedUnits = 1, setOccupiedUnits = null,
  married, setMarried, FILING_STATUSES,
  taxState, setTaxState, STATE_NAMES,
  STATE_TAX, FED_BRACKETS, FED_STD_DEDUCTION,
  showFedBrackets, setShowFedBrackets,
  showStateBrackets, setShowStateBrackets,
  isPulse, markTouched, setTab,
  Hero, Card, Inp, Sel, Note, MRow, InfoTip,
  GuidedNextButton,
} = props;
  // A refinance lays its own run of the tax engine over calc: the current loan
  // against the new one (calc.refiTax, lib/refiTax.js). Everything below reads
  // the same names either way.
  const calc = calcIn.refiTax ? { ...calcIn, ...calcIn.refiTax } : calcIn;
  const refi = !!calcIn.refiTax;
  // Columns go by the section's own width, not the window: a docked panel
  // (Side Notes, the live PDF) can leave a desktop a phone's worth of room.
  const [rootRef, rootW] = useWidth();
  const wide = rootW ? rootW >= 760 : !!isDesktop;
  // Every subsection is a glass-tab card (TabCard), like the rest of the app.
  const tabStyle = { background: T.card, borderRadius: 16, boxShadow: T.cardShadow, padding: 18, marginTop: 22, marginBottom: 12 };

  return (<>

{/* ── SECOND HOME: No tax savings applicable ── */}
{loanPurpose === "Refi Investment" ? (
 <div style={{ marginTop: 20 }}>
  <Card pad={20}>
   <div style={{ textAlign: "center", padding: "30px 20px" }}>
    <div style={{ fontSize: 18, fontWeight: 700, color: T.text, marginBottom: 8 }}>Investment Property: No Homeowner Tax Benefit</div>
    <div style={{ fontSize: 13, color: T.textSecondary, lineHeight: 1.7, maxWidth: 480, margin: "0 auto" }}>
     Interest, property tax and insurance on a rental are deducted against its rent on Schedule E, not as a homeowner. That is not worked out here for a refinance. Please confirm with your CPA or tax professional.
    </div>
   </div>
  </Card>
 </div>
) : loanPurpose === "Purchase 2nd Home" || loanPurpose === "Refi 2nd Home" ? (
 <div style={{ marginTop: 20 }}>
  <Card pad={20}>
   <div style={{ textAlign: "center", padding: "30px 20px" }}>
    <div style={{ fontSize: 40, marginBottom: 12 }}></div>
    <div style={{ fontSize: 18, fontWeight: 700, color: T.text, marginBottom: 8 }}>Second Home: No Additional Tax Benefit</div>
    <div style={{ fontSize: 13, color: T.textSecondary, lineHeight: 1.7, maxWidth: 480, margin: "0 auto" }}>
     Second homes do not qualify for the same tax deductions as a primary residence. Mortgage interest may still be deductible if your total mortgage debt (primary + second home) is under the {married === "MFS" ? "$375K" : "$750K"} TCJA cap, but property taxes are subject to the {fmt(calc.saltCap || 0)} SALT cap ({calc.saltTaxYear}) across all properties combined.
    </div>
    <div style={{ fontSize: 13, color: T.textSecondary, lineHeight: 1.7, maxWidth: 480, margin: "12px auto 0" }}>
     If you rent the property out for more than 14 days/year, it becomes a rental property and IRS rules change significantly. Consult your CPA for your specific situation.
    </div>
    <div style={{ marginTop: 20, padding: "10px 14px", background: washOn(T, `${T.orange}08`), borderRadius: 10, border: `1px solid ${T.orange}18` }}>
     <div style={{ fontSize: 11, color: T.orange, fontWeight: 600, lineHeight: 1.6 }}>This is general information only, not tax advice. Tax situations vary. Please confirm with your CPA or tax professional.</div>
    </div>
   </div>
  </Card>
 </div>
) : loanPurpose === "Purchase Investment" ? (
 /* ── INVESTMENT: Schedule E Pro Forma ── */
 <div style={{ marginTop: 20 }}>
  <div style={isDesktop ? { display: "flex", gap: 24, alignItems: "flex-start" } : {}}>
  <div style={isDesktop ? { position: "sticky", top: 90, width: "50%", flexShrink: 0, maxHeight: "calc(100vh - 110px)", overflowY: "auto" } : {}}>
   <Hero value={fmt(calc.schedENetIncome)} label="Schedule E: Net Rental Income" color={calc.schedENetIncome >= 0 ? T.green : T.red} sub={`${fmt(calc.schedENetIncome / 12)}/mo`} />
   <Card pad={14} style={{ marginTop: 16 }}>
    <div style={{ fontSize: 11, color: T.textTertiary }}>Annual Cash Flow</div>
    <div style={{ fontSize: 24, fontWeight: 700, fontFamily: FONT, letterSpacing: "-0.03em", color: calc.schedECashFlow >= 0 ? T.green : T.red }}>{fmt(calc.schedECashFlow)}<span style={{ fontSize: 13, color: T.textTertiary }}>/yr</span></div>
    <div style={{ fontSize: 11, color: T.textTertiary, marginTop: 4 }}>{fmt(calc.schedECashFlow / 12)}/mo before taxes</div>
   </Card>
   {/* The rail used to stop here, stranding most of a viewport of empty
       canvas. The controls that drive the pro forma on the right belong
       here — inputs left, results right (Christo 2026-07-21). */}
   <Card pad={16} style={{ marginTop: 16 }}>
    <SchedEInputs
     T={T} fmt={fmt} calc={calc}
     assessedLand={assessedLand} setAssessedLand={setAssessedLand}
     assessedImprovements={assessedImprovements} setAssessedImprovements={setAssessedImprovements}
     rentalSharePctOverride={rentalSharePctOverride} setRentalSharePctOverride={setRentalSharePctOverride}
     schedEVacancyPct={schedEVacancyPct} setSchedEVacancyPct={setSchedEVacancyPct}
     schedEMgmtPct={schedEMgmtPct} setSchedEMgmtPct={setSchedEMgmtPct}
     isOwnerOccupied={false}
    />
   </Card>
  </div>
  <div style={isDesktop ? { flex: "1 1 0", minWidth: 0 } : {}}>
   <TabCard T={T} title="Schedule E Pro Forma" style={tabStyle}>
     <div style={{ fontSize: 13, color: T.textSecondary, lineHeight: 1.7, marginBottom: 14 }}>
      Investment property income and expenses reported on IRS Schedule E. This projects your annual rental income against deductible expenses.
     </div>
     {/* Income */}
     <div style={{ fontSize: 12, fontWeight: 700, color: T.text, marginBottom: 6, textTransform: "uppercase", letterSpacing: 1 }}>Gross Rental Income</div>
     <MRow label="Monthly Rent" value={fmt(subjectRentalIncome)} />
     <MRow label="Annual Gross Rent" value={fmt(subjectRentalIncome * 12)} bold />
     <MRow label={`Vacancy (${schedEVacancyPct}%)`} value={`-${fmt(calc.schedEVacancy)}`} color={T.red} />
     <div style={{ borderTop: `2px solid ${T.separator}`, marginTop: 8, paddingTop: 8, marginBottom: 16 }}>
      <MRow label="Effective Gross Income" value={fmt(calc.schedEGrossIncome)} bold />
     </div>
     {/* Expenses */}
     <div style={{ fontSize: 12, fontWeight: 700, color: T.text, marginBottom: 6, textTransform: "uppercase", letterSpacing: 1 }}>Deductible Expenses</div>
     <MRow label="Mortgage Interest (Yr 1)" value={fmt(calc.schedEInterest)} tip={calc.rentalSharePct < 100 ? `${calc.rentalSharePct}% of ${fmt(calc.yearlyMortInt)}: the rented share. The other ${100 - calc.rentalSharePct}% is itemized on Schedule A.` : undefined} />
     <MRow label="Property Tax" value={fmt(calc.schedETax)} tip={calc.rentalSharePct < 100 ? `${calc.rentalSharePct}% of ${fmt(calc.yearlyTax)}: the rented share. The rest goes on Schedule A, where the SALT cap applies.` : undefined} />
     <MRow label="Insurance" value={fmt(calc.schedEIns)} />
     {calc.schedEHoa > 0 && <MRow label="HOA" value={fmt(calc.schedEHoa)} />}
     {calc.schedEMI > 0 && <MRow label="Mortgage Insurance" value={fmt(calc.schedEMI)} />}
     <MRow label="Depreciation (27.5 yr)" value={fmt(calc.schedEDepreciation)} tip={`Land is never depreciable. Improvement ratio ${Math.round((calc.improvementPct||0)*100)}% ${calc.assessedTotal > 0 ? "from the assessed values you entered" : "(placeholder 50/50: enter assessed values)"}, applied to the purchase price${calc.rentalSharePct < 100 ? `, then the ${calc.rentalSharePct}% rented share` : ""} ÷ 27.5 years.`} />
     <MRow label={`Mgmt & Maintenance (${schedEMgmtPct}%)`} value={fmt(calc.schedEMgmt)} />
     <div style={{ borderTop: `2px solid ${T.separator}`, marginTop: 8, paddingTop: 8, marginBottom: 16 }}>
      <MRow label="Total Expenses" value={fmt(calc.schedETotalExpenses)} bold />
     </div>
     {/* Net */}
     <div style={{ background: calc.schedENetIncome < 0 ? `${T.green}08` : `${T.orange}08`, borderRadius: 12, padding: 14 }}>
      <MRow label="Net Rental Income (Loss)" value={fmt(calc.schedENetIncome)} color={calc.schedENetIncome < 0 ? T.green : T.text} bold />
      {calc.schedENetIncome < 0 && (
       <div style={{ fontSize: 11, color: T.textSecondary, lineHeight: 1.6, marginTop: 8 }}>
        Depreciation is a non-cash deduction, so a paper loss can sit alongside positive cash flow. Whether the loss is usable <em>this year</em> is a separate question. §469 below.
       </div>
      )}
      <PassiveLossNote T={T} fmt={fmt} calc={calc} />
     </div>
   </TabCard>
   <TabCard T={T} title="Cash Flow vs Tax Loss" style={tabStyle}>
     <MRow label="Effective Gross Income" value={fmt(calc.schedEGrossIncome)} />
     <MRow label="Operating Expenses (excl. depreciation)" value={`-${fmt(calc.schedECashExpenses)}`} color={T.red} />
     <MRow label="Debt Service (P&I)" value={`-${fmt(calc.pi * 12 * (calc.rentalShare ?? 1))}`} color={T.red} />
     <div style={{ borderTop: `2px solid ${T.separator}`, marginTop: 8, paddingTop: 8 }}>
      <MRow label="Annual Cash Flow" value={fmt(calc.schedECashFlow)} color={calc.schedECashFlow >= 0 ? T.green : T.red} bold />
     </div>
     <div style={{ marginTop: 12, fontSize: 11, color: T.textTertiary, lineHeight: 1.6 }}>
      Cash flow is what you actually receive. Schedule E net income includes non-cash deductions (depreciation) that create a "paper loss" for tax purposes, so you can have positive cash flow and a tax loss simultaneously.
     </div>
   </TabCard>
   <div style={{ marginTop: 12, padding: "10px 14px", background: washOn(T, `${T.orange}08`), borderRadius: 10, border: `1px solid ${T.orange}18` }}>
    <div style={{ fontSize: 11, color: T.orange, fontWeight: 600, lineHeight: 1.6 }}>This is an estimate for illustration purposes only, not tax advice. Depreciation recapture, passive activity limits, and other rules apply. Please confirm with your CPA.</div>
   </div>
  </div>
  </div>
 </div>
) : (() => {
 /* ── PRIMARY RESIDENCE: rebuilt to mimic Christo's spreadsheet client-walkthrough flow ── */
 // Helper: tax owed per bracket for a given taxable income
 const taxByBracket = (taxableIncome, brackets) => {
  const rows = [];
  let total = 0;
  for (const b of (brackets || [])) {
   const max = (b.max === Infinity || b.max == null) ? Infinity : b.max;
   const inBracket = Math.max(0, Math.min(Math.max(0, taxableIncome), max) - b.min);
   const tax = inBracket * b.rate;
   rows.push({ from: b.min, to: max, rate: b.rate, amount: inBracket, tax });
   total += tax;
  }
  return { rows, total };
 };

 // Federal Before/After
 const fedBrackets = calc.fedBrackets || FED_BRACKETS[married] || FED_BRACKETS.Single;
 // Renting side: MAX(standard, capped state income tax). A California earner
 // with big state income tax already itemizes before buying (sheet parity,
 // 2026-08-13), so the before-owning deduction is not automatically standard.
 const fedDeductionBefore = calc.fedDeductionBefore ?? calc.fedStdDeduction;
 const fedRenterItemizes = fedDeductionBefore > calc.fedStdDeduction;
 const fedDeductionAfter = calc.fedDeductionAfter ?? Math.max(calc.fedItemized, calc.fedStdDeduction);
 const fedTaxableBefore = Math.max(0, calc.yearlyInc - fedDeductionBefore);
 const fedTaxableAfter = Math.max(0, calc.yearlyInc - fedDeductionAfter);
 const fedBefore = taxByBracket(fedTaxableBefore, fedBrackets);
 const fedAfter = taxByBracket(fedTaxableAfter, fedBrackets);
 const fedSav = fedBefore.total - fedAfter.total;

 // State Before/After
 const stateInfo = STATE_TAX[taxState] || { type: "none" };
 const stateDeductionAfter = calc.stateDeductionAfter ?? calc.stStdDeduction;
 // Today's state return: the standard deduction for a renter, the current
 // home's write-offs when one is owned and they are larger.
 const stateDeductionBefore = calc.stateDeductionBefore ?? calc.stStdDeduction;
 const stateTaxableBefore = Math.max(0, calc.yearlyInc - stateDeductionBefore);
 const stateTaxableAfter = Math.max(0, calc.yearlyInc - stateDeductionAfter);
 let stateBefore = { rows: [], total: 0 };
 let stateAfter = { rows: [], total: 0 };
 if (stateInfo.type === "progressive") {
  const sb = stateBrackets(stateInfo, married);
  stateBefore = taxByBracket(stateTaxableBefore, sb);
  stateAfter = taxByBracket(stateTaxableAfter, sb);
 } else if (stateInfo.type === "flat") {
  const r = stateInfo.rate;
  // A flat state's extra tax on high incomes (Massachusetts) is its second row.
  const top = stateInfo.surtax;
  const fb = top ? [{ min: 0, max: top.threshold, rate: r }, { min: top.threshold, max: Infinity, rate: r + top.rate }] : [{ min: 0, max: Infinity, rate: r }];
  stateBefore = taxByBracket(stateTaxableBefore, fb);
  stateAfter = taxByBracket(stateTaxableAfter, fb);
 }
 // A state credit (Utah, Illinois) comes off the tax, not the income.
 const stateCredit = { before: calc.stateCreditBefore || 0, after: calc.stateCreditAfter || 0 };
 stateBefore.total = Math.max(0, stateBefore.total - stateCredit.before);
 stateAfter.total = Math.max(0, stateAfter.total - stateCredit.after);
 const stateNote = calc.stateAddbackOver ? null : stateHomeNote({ state: taxState, married, income: calc.yearlyInc, taxPaid: calc.schedATax || 0, side: calc.stateSide, fmt });
 const stateSav = stateBefore.total - stateAfter.total;

 // Effective rates
 const fedEffBefore = calc.yearlyInc > 0 ? fedBefore.total / calc.yearlyInc : 0;
 const fedEffAfter = calc.yearlyInc > 0 ? fedAfter.total / calc.yearlyInc : 0;
 const stEffBefore = calc.yearlyInc > 0 ? stateBefore.total / calc.yearlyInc : 0;
 const stEffAfter = calc.yearlyInc > 0 ? stateAfter.total / calc.yearlyInc : 0;
 const combBefore = fedEffBefore + stEffBefore;
 const combAfter = fedEffAfter + stEffAfter;

 // The Adjusted Housing walkdown that used to be recomputed here now lives in
 // components/NetPaymentLadder.jsx, fed by the calc memo. The local copy used
 // unclamped savings and no HOH state brackets, so it drifted from
 // computeTaxSavings — and from the same ladder shown under Payment Breakdown.

 const FILING_LABELS = { Single: "Single", MFJ: "Married, Joint", MFS: "Married, Separate", HOH: "Head of Household" };
 // Tax-only income override (Filing Status card). The pill beside every
 // "Income" figure says which income the estimate uses and jumps to the
 // switch, so an LO can swap in the borrower's real income in one click.
 const overridden = !!calc.taxIncomeOverridden;
 const jumpToTaxIncome = () => {
  if (!overridden && setTaxIncomeOverride) setTaxIncomeOverride(Math.max(1, Math.round(calc.qualYearlyInc || 0)) || 1);
  const el = typeof document !== "undefined" ? document.querySelector('[data-field="tax-income-override"]') : null;
  if (el) {
   el.scrollIntoView({ behavior: "smooth", block: "center" });
   setTimeout(() => el.querySelector("input")?.focus(), 350);
  }
 };
 const incomeLabel = () => (
  <div style={{ fontSize: 11, color: T.textSecondary, display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
   Income
   {setTaxIncomeOverride ? (
    <button onClick={jumpToTaxIncome} title={overridden ? "Using the actual income you entered. Click to change it." : "Using qualifying income. Click to enter their actual income for taxes."}
     style={{ padding: "1px 7px", borderRadius: 9999, border: `1px solid ${overridden ? T.blue : T.separator}`, background: overridden ? `${T.blue}12` : "transparent", color: overridden ? T.blue : T.textTertiary, fontSize: 9, fontFamily: MONO, fontWeight: 600, letterSpacing: "0.1em", textTransform: "uppercase", cursor: "pointer", lineHeight: 1.5 }}>
     {overridden ? "Actual · Edit" : "Qualifying · Edit"}
    </button>
   ) : null}
  </div>
 );
 const hasStateIncomeTax = stateInfo.type !== "none";
 // "Current" column and the before side (Chris 2026-12-06). A purchase of a
 // primary home compares against today: renting (every home line $0), or the
 // home they own now (REO row marked Primary or Departing, lib/currentHome.js).
 const showCurrent = refi || loanPurpose === "Purchase Primary";
 const cur = calc.currentHome || null;
 const owns = showCurrent && !!cur;
 const SIDES = refi ? ["Current", "New loan"] : owns ? ["Current", "New home"] : ["Renting", "Owning"];
 const curMissing = !owns ? [] : refi
  ? [!cur.taxKnown && "the home's property tax", !cur.rateKnown && "the current loan's balance and rate, and the rate on any second (Current Loan)"].filter(Boolean)
  : [!cur.taxKnown && "its property tax (REO, property details)", !cur.rateKnown && "the rate on its mortgage (Debts)"].filter(Boolean);
 const ownedLabel = refi ? "itemized (the current loan)" : "itemized (the home you own now)";
 const curTotal = (hasStateIncomeTax ? (calc.curSaltUncapped ?? calc.stateIncomeTax ?? 0) : (calc.curYearlyTax || 0)) + (calc.curMortInt || 0);
 const newTotal = (hasStateIncomeTax ? (calc.saltUncapped || 0) : calc.yearlyTax) + (calc.yearlyMortInt || 0);
 const COLS = showCurrent ? (wide ? "2fr 1fr 1fr 1fr 1fr" : "1.25fr 1fr 1fr 1fr 1fr") : "2fr 1fr 1fr 1fr";
 const tight = showCurrent && !wide;
 const unknown = <span style={{ color: T.textTertiary }}>--</span>;
 const saltIsCapped = (calc.saltUncapped || 0) > (calc.saltCap || 0);
 // The year's SALT rules, off the engine (saltLimits in lib/finance.js).
 const saltStart = calc.saltPhaseoutStart;
 const saltFloor = calc.saltFloor || 0;
 const saltPhasing = !!saltStart && calc.yearlyInc > saltStart;
 const saltSunset = saltStart ? ` From 2030 it is ${fmt(saltFloor)} at every income.` : "";
 const fmtCap = (n) => n >= 999500 ? `$${(n / 1000000).toFixed(n % 1000000 ? 2 : 0)}M` : `$${Math.round(n / 1000)}K`;
 const stateCapLabel = calc.stMortIntLimit && calc.stMortIntLimit !== calc.mortIntDeductLimit ? ` / ${fmtCap(calc.stMortIntLimit)} (${taxState})` : "";
 // Hover notes: the client-facing explainers from the Aug 13, 2026 sheet
 // ("Blueprint — Cell Notes Reference"), lightly adapted to the app's inputs.
 const TIPS = {
  saltCap: `The IRS limits how much state and local tax (SALT) you can deduct on your federal return. For ${calc.saltTaxYear} the cap is ${fmt(calc.saltBase || 0)}${saltStart ? `, but it shrinks for high earners: above ${fmt(saltStart)} of income the cap drops 30 cents for every extra dollar earned, down to a floor of ${fmt(saltFloor)}. That is why this number changes when you change income. The cap and the income line rise 1% a year through 2029, then the cap goes back to ${fmt(saltFloor)} for everyone in 2030` : " at every income"}. ${taxState === "California" ? "California has no SALT cap on its own return." : "State returns are not subject to this cap."}`,
  saltBucket: `SALT = property tax + state income tax, added together and capped as one bucket on your federal return. This is why buying a home does not always add a full property-tax deduction: if your state income tax already fills the cap, property tax adds little or nothing federally. ${calc.statePropFull ? `${taxState} counts the property tax in full` : `The ${taxState} column follows ${taxState}'s own rules`}. "n/a" means the state does not let you deduct its own income tax.`,
  mortInt: `Federal law only lets you deduct interest on the first $750,000 of mortgage debt. If your loan is larger the deduction is prorated: on an $800,000 loan you can deduct 750/800ths of the interest you paid.${taxState === "California" ? " California is more generous and allows interest on up to $1M of debt, so the State column can be higher than the Federal one." : ""}`,
  propTaxValue: `The real federal tax benefit of your property tax AFTER the SALT cap. At higher incomes this can read $0, meaning state income tax alone already fills the cap, so property tax adds no federal benefit. You still get the ${taxState} benefit either way. This is the honest number most calculators overstate.`,
  bestDeduction: `Even as a renter you do not automatically take the standard deduction. A ${taxState} earner with big state income tax may already itemize before buying. This picks whichever is larger, the standard deduction or your capped state income tax, so the rent-vs-buy comparison is fair. If this number is bigger than the standard deduction, buying helps you LESS than naive calculators claim.`,
  filing: `Switches the whole section between filing statuses: standard deductions (federal and ${taxState}), both bracket tables, and the SALT and mortgage-interest caps. Married, Separate uses half caps.`,
  effective: `Effective rate = total tax divided by total income, the average across all brackets, not your top bracket. Owning lowers your effective rate because deductions shrink taxable income. Your marginal bracket (the rate on your next dollar) is usually higher than this.`,
 };

 const saltBucket = calc.saltUncapped ?? calc.yearlyTax ?? 0;
 const estimateNotice = (style) => (
  <Note label="Estimate · not tax advice" color={T.orange} strong style={style}
   title="This is an estimate for illustration purposes only, not tax advice."
   fact={{ icon: "info", value: "Confirm with your CPA" }}>
   Tax situations vary based on individual circumstances. Please confirm with your CPA or tax professional before making financial decisions based on these projections.
  </Note>
 );
 const fedLoanCap = calc.mortIntDeductLimit || (married === "MFS" ? 375000 : 750000);

 return (<div ref={rootRef} className="bp-tax" style={{ marginTop: 20 }}>

  {/* The estimate notice opens and closes the section (Chris 2026-12-06):
      it used to be small orange type at the very bottom only. */}
  {estimateNotice({ marginTop: 0, marginBottom: 12 })}

  {/* 1. Hero — kept */}
  {/* "Year 1": interest is computed on the full starting balance, so savings
      decline slightly each year as the loan amortizes (audit M-5). */}
  {/* A rental primary nets both schedules: Schedule A on the occupied share,
      plus the rented share's Schedule E result (same figure as the ladder). */}
  {(() => {
   const rental = calc.isRentalPrimary && (calc.schedETaxableNow || 0) !== 0;
   const yr = rental ? (calc.ladderTaxSavings || 0) * 12 : (calc.totalTaxSavings || 0);
   // Whole dollars, so Renting less the savings is exactly the Owning figure.
   const bill = calc.yearlyInc > 0 ? Math.round((calc.fedTaxBefore || 0) + (calc.stateTaxBefore || 0)) : 0;
   const part = (v) => (calc.hasCurrentHome ? (v || 0) : Math.max(0, v || 0));
   return <TaxHero T={T} fmt={fmt} wide={wide} good={yr >= 0} names={SIDES}
    label={yr >= 0 ? "Year-1 Tax Savings" : "Year-1 Added Tax"}
    amount={Math.abs(yr)} monthly={Math.abs(yr) / 12}
    before={bill} after={bill > 0 ? Math.max(0, bill - Math.round(yr)) : 0}
    chips={(rental ? [
     { label: "Schedule A", value: calc.totalTaxSavings || 0 },
     { label: "Schedule E", value: calc.rentalTaxEffect || 0 },
    ] : calc.yearlyInc > 0 ? [
     { label: "Federal", value: part(calc.fedSavings) },
     hasStateIncomeTax && { label: taxState, value: part(calc.stateSavings) },
    ] : []).filter(Boolean)} />;
  })()}
  <Note label="Assumptions">Assumes W2-type income, no AMT, and no California mental health tax on taxable income over $1M. Federal figures are {calc.fedTaxYear} ({calc.fedTaxSource}), the year of the first payment{calc.stateTaxYear ? `; ${taxState} figures are ${calc.stateTaxYear}, the latest published` : ""}.</Note>

  {/* 2. Educational example: how write-offs work (hardcoded teaching numbers) */}
  {!refi && <Rise><TabCard T={T} title="Example: How Tax Write-offs Work" style={tabStyle}>
    <WriteOffExample T={T} wide={wide} />
  </TabCard></Rise>}

  {/* 3. Write-Offs Due to Home Ownership */}
  <Rise><TabCard T={T} title={refi ? "Write-Offs: Current Loan vs New Loan" : "Write-Offs Due to Home Ownership"} style={tabStyle}>
    <div style={{ display: "grid", gridTemplateColumns: COLS, columnGap: tight ? 6 : 8, fontSize: tight ? 9 : 10, color: T.textTertiary, fontWeight: 700, paddingBottom: 4, fontFamily: FONT, letterSpacing: tight ? 0.4 : 1, textTransform: "uppercase" }}>
     <span></span>
     {showCurrent && <span></span>}
     <span style={{ textAlign: "right" }}></span>
     <span style={{ gridColumn: showCurrent ? "4 / 6" : "3 / 5", textAlign: "center", fontStyle: "italic", color: T.blue }}>SALT / Interest Caps applied →</span>
    </div>
    <div style={{ display: "grid", gridTemplateColumns: COLS, columnGap: tight ? 6 : 8, fontSize: tight ? 8.5 : isDesktop ? 11 : 9.5, color: T.textTertiary, fontWeight: 700, paddingBottom: 8, borderBottom: `1px solid ${T.separator}`, fontFamily: FONT, letterSpacing: tight ? 0.3 : isDesktop ? 1 : 0.5, textTransform: "uppercase", alignItems: "end" }}>
     {/* Narrow screens: smaller tracking plus column gap so AMOUNT / FEDERAL /
         CALIFORNIA stop running together; long state names may wrap. */}
     <span>Item</span>
     {/* What they write off today, before this purchase: all $0 on the home
         lines for a renter, the current home's figures for an owner. */}
     {showCurrent && <span style={{ textAlign: "right", minWidth: 0, overflowWrap: "anywhere" }}>Current<span style={{ display: "block", fontWeight: 600, letterSpacing: 0, textTransform: "none", fontSize: tight ? 8.5 : 10 }}>{refi ? (tight ? "loan" : "loan today") : owns ? (tight ? "owned" : "home you own") : "renting"}</span></span>}
     <span style={{ textAlign: "right", minWidth: 0, overflowWrap: "anywhere" }}>{refi ? "New loan" : showCurrent ? "New home" : "Amount"}</span>
     <span style={{ textAlign: "right", minWidth: 0, overflowWrap: "anywhere" }}>Federal</span>
     <span style={{ textAlign: "right", minWidth: 0, overflowWrap: "anywhere" }}>{tight ? "State" : taxState}</span>
    </div>
    {/* SALT breakout (sheet parity, 2026-08-13): property tax and state income
        tax are separate lines, then ONE capped SALT subtotal. The state column
        never deducts the state's own income tax, hence "n/a". */}
    {[
     { label: "Property Taxes Paid (1 year)", cur: owns && !cur.taxKnown ? null : (calc.curYearlyTax || 0), amount: calc.yearlyTax, fed: calc.fedPropTax, state: calc.statePropTax ?? calc.schedATax ?? calc.yearlyTax, indent: hasStateIncomeTax },
     hasStateIncomeTax && { label: `${taxState} Income Tax${owns ? "" : " (renting)"}`, cur: calc.stateIncomeTax || 0, amount: calc.stateIncomeTax || 0, fed: calc.fedStateIncomeTax || 0, state: calc.stateSide?.ownTax > 0 ? calc.stateSide.ownTax : "n/a", indent: true },
     hasStateIncomeTax && { label: "Total State & Local Tax (SALT)", tip: TIPS.saltBucket, cur: calc.curSaltUncapped ?? calc.stateIncomeTax ?? 0, amount: calc.saltUncapped || 0, fed: calc.fedSalt ?? calc.fedPropTax, fedCapped: saltIsCapped, state: (calc.statePropTax || 0) + (calc.stateSide?.ownTax || 0), subtotal: true },
     { label: "Mortgage Interest Paid (1 year)", tip: TIPS.mortInt, cur: owns && !cur.rateKnown ? null : (calc.curMortInt || 0), amount: calc.yearlyMortInt || 0, fed: calc.fedMortInt, state: calc.stateMortInt },
    ].filter(Boolean).map((row, i) => (
     <div key={i} style={{ display: "grid", gridTemplateColumns: COLS, columnGap: tight ? 6 : 8, alignItems: "center", padding: row.indent ? "7px 0" : "10px 0", borderBottom: `1px solid ${T.separator}`, fontSize: tight ? 11 : row.indent ? 12 : 13, background: row.subtotal ? `${T.blue}08` : "transparent" }}>
      <span style={{ color: row.subtotal ? T.text : T.textSecondary, fontWeight: row.subtotal ? 600 : 400, paddingLeft: row.indent ? (tight ? 6 : 12) : 0, display: "flex", alignItems: "center", minWidth: 0 }}>{row.label}{row.tip && InfoTip && <InfoTip text={row.tip} />}</span>
      {showCurrent && <span style={{ textAlign: "right", fontFamily: FONT, fontWeight: 600, color: T.textSecondary }}>{row.cur == null ? unknown : fmt(row.cur)}</span>}
      <span style={{ textAlign: "right", fontFamily: FONT, fontWeight: 600 }}>{fmt(row.amount)}</span>
      <span style={{ textAlign: "right", fontFamily: FONT, fontWeight: 600, color: row.fedCapped ? T.orange : "inherit" }}>{fmt(row.fed)}{row.fedCapped ? " ↓" : ""}</span>
      <span style={{ textAlign: "right", fontFamily: FONT, fontWeight: 600, color: row.state === "n/a" ? T.textTertiary : "inherit" }}>{row.state === "n/a" ? "n/a" : fmt(row.state)}</span>
     </div>
    ))}
    <div style={{ display: "grid", gridTemplateColumns: COLS, columnGap: tight ? 6 : 8, padding: "12px 0 4px", fontSize: tight ? 12 : 14 }}>
     <span style={{ color: T.text, fontWeight: 700 }}>Total</span>
     {showCurrent && <span style={{ textAlign: "right", fontFamily: FONT, fontWeight: 700, color: T.textSecondary }}>{fmt(curTotal)}</span>}
     <span style={{ textAlign: "right", fontFamily: FONT, fontWeight: 700 }}>{fmt(newTotal)}</span>
     <span style={{ textAlign: "right", fontFamily: FONT, fontWeight: 700, color: T.green }}>{fmt(calc.fedItemized)}</span>
     <span style={{ textAlign: "right", fontFamily: FONT, fontWeight: 700, color: T.green }}>{fmt(calc.stateItemized)}</span>
    </div>
    {/* What the move does to the write-offs, in one line under the table. */}
    {showCurrent && newTotal !== curTotal && (
     <div style={{ fontSize: 12, color: T.textSecondary, lineHeight: 1.6, padding: "6px 0 2px" }}>
      {refi ? "Against the loan you have now" : owns ? "Against the home you own now" : "Against renting"}, your write-offs go {newTotal > curTotal ? "up" : "down"} by <strong style={{ color: newTotal > curTotal ? T.green : T.orange }}>{fmt(Math.abs(newTotal - curTotal))}</strong> a year, before the federal caps.{owns && cur.rate != null && calc.yearlyMortInt > 0 ? ` ${refi ? "The debt on the home today averages" : "The current mortgage is at"} ${+cur.rate.toFixed(3)}%.` : ""}
     </div>
    )}
    {owns && curMissing.length > 0 && <Note label={refi ? "Current loan · needs figures" : "Current home · needs figures"} color={T.orange}>To count what you already write off {refi ? "on the loan you have" : "on the home you own"}, add {curMissing.join(" and ")}. Until then that line is left out, so the {refi ? "comparison is off" : "savings read higher than they are"}.</Note>}
    {refi && calc.refiNonHome > 0 && <Note label="Cash out · not counted" color={T.orange}>Interest on the {fmt(calc.refiNonHome)} of cash out and debts paid off is deductible only when that money goes into buying, building or improving the home. None of it is counted here, so the new loan's interest is shown on {fmt(calc.loan)}.</Note>}
    {calc.deductibleLoanPct < 1 && <Note label="Mortgage interest · capped" color={T.orange}>Federal mortgage interest limited to first {married === "MFS" ? "$375K" : "$750K"} of loan balance. Your loan ({fmt(calc.loan)}) exceeds this: only {(calc.deductibleLoanPct * 100).toFixed(1)}% of interest is federally deductible.</Note>}
    {saltIsCapped && <Note label="SALT · capped" color={T.orange}>Your SALT bucket ({fmt(calc.saltUncapped)}) exceeds the federal cap. Only {fmt(calc.fedSalt)} counts federally{calc.fedPropTax <= 0 ? ", and state income tax alone fills it, so your property tax adds no federal deduction" : ""}.{calc.statePropFull && calc.schedATax > 0 && !calc.stateAddbackOver ? ` ${taxState} still allows the full property tax.` : ""}</Note>}
    {stateNote && calc.yearlyInc > 0 && <Note label={stateNote.label} color={stateNote.warn ? T.orange : undefined}>{stateNote.text}</Note>}
    {calc.stateAddbackOver && <Note label={`${taxState} · limited`} color={T.orange}>Over {fmt(calc.stateAddbackOver)} of income, {taxState} counts only {fmt(married === "MFJ" ? 2000 : 1000)} of deductions, so the home saves little or no state tax.</Note>}
    {/* The two federal caps as meters: how much of each is used, and what
        spills past it. */}
    <div style={{ display: "grid", gridTemplateColumns: wide ? "1fr 1fr" : "1fr", gap: wide ? 28 : 18, marginTop: 16, paddingTop: 16, borderTop: `1px solid ${T.separator}` }}>
     <CapMeter T={T} InfoTip={InfoTip} label="SALT against the federal cap" tip={TIPS.saltCap}
      value={saltBucket} cap={calc.saltCap || 0} capText={`cap ${fmt(calc.saltCap || 0)}`}
      valueText={saltIsCapped ? `${fmt(saltBucket - (calc.saltCap || 0))} over the cap` : `${fmt(saltBucket)} of ${fmt(calc.saltCap || 0)}`}
      note={!saltStart ? `The cap is ${fmt(saltFloor)} at every income.` : saltPhasing ? `Phasing out: income is above ${fmt(saltStart)}, floor ${fmt(saltFloor)}.${saltSunset}` : `The ${calc.saltTaxYear} cap phases down above ${fmt(saltStart)} of income, floor ${fmt(saltFloor)}.${saltSunset}`} />
     <CapMeter T={T} InfoTip={InfoTip} label="Loan against the interest cap" tip={TIPS.mortInt}
      value={calc.loan || 0} cap={fedLoanCap} capText={`cap ${fmtCap(fedLoanCap)}`}
      valueText={calc.deductibleLoanPct < 1 ? `${(calc.deductibleLoanPct * 100).toFixed(1)}% of interest deductible` : `${fmt(calc.loan || 0)} loan, all of it deductible`}
      note={`Federal interest cap: ${fmtCap(fedLoanCap)} of loan${stateCapLabel}.`} />
    </div>
    {calc.yearlyInc > 0 && hasStateIncomeTax && (
     <div style={{ marginTop: 10, padding: "10px 12px", background: `${calc.propTaxFedValue > 0 ? T.green : T.orange}10`, borderRadius: 10, border: `1px solid ${calc.propTaxFedValue > 0 ? T.green : T.orange}22`, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
      <div style={{ minWidth: 0 }}>
       <div style={{ fontSize: 11, color: T.textSecondary, display: "flex", alignItems: "center" }}>Federal value of your property tax{InfoTip && <InfoTip text={TIPS.propTaxValue} />}</div>
       <div style={{ fontSize: 18, fontWeight: 800, color: calc.propTaxFedValue > 0 ? T.green : T.orange, fontFamily: FONT, letterSpacing: "-0.02em" }}>{fmt(calc.propTaxFedValue || 0)}</div>
      </div>
      <div style={{ textAlign: "right" }}>
       <div style={{ fontSize: 11, color: T.textSecondary }}>Monthly</div>
       <div style={{ fontSize: 16, fontWeight: 700, color: calc.propTaxFedValue > 0 ? T.green : T.orange, fontFamily: FONT }}>{fmt(calc.propTaxFedValueMonthly || 0)}/mo</div>
      </div>
     </div>
    )}
  </TabCard></Rise>

  {/* 4. Filing Status pill */}
  <Rise><TabCard T={T} title="Filing Status" style={tabStyle}>
    <div data-field="tax-filing" className={isPulse("tax-filing")} onClick={() => markTouched("tax-filing")} style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
     {["Single", "MFJ", "MFS", "HOH"].map(opt => (
      <button key={opt} onClick={() => setMarried(opt)}
       style={{ padding: "10px 18px", borderRadius: 9999, border: married === opt ? `2px solid ${T.blue}` : `1px solid ${T.separator}`, background: married === opt ? `${T.blue}15` : T.inputBg, color: married === opt ? T.blue : T.textSecondary, fontWeight: 600, fontSize: 13, fontFamily: FONT, cursor: "pointer", transition: "all 0.15s" }}>
       {FILING_LABELS[opt] || opt}
      </button>
     ))}
    </div>
    <div style={{ fontSize: 11, color: T.textTertiary, marginTop: 10 }}>
     Affects the standard deductions (federal and {taxState}), both bracket tables, and the SALT and mortgage-interest caps. Married Filing Jointly typically gets the largest deductions; Married, Separate uses half caps.
    </div>
    {setTaxIncomeOverride && (
     <div data-field="tax-income-override" style={{ marginTop: 16, paddingTop: 14, borderTop: `1px solid ${T.separator}` }}>
      <div style={{ fontSize: 10, fontFamily: MONO, fontWeight: 600, letterSpacing: "0.15em", textTransform: "uppercase", color: T.textTertiary, marginBottom: 8 }}>Income for the tax estimate</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
       {[
        { key: "qual", label: `Qualifying income${calc.qualYearlyInc > 0 ? ` · ${fmt(calc.qualYearlyInc)}` : ""}`, on: !overridden, pick: () => setTaxIncomeOverride(null) },
        { key: "actual", label: "Actual income (different)", on: overridden, pick: () => { if (!overridden) setTaxIncomeOverride(Math.max(1, Math.round(calc.qualYearlyInc || 0)) || 1); } },
       ].map(o => (
        <button key={o.key} onClick={o.pick} aria-pressed={o.on}
         style={{ padding: "10px 18px", borderRadius: 9999, border: o.on ? `2px solid ${T.blue}` : `1px solid ${T.separator}`, background: o.on ? `${T.blue}15` : T.inputBg, color: o.on ? T.blue : T.textSecondary, fontWeight: 600, fontSize: 13, fontFamily: FONT, cursor: "pointer", transition: "all 0.15s" }}>
         {o.label}
        </button>
       ))}
       {/* Inline beside the Actual pill: no label row, no extra height
           (Christo 2026-11-29). Negative margin cancels Inp's sm bottom gap. */}
       {overridden && (
        <div style={{ width: 170, marginBottom: -6 }}>
         <Inp sm ariaLabel="Actual gross income (annual)" value={Number(taxIncomeOverride) || 0} onChange={v => setTaxIncomeOverride(Number(v) > 0 ? Number(v) : 1)} suffix="/yr" />
        </div>
       )}
      </div>
      <div style={{ fontSize: 11, color: T.textTertiary, marginTop: 10, lineHeight: 1.6 }}>
       {overridden
        ? `The tax savings below use this figure. Qualifying income${calc.qualYearlyInc > 0 ? ` (${fmt(calc.qualYearlyInc)})` : ""} still drives DTI and approval.`
        : "Use this when their real income differs from what they qualify on, such as bonus, RSUs or side income the lender doesn't count. It changes the tax estimate only, never DTI."}
      </div>
     </div>
    )}
  </TabCard></Rise>

  {/* 5. Tax Savings: renting (or the home owned today) vs the new home, one card per tax return. The cards
      share a grid row, so both stretch to one height and their Total rows
      line up at the foot (Christo 2026-09-24). */}
  {calc.yearlyInc > 0 ? (
   <Rise>
    <div style={wide ? { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginTop: 22, marginBottom: 12 } : { display: "flex", flexDirection: "column", gap: 18, marginTop: 22, marginBottom: 12 }}>
     <ReturnCard T={T} fmt={fmt} InfoTip={InfoTip} wide={wide} names={SIDES}
      title={`Federal taxes · ${calc.fedTaxYear}`} incomeLabel={incomeLabel()} income={calc.yearlyInc}
      before={{ taxable: fedTaxableBefore, deduction: fedDeductionBefore, label: fedRenterItemizes ? (owns ? ownedLabel : `itemized (${taxState} income tax)`) : "standard deduction", tip: owns ? undefined : TIPS.bestDeduction }}
      after={{ taxable: fedTaxableAfter, deduction: fedDeductionAfter, label: calc.fedItemizes ? "itemized deduction" : "standard deduction" }}
      rows={fedBefore.rows.map((r, k) => ({ from: r.from, to: r.to, rate: r.rate, before: r.tax, after: (fedAfter.rows[k] || r).tax }))}
      total={{ before: fedBefore.total, after: fedAfter.total }} savings={fedSav} rateDigits={0} openEnded="–∞" />
     <ReturnCard T={T} fmt={fmt} InfoTip={InfoTip} wide={wide} names={SIDES}
      title={`${taxState} taxes${calc.stateTaxYear ? ` · ${calc.stateTaxYear}` : ""}`} incomeLabel={incomeLabel()} income={calc.yearlyInc}
      none={stateInfo.type === "none" ? `${taxState} has no state income tax` : null}
      before={{ taxable: stateTaxableBefore, deduction: stateDeductionBefore, label: stateDeductionBefore > calc.stStdDeduction ? (owns ? ownedLabel : `itemized (${taxState} income tax)`) : "standard deduction" }}
      after={{ taxable: stateTaxableAfter, deduction: stateDeductionAfter, label: calc.stateItemizes ? "itemized deduction" : calc.stateSide?.extra > 0 ? "property tax deduction" : "standard deduction" }}
      rows={stateBefore.rows.map((r, k) => ({ from: r.from, to: r.to, rate: r.rate, before: r.tax, after: (stateAfter.rows[k] || r).tax }))}
      total={{ before: stateBefore.total, after: stateAfter.total }} credit={stateCredit} savings={stateSav} rateDigits={2} openEnded="+" />
    </div>
   </Rise>
  ) : (
   <div data-field="tax-needs-income" className={isPulse("tax-needs-income")} onClick={() => setTab("income")} style={{ borderRadius: 14, transition: "all 0.3s", cursor: "pointer", marginTop: 16 }}>
    <Note label="Tax savings · needs income" color={T.orange} title="Add income to see tax savings" style={{ marginTop: 0 }}>{isDesktop ? "Click" : "Tap"} to go to the Income tab</Note>
   </div>
  )}

  {/* 6. Effective Tax Rates */}
  {calc.yearlyInc > 0 && (
   <Rise><TabCard T={T} title="Effective Tax Rates" style={tabStyle}>
     <RateTiles T={T} wide={wide} names={SIDES} items={[
      { label: "Federal", before: fedEffBefore, after: fedEffAfter, digits: 1 },
      hasStateIncomeTax && { label: taxState, before: stEffBefore, after: stEffAfter, digits: 2 },
      hasStateIncomeTax && { label: "Combined", before: combBefore, after: combAfter, digits: 1, strong: true },
     ].filter(Boolean)} />
     <div style={{ fontSize: 11.5, color: T.textTertiary, lineHeight: 1.6, marginTop: 14, paddingTop: 12, borderTop: `1px solid ${T.separator}`, display: "flex", alignItems: "center", flexWrap: "wrap" }}>
      Total tax divided by total income: the average across every bracket, not your top one.{InfoTip && <InfoTip text={TIPS.effective} />}
     </div>
   </TabCard></Rise>
  )}

  {/* 7. Adjusted Housing Expense walkdown — same component, same numbers as
      the Advanced disclosure under Payment Breakdown at the top of the app. */}
  {/* Purchase only: its payment, principal and appreciation are the
      purchase's figures, which a refinance does not fill. */}
  {!refi && <Rise><TabCard T={T} title="Adjusted Housing Expense" style={tabStyle}>
    <NetPaymentLadder
     T={T}
     fmt={fmt}
     calc={calc}
     appreciationRate={appreciationRate}
     setAppreciationRate={setAppreciationRate}
     subjectRentalIncome={subjectRentalIncome}
     variant="full"
    />
  </TabCard></Rise>}

  {/* 7b. Schedule E — owner-occupied rental (ADU or 2–4 unit primary).
      The borrower lives in part of the building and rents the rest, so the
      property straddles both schedules: the occupied share is itemized on
      Schedule A above, the rented share runs through Schedule E here. Nothing
      is deducted twice — one apportionment drives both (Christo 2026-07-21). */}
  {!refi && calc.rentalSharePct > 0 && subjectRentalIncome > 0 && (
   <TabCard T={T} title="Schedule E: Rented Portion" style={tabStyle}>
     <div style={{ fontSize: 13, color: T.textSecondary, lineHeight: 1.7, marginBottom: 6 }}>
      You occupy part of this {propType === "Single Family with ADU" ? "property" : propType.toLowerCase()} and rent the rest, so it files on both schedules.
      <strong style={{ color: T.text }}> {calc.rentalSharePct}%</strong> of the property tax, insurance and mortgage interest is a rental expense below;
      the other <strong style={{ color: T.text }}>{100 - calc.rentalSharePct}%</strong> is itemized on Schedule A in the sections above.
     </div>
     <div style={{ padding: "12px 0", borderTop: `1px solid ${T.separator}`, borderBottom: `1px solid ${T.separator}`, marginBottom: 14 }}>
      <SchedEInputs
       T={T} fmt={fmt} calc={calc}
       assessedLand={assessedLand} setAssessedLand={setAssessedLand}
       assessedImprovements={assessedImprovements} setAssessedImprovements={setAssessedImprovements}
       rentalSharePctOverride={rentalSharePctOverride} setRentalSharePctOverride={setRentalSharePctOverride}
       schedEVacancyPct={schedEVacancyPct} setSchedEVacancyPct={setSchedEVacancyPct}
       schedEMgmtPct={schedEMgmtPct} setSchedEMgmtPct={setSchedEMgmtPct}
       isOwnerOccupied={true}
       occupiedUnits={occupiedUnits} setOccupiedUnits={setOccupiedUnits}
      />
     </div>
     <div style={{ fontSize: 12, fontWeight: 700, color: T.text, marginBottom: 6, textTransform: "uppercase", letterSpacing: 1 }}>Rental Income</div>
     <MRow label="Annual Gross Rent" value={fmt(calc.schedEGrossRent)} />
     <MRow label={`Vacancy (${schedEVacancyPct}%)`} value={`-${fmt(calc.schedEVacancy)}`} color={T.red} />
     <div style={{ borderTop: `2px solid ${T.separator}`, marginTop: 8, paddingTop: 8, marginBottom: 14 }}>
      <MRow label="Effective Gross Income" value={fmt(calc.schedEGrossIncome)} bold />
     </div>
     <div style={{ fontSize: 12, fontWeight: 700, color: T.text, marginBottom: 6, textTransform: "uppercase", letterSpacing: 1 }}>
      Deductible Expenses <span style={{ fontWeight: 500, letterSpacing: 0, textTransform: "none", color: T.textTertiary }}>· rented {calc.rentalSharePct}% only</span>
     </div>
     <MRow label="Mortgage Interest (Yr 1)" value={fmt(calc.schedEInterest)} tip={`${calc.rentalSharePct}% of ${fmt(calc.yearlyMortInt)}.`} />
     <MRow label="Property Tax" value={fmt(calc.schedETax)} tip={`${calc.rentalSharePct}% of ${fmt(calc.yearlyTax)}. The Schedule A share above is what the SALT cap applies to.`} />
     <MRow label="Insurance" value={fmt(calc.schedEIns)} />
     {calc.schedEHoa > 0 && <MRow label="HOA" value={fmt(calc.schedEHoa)} />}
     {calc.schedEMI > 0 && <MRow label="Mortgage Insurance" value={fmt(calc.schedEMI)} />}
     <MRow label="Depreciation (27.5 yr)" value={fmt(calc.schedEDepreciation)} />
     <MRow label={`Mgmt & Maintenance (${schedEMgmtPct}%)`} value={fmt(calc.schedEMgmt)} />
     <div style={{ borderTop: `2px solid ${T.separator}`, marginTop: 8, paddingTop: 8, marginBottom: 14 }}>
      <MRow label="Total Expenses" value={fmt(calc.schedETotalExpenses)} bold />
     </div>
     <div style={{ background: calc.schedENetIncome < 0 ? `${T.green}08` : `${T.orange}08`, borderRadius: 12, padding: 14 }}>
      <MRow label="Net Rental Income (Loss)" value={fmt(calc.schedENetIncome)} color={calc.schedENetIncome < 0 ? T.green : T.text} bold />
      {calc.schedENetIncome < 0 && (
       <div style={{ fontSize: 11, color: T.textSecondary, lineHeight: 1.6, marginTop: 8 }}>
        Depreciation is a non-cash deduction, so a paper loss can sit alongside positive cash flow. Whether it&rsquo;s usable <em>this year</em> is a separate question. §469 below.
       </div>
      )}
      <PassiveLossNote T={T} fmt={fmt} calc={calc} />
      {(calc.schedETaxableNow || 0) !== 0 && (
       <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px solid ${T.separator}` }}>
        <MRow
         label={(calc.rentalTaxEffect || 0) >= 0 ? "Tax this saves you (Yr 1)" : "Tax on the rental profit (Yr 1)"}
         value={fmt(Math.abs(calc.rentalTaxEffect || 0))}
         color={(calc.rentalTaxEffect || 0) >= 0 ? T.green : T.orange}
         bold
         tip={`${calc.schedETaxableNow >= 0 ? `The ${fmt(calc.schedETaxableNow)} net profit is added` : `The ${fmt(-calc.schedETaxableNow)} loss deductible this year is subtracted`} on top of your other income and run through the same brackets: federal ${fmt(Math.abs(calc.rentalFedEffect || 0))}, ${taxState} ${fmt(Math.abs(calc.rentalStateEffect || 0))}. It's already in the Year-1 total above and the Adjusted Housing Expense.`}
        />
       </div>
      )}
     </div>
     {/* The old note here claimed the personal-use portion of a loss isn't
         deductible. That's the §280A vacation-home rule, and it generally does
         NOT apply when you occupy one unit and rent a separate one — your unit
         isn't personal use of the rental unit. §469 is what actually limits the
         loss, and it's covered above. (Corrected 2026-07-21.) */}
     <Note label="Units · confirm with your CPA" color={T.orange}>
      Each unit is normally its own dwelling unit, so occupying one doesn&rsquo;t trigger the §280A vacation-home limits, but that turns on the units being genuinely separate, and depreciation is recaptured on sale. Have your CPA confirm the allocation method and the unit treatment before filing.
     </Note>
   </TabCard>
  )}

  {/* 8. Disclaimer */}
  {estimateNotice({ marginTop: 16 })}

 </div>);
})()}
 <GuidedNextButton />
</>);
}
