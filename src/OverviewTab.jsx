import { FONT, MONO } from "./lib/fonts.js";
import { canvasCta } from "./lib/onColor.js";
import RefiSteps from "./components/RefiSteps.jsx";
import { REFI_STEPS, REFI_STEP_KEYS } from "./lib/refiSteps.js";
import React, { useState, useEffect, useRef, Suspense } from "react";
import { useSharedOpen } from "./lib/sharedOpen.js";
import { STATE_ABBR } from "./citiesData.js";
import Icon from "./Icon";
import { useShown } from "./components/Motion.jsx";
import LockedSection from "./components/LockedSection";
import FlipWorkup from "./components/FlipWorkup.jsx";
import { SetupContent, IncomeContent, AssetsContent, DebtsContent, ReoContent, AmortContent, SellContent, RentVsBuyContent, InvestContent, CostsContent, CalculatorContent, QualifyContent, TaxContent, Prop19Content, RateLadderContent, VaResidualContent, VaEligibilityContent } from "./content/index.js";


/* ─── Collapsible section wrapper ─── */
// `open` + `onToggle` make it controlled (Quick Start's auto-collapse);
// `collapsedSubtitle` replaces the subtitle only while the section is shut.
// The header is a drawing sheet's title block (Chris 2026-12-06, picked from
// .claude/mockups/section-header-round3.html, option J): open, a navy cap
// ruled into cells (sheet number, title, the action, the chevron); closed, a
// white tile with the same navy block as a tab in its corner and the
// section's `figure` ({ v, u }) on the right. The sheet number is a CSS
// counter (.bp-sec-root), so it follows whatever sections are on the page.
// Styles are under "Section headers" in index.css.
// Sections left off the page for this viewer, by id (a realtor on the guest
// list: lib/guestLevels.js). A function (id) => boolean, or null.
const HiddenSections = React.createContext(null);

function CollapsibleSection({ title, T, defaultOpen = true, children, id, subtitle, collapsedSubtitle, collapsedBelow = null, open: openProp, onToggle, compact = false, headerRight = null, figure = null }) {
  // Folding a section follows the presenter (lib/sharedOpen.js).
  const [openState, setOpenState] = useSharedOpen(id ? `sec.${id}` : null, defaultOpen);
  const open = openProp ?? openState;
  const setOpen = onToggle ?? setOpenState;
  // A jump to this section (phone section sheet, sidebar, or a borrower's
  // screen following the LO into it) opens it if it was folded away.
  const openRef = useRef(open); openRef.current = open;
  const setOpenRef = useRef(setOpen); setOpenRef.current = setOpen;
  useEffect(() => {
    if (!id) return undefined;
    const onShow = (e) => { if (e.detail?.id === id && !openRef.current) setOpenRef.current(true); };
    window.addEventListener("bp:show-section", onShow);
    return () => window.removeEventListener("bp:show-section", onShow);
  }, [id]);
  // ONE line: title, then the summary (collapsed) or explainer subtitle inline
  // to its right (Christo 2026-09-24/25: two-line banners read as too big).
  const inlineText = !open && collapsedSubtitle ? collapsedSubtitle : subtitle;
  // The body fades up a few pixels the first time the section is on screen
  // (Chris 2026-12-05), once per page load. Watched on the wrapper, which is
  // always there; a tall section counts as soon as any of it shows.
  const [riseRef, risen] = useShown(id ? `sec.${id}` : null, 0);
  const bodyClass = `bp-sec-body bp-rise${risen ? " in" : ""}`;
  const hiddenFor = React.useContext(HiddenSections);
  const chev = (
    <svg className="bp-sec-chev" viewBox="0 0 14 14" aria-hidden="true">
      <path d="M3 5l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
  if (id && hiddenFor && hiddenFor(id)) return null;
  return (
    <div id={id} ref={riseRef}>
      <div role="button" tabIndex={0} aria-expanded={open}
        className={`bp-sec-h${open ? " open" : ""}${compact ? " compact" : ""}`}
        onClick={() => setOpen(!open)}
        onKeyDown={e => { if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); setOpen(!open); } }}
        style={{ fontFamily: FONT, "--sec-card": T.card, "--sec-ink": T.text, "--sec-dim": T.textTertiary }}>
        <div className="bp-sec-tab">
          <span className="bp-sec-no" style={{ fontFamily: MONO }} aria-hidden="true"><i>SHEET</i><b /></span>
          <h2 className="bp-sec-title">{title}</h2>
          {open && <span className="bp-sec-fill">{compact ? null : inlineText}</span>}
          {open && headerRight && <span className="bp-sec-cell" onClick={e => e.stopPropagation()}>{headerRight}</span>}
          {/* Closed, the cap is the same navy bar (Chris 2026-12-07: a white
              tile read as a subsection); the figure, action and summary sit
              on its right. */}
          {!open && (
            <div className="bp-sec-right">
              <i aria-hidden="true" />
              {figure && <span className="bp-sec-fig">{figure.v}{figure.u ? <small>{figure.u}</small> : null}</span>}
              {headerRight && <span className="bp-sec-side" onClick={e => e.stopPropagation()}>{headerRight}</span>}
              {inlineText && <span className="bp-sec-sub">{inlineText}</span>}
            </div>
          )}
          <span className="bp-sec-cell">{chev}</span>
        </div>
      </div>
      {open && <div className={bodyClass}>{children}</div>}
      {!open && collapsedBelow}
    </div>
  );
}

// Sections used to be parted by a faint blue rule with 36px around it. Closed
// sections are tiles now and the header carries its own margins, so every gap
// on the page is the same (Quick Start never had a divider after it).
function SectionDivider() {
  return null;
}

