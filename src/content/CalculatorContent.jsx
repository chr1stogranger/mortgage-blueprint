import { pctText } from "../lib/pctText.js";
import Pennies, { showCents } from "../components/Pennies.jsx";
import { FONT, MONO } from "../lib/fonts.js";
import { pickVaStatus } from "../lib/vaEntitlement.js";
import { showSection } from "../lib/showSection.js";
import { useWidth } from "../lib/useWidth.js";
import { commaEdit, restoreCaret } from "../lib/liveComma.js";
import { liveRateFor, isEstimatedRate, rateSpreadFor, NON_QM } from "../lib/liveRates.js";
import { withAdj, fmtAdj, fmtRate, clampAdj, RATE_ADJ_PICKS, reasonsFor, RATE_ADJ_STEP, RATE_ADJ_MAX } from "../lib/rateAdj.js";
import React, { useState, useRef } from "react";
import TabCard from "../components/TabCard.jsx";
import CashToCloseSummary from "../components/CashToCloseSummary";
import NetPaymentLadder from "../components/NetPaymentLadder";
import PricePointPriceCheck from "../components/PricePointPriceCheck.jsx";
import InsuranceAreaLine, { InsuranceRowChips } from "../components/InsuranceAreaLine.jsx";
import { useSharedOpen } from "../lib/sharedOpen.js";
import { devCheckProps } from "../lib/devPropCheck.js";
import { refiStructureTargets, activeRefiStructure } from "../lib/refiStructures.js";
import { refiUpfrontRate, refiCashTable } from "../lib/refiUpfront.js";
import { NV_CITY_TAX_RATES } from "../citiesData.js";
import CityTaxRatesSheet from "../components/CityTaxRatesSheet.jsx";
import { canFrameTaxSite, openTaxSitePanel, openSite } from "../components/TaxSitePanel.jsx";
import { loanLimitsPath } from "../lib/seoPaths.js";
import { CA_CITY_TAX_INFO } from "../data/caTaxRates.js";
import { CA_FIXED_ASSESSMENT_CITIES } from "../data/caFixedAssessments.js";
import { CA_TAX_BILL_LOOKUP } from "../data/caTaxBillLookup.js";
import TaxBillPull from "../components/TaxBillPull.jsx";
import { getPMIRate, vaFundingFeeRate } from "../lib/finance.js";
import { miRemoval, miKindOf } from "../lib/miRemoval.js";
import { pmiDropOff } from "../lib/sideNotes.js";
import { downPctForLoan, unevenPct } from "../lib/loanLock.js";
import { repayPillar, HELOC_RULES } from "../lib/nonQm.js";
import { FLIP, isFlip } from "../lib/flip.js";
import { isAio, AIO_RULES } from "../lib/aio.js";
import PaymentShow from "../components/PaymentShow.jsx";
import CalhfaOptions from "../components/CalhfaOptions.jsx";
import { calhfaTypeName, calhfaBaseType, DPA_LOAN_TYPES } from "../lib/calhfa.js";
import LockedRateCard, { LockElsewhere, RateLockForm } from "../components/LockedRateCard.jsx";
import EscrowHit from "../components/EscrowHit.jsx";
import { Roll } from "../components/Motion.jsx";
import { playRateFx, RATE_FX_FLIGHT } from "../lib/rateFx.js";
import { amortPayment } from "../lib/payoffSim.js";
import { isInvestmentPurpose } from "../lib/occupancy.js";

// Dark mode, read off the theme: light type means a dark ground.
const isDarkTheme = (T) => { const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i.exec(String(T && T.text || "").replace(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i, "#$1$1$2$2$3$3")); const r = m ? m.slice(1).map((h) => parseInt(h, 16)) : (String(T && T.text || "").match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3).map(Number); return (r[0] * 299 + r[1] * 587 + r[2] * 114) / 1000 > 150; };
import { DscrPanel, AssetQualifierInputs, HelocPanel } from "../components/NonQmPanels.jsx";


// Inline-editable numeric value for Payment Breakdown rows (Insurance, HOA).
// Renders as a subtle dashed indigo chip at rest; becomes a focused input on tap.
// Stores comma-formatted display string while editing, commits the parsed number on blur.
function InlineEditValue({ value, onChange, T, cents }) {
  const [focused, setFocused] = useState(false);
  const [editStr, setEditStr] = useState(null);
  const inputRef = useRef(null);
  // Comma-group the INTEGER part only. Grouping the whole string walked the
  // decimals too, so insurance of 2000/12 = 166.66666666666666 rendered as
  // "$166.66,666,666,66" (Christo 2026-07-22).
  const fmtComma = (n) => {
    if (n === 0 || n === "0") return "0";
    if (n === "" || n == null) return "";
    const [int, dec] = String(n).split(".");
    const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return dec === undefined ? grouped : `${grouped}.${dec}`;
  };
  // Derived values (annualIns/12) carry full float precision. Round for display
  // only — the underlying value stays exact until the user actually edits it.
  const round2 = (n) => (typeof n === "number" && isFinite(n) ? Math.round(n * 100) / 100 : n);
  const display = focused
    ? (editStr !== null ? editStr : (value === 0 ? "" : fmtComma(round2(value))))
    : `$${fmtComma(cents || round2(value || 0) % 1 ? round2(value || 0).toFixed(2) : round2(value || 0))}`;
  return (
    <div style={{ display: "inline-flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
      <input
        ref={inputRef}
        type="text"
        inputMode="decimal"
        value={display}
        onFocus={() => { setFocused(true); setEditStr(null); }}
        onBlur={() => {
          setFocused(false);
          if (editStr !== null) {
            const n = parseFloat(editStr.replace(/,/g, ""));
            onChange(isNaN(n) ? 0 : n);
            setEditStr(null);
          }
        }}
        onChange={(e) => {
          const el = e.target, v = el.value;
          const raw = v.replace(/[^0-9.]/g, "");
          if (/^\d*\.?\d*$/.test(raw)) {
            // Commas while typing, caret kept after the same digit.
            const r = commaEdit(raw, v.slice(0, el.selectionStart ?? v.length).replace(/[^0-9.]/g, "").length);
            setEditStr(r.text); restoreCaret(el, r.caret);
            const n = parseFloat(raw);
            if (!isNaN(n)) onChange(n);
          }
        }}
        style={{
          background: focused ? T.inputBg : "transparent",
          border: focused ? `1.5px solid ${T.blue}` : `1px dashed ${T.blue}55`,
          borderRadius: 6,
          padding: "3px 8px",
          color: T.blue,
          fontSize: 14,
          fontWeight: 600,
          fontFamily: FONT,
          textAlign: "right",
          width: 88,
          outline: "none",
          cursor: "text",
          transition: "all 0.15s",
          letterSpacing: "-0.01em",
        }}
      />
      <span style={{ fontSize: 11, color: T.textTertiary, fontFamily: FONT }}>/mo</span>
    </div>
  );
}

// Compact inline editor for breakdown-table rows (Christo 2026-07-05: the
// customize pills under the tax table were redundant — numbers edit right in
// the table, gated by mini inline locks). Tight height per the FeeRow
// inline-editor rule: raw input, height 20, no wrapping margins.
function MiniEdit({ value, onChange, prefix = "", suffix = "", T, width = 76, autoFocus = false, ariaLabel }) {
  const [focused, setFocused] = useState(false);
  const [editStr, setEditStr] = useState(null);
  // autoFocus opens with the figure selected, so typing replaces it. The
  // select waits for the focused render, which swaps "$2,400" for "2400".
  const inputRef = useRef(null);
  const selectedOnce = useRef(false);
  React.useEffect(() => {
    const el = inputRef.current;
    if (!autoFocus || !el) return;
    el.focus();
    // A focus event isn't guaranteed here (a background tab), so say it.
    if (document.activeElement === el) { setFocused(true); setEditStr(null); }
  }, [autoFocus]);
  React.useEffect(() => {
    if (autoFocus && focused && !selectedOnce.current && inputRef.current) { selectedOnce.current = true; inputRef.current.select(); }
  }, [autoFocus, focused]);
  const fmtComma = (n) => {
    if (n === 0 || n === "0") return "0";
    if (n === "" || n == null) return "";
    // Commas in the whole part only: 1.1214 must not become "1.1,214".
    const [whole, frac] = String(n).split(".");
    return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (frac !== undefined ? "." + frac : "");
  };
  const shown = focused
    ? (editStr !== null ? editStr : (value === 0 ? "" : fmtComma(value)))
    : `${prefix}${fmtComma(value || 0)}`;
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
      <input
        type="text"
        inputMode="decimal"
        ref={inputRef}
        aria-label={ariaLabel}
        value={shown}
        onFocus={() => { setFocused(true); setEditStr(null); }}
        onBlur={() => {
          setFocused(false);
          if (editStr !== null) {
            const n = parseFloat(editStr.replace(/,/g, ""));
            onChange(isNaN(n) ? 0 : n);
            setEditStr(null);
          }
        }}
        onChange={(e) => {
          const el = e.target, v = el.value;
          const raw = v.replace(/[^0-9.]/g, "");
          if (/^\d*\.?\d*$/.test(raw)) {
            // Commas while typing, caret kept after the same digit.
            const r = commaEdit(raw, v.slice(0, el.selectionStart ?? v.length).replace(/[^0-9.]/g, "").length);
            setEditStr(r.text); restoreCaret(el, r.caret);
            const n = parseFloat(raw);
            if (!isNaN(n)) onChange(n);
          }
        }}
        style={{
          background: focused ? T.inputBg : "transparent",
          border: focused ? `1.5px solid ${T.blue}` : `1px dashed ${T.blue}55`,
          borderRadius: 6, padding: "0 6px", height: 20, boxSizing: "border-box",
          color: T.blue, fontSize: 12, fontWeight: 600, fontFamily: FONT,
          textAlign: "right", width, outline: "none", cursor: "text",
        }}
      />
      {suffix && <span style={{ fontSize: 10, color: T.textTertiary, fontFamily: FONT }}>{suffix}</span>}
    </span>
  );
}

// Keyboard activation for clickable divs given role="button": Enter and
// Space fire the same handler a click would.
const onKeyActivate = (fn) => (e) => {
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fn(e); }
};

