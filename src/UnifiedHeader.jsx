import { FONT, MONO } from "./lib/fonts.js";
import React, { useState, useRef, useLayoutEffect, useEffect, useMemo } from "react";
import { Roll, useDelta } from "./components/Motion.jsx";
import { createPortal } from "react-dom";
import Icon from "./Icon";
import { repayPillar } from "./lib/nonQm.js";
import { refiGapNote } from "./lib/refiGap.js";
import { refiShiftRow } from "./lib/refiEscrow.js";
import { refiFeeRows, refiHeld } from "./lib/refiUpfront.js";
import useEscape from "./hooks/useEscape.js";
import SharedBlueprints from "./components/SharedBlueprints";
import useDeployVersion from "./hooks/useDeployVersion.js";
import UpdatePill from "./components/UpdatePill.jsx";
import LiveModePill from "./components/LiveModePill.jsx";
import { PresenceStack } from "./components/PresenceAvatar";
import { SIDEBAR_W } from "./lib/layout.js";
import { HEADER_Z } from "./lib/layers.js";
import { newlyCleared, visibleShare, pulseLabel, HOUSE_SEEN, PULSE_MS, SETTLE_MS } from "./lib/pillarPulse.js";


/**
 * UnifiedHeader
 *
 * Persistent top bar for ALL Blueprint tabs.
 *
 * Desktop: 2-row layout
 *   Row 1 — Brand + qualification badge + pillar dots + controls
 *   Row 2 — Stats dashboard (Price, Down, Cash Close, Payment, DTI, Qual badge)
 *
 * Mobile: unchanged (compact single row + stats strip below)
 */
const HEADER_NAVY = "#0B2545";
// One bar palette per page theme object (those are constants, lib/theme.js).
const NAVY_THEMES = new WeakMap();
function navyTheme(P) {
  if (!NAVY_THEMES.has(P)) NAVY_THEMES.set(P, { ...P,
    text: "#FFFFFF", textSecondary: "rgba(255,255,255,0.8)", textTertiary: "rgba(255,255,255,0.68)",
    blue: "#9DBBFF", accent: "#9DBBFF", green: "#7CF0B4", red: "#FF9DA1", orange: "#FFC978",
    separator: "rgba(255,255,255,0.14)", ringTrack: "rgba(255,255,255,0.22)",
    pillBg: "rgba(255,255,255,0.12)", glass: "rgba(255,255,255,0.12)", glassBorder: "rgba(255,255,255,0.22)",
    tabActiveBg: "rgba(255,255,255,0.14)", tabActiveText: "#FFFFFF" });
  return NAVY_THEMES.get(P);
}