/* ═══════════════════════════════════════════════════════════════
   OVERVIEW TAB — Full-page single-scroll view with every tab embedded
   Each section renders the full content component from src/content/
   ═══════════════════════════════════════════════════════════════ */
export default function OverviewTab(props) {
  return (
    <HiddenSections.Provider value={props.hideSection || null}>
      <OverviewTabInner {...props} />
    </HiddenSections.Provider>
  );
}

function OverviewTabInner(props) {
  const {
    T, isDesktop, isRefi, setTab, skillLevel, onToggleSkillLevel,
    scenarioName, scenarioList, switchScenario, onCompare,
    isCloud, auth, isBorrower, borrowerLocks,
    city, propertyState, propertyZip,
    showInvestor, setShowInvestor,
    showRentVsBuy, setShowRentVsBuy,
    showRefi3, renderRefiSummarySection, renderRefi3Section,
    hasSellProperty, setHasSellProperty,
    ownsProperties, setOwnsProperties,
    showProp19, prop19,
    showRateLadder, vaResidualOn, vaEligOn,
    downOptOn, renderDownOptSection, dpaOn, renderDpaSection,
    salesPrice, creditScore, refiCurrentBalance, isTabFieldsComplete,
    blueprintLoaded, activeScenarioId, shareLabel,
  } = props;

  const isGuided = skillLevel === "guided";
  // The DTI section is named for the test the loan qualifies on.
  const qualMethod = props.calc?.qualMethod;
  // Fix & Flip qualifies on the deal: no income, max price, tax savings or
  // 30-year equity to show, and its workup sits where DTI would.
  const flipLoan = qualMethod === "flip";
  const qualTitle = flipLoan ? "Fix & Flip" : qualMethod === "dscr" ? "DSCR" : qualMethod === "assets" ? "Asset Qualifier" : "Debt-to-Income (DTI)";

  // ── Refi steps (Refi Hunter Phase 3, Christo 2026-10-31) ──
  // A refi opens as four steps (Current loan · New loan · Costs · Review &
  // send) under a sticky verdict bar. "Show everything" brings back the single
  // long page, remembered per device. Each step just shows existing sections.
  const [refiShowAll, setRefiShowAll] = useState(() => { try { return localStorage.getItem("bp_refi_show_all") === "1"; } catch { return false; } });
  const setShowAll = (v) => { setRefiShowAll(v); try { localStorage.setItem("bp_refi_show_all", v ? "1" : "0"); } catch { /* storage blocked */ } };
  // Step is per scenario: switching Blueprints starts the next one at step 1.
  // The step lives in MortgageBlueprint (refiStepState) so a trip to the
  // Share tab and back lands on the same step, not step 1 (Chris 2026-12-03).
  const [ownStepState, setOwnStepState] = useState({ id: activeScenarioId, step: 0 });
  const stepState = props.refiStepState || ownStepState;
  const setStepState = props.setRefiStepState || setOwnStepState;
  const refiStep = stepState.id === activeScenarioId ? stepState.step : 0;
  const setRefiStep = (n) => setStepState({ id: activeScenarioId, step: n });
  const stepMode = isRefi && !refiShowAll;
  const onReview = stepMode && REFI_STEP_KEYS[refiStep] === "review";
  const vis = (k) => !stepMode || k === REFI_STEP_KEYS[refiStep] || (k === "more" && REFI_STEP_KEYS[refiStep] === "qualify");
  // Section jumps (sidebar "Jump to", the phone section sheet) can name a
  // section another step holds: switch to that step so the jump lands.
  useEffect(() => {
    if (!stepMode) return undefined;
    const STEP_OF = { "overview-setup": 0, "overview-payment": 1, "overview-costs": 2, "overview-rateladder": 2, "overview-refi3": 4, "overview-refi": 4 };
    const onShow = (e) => {
      const id = e.detail?.id;
      if (!id || !String(id).startsWith("overview-")) return;
      setRefiStep(STEP_OF[id] ?? 3);
    };
    window.addEventListener("bp:show-section", onShow);
    return () => window.removeEventListener("bp:show-section", onShow);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepMode, activeScenarioId]);
  const goStep = (i) => {
    const n = Math.max(0, Math.min(REFI_STEPS.length - 1, i));
    setRefiStep(n);
    props.onRefiStep?.(n);
    try {
      const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
      window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
    } catch { /* old browser: stay put */ }
  };

  // Quick Start opens only when the Blueprint still needs its setup inputs
  // (Christo 2026-09-23, LLM council): a filled Blueprint opens on the payment
  // donut, with Quick Start shrunk to a one-line summary banner. A blank one
  // keeps the form on top so the donut never shows a payment built on default
  // ZIP/FICO. Guided mode always keeps it open (its steps start there), and
  // so does desktop (Christo 2026-10-21): the condensed strip is short enough
  // to leave open, so only phones collapse it.
  // The decision is re-made when the Blueprint loads or the scenario changes,
  // and again when setup flips to complete WITHOUT the user editing this page
  // (a cloud/client load whose data lands after the scenario id). A flip
  // caused by the user typing never collapses the section under the cursor,
  // and a manual open/close sticks until the next scenario.
  const setupFilled = !!isTabFieldsComplete?.("setup");
  // The first time someone opens Blueprint on this device, Quick Start starts
  // open so they see where the inputs live (Christo 2026-11-29); after that,
  // phones fold it as above. Read once per page load, so the whole first
  // session keeps it open (a cloud load landing late can't fold it).
  const firstVisit = useRef(null);
  if (firstVisit.current === null) {
    try { firstVisit.current = !localStorage.getItem("bp_qs_seen"); } catch { firstVisit.current = false; }
  }
  useEffect(() => {
    if (firstVisit.current) { try { localStorage.setItem("bp_qs_seen", "1"); } catch { /* private mode */ } }
  }, []);
  const setupDefaultOpen = isDesktop || isGuided || !setupFilled || firstVisit.current;
  const [setupOpen, setSetupOpen] = useSharedOpen("sec.quickstart", setupDefaultOpen);
  const setupManual = useRef(false);
  const lastEditAt = useRef(0);
  const prevSetupFilled = useRef(setupFilled);
  const markEdit = () => { lastEditAt.current = Date.now(); };
  const toggleSetup = (v) => { setupManual.current = true; setSetupOpen(v); };
  const setupSnapshotKey = `${blueprintLoaded ? 1 : 0}|${activeScenarioId || ""}|${scenarioName || ""}|${isGuided ? 1 : 0}|${isDesktop ? 1 : 0}`;
  useEffect(() => {
    setupManual.current = false;
    setSetupOpen(setupDefaultOpen);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setupSnapshotKey]);
  useEffect(() => {
    const flippedOn = setupFilled && !prevSetupFilled.current;
    prevSetupFilled.current = setupFilled;
    if (flippedOn && !isDesktop && !isGuided && !firstVisit.current && !setupManual.current && Date.now() - lastEditAt.current > 3000) setSetupOpen(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setupFilled]);
  const compactUsd = (v) => v >= 999500 ? `$${parseFloat((v / 1e6).toFixed(2))}M` : `$${Math.round(v / 1000)}K`;
  const setupSummary = [
    isRefi ? "Refinance" : "Purchase",
    // Phones keep the numbers: the one-line banner truncates, and the city
    // pushed price + FICO off the end.
    !isDesktop ? null : city && propertyState ? `${city}, ${STATE_ABBR[propertyState] || propertyState}` : propertyZip,
    isRefi ? (refiCurrentBalance > 0 ? `${compactUsd(refiCurrentBalance)} balance` : null) : (salesPrice > 0 ? compactUsd(salesPrice) : null),
    creditScore > 0 ? `${creditScore} FICO` : null,
    // Loan structure rides in the summary since its card collapses with Quick Start.
    [props.loanType === "Conventional" ? "Conv." : props.loanType, props.term ? `${props.term}-yr` : null].filter(Boolean).join(" ") || null,
  ].filter(Boolean).join(" · ");

  // Collapsed Quick Start on phones (Christo 2026-12-01, mockup A): chips
  // under a plain banner, instead of a summary cut off inside it. Price lives
  // in the top bar, so it isn't repeated here.
  const OCC_SHORT = { "Purchase Primary": "Primary", "Purchase 2nd Home": "2nd home", "Purchase Investment": "Investment", "Refi Rate/Term": "Rate/term", "Refi Cash-Out": "Cash-out", "Refi 2nd Home": "2nd home", "Refi Investment": "Investment" };
  const PROP_SHORT = { "Single Family": "SFR" };
  const setupChips = [
    { k: "tx", v: isRefi ? "Refinance" : "Purchase" },
    (city || propertyZip) && { k: "where", v: city || propertyZip },
    creditScore > 0 && { k: "fico", label: "FICO", v: creditScore },
    (props.loanPurpose || props.propType) && { k: "occ", v: [OCC_SHORT[props.loanPurpose] || props.loanPurpose, PROP_SHORT[props.propType] || props.propType].filter(Boolean).join(" ") },
    props.loanType && { k: "loan", v: [props.loanType === "Conventional" ? "Conv." : props.loanType, props.term ? `${props.term}` : null].filter(Boolean).join(" ") },
  ].filter(Boolean);

  // No paddingTop on the root below: the parent content spacer in
  // MortgageBlueprint.jsx already reserves 98px + env(safe-area-inset-top) to
  // clear the fixed UnifiedHeader. Re-applying the safe-area inset here
  // double-counted it and left a large white gap at the top of the Overview.
  // (Christo 2026-05-27.)
  // What a closed section shows on its tile. Views of figures the Blueprint
  // already has (the top bar reads the same ones); nothing until there is one.
  const c = props.calc || {};
  const money = (n) => props.fmt ? props.fmt(n) : "$" + Math.round(n).toLocaleString();
  const secFig = {
    payment: c.displayPayment > 0 && (isRefi || salesPrice > 0) ? { v: money(c.displayPayment), u: "/mo" } : null,
    costs: !isRefi && salesPrice > 0 && c.cashToClose > 0 ? { v: money(c.cashToClose), u: "to close" } : null,
    debts: c.totalMonthlyDebts > 0 ? { v: money(c.totalMonthlyDebts), u: "/mo" } : null,
    income: c.qualifyingIncome > 0 ? { v: money(c.qualifyingIncome), u: "/mo" } : null,
    dti: qualTitle.startsWith("Debt") && c.qualifyingIncome > 0 ? { v: ((c.yourDTI || 0) * 100).toFixed(2) + "%", u: "DTI" } : null,
    vaelig: !c.vaEnt ? null : c.vaEnt.full ? { v: "Full", u: "no limit" } : c.vaEnt.zeroDownMax != null ? { v: "$0 down to " + money(c.vaEnt.zeroDownMax) } : null,
    // Nothing until there is income; no verdict word without a verdict.
    varesidual: !c.vaRes || !(c.qualifyingIncome > 0) || c.vaRes.verdict.key === "none" ? null
      : { v: money(c.vaRes.residual) + " left", u: { pass: "passes", caution: "check", fail: "short", incomplete: "needs sq ft" }[c.vaRes.verdict.key] || "" },
  };
  // VA Eligibility: a purchase shows it after Add to this Blueprint (it sets
  // the down payment Costs and Assets then read); a cash-out refinance after
  // Pre-Qualified?. Folded to start while the entitlement is full.
  const vaEligSection = vaEligOn && props.calc?.vaEnt ? (
    <>
      <SectionDivider T={T} />
      <CollapsibleSection compact={!isDesktop} title="VA Eligibility" T={T} id="overview-vaelig" heroStyle={true} figure={secFig.vaelig}
        defaultOpen={!props.calc.vaEnt.full} subtitle={isDesktop ? "Entitlement, what it covers with $0 down, and the service check" : null}>
        <VaEligibilityContent {...props} />
      </CollapsibleSection>
    </>
  ) : null;

  // Pre-Qualified?: the five pillars and the house they build, nothing else.
  // A purchase shows it right under Monthly Payment (Chris 2026-12-02, LLM
  // council): the payment first, then the house, so nobody has to scroll past
  // Costs to see it. A refinance keeps it after Costs, where it heads the
  // Qualifying step.
  const preQualSection = (
    <CollapsibleSection compact={!isDesktop} title="Pre-Qualified?" T={T} id="overview-qualification" heroStyle={true}>
      <QualifyContent {...props} part="pillars" />
    </CollapsibleSection>
  );

  return (
    // A visible fallback: null left a blank page for ~5s on slow 3G while the
    // lazy sections loaded right after the consent modal (QA 2026-10-27).
    <Suspense fallback={<div style={{ padding: 40, textAlign: "center", color: T.textTertiary }}>Loading Overview...</div>}>
    {/* Edits anywhere on the page (not the sidebar/header that load other
        Blueprints) mark "the user is typing" for Quick Start's auto-collapse. */}
    <div className="bp-sec-root" onPointerDownCapture={markEdit} onKeyDownCapture={markEdit} style={{ marginTop: 0, paddingTop: 0, paddingBottom: isGuided || props.quickBar ? 220 : 80 }}>
      {/* Top-of-page block removed (Christo 2026-09-23): the "Blueprint ·
          loan #" eyebrow, the mobile city/ZIP line, the inline scenario list +
          Compare chip, and the Synced / Sign-in-to-sync chip. Every piece is
          elsewhere: scenarios in the header dropdown, location in Quick Start,
          Compare in the tab bar, account + sync status in the header. */}

      {/* Guided progress strip — slim, non-floating "Step X of N" indicator.
          Driven by guidedStep computed in MortgageBlueprint (mirrors guideField). */}
      {isGuided && props.guidedStep && (
        <div style={{ display: "flex", alignItems: "center", gap: 10, margin: "4px 0 2px" }}>
          <div style={{ flex: 1, height: 3, background: T.separator, borderRadius: 2, overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${Math.round((props.guidedStep.current / props.guidedStep.total) * 100)}%`, background: props.guidedStep.done ? T.green : T.blue, borderRadius: 2, transition: "width 0.4s ease" }} />
          </div>
          <div style={{ fontFamily: MONO, fontSize: 10.5, letterSpacing: 0.5, color: T.textTertiary, whiteSpace: "nowrap" }}>
            {props.guidedStep.done ? "ALL STEPS DONE" : `STEP ${props.guidedStep.current} OF ${props.guidedStep.total}`} · {props.guidedStep.label.toUpperCase()}
          </div>
        </div>
      )}

      {/* The phone app switcher row (2026-10-01) was removed 2026-11-29
          (Christo: clutter). The header's "Blueprint ▾ 3 apps" menu, the
          bottom bar's PricePoint button and More → More apps cover it. */}

      {stepMode && (
        <RefiSteps would={props.refiWould} T={T} isDesktop={isDesktop} step={refiStep} onStep={goStep} calc={props.calc} fmt={props.fmt} onShowAll={() => setShowAll(true)} />
      )}
      {isRefi && !stepMode && (
        <div style={{ display: "flex", justifyContent: "flex-end", margin: "4px 0 6px" }}>
          <button type="button" onClick={() => { setShowAll(false); goStep(0); }} style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: FONT, fontSize: 12, fontWeight: 600, color: T.blue }}>Use steps</button>
        </div>
      )}

      {/* ═══════════════════════════════════════
          SECTION 1: QUICK START (full Setup tab)
          ═══════════════════════════════════════ */}
      {vis("current") && <CollapsibleSection
        compact={!isDesktop}
        title="Quick Start"
        T={T}
        id="overview-setup"
        open={stepMode ? true : setupOpen}
        onToggle={toggleSetup}
        collapsedSubtitle={isDesktop ? setupSummary : null}
        collapsedBelow={!isDesktop && !stepMode ? (
          <div role="button" tabIndex={0} aria-label="Open Quick Start" onClick={() => toggleSetup(true)}
            onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleSetup(true); } }}
            /* One line on an iPhone (Christo 2026-12-01): one bar with hairline
               dividers instead of five chips (chip edges alone cost ~85px), and
               the place is the item that gives way (ellipsis) when space runs out. */
            style={{ display: "flex", flexWrap: "nowrap", alignItems: "center", margin: "8px 0 10px", padding: "6px 3px", cursor: "pointer", minWidth: 0,
              background: T.card, border: `1px solid ${T.separator}`, borderRadius: 9999, boxShadow: T.cardShadow }}>
            {setupChips.map((c, i) => (
              <span key={c.k} style={{ fontSize: 11, fontWeight: 600, fontFamily: FONT, color: T.text, padding: "0 4px", whiteSpace: "nowrap", lineHeight: "16px",
                borderLeft: i ? `1px solid ${T.separator}` : "none",
                flexShrink: c.k === "where" ? 1 : 0, minWidth: c.k === "where" ? 28 : undefined, overflow: "hidden", textOverflow: "ellipsis" }}>
                {c.label && <span style={{ color: T.textTertiary, fontWeight: 500, marginRight: 3 }}>{c.label}</span>}{c.v}
              </span>
            ))}
          </div>
        ) : null}
        heroStyle={true}
        /* REQUIRED moved up from the card's inner header (Christo 2026-10-21),
           which the condensed Quick Start dropped. Phones: the banner carries
           the Guided switch (it left the card, Christo 2026-12-01) while open,
           and Edit while collapsed. */
        headerRight={isDesktop ? (setupOpen ? (
          <span style={{ fontFamily: MONO, fontSize: 10, fontWeight: 600, letterSpacing: "0.15em", color: "#fff", background: "rgba(255,255,255,0.18)", padding: "3px 8px", borderRadius: 9999 }}>REQUIRED</span>
        ) : null) : (setupOpen || stepMode) ? (onToggleSkillLevel ? (
          <button type="button" aria-pressed={isGuided} title={isGuided ? "Guided mode is on. Tap for Standard." : "Turn on Guided mode: step-by-step help"}
            className={props.skillLevel ? undefined : "pulse-next"}
            onClick={() => onToggleSkillLevel(isGuided ? "standard" : "guided")}
            style={{ display: "inline-flex", alignItems: "center", gap: 4, fontSize: 12, fontWeight: 600, fontFamily: FONT, cursor: "pointer", borderRadius: 9999, padding: "3px 10px", whiteSpace: "nowrap",
              border: "1px solid rgba(255,255,255,0.55)", background: isGuided ? "#fff" : "rgba(255,255,255,0.14)", color: isGuided ? T.banner : "#fff" }}>
            {isGuided && <Icon name="check" size={12} />}Guided
          </button>
        ) : null) : (
          <button type="button" className="bp-sec-act" onClick={() => toggleSetup(true)}>Edit</button>
        )}>
        {/* Phones, purchase: one card (Christo 2026-12-01, mockup A). The
            sections inside draw hairlines instead of card edges. A refi keeps
            its cards: its current-loan walk runs on below Quick Start. */}
        {!isDesktop && !isRefi ? (
          <div style={{ background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 16, boxShadow: T.cardShadow, padding: "12px 14px", marginBottom: 8 }}>
            <SetupContent {...props} hideHero={true} hideModules={true} qsOne={true} />
            <CalculatorContent {...props} loanStructureOnly={true} qsOne={true} />
          </div>
        ) : (<>
          <SetupContent {...props} hideHero={true} hideModules={true} />
          {/* Loan structure: in Quick Start on phones (Christo 2026-10-01: set
              once, tucks away when Quick Start collapses, keeps the phone
              screenshot short); on desktop it heads Monthly Payment instead,
              right above the rate it drives (Christo 2026-10-13). */}
          {!isDesktop && <CalculatorContent {...props} loanStructureOnly={true} />}
        </>)}
      </CollapsibleSection>}

      {/* ═══════════════════════════════════════
          SECTION 2: MONTHLY PAYMENT (Calculator)
          ═══════════════════════════════════════ */}
      {/* A collapsed Quick Start is a one-line header: no divider, so the
          donut section sits right under it. */}
      {/* Desktop: no divider either — the strip card sits right above the
          next banner (Christo 2026-10-21: "eliminate that white space"). */}
      {!stepMode && setupOpen && !isDesktop && <SectionDivider T={T} />}
      {/* Refi reads "New Loan" — this whole section IS the new loan being
          built, and "Monthly Payment" undersold it (Christo 2026-08-04). */}
      {/* Phones: slimmer banners so the screenshot reaches from Quick Start
          through the pillars (Christo 2026-10-01). */}
      {/* Share sits on the donut's banner (Christo 2026-11-01): the payment
          is what gets sent. */}
      {vis("new") && <CollapsibleSection compact={!isDesktop} title={isRefi ? "New Loan" : "Monthly Payment"} T={T} id="overview-payment" heroStyle={true} figure={secFig.payment}
        headerRight={setTab ? (
          <button type="button" className="bp-sec-act" onClick={() => setTab("summary")}>
            <Icon name="share" size={12} />{(isDesktop ? shareLabel : shareLabel?.split(" ")[0]) || "Share"}
          </button>
        ) : null}>
        {isDesktop && <CalculatorContent {...props} loanStructureOnly={true} />}
        {/* A purchase drops the small pillar row: the full Pre-Qualified?
            section is the next thing on the page, and the top bar carries the
            count. A refinance keeps the row (its pillars sit a step away). */}
        <CalculatorContent {...props} loanStructureInQuickStart={true} hidePillarRow={!isRefi} />
      </CollapsibleSection>}

      {/* ═══════════════════════════════════════
          PRE-QUALIFIED? (purchase): right under Monthly Payment.
          ═══════════════════════════════════════ */}
      {!isRefi && <>
        <SectionDivider T={T} />
        {preQualSection}
      </>}


      {/* ═══════════════════════════════════════
          ADD TO THIS BLUEPRINT — the Modules toggles, moved out of Quick
          Start to sit right under the donut (Christo 2026-09-23). Purchase
          only, like the card itself; refi keeps its 3-Point toggle in
          Quick Start.
          ═══════════════════════════════════════ */}
      {!isRefi && (
        <>
          <SectionDivider T={T} />
          <CollapsibleSection compact={!isDesktop} title="Add to this Blueprint" T={T} id="overview-modules" heroStyle={true} subtitle="Turn on the sections that fit this buyer">
            <SetupContent {...props} modulesOnly={true} />
          </CollapsibleSection>
        </>
      )}
      {!isRefi && vaEligSection}

      {/* ═══════════════════════════════════════
          SECTION 2b (REFI): REFI SUMMARY + 3-POINT TEST
          Folded into the one-screen scroll (Christo 7.24). Bodies come from
          MortgageBlueprint's render functions — the SAME JSX the standalone
          routable tabs use, so there's one source of truth.
          ═══════════════════════════════════════ */}
      {/* Review & send opens on the 3-Point Test (Christo 2026-11-24), then
          the summary. In steps the summary folds what the live PDF already
          shows (comparison, payment, cost, cash) behind "Full breakdown". */}
      {isRefi && stepMode && vis("review") && showRefi3 && renderRefi3Section && (
        <CollapsibleSection compact={!isDesktop} title="3-Point Refi Test" T={T} id="overview-refi3" heroStyle={true}>
          {renderRefi3Section()}
        </CollapsibleSection>
      )}
      {isRefi && vis("review") && renderRefiSummarySection && (
        <>
          {(!stepMode || showRefi3) && <SectionDivider T={T} />}
          <CollapsibleSection compact={!isDesktop} title="Refi Summary" T={T} id="overview-refi" heroStyle={true}>
            {renderRefiSummarySection({ compact: stepMode })}
          </CollapsibleSection>
        </>
      )}
      {isRefi && !stepMode && vis("review") && showRefi3 && renderRefi3Section && (
        <>
          <SectionDivider T={T} />
          <CollapsibleSection compact={!isDesktop} title="3-Point Refi Test" T={T} id="overview-refi3" heroStyle={true}>
            {renderRefi3Section()}
          </CollapsibleSection>
        </>
      )}

      {/* ═══════════════════════════════════════
          SECTION 3: CASH TO CLOSE (Costs)
          ═══════════════════════════════════════ */}
      {vis("costs") && <>
        {!stepMode && <SectionDivider T={T} />}
        <CollapsibleSection compact={!isDesktop} title={isRefi ? "Estimated Refi Costs" : "Costs"} T={T} id="overview-costs" heroStyle={true} figure={secFig.costs}>
          <CostsContent {...props} />
        </CollapsibleSection>
      </>}

      {/* Down Payment Assistance (Chris 2026-12-16): CalHFA on a California
          purchase, turned on from Add to this Blueprint. After Costs: the
          help is a credit toward closing. */}
      {dpaOn && !isRefi && !flipLoan && vis("costs") && renderDpaSection && (
        <>
          <SectionDivider T={T} />
          <CollapsibleSection compact={!isDesktop} title="Down Payment Assistance" T={T} id="overview-dpa" heroStyle={true} subtitle={isDesktop ? (props.loanType === "VA" ? "CalHFA's MyHome on a VA loan" : "CalHFA's MyHome, ZIP and MyAccess") : null}>
            {renderDpaSection()}
          </CollapsibleSection>
        </>
      )}

      {/* ═══════════════════════════════════════
          RATE & POINTS BREAKEVEN (module, 2026-09-11)
          ═══════════════════════════════════════ */}
      {showRateLadder && vis("costs") && !flipLoan && (
        <>
          <SectionDivider T={T} />
          <CollapsibleSection compact={!isDesktop} title="Rate & Points Breakeven" T={T} id="overview-rateladder" heroStyle={true} subtitle="Buy the rate down, take a credit, or stay at par">
            <RateLadderContent {...props} />
          </CollapsibleSection>
        </>
      )}

      {/* Step navigation (refi steps only). */}
      {stepMode && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginTop: 18 }}>
          {refiStep > 0 ? (
            <button type="button" onClick={() => goStep(refiStep - 1)} style={{ padding: "10px 18px", borderRadius: 9999, border: `1px solid ${T.separator}`, background: T.card, color: T.text, fontSize: 14, fontWeight: 600, cursor: "pointer", fontFamily: FONT }}>← {REFI_STEPS[refiStep - 1]}</button>
          ) : <span />}
          {refiStep < REFI_STEPS.length - 1 && (
            <button type="button" onClick={() => goStep(refiStep + 1)} className={canvasCta(T).className} style={{ padding: "10px 22px", borderRadius: 9999, fontSize: 14, fontWeight: 700, cursor: "pointer", fontFamily: FONT, boxShadow: `0 4px 16px ${T.blue}30`, ...canvasCta(T).style }}>Next: {REFI_STEPS[refiStep + 1]} →</button>
          )}
        </div>
      )}

      {vis("more") && <>
      {/* ═══════════════════════════════════════
          SECTION 4 (REFI): PRE-QUALIFIED? after Costs, heading the Qualifying
          step. A purchase renders it right under Monthly Payment instead. The
          sections after it fill the pillars in; DTI and What Can I Qualify
          For? are their own sections after Income.
          ═══════════════════════════════════════ */}
      {isRefi && <>
        {!stepMode && <SectionDivider T={T} />}
        {preQualSection}
        {vaEligSection}
      </>}

      {/* ═══════════════════════════════════════
          SECTION 5: ASSETS
          ═══════════════════════════════════════ */}
      <SectionDivider T={T} />
      <CollapsibleSection compact={!isDesktop} title="Assets" T={T} id="overview-assets" heroStyle={true}>
        <LockedSection locked={!!borrowerLocks?.assets} T={T} label="Assets"><AssetsContent {...props} /></LockedSection>
      </CollapsibleSection>

      {/* ═══════════════════════════════════════
          SECTION 5: CREDIT, then DEBTS (split 2026-11-30)
          ═══════════════════════════════════════ */}
      <SectionDivider T={T} />
      <CollapsibleSection compact={!isDesktop} title="Credit" T={T} id="overview-credit" heroStyle={true}>
        <LockedSection locked={!!borrowerLocks?.debts} T={T} label="Credit"><DebtsContent {...props} part="credit" /></LockedSection>
      </CollapsibleSection>

      <SectionDivider T={T} />
      <CollapsibleSection compact={!isDesktop} title="Debts" T={T} id="overview-debts" heroStyle={true} figure={secFig.debts}>
        <LockedSection locked={!!borrowerLocks?.debts} T={T} label="Debts"><DebtsContent {...props} part="debts" /></LockedSection>
      </CollapsibleSection>

      {/* ═══════════════════════════════════════
          SECTION 6: REAL ESTATE OWNED (only when ownsProperties is on)
          ═══════════════════════════════════════ */}
      {ownsProperties && (<>
        <SectionDivider T={T} />
        <CollapsibleSection compact={!isDesktop} title="Real Estate Owned (REO)" T={T} id="overview-reo" heroStyle={true}>
          <ReoContent {...props} hideHero={true} />
        </CollapsibleSection>
      </>)}

      {/* ═══════════════════════════════════════
          SELLER NET: right after REO (Chris 2026-12-02), on as soon as a
          home is being sold: picked under REO's "Planning to sell a
          property?" or switched on with "Selling a home too?". It is the only
          Seller Net on the page: REO used to draw a second one inside its
          card. No sale price needed to show it: manual entry starts blank.
          ═══════════════════════════════════════ */}
      {hasSellProperty && (
        <>
          <SectionDivider T={T} />
          <CollapsibleSection compact={!isDesktop} title="Seller Net" T={T} id="overview-seller" heroStyle={true}>
            <SellContent {...props} />
          </CollapsibleSection>
        </>
      )}

      {/* ═══════════════════════════════════════
          SECTION 7: INCOME — sits after Debts/REO so the guided pulse
          flows straight down (assets → debts → REO → income)
          ═══════════════════════════════════════ */}
      {!flipLoan && <>
      <SectionDivider T={T} />
      <CollapsibleSection compact={!isDesktop} title="Income" T={T} id="overview-income" heroStyle={true} figure={secFig.income}>
        <LockedSection locked={!!borrowerLocks?.incomes} T={T} label="Income"><IncomeContent {...props} /></LockedSection>
      </CollapsibleSection>
      </>}

      {/* ═══════════════════════════════════════
          VA RESIDUAL INCOME (VA loans, module on — 2026-09-13)
          ═══════════════════════════════════════ */}
      {vaResidualOn && (
        <>
          <SectionDivider T={T} />
          <CollapsibleSection compact={!isDesktop} title="VA Residual Income" T={T} id="overview-varesidual" heroStyle={true} figure={secFig.varesidual} subtitle={isDesktop ? "What is left each month for the family, against the VA table" : null}>
            <VaResidualContent {...props} />
          </CollapsibleSection>
        </>
      )}

      {/* ═══════════════════════════════════════
          DEBT-TO-INCOME, its own section (Chris 2026-12-02). DSCR and Asset
          Qualifier loans show the test they qualify on instead.
          ═══════════════════════════════════════ */}
      <SectionDivider T={T} />
      <CollapsibleSection compact={!isDesktop} title={qualTitle} T={T} id="overview-dti" heroStyle={true} figure={secFig.dti}
        subtitle={flipLoan && isDesktop ? "Sized on the deal: cost, after-repair value and the as-is limit" : null}>
        {!flipLoan ? <QualifyContent {...props} part="dti" />
          : props.flipInSide ? (
            // Desktop: the workup lives in Side Notes, beside the numbers.
            <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 12, padding: "14px 16px", fontFamily: FONT }}>
              <div style={{ flex: 1, minWidth: 220, fontSize: 13.5, color: T.textSecondary, lineHeight: 1.45 }}>
                {props.calc.flip?.sizing
                  ? <><strong style={{ color: T.text }}>{`$${Math.round(props.calc.flip.sizing.loan).toLocaleString("en-US")} loan`}</strong>{`, $${Math.round(props.calc.flip.sizing.advance).toLocaleString("en-US")} at closing and $${Math.round(props.calc.flip.sizing.holdback).toLocaleString("en-US")} in rehab draws. `}The full workup (limits, cash needed, profit on a sale) is in Side Notes.</>
                  : "Enter the rehab budget and after-repair value in the Fix & Flip workup, in Side Notes, to size the loan."}
              </div>
              <button type="button" onClick={props.openSideNotes}
                style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 16px", borderRadius: 9999, border: "none", background: T.cta || T.blue, color: "#fff", fontFamily: FONT, fontSize: 13, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" }}>
                <Icon name="clipboard" size={13} />Open the workup
              </button>
              {props.openFlipDeal && (
                <button type="button" onClick={props.openFlipDeal}
                  style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 16px", borderRadius: 9999, border: `1px solid ${T.inputBorder}`, background: "transparent", color: T.blue, fontFamily: FONT, fontSize: 13, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" }}>
                  Flip Deal tab
                </button>
              )}
            </div>
          ) : (
            <div style={{ background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 12, overflow: "hidden" }}>
              {props.openFlipDeal && (
                <button type="button" onClick={props.openFlipDeal}
                  style={{ display: "block", width: "100%", textAlign: "left", padding: "10px 14px", border: "none", borderBottom: `1px solid ${T.separator}`, background: "transparent", color: T.blue, fontFamily: FONT, fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
                  Open the Flip Deal tab: the lender intake and email
                </button>
              )}
              <FlipWorkup T={T} flipCalc={props.calc.flip} flip={props.flip} setFlip={props.flipReadOnly ? null : props.setFlip} readOnly={!!props.flipReadOnly}
                price={salesPrice} rate={props.rate} cashToClose={props.calc.cashToClose || 0} assetsOnFile={props.calc.totalAssetValue || 0} propertyState={propertyState} />
            </div>
          )}
      </CollapsibleSection>

      {/* ═══════════════════════════════════════
          WHAT CAN I QUALIFY FOR? Purchase only: the max-price solver, beside
          pre-qualified vs pre-approved.
          ═══════════════════════════════════════ */}
      {!isRefi && !flipLoan && (
        <>
          <SectionDivider T={T} />
          <CollapsibleSection compact={!isDesktop} title="What Can I Qualify For?" T={T} id="overview-afford" heroStyle={true} subtitle={isDesktop ? "Your max purchase price: cash to close, max DTI, loan limits and minimum down" : null}>
            <QualifyContent {...props} part="afford" />
          </CollapsibleSection>
        </>
      )}

      {/* ═══════════════════════════════════════
          SECTION 9: TAX SAVINGS. On a purchase, owning against renting (or
          against the home owned today). On a refinance of a primary home it
          is "Tax Impact": the current loan's write-offs against the new
          loan's (Chris 2026-12-06; it was purchase only from 7.24, when the
          only story it could tell was the renter's).
          ═══════════════════════════════════════ */}
      {(isRefi ? !!props.calc.refiTax : true) && !flipLoan && (
        <>
          <SectionDivider T={T} />
          <CollapsibleSection compact={!isDesktop} title={isRefi ? "Tax Impact" : "Tax Savings"} T={T} id="overview-tax" heroStyle={true}>
            <TaxContent {...props} />
          </CollapsibleSection>
        </>
      )}

      {/* ═══════════════════════════════════════
          SECTION 10: EQUITY (Amortization)
          ═══════════════════════════════════════ */}
      {!flipLoan && <>
      <SectionDivider T={T} />
      <CollapsibleSection compact={!isDesktop} title="Equity" T={T} id="overview-equity" heroStyle={true}>
        <AmortContent {...props} />
      </CollapsibleSection>
      </>}

      {/* Down Payment Optimizer (Chris 2026-12-06): put it down, or keep it
          invested. Purchases; turned on from Add to this Blueprint or the
          link under the price card. */}
      {downOptOn && !isRefi && !flipLoan && renderDownOptSection && (
        <>
          <SectionDivider T={T} />
          <CollapsibleSection compact={!isDesktop} title="Down Payment Optimizer" T={T} id="overview-downopt" heroStyle={true} subtitle="Put it down, or keep it invested">
            {renderDownOptSection()}
          </CollapsibleSection>
        </>
      )}

      {/* ═══════════════════════════════════════
          SECTION 11: RENT VS BUY (conditional)
          ═══════════════════════════════════════ */}
      {showRentVsBuy && !isRefi && !flipLoan && (
        <>
          <SectionDivider T={T} />
          <CollapsibleSection compact={!isDesktop} title="Rent vs Buy" T={T} id="overview-rentvbuy" heroStyle={true}>
            <RentVsBuyContent {...props} />
          </CollapsibleSection>
        </>
      )}

      {/* ═══════════════════════════════════════
          SECTION 12: INVESTOR (conditional)
          ═══════════════════════════════════════ */}
      {showInvestor && (
        <>
          <SectionDivider T={T} />
          <CollapsibleSection compact={!isDesktop} title="Investor" T={T} id="overview-investor" heroStyle={true}>
            <InvestContent {...props} />
          </CollapsibleSection>
        </>
      )}

      {/* ═══════════════════════════════════════
          SECTION 14: PROP 19 TAX XFER (CA only)
          ═══════════════════════════════════════ */}
      {showProp19 && propertyState === "California" && !isRefi && prop19 && (
        <>
          <SectionDivider T={T} />
          <CollapsibleSection compact={!isDesktop} title="Prop 19 Tax Xfer" T={T} id="overview-prop19" heroStyle={true}>
            <Prop19Content {...props} />
          </CollapsibleSection>
        </>
      )}

      </>}

      {/* ═══════════════════════════════════════
          BOTTOM CTA — Share + mode switch
          ═══════════════════════════════════════ */}
      <div style={{ marginTop: 32, textAlign: "center", paddingBottom: 40 }}>
        {/* Review & send already ends on the send composer (Chris 2026-12-03),
            so the big Share button would be a second way to send the same
            thing. A quiet link keeps the Share tab one tap away. */}
        {onReview ? (
          <button type="button" onClick={() => setTab("summary")} style={{ background: "none", border: "none", padding: "6px 10px", cursor: "pointer", fontFamily: FONT, fontSize: 13, fontWeight: 600, color: T.onColor ? "#fff" : T.blue }}>
            {isCloud && !isBorrower ? "Share the live Blueprint or manage who has access →" : "More ways to share →"}
          </button>
        ) : <>
        <button onClick={() => setTab("summary")} className={canvasCta(T).className} style={{
          padding: "14px 28px",
          borderRadius: 99,
          fontSize: 15,
          fontWeight: 700,
          cursor: "pointer",
          fontFamily: FONT,
          boxShadow: `0 4px 16px ${T.blue}30`,
          ...canvasCta(T).style,
        }}>
          Share This Blueprint →
        </button>
        <div style={{ fontSize: 12, color: T.textTertiary, marginTop: 8 }}>
          {isCloud && !isBorrower ? "Email a branded summary to your client or realtor" : "Email or save a PDF of your numbers"}
        </div>
        </>}
        {onToggleSkillLevel && (
          <div style={{ marginTop: 24, paddingTop: 24, borderTop: `1px solid ${T.separator}` }}>
            <button onClick={onToggleSkillLevel} style={{
              padding: "10px 20px",
              background: "transparent",
              border: `1px solid ${T.separator}`,
              borderRadius: 99,
              color: T.textSecondary,
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
              fontFamily: FONT,
              transition: "all 0.2s",
            }}>
              {isGuided ? "Switch to Standard Mode →" : "Switch to Guided Mode →"}
            </button>
            <div style={{ fontSize: 11, color: T.textTertiary, marginTop: 6 }}>
              {isGuided
                ? "Unlock all tabs and sections for full control"
                : "Step-by-step walkthrough for first-time homebuyers"
              }
            </div>
          </div>
        )}
      </div>
    </div>
    </Suspense>
  );
}
