import { FONT, MONO } from "../lib/fonts.js";
import ArmViewToggle from "../components/ArmViewToggle.jsx";
import React, { useState } from "react";
import { TabBand } from "../components/TabCard.jsx";
import { useSharedOpen } from "../lib/sharedOpen.js";
import { devCheckProps } from "../lib/devPropCheck.js";
import { looksLikeEmail } from "../lib/cityRequest.js";
import { knownOr } from "../lib/refiGap.js";


/**
 * YesNoSeg — light-blue segmented Yes/No selector matching the
 * Quick Start "Experience Level" / "Transaction Type" pills.
 * value = true | false | null. Both sides use the indigo tint when
 * selected (NOT green / NOT a toggle slider).
 */
function YesNoSeg({ T, value, onYes, onNo }) {
  const baseBtn = (active) => ({
    padding: "5px 18px",
    background: active ? `${T.blue}22` : T.card,
    border: active ? `2px solid ${T.blue}` : `1px solid ${T.separator}`,
    borderRadius: 8,
    color: active ? T.blue : T.textSecondary,
    fontWeight: 600,
    fontSize: 11,
    cursor: "pointer",
    fontFamily: FONT,
    minWidth: 48,
    transition: "all 0.2s",
  });
  return (
    <div
      style={{ display: "flex", gap: 4, flexShrink: 0 }}
      onClick={(e) => e.stopPropagation()}
    >
      <button type="button" onClick={onYes} style={baseBtn(value === true)}>Yes</button>
      <button type="button" onClick={onNo} style={baseBtn(value === false)}>No</button>
    </div>
  );
}

/**
 * PillSeg — the Quick Start strip's two-way segmented control: one pill
 * track, the selected side lifts out as a white pill ringed in blue.
 * options = [{ key, label, icon? }]; Icon is the shared icon component.
 */
// Month + year dropdowns under one label, sized like the full Sel/Inp boxes
// (minHeight 50, 12px 14px padding, 15px type) so a row of them lines up with
// the balance and rate boxes (Christo 2026-11-24: some pills were smaller).
// value is "YYYY-MM-01" or "". short → "Oct" month names for a narrow cell.
const MONTHS_LONG = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const MONTHS_SHORT = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
function MonthYear({ T, label, FieldLabel, tip, value, onChange, years, defaultYear, short = false }) {
  const box = { width: "100%", boxSizing: "border-box", minHeight: 50, background: T.inputBg, borderRadius: 12, border: `1px solid ${T.inputBorder}`, padding: "12px 14px", color: value ? T.text : T.textTertiary, fontSize: 15, fontWeight: 500, outline: "none", fontFamily: FONT, cursor: "pointer" };
  const months = short ? MONTHS_SHORT : MONTHS_LONG;
  return (
    <div style={{ marginBottom: 14, minWidth: 0 }}>
      {FieldLabel ? <FieldLabel label={label} tip={tip} filled={!!value} />
        : <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: T.textSecondary, marginBottom: 6, fontFamily: FONT }}>{label}</label>}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 8 }}>
        <select aria-label={`${label} month`} value={value ? value.slice(5, 7) : ""} style={box}
          onChange={e => { const m = e.target.value; if (!m) { onChange(""); return; } const y = value ? value.slice(0, 4) : String(defaultYear); onChange(`${y}-${m}-01`); }}>
          <option value="">Month</option>
          {months.map((mo, i) => <option key={i} value={String(i + 1).padStart(2, "0")}>{mo}</option>)}
        </select>
        <select aria-label={`${label} year`} value={value ? value.slice(0, 4) : ""} style={box}
          onChange={e => { const y = e.target.value; const m = value ? value.slice(5, 7) : "01"; if (y) onChange(`${y}-${m}-01`); }}>
          <option value="">Year</option>
          {years.map(y => <option key={y} value={y}>{y}</option>)}
        </select>
      </div>
    </div>
  );
}

function PillSeg({ T, Icon, options, value, onPick, ariaLabel, className, sm = false }) {
  return (
    <div role="group" aria-label={ariaLabel} className={className} style={{ display: "grid", gridTemplateColumns: `repeat(${options.length}, 1fr)`, gap: 4, padding: 3, background: T.inputBg, border: `1px solid ${T.separator}`, borderRadius: 9999 }}>
      {options.map(({ key, label, icon }) => {
        const on = value === key;
        return (
          <button key={key} type="button" aria-pressed={on} onClick={() => onPick(key)}
            style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, height: sm ? 26 : 30, padding: sm ? "0 9px" : "0 10px", border: "none", borderRadius: 9999, cursor: "pointer", whiteSpace: "nowrap", fontFamily: FONT, fontSize: sm ? 12 : 13, fontWeight: 600, transition: "all 0.2s",
              background: on ? T.card : "transparent", color: on ? T.blue : T.textSecondary,
              boxShadow: on ? `0 0 0 1.5px ${T.blue}, 0 1px 3px rgba(16,27,46,0.12)` : "none" }}>
            {icon && <Icon name={icon} size={14} />}
            {label}
          </button>
        );
      })}
    </div>
  );
}

const STATE_ABBR_LOCAL = { Alabama: "AL", Alaska: "AK", Arizona: "AZ", Arkansas: "AR", California: "CA", Colorado: "CO", Connecticut: "CT", Delaware: "DE", "District of Columbia": "DC", Florida: "FL", Georgia: "GA", Hawaii: "HI", Idaho: "ID", Illinois: "IL", Indiana: "IN", Iowa: "IA", Kansas: "KS", Kentucky: "KY", Louisiana: "LA", Maine: "ME", Maryland: "MD", Massachusetts: "MA", Michigan: "MI", Minnesota: "MN", Mississippi: "MS", Missouri: "MO", Montana: "MT", Nebraska: "NE", Nevada: "NV", "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM", "New York": "NY", "North Carolina": "NC", "North Dakota": "ND", Ohio: "OH", Oklahoma: "OK", Oregon: "OR", Pennsylvania: "PA", "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD", Tennessee: "TN", Texas: "TX", Utah: "UT", Vermont: "VT", Virginia: "VA", Washington: "WA", "West Virginia": "WV", Wisconsin: "WI", Wyoming: "WY" };