export default function UnifiedHeader({
  /* Presence: the "who's here" list, shown as a dropdown off "N online"
     (desktop). Was an in-flow row that pushed the page down ~90px. */
  presencePanel = null,
  /* Live session mode pill ("Presenting", "Following Chris", "Exploring",
     "Side by side"), left of the avatars. See LiveModePill. */
  liveMode = null,
  /* Who's here as this viewer may see them (a borrower doesn't see where a
     non-presenting LO is). Falls back to sync.onlineUsers. */
  presenceUsers = null,
  /* PricePoint discovery (2026-10-01): the phone wordmark opens an app picker. */
  onOpenApp = null, ppSeen = true,
  /* Financials */
  salesPrice, calc, creditScore, downPct, hoa, includeEscrow,
  /* A realtor on the guest list: the page holds no income, assets, debts or
     credit (Ops never sends them), so the pillars would all read "missing".
     The badge and the pillar row are left off. */
  hideQual = false,
  subjectRentalIncome, otherIncome, otherIncome2,
  loanType, isRefi, refiPurpose, firstTimeBuyer,
  /* Qualification */
  allGood, someGood,
  purchPillarCount, refiPillarCount,
  dpOk, refiLtvCheck,
  /* Scenarios */
  scenarioName, scenarioList, switchScenario,
  saving, loaded, cloudSyncStatus, sync,
  /* Whose blueprint this is */
  borrowerName, loanNumber,
  /* Controls */
  darkMode, themeMode, cycleTheme,
  privacyMode, setPrivacyMode,
  /* Layout */
  isDesktop, sidebarCollapsed, sidebarWidth = SIDEBAR_W, T,
  /* Navigation */
  setTab, onCompare, onJumpToSection,
  /* Auth */
  isCloud, isBorrower, auth,
  /* LO quick action — Arive-style blue "+" next to the account pill */
  onCreateNewBlueprint,
  /* Borrower account (self-serve sign-in on the public calculator) */
  showAccountButton, selfAccount, onOpenAccountSheet, selfSyncStatus,
  sharedBlueprints, // { items, currentToken }: Blueprints shared with this person, or null
  borrowerList, activeBorrower, borrowerLoading,
  clientAriveUrl = '', /* the client's file in Arive: the name links to it */
  borrowerScenarios, borrowerScenariosLoading,
  BorrowerPicker, borrowerPickerCallbacks,
  /* Skill level */
  skillLevel, onToggleSkillLevel,
  /* App mode — shown as pill toggle on mobile (desktop uses sidebar) */
  appMode, setAppMode,
  /* Mobile drawer — opens the RealStack shell sidebar on mobile */
  onOpenMobileMenu,
  mobileMenuOpen = false,
  /* Active tab — used for breadcrumb after the wordmark */
  tab, tabLabel,
  /* Mobile tab bar */
  mobileTabBar,
  /* Mobile scenario dropdown (2026-09-06) — rename/duplicate/remove/create */
  scenarioActions = null,
  canEditScenarios = false,
  /* Inside another page (lib/embed.js, 2026-10-31): "ops" = the Ops side
     panel, "pane" = the second Blueprint in split view. Compact chrome, no
     account pill (Ops / the left side already show who's signed in). */
  embed = null,
  /* Header buttons: the refi Live PDF toggle (left of the controls divider)
     and, inside Ops, the panel's width / pin / pop-out / close controls. */
  headerActions = null,
  // Someone who works in two loan officers' books (lib/book.js): whose is open,
  // said under the wordmark on a phone, and the rows that switch it.
  bookLabel = "", bookRows = null,
  panelControls = null,
  /* Split view: keep the header off the right-hand pane (CSS length). */
  rightInset = 0,
}) {
  // Deep navy top bar in light mode (Chris 2026-11-29, picked from a side-by-side
  // mock over white, a blue rule, Grange blue and a pale tint). `P` is the page
  // theme, for the dropdowns and popovers that hang off the bar; `T` from here
  // down is the bar's own palette: white type, with mint / sky / coral standing
  // in for green / blue / red so the stats keep their meaning on navy. Dark
  // mode and the Ops side panel (which has to match Ops' chrome) are unchanged.
  const P = T;
  const navyBar = !darkMode && embed !== "ops";
  if (navyBar) T = navyTheme(P);
  // The client's name in bright RealStack blue (Chris 2026-11-29): #6E90FF, the
  // brand's lighter blue, 5.2:1 on the navy bar. Plain Grange blue is only 3.4:1
  // there. The sidebar's "Stack" wordmark uses the same color.
  const nameBlue = navyBar ? "#6E90FF" : T.blue;
  // A newer deploy than this tab is running → blue Update pill (as in Ops).
  const updateReady = useDeployVersion();
  // ── Format helpers ──
  const fmt = (v) => {
    if (v == null || !isFinite(v) || isNaN(v)) return "$0";
    const neg = Math.round(v) < 0 ? "−" : "", av = Math.abs(v); // the minus goes before the dollar sign
    if (av >= 999500) return neg + "$" + (av / 1e6).toFixed(1) + "M";
    if (av >= 1e4) return neg + "$" + (av / 1e3).toFixed(0) + "K";
    return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(av).replace(/^/, neg);
  };
  const pct = (v, d = 1) => ((v || 0) * 100).toFixed(d) + "%";
  // Bar width, for the numbers row's three desktop sizes (see `roomy`).
  const [barW, setBarW] = useState(() => (typeof window !== "undefined" ? window.innerWidth : 1200));
  // Numbers row on desktop (Chris 2026-11-29, picked from a mock): full dollar
  // figures, all white, and the five pillars in place of the status pill.
  //   roomy — full window: long labels ("Purchase Price"), the down payment in
  //           dollars beside the percent, pillars as named checks.
  //   (mid) — split view and narrower windows: short labels, pillars as dots
  //           with a count.
  //   tight — very narrow bar: today's rounded figures and status pill.
  // Phones keep the compact strip.
  const roomy = isDesktop && barW >= 1080;
  const tight = isDesktop && barW < 640;
  const fmtFull = (v) => (v == null || !isFinite(v) || isNaN(v)) ? "$0"
    : (Math.round(v) < 0 ? "−" : "") + new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(Math.abs(v));
  const fmtBar = (v) => (isDesktop && !tight ? fmtFull(v) : fmt(v));

  // "Whose file am I in?" — for a signed-in LO with a client open, the active
  // client RECORD is the source of truth. The per-scenario free-text
  // borrowerName can drift between scenarios (e.g. one scenario still holds an
  // old client's name), which made the breadcrumb show the wrong person until a
  // scenario switch reloaded it. Trust activeBorrower whenever it's present so
  // the breadcrumb always matches the sidebar client picker. (2026-07-08)
  const clientLabel = (!isBorrower && activeBorrower && (activeBorrower.name || "").trim())
    ? activeBorrower.name.trim()
    : borrowerName;

  // ── Clickable stat dropdowns (Arive-style summary popovers) ──
  const [statPop, setStatPop] = useState(null); // { key, x, y }
  const [presenceOpen, setPresenceOpen] = useState(false);
  const [appPickerOpen, setAppPickerOpen] = useState(false);
  useEscape(!!statPop || presenceOpen || appPickerOpen, () => { setStatPop(null); setPresenceOpen(false); setAppPickerOpen(false); });
  // Outside press closes the stat popover AND still reaches what was pressed
  // (QA 2026-10-27: a full-screen click-catcher ate the next click, e.g. Get
  // Pre-Approved). The stat triggers toggle it themselves.
  const statPopRef = useRef(null);
  useEffect(() => {
    if (!statPop) return;
    const onDown = (e) => {
      if (statPopRef.current && statPopRef.current.contains(e.target)) return;
      if (e.target.closest && e.target.closest("[data-stat-trigger]")) return;
      setStatPop(null);
    };
    const onWheel = () => setStatPop(null);
    document.addEventListener("pointerdown", onDown, true);
    window.addEventListener("wheel", onWheel, { passive: true });
    return () => { document.removeEventListener("pointerdown", onDown, true); window.removeEventListener("wheel", onWheel); };
  }, [statPop]);
  // Top-bar payment = full PITI + MI + HOA (Christo 2026-11-30), not the
  // escrow-dependent servicer payment. Standalone HELOC keeps its own payment.
  const allInPayment = calc.housingPayment || calc.displayPayment || 0;
  // A refinance's cash at the closing table: minus = the client brings it.
  const refiDue = Math.round(Number(calc.refiEstCashOut ?? calc.refiNetCashInHand) || 0);
  const statContent = (key) => {
    if (key === "price") {
      const dp = Math.max(0, salesPrice - (calc.baseLoan || 0));
      return { title: "Loan Info", section: "overview-payment", rows: [
        [isRefi ? "Home Value" : "Purchase Price", fmt(salesPrice)],
        [isRefi ? "New Loan" : "Loan Amount", fmt(isRefi ? calc.refiNewLoanAmt : calc.loan)],
        ...(!isRefi ? [["Down Payment", `${fmt(dp)} (${(downPct || 0).toFixed(0)}%)`]] : []),
        ...(calc.fhaUp > 0 ? [["Financed UFMIP", fmt(calc.fhaUp)]] : []),
        ...(calc.vaFundingFee > 0 ? [["Financed VA Fee", fmt(calc.vaFundingFee)]] : []),
        ["__t", "LTV", pct(isRefi ? calc.refiNewLTV : calc.ltv, 1)],
      ] };
    }
    if (key === "loan") {
      // The Loan Summary strip's figures and its (i) tip, since the strip left
      // the desktop Overview (Chris 2026-12-02): how the loan is built, its
      // LTV and category, and the county limits that set the category.
      const dp = Math.max(0, salesPrice - (calc.baseLoan || 0));
      const cl = calc.countyLimit || {};
      const place = cl.assumedCeiling ? "national maximum" : [cl.county, cl.state].filter(Boolean).join(", ");
      return { title: "Loan Amount", section: "overview-payment", rows: [
        ["Purchase Price", fmtFull(salesPrice)],
        ["Down Payment", "−" + fmtFull(dp)],
        ...(calc.fhaUp > 0 ? [["Financed UFMIP", "+" + fmtFull(calc.fhaUp)]] : []),
        ...(calc.vaFundingFee > 0 ? [["Financed VA Fee", "+" + fmtFull(calc.vaFundingFee)]] : []),
        ["__t", "Loan Amount", fmtFull(calc.loan)],
        ["LTV", pct(calc.ltv, 1)],
        ["Category", calc.loanCategory || "—"],
        ...(calc.confLimit > 0 ? [
          ["__h", `${calc.limitYear || ""} limits${place ? " · " + place : ""}`.trim()],
          ["Conforming up to", fmtFull(calc.confLimit)],
          ...(calc.highBalLimit > calc.confLimit ? [["High balance up to", fmtFull(calc.highBalLimit)]] : []),
        ] : []),
        ...(cl.assumedCeiling ? [["__n", "County not set. Most counties are well below the national maximum, so set the county to get its real high-balance limit."]] : []),
      ] };
    }
    if (key === "down") {
      const dp = salesPrice * (downPct || 0) / 100;
      return { title: "Down Payment", section: "overview-payment", rows: [
        ["Down %", `${(downPct || 0).toFixed(0)}%`],
        ["Down Amount", fmt(dp)],
        ["Loan Amount", fmt(calc.loan)],
        ["__t", "LTV", pct(calc.ltv, 1)],
      ] };
    }
    if (key === "cashclose") {
      // On a settlement statement this is the balance, so it lists all of it.
      if (isRefi && calc.settledOn) return { title: calc.cashToClose < 0 ? "Cash to You" : "Funds to Close", section: "overview-costs", rows: [
        ["Loan Payoffs", fmt(calc.refiNetPayoff)],
        ["Closing Costs", fmt(calc.totalClosingCosts)],
        ["Prepaids & Escrow", fmt(calc.totalPrepaidExp)],
        ...((calc.refiNetCredits || 0) >= 0.5 ? [["Credits & Money Received", "−" + fmt(calc.refiNetCredits)]] : []),
        ["New Loan", "−" + fmt(calc.refiNetNewLoan)],
        ["__t", calc.cashToClose < 0 ? "Due to You" : "Cash to Close", fmt(Math.abs(calc.cashToClose))],
      ] };
      if (isRefi) return { title: "Refi Costs", section: "overview-costs", rows: [
        ["Closing Costs", fmt(calc.totalClosingCosts)],
        ["Prepaids & Escrow", fmt(calc.totalPrepaidExp)],
        ["__t", "Total", fmt((calc.totalClosingCosts || 0) + (calc.totalPrepaidExp || 0))],
      ] };
      const dp = Math.max(0, salesPrice - (calc.baseLoan || 0));
      return { title: "Funds to Close", section: "overview-costs", rows: [
        ["Down Payment", fmt(dp)],
        ["Closing Costs", fmt(calc.totalClosingCosts)],
        ["Prepaids & Escrow", fmt(calc.totalPrepaidExp)],
        ["__t", "Cash to Close", fmt(calc.cashToClose)],
      ] };
    }
    if (key === "savings" && calc.refiGap === "payment") {
      return { title: "Monthly Savings", tab: "setup", rows: [
        ["New Payment", fmt(calc.refiNewTotalPmt)],
        ["__n", refiGapNote(calc.refiGap)],
      ] };
    }
    if (key === "savings") {
      const moved = refiShiftRow(calc.refiEscrowMoved);
      return { title: "Monthly Savings", section: "overview-payment", rows: [
        // Comparison basis: bills-priced current total (refiCurCmpTotalPmt),
        // so Current − New lands exactly on the Savings line below.
        ["Current Payment", fmt(calc.refiCurCmpTotalPmt)],
        ...((calc.refiSecondPmtSaved || 0) > 0 ? [["2nd Lien Payment (retired)", fmt(calc.refiSecondPmtSaved)]] : []),
        ...((calc.refiThirdPmtSaved || 0) > 0 ? [["3rd Lien Payment (retired)", fmt(calc.refiThirdPmtSaved)]] : []),
        ...((calc.refiDebtPmtSaved || 0) > 0 ? [["Other Debts (paid off)", fmt(calc.refiDebtPmtSaved)]] : []),
        ["New Payment", fmt(calc.refiNewTotalPmt)],
        ...(moved ? [[moved.label, (moved.amount < 0 ? "−" : "+") + fmt(Math.abs(moved.amount))]] : []),
        ["__t", "Savings", `${fmt(Math.round(calc.refiMonthlyTotalSavings || 0))}/mo`],
        ...((calc.refiBreakevenMonths || 0) > 0 ? [["Breakeven", `${calc.refiBreakevenMonths} months`]] : []),
      ] };
    }
    if (key === "netcash") {
      // The total is the closing table alone, the figure on the bar. What comes
      // back afterwards is listed under it, never netted into it.
      const signedFmt = (v) => (v < 0 ? "−" : "+") + fmt(Math.abs(v));
      const held = refiHeld(calc);
      const later = (calc.refiSkipPmtAmt || 0) > 0 || (calc.refiEscrowRefund || 0) > 0;
      return { title: refiDue < 0 ? "Cash to Close" : "Cash Back", section: "overview-costs", rows: [
        ["New Loan", fmt(calc.refiNetNewLoan)],
        ...refiFeeRows(calc).map(([l, v]) => [l, signedFmt(v)]),
        ["Closing Costs", "−" + fmt(calc.refiNetClosingCosts)],
        ["Prepaids & Escrow", "−" + fmt(calc.refiNetPrepaids)],
        ["Current Loan Payoff", "−" + fmt(calc.refiPayoffAmount)],
        ...(held ? [["__s", `${held.label}: ${fmt(held.amount)}`]] : []),
        ...((calc.refiSecondPayoffAmt || 0) > 0 ? [["2nd Lien Payoff", "−" + fmt(calc.refiSecondPayoffAmt)]] : []),
        ...((calc.refiThirdPayoffAmt || 0) > 0 ? [["3rd Lien Payoff", "−" + fmt(calc.refiThirdPayoffAmt)]] : []),
        ...((calc.refiDebtPayoffTotal || 0) > 0 ? [["Debt Payoffs", "−" + fmt(calc.refiDebtPayoffTotal)]] : []),
        ...((calc.refiNetCredits || 0) >= 0.5 ? [[calc.settledOn ? "Credits & Money Received" : "Credits", "+" + fmt(calc.refiNetCredits)]] : []),
        ["__t", refiDue < 0 ? "Cash to Close" : "Cash Back", fmt(Math.abs(refiDue))],
        ...(later ? [["__h", "After closing"]] : []),
        ...((calc.refiSkipPmtAmt || 0) > 0 ? [["Skipped Payments", "+" + fmt(calc.refiSkipPmtAmt)]] : []),
        ...((calc.refiEscrowRefund || 0) > 0 ? [["Escrow Refund", "+" + fmt(calc.refiEscrowRefund)]] : []),
        ...(later ? [["Net Cash in Hand", (calc.refiNetCashInHand < 0 ? "−" : "") + fmt(Math.abs(Math.round(calc.refiNetCashInHand || 0)))]] : []),
      ] };
    }
    if (key === "payment" && calc.heloc && calc.heloc.standalone) {
      return { title: "Monthly Payment", section: "overview-payment", rows: [["__t", "Total Payment", fmt(calc.displayPayment)]] };
    }
    if (key === "payment") {
      // All-in monthly (Christo 2026-11-30): P&I + tax + insurance + MI + HOA,
      // whatever is escrowed. The mortgage (servicer) payment shows under it.
      const r = isRefi && (calc.refiNewLoanAmt || 0) > 0;
      const piV = r ? calc.refiNewPi : calc.pi, taxV = r ? calc.refiNewMonthlyTax : calc.monthlyTax,
        insV = r ? calc.refiNewMonthlyIns : calc.ins, miV = r ? calc.refiNewMI : calc.monthlyMI;
      const rows = [["Principal & Interest", fmt(piV)]];
      if ((taxV || 0) > 0) rows.push(["Property Tax", fmt(taxV)]);
      if ((insV || 0) > 0) rows.push(["Insurance", fmt(insV)]);
      if ((miV || 0) > 0) rows.push([loanType === "FHA" ? "MIP" : "PMI", fmt(miV)]);
      if ((hoa || 0) > 0) rows.push(["HOA", fmt(hoa)]);
      // A lien with its own payment: the HELOC beside a purchase, or one a
      // refinance keeps. Named from the engine, never from what is left over.
      if (isRefi && (calc.refiLienPmtKept || 0) > 0) rows.push(["Second lien (kept)", fmt(calc.refiLienPmtKept)]);
      const rest = isRefi ? 0 : (allInPayment || 0) - [piV, taxV, insV, miV, hoa].reduce((a, v) => a + (Number(v) || 0), 0);
      if (rest > 1) rows.push(["Second lien", fmt(rest)]);
      rows.push(["__t", "Total Monthly", fmt(allInPayment)]);
      if (Math.round(calc.displayPayment || 0) !== Math.round(allInPayment || 0)) rows.push(["Mortgage payment (to servicer)", fmt(calc.displayPayment)]);
      return { title: "Monthly Payment", section: "overview-payment", rows };
    }
    if (key === "dti") {
      const income = calc.qualifyingIncome || 0;
      // On a refinance a kept lien can sit on the Debts tab; it counts once.
      const housing = (calc.housingPayment || calc.displayPayment || 0) - (isRefi ? calc.refiLienPmtOnDebts || 0 : 0);
      const otherDebt = calc.monthlyDebts || calc.totalMonthlyDebts || 0;
      const front = income > 0 ? housing / income : 0;
      return { title: "DTI Ratio", section: "overview-dti", rows: [
        ["Monthly Income", fmt(income)],
        ["Housing Payment", fmt(housing)],
        ["Other Debts", fmt(otherDebt)],
        ["Front-End DTI", pct(front, 2)],
        ["__t", "Back-End DTI", `${pct(calc.yourDTI, 2)} / ${pct(calc.maxDTI, 0)} max`],
      ] };
    }
    if (key === "qualbadge") {
      const st = (chk) => chk === "Good!" ? true : chk === "—" ? null : false;
      const pillars = [
        { ok: st(calc.ficoCheck), label: "FICO", value: (creditScore > 0 ? `${creditScore} / ${calc.ficoMin || 620}+` : "—"), note: "Middle credit score vs the program minimum." },
        { ok: (dpOk ? true : (calc.dpWarning == null ? null : false)), label: "Down", value: `${(downPct || 0).toFixed(0)}% / ${calc.minDPpct || 0}%+`, note: "Down payment vs the minimum required." },
        (() => { const rp = repayPillar(calc, { fmt, pct, loanType }); return { ok: st(calc.dtiCheck), label: rp.label, value: rp.sub, note: calc.qualMethod === "flip" ? "The loan vs the lowest of its cost, after-repair value and as-is limits." : calc.qualMethod === "dscr" ? "Rent ÷ the full housing payment vs the 1.00 minimum." : calc.qualMethod === "assets" ? "Asset programs that approve this file." : "Monthly debts ÷ income vs the max allowed." }; })(),
        { ok: st(calc.cashCheck), label: "Cash", value: (calc.totalForClosing > 0 ? fmt(calc.totalForClosing) : "—"), note: "Cash on hand vs cash needed to close." },
        { ok: st(calc.resCheck), label: "Reserves", value: (calc.totalReserves > 0 ? fmt(calc.totalReserves) : "—"), note: "Post-closing reserves vs required." },
      ];
      return { title: "Qualification", section: "overview-qualification", pillars };
    }
    return null;
  };

  // ── Qualification badge ──
  const totalPillars = isRefi ? 3 : 5;
  const passedPillars = isRefi ? refiPillarCount : purchPillarCount;
  const hasData = calc.qualifyingIncome > 0 || creditScore > 0 || salesPrice > 0;

  let badgeLabel, badgeColor;
  if (allGood) {
    badgeLabel = isRefi ? "Refi Qualified" : "Pre-Qualified";
    badgeColor = T.green;
  } else if (someGood && passedPillars >= (isRefi ? 2 : 3)) {
    badgeLabel = "Almost There";
    badgeColor = T.orange;
  } else if (someGood) {
    badgeLabel = `${passedPillars}/${totalPillars} Pillars`;
    badgeColor = T.orange;
  } else if (hasData) {
    badgeLabel = "Action Needed";
    badgeColor = T.red;
  } else {
    badgeLabel = `${totalPillars} Pillars`;
    badgeColor = T.textTertiary;
  }

  // ── Pillar dot data ──
  const gpc = (check) => check === "Good!" ? T.green : check === "—" ? T.ringTrack : T.red;
  const purchasePillars = [
    { label: "FICO", color: gpc(calc.ficoCheck) },
    { label: "Down", color: dpOk ? T.green : (calc.dpWarning === "—" || calc.dpWarning === null) ? T.ringTrack : T.red },
    { label: calc.qualMethod === "flip" ? "Lev" : calc.qualMethod === "dscr" ? "DSCR" : calc.qualMethod === "assets" ? "Assets" : "DTI", color: gpc(calc.dtiCheck) },
    { label: "Cash", color: gpc(calc.cashCheck) },
    { label: "Res", color: gpc(calc.resCheck) },
  ];
  const refiPillars = [
    { label: "FICO", color: gpc(calc.ficoCheck) },
    { label: calc.qualMethod === "assets" ? "Assets" : "DTI", color: gpc(calc.dtiCheck) },
    { label: calc.heloc && calc.heloc.standalone ? "CLTV" : "LTV", color: refiLtvCheck === "Good!" ? T.green : refiLtvCheck === "—" ? T.ringTrack : T.red },
  ];
  const pillars = isRefi ? refiPillars : purchasePillars;

  // ── A pillar just cleared with the house off screen (lib/pillarPulse.js) ──
  // The chip pulses for a few seconds and a tap on it goes to the house, which
  // waits to build the new stage until it is on screen. Nothing pulses while a
  // file, scenario or loan purpose is loading in, or while the house is in view.
  const fileKey = [scenarioName || "", isRefi ? "r" : "p", (activeBorrower && activeBorrower.id) || "", loaded ? 1 : 0, borrowerLoading ? 1 : 0].join("|");
  const okNow = pillars.map((pl) => pl.color === T.green);
  const okKey = okNow.map((v) => (v ? 1 : 0)).join("");
  const pulseSeen = useRef({ key: null, ok: null, at: 0 });
  const [pulse, setPulse] = useState(null); // { idx: [pillar indexes] } while the chip pulses
  const houseOnScreen = () => {
    const el = typeof document !== "undefined" ? document.querySelector(".bp-house") : null;
    return !!el && visibleShare(el.getBoundingClientRect(), window.innerHeight) >= HOUSE_SEEN;
  };
  useEffect(() => {
    const was = pulseSeen.current, now = Date.now();
    if (was.key !== fileKey) { pulseSeen.current = { key: fileKey, ok: okNow, at: now }; setPulse(null); return; }
    const cleared = newlyCleared(was.ok, okNow);
    pulseSeen.current = { key: fileKey, ok: okNow, at: was.at };
    // A pillar lost again stops pulsing.
    setPulse((p) => { if (!p) return p; const idx = p.idx.filter((i) => okNow[i]); return idx.length === p.idx.length ? p : idx.length ? { idx } : null; });
    if (!cleared.length || now - was.at < SETTLE_MS || houseOnScreen()) return;
    setPulse((p) => ({ idx: [...new Set([...(p ? p.idx : []), ...cleared])] }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileKey, okKey]);
  useEffect(() => {
    if (!pulse) return undefined;
    const t = setTimeout(() => setPulse(null), PULSE_MS);
    // Scrolled to the house on their own: it is building, the chip can rest.
    const onScroll = () => { if (houseOnScreen()) setPulse(null); };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { clearTimeout(t); window.removeEventListener("scroll", onScroll); };
  }, [pulse]);
  // The chip's tap: straight to the house while it pulses, the pillar list otherwise.
  const openQual = (e) => {
    if (pulse && onJumpToSection) { setPulse(null); setStatPop(null); onJumpToSection("overview-qualification"); return; }
    const r = e.currentTarget.getBoundingClientRect();
    setStatPop((pv) => (pv && pv.key === "qualbadge" ? null : { key: "qualbadge", x: r.left + r.width / 2, y: r.bottom }));
  };
  const pulseTitle = pulse ? `${pulse.idx.map((i) => (pillars[i].label === "Res" ? "Reserves" : pillars[i].label)).join(", ")} cleared. ${pulseLabel(allGood)}` : "View qualification";

  const sidebarW = isDesktop ? (sidebarCollapsed ? 56 : sidebarWidth) : 0;

  // Qualification status pill — moved out of Row 1 into the stats row (far
  // right, after DTI) per Christo 2026-07-07. Single state-driven badge
  // (Pre-Qualified / Almost There / N/5 / Action Needed); taps to Qualify.
  // Good news reads green: while it pulses the pill takes the cleared color.
  const chipColor = pulse ? T.green : badgeColor;
  // Five figures and "2/3 Pillars" do not fit one phone row (the refinance
  // strip ran into itself, 2026-12-23), so there the pill is its count.
  const countOnly = !isDesktop && barW < (isRefi ? 480 : 350); // a 320px phone has no room for the words on a purchase either
  const qualBadge = (
    <div
      data-stat-trigger=""
      onClick={openQual}
      title={pulseTitle}
      aria-label={countOnly ? `Qualification: ${badgeLabel}, ${passedPillars} of ${totalPillars} met` : undefined}
      className={pulse ? "bp-pillar-pulse" : undefined}
      style={{
        "--pp": chipColor,
        display: "flex", alignItems: "center", gap: 5,
        background: navyBar ? "rgba(255,255,255,0.12)" : `${chipColor}18`, borderRadius: 9999,
        padding: isDesktop ? "5px 12px" : countOnly ? "4px 8px" : "4px 9px",
        minHeight: isDesktop ? undefined : countOnly ? 36 : undefined, minWidth: countOnly ? 36 : undefined, boxSizing: "border-box", justifyContent: "center",
        cursor: "pointer", flexShrink: 0, whiteSpace: "nowrap",
      }}
    >
      {!countOnly && <div style={{ width: 7, height: 7, borderRadius: "50%", background: chipColor, flexShrink: 0 }} />}
      <span style={{ fontSize: isDesktop ? 12 : 10, fontWeight: 700, color: chipColor, fontFamily: FONT }}>{countOnly ? `${passedPillars}/${totalPillars}` : pulse ? pulseLabel(allGood) : badgeLabel}</span>
    </div>
  );

  // The pillars themselves on the desktop bar: named checks when roomy, dots
  // with a count otherwise. Same popover as the pill. Green = met, the theme's
  // track color = not answered yet, red = not met.
  const pillarState = (c) => (c === T.green ? "ok" : c === T.red ? "no" : "wait");
  const pillarMark = (pl, size, i) => {
    const st = pillarState(pl.color);
    const pulsing = !!pulse && pulse.idx.includes(i);
    return (
      <span aria-hidden="true" className={pulsing ? "bp-pillar-pulse" : undefined} style={{ "--pp": pl.color, width: size, height: size, borderRadius: "50%", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
        fontSize: size * 0.6, fontWeight: 800, lineHeight: 1, fontFamily: FONT,
        background: st === "wait" ? T.ringTrack : pl.color, color: st === "wait" ? T.textSecondary : navyBar ? "#0B2545" : "#fff" }}>
        {st === "ok" ? "✓" : st === "no" ? "!" : "?"}
      </span>
    );
  };
  const pillarStrip = (
    <div data-stat-trigger="" role="button" tabIndex={0} aria-label={`Qualification: ${passedPillars} of ${totalPillars} pillars met`} title={pulseTitle}
      onClick={openQual}
      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.currentTarget.click(); } }}
      style={{ display: "flex", alignItems: roomy ? "flex-start" : "center", gap: roomy ? 12 : 5, cursor: "pointer", flexShrink: 0, borderRadius: 8, padding: "2px 4px",
        paddingLeft: 16, borderLeft: `1px solid ${T.separator}` }}>
      {roomy ? pillars.map((pl, i) => (
        <span key={pl.label} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}>
          {pillarMark(pl, 20, i)}
          <span style={{ fontSize: 9.5, fontWeight: 600, color: T.textSecondary, fontFamily: FONT, whiteSpace: "nowrap", lineHeight: 1 }}>{pl.label === "Res" ? "Reserves" : pl.label}</span>
        </span>
      )) : <>
        {pillars.map((pl, i) => <span key={pl.label} title={pl.label === "Res" ? "Reserves" : pl.label} style={{ display: "inline-flex" }}>{pillarMark(pl, 16, i)}</span>)}
        <span style={{ fontSize: 11, fontWeight: 700, color: T.text, fontFamily: FONT, marginLeft: 4, whiteSpace: "nowrap" }}>{passedPillars} of {totalPillars}</span>
      </>}
    </div>
  );

  // ── Stat cell (responsive sizing) ──
  // Under 380px the five uppercase labels plus their carets overflow the
  // strip, so step the label down and drop the caret glyph.
  const isNarrow = !isDesktop && barW < 380;
  // Five stats + the badge on a phone (refi, or purchase once DTI shows) ran
  // the labels into each other ("DOWN CASH CLOSEPAYMENT", Christo
  // 2026-09-23): crowded mode uses the short label, tighter tracking and no
  // caret. The popover still carries the full name.
  const crowded = !isDesktop && (isRefi || calc.qualifyingIncome > 0);
  // Stat keeps one identity across renders (it reads the latest closure through
  // a ref), so the rolling digits inside it survive a re-render instead of
  // remounting. A figure that changes rolls to its new value, and Payment,
  // Cash to Close and DTI show which way they moved for a couple of seconds
  // (Chris 2026-12-05). Nothing ticks while a file or scenario is loading in.
  const statQuiet = () => Date.now() - pulseSeen.current.at < SETTLE_MS;
  const statRef = useRef(null);
  statRef.current = ({ label, short, value, color, statKey, sub }) => {
   const dir = useDelta(value, statQuiet);
   const judged = statKey === "payment" || statKey === "cashclose" || statKey === "dti";
   return (
    <div
      data-stat-trigger={statKey ? "" : undefined}
      onClick={statKey ? (e) => { const r = e.currentTarget.getBoundingClientRect(); setStatPop(pv => pv && pv.key === statKey ? null : { key: statKey, x: r.left + r.width / 2, y: r.bottom }); } : undefined}
      style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minWidth: 0, minHeight: isDesktop ? undefined : 36, flex: isDesktop ? 1 : "1 1 auto", cursor: statKey ? "pointer" : "default", borderRadius: 8, padding: "2px 0", background: (statPop && statPop.key === statKey) ? T.pillBg : "transparent", transition: "background 0.15s" }}
    >
      <div style={{
        fontSize: isDesktop ? 10 : isNarrow ? "0.55rem" : 9, color: T.textTertiary, fontWeight: 600,
        letterSpacing: crowded ? (barW < 350 ? 0.2 : 0.6) : 1.2, fontFamily: FONT, textTransform: "uppercase",
        marginBottom: isDesktop ? 3 : 2, whiteSpace: "nowrap", textAlign: "center",
        display: "flex", alignItems: "center", gap: 3,
      }}>{(crowded || isNarrow) && short ? short : label}{statKey && !isNarrow && !crowded && <span style={{ fontSize: 8, opacity: 0.65 }}>▾</span>}</div>
      <div style={{
        fontSize: isDesktop ? 17 : isNarrow && isRefi ? 12 : 13, fontWeight: 700,
        color: color || T.text, fontFamily: FONT,
        letterSpacing: "-0.02em", whiteSpace: "nowrap", textAlign: "center",
      }}><span style={{ position: "relative", display: "inline-block" }}>{typeof value === "string" ? <Roll text={value} /> : value}{dir && <span aria-hidden="true" className="bp-tick" style={{ color: !judged ? T.textTertiary : dir === "up" ? T.red : T.green, "--ty": dir === "up" ? "4px" : "-4px" }}>{dir === "up" ? "▲" : "▼"}</span>}</span>{sub && isDesktop && !tight && <span style={{ fontSize: 11, fontWeight: 600, color: T.textTertiary, marginLeft: 5, letterSpacing: 0 }}>{sub}</span>}</div>
    </div>
   );
  };
  const Stat = useMemo(() => function Stat(props) { return statRef.current(props); }, []);

  // ── The stat row, shared by the desktop and mobile strips ──
  // REFI (Christo 2026-07-22): Value · Loan Amount · Savings · Payment ·
  // Cash to Close (or Cash Back). Replaces Down (meaningless on a refi), Refi
  // Cost (the borrower decision numbers are savings and cash; costs live in the
  // popovers and the Costs tab), and DTI (still in the pillars/badge).
  // PURCHASE: unchanged.
  // No price yet: show placeholders instead of the fee-only defaults
  // ("Cash Close $16K / Payment $250") that read like real numbers.
  const noPrice = !(Number(salesPrice) > 0);
  const orDash = (v) => (noPrice ? "--" : v);
  // Standalone HELOC: the first stays, so there's no new loan, savings or
  // cash-out walk — the line, what's drawn and the combined LTV matter.
  const helocAlone = calc.heloc && calc.heloc.standalone && calc.heloc.line;
  // Loan Amount on the desktop bar (Chris 2026-12-02): it replaced the Loan
  // Summary strip on the Overview, so the bar reads price, less down, is the
  // loan. Six figures are tighter than five, so what rides beside the amount
  // goes by measured room: the LTV from a 1200px bar, and from 1560px the
  // category when it is not plain Conforming, or "set county" while the county
  // is missing (the category can't be trusted then). Narrower bars keep all of
  // it in the dropdown.
  // Under 880px the three big figures round ("$640K") so six cells never
  // touch; the payment stays exact, and the dropdowns have the rest.
  const fmtBig = (v) => (isDesktop && barW < 880 ? fmt(v) : fmtBar(v));
  // Fix & Flip: the loan includes the rehab draws, so the line says what funds at closing.
  const loanSub = barW < 1200 || noPrice ? null : calc.flip?.sizing ? `${fmtBar(calc.flip.sizing.advance)} at closing` : (<>
    {pct(calc.ltv, 0)} LTV
    {barW < 1560 ? null : calc.countyLimit?.assumedCeiling
      ? <span style={{ color: T.orange }}> · set county</span>
      : calc.loanCategory && calc.loanCategory !== "Conforming" ? ` · ${calc.loanCategory}` : null}
  </>);
  const statRow = helocAlone ? (<>
    <Stat label="Value" value={fmtBar(salesPrice)} statKey="price" />
    <Stat label="HELOC Line" short="Line" value={fmtBar(calc.heloc.line.line)} statKey="price" />
    <Stat label="Drawn" value={fmtBar(calc.heloc.pmts ? calc.heloc.pmts.drawn : 0)} statKey="price" />
    <Stat label={roomy ? "Monthly Payment" : "Payment"} value={fmtBar(calc.displayPayment)} statKey="payment" />
    <Stat label="CLTV" value={pct(calc.heloc.line.cltv, 0)} color={calc.heloc.line.cltv > 0.9 + 1e-9 ? T.red : T.text} statKey="qualbadge" />
  </>) : isRefi ? (<>
    <Stat label="Value" value={fmtBar(salesPrice)} statKey="price" />
    <Stat label="Loan Amount" short="Loan" value={fmtBar(calc.refiNewLoanAmt || 0)} sub={barW >= 1200 && (calc.refiNewLoanAmt || 0) > 0 ? `${pct(calc.refiNewLTV, 0)} LTV` : null} statKey="price" />
    <Stat label="Savings" value={calc.refiGap === "payment" ? "--" : `${(calc.refiMonthlyTotalSavings || 0) < 0 ? "−" : ""}${fmtBar(Math.abs(Math.round(calc.refiMonthlyTotalSavings || 0)))}${isDesktop ? "/mo" : ""}`} color={calc.refiGap === "payment" ? T.textTertiary : (calc.refiMonthlyTotalSavings || 0) >= 0 ? T.green : T.red} statKey="savings" />
    <Stat label={roomy ? "Monthly Payment" : "Payment"} value={fmtBar(allInPayment)} statKey="payment" />
    <Stat label={refiDue < 0 ? (isDesktop ? (barW >= 760 ? "Cash to Close" : "To Close") : "Cash Close") : "Cash Back"} short={refiDue < 0 ? "To Close" : undefined} value={fmtBar(Math.abs(refiDue))} color={refiDue >= 0 ? T.green : T.red} statKey="netcash" />
  </>) : (<>
    <Stat label={roomy ? "Purchase Price" : "Price"} value={fmtBig(salesPrice)} statKey="price" />
    <Stat label={roomy ? "Down Payment" : "Down"} value={((downPct || 0)).toFixed(0) + "%"} sub={roomy && !noPrice ? fmtFull((Number(salesPrice) || 0) * (downPct || 0) / 100) : null} statKey="down" />
    {isDesktop && <Stat label={roomy ? "Loan Amount" : "Loan"} value={orDash(fmtBig(calc.loan))} sub={loanSub} statKey="loan" />}
    <Stat label={isDesktop ? (barW >= 760 ? "Cash to Close" : "To Close") : "Cash Close"} short="To Close" value={orDash(fmtBig(calc.cashToClose))} statKey="cashclose" />
    <Stat label={barW >= 1200 ? "Monthly Payment" : "Payment"} value={orDash(fmtBar(allInPayment))} statKey="payment" />
    {calc.qualMethod === "flip" ? (
      calc.flip && calc.flip.sizing && <Stat label="LTC" value={pct(calc.flip.sizing.ltc, 0)} sub={isDesktop && barW < 760 ? null : `${pct(calc.flip.sizing.arvLtv, 0)} ARV`} color={calc.flip.sizing.overMax ? T.red : T.text} statKey="qualbadge" />
    ) : calc.qualMethod === "dscr" ? (
      calc.dscr && calc.dscr.ratio !== null && <Stat label="DSCR" value={calc.dscr.ratio.toFixed(2)} color={calc.dscr.pass ? T.text : T.red} statKey="qualbadge" />
    ) : calc.qualMethod === "assets" ? (
      calc.aqSummary && calc.aqSummary.anyData && <Stat label="Programs" value={`${calc.aqSummary.passCount}/${calc.aqSummary.total}`} color={calc.aqSummary.passCount > 0 ? T.text : T.red} statKey="qualbadge" />
    ) : calc.qualifyingIncome > 0 && (
      <Stat label="DTI" value={pct(calc.yourDTI, 2)} sub={isDesktop && barW < 760 ? null : `${roomy ? "max" : "/"} ${pct(calc.maxDTI, 0)}`} color={calc.yourDTI <= calc.maxDTI ? T.text : T.red} statKey="dti" />
    )}
  </>);

  // Share pill (2026-10-31, Christo: "too many places to click").
  // One door: it opens the Share tab, where the live link, Preview, Email,
  // PDF and who-has-access all live. The old Share Link / Preview pills
  // duplicated two of that tab's buttons. Everyone gets it since Share left
  // the sidebar (2026-11-01); phones keep the bottom bar's Share slot.
  const shareLinkPill = setTab ? (
            <button
              onClick={() => setTab?.("summary")}
              aria-label="Share this blueprint"
              aria-current={tab === "summary" ? "page" : undefined}
              style={{
                fontSize: 10, fontWeight: 600,
                // On the navy bar the pill is white: white type and icon, white
                // outline (Chris 2026-11-29; the sky blue read as washed out).
                color: tab === "summary" || navyBar ? '#fff' : T.blue,
                background: tab === "summary" ? '#3B6BF5' : navyBar ? 'rgba(255,255,255,0.14)' : 'rgba(59,107,245,0.08)',
                border: `1px solid ${navyBar ? 'rgba(255,255,255,0.85)' : 'rgba(59,107,245,0.2)'}`,
                borderRadius: 9999, padding: isDesktop ? '3px 10px' : '7px 11px', minHeight: isDesktop ? undefined : 32,
                cursor: 'pointer', fontFamily: FONT, marginLeft: 6,
                whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 4, flexShrink: 0,
              }}
            >
              <Icon name="share" size={11} />
              <span>Share</span>
            </button>
  ) : null;

  // Publish the header's real rendered height as a CSS var so the content
  // spacer in MortgageBlueprint can match it exactly. The mobile stats strip
  // is content-sized (label + value + padding + safe-area), so a hard-coded
  // spacer drifted and the first line of every tab slid under the header.
  const headerRef = useRef(null);
  useLayoutEffect(() => {
    const el = headerRef.current;
    if (!el || typeof document === "undefined") return;
    const publish = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      if (h > 0) document.documentElement.style.setProperty("--bp-header-h", `${h}px`);
      const w = Math.round(el.getBoundingClientRect().width);
      if (w > 0) setBarW((prev) => (Math.abs(prev - w) > 1 ? w : prev));
    };
    publish();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(publish);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // The book pill needs its room on a narrow desktop bar: the wordmark goes
  // short, the client's name sooner, and Side Notes is its icon (index.css).
  // A phone row that also carries the PDF and "+" buttons keeps the brand
  // short, so the client's name has the room (2026-12-23).
  const shortMark = !isDesktop && barW < 480 && (!!headerActions || !!onCreateNewBlueprint);
  // On that same narrow phone row nothing is shown cut in half (Chris
  // 2026-12-24): the wordmark is always whole, and the controls beside it are
  // round icons so the client's name gets what is left.
  const roundRow = !isDesktop && barW < 480;
  const loRow = roundRow && !!onCreateNewBlueprint;
  // Too many buttons for the row: the idle "Side by side" one steps aside.
  const liveRoom = !(loRow && liveMode?.tone === "idle" && (updateReady || (isRefi && barW < 350)));
  // Update waits until a live session is over: the row is full, and a reload
  // would drop the client out of it. On a 320px phone on a refinance (the PDF
  // button is there too) "+" waits as well.
  const loLive = loRow && liveMode?.tone === "live";
  const bookTight = isDesktop && !!bookLabel && barW > 0 && barW < 960;
  return (
    <div ref={headerRef} className={navyBar ? "bp-navy-grid" : undefined} data-tight={bookTight ? "" : undefined} style={{
      position: "fixed",
      top: 0,
      // Borrowers get the sidebar too (2026-05-12), so the header starts
      // after it for everyone; at left 0 it covered the Blueprint nav item.
      left: sidebarW,
      right: rightInset,
      zIndex: HEADER_Z,
      // backgroundColor, not the shorthand: the navy bar's drawing grid is a
      // background-image from .bp-navy-grid (index.css).
      backgroundColor: darkMode ? "rgba(5,5,5,0.92)" : navyBar ? HEADER_NAVY : "#FFFFFF",
      // iOS 26 Safari tints the status-bar strip from a solid fixed bar at the
      // top; a backdrop filter makes it ignore the bar (strip went light over
      // the navy). The navy bar is opaque anyway, so the blur bought nothing.
      ...(navyBar && !darkMode ? {} : { backdropFilter: "blur(20px) saturate(180%)", WebkitBackdropFilter: "blur(20px) saturate(180%)" }),
      borderBottom: `1px solid ${T.separator}`,
      transition: "left 0.2s",
      fontFamily: FONT,
    }}>
      {/* ══════════════════════════════════════════════════════════
          ROW 1 — Brand + Qualification + Controls
          Desktop: 44px   Mobile: 40px
         ══════════════════════════════════════════════════════════ */}
      <div style={{
        display: "flex",
        alignItems: "center",
        padding: isDesktop ? (embed ? "0 12px 0 16px" : "0 32px") : barW < 350 ? "0 10px" : "0 14px",
        paddingTop: isDesktop ? 0 : "max(0px, env(safe-area-inset-top))",
        // Breathing room below the controls so the avatar / theme toggle don't
        // sit flush against the bottom border. Needed because in standalone-PWA
        // mode the safe-area paddingTop above, combined with border-box sizing,
        // squeezes the content box and pushes the row's contents to the very
        // bottom edge (the account circle was touching the divider). (2026-07-03)
        paddingBottom: isDesktop ? 0 : 7,
        gap: isDesktop ? 16 : barW < 430 ? 6 : 8,
        minHeight: isDesktop ? 44 : 48,
        position: "relative",
      }}>
        {/* Left: Hamburger (mobile) + Logo + Sync */}
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: isDesktop || roundRow ? 0 : 1, minWidth: 0, zIndex: 1 }}>
          {/* Blueprint wordmark + tab breadcrumb. When the user is on the
              Overview tab the wordmark stands alone. On any other tab a
              subtle separator and the tab label appear after it
              ('Blueprint · Costs'), so the user always knows where they
              are even with the horizontal tab strip removed. */}
          {isDesktop ? (
            <span style={{
              fontSize: 16, fontWeight: 800,
              letterSpacing: "-0.03em", color: T.text,
              whiteSpace: "nowrap",
            }}>{embed || bookTight ? "Blueprint" : "Mortgage Blueprint"}</span>
          ) : (
            /* Mobile (2026-09-06): the hamburger is gone. Tapping the wordmark
               opens the RealStack shell drawer (product switcher + theme + LO
               client list). The "powered by" badge appears once per surface —
               here, as the MONO microline under the wordmark. */
            <>
            <button type="button" onClick={() => (onOpenApp ? setAppPickerOpen(o => !o) : onOpenMobileMenu?.())} aria-label="Switch app"
              aria-expanded={onOpenApp ? appPickerOpen : mobileMenuOpen} aria-haspopup="dialog"
              style={{ background: "transparent", border: "none", padding: 0, margin: 0, cursor: "pointer", textAlign: "left", display: "flex", flexDirection: "column", gap: 2, minHeight: 36, minWidth: 0, overflow: "hidden", justifyContent: "center", WebkitTapHighlightColor: "transparent" }}>
              {/* "Blueprint ▾" + "3 apps" chip: the wordmark finally looks like the
                  door it is (Christo 2026-10-01). */}
              <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                <span style={{ fontSize: 15, fontWeight: 800, letterSpacing: "-0.03em", color: T.text, whiteSpace: "nowrap", lineHeight: 1, fontFamily: FONT }}>Blueprint</span>
                {onOpenApp && <span style={{ fontSize: 10, color: T.textSecondary, lineHeight: 1 }}>▾</span>}
                {onOpenApp && !shortMark && <span style={{ position: "relative", fontSize: 9.5, fontWeight: 700, color: T.blue, background: `${T.blue}15`, borderRadius: 9999, padding: "2px 6px", lineHeight: 1.2, fontFamily: FONT }}>3 apps{!ppSeen && <span style={{ position: "absolute", top: -2, right: -3, width: 6, height: 6, borderRadius: "50%", background: "#ef4444" }} />}</span>}
              </span>
              <span style={{ fontFamily: MONO, fontSize: 8.5, fontWeight: 500, letterSpacing: "0.15em", textTransform: "uppercase", color: bookLabel ? T.blue : T.textTertiary, lineHeight: 1.1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: shortMark ? 96 : undefined }}>{bookLabel || (shortMark ? "RealStack" : "Powered by RealStack")}</span>
            </button>
            {onOpenApp && appPickerOpen && (<>
              <div onClick={() => setAppPickerOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 950, background: "rgba(15,23,41,0.25)" }} />
              <div role="dialog" aria-label="RealStack apps" style={{ position: "absolute", top: "calc(100% + 6px)", left: 0, zIndex: 951, width: 280, background: P.card, borderRadius: 16, boxShadow: P.cardShadow || "0 18px 40px rgba(15,23,41,.22)", border: `1px solid ${P.cardBorder}`, padding: 6, fontFamily: FONT }}>
                {[["blueprint", "Blueprint", "Payment, costs and qualifying", "home", P.blue],
                  ["pricepoint", "PricePoint", "Guess real home prices · daily challenge", "target", P.blue],
                  ["markets", "Markets", "Rates and the market today", "trending-up", P.green]].map(([k, name, sub, icon, c]) => (
                  <button key={k} type="button" onClick={() => { setAppPickerOpen(false); if (k !== "blueprint") onOpenApp(k); }}
                    style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", padding: "8px 8px", borderRadius: 12, border: "none", background: k === "blueprint" ? `${P.blue}10` : "transparent", cursor: "pointer", textAlign: "left", fontFamily: FONT }}>
                    <span style={{ width: 32, height: 32, borderRadius: 10, background: c, color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Icon name={icon} size={16} /></span>
                    <span style={{ minWidth: 0 }}>
                      <span style={{ display: "block", fontSize: 13.5, fontWeight: 700, color: P.text }}>{name}{k === "pricepoint" && !ppSeen && <span style={{ marginLeft: 6, fontSize: 9.5, fontWeight: 800, color: "#fff", background: "#ef4444", borderRadius: 9999, padding: "1px 6px" }}>NEW</span>}</span>
                      <span style={{ display: "block", fontSize: 11, color: P.textTertiary }}>{sub}</span>
                    </span>
                  </button>
                ))}
                <div style={{ height: 1, background: P.separator, margin: "4px 8px" }} />
                {bookRows && <>{bookRows}<div style={{ height: 1, background: P.separator, margin: "4px 8px" }} /></>}
                <button type="button" onClick={() => { setAppPickerOpen(false); onOpenMobileMenu?.(); }}
                  style={{ display: "block", width: "100%", padding: "8px 10px", border: "none", background: "transparent", textAlign: "left", fontSize: 12.5, fontWeight: 600, color: P.textSecondary, cursor: "pointer", fontFamily: FONT }}>Open menu · clients, settings, theme</button>
              </div>
            </>)}
            </>
          )}
          {isDesktop && clientLabel && clientLabel.trim() && (
            <>
              <span style={{
                fontSize: isDesktop ? 14 : 12, color: T.textTertiary,
                fontWeight: 500, marginLeft: 2, marginRight: 2,
                userSelect: "none",
              }}>·</span>
              {clientAriveUrl ? (
                <a href={clientAriveUrl} target="_blank" rel="noopener noreferrer"
                  className="bp-client-arive"
                  title={`Open ${clientLabel}'s file in Arive`}
                  style={{
                    display: "inline-flex", alignItems: "center", gap: 4, minWidth: 0,
                    fontSize: 14, fontWeight: navyBar ? 700 : 600, color: nameBlue, fontFamily: FONT,
                    letterSpacing: "-0.01em", textDecoration: "none", cursor: "pointer",
                  }}>
                  <span style={{ whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", maxWidth: bookTight ? 130 : 260 }}>{clientLabel}</span>
                  <Icon name="external-link" size={12} style={{ flexShrink: 0, opacity: 0.7 }} />
                </a>
              ) : (
              <span style={{
                fontSize: isDesktop ? 14 : 12, fontWeight: navyBar ? 700 : 600,
                color: nameBlue, fontFamily: FONT,
                whiteSpace: "nowrap", letterSpacing: "-0.01em",
                minWidth: 0, overflow: "hidden", textOverflow: "ellipsis",
                maxWidth: isDesktop && !bookTight ? 260 : 130,
              }} title={`Blueprint for ${clientLabel}`}>{clientLabel}</span>
              )}
            </>
          )}
          {/* Tab-name breadcrumb removed (Christo 2026-07-07) — the sidebar
              already shows where you are. Its slot now holds the Share Link
              button, which used to live on its own header row; folding it in
              here makes the fixed header one row shorter. */}
          {isDesktop && shareLinkPill}
          {/* Sync indicators — hidden on mobile to avoid visual overlap with centered badge */}
          {isDesktop && (
            <div style={{ display: "flex", alignItems: "center", gap: 4, flexShrink: 0 }}>
              {saving && <span style={{ fontSize: 9, color: T.textTertiary, fontStyle: "italic" }}>saving...</span>}
              {!saving && loaded && <div style={{ width: 5, height: 5, borderRadius: "50%", background: T.green, flexShrink: 0 }} />}
              {cloudSyncStatus === 'saving' && <span style={{ fontSize: 9, color: T.blue, fontStyle: "italic" }}></span>}
              {cloudSyncStatus === 'saved' && <div style={{ width: 5, height: 5, borderRadius: "50%", background: T.green, flexShrink: 0 }} />}
              {cloudSyncStatus === 'error' && <span style={{ fontSize: 9, color: T.red }}>✗</span>}
              {sync?.status === 'saving' && <span style={{ fontSize: 9, color: T.blue, fontStyle: "italic" }}>syncing...</span>}
              {sync?.status === 'saved' && <span style={{ fontSize: 9, color: T.green }}>live</span>}
              {selfSyncStatus === 'saving' && <span style={{ fontSize: 9, color: T.blue, fontStyle: "italic" }}>syncing...</span>}
              {selfSyncStatus === 'saved' && <span style={{ fontSize: 9, color: T.green }}>synced</span>}
              {selfSyncStatus === 'error' && <span style={{ fontSize: 9, color: T.red }}>sync error</span>}
            </div>
          )}
        </div>

        {/* Spacer */}
        {isDesktop && <div style={{ flex: 1, minWidth: 4 }} />}

        {/* Mobile: scenario switcher rides on Row 1, right-aligned next to the
            controls (Christo 2026-09-22) — it had its own row, which cost the
            borrower's share view ~40px of phone screen. Truncates to fit. */}
        {!isDesktop && (
          <div style={{ display: "flex", justifyContent: "flex-end", minWidth: 72, flex: "1 1 0px" }}>
            <ScenarioPill compact
              T={T} P={P} scenarioName={scenarioName} scenarioList={scenarioList || []}
              clientLabel={(!isBorrower && activeBorrower && (activeBorrower.name || "").trim()) ? activeBorrower.name.trim() : ""}
              switchScenario={switchScenario} actions={scenarioActions} canEdit={!!canEditScenarios}
              shared={sharedBlueprints}
              ariveUrl={!isBorrower ? clientAriveUrl : ""}
              onSwitchClient={isCloud && !isBorrower && !embed ? () => {
                try { window.__bpClientSearch = true; } catch { /* no window */ }
                onOpenMobileMenu?.();
                try { window.dispatchEvent(new CustomEvent("bp:open-client-search")); } catch { /* old browser */ }
              } : null}
              nameColor={nameBlue}
            />
          </div>
        )}

        {headerActions}

        {/* Divider before controls (desktop; on a phone the room goes to the
            client's name in the pill) */}
        {isDesktop && <div style={{ width: 1, height: 22, background: T.separator, flexShrink: 0, opacity: 0.4 }} />}

        {/* Controls: Dark/Light only. The privacy/eye button was removed
            (2026-05-03) — Christo confirmed nobody uses it, and the
            extra button was eating header space. State stays in
            MortgageBlueprint in case we re-surface it via a settings
            menu later. */}
        <div style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
          {/* New-deploy pill, left of the account controls (Christo 2026-10-28,
              same as RealStack Ops): this tab is running an older bundle than
              production. Hover shows what's new (components/UpdatePill.jsx). */}
          {updateReady && !loLive && <UpdatePill P={P} compact={!isDesktop} round={roundRow} />}
          {/* Who else is in this Blueprint — overlapping avatars just left of
              the "+" (Christo 2026-11-24), like Google Sheets. Click opens
              the Jump / Follow list. Desktop only: phones keep the in-flow
              PresenceBar row. */}
          {liveMode && liveRoom && <LiveModePill T={T} mode={liveMode} compact={!isDesktop} short={roundRow} round={loRow} tiny={loRow && barW < 350} />}
          {isDesktop && sync?.onlineUsers?.length > 0 && (
            <span style={{ position: "relative", display: "inline-flex", flexShrink: 0 }}>
              <PresenceStack T={T} users={presenceUsers || sync.onlineUsers} open={presenceOpen}
                onClick={() => setPresenceOpen(o => !o)} />
              {presenceOpen && presencePanel && (<>
                <div onClick={() => setPresenceOpen(false)} style={{ position: "fixed", inset: 0, zIndex: 950 }} />
                <div style={{ position: "absolute", top: "calc(100% + 10px)", right: 0, zIndex: 951, width: "max-content", minWidth: 320, maxWidth: "min(520px, 90vw)", background: P.card, borderRadius: 16, boxShadow: P.cardShadow || "0 12px 32px rgba(15,23,41,.18)" }}>
                  {presencePanel}
                </div>
              </>)}
            </span>
          )}
          {/* ── Borrower account: sign-in pill (anonymous) / avatar (signed in).
              Hidden in LO mode and share-link borrower mode. ── */}
          {showAccountButton && (
            selfAccount ? (
              <button
                onClick={onOpenAccountSheet}
                title={selfAccount.email || 'My account'}
                style={{
                  width: isDesktop ? 28 : 36, height: isDesktop ? 28 : 36, borderRadius: "50%", border: "none",
                  background: "linear-gradient(135deg, #3B6BF5, #2B4FCE)",
                  color: "#fff", fontSize: 12, fontWeight: 700, cursor: "pointer",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  fontFamily: FONT, flexShrink: 0, padding: 0,
                }}
              >
                {((selfAccount.name || selfAccount.email || '?').trim()[0] || '?').toUpperCase()}
              </button>
            ) : (
              <button
                onClick={onOpenAccountSheet}
                title="Save your Blueprint to an account"
                style={{
                  padding: isDesktop ? "4px 12px" : "4px 10px", minHeight: isDesktop ? undefined : 36,
                  borderRadius: 9999,
                  border: `1px solid ${navyBar ? "rgba(255,255,255,0.3)" : "rgba(59,107,245,0.35)"}`,
                  background: navyBar ? "rgba(255,255,255,0.12)" : "rgba(59,107,245,0.08)",
                  color: navyBar ? "#fff" : "#3B6BF5", fontSize: 11, fontWeight: 600,
                  cursor: "pointer", fontFamily: FONT,
                  whiteSpace: "nowrap", flexShrink: 0,
                }}
              >
                Sign in
              </button>
            )
          )}
          {/* Create New Blueprint — Arive-style blue "+" beside the account
              pill (Christo 7.24). LO-only: the parent passes null otherwise. */}
          {onCreateNewBlueprint && !(loLive && isRefi && barW < 350) && (
            <button
              onClick={onCreateNewBlueprint}
              title="Create New Blueprint"
              aria-label="Create New Blueprint"
              style={{
                width: isDesktop ? 26 : 36, height: isDesktop ? 26 : 36, borderRadius: 9999, border: "none",
                background: "#3B6BF5", color: "#fff",
                fontSize: 18, fontWeight: 600, lineHeight: 1,
                display: "inline-flex", alignItems: "center", justifyContent: "center",
                cursor: "pointer", flexShrink: 0, padding: 0, paddingBottom: 2,
                fontFamily: FONT, boxShadow: "0 1px 4px rgba(59,107,245,0.35)",
              }}
            >+</button>
          )}
          {!embed && auth?.userPill && <span className={[navyBar && "bp-on-navy", roundRow && "bp-acct-round", !isDesktop && !roundRow && "bp-pill-touch"].filter(Boolean).join(" ") || undefined} style={{ display: "contents" }}>{auth.userPill}</span>}
          {panelControls}
        </div>
      </div>

      {/* ── Mobile row 1b — LO Share Link only. The scenario pill moved up into
          Row 1 (2026-09-22), so borrowers don't get this row at all. The
          scenario is CONTEXT, not a page: it lives in the header like the
          mailbox name in Mail, not in the drawer or the tab bar. ── */}
      {/* Mobile row 1b (Share Link + Preview) removed 2026-09-23 (Christo:
          header white space). Both now live on the Share tab — the bottom
          bar's Share button — as Copy Link and Preview as borrower. Desktop
          keeps its pills on row 1, which costs no extra height. */}

      {/* ══════════════════════════════════════════════════════════
          ROW 2 — Stats Dashboard
          Desktop: dedicated row with breathing room (48px)
          Mobile: compact strip (unchanged)
         ══════════════════════════════════════════════════════════ */}
      {isDesktop ? (
        <div style={{
          display: "flex", alignItems: "center",
          justifyContent: "space-around",
          padding: roomy ? "0 48px" : "0 20px", gap: 8,
          height: 48,
          borderTop: `1px solid ${T.separator}`,
        }}>
          {statRow}
          {hideQual ? null : tight ? qualBadge : pillarStrip}
        </div>
      ) : (
        <div style={{
          display: "flex", alignItems: "center",
          justifyContent: "space-around",
          padding: isNarrow ? "4px 10px 6px" : "4px 14px 6px",
          borderTop: `1px solid ${T.separator}`,
          columnGap: isRefi ? (isNarrow ? 5 : 8) : 10,
        }}>
          {statRow}
          {hideQual ? null : qualBadge}
        </div>
      )}

      {/* Stat dropdown popover — Arive-style summary for the clicked stat. */}
      {statPop && typeof document !== "undefined" && (() => {
        const c = statContent(statPop.key);
        if (!c) return null;
        const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
        const W = 264;
        const left = Math.max(10, Math.min(statPop.x - W / 2, vw - W - 10));
        return createPortal(
          <>
            <div ref={statPopRef} style={{ position: "fixed", left, top: statPop.y + 6, width: W, background: P.card, border: `1px solid ${P.cardBorder}`, borderRadius: 12, boxShadow: "0 14px 40px rgba(0,0,0,0.4)", zIndex: 99999, padding: "12px 14px" }}>
              <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase", color: P.textTertiary, fontFamily: FONT, marginBottom: 8 }}>{c.title}</div>
              {c.pillars && c.pillars.map((pl, i) => {
                const col = pl.ok === true ? P.green : pl.ok === null ? P.textTertiary : P.red;
                return (
                  <div key={i} style={{ display: "flex", alignItems: "flex-start", gap: 9, padding: "7px 0", borderTop: i > 0 ? `1px solid ${P.separator}` : "none" }}>
                    <div style={{ width: 18, height: 18, borderRadius: "50%", background: col, color: "#fff", fontSize: 11, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, marginTop: 1 }}>{pl.ok === true ? "✓" : pl.ok === null ? "?" : "✕"}</div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                        <span style={{ fontSize: 13, fontWeight: 600, color: P.text, fontFamily: FONT }}>{pl.label}</span>
                        <span style={{ fontSize: 12, fontWeight: 600, color: col, fontFamily: FONT, whiteSpace: "nowrap" }}>{pl.value}</span>
                      </div>
                      <div style={{ fontSize: 10.5, color: P.textTertiary, fontFamily: FONT, marginTop: 1, lineHeight: 1.3 }}>{pl.note}</div>
                    </div>
                  </div>
                );
              })}
              {!c.pillars && c.rows.map((r, i) => {
                if (r[0] === "__h") return (<div key={i} style={{ fontSize: 10, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase", color: P.blue, fontFamily: FONT, margin: i > 0 ? "9px 0 3px" : "0 0 3px" }}>{r[1]}</div>);
                if (r[0] === "__s") return (<div key={i} style={{ fontSize: 11, color: P.textTertiary, fontFamily: FONT, lineHeight: 1.35, margin: "2px 0 4px" }}>{r[1]}</div>);
                if (r[0] === "__n") return (<div key={i} style={{ fontSize: 11, color: P.orange, fontFamily: FONT, lineHeight: 1.35, marginTop: 6 }}>{r[1]}</div>);
                const isT = r[0] === "__t";
                const label = isT ? r[1] : r[0];
                const val = isT ? r[2] : r[1];
                return (
                  <div key={i} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "5px 0", borderTop: isT ? `1px solid ${P.separator}` : "none", marginTop: isT ? 4 : 0 }}>
                    <span style={{ fontSize: 12.5, color: isT ? P.text : P.textSecondary, fontWeight: isT ? 700 : 500, fontFamily: FONT }}>{label}</span>
                    <span style={{ fontSize: 12.5, color: P.text, fontWeight: isT ? 700 : 600, fontFamily: FONT }}>{val}</span>
                  </div>
                );
              })}
              <div onClick={() => { const sec = c.section; setStatPop(null); if (c.tab && setTab) setTab(c.tab); else if (onJumpToSection && sec) onJumpToSection(sec); else if (setTab) setTab("overview"); }} style={{ marginTop: 8, fontSize: 11, fontWeight: 600, color: P.blue, cursor: "pointer", fontFamily: FONT }}>View details →</div>
            </div>
          </>,
          document.body
        );
      })()}

      {/* The LO-mode Share Link row was folded into Row 1 (breadcrumb slot)
          on 2026-07-07 — it made the fixed header taller than the content
          spacer, so the first element of every tab slid underneath it. */}

      {/* The mobile-only Blueprint↔PricePoint segmented toggle pill row was
          removed (2026-05-03) per Christo. Cross-product navigation is a
          platform-level concern and belongs at the RealStack shell layer
          (or the desktop sidebar switcher), not in Blueprint's sticky
          header. Desktop product switching still works via the sidebar. */}

      {/* ── Mobile tab bar ── */}
      {mobileTabBar}
    </div>
  );
}

/**
 * ScenarioPill — mobile header scenario switcher (2026-09-06).
 *
 * Renders as plain text (no chevron, no tap) for a borrower with a single
 * scenario. Otherwise a glass pill that opens a portal dropdown listing every
 * scenario, with a per-row kebab revealing Rename / Duplicate / Delete inline,
 * and a "+ New scenario" footer. Mirrors the desktop sidebar's scnMenu.
 */
function ScenarioPill({ T, P = null, scenarioName, scenarioList, clientLabel, switchScenario, actions, canEdit, compact = false, shared = null, ariveUrl = "", onSwitchClient = null, nameColor = null }) {
  const [open, setOpen] = useState(false);
  const [menuFor, setMenuFor] = useState(null);      // scenario name with the action strip open
  // Delete takes a second tap, like the sidebar's menu (Chris 2026-12-11). Any
  // other row, or closing the list, lets go of it; a double-tap doesn't count.
  const [armDelete, setArmDelete] = useState(null);
  const armedAt = useRef(0);
  useEffect(() => { setArmDelete(null); }, [menuFor, open]);
  const [editing, setEditing] = useState(null);      // scenario name being renamed
  const [editValue, setEditValue] = useState("");
  const [rect, setRect] = useState(null);
  const btnRef = useRef(null);
  // Blueprints a loan officer shared with this person (phones reach them here).
  const hasShared = (shared?.items || []).some((b) => b?.share_token && b.share_token !== shared.currentToken);
  // A signed-in loan officer gets the client on top and the scenario under it
  // (Chris 2026-12-07: on a phone he couldn't tell whose file he was in, and
  // "Client · Scenario" on one line was cut off before the name). The menu
  // then leads with Switch client, which opens the client search.
  const lo = !!onSwitchClient;
  const interactive = lo || scenarioList.length > 1 || canEdit || hasShared || !!ariveUrl;
  const label = clientLabel ? `${clientLabel} · ${scenarioName || "Scenario 1"}` : (scenarioName || "Scenario 1");
  const openMenu = () => {
    if (!interactive) return;
    if (btnRef.current) setRect(btnRef.current.getBoundingClientRect());
    setMenuFor(null); setEditing(null);
    setOpen(true);
  };
  const close = () => { setOpen(false); setMenuFor(null); setEditing(null); };
  useEscape(open, close);
  const nextName = () => { let n = scenarioList.length + 1; while (scenarioList.includes(`Scenario ${n}`)) n++; return `Scenario ${n}`; };
  const pillStyle = {
    display: "flex", alignItems: "center", gap: lo ? 4 : compact ? 5 : 6, minHeight: compact ? 36 : 32,
    maxWidth: compact ? "100%" : 250, minWidth: 0,
    padding: compact ? (lo ? "4px 7px 4px 11px" : "5px 9px 5px 9px") : "6px 12px 6px 10px", borderRadius: 9999, boxSizing: "border-box",
    background: open ? "rgba(59,107,245,0.15)" : (T.glass || T.pillBg),
    border: `1px solid ${open ? (T.blue || "#3B6BF5") : (T.glassBorder || T.separator)}`,
    color: T.text, fontFamily: FONT, cursor: interactive ? "pointer" : "default",
    WebkitTapHighlightColor: "transparent",
  };
  const nameSpan = lo ? (
    <span style={{ display: "flex", flexDirection: "column", minWidth: 0, lineHeight: 1.15, textAlign: "left" }}>
      <span className="bp-pill-client" style={{ fontSize: 12.5, fontWeight: 700, letterSpacing: "-0.02em", /* a name too long drops its last word whole, never half a word */ whiteSpace: "normal", maxHeight: "1.15em", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0, color: clientLabel ? (nameColor || T.text) : "#F5A524" }}>{clientLabel || "No client"}</span>
      <span style={{ fontSize: 10.5, fontWeight: 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0, color: T.textSecondary }}>{scenarioName || "Scenario 1"}</span>
    </span>
  ) : <span style={{ fontSize: compact ? 12.5 : 13, fontWeight: 700, letterSpacing: "-0.01em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", minWidth: 0 }}>{label}</span>;
  return (
    <>
      {interactive ? (
        <button ref={btnRef} type="button" onClick={open ? close : openMenu} aria-haspopup="listbox" aria-expanded={open} aria-label={lo ? `${clientLabel || "No client open"}, ${scenarioName || "Scenario 1"}. Switch client or scenario` : "Switch scenario"} style={pillStyle}>
          {!lo && <Icon name="copy" size={13} color={T.blue} />}
          {nameSpan}
          <Icon name={open ? "chevron-up" : "chevron-down"} size={lo ? 12 : 14} color={T.textSecondary} style={{ flexShrink: 0 }} />
        </button>
      ) : (
        <div style={pillStyle}><Icon name="copy" size={13} color={T.blue} />{nameSpan}</div>
      )}
      {open && rect && typeof document !== "undefined" && createPortal(
        <>
          <div onClick={close} onWheel={close} style={{ position: "fixed", inset: 0, zIndex: 99998 }} />
          <div role="listbox" style={{ position: "fixed", left: 12, right: 12, top: rect.bottom + 6, maxHeight: "calc(100vh - 160px)", overflowY: "auto", background: (P || T).card, border: `1px solid ${(P || T).cardBorder}`, borderRadius: 16, padding: 8, boxShadow: "0 10px 30px rgba(0,0,0,0.38)", zIndex: 99999, fontFamily: FONT }}>
            {/* Switch client (loan officers): opens the menu with the client
                search, pinned and recent Blueprints at the top. */}
            {lo && (
              <>
                <div style={{ padding: "6px 12px 2px", fontSize: 11, fontWeight: 600, letterSpacing: 0.2, color: (P || T).textTertiary }}>Client</div>
                <div style={{ padding: "0 12px 6px", fontSize: 15, fontWeight: 700, color: clientLabel ? (P || T).text : ((P || T).orange || "#d98a0b"), whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{clientLabel || "No client open"}</div>
                <button type="button" onClick={() => { close(); onSwitchClient(); }}
                  style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", minHeight: 46, padding: "0 12px", background: (P || T).tabActiveBg, border: "none", borderRadius: 10, cursor: "pointer", color: (P || T).blue, fontSize: 13.5, fontWeight: 700, fontFamily: FONT, textAlign: "left" }}>
                  <Icon name="search" size={15} />
                  <span style={{ flex: 1 }}>{clientLabel ? "Switch client" : "Open a client"}</span>
                  <Icon name="chevron-right" size={15} />
                </button>
                <div style={{ height: 1, background: (P || T).separator, margin: "6px 8px 4px" }} />
              </>
            )}
            {/* The client's file in Arive (LO only) — phones have no name in the
                header to tap, so it leads this menu (Chris 2026-11-29). */}
            {ariveUrl && (
              <>
                <a href={ariveUrl} target="_blank" rel="noopener noreferrer" onClick={close}
                  style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 46, padding: "0 12px", borderRadius: 10, textDecoration: "none", color: (P || T).blue, fontSize: 13, fontWeight: 600, fontFamily: FONT }}>
                  <Icon name="external-link" size={15} />
                  <span style={{ flex: 1, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{clientLabel ? `Open ${clientLabel}'s file in Arive` : "Open file in Arive"}</span>
                </a>
                <div style={{ height: 1, background: (P || T).separator, margin: "2px 8px 4px" }} />
              </>
            )}
            <div style={{ display: "flex", alignItems: "center", padding: "6px 12px 8px" }}>
              <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: 0.2, color: (P || T).textTertiary }}>Scenarios</span>
              <span style={{ marginLeft: "auto", fontSize: 11, fontWeight: 500, color: (P || T).textTertiary }}>{scenarioList.length}</span>
            </div>
            {scenarioList.map((name) => {
              const active = name === scenarioName;
              const isEditing = editing === name;
              const strip = menuFor === name && !isEditing;
              return (
                <div key={name}>
                  <div role="option" aria-selected={active}
                    onClick={() => { if (isEditing) return; switchScenario && switchScenario(name); close(); }}
                    style={{ display: "flex", alignItems: "center", gap: 10, padding: "0 4px 0 12px", minHeight: 46, borderRadius: 10, cursor: isEditing ? "default" : "pointer",
                      background: active ? (P || T).tabActiveBg : "transparent", borderLeft: `3px solid ${active ? ((P || T).blue || "#3B6BF5") : "transparent"}` }}>
                    <Icon name="copy" size={15} color={active ? (P || T).blue : (P || T).textSecondary} />
                    {isEditing ? (
                      <input value={editValue} autoFocus onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setEditValue(e.target.value)}
                        onKeyDown={(e) => { if (e.key === "Enter") { const v = editValue.trim(); if (v && v !== name) actions?.rename?.(name, v); setEditing(null); } if (e.key === "Escape") setEditing(null); }}
                        onBlur={() => { const v = editValue.trim(); if (v && v !== name) actions?.rename?.(name, v); setEditing(null); }}
                        style={{ flex: 1, minWidth: 0, background: (P || T).inputBg, border: `1px solid ${(P || T).blue}`, borderRadius: 6, padding: "4px 6px", fontSize: 13, fontWeight: 600, color: (P || T).text, fontFamily: FONT, outline: "none" }} />
                    ) : (
                      <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: active ? 700 : 500, color: active ? (P || T).blue : (P || T).text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{name}</span>
                    )}
                    {canEdit && !isEditing && (
                      <button type="button" aria-label={`Options for ${name}`} onClick={(e) => { e.stopPropagation(); setMenuFor(strip ? null : name); }}
                        style={{ width: 40, height: 40, display: "flex", alignItems: "center", justifyContent: "center", background: "transparent", border: "none", borderRadius: 8, cursor: "pointer", color: strip ? (P || T).blue : (P || T).textSecondary, padding: 0, flexShrink: 0 }}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="12" cy="19" r="1.7"/></svg>
                      </button>
                    )}
                  </div>
                  {strip && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: "4px 8px 8px 40px" }}>
                      {/* actions.canManage(name) === false: a share-link borrower on
                          the LO's scenario — duplicate only (Christo 2026-10-12). */}
                      {[
                        ...(actions?.canManage?.(name) === false ? [] : [["Rename", "edit", () => { setEditing(name); setEditValue(name); setMenuFor(null); }]]),
                        // A typed name can go back to following the loan (Chris 2026-12-04).
                        ...(actions?.canManage?.(name) !== false && actions?.isCustomName?.(name) ? [["Use automatic name", "refresh-cw", () => { actions.autoName(name); close(); }]] : []),
                        ["Duplicate", "copy", () => { actions?.duplicate?.(name); close(); }],
                        ...(actions?.history ? [["History", "history", () => { actions.history(name); close(); }]] : []),
                        ...(scenarioList.length > 1 && actions?.canManage?.(name) !== false ? [armDelete === name
                          ? ["Tap again to delete", "trash", () => { if (Date.now() - armedAt.current <= 400) return; actions?.remove?.(name); close(); }, "armed"]
                          : ["Delete", "trash", () => { armedAt.current = Date.now(); setArmDelete(name); }, "delete"]] : []),
                      ].map(([l, ico, fn, del]) => (
                        <button key={del ? "delete" : l} type="button" onClick={(e) => { e.stopPropagation(); fn(); }}
                          style={{ display: "flex", alignItems: "center", gap: 5, minHeight: 36, padding: "0 12px", borderRadius: 9999, border: `1px solid ${del === "armed" ? (P || T).red : (P || T).cardBorder}`, background: del === "armed" ? (P || T).red : (P || T).pillBg, cursor: "pointer", fontSize: 12, fontWeight: 600, fontFamily: FONT, color: del === "armed" ? "#fff" : del ? (P || T).red : (P || T).text }}>
                          <Icon name={ico} size={13} color={del === "armed" ? "#fff" : del ? (P || T).red : (P || T).textSecondary} />{l}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            {canEdit && actions?.create && (
              <>
                <div style={{ height: 1, background: (P || T).separator, margin: "6px 8px" }} />
                <button type="button" onClick={() => { actions.create(nextName()); close(); }}
                  style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", minHeight: 44, padding: "0 12px", background: "transparent", border: "none", borderRadius: 10, cursor: "pointer", color: (P || T).blue, fontSize: 13, fontWeight: 600, fontFamily: FONT, textAlign: "left" }}>
                  <Icon name="plus" size={15} />New scenario
                </button>
              </>
            )}
            {hasShared && <SharedBlueprints T={P || T} items={shared.items} currentToken={shared.currentToken} onNavigate={close} dividerAbove />}
          </div>
        </>,
        document.body
      )}
    </>
  );
}