export default function CalculatorContent(props) {
  // Payment-donut slot width — the ring scales to whatever room the card
  // leaves it (the live-preview panel can squeeze the column well under the
  // ring's old fixed 280px, Christo 2026-08-04).
  // The Rate card goes by its own width: two panels, or stacked when squeezed.
  const [rateCardRef, rateCardW] = useWidth();
  // A tapped rate tile (Chris 2026-12-05): light goes round the tile and the
  // new rate rolls into the rate box. Since 2026-12-06 a comet also flies from
  // the tile to the box (lib/rateFx.js) and the box waits for it to land
  // (`wait`). { label, from, n, wait } for two seconds.
  const [ratePick, setRatePick] = useState(null);
  React.useEffect(() => {
   if (!ratePick) return undefined;
   const t = setTimeout(() => setRatePick(null), ratePick.wait ? 2700 : 2100);
   return () => clearTimeout(t);
  }, [ratePick]);
  // The source under the tiles is a link to where the rates are published
  // (Chris 2026-12-07). Only Mortgage News Daily: the fallback feed has no
  // one page that shows these same figures.
  const rateSource = () => {
   const src = liveRates && liveRates.source;
   if (!src || !/Mortgage News Daily/i.test(src)) return src || "";
   return <a href="https://www.mortgagenewsdaily.com/mortgage-rates" target="_blank" rel="noopener noreferrer" title="Opens Mortgage News Daily's rate page in a new tab" style={{ color: T.blue, fontWeight: 600, textDecoration: "none" }}>{src}</a>;
  };
  const sweepOf = (label) => (ratePick && ratePick.label === label ? " bp-rate-sweep" : "");
  const rateRollText = (v) => {
   const dec = (x) => Math.min(3, Math.max(2, (String(Number(x) || 0).split(".")[1] || "").length));
   return (Number(v) || 0).toFixed(Math.max(dec(rate), dec(ratePick ? ratePick.from : rate)));
  };
  const donutSlotRef = useRef(null);
  const [donutSlotW, setDonutSlotW] = useState(0);
  const [donutLegendH, setDonutLegendH] = useState(0);
  // Desktop: the donut sizes to the right column's CONTENT height (price +
  // rate cards) so both columns end on one line and the payment card has no
  // dead band (Christo 2026-10-12). Measured from the first child's top to
  // the last child's bottom, which ignores the grid row's stretch.
  const rightColRef = useRef(null);
  const [rightColH, setRightColH] = useState(0);
  // Everything in the payment card that isn't the ring (escrow selector,
  // paddings), measured rather than assumed: a hard-coded 82px went stale when
  // the three-way escrow selector landed and the columns stopped lining up.
  const donutCardRef = useRef(null);
  const [donutOverhead, setDonutOverhead] = useState(0);
  // Re-measure after EVERY commit (guarded setState, so no loop): the row
  // resizes when the preview panel opens/closes/drags, and all of those are
  // React state changes that re-render this tree — a mount-time
  // ResizeObserver missed them when the node identity changed. A window
  // resize listener covers pure viewport changes.
  React.useEffect(() => {
    const el = donutSlotRef.current;
    if (!el) return;
    const w = Math.floor(el.clientWidth);
    setDonutSlotW(prev => (Math.abs(prev - w) > 1 ? w : prev));
    const lh = el.children[1] ? el.children[1].offsetHeight : 0;
    setDonutLegendH(prev => (Math.abs(prev - lh) > 1 ? lh : prev));
    // Natural height = padding + border + children (+ margins and gaps),
    // never the box itself: both cards stretch to the grid row, and measuring
    // a stretched box fed back into the ring size until it maxed out.
    const naturalH = (box, skip) => {
      const cs = getComputedStyle(box);
      let h = ["paddingTop", "paddingBottom", "borderTopWidth", "borderBottomWidth"].reduce((t, k) => t + (parseFloat(cs[k]) || 0), 0);
      const kids = [...box.children];
      h += (parseFloat(cs.rowGap) || 0) * Math.max(0, kids.length - 1);
      for (const ch of kids) {
        const c = getComputedStyle(ch);
        h += (parseFloat(c.marginTop) || 0) + (parseFloat(c.marginBottom) || 0) + (ch === skip ? (parseFloat(c.paddingTop) || 0) + (parseFloat(c.paddingBottom) || 0) : ch.offsetHeight);
      }
      return h;
    };
    const rc = rightColRef.current;
    if (rc && rc.firstElementChild && rc.lastElementChild) {
      const last = rc.lastElementChild;
      const lastH = props.loanStructureInQuickStart ? naturalH(last) : last.offsetHeight;
      const h = Math.round(last.getBoundingClientRect().top - rc.firstElementChild.getBoundingClientRect().top + lastH);
      setRightColH(prev => (Math.abs(prev - h) > 2 ? h : prev));
    }
    const dc = donutCardRef.current;
    if (dc && el) {
      const o = Math.round(naturalH(dc, el));
      setDonutOverhead(prev => (Math.abs(prev - o) > 1 ? o : prev));
    }
  });
  React.useEffect(() => {
    const onResize = () => {
      const el = donutSlotRef.current;
      if (!el) return;
      const w = Math.floor(el.clientWidth);
      setDonutSlotW(prev => (Math.abs(prev - w) > 1 ? w : prev));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  // Dev-only guard for curated-props drift (see src/lib/devPropCheck.js).
  if (import.meta.env.DEV) devCheckProps("CalculatorContent", props, ["T", "isDesktop", "refiPrebuiltRate", "calc", "fmt", "fmt2", "pct", "changedFields", "paySegs", "salesPrice", "setSalesPrice", "city", "taxState", "isRefi", "downPct", "setDownPct", "downMode", "setDownMode", "loanType", "setLoanType", "firstTimeBuyer", "includeEscrow", "setIncludeEscrow", "loanPurpose", "setLoanPurpose", "refiCurrentRate", "rate", "setRate", "term", "setTerm", "refiPurpose", "refiCashOut", "refiNewLoanAmtOverride", "setRefiNewLoanAmtOverride", "isPulse", "markTouched", "fetchRates", "ratesLoading", "ratesError", "liveRates", "fredApiKey", "userLoanTypeRef", "setAutoJumboSwitch", "autoJumboSwitch", "LOAN_TYPES", "vaUsage", "setVaUsage", "VA_USAGE", "getHighBalLimit", "UNIT_COUNT", "propType", "setPropType", "PROP_TYPES", "subjectRentalIncome", "setSubjectRentalIncome", "rentMode", "setRentMode", "unitRents", "setUnitRents", "occupiedUnits", "setOccupiedUnits", "rentUnitCount", "appreciationRate", "setAppreciationRate", "propertyState", "setPropertyState", "setCity", "propertyCounty", "setPropertyCounty", "STATE_NAMES_PROP", "CITY_NAMES", "STATE_CITIES", "propTaxMode", "STATE_PROPERTY_TAX_RATES", "taxRateLocked", "setTaxRateLocked", "taxExemptionLocked", "setTaxExemptionLocked", "taxBaseRateOverride", "setTaxBaseRateOverride", "propTaxExpanded", "setPropTaxExpanded", "fixedAssessments", "setFixedAssessments", "CITY_TAX_RATES", "taxExemptionOverride", "setTaxExemptionOverride", "propTaxCustomize", "setPropTaxCustomize", "pmiRateLocked", "setPmiRateLocked", "pmiRateOverride", "setPmiRateOverride", "pmiChartOverrides", "setPmiChartOverrides", "annualIns", "setAnnualIns", "setRefiAnnualIns", "refiAnnualTax", "setRefiAnnualTax", "refiTaxAssessedMode", "setRefiTaxAssessedMode", "refiNewEscrowTax", "setRefiNewEscrowTax", "refiNewEscrowIns", "setRefiNewEscrowIns", "hoa", "setHoa", "buydownType", "setBuydownType", "buydownPaidBy", "setBuydownPaidBy", "underwritingFee", "processingFee", "propertyZip", "setPropertyZip", "creditScore", "StopLight", "handlePillarClick", "allGood", "someGood", "refiPillarCount", "purchPillarCount", "refiLtvCheck", "PayRing", "Card", "Inp", "Sel", "Note", "SearchSelect", "InfoTip", "Icon", "GuidedNextButton", "ClusterContinue"]);
  const {
  T, isDesktop, calc, fmt, fmt2, pct,
  changedFields, paySegs,
  salesPrice, setSalesPrice, city, taxState,
  isRefi, downPct, setDownPct, downMode, setDownMode, loanLock = null, setLoanLock,
  loanType, setLoanType, firstTimeBuyer,
  includeEscrow, setIncludeEscrow, escrowInsWaived, setEscrowInsWaived,
  loanPurpose, setLoanPurpose, refiPrebuiltRate = false,
  refiCurrentRate: refiCurrentRateRaw, rate, setRate, term, setTerm,
  refiPurpose, refiCashOut,
  refiNewLoanAmtOverride, setRefiNewLoanAmtOverride,
  isPulse, markTouched,
  fetchRates, ratesLoading, ratesError, liveRates, fredApiKey, rateCustom, applyMarketRate, calhfaApi = null,
  rateAdj = 0, rateAdjReason = "", rateAdjSetAt = "", rateAdjs = null, setRateAdjustment, canAdjustRate = false, rateAdjLo = null,
  userLoanTypeRef, setAutoJumboSwitch, autoJumboSwitch,
  LOAN_TYPES, vaUsage, setVaUsage, VA_USAGE, vaElig, setVaElig,
  nonQm = null, setNonQm = null, setTab = null, flip = null, setFlip = null, aio = null, setAio = null, aioView = null,
  getHighBalLimit, UNIT_COUNT,
  propType, setPropType, PROP_TYPES,
  subjectRentalIncome, setSubjectRentalIncome,
  rentMode = "total", setRentMode, unitRents = [], setUnitRents,
  occupiedUnits = 1, setOccupiedUnits, rentUnitCount = 0,
  appreciationRate, setAppreciationRate,
  propertyState, setPropertyState, setCity,
  propertyCounty, setPropertyCounty,
  STATE_NAMES_PROP, CITY_NAMES, STATE_CITIES,
  propTaxMode, STATE_PROPERTY_TAX_RATES,
  taxRateLocked, setTaxRateLocked,
  taxExemptionLocked, setTaxExemptionLocked,
  taxBaseRateOverride, setTaxBaseRateOverride,
  propTaxExpanded: propTaxExpandedMine, setPropTaxExpanded: setPropTaxExpandedMine,
  fixedAssessments, setFixedAssessments, resetFixedAssessments,
  taxBill = null,
  taxBillNudge = false,
  CITY_TAX_RATES,
  taxExemptionOverride, setTaxExemptionOverride,
  propTaxCustomize, setPropTaxCustomize,
  pmiRateLocked, setPmiRateLocked,
  pmiRateOverride, setPmiRateOverride,
  pmiChartOverrides, setPmiChartOverrides,
  pmiSource = "radian", setPmiSource,
  annualIns, setAnnualIns, setRefiAnnualIns, refiAnnualTax, setRefiAnnualTax, refiTaxAssessedMode, setRefiTaxAssessedMode,
  refiNewEscrowTax, setRefiNewEscrowTax, refiNewEscrowIns, setRefiNewEscrowIns,
  hoa, setHoa,
  buydownType, setBuydownType, buydownPaidBy, setBuydownPaidBy,
  underwritingFee, processingFee,
  propertyZip, setPropertyZip, creditScore,
  StopLight, handlePillarClick,
  allGood, someGood, refiPillarCount, purchPillarCount, refiLtvCheck,
  PayRing, Card, Inp, Sel, Note, SearchSelect, InfoTip, Icon,
  GuidedNextButton, ClusterContinue, rateLockApi = null, escrowAddOn = null,
} = props;
  // The ARM "as of" view (Current period / next adjustment …) reprices the
  // current loan; this card shows the rate of the view, not the typed one.
  const refiCurrentRate = calc?.refiCurRateEff ?? refiCurrentRateRaw;

  // pmiExpanded is kept for API compatibility, but the calculation toggle is driven by propTaxExpanded
  // so that Property Tax and PMI breakdowns expand/collapse together.
  // Every disclosure here follows the presenter (lib/sharedOpen.js, Chris 2026-12-03).
  const [propTaxExpanded, setPropTaxExpanded] = useSharedOpen("pay.tax", false, [propTaxExpandedMine, setPropTaxExpandedMine]);
  const [pmiExpanded, setPmiExpanded] = useSharedOpen("pay.pmiCalc");
  const [cityRatesOpen, setCityRatesOpen] = useState(false);
  // No purchase price yet: the tax, insurance and cost figures would be
  // starting assumptions against a $0 house, so they read "--" (2026-12-04).
  const noPrice = !isRefi && !(salesPrice > 0);
  const [piExpanded, setPiExpanded] = useSharedOpen("pay.piSplit"); // Principal & Interest split disclosure
  // A ?listing= flyer opens with its buydown already mapped out — show the
  // year table instead of a collapsed "Details" link (MortgageBlueprint sets
  // buydownAutoOpen while that listing's scenario is on screen). Opens on the
  // rising edge only (adjust-state-during-render), so a manual collapse sticks.
  const buydownAutoOpen = !!props.buydownAutoOpen && props.buydownType !== "none";
  const [buydownExpanded, setBuydownExpanded] = useSharedOpen("pay.buydown", buydownAutoOpen); // Temporary buydown disclosure (B2)
  const [buydownAutoSeen, setBuydownAutoSeen] = useState(buydownAutoOpen);
  if (buydownAutoOpen !== buydownAutoSeen) {
    setBuydownAutoSeen(buydownAutoOpen);
    if (buydownAutoOpen) setBuydownExpanded(true);
  }
  // Advanced net-payment ladder (rent → tax savings → equity → appreciation).
  // Closed at rest so the Payment Breakdown card keeps the fixed height that
  // bottom-aligns it with Cash-to-Close on desktop.
  const [advancedOpen, setAdvancedOpen] = useSharedOpen("pay.advanced");
  // ── Rent line in Payment Breakdown ──
  // rentUnitCount comes from MortgageBlueprint (the same count its per-unit
  // sum effect uses): rented units on a primary, every unit on an investment.
  const isInvestPurchase = !isRefi && loanPurpose === "Purchase Investment";
  const isAduProp = propType === "Single Family with ADU";
  const totalUnits = (UNIT_COUNT && UNIT_COUNT[propType]) || 1;
  const isPrimaryPurchase = !isRefi && loanPurpose === "Purchase Primary";
  // A 2–4 unit owner who lives in every unit has nothing to rent: no rent
  // lines, but the "You live in" picker must stay so they can change it back.
  const occupiesAll = isPrimaryPurchase && totalUnits >= 2 && rentUnitCount === 0;
  const rentEligible = !isRefi && rentUnitCount > 0 && (isInvestPurchase || isPrimaryPurchase);
  const [rentOpen, setRentOpen] = useSharedOpen("pay.rent");
  const perUnit = rentMode === "perUnit" && rentUnitCount > 1;
  const showRentRows = (subjectRentalIncome || 0) > 0 || rentOpen || perUnit;
  const netMode = rentEligible && showRentRows;
  const rentNoun = isInvestPurchase ? "rent" : isAduProp ? "ADU rent" : "unit rents";
  const rentLabel = isInvestPurchase ? "Expected rent" : isAduProp ? "ADU rent" : `Unit rents (${rentUnitCount} ${rentUnitCount > 1 ? "units" : "unit"})`;
  // Rented units are numbered after the ones the owner occupies; an
  // investment ADU is the main house plus the ADU.
  const unitLabels = Array.from({ length: rentUnitCount }, (_, i) => (
   isInvestPurchase ? (isAduProp ? (i === 0 ? "Main house" : "ADU") : `Unit ${i + 1}`) : `Unit ${totalUnits - rentUnitCount + i + 1}`
  ));
  const unitRentVals = unitLabels.map((_, i) => Number(unitRents[i]) || 0);
  const occupyChoices = isPrimaryPurchase && totalUnits >= 2
   ? Array.from({ length: totalUnits }, (_, i) => i + 1) : [];
  // One picker, rendered in the rent block or (living in every unit) alone.
  const occupyPicker = occupyChoices.length > 1 && (
   <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", paddingLeft: occupiesAll ? 0 : 14, minHeight: 26 }}>
    <span style={{ fontSize: 12, color: T.textSecondary, fontFamily: FONT }}>You live in</span>
    <div role="group" aria-label="Units you occupy" style={{ display: "inline-flex", background: T.pillBg, borderRadius: 9999, padding: 2 }}>
     {occupyChoices.map(n => (
      <button key={n} type="button" aria-pressed={occupiedUnits === n} onClick={() => setOccupiedUnits(n)}
       style={{ border: "none", cursor: "pointer", fontSize: 11, fontWeight: 600, fontFamily: FONT, borderRadius: 9999, padding: "3px 10px", lineHeight: 1.3,
        background: occupiedUnits === n ? T.blue : "transparent", color: occupiedUnits === n ? "#fff" : T.textSecondary }}>
       {n}
      </button>
     ))}
    </div>
    <span style={{ fontSize: 12, color: T.textSecondary, fontFamily: FONT }}>of {totalUnits} units{occupiesAll ? " · nothing rented" : ""}</span>
   </div>
  );
  const setUnitRent = (i, v) => {
   const next = unitRentVals.slice();
   next[i] = Math.max(0, Math.min(50000, v));
   setUnitRents(next);
  };
  // Switching to per-unit splits the current total evenly (remainder on the
  // first unit) unless the saved per-unit figures already add up to it.
  const pickRentMode = (m) => {
   if (m === "perUnit" && rentMode !== "perUnit") {
    const total = Math.round(Number(subjectRentalIncome) || 0);
    if (unitRentVals.reduce((a, b) => a + b, 0) !== total) {
     const each = Math.floor(total / rentUnitCount);
     setUnitRents(unitLabels.map((_, i) => each + (i === 0 ? total - each * rentUnitCount : 0)));
    }
   }
   setRentMode(m);
  };
  // Swiped-away notes (Christo 2026-10-01). A dismissal lasts until the
  // condition clears: escrow back on / loan back under the limit re-arms it.
  const [hiddenAlerts, setHiddenAlerts] = useState({}); // alert key → swiped away
  // Height of the open Advanced ladder. Cash To Close parks the same height
  // BELOW its card, so its total band stays level with Total Payment instead
  // of stretching down to the ladder's bottom (Christo 2026-09-23).
  const ladderRef = useRef(null);
  const [ladderH, setLadderH] = useState(0);
  React.useEffect(() => {
    const el = ladderRef.current;
    if (!advancedOpen || !el) { setLadderH(0); return; }
    const measure = () => setLadderH(el.offsetHeight);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [advancedOpen]);
  // Advanced PMI rate chart (LO-editable Radian matrix for the current FICO band).
  const [pmiChartOpen, setPmiChartOpen] = useSharedOpen("pay.pmiChart");
  // Live-rates popup — opens when user clicks the inline '✓ Live' pill in the Rate
  // card. Holds the 6 rate-type options without taking permanent UI space.
  const [ratesPopupOpen, setRatesPopupOpen] = useState(false);

  // Inline expansion in Payment Breakdown — chevron next to Tax/PMI toggles the
  // breakdown table directly inside the Payment Breakdown card (no jump-and-scroll).
  // Reuses the existing propTaxExpanded / pmiExpanded state from the parent.
  const toggleTaxInline = () => setPropTaxExpanded(!propTaxExpanded);
  const togglePmiInline = () => setPmiExpanded(!pmiExpanded);
  const togglePiInline = () => setPiExpanded(!piExpanded);
  // Guided step 9: expanding the carets IS the advance gesture. Declarative
  // effect (not click handlers) so stale closures / pre-expanded carets can
  // never soft-lock the step — whenever the required carets are open, mark it.
  React.useEffect(() => {
    const explored = (!includeEscrow || propTaxExpanded) && ((calc.monthlyMI || 0) === 0 || pmiExpanded);
    if (explored && markTouched) markTouched("payment-breakdown-done");
  }, [propTaxExpanded, pmiExpanded, includeEscrow, calc.monthlyMI]);

  // Helper values used by the inline Tax breakdown
  const taxAutoRate = calc.autoTaxRate;
  const taxCityLabel = propertyState === "California" ? (city || "CA") : (propertyState || "State");
  const taxAnyUnlocked = !taxRateLocked || !taxExemptionLocked;
  // City range from the same table the calculator site uses (Christo 2026-11-29).
  const fixedRow = propertyState === "California" ? CA_FIXED_ASSESSMENT_CITIES[city] : null;
  const usd0 = (n) => "$" + n.toLocaleString("en-US");
  const fixedTip = fixedRow
    ? `Mello-Roos, bonds, parcel taxes. In ${city} they often run ${usd0(fixedRow.low)} to ${usd0(fixedRow.high)} a year, so we start at ${usd0(fixedRow.est)}. Check the county tax bill.`
    : "Mello-Roos, bonds, parcel taxes. Check your county tax bill.";
  const taxDisplayRate = taxBaseRateOverride > 0 ? taxBaseRateOverride : taxAutoRate * 100;

  // How the mortgage insurance comes off (lib/miRemoval.js), with dates on a
  // conventional loan from the regular payment schedule.
  const miOff = miRemoval({ kind: miKindOf(loanType), ltv: isRefi ? (calc.refiNewLTV || 0) : (calc.ltv || 0), termYears: term });
  const miOffDates = (() => {
    if (!miOff || loanType !== "Conventional") return null;
    const L = isRefi ? (calc.refiNewBaseLoan || 0) : (calc.baseLoan || calc.loan || 0);
    const l = isRefi ? (calc.refiNewLTV || 0) : (calc.ltv || 0);
    const d = l > 0 ? pmiDropOff({ loan: L, annualRate: rate, termYears: term, value: L / l, firstPayment: calc.firstPayDate || null }) : null;
    if (!d) return null;
    const when = (x) => x.date ? x.date.toLocaleDateString("en-US", { month: "short", year: "numeric" }) : `year ${Math.ceil(x.n / 12)}`;
    const out = [];
    if (d.at80) out.push(["Ask at 80%", when(d.at80)]);
    if (d.at78) out.push(["Ends at 78%", when(d.at78)]);
    return out.length ? out : null;
  })();

  // Helper values used by the inline PMI breakdown
  const miLabel = loanType === "FHA" ? "Mortgage Insurance Premium (MIP)"
                : loanType === "VA"  ? "VA Funding Fee"
                : "Private Mortgage Insurance (PMI)";
  // On a refi these must come from the NEW loan (refiNewBaseLoan / refiNewLTV /
  // refiMiRate / refiNewMI) — calc.baseLoan/ltv/pmiRate/monthlyMI are
  // purchase-shaped and wrong there, same story as the dispPI note below.
  const miLoan = isRefi ? (calc.refiNewBaseLoan || 0) : (calc.baseLoan || calc.loan);
  const miLtv = isRefi ? (calc.refiNewLTV || 0) : (calc.ltv || 0);
  const miRate = isRefi ? (calc.refiMiRate || 0) : (calc.pmiRate || 0);
  const monthlyMI = isRefi ? (calc.refiNewMI || 0) : (calc.monthlyMI || 0);

  // Temporary buydown (B2): hide the row entirely when there's no loan/term
  // to model (matches how sibling rows guard on their inputs).
  const showBuydownRow = (calc.loan || 0) > 0 && (Number(term) || 0) > 0;
  const miZeroReason = monthlyMI === 0 ? (
    loanType === "VA" ? "No monthly MI on VA loans (one-time funding fee applies at close)."
    : loanType === "Jumbo" ? "Jumbo loans typically do not carry PMI."
    : miLtv <= 0.80 ? `Your LTV of ${pct(miLtv, 1)} is at or below 80%. No PMI required.`
    : "Not required for this scenario."
  ) : null;

  // ── Payment components, mode-aware ──
  // On a refi the payment is built from the NEW loan (refiNewLoanAmt →
  // refiNew*); calc.pi/monthlyTax/ins/monthlyMI describe the purchase-shaped
  // baseLoan (homeValue × (1−downPct)) and are WRONG there. The breakdown card
  // used calc.pi for its P&I row while the total band used displayPayment
  // (refi-correct), so one card showed $8,082 P&I over a $4,830 total —
  // Christo's screenshot, 2026-07-22. Every consumer below (rows, donut
  // legend, split disclosure, true-cost strip) draws from these.
  // A standalone HELOC keeps the current first, so its rows are the CURRENT
  // loan's, with the HELOC payment as one more line (helocPmt below).
  const helocAlone = !!(calc.heloc && calc.heloc.standalone);
  // Insurance row: the "Annual" link opens a line to type the yearly premium.
  // It also holds what homes in the ZIP pay (California): no line of its own
  // under the row, only inside the chevron (Chris 2026-12-03).
  const [insAnnualOpen, setInsAnnualOpen] = useSharedOpen("pay.insAnnual");
  const insOpenedHere = useRef(false); // focus the box only for whoever clicked, never a follower
  const [miOffOpen, setMiOffOpen] = useSharedOpen("pay.miOff");
  // Refi insurance comes from refiAnnualIns (the current policy carries over).
  const setInsYear = (yr) => (isRefi && setRefiAnnualIns ? setRefiAnnualIns(yr) : setAnnualIns(yr));
  const dispPI = helocAlone ? (calc.refiEffPI || 0) : isRefi ? (calc.refiNewPi || 0) : (calc.pi || 0);
  const dispPrin = helocAlone ? (calc.refiCurPrinThisMonth || 0) : isRefi ? (calc.refiNewPrinThisMonth || 0) : (calc.monthlyPrinReduction || 0);
  const dispTax = helocAlone ? (calc.refiCurMonthlyTax || 0) : isRefi ? (calc.refiNewMonthlyTax || 0) : (calc.monthlyTax || 0);
  const dispIns = helocAlone ? (calc.refiCurMonthlyIns || 0) : isRefi ? (calc.refiNewMonthlyIns || 0) : (calc.ins || 0);
  const dispMI = helocAlone ? (calc.refiCurrentMI || 0) : isRefi ? (calc.refiNewMI || 0) : (calc.monthlyMI || 0);
  const helocPmt = helocAlone ? (calc.heloc.pmts ? calc.heloc.pmts.ioPayment : 0) : (calc.piggyHelocPmt || 0);
  // Which components the NEW loan escrows. Purchase keeps the single master
  // toggle; refi is per-component (Christo 2026-07-22).
  // Purchase: three modes since 2026-10-12 (Tax + Ins / Tax only / P&I only).
  // Standalone HELOC: the current loan's escrow is whatever its statement
  // collects, shown as one Escrow line so the rows add up to the payment.
  const helocEscrow = helocAlone ? (calc.refiCurEscrowMo || 0) : 0;
  const escTax = helocAlone ? false : isRefi ? !!refiNewEscrowTax : (calc.purchEscTax ?? includeEscrow);
  const escIns = helocAlone ? false : isRefi ? !!refiNewEscrowIns : (calc.purchEscIns ?? includeEscrow);
  const excludedEscrowAmt = (escTax ? 0 : dispTax) + (escIns ? 0 : dispIns);

  // Legend rows for the donut — principal / interest / tax / insurance (+ MI when present)
  // The compact 5-pillar (3 on refi) qualification row. Desktop renders it in
  // the right column's row 2; phones render it right under the loan strip.
  // The Overview hides it on a purchase (`hidePillarRow`, Chris 2026-12-02):
  // the Pre-Qualified? section with the house sits right under Monthly Payment
  // there, so the row only repeated it. With the tiles gone the loan strip
  // stretched across both columns, three figures in mostly white space, so on
  // desktop it goes too (`stripHidden`): Loan Amount and its LTV sit in the top
  // bar, Cash to Close was already there and under its own card, and the bar's
  // Loan Amount dropdown carries the county limits. Phones keep the strip.
  const hidePillarRow = !!props.hidePillarRow;
  const stripHidden = isDesktop && hidePillarRow;
  const renderPillars = (compact) => {
    const rp = repayPillar(calc, { fmt, pct, loanType });
    const rpSub = rp.sub.replace(" / ", "/");
    const helocAlone = calc.heloc && calc.heloc.standalone;
    const compactChecks = isRefi ? [
     { label: "FICO",     ok: calc.ficoCheck === "Good!" ? true : calc.ficoCheck === "—" ? null : false, sub: creditScore > 0 ? `${creditScore}/${calc.ficoMin}+` : "—" },
     { label: rp.label,   ok: rp.ok,                                                                     sub: rp.ok === null && rp.label === "DTI" ? "—" : rpSub },
     helocAlone
      ? { label: "CLTV",  ok: refiLtvCheck === "Good!" ? true : refiLtvCheck === "—" ? null : false,     sub: calc.heloc.line.cltv > 0 ? `${pct(calc.heloc.line.cltv, 0)}/${Math.round(HELOC_RULES.maxCltv * 100)}%` : "—" }
      : { label: "LTV",   ok: refiLtvCheck === "Good!" ? true : refiLtvCheck === "—" ? null : false,     sub: calc.refiNewLTV > 0 ? `${pct(calc.refiNewLTV, 0)}${calc.refiMaxLtv == null ? "" : `/${Math.round(calc.refiMaxLtv * 100)}%`}` : "—" },
    ] : [
     { label: "FICO",     ok: calc.ficoCheck === "Good!" ? true : calc.ficoCheck === "—" ? null : false, sub: creditScore > 0 ? `${creditScore}/${calc.ficoMin}+` : "—" },
     { label: "Down",     ok: !(salesPrice > 0) ? null : calc.dpWarning === null,                         sub: salesPrice > 0 ? `${pctText(downPct)}%/${calc.minDPpct}%+` : "—" },
     { label: rp.label,   ok: rp.ok,                                                                     sub: rp.ok === null && rp.label === "DTI" ? "—" : rpSub },
     { label: "Cash",     ok: calc.cashCheck === "Good!" ? true : calc.cashCheck === "—" ? null : false, sub: calc.totalForClosing > 0 ? fmt(calc.totalForClosing) : "—" },
     { label: "Reserves", ok: calc.resCheck  === "Good!" ? true : calc.resCheck  === "—" ? null : false, sub: calc.totalReserves > 0 ? fmt(calc.totalReserves) : "—" },
    ];
    // Mirrors the left cell exactly: overline, then a grid that flexes to fill
    // the shared row height so both rows of tiles end up identical.
    return (
     compact ? (
      // Phones: one row of small pills inside a single card, right under the
      // loan strip, so the screenshot carries qualification too.
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${compactChecks.length}, 1fr)`, gap: 2, background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 16, boxShadow: T.cardShadow, padding: "7px 4px", marginBottom: 8 }}>
       {compactChecks.map((c, i) => {
        const color = c.ok === true ? T.green : c.ok === null ? T.textTertiary : T.red;
        return (
         <div key={i} role="button" tabIndex={0} onClick={() => handlePillarClick && handlePillarClick(c.label)} onKeyDown={onKeyActivate(() => handlePillarClick && handlePillarClick(c.label))} title={`${c.label}: ${c.sub}. Tap for details`}
          style={{ display: "flex", flexDirection: "column", alignItems: "center", cursor: "pointer", minWidth: 0 }}>
          <div style={{ width: 17, height: 17, borderRadius: "50%", background: c.ok === true ? T.green : c.ok === null ? T.ringTrack : T.red, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: 10, fontWeight: 800, marginBottom: 2 }}>
           {c.ok === true ? "✓" : c.ok === null ? "?" : "✕"}
          </div>
          <div style={{ fontSize: 10, fontWeight: 700, color, fontFamily: FONT, lineHeight: 1 }}>{c.label}</div>
          <div style={{ fontSize: 8.5, color: T.textTertiary, marginTop: 2, fontFamily: FONT, lineHeight: 1.2, textAlign: "center", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>{c.sub}</div>
         </div>
        );
       })}
      </div>
     ) :
     <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
      {/* Overline — the row read as unlabeled colored tiles next to two titled
          cards (Christo 2026-07-19). Matches the CashToCloseSummary band. */}
      <div style={{ fontSize: 11, fontWeight: 700, color: T.blue, letterSpacing: "0.12em", textTransform: "uppercase", fontFamily: FONT, marginBottom: 8, paddingLeft: 2 }}>
       Qualification · {compactChecks.filter(c => c.ok === true).length} of {compactChecks.length} Pillars
      </div>
      {/* One strip (Christo 2026-10-01): five tall tiles were mostly white
          space. A pillar with no data says what to add instead of "—". */}
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${compactChecks.length}, 1fr)`, background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 18, boxShadow: T.cardShadow, padding: "12px 6px", marginBottom: 12, flex: 1, alignItems: "center" }}>
      {compactChecks.map((c, i) => {
       const color = c.ok === true ? T.green : c.ok === null ? T.textSecondary : T.red;
       const hint = c.sub === "—" ? ({ FICO: "add FICO", DTI: "add income", Cash: "add assets", Reserves: "add assets", LTV: "add balance" }[c.label] || "—") : null;
       return (
        <div key={i} role="button" tabIndex={0} onClick={() => handlePillarClick && handlePillarClick(c.label)} onKeyDown={onKeyActivate(() => handlePillarClick && handlePillarClick(c.label))} title={`${c.label}: ${hint || c.sub}. Click for details`}
         style={{ display: "flex", flexDirection: "column", alignItems: "center", cursor: "pointer", minWidth: 0, padding: "0 2px" }}>
         <div style={{ width: 26, height: 26, borderRadius: "50%", background: c.ok === true ? T.green : c.ok === null ? T.ringTrack : T.red, display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", fontSize: 13, fontWeight: 800, marginBottom: 5 }}>
          {c.ok === true ? "✓" : c.ok === null ? "?" : "✕"}
         </div>
         <div style={{ fontSize: 12, fontWeight: 700, color, fontFamily: FONT, lineHeight: 1 }}>{c.label}</div>
         <div style={{ fontSize: 11, color: hint ? T.blue : T.textTertiary, fontWeight: hint ? 600 : 400, marginTop: 3, fontFamily: FONT, lineHeight: 1.2, textAlign: "center", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}>{hint || c.sub}</div>
        </div>
       );
      })}
      </div>
     </div>
    );
  };

  // Desktop payment card gets the bigger legend/gaps only when it's wide
  // enough; a narrow desktop window falls back to the phone sizes.
  const roomyDonut = isDesktop && donutSlotW >= 440;
  // The Price / Down card is as wide as the donut slot (the columns are equal),
  // so the same measurement says whether Loan Amount fits as a third column.
  const loanThree = stripHidden && (donutSlotW || 520) >= 510;
  // Desktop ring size. It takes the height the right column gives the card
  // and all the width the legend doesn't need (Chris 2026-11-21: a fixed 46%
  // of the width left a small ring floating in a tall card). Without a
  // measured height (loan structure outside Quick Start) it keeps the old cap.
  const donutHeightCap = props.loanStructureInQuickStart && rightColH > 200 ? rightColH - (donutOverhead || (isRefi ? 36 : 82)) : 0;
  const donutSideSize = Math.max(124, Math.min(
    donutHeightCap ? 340 : 250,
    donutHeightCap || 999,
    Math.max(((donutSlotW || 520) - 28) * 0.46, (donutSlotW || 520) - (roomyDonut ? 28 + 16 + 200 : 14 + 150)),
  ));
  // A narrow, tall card (two columns squeezed by the sidebar or the preview
  // panel) has height to spare and no width: there the ring sits above the
  // legend, when that makes it clearly bigger.
  const donutStackSize = donutHeightCap && donutLegendH && !roomyDonut ? Math.min(340, donutSlotW, donutHeightCap - donutLegendH - 16) : 0;
  const donutStacked = donutStackSize > donutSideSize * 1.15;
  const donutSize = donutStacked ? donutStackSize : donutSideSize;
  // All-in ring (Christo 2026-11-30): the headline is everything the
  // borrower pays each month in every escrow mode. Tax / insurance that
  // aren't escrowed and HOA join the ring as their own segments, and the
  // mortgage payment sits small under the total whenever the two differ.
  // Insurance is violet and HOA slate (Chris 2026-12-04: the green read as
  // "good news" beside the mint that means money saved).
  const INS_COLOR = T.purple || "#8B7BF0", HOA_COLOR = "#94A3B8";
  const outTax = !helocAlone && !escTax && dispTax > 0 ? dispTax : 0;
  const outIns = !helocAlone && !escIns && dispIns > 0 ? dispIns : 0;
  const outHoa = !helocAlone && hoa > 0 ? hoa : 0;
  // A second lien that stays on a refinance keeps its own payment (2026-12-23).
  const outLien = !helocAlone && isRefi && calc.refiLienPmtKept > 0 ? calc.refiLienPmtKept : 0;
  const outsideTotal = outTax + outIns + outHoa + outLien;
  const ringSegs = [
   ...paySegs,
   ...(outTax ? [{ v: outTax, c: T.orange, l: "Tax" }] : []),
   ...(outIns ? [{ v: outIns, c: INS_COLOR, l: "Insurance" }] : []),
   ...(outHoa ? [{ v: outHoa, c: HOA_COLOR, l: "HOA" }] : []),
   ...(outLien ? [{ v: outLien, c: T.pink, l: "Second lien" }] : []),
  ];
  const ringProps = outsideTotal > 0
   ? { segments: ringSegs, total: calc.displayPayment + outsideTotal, label: "TOTAL MONTHLY", sub: `Mortgage ${fmt(calc.displayPayment)}` }
   : { segments: paySegs, total: calc.displayPayment };
  // Total Payment band: same number as the ring, with the mortgage payment
  // and what's paid outside it named underneath.
  const bandTotal = (calc.displayPayment || 0) + outsideTotal;
  const bandOutside = [outTax ? `${fmt(outTax)} tax` : null, outIns ? `${fmt(outIns)} insurance` : null, outHoa ? `${fmt(outHoa)} HOA` : null, outLien ? `${fmt(outLien)} second lien` : null].filter(Boolean);
  const bandNote = helocAlone || !bandOutside.length ? "" : `Mortgage ${fmt(calc.displayPayment)} + ${bandOutside.join(" + ")} paid yourself`;
  const legendRows = [
    { k: "prin", label: "Principal", value: dispPrin, color: T.blue },
    { k: "int", label: "Interest",  value: dispPI - dispPrin, color: T.cyan || "#38c6c6" },
    ...(escTax || outTax ? [{ label: "Tax",       value: dispTax, color: T.orange, separate: !escTax }] : []),
    ...(escIns || outIns ? [{ label: "Insurance", value: dispIns, color: INS_COLOR, separate: !escIns }] : []),
    ...(helocEscrow > 0 ? [{ label: "Escrow", value: helocEscrow, color: T.orange }] : []),
    ...(dispMI > 0 ? [
      { label: loanType === "FHA" ? "MIP" : "PMI", value: dispMI, color: T.red },
    ] : []),
    ...(helocPmt > 0 ? [{ label: "HELOC", value: helocPmt, color: T.pink }] : []),
    // HOA (and tax / insurance when not escrowed) is paid outside the
    // mortgage, so its row carries the "separate" tag, but it is still in
    // the ring and the all-in total (Christo 2026-11-30).
    ...(hoa > 0 ? [{ label: "HOA", value: hoa, color: HOA_COLOR, separate: true }] : []),
    ...(outLien ? [{ label: "Second lien", value: outLien, color: T.pink, separate: true }] : []),
  ];
  // The payment card (components/PaymentShow.jsx). Over time needs a plain
  // amortizing first mortgage: the loan is read back off this month's
  // interest, and the view is offered only when the level payment for that
  // loan is the payment shown. Interest-only, a HELOC beside it, a buydown
  // year or a flip fail that test and keep Today only.
  const showRate = helocAlone ? 0 : (Number(rate) || 0);
  const showLoan = showRate > 0 ? (dispPI - dispPrin) / (showRate / 1200) : 0;
  const showMonths = Math.round((Number(term) || 0) * 12);
  const showTimeOk = !noPrice && !helocAlone && !(helocPmt > 0) && !isFlip(loanType) && !isAio(loanType)
    && showLoan > 0 && showMonths >= 12 && Math.abs(amortPayment(showLoan, showRate, showMonths) - dispPI) < 1.5;
  const showValue = isRefi ? (calc.refiNewLTV > 0 ? (calc.refiNewBaseLoan || showLoan) / calc.refiNewLTV : 0) : (Number(salesPrice) || 0);
  const showMi = !(dispMI > 0) ? null
    : loanType === "FHA" ? (showValue > 0 && showLoan / showValue <= 0.9 ? { monthly: dispMI, mode: "months", months: 132 } : { monthly: dispMI, mode: "life" })
    : loanType === "USDA" ? { monthly: dispMI, mode: "life" }
    : showValue > 0 ? { monthly: dispMI, mode: "ltv", value: showValue } : { monthly: dispMI, mode: "life" };
  const showTotal = (calc.displayPayment || 0) + outsideTotal;
  const showProduct = helocAlone ? `HELOC · variable${calc.heloc.rateEstimated ? " · est." : ""}` : isFlip(loanType) && flip ? `${flip.months}-mo interest-only · ${loanType}` : isAio(loanType) ? "30-yr line · interest-only · variable" : `${term}-yr · ${calc.calhfaKey ? "CalHFA " : ""}${loanType === "Conventional" ? "Conv." : loanType}`;
  // Escrow is a switch on the Tax and Insurance chips of the payment card
  // (Chris 2026-12-05, after the pill and a separate escrow card were both
  // tried). A purchase has three states (both, tax only, neither): insurance
  // is escrowed only along with tax, so it follows tax out and brings tax back.
  const escrowAvail = !helocAlone && !isFlip(loanType) && !!(isRefi ? (setRefiNewEscrowTax && setRefiNewEscrowIns) : setIncludeEscrow);
  const escrowLockedBy = loanType === "FHA" || loanType === "VA" ? `${loanType} loans require escrow for tax and insurance` : "";
  const pickEscrow = (k, on) => {
   if (escrowLockedBy) return;
   const bill = k === "Tax" ? "tax" : "ins";
   if (isRefi) { (bill === "tax" ? setRefiNewEscrowTax : setRefiNewEscrowIns)(on); return; }
   if (bill === "tax") { if (on && !escIns && setEscrowInsWaived) setEscrowInsWaived(true); setIncludeEscrow(on); return; }
   if (on) setIncludeEscrow(true);
   if (setEscrowInsWaived) setEscrowInsWaived(!on);
  };
  const escrowToggle = (r) => !escrowAvail ? null : r.label === "Tax" ? { on: escTax, locked: escrowLockedBy } : r.label === "Insurance" ? { on: escIns, locked: escrowLockedBy } : null;
  const selfBills = [outTax ? `tax (${fmt(outTax * 12)} a year)` : null, outIns ? `insurance (${fmt(outIns * 12)} a year)` : null].filter(Boolean);
  const showProps = {
    pieces: legendRows.filter((r) => r.value > 0.5).map((r) => ({ k: r.k || r.label, label: r.label, value: r.value, color: r.color, separate: !!r.separate, toggle: escrowToggle(r) })),
    onToggle: pickEscrow, fit: isDesktop,
    // A lender that charges for it (the sheet's escrow add-on, Chris
    // 2026-12-23): said where the switches are, never hidden in the points.
    note: escrowAvail && selfBills.length ? `You pay ${selfBills.join(" and ")} yourself. It still counts in DTI.${escrowAddOn && escrowAddOn.on && !isRefi ? ` This lender charges ${escrowAddOn.pts.toFixed(3)} points (${fmt(escrowAddOn.usd)}) at closing for that, a cost and not a higher rate: put both in the payment and it comes off.` : ""}`
      : escrowAvail && escrowAddOn && !escrowAddOn.on && !isRefi ? `Tax and insurance are in the payment, which saves ${escrowAddOn.pts.toFixed(3)} points (${fmt(escrowAddOn.usd)}) in closing costs with this lender.` : "",
    // The big figure is what goes to the lender (Chris 2026-12-05); what is
    // paid outside it, and the all-in total, sit on the line under it.
    total: showTotal, head: outsideTotal > 0 ? (calc.displayPayment || 0) : showTotal, label: outsideTotal > 0 ? "Mortgage payment" : "Monthly payment",
    sub: `${(helocAlone ? calc.heloc.rate : showRate).toFixed(3)}% · ${showProduct}`,
    sub2: outsideTotal > 0 ? `+ ${fmt(outsideTotal)} you pay yourself\n${fmt(showTotal)} all in` : (calc.apr > 0 && !helocAlone ? `APR ${calc.apr.toFixed(2)}%` : ""),
    loan: showLoan, rate: showRate, months: showMonths, mi: showMi,
    other: Math.max(0, showTotal - dispPI - dispMI),
    others: legendRows.filter((r) => r.value > 0.5 && ["Tax", "Insurance", "Escrow", "HOA", "Second lien"].includes(r.label)).map((r) => ({ label: r.label, value: r.value, color: r.color })),
    firstPay: calc.firstPayDate ? new Date(calc.firstPayDate) : null,
    timeOk: showTimeOk, empty: noPrice, dark: isDarkTheme(T),
  };
  // Desktop legend type scales with how many rows it holds (Christo
  // 2026-10-12): two rows (escrow off, no PMI/HOA) read big, six step down.
  const nLeg = legendRows.length;
  const legendFont = !isDesktop ? 12.5
    : roomyDonut ? [20, 20, 20, 18.5, 17, 16, 15.5][Math.min(nLeg, 6)]
    : [16, 16, 16, 15, 14, 13.5, 13][Math.min(nLeg, 6)];
  const legendGap = !isDesktop ? 4
    : roomyDonut ? [16, 16, 16, 14, 12, 10, 9][Math.min(nLeg, 6)]
    : [12, 12, 12, 10, 8, 7, 6][Math.min(nLeg, 6)];

  // Price card (Purchase Price+Down / Home Value+Balance+Equity+New Loan).
  // A const because the two modes park it in different columns (Christo
  // 2026-07-22): purchase keeps it top-left; refi moves it top-RIGHT above
  // the New Rate card, so the left column can lead with Current -> New.
  // The six live-rate tiles — inline under the button on phones, inside the
  // "Today's rates" popover on desktop.
  // Picking a tile takes its product too (Christo 2026-10-12): 15yr sets a
  // 15-year term, VA switches the loan to VA, and so on. Every tile except
  // 15yr is a 30-year series. There's no new-loan ARM product, so 5/1 ARM only
  // sets the rate. Same loan-type bookkeeping as the Loan Type select.
  const TILE_PRODUCT = {
   "30yr": { types: ["Conventional", "USDA", NON_QM], term: 30 },
   "15yr": { types: ["Conventional", NON_QM], term: 15 },
   FHA: { types: ["FHA"], term: 30 },
   VA: { types: ["VA"], term: 30 },
   Jumbo: { types: ["Jumbo"], term: 30 },
  };
  // A product tile puts the rate back on today's market rate (Chris
  // 2026-12-02), so it then follows Loan Type and Term. The 5/1 ARM tile has
  // no product to follow, so its rate is a custom one.
  // An "est." tile is not a published rate, so it is a custom rate and never
  // carries the loan officer's adjustment.
  const pickTile = (label, r, onPick, est, e) => {
   const prod = TILE_PRODUCT[label];
   // The tile answers at once (lit, lifted, the comet on its way); the
   // scenario change behind it redraws the whole Blueprint, so it goes in a
   // transition and never holds up the tap (Chris 2026-12-06: "laggy").
   const flying = !!(e && e.currentTarget) && playRateFx(e.currentTarget, e.clientX, e.clientY);
   setRatePick({ label, from: rate, n: Date.now(), wait: flying ? RATE_FX_FLIGHT : 0, pick: true });
   React.startTransition(() => {
    // A product priced off this tile (Non-QM) keeps its spread on top.
    if (prod && applyMarketRate && !est) applyMarketRate(prod.types.includes(loanType) ? r + rateSpreadFor(loanType) : r); else setRate(r);
    if (prod) {
     if (!prod.types.includes(loanType)) { const t = prod.types[0]; setLoanType(t); userLoanTypeRef.current = t; setAutoJumboSwitch(false); }
     if (term !== prod.term) setTerm(prod.term);
    }
    onPick && onPick();
   });
  };
  // A CalHFA loan (Chris 2026-12-16, lib/calhfa.js): the card lists CalHFA's
  // options at CalHFA's posted rates in place of the market's six.
  const calhfaOn = !!(calhfaApi && calhfaApi.option);
  const pickCalhfaRow = (o, e) => {
   const flying = !!(e && e.currentTarget) && playRateFx(e.currentTarget, e.clientX, e.clientY);
   setRatePick({ label: `cal-${o.key}`, from: rate, n: Date.now(), wait: flying ? RATE_FX_FLIGHT : 0, pick: true });
   React.startTransition(() => { calhfaApi.pick(loanType, o.key); markTouched && markTouched("get-rates"); });
  };
  const calhfaList = () => <CalhfaOptions T={T} Note={Note} fmt={fmt} api={calhfaApi} calc={calc} rate={rate} rateCustom={rateCustom} sweepOf={sweepOf} onPick={pickCalhfaRow}
   picked={ratePick && ratePick.pick && String(ratePick.label).startsWith("cal-") ? ratePick.label : null} marketRate={liveRates ? liveRateFor(liveRates, loanType, 30) : null} />;
  const calhfaStatus = (btn) => {
   const posted = calhfaApi.posted;
   const same = posted > 0 && Math.abs(posted - Number(rate)) < 0.0005;
   if (same && !rateCustom) return <span style={{ fontWeight: 500, color: T.green, display: "inline-flex", alignItems: "center", gap: 4 }}><Icon name="check" size={12} />CalHFA's posted rate</span>;
   if (posted > 0 && rateCustom) return <><span>Custom rate</span>{calhfaApi.canPick && <button type="button" onClick={calhfaApi.followPosted} style={btn}>Use CalHFA's {posted.toFixed(3)}%</button>}</>;
   return null;
  };
  // The six products, with the one matching the scenario marked active.
  const rateTileData = () => !liveRates ? [] : [["30yr", "30yr_fixed"], ["15yr", "15yr_fixed"], ["FHA", "30yr_fha"],
   ["VA", "30yr_va"], ["Jumbo", "30yr_jumbo"], ["5/1 ARM", "5yr_arm"]
  ].map(([label, key]) => ({ label, r: liveRates[key], est: isEstimatedRate(liveRates, key) })).filter(t => t.r).map(t => {
   const matchesType = (t.label === "30yr" && (loanType === "Conventional" || loanType === "USDA" || loanType === NON_QM) && term === 30) ||
    (t.label === "15yr" && (loanType === "Conventional" || loanType === NON_QM) && term === 15) ||
    (t.label === "FHA" && loanType === "FHA") ||
    (t.label === "VA" && loanType === "VA") ||
    (t.label === "Jumbo" && loanType === "Jumbo");
   // An estimated tile is never auto-applied (liveRateFor skips it), so it
   // only reads as active once its rate is actually the scenario rate.
   // A tile only reads as active while its rate IS the scenario rate (QA
   // 2026-10-27: a cleared or hand-typed rate kept the chip lit).
   // With the loan officer's adjustment the tile is lit at market + adjustment.
   const near = (x) => Math.abs(Number(x) - Number(rate)) < 0.0005;
   // Non-QM is lit at the tile's rate plus its 0.75%.
   const own = t.r + (matchesType ? rateSpreadFor(loanType) : 0);
   const active = matchesType && (near(own) || (!t.est && !rateCustom && rateAdj !== 0 && near(withAdj(own, rateAdj))));
   // A tile just tapped is the lit one until the scenario catches up.
   return { ...t, matchesType, isActive: ratePick && ratePick.pick ? t.label === ratePick.label : active };
  });
  // The product changed some other way (Loan Type or Term in Quick Start):
  // its tile gets the same ring of light, and the rate rolls.
  const activeTile = liveRates && !calhfaOn ? (rateTileData().find((t) => t.matchesType) || {}).label || "" : "";
  const tileSeen = useRef({ label: activeTile, rate });
  React.useEffect(() => {
   const was = tileSeen.current; tileSeen.current = { label: activeTile, rate };
   if (!activeTile || !was.label || was.label === activeTile || (ratePick && ratePick.label === activeTile)) return;
   setRatePick({ label: activeTile, from: was.rate, n: Date.now() });
   // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTile, rate]);
  // "2026-10-09" → "Oct 9".
  const ratesWhen = () => {
   const d = liveRates?.date && /^\d{4}-\d{2}-\d{2}$/.test(liveRates.date) ? new Date(liveRates.date + "T12:00:00") : null;
   return d ? d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) : (liveRates?.date || "today");
  };
  const rateTiles = (onPick) => (<>

     <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6, marginBottom: 4 }}>
      {rateTileData().map(({ label, r, est, isActive }, i) => {
       return (
        <div key={i} role="button" tabIndex={0} aria-pressed={isActive} onClick={(e) => pickTile(label, r, onPick, est, e)} onKeyDown={onKeyActivate(() => pickTile(label, r, onPick, est))} className={sweepOf(label).trim() || undefined} style={{ background: isActive ? `${T.blue}20` : T.inputBg, border: isActive ? `1px solid ${T.blue}55` : `1px solid transparent`, borderRadius: 10, padding: isDesktop ? "8px 10px" : "4px 6px", cursor: "pointer", textAlign: "center", transition: "all 0.2s" }}>
         <div style={{ fontSize: 10, color: T.textTertiary, fontWeight: 600, marginBottom: 2 }}>{label}{est && <span title="Estimated off the 30yr — not a published rate" style={{ fontWeight: 500 }}> est.</span>}</div>
         <div style={{ fontSize: isDesktop ? 15 : 13, fontWeight: 700, color: isActive ? T.blue : T.text, fontFamily: FONT }}>{r}%</div>
         {isActive && (adjOn || spreadOn) && <div style={{ fontSize: 10, fontWeight: 600, color: T.blue, fontFamily: FONT }}>you: {fmtRate(rate)}</div>}
        </div>
       );
      })}
     </div>
     {liveRates.source && <div style={{ fontSize: 10, color: T.textTertiary, textAlign: "center", marginTop: 4 }}>Source: {rateSource()} · national averages{(liveRates.estimated || []).length ? " · est. = spread off the 30yr, not published" : ""}</div>}
  </>);

  // Desktop: today's rates sit inline in the Rate card (Christo 2026-10-12),
  // loaded quietly on mount so they never overwrite the scenario's rate.
  const quietRatesRef = useRef(false);
  React.useEffect(() => {
   if (!isDesktop || liveRates || ratesLoading || quietRatesRef.current) return;
   quietRatesRef.current = true;
   fetchRates({ apply: false });
   // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDesktop]);
  // The loan officer's adjustment to today's rate (src/lib/rateAdj.js, Chris
  // 2026-12-02 after the rate-spread council). One per Blueprint, set here by
  // the loan officer, shown to the borrower in plain words.
  const liveNow = liveRates ? liveRateFor(liveRates, loanType, term) : null;
  const adjOn = !!rateAdj && !rateCustom && liveNow != null && Math.abs(withAdj(liveNow, rateAdj) - Number(rate)) < 0.0005;
  // Non-QM follows the published conventional rate plus 0.75% (Chris
  // 2026-12-09, lib/liveRates.js). `liveNow` already has the spread in it;
  // `liveBase` is the published rate under it. Never hide the spread: every
  // status line says "today's X + 0.75% Non-QM".
  const spread = rateSpreadFor(loanType);
  const liveBase = liveNow != null ? Math.round((liveNow - spread) * 1000) / 1000 : null;
  const spreadOn = spread > 0 && !rateCustom && liveNow != null && Math.abs(withAdj(liveNow, rateAdj) - Number(rate)) < 0.0005;
  const spreadTxt = spread > 0 && liveBase != null ? `Today's ${fmtRate(liveBase)} ${fmtAdj(spread)} ${loanType}` : "";
  const productName = ({ FHA: "FHA 30yr", VA: "VA 30yr", Jumbo: "Jumbo 30yr", USDA: "USDA 30yr", [NON_QM]: term === 15 ? "Non-QM 15yr" : "Non-QM 30yr" }[loanType]) || (term === 15 ? "15yr fixed" : "30yr fixed");
  // Adjustments are per product: tell the loan officer when this product has
  // none but another one on this Blueprint does. The borrower never sees this.
  const adjElsewhere = !rateAdj && rateAdjs && Object.keys(rateAdjs).length > 0;
  const shortProduct = loanType === "Conventional" ? (term === 15 ? "15yr" : "conventional") : loanType;
  const loFirst = ((rateAdjLo && rateAdjLo.name) || "").trim().split(/\s+/)[0] || "";
  const [adjOpen, setAdjOpen] = useState(false);
  const [adjDraft, setAdjDraft] = useState(0);
  const [adjReasonDraft, setAdjReasonDraft] = useState("");
  const openAdj = () => { setAdjDraft(rateAdj || 0); setAdjReasonDraft(rateAdjReason || ""); setAdjOpen(true); };
  // A product switch closes the panel: its draft belonged to the old product.
  React.useEffect(() => { setAdjOpen(false); }, [loanType, term]);
  const linkBtn = { background: "none", border: "none", padding: 0, cursor: "pointer", color: T.blue, fontWeight: 600, fontSize: 12, fontFamily: FONT };
  // Whether the rate follows today's market (with the loan officer's
  // adjustment, if any), or a custom rate with a way back. Refinances and
  // phones; a desktop purchase says it at the foot of the rate panel.
  const rateStatus = () => {
   if (!liveRates) return null;
   const live = liveNow;
   const target = live != null ? withAdj(live, rateAdj) : null;
   const applied = target != null && Math.abs(target - Number(rate)) < 0.0005;
   const canAdj = canAdjustRate && setRateAdjustment && live != null && !isRefi;
   return applied && !rateCustom
    ? (rateAdj
      ? <span><span style={{ fontWeight: 500, color: T.green }}>✓ {spreadTxt || `Today's ${fmtRate(live)}`} </span><span style={{ fontWeight: 600, color: rateAdj < 0 ? T.green : T.textSecondary }}>{fmtAdj(rateAdj)}</span>{rateAdjReason ? ` ${rateAdjReason.toLowerCase()}` : ""}{canAdj && <> · <button type="button" onClick={openAdj} style={linkBtn}>Edit</button></>}</span>
      : <span><span style={{ fontWeight: 500, color: T.green }}>✓ {spreadTxt || "Following today's rate"}</span>{canAdj && <>{adjElsewhere ? ` · no ${shortProduct} adjustment` : ""} · <button type="button" onClick={openAdj} style={linkBtn}>Adjust</button></>}</span>)
    : rateCustom && live != null && applyMarketRate
     ? <span>Custom rate · <button type="button" onClick={() => applyMarketRate(live)} style={linkBtn}>Use {rateAdj ? fmtRate(target) : `today's ${live}%`}</button>{rateAdj ? ` (today's ${fmtRate(live)} ${fmtAdj(rateAdj)})` : ""}</span>
     : <span>{isDesktop ? "Click" : "Tap"} a rate to apply</span>;
  };
  const ratesHeader = (mb, withStatus = true) => (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8, fontSize: 12, fontFamily: FONT, color: T.textTertiary, marginBottom: mb }}>
     <span title={liveRates?.source ? `Source: ${liveRates.source}` : undefined}><span style={{ fontWeight: 600, color: T.textSecondary }}>Today's rates</span>{liveRates ? ` · ${ratesWhen()}` : ""}</span>
     {withStatus && rateStatus()}
    </div>
  );
  // Desktop purchase draws the two-panel card (rateTwoPanel below).
  const rateRow = isDesktop && !isRefi;
  // The loan officer's panel: quick picks, a 0.125 stepper, why, a preview.
  const adjPanel = () => {
   if (!adjOpen || !canAdjustRate || liveNow == null || isRefi) return null;
   const d = clampAdj(adjDraft);
   const pill = (on) => ({ padding: "5px 11px", borderRadius: 9999, border: `1px solid ${on ? T.blue : T.inputBorder}`, background: on ? `${T.blue}14` : T.card, color: on ? T.blue : T.textSecondary, fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: FONT });
   const stepBtn = { width: 28, height: 28, borderRadius: 9999, border: `1px solid ${T.inputBorder}`, background: T.card, color: T.text, fontSize: 15, fontWeight: 600, cursor: "pointer", lineHeight: 1, fontFamily: FONT };
   const lab = { fontSize: 11, fontWeight: 600, color: T.textTertiary, marginBottom: 6 };
   return (
    <div role="dialog" aria-label="Adjust today's rate" style={{ marginTop: 4, marginBottom: 10, padding: "12px 14px", borderRadius: 12, border: `1px solid ${T.inputBorder}`, background: T.inputBg, fontFamily: FONT }}>
     <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, marginBottom: 10 }}>
      <span style={{ fontSize: 13, fontWeight: 700, color: T.text }}>Adjust today's rate</span>
      <span style={{ fontSize: 11, color: T.textTertiary }}>{productName} on this Blueprint · your client sees it</span>
     </div>
     <div style={lab}>Adjustment</div>
     <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, marginBottom: 12 }}>
      {RATE_ADJ_PICKS.map(v => <button key={v} type="button" onClick={() => setAdjDraft(v)} style={pill(d === v)}>{fmtAdj(v)}</button>)}
      <span style={{ display: "inline-flex", alignItems: "center", gap: 6, marginLeft: 6 }}>
       <button type="button" aria-label="Lower by 0.125" disabled={d <= -RATE_ADJ_MAX} onClick={() => setAdjDraft(clampAdj(d - RATE_ADJ_STEP))} style={stepBtn}>{"−"}</button>
       <span style={{ minWidth: 58, textAlign: "center", fontSize: 14, fontWeight: 700, color: d < 0 ? T.green : T.text }}>{d ? fmtAdj(d) : "0.00%"}</span>
       <button type="button" aria-label="Raise by 0.125" disabled={d >= RATE_ADJ_MAX} onClick={() => setAdjDraft(clampAdj(d + RATE_ADJ_STEP))} style={stepBtn}>+</button>
      </span>
     </div>
     <div style={lab}>Why (your client sees this)</div>
     <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
      {reasonsFor(loanType).map(r => <button key={r} type="button" onClick={() => setAdjReasonDraft(adjReasonDraft === r ? "" : r)} style={pill(adjReasonDraft === r)}>{r}</button>)}
     </div>
     <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
      <span style={{ fontSize: 13, color: T.textSecondary }}>{productName} {fmtRate(liveNow)} <span style={{ color: d < 0 ? T.green : T.textSecondary, fontWeight: 600 }}>{d ? fmtAdj(d) : "+0.00%"}</span> = <span style={{ fontWeight: 700, color: T.text }}>{fmtRate(withAdj(liveNow, d))}</span></span>
      <span style={{ display: "inline-flex", alignItems: "center", gap: 12 }}>
       {!!rateAdj && <button type="button" onClick={() => { setRateAdjustment(0); setAdjOpen(false); }} style={{ ...linkBtn, color: T.red }}>Remove</button>}
       <button type="button" onClick={() => setAdjOpen(false)} style={{ ...linkBtn, color: T.textSecondary }}>Cancel</button>
       <button type="button" onClick={() => { setRateAdjustment(d, adjReasonDraft); setAdjOpen(false); }} style={{ padding: "7px 16px", borderRadius: 9999, border: "none", background: T.cta || T.blue, color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: FONT }}>Apply</button>
      </span>
     </div>
    </div>
   );
  };
  // What the borrower sees: where their rate comes from, in plain words.
  const adjBreakdown = () => {
   if (canAdjustRate || !adjOn || isRefi) return null;
   const row = { display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, fontSize: 12.5, color: T.textSecondary, padding: "3px 0" };
   return (
    <div aria-label="How your rate is set" style={{ marginTop: isDesktop ? 12 : 2, marginBottom: isDesktop ? 0 : 8, padding: "10px 12px", borderRadius: 10, border: `1px solid ${T.inputBorder}`, background: T.inputBg, fontFamily: FONT }}>
     <div style={row}><span>Today's average · {spread > 0 ? (term === 15 ? "15yr fixed" : "30yr fixed") : productName}</span><span>{fmtRate(spread > 0 ? liveBase : liveNow)}</span></div>
     {spread > 0 && <div style={row}><span>{loanType} pricing</span><span style={{ fontWeight: 600, color: T.text }}>{fmtAdj(spread)}</span></div>}
     <div style={row}><span>{loFirst ? `${loFirst}'s adjustment` : "Loan officer's adjustment"}{rateAdjReason ? ` · ${rateAdjReason.toLowerCase()}` : ""}</span><span style={{ fontWeight: 600, color: rateAdj < 0 ? T.green : T.text }}>{fmtAdj(rateAdj)}</span></div>
     <div style={{ ...row, borderTop: `1px solid ${T.inputBorder}`, marginTop: 4, paddingTop: 7, color: T.text, fontWeight: 700, fontSize: 13.5 }}><span>Your estimated rate</span><span>{fmtRate(rate)}</span></div>
     <div style={{ fontSize: 11, color: T.textTertiary, marginTop: 6, lineHeight: 1.4 }}>
      {[rateAdjLo && rateAdjLo.name, rateAdjLo && rateAdjLo.nmls ? `NMLS #${rateAdjLo.nmls}` : ""].filter(Boolean).join(" · ")}{rateAdjLo && rateAdjLo.name ? " · " : ""}An estimate, not a rate lock.{rateAdjSetAt ? ` Set ${new Date(rateAdjSetAt + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}.` : ""}
     </div>
    </div>
   );
  };
  const ratesBody = (render) => ratesError
   ? <div style={{ fontSize: 12, color: T.textTertiary, fontFamily: FONT }}>Couldn't load rates. <button type="button" onClick={() => fetchRates({ apply: false })} style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: T.blue, fontWeight: 600, fontSize: 12, fontFamily: FONT }}>Try again</button></div>
   : !liveRates
    ? <div style={{ fontSize: 12, color: T.textTertiary, fontFamily: FONT, padding: "6px 0" }}>Fetching today's rates…</div>
    : render(rateTileData());

  // Desktop purchase: the Rate card is two panels (Chris 2026-12-02, picked
  // from side-by-side mockups, .claude/mockups/rate-card-options.html). Left:
  // the rate, and under it what it is made of (today's rate, the loan
  // officer's adjustment, APR) and whether it follows the market. Right:
  // today's rates as a 3 x 2 grid. Under 560px of card the panels stack.
  const TILE_LONG = { "30yr": "30yr fixed", "15yr": "15yr fixed" };
  // All In One: the rate is not typed or picked off today's rates. It is the
  // index plus the margin (lib/aio.js), set on the All In One tab.
  const aioRatePanel = () => {
   const r = (aioView && aioView.rate) || null;
   const row = { display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, padding: "3px 2px", fontSize: 12.5, lineHeight: 1.3, color: T.textSecondary, fontFamily: FONT };
   const fig = { fontWeight: 600, color: T.text, whiteSpace: "nowrap" };
   return (
    <div ref={rateCardRef} style={{ display: "flex", flexWrap: "wrap", gap: "12px 22px", alignItems: "stretch", fontFamily: FONT }}>
     <div style={{ background: T.subFoot, borderRadius: 12, padding: "11px 14px", minWidth: 150 }}>
      <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: "0.15em", textTransform: "uppercase", color: T.textTertiary }}>Starting rate</div>
      <div aria-label="Starting rate, index plus margin" style={{ fontSize: 22, fontWeight: 700, color: T.text, marginTop: 4 }}>{Number(rate).toFixed(3)}%</div>
      <div style={{ fontSize: 11.5, color: T.textTertiary, marginTop: 2 }}>Variable · changes monthly</div>
     </div>
     <div style={{ flex: 1, minWidth: 200, display: "flex", flexDirection: "column", justifyContent: "center" }}>
      {r && <>
       <div style={row}><span>{AIO_RULES.indexName}</span><span style={fig}>{r.index.toFixed(3)}%</span></div>
       <div style={row}><span>Margin, fixed for the life of the loan</span><span style={fig}>+{r.margin.toFixed(3)}%</span></div>
       <div style={row}><span>Floor · lifetime cap</span><span style={fig}>{r.floor.toFixed(3)}% · {r.cap.toFixed(3)}%</span></div>
      </>}
      {setTab && <div style={{ marginTop: 6 }}><button type="button" onClick={() => setTab("aio")} style={linkBtn}>{setAio ? "Set the margin and run the comparison" : "See the comparison"}</button></div>}
     </div>
    </div>
   );
  };
  // Locked (Chris 2026-12-15): components/LockedRateCard.jsx takes the card
  // over while the loan is still the one that was locked. A different loan
  // type or term gets the ordinary card under a note.
  // The lender's escrow add-on, said where the rates are (Chris 2026-12-23):
  // a small switch for both bills, and a red note while either one is out.
  const escrowHit = escrowAvail && escrowAddOn && !isRefi
   ? (st) => <EscrowHit T={T} Note={Note} addOn={escrowAddOn} fmt={fmt} escTax={escTax} escIns={escIns} lockedBy={escrowLockedBy} canEdit={!rateLockApi || rateLockApi.canPick}
      onSet={(on) => { if (on) { setIncludeEscrow(true); if (setEscrowInsWaived) setEscrowInsWaived(false); } else setIncludeEscrow(false); }} style={st} />
   : null;
  const lockOn = !!(rateLockApi && rateLockApi.lock) && !isAio(loanType) && !helocAlone;
  const lockedCard = lockOn && rateLockApi.status.fits;
  const [lockFormOpen, setLockFormOpen] = useState(false);
  const lockLink = rateLockApi && rateLockApi.canLock && !lockOn && !lockFormOpen
   ? <button type="button" onClick={() => (rateLockApi.sheetCount ? setLockFormOpen(true) : rateLockApi.openSheet())} style={{ ...linkBtn, whiteSpace: "nowrap" }}>{rateLockApi.sheetCount ? (rateLockApi.fromArive ? "Locked in Arive: lock this rate sheet" : "Lock the rate sheet") : rateLockApi.fromArive ? "Locked in Arive: add the rate sheet" : "Add a rate sheet to lock"}</button> : null;
  const lockForm = lockFormOpen && rateLockApi && rateLockApi.canLock && !lockOn
   ? <RateLockForm T={T} api={rateLockApi} onDone={() => setLockFormOpen(false)} /> : null;
  const rateTwoPanel = () => {
   // The tiles keep their own height. With the rate row above them the card
   // is already as tall as the payment card needs, and stretching them to a
   // height set by that card squeezed them out of the box on a wide screen
   // (2026-12-06).
   const fill = false;
   // The rate panel is one more column the size of a rate tile, not a hero
   // (Chris 2026-12-02: the bigger the rate box, the more it reads as
   // something to haggle over). Four equal columns, held to 160-210px.
   const rowTight = (rateCardW || 640) < 470;
   const live = liveNow;
   const target = live != null ? withAdj(live, rateAdj) : null;
   const applied = target != null && Math.abs(target - Number(rate)) < 0.0005;
   const canAdj = canAdjustRate && setRateAdjustment && live != null;
   const borrowerAdj = !canAdjustRate && adjOn;
   const row = { display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8, padding: "3px 2px", fontSize: 12, lineHeight: 1.3, color: T.textSecondary, fontFamily: FONT };
   const fig = { fontWeight: 600, color: T.text, whiteSpace: "nowrap" };
   const link = { ...linkBtn, whiteSpace: "nowrap" };
   const showApr = calc.apr > 0 && calc.apr !== rate;
   // The foot of the left panel: following the market, adjusted, or custom.
   const foot = calhfaOn ? calhfaStatus(link) : !liveRates ? null
    : borrowerAdj
     ? <span style={{ fontSize: 11, lineHeight: 1.4 }}>{[rateAdjLo && rateAdjLo.name, rateAdjLo && rateAdjLo.nmls ? `NMLS #${rateAdjLo.nmls}` : ""].filter(Boolean).join(" · ")}{rateAdjLo && rateAdjLo.name ? " · " : ""}An estimate, not a rate lock.{rateAdjSetAt ? ` Set ${new Date(rateAdjSetAt + "T12:00:00").toLocaleDateString("en-US", { month: "short", day: "numeric" })}.` : ""}</span>
     : applied && !rateCustom
      ? <><span style={{ fontWeight: 500, color: T.green }}>✓ {spreadTxt ? `${spreadTxt}${rateAdj ? `, ${fmtAdj(rateAdj)} adjusted` : ""}` : rateAdj ? "Today's rate, adjusted" : "Following today's rate"}{canAdj && adjElsewhere && <span style={{ color: T.textTertiary, fontWeight: 400 }}> · no {shortProduct} adjustment</span>}</span>{canAdj && <button type="button" onClick={openAdj} style={link}>{rateAdj ? "Edit" : "Adjust"}</button>}</>
      : rateCustom && live != null && applyMarketRate
       ? <><span>Custom rate</span><button type="button" onClick={() => applyMarketRate(live)} style={link}>Use {rateAdj ? fmtRate(target) : `today's ${fmtRate(live)}`}</button></>
       : <span>Click a rate to apply</span>;
   return (
    <div ref={rateCardRef} style={fill ? { flex: 1, display: "flex", flexDirection: "column", minHeight: 0 } : undefined}>
     <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: 14, alignItems: "stretch", ...(fill ? { flex: 1, minHeight: 0, gridTemplateRows: "auto minmax(0, 1fr)" } : {}) }}>
      {/* Your rate, APR and the status on one line at every width: the two
          labels share a line, and the APR figure sits level with the rate in
          its box (Chris 2026-12-06: "APR should be in line with your rate").
          The rate box stays the size of a rate, never the width of the card.
          Only a card too narrow for all three drops the status under them. */}
      <div style={{ background: T.subFoot, borderRadius: 12, padding: "10px 12px", minWidth: 0 }}>
       <div style={{ display: "grid", gridTemplateColumns: `128px ${showApr ? "auto " : ""}minmax(0, 1fr)`, columnGap: 18, rowGap: 6, alignItems: "center" }}>
        <div style={{ gridColumn: 1, gridRow: 1, display: "flex", alignItems: "center", minHeight: 18 }}>
         <span style={{ fontFamily: MONO, fontSize: 10, letterSpacing: "0.15em", textTransform: "uppercase", color: T.textTertiary, whiteSpace: "nowrap" }}>{borrowerAdj ? "Est. rate" : "Your rate"}</span><span style={{ color: T.red, marginLeft: 5, fontFamily: FONT, fontSize: 13, fontWeight: 700, lineHeight: 1 }}>*</span>
         <InfoTip text="Your annual interest rate. Depends on loan type, FICO, down payment %, loan amount, property type, and market conditions." />
        </div>
        <div data-rate-box="" style={{ gridColumn: 1, gridRow: 2, position: "relative" }}>
         <div style={{ marginBottom: -6 }}><Inp value={rate} onChange={v => { if (v > 0) setRate(v); }} prefix="" suffix="%" step={0.001} max={30} sm lg fieldBg={T.card} req ariaLabel="Interest rate" /></div>
         {ratePick && <div key={`f${ratePick.n}`} aria-hidden="true" className="bp-rate-flash" style={ratePick.wait ? { animationDelay: `${ratePick.wait}ms` } : undefined} />}
         {ratePick && Number(ratePick.from) !== Number(rate) && (
          <div key={ratePick.n} aria-hidden="true" className="bp-rate-roll" style={{ background: T.card, color: T.text, fontFamily: FONT }}>
           <Roll text={rateRollText(rate)} from={rateRollText(ratePick.from)} wait={ratePick.wait || undefined} />
          </div>
         )}
        </div>
        {showApr && <div style={{ gridColumn: 2, gridRow: 1, display: "flex", alignItems: "center", minHeight: 18, fontFamily: MONO, fontSize: 10, letterSpacing: "0.15em", textTransform: "uppercase", color: T.textTertiary }}>APR<InfoTip text={`APR (${calc.apr.toFixed(3)}%) reflects the true cost of borrowing including fees. Finance charges: ${fmt(calc.aprFinanceCharges)} (origination ${fmt(underwritingFee + processingFee)}, points ${fmt(calc.pointsCost)}${calc.fhaUp > 0 ? ", UFMIP " + fmt(calc.fhaUp) : ""}${calc.vaFundingFee > 0 ? ", VA FF " + fmt(calc.vaFundingFee) : ""}).`} /></div>}
        {showApr && <div aria-label="APR, calculated" style={{ gridColumn: 2, gridRow: 2, fontSize: 19, fontWeight: 600, color: T.text, fontFamily: FONT, lineHeight: 1.2, whiteSpace: "nowrap" }}>{calc.apr.toFixed(3)}%</div>}
        {(foot || lockLink) && <div style={rowTight
         ? { gridColumn: "1 / -1", gridRow: 3, display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", gap: "2px 10px", fontSize: 11.5, lineHeight: 1.35, color: T.textTertiary, fontFamily: FONT, minWidth: 0 }
         : { gridColumn: showApr ? 3 : 2, gridRow: 2, display: "flex", flexWrap: "wrap", justifyContent: "flex-end", alignItems: "baseline", gap: "2px 12px", textAlign: "right", fontSize: 11.5, lineHeight: 1.35, color: T.textTertiary, fontFamily: FONT, minWidth: 0 }}>{foot}{lockLink}</div>}
       </div>
       {adjOn && (
        <div aria-label="How your rate is set" style={{ marginTop: 8 }}>
         <div style={row}><span>Today's {borrowerAdj ? "average · " : ""}{productName}</span><span style={fig}>{fmtRate(live)}</span></div>
         <div style={row}><span>{borrowerAdj ? `${loFirst ? `${loFirst}'s adjustment` : "Loan officer's adjustment"}${rateAdjReason ? ` · ${rateAdjReason.toLowerCase()}` : ""}` : (rateAdjReason || "Your adjustment")}</span><span style={{ ...fig, color: rateAdj < 0 ? T.green : T.text }}>{fmtAdj(rateAdj)}</span></div>
        </div>
       )}
      </div>
      <div data-field="get-rates" className={isPulse && isPulse("get-rates")} style={{ display: "flex", flexDirection: "column", justifyContent: "center", minWidth: 0, borderRadius: 10, containerType: "inline-size" }}>
       {/* A wide tile reads "30yr fixed ... 7.45%" on one line; a narrow one
           stacks the short name over the rate, as the old chips did. */}
       <style>{`.bp-rate-grid { display: grid; gap: 7px; grid-auto-rows: minmax(48px, auto); grid-template-columns: repeat(2, minmax(0, 1fr)); } .bp-rate-tile { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; padding: 5px 4px; } .bp-rate-tile .bp-rate-long { display: none; } .bp-rate-tile .bp-rate-name { font-size: 11px; } @container (min-width: 300px) { .bp-rate-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } } @container (min-width: 480px) { .bp-rate-tile { flex-direction: row; justify-content: space-between; gap: 8px; padding: 0 14px; } .bp-rate-tile .bp-rate-long { display: inline; } .bp-rate-tile .bp-rate-short { display: none; } .bp-rate-tile .bp-rate-name { font-size: 12.5px; } } .bp-rate-fillbox { flex: 1 1 auto; min-height: 103px; display: flex; flex-direction: column; container-type: size; } .bp-rate-grid.fill { flex: 1; min-height: 0; grid-auto-rows: minmax(48px, 1fr); } @container (min-height: 160px) { .bp-rate-grid.fill { gap: 9px; } .bp-rate-grid.fill .bp-rate-tile { flex-direction: column; justify-content: center; align-items: flex-start; gap: 4px; padding: 6px 16px; border-radius: 14px; } .bp-rate-grid.fill .bp-rate-tile .bp-rate-name { font-size: 13px; } .bp-rate-grid.fill .bp-rate-tile .bp-rate-fig { font-size: 23px !important; letter-spacing: -0.01em; } }`}</style>
       {calhfaOn ? calhfaList() : (<>
       {ratesHeader(8, false)}
       {/* The tiles stretch inside their own box, which is never shorter than
           two 48px rows. The panel itself is sized by its content, so the
           source line always sits under the tiles: when the whole panel was
           the size container, a short card (empty scenario) squeezed it and
           the line landed on the second row. */}
       {ratesBody(tiles => (
        <div className={fill ? "bp-rate-fillbox" : undefined}>
        <div className={`bp-rate-grid${fill ? " fill" : ""}`}>
         {tiles.map(({ label, r, est, isActive }) => (
          <button key={label} type="button" aria-pressed={isActive} onClick={(e) => pickTile(label, r, () => markTouched && markTouched("get-rates"), est, e)}
           title={est ? "Estimated off the 30yr, not a published rate" : `Use the ${label} rate`}
           className={`bp-rate-tile${sweepOf(label)}`} style={{ minWidth: 0, background: isActive ? `${T.blue}14` : T.inputBg, border: `1px solid ${isActive ? `${T.blue}66` : T.inputBorder}`, borderRadius: 11, cursor: "pointer", fontFamily: FONT }}>
           <span className="bp-rate-name" style={{ fontWeight: 600, color: isActive ? T.blue : T.textSecondary, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%" }}><span className="bp-rate-long">{TILE_LONG[label] || label}</span><span className="bp-rate-short">{label}</span>{est ? " est." : ""}</span>
           <span className="bp-rate-fig" style={{ fontSize: 15, fontWeight: 700, color: isActive ? T.blue : T.text, whiteSpace: "nowrap" }}>{fmtRate(r)}</span>
          </button>
         ))}
        </div>
        </div>
       ))}
       {liveRates?.source && <div style={{ fontSize: 10.5, color: T.textTertiary, marginTop: 8, fontFamily: FONT }}>Source: {rateSource()} · national averages, not priced to your credit or down payment</div>}
       </>)}
      </div>
     </div>
     {adjPanel() && <div style={{ marginTop: 10 }}>{adjPanel()}</div>}
    </div>
   );
  };
  // One row of six chips; a narrow card (narrow window, live-preview panel
  // open) wraps them 3 x 2 so labels and rates never clip.
  const desktopRates = (
   <div data-field="get-rates" className={isPulse && isPulse("get-rates")} style={{ marginTop: 14, borderRadius: 10, containerType: "inline-size" }}>
    <style>{`.bp-rate-strip { display: grid; gap: 6px; grid-template-columns: repeat(3, minmax(0, 1fr)); } @container (min-width: 400px) { .bp-rate-strip { grid-template-columns: repeat(6, minmax(0, 1fr)); } }`}</style>
    {ratesHeader(7)}
    {adjPanel()}
    {ratesBody(tiles => (
     <div className="bp-rate-strip">
      {tiles.map(({ label, r, est, isActive }) => (
       <button key={label} type="button" aria-pressed={isActive} onClick={(e) => pickTile(label, r, () => markTouched && markTouched("get-rates"), est, e)}
        title={est ? "Estimated off the 30yr, not a published rate" : `Use the ${label} rate`}
        className={sweepOf(label).trim() || undefined}
        style={{ minWidth: 0, background: isActive ? `${T.blue}14` : T.inputBg, border: `1px solid ${isActive ? `${T.blue}55` : T.inputBorder}`, borderRadius: 10, padding: "6px 2px 7px", cursor: "pointer", textAlign: "center", fontFamily: FONT }}>
        <div style={{ fontSize: 10.5, fontWeight: 600, color: T.textTertiary, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{label}{est ? " est." : ""}</div>
        <div style={{ fontSize: 14, fontWeight: 700, color: isActive ? T.blue : T.text, marginTop: 1 }}>{r}%</div>
        {isActive && (adjOn || spreadOn) && <div style={{ fontSize: 10, fontWeight: 600, color: T.blue, marginTop: 1, whiteSpace: "nowrap" }}>you: {fmtRate(rate)}</div>}
       </button>
      ))}
     </div>
    ))}
    {/* Visible, not a hover title (QA 2026-10-27: "whose rate is this?"). */}
    {liveRates?.source && <div style={{ fontSize: 10.5, color: T.textTertiary, marginTop: 6, fontFamily: FONT }}>Source: {rateSource()} · national averages, not priced to your credit or down payment</div>}
   </div>
  );

  const priceCard = (
   <div data-field="calc-price" className={isPulse && isPulse("calc-price")} onBlur={(e) => {
    // This card holds the Down field too, and its blur bubbles up here. Back
    // from Down to Price moves the cursor out of Down, which marked Price
    // done again and put the walk straight back on Down (Chris 2026-11-21).
    if (e.target.closest && e.target.closest('[data-field="calc-down"]')) return;
    if (!isRefi && salesPrice >= 100000) markTouched && markTouched("calc-price-done"); }} style={{ borderRadius: 18, transition: "all 0.3s" }}>
    <div data-field="down-pct-input">
     {/* Phones trim the bottom pad: the inputs already carry 14px below. */}
     {/* Phones: tighter card so the screenshot fits (Christo 2026-10-01). */}
     <Card style={isDesktop ? undefined : { padding: "12px 14px 0", marginBottom: 8 }}>
      {isRefi ? (<>
       {/* Refi price card (Christo 7.24): just the two inputs. The Equity and
           payoff TILES are gone — equity already lives in the card beneath the
           donut, and the payoff is a small gray line under New Loan Amount. */}
       <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, alignItems: "start" }}>
        <div>
         <div style={{ display: "flex", alignItems: "center", marginBottom: 6, height: 22, fontSize: 13, fontWeight: 500, color: T.textSecondary, fontFamily: FONT }}>
          Home Value<span style={{ color: T.red, marginLeft: 3, fontSize: 13, fontWeight: 700, lineHeight: 1 }}>*</span>
         </div>
         <Inp value={salesPrice} onChange={setSalesPrice} max={100000000} req placeholder="Enter value" prefix="$" />
        </div>
        {/* Standalone HELOC: the first stays put; the line is set in the HELOC panel. */}
        {!helocAlone && <div>
         <div style={{ display: "flex", alignItems: "center", gap: 4, marginBottom: 6, height: 22, fontSize: 13, fontWeight: 500, color: T.textSecondary, fontFamily: FONT }}>
          New Loan Amount<InfoTip text="Defaults to your payoff amount, plus the VA funding fee, FHA upfront MIP or USDA guarantee fee when there is one. An amount you type is the whole new loan, that fee included. Override if your new loan amount differs (e.g., rolling in closing costs)." />
         </div>
         <Inp value={refiNewLoanAmtOverride || Math.round(calc.refiAutoLoanAmt || 0)} onChange={v => setRefiNewLoanAmtOverride(v)} prefix="$" />
         {(calc.refiPayoffAmount || 0) > 0 && (
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 4, fontSize: 11, color: T.textTertiary }}>
           <span>Estimated payoff: {fmt((calc.refiPayoffAmount || 0) + (calc.refiSecondPayoffAmt || 0) + (calc.refiThirdPayoffAmt || 0))}{((calc.refiSecondPayoffAmt || 0) > 0 || (calc.refiThirdPayoffAmt || 0) > 0) ? " (incl. junior liens)" : ""}{(calc.refiNetUpfrontFee || 0) >= 0.5 ? ` + ${fmt(calc.refiNetUpfrontFee)} ${loanType === "FHA" ? "upfront MIP" : loanType === "VA" ? "VA funding fee" : "guarantee fee"}` : ""}{(calc.refiNetUpfrontRefund || 0) >= 0.5 ? ` less ${fmt(calc.refiNetUpfrontRefund)} old MIP refund` : ""}</span>
           {refiNewLoanAmtOverride > 0 && refiNewLoanAmtOverride !== Math.round(calc.refiAutoLoanAmt || 0) && (
            <button onClick={() => setRefiNewLoanAmtOverride(0)} style={{ background: "none", border: "none", color: T.blue, fontSize: 11, fontWeight: 600, cursor: "pointer", padding: 0, fontFamily: FONT }}>↺ Reset</button>
           )}
          </div>
         )}
        </div>}
       </div>
       {/* How the borrower pays for it (Refi Hunter Phase 2, from Ops' Refi
           Tool): each pill just sets New Loan Amount. Rate/Term only; a
           cash-out sets its own amount. lib/refiStructures.js has the math. */}
       {!helocAlone && refiPurpose !== "Cash-Out" && (calc.refiNetPayoff || 0) > 0 && (() => {
        const feeIn = (calc.refiNetUpfrontFee || 0) > 0, byRate = Math.abs((calc.refiUpfrontFee || 0) - (calc.refiNewBaseLoan || 0) * (calc.refiUpfrontRate || 0)) < 1;
        const targets = refiStructureTargets({ payoff: calc.refiNetPayoff, closingCosts: calc.totalClosingCosts, prepaids: calc.totalPrepaidExp, credits: calc.totalCredits,
         feeRate: feeIn && byRate ? calc.refiUpfrontRate : 0, feeFlat: feeIn && !byRate ? calc.refiUpfrontFee : 0, refund: calc.refiNetUpfrontRefund || 0 });
        if (calc.refiCapShort > 0) targets.bring = Math.round(calc.refiAutoLoanAmt); // held at the insurance step the old loan closed in
        const current = refiNewLoanAmtOverride || Math.round(calc.refiAutoLoanAmt || 0);
        const active = activeRefiStructure(current, targets);
        const opts = [
         { k: "bring", label: "Bring costs", tip: `Borrower brings closing costs and prepaids. Loan ${fmt(targets.bring)}.`, set: () => setRefiNewLoanAmtOverride(0) },
         { k: "zero", label: "Zero at close", tip: `Costs and prepaids roll into the loan, about $0 due at closing. Loan ${fmt(targets.zero)}.`, set: () => setRefiNewLoanAmtOverride(targets.zero) },
         { k: "cash", label: "Max cash back", tip: `Roll costs in plus the most cash a Rate/Term refi allows (greater of $2,000 or 1%). Loan ${fmt(targets.cash)}.`, set: () => setRefiNewLoanAmtOverride(targets.cash) },
        ];
        return (
         <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, marginTop: 10 }}>
          <span style={{ fontSize: 11, fontWeight: 600, color: T.textTertiary, marginRight: 2, fontFamily: FONT }}>Costs:</span>
          {opts.map(o => (
           <button key={o.k} type="button" onClick={o.set} title={o.tip} aria-pressed={active === o.k}
            style={{ padding: "5px 12px", borderRadius: 9999, fontSize: 12, fontWeight: 600, fontFamily: FONT, cursor: "pointer",
             background: active === o.k ? `${T.blue}1f` : T.inputBg,
             border: active === o.k ? `1.5px solid ${T.blue}` : `1px solid ${T.separator}`,
             color: active === o.k ? T.blue : T.textSecondary }}>
            {o.label}
           </button>
          ))}
         </div>
        );
       })()}
       {calc.refiEffBalance <= 0 && <Note label="Equity · needs setup" color={T.orange}>Enter your current loan details in Setup to see balance & equity here.</Note>}
      </>) : (<>
      {/* Even split on phones (Christo 2026-10-01): dollar-mode down payments
          need the room too. minmax(0, …) keeps content from skewing it. */}
      {/* Three across where the Loan Summary strip is gone (`stripHidden`):
          price, down, and the loan they make. A card too narrow for three
          (`loanThree`, off the measured column) keeps the two boxes side by
          side and puts the loan on one line under them. */}
      <div style={{ display: "grid", gridTemplateColumns: loanThree ? "repeat(3, minmax(0, 1fr))" : isDesktop ? "1fr 1fr" : "minmax(0, 1fr) minmax(0, 1fr)", gap: isDesktop ? 12 : 10, alignItems: "start" }}>
       <div>
        {/* Custom label row mirrors the Down field's label row exactly
            (height: 22, label on left) so the two input fields below
            sit on the same baseline. Fixes the visual offset Christo
            flagged on mobile (2026-05-04). */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6, height: 22, gap: 8 }}>
         <div style={{ display: "flex", alignItems: "center", fontSize: 13, fontWeight: 500, color: T.textSecondary, fontFamily: FONT }}>
          Purchase Price
          <span style={{ color: T.red, marginLeft: 3, fontSize: 13, fontWeight: 700, lineHeight: 1 }}>*</span>
         </div>
        </div>
        <Inp value={salesPrice} onChange={setSalesPrice} max={100000000} req placeholder="Enter price" prefix="$" ariaLabel="Purchase price" />
        {/* Subtitle slot — empty for now, kept so vertical rhythm matches the Down field's subtitle below its input.
            Phones drop it: the down summary rides in the Down label instead
            (screenshot-ready layout, Christo 2026-10-01). */}

       </div>
       {(<>
        {/* Purchase: Down Payment — toggle back in label row so input keeps full mobile width */}
        {(() => {
         // Compact summary so the label row fits on mobile even at $1M+ down payments
         const fmtCompactUSD = (n) => {
          if (n >= 999500) return `$${(n / 1000000).toFixed(n >= 10000000 ? 0 : 1).replace(/\.0$/, "")}M`;
          if (n >= 1000) return `$${Math.round(n / 1000)}K`;
          return `$${Math.round(n)}`;
         };
         const fmtCompactPct = (p) => `${p % 1 === 0 ? p.toFixed(0) : p.toFixed(1).replace(/\.0$/, "")}%`;
         const downSummary = downMode === "pct"
          ? fmtCompactUSD(salesPrice * downPct / 100)
          : fmtCompactPct(downPct);
         return (
          <div data-field="calc-down" className={isPulse && isPulse("calc-down")} onBlur={(e) => {
           // Focus moving WITHIN the down field (the $/% toggle → the input,
           // which is where Tab from Price lands) isn't leaving it — that was
           // marking Down done and skipping the step (QA 2026-10-27).
           // Leaving it empty (phones: dismissing the keyboard the guide
           // opened) isn't an answer; the step bar's Continue waits for a number too.
           if (e.currentTarget.contains(e.relatedTarget) || !(downPct > 0)) return;
           markTouched && markTouched("calc-down-done"); }} style={{ borderRadius: 12, transition: "all 0.3s" }}>
           {/* Label row: 'Down · $113K' on left, %/$ toggle on far right */}
           <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 6, height: 22, gap: isDesktop ? 8 : 4 }}>
            <div style={{ display: "flex", alignItems: "center", fontSize: isDesktop ? 13 : 12.5, fontWeight: 500, color: T.textSecondary, fontFamily: FONT, whiteSpace: "nowrap" }}>
             {/* Desktop too (Christo 2026-10-01): the "$113K down" line under
                 the box was a whole row of white space. */}
             Down<span style={{ marginLeft: 4, fontWeight: 700, color: T.text, whiteSpace: "nowrap" }}>· {downSummary}</span>
            </div>
            <div style={{ display: "flex", background: T.bg, borderRadius: 99, overflow: "hidden", border: `1px solid ${T.inputBorder}`, flexShrink: 0 }}>
             <button onClick={(e) => { e.stopPropagation(); setDownMode("dollar"); }} style={{ padding: isDesktop ? "4px 11px" : "4px 7px", fontSize: 12, fontWeight: 700, border: "none", cursor: "pointer", fontFamily: FONT, background: downMode === "dollar" ? T.blue : "transparent", color: downMode === "dollar" ? "#fff" : T.textTertiary, transition: "all 0.2s", lineHeight: 1 }}>$</button>
             <button onClick={(e) => { e.stopPropagation(); setDownMode("pct"); }} style={{ padding: isDesktop ? "4px 11px" : "4px 7px", fontSize: 12, fontWeight: 700, border: "none", cursor: "pointer", fontFamily: FONT, background: downMode === "pct" ? T.blue : "transparent", color: downMode === "pct" ? "#fff" : T.textTertiary, transition: "all 0.2s", lineHeight: 1 }}>%</button>
            </div>
           </div>
           {/* Phones: the $/% switch rides inside the box as its suffix so the
               label row can carry the dollar summary and the price box stays
               the wider one (Christo 2026-10-01). */}
           {/* Input pill — full width, suffix shows the active unit */}
           {downMode === "pct" ? (
            // Phones: the dollar amount rides in the box ("15 % · $150K") so the
            // label row stays short and the price box can be the wider one.
            <Inp value={downPct} onChange={setDownPct} prefix="" suffix="%" step={0.01} max={100} req readOnly={!!calc.flip?.sizing} ariaLabel="Down payment percent" />
           ) : (
            <Inp value={Math.round(salesPrice * downPct / 100)} onChange={v => { const p = salesPrice > 0 ? (v / salesPrice) * 100 : 0; setDownPct(Math.round(p * 1e6) / 1e6); }} prefix="$" step={1000} max={salesPrice} req readOnly={!!calc.flip?.sizing} ariaLabel="Down payment dollars" />
           )}
           {/* Subtitle: shows the inverse format directly under the input
               (desktop; phones carry it in the label). */}

          </div>
         );
        })()}
       </>)}
       {/* Loan Amount, a box like the two beside it (Chris 2026-12-02): type
           the loan and the down payment follows, for the buyer who knows what
           they want to borrow. It edits the base loan (price less down); a
           financed FHA or VA fee shows under it as the total. The lock in the
           box holds that loan while the price changes, so the down payment
           absorbs it (rule in lib/loanLock.js); typing a down payment lets it
           go, and typing a new loan while locked moves the lock to it. The label
           carries the LTV the way Down carries its dollars. The line under
           the box is only for what isn't the plain case: a missing county, a
           financed fee, or a loan above conforming. */}
       {stripHidden && (() => {
        // Fix & Flip: the deal sizes the loan (lib/flip.js), so the box shows
        // the whole loan, read-only, with what funds at closing under it.
        const flipS = calc.flip?.sizing || null;
        const base = Math.round((flipS ? calc.loan : calc.baseLoan) || 0);
        // 1st + HELOC: the first lien is set by its LTV pick, not typed here.
        const fixedFirst = loanType === "HELOC" || isFlip(loanType);
        const locked = Number(loanLock) > 0 && !fixedFirst;
        const canLock = !!setLoanLock && !fixedFirst && salesPrice > 0 && base > 0;
        // role="switch" so the view-only guard swallows it like any other toggle.
        const lockBtn = canLock || locked ? (
         <button type="button" role="switch" aria-checked={locked} aria-label="Lock the loan amount"
          title={locked ? "Loan amount locked: change the price and the down payment moves. Click to unlock." : "Lock the loan amount, so a price change moves the down payment instead"}
          onClick={() => setLoanLock && setLoanLock(locked ? null : base)}
          style={{ width: 26, height: 26, borderRadius: 9999, border: locked ? "none" : `1px solid ${T.inputBorder}`, background: locked ? T.blue : "transparent", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", padding: 0, transition: "all 0.15s" }}>
          <Icon name={locked ? "lock" : "unlock"} size={13} style={{ color: locked ? "#fff" : T.textTertiary }} />
         </button>
        ) : null;
        const setLoanAmt = (v) => {
         // Inp calls back on blur even when nothing was typed; without this a
         // click in and out would nudge the down payment by rounding.
         if (!(salesPrice > 0) || Math.round(v) === base) return;
         const p = downPctForLoan(salesPrice, v);
         setDownPct(p);
         if (locked) setLoanLock(Math.min(salesPrice, Math.round(v)));
         // A loan that leaves an uneven percent ("20.833333 %") reads better
         // as the dollars it is.
         if (downMode !== "dollar" && unevenPct(p)) setDownMode("dollar");
        };
        // Price under the locked loan: zero down is as far as it goes.
        const short = locked && salesPrice > 0 && loanLock - salesPrice >= 1;
        const kfmt = (v) => (v >= 999500 ? `$${parseFloat((v / 1e6).toFixed(2))}M` : `$${Math.round(v / 1000)}K`);
        const tag = !(salesPrice > 0) ? null
         : flipS ? { t: `${kfmt(flipS.advance)} at closing · ${kfmt(flipS.holdback)} draws` }
         : isFlip(loanType) ? { t: "add rehab + ARV", c: T.orange }
         : short ? { t: `locked at ${fmt(loanLock)}`, c: T.orange }
         : calc.countyLimit?.assumedCeiling ? { t: "set county", c: T.orange }
         : calc.fhaUp > 0 ? { t: `${fmt(calc.loan)} with UFMIP` }
         : calc.vaFundingFee > 0 ? { t: `${fmt(calc.loan)} with VA fee` }
         : fixedFirst ? { t: "first lien" }
         : calc.loanCategory && calc.loanCategory !== "Conforming" ? { t: calc.loanCategory } : null;
        // "Loan limits" opens the county's loan limits beside the Blueprint, in the
        // panel the tax site uses (Chris 2026-12-03).
        const limitsLink = (
         <button type="button" onClick={() => openSite("limits", loanLimitsPath(propertyState, propertyCounty))} title="Conforming, high-balance and FHA loan limits for the county"
          style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontSize: 11.5, fontWeight: 600, lineHeight: "14px", fontFamily: FONT, color: T.blue, whiteSpace: "nowrap" }}>
          Loan limits
         </button>
        );
        const label = (<>Loan Amount{salesPrice > 0 && <span style={{ marginLeft: 4, fontWeight: 700, color: T.text }}>· {flipS ? `${pct(flipS.ltc, 0)} LTC` : `${pct(calc.ltv, 0)} LTV`}</span>}</>);
        const labelStyle = { display: "flex", alignItems: "center", fontSize: 13, fontWeight: 500, color: T.textSecondary, fontFamily: FONT, whiteSpace: "nowrap" };
        const tagStyle = { fontSize: 11.5, fontWeight: 600, lineHeight: "14px", color: (tag && tag.c) || T.textTertiary, fontFamily: FONT, whiteSpace: "nowrap" };
        const box = <Inp value={base} onChange={setLoanAmt} prefix="$" step={1000} max={salesPrice > 0 ? salesPrice : 0} readOnly={fixedFirst || !(salesPrice > 0)} rightSlot={lockBtn} ariaLabel="Loan amount" />;
        return loanThree ? (
         // flow-root keeps Inp's 14px bottom margin inside this cell, and the
         // line under the box sits in that margin, so the card is no taller.
         <div data-field="calc-loan-amount" style={{ minWidth: 0, position: "relative", display: "flow-root" }}>
          <div style={{ ...labelStyle, marginBottom: 6, height: 22 }}>{label}</div>
          {box}
          {tag && <div style={{ ...tagStyle, position: "absolute", left: 2, bottom: -2 }}>{tag.t}</div>}
          {/* On the line under the box, opposite the category: the label row has no room (it ran into "80% LTV"). */}
          <div style={{ position: "absolute", right: 2, bottom: -2, display: "flex" }}>{limitsLink}</div>
         </div>
        ) : (
         // Too narrow for three: the label takes the left half and the box
         // lines up under Down.
         <div data-field="calc-loan-amount" style={{ gridColumn: "1 / -1", minWidth: 0, display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 12, alignItems: "center" }}>
          <div style={{ minWidth: 0, marginBottom: 14 }}>
           <div style={labelStyle}>{label}</div>
           <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 2 }}>{tag && <span style={tagStyle}>{tag.t}</span>}{limitsLink}</div>
          </div>
          {box}
         </div>
        );
       })()}
      </div>
      {/* Recent sales near this price, from PricePoint (council 2026-12-02:
          a quiet line under the price replaced the "Guess this home" card).
          The shell decides who may see it (priceCheckOk). */}
      {props.priceCheckOk && props.onOpenApp && !props.loanStructureOnly && (
       <PricePointPriceCheck T={T} zip={propertyZip} city={city} price={salesPrice} audience={props.priceCheckOk} style={{ marginTop: 8 }}
        onPlay={(preset) => props.onOpenApp("pricepoint", "free", preset)} />
      )}
      </>)}
     </Card>
    </div>
   </div>

  );

  // CURRENT → NEW payment comparison. Extracted so it can lead the RIGHT
  // column while the price card leads the left (Christo 2026-07-22 — the two
  // cards swapped columns).
  const retired = (calc.refiLienPmtSaved || 0) + (calc.refiDebtPmtSaved || 0);
  const cmpCur = (calc.refiEffPI || 0) + (Number(calc.refiCurrentMI) || 0) + retired;
  const cmpNew = (calc.refiNewPi || 0) + (calc.refiNewMI || 0);
  const currentToNewCard = calc.refiEffPI > 0 ? (
    <div style={{ background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 16, padding: "14px 16px", marginBottom: 12 }}>
     <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, color: T.textTertiary, textTransform: "uppercase", marginBottom: 10 }}>CURRENT → NEW → SAVINGS</div>
     {/* Current → New → Savings in one row (Christo 2026-11-25). Savings is
         judged on P&I + MI only (doc 7.23): taxes, insurance and HOA carry
         over unchanged on a refi, so the verdict can't swing with the escrow
         toggles even while the Current/New totals do. */}
     <div style={{ display: "grid", gridTemplateColumns: "1fr auto 1fr auto 1fr", gap: 8, alignItems: "center" }}>
      <div style={{ textAlign: "center" }}>
       <div style={{ fontSize: 10, color: T.textTertiary, marginBottom: 2 }}>Current</div>
       {/* Same basis on all three (P&I + MI, plus liens/debts the refi
           retires) so Current − New = Savings on the card's face. */}
       <div style={{ fontSize: 20, fontWeight: 700, fontFamily: FONT, color: T.red }}>{fmt(cmpCur)}</div>
       <div style={{ fontSize: 10, color: T.textTertiary }}>{refiCurrentRate}% · {calc.refiEffRemaining} mos left{retired > 0 ? ` · incl. ${fmt(retired)} paid off` : ""}</div>
      </div>
      <div style={{ fontSize: 20, color: T.green }}>→</div>
      <div style={{ textAlign: "center" }}>
       <div style={{ fontSize: 10, color: T.textTertiary, marginBottom: 2 }}>New</div>
       <div style={{ fontSize: 20, fontWeight: 700, fontFamily: FONT, color: T.green }}>{fmt(cmpNew)}</div>
       <div style={{ fontSize: 10, color: T.textTertiary }}>{rate}% · {term * 12} mos</div>
      </div>
      <div style={{ fontSize: 20, color: T.textTertiary }}>=</div>
      {(() => {
       const sv = calc.refiPiMiSavings || 0;
       const c = sv > 0 ? T.green : sv < 0 ? T.orange : T.textSecondary;
       return (
        <div style={{ textAlign: "center", padding: "6px 4px", background: `${c}12`, borderRadius: 10 }}>
         <div style={{ fontSize: 10, color: T.textTertiary, marginBottom: 2 }}>{sv < 0 ? "Costs more" : "Savings"}</div>
         <div style={{ fontSize: 20, fontWeight: 700, fontFamily: FONT, color: c }}>{sv < 0 ? "+" : ""}{fmt(Math.abs(sv))}<span style={{ fontSize: 12, fontWeight: 600 }}>/mo</span></div>
         <div style={{ fontSize: 10, color: T.textTertiary }}>{sv > 0 && calc.refiBreakevenMonths > 0 ? `breakeven ${calc.refiBreakevenMonths} mos` : "P&I + MI"}</div>
        </div>
       );
      })()}
     </div>
     <div style={{ fontSize: 10, color: T.textTertiary, marginTop: 8, textAlign: "center" }}>Principal, interest & mortgage insurance{retired > 0 ? ", plus the payments the refi pays off" : ""}. Taxes, insurance & HOA carry over unchanged.</div>
    </div>
  ) : null;

  // Occupancy / Property Type / Loan Type / Term. On the Overview this block
  // renders inside Quick Start (setup choices made once per Blueprint), so it
  // tucks away with it; the standalone Calculator tab keeps it here.
  const loanStructureInQuickStart = !!props.loanStructureInQuickStart;
  const loanStructureBlock = (<>
   {/* 4 loan-structure pills — Occupancy / Property Type / Loan Type / Term.
       These sit with Rate in grid row 1: a broker tunes rate and loan
       structure together, and keeping them out of row 2 lets the pillar row
       align with the 3-stat row on the left. */}
   <div data-field="calc-pills" className={isPulse && isPulse("calc-pills")} style={{ display: "grid", gridTemplateColumns: isDesktop && props.loanStructureOnly ? "repeat(4, 1fr)" : "1fr 1fr", gap: isDesktop ? 12 : "0 10px", marginBottom: props.loanStructureOnly ? 12 : isDesktop ? 0 : 8, ...(isDesktop && !props.loanStructureOnly ? { flex: 1, alignContent: "center" } : {}), borderRadius: 12, transition: "all 0.3s", ...(props.qsOne
     // Phone Quick Start is one card (Christo 2026-12-01): a hairline, not a card of its own.
     ? { borderTop: `1px solid ${T.separator}`, borderRadius: 0, marginTop: 12, paddingTop: 12, marginBottom: 0 }
     : { background: T.card, border: `1px solid ${T.cardBorder}`, padding: isDesktop ? 12 : "10px 12px 4px", boxShadow: T.cardShadow }) }}>
    <div data-field="calc-occupancy" className={isPulse && isPulse("calc-occupancy")} onChange={() => markTouched && markTouched("calc-occupancy-done")}>
    <Sel label="Occupancy" value={loanPurpose} onChange={v => {
     // Preserve investment rate auto-adjustment (+1%) from the original Occupancy dropdown
     // A prebuilt refinance's rate is the client's own, less 0.5%: the home's use is already in it.
     if (refiPrebuiltRate) { /* the rate stays */ }
     else if (isInvestmentPurpose(v) && !isInvestmentPurpose(loanPurpose)) {
      setRate(prev => Math.round((prev + 1.0) * 1000) / 1000);
     } else if (!isInvestmentPurpose(v) && isInvestmentPurpose(loanPurpose)) {
      setRate(prev => Math.round(Math.max(0, prev - 1.0) * 1000) / 1000);
     }
     setLoanPurpose(v);
    }} options={isRefi
     ? [{value:"Refi Rate/Term",label:"Primary (R/T)"},{value:"Refi Cash-Out",label:"Primary (Cash-Out)"},...[["Refi 2nd Home", "Second Home"], ["Refi Investment", "Investment"]].map(([value, label]) => ({ value, label: refiPurpose === "Cash-Out" ? `${label} (Cash-Out)` : label }))]
     : [{value:"Purchase Primary",label:"Primary"},{value:"Purchase 2nd Home",label:"Second Home"},{value:"Purchase Investment",label:"Investment"}]
    } req sm={!isDesktop} />
    </div>
    <div data-field="calc-proptype" className={isPulse && isPulse("calc-proptype")} onChange={() => markTouched && markTouched("calc-proptype-done")}>
     <Sel label="Property Type" value={propType} onChange={setPropType} options={PROP_TYPES} req sm={!isDesktop} />
    </div>
    <div data-field="calc-loantype" className={isPulse && isPulse("calc-loantype")} onChange={() => markTouched && markTouched("calc-loantype-done")}>
    <Sel label="Loan Type" value={calhfaOn ? calhfaApi.typeName : loanType} onChange={v => {
     // CalHFA Conventional / FHA / VA (Chris 2026-12-16): that first loan on
     // MyHome, at CalHFA's rate. The Rate card has the other options.
     const cal = calhfaBaseType(v);
     if (cal) { calhfaApi.pick(cal, calhfaOn ? calhfaApi.option : "mh"); return; }
     if (calhfaApi) calhfaApi.leave();
     setLoanType(v); userLoanTypeRef.current = v; setAutoJumboSwitch(false);
     // DSCR is investment-only. Same +1% bump as picking Investment by hand,
     // so switching back to Primary later takes off exactly what went on.
     if (v === "DSCR" && !isRefi && loanPurpose !== "Purchase Investment") {
      setRate(prev => Math.round((prev + 1.0) * 1000) / 1000);
      setLoanPurpose("Purchase Investment");
     }
     // Fix & Flip is an investment purchase too. No +1% bump: there is no
     // market series for it, so the rate starts at a standard 10% (Chris
     // 2026-12-03) until the lender's quote is typed in.
     if (v === FLIP && !isRefi) {
      if (loanPurpose !== "Purchase Investment") setLoanPurpose("Purchase Investment");
      if (loanType !== FLIP) setRate(10);
     }
     // Leaving Fix & Flip: its 10% (or the lender's quote) means nothing for
     // the new product, so go back to today's rate for it.
     // Leaving All In One is the same: its index + margin is not the new product's rate.
     if (((loanType === FLIP && v !== FLIP) || (isAio(loanType) && !isAio(v))) && applyMarketRate) {
      const m = liveRates ? liveRateFor(liveRates, v, term) : null;
      applyMarketRate(m || 0); // 0: back on the market; the auto-apply lands it once rates load
     }
    }} options={isRefi ? LOAN_TYPES.filter(t => (t !== "DSCR" || loanType === "DSCR") && (t !== FLIP || loanType === FLIP))
     : calhfaApi && calhfaApi.offered ? LOAN_TYPES.flatMap(t => (t === "USDA" ? [t, ...DPA_LOAN_TYPES.map(calhfaTypeName)] : [t])) : LOAN_TYPES} req sm={!isDesktop} />
    </div>
    <div data-field="calc-term" className={isPulse && isPulse("calc-term")} onChange={() => markTouched && markTouched("calc-term-done")}>
     {isFlip(loanType) && flip && setFlip ? (
      // Fix & Flip runs in months, interest-only (lib/flip.js).
      <Sel label="Term" value={flip.months} onChange={v => setFlip({ months: parseInt(v) })} options={[6, 9, 12, 13, 18, 24].map(m => ({ value: m, label: `${m} Months` }))} req sm={!isDesktop} />
     ) : isAio(loanType) ? (
      // All In One is one product: a 30-year line (lib/aio.js).
      <Sel label="Term" value={30} onChange={() => {}} options={[{ value: 30, label: "30-Year Line" }]} req sm={!isDesktop} />
     ) : calhfaOn ? (
      // CalHFA's first loans run 30 years.
      <Sel label="Term" value={30} onChange={() => {}} options={[{ value: 30, label: "30 Years" }]} req sm={!isDesktop} />
     ) : <Sel label="Term" value={term} onChange={v => setTerm(parseInt(v))} options={[30, 25, 20, 15, 10, ...Array.from({length: 26}, (_, i) => 30 - i).filter(y => ![30, 25, 20, 15, 10].includes(y))].map(y => ({value: y, label: `${y} Year${y === 1 ? "" : "s"}`}))} req sm={!isDesktop} />}
    </div>
    {/* VA funding fee (Chris 2026-12-06: the old "VA Usage" dropdown was a bare
        full-width box floating between the cards, and its labels quoted the
        zero-down percents whatever the down payment). It lives in the loan
        card now: three choices, each with the percent this down payment
        gets, and what the pick adds to the loan. Stored values unchanged. */}
    {loanType === "VA" && setVaUsage && (() => {
     const dn = Number(downPct) || 0;
     const pc = (r) => `${parseFloat((r * 100).toFixed(2))}%`;
     const names = { "First Use": "First use", "Subsequent": "Used before", "Disabled": "Exempt" };
     const exempt = vaUsage === "Disabled";
     // A refinance has no down payment tiers, and a VA to VA rate and term one
     // (IRRRL) is 0.5% whatever the use.
     const feeFor = (v) => (isRefi ? refiUpfrontRate({ loanType, currentType: calc.refiProgram === "irrrl" ? "VA" : "", purpose: refiPurpose, vaUsage: v }) : vaFundingFeeRate(v, dn));
     const hint = exempt ? "No funding fee with VA disability compensation or a Purple Heart"
      : isRefi ? (calc.refiProgram === "irrrl" ? "VA to VA, rate and term (IRRRL): 0.5% for a first or a later use" : "A refinance from another loan type or a cash-out pays the full fee")
      : dn >= 10 ? "The lowest fee: 10% down or more"
      : dn >= 5 ? `10% down brings it to ${pc(vaFundingFeeRate(vaUsage, 10))}`
      : `5% down brings it to ${pc(vaFundingFeeRate(vaUsage, 5))}, 10% to ${pc(vaFundingFeeRate(vaUsage, 10))}`;
     return (
      <div data-field="calc-va-fee" style={{ gridColumn: "1 / -1", borderTop: `1px solid ${T.separator}`, marginTop: isDesktop ? 2 : 6, paddingTop: 12, paddingBottom: isDesktop ? 0 : 8, display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px 16px", minWidth: 0 }}>
       <span style={{ fontFamily: MONO, fontSize: 10, letterSpacing: "0.15em", textTransform: "uppercase", color: T.textTertiary, whiteSpace: "nowrap" }}>VA funding fee</span>
       <div role="radiogroup" aria-label="VA funding fee" style={{ ...(isDesktop ? { display: "inline-flex", borderRadius: 9999 } : { display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", width: "100%", borderRadius: 16 }), gap: 4, padding: 3, background: T.pillBg, border: `1px solid ${T.inputBorder}` }}>
        {VA_USAGE.map(v => {
         const on = vaUsage === v;
         return (
          <button key={v} type="button" role="radio" aria-checked={on} onClick={() => setVaUsage(v)}
           style={{ display: "inline-flex", border: "none", ...(isDesktop ? { alignItems: "baseline", gap: 6, borderRadius: 9999, padding: "6px 13px" } : { flexDirection: "column", alignItems: "center", gap: 1, borderRadius: 13, padding: "7px 4px", minWidth: 0 }), cursor: "pointer", fontFamily: FONT, fontSize: 13, fontWeight: 600, whiteSpace: "nowrap", background: on ? T.blue : "transparent", color: on ? "#fff" : T.textSecondary }}>
           {names[v] || v}<span style={{ fontSize: 12, fontWeight: 500, opacity: on ? 0.85 : 0.7 }}>{pc(feeFor(v))}</span>
          </button>
         );
        })}
       </div>
       <div style={{ marginLeft: "auto", textAlign: "right", minWidth: 0, fontFamily: FONT }}>
        <div style={{ fontSize: 13.5, fontWeight: 600, color: T.text, whiteSpace: "nowrap" }}>{calc.vaFundingFee > 0 ? <>{fmt(calc.vaFundingFee)} <span style={{ fontWeight: 400, color: T.textSecondary }}>added to the loan</span></> : "No funding fee"}</div>
        <div style={{ fontSize: 11.5, color: T.textTertiary, lineHeight: 1.35 }}>{hint}</div>
       </div>
      </div>
     );
    })()}
    {/* VA entitlement (Chris 2026-12-06): Full | Part in use, under the fee
        row. The answer sits on the row; "Work it out" opens the VA
        Eligibility section. Math: calc.vaEnt (lib/vaEntitlement.js). */}
    {loanType === "VA" && calc.vaEnt && setVaElig && (() => {
     const e = calc.vaEnt;
     const part = !e.full;
     const usd0 = (v) => "$" + Math.round(v).toLocaleString("en-US");
     const answer = !part ? <><b style={{ fontWeight: 600, color: T.text }}>No VA loan limit</b> · $0 down at any price the lender approves</>
      : e.needsCounty ? "Set the county to work out the $0-down max"
      : e.needsCharged ? "Type the entitlement in use from the COE"
      : e.smallLoan ? "A loan of $144,000 or less: check the COE"
      : <><b style={{ fontWeight: 600, color: T.text }}>$0 down to {usd0(e.zeroDownMax)}</b>{!isRefi && salesPrice > 0 && e.downNeeded != null ? (e.downNeeded > 0
        ? <> · this price needs <b style={{ fontWeight: 600, color: T.orange }}>{usd0(e.downNeeded)} down</b> ({(Math.round(e.downNeededPct * 10) / 10).toFixed(1)}%)</>
        : " · this price is covered") : null}</>;
     return (
      <div data-field="calc-va-ent" style={{ gridColumn: "1 / -1", borderTop: `1px solid ${T.separator}`, marginTop: isDesktop ? 2 : 0, paddingTop: 12, paddingBottom: isDesktop ? 0 : 8, display: "flex", flexWrap: "wrap", alignItems: "center", gap: "10px 16px", minWidth: 0 }}>
       <span style={{ fontFamily: MONO, fontSize: 10, letterSpacing: "0.15em", textTransform: "uppercase", color: T.textTertiary, whiteSpace: "nowrap" }}>VA entitlement</span>
       <div role="radiogroup" aria-label="VA entitlement" style={{ ...(isDesktop ? { display: "inline-flex", borderRadius: 9999 } : { display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", width: "100%", borderRadius: 16 }), gap: 4, padding: 3, background: T.pillBg, border: `1px solid ${T.inputBorder}` }}>
        {[["full", "Full"], ["partial", "Part in use"]].map(([k, l]) => {
         const on = (vaElig?.status || "full") === k;
         return (
          <button key={k} type="button" role="radio" aria-checked={on} onClick={() => pickVaStatus(k, { vaElig, setVaElig, vaUsage, setVaUsage })}
           style={{ border: "none", borderRadius: isDesktop ? 9999 : 13, padding: isDesktop ? "6px 13px" : "8px 4px", cursor: "pointer", fontFamily: FONT, fontSize: 13, fontWeight: 600, whiteSpace: "nowrap", background: on ? T.blue : "transparent", color: on ? "#fff" : T.textSecondary }}>{l}</button>
         );
        })}
       </div>
       <div style={{ marginLeft: isDesktop ? "auto" : 0, textAlign: isDesktop ? "right" : "left", minWidth: 0, fontFamily: FONT, fontSize: 12.5, color: T.textSecondary, lineHeight: 1.45 }}>
        {answer}
        {part && <> <button type="button" onClick={() => showSection("overview-vaelig")} style={{ border: "none", background: "none", padding: "0 0 0 6px", color: T.blue, fontWeight: 650, fontSize: 12.5, cursor: "pointer", fontFamily: FONT, whiteSpace: "nowrap" }}>Work it out</button></>}
       </div>
      </div>
     );
    })()}
   </div>
  </>);

  // ── One alert stack above the price card (Christo 2026-10-01) ──
  // Every "heads up" about the numbers lives here, most severe first, each its
  // own swipeable card. A swiped card comes back once its condition clears
  // and returns (escrow on → off, down payment fixed then short again…).
  const shortUsd = (v) => v >= 999500 ? `$${parseFloat((v / 1e6).toFixed(2))}M` : `$${Math.round(v / 1000)}K`;
  const minDownSuffix = calhfaOn ? "" : loanType === "Conventional" && calc.threePctPath === "fthb" ? " (FTHB)" : loanType === "Conventional" && calc.threePctPath === "homeready" ? " (HomeReady)" : loanType === "VA" && calc.vaEnt && !calc.vaEnt.full ? " with part of the entitlement in use" : "";
  // An alert's button: the primary pill (the ink pill under Plaid).
  const alertBtn = { flexShrink: 0, background: T.cta || T.blue, border: "none", borderRadius: 9999, padding: "7px 13px", color: "#fff", fontSize: 12, fontWeight: 650, cursor: "pointer", fontFamily: FONT, whiteSpace: "nowrap" };
  const alerts = [
   // Held until there's a price: a red "needs 5% down" on a blank form read
   // as an error before the user had typed anything (QA 2026-10-27).
   { key: "down-min", label: "Down payment · short", fact: { value: `+${(calc.minDPpct - downPct).toFixed(1)}%`, label: "To qualify" }, show: !isRefi && salesPrice > 0 && calc.dpWarning === "fail", color: T.red,
     title: `${calc.loanTypeName || loanType} needs ${calc.minDPpct}% down${minDownSuffix}`,
     body: `You're at ${pctText(downPct)}% down` },
   { key: "jumbo", show: !!autoJumboSwitch, color: T.orange,
     // One line (Christo 2026-12-01: "way too big"): says the APP made the
     // switch, Undo goes back to Conventional, the X keeps Jumbo (adopts the
     // choice so the alert stops coming back). The 20% / 700 / DTI guidance
     // lives on the pillars row, which checks each one.
     title: <span style={{ display: "block", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>Now Jumbo<span style={{ color: T.textSecondary, fontWeight: 500 }}> · over the {shortUsd(getHighBalLimit(propType))}{UNIT_COUNT[propType] > 1 ? ` ${propType.toLowerCase()}` : ""} limit</span></span>,
     onDismiss: () => { userLoanTypeRef.current = "Jumbo"; setAutoJumboSwitch(false); },
     action: <button type="button" title="Back to Conventional" onClick={() => {
       // Bring today's conventional rate back with it, if Jumbo's was in use.
       const j = liveRateFor(liveRates, "Jumbo", term), c = liveRateFor(liveRates, "Conventional", term);
       if (j != null && c != null && Math.abs(Number(rate) - withAdj(j, rateAdj)) < 0.0005) { if (applyMarketRate) applyMarketRate(c); else setRate(c); }
       setLoanType("Conventional"); userLoanTypeRef.current = "Conventional"; setAutoJumboSwitch(false); }}
       style={{ flexShrink: 0, background: "none", border: "none", padding: "2px 4px", color: T.blue, fontSize: 13, fontWeight: 700, cursor: "pointer", fontFamily: FONT }}>Undo</button> },
   // "Keep Conventional" on an over-limit loan used to clear every warning
   // and read as fully eligible (QA 2026-10-27). Stays up while it's true.
   { key: "conv-over-limit", label: "Loan limit · over", fact: { value: fmt(Math.ceil(salesPrice * (1 - downPct / 100) - getHighBalLimit(propType))), label: "Over the limit" }, show: !isRefi && loanType === "Conventional" && !autoJumboSwitch && salesPrice > 0 && downPct > 0 && salesPrice * (1 - downPct / 100) > getHighBalLimit(propType), color: T.red,
     title: "Over the conventional limit",
     body: `A conventional loan here tops out at ${fmt(getHighBalLimit(propType))}. Put about that much more down, or use a Jumbo loan.` },
   { key: "dscr-occupancy", label: "Loan type · check", show: !isRefi && loanType === "DSCR" && loanPurpose !== "Purchase Investment", color: T.red,
     title: "DSCR is for investment properties",
     body: "It qualifies on rent, so the home has to be a rental.",
     action: <button type="button" onClick={() => { setRate(prev => Math.round((prev + 1.0) * 1000) / 1000); setLoanPurpose("Purchase Investment"); }}
       style={alertBtn}>Make it Investment</button> },
   { key: "dscr-refi", label: "Loan type · check", show: isRefi && loanType === "DSCR", color: T.red,
     title: "DSCR refinances aren't modeled yet",
     body: "Price it as a purchase-style DSCR or switch loan type.",
     action: <button type="button" onClick={() => { setLoanType("Conventional"); userLoanTypeRef.current = "Conventional"; }}
       style={alertBtn}>Conventional</button> },
   { key: "flip-occupancy", label: "Loan type · check", show: !isRefi && isFlip(loanType) && loanPurpose !== "Purchase Investment", color: T.red,
     title: "Fix & Flip is for investment properties",
     body: "It is a business-purpose loan for a home bought to renovate and sell.",
     action: <button type="button" onClick={() => setLoanPurpose("Purchase Investment")}
       style={alertBtn}>Make it Investment</button> },
   { key: "flip-refi", label: "Loan type · check", show: isRefi && isFlip(loanType), color: T.red,
     title: "A Fix & Flip refinance starts from Purchase",
     body: "Switch the transaction to Purchase, then pick Refinance in the Flip Deal tab: the as-is value, payoff and cash out go there.",
     action: <button type="button" onClick={() => { setLoanType("Conventional"); userLoanTypeRef.current = "Conventional"; }}
       style={alertBtn}>Conventional</button> },
   { key: "flip-rate", label: "Rate · your quote", show: !isRefi && isFlip(loanType), color: T.blue,
     title: "Fix & Flip rate: enter your lender's quote",
     body: calc.flip?.sizing ? "Interest-only, usually 10–13%. Points go in Costs." : "Interest-only, usually 10–13%. Add the rehab budget and after-repair value in the Fix & Flip workup to size the loan." },
   { key: "aio-rate", label: "How it works", show: isAio(loanType), color: T.blue,
     title: "All In One: a 30-year line with checking built in",
     body: "Interest only, on each day's balance. The rate is the index plus the margin and changes monthly. The payoff comparison is on the All In One tab." },
   { key: "nonqm-spread", label: "Rate · Non-QM", fact: { value: "+0.750", unit: "%", label: "Added to the rate" }, show: loanType === NON_QM, color: T.blue,
     title: "Non-QM pricing",
     body: `Today's ${term === 15 ? "15" : "30"}-year rate plus 0.75%, an estimate. Type the rate if your lender quotes differently.` },
   { key: "nonqm-rate", label: "Rate · your quote", show: loanType === "DSCR" || loanType === "Asset Qualifier", color: T.blue,
     title: `${loanType} rate: enter your lender's quote`,
     body: "Non-QM pricing isn't in the live rate feed. It usually runs 1.00–1.50% above conventional." },
   { key: "heloc-rate", label: "Rate · estimate", fact: { value: calc.heloc ? calc.heloc.rate.toFixed(3) : "", unit: "%", label: "Estimated" }, show: loanType === "HELOC" && !!calc.heloc && calc.heloc.rateEstimated && (calc.heloc.standalone || (calc.heloc.split && calc.heloc.split.heloc > 0)), color: T.orange,
     title: "HELOC rate is an estimate",
     body: "First-lien rate + 1.25% until you enter the HELOC quote below." },
   { key: "investment", label: "Rate · investment", fact: { value: "0.750–1.250", unit: "%", label: "Typical for a rental" }, show: isInvestmentPurpose(loanPurpose) && !refiPrebuiltRate && !isFlip(loanType), color: T.orange,
     title: "Investment property",
     body: "Rentals usually price this much above a primary home. Picking Investment raises the rate 1.000%; a rate that came with the loan stays as it is." },
   { key: "three-pct", label: "Down payment · 3%", show: !isRefi && !calhfaOn && loanType === "Conventional" && !calc.threePctPath && downPct >= 3 && downPct < 5, color: T.orange,
     title: "3% down needs HomeReady or a first-time buyer",
     body: `Conforming primary purchase, plus FTHB or income ≤ 80% of area median${calc.homeReadyLimit > 0 ? ` (${fmt(calc.homeReadyLimit)}/yr here)` : ""}. Or go to 5%.` },
   // Only Fix & Flip keeps this note (Chris 2026-12-05): everywhere else the
   // escrow card's "You pay this yourself" pocket already says it.
   { key: "escrow-off", label: "Escrow · off", fact: { value: fmt(excludedEscrowAmt), unit: "/mo", label: !escTax && !escIns ? "Tax + insurance" : !escTax ? "Tax" : "Insurance" }, show: isFlip(loanType) && (!escTax || !escIns), color: T.orange,
     title: !escTax && !escIns ? "Escrow off" : !escTax ? "Taxes not escrowed" : "Insurance not escrowed",
     body: isFlip(loanType) ? "Fix & Flip lenders don't escrow · paid separately" : "Paid separately · still counted in DTI" },
   { key: "escrow-required", label: "Escrow · required", fact: { icon: "lock", value: "Locked on", label: "Tax + insurance" }, show: loanType === "FHA" || loanType === "VA", color: T.blue,
     title: `${loanType} loans require escrow`,
     body: "Tax and insurance are always impounded; the escrow switch is locked." },
  ];
  const shownAlertKeys = alerts.filter(a => a.show).map(a => a.key).join("|");
  React.useEffect(() => {
   // Re-arm: forget a dismissal as soon as that alert's condition clears.
   setHiddenAlerts(h => {
    const next = {}; let changed = false;
    for (const k of Object.keys(h)) { if (shownAlertKeys.split("|").includes(k)) next[k] = h[k]; else changed = true; }
    return changed ? next : h;
   });
  }, [shownAlertKeys]);
  const visibleAlerts = alerts.filter(a => a.show && !hiddenAlerts[a.key]);

  // Alerts render next to what they're about (Christo 2026-10-01: "where
  // applicable, not at the top"): down payment + Jumbo under the price card,
  // investment above the Rate card, escrow under the payment card.
  const renderAlerts = (keys, wrapStyle) => {
   const list = visibleAlerts.filter(a => keys.includes(a.key));
   if (!list.length) return null;
   return (
    <div style={{ display: "flex", flexDirection: "column", gap: 6, ...wrapStyle }}>
     {list.map(a => (
      <Note key={a.key} color={a.color} label={a.label} title={a.title} fact={a.fact} action={a.action} style={{ marginTop: 0 }}
       onDismiss={a.onDismiss || (() => setHiddenAlerts(h => ({ ...h, [a.key]: true })))}>{a.body}</Note>
     ))}
    </div>
   );
  };

  if (props.loanStructureOnly) return loanStructureBlock;

  return (<>

 {/* ─────────────────────────────────────────────────────────────── */}
 {/* The 4-pill top row (Occupancy / Property Type / Loan Type / Term)
     was relocated INTO the right column as a 2x2 grid below the Rate /
     Live Rates card per Christo's final layout (2026-05-02). The pills
     no longer anchor the top of Calculator — Rate/Price/Donut now own
     the top fold, and loan-structure controls live alongside Rate where
     a broker tunes the scenario. */}
 {/* ─────────────────────────────────────────────────────────────── */}

 {/* Product panels: 1st + HELOC / standalone HELOC, Asset Qualifier inputs. */}
 {nonQm && setNonQm && loanType === "HELOC" && (
  <HelocPanel T={T} calc={calc} fmt={fmt} pct={pct} nonQm={nonQm} setNonQm={setNonQm} Inp={Inp} Sel={Sel} isDesktop={isDesktop} />
 )}
 {nonQm && setNonQm && loanType === "Asset Qualifier" && (
  <AssetQualifierInputs T={T} calc={calc} nonQm={nonQm} setNonQm={setNonQm} Inp={Inp} isDesktop={isDesktop}
   onOpenPrograms={setTab ? () => setTab("qualify") : null} />
 )}

 {/* The big 5-pillar StopLight that used to live here was removed per Christo —
     the compact pillar row at the top of the right column (in Row 3 below)
     covers the same data without taking the full-width strip. */}

 {/* ─────────────────────────────────────────────────────────────── */}
 {/* ROW 3 — 2-col: rate + donut + price inputs LEFT | compact pillars + payment breakdown + cash-to-close RIGHT */}
 {/* ─────────────────────────────────────────────────────────────── */}
 {/* THREE GRID ROWS, not two bottom-anchored columns (Christo 2026-07-21).
     The old layout leaned on marginTop:auto to bottom-align Payment Breakdown
     with Cash-to-Close, and *hoped* the 3-stat row and the 5-pillar row would
     then line up. That only held while both summary cards happened to be the
     same height — expanding the Tax caret, the P&I split, or the Advanced
     ladder broke it instantly (measured: a 41px drift from the Advanced strip
     alone, plus a standing 16px row-height mismatch).

     Now each column is `display: contents` on desktop, so its three child
     blocks become grid items placed on explicit rows:
       row 1  top inputs      (donut/price  |  rate + loan-structure pills)
       row 2  3-stat row      |  5-pillar row    ← stretched: tops AND bottoms
                                                   align by construction
       row 3  Payment Breakdown  |  Cash to Close  ← alignSelf:start, so either
                                                     can grow without moving
                                                     anything above it.
     Mobile keeps the original DOM order untouched — `display: contents` and
     every grid placement is desktop-only. */}
 {/* Phones (Christo 2026-10-01): both columns are display:contents inside a flex
     column, and `order` puts Rate + loan structure (right row 1) right after the
     loan strip / pillars and BEFORE Payment Breakdown. Desktop grid unchanged. */}
 <div style={isDesktop ? { display: "grid", gridTemplateColumns: "1fr 1fr", gridTemplateRows: stripHidden ? "auto auto" : "auto auto auto", gap: 20, alignItems: "stretch", marginBottom: 16 } : { display: "flex", flexDirection: "column" }}>

  {/* ========== LEFT COLUMN ========== */}
  <div style={{ display: "contents" }}>
  {/* — row 1: price / donut / escrow — */}
  {/* Row-1 cells stretch to the taller column and the LAST card in each
      (donut here, the 4 pills on the right) flexes to fill, so the two
      columns' bottom edges always line up whatever the content height
      (Christo 2026-09-23 — was alignSelf:start, which only lined up when
      both columns happened to be the same height). */}
  <div style={isDesktop ? { gridColumn: 1, gridRow: 1, display: "flex", flexDirection: "column", minWidth: 0 } : { order: 1 }}>
   {/* Rate/APR card moved to RIGHT column per Christo. Popup modal also removed —
       the rate-type tiles are now always visible inside the Rate card on the right. */}

   {/* Price card leads the LEFT column above the donut, for purchase AND refi
       (Christo 2026-07-22). CURRENT → NEW now leads the right column. */}
   {/* Desktop (Christo 2026-10-01): the price card + its alerts move to the
       right column above Rate, so the payment card owns the left column.
       Phones keep them here, above the donut. */}
   {!isDesktop && priceCard}
   {/* Escrow joins the price-card alerts, ABOVE the donut (Christo
       2026-10-01): it pops up where you're punching in the numbers. */}
   {!isDesktop && renderAlerts(["down-min", "three-pct", "jumbo", "conv-over-limit", "escrow-off", "escrow-required"], { marginBottom: 8 })}

   {/* 2. Donut block: Escrow toggle row spans the top, donut centered below.
       On a solid card — the block used to sit bare on the blueprint canvas and
       the wireframe read straight through the ring (Christo 2026-07-19). */}
   <div ref={donutCardRef} style={{ display: "flex", flexDirection: "column", marginTop: 0, marginBottom: isDesktop ? 0 : 8, ...(isDesktop ? { flex: 1 } : {}), background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 16, boxShadow: T.cardShadow, padding: isDesktop ? "14px 18px 18px" : "12px 14px 14px" }}>
    {/* Escrow header row.
        PURCHASE — one master toggle (includeEscrow), unchanged.
        REFI — a toggle per component (Christo 2026-07-22): taxes and
        insurance impound independently on the NEW loan. They default to the
        current loan's setup (see the mirror effect in MortgageBlueprint). */}
    {(() => {
     const escrowLocked = loanType === "FHA" || loanType === "VA";
     const Knob = ({ on, onClick, title, label }) => (
      <button
       type="button"
       role="switch"
       aria-checked={!!on}
       aria-label={label}
       aria-disabled={escrowLocked || undefined}
       onClick={onClick}
       title={title}
       style={{ width: 44, height: 26, borderRadius: 13, border: "none", padding: 0, cursor: escrowLocked ? "not-allowed" : "pointer", background: on ? T.blue : T.inputBorder, position: "relative", transition: "background 0.2s", opacity: escrowLocked ? 0.6 : 1 }}
      >
       <div style={{ width: 20, height: 20, borderRadius: 10, background: "#fff", position: "absolute", top: 3, left: on ? 21 : 3, transition: "left 0.2s", boxShadow: "0 1px 3px rgba(0,0,0,0.2)" }} />
      </button>
     );
     if (helocAlone) return null; // no new first mortgage to escrow on
     // Refi uses the same three-way pill as purchase at the bottom of the
     // card (Christo 2026-11-24); the old Insurance/Taxes switch pair is gone.
     // Purchase: no header row — the escrow choice is the three-way pill at
     // the bottom of the card, and the blue bar already says "Monthly
     // Payment" (Christo 2026-10-12).
     if (true) return null;
     // Same compact header on desktop and phones (Christo 2026-10-01).
     if (true) return (
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 2px 6px", width: "100%" }}>
       <span style={{ fontSize: 13, fontWeight: 600, color: T.text, fontFamily: FONT }}>Monthly payment</span>
       <span style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 12, color: T.textSecondary, fontFamily: FONT, opacity: escrowLocked ? 0.6 : 1 }}>
        Escrow
        <Knob on={includeEscrow} label="Include escrow (tax and insurance)" title={escrowLocked ? `${loanType} loans require escrow: cannot be toggled off` : (includeEscrow ? "Escrow ON: Tax + Insurance included" : "Escrow OFF: Tax + Insurance shown separately")} onClick={() => { if (!escrowLocked) setIncludeEscrow(!includeEscrow); }} />
       </span>
      </div>
     );
     return (
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "4px 6px 10px", width: "100%" }}>
       <span style={{ fontSize: 13, fontWeight: 500, color: T.textSecondary, fontFamily: FONT, opacity: escrowLocked ? 0.6 : 1 }}>
        Include Escrow (Tax &amp; Ins)
       </span>
       <Knob on={includeEscrow} label="Include escrow (tax and insurance)" title={escrowLocked ? `${loanType} loans require escrow: cannot be toggled off` : (includeEscrow ? "Escrow ON: Tax + Insurance included" : "Escrow OFF: Tax + Insurance shown separately")} onClick={() => { if (!escrowLocked) setIncludeEscrow(!includeEscrow); }} />
      </div>
     );
    })()}
    {/* Body: legend bottom-left + donut centered in the remaining space.
        Per Christo's screenshot — legend stacks vertically (one row per
        component) and sits in the lower-left corner of the donut card.
        The donut centers itself in the area to the right of the legend.
        On mobile we collapse to: donut centered, legend below (centered). */}
    {/* Phones (screenshot-ready, Christo 2026-10-01): ring left, the four
        components stacked on the right with amounts right-aligned, and the
        rate + term + APR under them, so one screenshot carries the payment,
        its breakdown and the rate. */}
    {/* Ring + stacked legend + rate — the phone layout, now on desktop too
        (Christo 2026-10-01), just larger there. */}
    {true ? (
     <div ref={donutSlotRef} style={{ display: "flex", alignItems: "stretch", marginTop: 2, ...(isDesktop ? { flex: 1 } : {}) }}>
      <PaymentShow {...showProps} />
     </div>
    ) : (() => { const sideBySide = isDesktop && (donutSlotW === 0 || donutSlotW >= 340); return (
    <div ref={donutSlotRef} style={sideBySide
     ? { display: "flex", alignItems: "stretch", gap: 8, marginTop: 4 }
     : { display: "flex", flexDirection: "column", alignItems: "center", gap: 10, marginTop: 4 }
    }>
     {/* Legend — vertical stack, bottom-aligned (side-by-side) / centered (stacked) */}
     <div style={sideBySide
      ? { flex: "0 0 auto", display: "flex", flexDirection: "column", justifyContent: "flex-end", gap: 6, paddingBottom: 8 }
      : { display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 10, order: 2 }
     }>
      {legendRows.map((row, i) => (
       <div key={i} title={row.separate ? "Paid yourself, not in the mortgage payment" : undefined} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 11, color: row.separate ? T.textTertiary : T.textSecondary, fontFamily: FONT }}>
        <span style={{ width: 8, height: 8, borderRadius: 4, background: row.color, flexShrink: 0 }} />
        <span>{row.label}{row.separate ? " (separate)" : ""}</span>
        <span style={{ fontFamily: FONT, fontWeight: 600, color: row.separate ? T.textTertiary : T.text }}>{noPrice ? "--" : fmt(row.value)}</span>
       </div>
      ))}
     </div>
     {/* Donut — centered, and SIZED to the room the card actually leaves it:
         with the live-preview panel squeezing the column, a fixed 280px ring
         overflowed the card (Christo 2026-08-04). The row is measured; when
         it's too narrow for legend + ring side by side, the layout stacks
         (mobile-style) and the ring scales to the row. */}
     <div style={sideBySide
      ? { flex: 1, minWidth: 0, display: "flex", justifyContent: "center", alignItems: "center" }
      : { display: "flex", justifyContent: "center", order: 1, alignSelf: "stretch", minWidth: 0 }
     }>
      <PayRing empty={!isRefi && !(salesPrice > 0)} {...ringProps}
       size={sideBySide
        ? Math.max(170, Math.min(280, (donutSlotW || 999) - 170))
        : Math.max(100, Math.min(isDesktop ? 280 : 200, (donutSlotW || 999) - 16))} hideLegend />
     </div>
    </div>
    ); })()}
   </div>


   </div>{/* end row 1 (left) */}

   {/* — row 2: Loan Amount / LTV / Cash to Close. Shares grid row 2 with the
       5-pillar row on the right, so the two line up top and bottom no matter
       what either column does above or below. */}
   {!stripHidden && <div style={isDesktop ? { gridColumn: 1, gridRow: 2, display: "flex", flexDirection: "column", justifyContent: "flex-end", minWidth: 0 } : { order: 2 }}>
   {/* Overline mirrors "Qualification · N Pillars" on the right so both row-2
       cells have identical structure (overline + tiles) and identical height. */}
   {isDesktop && <div style={{ fontSize: 11, fontWeight: 700, color: T.blue, letterSpacing: "0.12em", textTransform: "uppercase", fontFamily: FONT, marginBottom: 8, paddingLeft: 2 }}>
    {helocAlone ? "HELOC Summary" : isRefi ? "Refinance Summary" : "Loan Summary"}
   </div>}
   {/* One divided strip on desktop too (Christo 2026-10-01) — three tall
       cards were mostly white space. */}
   <div className={changedFields && changedFields.size > 0 ? "field-updated" : ""} style={isDesktop
    ? { display: "grid", gridTemplateColumns: "1fr 1fr 1fr", background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 18, boxShadow: T.cardShadow, marginBottom: 12, overflow: "hidden", flex: 1, alignItems: "center" }
    : { display: "grid", gridTemplateColumns: "1fr 1fr 1fr", background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 16, boxShadow: T.cardShadow, marginBottom: 8, overflow: "hidden" }}>
    {(helocAlone ? [
     { l: "HELOC Line", v: fmt(calc.heloc.line.line), c: T.blue, s: `max ${fmt(calc.heloc.line.maxLine)}`, tip: `Up to ${Math.round(HELOC_RULES.maxCltv * 100)}% of the home's value, less the first mortgage balance.` },
     { l: "CLTV", v: pct(calc.heloc.line.cltv, 0), c: T.orange, s: `first ${fmt(calc.heloc.firstBalance)}`, tip: "Combined loan-to-value: the first mortgage balance plus the full HELOC line, divided by the home's value." },
     { l: "Drawn at Close", v: fmt(calc.heloc.pmts ? calc.heloc.pmts.drawn : 0), c: T.green, s: `${fmt(calc.heloc.pmts ? calc.heloc.pmts.ioPayment : 0)}/mo interest`, tip: "Cash from the line on day one. Closing costs on a HELOC are usually small or lender-paid; confirm with the lender." },
    ] : isRefi ? [
     { l: "New Loan", v: fmt(calc.refiNewLoanAmt || calc.loan), c: T.blue, s: refiPurpose === "Cash-Out" ? `incl ${fmt(refiCashOut)} cash-out` : calc.loanCategory, tip: "Your new loan amount after refinancing. For rate/term refis, this is what pays off the current loan, plus any financed VA, FHA or USDA fee. For cash-out, it includes the additional amount." },
     { l: "New LTV", v: pct(calc.refiNewLTV || calc.ltv, 0), c: T.orange, s: `${calc.refiNewEquity < -0.5 ? "−" : ""}${fmt(Math.abs(calc.refiNewEquity || 0))} equity`, tip: "New Loan-to-Value ratio after refinancing. Based on your current home value and new loan amount. Below 80% = no PMI on conventional." },
     { l: "Refi Costs", v: fmt(calc.totalClosingCosts), c: T.green, tip: "Total closing costs for your refinance. Includes lender fees, title, appraisal, and government fees. No down payment or transfer tax on a refi." }
    ] : [
     // Subtitle keeps showing financed fees when there are any (that's the more
     // urgent fact), otherwise the loan category. The tip carries the actual
     // county thresholds — the two numbers that decide which rate sheet the
     // borrower prices off (Christo 2026-07-21).
     { l: "Loan Amount", v: fmt(calc.loan), c: T.blue,
       s: calc.fhaUp > 0 ? `incl ${fmt(calc.fhaUp)} UFMIP` : calc.vaFundingFee > 0 ? `incl ${fmt(calc.vaFundingFee)} VA FF` : calc.loanCategory,
       limits: true,
       tip: `Your total loan amount = purchase price minus down payment, plus any financed fees (like FHA UFMIP or VA Funding Fee).\n\n`
        + `${calc.limitYear} FHFA limits: ${calc.countyLimit?.assumedCeiling ? "county not set, showing the national maximum" : `${propertyCounty || calc.countyLimit?.county || "this county"}${calc.countyLimit?.state ? ", " + calc.countyLimit.state : ""}`} (${UNIT_COUNT[propType] || 1}-unit):\n`
        + `• Conforming up to ${fmt(calc.confLimit)}\n• High balance up to ${fmt(calc.highBalLimit)}\n• Above that = Jumbo\n`
        + (calc.countyLimit?.assumedCeiling
            ? `\nSet the county to get its real high-balance limit. Most counties are well below the national maximum (Sonoma CA is ${fmt(897000)}, King WA ${fmt(1063750)}).`
            : calc.highBalLimit === calc.confLimit
              ? `\nThis county has no high-balance tier. It goes straight from conforming to jumbo.`
              : ``) },
     { l: "LTV", v: pct(calc.ltv, 0), c: T.orange, s: `${pctText(downPct)}% down`, tip: "Loan-to-Value (LTV): how much of the home's price you're borrowing. 80% LTV means you put 20% down.\n\nAt 80% or less (20%+ down), a conventional loan has no PMI, the private mortgage insurance lenders charge on smaller down payments." },
     { l: "Cash to Close", v: !isRefi && !(salesPrice > 0) ? "--" : fmt(calc.cashToClose), c: T.green, tip: "Total cash you need at closing = down payment + closing costs + prepaids – any credits (seller, lender, realtor)." }
    // marginBottom:0 overrides Card's baked-in 12px. Inside a grid cell that
    // margin is phantom height — it kept these cards 12px short of their row
    // while the pillar tiles opposite filled theirs, so the two rows shared a
    // top edge but not a bottom one (Christo 2026-07-21).
    ]).map((m, i) => !isDesktop ? (
     // Phones: one divided strip instead of three tall cards (screenshot-
     // ready layout, Christo 2026-10-01).
     <div key={i} style={{ padding: "9px 10px", borderLeft: i ? `1px solid ${T.separator}` : "none", minWidth: 0 }}>
      <div style={{ fontSize: 10, fontWeight: 600, color: T.textTertiary, letterSpacing: "0.04em", textTransform: "uppercase", display: "flex", alignItems: "center", whiteSpace: "nowrap" }}>{m.l === "Loan Amount" ? "Loan" : m.l === "Cash to Close" ? "To close" : m.l}{m.tip && <InfoTip text={m.tip} />}</div>
      <div style={{ fontSize: 16, fontWeight: 700, color: m.c, fontFamily: FONT, letterSpacing: "-0.03em", marginTop: 1, whiteSpace: "nowrap" }}>{m.v}</div>
      {m.s && <div style={{ fontSize: 10, color: T.textTertiary, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{m.s}</div>}
     </div>
    ) : (
     <div key={i} style={{ padding: "14px 18px", borderLeft: i ? `1px solid ${T.separator}` : "none", minWidth: 0 }}>
      <div style={{ fontSize: 12, fontWeight: 500, color: T.textTertiary, marginBottom: 2, display: "flex", alignItems: "center", whiteSpace: "nowrap" }}>{m.l}{m.tip && <InfoTip text={m.tip} />}</div>
      <div style={{ fontSize: 21, fontWeight: 700, color: m.c, fontFamily: FONT, letterSpacing: "-0.03em", whiteSpace: "nowrap" }}>{m.v}</div>
      {/* County limits now live in the (i) tip; only the "county not set"
          warning stays on the card, since it changes the rate sheet. */}
      {(m.s || (m.limits && calc.countyLimit?.assumedCeiling)) && (
       <div style={{ fontSize: 11.5, color: T.textTertiary, marginTop: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {m.s}{m.limits && calc.countyLimit?.assumedCeiling && <span style={{ color: T.orange, fontWeight: 600 }}>{m.s ? " · " : ""}set county</span>}
       </div>
      )}
     </div>
    ))}
   </div>
   {!isDesktop && !hidePillarRow && renderPillars(true)}
   </div>}{/* end row 2 (left) */}

   {/* — row 3: Payment Breakdown. alignSelf:start so the Advanced ladder (and
       the Tax / PMI / P&I carets) can expand this card freely without shifting
       the aligned row above it. Banded header/footer matches
       CashToCloseSummary so the two read as a matched pair (per Christo).
       Wrapped in the payment-breakdown guided anchor: step 9 pulses this card
       and asks the user to expand the Tax/PMI carets before Continue. */}
   {/* Row-3 cells STRETCH so both cards share one height and their footer
       bands sit on the same line (Christo 2026-07-22) — the band is the LAST
       element in each card and the row body flex-grows. */}
   <div style={isDesktop ? { gridColumn: 1, gridRow: stripHidden ? 2 : 3, minWidth: 0, display: "flex", flexDirection: "column" } : { order: 4 }}>
   <div data-field="payment-breakdown" className={isPulse && isPulse("payment-breakdown")} style={{ borderRadius: 14, transition: "all 0.3s", marginBottom: 16, flex: 1, display: "flex", flexDirection: "column" }}>
   <TabCard T={T} title="Payment Breakdown" style={{
     background: T.card,
     border: `1px solid ${T.cardBorder}`,
     borderRadius: 14,
     overflow: "hidden",
     marginBottom: 0,
     boxShadow: `0 0 0 1px ${T.blue}10`,
     flex: 1,
     display: "flex",
     flexDirection: "column",
   }}>
    {/* Body — keeps existing row styling per Christo; flex-grows so the
        Total Payment band pins to the card's bottom edge. */}
    <div style={{ padding: "12px 18px 14px", display: "flex", flexDirection: "column", gap: 10, flex: 1 }}>
     {[
      // Principal & Interest merged into one PITI-style line; the volatile
      // month-1 P-vs-I split lives behind the "Split" chevron below. Donut
      // keeps its two separate segments (Christo, 2026-07-07).
      { label: isAio(loanType) ? "Interest" : "Principal & Interest", value: dispPI, color: T.blue, pi: !isAio(loanType) },
      // Escrow OFF still renders Tax + Insurance — dimmed and tagged "not
      // escrowed" — instead of deleting them. The borrower still owes them and
      // the underwriter still counts them in DTI, so hiding them was the wrong
      // answer (Christo, 2026-07-21). Keeping the rows also holds the card at
      // the same height as escrow-on, so the Total Payment band stays level
      // with Estimated Cash to Close.
      ...(helocEscrow > 0 ? [{ label: "Escrow (current loan)", value: helocEscrow, color: T.orange }] : [
      { label: "Tax",       value: dispTax, color: T.orange, jumpTo: "tax", excluded: !escTax },
      // Refi insurance comes from refiAnnualIns (the current policy carries
      // over), so the inline edit writes back to that field there.
      // The box is always the monthly figure. "Annual" opens a line under the
      // row for the yearly premium off the quote, which is divided by 12
      // into the box (Chris 2026-12-03).
      { label: "Insurance", value: dispIns, color: INS_COLOR, editable: !helocAlone, onChange: (v) => setInsYear(Math.max(0, v) * 12), excluded: !escIns, annual: !helocAlone }]),
      ...(dispMI > 0 ? [
       { label: loanType === "FHA" ? "MIP" : "PMI", value: dispMI, color: T.red, jumpTo: "pmi", miOff: dispMI > 0 && !!miOff },
      ] : []),
      ...(helocPmt > 0 ? [{ label: "HELOC (interest-only)", value: helocPmt, color: T.pink }] : []),
      // HOA: always render so it's discoverable as editable (was previously hidden when 0)
      // HOA is paid to the association, never in the mortgage payment
      // (Christo 2026-11-25): shown dimmed with its own tag, like unescrowed tax.
      { label: "HOA", value: hoa || 0, color: HOA_COLOR, editable: true, onChange: setHoa, excluded: hoa > 0, tag: "Paid to HOA", tagTip: "Paid to the homeowners association, not in the mortgage payment. Underwriting still counts it in your DTI." },
     ].map((row, i) => {
      const isExpanded = (row.jumpTo === "tax" && propTaxExpanded) || (row.jumpTo === "pmi" && pmiExpanded) || (row.pi && piExpanded);
      const onToggle = row.jumpTo === "tax" ? toggleTaxInline : row.jumpTo === "pmi" ? togglePmiInline : row.pi ? togglePiInline : null;
      return (
      <React.Fragment key={i}>
       <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, minHeight: 28 }}>
        {/* The tag and links go to a second line when the row is too narrow (a
            phone), never under the amount. */}
        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "2px 6px", minWidth: 0, ...(row.annual && !insAnnualOpen ? { flex: "1 1 0" } : {}) }}>
         <span style={{ width: 8, height: 8, borderRadius: 4, background: row.pi ? `linear-gradient(90deg, ${T.cyan || T.blue} 50%, ${T.blue} 50%)` : row.color, flexShrink: 0, opacity: row.excluded ? 0.4 : 1 }} />
         <span style={{ fontSize: 13, color: row.excluded ? T.textTertiary : T.textSecondary, fontFamily: FONT }}>{row.label}</span>
         {row.excluded && (
          <span title={row.tagTip || "Not escrowed. You pay this yourself. Underwriting still counts it in your DTI."} style={{ fontSize: 9, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: T.orange, background: `${T.orange}18`, border: `1px solid ${T.orange}38`, borderRadius: 99, padding: "1px 7px", fontFamily: FONT, whiteSpace: "nowrap" }}>{row.tag || "Not escrowed"}</span>
         )}
         {onToggle && (
          <span
           onClick={onToggle}
           title={isExpanded ? "Hide breakdown" : `Show ${row.label} breakdown`}
           style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 3,
            cursor: "pointer",
            userSelect: "none",
            marginLeft: 2,
           }}
          >
           <span style={{ fontSize: 11, fontWeight: 600, color: T.blue, fontFamily: FONT }}>{row.pi ? "Split" : "How it's calculated"}</span>
           <span style={{
            fontSize: 10,
            color: T.blue,
            lineHeight: 1,
            transform: `translateY(-1px) rotate(${isExpanded ? 180 : 0}deg)`,
            transition: "transform 0.2s",
           }}>▾</span>
          </span>
         )}
         {/* Pull the tax bill (Chris 2026-12-04): one lookup, on request.
             It pulses when the home just came over from PricePoint. */}
         {row.jumpTo === "tax" && !isRefi && taxBill?.canPull && (taxBill.status === "idle" || taxBill.status === "loading") && (
          <button type="button" disabled={taxBill.status === "loading"} onClick={(e) => { e.stopPropagation(); taxBill.pull(); if (onToggle && !isExpanded) onToggle(); }}
           className={taxBillNudge && taxBill.status === "idle" ? "bp-pillar-pulse" : undefined}
           style={{ "--pp": T.blue, marginLeft: 6, display: "inline-flex", alignItems: "center", gap: 4, background: `${T.blue}12`, border: `1px solid ${T.blue}40`, borderRadius: 9999, padding: "2px 9px", fontSize: 11, fontWeight: 700, fontFamily: FONT, color: T.blue, cursor: taxBill.status === "loading" ? "default" : "pointer", whiteSpace: "nowrap" }}>
           {taxBill.status === "loading" ? "Looking up…" : "Pull tax bill"}
          </button>
         )}
         {row.miOff && (
          <span onClick={() => setMiOffOpen((o) => !o)} role="button" tabIndex={0}
           onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setMiOffOpen((o) => !o); } }}
           title={miOff.summary}
           style={{ display: "inline-flex", alignItems: "center", gap: 3, cursor: "pointer", userSelect: "none", marginLeft: 2 }}>
           <span style={{ fontSize: 11, fontWeight: 600, color: T.textTertiary, fontFamily: FONT, whiteSpace: "nowrap" }}>When it comes off</span>
           <span style={{ fontSize: 10, color: T.textTertiary, lineHeight: 1, transform: `translateY(-1px) rotate(${miOffOpen ? 180 : 0}deg)`, transition: "transform 0.2s" }}>▾</span>
          </span>
         )}
         {/* "Annual" turns into a small box for the yearly premium, right
             where the link was, so the monthly column never moves; the
             premium is divided by 12 into the monthly box (Chris 2026-12-03,
             option C of .claude/mockups/insurance-annual-inline.html). */}
         {row.annual && !insAnnualOpen && (
          <span onClick={() => { insOpenedHere.current = true; setInsAnnualOpen(true); }} role="button" tabIndex={0}
           onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); insOpenedHere.current = true; setInsAnnualOpen(true); } }}
           title={props.insArea?.ins ? "The annual premium, and what homes in this ZIP pay" : "Have the annual premium? Type it here and it is divided by 12."}
           style={{ display: "inline-flex", alignItems: "center", gap: 3, cursor: "pointer", userSelect: "none", marginLeft: 2 }}>
           <span style={{ fontSize: 11, fontWeight: 600, color: T.blue, fontFamily: FONT }}>Annual</span>
           <span style={{ fontSize: 10, color: T.blue, lineHeight: 1, transform: "translateY(-1px)" }}>▾</span>
          </span>
         )}
         {/* Closed, a flood zone or a hard-to-insure area still says so, as a
             chip on the row (never a line of its own); it opens the chevron. */}
         {row.annual && !insAnnualOpen && !isRefi && !helocAlone && props.insArea?.ins && (
          <InsuranceRowChips T={T} area={props.insArea} phone={!isDesktop} onOpen={() => setInsAnnualOpen(true)} />
         )}
         {row.annual && insAnnualOpen && (
          <span style={{ display: "inline-flex", alignItems: "center", gap: 4, marginLeft: 2 }}
           onKeyDown={(e) => { if (e.key === "Escape") setInsAnnualOpen(false); }}>
           <MiniEdit value={Math.round(dispIns * 12 * 100) / 100} onChange={(v) => setInsYear(Math.max(0, v))} prefix="$" T={T} width={isDesktop ? 74 : 60} autoFocus={insOpenedHere.current} ariaLabel="Annual insurance premium" />
           <span style={{ fontSize: 11, color: T.textTertiary, fontFamily: FONT }}>/yr</span>
           <button type="button" aria-label="Close annual premium" title="Close" onClick={() => { insOpenedHere.current = false; setInsAnnualOpen(false); }}
            style={{ background: "none", border: "none", padding: "0 3px", cursor: "pointer", color: T.textTertiary, fontSize: 14, lineHeight: 1, fontFamily: FONT }}>×</button>
          </span>
         )}
         {/* Assessed-estimate mode must be visible OUTSIDE the collapsed
             popover — a stuck mode silently swapped the tax number
             (Christo 2026-08-04). */}
         {row.jumpTo === "tax" && isRefi && refiTaxAssessedMode && (
          <span title="Estimated purchase-style ('bought in the last year' mode). Open 'How it's calculated' to switch back to the actual bill." style={{ fontSize: 9, fontWeight: 700, letterSpacing: "0.06em", textTransform: "uppercase", color: T.orange, background: `${T.orange}18`, border: `1px solid ${T.orange}38`, borderRadius: 99, padding: "1px 7px", fontFamily: FONT, whiteSpace: "nowrap" }}>Est · recent purchase</span>
         )}
        </div>
        {row.editable && !(noPrice && row.label === "Insurance")
         ? <InlineEditValue value={row.value} onChange={row.onChange} T={T} cents={showCents()} />
         : (
          <div style={{ display: "inline-flex", alignItems: "baseline", gap: 3, flexShrink: 0 }}>
           <span style={{ fontSize: 14, fontWeight: 600, color: row.excluded ? T.textTertiary : T.text, fontFamily: FONT }}>{noPrice ? "--" : <Pennies fmt={fmt2} n={row.value} />}</span>
           <span style={{ fontSize: 11, color: T.textTertiary, fontFamily: FONT }}>/mo</span>
          </div>
         )
        }
       </div>

       {/* What homes in the ZIP paid (California purchases), with Use and
           the fire and flood zones (components/InsuranceAreaLine.jsx). */}
       {row.annual && insAnnualOpen && !isRefi && !helocAlone && props.insArea?.ins && (
        <InsuranceAreaLine T={T} fmt={fmt} area={props.insArea} monthly={dispIns}
         onUse={(yr) => setInsYear(yr)} onMore={props.onInsuranceNotes || null} />
       )}
       {row.miOff && miOffOpen && (
        <div style={{ marginLeft: 14, padding: "2px 0 6px" }}>
         <div style={{ background: T.bg, borderRadius: 12, padding: "10px 12px", fontFamily: FONT }}>
          {miOffDates && (
           <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 16px", fontSize: 12, color: T.text, fontWeight: 600, paddingBottom: 8, marginBottom: 6, borderBottom: `1px solid ${T.separator}` }}>
            {miOffDates.map(([k, v]) => <span key={k}>{k}: <span style={{ color: T.blue }}>{v}</span></span>)}
           </div>
          )}
          {miOff.rules.map((r, k) => (
           <div key={k} style={{ padding: "5px 0", borderTop: k ? `1px solid ${T.separator}` : "none" }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: T.text }}>{r.head}{r.common && <span style={{ marginLeft: 6, fontFamily: MONO, fontSize: 9, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: T.green, border: `1px solid ${T.green}66`, borderRadius: 9999, padding: "1px 6px", verticalAlign: "1px" }}>Most common</span>}</div>
            <div style={{ fontSize: 11.5, color: T.textSecondary, lineHeight: 1.45, marginTop: 1 }}>{r.body}</div>
           </div>
          ))}
         </div>
        </div>
       )}

       {/* Inline Principal & Interest split — month-1 snapshot. The split
           shifts toward principal every payment, so it's labeled as the
           first payment and points at the full amortization schedule. */}
       {row.pi && piExpanded && (() => {
        const prin = dispPrin;
        const intr = dispPI - prin;
        const subRow = (dot, label, val) => (
         <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "5px 0", minHeight: 22 }}>
          <span style={{ fontSize: 12, color: T.textSecondary, display: "inline-flex", alignItems: "center", gap: 6 }}>
           <span style={{ width: 8, height: 8, borderRadius: 4, background: dot, flexShrink: 0 }} />{label}
          </span>
          <div style={{ display: "inline-flex", alignItems: "baseline", gap: 3 }}>
           <span style={{ fontSize: 12, fontWeight: 600, fontFamily: FONT, color: T.text }}>{<Pennies fmt={fmt2} n={val} />}</span>
           <span style={{ fontSize: 10, color: T.textTertiary, fontFamily: FONT }}>/mo</span>
          </div>
         </div>
        );
        return (
         <div style={{ marginLeft: 14, marginRight: 0, padding: "4px 0 8px" }}>
          <div style={{ background: T.bg, borderRadius: 12, padding: "8px 12px 10px" }}>
           {subRow(T.cyan || T.blue, "Principal", prin)}
           {subRow(T.blue, "Interest", intr)}
           <div style={{ fontSize: 10, color: T.textTertiary, marginTop: 6, lineHeight: 1.4 }}>First payment. Each month a little more goes to principal and less to interest. See the full amortization schedule for the trend.</div>
          </div>
         </div>
        );
       })()}

       {/* Inline Tax breakdown — numbers edit right in the table behind mini
           locks (customize pills removed 2026-07-05, Christo). Base Rate and
           Exemption default LOCKED (auto-synced); Fixed Assessments is always
           editable. Click a lock to unlock and edit; click again to re-lock
           and snap back to the auto value. */}
       {row.jumpTo === "tax" && propTaxExpanded && (() => {
        const trStyle = { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "5px 0", borderBottom: `1px solid ${T.separator}`, minHeight: 22 };
        const labStyle = { fontSize: 12, color: T.textSecondary, display: "inline-flex", alignItems: "center", gap: 5 };
        const valStyle = { fontSize: 12, fontWeight: 500, fontFamily: FONT, color: T.text };
        const LockBtn = ({ locked, onClick }) => (
         <button aria-label={locked ? "Unlock and edit" : "Lock value"} onClick={onClick} title={locked ? "Unlock to edit" : "Lock to auto-sync"}
          style={{ background: "none", border: "none", cursor: "pointer", padding: 0, display: "inline-flex", alignItems: "center" }}>
          <Icon name={locked ? "lock" : "unlock"} size={12} style={{ color: locked ? T.textTertiary : T.blue }} />
         </button>
        );
        const toggleRateLock = () => {
         if (taxRateLocked) {
          setTaxRateLocked(false);
          if (taxBaseRateOverride === 0) setTaxBaseRateOverride(parseFloat((taxAutoRate * 100).toFixed(4)));
         } else {
          setTaxRateLocked(true);
          const ar = propertyState === "California" ? (CITY_TAX_RATES[city] || 0.012) : propertyState === "Nevada" ? (NV_CITY_TAX_RATES[city] || STATE_PROPERTY_TAX_RATES["Nevada"] || 0.0102) : (STATE_PROPERTY_TAX_RATES[propertyState] || 0.0102);
          setTaxBaseRateOverride(parseFloat((ar * 100).toFixed(4)));
         }
        };
        const toggleExemptionLock = () => {
         if (taxExemptionLocked) {
          setTaxExemptionLocked(false);
          setTaxExemptionOverride(calc.exemption);
         } else {
          setTaxExemptionLocked(true);
          const ip = loanPurpose === "Purchase Primary" || loanPurpose === "Refi Rate/Term" || loanPurpose === "Refi Cash-Out";
          setTaxExemptionOverride(ip ? 7000 : 0);
         }
        };
        // ── Refi tax basis (Christo 2026-08-04) ── the county already
        // reassessed at their purchase, so for a refi the ACTUAL annual bill
        // ÷ 12 is the number — the assessed-value walk below only applies
        // when they bought within the last year and the reassessment hasn't
        // landed yet (then it's estimated purchase-style off today's value).
        const refiBillMode = isRefi && !refiTaxAssessedMode;
        const modePills = isRefi && (
         <div style={{ display: "flex", gap: 5, marginBottom: 6, flexWrap: "wrap" }}>
          {[[false, "Already reassessed: use the bill"], [true, "Bought in the last year"]].map(([v, label]) => (
           <button key={String(v)} type="button" onClick={() => setRefiTaxAssessedMode(v)}
            style={{ padding: "4px 12px", borderRadius: 9999, fontSize: 10, fontWeight: 600, fontFamily: FONT, cursor: "pointer",
             background: refiTaxAssessedMode === v ? `${T.blue}22` : T.inputBg,
             border: refiTaxAssessedMode === v ? `2px solid ${T.blue}` : `1px solid ${T.separator}`,
             color: refiTaxAssessedMode === v ? T.blue : T.textSecondary }}>
            {label}
           </button>
          ))}
         </div>
        );
        if (refiBillMode) {
         return (
          <div style={{ marginLeft: 14, marginRight: 0, padding: "4px 0 8px" }}>
           {modePills}
           <div style={{ background: T.bg, borderRadius: 12, padding: "10px 12px" }}>
            <div style={trStyle}>
             <span style={labStyle}>Annual tax bill <InfoTip text="From the county bill or the Setup tab's taxes amount. The county already reassessed at their purchase, so this is the real number, no estimating." /></span>
             <MiniEdit value={refiAnnualTax || 0} onChange={setRefiAnnualTax} prefix="$" suffix="/yr" T={T} />
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0 2px", borderTop: `2px solid ${T.separator}`, marginTop: 2 }}>
             <span style={{ fontSize: 13, fontWeight: 700, color: T.text }}>Monthly (÷ 12)</span>
             <span style={{ fontSize: 13, fontWeight: 700, fontFamily: FONT, color: T.text }}>{fmt2((refiAnnualTax || 0) / 12)}</span>
            </div>
            {!(refiAnnualTax > 0) && (
             <div style={{ fontSize: 10, color: T.orange, marginTop: 6, lineHeight: 1.4 }}>
              No bill entered yet. Using the assessed-value estimate until one lands here or on the Setup tab.
             </div>
            )}
            <TaxBillPull T={T} taxBill={taxBill} isRefi={isRefi} />
           </div>
          </div>
         );
        }
        return (
        <div style={{ marginLeft: 14, marginRight: 0, padding: "4px 0 8px" }}>
         {modePills}
         {isRefi && (
          <div style={{ fontSize: 10, color: T.textTertiary, margin: "0 0 6px", lineHeight: 1.4 }}>
           Bought within the last year. The reassessment hasn't landed, so the new bill is estimated
           purchase-style from today's value.
          </div>
         )}
         <div style={{ background: T.bg, borderRadius: 12, padding: "10px 12px" }}>
          <div style={trStyle}>
           <span style={labStyle}>Home Value</span>
           <span style={valStyle}>{fmt(salesPrice)}</span>
          </div>
          <div style={trStyle}>
           <span style={labStyle}>Exemption <LockBtn locked={taxExemptionLocked} onClick={toggleExemptionLock} /></span>
           {taxExemptionLocked
            ? <span style={valStyle}>{calc.exemption > 0 ? `-${fmt(calc.exemption)}` : "$0"}</span>
            : <MiniEdit value={taxExemptionOverride} onChange={setTaxExemptionOverride} prefix="$" T={T} />}
          </div>
          <div style={trStyle}>
           <span style={labStyle}>Taxable Value</span>
           <span style={valStyle}>{fmt(calc.taxableValue)}</span>
          </div>
          <div style={trStyle}>
           <span style={{ ...labStyle, flexWrap: "wrap", rowGap: 2, minWidth: 0 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>Base Rate ({taxCityLabel}) <LockBtn locked={taxRateLocked} onClick={toggleRateLock} /></span>
            {/* Compare against every sourced CA city (Christo 2026-10-22). On
                blueprint.realstack.app it opens the tax site docked on the
                right (Christo 2026-11-29); the native app keeps the sheet. */}
            {propertyState === "California" && (
             <button type="button" onClick={() => (canFrameTaxSite() ? openTaxSitePanel() : setCityRatesOpen(true))}
              style={{ background: "none", border: "none", padding: 0, marginLeft: 3, cursor: "pointer", fontSize: 11, fontWeight: 600, fontFamily: FONT, color: T.blue, whiteSpace: "nowrap" }}>
              All cities' rates
             </button>
            )}
           </span>
           {taxRateLocked
            ? <span style={valStyle}>{taxDisplayRate.toFixed(4)}%</span>
            : <MiniEdit value={taxBaseRateOverride} onChange={setTaxBaseRateOverride} suffix="%" T={T} />}
          </div>
          <div style={trStyle}>
           <span style={labStyle}>Base Tax</span>
           <span style={valStyle}>{fmt2(calc.baseTax)}</span>
          </div>
          <div style={trStyle}>
           <span style={{ ...labStyle, flexWrap: "wrap", rowGap: 2, minWidth: 0 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>Fixed Assessments <InfoTip text={fixedTip} /></span>
            {/* The county's own bill lookup, where those charges are listed (Christo 2026-10-22). */}
            {(() => {
             // propertyCounty first ("Alameda"), else the sourced city's county.
             const county = String(propertyCounty || CA_CITY_TAX_INFO[city]?.county || "").replace(/\s+County$/i, "").trim();
             const bill = propertyState === "California" && Object.prototype.hasOwnProperty.call(CA_TAX_BILL_LOOKUP, county) ? CA_TAX_BILL_LOOKUP[county] : null;
             return bill?.url && (
              <a href={bill.url} target="_blank" rel="noopener noreferrer" title={bill.office || `${county} County property tax bill lookup`}
               style={{ marginLeft: 3, display: "inline-flex", alignItems: "center", gap: 3, fontSize: 11, fontWeight: 600, fontFamily: FONT, color: T.blue, textDecoration: "none", whiteSpace: "nowrap" }}>
               {county} County tax bills <Icon name="external-link" size={11} />
              </a>
             );
            })()}
           </span>
           <MiniEdit value={fixedAssessments} onChange={setFixedAssessments} prefix="$" suffix="/yr" T={T} />
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0 2px", borderTop: `2px solid ${T.separator}`, marginTop: 2 }}>
           <span style={{ fontSize: 13, fontWeight: 700, color: T.text }}>Annual Total</span>
           <span style={{ fontSize: 13, fontWeight: 700, fontFamily: FONT, color: T.text }}>{fmt2(calc.yearlyTax)}</span>
          </div>
          {calc.effectiveTaxRate > 0 && (
           <div style={{ fontSize: 10, color: T.textTertiary, marginTop: 4 }}>Effective rate: {(calc.effectiveTaxRate * 100).toFixed(3)}%</div>
          )}
          {/* The current owner's bill, pulled by address (Chris 2026-12-04). */}
          <TaxBillPull T={T} taxBill={taxBill} isRefi={isRefi} />
         </div>
         {taxAnyUnlocked && (
          <div style={{ textAlign: "center", marginTop: 6 }}>
           <span onClick={() => { setTaxRateLocked(true); setTaxExemptionLocked(true); resetFixedAssessments?.(); const ar = propertyState === "California" ? (CITY_TAX_RATES[city] || 0.012) : propertyState === "Nevada" ? (NV_CITY_TAX_RATES[city] || STATE_PROPERTY_TAX_RATES["Nevada"] || 0.0102) : (STATE_PROPERTY_TAX_RATES[propertyState] || 0.0102); setTaxBaseRateOverride(parseFloat((ar * 100).toFixed(4))); const ip = loanPurpose === "Purchase Primary" || loanPurpose === "Refi Rate/Term" || loanPurpose === "Refi Cash-Out"; setTaxExemptionOverride(ip ? 7000 : 0); setPropTaxCustomize(false); }}
            style={{ fontSize: 11, color: T.textTertiary, cursor: "pointer", textDecoration: "underline" }}>Reset to auto</span>
          </div>
         )}
        </div>
        );
       })()}

       {/* Inline PMI breakdown */}
       {row.jumpTo === "pmi" && pmiExpanded && (
        <div style={{ marginLeft: 14, marginRight: 0, padding: "4px 0 8px" }}>
         {/* Inner duplicate "How this is calculated" toggle removed 2026-07-05 */}
         <div style={{ background: T.bg, borderRadius: 12, padding: "10px 12px" }}>
          {miZeroReason && (
           <div style={{ fontSize: 11, color: T.green, background: `${T.green}10`, borderRadius: 8, padding: "8px 10px", marginBottom: 10, lineHeight: 1.4 }}>
            {miZeroReason}
           </div>
          )}
          {loanType === "FHA" ? [
           ["Home Value",       fmt(salesPrice)],
           ["Base Loan Amount", fmt(miLoan)],
           ["LTV",              pct(miLtv, 1)],
           ["FHA MIP Rate",     `${(((isRefi ? miRate : calc.fhaMipRate) || 0) * 100).toFixed(3)}%`],
           ["Annual MIP",       fmt(monthlyMI * 12)],
          ].map(([label, value], k) => (
           <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "5px 0", borderBottom: `1px solid ${T.separator}` }}>
            <span style={{ fontSize: 12, color: T.textSecondary }}>{label}</span>
            <span style={{ fontSize: 12, fontWeight: 500, fontFamily: FONT, color: T.text }}>{value}</span>
           </div>
          )) : (() => {
           // ── Conventional PMI: rate row edits inline behind a mini lock (same
           //    pattern as the tax breakdown), plus an LO-editable rate chart. ──
           const trStyle = { display: "flex", justifyContent: "space-between", alignItems: "center", padding: "5px 0", borderBottom: `1px solid ${T.separator}`, minHeight: 22 };
           const labStyle = { fontSize: 12, color: T.textSecondary, display: "inline-flex", alignItems: "center", gap: 5 };
           const valStyle = { fontSize: 12, fontWeight: 500, fontFamily: FONT, color: T.text };
           const togglePmiLock = () => {
            if (pmiRateLocked) {
             setPmiRateLocked(false);
             if (pmiRateOverride === 0) setPmiRateOverride(parseFloat(((miRate || calc.autoPmiRate || 0) * 100).toFixed(3)));
            } else {
             setPmiRateLocked(true);
             setPmiRateOverride(0); // snap back to the matrix/chart rate
            }
           };
           return (
            <>
             {[["Home Value", fmt(salesPrice)],
               ["Loan Amount", fmt(miLoan)],
               ["LTV", pct(miLtv, 1)],
               ["Credit Score", creditScore > 0 ? String(creditScore) : "—"],
             ].map(([label, value], k) => (
              <div key={k} style={trStyle}>
               <span style={labStyle}>{label}</span>
               <span style={valStyle}>{value}</span>
              </div>
             ))}
             <div style={trStyle}>
              <span style={labStyle}>
               PMI Rate ({pmiRateLocked ? (pmiSource === "uwm" ? "UWM" : "Radian matrix") : "custom"})
               <button aria-label={pmiRateLocked ? "Unlock and edit" : "Lock value"} onClick={togglePmiLock} title={pmiRateLocked ? "Unlock to edit" : "Lock to auto-sync"}
                style={{ background: "none", border: "none", cursor: "pointer", padding: 0, display: "inline-flex", alignItems: "center" }}>
                <Icon name={pmiRateLocked ? "lock" : "unlock"} size={12} style={{ color: pmiRateLocked ? T.textTertiary : T.blue }} />
               </button>
              </span>
              {pmiRateLocked
               ? <span style={valStyle}>{(miRate * 100).toFixed(3)}%</span>
               : <MiniEdit value={pmiRateOverride} onChange={setPmiRateOverride} suffix="%" T={T} />}
             </div>
             <div style={trStyle}>
              <span style={labStyle}>Annual Premium</span>
              <span style={valStyle}>{fmt(monthlyMI * 12)}</span>
             </div>
             {/* Which card the rate comes from: Radian's (default) or UWM's own
                 pricing (lib/uwmPmi.js, Chris 2026-12-04). Choosing one drops a
                 custom rate so the card's figure shows. */}
             {setPmiSource && (() => {
              const pick = (src) => { setPmiSource(src); if (!pmiRateLocked) { setPmiRateLocked(true); setPmiRateOverride(0); } };
              return pmiSource === "uwm" ? (
               <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, padding: "8px 0 4px" }}>
                <span style={{ fontSize: 12, color: T.textSecondary, display: "inline-flex", alignItems: "center", gap: 5 }}>
                 <Icon name="check" size={12} style={{ color: T.blue }} />Using UWM's PMI
                </span>
                <button type="button" onClick={() => pick("radian")}
                 style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontSize: 12, fontWeight: 600, color: T.blue, fontFamily: FONT }}>Use Radian's card</button>
               </div>
              ) : (
               <div style={{ padding: "10px 0 4px" }}>
                <button type="button" onClick={() => pick("uwm")}
                 style={{ padding: "7px 16px", borderRadius: 9999, border: "none", background: T.cta || T.blue, color: "#fff", fontSize: 12.5, fontWeight: 700, cursor: "pointer", fontFamily: FONT }}>Use UWM's PMI</button>
               </div>
              );
             })()}
            </>
           );
          })()}
          <div style={{ display: "flex", justifyContent: "space-between", padding: "8px 0 2px", borderTop: `2px solid ${T.separator}`, marginTop: 2 }}>
           <span style={{ fontSize: 13, fontWeight: 700, color: T.text }}>Monthly Premium</span>
           <span style={{ fontSize: 13, fontWeight: 700, fontFamily: FONT, color: T.text }}>{fmt(monthlyMI)}</span>
          </div>
          {/* ── Advanced: PMI rate chart for the current FICO band. Rows mirror
              Christo's client spreadsheet (down-payment scenarios at this price).
              Rates are LO-editable inline; an edited rate overrides the Radian
              matrix for that LTV bucket scenario-wide. ── */}
          {loanType !== "FHA" && (() => {
           const score = creditScore || 700;
           const ficoBand = score >= 760 ? "760+" : score >= 740 ? "740–759" : score >= 720 ? "720–739" : score >= 700 ? "700–719" : score >= 680 ? "680–699" : score >= 660 ? "660–679" : score >= 640 ? "640–659" : "620–639";
           const buckets = [
            { down: 3,  ltv: 0.97, key: 97 },
            { down: 5,  ltv: 0.95, key: 95 },
            { down: 10, ltv: 0.90, key: 90 },
            { down: 15, ltv: 0.85, key: 85 },
           ];
           const curLtvPct = (calc.ltv || 0) * 100;
           const curKey = curLtvPct > 95 ? 97 : curLtvPct > 90 ? 95 : curLtvPct > 85 ? 90 : 85;
           const anyOverride = buckets.some(b => (pmiChartOverrides || {})[b.key] > 0);
           const cellL = { fontSize: 11, color: T.textSecondary, fontFamily: FONT };
           const cellV = { fontSize: 11, fontWeight: 600, fontFamily: FONT, color: T.text, textAlign: "right" };
           return (
            <div style={{ marginTop: 8 }}>
             <div onClick={() => setPmiChartOpen(!pmiChartOpen)} style={{ display: "flex", alignItems: "center", gap: 4, cursor: "pointer", userSelect: "none" }}>
              <span style={{ fontSize: 11, fontWeight: 600, color: T.blue, fontFamily: FONT }}>Advanced: PMI rate chart (FICO {ficoBand})</span>
              <span style={{ fontSize: 10, color: T.blue, transition: "transform 0.2s", transform: `rotate(${pmiChartOpen ? 180 : 0}deg)` }}>▾</span>
             </div>
             {pmiChartOpen && (
              <div style={{ marginTop: 6, border: `1px solid ${T.separator}`, borderRadius: 10, padding: "6px 10px" }}>
               <div style={{ display: "grid", gridTemplateColumns: "1fr 1.2fr 1.4fr 1.2fr", gap: 6, padding: "3px 0", borderBottom: `1px solid ${T.separator}` }}>
                {["Down", "PMI (%)", "Loan Amt", "PMI ($/mo)"].map((h, i) => (
                 <span key={h} style={{ fontSize: 9.5, fontWeight: 700, color: T.textTertiary, textTransform: "uppercase", letterSpacing: 0.5, fontFamily: FONT, textAlign: i === 0 ? "left" : "right" }}>{h}</span>
                ))}
               </div>
               {buckets.map((b) => {
                const override = (pmiChartOverrides || {})[b.key] || 0;
                const basePct = parseFloat(((calc.pmiCardRate ? calc.pmiCardRate(b.ltv) : getPMIRate(b.ltv, score)) * 100).toFixed(3));
                const pctVal = override > 0 ? override : basePct;
                const loanAmt = salesPrice * (1 - b.down / 100);
                const monthly = (loanAmt * (pctVal / 100)) / 12;
                const isCur = b.key === curKey;
                return (
                 <div key={b.key} style={{ display: "grid", gridTemplateColumns: "1fr 1.2fr 1.4fr 1.2fr", gap: 6, alignItems: "center", padding: "4px 0", borderBottom: `1px solid ${T.separator}`, background: isCur ? `${T.blue}0A` : "transparent", borderRadius: 6 }}>
                  <span style={{ ...cellL, fontWeight: isCur ? 700 : 500, color: isCur ? T.blue : T.textSecondary }}>{b.down}%{isCur ? " ◂" : ""}</span>
                  <span style={{ display: "inline-flex", justifyContent: "flex-end" }}>
                   <MiniEdit value={pctVal} onChange={(v) => setPmiChartOverrides({ ...(pmiChartOverrides || {}), [b.key]: v })} suffix="%" T={T} width={56} />
                  </span>
                  <span style={cellV}>{fmt(loanAmt)}</span>
                  <span style={cellV}>{fmt(monthly)}</span>
                 </div>
                );
               })}
               <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", paddingTop: 5 }}>
                <span style={{ fontSize: 9.5, color: T.textTertiary, fontFamily: FONT }}>Edited rates override {pmiSource === "uwm" ? "UWM's card" : "the Radian matrix"} for that LTV bucket.</span>
                {anyOverride && (
                 <span onClick={() => setPmiChartOverrides({})} style={{ fontSize: 10, color: T.textTertiary, cursor: "pointer", textDecoration: "underline", fontFamily: FONT }}>Reset chart</span>
                )}
               </div>
              </div>
             )}
            </div>
           );
          })()}
          <div style={{ fontSize: 10, color: T.textTertiary, marginTop: 8, lineHeight: 1.5 }}>
           {loanType === "FHA"
            ? "FHA charges MIP on every loan regardless of down payment. The annual rate is set by base loan amount and LTV (HUD schedule, eff. 3/1/2023): base loan over $726,200 → 0.70–0.75%, at or below → 0.50–0.55%. MIP runs the life of the loan unless LTV is 90% or below at origination (then 11 years). A 1.75% upfront MIP also applies, financed into the loan."
            : "PMI required when LTV > 80%. Auto-cancels at 78% LTV (lender-initiated) or request removal at 80%. Rate from " + (pmiSource === "uwm" ? "UWM's pricing by LTV, FICO, term (20 years or less is cheaper), number of borrowers and occupancy." : "Radian matrix by LTV bucket and FICO score.")}
          </div>
         </div>
        </div>
       )}
      </React.Fragment>
      );
     })}
     {/* ── Temporary buydown (B2) — expandable row, same chevron pattern as
         the P&I/Tax/PMI rows above. Cash-flow subsidy only: qualification
         (DTI) stays at the NOTE rate, and the cost is a seller/lender-credit
         data point — NOT deducted from cash-to-close here (noted in the
         caption below so nothing moves silently). Hidden when loan/term are
         empty, matching the sibling-row guards. */}
     {showBuydownRow && (() => {
      const bd = calc.buydown;
      const noteYear = bd ? bd.years.length + 1 : 0;
      const clamped = bd && bd.years.some(y => y.rate === 0);
      const cellHead = { fontSize: 9.5, fontWeight: 700, color: T.textTertiary, textTransform: "uppercase", letterSpacing: 0.5, fontFamily: FONT, textAlign: "right" };
      const cellVal = { fontSize: 12, fontWeight: 600, fontFamily: FONT, color: T.text, textAlign: "right" };
      return (
      <React.Fragment>
       <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", minHeight: 28 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
         <span style={{ width: 8, height: 8, borderRadius: 4, background: buydownType !== "none" ? T.accent : T.textTertiary, flexShrink: 0 }} />
         <span style={{ fontSize: 13, color: T.textSecondary, fontFamily: FONT }}>Temporary buydown</span>
         <span
          onClick={() => setBuydownExpanded(!buydownExpanded)}
          title={buydownExpanded ? "Hide buydown" : "Set up a temporary buydown"}
          style={{ display: "inline-flex", alignItems: "center", gap: 3, cursor: "pointer", userSelect: "none", marginLeft: 2 }}
         >
          <span style={{ fontSize: 11, fontWeight: 600, color: T.blue, fontFamily: FONT }}>{buydownType === "none" ? "Set up" : "Details"}</span>
          <span style={{
           fontSize: 10,
           color: T.blue,
           lineHeight: 1,
           transform: `translateY(-1px) rotate(${buydownExpanded ? 180 : 0}deg)`,
           transition: "transform 0.2s",
          }}>▾</span>
         </span>
        </div>
        <span style={{ fontSize: 14, fontWeight: 600, color: buydownType === "none" ? T.textTertiary : T.text, fontFamily: FONT }}>
         {buydownType === "none" ? "None" : buydownType}
        </span>
       </div>
       {buydownExpanded && (
        <div style={{ marginLeft: 14, marginRight: 0, padding: "4px 0 8px" }}>
         <div style={{ background: T.bg, borderRadius: 12, padding: "10px 12px" }}>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
           <Sel sm label="Buydown" value={buydownType} onChange={setBuydownType}
            options={[{ value: "none", label: "None" }, { value: "1-0", label: "1-0" }, { value: "1-1", label: "1-1" }, { value: "2-1", label: "2-1" }, { value: "3-2-1", label: "3-2-1" }]} />
           <Sel sm label="Paid By" value={buydownPaidBy} onChange={setBuydownPaidBy}
            options={[{ value: "seller", label: "Seller" }, { value: "lender", label: "Lender" }, { value: "borrower", label: "Borrower" }]} />
          </div>
          {bd && (
           <>
            {clamped && (
             <Note label="Buydown · check" color={T.orange} style={{ marginTop: 0, marginBottom: 8, boxShadow: "none" }}>The note rate is lower than the buydown reduction. Early-year rates are clamped at 0%. Double-check this structure with the lender.</Note>
            )}
            {/* Year table — dense data, solid card (not glass) */}
            <div style={{ background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 10, padding: "8px 12px" }}>
             <div style={{ display: "grid", gridTemplateColumns: "56px 1fr 1fr 1.2fr", gap: 6, padding: "3px 0", borderBottom: `1px solid ${T.separator}` }}>
              <span style={{ ...cellHead, textAlign: "left" }}>Year</span>
              <span style={cellHead}>Rate</span>
              <span style={cellHead}>P&amp;I</span>
              <span style={cellHead}>Savings/mo</span>
             </div>
             {bd.years.map((y) => (
              <div key={y.year} style={{ display: "grid", gridTemplateColumns: "56px 1fr 1fr 1.2fr", gap: 6, alignItems: "center", padding: "5px 0", borderBottom: `1px solid ${T.separator}` }}>
               <span style={{ fontSize: 12, fontWeight: 600, color: T.textSecondary, fontFamily: FONT }}>{y.year}</span>
               <span style={cellVal}>{y.rate.toFixed(3)}%</span>
               <span style={cellVal}>{fmt(y.pi)}</span>
               <span style={{ ...cellVal, color: T.green }}>{fmt(y.monthlySavings)}</span>
              </div>
             ))}
             {/* Note-rate row — the payment for the rest of the term */}
             <div style={{ display: "grid", gridTemplateColumns: "56px 1fr 1fr 1.2fr", gap: 6, alignItems: "center", padding: "5px 0" }}>
              <span style={{ fontSize: 12, fontWeight: 600, color: T.textSecondary, fontFamily: FONT }}>{noteYear}+</span>
              <span style={cellVal}>{Number(rate).toFixed(3)}%</span>
              <span style={cellVal}>{fmt(bd.notePI)}</span>
              <span style={{ ...cellVal, color: T.textTertiary, fontWeight: 500 }}>—</span>
             </div>
            </div>
            {/* Total cost callout */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 2px 2px" }}>
             <span style={{ fontSize: 13, fontWeight: 700, color: T.text, fontFamily: FONT }}>Total buydown cost</span>
             <span style={{ fontSize: 16, fontWeight: 800, color: T.accent, fontFamily: FONT, letterSpacing: "-0.01em" }}>{fmt2(bd.totalCost)}</span>
            </div>
            <div style={{ fontSize: 12, color: T.textSecondary, marginTop: 4, lineHeight: 1.5, fontFamily: FONT }}>
             {buydownPaidBy === "borrower"
              ? "Paid by the borrower at closing. Qualification uses the note rate."
              : `Typically funded by a ${buydownPaidBy} credit at closing. Qualification uses the note rate.`}
             {" "}Shown for planning, not deducted from cash to close here.
            </div>
           </>
          )}
         </div>
        </div>
       )}
      </React.Fragment>
      );
     })()}
    </div>
    {/* Escrow-OFF true-cost strip — above the Total band, which is pinned to
        the card's bottom to stay level with Estimated Refi Cost / Cash to
        Close. Shows the escrow the borrower now pays on their own plus the
        full PITI the underwriter actually qualifies them on. */}
    {/* Folded into the Total band's subline (Christo 2026-11-29) except in
        net-of-rent mode, where the band shows the payment minus rent. */}
    {netMode && (!escTax || !escIns || hoa > 0) && (
     <div style={{
       borderTop: `1px solid ${T.orange}38`,
       background: `${T.orange}12`,
       padding: "10px 18px",
       display: "flex",
       justifyContent: "space-between",
       alignItems: "center",
       gap: 12,
     }}>
      <div style={{ minWidth: 0 }}>
       <div style={{ fontSize: 12, fontWeight: 700, color: T.orange, fontFamily: FONT }}>
        + {[!escTax && !escIns ? "Tax & Insurance" : !escTax ? "Tax" : !escIns ? "Insurance" : null, hoa > 0 ? "HOA" : null].filter(Boolean).join(" & ")} you pay yourself
       </div>
       <div style={{ fontSize: 11, color: T.textSecondary, fontFamily: FONT, marginTop: 2, lineHeight: 1.4 }}>
        {[!escTax ? `${fmt(dispTax)} tax` : null, !escIns ? `${fmt(dispIns)} ins` : null, hoa > 0 ? `${fmt(hoa)} HOA` : null].filter(Boolean).join(" + ")} = {fmt(excludedEscrowAmt + (hoa || 0))}/mo{isFlip(loanType) ? " · paid separately" : " · still counted in DTI"}
       </div>
      </div>
      <div style={{ textAlign: "right", flexShrink: 0 }}>
       <div style={{ fontSize: 18, fontWeight: 800, color: T.orange, fontFamily: FONT, letterSpacing: "-0.02em" }}>{fmt((calc.displayPayment || 0) + excludedEscrowAmt + (hoa || 0))}/mo</div>
       <div style={{ fontSize: 9, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", color: T.textTertiary, fontFamily: FONT }}>True cost · {hoa > 0 ? "PITIA" : "PITI"}</div>
      </div>
     </div>
    )}
    {/* Rent — folded into the card (Christo 2026-10-27; replaced the big
        full-width input under the cards). Total payment drops to a subtotal,
        the rent subtracts, and NET PAYMENT takes the bottom band, which stays
        level with Estimated Cash to Close. The card subtracts rent from the
        payment it shows; the Advanced ladder keeps its full-PITIA basis and
        says so when escrow is off. */}
    {occupiesAll && (
     <div style={{ borderTop: `1px solid ${T.separator}`, padding: "9px 18px" }}>{occupyPicker}</div>
    )}
    {rentEligible && !showRentRows && (
     <div style={{ borderTop: `1px solid ${T.separator}`, padding: "9px 18px", display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
      <button type="button" onClick={() => setRentOpen(true)}
       style={{ border: "none", cursor: "pointer", fontSize: 11, fontWeight: 600, fontFamily: FONT, color: T.blue, background: `${T.blue}16`, borderRadius: 9999, padding: "5px 12px", whiteSpace: "nowrap" }}>
       + Add {rentNoun}
      </button>
      <span style={{ fontSize: 11, color: T.textTertiary, fontFamily: FONT }}>See your payment net of rent</span>
     </div>
    )}
    {rentEligible && showRentRows && (
     <div style={{ borderTop: `1px solid ${T.separator}`, padding: "10px 18px 8px", display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", minHeight: 28 }}>
       <span style={{ fontSize: 13, fontWeight: 600, color: T.text, fontFamily: FONT }}>Total payment</span>
       <div style={{ display: "inline-flex", alignItems: "baseline", gap: 3 }}>
        <span style={{ fontSize: 14, fontWeight: 700, color: T.text, fontFamily: FONT }}>{fmt(calc.displayPayment)}</span>
        <span style={{ fontSize: 11, color: T.textTertiary, fontFamily: FONT }}>/mo</span>
       </div>
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", minHeight: 28, gap: 8, flexWrap: "wrap" }}>
       <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", minWidth: 0 }}>
        <span style={{ width: 8, height: 8, borderRadius: 4, background: T.green, flexShrink: 0 }} />
        <span style={{ fontSize: 13, color: T.textSecondary, fontFamily: FONT }}>{rentLabel}</span>
        {rentUnitCount > 1 && (
         <div role="group" aria-label="Enter rent as a total or per unit" style={{ display: "inline-flex", background: T.pillBg, borderRadius: 9999, padding: 2 }}>
          {[["total", "Total"], ["perUnit", "Per unit"]].map(([m, label]) => (
           <button key={m} type="button" aria-pressed={perUnit === (m === "perUnit")} onClick={() => pickRentMode(m)}
            style={{ border: "none", cursor: "pointer", fontSize: 11, fontWeight: 600, fontFamily: FONT, borderRadius: 9999, padding: "3px 10px", lineHeight: 1.3,
             background: perUnit === (m === "perUnit") ? T.blue : "transparent", color: perUnit === (m === "perUnit") ? "#fff" : T.textSecondary }}>
            {label}
           </button>
          ))}
         </div>
        )}
       </div>
       {perUnit ? (
        <div style={{ display: "inline-flex", alignItems: "baseline", gap: 3 }}>
         <span style={{ fontSize: 14, fontWeight: 700, color: (subjectRentalIncome || 0) > 0 ? T.green : T.textTertiary, fontFamily: FONT }}>{(subjectRentalIncome || 0) > 0 ? "−" : ""}{fmt(subjectRentalIncome || 0)}</span>
         <span style={{ fontSize: 11, color: T.textTertiary, fontFamily: FONT }}>/mo</span>
        </div>
       ) : (
        <div style={{ display: "inline-flex", alignItems: "center", gap: 2 }}>
         <span style={{ color: T.green, fontWeight: 700, fontSize: 14, fontFamily: FONT }}>−</span>
         <InlineEditValue value={subjectRentalIncome || 0} onChange={(v) => setSubjectRentalIncome(Math.max(0, Math.min(50000, v)))} T={T} />
        </div>
       )}
      </div>
      {perUnit && unitLabels.map((label, i) => (
       <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", minHeight: 26, paddingLeft: 14 }}>
        <span style={{ fontSize: 12, color: T.textSecondary, fontFamily: FONT }}>{label}</span>
        <InlineEditValue value={unitRentVals[i]} onChange={(v) => setUnitRent(i, v)} T={T} />
       </div>
      ))}
      {/* A 2–4 unit owner picks how many units they live in: it sets the
          rented-unit count, the 75% qualifying rent and the Schedule A/E split. */}
      {occupyPicker}
      {(subjectRentalIncome || 0) > 0 && (
       <div style={{ fontSize: 11, color: T.textTertiary, lineHeight: 1.45, fontFamily: FONT, paddingLeft: 14 }}>
        {loanType === "DSCR"
         ? <>DSCR qualifies on the full rent. The ratio is below the cards.</>
         : isInvestPurchase
         ? <>Lenders count 75% (<strong style={{ color: T.textSecondary }}>{fmt(subjectRentalIncome * 0.75)}</strong>) against the payment when qualifying. You collect the full rent.</>
         : <>Lenders count 75% (<strong style={{ color: T.textSecondary }}>{fmt(subjectRentalIncome * 0.75)}</strong>) toward qualifying income. You collect the full rent.</>}
       </div>
      )}
     </div>
    )}
    {/* Total Payment band — mirrors CashToCloseSummary's bottom band. The
        band is the aligned element; the Advanced expander is tucked BELOW it
        (Christo 2026-07-22, matching purchase). CashToCloseSummary reserves a
        matching strip below its band (footerReserve) so the two bands stay on
        the same line at rest. With rent in play it carries NET payment. */}
    <div style={{
      ...(T.plaid ? { ...T.band, boxShadow: "none" } : { background: T.subFoot, borderTop: `1.5px solid ${T.subHeadBorder}` }),
      padding: "16px 18px",
      display: "flex",
      justifyContent: "space-between",
      alignItems: "center",
    }}>
     <div style={{
       fontSize: 12,
       fontWeight: 700,
       color: T.plaid ? "rgba(255,255,255,0.85)" : T.blue,
       letterSpacing: "0.08em",
       textTransform: "uppercase",
       fontFamily: FONT,
     }}>
      {netMode ? "Net Payment" : "Total Payment"}
      {/* What sits outside the mortgage payment, in one quiet line instead of
          the orange strip (Christo 2026-11-29). Matches the ring: with HOA in
          the ring the total includes it; tax/ins paid yourself are listed. */}
      {!netMode && bandNote && (
       <div style={{ fontSize: 11, fontWeight: 500, letterSpacing: 0, textTransform: "none", marginTop: 3, color: T.plaid ? "rgba(255,255,255,0.75)" : T.textSecondary }}>{bandNote}</div>
      )}
     </div>
     <div style={{
       fontFamily: FONT,
       fontSize: 22,
       fontWeight: 800,
       color: T.plaid ? "#fff" : T.blue,
       letterSpacing: "-0.02em",
     }}>{!isRefi && !(salesPrice > 0) ? "--" : <><Pennies fmt={fmt2} n={netMode ? (calc.displayPayment || 0) - (subjectRentalIncome || 0) : bandTotal} />/mo</>}</div>
    </div>
    {/* Advanced — the net-payment ladder, tucked UNDER the Total band. */}
    <div
     onClick={() => setAdvancedOpen(!advancedOpen)}
     title={advancedOpen ? "Hide the net-cost breakdown" : "Show what you actually pay after rent, tax savings and equity"}
     style={{
      borderTop: `1px solid ${T.separator}`,
      padding: "11px 18px",
      display: "flex",
      alignItems: "center",
      justifyContent: "space-between",
      gap: 8,
      cursor: "pointer",
      userSelect: "none",
     }}
    >
     <span style={{ fontSize: 12, fontWeight: 700, color: T.blue, fontFamily: FONT }}>
      Advanced
      <span style={{ fontWeight: 500, color: T.textTertiary, marginLeft: 6 }}>
       net cost after tax savings &amp; equity
      </span>
     </span>
     <span style={{
      fontSize: 10, color: T.blue, lineHeight: 1,
      transform: `rotate(${advancedOpen ? 180 : 0}deg)`,
      transition: "transform 0.2s",
     }}>▾</span>
    </div>
    {advancedOpen && (
     <div ref={ladderRef} style={{ padding: "4px 18px 16px" }}>
      <NetPaymentLadder
       T={T}
       fmt={fmt}
       calc={calc}
       appreciationRate={appreciationRate}
       setAppreciationRate={setAppreciationRate}
       subjectRentalIncome={subjectRentalIncome}
       includeEscrow={includeEscrow}
       variant="compact"
      />
     </div>
    )}
   </TabCard>
   {(() => {
     // Guided step 9 gate: Tax caret must be expanded (when escrow shown) and
     // the PMI caret too when PMI applies. Carets share toggles above.
     const breakdownExplored = (!includeEscrow || propTaxExpanded) && ((calc.monthlyMI || 0) === 0 || pmiExpanded);
     return (<>
       {isPulse && isPulse("payment-breakdown") && !breakdownExplored && (
         <div style={{ marginTop: 10, fontSize: 12, color: T.textSecondary, fontFamily: FONT, textAlign: "center" }}>
           {isDesktop ? "Click" : "Tap"} the ▾ next to Tax{(calc.monthlyMI || 0) > 0 ? " and PMI" : ""} above to see how they're calculated
         </div>
       )}
     </>);
   })()}
   </div>
   </div>
  </div>
  {/* ========== END LEFT COLUMN ========== */}

  {/* ========== RIGHT COLUMN ========== */}
  <div style={{ display: "contents" }}>
  {/* — row 1: rate + live rates + the 4 loan-structure pills — */}
  <div ref={rightColRef} style={isDesktop ? { gridColumn: 2, gridRow: 1, display: "flex", flexDirection: "column", minWidth: 0 } : { order: 3 }}>
   {/* Refi: CURRENT → NEW leads the right column, above New Rate (Christo
       2026-07-22 — swapped with the price card, now on the left). */}
   {isRefi && !helocAlone && currentToNewCard}
   {/* The 3-stat row (Loan Amount / LTV / Cash to Close) was moved to the
       LEFT column under the donut legend per the 2026-05-02 final layout.
       The right column now leads with Rate / Live Rates → 4 loan-structure
       pills (2x2) → 5-pillar qualification → CashToCloseSummary. */}

   {/* Rate / APR + always-visible Live Rates grid — TOP of the right column
       per the 2026-05-02 final layout. Brokers tune the rate first; the 4
       loan-structure pills (occupancy/property type/loan type/term) sit
       directly below so changes flow naturally into the rate context. */}
   {isDesktop && priceCard}
   {isDesktop && renderAlerts(["down-min", "three-pct", "jumbo", "conv-over-limit", "escrow-off", "escrow-required"], { marginBottom: 12 })}
   {renderAlerts(["dscr-occupancy", "dscr-refi", "investment", "aio-rate", "nonqm-spread", "nonqm-rate", "heloc-rate"], { marginBottom: isDesktop ? 12 : 8 })}
   {/* With loan structure in Quick Start, Rate is the right column's last
       card, so it flexes to meet the payment card's bottom edge (Christo
       2026-10-12) and centers its row in the extra height. */}
   <Card style={isDesktop ? (loanStructureInQuickStart ? { marginBottom: 0, flex: 1, ...(rateRow && !isAio(loanType) ? { display: "flex", flexDirection: "column" } : {}) } : { marginBottom: 12 }) : { marginBottom: 8, padding: "10px 14px" }}>
    {lockOn && !lockedCard && <LockElsewhere T={T} api={rateLockApi} Note={Note} />}
    {!lockedCard && escrowHit && escrowHit({ marginBottom: 10 })}
    {lockedCard ? <LockedRateCard T={T} api={rateLockApi} fmt={fmt} Note={Note} extra={escrowHit ? escrowHit({ marginTop: 10 }) : null} /> : isAio(loanType) ? aioRatePanel() : rateRow ? rateTwoPanel() : (<>
    <div style={{ display: "flex", gap: 12, alignItems: isDesktop ? "flex-start" : "flex-end", marginBottom: isDesktop ? 0 : 6 }}>
     <div style={{ flex: 1 }}>
      <div style={{ display: "flex", alignItems: "center", marginBottom: 6 }}>
       <div style={{ display: "flex", alignItems: "center", fontSize: 13, fontWeight: 500, color: T.textSecondary, fontFamily: FONT }}>
        {isRefi ? "New Rate" : "Rate"}<span style={{ color: T.red, marginLeft: 3, fontSize: 13, fontWeight: 700, lineHeight: 1 }}>*</span>
        <InfoTip text="Your annual interest rate. Depends on loan type, FICO, down payment %, loan amount, property type, and market conditions." />
       </div>
       {isRefi && refiCurrentRate > 0 && <span style={{ marginLeft: "auto", fontSize: 11, color: T.textTertiary }}>Current: {refiCurrentRate}%</span>}
      </div>
      <Inp value={rate} onChange={v => { if (v > 0) setRate(v); }} prefix="" suffix="%" step={0.001} max={30} sm req ariaLabel="Interest rate" />
     </div>
     {!isRefi && calc.apr > 0 && calc.apr !== rate && (
      <div style={{ flex: 1 }}>
       <div style={{ display: "flex", alignItems: "center", marginBottom: 6 }}>
        <span style={{ fontSize: 13, fontWeight: 500, color: T.textSecondary, fontFamily: FONT }}>APR</span>
        <InfoTip text={`APR (${calc.apr.toFixed(3)}%) reflects the true cost of borrowing including fees. Finance charges: ${fmt(calc.aprFinanceCharges)} (origination ${fmt(underwritingFee + processingFee)}, points ${fmt(calc.pointsCost)}${calc.fhaUp > 0 ? ", UFMIP " + fmt(calc.fhaUp) : ""}${calc.vaFundingFee > 0 ? ", VA FF " + fmt(calc.vaFundingFee) : ""}).`} />
       </div>
       {/* A calculated figure, not a field (Chris 2026-12-02): no input box,
           same height as the Rate box so the two sit level. */}
       <div aria-label="APR, calculated" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, minHeight: 40, padding: "0 2px", fontFamily: FONT }}>
        <span style={{ fontSize: 17, fontWeight: 600, color: T.text }}>{calc.apr.toFixed(3)}%</span>
        <span style={{ fontSize: 11, color: T.textTertiary }}>with fees</span>
       </div>
       {/* The "30-yr · Conventional" line that sat here is gone (Christo
           2026-10-13): the highlighted rate chip and the payment card's rate
           row already say it. */}
      </div>
     )}
    </div>
    {isRefi && refiCurrentRate > 0 && rate > 0 && rate < refiCurrentRate && (
     <div style={{ fontSize: 11, color: T.green, fontWeight: 600, marginTop: -6, marginBottom: 8 }}>↓ {(refiCurrentRate - rate).toFixed(3)}% rate drop</div>
    )}
    {isRefi && refiCurrentRate > 0 && rate > 0 && rate >= refiCurrentRate && (
     <div style={{ fontSize: 11, color: T.orange, fontWeight: 600, marginTop: -6, marginBottom: 8 }}>New rate is {rate > refiCurrentRate ? "higher than" : "same as"} current ({refiCurrentRate}%)</div>
    )}

    {adjBreakdown()}
    {isDesktop && desktopRates}

    {/* Live Rates fetch button — full-width pill */}
    {!isDesktop && calhfaOn && (
     <div data-field="get-rates" className={isPulse && isPulse("get-rates")} style={{ borderRadius: 12 }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: "2px 10px", fontSize: 12, color: T.textTertiary, fontFamily: FONT, marginBottom: 10 }}>{calhfaStatus(linkBtn)}</div>
      {calhfaList()}
     </div>
    )}
    {!isDesktop && !calhfaOn && (<>
    <div data-field="get-rates" className={isPulse && isPulse("get-rates")} style={{ borderRadius: 12, transition: "all 0.3s" }}>
    <button onClick={() => { markTouched && markTouched("get-rates"); setRatePick({ label: "__get", from: rate, n: Date.now(), wait: 0 }); fetchRates(); }} disabled={ratesLoading} className={sweepOf("__get").trim() || undefined} style={{ width: "100%", background: `${T.blue}${liveRates ? '18' : '10'}`, border: `1px solid ${T.blue}33`, borderRadius: 12, padding: isDesktop ? "10px 14px" : "7px 12px", cursor: ratesLoading ? "wait" : "pointer", display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: isDesktop ? 10 : 6 }}>
     <span style={{ fontSize: 13, fontWeight: 600, color: T.blue, fontFamily: FONT }}>
      {ratesLoading ? "Fetching rates..." : liveRates ? (liveRateFor(liveRates, loanType, term) ? "✓ Live Rates Applied" : `Live Rates Loaded · no published ${loanType} rate`) : "Get Today's Rates"}
     </span>
     {liveRates && <span style={{ fontSize: 11, color: T.textTertiary, fontFamily: FONT }}>{liveRates.date || "Today"}</span>}
     {!liveRates && !ratesLoading && fredApiKey && <span style={{ fontSize: 11, color: T.textTertiary, fontFamily: FONT }}>FRED</span>}
    </button>
    </div>{/* end get-rates anchor */}
    {ratesError && <div style={{ fontSize: 11, color: T.red, marginBottom: 10, wordBreak: "break-all", lineHeight: 1.4, padding: 10, background: T.errorBg, borderRadius: 8 }}>{ratesError}</div>}

    {/* Phones get the status line only when there is something to do with
        it: the loan officer's Adjust, or the way back from a custom rate. */}
    {liveRates && (canAdjustRate || rateCustom) && ratesHeader(6)}
    {adjPanel()}
    {liveRates && rateTiles()}
    </>)}
    {lockLink && <div style={{ marginTop: 10, minHeight: 30, display: "flex", alignItems: "center" }}>{lockLink}</div>}
    </>)}
    {!lockedCard && lockForm}
   </Card>

   {/* Loan structure moved into Quick Start on the Overview (Christo
       2026-10-01) — rendered there via loanStructureOnly. */}
   {!loanStructureInQuickStart && loanStructureBlock}
   </div>{/* end row 1 (right) */}

   {/* — row 2: the compact 5-pillar row. Shares grid row 2 with the 3-stat
       row on the left. 28px circles, click to jump to the matching Qualify
       section. */}
   {!hidePillarRow && <div style={isDesktop ? { gridColumn: 2, gridRow: 2, display: "flex", flexDirection: "column", justifyContent: "flex-end", minWidth: 0 } : { order: 5 }}>
   {isDesktop && renderPillars(false)}

   </div>}{/* end row 2 (right) */}

   {/* — row 3: Cash To Close Summary, opposite Payment Breakdown. Also
       alignSelf:start, so the two summary cards top-align and neither one
       expanding drags the aligned pillar row with it. */}
   <div style={isDesktop ? { gridColumn: 2, gridRow: stripHidden ? 2 : 3, minWidth: 0, display: "flex", flexDirection: "column" } : { order: 6 }}>
   <CashToCloseSummary empty={!isRefi && !(salesPrice > 0)}
    stretch
    /* Matches the Advanced expander bar tucked under Payment Breakdown's
       Total band so the two bands align at rest (Christo 2026-07-22). */
    footerReserve={39}
    outsideReserve={isDesktop ? ladderH : 0}
    T={T}
    ACCENT={T.blue}
    fmt={fmt}
    downPayment={calc.dp || 0}
    closingCosts={calc.totalClosingCosts || 0}
    prepaids={calc.totalPrepaidExp || 0}
    payoffs={calc.payoffAtClosing || 0}
    credits={calc.totalCredits || 0}
    received={calc.settledOn ? calc.fundsIn : null}
    refi={isRefi ? refiCashTable(calc) : null}
   />
   </div>
   {/* ========== END right-column bottom block (4-pill + 5-pillar + CTC) ========== */}
  </div>
  {/* ========== END RIGHT COLUMN ========== */}

 </div>
 {/* End Row 3 */}

 {/* DSCR ratio. The rent itself is entered on the rent line inside
     Payment Breakdown (moved there 2026-10-27). */}
 {loanType === "DSCR" && !isRefi && <div style={{ marginBottom: 16 }}><DscrPanel T={T} calc={calc} fmt={fmt} /></div>}

 {/* State / City for property tax are set on the Setup tab — removed from Monthly Payment (redundant). */}

 {/* Row 4 (Tax + PMI standalone pill cards) deleted — content renders inline in Payment Breakdown above. */}

 {/* Row 5 (Insurance + HOA pills) removed — now inline-editable in the Payment Breakdown card above. */}

 <GuidedNextButton />
 <CityTaxRatesSheet T={T} isOpen={cityRatesOpen} onClose={() => setCityRatesOpen(false)} city={city} county={propertyCounty} />
</>);
}