export default function SetupContent(props) {
  // Dev-only guard for curated-props drift (see src/lib/devPropCheck.js).
  if (import.meta.env.DEV) devCheckProps("SetupContent", props, ["T", "isRefi", "setIsRefi", "salesPrice", "setSalesPrice", "downPct", "setDownPct", "downMode", "setDownMode", "loanType", "setLoanType", "propertyState", "setPropertyState", "propertyCounty", "setPropertyCounty", "city", "setCity", "propertyZip", "setPropertyZip", "propertyAddress", "setPropertyAddress", "propertyTBD", "setPropertyTBD", "addressInput", "setAddressInput", "AddressAutocomplete", "annualIns", "setAnnualIns", "hoa", "setHoa", "rate", "setRate", "term", "setTerm", "creditScore", "setCreditScore", "married", "setMarried", "firstTimeBuyer", "setFirstTimeBuyer", "refiPurpose", "setRefiPurpose", "taxState", "scenarioName", "ownsProperties", "setOwnsProperties", "hasSellProperty", "setHasSellProperty", "showInvestor", "setShowInvestor", "showRentVsBuy", "setShowRentVsBuy", "showProp19", "setShowProp19", "showRateLadder", "setShowRateLadder", "showVaResidual", "setShowVaResidual", "skillLevel", "onToggleSkillLevel", "Inp", "Sel", "SearchSelect", "Note", "Hero", "Card", "InfoTip", "gameMode", "TAB_PROGRESSION", "completedTabs", "isTabFieldsComplete", "markTouched", "isPulse", "calc", "fmt", "CITY_NAMES", "STATE_NAMES_PROP", "STATE_CITIES", "SKILL_PRESETS", "FILING_STATUSES", "showCompareHint", "setShowCompareHint", "setTab", "scenarioList", "isDesktop", "darkMode", "propTaxMode", "getTTCitiesForState", "getTTForCity", "lookupZip", "Icon", "TextInp", "FieldLabel", "Sec", "GuidedNextButton", "ClusterContinue", "refiCurrentLoanType", "setRefiCurrentLoanType", "refiCurrentRateType", "setRefiCurrentRateType", "refiArmStartRate", "setRefiArmStartRate", "refiArmAdjustedDate", "setRefiArmAdjustedDate", "refiLastPaymentDate", "setRefiLastPaymentDate", "refiClosingPmtOverride", "setRefiClosingPmtOverride", "closingMonth", "setClosingMonth", "closingDay", "setClosingDay", "closingYear", "setClosingYear", "refiOriginalAmount", "setRefiOriginalAmount", "refiOriginalTerm", "setRefiOriginalTerm", "refiCurrentRate", "setRefiCurrentRate", "refiClosedDate", "setRefiClosedDate", "refiCurrentBalance", "setRefiCurrentBalance", "refiRemainingMonths", "setRefiRemainingMonths", "refiCurrentPayment", "setRefiCurrentPayment", "refiCurPrinOverride", "setRefiCurPrinOverride", "refiCurIntOverride", "setRefiCurIntOverride", "refiHasStatement", "setRefiHasStatement", "refiEscrowMode", "setRefiEscrowMode", "refiEscrowCombined", "setRefiEscrowCombined", "refiEscrowCombinedPeriod", "setRefiEscrowCombinedPeriod", "refiSecondLien", "setRefiSecondLien", "refiSecondKind", "setRefiSecondKind", "refiSecondBalance", "setRefiSecondBalance", "refiSecondRate", "setRefiSecondRate", "refiSecondPlan", "setRefiSecondPlan", "refiSecondPmtOverride", "setRefiSecondPmtOverride", "refiThirdLien", "setRefiThirdLien", "refiThirdKind", "setRefiThirdKind", "refiThirdBalance", "setRefiThirdBalance", "refiThirdRate", "setRefiThirdRate", "refiThirdPlan", "setRefiThirdPlan", "refiThirdPmtOverride", "setRefiThirdPmtOverride", "refiModified", "setRefiModified", "refiPrepayPenalty", "setRefiPrepayPenalty", "refiExtraCadence", "setRefiExtraCadence", "refiExtraOnceDate", "setRefiExtraOnceDate", "refiEscrowUnsure", "setRefiEscrowUnsure", "refiHasMaturity", "setRefiHasMaturity", "refiMaturityDate", "setRefiMaturityDate", "refiAnnualTax", "setRefiAnnualTax", "refiAnnualIns", "setRefiAnnualIns", "insEffectiveDate", "setInsEffectiveDate", "refiCurrentEscrow", "setRefiCurrentEscrow", "refiCurEscrowTax", "setRefiCurEscrowTax", "refiCurEscrowIns", "setRefiCurEscrowIns", "refiEscrowBalance", "setRefiEscrowBalance", "refiSkipMonths", "setRefiSkipMonths", "refiCurrentMI", "setRefiCurrentMI", "refiCurrentMIEstimated", "setRefiCurrentMIEstimated", "refiCashOut", "setRefiCashOut", "refiExtraPaid", "setRefiExtraPaid", "refiHomeValue", "setRefiHomeValue", "refiPayoffFees", "setRefiPayoffFees", "showRefi3", "setShowRefi3", "refiPreviewOpen", "setRefiPreviewOpen", "refiStatementNode", "refiPayoffDebts", "setRefiPayoffDebts", "debts", "debtFree", "refiFromArive"]);
  const {
    T, isRefi, setIsRefi, salesPrice, setSalesPrice, downPct, setDownPct, downMode, setDownMode,
    loanType, setLoanType, propertyState, setPropertyState, propertyCounty, setPropertyCounty, city, setCity,
    propertyZip, setPropertyZip, propertyAddress, setPropertyAddress, propertyTBD, setPropertyTBD,
    addressInput, setAddressInput, AddressAutocomplete,
    annualIns, setAnnualIns, hoa, setHoa, rate, setRate, term, setTerm,
    creditScore, setCreditScore, married, setMarried, firstTimeBuyer, setFirstTimeBuyer,
    refiPurpose, setRefiPurpose, taxState, scenarioName,
    ownsProperties, setOwnsProperties, hasSellProperty, setHasSellProperty, showInvestor, setShowInvestor,
    showRentVsBuy, setShowRentVsBuy, showProp19, setShowProp19, showRateLadder, setShowRateLadder, showVaResidual, setShowVaResidual, skillLevel, onToggleSkillLevel, Inp, Sel, SearchSelect, Note,
    Hero, Card, InfoTip, gameMode, TAB_PROGRESSION, completedTabs,
    isTabFieldsComplete, markTouched, isPulse, calc, fmt, CITY_NAMES, STATE_NAMES_PROP, STATE_CITIES,
    SKILL_PRESETS, FILING_STATUSES, showCompareHint, setShowCompareHint, setTab,
    scenarioList, isDesktop, darkMode, propTaxMode, getTTCitiesForState, getTTForCity,
    lookupZip, Icon, TextInp, FieldLabel, Sec, GuidedNextButton, ClusterContinue,
    // Refi-specific states
    refiCurrentLoanType, setRefiCurrentLoanType, refiCurrentRateType, setRefiCurrentRateType,
    refiArmStartRate, setRefiArmStartRate, refiArmAdjustedDate, setRefiArmAdjustedDate, refiArmCaps, setRefiArmCaps, refiArmView, setRefiArmView, refiArmBalToday, setRefiArmBalToday,
    refiLastPaymentDate, setRefiLastPaymentDate, refiClosingPmtOverride, setRefiClosingPmtOverride,
    closingMonth, setClosingMonth, closingDay, setClosingDay, closingYear, setClosingYear,
    refiOriginalAmount, setRefiOriginalAmount,
    refiOriginalTerm, setRefiOriginalTerm, refiCurrentRate, setRefiCurrentRate,
    refiClosedDate, setRefiClosedDate, refiCurrentBalance, setRefiCurrentBalance,
    refiRemainingMonths, setRefiRemainingMonths, refiCurrentPayment, setRefiCurrentPayment,
    refiCurPrinOverride, setRefiCurPrinOverride, refiCurIntOverride, setRefiCurIntOverride,
    refiHasStatement, setRefiHasStatement, refiEscrowMode, setRefiEscrowMode, refiEscrowCombined, setRefiEscrowCombined, refiEscrowCombinedPeriod, setRefiEscrowCombinedPeriod, refiSecondLien, setRefiSecondLien, refiSecondKind, setRefiSecondKind, refiSecondBalance, setRefiSecondBalance, refiSecondRate, setRefiSecondRate, refiSecondPlan, setRefiSecondPlan, refiSecondPmtOverride, setRefiSecondPmtOverride, refiThirdLien, setRefiThirdLien, refiThirdKind, setRefiThirdKind, refiThirdBalance, setRefiThirdBalance, refiThirdRate, setRefiThirdRate, refiThirdPlan, setRefiThirdPlan, refiThirdPmtOverride, setRefiThirdPmtOverride, refiModified, setRefiModified, refiPrepayPenalty, setRefiPrepayPenalty, refiExtraCadence, setRefiExtraCadence, refiExtraOnceDate, setRefiExtraOnceDate, refiEscrowUnsure, setRefiEscrowUnsure, refiPreviewOpen, setRefiPreviewOpen, refiStatementNode,
    refiHasMaturity, setRefiHasMaturity, refiMaturityDate, setRefiMaturityDate,
    refiAnnualTax, setRefiAnnualTax, refiAnnualIns, setRefiAnnualIns, insEffectiveDate, setInsEffectiveDate, refiCurrentEscrow, setRefiCurrentEscrow,
    refiCurEscrowTax, setRefiCurEscrowTax, refiCurEscrowIns, setRefiCurEscrowIns,
    refiEscrowBalance, setRefiEscrowBalance, refiSkipMonths, setRefiSkipMonths,
    refiCurrentMI, setRefiCurrentMI, refiCurrentMIEstimated, setRefiCurrentMIEstimated, refiCashOut, setRefiCashOut, refiExtraPaid, setRefiExtraPaid,
    refiHomeValue, setRefiHomeValue,
    refiPayoffFees, setRefiPayoffFees, showRefi3, setShowRefi3,
    refiPayoffDebts, setRefiPayoffDebts, debts, debtFree, refiFromArive, refiArmLabel = "",
    hideHero = false,
    // Overview renders the Modules card as its own section below the payment
    // donut (Christo 2026-09-23): hideModules drops it from Quick Start,
    // modulesOnly renders just the card.
    hideModules = false, modulesOnly = false,
  } = props;

  // Current-loan amortization drawer — collapsed by default (it's a
  // verification tool, not part of the entry flow) and non-persistent, same
  // convention as the Monthly schedule in AmortContent.
  // Statements print cents, and the receipt is reconciled against one, so it
  // needs more precision than the app-wide dollar-rounded fmt().
  const money2 = (n) => (Number(n) || 0).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });
  // Extra-payments switch. Derived from the amount rather than stored, so a
  // scenario saved with extra principal reopens switched on; the latch only
  // covers the moment between flipping it and typing a figure.
  // Escrow period is a display choice only — refiAnnualTax/refiAnnualIns stay
  // ANNUAL for every downstream consumer, and these convert on entry. Storing
  // a period alongside would make the figure ambiguous everywhere it's read.
  const [refiTaxPeriod, setRefiTaxPeriod] = useState("yr");
  const [refiInsPeriod, setRefiInsPeriod] = useState("yr");
  const [extraTouched, setExtraTouched] = useState(false);
  // Letters typed into a ZIP box used to vanish silently (QA 2026-10-27:
  // first users type their city) — say why instead.
  const [zipLetters, setZipLetters] = useState(false);
  // Purchase "Shopping / Have an address" switch (Christo 2026-11-29: "when
  // borrowers are looking at properties specifically, I want to know what the
  // address is"). The saved fact is propertyTBD: it only turns false once an
  // address is actually typed or picked, so flipping the switch on an empty
  // box never prints "—" on the worksheet where it used to say TBD.
  // wantAddress just holds the switch open until then. Shopping sets TBD back
  // to true but KEEPS the address, so a borrower who loses one house and comes
  // back for the next offer doesn't retype it; every reader (PDFs, Copy
  // summary) already prints TBD whenever propertyTBD is true.
  const [wantAddress, setWantAddress] = useState(false);
  const showAddress = isRefi || wantAddress || propertyTBD === false;
  // An address in a different ZIP than the one typed while shopping moves the
  // county, tax rate and loan limit. Say so once instead of silently.
  const [zipMoved, setZipMoved] = useState(null); // { from, to } | null
  // Request this city: the email line under the field.
  const [cityReqOpen, setCityReqOpen] = useState(false);
  const [cityReqEmail, setCityReqEmail] = useState("");
  const [cityReqBusy, setCityReqBusy] = useState(false);
  const [cityReqErr, setCityReqErr] = useState("");
  const pickPropertyMode = (k) => {
   if (k === "address") { setWantAddress(true); if (addressInput || propertyAddress) setPropertyTBD(false); }
   else { setWantAddress(false); setPropertyTBD(true); setZipMoved(null); }
  };
  // A refi always has its subject property. A scenario switched back to
  // Shopping and then to Refinance would otherwise print TBD for the house
  // whose address is sitting in the box.
  React.useEffect(() => {
   if (isRefi && propertyTBD && (addressInput || propertyAddress)) setPropertyTBD(false);
  }, [isRefi, propertyTBD, addressInput, propertyAddress, setPropertyTBD]);
  const extraOn = refiExtraPaid > 0 || extraTouched;
  const [showCurSchedule, setShowCurSchedule] = useSharedOpen("setup.curSchedule");
  const [curSchedAll, setCurSchedAll] = useState(false);

  /* Property Location card.
     PURCHASE — a single ZIP input. City / County / State auto-populate from
     the useEffect in MortgageBlueprint that watches propertyZip and calls
     lookupZip(). A purchase often has no property yet, so ZIP is all we ask.
     REFINANCE — a refi ALWAYS has a subject property, so the address
     typeahead replaces ZIP as the first thing asked (Christo 2026-07-22).
     Picking a suggestion fills address + ZIP, and the ZIP effect then fills
     city/county/state exactly as the purchase path does. The ZIP input only
     reappears as a fallback when the picked address carried no postcode.

     Extracted to a const because the two flows park it in different columns:
     purchase keeps it under Quick Start on the left, refi moves it to the
     right, where the Modules card would otherwise sit almost empty. */
  // Section banner inside a Card — the same blue strip that heads the Assets /
  // Monthly Debts / Income / REO tables (Christo 2026-09-23: "same restyle for
  // the refi section"). Full-bleed against the Card's default 18px padding;
  // `first` rounds the top corners to the card and pulls up into its padding.
  // Borrowers read plain words, not the statement's box names (Refi Hunter
  // Phase 3). LO view keeps the statement vocabulary it's built around.
  const BORROWER_BANNERS = { "Loan Profile": "About your loan", "Account Information": "Your loan today", "Current Loan": "Your loan today", "Explanation of Amount Due": "Your monthly payment", "Current Property Taxes & Insurance": "Your taxes & insurance", "Other Liens & History": "Other loans on the home" };
  const bannerTitle = (t) => (props.isBorrower && BORROWER_BANNERS[t]) || t;
  const refiBanner = (title, first = false, meta = null) => (
   <TabBand T={T} title={bannerTitle(title)} meta={meta} first={first}
    style={{ margin: first ? "-18px -18px 14px" : "22px -18px 14px", paddingTop: first ? 8 : 0, borderRadius: first ? "16px 16px 0 0" : 0, overflow: first ? "hidden" : undefined }} />
  );
  /* Middle FICO input + slider. Extracted for the same reason as the location
     card: purchase renders it inside Quick Start (or under the ZIP on
     Overview), refi renders it on the right. Defined before the location card,
     which embeds it. */
  // Phone Overview purchase (Christo 2026-12-01, mockup A "One card"): Quick
  // Start is one card. Experience Level moves to the banner's Guided pill,
  // Purchase / Refinance is one switch, the city sits inside the ZIP box and
  // the FICO check rides on its label line. OverviewTab supplies the card.
  const qsOne = !!props.qsOne;
  const ficoMeets = creditScore >= calc.ficoMin;
  const ficoCheck = creditScore > 0 && (
   <span style={{ fontSize: 12, color: ficoMeets ? T.green : T.red, fontWeight: 600, whiteSpace: "nowrap" }}>
    {qsOne
     ? (ficoMeets ? `✓ ${calc.loanTypeName || loanType} min ${calc.ficoMin}+` : `${calc.ficoMin - creditScore} pts below ${calc.loanTypeName || loanType} min`)
     : (ficoMeets ? `✓ Meets ${calc.loanTypeName || loanType} min (${calc.ficoMin}+)` : `Below ${calc.loanTypeName || loanType} min (${calc.ficoMin}+): need ${calc.ficoMin - creditScore} more pts`)}
   </span>
  );
  const ficoBlock = (
    <div data-field="fico-input" className={isPulse("fico-input")} style={{ borderRadius: 14, transition: "all 0.3s" }}>
     {qsOne && <div style={{ float: "right", marginTop: 1 }}>{ficoCheck}</div>}
     <FieldLabel label={qsOne ? "Middle FICO" : "Middle FICO Score"} tip={"Your credit score (FICO is the most common kind, 300–850). Not sure? Use the score from your bank or card app.\n\nLenders pull all three credit bureaus (Equifax, Experian, TransUnion), take the middle of your three scores, and use the lowest middle score if there's more than one borrower."} req filled={creditScore > 0} />
     <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
      <div style={{ flex: "0 0 90px" }}>
       <input type="text" inputMode="numeric" value={creditScore === 0 ? "" : creditScore} placeholder="750"
        onChange={e => { const v = e.target.value.replace(/\D/g, ""); if (v === "") { setCreditScore(0); return; } const n = Math.min(parseInt(v, 10), 850); setCreditScore(n); }}
        onBlur={() => {
          if (creditScore > 0 && creditScore < 300) { setCreditScore(300); markTouched("fico-input-done"); }
          else if (creditScore >= 300) markTouched("fico-input-done");
        }}
        style={{ width: "100%", background: T.inputBg, borderRadius: 12, border: `1px solid ${T.inputBorder}`, padding: isDesktop ? "12px 14px" : "9px 10px", color: T.text, fontSize: 17, fontWeight: 600, fontFamily: FONT, outline: "none", textAlign: "center", letterSpacing: "normal", fontVariantNumeric: "tabular-nums" }} />
      </div>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", gap: 4 }}>
       <input type="range" min={300} max={850} step={5} value={creditScore || 650}
        onChange={e => setCreditScore(parseInt(e.target.value, 10))}
        onMouseUp={() => markTouched("fico-input-done")} onTouchEnd={() => markTouched("fico-input-done")}
        style={{ width: "100%", height: 6, appearance: "none", WebkitAppearance: "none", background: `linear-gradient(to right, ${T.red} 0%, ${T.orange} 30%, ${T.green} 70%, ${T.green} 100%)`, borderRadius: 3, outline: "none", cursor: "pointer", accentColor: T.blue }} />
       <div style={{ display: "flex", justifyContent: "space-between", fontSize: 9, color: T.textTertiary, fontFamily: FONT, letterSpacing: 0.5 }}>
        <span>300</span>
        <span>580</span>
        <span>670</span>
        <span>740</span>
        <span>850</span>
       </div>
      </div>
     </div>
     {!qsOne && creditScore > 0 && <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: isDesktop ? 6 : 4, marginBottom: isDesktop ? 10 : 2 }}>
      {ficoCheck}
     </div>}
    </div>
  );

  // Purchase on Overview: the location card is alone in the right column, so
  // it stretches to the Quick Start card's height (edges line up).
  const locationFillsColumn = isDesktop && !isRefi && hideModules;
  // Desktop on the Overview renders Quick Start as a strip: one row for a
  // purchase, two for a refi.
  const quickStrip = isDesktop && hideModules;

  // Address typeahead handlers (refi, and purchase with "Have an address" on),
  // shared by the location card and the strip.
  const onAddressChange = v => {
   setAddressInput(v);
   // Free-typed text is still the property address — a scenario saved
   // mid-type keeps what the user wrote instead of silently dropping it.
   setPropertyAddress(v);
   if (v) setPropertyTBD(false);
  };
  const onAddressSelect = sel => {
   const street = sel.address || "";
   setPropertyAddress(street);
   setPropertyTBD(false);
   // Set city/county/state from the geocoder FIRST; when the ZIP is in
   // ZIP_DATA the propertyZip effect overwrites them a render later with
   // the lookup values the tax tables are keyed to. When it isn't, these
   // survive as the only location we have.
   if (sel.city) setCity(sel.city);
   if (sel.state) setPropertyState(sel.state);
   if (sel.county) setPropertyCounty(sel.county);
   const z = String(sel.zip || "").replace(/[^0-9]/g, "").slice(0, 5);
   if (!isRefi && z.length === 5 && propertyZip && propertyZip.length === 5 && z !== propertyZip) setZipMoved({ from: propertyZip, to: z });
   else setZipMoved(null);
   if (z.length === 5) { setPropertyZip(z); markTouched("zip-code-done"); }
  };
  const onZipChange = v => { setZipLetters(/[a-z]/i.test(String(v))); const z = String(v).replace(/[^0-9]/g, "").slice(0, 5); setPropertyZip(z); if (z.length === 5) markTouched("zip-code-done"); };
  const zipKnown = !!(propertyZip && propertyZip.length === 5 && lookupZip(propertyZip));
  const zipLettersHint = zipLetters && <div role="status" style={{ fontSize: 11, color: T.orange, fontWeight: 600, marginTop: 4, fontFamily: FONT }}>Numbers only: type the 5-digit ZIP code</div>;
  // Purchase only: the switch between a ZIP (still shopping) and the real
  // address (a house in mind / under contract). Refi always has the address.
  const propertyModeSeg = !isRefi && (
   <PillSeg T={T} Icon={Icon} ariaLabel="Property address" value={showAddress ? "address" : "tbd"} sm={qsOne}
    options={[{ key: "tbd", label: "Shopping" }, { key: "address", label: qsOne ? "Address" : "Have an address" }]}
    onPick={pickPropertyMode} />
  );
  const zipMovedNote = zipMoved && propertyZip === zipMoved.to && (
   <div role="status" style={{ fontSize: 11, color: T.orange, fontWeight: 600, lineHeight: 1.5, marginTop: 4, marginBottom: 6, fontFamily: FONT }}>
    ZIP changed from {zipMoved.from} to {zipMoved.to}: the tax rate and loan limit now follow the new address.
   </div>
  );
  // The one-card layout draws a hairline instead of a card edge. Stable
  // element types (never a component defined here) so typing keeps focus.
  const QsCard = qsOne ? "div" : Card;
  const qsCardProps = qsOne ? {} : { style: isDesktop ? { flex: 1, marginBottom: 0 } : { padding: "10px 14px", marginBottom: 8 } };
  const LocWrap = qsOne ? "div" : Card;
  const locWrapProps = { style: qsOne
   ? { borderTop: `1px solid ${T.separator}`, marginTop: 12, paddingTop: 12 }
   : { marginTop: isDesktop && (isRefi || hideModules) ? 0 : (isDesktop ? 12 : 0), ...(isDesktop ? { marginBottom: 0 } : { padding: "10px 14px", marginBottom: 8 }), ...(locationFillsColumn ? { flex: 1 } : {}) } };
  const propertyLocationCard = (
   <div data-field="zip-code" className={isPulse("zip-code")} onBlur={() => { if (propertyZip && propertyZip.length === 5) markTouched("zip-code-done"); }} style={{ borderRadius: 14, transition: "all 0.3s", ...(locationFillsColumn ? { flex: 1, display: "flex", flexDirection: "column" } : {}) }}>
   <LocWrap {...locWrapProps}>
    {isDesktop && <div style={{ fontSize: 11, fontWeight: 600, color: T.textTertiary, fontFamily: FONT, letterSpacing: 1.2, textTransform: "uppercase", marginBottom: 10 }}>Property Location</div>}
    {qsOne
     ? <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
        <div style={{ flex: 1 }}><FieldLabel label="Where" req filled={!!(propertyZip && propertyZip.length === 5)} /></div>
        {propertyModeSeg && <div style={{ marginTop: -6 }}>{propertyModeSeg}</div>}
       </div>
     : propertyModeSeg && <div style={{ marginBottom: isDesktop ? 12 : 8 }}>{propertyModeSeg}</div>}
    {showAddress ? (
     <>
      <AddressAutocomplete
       /* Legacy scenarios saved a propertyAddress with no addressInput — fall
          back so a reopened scenario shows the address it already has. */
       value={addressInput || propertyAddress || ""}
       onChange={onAddressChange}
       onSelect={onAddressSelect}
       placeholder="Start typing the property address..."
      />
      {/* Fallback: address picked (or typed) but no ZIP came with it — county,
          tax rate and loan limits all key off ZIP, so ask for it directly. */}
      {(addressInput || propertyAddress) && !(propertyZip && propertyZip.length === 5) && (
       <div style={{ flex: "0 0 140px", maxWidth: 140 }}>
        <Inp
         label="Zip Code"
         value={propertyZip || ""}
         onChange={onZipChange}
         type="text"
         inputMode="numeric"
         pattern="[0-9]*"
         autoComplete="postal-code"
         placeholder="94501"
         sm
         req
        />
       </div>
      )}
      {/* The green confirmation banner is retired (Christo 2026-07-28) — it
          restated the address back at you. What it uniquely carried is the
          COUNTY, which drives the conforming limit, the tax rate and transfer
          tax, so that survives as a one-line gray caption. It goes loud only
          when the county can't be resolved, which is the case that actually
          costs money: a wrong county silently produces a wrong loan limit. */}
      {propertyZip && propertyZip.length === 5 && (
       propertyCounty
        ? <div style={{ fontSize: 11, color: T.textTertiary, lineHeight: 1.5, marginTop: -4, marginBottom: 10 }}>
           Resolved to <strong style={{ color: T.textSecondary }}>{propertyCounty} County</strong>: sets the loan limit and tax rate.
          </div>
        : <div style={{ fontSize: 11, color: T.orange, fontWeight: 600, lineHeight: 1.5, marginTop: -4, marginBottom: 10 }}>
           County couldn't be resolved from {propertyZip}: loan limit and tax rate fall back to state defaults. Confirm it before quoting.
          </div>
      )}
      {zipMovedNote}
      {/* Home value moves up under the address it belongs to, taking the
          banner's slot: on a refi it's the first number the LO needs and it
          drives LTV, so asking for it beside the property beats burying it
          in the current-loan section. */}
      {isRefi && (
       <Inp label="Home Value" value={salesPrice} onChange={setSalesPrice} max={100000000} sm req
        tip="Current estimated market value. Sets your LTV and equity position." />
      )}
     </>
    ) : qsOne ? (
     <div>
      {/* ZIP and the city it resolved to share one box. */}
      <div style={{ display: "flex", alignItems: "center", gap: 8, background: T.inputBg, border: `1px solid ${T.inputBorder}`, borderRadius: 12, padding: "0 12px", minHeight: 42 }}>
       <input type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="postal-code" aria-label="ZIP code" placeholder="ZIP code, e.g. 94501"
        value={propertyZip || ""} onChange={e => onZipChange(e.target.value)}
        style={{ flex: 1, minWidth: 0, background: "transparent", border: "none", outline: "none", color: T.text, fontSize: 15, fontWeight: 500, fontFamily: FONT, padding: "10px 0" }} />
       {zipKnown && (city || propertyCounty || propertyState) && (
        <span style={{ flexShrink: 0, maxWidth: "60%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontSize: 13, fontWeight: 600, color: T.green, fontFamily: FONT }}>
         ✓ {city || propertyCounty || ""}{(city || propertyCounty) ? ", " : ""}{STATE_ABBR_LOCAL[propertyState] || propertyState || ""}
        </span>
       )}
      </div>
      {zipLettersHint}
      {propertyZip && propertyZip.length === 5 && (!zipKnown || (!city && !propertyCounty)) && (
       <div role="status" style={{ fontSize: 11, color: T.orange, fontWeight: 600, marginTop: 4, fontFamily: FONT }}>ZIP not in lookup. Set the city and state below.</div>
      )}
     </div>
    ) : (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 12 }}>
     <div style={{ flex: "0 0 140px" }}>
      <Inp
       label="Zip Code"
       value={propertyZip || ""}
       onChange={onZipChange}
       type="text"
       inputMode="numeric"
       pattern="[0-9]*"
       autoComplete="postal-code"
       placeholder="94501"
       sm
       req
      />
      {zipLettersHint}
     </div>
     {/* Auto-filled summary on the right — read-only chip showing what the ZIP resolved to */}
     {zipKnown && (city || propertyCounty || propertyState) && (
      <div style={{
       flex: 1, display: "flex", alignItems: "center", gap: 6,
       padding: "10px 12px", marginBottom: 2,
       background: `${T.green}10`, border: `1px solid ${T.green}30`,
       borderRadius: 12, fontSize: 12, color: T.text, fontFamily: FONT,
       minHeight: 38,
      }}>
       <span style={{ color: T.green, fontWeight: 700 }}>✓</span>
       <span>
        {/* Phones: one line ("San Francisco, CA"); the county shows on desktop. */}
        {isDesktop
         ? <>{city ? `${city}, ` : ""}{propertyCounty ? `${propertyCounty} County, ` : ""}{propertyState || "—"}</>
         : <>{city || propertyCounty || ""}{(city || propertyCounty) ? ", " : ""}{STATE_ABBR_LOCAL[propertyState] || propertyState || "—"}</>}
       </span>
      </div>
     )}
     {propertyZip && propertyZip.length === 5 && (!zipKnown || (!city && !propertyCounty)) && (
      <Note label="ZIP · not found" color={T.orange} style={{ flex: 1, marginTop: 0, marginBottom: 2, boxShadow: "none" }}>ZIP not in lookup. Fill manually below.</Note>
     )}
    </div>
    )}
   {/* Purchase on Overview: FICO sits under the ZIP (Christo 2026-09-23),
        leaving the Quick Start card to Experience + Transaction Type. */}
    {!isRefi && hideModules && (
     <div style={{ borderTop: `1px solid ${T.separator}`, marginTop: isDesktop ? 14 : qsOne ? 12 : 8, paddingTop: isDesktop ? 14 : qsOne ? 12 : 8 }}>{ficoBlock}</div>
    )}
   </LocWrap>
   </div>
  );

  // ── Flow-1 question nodes (Christo 2026-08-04): every yes/no question in
  // the current-loan walk rides together in Account Information, directly
  // below Escrow Balance — prepay, taxes/ins, maturity, second lien,
  // modified — while the amount sections sit in the statement's own order
  // further down. Defined once so flow 1 and flow 2 place them differently.
  // Top-level taxes/insurance question (+ unsure note).
  // Desktop statement flow lays Your Current Loan out in grids, Option B
  // (Christo 2026-10-21: "way too much empty space"): Account Information on
  // one row, the Amount Due lines two-up beside the receipt, taxes +
  // insurance + effective date on one row. index.css drops each grid to
  // two-up (and the receipt under the inputs) in a narrow column. Phones and
  // the no-statement flow keep the stacked layout.
  const rlStatement = isDesktop && calc.refiFromStatement;
  const taxInsEscrowed = refiEscrowUnsure !== "unsure" && (refiCurEscrowTax || refiCurEscrowIns || refiEscrowCombined > 0);
  // Effective date joins the tax + insurance row only when that row is the
  // plain two-amount one; the escrowed breakdown carries its own questions.
  const insDateInline = rlStatement && !taxInsEscrowed;
  // Calculation boxes sit on the Plaid gradient with white type (Christo
  // 2026-11-24), like the Current LTV strip.
  // The brand band (lib/theme.js): Plaid band or Grange blue gradient.
  const PLAID_BOX = { ...T.band, borderRadius: 14 };
  const PLAID_K = { fontSize: 11, color: "rgba(255,255,255,0.78)" };
  const PLAID_MONO = { fontSize: 10, fontWeight: 600, color: "rgba(255,255,255,0.85)", fontFamily: MONO, letterSpacing: "0.14em", textTransform: "uppercase" };
  const taxInsQuestionNode = (<>
   {/* ── Taxes & insurance, asked the way the sheet asks it (Christo 2026-08-04) ──
       One top-level question, then a per-component walk: are taxes included,
       how much, is insurance included, how much — amounts entered monthly or
       annual. Stored per component (refiCurEscrowTax/Ins + annual amounts);
       answering here moves the calc to split mode. Flow 2 adds Unsure, which
       the confidence readout picks up. A legacy combined servicer line stays
       visible until the per-component answers replace it. */}
   {(() => {
    const escrowTop = refiEscrowUnsure === "unsure" ? "unsure"
     : (refiCurEscrowTax || refiCurEscrowIns || refiEscrowCombined > 0) ? "yes" : "no";
    const answerEscrow = (v) => {
     setRefiEscrowUnsure(v === "unsure" ? "unsure" : "");
     // The combined line drives the CURRENT payment when present; the split
     // amounts always feed the new loan's impound.
     if (v === "yes") { setRefiEscrowMode(refiEscrowCombined > 0 ? "combined" : "split"); if (!refiCurEscrowTax && !refiCurEscrowIns) { setRefiCurEscrowTax(true); setRefiCurEscrowIns(true); } }
     if (v === "no") { setRefiEscrowMode("split"); setRefiEscrowCombined(0); setRefiCurEscrowTax(false); setRefiCurEscrowIns(false); }
    };
    // Yes/No only — Unsure cells retired across the walk (Christo 2026-08-04);
    // legacy "unsure" values just render as unanswered.
    const escrowOpts = [["yes", "Yes"], ["no", "No"]];
    return (
     <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", padding: "8px 0" }}>
      <span style={{ fontSize: 13, fontWeight: 500, color: T.text }}>Taxes and/or insurance included in the payment?</span>
      <div style={{ display: "flex", gap: 5 }}>
       {escrowOpts.map(([v, label]) => (
        <button key={v} type="button" onClick={() => answerEscrow(v)}
         style={{ padding: "5px 14px", borderRadius: 9999, fontSize: 11, fontWeight: 600, fontFamily: FONT, cursor: "pointer",
          background: escrowTop === v ? `${T.blue}22` : T.inputBg,
          border: escrowTop === v ? `2px solid ${T.blue}` : `1px solid ${T.separator}`,
          color: escrowTop === v ? T.blue : T.textSecondary }}>
         {label}
        </button>
       ))}
      </div>
     </div>
    );
   })()}
   {refiEscrowUnsure === "unsure" && (
    <div style={{ fontSize: 11, color: T.orange, fontWeight: 600, marginBottom: 10 }}>
     Marked unsure: it's flagged for verification below, and the current payment runs P&I-only until it's known.
    </div>
   )}
  </>);
  // Per-component breakdown — renders only while the answer is Yes.
  const taxInsBreakdownNode = (<>
   {refiEscrowUnsure !== "unsure" && (refiCurEscrowTax || refiCurEscrowIns || refiEscrowCombined > 0) && (
    <div style={{ marginBottom: 12 }}>
     {/* The statement's own escrow bucket comes FIRST — every statement prints
         one "Escrow (Taxes and Insurance)" line (Christo 2026-08-04). It
         drives the CURRENT payment; the breakdown below feeds the new loan. */}
     {!calc.refiFromStatement && (
     <div style={{ paddingTop: 8 }}>
      <Inp label={calc.refiFromStatement ? "Escrow (Taxes and Insurance): as printed on the statement" : "Escrow (Taxes and Insurance): combined"}
       value={refiEscrowCombined}
       onChange={(v) => { setRefiEscrowCombined(v); setRefiEscrowMode((Number(v) || 0) > 0 ? "combined" : "split"); }}
       tip="The single escrow line the statement prints. What the servicer collects, cushion and shortage spread included. It drives the CURRENT payment; the per-component breakdown below feeds the new loan's impound."
       rightSlot={
        <span style={{ display: "flex", gap: 3, flexShrink: 0 }}>
         {[["mo", "Monthly"], ["yr", "Annual"]].map(([v, label]) => (
          <button key={v} type="button" onClick={() => setRefiEscrowCombinedPeriod(v)}
           style={{ padding: "3px 9px", borderRadius: 9999, fontSize: 10, fontWeight: 600, fontFamily: FONT, cursor: "pointer",
            background: refiEscrowCombinedPeriod === v ? `${T.blue}22` : "transparent",
            border: refiEscrowCombinedPeriod === v ? `1px solid ${T.blue}` : `1px solid ${T.separator}`,
            color: refiEscrowCombinedPeriod === v ? T.blue : T.textTertiary }}>
           {label}
          </button>
         ))}
        </span>
       } />
     </div>
     )}
     <div className={rlStatement ? "rl-cq" : undefined}><div className={rlStatement ? "rl-g2" : undefined}>
     {[
      { key: "tax", label: "Taxes", q: "Are taxes included?", on: refiCurEscrowTax, setOn: setRefiCurEscrowTax,
        amt: refiAnnualTax, setAmt: setRefiAnnualTax,
        hint: "Prefilled from the county assessor once the address is known." },
      { key: "ins", label: "Insurance", q: "Is insurance included?", on: refiCurEscrowIns, setOn: setRefiCurEscrowIns,
        amt: refiAnnualIns, setAmt: setRefiAnnualIns,
        hint: "The policy premium: carries over on a refi." },
     ].map(c => (
      <div key={c.key} style={{ paddingTop: 8 }}>
       <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
        <span style={{ fontSize: 13, fontWeight: 500, color: T.text }}>{c.q}</span>
        <YesNoSeg T={T} value={c.on} onYes={() => c.setOn(true)} onNo={() => c.setOn(false)} />
       </div>
       {c.on && (() => {
        const per = c.key === "tax" ? refiTaxPeriod : refiInsPeriod;
        const shown = per === "mo" ? Math.round((c.amt / 12) * 100) / 100 : c.amt;
        const store = (v) => c.setAmt(per === "mo" ? (Number(v) || 0) * 12 : (Number(v) || 0));
        return (
        <Inp label={`${c.label} amount`} value={shown} onChange={store} sm tip={c.hint}
         rightSlot={
          <span style={{ display: "flex", gap: 3, flexShrink: 0 }}>
           {[["mo", "Monthly"], ["yr", "Annual"]].map(([v, label]) => {
            const per = c.key === "tax" ? refiTaxPeriod : refiInsPeriod;
            const setPer = c.key === "tax" ? setRefiTaxPeriod : setRefiInsPeriod;
            return (
             <button key={v} type="button" onClick={() => setPer(v)}
              style={{ padding: "3px 9px", borderRadius: 9999, fontSize: 10, fontWeight: 600, fontFamily: FONT, cursor: "pointer",
               background: per === v ? `${T.blue}22` : "transparent",
               border: per === v ? `1px solid ${T.blue}` : `1px solid ${T.separator}`,
               color: per === v ? T.blue : T.textTertiary }}>
              {label}
             </button>
            );
           })}
          </span>
         } />
        );
       })()}
      </div>
     ))}
     </div></div>
     <div style={{ fontSize: 11, color: T.textTertiary, lineHeight: 1.5, paddingTop: 8 }}>
      These feed the NEW loan's impound. Enter the real annual tax bill and premium, not a division of
      the servicer's escrow line, which carries cushion and any shortage spread; splitting that would
      import the old servicer's shortage into your quote. Also check they aren't bundling mortgage
      insurance into the escrow line; if they are, it's already counted under MI/MIP.
     </div>
    </div>
   )}
  </>);
  // Standalone annual amounts — renders only while the answer is No/Unsure.
  const taxInsAmountsNoNode = (<>
   {/* The amounts are needed EITHER WAY (Christo 2026-08-04): taxes and
       insurance feed the NEW loan's payment breakdown and the true monthly
       cost whether or not the current payment impounds them — so when the
       answer above is No or Unsure, ask for the annual amounts on their own. */}
   {!taxInsEscrowed && (
    <div style={insDateInline ? { display: "contents" } : { marginBottom: 12 }}>
     {[
      { key: "tax", label: insDateInline ? "Property taxes" : "Property taxes: annual", amt: refiAnnualTax, setAmt: setRefiAnnualTax,
        hint: "Paid separately today, but the new loan still needs it. Prefilled from the county assessor once the address is known." },
      { key: "ins", label: insDateInline ? "Homeowner's insurance" : "Homeowner's insurance: annual", amt: refiAnnualIns, setAmt: setRefiAnnualIns,
        hint: "Paid separately today, but the policy carries over on a refi and rides in the true monthly cost." },
     ].map(c => {
      const per = c.key === "tax" ? refiTaxPeriod : refiInsPeriod;
      const setPer = c.key === "tax" ? setRefiTaxPeriod : setRefiInsPeriod;
      const shown = per === "mo" ? Math.round((c.amt / 12) * 100) / 100 : c.amt;
      const store = (v) => c.setAmt(per === "mo" ? (Number(v) || 0) * 12 : (Number(v) || 0));
      return (
       <div key={c.key} style={{ paddingTop: insDateInline ? 0 : 8, minWidth: 0 }}>
        <Inp label={c.label} value={shown} onChange={store} sm={!insDateInline} tip={c.hint}
         rightSlot={
          <span style={{ display: "flex", gap: 3, flexShrink: 0 }}>
           {(insDateInline ? [["mo", "Mo"], ["yr", "Yr"]] : [["mo", "Monthly"], ["yr", "Annual"]]).map(([v, label]) => (
            <button key={v} type="button" onClick={() => setPer(v)}
             style={{ padding: "3px 9px", borderRadius: 9999, fontSize: 10, fontWeight: 600, fontFamily: FONT, cursor: "pointer",
              background: per === v ? `${T.blue}22` : "transparent",
              border: per === v ? `1px solid ${T.blue}` : `1px solid ${T.separator}`,
              color: per === v ? T.blue : T.textTertiary }}>
             {label}
            </button>
           ))}
          </span>
         } />
       </div>
      );
     })}
     {/* Option A (Christo 2026-11-24): in the row layout the monthly total is
         the fourth column, a Plaid tile, and the note + renewal verdict sit
         in one line under the row (insRenewalNode, sorted after the date). */}
     {insDateInline ? (
      <div style={{ ...PLAID_BOX, order: 1, minHeight: 50, padding: "10px 16px", marginBottom: 14, display: "flex", flexDirection: "column", justifyContent: "center", alignSelf: "end" }}>
       <div style={PLAID_K}>Taxes + insurance</div>
       <div style={{ fontSize: 20, fontWeight: 700, fontFamily: FONT, lineHeight: 1.15 }}>{fmt((refiAnnualTax + refiAnnualIns) / 12)}<span style={{ fontSize: 12, fontWeight: 600 }}>/mo</span></div>
      </div>
     ) : (
      <div style={{ fontSize: 11, color: T.textTertiary, lineHeight: 1.5, paddingTop: 8 }}>
       Not in the mortgage payment, but never optional. These drive the new loan's payment breakdown
       and the true monthly cost either way.
      </div>
     )}
    </div>
   )}
  </>);
  // Maturity question + branches (internally flow-1 gated).
  const maturityQuestionNode = (<>
   {/* ── Maturity, per the statement (Christo 2026-07-28) ──
       A printed maturity date beats anything we derive: it already accounts
       for modifications and recasts the closing-date estimate can't see. When
       the statement doesn't carry one, we work backwards from the original
       note instead — the same two fields Flow 2 asks for, surfaced here only
       when they're actually needed. */}
   {calc.refiFromStatement && (<>
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", padding: "10px 0" }}>
     <span style={{ fontSize: 13, fontWeight: 500, color: T.text }}>Does the statement include a maturity date?</span>
     <YesNoSeg T={T}
      value={refiHasMaturity === "" ? null : refiHasMaturity === "yes"}
      onYes={() => setRefiHasMaturity("yes")}
      onNo={() => setRefiHasMaturity("no")} />
    </div>

   </>)}
  </>);
  // Maturity branches + THAT GIVES US — unlock in the original spot in the
  // walk, not under the question (Christo 2026-08-04).
  const maturityDetailNode = (<>
   {calc.refiFromStatement && (<>
    {/* The maturity date itself now sits in Account Information beside the
        Start Rate (Christo 2026-11-24); only the "no" fallback stays here. */}
    {refiHasMaturity === "no" && (
     <div style={{ marginBottom: 12 }}>
      <Note label="Current loan · lookup" color={T.blue}>We can look up the original loan amount and funded date and work backwards.</Note>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
       <Inp label="Loan Amount" value={refiOriginalAmount} onChange={setRefiOriginalAmount} sm
        tip="The original note amount, from the property profile or the recorded deed of trust." />
       <div style={{ marginBottom: 6 }}>
        <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: T.textSecondary, marginBottom: 6, fontFamily: FONT }}>Loan Funded</label>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
         <select value={refiClosedDate ? refiClosedDate.slice(5, 7) : ""} onChange={e => { const m = e.target.value; const y = refiClosedDate ? refiClosedDate.slice(0, 4) : new Date().getFullYear(); if (m && y) setRefiClosedDate(`${y}-${m}-01`); }} style={{ background: T.inputBg, borderRadius: 12, border: `1px solid ${T.inputBorder}`, padding: "10px 12px", color: refiClosedDate ? T.text : T.textTertiary, fontSize: 13, fontWeight: 500, outline: "none", fontFamily: FONT, width: "100%" }}>
          <option value="">Month</option>
          {["January","February","March","April","May","June","July","August","September","October","November","December"].map((mo, i) => <option key={i} value={String(i+1).padStart(2,"0")}>{mo}</option>)}
         </select>
         <select value={refiClosedDate ? refiClosedDate.slice(0, 4) : ""} onChange={e => { const y = e.target.value; const m = refiClosedDate ? refiClosedDate.slice(5, 7) : "01"; if (y && m) setRefiClosedDate(`${y}-${m}-01`); }} style={{ background: T.inputBg, borderRadius: 12, border: `1px solid ${T.inputBorder}`, padding: "10px 12px", color: refiClosedDate ? T.text : T.textTertiary, fontSize: 13, fontWeight: 500, outline: "none", fontFamily: FONT, width: "100%" }}>
          <option value="">Year</option>
          {Array.from({ length: 41 }, (_, i) => new Date().getFullYear() - i).map(y => <option key={y} value={y}>{y}</option>)}
         </select>
        </div>
       </div>
      </div>
      <Inp label="Original Term" value={refiOriginalTerm} onChange={setRefiOriginalTerm} prefix="" suffix="years" max={50} sm
       tip="The note's original term. With the amount and funded date, the maturity falls out." />
     </div>
    )}

    {/* What the answer buys us. */}
    {(calc.refiEffMaturity || calc.refiSolvedTerm > 0) && (
     <div style={{ ...PLAID_BOX, padding: "14px 18px", marginBottom: 14 }}>
      <div style={{ ...PLAID_MONO, marginBottom: 8 }}>That gives us</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
       <div>
        <div style={PLAID_K}>Maturity date</div>
        <div style={{ fontSize: 20, fontWeight: 700, fontFamily: FONT }}>
         {calc.refiEffMaturity ? calc.refiEffMaturity.toLocaleDateString("en-US", { month: "short", year: "numeric" }) : "—"}
        </div>
       </div>
       <div>
        <div style={PLAID_K}>Total interest remaining{calc.refiArmWorst ? " (ARM worst case)" : ""}</div>
        <div style={{ fontSize: 20, fontWeight: 700, fontFamily: FONT }}>{calc.refiGap ? "--" : fmt(calc.refiCurRemainingInt)}</div>
       </div>
      </div>
     </div>
    )}
   </>)}
  </>);
  // Second mortgage / HELOC question + branch.
  const secondLienQuestionRow = (<>
   <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", padding: "8px 0" }}>
    <span style={{ fontSize: 13, fontWeight: 500, color: T.text }}>Any second mortgage or HELOC?</span>
    <YesNoSeg T={T} value={refiSecondLien} onYes={() => setRefiSecondLien(true)} onNo={() => setRefiSecondLien(false)} />
   </div>
  </>);
  // Second-lien cells — unlock where the section originally lived.
  // One reusable cluster per junior lien (2026-08-07): CalHFA stacks are
  // routinely 1st + MyHome 2nd (1% simple, deferred — no payment) + ZIP 3rd
  // (0%, deferred). "Deferred (DPA)" kind autos the payment to $0; the payment
  // field itself is editable on every kind (0 sticks — null means auto).
  const lienCluster = ({ ord, kind, setKind, balance, setBalance, rate, setRate, plan, setPlan, pmtOverride, setPmtOverride, pmtAuto, pmt }) => (
    <>
     <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", padding: "6px 0" }}>
      <span style={{ fontSize: 13, fontWeight: 500, color: T.textSecondary }}>Which kind?</span>
      <div style={{ display: "flex", gap: 5 }}>
       {[["heloc", "HELOC"], ["closed", `Fixed ${ord}`], ["deferred", "Deferred (DPA)"]].map(([v, label]) => (
        <button key={v} type="button" onClick={() => setKind(v)}
         style={{ padding: "5px 14px", borderRadius: 9999, fontSize: 11, fontWeight: 600, fontFamily: FONT, cursor: "pointer",
          background: kind === v ? `${T.blue}22` : T.inputBg,
          border: kind === v ? `2px solid ${T.blue}` : `1px solid ${T.separator}`,
          color: kind === v ? T.blue : T.textSecondary }}>
         {label}
        </button>
       ))}
      </div>
     </div>
     <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
      <Inp label={`${ord[0].toUpperCase() + ord.slice(1)} Balance`} value={balance} onChange={setBalance} sm
       tip={kind === "heloc" ? "The drawn balance, not the credit limit."
          : kind === "deferred" ? "The payoff balance from the servicer. For CalHFA MyHome include the accrued simple interest."
          : `Remaining principal on the closed-end ${ord}.`} />
      <Inp label={`${ord[0].toUpperCase() + ord.slice(1)} Rate`} value={rate} onChange={setRate} prefix="" suffix="%" step={0.125} max={30} sm
       tip={kind === "heloc" ? "Usually prime plus a margin, so it moves. That variability is often the reason to consolidate."
          : kind === "deferred" ? "The note rate: CalHFA MyHome is 1% simple; ZIP is 0%. No payments either way."
          : `Fixed for the life of the ${ord}.`} />
     </div>
     <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, alignItems: "end" }}>
      <Inp label={`${ord[0].toUpperCase() + ord.slice(1)} Payment`} value={pmtOverride ?? Math.round(pmt * 100) / 100} onChange={setPmtOverride} suffix="/mo" sm
       tip="What the borrower actually pays monthly. Deferred DPA liens (CalHFA MyHome, ZIP) bill nothing. That's $0, and $0 sticks." />
      <div style={{ fontSize: 10, color: T.textTertiary, paddingBottom: 10, lineHeight: 1.4 }}>
       {pmtOverride == null
        ? (kind === "deferred" ? "Auto: no payment (deferred lien)." : `Auto: interest-only floor${pmtAuto > 0 ? ` (${fmt(pmtAuto)}/mo)` : ""}.`)
        : (<span onClick={() => setPmtOverride(null)} style={{ cursor: "pointer", textDecoration: "underline" }}>
           Pinned: reset to auto{kind === "deferred" ? " ($0, deferred)" : pmtAuto > 0 ? ` (${fmt(pmtAuto)}/mo)` : ""}
          </span>)}
      </div>
     </div>
     <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", padding: "6px 0" }}>
      <span style={{ fontSize: 13, fontWeight: 500, color: T.textSecondary }}>Pay it off, or subordinate it?</span>
      <div style={{ display: "flex", gap: 5 }}>
       {[["sub", "Subordinate"], ["payoff", "Pay off"]].map(([v, label]) => (
        <button key={v} type="button" onClick={() => setPlan(v)}
         style={{ padding: "5px 14px", borderRadius: 9999, fontSize: 11, fontWeight: 600, fontFamily: FONT, cursor: "pointer",
          background: plan === v ? `${T.blue}22` : T.inputBg,
          border: plan === v ? `2px solid ${T.blue}` : `1px solid ${T.separator}`,
          color: plan === v ? T.blue : T.textSecondary }}>
         {label}
        </button>
       ))}
      </div>
     </div>
    </>
  );
  const secondLienDetailNode = (<>
   {refiSecondLien && (
    <div style={{ marginLeft: 12, paddingLeft: 12, borderLeft: `2px solid ${T.blue}33`, marginBottom: 10 }}>
     {lienCluster({ ord: "second", kind: refiSecondKind, setKind: setRefiSecondKind, balance: refiSecondBalance, setBalance: setRefiSecondBalance, rate: refiSecondRate, setRate: setRefiSecondRate, plan: refiSecondPlan, setPlan: setRefiSecondPlan, pmtOverride: refiSecondPmtOverride, setPmtOverride: setRefiSecondPmtOverride, pmtAuto: calc.refiSecondPmtAuto || 0, pmt: calc.refiSecondPmt || 0 })}
     <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", padding: "8px 0" }}>
      <span style={{ fontSize: 13, fontWeight: 500, color: T.text }}>A third lien behind that?</span>
      <YesNoSeg T={T} value={refiThirdLien} onYes={() => setRefiThirdLien(true)} onNo={() => setRefiThirdLien(false)} />
     </div>
     {refiThirdLien && (
      <div style={{ marginLeft: 12, paddingLeft: 12, borderLeft: `2px solid ${T.blue}33`, marginBottom: 6 }}>
       {lienCluster({ ord: "third", kind: refiThirdKind, setKind: setRefiThirdKind, balance: refiThirdBalance, setBalance: setRefiThirdBalance, rate: refiThirdRate, setRate: setRefiThirdRate, plan: refiThirdPlan, setPlan: setRefiThirdPlan, pmtOverride: refiThirdPmtOverride, setPmtOverride: setRefiThirdPmtOverride, pmtAuto: calc.refiThirdPmtAuto || 0, pmt: calc.refiThirdPmt || 0 })}
      </div>
     )}
     {refiSecondBalance > 0 && calc.refiEffBalance > 0 && (
      <Note label="Liens · blended" color={T.blue}>
       Together that's {fmt(calc.refiEffBalance + calc.refiSecondBal + (calc.refiThirdBal || 0))} at a blended{" "}
       <strong>{calc.refiBlendedRate.toFixed(3)}%</strong>
       {refiSecondPlan === "payoff"
        ? `. Paying the ${calc.refiThirdBal > 0 ? "juniors" : "second"} off means the new first has to beat that blend, not the ${refiCurrentRate.toFixed(3)}% first alone. ${fmt(calc.refiSecondPayoffAmt + (calc.refiThirdPayoffAmt || 0))} of payoffs roll into the new loan and any payments count toward the savings.`
        : `. Subordinating leaves the ${(refiSecondRate || 0).toFixed(3)}% balance in place${refiSecondKind === "heloc" ? " and still floating." : "."}`}
       {refiHomeValue > 0 && ` CLTV ${(calc.refiCLTV * 100).toFixed(1)}%.`}
       {calc.refiLienPmtCur > 0
        ? ` Carry is about ${fmt(calc.refiLienPmtCur)}/mo${refiSecondKind === "heloc" ? " interest-only." : " minimum."}`
        : ` No monthly payments on the junior lien${calc.refiThirdBal > 0 ? "s" : ""}: the balance${calc.refiThirdBal > 0 ? "s" : ""} come${calc.refiThirdBal > 0 ? "" : "s"} due at payoff, sale, or refinance.`}
      </Note>
     )}
    </div>
   )}
  </>);
  const secondLienNode = (<>{secondLienQuestionRow}{secondLienDetailNode}</>);
  const modifiedQuestionNode = (
   <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", padding: "8px 0" }}>
    <span style={{ fontSize: 13, fontWeight: 500, color: T.text }}>Ever modified, or in forbearance since origination?</span>
    <div style={{ display: "flex", gap: 5 }}>
     {[["yes", "Yes"], ["no", "No"]].map(([v, label]) => (
      <button key={v} type="button" onClick={() => setRefiModified(v)}
       style={{ padding: "5px 14px", borderRadius: 9999, fontSize: 11, fontWeight: 600, fontFamily: FONT, cursor: "pointer",
        background: refiModified === v ? `${T.blue}22` : T.inputBg,
        border: refiModified === v ? `2px solid ${T.blue}` : `1px solid ${T.separator}`,
        color: refiModified === v ? T.blue : T.textSecondary }}>
       {label}
      </button>
     ))}
    </div>
   </div>
  );
  // Insurance effective (anniversary) date + renewal-window note.
  const insEffectiveDateNode = (<>
   {/* Insurance effective (anniversary) month — decides whether the 12-month
       premium lands in the refi's closing costs. The policy carries over on a
       refi, so it is only a cost of the refi when it renews at closing
       (Christo 2026-07-22). calc.insRenewalAtClose does the window check. */}
   {insDateInline ? (
    <MonthYear T={T} FieldLabel={FieldLabel} label="Insurance renews" short
     tip="The month your homeowner's policy renews each year. If it renews around your closing, the 12-month premium is due at closing and shows up in prepaids, otherwise you pay it on your normal schedule and it is NOT counted as a refi cost."
     value={insEffectiveDate} onChange={setInsEffectiveDate}
     years={Array.from({ length: 3 }, (_, i) => new Date().getFullYear() + 1 - i)} defaultYear={new Date().getFullYear()} />
   ) : (
   <div style={{ marginBottom: 14 }}>
    <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: T.textSecondary, marginBottom: 6, fontFamily: FONT }}>
     Insurance Effective Date
     <InfoTip tip="The month your homeowner's policy renews each year. If it renews around your closing, the 12-month premium is due at closing and shows up in prepaids, otherwise you pay it on your normal schedule and it is NOT counted as a refi cost." />
    </label>
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
     <select value={insEffectiveDate ? insEffectiveDate.slice(5, 7) : ""} onChange={e => { const m = e.target.value; if (!m) { setInsEffectiveDate(""); return; } const y = insEffectiveDate ? insEffectiveDate.slice(0, 4) : String(new Date().getFullYear()); setInsEffectiveDate(`${y}-${m}-01`); }} style={{ background: T.inputBg, borderRadius: 12, border: `1px solid ${T.inputBorder}`, padding: "12px 14px", color: insEffectiveDate ? T.text : T.textTertiary, fontSize: 15, fontWeight: 500, outline: "none", fontFamily: FONT, width: "100%" }}>
      <option value="">Month</option>
      {["January","February","March","April","May","June","July","August","September","October","November","December"].map((mo, i) => <option key={i} value={String(i+1).padStart(2,"0")}>{mo}</option>)}
     </select>
     <select value={insEffectiveDate ? insEffectiveDate.slice(0, 4) : ""} onChange={e => { const y = e.target.value; const m = insEffectiveDate ? insEffectiveDate.slice(5, 7) : "01"; if (y) setInsEffectiveDate(`${y}-${m}-01`); }} style={{ background: T.inputBg, borderRadius: 12, border: `1px solid ${T.inputBorder}`, padding: "12px 14px", color: insEffectiveDate ? T.text : T.textTertiary, fontSize: 15, fontWeight: 500, outline: "none", fontFamily: FONT, width: "100%" }}>
      <option value="">Year</option>
      {Array.from({ length: 3 }, (_, i) => new Date().getFullYear() + 1 - i).map(y => <option key={y} value={y}>{y}</option>)}
     </select>
    </div>
    {insEffectiveDate && (
     /* Escrowed = the timing question is a cash-to-close line item.
        Non-escrowed = it's a docs condition, never a collection. */
     <div style={{ fontSize: 11, fontWeight: 600, marginTop: 6, color: calc.insRenewalAtClose ? T.orange : T.green }}>
      {calc.insRenewalAtClose
       ? (calc.refiNewEscrowIns
          ? `Renews ${calc.insRenewalDays != null ? `${calc.insRenewalDays} days after closing` : "near closing"} (≤60-day window): 12-month premium (${fmt(refiAnnualIns || 0)}) collected at closing; escrow starts a fresh cycle`
          : `Renews ${calc.insRenewalDays != null ? `${calc.insRenewalDays} days after closing` : "near closing"}: escrow waived, so nothing is collected. Docs condition: paid receipt for the renewal before docs.`)
       : `Renews outside the 60-day window${calc.insRenewalDays != null ? ` (${calc.insRenewalDays} days after closing)` : ""}: premium not collected; ${calc.refiNewEscrowIns ? "funded through escrow reserves" : "borrower pays the carrier directly"}`}
     </div>
    )}
   </div>
   )}
  </>);
  // Option A's line under the row: the renewal verdict as one chip, then the
  // why-it-matters note (replaces three lines of green text, 2026-11-24).
  const insRenewalNode = (
   <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: -4, marginBottom: 14 }}>
    {insEffectiveDate && (() => {
     const days = calc.insRenewalDays != null ? `${calc.insRenewalDays} days after closing` : "near closing";
     const warn = calc.insRenewalAtClose;
     const text = warn
      ? (calc.refiNewEscrowIns ? `Renews ${days}: 12-month premium (${fmt(refiAnnualIns || 0)}) collected at closing` : `Renews ${days}: paid renewal receipt needed before docs`)
      : `Renews ${days}: not collected at closing`;
     return (
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12, fontWeight: 600, padding: "5px 11px", borderRadius: 9999, fontFamily: FONT,
       background: warn ? `${T.orange}18` : `${T.green}16`, color: warn ? T.orange : T.green }}>
       {warn ? "!" : "✓"} {text}
      </span>
     );
    })()}
    <span style={{ fontSize: 12, color: T.textTertiary, fontFamily: FONT }}>
     {(refiAnnualTax > 0 || refiAnnualIns > 0) ? `Tax ${fmt(refiAnnualTax / 12)} + insurance ${fmt(refiAnnualIns / 12)}. ` : ""}Not in the mortgage payment, but counted in the true monthly cost and DTI.
    </span>
   </div>
  );
  // Closing-month payment — a Yes/No like the rest of the cluster, AUTO from
  // the calendar (grace-day rule) until the LO overrides; ↺ returns to auto
  // (Christo 2026-08-04 — was a switch stranded below the receipt).
  const refiMiNode = (
   <Inp label={refiCurrentMIEstimated ? "PMI / MIP (estimated)" : "PMI / MIP"} value={refiCurrentMI} onChange={(v) => { setRefiCurrentMI(v); setRefiCurrentMIEstimated(false); }}
    tip={refiCurrentMIEstimated ? "Estimated from the loan amount, the value at funding and the credit score. Replace it with the Mortgage Insurance line on the statement, or zero if there is none (lender-paid or already cancelled)." : calc.refiFromStatement ? "The Mortgage Insurance line in Explanation of Amount Due. Zero if there is none." : "Monthly mortgage insurance on the current loan, if any. Estimate it if unknown (FHA loans from the original amount, conventional from the LTV at closing)."} />
  );
  /* ── Payment receipt (Christo 2026-07-28) ──
       Mirrors the statement's "Explanation of Amount Due" so the LO reads down
       one column and down the other. The bolded Regular Monthly Payment is
       Principal + Interest + Escrow (+ MI) — P&I alone stops matching the
       moment there's mortgage insurance or an impound. */
  const refiReceiptNode = calc.refiPaymentTotal > 0 && (
    <div style={{ background: T.inputBg, border: `1px solid ${T.separator}`, borderRadius: 12, padding: "12px 14px", marginBottom: 12 }}>
     <div style={{ fontSize: 10, fontWeight: 600, color: T.textTertiary, fontFamily: MONO, letterSpacing: 1.2, textTransform: "uppercase", marginBottom: 8 }}>
      Regular Monthly Payment
     </div>
     {calc.refiPaymentRows.map((r, i) => (
      <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: 12, fontSize: 13, padding: "3px 0", color: T.textSecondary }}>
       <span>{r.label}</span>
       <span style={{ color: T.text, fontWeight: 600, fontFamily: FONT }}>{money2(r.amt)}</span>
      </div>
     ))}
     <div style={{ display: "flex", justifyContent: "space-between", gap: 12, marginTop: 8, paddingTop: 8, borderTop: `1px solid ${T.separator}`, fontSize: 15, fontWeight: 700 }}>
      <span>Total</span>
      <span style={{ fontFamily: FONT }}>{money2(calc.refiPaymentTotal)}</span>
     </div>
     <div style={{ fontSize: 11, color: T.textTertiary, marginTop: 8, lineHeight: 1.5 }}>
      Compare against the bolded Regular Monthly Payment on the statement.
      {(refiCurrentMI > 0 || calc.refiCurEscrowMo > 0)
       ? ` Principal and interest alone come to ${fmt(calc.refiEffPI)}: the rest rides along with the payment but doesn't pay the loan down.`
       : " Nothing is impounded and there's no mortgage insurance, so this is principal and interest alone."}
     </div>
    </div>
   );
  const closingPmtQuestionNode = (refiCurrentBalance > 0 && calc.refiMonthsToClose >= 1) ? (
   <div style={{ padding: "8px 0" }}>
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
     <span style={{ fontSize: 15, fontWeight: 700, color: T.text, letterSpacing: "-0.01em", display: "inline-flex", alignItems: "center", gap: 6 }}>
      {["January","February","March","April","May","June","July","August","September","October","November","December"][(closingMonth - 1 + 12) % 12]} payment made before closing?
      {refiClosingPmtOverride == null && <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: 1, color: T.blue, background: `${T.blue}14`, border: `1px solid ${T.blue}30`, borderRadius: 9999, padding: "1px 6px" }}>AUTO</span>}
     </span>
     <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
      {/* Same YesNoSeg as every other cluster row (Christo 2026-08-04). */}
      <YesNoSeg T={T} value={calc.refiAssumeClosingPmt} onYes={() => setRefiClosingPmtOverride(true)} onNo={() => setRefiClosingPmtOverride(false)} />
      {refiClosingPmtOverride != null && (
       <button type="button" onClick={() => setRefiClosingPmtOverride(null)} title="Back to auto" style={{ background: "none", border: "none", color: T.blue, fontSize: 11, fontWeight: 600, cursor: "pointer", padding: 0, fontFamily: FONT }}>↺</button>
      )}
     </div>
    </div>
    <div style={{ fontSize: 11, color: T.textTertiary, marginTop: 2, lineHeight: 1.5 }}>
     {calc.refiAssumeClosingPmt
      ? `Closing after the ${calc.refiGraceDay}th: this payment is due first, so we assume it's made. Payoff accrues ${calc.refiPayoffDays} days from ${calc.refiPayoffEffLabel}.`
      : `Closing on/before the ${calc.refiGraceDay}th grace day: still within the window, so we don't assume it yet.`}
    </div>
   </div>
  ) : null;
  // Prepayment penalty — one of the cluster questions.
  const prepayQuestionNode = (<>
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", padding: "8px 0" }}>
     <span style={{ fontSize: 13, fontWeight: 500, color: T.text }}>Prepayment penalty?</span>
     <div style={{ display: "flex", gap: 5 }}>
      {[["yes", "Yes"], ["no", "No"]].map(([v, label]) => (
       <button key={v} type="button" onClick={() => setRefiPrepayPenalty(v)}
        style={{ padding: "5px 14px", borderRadius: 9999, fontSize: 11, fontWeight: 600, fontFamily: FONT, cursor: "pointer",
         background: refiPrepayPenalty === v ? `${T.blue}22` : T.inputBg,
         border: refiPrepayPenalty === v ? `2px solid ${T.blue}` : `1px solid ${T.separator}`,
         color: refiPrepayPenalty === v ? T.blue : T.textSecondary }}>
        {label}
       </button>
      ))}
     </div>
    </div>
  </>);
  // VA Residual Income: VA loans only; on by default, No hides it (2026-09-13).
  // It sits at the foot of whichever column is shorter.
  const vaRow = loanType === "VA" ? (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 14px", borderTop: `1px solid ${T.separator}`, transition: "background 0.2s" }}>
     <div>
      <div style={{ fontSize: 12, fontWeight: 600, color: T.text }}>VA Residual Income?</div>
      <div style={{ fontSize: 10, color: T.textTertiary, marginTop: 1 }}>Balance available for family support vs the VA regional table</div>
     </div>
     <YesNoSeg
      T={T}
      value={showVaResidual !== false}
      onYes={() => { setShowVaResidual(true); }}
      onNo={() => { setShowVaResidual(false); }}
     />
    </div>
  ) : null;
  const prop19Row = propertyState === "California" && !isRefi;
  // Modules — full-width toggles with descriptions. Purchase only.
  const modulesCard = !isRefi && (
   <div data-field="modules" className={isPulse("modules")} style={{ marginTop: isDesktop || modulesOnly ? 0 : 10, background: T.card, borderRadius: 14, border: `1px solid ${T.separator}`, overflow: "hidden", transition: "all 0.3s", ...(modulesOnly ? {} : isDesktop ? { flex: 1, display: "flex", flexDirection: "column" } : {}) }}>
    {!modulesOnly && <div style={{ padding: "8px 14px 4px", fontSize: 12, fontWeight: 700, color: T.text }}>Modules</div>}
    {/* Standalone (Overview) on desktop: two columns of toggles so a
        full-width row doesn't strand the Yes/No far from its label. */}
    {/* marginTop -1 tucks the first rows' borderTop under the card edge
        (no "Modules" title above them here). */}
    {/* Two columns, each read top to bottom (Chris 2026-12-07). Left is
        about the buyer and what they own: first home, other properties,
        selling, Prop 19. Right is the analysis to add: rent vs buy, the down
        payment, rate and points, investor numbers. A phone stacks left over
        right, so the order holds. */}
    <div style={modulesOnly ? { marginTop: -1, ...(isDesktop ? { display: "grid", gridTemplateColumns: "1fr 1fr", columnGap: 24 } : {}) } : {}}>
    <div>
    {/* First-Time Homebuyer — Yes/No (purchase only). Yes answers No to
        "Own other properties?", "Selling a home too?" and "California Prop
        19?", and a Yes to any of those answers No here (Chris 2026-12-07): a
        first-time buyer owns nothing to list, sell or carry a tax base from.
        The rule is lib/firstHome.js, applied by the shell's setters. */}
    {!isRefi && (
    <div data-field="fthb" className={isPulse("fthb")} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 14px", borderTop: `1px solid ${T.separator}`, transition: "background 0.2s" }}>
     <div>
      <div style={{ fontSize: 12, fontWeight: 600, color: T.text }}>Buying your first home?</div>
      <div style={{ fontSize: 10, color: T.textTertiary, marginTop: 1 }}>{firstTimeBuyer === true
        ? (calc?.threePctPath === "fthb" ? "FTHB unlocked: 3% down conventional, no income limit" : "FTHB: 3% down needs a conforming (not high-balance) primary purchase")
        : calc?.threePctPath === "homeready" ? "3% down via HomeReady: income under 80% of area median" : "Unlocks first-time buyer loan programs"}</div>
     </div>
     <YesNoSeg
      T={T}
      value={firstTimeBuyer}
      onYes={() => { setFirstTimeBuyer(true); markTouched("fthb"); }}
      onNo={() => { setFirstTimeBuyer(false); markTouched("fthb"); }}
     />
    </div>
    )}
    {/* CalHFA down payment assistance: California purchases (Chris
        2026-12-16). Under the first-home row: a first-time buyer is who it
        is for. */}
    {!isRefi && props.setDpaOn && props.dpaOffered && (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 14px", borderTop: `1px solid ${T.separator}`, transition: "background 0.2s" }}>
     <div>
      <div style={{ fontSize: 12, fontWeight: 600, color: T.text }}>Down payment help (CalHFA)?</div>
      <div style={{ fontSize: 10, color: firstTimeBuyer === true && !props.dpaOn ? T.blue : T.textTertiary, marginTop: 1 }}>{firstTimeBuyer === true && !props.dpaOn ? "First-time buyer in California: MyHome, ZIP and MyAccess may fit" : "Adds MyHome, ZIP and MyAccess, with CalHFA's rates of the day"}</div>
     </div>
     <YesNoSeg
      T={T}
      value={!!props.dpaOn}
      onYes={() => { props.setDpaOn(true); }}
      onNo={() => { props.setDpaOn(false); }}
     />
    </div>
    )}
    {/* Own Properties */}
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 14px", borderTop: `1px solid ${T.separator}`, transition: "background 0.2s" }}>
     <div>
      <div style={{ fontSize: 12, fontWeight: 600, color: T.text }}>Own other properties?</div>
      <div style={{ fontSize: 10, color: T.textTertiary, marginTop: 1 }}>Adds the Real Estate Owned (REO) section</div>
     </div>
     <YesNoSeg
      T={T}
      value={ownsProperties}
      onYes={() => { setOwnsProperties(true); }}
      onNo={() => { setOwnsProperties(false); }}
     />
    </div>
    {/* Selling a Property */}
    {!isRefi && (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 14px", borderTop: `1px solid ${T.separator}`, transition: "background 0.2s" }}>
     <div>
      <div style={{ fontSize: 12, fontWeight: 600, color: T.text }}>Selling a home too?</div>
      <div style={{ fontSize: 10, color: T.textTertiary, marginTop: 1 }}>Adds the Seller Net Sheet</div>
     </div>
     <YesNoSeg
      T={T}
      value={hasSellProperty}
      onYes={() => { setHasSellProperty(true); }}
      onNo={() => { setHasSellProperty(false); }}
     />
    </div>
    )}
    {/* California Prop 19 Transfer — CA purchases only */}
    {propertyState === "California" && !isRefi && (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 14px", borderTop: `1px solid ${T.separator}`, transition: "background 0.2s" }}>
     <div>
      <div style={{ fontSize: 12, fontWeight: 600, color: T.text }}>California Prop 19?</div>
      <div style={{ fontSize: 10, color: T.textTertiary, marginTop: 1 }}>Transfer your property tax base (55+, disabled, or disaster)</div>
     </div>
     <YesNoSeg
      T={T}
      value={showProp19}
      onYes={() => { setShowProp19(true); }}
      onNo={() => { setShowProp19(false); }}
     />
    </div>
    )}
    {!prop19Row && vaRow}
    </div>
    <div>
    {/* Buy vs Rent — NEW MODULE */}
    {!isRefi && (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 14px", borderTop: `1px solid ${T.separator}`, transition: "background 0.2s" }}>
     <div>
      <div style={{ fontSize: 12, fontWeight: 600, color: T.text }}>Compare renting vs buying?</div>
      <div style={{ fontSize: 10, color: T.textTertiary, marginTop: 1 }}>Adds the Rent vs Buy wealth comparison</div>
     </div>
     <YesNoSeg
      T={T}
      value={showRentVsBuy}
      onYes={() => { setShowRentVsBuy(true); }}
      onNo={() => { setShowRentVsBuy(false); }}
     />
    </div>
    )}
    {/* Down Payment Optimizer: purchases (2026-12-06) */}
    {!isRefi && props.setDownOptOn && (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 14px", borderTop: `1px solid ${T.separator}`, transition: "background 0.2s" }}>
     <div>
      <div style={{ fontSize: 12, fontWeight: 600, color: T.text }}>Down payment, or keep it invested?</div>
      <div style={{ fontSize: 10, color: T.textTertiary, marginTop: 1 }}>Adds the Down Payment Optimizer</div>
     </div>
     <YesNoSeg
      T={T}
      value={!!props.downOptOn}
      onYes={() => { props.setDownOptOn(true); }}
      onNo={() => { props.setDownOptOn(false); }}
     />
    </div>
    )}
    {/* Rate & Points Breakeven — any loan, purchase or refi (2026-09-11) */}
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 14px", borderTop: `1px solid ${T.separator}`, transition: "background 0.2s" }}>
     <div>
      <div style={{ fontSize: 12, fontWeight: 600, color: T.text }}>Rate &amp; Points Breakeven?</div>
      <div style={{ fontSize: 10, color: T.textTertiary, marginTop: 1 }}>Price the rate-sheet ladder: buy down, credit, or par</div>
     </div>
     <YesNoSeg
      T={T}
      value={!!showRateLadder}
      onYes={() => { setShowRateLadder(true); }}
      onNo={() => { setShowRateLadder(false); }}
     />
    </div>
    {/* Investment Analysis */}
    {!isRefi && (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 14px", borderTop: `1px solid ${T.separator}`, transition: "background 0.2s" }}>
     <div>
      <div style={{ fontSize: 12, fontWeight: 600, color: T.text }}>Run the investor numbers?</div>
      <div style={{ fontSize: 10, color: T.textTertiary, marginTop: 1 }}>Adds cash flow, cap rate and ROI</div>
     </div>
     <YesNoSeg
      T={T}
      value={showInvestor}
      onYes={() => { setShowInvestor(true); }}
      onNo={() => { setShowInvestor(false); }}
     />
    </div>
    )}
    {prop19Row && vaRow}
    </div>
    </div>{/* end toggle grid */}
    <div style={{ padding: "4px 14px 12px" }}>
     <ClusterContinue stepId="modules" />
    </div>
   </div>
  );
  if (modulesOnly) return modulesCard || null;

  return (<>
 {!hideHero && (
  <div style={{ marginTop: 12 }}>
   <Hero value={isRefi === null ? "New Loan" : isRefi ? "Refinance" : "Purchase"} label="Loan Setup" color={T.blue} sub={scenarioName} />
  </div>
 )}

 {/* Build Mode progress house removed here — the page-level Construction
    House at the top of the tab (MortgageBlueprint.jsx) is the single
    source of truth. This embedded copy double-rendered on Overview. */}

 {/* Compare hint: solid card like every other note (Christo 2026-10-12: no see-through alerts). */}
 {showCompareHint && scenarioList.length > 1 && (
  <Note label="Compare · ready" color={T.green} title="Compare tab available" style={{ marginTop: 0, marginBottom: 12 }}
   onDismiss={() => setShowCompareHint(false)}
   action={<button onClick={() => { setTab("compare"); setShowCompareHint(false); }} style={{ flexShrink: 0, background: T.green, color: "#FFF", border: "none", borderRadius: 9999, padding: "7px 14px", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: FONT }}>Compare</button>}>
   You have {scenarioList.length} loan options. View them side-by-side.
  </Note>
 )}

 {/* ── Quick Start strip — desktop purchase on the Overview (Christo
     2026-10-21: "a lot of white space… condense that down to 50%").
     Experience, Transaction, ZIP and FICO sit on one row under mono
     overlines, the way the Price / Down / Cash / Payment strip reads. The
     county moves to the city's hover title and the FICO minimum shrinks
     into the FICO label; REQUIRED rides on the Quick Start banner.
     Refi (Christo 2026-10-21: "now do it with refis") swaps Location for
     Refi Purpose on row one, and adds a second row for what a refi has that
     a purchase doesn't: the subject address, Home Value and the 3-Point
     test. Purpose explanations move into the overline's info tip. ── */}
 {quickStrip && (() => {
  const overline = { fontSize: 10, fontWeight: 600, fontFamily: MONO, letterSpacing: "0.15em", textTransform: "uppercase", color: T.textTertiary, marginBottom: 7, height: 18, display: "flex", alignItems: "center", whiteSpace: "nowrap" };
  const cell = (first) => ({ padding: "0 14px", minWidth: 0, borderLeft: first ? "none" : `1px solid ${T.separator}`, borderRadius: 0, transition: "all 0.3s" });
  const numInput = { height: 36, background: T.inputBg, borderRadius: 10, border: `1px solid ${T.inputBorder}`, color: T.text, fontSize: 15, fontWeight: 600, fontFamily: FONT, outline: "none", textAlign: "center", fontVariantNumeric: "tabular-nums", flex: "none", padding: 0 };
  const zipOk = propertyZip && propertyZip.length === 5;
  const ficoMeets = creditScore >= calc.ficoMin;
  // Info tip inside a mono-caps overline: reset the caps so the "i" and its popup read normally.
  const tip = text => <span style={{ display: "inline-flex", textTransform: "none", letterSpacing: "normal", fontFamily: FONT, fontWeight: 400 }}><InfoTip text={text} /></span>;
  // Small right-aligned text button inside an overline (the purchase address switch).
  const stripLink = (label, onClick, title) => (
   <button type="button" onClick={onClick} title={title}
    style={{ marginLeft: "auto", background: "none", border: "none", padding: "0 0 0 8px", cursor: "pointer", fontFamily: FONT, letterSpacing: 0, textTransform: "none", fontSize: 11, fontWeight: 600, color: T.blue }}>
    {label}
   </button>
  );
  // The Map button (Chris 2026-12-04): "it was on Main Street, I don't know the
  // number". Opens PricePoint's map of the homes for sale in this ZIP's market
  // beside the Blueprint; picking one fills the address. The shell passes the
  // opener only where PricePoint has homes (props.onOpenHomeMap).
  const mapBtn = props.onOpenHomeMap ? (
   <button type="button" onClick={props.onOpenHomeMap} title="Find the home on a map of what is for sale here" aria-label="Find the home on the map"
    style={{ flexShrink: 0, display: "inline-flex", alignItems: "center", gap: 6, height: 36, padding: "0 13px", borderRadius: 9999, border: "none", background: T.cta || T.blue, color: "#fff", fontFamily: FONT, fontSize: 12, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" }}>
    <Icon name="map" size={14} /> Map
   </button>
  ) : props.onRequestCity ? (
   // No homes for sale on the map here yet: ask for the city instead. The
   // email line opens under the field (cityReqLine).
   props.cityRequested
    ? <span role="status" style={{ flexShrink: 0, display: "inline-flex", alignItems: "center", gap: 5, height: 36, fontFamily: FONT, fontSize: 12, fontWeight: 600, color: T.textSecondary, whiteSpace: "nowrap" }}>
       <span style={{ color: T.green, fontWeight: 700 }}>✓</span> Map requested
      </span>
    : <button type="button" onClick={() => { setCityReqOpen(o => !o); setCityReqErr(""); if (!cityReqEmail) setCityReqEmail(props.cityRequestEmail || ""); }} aria-expanded={cityReqOpen}
       title={`The map of homes for sale is not open in ${city || "this city"} yet. Ask for it: a new city usually opens in 24 to 48 hours.`}
       style={{ flexShrink: 0, display: "inline-flex", alignItems: "center", gap: 6, height: 36, padding: "0 12px", borderRadius: 9999, border: `1px solid ${T.blue}55`, background: "none", color: T.blue, fontFamily: FONT, fontSize: 12, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" }}>
       <Icon name="map" size={14} /> Request this city
      </button>
  ) : null;
  const submitCityReq = async () => {
   if (cityReqBusy) return;
   if (!looksLikeEmail(cityReqEmail)) { setCityReqErr("Enter the email to tell when it opens."); return; }
   setCityReqBusy(true); setCityReqErr("");
   const ok = await props.onRequestCity(cityReqEmail);
   setCityReqBusy(false);
   if (ok) setCityReqOpen(false); else setCityReqErr("That did not go through. Try again in a minute.");
  };
  const cityReqLine = !props.onRequestCity ? null : props.cityRequested ? (
   <div role="status" style={{ fontSize: 11, color: T.textSecondary, marginTop: 6, lineHeight: 1.45, fontFamily: FONT }}>
    {city || "This city"} is requested. A new city usually opens in 24 to 48 hours, and we will email you when the map is ready.
   </div>
  ) : cityReqOpen ? (
   <div style={{ marginTop: 8 }}>
    <div style={{ fontSize: 11, color: T.textSecondary, lineHeight: 1.45, marginBottom: 6, fontFamily: FONT }}>
     The map of homes for sale is not open in {city || "this city"} yet. Ask for it: a new city usually opens in 24 to 48 hours, and we email you when it is ready.
    </div>
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
     <input type="email" inputMode="email" autoComplete="email" aria-label="Email to tell when the city opens" placeholder="you@email.com"
      value={cityReqEmail} onChange={e => { setCityReqEmail(e.target.value); setCityReqErr(""); }} onKeyDown={e => { if (e.key === "Enter") submitCityReq(); }}
      style={{ ...numInput, flex: 1, minWidth: 0, width: "auto", height: 36, textAlign: "left" }} />
     <button type="button" onClick={submitCityReq} disabled={cityReqBusy}
      style={{ flexShrink: 0, height: 36, padding: "0 14px", borderRadius: 9999, border: "none", background: T.cta || T.blue, color: "#fff", fontFamily: FONT, fontSize: 12, fontWeight: 700, cursor: cityReqBusy ? "default" : "pointer", opacity: cityReqBusy ? 0.6 : 1, whiteSpace: "nowrap" }}>
      {cityReqBusy ? "Sending" : "Request"}
     </button>
    </div>
    {cityReqErr && <div role="alert" style={{ fontSize: 11, color: T.orange, fontWeight: 600, marginTop: 5, fontFamily: FONT }}>{cityReqErr}</div>}
   </div>
  ) : null;
  // Refi puts the 3-Point test on row one and FICO beside Home Value on row
  // two (Christo 2026-10-21), so FICO renders at either row's control height.
  // compact: purchase with an address hands FICO's width to the address, so
  // the meets-minimum note drops the loan type ("✓ 620+").
  const ficoCell = (h, compact = false) => (
   <div data-field="fico-input" className={isPulse("fico-input")} style={cell(false)}>
    <div style={overline}>
     Middle FICO
     {tip("Your credit score (FICO is the most common kind, 300–850). Not sure? Use the score from your bank or card app.\n\nLenders pull all three credit bureaus (Equifax, Experian, TransUnion), take the middle of your three scores, and use the lowest middle score if there's more than one borrower.")}
     {creditScore > 0 && (
      <span style={{ marginLeft: "auto", paddingLeft: 8, fontFamily: FONT, letterSpacing: 0, textTransform: "none", fontSize: 11, fontWeight: 600, color: ficoMeets ? T.green : T.red }}>
       {ficoMeets ? (compact ? `✓ ${calc.ficoMin}+` : `✓ ${calc.loanTypeName || loanType} ${calc.ficoMin}+`) : (compact ? `${calc.ficoMin - creditScore} short` : `${calc.ficoMin - creditScore} pts short of ${calc.ficoMin}+`)}
      </span>
     )}
    </div>
    <div style={{ display: "flex", alignItems: "center", gap: 10, height: h }}>
     <input type="text" inputMode="numeric" aria-label="Middle FICO score" placeholder="750"
      value={creditScore === 0 ? "" : creditScore}
      onChange={e => { const v = e.target.value.replace(/\D/g, ""); if (v === "") { setCreditScore(0); return; } setCreditScore(Math.min(parseInt(v, 10), 850)); }}
      onBlur={() => {
        if (creditScore > 0 && creditScore < 300) { setCreditScore(300); markTouched("fico-input-done"); }
        else if (creditScore >= 300) markTouched("fico-input-done");
      }}
      style={{ ...numInput, width: 64, height: h }} />
     <input type="range" min={300} max={850} step={5} value={creditScore || 650} aria-label="Middle FICO score slider"
      onChange={e => setCreditScore(parseInt(e.target.value, 10))}
      onMouseUp={() => markTouched("fico-input-done")} onTouchEnd={() => markTouched("fico-input-done")}
      style={{ flex: 1, minWidth: 0, height: 5, appearance: "none", WebkitAppearance: "none", background: `linear-gradient(to right, ${T.red} 0%, ${T.orange} 30%, ${T.green} 70%, ${T.green} 100%)`, borderRadius: 3, outline: "none", cursor: "pointer", accentColor: T.blue }} />
    </div>
   </div>
  );
  // A standalone HELOC keeps the first mortgage: no rate-drop test to run.
  const threePtCell = loanType === "HELOC" ? null : (
   <div style={cell(false)}>
    <div style={overline}>3-Point Refi Test{tip("Shows the rate-drop, breakeven & payoff-acceleration test tab.")}</div>
    <PillSeg T={T} Icon={Icon} ariaLabel="3-Point Refi Test" value={showRefi3 === true ? "yes" : showRefi3 === false ? "no" : null}
     options={[{ key: "yes", label: "Yes" }, { key: "no", label: "No" }]}
     onPick={k => setShowRefi3(k === "yes")} />
   </div>
  );
  const purchaseAddr = !isRefi && showAddress;
  // The address typeahead + county line. Purchase: it takes the ZIP cell's
  // place on row one (Christo 2026-11-29: "the ZIP code portion turns into the
  // property address… in one line"). Refi: row two, as before.
  const addressCellBody = (
   <>
    <div style={overline}>
     Property Address
     {/* Purchase: the county sits in the header beside Still shopping, so the
         cell has no line under the address (Christo 2026-11-29). State and ZIP
         are already in the address itself. */}
     {!isRefi && (
      <span style={{ marginLeft: "auto", display: "inline-flex", alignItems: "baseline", minWidth: 0, gap: 10 }}>
       {zipOk && propertyCounty && (
        <span title={`${propertyCounty} County sets the loan limit and tax rate`} style={{ fontFamily: FONT, letterSpacing: 0, textTransform: "none", fontSize: 11, fontWeight: 600, color: T.textSecondary, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>
         <span style={{ color: T.green, fontWeight: 700 }}>✓</span> {propertyCounty} County
        </span>
       )}
       {stripLink("Still shopping", () => pickPropertyMode("tbd"), "Back to ZIP only: the address is kept, and the worksheet says TBD")}
      </span>
     )}
    </div>
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
     <div style={{ flex: 1, minWidth: 0 }}>
      <AddressAutocomplete compact value={addressInput || propertyAddress || ""} onChange={onAddressChange} onSelect={onAddressSelect} placeholder="Start typing the property address..." />
     </div>
     {/* Fallback: address picked (or typed) but no ZIP came with it. */}
     {(addressInput || propertyAddress) && !zipOk && (
      <input type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="postal-code" aria-label="Property ZIP code" placeholder="ZIP"
       value={propertyZip || ""} onChange={e => onZipChange(e.target.value)}
       style={{ ...numInput, width: 76, height: 42 }} />
     )}
     {!isRefi && mapBtn}
    </div>
    {/* The county drives the loan limit and tax rate, so it stays visible;
        it goes orange when it can't be resolved (a wrong county is a wrong limit). */}
    {zipOk && (
     propertyCounty
      ? isRefi && <div title={`${propertyCounty} County sets the loan limit and tax rate`} style={{ fontSize: 11, color: T.textTertiary, marginTop: 6, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
         <span style={{ color: T.green, fontWeight: 700 }}>✓</span> <strong style={{ color: T.textSecondary }}>{propertyCounty} County</strong>: sets the loan limit and tax rate
        </div>
      : <div style={{ fontSize: 11, color: T.orange, fontWeight: 600, marginTop: 6, lineHeight: 1.4 }}>
         County couldn't be resolved from {propertyZip}: loan limit and tax rate fall back to state defaults. Confirm it before quoting.
        </div>
    )}
    {zipMovedNote}
    {!isRefi && cityReqLine}
   </>
  );
  return (
   <div className="qs-strip">
   <Card pad="12px 6px">
    <div className={purchaseAddr ? "qs-strip-grid qs-strip-addr" : "qs-strip-grid"}>
    <div data-field="experience-level" className={isPulse("experience-level")} style={cell(true)}>
     <div style={overline}>Experience</div>
     {/* No level picked yet: the guided ring pulses on the choice itself. */}
     <PillSeg T={T} Icon={Icon} ariaLabel="Experience level" value={skillLevel} className={skillLevel ? undefined : "pulse-next"}
      options={["standard", "guided"].filter(k => SKILL_PRESETS[k]).map(k => ({ key: k, label: SKILL_PRESETS[k].label, icon: SKILL_PRESETS[k].icon }))}
      onPick={key => { if (skillLevel !== key && onToggleSkillLevel) onToggleSkillLevel(key); }} />
    </div>
    <div data-field="transaction-type" className={isPulse("transaction-type")} style={cell(false)}>
     <div style={overline}>Transaction</div>
     {/* isRefi null reads as Purchase, same as the full cards. */}
     <PillSeg T={T} Icon={Icon} ariaLabel="Transaction type" value={isRefi ? "refi" : "purchase"}
      options={[{ key: "purchase", label: "Purchase" }, { key: "refi", label: "Refinance" }]}
      onPick={key => { setIsRefi(key === "refi"); markTouched("transaction-type-done"); }} />
    </div>
    {isRefi ? (
    <div data-field="refi-purpose" className={isPulse("refi-purpose")} style={cell(false)}>
     <div style={overline}>Refi Purpose{tip("Rate/Term: lower your rate, shorten your term, or both. Up to 1% of the new loan amount back in cash; above that it reclassifies as cash-out.\n\nCash-Out: pull equity as cash, or pay off non-mortgage debt through the refi. Typically requires ≤80% LTV and may carry a slightly higher rate.")}</div>
     <PillSeg T={T} Icon={Icon} ariaLabel="Refi purpose" value={refiPurpose}
      options={[{ key: "Rate/Term", label: "Rate/Term" }, { key: "Cash-Out", label: "Cash-Out" }]}
      onPick={p => { setRefiPurpose(p); markTouched("refi-purpose"); }} />
    </div>
    ) : purchaseAddr ? (
    <div data-field="zip-code" className={isPulse("zip-code")} onBlur={() => { if (zipOk) markTouched("zip-code-done"); }} style={cell(false)}>
     {addressCellBody}
    </div>
    ) : (
    <div data-field="zip-code" className={isPulse("zip-code")} onBlur={() => { if (zipOk) markTouched("zip-code-done"); }} style={cell(false)}>
     <div style={overline}>
      ZIP Code
      {/* The strip's Shopping / Have an address switch: this link swaps the
          ZIP cell for the address cell ("Still shopping" swaps it back). */}
      {stripLink("+ Address", () => pickPropertyMode("address"), "Enter the property address")}
     </div>
     <div style={{ display: "flex", alignItems: "center", gap: 8, height: 36 }}>
      <input type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="postal-code" aria-label="Property ZIP code" placeholder="94501"
       value={propertyZip || ""}
       onChange={e => onZipChange(e.target.value)}
       style={{ ...numInput, width: 76 }} />
      {zipKnown && (city || propertyCounty || propertyState) && (
       <div title={[propertyCounty && `${propertyCounty} County`, propertyState].filter(Boolean).join(", ")}
        style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0, fontSize: 13, color: T.text, fontFamily: FONT }}>
        <span style={{ color: T.green, fontWeight: 700 }}>✓</span>
        <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
         {city || propertyCounty || ""}{(city || propertyCounty) ? ", " : ""}{STATE_ABBR_LOCAL[propertyState] || propertyState || "—"}
        </span>
       </div>
      )}
      {zipOk && (!zipKnown || (!city && !propertyCounty)) && (
       <span style={{ fontSize: 12, fontWeight: 600, color: T.orange, whiteSpace: "nowrap" }}>ZIP not in lookup</span>
      )}
      {mapBtn && <span style={{ marginLeft: "auto", display: "inline-flex" }}>{mapBtn}</span>}
     </div>
     {zipLettersHint}
     {cityReqLine}
    </div>
    )}
    {isRefi ? threePtCell : ficoCell(36, purchaseAddr)}
    </div>
    {/* Refi row two. The address spans the first two columns so Home Value
        and FICO line up under Purpose and the 3-Point test. */}
    {isRefi && (
    <div className="qs-strip-grid qs-strip-row2" style={{ borderTop: `1px solid ${T.separator}`, marginTop: 12, paddingTop: 12 }}>
     <div data-field="zip-code" className={isPulse("zip-code")} onBlur={() => { if (zipOk) markTouched("zip-code-done"); }} style={{ ...cell(true), gridColumn: "span 2" }}>
      {addressCellBody}
     </div>
     <div style={cell(false)}>
      <div style={overline}>Home Value{tip("Current estimated market value. Sets your LTV and equity position.")}</div>
      {/* Inp brings its own 6px bottom margin; the cell supplies spacing here. */}
      <div style={{ marginBottom: -6 }}><Inp value={salesPrice} onChange={setSalesPrice} max={100000000} sm /></div>
     </div>
     {ficoCell(42)}
    </div>
    )}
   </Card>
   </div>
  );
 })()}

 {/* ── Quick Start — 2-column on desktop, columns stretch to equal height ── */}
 {/* Card edges line up across the two columns (Christo 2026-09-23): the
     first card in each column has no top margin, the last has no bottom
     margin, and the grid's own marginBottom supplies the space below. */}
 {!quickStrip && <div style={isDesktop ? { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, alignItems: "stretch", marginBottom: 12 } : {}}>

  {/* ── LEFT COLUMN: Profile & Location — stretches to match right column ── */}
  <div style={isDesktop ? { display: "flex", flexDirection: "column" } : {}}>
   {/* Phones (Christo 2026-10-01: Quick Start should fit one screen with the
       Monthly Payment bar showing): tighter card, no inner header (the banner
       already says Quick Start), one-line label + switch rows. */}
   <QsCard {...qsCardProps}>
    {/* On the Overview the banner above already says Quick Start and carries REQUIRED. */}
    {isDesktop && !hideModules && <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 10 }}>
     <div style={{ fontSize: 14 }}></div>
     <div style={{ fontSize: 14, fontWeight: 700, color: T.text }}>Quick Start</div>
     <div style={{ fontSize: 9, fontWeight: 600, color: T.green, background: `${T.green}15`, padding: "2px 6px", borderRadius: 5, marginLeft: "auto" }}>REQUIRED</div>
    </div>}

    {/* 1) Experience Level (the banner's Guided pill in the one-card layout) */}
    {!qsOne && <div data-field="experience-level" className={isPulse("experience-level")} style={{ marginBottom: isDesktop ? 10 : 8, borderRadius: 14, transition: "all 0.3s", ...(isDesktop ? {} : { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }) }}>
     <div style={{ fontSize: 12, fontWeight: 600, color: T.textSecondary, marginBottom: isDesktop ? 6 : 0, display: "flex", alignItems: "center", gap: 6 }}>
      Experience Level
     </div>
     {/* Standard sits on the LEFT (Christo 2026-07-21) — Standard + Purchase is
         the everyday combination, so both defaults line up on the left edge and
         the common path is a straight read down. Explicit order rather than
         reordering SKILL_PRESETS, so the welcome modal keeps leading with
         Guided for first-time visitors. */}
     {/* No level picked yet: the guided ring pulses around the pair (it
         replaced a dashed "Select your experience level" box, Christo 2026-10-21). */}
     <div className={skillLevel ? undefined : "pulse-next"} style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, ...(isDesktop ? {} : { width: "62%" }) }}>
      {["standard", "guided"].filter(k => SKILL_PRESETS[k]).map(key => [key, SKILL_PRESETS[key]]).map(([key, preset]) => (
       <button key={key} onClick={() => { if (skillLevel !== key && onToggleSkillLevel) onToggleSkillLevel(key); }}
        style={{ padding: isDesktop ? "8px 6px" : "6px 4px", background: skillLevel === key ? `${T.blue}18` : T.inputBg, border: skillLevel === key ? `2px solid ${T.blue}` : `1px solid ${T.separator}`, borderRadius: 10, cursor: "pointer", textAlign: "center", transition: "all 0.2s" }}>
        {isDesktop && <div style={{ display: "flex", justifyContent: "center", color: skillLevel === key ? T.blue : T.textSecondary }}><Icon name={preset.icon} size={16} /></div>}
        <div style={{ fontSize: isDesktop ? 11 : 12, fontWeight: 700, color: skillLevel === key ? T.blue : T.text, marginTop: isDesktop ? 2 : 0 }}>{preset.label}</div>
       </button>
      ))}
     </div>
    </div>}

    {/* 2) Transaction Type */}
    {qsOne ? (
     <div data-field="transaction-type" className={isPulse("transaction-type")} style={{ borderRadius: 9999, transition: "all 0.3s" }}>
      <PillSeg T={T} Icon={Icon} ariaLabel="Transaction type" value={isRefi ? "refi" : "purchase"}
       options={[{ key: "purchase", label: "Purchase" }, { key: "refi", label: "Refinance" }]}
       onPick={(k) => { setIsRefi(k === "refi"); markTouched("transaction-type-done"); }} />
     </div>
    ) : (<>
    <div style={{ borderTop: `1px solid ${T.separator}`, marginBottom: isDesktop ? 10 : 8 }} />
    <div data-field="transaction-type" className={isPulse("transaction-type")} style={{ marginBottom: isDesktop ? 10 : (isRefi ? 8 : 0), borderRadius: 14, transition: "all 0.3s", ...(isDesktop ? {} : { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }) }}>
     <div style={{ fontSize: 12, fontWeight: 600, color: T.textSecondary, marginBottom: isDesktop ? 6 : 0 }}>{isDesktop ? "Transaction Type" : "Transaction"}</div>
     <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, ...(isDesktop ? {} : { width: "62%" }) }}>
      {[["Purchase", false], ["Refinance", true]].map(([label, val]) => {
       // isRefi starts as null; every calc treats null as a purchase, so
       // Purchase is shown selected until the user picks Refinance.
       const on = isRefi === val || (isRefi === null && val === false);
       return (
       <button key={label} aria-pressed={on} onClick={() => { setIsRefi(val); markTouched("transaction-type-done"); }} style={{ padding: isDesktop ? "9px 0" : "6px 0", background: on ? `${T.blue}22` : T.inputBg, border: on ? `2px solid ${T.blue}` : `1px solid ${T.separator}`, borderRadius: 10, color: on ? T.blue : T.textSecondary, fontWeight: 600, fontSize: 13, cursor: "pointer", fontFamily: FONT }}>{label}</button>
       );
      })}
     </div>
    </div>
    </>)}

    {/* 2b) Refi Purpose — appears the moment Refinance is picked, directly under
        it (Christo 2026-07-22). It used to live in its own full-width section
        far below the fold, which meant the choice that drives the whole refi
        model was nowhere near the button that turns the refi on. Styled to the
        Quick Start card's density, not the old section's. */}
    {isRefi && (<>
    <div style={{ borderTop: `1px solid ${T.separator}`, marginBottom: 10 }} />
    <div data-field="refi-purpose" className={isPulse("refi-purpose")} style={{ marginBottom: 10, borderRadius: 14, transition: "all 0.3s" }}>
     <div style={{ fontSize: 12, fontWeight: 600, color: T.textSecondary, marginBottom: 6 }}>Refi Purpose</div>
     <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
      {["Rate/Term", "Cash-Out"].map(p => (
       <button key={p} onClick={() => { setRefiPurpose(p); markTouched("refi-purpose"); }}
        style={{ padding: "9px 0", background: refiPurpose === p ? `${T.blue}22` : T.inputBg, border: refiPurpose === p ? `2px solid ${T.blue}` : `1px solid ${T.separator}`, borderRadius: 10, color: refiPurpose === p ? T.blue : T.textSecondary, fontWeight: 600, fontSize: 13, cursor: "pointer", fontFamily: FONT }}>{p}</button>
      ))}
     </div>
     <div style={{ marginTop: 8, padding: "8px 10px", background: T.pillBg, borderRadius: 10, fontSize: 11, color: T.textSecondary, lineHeight: 1.5 }}>
      {refiPurpose === "Rate/Term" ? (
       <><strong style={{ color: T.blue }}>Rate/Term</strong>: Lower your rate, shorten your term, or both. Up to 1% of the new loan amount back in cash; above that it reclassifies as cash-out.</>
      ) : (
       <><strong style={{ color: T.blue }}>Cash-Out</strong>: Pull equity as cash, or pay off non-mortgage debt through the refi. Typically requires ≤80% LTV and may carry a slightly higher rate.</>
      )}
     </div>
    </div>
    </>)}

    {/* 3) FICO — purchase keeps it in the Quick Start card. Refi renders it in
        the right column, in the slot the Modules card used to occupy. */}
    {!isRefi && !hideModules && ficoBlock}
    {/* Filing Status removed — set under Tax Savings / Settings instead */}
   </QsCard>

   {/* Purchase keeps the location card here under Quick Start. Refi renders
       it in the right column instead — see below. */}
   {!isRefi && !hideModules && propertyLocationCard}
  </div>{/* end left column */}

  {/* ── RIGHT COLUMN ──
      PURCHASE — the Modules card (FTHB, REO, seller net sheet, investor…).
      REFINANCE — property address, then FICO in the slot Modules used to hold.
      Every module is purchase-only, so the card is gone entirely on refi
      (Christo 2026-07-22). REO for a refinancing investor is reachable from
      Settings; it no longer needs a near-empty card in Quick Start.
      The guided flow skips its "modules" step on refi to match — see
      MortgageBlueprint's guideField. */}
  <div style={isDesktop ? { display: "flex", flexDirection: "column" } : {}}>

   {/* Purchase with Modules moved out (Overview) takes the location card
       here too, so the right column isn't empty. */}
   {(isRefi || hideModules) && propertyLocationCard}
   {isRefi && <Card style={{ marginTop: 12, ...(isDesktop ? { marginBottom: 0 } : {}) }}>{ficoBlock}</Card>}

   {/* 3-Point Refi Test — the one refi-mode module toggle (doc 7.23). Lives
       here because the Modules card below is purchase-only. */}
   {isRefi && loanType !== "HELOC" && (
    <div style={{ marginTop: 12, background: T.card, borderRadius: 14, border: `1px solid ${T.separator}`, overflow: "hidden" }}>
     <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px" }}>
      <div>
       <div style={{ fontSize: 12, fontWeight: 600, color: T.text }}>3-Point Refi Test?</div>
       <div style={{ fontSize: 10, color: T.textTertiary, marginTop: 1 }}>Show the rate-drop, breakeven & payoff-acceleration test tab</div>
      </div>
      <YesNoSeg
       T={T}
       value={showRefi3}
       onYes={() => { setShowRefi3(true); }}
       onNo={() => { setShowRefi3(false); }}
      />
     </div>
    </div>
   )}

   {!hideModules && modulesCard}
  </div>{/* end right column */}

 </div>}{/* end 2-column grid */}

 {/* Setup Complete celebration */}
 {gameMode && completedTabs["setup"] && isTabFieldsComplete("setup") && (
  <div style={{ textAlign: "center", padding: "20px 16px", margin: "12px 0", background: T.card, border: `1px solid ${T.green}40`, boxShadow: T.cardShadow, borderRadius: 18 }}>
   <div style={{ fontSize: 28, marginBottom: 6 }}></div>
   <div style={{ fontSize: 16, fontWeight: 700, color: T.green, marginBottom: 4 }}>Setup Complete!</div>
   <div style={{ fontSize: 13, color: T.textSecondary, lineHeight: 1.5 }}>{isRefi ? "Your refi details are locked in. Head to the Refi Summary tab to see your savings." : "Your mortgage blueprint is ready. Explore the tabs below to dive deeper."}</div>
  </div>
 )}
 {/* Refi: nudge to fill in loan details if base setup is done but refi fields are empty */}
 {isRefi && !isTabFieldsComplete("setup") && propertyZip.length >= 5 && creditScore > 0 && (
  <Note label="Setup · current loan" color={T.orange} title="Fill in the current loan details below" style={{ margin: "12px 0" }}>Setup completes once the current loan is entered.</Note>
 )}

 {/* ── Refi Sections (when applicable) ──
    Refi Purpose moved up into the Quick Start card (2026-07-22). */}
 {isRefi && <Sec title="Your Current Loan" hero>
  {/* The Live PDF toggle moved to the header (UnifiedHeader headerActions,
      2026-10-31): solid blue, on every refi tab. */}
  <Card style={{ marginTop: 12 }}>
   {refiBanner("Loan Profile", true)}
   <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, flexWrap: "wrap" }}>
    <div style={{ flex: 1, minWidth: 180 }}>
     <div style={{ fontSize: 15, fontWeight: 700, color: T.text, letterSpacing: "-0.01em" }}>
      Do you have a mortgage statement?
     </div>
     <div style={{ fontSize: 11, color: T.textTertiary, marginTop: 2 }}>
      {refiHasStatement === false
       ? "Reconstructing from the closing date. Every figure below is an estimate."
       : "Reading the loan off the statement beats any estimate."}
     </div>
    </div>
    <YesNoSeg
     T={T}
     value={refiHasStatement}
     onYes={() => setRefiHasStatement(true)}
     onNo={() => setRefiHasStatement(false)}
    />
   </div>
   {/* The statement itself, right where it's asked for (Refi Hunter Phase 2):
       upload or snap it and Claude fills the fields below. Shown until the
       LO says there's no statement. */}
   {refiHasStatement !== false && refiStatementNode}
   {/* Every Yes/No in the walk rides here with the statement question,
       above Account Information — Modules-card style: bold question, gray
       subtitle, pills on the right (Christo 2026-08-04). Questions ONLY;
       whatever a Yes unlocks appears in its original place in the walk. */}
   {calc.refiFromStatement && (<>
    {[
     { t: "Taxes and/or insurance included in the payment?", sub: "The statement's combined Escrow (Taxes and Insurance) line. Entered below, where the statement prints it.",
       v: refiEscrowUnsure === "unsure" ? null : (refiCurEscrowTax || refiCurEscrowIns || refiEscrowCombined > 0),
       yes: () => { setRefiEscrowUnsure(""); setRefiEscrowMode(refiEscrowCombined > 0 ? "combined" : "split"); if (!refiCurEscrowTax && !refiCurEscrowIns) { setRefiCurEscrowTax(true); setRefiCurEscrowIns(true); } },
       no: () => { setRefiEscrowUnsure(""); setRefiEscrowMode("split"); setRefiEscrowCombined(0); setRefiCurEscrowTax(false); setRefiCurEscrowIns(false); } },
     { t: "Any second mortgage or HELOC?", sub: "A second lien changes the payoff, the blended rate, and the CLTV.",
       v: refiSecondLien, yes: () => setRefiSecondLien(true), no: () => setRefiSecondLien(false) },
     // Cash-out only — consolidation is half the reason cash-outs happen
     // (Christo 2026-08-25). A Yes unlocks the debt list further down the
     // walk, next to the Cash Out Amount.
     ...(refiPurpose === "Cash-Out" ? [
      { t: "Paying off any other non-mortgage debt?", sub: "Credit cards, student loans, autos. Their balances roll into the new loan and the retired payments join the savings.",
        v: refiPayoffDebts, yes: () => setRefiPayoffDebts(true), no: () => setRefiPayoffDebts(false) },
     ] : []),
     { t: "Does the statement include a maturity date?", sub: "If printed we use it as-is; if not, we work backwards from the original note below.",
       v: refiHasMaturity === "" ? null : refiHasMaturity === "yes",
       yes: () => setRefiHasMaturity("yes"), no: () => setRefiHasMaturity("no") },
     { t: "Prepayment penalty?", sub: "Printed in the statement's Account Information box.",
       v: refiPrepayPenalty === "yes" ? true : refiPrepayPenalty === "no" ? false : null,
       yes: () => setRefiPrepayPenalty("yes"), no: () => setRefiPrepayPenalty("no") },
     { t: "Ever modified, or in forbearance since origination?", sub: "A modification rewrites the terms, and seasoning rules may apply.",
       v: refiModified === "yes" ? true : refiModified === "no" ? false : null,
       yes: () => setRefiModified("yes"), no: () => setRefiModified("no") },
    ].map((row) => (
     <div key={row.t} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, flexWrap: "wrap", padding: "12px 0 10px", borderTop: `1px solid ${T.separator}`, marginTop: 2 }}>
      <div style={{ flex: 1, minWidth: 200 }}>
       <div style={{ fontSize: 15, fontWeight: 700, color: T.text, letterSpacing: "-0.01em" }}>{row.t}</div>
       <div style={{ fontSize: 11, color: T.textTertiary, marginTop: 2, lineHeight: 1.4 }}>{row.sub}</div>
      </div>
      <YesNoSeg T={T} value={row.v} onYes={row.yes} onNo={row.no} />
     </div>
    ))}
    {/* Timing questions ride in the cluster too (Christo 2026-08-04):
        last payment + closing date + the closing-month payment. */}
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, flexWrap: "wrap", padding: "12px 0 10px", borderTop: `1px solid ${T.separator}`, marginTop: 2 }}>
     <div style={{ flex: 1, minWidth: 200 }}>
      <div style={{ fontSize: 15, fontWeight: 700, color: T.text, letterSpacing: "-0.01em", display: "inline-flex", alignItems: "center", gap: 6 }}>
       Last payment made
       {!refiLastPaymentDate && <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: 1, color: T.blue, background: `${T.blue}14`, border: `1px solid ${T.blue}30`, borderRadius: 9999, padding: "1px 6px" }}>AUTO</span>}
      </div>
      <div style={{ fontSize: 11, color: T.textTertiary, marginTop: 2, lineHeight: 1.4 }}>We assume last month, or this month once past the 15th. Override if the statement says otherwise.</div>
     </div>
     <select value={(refiLastPaymentDate || calc.refiLastPaymentEff || "").slice(5, 7)} onChange={e => { const m = e.target.value; if (!m) { setRefiLastPaymentDate(""); return; } const now = new Date(); const y = Number(m) > now.getMonth() + 1 ? now.getFullYear() - 1 : now.getFullYear(); setRefiLastPaymentDate(`${y}-${m}-01`); }} style={{ background: T.inputBg, borderRadius: 12, border: `1px solid ${T.inputBorder}`, boxSizing: "border-box", height: 40, padding: "8px 12px", color: T.text, fontSize: 13, fontWeight: 500, outline: "none", fontFamily: FONT, width: 170 }}>
      <option value="">Auto</option>
      {["January","February","March","April","May","June","July","August","September","October","November","December"].map((mo, i) => <option key={i} value={String(i+1).padStart(2,"0")}>{mo}</option>)}
     </select>
    </div>
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, flexWrap: "wrap", padding: "12px 0 10px", borderTop: `1px solid ${T.separator}`, marginTop: 2 }}>
     <div style={{ flex: 1, minWidth: 200 }}>
      <div style={{ fontSize: 15, fontWeight: 700, color: T.text, letterSpacing: "-0.01em" }}>Estimated closing date</div>
      <div style={{ fontSize: 11, color: T.textTertiary, marginTop: 2, lineHeight: 1.4 }}>Drives prepaid interest, payoff per-diem days, and how many payments get skipped.</div>
     </div>
     <input
      type="date"
      value={`${closingYear || new Date().getFullYear()}-${String(closingMonth).padStart(2, "0")}-${String(closingDay).padStart(2, "0")}`}
      onChange={e => {
       const [y, m, d] = e.target.value.split("-").map(Number);
       if (y && m && d) { setClosingYear(y); setClosingMonth(m); setClosingDay(d); }
      }}
      style={{ width: 170, boxSizing: "border-box", height: 40, background: T.inputBg, borderRadius: 12, border: `1px solid ${T.inputBorder}`, padding: "11px 14px", color: T.text, fontSize: 14, outline: "none", fontFamily: FONT }}
     />
    </div>
    {closingPmtQuestionNode && (
     <div style={{ borderTop: `1px solid ${T.separator}`, marginTop: 2 }}>{closingPmtQuestionNode}</div>
    )}
   </>)}
  </Card>
  <Card>
   {/* ── One column, line by line, in the STATEMENT's own format (Christo
       2026-08-04): every servicer prints the same two boxes — Account
       Information (outstanding principal, rate, prepayment penalty, escrow
       balance) then Explanation of Amount Due (principal, interest, escrow,
       mortgage insurance → Regular Monthly Payment) — so Flow 1 mirrors them
       section for section. Flow 2 (no statement) works backwards from the
       original note. Loan type and fixed/adjustable aren't printed in the box
       but the math needs them, so they ride under the rate in both flows. */}
   {refiBanner(calc.refiFromStatement ? "Account Information" : "Current Loan", true)}
   <div className={rlStatement ? "rl-cq" : undefined}><div className={rlStatement ? "rl-g4" : undefined}>
   {calc.refiFromStatement && (<>
    <Inp label="Outstanding Principal Balance" value={refiCurrentBalance} onChange={setRefiCurrentBalance} req tip="Straight off the statement's Account Information box. Not the payoff amount. The payoff runs about a month of interest ahead; we calculate that below. When set, this anchors everything." />
   </>)}
   <Inp label="Current Interest Rate" value={refiCurrentRate} onChange={setRefiCurrentRate} prefix="" suffix="%" step={0.125} max={30} req tip="The note rate today. On an adjusted ARM this is the rate it adjusted TO." />
   <div style={rlStatement ? { display: "contents" } : { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
    <Sel label="Current Loan Type" value={refiCurrentLoanType} onChange={setRefiCurrentLoanType} options={["Conventional", "FHA", "VA", "Jumbo", "USDA"]} req />
    {/* The closed file says ARM: still in its fixed period, so it is priced as
        fixed, but it is never called one. */}
    {refiArmLabel && refiCurrentRateType === "Fixed" ? <div style={{ marginBottom: 14 }}>
     <div style={{ fontSize: 13, fontWeight: 500, color: T.textSecondary, marginBottom: 6 }}>Fixed / Adjustable</div>
     <div style={{ fontSize: 14, fontWeight: 600, color: T.text, minHeight: 44, display: "flex", alignItems: "center", lineHeight: 1.35 }}>{refiArmLabel}</div>
    </div> : <Sel label="Fixed / Adjustable" value={refiCurrentRateType} onChange={setRefiCurrentRateType} options={["Fixed", "Adjustable"]} tip="Whether the current note's rate is fixed or adjustable (ARM). An ARM about to reset is often the reason to refinance." />}
   </div>
   </div></div>
   {/* ARM history — the note starts at one rate and RECASTS at the adjustment
       (balance re-amortized over the remaining term at the new rate). Without
       these two facts the balance estimate amortizes at a single rate and is
       simply wrong for an adjusted ARM (Christo 2026-07-22). Current Rate
       above is the rate it adjusted TO. */}
   {/* Second row (Christo 2026-11-24): Start Rate takes half its old width
       and the statement's maturity date sits beside it, then Adjusted In.
       Every box is the full Inp/Sel size so the section's pills match. */}
   {(() => {
    const arm = refiCurrentRateType === "Adjustable";
    const showMaturity = calc.refiFromStatement && refiHasMaturity !== "no";
    if (!arm && !showMaturity) return null;
    const yr = new Date().getFullYear();
    return (<>
     <div className="rl-cq"><div className="rl-g4">
      {arm && <Inp label="Start Rate" value={refiArmStartRate} onChange={setRefiArmStartRate} prefix="" suffix="%" step={0.125} max={30} tip="The initial (teaser) rate the ARM closed at. The balance amortizes at this rate until the adjustment." />}
      {showMaturity && <MonthYear T={T} FieldLabel={FieldLabel} label="Maturity date" short
       tip="As printed on the statement. It already reflects any modification or recast."
       value={refiMaturityDate} years={Array.from({ length: 41 }, (_, i) => yr + i)} defaultYear={yr + 25}
       onChange={(v) => { setRefiMaturityDate(v); if (v && refiHasMaturity !== "yes") setRefiHasMaturity("yes"); }} />}
      {arm && <div style={{ gridColumn: "span 2", minWidth: 0 }}>
       <MonthYear T={T} FieldLabel={FieldLabel} label="Adjusted In" value={refiArmAdjustedDate} onChange={setRefiArmAdjustedDate}
        years={Array.from({ length: 16 }, (_, i) => yr - i)} defaultYear={yr} />
      </div>}
     </div></div>
     {arm && <div style={{ fontSize: 11, color: T.textTertiary, marginTop: -6, marginBottom: 10 }}>
      Amortizes at the start rate until "{refiArmAdjustedDate ? "the adjustment" : "adjusted"}", then recasts at the Current Rate above (the rate it adjusted to).
     </div>}
     {/* Next adjustment + caps (Christo 2026-11-24). With "Price the worst
         case" on, every remaining adjustment rises by its cap up to the
         lifetime ceiling, and the current loan's remaining interest,
         lifetime cost and year-by-year table run on that path. */}
     {arm && setRefiArmCaps && (() => {
      const caps = refiArmCaps || {};
      const setCap = (k, v) => setRefiArmCaps({ ...caps, [k]: v });
      const w = calc.refiArmWorst;
      const ceiling = (Number(refiArmStartRate) > 0 ? Number(refiArmStartRate) : Number(refiCurrentRate) || 0) + (Number(caps.lifetimeCap) || 0);
      const nextShown = caps.nextAdj || (w?.nextDate ? `${w.nextDate.getFullYear()}-${String(w.nextDate.getMonth() + 1).padStart(2, "0")}-01` : "");
      const on = caps.worstCase !== false;
      const mo = (d) => d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
      return (<>
       <div className="rl-cq"><div className="rl-g4">
        <div style={{ gridColumn: "span 2", minWidth: 0 }}>
         <MonthYear T={T} FieldLabel={FieldLabel} label="Next adjustment" tip="The next rate change date. Left blank, it's the last adjustment plus the adjustment period."
          value={nextShown} onChange={(v) => setCap("nextAdj", v)}
          years={Array.from({ length: 12 }, (_, i) => new Date().getFullYear() + i)} defaultYear={new Date().getFullYear() + 1} />
        </div>
        <Sel label="Adjusts every" value={String(caps.periodMonths || 12)} onChange={(v) => setCap("periodMonths", Number(v))}
         options={[{ value: "6", label: "6 months" }, { value: "12", label: "12 months" }]} />
        <div style={{ marginBottom: 14 }}>
         <FieldLabel label="Price the worst case" tip="On: every remaining adjustment goes up by its cap until the lifetime ceiling, and the current loan's remaining interest is priced on that path. Off: today's rate held to maturity." />
         <div role="radiogroup" aria-label="Price the worst case" style={{ display: "flex", background: T.inputBg, borderRadius: 12, padding: 3, border: `1px solid ${T.inputBorder}`, minHeight: 50, boxSizing: "border-box" }}>
          {[[true, "Worst case"], [false, "Today's rate"]].map(([v, l]) => (
           <button key={l} type="button" role="radio" aria-checked={on === v} onClick={() => setCap("worstCase", v)}
            style={{ flex: 1, border: "none", borderRadius: 9, fontSize: 13, fontWeight: 600, fontFamily: FONT, cursor: "pointer", background: on === v ? T.card : "transparent", color: on === v ? T.blue : T.textSecondary, boxShadow: on === v ? "0 1px 3px rgba(15,23,41,0.14)" : "none" }}>{l}</button>
          ))}
         </div>
        </div>
        <Inp label="First adjustment cap" value={caps.firstCap ?? 2} onChange={(v) => setCap("firstCap", v)} prefix="" suffix="%" step={0.25} max={10} tip="How far the rate can move at the first adjustment." />
        <Inp label="Subsequent cap" value={caps.periodicCap ?? 2} onChange={(v) => setCap("periodicCap", v)} prefix="" suffix="%" step={0.25} max={10} tip="How far the rate can move at each adjustment after the first." />
        <Inp label="Lifetime cap" value={caps.lifetimeCap ?? 5} onChange={(v) => setCap("lifetimeCap", v)} prefix="" suffix="%" step={0.25} max={15} tip="How far above the start rate the rate can ever go. The ceiling is start rate + lifetime cap." />
        <div style={{ marginBottom: 14 }}>
         <FieldLabel label="Rate ceiling" />
         <div style={{ minHeight: 50, boxSizing: "border-box", display: "flex", alignItems: "center", padding: "12px 14px", borderRadius: 12, background: `${T.blue}10`, border: `1px solid ${T.blue}33`, fontSize: 15, fontWeight: 700, color: T.blue, fontFamily: FONT }}>{ceiling > 0 ? `${ceiling.toFixed(3)}%` : "—"}</div>
        </div>
       </div></div>
       {on && w && !refiArmView && (
        <div style={{ fontSize: 12, color: T.textSecondary, lineHeight: 1.55, marginTop: -4, marginBottom: 12, padding: "10px 12px", borderRadius: 12, background: T.inputBg }}>
         <strong style={{ color: T.text }}>Worst case:</strong>{" "}
         {w.steps.map((st, i) => <span key={i}>{i > 0 ? " → " : ""}{mo(st.date)} {st.rate.toFixed(3)}% ({fmt(st.payment)}/mo{st.ceiling ? ", ceiling" : ""})</span>)}.
         {" "}Remaining interest {fmt(calc.refiCurRemainingInt)}, against {fmt(calc.refiCurRemainingIntFlat)} if it stayed at {Number(refiCurrentRate).toFixed(3)}%.
        </div>
       )}
       {calc.refiArmTodaySteps?.length > 0 && setRefiArmView && (
        <div style={{ marginBottom: 12 }}>
         <ArmViewToggle T={T} fmt={fmt} compact steps={calc.refiArmTodaySteps} view={refiArmView || 0} onView={setRefiArmView} todayRate={refiCurrentRate} todayPayment={calc.refiEffPIBaseToday}
          balToday={!!refiArmBalToday} onBalToday={setRefiArmBalToday} viewPayment={calc.armViewStep?.payment} todayBalance={calc.refiEffBalanceToday} viewBalance={calc.refiEffBalance} />
        </div>
       )}
       {on && !w && calc.refiEffPI > 0 && (
        <div style={{ fontSize: 12, color: T.textTertiary, marginTop: -4, marginBottom: 12 }}>No adjustment left to price: the rate is already at its ceiling or the loan matures first.</div>
       )}
      </>);
     })()}
    </>);
   })()}
   {calc.refiFromStatement && (<>
    {/* Escrow balance + prepayment penalty print in the SAME Account
        Information box, so they're asked here — not three sections later.
        Balance first, penalty second (Christo 2026-08-04). */}
    {!rlStatement && <Inp label="Escrow Balance" value={refiEscrowBalance} onChange={setRefiEscrowBalance}
     tip="As printed in Account Information. Money sitting in the escrow account. Refunded after the old loan pays off. $0 when nothing is impounded." />}
    {refiBanner("Explanation of Amount Due")}
   </>)}
   {!calc.refiFromStatement && (<>
    <Inp label="Original Balance" value={refiOriginalAmount} onChange={setRefiOriginalAmount} req
     tip="The original note amount. Look it up on the property profile (the recorded deed of trust amount)." />
   </>)}
   {!calc.refiFromStatement && (
   <div style={{ marginBottom: 14 }}>
    <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: T.textSecondary, marginBottom: 6, fontFamily: FONT }}>Loan Closed In <span style={{ fontSize: 11, color: T.textTertiary, fontWeight: 400 }}>· {refiFromArive ? "from the Arive file" : "from the property profile"}</span></label>
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
     <select value={refiClosedDate ? refiClosedDate.slice(5, 7) : ""} onChange={e => { const m = e.target.value; const y = refiClosedDate ? refiClosedDate.slice(0, 4) : new Date().getFullYear(); if (m && y) setRefiClosedDate(`${y}-${m}-01`); }} style={{ background: T.inputBg, borderRadius: 12, border: `1px solid ${T.inputBorder}`, padding: "12px 14px", color: refiClosedDate ? T.text : T.textTertiary, fontSize: 15, fontWeight: 500, outline: "none", fontFamily: FONT, width: "100%" }}>
      <option value="">Month</option>
      {["January","February","March","April","May","June","July","August","September","October","November","December"].map((mo, i) => <option key={i} value={String(i+1).padStart(2,"0")}>{mo}</option>)}
     </select>
     <select value={refiClosedDate ? refiClosedDate.slice(0, 4) : ""} onChange={e => { const y = e.target.value; const m = refiClosedDate ? refiClosedDate.slice(5, 7) : "01"; if (y && m) setRefiClosedDate(`${y}-${m}-01`); }} style={{ background: T.inputBg, borderRadius: 12, border: `1px solid ${T.inputBorder}`, padding: "12px 14px", color: refiClosedDate ? T.text : T.textTertiary, fontSize: 15, fontWeight: 500, outline: "none", fontFamily: FONT, width: "100%" }}>
      <option value="">Year</option>
      {Array.from({ length: 16 }, (_, i) => new Date().getFullYear() - i).map(y => <option key={y} value={y}>{y}</option>)}
     </select>
    </div>
   </div>
   )}
   {!calc.refiFromStatement && (
    <Inp label="Original Term" value={refiOriginalTerm} onChange={setRefiOriginalTerm} prefix="" suffix="years" max={50} req tip="Without the original term there is nothing to amortize against. A 30 and a 15 diverge from the first payment." />
   )}
   {/* ── Extra payments (Christo 2026-07-28) ──
       Two columns matching the Amortization tab's control: the switch on the
       left says whether there ARE extra payments, the amount sits beside it.
       Cadence and the lump-sum date only appear once the switch is on, so the
       off state is two tiles instead of a stack of questions. */}
   {!calc.refiFromStatement && refiClosedDate && (<>
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: extraOn ? 10 : 14 }}>
     <Card pad={14} style={{ marginBottom: 0 }}>
      <div style={{ fontSize: 11, color: T.textTertiary, fontWeight: 500 }}>Extra Payments</div>
      <div style={{ marginTop: 6 }}>
       <button
        type="button"
        onClick={() => { if (extraOn) { setExtraTouched(false); setRefiExtraPaid(0); setRefiExtraOnceDate(""); } else { setExtraTouched(true); } }}
        role="switch"
        aria-checked={!!extraOn}
        aria-label="Extra principal payments"
        title={extraOn ? "No extra principal payments" : "Borrower pays extra principal"}
        style={{ width: 44, height: 26, borderRadius: 13, background: extraOn ? T.green : T.ringTrack, border: "none", cursor: "pointer", position: "relative", transition: "background 0.3s", padding: 0 }}
       >
        <div style={{ width: 20, height: 20, borderRadius: "50%", background: "#FFF", position: "absolute", top: 3, left: extraOn ? 21 : 3, transition: "left 0.3s" }} />
       </button>
      </div>
     </Card>
     {extraOn
      ? <Inp label={refiExtraCadence === "once" ? "Lump Sum Amount" : "Extra Monthly Principal"} value={refiExtraPaid} onChange={setRefiExtraPaid} sm />
      : <Card pad={14} style={{ marginBottom: 0, display: "flex", alignItems: "center" }}>
         <div style={{ fontSize: 11, color: T.textTertiary, lineHeight: 1.5 }}>
          Minimum payments only. Switch on if the borrower has been paying extra principal. It moves the estimated balance.
         </div>
        </Card>}
    </div>
    {extraOn && (<>
     <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
      <span style={{ fontSize: 13, fontWeight: 500, color: T.textSecondary }}>One time, or every month?</span>
      <div style={{ display: "flex", gap: 5 }}>
       {[["monthly", "Monthly"], ["once", "One time"]].map(([v, label]) => (
        <button key={v} type="button" onClick={() => setRefiExtraCadence(v)}
         style={{ padding: "5px 14px", borderRadius: 9999, fontSize: 11, fontWeight: 600, fontFamily: FONT, cursor: "pointer",
          background: refiExtraCadence === v ? `${T.blue}22` : T.inputBg,
          border: refiExtraCadence === v ? `2px solid ${T.blue}` : `1px solid ${T.separator}`,
          color: refiExtraCadence === v ? T.blue : T.textSecondary }}>
         {label}
        </button>
       ))}
      </div>
     </div>
     {refiExtraCadence === "once" && (
      <div style={{ marginBottom: 12 }}>
       <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: T.textSecondary, marginBottom: 6, fontFamily: FONT }}>
        When was it paid?
        <InfoTip tip="A lump sum in year two leaves a very different balance than the same amount in year six, so the month it landed matters as much as the amount." />
       </label>
       <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <select value={refiExtraOnceDate ? refiExtraOnceDate.slice(5, 7) : ""} onChange={e => { const m = e.target.value; if (!m) { setRefiExtraOnceDate(""); return; } const y = refiExtraOnceDate ? refiExtraOnceDate.slice(0, 4) : String(new Date().getFullYear()); setRefiExtraOnceDate(`${y}-${m}-01`); }} style={{ background: T.inputBg, borderRadius: 12, border: `1px solid ${T.inputBorder}`, padding: "10px 12px", color: refiExtraOnceDate ? T.text : T.textTertiary, fontSize: 13, fontWeight: 500, outline: "none", fontFamily: FONT, width: "100%" }}>
         <option value="">Month</option>
         {["January","February","March","April","May","June","July","August","September","October","November","December"].map((mo, i) => <option key={i} value={String(i+1).padStart(2,"0")}>{mo}</option>)}
        </select>
        <select value={refiExtraOnceDate ? refiExtraOnceDate.slice(0, 4) : ""} onChange={e => { const y = e.target.value; const m = refiExtraOnceDate ? refiExtraOnceDate.slice(5, 7) : "01"; if (y) setRefiExtraOnceDate(`${y}-${m}-01`); }} style={{ background: T.inputBg, borderRadius: 12, border: `1px solid ${T.inputBorder}`, padding: "10px 12px", color: refiExtraOnceDate ? T.text : T.textTertiary, fontSize: 13, fontWeight: 500, outline: "none", fontFamily: FONT, width: "100%" }}>
         <option value="">Year</option>
         {Array.from({ length: 16 }, (_, i) => new Date().getFullYear() - i).map(y => <option key={y} value={y}>{y}</option>)}
        </select>
       </div>
       {refiExtraPaid > 0 && !refiExtraOnceDate && (
        <div style={{ fontSize: 11, color: T.orange, fontWeight: 600, marginTop: 6 }}>
         Pick the month it was paid. Without it the lump sum isn't applied at all.
        </div>
       )}
      </div>
     )}
     {refiExtraPaid > 0 && refiOriginalAmount > 0 && (<div style={{ background: `${T.green}15`, borderRadius: 10, padding: 12, marginTop: 6, marginBottom: 14 }}>
      <div style={{ fontSize: 11, fontWeight: 600, color: T.green, marginBottom: 4 }}>WITH EXTRA PAYMENTS</div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
       <div><div style={{ fontSize: 10, color: T.textTertiary }}>Est. Balance</div><div style={{ fontSize: 16, fontWeight: 700, fontFamily: FONT }}>{fmt(calc.refiEffBalance)}</div></div>
       <div><div style={{ fontSize: 10, color: T.textTertiary }}>Min Payment Balance</div><div style={{ fontSize: 16, fontWeight: 700, fontFamily: FONT }}>{fmt(calc.refiMinBalance)}</div></div>
      </div>
      <div style={{ borderTop: `1px solid ${T.green}33`, marginTop: 8, paddingTop: 8 }}>
       <div style={{ fontSize: 10, color: T.textTertiary }}>Principal Paid Ahead</div>
       <div style={{ fontSize: 18, fontWeight: 700, fontFamily: FONT, color: T.green }}>+{fmt(calc.refiMinBalance - calc.refiEffBalance)}</div>
      </div>
     </div>)}
    </>)}
   </>)}
   {!calc.refiFromStatement && refiOriginalAmount > 0 && refiCurrentRate > 0 && (<div style={{ background: `${T.blue}10`, borderRadius: 10, padding: 12, marginBottom: 14 }}>
    <div style={{ fontSize: 11, fontWeight: 600, color: T.blue, marginBottom: 6 }}>AUTO-CALCULATED</div>
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
     {/* refiEffPI = today's payment — for an adjusted ARM that's the RECAST
         payment, not the start-rate one (refiCalcPI). */}
     <div><div style={{ fontSize: 10, color: T.textTertiary }}>P&I Payment</div><div style={{ fontSize: 16, fontWeight: 700, fontFamily: FONT }}>{knownOr(calc.refiGap, fmt(calc.refiEffPI))}</div></div>
     {refiClosedDate && <div><div style={{ fontSize: 10, color: T.textTertiary }}>Months Elapsed</div><div style={{ fontSize: 16, fontWeight: 700, fontFamily: FONT }}>{calc.refiMonthsElapsed}</div></div>}
     {refiClosedDate && <div><div style={{ fontSize: 10, color: T.textTertiary }}>{calc.refiFromStatement ? "Est. Balance" : "Estimated Loan Amount"}</div><div style={{ fontSize: 16, fontWeight: 700, fontFamily: FONT }}>{fmt(calc.refiEffBalance)}</div></div>}
     {refiClosedDate && <div><div style={{ fontSize: 10, color: T.textTertiary }}>{calc.refiFromStatement ? "Remaining" : "Estimated Maturity Date"}</div><div style={{ fontSize: 16, fontWeight: 700, fontFamily: FONT }}>{calc.refiFromStatement ? `${calc.refiEffRemaining} mos` : (calc.refiEffMaturity ? calc.refiEffMaturity.toLocaleDateString("en-US", { month: "short", year: "numeric" }) : "—")}</div></div>}
    </div>
   </div>)}
   {/* Flow 2 reads its principal and interest OUT rather than in — there is no
       statement to copy them from, so they're the month-1 split of the
       reconstructed balance. Shown read-only so they can't be mistaken for
       something the borrower told you (Christo 2026-07-28). */}
   {!calc.refiFromStatement && calc.refiEffBalance > 0 && (
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 12 }}>
     {[
      { label: "Principal", note: "calculated", value: calc.refiCurPrinThisMonth },
      { label: "Interest", note: "calculated", value: calc.refiCurIntThisMonth },
     ].map(f => (
      <div key={f.label}>
       <div style={{ fontSize: 13, fontWeight: 500, color: T.textSecondary, marginBottom: 6, fontFamily: FONT }}>
        {f.label} <span style={{ fontSize: 11, color: T.textTertiary }}>· {f.note}</span>
       </div>
       <div style={{ display: "flex", alignItems: "center", background: "transparent", border: `1px dashed ${T.inputBorder}`, borderRadius: 12, padding: "10px 12px" }}>
        <span style={{ color: T.textTertiary, fontSize: 14, fontWeight: 600, marginRight: 4, fontFamily: FONT }}>$</span>
        <span style={{ fontSize: 15, fontWeight: 700, fontFamily: FONT }}>
         {knownOr(calc.refiGap, (f.value || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 }))}
        </span>
       </div>
      </div>
     ))}
    </div>
   )}
   {/* The term solves itself (Christo 2026-07-28). Given the balance, the P&I
       split and the rate: n = -ln(1 - r*B/P) / ln(1+r) — no original amount,
       no funded date, no property lookup. When it disagrees with the closing
       date by more than a couple of payments, that gap is the signature of a
       past modification or a recast. */}
   {calc.refiFromStatement && calc.refiSolvedTerm > 0 && calc.refiSolvedMaturity && (
    <div style={{ fontSize: 11, marginTop: -8, marginBottom: 12, lineHeight: 1.6, color: T.textSecondary }}>
     Balance, payment and rate solve to <strong style={{ color: T.text }}>{calc.refiSolvedTerm}</strong> payments
     remaining: maturing {calc.refiSolvedMaturity.toLocaleDateString("en-US", { month: "short", year: "numeric" })}.
     No property lookup needed.
     {refiClosedDate && calc.refiEffRemaining > 0 && Math.abs(calc.refiSolvedTerm - calc.refiEffRemaining) > 2 && (
      <span style={{ color: T.orange, fontWeight: 600 }}>
       {" "}The closing date implies {calc.refiEffRemaining} instead: a gap that size usually means a past
       modification or a recast.
      </span>
     )}
    </div>
   )}
   {/* The auto-estimate's blind spots, stated plainly: it assumes minimum
       payments at a constant rate. Statement figures below beat it. */}
   {!calc.refiFromStatement && refiOriginalAmount > 0 && refiCurrentRate > 0 && refiClosedDate && (
    <div style={{ fontSize: 11, color: T.textTertiary, marginTop: -8, marginBottom: 12, lineHeight: 1.5 }}>
     Estimate assumes minimum payments at {refiCurrentRateType === "Adjustable" ? "the rates entered above" : "the same rate"} since closing: it will be off for extra principal payments{refiCurrentRateType === "Adjustable" ? "" : " or an ARM that has adjusted"}. A statement balance below overrides it.
    </div>
   )}
   {/* Statement anchors — the servicer's number beats any estimate, and the
       last-payment month is what per-diem payoff interest accrues from
       (payments pay interest in ARREARS: a July 1 payment covers June).
       Hidden entirely in the reconstruct branch: there is no statement to read
       them off, and the calc ignores them there too (Christo 2026-07-28). */}
   {calc.refiFromStatement && (<>
    {/* The statement's own principal/interest split (Christo 7.28). Deriving
        it (interest = balance × rate) is only ever an approximation — the
        servicer's split reflects the real accrual. Entering BOTH pins this
        month's P&I to their sum, so the payoff walk and every savings figure
        run off the statement instead of our estimate. Same state the lockable
        cells on the Refi tab's Monthly Payment table write to. */}
    {rlStatement ? (
     <div className="rl-cq"><div className="rl-split">
      <div className="rl-g2">
       <Inp label="Principal" value={refiCurPrinOverride} onChange={setRefiCurPrinOverride} tip="This month's principal portion, straight off the statement. Leave at 0 to derive it (payment minus interest)." />
       <Inp label="Interest" value={refiCurIntOverride} onChange={setRefiCurIntOverride} tip="This month's interest portion, straight off the statement. Leave at 0 to derive it (balance × rate ÷ 12)." />
       <Inp label="Escrow (Taxes & Ins.)" value={refiEscrowCombined}
        onChange={(v) => { setRefiEscrowCombined(v); setRefiEscrowMode((Number(v) || 0) > 0 ? "combined" : "split"); }}
        tip="The statement's single escrow line. What the servicer collects each month, cushion and shortage spread included. $0 when nothing is impounded."
        rightSlot={
         <span style={{ display: "flex", gap: 3, flexShrink: 0 }}>
          {[["mo", "Mo"], ["yr", "Yr"]].map(([v, label]) => (
           <button key={v} type="button" onClick={() => setRefiEscrowCombinedPeriod(v)} aria-label={v === "mo" ? "Monthly" : "Annual"}
            style={{ padding: "3px 9px", borderRadius: 9999, fontSize: 10, fontWeight: 600, fontFamily: FONT, cursor: "pointer",
             background: refiEscrowCombinedPeriod === v ? `${T.blue}22` : "transparent",
             border: refiEscrowCombinedPeriod === v ? `1px solid ${T.blue}` : `1px solid ${T.separator}`,
             color: refiEscrowCombinedPeriod === v ? T.blue : T.textTertiary }}>
            {label}
           </button>
          ))}
         </span>
        } />
       {refiMiNode}
       {/* Printed in Account Information, but it sits by the escrow line here so that row stays four across. */}
       <Inp label="Escrow Balance" value={refiEscrowBalance} onChange={setRefiEscrowBalance}
        tip="As printed in Account Information. Money sitting in the escrow account. Refunded after the old loan pays off. $0 when nothing is impounded." />
      </div>
      {refiReceiptNode}
     </div></div>
    ) : (<>
      <Inp label="Principal: from statement" value={refiCurPrinOverride} onChange={setRefiCurPrinOverride} tip="This month's principal portion, straight off the statement. Leave at 0 to derive it (payment minus interest)." />
      <Inp label="Interest: from statement" value={refiCurIntOverride} onChange={setRefiCurIntOverride} tip="This month's interest portion, straight off the statement. Leave at 0 to derive it (balance × rate ÷ 12)." />
      {/* Every statement combines the escrow line items into ONE line —
          "Escrow (Taxes and Insurance)" — so it's entered exactly there
          (Christo 2026-08-04). Drives the CURRENT payment; the tax &
          insurance section below the receipt feeds the new loan. */}
      <Inp label="Escrow (Taxes and Insurance): from statement" value={refiEscrowCombined}
       onChange={(v) => { setRefiEscrowCombined(v); setRefiEscrowMode((Number(v) || 0) > 0 ? "combined" : "split"); }}
       tip="The statement's single escrow line. What the servicer collects each month, cushion and shortage spread included. $0 when nothing is impounded."
       rightSlot={
        <span style={{ display: "flex", gap: 3, flexShrink: 0 }}>
         {[["mo", "Monthly"], ["yr", "Annual"]].map(([v, label]) => (
          <button key={v} type="button" onClick={() => setRefiEscrowCombinedPeriod(v)}
           style={{ padding: "3px 9px", borderRadius: 9999, fontSize: 10, fontWeight: 600, fontFamily: FONT, cursor: "pointer",
            background: refiEscrowCombinedPeriod === v ? `${T.blue}22` : "transparent",
            border: refiEscrowCombinedPeriod === v ? `1px solid ${T.blue}` : `1px solid ${T.separator}`,
            color: refiEscrowCombinedPeriod === v ? T.blue : T.textTertiary }}>
           {label}
          </button>
         ))}
        </span>
       } />
    </>)}
   </>)}
   {!calc.refiFromStatement && (<>
    {taxInsQuestionNode}
    {taxInsBreakdownNode}
    {taxInsAmountsNoNode}
   </>)}
   {/* No impounds means no escrow account, so the balance question is removed
       rather than asked and answered zero. Flow 1 reads the balance in the
       Account Information section instead — the statement prints it there. */}
   {!calc.refiFromStatement && (calc.refiEscrowOn
    ? <Inp label="Escrow Balance" value={refiEscrowBalance} onChange={setRefiEscrowBalance} sm
       tip="Money sitting in the escrow account. Refunded after the old loan pays off. Printed on the statement, so read it rather than ask." />
    : <div style={{ fontSize: 11, color: T.textTertiary, lineHeight: 1.5, marginBottom: 12 }}>
       Nothing is impounded, so there's no escrow account and no balance to refund.
      </div>)}
   {/* Mortgage insurance follows escrow — the statement's own line order in
       Explanation of Amount Due (Christo 2026-08-04). */}
   {!rlStatement && refiMiNode}
   {!calc.refiFromStatement && (
    <Note label="Balance · estimate" color={T.orange}>
     No statement, so the balance below is reconstructed from the closing date and rate. Everything it
     depends on (extra principal, an ARM that adjusted, a past modification) moves it. A statement
     replaces the estimate outright.
    </Note>
   )}
   {!rlStatement && refiReceiptNode}
   {calc.refiFromStatement && (<>
    {refiBanner("Current Property Taxes & Insurance")}
    {taxInsBreakdownNode}
    {insDateInline
     ? <><div className="rl-cq"><div className="rl-g4">{taxInsAmountsNoNode}{insEffectiveDateNode}</div></div>{insRenewalNode}</>
     : <>{taxInsAmountsNoNode}{rlStatement ? <div className="rl-cq"><div className="rl-g2">{insEffectiveDateNode}</div></div> : insEffectiveDateNode}</>}
   </>)}
   {!calc.refiFromStatement && closingPmtQuestionNode}
   {/* ── Current loan amortization drawer (Christo 7.28) ──
       The estimate box hands you one number; this is the month-by-month walk
       that produced it, so the statement can be reconciled against the row
       for today instead of taken on faith. Collapsed by default — it's a
       verification tool, not part of the entry flow. */}
   {calc.refiCurSchedule.length > 0 && (() => {
    const sched = calc.refiCurSchedule;
    const elapsed = calc.refiMonthsElapsed;
    const hasExtra = sched.some(r => r.extra > 0);
    // Default window: the year leading up to today plus a few months ahead —
    // the rows an LO actually compares against a statement. "Show all" and
    // the CSV cover full inspection.
    const from = curSchedAll ? 0 : Math.max(0, elapsed - 12);
    const to = curSchedAll ? sched.length : Math.min(sched.length, Math.max(18, elapsed + 6));
    const visible = sched.slice(from, to);
    const cols = hasExtra ? "0.5fr 0.8fr 1fr 1fr 1fr 0.8fr 1.2fr" : "0.5fr 0.8fr 1fr 1fr 1fr 1.2fr";
    const delta = calc.refiStatementDelta;
    return (
     <div style={{ marginBottom: 14 }}>
      <button
       onClick={() => setShowCurSchedule(v => !v)}
       style={{ width: "100%", padding: "10px 12px", background: showCurSchedule ? `${T.blue}12` : T.inputBg, border: `1px solid ${showCurSchedule ? `${T.blue}40` : T.inputBorder}`, borderRadius: 12, color: showCurSchedule ? T.blue : T.textSecondary, fontFamily: FONT, fontWeight: 600, fontSize: 12, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, textAlign: "left" }}
      >
       <span>Current Loan Amortization <span style={{ fontWeight: 500, color: T.textTertiary }}>· check our math against the statement</span></span>
       <span style={{ fontSize: 14, lineHeight: 1 }}>{showCurSchedule ? "▴" : "▾"}</span>
      </button>
      {showCurSchedule && (
       <div style={{ border: `1px solid ${T.separator}`, borderTop: "none", borderRadius: "0 0 12px 12px", padding: 12, marginTop: -2 }}>
        {/* Reconciliation line — the whole point of the drawer. */}
        <div style={{ fontSize: 11, lineHeight: 1.6, color: T.textSecondary, marginBottom: 10 }}>
         After <strong>{elapsed}</strong> payment{elapsed === 1 ? "" : "s"} the schedule lands at <strong style={{ color: T.text }}>{fmt(calc.refiScheduleNowBal)}</strong>.
         {delta == null ? " Enter the statement balance above to compare." : Math.abs(delta) < 1 ? " The statement matches it." : (
          <span style={{ color: delta < 0 ? T.green : T.orange, fontWeight: 600 }}>
           {" "}The statement says {fmt(refiCurrentBalance)}: {fmt(Math.abs(delta))} {delta < 0 ? "lower, so principal has been paid ahead" : "higher, so the assumptions are off (missed payments, a rate change, or a recast we don't know about)"}.
          </span>
         )}
        </div>
        <div style={{ overflowX: "auto" }}>
         <div style={{ minWidth: hasExtra ? 400 : 350 }}>
          <div style={{ display: "grid", gridTemplateColumns: cols, gap: 0, fontSize: 10, color: T.textTertiary, fontWeight: 600, paddingBottom: 6, borderBottom: `1px solid ${T.separator}`, fontFamily: MONO, letterSpacing: 0.4, textTransform: "uppercase" }}>
           <span>#</span><span>Date</span><span style={{ textAlign: "right" }}>P&I</span><span style={{ textAlign: "right" }}>Interest</span><span style={{ textAlign: "right" }}>Principal</span>{hasExtra && <span style={{ textAlign: "right" }}>Extra</span>}<span style={{ textAlign: "right" }}>Balance</span>
          </div>
          {visible.map(r => (
           <div key={r.m} style={{ display: "grid", gridTemplateColumns: cols, gap: 0, fontSize: 11, padding: "5px 0", borderBottom: `1px solid ${T.separator}`, fontFamily: FONT, background: r.isNow ? `${T.blue}12` : "transparent", opacity: r.isPast ? 1 : 0.55 }}>
            <span style={{ color: T.textTertiary }}>{r.m}</span>
            <span style={{ color: T.textSecondary }}>{r.label}{r.recast && <span style={{ color: T.orange, fontSize: 9, fontWeight: 700 }}> ▲</span>}</span>
            <span style={{ textAlign: "right", fontWeight: 600 }}>{fmt(r.pi)}</span>
            <span style={{ textAlign: "right", color: T.blue }}>{fmt(r.int)}</span>
            <span style={{ textAlign: "right", color: T.green }}>{fmt(r.prin)}</span>
            {hasExtra && <span style={{ textAlign: "right", color: T.orange }}>{r.extra > 0 ? fmt(r.extra) : "—"}</span>}
            <span style={{ textAlign: "right", color: r.isNow ? T.text : T.textSecondary, fontWeight: r.isNow ? 700 : 500 }}>{fmt(r.bal)}</span>
           </div>
          ))}
         </div>
        </div>
        <div style={{ fontSize: 10, color: T.textTertiary, marginTop: 8, lineHeight: 1.5 }}>
         Highlighted row = today ({elapsed} payment{elapsed === 1 ? "" : "s"} in). Rows past it are projections at the current rate.
         {sched.some(r => r.recast) && " ▲ marks the ARM recast."}
        </div>
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
         <button
          onClick={() => setCurSchedAll(v => !v)}
          style={{ flex: 1, padding: "8px 10px", background: `${T.blue}10`, border: `1px solid ${T.blue}30`, borderRadius: 10, color: T.blue, fontFamily: FONT, fontWeight: 600, fontSize: 11, cursor: "pointer" }}
         >
          {curSchedAll ? `Collapse to around today` : `Show all ${sched.length} payments`}
         </button>
         <button
          onClick={() => {
           const head = ["#", "Date", "P&I", "Interest", "Principal", "Extra", "Balance"];
           const rows = [head, ...sched.map(r => [r.m, r.label, r.pi.toFixed(2), r.int.toFixed(2), r.prin.toFixed(2), r.extra.toFixed(2), r.bal.toFixed(2)])];
           const blob = new Blob([rows.map(r => r.join(",")).join("\n")], { type: "text/csv" });
           const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `current-loan-amortization-${refiCurrentRate}pct.csv`; a.click();
           URL.revokeObjectURL(a.href);
          }}
          style={{ padding: "8px 12px", background: "none", border: `1px solid ${T.separator}`, borderRadius: 10, color: T.textSecondary, fontFamily: FONT, fontWeight: 600, fontSize: 11, cursor: "pointer" }}
         >
          ⬇ CSV
         </button>
        </div>
       </div>
      )}
     </div>
    );
   })()}
   {!refiClosedDate && !refiCurrentBalance && <Note label="Balance · needed" color={T.orange}>Enter the close date above and we'll estimate the balance, or enter the statement balance directly.</Note>}
   {!refiClosedDate && (
    <div className={rlStatement ? "rl-cq" : undefined}><div className={rlStatement ? "rl-g2" : undefined}>
     <Inp label="Remaining Months (manual)" value={refiRemainingMonths} onChange={setRefiRemainingMonths} prefix="" suffix="mos" />
    </div></div>
   )}
   {(refiAnnualTax > 0 || refiAnnualIns > 0) && !(calc.refiFromStatement && insDateInline) && (
    <div style={{ fontSize: 11, color: T.green, fontWeight: 600, marginTop: -4, marginBottom: 10 }}>
     ✓ Monthly: {refiAnnualTax > 0 ? `Tax ${fmt(refiAnnualTax / 12)}` : ""}{refiAnnualTax > 0 && refiAnnualIns > 0 ? " + " : ""}{refiAnnualIns > 0 ? `Ins ${fmt(refiAnnualIns / 12)}` : ""} = {fmt((refiAnnualTax + refiAnnualIns) / 12)}/mo
    </div>
   )}
   {maturityDetailNode}
   {calc.refiFromStatement && secondLienDetailNode}
   {!calc.refiFromStatement && (<>
   {/* ── Other liens & history (Christo 2026-07-28) ──
       A second has to be subordinated or paid off, and that choice moves the
       new loan amount and the CLTV. Its RATE is what earns the question: the
       new first has to beat the blended cost of both liens, not the first's
       rate alone. Modification and prepayment penalty are one question each,
       and both are printed on most statements. */}
   {refiBanner("Other Liens & History")}
   {secondLienNode}
   {[
    { label: "Ever modified, or in forbearance since origination?", value: refiModified, set: setRefiModified },
    // Flow 1 asks prepayment penalty up in Account Information — the
    // statement prints it there. Only the reconstruct flow asks it here.
    ...(!calc.refiFromStatement ? [{ label: "Prepayment penalty on the current note?", value: refiPrepayPenalty, set: setRefiPrepayPenalty }] : []),
   ].map((q) => (
    <div key={q.label} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", padding: "8px 0", borderTop: `1px dashed ${T.separator}` }}>
     <span style={{ fontSize: 13, fontWeight: 500, color: T.text }}>{q.label}</span>
     <div style={{ display: "flex", gap: 5 }}>
      {[["yes", "Yes"], ["no", "No"]].map(([v, label]) => (
       <button key={v} type="button" onClick={() => q.set(v)}
        style={{ padding: "5px 14px", borderRadius: 9999, fontSize: 11, fontWeight: 600, fontFamily: FONT, cursor: "pointer",
         background: q.value === v ? `${T.blue}22` : T.inputBg,
         border: q.value === v ? `2px solid ${T.blue}` : `1px solid ${T.separator}`,
         color: q.value === v ? T.blue : T.textSecondary }}>
        {label}
       </button>
      ))}
     </div>
    </div>
   ))}
   </>)}
   {/* Confidence. Only things that undermine the NUMBER downgrade it — a
       modification breaks a reconstruction but a statement balance is still
       ground truth, and a prepayment penalty changes the deal's economics,
       never the balance. */}
   {(calc.refiUnsure.length > 0 || calc.refiHardFlags.length > 0) && (
    <div style={{ background: T.card, border: `1px solid ${T.cardBorder}`, borderLeft: `3px solid ${T.orange}`, borderRadius: 12, boxShadow: T.cardShadow, padding: "8px 12px", marginTop: 10, marginBottom: 12 }}>
     <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: 1, color: T.orange, fontFamily: MONO, textTransform: "uppercase", marginBottom: 4 }}>
      {calc.refiConfidence === "verify" ? "Needs verification" : "Worth flagging"}
     </div>
     <div style={{ fontSize: 11, color: T.textSecondary, lineHeight: 1.6 }}>
      {calc.refiUnsure.length > 0 && <>Still unknown: {calc.refiUnsure.join(", ")}. </>}
      {calc.refiHardFlags.join(" ")}
     </div>
    </div>
   )}
   {/* The honest exit — they may not need a refinance at all. PMI cancels off
       the FIRST lien's LTV, so a second doesn't block it. */}
   {calc.refiPmiDropEligible && (
    <Note label="Refinance · check" color={T.green} title="They may not need a refinance" style={{ marginTop: 0, marginBottom: 12 }}>
     The balance is {((calc.refiEffBalance / refiHomeValue) * 100).toFixed(1)}% of value and they're still paying{" "}
     {fmt(refiCurrentMI)}/mo in mortgage insurance. They can likely request cancellation from the servicer,
     worth {fmt(refiCurrentMI * 12)} a year with no closing costs and no new loan.
    </Note>
   )}
   {!calc.refiFromStatement && insEffectiveDateNode}
   {/* The old standalone "Included in the current payment?" toggle section is
       gone (2026-08-04) — it drove the SAME refiCurEscrowTax/Ins flags as the
       taxes-and-insurance questions above, so it was the same question asked
       twice. The combined-monthly fallback stays for when the amounts are
       unknown but something is impounded. */}
   {calc.refiEscrowOn && refiAnnualTax <= 0 && refiAnnualIns <= 0 && (
    <Inp label="Current Monthly Escrow (Tax+Ins)" value={refiCurrentEscrow} onChange={setRefiCurrentEscrow} tip="If you don't know the annual amounts, enter your combined monthly escrow here." />
   )}
   {/* Estimated closing date drives the skipped-payment count — it is a
       function of the calendar, not a choice, so the old dropdown is gone
       (Christo 2026-07-22): fund by the 15th → skip 2, after → skip 1. */}
   {/* Both cells share a fixed-height label row and identical control heights
       so the date input and the pill sit on the same baseline (doc 7.23) —
       the explainer caption moved below the grid so it can't push the pill up. */}
   <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, alignItems: "start" }}>
    <div>
     <div style={{ display: "flex", alignItems: "center", height: 22, marginBottom: 6, fontSize: 13, fontWeight: 500, color: T.textSecondary, fontFamily: FONT }}>Skipped Payments</div>
     <div style={{ display: "flex", alignItems: "center", gap: 8, boxSizing: "border-box", height: 44, background: T.pillBg, borderRadius: 12, border: "1px solid transparent", padding: "0 14px" }}>
      <span style={{ fontSize: 14, fontWeight: 700, color: T.text, fontFamily: FONT }}>{refiSkipMonths} {refiSkipMonths === 1 ? "month" : "months"}</span>
      <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: 1, color: T.blue, background: `${T.blue}14`, border: `1px solid ${T.blue}30`, borderRadius: 9999, padding: "2px 7px" }}>AUTO</span>
     </div>
    </div>
   </div>
   <div style={{ fontSize: 10, color: T.textTertiary, marginTop: 4, marginBottom: 14, textAlign: "right" }}>Close by the 15th → skip 2 · after → skip 1</div>
   {/* Payoff readout — the LAST box in the section (doc 7.23): balance after
       any assumed payments + per-diem interest through the est. closing date
       + editable lender payoff fees. */}
   {refiCurrentBalance > 0 && calc.refiPayoffDays > 0 && (
    <div style={{ ...PLAID_BOX, padding: "14px 18px", marginBottom: 14 }}>
     <div style={{ ...PLAID_MONO, marginBottom: 6, display: "flex", justifyContent: "space-between" }}>
      <span>ESTIMATED PAYOFF</span>
      {calc.refiPaymentsBeforeClose > 0 && <span style={{ color: "rgba(255,255,255,0.78)", fontWeight: 500, fontFamily: FONT, letterSpacing: 0, textTransform: "none", fontSize: 12 }}>after {calc.refiPaymentsBeforeClose} payment{calc.refiPaymentsBeforeClose === 1 ? "" : "s"}</span>}
     </div>
     <div style={{ fontSize: 12, color: "rgba(255,255,255,0.85)", lineHeight: 1.5, marginBottom: 10 }}>
      Your current balance is not your payoff. Interest is paid in arrears and a refi skips your next payment, so the payoff runs about a month of interest ahead of the balance, plus the payoff fees.
     </div>
     <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10, alignItems: "end" }}>
      <div><div style={{ fontSize: 11, color: "rgba(255,255,255,0.78)" }}>Payoff Balance</div><div style={{ fontSize: 20, fontWeight: 700, fontFamily: FONT }}>{fmt(calc.refiPayoffBalance)}</div></div>
      <div><div style={{ fontSize: 11, color: "rgba(255,255,255,0.78)" }}>Per Diem</div><div style={{ fontSize: 20, fontWeight: 700, fontFamily: FONT }}>{fmt(calc.refiPayoffPerDiem)}/day</div></div>
      <div><div style={{ fontSize: 11, color: "rgba(255,255,255,0.78)" }}>Payoff Interest ({calc.refiPayoffDays}d)</div><div style={{ fontSize: 20, fontWeight: 700, fontFamily: FONT }}>{fmt(calc.refiPayoffInterest)}</div></div>
      {/* The fee stays an input on a white chip so it reads as editable on the gradient. */}
      <div style={{ marginBottom: -14 }}>
       <div style={{ fontSize: 11, color: "rgba(255,255,255,0.78)", marginBottom: 4 }} title="Lender payoff fees: reconveyance, recording, doc prep, wire. Typically ~$300. Included in the payoff amount.">Payoff fees (editable)</div>
       <div style={{ background: "#fff", borderRadius: 12 }}><Inp value={refiPayoffFees} onChange={setRefiPayoffFees} sm /></div>
      </div>
     </div>
     <div style={{ borderTop: "1px solid rgba(255,255,255,0.25)", marginTop: 8, paddingTop: 8, display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
      <div style={{ fontSize: 11, color: "rgba(255,255,255,0.78)" }}>{(calc.refiSecondPayoffAmt > 0 || calc.refiThirdPayoffAmt > 0 || calc.refiDebtPayoffTotal > 0) ? "First Lien Payoff" : "Payoff Amount"}</div>
      <div style={{ fontSize: 22, fontWeight: 800, fontFamily: FONT, color: "#fff" }}>{fmt(calc.refiPayoffAmount)}</div>
     </div>
     {/* Paid-off juniors + consolidated debts ride along: balance + per-diem. */}
     {(calc.refiSecondPayoffAmt > 0 || calc.refiThirdPayoffAmt > 0 || calc.refiDebtPayoffTotal > 0) && (<>
      {calc.refiSecondPayoffAmt > 0 && (
       <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: 4 }}>
        <div style={{ fontSize: 11, color: "rgba(255,255,255,0.78)" }}>+ {refiSecondKind === "heloc" ? "HELOC" : "Second"} Payoff{calc.refiSecondPayoffInterest > 0 ? ` (incl. ${fmt(calc.refiSecondPayoffInterest)} interest, ${calc.refiSecondPayoffDays}d)` : ""}</div>
        <div style={{ fontSize: 15, fontWeight: 700, fontFamily: FONT, color: "#fff" }}>{fmt(calc.refiSecondPayoffAmt)}</div>
       </div>
      )}
      {calc.refiThirdPayoffAmt > 0 && (
       <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: 4 }}>
        <div style={{ fontSize: 11, color: "rgba(255,255,255,0.78)" }}>+ Third Payoff{calc.refiThirdPayoffInterest > 0 ? ` (incl. ${fmt(calc.refiThirdPayoffInterest)} interest, ${calc.refiThirdPayoffDays}d)` : ""}</div>
        <div style={{ fontSize: 15, fontWeight: 700, fontFamily: FONT, color: "#fff" }}>{fmt(calc.refiThirdPayoffAmt)}</div>
       </div>
      )}
      {calc.refiDebtPayoffTotal > 0 && (
       <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: 4 }}>
        <div style={{ fontSize: 11, color: "rgba(255,255,255,0.78)" }}>+ Other Debt Payoffs{(calc.refiPaidDebts || []).length > 0 && ` (${calc.refiPaidDebts.length} debt${calc.refiPaidDebts.length === 1 ? "" : "s"})`}</div>
        <div style={{ fontSize: 15, fontWeight: 700, fontFamily: FONT, color: "#fff" }}>{fmt(calc.refiDebtPayoffTotal)}</div>
       </div>
      )}
      <div style={{ borderTop: "1px solid rgba(255,255,255,0.25)", marginTop: 8, paddingTop: 8, display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
       <div style={{ fontSize: 11, color: "rgba(255,255,255,0.78)" }}>Total Payoffs</div>
       <div style={{ fontSize: 22, fontWeight: 800, fontFamily: FONT, color: "#fff" }}>{fmt(calc.refiPayoffAmount + calc.refiSecondPayoffAmt + (calc.refiThirdPayoffAmt || 0) + (calc.refiDebtPayoffTotal || 0))}</div>
      </div>
     </>)}
    </div>
   )}
   {/* Debt consolidation — the other half of a cash-out (Christo 2026-08-25).
       The debts LIVE on the Debts tab (single source of truth); this lens
       lists the non-mortgage ones and flips each one's "Payoff at Close?"
       flag. Marked debts roll their payoff into the new loan and their
       retired payment onto the current side of every savings comparison. */}
   {refiPurpose === "Cash-Out" && (<>
    {/* Statement flow asks this up in the question cluster; the walk keeps
        the row only when there's no cluster to carry it. */}
    {!calc.refiFromStatement && (
     <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", padding: "8px 0" }}>
      <span style={{ fontSize: 13, fontWeight: 500, color: T.text }}>Paying off any other non-mortgage debt?</span>
      <YesNoSeg T={T} value={refiPayoffDebts} onYes={() => setRefiPayoffDebts(true)} onNo={() => setRefiPayoffDebts(false)} />
     </div>
    )}
    {refiPayoffDebts === true && (() => {
     const consumerDebts = (debts || []).filter(d => d.type !== "Mortgage" && d.type !== "HELOC");
     const CONSUMER_TYPES = ["Revolving", "Student Loan", "Auto Loan", "Auto Lease", "Installment", "Collection", "Other"];
     return (
      <div style={{ background: `${T.blue}08`, border: `1px solid ${T.blue}22`, borderRadius: 12, padding: "10px 12px", marginBottom: 12 }}>
       {debtFree ? (
        <Note label="Debts · debt-free" color={T.orange}>The Credit & Debts tab says debt-free. Turn that off there to consolidate debts here.</Note>
       ) : (<>
        <div style={{ fontSize: 11, color: T.textTertiary, lineHeight: 1.5, marginBottom: consumerDebts.length ? 8 : 4 }}>
         Balance, rate and payment drive the consolidation math. The balance rolls into the new loan, the payment joins the savings. These are the same debts as the Credit & Debts tab.
        </div>
        {consumerDebts.map((d) => {
         const on = d.payoff === "Yes - at Escrow";
         return (
          <div key={d.id} style={{ padding: "8px 0", borderBottom: `1px solid ${T.separator}` }}>
           <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 6 }}>
            <button onClick={() => calc.updateDebt(d.id, "payoff", on ? "No" : "Yes - at Escrow")} style={{
             padding: "5px 14px", borderRadius: 9999, fontSize: 11, fontWeight: 700, cursor: "pointer", fontFamily: FONT, transition: "all 0.2s",
             background: on ? `${T.green}18` : T.inputBg, color: on ? T.green : T.textSecondary,
             border: on ? `1.5px solid ${T.green}` : `1px solid ${T.separator}`,
            }}>{on ? "✓ Paying off" : "Pay off with refi"}</button>
            <button onClick={() => calc.removeDebt(d.id)} style={{ background: "none", border: "none", color: T.red, fontSize: 12, cursor: "pointer", fontFamily: FONT }}>Remove</button>
           </div>
           <div style={{ display: "grid", gridTemplateColumns: "1.3fr 1fr", gap: 8 }}>
            <TextInp label="Creditor" value={d.name} onChange={(v) => calc.updateDebt(d.id, "name", v)} sm />
            <Sel label="Type" value={d.type} onChange={(v) => calc.updateDebt(d.id, "type", v)} options={CONSUMER_TYPES} sm />
           </div>
           <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
            <Inp label="Balance" value={d.balance} onChange={(v) => calc.updateDebt(d.id, "balance", v)} sm />
            <Inp label="Rate" value={d.rate} onChange={(v) => calc.updateDebt(d.id, "rate", v)} prefix="" suffix="%" step={0.01} sm />
            <Inp label="Monthly Pmt" value={d.monthly} onChange={(v) => calc.updateDebt(d.id, "monthly", v)} sm />
           </div>
          </div>
         );
        })}
        <button onClick={() => calc.addDebt("Revolving", { payoff: "Yes - at Escrow" })} style={{ width: "100%", padding: 10, marginTop: 8, background: `${T.blue}12`, border: `1px dashed ${T.blue}44`, borderRadius: 10, color: T.blue, fontWeight: 600, fontSize: 12, cursor: "pointer", fontFamily: FONT }}>+ Add a debt to pay off</button>
        {calc.refiDebtPayoffTotal > 0 && (
         <div style={{ marginTop: 8, padding: "8px 10px", background: `${T.green}10`, borderRadius: 10, fontSize: 11, color: T.green, fontWeight: 600, lineHeight: 1.5 }}>
          Rolling {fmt(calc.refiDebtPayoffTotal)} of debt into the new loan{calc.refiDebtPmtSaved > 0 ? `, retiring ${fmt(calc.refiDebtPmtSaved)}/mo in payments` : ""}.
         </div>
        )}
       </>)}
      </div>
     );
    })()}
   </>)}
   {/* Cash Out drives the AUTO new-loan amount (payoff + debts + cash out).
       With a manual New Loan Amount set it does nothing, so it yields to a
       note instead of sitting there dead (Christo 2026-08-04). */}
   {refiPurpose === "Cash-Out" && (
    Math.abs((calc.refiNewLoanAmt || 0) - (calc.refiAutoLoanAmt || 0)) > 1
     ? <Note label="Cash out · how it's set" color={T.blue}>New Loan Amount is set manually on the payment section, so the cash out falls out of the difference. See Estimated Cash Out under Net Cash Out.</Note>
     : <Inp label="Cash Out Amount" value={refiCashOut} onChange={setRefiCashOut}
        tip="Cash in hand on top of the payoffs (including any debts being consolidated). Setting New Loan Amount manually replaces this." />
   )}
  </Card>
 </Sec>}
 {/* Current LTV / equity on the Plaid gradient (Christo 2026-11-24): same
     css as the Plaid background in lib/backgrounds.js, white type on it. */}
 {isRefi && (refiHomeValue > 0 || calc.refiEffBalance > 0) && <div style={{ ...T.band, borderRadius: 14, padding: "14px 18px", marginBottom: 14 }}>
  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
   {refiHomeValue > 0 && <div><div style={{ fontSize: 11, color: "rgba(255,255,255,0.78)" }}>Current LTV</div><div style={{ fontSize: 20, fontWeight: 700, fontFamily: FONT, color: "#fff" }}>{(calc.refiEffBalance / refiHomeValue * 100).toFixed(1)}%</div></div>}
   {refiHomeValue > 0 && <div><div style={{ fontSize: 11, color: "rgba(255,255,255,0.78)" }}>Current Equity</div><div style={{ fontSize: 20, fontWeight: 700, fontFamily: FONT, color: "#fff" }}>{fmt(refiHomeValue - calc.refiEffBalance)}</div></div>}
  </div>
 </div>}

 {/* ── Manual zip fallback (when auto-lookup fails) ── */}
 {(!lookupZip(propertyZip) && propertyZip.length >= 5) && (
 <Card>
  <div style={{ fontSize: 11, fontWeight: 600, color: T.orange, marginBottom: 6 }}>Zip not found. Set manually:</div>
  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
   <div>
    {propertyState === "California" ? (
     <SearchSelect label="City" value={city} onChange={setCity} options={CITY_NAMES} />
    ) : (
     <SearchSelect label="City" value={city} onChange={setCity} options={STATE_CITIES[propertyState] || []} />
    )}
   </div>
   <Sel label="State" value={propertyState} onChange={setPropertyState} options={["California", ...STATE_NAMES_PROP.filter(s => s !== "California")].map(s => ({value:s,label:s}))} req />
  </div>
 </Card>
 )}

 {/* Active Loan Option card removed (Christo 2026-09-23): the active
     scenario already shows in the sidebar (desktop) and the header's
     scenario pill (mobile); Compare lives in the nav. */}

 <GuidedNextButton />
</>);
}
