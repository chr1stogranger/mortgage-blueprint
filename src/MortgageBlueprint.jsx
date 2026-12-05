import { getUwmPmiRate } from "./lib/uwmPmi.js";
import { FONT, MONO } from "./lib/fonts.js";
import RefiSteps from "./components/RefiSteps.jsx";
import { REFI_STEPS } from "./lib/refiSteps.js";
import { initialThemeMode } from './lib/themeMode.js';
import { todayLocal } from "./lib/today.js";
import { fmtPhone } from "./lib/phone.js";
import { loanLockStep, unevenPct } from "./lib/loanLock.js";
import { autoScenarioName, isAutoScenarioName, uniqueScenarioName } from "./lib/scenarioName.js";
import AppBackground from "./components/AppBackground.jsx";
import BackgroundPicker from "./components/BackgroundPicker.jsx";
import EmbedPanelControls from "./components/EmbedPanelControls.jsx";
import { EMBED, OPS_ORIGIN, postToHost } from "./lib/embed.js";
import { quickStartEligible, quickStartField, quickStartLadder, quickStartSeen, markQuickStartSeen, QUICK_CARRY_KEYS } from "./lib/quickStart.js";
import { logUiEvent } from "./lib/uiEvent.js";
import { SIDEBAR_W, clampSidebarW } from "./lib/layout.js";
import { backgroundById, readBgChoice, BG_CHOICE_KEY } from "./lib/backgrounds.js";
import RateLadderSummary from "./components/RateLadderSummary.jsx";
import { buildLadderView, ladderPdfData } from "./lib/rateLadder.js";
import { computeRentVsBuy } from "./lib/rentVsBuy.js";
import { STATE_PROPERTY_TAX_RATES, getAutoTaxRate } from "./data/propertyTax.js";
import { fixedAssessmentEstimate, CA_FIXED_ASSESSMENT_DEFAULT } from "./data/caFixedAssessments.js";
import VaResidualSummary from "./components/VaResidualSummary.jsx";
import { DEFAULT_VA_RESIDUAL, buildVaResidualView, vaResidualPdfData } from "./lib/vaResidual.js";
import React, { useState, useMemo, useRef, useEffect, useCallback, useId, Suspense } from "react";
import { SharedOpenContext, sharedOpenValue } from "./lib/sharedOpen.js";
import { lazyWithRetry } from "./lib/lazyWithRetry.js";
import { CA_CITY_TAX_RATES, CA_CITY_NAMES, STATE_CITIES } from "./citiesData.js";
// THE FINANCIAL ENGINE — all money formulas live in lib/finance.js (audit M-1).
// Pure, unit-tested (src/lib/finance.test.js). Change formulas THERE, not here.
import {
 calcPI, calcBalance, balanceAfter, calcAPR, calcTempBuydown, computeLTV, computeDTI,
 getPMIRate, getFHAMipRate, vaFundingFeeRate, incomeRowMonthly, incomeMethodOf, progressiveTax,
 computeTaxSavings, computeRentalTaxEffect, computePassiveLossAllowance, buildAmortization, computeProp19,
 VA_FUNDING_FEES, FED_BRACKETS, FED_STD_DEDUCTION, STATE_TAX, STATE_NAMES, stateGainTax, stateGainBreakNote, shortTermGainFedTax, longTermGainFedTax, gainNIIT,
} from "./lib/finance.js";
import SendWorksheetModal, { downloadWorksheetPdf, renderWorksheetBlob, BorrowerSendModal } from "./components/SendWorksheetModal.jsx";
import SendBlueprintModal from "./components/SendBlueprintModal.jsx";
import RefiSendComposer from "./components/RefiSendComposer.jsx";
import RefiVerdict from "./components/RefiVerdict.jsx";
import { refiEmailFigures, purchaseEmailFigures } from "./lib/refiEmail.js";
import { firstNameOf } from "./lib/blueprintEmail.js";
import PlacesAddressInput, { STATE_MAP } from "./components/AddressAutocomplete.jsx";
import ListingBanner, { ListingNotice } from "./components/ListingBanner.jsx";
import { readListingToken, listingScenarioPlans } from "./lib/listingPrefill.js";
import { readPendingFlyer, setPendingFlyer, clearPendingFlyer, readFlyerParam, flyerOfListing, flyerScenarioPayload } from "./lib/flyerLead.js";
import { rememberMine } from "./lib/myBlueprint.js";
import { readPlanToken, planToPrefill, planScenarioName, planLanding, planClientLabel, planLicensed } from "./lib/planPrefill.js";
import { readPlaceParams, placeToPrefill, placeScenarioName, placeNoteText, PLACE_PARAMS } from "./lib/placePrefill.js";
import { liveRateFor } from "./lib/liveRates.js";
import { clampAdj, withAdj, adjKey, adjsFromState } from "./lib/rateAdj.js";
import { maxDtiOverrideFor } from "./lib/affordability.js";
import { evaluateAssetPrograms, summarizeAssetPrograms, repayPillar, computeDscr, computeHelocPayments, computePiggyback, computeStandaloneLine, DSCR_RULES, HELOC_RULES, AQ_MIN_FICO } from "./lib/nonQm.js";
import { TRANSFER_TAX_CITIES, TT_CITY_NAMES, getTTCitiesForState, getTTForCity, countyTTRateFor } from "./data/transferTax.js";
import { VARIABLE_PAY_TYPES, buildCalcSummary as buildCalcSummaryFromState } from "./lib/calcSummary.js";
import { quickIncomeMonthly, miModeFor, borrowCostSeries, refiNetSavingsSeries } from "./lib/compareMetrics.js";
import { gmailSendAvailable, warmGmailToken } from "./lib/gmailAuth.js";
import { DARK, LIGHT, tintOver, isTranslucentColor, themeFor, readBrand, BRAND_KEY, PLAID_EDGE } from "./lib/theme.js";
import { canvasCta, canvasGhost, washOn } from "./lib/onColor.js";
import { normalizeArivePrefill } from "./lib/arivePrefill.js";
import { useBlueprintAuth } from "./BlueprintAuth";
import { DEFAULT_APPLY_URL, getApplyUrl, applyHref } from "./lib/applyUrl.js";
import { readLoCode, identityFromLoCard } from "./lib/loLink.js";
import Icon from "./Icon";
import { CA_TAX_HUB_URL } from "./lib/seoPaths.js";
import TaxSitePanel, { TAX_PANEL_MIN_W, TAX_PANEL_MAX_W, canFrameTaxSite, openTaxSitePanel } from "./components/TaxSitePanel.jsx";
import SideNotesPanel, { SIDE_PANEL_MIN_W, SIDE_PANEL_MAX_W, SIDE_PANEL_W_KEY } from "./components/SideNotesPanel.jsx";
import { isAio, normalizeAio, aioRate, aioCompare, aioMaxLtv, AIO_RULES } from "./lib/aio.js";
import { normalizeSaleAfter, afterSale, oldHomePayment, saleAfterApplies } from "./lib/afterSale.js";
import { FLIP, isFlip, FLIP_MIN_FICO, normalizeFlip, flipSizing, flipInterest, flipCash, flipExit } from "./lib/flip.js";
import { nextNewKeys, seenKey, NEW_SETTLE_MS } from "./lib/newTabs.js";
import { useHomeInsurance } from "./lib/useHomeInsurance.js";
import { useTaxBill } from "./lib/useTaxBill.js";
import { billNoteText, upsertBillNote, revertBillNote } from "./lib/taxBill.js";
import { SIDE_NOTES_DEFAULTS, normalizeSideNotes, escrowSchedule, supplementalEstimate, keyDates, pmiByDown, pmiDropOff } from "./lib/sideNotes.js";
import MobileTabBar, { MOBILE_TAB_BAR_HEIGHT, useKeyboardOpen } from "./components/MobileTabBar.jsx";
import { logTeamTap, setTeamTapContext } from "./lib/teamTap.js";
import { teamPeople, TeamSidebarBlock, TeamRail, TeamStrip, TeamSheetBody, TEAM_STRIP_HEIGHT } from "./components/TeamContact.jsx";
import { Capacitor } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import { apiUrl, WEB_ORIGIN } from "./apiBase";
// ── Self-healing lazy loader (stale-deploy recovery) ──
// After a new Vercel deploy, the old hashed chunk (e.g. PricePoint-DAN2Y8cR.js)
// is replaced by a new hash and the old file 404s. A tab still running the
// PREVIOUS build asks for the dead chunk the moment you open that route, which
// surfaced as the "Something went wrong / Failed to fetch dynamically imported
// module" screen. lazyWithRetry catches that specific failure and reloads ONCE
// to pull the fresh index.html + current chunk hashes. A sessionStorage flag
// prevents an infinite reload loop; a successful load clears the flag so a
// future deploy can self-heal too.
// lazyWithRetry lives in ./lib/lazyWithRetry.js so content/index.js can share it.

// Lazy load heavy components for faster initial page load
const PricePoint = lazyWithRetry(() => import("./PricePoint"));
const Markets = lazyWithRetry(() => import("./Markets"));
const WorkspaceView = lazyWithRetry(() => import("./WorkspaceView"));
const BlueprintPane = lazyWithRetry(() => import("./BlueprintPane"));
const SellerNetPane = lazyWithRetry(() => import("./SellerNetPane"));
const OverviewTab = lazyWithRetry(() => import("./OverviewTab"));
const BottomSheet = lazyWithRetry(() => import("./BottomSheet"));
const VersionHistorySheet = lazyWithRetry(() => import("./components/VersionHistorySheet.jsx"));
const LoPipelinePanel = lazyWithRetry(() => import("./components/LoPipelinePanel"));
const ChangesTab = lazyWithRetry(() => import("./components/ChangesTab"));
const IncomeSheet = lazyWithRetry(() => import("./IncomeSheet"));
const DebtsSheet = lazyWithRetry(() => import("./DebtsSheet"));
const AssetsSheet = lazyWithRetry(() => import("./AssetsSheet"));
import { miRemoval } from "./lib/miRemoval.js";
import { SetupContent, IncomeContent, AssetsContent, DebtsContent, ReoContent, AmortContent, SellContent, RentVsBuyContent, InvestContent, CostsContent, CalculatorContent, QualifyContent, TaxContent, Prop19Content, TeamContent, CompareContent, FlipDealContent, AioContent } from "./content/index.js";
import MyHomeTab from "./components/MyHomeTab";
import LoanTimelineTab, { LoanTimelineChip, readLiveLoan } from "./components/LoanTimelineTab";
import NotesTab, { useScenarioNotes } from "./components/NotesTab.jsx";
import UnifiedHeader from "./UnifiedHeader";
import RefiPdfPagesPreview from "./components/RefiPdfPagesPreview";
import StatementIntake from "./components/StatementIntake.jsx";
import ArmViewToggle from "./components/ArmViewToggle.jsx";
import { syncSubjectLiens, isRefiSubjectLien, isSubjectReo } from "./lib/subjectLiens.js";
import { reoDti, reoNetsRent } from "./lib/reoDti.js";
import { reoIsSellersHome } from "./lib/sellFromReo.js";
import { armWorstCase, DEFAULT_ARM_CAPS } from "./lib/armWorstCase.js";
import { cleanHunterKey, refiPrefillFromHandoff, canMarkOfferSent, estimateCurrentMi } from "./lib/refiHandoff.js";
import { WorkspaceProvider, useWorkspace, WORKSPACE_MODES } from "./WorkspaceContext";
import {
  fetchBorrowers, fetchBorrowerById, createBorrower, updateBorrower, deleteBorrower, findBorrowersByEmail,
  fetchRecentScenarios,
  fetchScenarios as apiFetchScenarios, createScenario as apiCreateScenario,
  updateScenario as apiUpdateScenario, deleteScenarioAPI,
  fetchBorrowerPrefill,
  searchAriveLoans, fetchAriveImport, fetchAriveUrlFor, fetchOpsContacts, fetchArivePendingImports, claimArivePendingImport, finishArivePendingImport, fetchRefiHandoff, markRefiOfferSent, fetchDealTeam, saveDealTeam,
  listStatements, signStatementUpload, putStatementToSignedUrl,
  fetchStatementDoc, deleteStatementDoc, extractStatements,
  fetchSharedData, fetchSharedTeamPhotos, fetchLoPhoto, fetchListing, fetchListingPhotos, fetchLoCard, fetchPlan,
  saveSharedScenario, renameSharedScenario, deleteSharedScenario, reorderSharedScenarios,
} from "./api";
import { fetchScenarioRow, subscribeToBorrowerScenarios, saveScenarioVersion } from "./lib/supabaseClient";
import { whenLabel } from "./lib/whenLabel.js";
import useBlueprintSync, { changedKeys } from "./hooks/useBlueprintSync";
import PresenceBar from "./components/PresenceBar";
import LivePresenceLayer from "./components/LivePresenceLayer";
import LiveCursorLayer from "./components/LiveCursorLayer";
import { presenceRoot, findByKey, outlineBoxFor, scrollAnchor } from "./lib/fieldPresence";
import LockControls from "./components/LockControls";
import SharedBlueprints from './components/SharedBlueprints';
import ShareAccessCard from "./components/ShareAccessCard";
import LockedSection from "./components/LockedSection";
import VersionTimeline from "./components/VersionTimeline";
import useVersionHistory from "./hooks/useVersionHistory";
import BorrowerPicker from "./components/BorrowerPicker";
import ImportAriveModal from "./components/ImportAriveModal";
import CreateClientModal from "./components/CreateClientModal";
import Mismo34ImportModal from "./components/Mismo34ImportModal";
import SidebarSwitcher from "./components/SidebarSwitcher";
import useBlueprintShelf from "./hooks/useBlueprintShelf";
import useAccount from "./hooks/useAccount";
import useSelfCloudSync from "./hooks/useSelfCloudSync";
import AccountSheet from "./components/AccountSheet";
import ShellAccount from "./components/ShellAccount";
import CloudMergeSheet from "./components/CloudMergeSheet";
import { getCountyLimits, LIMIT_YEAR, CONF_BASELINE } from "./data/loanLimits.js";
import { FHA_LIMITS } from "./data/fhaLimits.js";
import { getCountyAmi, AMI_YEAR } from "./data/countyAmi.js";
import { createPortal } from "react-dom";
import { DOCK_Z, DOCK_LAYER_ID } from "./lib/layers.js";
import { lookupTitleEscrow } from "./data/titleEscrowFees.js";
import { FEE_KEYS, readFeeDefaults, writeFeeDefaults, normalizeSheet, feesMatchSheet, sheetFromScenario, readSyncMarker, writeSyncMarker, reconcileFeeDefaults, fetchAccountFeeDefaults, pushAccountFeeDefaults } from "./lib/feeDefaults.js";
import FeeDefaultsEditor from "./components/FeeDefaultsEditor.jsx";
import { syncNativeStatusBar } from "./lib/nativeStatusBar.js";
import useEscape from "./hooks/useEscape.js";
import { householdRate } from "./lib/householdRate.js";
// ═══ REALTOR PARTNER DIRECTORY ═══
// To add a new realtor: copy a block, change the fields, deploy. That's it.
const REALTOR_PARTNERS = {
 brandonlau: {
  name: "Brandon Lau",
  title: "Realtor",
  brokerage: "Compass",
  phone: "(415) 555-0100",
  email: "brandon@example.com",
  dre: "0XXXXXXX",
  photo: "",
  farmZip: "94122",
  bio: "San Francisco specialist: Sunset, Richmond, & Parkside",
 },
 // ── Add new realtors below ──
 // janedoe: {
 //  name: "Jane Doe",
 //  title: "Realtor",
 //  brokerage: "Keller Williams",
 //  phone: "(510) 555-0200",
 //  email: "jane@example.com",
 //  dre: "0XXXXXXX",
 //  photo: "",
 //  farmZip: "94501",
 //  bio: "East Bay expert — Oakland, Berkeley, Alameda",
 // },
};
// CA city tax rates and city names now imported from citiesData.js
// CITY_TAX_RATES alias for backward compatibility
const CITY_TAX_RATES = CA_CITY_TAX_RATES;
const CITY_NAMES = CA_CITY_NAMES;
// What a client is sent: the sign-in page. Signing in opens the Blueprint
// shared with their email (lib/myBlueprint.js); there is no per-file link.
const OPEN_URL = `${WEB_ORIGIN}?open=1`;
// STATE_PROPERTY_TAX_RATES + getAutoTaxRate live in data/propertyTax.js (shared with the MCP server).
const STATE_NAMES_PROP = Object.keys(STATE_PROPERTY_TAX_RATES).sort();
// ZIP → "City:County" for California (Bay Area + key metros). Parsed at lookup.
const ZIP_DATA = {"94501":"Alameda:Alameda","94502":"Alameda:Alameda","94536":"Fremont:Alameda","94538":"Fremont:Alameda","94539":"Fremont:Alameda","94555":"Fremont:Alameda","94541":"Hayward:Alameda","94542":"Hayward:Alameda","94544":"Hayward:Alameda","94545":"Hayward:Alameda","94546":"Castro Valley:Alameda","94552":"Castro Valley:Alameda","94550":"Livermore:Alameda","94551":"Livermore:Alameda","94560":"Newark:Alameda","94566":"Pleasanton:Alameda","94568":"Dublin:Alameda","94588":"Pleasanton:Alameda","94577":"San Leandro:Alameda","94578":"San Leandro:Alameda","94579":"San Leandro:Alameda","94580":"San Lorenzo:Alameda","94587":"Union City:Alameda","94601":"Oakland:Alameda","94602":"Oakland:Alameda","94603":"Oakland:Alameda","94605":"Oakland:Alameda","94606":"Oakland:Alameda","94607":"Oakland:Alameda","94608":"Emeryville:Alameda","94609":"Oakland:Alameda","94610":"Piedmont:Alameda","94611":"Oakland:Alameda","94612":"Oakland:Alameda","94613":"Oakland:Alameda","94618":"Oakland:Alameda","94619":"Oakland:Alameda","94621":"Oakland:Alameda","94702":"Berkeley:Alameda","94703":"Berkeley:Alameda","94704":"Berkeley:Alameda","94705":"Berkeley:Alameda","94706":"Albany:Alameda","94707":"Berkeley:Alameda","94708":"Berkeley:Alameda","94709":"Berkeley:Alameda","94710":"Berkeley:Alameda","94505":"Discovery Bay:Contra Costa","94506":"Danville:Contra Costa","94507":"Alamo:Contra Costa","94509":"Antioch:Contra Costa","94511":"Bethel Island:Contra Costa","94513":"Brentwood:Contra Costa","94517":"Clayton:Contra Costa","94518":"Concord:Contra Costa","94519":"Concord:Contra Costa","94520":"Concord:Contra Costa","94521":"Concord:Contra Costa","94523":"Pleasant Hill:Contra Costa","94525":"Crockett:Contra Costa","94526":"Danville:Contra Costa","94530":"El Cerrito:Contra Costa","94531":"Antioch:Contra Costa","94547":"Hercules:Contra Costa","94548":"Knightsen:Contra Costa","94549":"Lafayette:Contra Costa","94553":"Martinez:Contra Costa","94556":"Moraga:Contra Costa","94561":"Oakley:Contra Costa","94563":"Orinda:Contra Costa","94564":"Pinole:Contra Costa","94565":"Pittsburg:Contra Costa","94582":"San Ramon:Contra Costa","94583":"San Ramon:Contra Costa","94595":"Walnut Creek:Contra Costa","94596":"Walnut Creek:Contra Costa","94597":"Walnut Creek:Contra Costa","94598":"Walnut Creek:Contra Costa","94801":"Richmond:Contra Costa","94803":"El Cerrito:Contra Costa","94804":"Richmond:Contra Costa","94805":"Richmond:Contra Costa","94806":"San Pablo:Contra Costa","94102":"San Francisco:San Francisco","94103":"San Francisco:San Francisco","94104":"San Francisco:San Francisco","94105":"San Francisco:San Francisco","94107":"San Francisco:San Francisco","94108":"San Francisco:San Francisco","94109":"San Francisco:San Francisco","94110":"San Francisco:San Francisco","94111":"San Francisco:San Francisco","94112":"San Francisco:San Francisco","94114":"San Francisco:San Francisco","94115":"San Francisco:San Francisco","94116":"San Francisco:San Francisco","94117":"San Francisco:San Francisco","94118":"San Francisco:San Francisco","94121":"San Francisco:San Francisco","94122":"San Francisco:San Francisco","94123":"San Francisco:San Francisco","94124":"San Francisco:San Francisco","94127":"San Francisco:San Francisco","94129":"San Francisco:San Francisco","94131":"San Francisco:San Francisco","94132":"San Francisco:San Francisco","94133":"San Francisco:San Francisco","94134":"San Francisco:San Francisco","94002":"Belmont:San Mateo","94005":"Brisbane:San Mateo","94010":"Burlingame:San Mateo","94014":"Daly City:San Mateo","94015":"Daly City:San Mateo","94019":"Half Moon Bay:San Mateo","94025":"Menlo Park:San Mateo","94027":"Atherton:San Mateo","94028":"Portola Valley:San Mateo","94030":"Millbrae:San Mateo","94044":"Pacifica:San Mateo","94061":"Redwood City:San Mateo","94062":"Woodside:San Mateo","94063":"Redwood City:San Mateo","94065":"Redwood City:San Mateo","94066":"San Bruno:San Mateo","94070":"San Carlos:San Mateo","94080":"South San Francisco:San Mateo","94303":"East Palo Alto:San Mateo","94401":"San Mateo:San Mateo","94402":"San Mateo:San Mateo","94403":"San Mateo:San Mateo","94404":"Foster City:San Mateo","94022":"Los Altos:Santa Clara","94024":"Los Altos Hills:Santa Clara","94040":"Mountain View:Santa Clara","94041":"Mountain View:Santa Clara","94043":"Mountain View:Santa Clara","94085":"Sunnyvale:Santa Clara","94086":"Sunnyvale:Santa Clara","94087":"Sunnyvale:Santa Clara","94089":"Sunnyvale:Santa Clara","94301":"Palo Alto:Santa Clara","94304":"Palo Alto:Santa Clara","94306":"Palo Alto:Santa Clara","95002":"Alviso:Santa Clara","95008":"Campbell:Santa Clara","95014":"Cupertino:Santa Clara","95020":"Gilroy:Santa Clara","95030":"Los Gatos:Santa Clara","95032":"Los Gatos:Santa Clara","95035":"Milpitas:Santa Clara","95037":"Morgan Hill:Santa Clara","95050":"Santa Clara:Santa Clara","95051":"Santa Clara:Santa Clara","95054":"Santa Clara:Santa Clara","95070":"Saratoga:Santa Clara","95110":"San Jose:Santa Clara","95111":"San Jose:Santa Clara","95112":"San Jose:Santa Clara","95113":"San Jose:Santa Clara","95116":"San Jose:Santa Clara","95117":"San Jose:Santa Clara","95118":"San Jose:Santa Clara","95119":"San Jose:Santa Clara","95120":"San Jose:Santa Clara","95121":"San Jose:Santa Clara","95122":"San Jose:Santa Clara","95123":"San Jose:Santa Clara","95124":"San Jose:Santa Clara","95125":"San Jose:Santa Clara","95126":"San Jose:Santa Clara","95127":"San Jose:Santa Clara","95128":"San Jose:Santa Clara","95129":"San Jose:Santa Clara","95130":"San Jose:Santa Clara","95131":"San Jose:Santa Clara","95132":"San Jose:Santa Clara","95133":"San Jose:Santa Clara","95134":"San Jose:Santa Clara","95135":"San Jose:Santa Clara","95136":"San Jose:Santa Clara","95138":"San Jose:Santa Clara","95139":"San Jose:Santa Clara","95148":"San Jose:Santa Clara","94901":"San Rafael:Marin","94903":"San Rafael:Marin","94904":"San Rafael:Marin","94920":"Tiburon:Marin","94924":"Bolinas:Marin","94925":"Corte Madera:Marin","94930":"Fairfax:Marin","94939":"Larkspur:Marin","94941":"Mill Valley:Marin","94945":"Novato:Marin","94947":"Novato:Marin","94949":"Novato:Marin","94946":"Nicasio:Marin","94957":"Ross:Marin","94960":"San Anselmo:Marin","94963":"Lagunitas:Marin","94965":"Sausalito:Marin","94928":"Rohnert Park:Sonoma","94931":"Cotati:Sonoma","94952":"Petaluma:Sonoma","94954":"Petaluma:Sonoma","95401":"Santa Rosa:Sonoma","95403":"Santa Rosa:Sonoma","95404":"Santa Rosa:Sonoma","95405":"Santa Rosa:Sonoma","95407":"Santa Rosa:Sonoma","95409":"Santa Rosa:Sonoma","95425":"Cloverdale:Sonoma","95448":"Healdsburg:Sonoma","95472":"Sebastopol:Sonoma","95476":"Sonoma:Sonoma","95492":"Windsor:Sonoma","94503":"American Canyon:Napa","94515":"Calistoga:Napa","94558":"Napa:Napa","94559":"Napa:Napa","94574":"St. Helena:Napa","94510":"Benicia:Solano","94533":"Fairfield:Solano","94534":"Fairfield:Solano","94585":"Suisun City:Solano","94589":"Vallejo:Solano","94590":"Vallejo:Solano","94591":"Vallejo:Solano","95620":"Dixon:Solano","95687":"Vacaville:Solano","95688":"Vacaville:Solano","95608":"Carmichael:Sacramento","95610":"Citrus Heights:Sacramento","95621":"Citrus Heights:Sacramento","95624":"Elk Grove:Sacramento","95626":"Elverta:Sacramento","95628":"Fair Oaks:Sacramento","95630":"Folsom:Sacramento","95632":"Galt:Sacramento","95655":"Mather:Sacramento","95660":"North Highlands:Sacramento","95670":"Rancho Cordova:Sacramento","95673":"Rio Linda:Sacramento","95678":"Roseville:Placer","95742":"Rancho Cordova:Sacramento","95758":"Elk Grove:Sacramento","95811":"Sacramento:Sacramento","95814":"Sacramento:Sacramento","95815":"Sacramento:Sacramento","95816":"Sacramento:Sacramento","95817":"Sacramento:Sacramento","95818":"Sacramento:Sacramento","95819":"Sacramento:Sacramento","95820":"Sacramento:Sacramento","95821":"Sacramento:Sacramento","95822":"Sacramento:Sacramento","95823":"Sacramento:Sacramento","95824":"Sacramento:Sacramento","95825":"Sacramento:Sacramento","95826":"Sacramento:Sacramento","95828":"Sacramento:Sacramento","95829":"Sacramento:Sacramento","95831":"Sacramento:Sacramento","95832":"Sacramento:Sacramento","95833":"Sacramento:Sacramento","95834":"Sacramento:Sacramento","95835":"Sacramento:Sacramento","95838":"Sacramento:Sacramento","95603":"Auburn:Placer","95648":"Lincoln:Placer","95650":"Loomis:Placer","95661":"Roseville:Placer","95677":"Rocklin:Placer","95746":"Granite Bay:Placer","95747":"Roseville:Placer","95765":"Rocklin:Placer","95614":"Cool:El Dorado","95619":"Diamond Springs:El Dorado","95623":"El Dorado:El Dorado","95633":"Georgetown:El Dorado","95667":"Placerville:El Dorado","95672":"Rescue:El Dorado","95682":"Shingle Springs:El Dorado","95762":"El Dorado Hills:El Dorado","95201":"Stockton:San Joaquin","95202":"Stockton:San Joaquin","95203":"Stockton:San Joaquin","95204":"Stockton:San Joaquin","95205":"Stockton:San Joaquin","95206":"Stockton:San Joaquin","95207":"Stockton:San Joaquin","95209":"Stockton:San Joaquin","95210":"Stockton:San Joaquin","95211":"Stockton:San Joaquin","95212":"Stockton:San Joaquin","95219":"Stockton:San Joaquin","95227":"Escalon:San Joaquin","95230":"Farmington:San Joaquin","95234":"Holt:San Joaquin","95236":"Linden:San Joaquin","95240":"Lodi:San Joaquin","95242":"Lodi:San Joaquin","95304":"Tracy:San Joaquin","95320":"Manteca:San Joaquin","95330":"Lathrop:San Joaquin","95336":"Manteca:San Joaquin","95337":"Manteca:San Joaquin","95361":"Ripon:San Joaquin","95376":"Tracy:San Joaquin","95377":"Tracy:San Joaquin","95307":"Ceres:Stanislaus","95316":"Denair:Stanislaus","95350":"Modesto:Stanislaus","95351":"Modesto:Stanislaus","95354":"Modesto:Stanislaus","95355":"Modesto:Stanislaus","95356":"Modesto:Stanislaus","95357":"Modesto:Stanislaus","95358":"Modesto:Stanislaus","95363":"Patterson:Stanislaus","95380":"Turlock:Stanislaus","95382":"Turlock:Stanislaus","90001":"Los Angeles:Los Angeles","90002":"Los Angeles:Los Angeles","90003":"Los Angeles:Los Angeles","90004":"Los Angeles:Los Angeles","90005":"Los Angeles:Los Angeles","90006":"Los Angeles:Los Angeles","90007":"Los Angeles:Los Angeles","90008":"Los Angeles:Los Angeles","90010":"Los Angeles:Los Angeles","90011":"Los Angeles:Los Angeles","90012":"Los Angeles:Los Angeles","90013":"Los Angeles:Los Angeles","90014":"Los Angeles:Los Angeles","90015":"Los Angeles:Los Angeles","90016":"Los Angeles:Los Angeles","90017":"Los Angeles:Los Angeles","90018":"Los Angeles:Los Angeles","90019":"Los Angeles:Los Angeles","90020":"Los Angeles:Los Angeles","90023":"Los Angeles:Los Angeles","90024":"Los Angeles:Los Angeles","90025":"Los Angeles:Los Angeles","90026":"Los Angeles:Los Angeles","90027":"Los Angeles:Los Angeles","90028":"Los Angeles:Los Angeles","90029":"Los Angeles:Los Angeles","90031":"Los Angeles:Los Angeles","90032":"Los Angeles:Los Angeles","90033":"Los Angeles:Los Angeles","90034":"Los Angeles:Los Angeles","90035":"Los Angeles:Los Angeles","90036":"Los Angeles:Los Angeles","90037":"Los Angeles:Los Angeles","90038":"Los Angeles:Los Angeles","90039":"Los Angeles:Los Angeles","90041":"Los Angeles:Los Angeles","90042":"Los Angeles:Los Angeles","90043":"Los Angeles:Los Angeles","90044":"Los Angeles:Los Angeles","90045":"Los Angeles:Los Angeles","90046":"Los Angeles:Los Angeles","90047":"Los Angeles:Los Angeles","90048":"Los Angeles:Los Angeles","90049":"Los Angeles:Los Angeles","90056":"Los Angeles:Los Angeles","90057":"Los Angeles:Los Angeles","90058":"Los Angeles:Los Angeles","90059":"Los Angeles:Los Angeles","90061":"Los Angeles:Los Angeles","90062":"Los Angeles:Los Angeles","90063":"Los Angeles:Los Angeles","90064":"Los Angeles:Los Angeles","90065":"Los Angeles:Los Angeles","90066":"Los Angeles:Los Angeles","90067":"Los Angeles:Los Angeles","90068":"Los Angeles:Los Angeles","90069":"Los Angeles:Los Angeles","90071":"Los Angeles:Los Angeles","90077":"Los Angeles:Los Angeles","90210":"Beverly Hills:Los Angeles","90211":"Beverly Hills:Los Angeles","90212":"Beverly Hills:Los Angeles","90230":"Culver City:Los Angeles","90232":"Culver City:Los Angeles","90245":"El Segundo:Los Angeles","90247":"Gardena:Los Angeles","90248":"Gardena:Los Angeles","90249":"Gardena:Los Angeles","90250":"Hawthorne:Los Angeles","90254":"Hermosa Beach:Los Angeles","90260":"Lawndale:Los Angeles","90266":"Manhattan Beach:Los Angeles","90270":"Maywood:Los Angeles","90274":"Palos Verdes Peninsula:Los Angeles","90275":"Rancho Palos Verdes:Los Angeles","90277":"Redondo Beach:Los Angeles","90278":"Redondo Beach:Los Angeles","90280":"South Gate:Los Angeles","90291":"Venice:Los Angeles","90292":"Marina del Rey:Los Angeles","90293":"Playa del Rey:Los Angeles","90301":"Inglewood:Los Angeles","90302":"Inglewood:Los Angeles","90401":"Santa Monica:Los Angeles","90402":"Santa Monica:Los Angeles","90403":"Santa Monica:Los Angeles","90404":"Santa Monica:Los Angeles","90405":"Santa Monica:Los Angeles","90501":"Torrance:Los Angeles","90502":"Torrance:Los Angeles","90503":"Torrance:Los Angeles","90504":"Torrance:Los Angeles","90505":"Torrance:Los Angeles","90601":"Whittier:Los Angeles","90602":"Whittier:Los Angeles","90603":"Whittier:Los Angeles","90604":"Whittier:Los Angeles","90605":"Whittier:Los Angeles","90631":"La Habra:Los Angeles","90638":"La Mirada:Los Angeles","90640":"Montebello:Los Angeles","90650":"Norwalk:Los Angeles","90660":"Pico Rivera:Los Angeles","90670":"Santa Fe Springs:Los Angeles","90701":"Cerritos:Los Angeles","90703":"Cerritos:Los Angeles","90706":"Bellflower:Los Angeles","90710":"San Pedro:Los Angeles","90712":"Lakewood:Los Angeles","90713":"Lakewood:Los Angeles","90715":"Lakewood:Los Angeles","90716":"Hawaiian Gardens:Los Angeles","90717":"Lomita:Los Angeles","90720":"Los Alamitos:Los Angeles","90731":"San Pedro:Los Angeles","90732":"San Pedro:Los Angeles","90740":"Seal Beach:Los Angeles","90744":"Wilmington:Los Angeles","90745":"Carson:Los Angeles","90746":"Carson:Los Angeles","90802":"Long Beach:Los Angeles","90803":"Long Beach:Los Angeles","90804":"Long Beach:Los Angeles","90805":"Long Beach:Los Angeles","90806":"Long Beach:Los Angeles","90807":"Long Beach:Los Angeles","90808":"Long Beach:Los Angeles","90810":"Long Beach:Los Angeles","90813":"Long Beach:Los Angeles","90814":"Long Beach:Los Angeles","90815":"Long Beach:Los Angeles","91001":"Altadena:Los Angeles","91006":"Arcadia:Los Angeles","91007":"Arcadia:Los Angeles","91010":"Duarte:Los Angeles","91011":"La Canada Flintridge:Los Angeles","91016":"Monrovia:Los Angeles","91024":"Sierra Madre:Los Angeles","91030":"South Pasadena:Los Angeles","91040":"Sunland:Los Angeles","91042":"Tujunga:Los Angeles","91101":"Pasadena:Los Angeles","91103":"Pasadena:Los Angeles","91104":"Pasadena:Los Angeles","91105":"Pasadena:Los Angeles","91106":"Pasadena:Los Angeles","91107":"Pasadena:Los Angeles","91108":"San Marino:Los Angeles","91201":"Glendale:Los Angeles","91202":"Glendale:Los Angeles","91203":"Glendale:Los Angeles","91204":"Glendale:Los Angeles","91205":"Glendale:Los Angeles","91206":"Glendale:Los Angeles","91207":"Glendale:Los Angeles","91208":"Glendale:Los Angeles","91214":"La Crescenta:Los Angeles","91301":"Agoura Hills:Los Angeles","91302":"Calabasas:Los Angeles","91303":"Canoga Park:Los Angeles","91304":"Canoga Park:Los Angeles","91306":"Winnetka:Los Angeles","91307":"West Hills:Los Angeles","91311":"Chatsworth:Los Angeles","91316":"Encino:Los Angeles","91321":"Newhall:Los Angeles","91324":"Northridge:Los Angeles","91325":"Northridge:Los Angeles","91326":"Northridge:Los Angeles","91331":"Pacoima:Los Angeles","91335":"Reseda:Los Angeles","91340":"San Fernando:Los Angeles","91342":"Sylmar:Los Angeles","91343":"North Hills:Los Angeles","91344":"Granada Hills:Los Angeles","91345":"Mission Hills:Los Angeles","91350":"Santa Clarita:Los Angeles","91351":"Canyon Country:Los Angeles","91354":"Valencia:Los Angeles","91355":"Valencia:Los Angeles","91356":"Tarzana:Los Angeles","91360":"Thousand Oaks:Ventura","91364":"Woodland Hills:Los Angeles","91367":"Woodland Hills:Los Angeles","91381":"Stevenson Ranch:Los Angeles","91384":"Castaic:Los Angeles","91401":"Van Nuys:Los Angeles","91402":"Panorama City:Los Angeles","91403":"Sherman Oaks:Los Angeles","91405":"Van Nuys:Los Angeles","91406":"Van Nuys:Los Angeles","91411":"Van Nuys:Los Angeles","91423":"Sherman Oaks:Los Angeles","91436":"Encino:Los Angeles","91501":"Burbank:Los Angeles","91502":"Burbank:Los Angeles","91504":"Burbank:Los Angeles","91505":"Burbank:Los Angeles","91506":"Burbank:Los Angeles","91601":"North Hollywood:Los Angeles","91602":"North Hollywood:Los Angeles","91604":"Studio City:Los Angeles","91605":"North Hollywood:Los Angeles","91606":"North Hollywood:Los Angeles","91607":"Valley Village:Los Angeles","91702":"Azusa:Los Angeles","91706":"Baldwin Park:Los Angeles","91710":"Chino:Los Angeles","91711":"Claremont:Los Angeles","91722":"Covina:Los Angeles","91723":"Covina:Los Angeles","91724":"Covina:Los Angeles","91730":"Rancho Cucamonga:San Bernardino","91731":"El Monte:Los Angeles","91732":"El Monte:Los Angeles","91733":"South El Monte:Los Angeles","91740":"Glendora:Los Angeles","91741":"Glendora:Los Angeles","91744":"La Puente:Los Angeles","91745":"Hacienda Heights:Los Angeles","91748":"Rowland Heights:Los Angeles","91750":"La Verne:Los Angeles","91754":"Monterey Park:Los Angeles","91755":"Monterey Park:Los Angeles","91761":"Ontario:San Bernardino","91762":"Ontario:San Bernardino","91763":"Montclair:San Bernardino","91764":"Ontario:San Bernardino","91765":"Diamond Bar:Los Angeles","91766":"Pomona:Los Angeles","91767":"Pomona:Los Angeles","91768":"Pomona:Los Angeles","91770":"Rosemead:Los Angeles","91773":"San Dimas:Los Angeles","91775":"San Gabriel:Los Angeles","91776":"San Gabriel:Los Angeles","91780":"Temple City:Los Angeles","91789":"Walnut:Los Angeles","91790":"West Covina:Los Angeles","91791":"West Covina:Los Angeles","91792":"West Covina:Los Angeles","92602":"Irvine:Orange","92603":"Irvine:Orange","92604":"Irvine:Orange","92606":"Irvine:Orange","92612":"Irvine:Orange","92614":"Irvine:Orange","92617":"Irvine:Orange","92618":"Irvine:Orange","92620":"Irvine:Orange","92624":"Capistrano Beach:Orange","92625":"Corona del Mar:Orange","92626":"Costa Mesa:Orange","92627":"Costa Mesa:Orange","92629":"Dana Point:Orange","92630":"Lake Forest:Orange","92637":"Laguna Woods:Orange","92646":"Huntington Beach:Orange","92647":"Huntington Beach:Orange","92648":"Huntington Beach:Orange","92649":"Huntington Beach:Orange","92651":"Laguna Beach:Orange","92653":"Laguna Hills:Orange","92656":"Aliso Viejo:Orange","92657":"Newport Coast:Orange","92660":"Newport Beach:Orange","92661":"Newport Beach:Orange","92662":"Newport Beach:Orange","92663":"Newport Beach:Orange","92672":"San Clemente:Orange","92673":"San Clemente:Orange","92675":"San Juan Capistrano:Orange","92677":"Laguna Niguel:Orange","92679":"Coto de Caza:Orange","92688":"Rancho Santa Margarita:Orange","92691":"Mission Viejo:Orange","92692":"Mission Viejo:Orange","92694":"Ladera Ranch:Orange","92701":"Santa Ana:Orange","92703":"Santa Ana:Orange","92704":"Santa Ana:Orange","92705":"Santa Ana:Orange","92706":"Santa Ana:Orange","92707":"Santa Ana:Orange","92708":"Fountain Valley:Orange","92780":"Tustin:Orange","92782":"Tustin:Orange","92801":"Anaheim:Orange","92802":"Anaheim:Orange","92804":"Anaheim:Orange","92805":"Anaheim:Orange","92806":"Anaheim:Orange","92807":"Anaheim:Orange","92808":"Anaheim:Orange","92821":"Brea:Orange","92823":"Brea:Orange","92831":"Fullerton:Orange","92832":"Fullerton:Orange","92833":"Fullerton:Orange","92835":"Fullerton:Orange","92840":"Garden Grove:Orange","92841":"Garden Grove:Orange","92843":"Garden Grove:Orange","92844":"Garden Grove:Orange","92845":"Garden Grove:Orange","92860":"Norco:Orange","92861":"Villa Park:Orange","92865":"Orange:Orange","92866":"Orange:Orange","92867":"Orange:Orange","92868":"Orange:Orange","92869":"Orange:Orange","92870":"Placentia:Orange","92886":"Yorba Linda:Orange","92887":"Yorba Linda:Orange","91901":"Alpine:San Diego","91902":"Bonita:San Diego","91910":"Chula Vista:San Diego","91911":"Chula Vista:San Diego","91913":"Chula Vista:San Diego","91914":"Chula Vista:San Diego","91915":"Chula Vista:San Diego","91932":"Imperial Beach:San Diego","91935":"Jamul:San Diego","91941":"La Mesa:San Diego","91942":"La Mesa:San Diego","91945":"Lemon Grove:San Diego","91950":"National City:San Diego","91977":"Spring Valley:San Diego","91978":"Spring Valley:San Diego","92007":"Cardiff:San Diego","92008":"Carlsbad:San Diego","92009":"Carlsbad:San Diego","92010":"Carlsbad:San Diego","92011":"Carlsbad:San Diego","92014":"Del Mar:San Diego","92019":"El Cajon:San Diego","92020":"El Cajon:San Diego","92021":"El Cajon:San Diego","92024":"Encinitas:San Diego","92025":"Escondido:San Diego","92026":"Escondido:San Diego","92027":"Escondido:San Diego","92028":"Fallbrook:San Diego","92029":"Escondido:San Diego","92037":"La Jolla:San Diego","92040":"Lakeside:San Diego","92054":"Oceanside:San Diego","92056":"Oceanside:San Diego","92057":"Oceanside:San Diego","92058":"Oceanside:San Diego","92064":"Poway:San Diego","92065":"Ramona:San Diego","92067":"Rancho Santa Fe:San Diego","92069":"San Marcos:San Diego","92071":"Santee:San Diego","92075":"Solana Beach:San Diego","92078":"San Marcos:San Diego","92081":"Vista:San Diego","92083":"Vista:San Diego","92084":"Vista:San Diego","92091":"Rancho Santa Fe:San Diego","92101":"San Diego:San Diego","92102":"San Diego:San Diego","92103":"San Diego:San Diego","92104":"San Diego:San Diego","92105":"San Diego:San Diego","92106":"San Diego:San Diego","92107":"San Diego:San Diego","92108":"San Diego:San Diego","92109":"San Diego:San Diego","92110":"San Diego:San Diego","92111":"San Diego:San Diego","92113":"San Diego:San Diego","92114":"San Diego:San Diego","92115":"San Diego:San Diego","92116":"San Diego:San Diego","92117":"San Diego:San Diego","92118":"Coronado:San Diego","92119":"San Diego:San Diego","92120":"San Diego:San Diego","92121":"San Diego:San Diego","92122":"San Diego:San Diego","92123":"San Diego:San Diego","92124":"San Diego:San Diego","92126":"San Diego:San Diego","92127":"San Diego:San Diego","92128":"San Diego:San Diego","92129":"San Diego:San Diego","92130":"San Diego:San Diego","92131":"San Diego:San Diego","92139":"San Diego:San Diego","92154":"San Diego:San Diego","92201":"Indio:Riverside","92203":"Indio:Riverside","92210":"Indian Wells:Riverside","92211":"Palm Desert:Riverside","92234":"Cathedral City:Riverside","92236":"Coachella:Riverside","92240":"Desert Hot Springs:Riverside","92253":"La Quinta:Riverside","92260":"Palm Desert:Riverside","92262":"Palm Springs:Riverside","92264":"Palm Springs:Riverside","92270":"Rancho Mirage:Riverside","92501":"Riverside:Riverside","92503":"Riverside:Riverside","92504":"Riverside:Riverside","92505":"Riverside:Riverside","92506":"Riverside:Riverside","92507":"Riverside:Riverside","92508":"Riverside:Riverside","92509":"Jurupa Valley:Riverside","92530":"Lake Elsinore:Riverside","92532":"Lake Elsinore:Riverside","92536":"Aguanga:Riverside","92543":"Hemet:Riverside","92544":"Hemet:Riverside","92545":"Hemet:Riverside","92548":"Homeland:Riverside","92553":"Moreno Valley:Riverside","92555":"Moreno Valley:Riverside","92557":"Moreno Valley:Riverside","92562":"Murrieta:Riverside","92563":"Murrieta:Riverside","92567":"Nuevo:Riverside","92570":"Perris:Riverside","92571":"Perris:Riverside","92582":"San Jacinto:Riverside","92583":"San Jacinto:Riverside","92584":"Menifee:Riverside","92585":"Sun City:Riverside","92586":"Menifee:Riverside","92587":"Menifee:Riverside","92590":"Temecula:Riverside","92591":"Temecula:Riverside","92592":"Temecula:Riverside","92595":"Wildomar:Riverside","92596":"Winchester:Riverside","91701":"Rancho Cucamonga:San Bernardino","91709":"Chino Hills:San Bernardino","91737":"Rancho Cucamonga:San Bernardino","91739":"Rancho Cucamonga:San Bernardino","91784":"Upland:San Bernardino","91786":"Upland:San Bernardino","92301":"Adelanto:San Bernardino","92307":"Apple Valley:San Bernardino","92308":"Apple Valley:San Bernardino","92313":"Grand Terrace:San Bernardino","92316":"Bloomington:San Bernardino","92324":"Colton:San Bernardino","92335":"Fontana:San Bernardino","92336":"Fontana:San Bernardino","92337":"Fontana:San Bernardino","92344":"Hesperia:San Bernardino","92345":"Hesperia:San Bernardino","92346":"Highland:San Bernardino","92354":"Loma Linda:San Bernardino","92357":"Loma Linda:San Bernardino","92371":"Phelan:San Bernardino","92373":"Redlands:San Bernardino","92374":"Redlands:San Bernardino","92376":"Rialto:San Bernardino","92377":"Rialto:San Bernardino","92392":"Victorville:San Bernardino","92394":"Victorville:San Bernardino","92395":"Victorville:San Bernardino","92399":"Yucaipa:San Bernardino","92401":"San Bernardino:San Bernardino","92404":"San Bernardino:San Bernardino","92405":"San Bernardino:San Bernardino","92407":"San Bernardino:San Bernardino","92410":"San Bernardino:San Bernardino","91320":"Newbury Park:Ventura","91361":"Westlake Village:Ventura","91362":"Thousand Oaks:Ventura","93001":"Ventura:Ventura","93003":"Ventura:Ventura","93004":"Ventura:Ventura","93010":"Camarillo:Ventura","93012":"Camarillo:Ventura","93015":"Fillmore:Ventura","93021":"Moorpark:Ventura","93030":"Oxnard:Ventura","93033":"Oxnard:Ventura","93035":"Oxnard:Ventura","93036":"Oxnard:Ventura","93060":"Santa Paula:Ventura","93063":"Simi Valley:Ventura","93065":"Simi Valley:Ventura","93101":"Santa Barbara:Santa Barbara","93103":"Santa Barbara:Santa Barbara","93105":"Santa Barbara:Santa Barbara","93108":"Montecito:Santa Barbara","93109":"Santa Barbara:Santa Barbara","93110":"Santa Barbara:Santa Barbara","93111":"Santa Barbara:Santa Barbara","93117":"Goleta:Santa Barbara","93436":"Lompoc:Santa Barbara","93454":"Santa Maria:Santa Barbara","93455":"Santa Maria:Santa Barbara","93401":"San Luis Obispo:San Luis Obispo","93405":"San Luis Obispo:San Luis Obispo","93420":"Arroyo Grande:San Luis Obispo","93422":"Atascadero:San Luis Obispo","93428":"Cambria:San Luis Obispo","93433":"Grover Beach:San Luis Obispo","93446":"Paso Robles:San Luis Obispo","93449":"Pismo Beach:San Luis Obispo","93901":"Salinas:Monterey","93905":"Salinas:Monterey","93906":"Salinas:Monterey","93907":"Salinas:Monterey","93908":"Salinas:Monterey","93923":"Carmel:Monterey","93940":"Monterey:Monterey","93950":"Pacific Grove:Monterey","93953":"Pebble Beach:Monterey","93955":"Seaside:Monterey","95003":"Aptos:Santa Cruz","95006":"Ben Lomond:Santa Cruz","95010":"Capitola:Santa Cruz","95060":"Santa Cruz:Santa Cruz","95062":"Santa Cruz:Santa Cruz","95065":"Santa Cruz:Santa Cruz","95066":"Scotts Valley:Santa Cruz","95073":"Soquel:Santa Cruz","95076":"Watsonville:Santa Cruz","93611":"Clovis:Fresno","93612":"Clovis:Fresno","93619":"Clovis:Fresno","93625":"Fowler:Fresno","93631":"Kingsburg:Fresno","93638":"Madera:Fresno","93650":"Fresno:Fresno","93701":"Fresno:Fresno","93702":"Fresno:Fresno","93703":"Fresno:Fresno","93704":"Fresno:Fresno","93705":"Fresno:Fresno","93706":"Fresno:Fresno","93710":"Fresno:Fresno","93711":"Fresno:Fresno","93720":"Fresno:Fresno","93721":"Fresno:Fresno","93722":"Fresno:Fresno","93723":"Fresno:Fresno","93726":"Fresno:Fresno","93727":"Fresno:Fresno","93728":"Fresno:Fresno","93730":"Fresno:Fresno","93301":"Bakersfield:Kern","93304":"Bakersfield:Kern","93305":"Bakersfield:Kern","93306":"Bakersfield:Kern","93307":"Bakersfield:Kern","93308":"Bakersfield:Kern","93309":"Bakersfield:Kern","93311":"Bakersfield:Kern","93312":"Bakersfield:Kern","93313":"Bakersfield:Kern","93314":"Bakersfield:Kern","93230":"Hanford:Tulare","93245":"Lemoore:Tulare","93274":"Tulare:Tulare","93277":"Visalia:Tulare","93291":"Visalia:Tulare","93292":"Visalia:Tulare","95616":"Davis:Yolo","95618":"Davis:Yolo","95691":"West Sacramento:Yolo","95695":"Woodland:Yolo","95776":"Woodland:Yolo","10001":"Manhattan:New York:New York","10002":"Manhattan:New York:New York","10003":"Manhattan:New York:New York","10004":"Manhattan:New York:New York","10005":"Manhattan:New York:New York","10006":"Manhattan:New York:New York","10007":"Manhattan:New York:New York","10009":"Manhattan:New York:New York","10010":"Manhattan:New York:New York","10011":"Manhattan:New York:New York","10012":"Manhattan:New York:New York","10013":"Manhattan:New York:New York","10014":"Manhattan:New York:New York","10016":"Manhattan:New York:New York","10017":"Manhattan:New York:New York","10018":"Manhattan:New York:New York","10019":"Manhattan:New York:New York","10021":"Manhattan:New York:New York","10022":"Manhattan:New York:New York","10023":"Manhattan:New York:New York","10024":"Manhattan:New York:New York","10025":"Manhattan:New York:New York","10027":"Manhattan:New York:New York","10028":"Manhattan:New York:New York","10029":"Manhattan:New York:New York","10030":"Manhattan:New York:New York","10031":"Manhattan:New York:New York","10032":"Manhattan:New York:New York","10033":"Manhattan:New York:New York","10034":"Manhattan:New York:New York","10035":"Manhattan:New York:New York","10036":"Manhattan:New York:New York","10037":"Manhattan:New York:New York","10038":"Manhattan:New York:New York","10039":"Manhattan:New York:New York","10040":"Manhattan:New York:New York","10044":"Manhattan:New York:New York","10065":"Manhattan:New York:New York","10075":"Manhattan:New York:New York","10128":"Manhattan:New York:New York","10280":"Manhattan:New York:New York","10282":"Manhattan:New York:New York","10301":"Staten Island:Richmond:New York","10302":"Staten Island:Richmond:New York","10304":"Staten Island:Richmond:New York","10305":"Staten Island:Richmond:New York","10306":"Staten Island:Richmond:New York","10312":"Staten Island:Richmond:New York","10314":"Staten Island:Richmond:New York","10451":"Bronx:Bronx:New York","10452":"Bronx:Bronx:New York","10453":"Bronx:Bronx:New York","10454":"Bronx:Bronx:New York","10456":"Bronx:Bronx:New York","10458":"Bronx:Bronx:New York","10460":"Bronx:Bronx:New York","10461":"Bronx:Bronx:New York","10462":"Bronx:Bronx:New York","10463":"Bronx:Bronx:New York","10464":"Bronx:Bronx:New York","10465":"Bronx:Bronx:New York","10466":"Bronx:Bronx:New York","10467":"Bronx:Bronx:New York","10468":"Bronx:Bronx:New York","10469":"Bronx:Bronx:New York","10470":"Bronx:Bronx:New York","10471":"Bronx:Bronx:New York","10472":"Bronx:Bronx:New York","10473":"Bronx:Bronx:New York","11201":"Brooklyn:Kings:New York","11203":"Brooklyn:Kings:New York","11204":"Brooklyn:Kings:New York","11205":"Brooklyn:Kings:New York","11206":"Brooklyn:Kings:New York","11207":"Brooklyn:Kings:New York","11208":"Brooklyn:Kings:New York","11209":"Brooklyn:Kings:New York","11210":"Brooklyn:Kings:New York","11211":"Brooklyn:Kings:New York","11212":"Brooklyn:Kings:New York","11213":"Brooklyn:Kings:New York","11214":"Brooklyn:Kings:New York","11215":"Brooklyn:Kings:New York","11216":"Brooklyn:Kings:New York","11217":"Brooklyn:Kings:New York","11218":"Brooklyn:Kings:New York","11219":"Brooklyn:Kings:New York","11220":"Brooklyn:Kings:New York","11221":"Brooklyn:Kings:New York","11222":"Brooklyn:Kings:New York","11223":"Brooklyn:Kings:New York","11224":"Brooklyn:Kings:New York","11225":"Brooklyn:Kings:New York","11226":"Brooklyn:Kings:New York","11228":"Brooklyn:Kings:New York","11229":"Brooklyn:Kings:New York","11230":"Brooklyn:Kings:New York","11231":"Brooklyn:Kings:New York","11232":"Brooklyn:Kings:New York","11233":"Brooklyn:Kings:New York","11234":"Brooklyn:Kings:New York","11235":"Brooklyn:Kings:New York","11236":"Brooklyn:Kings:New York","11237":"Brooklyn:Kings:New York","11238":"Brooklyn:Kings:New York","11239":"Brooklyn:Kings:New York","11101":"Queens:Queens:New York","11102":"Queens:Queens:New York","11103":"Queens:Queens:New York","11104":"Queens:Queens:New York","11105":"Queens:Queens:New York","11106":"Queens:Queens:New York","11354":"Queens:Queens:New York","11355":"Queens:Queens:New York","11356":"Queens:Queens:New York","11357":"Queens:Queens:New York","11358":"Queens:Queens:New York","11360":"Queens:Queens:New York","11361":"Queens:Queens:New York","11362":"Queens:Queens:New York","11363":"Queens:Queens:New York","11364":"Queens:Queens:New York","11365":"Queens:Queens:New York","11366":"Queens:Queens:New York","11367":"Queens:Queens:New York","11368":"Queens:Queens:New York","11369":"Queens:Queens:New York","11370":"Queens:Queens:New York","11372":"Queens:Queens:New York","11373":"Queens:Queens:New York","11374":"Queens:Queens:New York","11375":"Queens:Queens:New York","11377":"Queens:Queens:New York","11378":"Queens:Queens:New York","11379":"Queens:Queens:New York","60601":"Chicago:Cook:Illinois","60602":"Chicago:Cook:Illinois","60603":"Chicago:Cook:Illinois","60604":"Chicago:Cook:Illinois","60605":"Chicago:Cook:Illinois","60606":"Chicago:Cook:Illinois","60607":"Chicago:Cook:Illinois","60608":"Chicago:Cook:Illinois","60609":"Chicago:Cook:Illinois","60610":"Chicago:Cook:Illinois","60611":"Chicago:Cook:Illinois","60612":"Chicago:Cook:Illinois","60613":"Chicago:Cook:Illinois","60614":"Chicago:Cook:Illinois","60615":"Chicago:Cook:Illinois","60616":"Chicago:Cook:Illinois","60617":"Chicago:Cook:Illinois","60618":"Chicago:Cook:Illinois","60619":"Chicago:Cook:Illinois","60620":"Chicago:Cook:Illinois","60621":"Chicago:Cook:Illinois","60622":"Chicago:Cook:Illinois","60623":"Chicago:Cook:Illinois","60624":"Chicago:Cook:Illinois","60625":"Chicago:Cook:Illinois","60626":"Chicago:Cook:Illinois","60628":"Chicago:Cook:Illinois","60629":"Chicago:Cook:Illinois","60630":"Chicago:Cook:Illinois","60631":"Chicago:Cook:Illinois","60632":"Chicago:Cook:Illinois","60634":"Chicago:Cook:Illinois","60636":"Chicago:Cook:Illinois","60637":"Chicago:Cook:Illinois","60638":"Chicago:Cook:Illinois","60639":"Chicago:Cook:Illinois","60640":"Chicago:Cook:Illinois","60641":"Chicago:Cook:Illinois","60642":"Chicago:Cook:Illinois","60643":"Chicago:Cook:Illinois","60644":"Chicago:Cook:Illinois","60645":"Chicago:Cook:Illinois","60646":"Chicago:Cook:Illinois","60647":"Chicago:Cook:Illinois","60649":"Chicago:Cook:Illinois","60651":"Chicago:Cook:Illinois","60652":"Chicago:Cook:Illinois","60653":"Chicago:Cook:Illinois","60654":"Chicago:Cook:Illinois","60655":"Chicago:Cook:Illinois","60656":"Chicago:Cook:Illinois","60657":"Chicago:Cook:Illinois","60659":"Chicago:Cook:Illinois","60660":"Chicago:Cook:Illinois","60661":"Chicago:Cook:Illinois","77001":"Houston:Harris:Texas","77002":"Houston:Harris:Texas","77003":"Houston:Harris:Texas","77004":"Houston:Harris:Texas","77005":"Houston:Harris:Texas","77006":"Houston:Harris:Texas","77007":"Houston:Harris:Texas","77008":"Houston:Harris:Texas","77009":"Houston:Harris:Texas","77010":"Houston:Harris:Texas","77011":"Houston:Harris:Texas","77012":"Houston:Harris:Texas","77019":"Houston:Harris:Texas","77020":"Houston:Harris:Texas","77021":"Houston:Harris:Texas","77022":"Houston:Harris:Texas","77023":"Houston:Harris:Texas","77024":"Houston:Harris:Texas","77025":"Houston:Harris:Texas","77027":"Houston:Harris:Texas","77030":"Houston:Harris:Texas","77031":"Houston:Harris:Texas","77033":"Houston:Harris:Texas","77034":"Houston:Harris:Texas","77035":"Houston:Harris:Texas","77036":"Houston:Harris:Texas","77040":"Houston:Harris:Texas","77041":"Houston:Harris:Texas","77042":"Houston:Harris:Texas","77043":"Houston:Harris:Texas","77044":"Houston:Harris:Texas","77045":"Houston:Harris:Texas","77047":"Houston:Harris:Texas","77048":"Houston:Harris:Texas","77049":"Houston:Harris:Texas","77050":"Houston:Harris:Texas","77051":"Houston:Harris:Texas","77053":"Houston:Harris:Texas","77054":"Houston:Harris:Texas","77055":"Houston:Harris:Texas","77056":"Houston:Harris:Texas","77057":"Houston:Harris:Texas","77058":"Houston:Harris:Texas","77059":"Houston:Harris:Texas","77060":"Houston:Harris:Texas","77061":"Houston:Harris:Texas","77062":"Houston:Harris:Texas","77063":"Houston:Harris:Texas","77064":"Houston:Harris:Texas","77065":"Houston:Harris:Texas","77066":"Houston:Harris:Texas","77067":"Houston:Harris:Texas","77068":"Houston:Harris:Texas","77069":"Houston:Harris:Texas","77070":"Houston:Harris:Texas","77071":"Houston:Harris:Texas","77072":"Houston:Harris:Texas","77073":"Houston:Harris:Texas","77074":"Houston:Harris:Texas","77075":"Houston:Harris:Texas","77076":"Houston:Harris:Texas","77077":"Houston:Harris:Texas","77078":"Houston:Harris:Texas","77079":"Houston:Harris:Texas","77080":"Houston:Harris:Texas","77081":"Houston:Harris:Texas","77082":"Houston:Harris:Texas","77083":"Houston:Harris:Texas","77084":"Houston:Harris:Texas","77085":"Houston:Harris:Texas","77086":"Houston:Harris:Texas","77087":"Houston:Harris:Texas","77088":"Houston:Harris:Texas","77089":"Houston:Harris:Texas","77090":"Houston:Harris:Texas","77091":"Houston:Harris:Texas","77092":"Houston:Harris:Texas","77093":"Houston:Harris:Texas","77094":"Houston:Harris:Texas","77095":"Houston:Harris:Texas","77096":"Houston:Harris:Texas","75201":"Dallas:Dallas:Texas","75202":"Dallas:Dallas:Texas","75204":"Dallas:Dallas:Texas","75205":"Dallas:Dallas:Texas","75206":"Dallas:Dallas:Texas","75207":"Dallas:Dallas:Texas","75208":"Dallas:Dallas:Texas","75209":"Dallas:Dallas:Texas","75210":"Dallas:Dallas:Texas","75211":"Dallas:Dallas:Texas","75212":"Dallas:Dallas:Texas","75214":"Dallas:Dallas:Texas","75215":"Dallas:Dallas:Texas","75216":"Dallas:Dallas:Texas","75217":"Dallas:Dallas:Texas","75218":"Dallas:Dallas:Texas","75219":"Dallas:Dallas:Texas","75220":"Dallas:Dallas:Texas","75223":"Dallas:Dallas:Texas","75224":"Dallas:Dallas:Texas","75225":"Dallas:Dallas:Texas","75226":"Dallas:Dallas:Texas","75227":"Dallas:Dallas:Texas","75228":"Dallas:Dallas:Texas","75229":"Dallas:Dallas:Texas","75230":"Dallas:Dallas:Texas","75231":"Dallas:Dallas:Texas","75232":"Dallas:Dallas:Texas","75233":"Dallas:Dallas:Texas","75234":"Dallas:Dallas:Texas","75235":"Dallas:Dallas:Texas","75236":"Dallas:Dallas:Texas","75237":"Dallas:Dallas:Texas","75238":"Dallas:Dallas:Texas","75240":"Dallas:Dallas:Texas","75243":"Dallas:Dallas:Texas","75246":"Dallas:Dallas:Texas","75248":"Dallas:Dallas:Texas","75249":"Dallas:Dallas:Texas","75251":"Dallas:Dallas:Texas","75252":"Dallas:Dallas:Texas","75253":"Dallas:Dallas:Texas","76101":"Fort Worth:Tarrant:Texas","76102":"Fort Worth:Tarrant:Texas","76103":"Fort Worth:Tarrant:Texas","76104":"Fort Worth:Tarrant:Texas","76105":"Fort Worth:Tarrant:Texas","76106":"Fort Worth:Tarrant:Texas","76107":"Fort Worth:Tarrant:Texas","76108":"Fort Worth:Tarrant:Texas","76109":"Fort Worth:Tarrant:Texas","76110":"Fort Worth:Tarrant:Texas","76111":"Fort Worth:Tarrant:Texas","76112":"Fort Worth:Tarrant:Texas","76116":"Fort Worth:Tarrant:Texas","76117":"Fort Worth:Tarrant:Texas","76118":"Fort Worth:Tarrant:Texas","76119":"Fort Worth:Tarrant:Texas","76120":"Fort Worth:Tarrant:Texas","76123":"Fort Worth:Tarrant:Texas","76126":"Fort Worth:Tarrant:Texas","76131":"Fort Worth:Tarrant:Texas","76132":"Fort Worth:Tarrant:Texas","76133":"Fort Worth:Tarrant:Texas","76134":"Fort Worth:Tarrant:Texas","76135":"Fort Worth:Tarrant:Texas","76137":"Fort Worth:Tarrant:Texas","76140":"Fort Worth:Tarrant:Texas","76148":"Fort Worth:Tarrant:Texas","76177":"Fort Worth:Tarrant:Texas","76179":"Fort Worth:Tarrant:Texas","76244":"Fort Worth:Tarrant:Texas","85003":"Phoenix:Maricopa:Arizona","85004":"Phoenix:Maricopa:Arizona","85006":"Phoenix:Maricopa:Arizona","85007":"Phoenix:Maricopa:Arizona","85008":"Phoenix:Maricopa:Arizona","85009":"Phoenix:Maricopa:Arizona","85012":"Phoenix:Maricopa:Arizona","85013":"Phoenix:Maricopa:Arizona","85014":"Phoenix:Maricopa:Arizona","85015":"Phoenix:Maricopa:Arizona","85016":"Phoenix:Maricopa:Arizona","85017":"Phoenix:Maricopa:Arizona","85018":"Phoenix:Maricopa:Arizona","85019":"Phoenix:Maricopa:Arizona","85020":"Phoenix:Maricopa:Arizona","85021":"Phoenix:Maricopa:Arizona","85022":"Phoenix:Maricopa:Arizona","85023":"Phoenix:Maricopa:Arizona","85024":"Phoenix:Maricopa:Arizona","85027":"Phoenix:Maricopa:Arizona","85028":"Phoenix:Maricopa:Arizona","85029":"Phoenix:Maricopa:Arizona","85031":"Phoenix:Maricopa:Arizona","85032":"Phoenix:Maricopa:Arizona","85033":"Phoenix:Maricopa:Arizona","85034":"Phoenix:Maricopa:Arizona","85035":"Phoenix:Maricopa:Arizona","85037":"Phoenix:Maricopa:Arizona","85040":"Phoenix:Maricopa:Arizona","85041":"Phoenix:Maricopa:Arizona","85042":"Phoenix:Maricopa:Arizona","85043":"Phoenix:Maricopa:Arizona","85044":"Phoenix:Maricopa:Arizona","85045":"Phoenix:Maricopa:Arizona","85048":"Phoenix:Maricopa:Arizona","85050":"Phoenix:Maricopa:Arizona","85051":"Phoenix:Maricopa:Arizona","85053":"Phoenix:Maricopa:Arizona","85054":"Phoenix:Maricopa:Arizona","85083":"Phoenix:Maricopa:Arizona","85085":"Phoenix:Maricopa:Arizona","85086":"Phoenix:Maricopa:Arizona","85201":"Mesa:Maricopa:Arizona","85202":"Mesa:Maricopa:Arizona","85203":"Mesa:Maricopa:Arizona","85204":"Mesa:Maricopa:Arizona","85205":"Mesa:Maricopa:Arizona","85206":"Mesa:Maricopa:Arizona","85207":"Mesa:Maricopa:Arizona","85208":"Mesa:Maricopa:Arizona","85209":"Mesa:Maricopa:Arizona","85210":"Mesa:Maricopa:Arizona","85212":"Mesa:Maricopa:Arizona","85213":"Mesa:Maricopa:Arizona","85215":"Mesa:Maricopa:Arizona","85224":"Chandler:Maricopa:Arizona","85225":"Chandler:Maricopa:Arizona","85226":"Chandler:Maricopa:Arizona","85248":"Chandler:Maricopa:Arizona","85249":"Chandler:Maricopa:Arizona","85233":"Gilbert:Maricopa:Arizona","85234":"Gilbert:Maricopa:Arizona","85281":"Tempe:Maricopa:Arizona","85282":"Tempe:Maricopa:Arizona","85283":"Tempe:Maricopa:Arizona","85284":"Tempe:Maricopa:Arizona","85250":"Scottsdale:Maricopa:Arizona","85251":"Scottsdale:Maricopa:Arizona","85254":"Scottsdale:Maricopa:Arizona","85255":"Scottsdale:Maricopa:Arizona","85257":"Scottsdale:Maricopa:Arizona","85258":"Scottsdale:Maricopa:Arizona","85259":"Scottsdale:Maricopa:Arizona","85260":"Scottsdale:Maricopa:Arizona","85262":"Scottsdale:Maricopa:Arizona","85266":"Scottsdale:Maricopa:Arizona","85301":"Glendale:Maricopa:Arizona","85302":"Glendale:Maricopa:Arizona","85304":"Glendale:Maricopa:Arizona","85305":"Glendale:Maricopa:Arizona","85306":"Glendale:Maricopa:Arizona","85308":"Glendale:Maricopa:Arizona","85310":"Glendale:Maricopa:Arizona","85323":"Avondale:Maricopa:Arizona","85326":"Buckeye:Maricopa:Arizona","85338":"Goodyear:Maricopa:Arizona","85339":"Laveen:Maricopa:Arizona","85340":"Litchfield Park:Maricopa:Arizona","85345":"Peoria:Maricopa:Arizona","85351":"Sun City:Maricopa:Arizona","85353":"Tolleson:Maricopa:Arizona","85355":"Waddell:Maricopa:Arizona","85374":"Surprise:Maricopa:Arizona","85375":"Sun City West:Maricopa:Arizona","85379":"Surprise:Maricopa:Arizona","85381":"Peoria:Maricopa:Arizona","85382":"Peoria:Maricopa:Arizona","85383":"Peoria:Maricopa:Arizona","85387":"Surprise:Maricopa:Arizona","85388":"Surprise:Maricopa:Arizona","98101":"Seattle:King:Washington","98102":"Seattle:King:Washington","98103":"Seattle:King:Washington","98104":"Seattle:King:Washington","98105":"Seattle:King:Washington","98106":"Seattle:King:Washington","98107":"Seattle:King:Washington","98108":"Seattle:King:Washington","98109":"Seattle:King:Washington","98112":"Seattle:King:Washington","98115":"Seattle:King:Washington","98116":"Seattle:King:Washington","98117":"Seattle:King:Washington","98118":"Seattle:King:Washington","98119":"Seattle:King:Washington","98121":"Seattle:King:Washington","98122":"Seattle:King:Washington","98125":"Seattle:King:Washington","98126":"Seattle:King:Washington","98133":"Seattle:King:Washington","98134":"Seattle:King:Washington","98136":"Seattle:King:Washington","98144":"Seattle:King:Washington","98146":"Seattle:King:Washington","98154":"Seattle:King:Washington","98164":"Seattle:King:Washington","98177":"Seattle:King:Washington","98178":"Seattle:King:Washington","98188":"Seattle:King:Washington","98199":"Seattle:King:Washington","98004":"Bellevue:King:Washington","98005":"Bellevue:King:Washington","98006":"Bellevue:King:Washington","98007":"Bellevue:King:Washington","98008":"Bellevue:King:Washington","98033":"Kirkland:King:Washington","98034":"Kirkland:King:Washington","98052":"Redmond:King:Washington","98053":"Redmond:King:Washington","33101":"Miami:Miami-Dade:Florida","33109":"Miami Beach:Miami-Dade:Florida","33125":"Miami:Miami-Dade:Florida","33126":"Miami:Miami-Dade:Florida","33127":"Miami:Miami-Dade:Florida","33128":"Miami:Miami-Dade:Florida","33129":"Miami:Miami-Dade:Florida","33130":"Miami:Miami-Dade:Florida","33131":"Miami:Miami-Dade:Florida","33132":"Miami:Miami-Dade:Florida","33133":"Miami:Miami-Dade:Florida","33134":"Coral Gables:Miami-Dade:Florida","33135":"Miami:Miami-Dade:Florida","33136":"Miami:Miami-Dade:Florida","33137":"Miami:Miami-Dade:Florida","33138":"Miami:Miami-Dade:Florida","33139":"Miami Beach:Miami-Dade:Florida","33140":"Miami Beach:Miami-Dade:Florida","33141":"Miami Beach:Miami-Dade:Florida","33142":"Miami:Miami-Dade:Florida","33143":"Miami:Miami-Dade:Florida","33144":"Miami:Miami-Dade:Florida","33145":"Miami:Miami-Dade:Florida","33146":"Coral Gables:Miami-Dade:Florida","33149":"Key Biscayne:Miami-Dade:Florida","33150":"Miami:Miami-Dade:Florida","33154":"Bal Harbour:Miami-Dade:Florida","33155":"Miami:Miami-Dade:Florida","33156":"Miami:Miami-Dade:Florida","33157":"Miami:Miami-Dade:Florida","33158":"Miami:Miami-Dade:Florida","33160":"North Miami Beach:Miami-Dade:Florida","33161":"North Miami:Miami-Dade:Florida","33162":"North Miami Beach:Miami-Dade:Florida","33165":"Miami:Miami-Dade:Florida","33166":"Miami:Miami-Dade:Florida","33167":"Miami:Miami-Dade:Florida","33168":"Miami:Miami-Dade:Florida","33169":"Miami Gardens:Miami-Dade:Florida","33170":"Miami:Miami-Dade:Florida","33172":"Miami:Miami-Dade:Florida","33173":"Miami:Miami-Dade:Florida","33174":"Miami:Miami-Dade:Florida","33175":"Miami:Miami-Dade:Florida","33176":"Miami:Miami-Dade:Florida","33177":"Miami:Miami-Dade:Florida","33178":"Miami:Miami-Dade:Florida","33179":"Miami:Miami-Dade:Florida","33180":"Miami:Miami-Dade:Florida","33181":"Miami:Miami-Dade:Florida","33183":"Miami:Miami-Dade:Florida","33184":"Miami:Miami-Dade:Florida","33185":"Miami:Miami-Dade:Florida","33186":"Miami:Miami-Dade:Florida","33187":"Miami:Miami-Dade:Florida","33189":"Miami:Miami-Dade:Florida","33190":"Miami:Miami-Dade:Florida","33193":"Miami:Miami-Dade:Florida","33196":"Miami:Miami-Dade:Florida","80201":"Denver:Denver:Colorado","80202":"Denver:Denver:Colorado","80203":"Denver:Denver:Colorado","80204":"Denver:Denver:Colorado","80205":"Denver:Denver:Colorado","80206":"Denver:Denver:Colorado","80207":"Denver:Denver:Colorado","80209":"Denver:Denver:Colorado","80210":"Denver:Denver:Colorado","80211":"Denver:Denver:Colorado","80212":"Denver:Denver:Colorado","80216":"Denver:Denver:Colorado","80218":"Denver:Denver:Colorado","80219":"Denver:Denver:Colorado","80220":"Denver:Denver:Colorado","80221":"Denver:Denver:Colorado","80222":"Denver:Denver:Colorado","80223":"Denver:Denver:Colorado","80224":"Denver:Denver:Colorado","80227":"Denver:Denver:Colorado","80228":"Denver:Denver:Colorado","80229":"Denver:Denver:Colorado","80230":"Denver:Denver:Colorado","80231":"Denver:Denver:Colorado","80232":"Denver:Denver:Colorado","80234":"Denver:Denver:Colorado","80235":"Denver:Denver:Colorado","80236":"Denver:Denver:Colorado","80237":"Denver:Denver:Colorado","80238":"Denver:Denver:Colorado","80239":"Denver:Denver:Colorado","80246":"Denver:Denver:Colorado","80247":"Denver:Denver:Colorado","80249":"Denver:Denver:Colorado","73301":"Austin:Travis:Texas","78701":"Austin:Travis:Texas","78702":"Austin:Travis:Texas","78703":"Austin:Travis:Texas","78704":"Austin:Travis:Texas","78705":"Austin:Travis:Texas","78712":"Austin:Travis:Texas","78717":"Austin:Travis:Texas","78721":"Austin:Travis:Texas","78722":"Austin:Travis:Texas","78723":"Austin:Travis:Texas","78724":"Austin:Travis:Texas","78725":"Austin:Travis:Texas","78726":"Austin:Travis:Texas","78727":"Austin:Travis:Texas","78728":"Austin:Travis:Texas","78729":"Austin:Travis:Texas","78730":"Austin:Travis:Texas","78731":"Austin:Travis:Texas","78732":"Austin:Travis:Texas","78733":"Austin:Travis:Texas","78734":"Austin:Travis:Texas","78735":"Austin:Travis:Texas","78736":"Austin:Travis:Texas","78737":"Austin:Travis:Texas","78738":"Austin:Travis:Texas","78739":"Austin:Travis:Texas","78741":"Austin:Travis:Texas","78744":"Austin:Travis:Texas","78745":"Austin:Travis:Texas","78746":"Austin:Travis:Texas","78747":"Austin:Travis:Texas","78748":"Austin:Travis:Texas","78749":"Austin:Travis:Texas","78750":"Austin:Travis:Texas","78751":"Austin:Travis:Texas","78752":"Austin:Travis:Texas","78753":"Austin:Travis:Texas","78754":"Austin:Travis:Texas","78756":"Austin:Travis:Texas","78757":"Austin:Travis:Texas","78758":"Austin:Travis:Texas","78759":"Austin:Travis:Texas","20001":"Washington:District of Columbia:DC","20002":"Washington:District of Columbia:DC","20003":"Washington:District of Columbia:DC","20004":"Washington:District of Columbia:DC","20005":"Washington:District of Columbia:DC","20006":"Washington:District of Columbia:DC","20007":"Washington:District of Columbia:DC","20008":"Washington:District of Columbia:DC","20009":"Washington:District of Columbia:DC","20010":"Washington:District of Columbia:DC","20011":"Washington:District of Columbia:DC","20012":"Washington:District of Columbia:DC","20015":"Washington:District of Columbia:DC","20016":"Washington:District of Columbia:DC","20017":"Washington:District of Columbia:DC","20018":"Washington:District of Columbia:DC","20019":"Washington:District of Columbia:DC","20020":"Washington:District of Columbia:DC","20024":"Washington:District of Columbia:DC","20032":"Washington:District of Columbia:DC","20036":"Washington:District of Columbia:DC","20037":"Washington:District of Columbia:DC",
// ── NEVADA (added 2026-07-03; county names per NV Dept. of Taxation) ──
"89701":"Carson City:Carson City:Nevada","89702":"Carson City:Carson City:Nevada","89703":"Carson City:Carson City:Nevada","89704":"Carson City:Carson City:Nevada","89705":"Carson City:Carson City:Nevada","89706":"Carson City:Carson City:Nevada",
"89501":"Reno:Washoe:Nevada","89502":"Reno:Washoe:Nevada","89503":"Reno:Washoe:Nevada","89506":"Reno:Washoe:Nevada","89509":"Reno:Washoe:Nevada","89511":"Reno:Washoe:Nevada","89512":"Reno:Washoe:Nevada","89519":"Reno:Washoe:Nevada","89521":"Reno:Washoe:Nevada","89523":"Reno:Washoe:Nevada",
"89431":"Sparks:Washoe:Nevada","89434":"Sparks:Washoe:Nevada","89436":"Sparks:Washoe:Nevada","89441":"Sparks:Washoe:Nevada",
"89101":"Las Vegas:Clark:Nevada","89102":"Las Vegas:Clark:Nevada","89103":"Las Vegas:Clark:Nevada","89104":"Las Vegas:Clark:Nevada","89106":"Las Vegas:Clark:Nevada","89107":"Las Vegas:Clark:Nevada","89108":"Las Vegas:Clark:Nevada","89110":"Las Vegas:Clark:Nevada","89113":"Las Vegas:Clark:Nevada","89117":"Las Vegas:Clark:Nevada","89118":"Las Vegas:Clark:Nevada","89119":"Las Vegas:Clark:Nevada","89120":"Las Vegas:Clark:Nevada","89121":"Las Vegas:Clark:Nevada","89122":"Las Vegas:Clark:Nevada","89123":"Las Vegas:Clark:Nevada","89128":"Las Vegas:Clark:Nevada","89129":"Las Vegas:Clark:Nevada","89130":"Las Vegas:Clark:Nevada","89131":"Las Vegas:Clark:Nevada","89134":"Las Vegas:Clark:Nevada","89135":"Las Vegas:Clark:Nevada","89138":"Las Vegas:Clark:Nevada","89139":"Las Vegas:Clark:Nevada","89141":"Las Vegas:Clark:Nevada","89142":"Las Vegas:Clark:Nevada","89143":"Las Vegas:Clark:Nevada","89144":"Las Vegas:Clark:Nevada","89145":"Las Vegas:Clark:Nevada","89146":"Las Vegas:Clark:Nevada","89147":"Las Vegas:Clark:Nevada","89148":"Las Vegas:Clark:Nevada","89149":"Las Vegas:Clark:Nevada","89156":"Las Vegas:Clark:Nevada","89166":"Las Vegas:Clark:Nevada","89178":"Las Vegas:Clark:Nevada","89179":"Las Vegas:Clark:Nevada","89183":"Las Vegas:Clark:Nevada",
"89002":"Henderson:Clark:Nevada","89011":"Henderson:Clark:Nevada","89012":"Henderson:Clark:Nevada","89014":"Henderson:Clark:Nevada","89015":"Henderson:Clark:Nevada","89044":"Henderson:Clark:Nevada","89052":"Henderson:Clark:Nevada","89074":"Henderson:Clark:Nevada",
"89030":"North Las Vegas:Clark:Nevada","89031":"North Las Vegas:Clark:Nevada","89032":"North Las Vegas:Clark:Nevada","89081":"North Las Vegas:Clark:Nevada","89084":"North Las Vegas:Clark:Nevada","89085":"North Las Vegas:Clark:Nevada","89086":"North Las Vegas:Clark:Nevada",
"89005":"Boulder City:Clark:Nevada","89027":"Mesquite:Clark:Nevada",
"89406":"Fallon:Churchill:Nevada","89408":"Fernley:Lyon:Nevada","89403":"Dayton:Lyon:Nevada","89447":"Yerington:Lyon:Nevada",
"89423":"Minden:Douglas:Nevada","89410":"Gardnerville:Douglas:Nevada","89460":"Gardnerville:Douglas:Nevada",
"89801":"Elko:Elko:Nevada","89815":"Spring Creek:Elko:Nevada",
"89445":"Winnemucca:Humboldt:Nevada","89301":"Ely:White Pine:Nevada","89049":"Tonopah:Nye:Nevada",
"89048":"Pahrump:Nye:Nevada","89060":"Pahrump:Nye:Nevada","89061":"Pahrump:Nye:Nevada",
"89419":"Lovelock:Pershing:Nevada","89820":"Battle Mountain:Lander:Nevada","89316":"Eureka:Eureka:Nevada",
"89043":"Pioche:Lincoln:Nevada","89440":"Virginia City:Storey:Nevada","89415":"Hawthorne:Mineral:Nevada","89013":"Goldfield:Esmeralda:Nevada"};
const lookupZip = (zip) => { const e = ZIP_DATA[zip]; if (!e) return null; const parts = e.split(":"); const STATE_ALIAS = {"DC":"District of Columbia","New York":"New York","Illinois":"Illinois","Texas":"Texas","Arizona":"Arizona","Washington":"Washington","Florida":"Florida","Colorado":"Colorado"}; if (parts.length === 3) { const st = STATE_ALIAS[parts[2]] || parts[2]; return { city: parts[0], county: parts[1], state: st }; } return { city: parts[0], county: parts[1], state: "California" }; };
// Lookups the listing / plan / place prefill mappers need, and the step that
// turns a mapper's partial state into a full scenario. Shared by the ?listing=
// effect and the flyer save, so a saved flyer scenario is built exactly like
// the one on screen.
const LISTING_PREFILL_DEPS = { lookupZip, cityNames: CITY_NAMES, stateMap: STATE_MAP, getAutoTaxRate };
function freshPlans(rawPlans, blank) {
 return rawPlans.map(({ name: n, prefill: pf }) => {
  const st = { ...blank, ...pf };
  // No note rate on the flyer → leave the rate unlocked so live rates fill it
  // (loadState marks any present `rate` as manual).
  if (pf.rate === undefined) delete st.rate;
  // Transfer-tax city, seeded explicitly: its auto-sync effect only re-fires
  // on a city/state CHANGE, and the blank state says "Not listed".
  if (st.propertyState && st.city) {
   st.transferTaxCity = getTTCitiesForState(st.propertyState).includes(st.city) ? st.city : "Not listed";
  }
  return { name: n, prefill: pf, fresh: st };
 });
}
// HUD 2024 Area Median Income by county/MSA for California DPA eligibility
// Transfer-tax tiers + lookups live in data/transferTax.js.
const MAX_DTI = { Conventional: 0.50, FHA: 0.57, Jumbo: 0.43, VA: 0.60, USDA: 0.50, HELOC: HELOC_RULES.maxDti };
// DSCR / Asset Qualifier / HELOC added 2026-10-21 (lib/nonQm.js). DSCR and
// Asset Qualifier don't qualify on DTI at all; HELOC means 1st + HELOC on a
// purchase and a standalone HELOC behind the current first on a refi.
const LOAN_TYPES = ["Conventional", "FHA", "VA", "Jumbo", "USDA", "DSCR", "Fix & Flip", "Asset Qualifier", "HELOC", "All In One"];
// Per-scenario inputs for those products, persisted as one `nonQm` object.
//   borrowerAge / householdSize / dependents / otherFinancedHomes → Asset Qualifier tests
//   helocFirstLtv → 1st + HELOC split (first lien %, capped at 80)
//   helocRate → null = estimate off the first-lien rate until the LO enters a quote
//   helocLine / helocDraw → standalone line size and amount drawn at closing (null = max / full)
const NONQM_DEFAULTS = { borrowerAge: null, householdSize: 2, dependents: 0, otherFinancedHomes: 0, helocFirstLtv: 80, helocRate: null, helocLine: null, helocDraw: null };
const HELOC_RATE_EST_SPREAD = 1.25;
const VA_USAGE = ["First Use", "Subsequent", "Disabled"];
// VA_FUNDING_FEES moved to lib/finance.js
const PROP_TYPES = ["Single Family", "Single Family with ADU", "Condo", "Townhouse", "2-Unit", "3-Unit", "4-Unit"];
// FHFA national baseline conforming limits by unit count (src/data/loanLimits.js,
// refreshed each November). High-balance ceiling = 150% of baseline.
const CONF_LIMITS = CONF_BASELINE;
// An ADU does NOT change the unit count — agencies still underwrite an SFR with
// an accessory dwelling unit as a 1-unit property (1-unit loan limits, 1-unit
// appraisal). Only its rentability differs, which RENTAL_UNITS below carries.
const UNIT_COUNT = { "Single Family": 1, "Single Family with ADU": 1, "Condo": 1, "Townhouse": 1, "2-Unit": 2, "3-Unit": 3, "4-Unit": 4 };
// Rentable units the borrower does NOT occupy — the ones whose rent can be
// counted on a PRIMARY residence (Christo 2026-07-21). An ADU counts one; a
// duplex/triplex/fourplex counts units−1. Everything else is zero, so a plain
// SFR/condo primary never shows a rent field.
const RENTAL_UNITS = { "Single Family with ADU": 1, "2-Unit": 1, "3-Unit": 2, "4-Unit": 3 };
// A 2–4 unit owner can live in more than one unit, even all of them (Christo
// 2026-10-27), so the rented count is units minus the units occupied and can
// reach zero. An ADU stays one rentable unit.
const getRentalUnits = (pt, occupied = 1) => {
 const base = RENTAL_UNITS[pt] || 0;
 const units = UNIT_COUNT[pt] || 1;
 if (units <= 1) return base;
 return units - Math.max(1, Math.min(units, Number(occupied) || 1));
};
// National fallbacks only. `getHighBalLimit` here returns the statutory CEILING
// (150% of baseline), which is correct ONLY in the highest-cost counties — real
// per-county high-balance limits sit anywhere between baseline and ceiling
// (Sonoma CA is $897,000, King WA $1,063,750, not the $1,283,100 ceiling). The component
// uses the county-aware lookup in src/data/loanLimits.js and only falls back to
// these when the county is unknown. (Christo 2026-07-21.)
const getConfLimit = (pt) => CONF_LIMITS[UNIT_COUNT[pt] || 1] || CONF_LIMITS[1];
const getHighBalLimit = (pt) => Math.round(getConfLimit(pt) * 1.5);
const DEBT_TYPES = ["Mortgage", "HELOC", "Auto Loan", "Auto Lease", "Student Loan", "Revolving", "Installment", "Collection", "Other"];
// Note: value "Yes - POC" is kept for backward compat with saved scenarios,
// but the label now reads "Yes - before closing" to match what the field
// actually means (paid off outside of escrow, prior to closing).
const PAYOFF_OPTIONS = ["No", "Yes - at Escrow", { value: "Yes - POC", label: "Yes - before closing" }, "Omit"];
const PAY_TYPES = ["Salary", "Hourly", "Overtime", "Bonus", "Commission", "Self-Employment", "RSU", "Rental", "Retirement", "Social Security", "Disability", "Child Support", "Alimony", "Other"];
const ASSET_TYPES = ["Checking", "Saving", "Money Market", "Mutual Fund", "Stocks", "Bonds", "Retirement", "Gift", "Gift of Equity", "Trust", "Bridge Loan", "Other"];
const RESERVE_FACTORS = { Checking: 1, Saving: 1, "Money Market": 1, "Mutual Fund": 1, Stocks: 0.7, Bonds: 0.7, Retirement: 0.6, Gift: null, "Gift of Equity": null, Trust: 1, "Bridge Loan": 1, Other: 1 };
// REO property types (matches Christo's spreadsheet dropdown).
const REO_PROPERTY_TYPES = ["Single Family", "Duplex", "Triplex", "4-plex", "Condo", "Townhouse", "PUD", "Land", "Commercial"];
// REO occupancy types (matches the spreadsheet "Occup." dropdown).
//  "(Subj)" = subject property — the one being purchased/refinanced. Departing = current primary about to leave.
const REO_OCCUPANCY_TYPES = ["Primary", "Primary (Subj)", "Departing", "Second", "Second (Subj)", "Invest.", "Invest. (Subj)"];
// Map granular occupancy → propUse (used by the existing DTI calc that applies the 75% investment netting rule).
const occupancyToPropUse = (occ) => {
 if (!occ) return "Investment";
 if (occ.startsWith("Primary") || occ === "Departing") return "Primary";
 if (occ.startsWith("Second")) return "Second Home";
 return "Investment";
};
// Loan-type-aware reserves factor:
//   Gift / Gift of Equity → always 0% (per Christo: gifts don't count toward reserves)
//   Jumbo → liquidity haircuts apply (Stocks 70%, Retirement 60%, etc. per RESERVE_FACTORS)
//   Conv / FHA / VA → all qualifying assets count at 100%
const getReserveFactor = (accountType, loanType) => {
 if (accountType === "Gift" || accountType === "Gift of Equity") return 0;
 // Non-QM reserves take the same liquidity haircuts as Jumbo.
 if (loanType === "Jumbo" || loanType === "DSCR" || loanType === "Asset Qualifier" || loanType === "Fix & Flip") {
  const f = RESERVE_FACTORS[accountType];
  return (f === null || f === undefined) ? 1 : f;
 }
 return 1;
};
const FILING_STATUSES = [{value:"Single",label:"Single"},{value:"MFJ",label:"Married Filing Jointly"},{value:"MFS",label:"Married Filing Separately"},{value:"HOH",label:"Head of Household"}];
// FED_BRACKETS / FED_STD_DEDUCTION / STATE_TAX / STATE_NAMES moved to lib/finance.js
// progressiveTax moved to lib/finance.js
function fmt(v, compact) { if (PRIVACY) return "$•••••"; if (v == null || !isFinite(v) || isNaN(v)) return "$0"; if (compact && Math.abs(v) >= 1e6) return "$" + (v/1e6).toFixed(1) + "M"; if (compact && Math.abs(v) >= 1e4) return "$" + (v/1e3).toFixed(0) + "K"; return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(v); }
function fmt2(v) { if (PRIVACY) return "$•••••"; return v == null || !isFinite(v) || isNaN(v) ? "$0.00" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v); }
function pct(v, d = 1) { if (PRIVACY) return "••.•%"; return ((v || 0) * 100).toFixed(d) + "%"; }
// ── DRY Helpers ──────────────────────────────────────────────────────────────
// toMonthly moved to lib/finance.js
// calcPI moved to lib/finance.js
// calcBalance moved to lib/finance.js
// calcAPR moved to lib/finance.js
// getPMIRate moved to lib/finance.js
// getFHAMipRate moved to lib/finance.js
let PRIVACY = false;
function priv(str) { if (!PRIVACY) return str; if (typeof str !== "string") str = String(str); return str.replace(/\$[\d,]+\.?\d*/g, "$•••••").replace(/(?<!\w)\d{4,}(?!\w)/g, m => "•".repeat(m.length)); }
// DARK/LIGHT theme tokens moved to lib/theme.js (audit L-4)
let T = themeFor(true, "blueprint", false);
// On a colored background (Settings → Appearance → Background) the 6%-alpha
// pillBg is effectively clear, yet the tone rule counts it as a surface and
// keeps its theme text colors: segmented toggles went blue-on-blue (Learn tab,
// 2026-10-31). Near-solid pills read on any color. Constant objects so T's
// reference stays stable per mode.
// onColor turns on the colored-background treatments in lib/onColor.js; the
// glass goes near-solid because half-clear white over Plaid blue read as pale
// blue under white text (Chris 2026-11-18).
// (The on-color token sets live in lib/theme.js `themeFor` since 2026-11-29.)
function InfoTip({ text }) {
 const [open, setOpen] = useState(false);
 useEscape(open, () => setOpen(false));
 const toggle = e => { e.preventDefault(); e.stopPropagation(); setOpen(o => !o); };
 // Keyboard-reachable, and a ~32px hit area around the 18px dot (padding
 // cancelled by an equal negative margin, so layout is unchanged) — QA
 // 2026-10-27: the dot was a bare span, too small to tap, unreachable by Tab.
 return (<span style={{ position: "relative", display: "inline-flex", marginLeft: 5, verticalAlign: "middle" }}
  onClick={e => { e.preventDefault(); e.stopPropagation(); }}>
  <span role="button" tabIndex={0} aria-label="More info" aria-expanded={open} onClick={toggle}
   onKeyDown={e => { if (e.key === "Enter" || e.key === " ") toggle(e); }}
   style={{ display: "inline-flex", padding: 7, margin: -7, cursor: "pointer", borderRadius: "50%" }}>
  <span style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 18, height: 18, borderRadius: "50%", background: open ? T.blue : `${T.blue}20`, color: open ? "#fff" : T.blue, fontSize: 11, fontWeight: 700, fontFamily: FONT, lineHeight: 1, transition: "all 0.2s", userSelect: "none" }}>i</span>
  </span>
  {open && (
   <div style={{ position: "fixed", top: 0, left: 0, right: 0, bottom: 0, zIndex: 99999, display: "flex", alignItems: "center", justifyContent: "center" }}>
    <div onClick={e => { e.preventDefault(); e.stopPropagation(); setOpen(false); }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, background: "rgba(0,0,0,0.35)" }} />
    <div style={{ position: "relative", zIndex: 1, background: T.card, border: `1px solid ${T.separator}`, borderRadius: 14, padding: "18px 20px", fontSize: 13, lineHeight: 1.6, color: T.textSecondary, width: "min(280px, 85vw)", boxShadow: "0 8px 30px rgba(0,0,0,0.25)" }}>
     <div style={{ fontSize: 13, lineHeight: 1.6, whiteSpace: "pre-line" }}>{text}</div>
     <button onClick={e => { e.preventDefault(); e.stopPropagation(); setOpen(false); }} style={{ marginTop: 12, width: "100%", padding: "10px 0", background: T.cta || T.blue, border: "none", borderRadius: 10, fontSize: 13, fontWeight: 600, color: "#fff", cursor: "pointer", fontFamily: FONT }}>Got it</button>
    </div>
   </div>
  )}
 </span>);
}
// View-only scenario (borrower share link, Christo 2026-10-12): the content
// area is wrapped in this provider and the shared input primitives below read
// it — Inp/TextInp go readOnly, Sel/SearchSelect go disabled. Raw inputs in
// the content files are caught by the capture guard on the content root.
const ReadOnlyContext = React.createContext(false);
// htmlFor (optional) ties the visible label to its control for screen readers
// and click-to-focus. Inp/Sel/TextInp pass a useId()-generated id.
function FieldLabel({ label, tip, req, filled, htmlFor }) {
 if (!label) return null;
 const Tag = htmlFor ? "label" : "div";
 return (<Tag htmlFor={htmlFor} style={{ display: "flex", alignItems: "center", fontSize: 13, fontWeight: 500, color: T.textSecondary, marginBottom: 6, fontFamily: FONT }}>{label}{req && !filled && <span style={{ color: T.red, marginLeft: 3, fontSize: 13, fontWeight: 700, lineHeight: 1 }}>*</span>}{tip && <InfoTip text={tip} />}</Tag>);
}
function Inp({ label, value, onChange, prefix = "$", suffix, step = 1, min = 0, max, sm, type, tip, req, placeholder, readOnly: readOnlyProp, rightSlot, inputMode, pattern, autoComplete, ariaLabel, lg, fieldBg }) {
 const readOnly = React.useContext(ReadOnlyContext) || readOnlyProp;
 const [focused, setFocused] = useState(false);
 const [editStr, setEditStr] = useState(null);
 const inputId = useId();
 const inputRef = useRef(null);
 const cursorRef = useRef(null);
 const debounceRef = useRef(null);
 const isText = type === "text";
 // Defensive: coerce undefined/null/NaN numeric values to 0 so the input
 // never renders the string "undefined" if state hasn't been hydrated yet.
 const safeValue = isText ? (value ?? "") : (value == null || (typeof value === "number" && isNaN(value)) ? 0 : value);
 const filled = isText ? (safeValue !== "") : (safeValue !== 0 && safeValue !== "");
 const clamp = (n) => { if (isNaN(n)) return 0; if (min !== undefined && n < min) return min; if (max !== undefined && n > max) return max; return n; };
 const fmtComma = (n) => { if (n === "" || n == null) return ""; if (n === 0) return "0"; const parts = String(n).split("."); parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ","); return parts.join("."); };
 const display = isText ? safeValue : (editStr !== null ? editStr : (safeValue === 0 && focused ? "" : fmtComma(safeValue)));
 const wasFocused = useRef(false);
 useEffect(() => { if (cursorRef.current !== null && inputRef.current) { if (wasFocused.current) inputRef.current.focus(); inputRef.current.setSelectionRange(cursorRef.current, cursorRef.current); cursorRef.current = null; } });
 useEffect(() => { if (!focused && wasFocused.current && inputRef.current && document.activeElement !== inputRef.current) { inputRef.current.focus(); } }, [value]);
 useEffect(() => { return () => { if (debounceRef.current) clearTimeout(debounceRef.current); }; }, []);
 return (<div style={{ marginBottom: sm ? 6 : 14 }}>
  <FieldLabel label={label} tip={tip} req={req} filled={filled} htmlFor={inputId} />
  {/* Same box height everywhere (Christo 2026-10-01: price and down boxes
      didn't match): the border stays 1px and focus draws a ring instead of a
      2px border, the row has a fixed minimum height, and the prefix can't
      add line height. */}
  <div style={{ display: "flex", alignItems: "center", boxSizing: "border-box", minHeight: sm ? 42 : 50, background: fieldBg || T.inputBg, borderRadius: 12, padding: sm ? "0 12px" : "0 14px", border: `1px solid ${focused ? T.blue : T.inputBorder}`, boxShadow: focused ? `0 0 0 1px ${T.blue}` : "none", transition: "border-color 0.2s, box-shadow 0.2s" }}>
   {prefix && !isText && <span style={{ color: T.textSecondary, fontSize: sm ? 14 : 17, fontWeight: 600, marginRight: 4, fontFamily: FONT, lineHeight: 1 }}>{prefix}</span>}
   <input ref={inputRef} id={inputId} aria-label={ariaLabel} type="text" inputMode={inputMode || (isText ? "text" : "decimal")} pattern={pattern} autoComplete={autoComplete} readOnly={readOnly} value={display} onFocus={() => { if (readOnly) return; setFocused(true); wasFocused.current = true; setEditStr(null); }} onBlur={() => { setFocused(false); wasFocused.current = false; if (readOnly) { setEditStr(null); return; } if (debounceRef.current) { clearTimeout(debounceRef.current); debounceRef.current = null; } if (editStr !== null) { const n = clamp(parseFloat(editStr.replace(/,/g, ""))); onChange(isNaN(n) ? 0 : n); setEditStr(null); } else if (!isText) { onChange(clamp(value)); } }} onChange={e => { if (isText) return onChange(e.target.value); const money = prefix === "$"; /* Paste cleanup (QA 2026-10-27): money takes "$850,000.00" / "850k"; small-range fields (rates, percents — never comma-grouped) read a lone comma as the decimal mark ("7,25"). */ const smallRange = !money && max !== undefined && max <= 100; let raw = smallRange && /^\s*-?\d*,\d+\s*%?\s*$/.test(e.target.value) ? e.target.value.replace(",", ".") : e.target.value.replace(/,/g, ""); const pasted = money ? raw.replace(/[\s$]/g, "").replace(/^(-?\d*\.?\d+)([kKmM])$/, (_, n, u) => String(parseFloat(n) * (/k/i.test(u) ? 1e3 : 1e6))) : raw.replace(/\s/g, "").replace(/%$/, ""); const normalized = pasted !== raw || raw !== e.target.value.replace(/,/g, ""); raw = pasted; if (normalized && (raw === "" || raw.startsWith("-"))) return; if (raw === "" || raw === "-") { setEditStr(""); if (debounceRef.current) clearTimeout(debounceRef.current); debounceRef.current = setTimeout(() => onChange(0), 300); return; } if (/^-?\d*\.?\d*$/.test(raw)) { const dotIdx = raw.indexOf("."); const intPart = dotIdx >= 0 ? raw.slice(0, dotIdx) : raw; const decPart = dotIdx >= 0 ? raw.slice(dotIdx) : ""; const fmtInt = intPart.replace(/^(-?)0+(\d)/, "$1$2").replace(/\B(?=(\d{3})+(?!\d))/g, ","); const formatted = fmtInt + decPart; const cursorPos = e.target.selectionStart; const commasBefore = (e.target.value.slice(0, cursorPos).match(/,/g) || []).length; const digitsBeforeCursor = cursorPos - commasBefore; let newCursor = 0, digitsSeen = 0; for (let i = 0; i < formatted.length; i++) { if (formatted[i] !== ",") digitsSeen++; if (digitsSeen >= digitsBeforeCursor) { newCursor = i + 1; break; } } if (digitsBeforeCursor === 0) newCursor = 0; cursorRef.current = normalized ? formatted.length : newCursor; setEditStr(formatted); const n = parseFloat(raw); if (!isNaN(n)) { if (debounceRef.current) clearTimeout(debounceRef.current); debounceRef.current = setTimeout(() => onChange(n), 150); } } }} min={isText ? undefined : min} step={isText ? undefined : step}
    placeholder={placeholder || ""}
    /* No negative tracking on numerals. -0.02em is display-headline styling;
       at 15px it computes to -0.3px and closes the gap between a digit and
       its decimal point, so "7.126" reads as though it's colliding (Christo
       2026-07-28). Tabular figures also do NOT inherit into form controls —
       browsers reset font properties on inputs — so the brand's tabular-nums
       rule has to be restated here or every input renders proportional. */
    style={{ background: "transparent", border: "none", outline: "none", color: T.text, fontSize: lg ? 19 : sm ? 15 : 17, fontWeight: lg ? 700 : isText ? 500 : 600, fontFamily: FONT, width: "100%", letterSpacing: "normal", fontVariantNumeric: "tabular-nums" }} />
   {suffix && <span style={{ color: T.textTertiary, fontSize: lg ? 14 : 13, fontWeight: lg ? 500 : 400, marginLeft: 6, fontFamily: FONT }}>{suffix}</span>}
   {rightSlot && <div style={{ marginLeft: 8, flexShrink: 0 }}>{rightSlot}</div>}
  </div>
 </div>);
}
function Sel({ label, value, onChange, options, sm, tip, req }) {
 const selId = useId();
 const ro = React.useContext(ReadOnlyContext);
 return (<div style={{ marginBottom: sm ? 6 : 14 }}>
  <FieldLabel label={label} tip={tip} req={req} filled={value !== ""} htmlFor={selId} />
  <select id={selId} value={value} disabled={ro} onChange={e => { if (!ro) onChange(e.target.value); }}
   /* Same minimum height as Inp (Christo 2026-10-21: the loan-type dropdowns
      sat shorter than the balance and rate boxes beside them). */
   style={{ width: "100%", boxSizing: "border-box", minHeight: sm ? 42 : 50, background: T.inputBg, borderRadius: 12, border: `1px solid ${T.inputBorder}`, padding: sm ? "10px 12px" : "12px 14px", color: T.text, fontSize: sm ? 13 : 15, fontWeight: 500, outline: "none", cursor: ro ? "default" : "pointer", fontFamily: FONT, WebkitAppearance: "none", opacity: 1 }}>
   {options.map(o => <option key={typeof o === "string" ? o : o.value} value={typeof o === "string" ? o : o.value}>{typeof o === "string" ? o : o.label}</option>)}
  </select>
 </div>);
}
function TextInp({ label, value, onChange, placeholder, sm, tip, req, inputMode, pattern }) {
 const textId = useId();
 const ro = React.useContext(ReadOnlyContext);
 return (<div style={{ marginBottom: sm ? 6 : 14 }}>
  <FieldLabel label={label} tip={tip} req={req} filled={value !== ""} htmlFor={textId} />
  <input id={textId} value={value} readOnly={ro} onChange={e => { if (!ro) onChange(e.target.value); }} placeholder={placeholder}
   inputMode={inputMode} pattern={pattern}
   /* Same minimum height as Inp and Sel (Chris 2026-12-03: the Assets bank
      name box sat shorter than the boxes beside it). */
   style={{ width: "100%", boxSizing: "border-box", minHeight: sm ? 42 : 50, background: T.inputBg, borderRadius: 12, border: `1px solid ${T.inputBorder}`, padding: sm ? "10px 12px" : "12px 14px", color: T.text, fontSize: sm ? 13 : 15, outline: "none", fontFamily: FONT }} />
 </div>);
}
// ═══ ADDRESS AUTOCOMPLETE (Google Places) ═══
// Extracted to src/components/AddressAutocomplete.jsx (A3) so PricePoint's
// Live "search any address" reuses the same component. This thin wrapper
// preserves Blueprint's original API and rendering: FieldLabel header, the
// active theme object T, and full state names ("CA" → "California").
// `compact` drops the label and margin for the Quick Start strip, which
// labels the cell with its own overline.
function AddressAutocomplete({ onSelect, value, onChange, placeholder, compact = false }) {
 return (
  <PlacesAddressInput
   onSelect={onSelect} value={value} onChange={onChange} placeholder={placeholder}
   T={T} stateFormat="full"
   label={compact ? null : <FieldLabel label="Property Address" req filled={value !== ""} />}
   {...(compact ? {
    containerStyle: { marginBottom: 0 },
    inputStyle: { width: "100%", boxSizing: "border-box", height: 42, background: T.inputBg, borderRadius: 12, border: `1px solid ${T.inputBorder}`, padding: "0 36px 0 12px", color: T.text, fontSize: 14, outline: "none", fontFamily: FONT, WebkitAppearance: "none" },
   } : {})}
  />
 );
}
function SearchSelect({ label, value, onChange, options, tip, req }) {
 const ro = React.useContext(ReadOnlyContext);
 const [open, setOpen] = useState(false);
 const [search, setSearch] = useState("");
 const ref = useRef(null);
 const filtered = options.filter(o => o.toLowerCase().includes(search.toLowerCase()));
 useEffect(() => { const h = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); }; document.addEventListener("mousedown", h); return () => document.removeEventListener("mousedown", h); }, []);
 return (<div style={{ marginBottom: 14, position: "relative" }} ref={ref}>
  <FieldLabel label={label} tip={tip} req={req} filled={value !== ""} />
  <div onClick={() => { if (!ro) setOpen(!open); }} aria-disabled={ro || undefined} style={{ background: T.inputBg, borderRadius: 12, border: `1px solid ${open ? T.blue : T.inputBorder}`, padding: "12px 14px", color: T.text, fontSize: 15, cursor: ro ? "default" : "pointer", fontFamily: FONT, fontWeight: 500 }}>{value || "Select..."}</div>
  {open && !ro && (<div style={{ position: "absolute", top: "100%", left: 0, right: 0, zIndex: 100, background: T.card, boxShadow: "0 8px 32px rgba(0,0,0,0.3)", borderRadius: 14, marginTop: 4, maxHeight: 220, overflow: "auto" }}>
   <input placeholder="Search..." value={search} onChange={e => setSearch(e.target.value)} autoFocus style={{ width: "calc(100% - 28px)", margin: "10px 14px", background: T.inputBg, border: `1px solid ${T.inputBorder}`, borderRadius: 10, padding: "10px 12px", color: T.text, fontSize: 14, outline: "none", fontFamily: FONT }} />
   {filtered.map(o => (<div key={o} onClick={() => { onChange(o); setOpen(false); setSearch(""); }} style={{ padding: "10px 14px", cursor: "pointer", color: o === value ? T.blue : T.text, fontSize: 14, fontWeight: o === value ? 600 : 400, fontFamily: FONT, borderBottom: `1px solid ${T.separator}` }}>{o}</div>))}
  </div>)}
 </div>);
}
function Hero({ value, label, color, sub, small, light }) {
 // Two render modes:
 //  - default (light=false): full-width SOLID indigo banner with white text
 //    used as section-level header (Quick Start, Cash to Close, etc.)
 //  - light=true: SOFT light-indigo gradient + colored text + 1px border
 //    used as a sub-section card (Total Interest, etc.) so it sits under
 //    a darker section banner without competing visually
 const accent = color || T.blue;
 if (light) {
  return (<div style={{
    // The gradient alone is 5–9% alpha, so the blueprint canvas read straight
    // through (Christo 2026-07-19). Layered over cardGlass it stays a glass
    // card — 75% opaque, 25% see-through — instead of a window.
    background: `linear-gradient(135deg, ${accent}18, ${accent}0c), ${T.cardGlass}`,
    border: `1px solid ${accent}38`,
    padding: small ? "14px 18px" : "18px 22px",
    borderRadius: 14,
    marginBottom: 12,
  }}>
   <div style={{ fontSize: small ? 22 : 28, fontWeight: 700, fontFamily: FONT, color: accent, letterSpacing: "-0.02em", lineHeight: 1.15 }}>{value}</div>
   {(label || sub) && (
     <div style={{ fontSize: 13, fontWeight: 500, color: T.textSecondary, marginTop: 4, fontFamily: FONT }}>
       {label}{sub && <span style={{ color: T.textTertiary }}> · {sub}</span>}
     </div>
   )}
  </div>);
 }
 // Slim banner profile per Christo (2026-05-02) — shorter padding + smaller
 // title so section banners don't dominate the vertical scroll.
 // A blue (or default) banner takes the section-banner navy like Quick Start;
 // green/red stay, they carry the verdict.
 return (<div style={{
   background: accent === T.blue ? T.banner : accent,
   padding: small ? "8px 16px" : "10px 18px",
   borderRadius: 12,
   marginBottom: 10,
   marginLeft: -2,
   marginRight: -2,
 }}>
  <div style={{ fontSize: small ? 16 : 20, fontWeight: 700, fontFamily: FONT, color: "#fff", letterSpacing: "-0.02em", lineHeight: 1.2 }}>{value}</div>
  {(label || sub) && (
    <div style={{ fontSize: 11, fontWeight: 500, color: "rgba(255,255,255,0.85)", marginTop: 2, fontFamily: FONT }}>
      {label}{sub && <span style={{ color: "rgba(255,255,255,0.65)" }}> · {sub}</span>}
    </div>
  )}
 </div>);
}
// Settings shell — same bordered card + blue banner strip that heads the
// Assets / Debts / Income / REO tables (Christo 2026-09-23 "same restyle for
// the settings section"). tone="danger" swaps the strip to red.
function SetShell({ title, meta, tone, children }) {
 const c = tone === "danger" ? T.red : T.blue;
 return (
  <div style={{ border: `1px solid ${tone === "danger" ? c + "40" : T.cardBorder}`, borderRadius: 14, background: T.card, marginTop: 18, marginBottom: 0, overflow: "hidden", breakInside: "avoid", display: "inline-block", width: "100%", boxSizing: "border-box" }}>
   <div style={{ background: tone === "danger" ? `linear-gradient(135deg, ${c}18, ${c}0c)` : T.subHead, color: tone === "danger" ? c : T.subHeadText, borderBottom: `1px solid ${tone === "danger" ? c + "38" : T.subHeadBorder}`, padding: "10px 16px", fontSize: 12, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", fontFamily: FONT, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
    <span>{title}</span>
    {meta && <span style={{ fontSize: 11, opacity: 0.85, letterSpacing: 0.5, textTransform: "none", fontWeight: 600 }}>{meta}</span>}
   </div>
   <div style={{ padding: "4px 16px 14px" }}>{children}</div>
  </div>
 );
}
// Sub-banner inside a SetShell body (full-bleed against its 16px padding).
function SetSub({ title }) {
 return (
  <div style={{ margin: "14px -16px 12px", background: T.subFoot, borderTop: `1px solid ${T.subHeadBorder}`, borderBottom: `1px solid ${T.subHeadBorder}`, color: T.subHeadText, padding: "8px 16px", fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", fontFamily: FONT }}>{title}</div>
 );
}
// One settings row: title + helper text on the left, control on the right,
// hairline between rows (the Assets row rhythm).
function SetRow({ title, sub, right, children, last, titleColor }) {
 return (
  <div style={{ padding: "12px 0", borderBottom: last ? "none" : `1px solid ${T.separator}` }}>
   <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
    <div style={{ minWidth: 0 }}>
     <div style={{ fontSize: 14, fontWeight: 600, color: titleColor || T.text, fontFamily: FONT }}>{title}</div>
     {sub && <div style={{ fontSize: 12, color: T.textTertiary, marginTop: 2, lineHeight: 1.45, fontFamily: FONT }}>{sub}</div>}
    </div>
    {right && <div style={{ flexShrink: 0 }}>{right}</div>}
   </div>
   {children && <div style={{ marginTop: 10 }}>{children}</div>}
  </div>
 );
}
function SetSwitch({ on, onClick, label }) {
 return (
  <button type="button" role="switch" aria-checked={!!on} aria-label={label} onClick={onClick} style={{ width: 52, height: 30, borderRadius: 15, background: on ? T.green : T.ringTrack, border: "none", cursor: "pointer", position: "relative", transition: "background 0.3s", flexShrink: 0 }}>
   <div style={{ width: 24, height: 24, borderRadius: "50%", background: "#FFF", position: "absolute", top: 3, left: on ? 25 : 3, transition: "left 0.3s", boxShadow: "0 1px 3px rgba(0,0,0,0.25)" }} />
  </button>
 );
}
function Card({ children, style: s, onClick, pad, pastel, plaid }) {
 // Callers tint a card with `background: `${T.blue}08``, which REPLACED the
 // solid fill and let the blueprint canvas read through (Christo 2026-07-19).
 // Composite any plain-color caller background over cardGlass instead — same
 // hue, and the surface reads as a glass card (75% opaque / 25% see-through)
 // rather than a window. Gradients/keywords pass through untouched.
 const bg = s && isTranslucentColor(s.background) ? tintOver(s.background, T.cardGlass) : undefined;
 // A section's summary cards, the one row meant to draw the eye (Chris
 // 2026-11-29, was a pale aqua → lavender wash that sat too close to the
 // graph paper). `plaid`: the headline total on the full Plaid band, white
 // type (callers set their own text colors). `pastel`: the detail cards under
 // it, a normal card with a thin Plaid edge along the top.
 // Plaid brand only: under the Blueprint brand both are plain cards, as they
 // were before 2026-11-20.
 const tile = !T.plaid ? null : plaid ? T.band
  : pastel ? { background: `${PLAID_EDGE} top / 100% 4px no-repeat, ${T.card}`, border: `1px solid ${T.cardBorder}` } : null;
 return (<div onClick={onClick} style={{ background: T.card, borderRadius: 16, padding: pad || 18, boxShadow: T.cardShadow, marginBottom: 12, cursor: onClick ? "pointer" : "default", ...tile, ...s, ...(bg ? { background: bg } : {}) }}>{children}</div>);
}
function Sec({ title, color, children, action, onAction, hero }) {
 // `hero` renders the same full-width banner OverviewTab uses for its
 // top-level sections (Quick Start), so a section that reads as a peer of
 // those looks like one (Christo 2026-07-28). No chevron: Sec doesn't
 // collapse, and borrowing the affordance would promise a control that
 // isn't there.
 if (hero) {
  return (<>
   <div style={{ marginTop: 20, marginBottom: 10, background: T.banner, padding: "10px 18px", borderRadius: 12, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
    <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700, fontFamily: FONT, color: "#fff", letterSpacing: "-0.02em", lineHeight: 1.2 }}>{title}</h2>
    {action && <button onClick={onAction} style={{ background: "none", border: "none", color: "rgba(255,255,255,0.9)", fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: FONT }}>{action}</button>}
   </div>
   {children}
  </>);
 }
 return (<>
  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: 28, marginBottom: 12, paddingLeft: 4 }}>
   <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, fontFamily: FONT, color: color || T.text, letterSpacing: "-0.02em" }}>{title}</h2>
   {action && <button onClick={onAction} style={{ background: "none", border: "none", color: T.blue, fontSize: 15, fontWeight: 500, cursor: "pointer", fontFamily: FONT }}>{action}</button>}
  </div>
  {children}
 </>);
}
function MRow({ label, value, sub, color, bold, indent, tip }) {
 return (<div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, padding: indent ? "8px 0 8px 16px" : "10px 0", borderBottom: `1px solid ${T.separator}` }}>
  <span style={{ fontSize: bold ? 15 : 14, fontWeight: bold ? 600 : 400, color: bold ? T.text : T.textSecondary, fontFamily: FONT }}>
   {label}{tip && <InfoTip text={tip} />}{sub && <span style={{ color: T.textTertiary, fontSize: 12, marginLeft: 6 }}>{sub}</span>}
  </span>
  <span style={{ fontSize: bold ? 16 : 15, fontWeight: 600, fontFamily: FONT, color: color || T.text, letterSpacing: "-0.02em" }}>{value}</span>
 </div>);
}
function StopLight({ checks, onPillarClick, hideBanner }) {
 const allGreen = checks.every(c => c.ok === true);
 const anyGreen = checks.some(c => c.ok === true);
 const [expanded, setExpanded] = React.useState(null);
 return (<div style={{ display: "flex", flexDirection: "column", alignItems: "center", margin: "8px 0 20px" }}>
  {/* Main status badge — hidden when hideBanner is set (e.g. in the Monthly Payment section) */}
  {/* Plain white card — no status wash (Christo 2026-07-19). The trophy icon,
      headline color and border carry the state instead. */}
  {!hideBanner && (
  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, padding: allGreen ? "16px 24px 20px" : "12px 24px", borderRadius: 16, background: T.card, border: `1px solid ${allGreen ? `${T.green}33` : anyGreen ? `${T.orange}33` : `${T.red}33`}`, boxShadow: T.cardShadow, marginBottom: 20, width: "100%" }}>
   <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
    <span style={{ display: "flex", alignItems: "center", color: allGreen ? T.green : anyGreen ? T.orange : T.red }}><Icon name={allGreen ? "trophy" : anyGreen ? "unlock" : "lock"} size={28} /></span>
    <div>
     <div style={{ fontSize: 18, fontWeight: 800, fontFamily: FONT, color: allGreen ? T.green : anyGreen ? T.orange : T.red, letterSpacing: "-0.03em" }}>{allGreen ? "PRE-QUALIFIED" : anyGreen ? "ALMOST THERE" : "NOT YET"}</div>
     <div style={{ fontSize: 12, color: T.textTertiary }}>{allGreen ? `All ${checks.length} pillars cleared!` : `${checks.filter(c => c.ok).length} of ${checks.length} pillars cleared`}</div>
     {allGreen && <div style={{ fontSize: 10, color: T.textTertiary, marginTop: 2, fontStyle: "italic" }}>Based on the information you provided.</div>}
    </div>
   </div>
   {allGreen && getApplyUrl() && (
    <button onClick={() => window.open(getApplyUrl(), "_blank")} style={{ marginTop: 4, width: "100%", maxWidth: 340, padding: "12px 20px", background: "linear-gradient(135deg, #4a90d9, #3a7dc4)", border: "none", borderRadius: 14, cursor: "pointer", boxShadow: "0 4px 16px rgba(74,144,217,0.35)" }}>
     <div style={{ fontSize: 14, fontWeight: 700, color: "#fff", fontFamily: FONT }}>Get Pre-Approved →</div>
     <div style={{ fontSize: 10, color: "rgba(255,255,255,0.7)", marginTop: 2 }}>Start my loan application (opens in a new tab)</div>
    </button>
   )}
  </div>
  )}
  {/* Traffic light row */}
  {/* minmax(0, 1fr): a long figure ("$250,000") used to widen its column and
      push the fifth tile off a phone's screen. */}
  <div style={{ display: "grid", gridTemplateColumns: `repeat(${checks.length}, minmax(0, 1fr))`, gap: checks.length > 4 ? 8 : 12, width: "100%" }}>
   {checks.map((c, i) => {
    const color = c.ok === true ? T.green : c.ok === null ? T.textTertiary : T.red;
    const glow = c.ok === true ? `0 0 12px ${T.green}60` : "none";
    const isExp = expanded === i;
    // Plain white tiles (Christo 2026-07-19) — the status circle and label
    // color carry pass/fail; only the expanded tile keeps a tint so the open
    // one is distinguishable from its neighbours.
    const bg = isExp ? tintOver(`${T.blue}18`, T.card) : T.card;
    const tileBorder = isExp ? `${T.blue}40` : `${color}2E`;
    return (<div key={i} onClick={() => { setExpanded(isExp ? null : i); Haptics.light(); }} style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "16px 4px 12px", minWidth: 0, background: bg, borderRadius: 16, transition: "all 0.4s", cursor: "pointer", border: `1px solid ${tileBorder}`, boxShadow: T.cardShadow }}>
     {/* The light */}
     <div style={{ position: "relative", width: 44, height: 44, marginBottom: 10 }}>
      <div style={{ width: 44, height: 44, borderRadius: "50%", background: c.ok === true ? T.green : c.ok === null ? T.ringTrack : T.red, boxShadow: glow, transition: "all 0.5s", display: "flex", alignItems: "center", justifyContent: "center" }}>
       <span style={{ fontSize: 20, filter: "brightness(1.5)" }}>{c.ok === true ? "✓" : c.ok === null ? "?" : "✕"}</span>
      </div>
      {c.ok === true && <div style={{ position: "absolute", top: -2, right: -2, width: 16, height: 16, borderRadius: "50%", background: T.green, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 10, color: "#fff", fontWeight: 800, border: `2px solid ${T.bg}` }}>✓</div>}
     </div>
     <div style={{ fontSize: 12, fontWeight: 700, color, fontFamily: FONT, textAlign: "center" }}>{c.label}</div>
     <div style={{ fontSize: 10, color: T.textTertiary, marginTop: 2, textAlign: "center", lineHeight: 1.3, maxWidth: "100%", overflowWrap: "anywhere" }}>{c.sub}</div>
    </div>);
   })}
  </div>
  {/* Expanded detail panel — shows below the circles */}
  {expanded !== null && checks[expanded] && (() => {
   const c = checks[expanded];
   const color = c.ok === true ? T.green : c.ok === null ? T.textTertiary : T.red;
   const statusText = c.ok === true ? "Good!" : c.ok === null ? "Needs Data" : "Needs Work";
   return (
    <div style={{ width: "100%", marginTop: 12, background: T.card, borderRadius: 16, border: `1px solid ${T.cardBorder}`, padding: "14px 16px", animation: "fadeSlide 0.2s ease-out" }}>
     <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <div style={{ width: 36, height: 36, borderRadius: "50%", background: c.ok === true ? T.green : c.ok === null ? T.ringTrack : T.red, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
       <span style={{ fontSize: 16, color: "#fff", fontWeight: 800 }}>{c.ok === true ? "✓" : c.ok === null ? "?" : "✕"}</span>
      </div>
      <div style={{ flex: 1 }}>
       <div style={{ fontSize: 14, fontWeight: 700, color, display: "flex", alignItems: "center", gap: 6 }}>{c.icon && <Icon name={c.icon} size={16} />} {c.fullLabel || c.label}: {statusText}</div>
       <div style={{ fontSize: 12, color: T.textTertiary, marginTop: 2 }}>{c.detail}</div>
      </div>
     </div>
     {c.action && <div onClick={(e) => { e.stopPropagation(); if (onPillarClick) onPillarClick(c.label); }} style={{ marginTop: 10, fontSize: 12, fontWeight: 600, color: T.blue, cursor: "pointer" }}>{c.action} ›</div>}
    </div>
   );
  })()}
 </div>);
}
// Pinned statement figure (Monthly Payment table lock). Thousands separators
// at rest; the plain number while focused so a typed "." isn't eaten by the
// re-parse on every keystroke.
function LockedMoneyInput({ value, onChange, style }) {
 const [draft, setDraft] = useState(null);
 const n = Number(value) || 0;
 const shown = draft ?? n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
 return (
  <input
   type="text" inputMode="decimal" value={shown} style={style}
   onFocus={() => setDraft(String(n))}
   onChange={(e) => { setDraft(e.target.value); const v = parseFloat(String(e.target.value).replace(/[^0-9.]/g, "")); onChange(Number.isFinite(v) ? v : 0); }}
   onBlur={() => setDraft(null)}
  />
 );
}
function RefiTestLight({ passed, label, detail }) {
 const color = passed === true ? T.green : passed === false ? T.red : T.textTertiary;
 return (<div style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 0", borderBottom: `1px solid ${T.separator}` }}>
  <div style={{ width: 36, height: 36, borderRadius: "50%", background: passed === true ? T.green : passed === false ? T.red : T.ringTrack, boxShadow: passed === true ? `0 0 10px ${T.green}50` : passed === false ? `0 0 10px ${T.red}30` : "none", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, transition: "all 0.4s" }}>
   <span style={{ fontSize: 16, color: "#fff", fontWeight: 800 }}>{passed === true ? "✓" : passed === false ? "✕" : "?"}</span>
  </div>
  <div style={{ flex: 1 }}>
   <div style={{ fontSize: 14, fontWeight: 700, color, fontFamily: FONT }}>{label}</div>
   <div style={{ fontSize: 12, color: T.textTertiary, marginTop: 2 }}>{detail}</div>
  </div>
 </div>);
}
// `empty`: no price yet — show "--" rather than a tax+insurance-only total.
// Default homeowners insurance until a figure is typed (Christo 2026-10-27):
// condos carry a walls-in HO-6 policy, $75/mo flat; everything else runs
// 0.25% of the price a year (an $600K home ≈ the old $125/mo), floor $100/mo.
// Whole-dollar monthly figure.
function defaultAnnualIns(price, propType) {
 if (propType === "Condo") return 900;
 return Math.max(100, Math.round((price || 0) * 0.0025 / 12)) * 12;
}
function PayRing({ segments: segs, total, size, hideLegend, empty, label, sub }) {
 const segments = empty ? [] : segs;
 const sz = size || 200, sw = size ? Math.max(18, Math.round(size / 10)) : 22, r = (sz - sw) / 2, c = 2 * Math.PI * r;
 let cum = 0;
 return (<div style={{ display: "flex", flexDirection: "column", alignItems: "center", margin: hideLegend ? "8px 0 4px" : "8px 0 20px" }}>
  <svg width={sz} height={sz} viewBox={`0 0 ${sz} ${sz}`}>
   <circle cx={sz/2} cy={sz/2} r={r} fill="none" stroke={T.ringTrack} strokeWidth={sw} />
   {segments.filter(s => s.v > 0).map((s, i) => { const p = total > 0 ? s.v / total : 0; const dash = p * c, gap = c - dash, off = -cum * c + c * 0.25; cum += p; return <circle key={i} cx={sz/2} cy={sz/2} r={r} fill="none" stroke={s.c} strokeWidth={sw} strokeLinecap="round" strokeDasharray={`${dash} ${gap}`} strokeDashoffset={off} style={{ transition: "all 0.6s ease" }} />; })}
   {/* text-transform is CSS, not an SVG attribute — as a prop React rejected it
       and warned on every render (the label was already literal uppercase). */}
   {/* `sub` (e.g. the mortgage payment under an all-in total with HOA,
       Christo 2026-11-29) nudges the stack up so all three lines center. */}
   <text x={sz/2} y={sz/2 - sz*(sub && !empty ? 0.1 : 0.06)} textAnchor="middle" fill={T.textTertiary} fontSize={Math.round(sz*0.06)} fontWeight="600" fontFamily={FONT} letterSpacing="1.2" style={{ textTransform: "uppercase" }}>{label && sz < 170 ? label.split(" ")[0] : (label || "MONTHLY")}</text>
   <text x={sz/2} y={sz/2 + sz*(sub && !empty ? 0.03 : 0.07)} textAnchor="middle" fill={T.text} fontSize={Math.round(sz*0.14)} fontWeight="700" fontFamily={FONT} letterSpacing="-0.03em">{empty ? "--" : fmt(total)}</text>
   {sub && !empty && <text x={sz/2} y={sz/2 + sz*0.13} textAnchor="middle" fill={T.textSecondary} fontSize={Math.min(Math.max(10, Math.round(sz*0.055)), ((sz - 2*sw) * 0.78) / (String(sub).length * 0.56))} fontWeight="500" fontFamily={FONT}>{sub}</text>}
  </svg>
  {!hideLegend && <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 14, marginTop: 14 }}>
   {segments.filter(s => s.v > 0).map((s, i) => (<div key={i} style={{ display: "flex", alignItems: "center", gap: 5 }}>
    <div style={{ width: 8, height: 8, borderRadius: "50%", background: s.c }} />
    <span style={{ fontSize: 12, color: T.textSecondary, fontFamily: FONT }}>{s.l}</span>
    <span style={{ fontSize: 12, color: T.text, fontFamily: FONT, fontWeight: 600 }}>{fmt(s.v)}</span>
    {s.tip && <InfoTip text={s.tip} />}
   </div>))}
  </div>}
 </div>);
}
// Create New Client sheet → components/CreateClientModal.jsx

function Tab({ label, active, onClick, locked, completed, tabId }) {
 return (<button data-tab={tabId} onClick={locked ? undefined : onClick} style={{ background: active ? (T.onColor ? "#fff" : T.tabActiveBg) : "transparent", backdropFilter: active ? "blur(8px)" : "none", border: "none", borderRadius: 20, padding: "8px 14px", color: T.onColor ? (active ? "#0B2545" : locked ? "rgba(255,255,255,0.6)" : "#fff") : locked ? `${T.textTertiary}60` : active ? T.tabActiveText : T.textTertiary, fontSize: 13, fontWeight: 600, cursor: locked ? "not-allowed" : "pointer", whiteSpace: "nowrap", transition: "all 0.2s", fontFamily: FONT, opacity: locked ? 0.5 : 1, position: "relative" }}>
  {locked && <span style={{ marginRight: 3, fontSize: 10 }}></span>}{label}
 </button>);
}
function Progress({ value, max, color, height }) {
 const pctV = max > 0 ? Math.min(1, value / max) : 0;
 return (<div style={{ height: height || 8, background: T.ringTrack, borderRadius: 99, overflow: "hidden", margin: "6px 0" }}>
  <div style={{ height: "100%", width: `${pctV * 100}%`, background: color || T.green, borderRadius: 99, transition: "width 0.5s ease" }} />
 </div>);
}
function Spark({ data, color, w, h }) {
 if (!data || data.length < 2) return null;
 const width = w || 60, height = h || 24;
 const max = Math.max(...data), min = Math.min(...data);
 const range = max - min || 1;
 const pts = data.map((v, i) => `${(i / (data.length - 1)) * width},${height - ((v - min) / range) * height}`).join(" ");
 return <svg width={width} height={height} style={{ display: "block" }}><polyline points={pts} fill="none" stroke={color || T.blue} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}
// Notification banners ride the glass standard — 50% opaque / 50% see-through
// (Christo 2026-07-21) — so the blueprint grid stops reading through them. The
// accent stays a thin tint LAYERED OVER cardGlass, never the fill itself: at
// 75% alpha the accent would swallow the same-colored text sitting on it.
// One note style across the Overview (Christo 2026-10-01): the Jumbo /
// Escrow-off card. Solid card, colored left edge, optional bold title in the
// note's color, gray body, optional action on the right. `strong` keeps old
// call sites reading as emphasized (darker body) without the tinted wash.
// `onDismiss` makes it swipeable (Christo 2026-10-01): drag it sideways past
// ~80px and it slides away. Whoever owns the note decides when it comes back.
function Note({ children, color, strong, title, action, onClick, style, onDismiss, grip = true }) {
 const c = color || T.blue;
 const [dx, setDx] = useState(0);
 const [gone, setGone] = useState(false);
 // Nudge until the user has swiped any note once (device-local).
 // Only the FIRST swipeable note on the page nudges, once per load, so the
 // hint stays subtle.
 const [nudge, setNudge] = useState(false);
 useEffect(() => {
  try {
   if (!onDismiss || localStorage.getItem("bp_swipe_learned") === "1" || window.__bpNoteNudged) return;
   window.__bpNoteNudged = true; setNudge(true);
  } catch { /* storage blocked: skip the hint */ }
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, []);
 const startX = useRef(null);
 const swipe = onDismiss ? {
  onPointerDown: (e) => { if (e.target.closest("button")) return; startX.current = e.clientX; e.currentTarget.setPointerCapture?.(e.pointerId); },
  onPointerMove: (e) => { if (startX.current !== null) setDx(e.clientX - startX.current); },
  onPointerUp: () => { if (startX.current === null) return; startX.current = null; if (Math.abs(dx) > 80) { try { localStorage.setItem("bp_swipe_learned", "1"); } catch {} setGone(true); setDx(dx > 0 ? 400 : -400); setTimeout(onDismiss, 180); } else setDx(0); },
  onPointerCancel: () => { startX.current = null; setDx(0); },
 } : {};
 return (
  <div onClick={onClick} {...swipe} title={onDismiss ? "Swipe to dismiss" : undefined} className={onDismiss && nudge ? "bp-note-nudge" : undefined} style={{ display: "flex", alignItems: "center", gap: 10, background: T.card, border: `1px solid ${T.cardBorder}`, borderLeft: `3px solid ${c}`, borderRadius: 12, boxShadow: T.cardShadow, padding: "8px 12px", marginTop: 8, fontFamily: FONT, cursor: onClick ? "pointer" : onDismiss ? "grab" : undefined, ...(onDismiss ? { touchAction: "pan-y", userSelect: "none", transform: `translateX(${dx}px)`, opacity: gone ? 0 : Math.max(0.3, 1 - Math.abs(dx) / 240), transition: startX.current !== null ? "none" : "transform 0.18s ease, opacity 0.18s ease" } : {}), ...style }}>
   <div style={{ flex: 1, minWidth: 0, fontSize: 12, lineHeight: 1.45, color: strong ? T.text : T.textSecondary, fontWeight: strong && !title ? 500 : 400 }}>
    {title && <strong style={{ display: "block", color: c, fontSize: 12.5, fontWeight: 700 }}>{title}</strong>}
    {children && <span style={title ? { fontSize: 11.5, color: T.textTertiary } : undefined}>{children}</span>}
   </div>
   {action}
   {/* Swipe affordance: a faint grip on the right edge, plus a one-time
       nudge (slides a few px and back) until the first swipe ever. */}
   {onDismiss && grip && <span aria-hidden="true" style={{ flexShrink: 0, display: "flex", gap: 2, opacity: 0.35, marginRight: -4 }}>
    <span style={{ width: 2, height: 14, borderRadius: 1, background: T.textTertiary }} />
    <span style={{ width: 2, height: 14, borderRadius: 1, background: T.textTertiary }} />
   </span>}
   {/* Swipe-only dismiss isn't reachable by keyboard or switch users. */}
   {onDismiss && <button type="button" aria-label="Dismiss" onClick={(e) => { e.stopPropagation(); onDismiss(); }}
    style={{ flexShrink: 0, alignSelf: grip ? "flex-start" : "center", background: "none", border: "none", padding: 2, margin: grip ? "-2px -6px 0 0" : "0 -6px 0 0", color: T.textTertiary, cursor: "pointer", lineHeight: 0, borderRadius: 9999 }}>
    <Icon name="x" size={14} />
   </button>}
   {onDismiss && nudge && <style>{`@keyframes bp-note-nudge { 0%, 100% { transform: translateX(0); } 30% { transform: translateX(-16px); } 55% { transform: translateX(4px); } } .bp-note-nudge { animation: bp-note-nudge 0.9s ease 0.6s 1; }`}</style>}
  </div>
 );
}
function StatusPill({ ok, label }) {
 return <span style={{ display: "inline-flex", alignItems: "center", gap: 4, background: ok ? T.successBg : ok === null ? T.pillBg : T.errorBg, borderRadius: 99, padding: "3px 10px", fontSize: 12, fontWeight: 600, fontFamily: FONT, color: ok ? T.green : ok === null ? T.textTertiary : T.red }}>{ok ? "✓" : ok === null ? "○" : "✕"} {label}</span>;
}
// ── CoBrandBar — dual-identity strip: LO always, referring realtor
//    when present. One solid card strip (was glass until 2026-10-12), two
//    identity cells split by a T.separator rule. Desktop: side-by-side with
//    labeled call/email pills; mobile: cells stack and pills shrink to
//    icon-only discs. Realtor with no photo falls back to a T.purple
//    initials disc (LO disc is T.accent). MONO is used ONLY for the
//    uppercase NMLS/DRE micro-labels — the sanctioned use.
function CoBrandInitials({ name, color }) {
 return (
  <div style={{ width: 40, height: 40, borderRadius: 20, background: `${color}18`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15, fontWeight: 700, color, fontFamily: FONT, flexShrink: 0 }}>
   {(name || "").split(" ").filter(Boolean).map(n => n[0]).join("").slice(0, 3).toUpperCase()}
  </div>
 );
}
function CoBrandPill({ href, icon, label, color, iconOnly, onClick }) {
 return (
  <a href={href} onClick={onClick} title={label} style={{
   display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6,
   background: `${color}15`, color, textDecoration: "none",
   borderRadius: 9999, fontFamily: FONT, fontSize: 12, fontWeight: 600,
   flexShrink: 0,
   ...(iconOnly ? { width: 32, height: 32 } : { padding: "7px 14px" }),
  }}>
   <Icon name={icon} size={14} />
   {!iconOnly && label}
  </a>
 );
}
function CoBrandCell({ photo, name, discColor, role, micro, phone, email, iconOnly, who }) {
 return (
  <div style={{ display: "flex", alignItems: "center", gap: 12, flex: 1, minWidth: 0 }}>
   {photo ? (
    <img src={photo} alt={name} style={{ width: 40, height: 40, borderRadius: 20, objectFit: "cover", flexShrink: 0 }} />
   ) : (
    <CoBrandInitials name={name} color={discColor} />
   )}
   <div style={{ flex: 1, minWidth: 0 }}>
    {/* Says who is who: a borrower doesn't know NMLS from DRE (council 2026-11-21). */}
    {role && <div style={{ fontSize: 9, fontWeight: 600, color: T.textSecondary, fontFamily: MONO, textTransform: "uppercase", letterSpacing: "0.15em", marginBottom: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{role}</div>}
    <div style={{ fontSize: 14, fontWeight: 600, color: T.text, fontFamily: FONT, letterSpacing: "-0.01em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{name}</div>
    {micro && (
     <div style={{ fontSize: 9.5, color: T.textTertiary, fontFamily: MONO, textTransform: "uppercase", letterSpacing: "0.08em", marginTop: 2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{micro}</div>
    )}
   </div>
   <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
    {phone && <CoBrandPill href={`tel:${phone}`} icon="phone" label="Call" color={T.green} iconOnly={iconOnly} onClick={() => logTeamTap("card", "call", who)} />}
    {email && <CoBrandPill href={`mailto:${email}`} icon="mail" label="Email" color={T.blue} iconOnly={iconOnly} onClick={() => logTeamTap("card", "email", who)} />}
   </div>
  </div>
 );
}
// The buyer's agent on a client's Deal Team, shaped like a REALTOR_PARTNERS
// entry so the bar can show them. Null when the deal has no named agent.
function dealTeamAgent(dealTeam) {
 const a = Array.isArray(dealTeam) ? dealTeam.find(e => e?.role === "buyers_agent" && (e.name || "").trim()) : null;
 return a ? { name: a.name.trim(), role: "Your agent", brokerage: a.company || "", phone: a.phone || "", email: a.email || "" } : null;
}
function CoBrandBar({ isDesktop, loInfo, realtorPartner }) {
 const lo = loInfo || {};
 const stack = !isDesktop && !!realtorPartner; // two cells stack on mobile
 const loMicro = [lo.loNmls ? `NMLS #${lo.loNmls}` : "", lo.companyName || ""].filter(Boolean).join(" · ");
 const reMicro = realtorPartner
  ? [realtorPartner.brokerage || "", realtorPartner.dre ? `DRE #${realtorPartner.dre}` : ""].filter(Boolean).join(" · ")
  : "";
 return (
  // Solid card, with a gap under the fixed header (Christo 2026-10-12:
  // the glass read see-through and the bar butted against the stats row).
  <div style={{ padding: "12px 16px 8px" }}>
   <div style={{
    display: "flex", flexDirection: stack ? "column" : "row",
    alignItems: stack ? "stretch" : "center", gap: stack ? 10 : 14,
    background: T.card, border: `1px solid ${T.cardBorder}`,
    borderRadius: 16, padding: "10px 14px", boxShadow: T.cardShadow,
   }}>
    <CoBrandCell
     photo={lo.loPhoto}
     name={lo.loanOfficer}
     role="Your loan officer"
     who="lo"
     discColor={T.accent}
     micro={loMicro}
     phone={lo.loPhone}
     email={lo.loEmail}
     iconOnly={!isDesktop}
    />
    {realtorPartner && (
     <div style={{ flexShrink: 0, ...(stack ? { borderTop: `1px solid ${T.separator}` } : { borderLeft: `1px solid ${T.separator}`, alignSelf: "stretch", width: 1 }) }} />
    )}
    {realtorPartner && (
     <CoBrandCell
      photo={realtorPartner.photo}
      name={realtorPartner.name}
      role="Your agent"
      who="agent"
      discColor={T.purple}
      micro={reMicro}
      phone={realtorPartner.phone}
      email={realtorPartner.email}
      iconOnly={!isDesktop}
     />
    )}
   </div>
  </div>
 );
}
function LearnSec({ cat, items }) {
 const [openItems, setOpenItems] = React.useState({});
 const toggle = (ii) => setOpenItems(p => ({...p, [ii]: !p[ii]}));
 return (
  <Sec title={cat}>
   <Card>
    {items.map((item, ii) => {
     // An item with an href is a link out (opens in a new tab / the system
     // browser) instead of an article that expands in place.
     const Row = item.href ? "a" : "div";
     const rowProps = item.href ? { href: item.href, target: "_blank", rel: "noopener noreferrer" } : { onClick: () => toggle(ii) };
     return (
     <div key={ii} style={{ borderBottom: ii < items.length - 1 ? `1px solid ${T.separator}` : "none" }}>
      <Row {...rowProps} style={{ display: "flex", gap: 12, padding: "14px 0", cursor: "pointer", textDecoration: "none" }}>
       <div style={{ width: 40, height: 40, borderRadius: 12, background: `${T.blue}15`, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0, color: T.blue }}>{item.icon ? <Icon name={item.icon} size={20} /> : null}</div>
       <div style={{ flex: 1 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: T.text }}>{item.title}</div>
        <div style={{ fontSize: 12, color: T.textTertiary, marginTop: 2, lineHeight: 1.4 }}>{item.desc}</div>
       </div>
       {item.href
        ? <div style={{ display: "flex", alignItems: "center", color: T.textTertiary }}><Icon name="external-link" size={14} /></div>
        : <div style={{ display: "flex", alignItems: "center", color: T.textTertiary, fontSize: 14, transition: "transform 0.2s", transform: openItems[ii] ? "rotate(90deg)" : "none" }}>›</div>}
      </Row>
      {!item.href && openItems[ii] && (
       <div style={{ padding: "0 0 16px 52px" }}>
        {item.body.split("\n\n").map((para, pi) => (
         <div key={pi} style={{ fontSize: 13, color: T.textSecondary, lineHeight: 1.65, marginBottom: pi < item.body.split("\n\n").length - 1 ? 12 : 0 }}>
          {para.split("\n").map((line, li) => (
           <span key={li}>{li > 0 && <br/>}{line.startsWith("•") ? <span style={{color: T.text}}>{line}</span> : line}</span>
          ))}
         </div>
        ))}
       </div>
      )}
     </div>
     );
    })}
   </Card>
  </Sec>
 );
}
// ═══ GAMIFIED COURSE DATA ═══
const COURSE_CHAPTERS = [
 // ── PHASE 1: THE FOUNDATION ──
 { id: 1, phase: 1, phaseLabel: "The Foundation", title: "Your Monthly Payment", icon: "home", housePart: "foundation",
  tabLink: "calc", tabLabel: "Calculator",
  lesson: "Every mortgage payment has 4 parts. We call it PITI:\n\n**Principal**: the chunk that actually pays down your loan balance. This is the equity-building part.\n\n**Interest**: the cost of borrowing money. This is the lender's profit. Early in the loan, most of your payment goes here.\n\n**Taxes**: your annual property tax divided by 12. In California, it's roughly 1.1–1.25% of your home's value.\n\n**Insurance**: homeowners insurance protects your home against fire, theft, and disasters. Lenders require it.\n\nOn a $800K home with 20% down at 6.5%, your P&I alone is about $4,043/mo. Add taxes (~$833) and insurance (~$125), and your total PITI is roughly $5,000/mo.\n\nThe key insight: **your rate matters more than your price.** A 0.5% rate difference on a $640K loan = $200/month. That's $72,000 over 30 years.",
  quiz: [
   { q: "What does PITI stand for?", opts: ["Price, Interest, Tax, Insurance", "Principal, Interest, Taxes, Insurance", "Payment, Income, Tax, Investment", "Principal, Income, Taxes, Insurance"], a: 1 },
   { q: "Early in your loan, most of your payment goes toward:", opts: ["Principal (equity building)", "Interest (lender's profit)", "Property taxes", "Insurance"], a: 1 },
   { q: "A 0.5% rate drop on a $640K loan saves roughly:", opts: ["$50/month", "$100/month", "$200/month", "$500/month"], a: 2 },
  ]},
 { id: 2, phase: 1, phaseLabel: "The Foundation", title: "Down Payment Decoded", icon: "dollar", housePart: "walls_lower",
  tabLink: "calc", tabLabel: "Calculator",
  lesson: "Your down payment is the cash you bring to the table. It determines your loan amount, your monthly payment, and whether you'll pay mortgage insurance.\n\n**Minimum down payments by loan type:**\n• Conventional: 5% (or 3% for first-time buyers)\n• FHA: 3.5% with 580+ credit\n• VA: 0%: the only true zero-down option\n• Jumbo: 20% typically required\n\n**The 20% myth:** You do NOT need 20% down to buy a home. Most first-time buyers put down 3.5–10%. The trade-off? You'll pay mortgage insurance (PMI or MIP) until you reach 20% equity.\n\n**PMI costs:** Conventional PMI runs about 0.5% of your loan annually. On a $640K loan, that's ~$267/month. FHA MIP is 0.55% annually but lasts the life of the loan, meaning you'd need to refinance to remove it.\n\n**The real question:** How much should you put down? More down = lower payment, but you also want cash reserves. Don't drain your savings just to avoid PMI. Having 3–6 months of reserves after closing is more important.",
  quiz: [
   { q: "What is the minimum down payment for a VA loan?", opts: ["3.5%", "5%", "0%", "10%"], a: 2 },
   { q: "FHA mortgage insurance (MIP) lasts:", opts: ["Until you reach 20% equity", "5 years", "The life of the loan", "Until you refinance automatically"], a: 2 },
   { q: "What's generally more important than maximizing your down payment?", opts: ["Getting the lowest rate possible", "Keeping cash reserves after closing", "Paying zero closing costs", "Choosing a 15-year term"], a: 1 },
  ]},
 { id: 3, phase: 1, phaseLabel: "The Foundation", title: "Closing Costs Explained", icon: "clipboard", housePart: "foundation_done",
  tabLink: "costs", tabLabel: "Costs",
  lesson: "Closing costs are the fees you pay to finalize your mortgage, typically 2–3% of the loan amount. They cover everything from the appraisal to title insurance.\n\n**Common closing costs:**\n• Origination fee (lender fee): 0–1% of loan\n• Appraisal: $500–800\n• Title insurance: ~$1,500–3,000\n• Escrow fee: ~$2,000–3,500\n• Recording fees: ~$100–200\n• Transfer tax: varies wildly by city (Oakland charges 1.5%!)\n\n**Prepaids (not fees, but due at closing):**\n• Prepaid interest: daily interest from closing to month-end\n• Escrow setup: 2–8 months of taxes & insurance held by servicer\n• Homeowners insurance: first year premium upfront\n\n**Ways to reduce closing costs:**\n• Negotiate seller credits (seller pays part of your costs)\n• Lender credits (slightly higher rate = lender covers costs)\n• Shop title & escrow. These are negotiable!\n\n**Cash to close = Down payment + Closing costs + Prepaids – Credits – EMD**\n\nThis is the real number that matters, not just the down payment.",
  quiz: [
   { q: "Typical closing costs run approximately:", opts: ["0.5–1% of loan amount", "2–3% of loan amount", "5–7% of loan amount", "10% of purchase price"], a: 1 },
   { q: "A seller credit means:", opts: ["The seller lowers the price", "The seller pays some of your closing costs", "You get a tax deduction", "The seller pays your down payment"], a: 1 },
   { q: "Cash to close equals:", opts: ["Down payment only", "Down payment + closing costs", "Down payment + costs + prepaids – credits – EMD", "Purchase price minus loan amount"], a: 2 },
  ]},
 // ── PHASE 2: THE FRAME ──
 { id: 4, phase: 2, phaseLabel: "The Frame", title: "Credit: Your Financial GPA", icon: "bar-chart", housePart: "frame_floor",
  tabLink: "qualify", tabLabel: "Qualify",
  lesson: "Your credit score is the single most influential factor in your mortgage rate. Think of it as your financial GPA. It tells lenders how reliable you are with borrowed money.\n\n**Credit score tiers:**\n• 740+ → Best rates (\"top tier\" pricing)\n• 700–739 → Great rates, small adjustments\n• 660–699 → Good rates, moderate adjustments\n• 620–659 → Conventional minimum, higher rates\n• 580–619 → FHA territory only\n• Below 580 → Very limited options\n\n**What makes up your score:**\n• 35%: Payment history (never miss a payment!)\n• 30%: Credit utilization (keep cards under 30%)\n• 15%: Length of credit history\n• 10%: Credit mix (cards + installment loans)\n• 10%: New credit inquiries\n\n**Quick wins before applying:**\n• Pay down credit card balances below 10% of limits\n• Don't open new accounts in the 6 months before applying\n• Don't close old cards. History length matters\n• Dispute any errors on your report (free at annualcreditreport.com)\n\nA 40-point FICO improvement can save you 0.25–0.50% on your rate. That's tens of thousands over the life of the loan.",
  quiz: [
   { q: "What FICO score unlocks the best mortgage rates?", opts: ["620+", "680+", "740+", "800+"], a: 2 },
   { q: "The largest factor in your credit score is:", opts: ["Credit utilization (30%)", "Payment history (35%)", "Length of history (15%)", "Credit mix (10%)"], a: 1 },
   { q: "Before applying for a mortgage, you should:", opts: ["Close old credit cards", "Open several new cards for more credit", "Pay down card balances below 10% of limits", "Take out a personal loan for down payment"], a: 2 },
  ]},
 { id: 5, phase: 2, phaseLabel: "The Frame", title: "Income & DTI", icon: "banknote", housePart: "frame_walls",
  tabLink: "income", tabLabel: "Income",
  lesson: "Debt-to-Income ratio (DTI) is how lenders measure whether you can handle the monthly payment. It's your total monthly debts divided by your gross monthly income.\n\n**Two types of DTI:**\n• Front-end (housing) DTI = just your housing payment ÷ income\n• Back-end (total) DTI = ALL debts + housing ÷ income ← this is what matters most\n\n**Max DTI by loan type:**\n• Conventional: up to 50%\n• FHA: up to 56.99%\n• VA: up to 60% (most flexible)\n• Jumbo: 43% max (strictest)\n\n**How lenders calculate income:**\nSalaried W-2: Use your gross monthly pay (before taxes).\nSelf-employed: Average your last 2 years of tax returns.\nCommission/bonus: 2-year average, must be consistent.\nPart-time/side gig: Must have 2-year history.\n\n**What counts as a debt:**\n• Car payments, student loans, credit card minimums\n• Any installment loan with 10+ months remaining\n• Child support, alimony\n• Other property payments (if applicable)\n\n**Pro tip:** Paying off a debt with <10 months remaining can dramatically improve your DTI. A $400/mo car payment going away = $400 more in qualifying capacity.",
  quiz: [
   { q: "DTI is calculated as:", opts: ["Monthly debts ÷ net (take-home) income", "Monthly debts ÷ gross (pre-tax) income", "Annual debts ÷ annual income", "Debt balance ÷ annual income"], a: 1 },
   { q: "Which loan program allows the highest DTI?", opts: ["Conventional (50%)", "FHA (56.99%)", "VA (60%)", "Jumbo (43%)"], a: 2 },
   { q: "A debt with fewer than ___ months remaining can often be excluded:", opts: ["6 months", "10 months", "12 months", "24 months"], a: 1 },
  ]},
 { id: 6, phase: 2, phaseLabel: "The Frame", title: "Assets & Reserves", icon: "landmark", housePart: "frame_roof",
  tabLink: "assets", tabLabel: "Assets",
  lesson: "Assets and reserves are the cash and savings you have. Both to close the deal and as a safety net after closing.\n\n**Cash to close** = your down payment + closing costs + prepaids – credits. This comes from your liquid assets.\n\n**Reserves** = the savings you keep AFTER closing. Lenders want to see you won't be broke on day one of homeownership.\n\n**Reserve requirements:**\n• Conventional: 2–3 months of PITI\n• FHA: 2–3 months of PITI\n• VA: 2–3 months of PITI\n• Jumbo: 12+ months of PITI\n\n**What counts as reserves:**\n• Checking & savings accounts (100%)\n• 401(k), IRA, retirement (60% of vested balance)\n• Stocks & investments (70% of value)\n• Gift funds for down payment (with proper documentation)\n\n**What does NOT count:**\n• Cash in a safe (can't document it)\n• Borrowed money (unless gift documented properly)\n• Crypto (most lenders still won't accept it)\n\n**The 3-month rule:** Large deposits in the last 2–3 months will need to be \"sourced\". You'll need to show where the money came from. This is anti-money-laundering compliance, not personal judgment.",
  quiz: [
   { q: "Jumbo loans typically require how many months of reserves?", opts: ["2–3 months", "6 months", "12+ months", "No reserves needed"], a: 2 },
   { q: "A $100K 401(k) counts as ___ in reserves:", opts: ["$100,000", "$70,000", "$60,000", "$50,000"], a: 2 },
   { q: "Large recent deposits need to be:", opts: ["Hidden from the lender", "Sourced and documented", "Moved to cash", "Spent before closing"], a: 1 },
  ]},
 { id: 7, phase: 2, phaseLabel: "The Frame", title: "Loan Programs", icon: "file", housePart: "windows_doors",
  tabLink: "qualify", tabLabel: "Qualify",
  lesson: "Choosing the right loan program is like choosing the right tool for the job. Each has different rules, rates, and benefits.\n\n**Conventional**: The workhorse. Best rates for 740+ FICO and 20%+ down. Conforming limit: $855,400 in 2027 (higher in expensive areas). PMI drops off at 80% LTV.\n\n**FHA**: The starter. 3.5% down, 580 FICO minimum. Government-backed with mortgage insurance for life. Great for lower credit scores or limited savings. FHA duplex is a powerful house-hacking move.\n\n**VA**: The best loan in America. 0% down, no PMI, lower rates, up to 60% DTI. For veterans and active-duty only. VA funding fee (1.25–3.3%) can be rolled in. Disabled vets are exempt.\n\n**Jumbo**: For loan amounts above conforming limits. Higher rates, 700+ FICO, 20% down, max 43–50% DTI. Stricter on reserves (12+ months).\n\n**USDA**: Zero down for rural and suburban areas. Income limits apply. Not just farms: many suburban towns qualify.\n\n**The real play:** Don't just pick the program with the lowest down payment. Compare total cost over the first 5 years: payment + MI + fees. Sometimes 5% down conventional beats 3.5% FHA because of the MIP difference.",
  quiz: [
   { q: "Which loan program has no mortgage insurance and 0% down?", opts: ["FHA", "Conventional", "VA", "USDA"], a: 2 },
   { q: "FHA mortgage insurance lasts:", opts: ["Until 80% LTV", "5 years", "The life of the loan", "Until the first refinance"], a: 2 },
   { q: "The best way to compare loan programs is:", opts: ["Lowest down payment", "Lowest rate", "Total cost over first 5 years", "Which has the coolest name"], a: 2 },
  ]},
 // ── PHASE 3: THE FINISH ──
 { id: 8, phase: 3, phaseLabel: "The Finish", title: "Tax Savings & Deductions", icon: "file", housePart: "siding",
  tabLink: "tax", tabLabel: "Tax Savings",
  lesson: "Homeownership comes with real tax benefits that renters don't get. Understanding them changes the true \"cost\" of owning.\n\n**Mortgage Interest Deduction:** You can deduct interest paid on up to $750K of mortgage debt ($375K if married filing separately). On a $640K loan at 6.5%, that's ~$41K in year-one interest. A significant deduction.\n\n**Property Tax Deduction:** Deductible up to the SALT cap of $40,400 (as of 2026, phases down for MAGI above $505K). Combined with state income tax, this cap matters in high-tax states like California.\n\n**How it actually saves you money:**\nYour tax savings = (mortgage interest + property tax deduction) × your marginal tax rate.\n\nIf you're in the 24% federal bracket + 9.3% CA state bracket, your effective rate is ~33%. A $41K interest deduction saves you about $13,500 in taxes in year one.\n\n**The net cost of homeownership:** Monthly payment $5,000 minus ~$1,125/mo in tax savings = effective cost of $3,875/mo. Compare THAT number to your rent, not the full payment.\n\n**Standard deduction note:** You only benefit if your itemized deductions exceed the standard deduction ($32,200 MFJ in 2026). Most homeowners in expensive markets will itemize.",
  quiz: [
   { q: "The mortgage interest deduction limit for MFJ is:", opts: ["$500,000", "$750,000", "$1,000,000", "Unlimited"], a: 1 },
   { q: "To benefit from mortgage interest deduction, you must:", opts: ["Own for at least 5 years", "Put 20% down", "Itemize deductions exceeding the standard deduction", "Have an FHA loan"], a: 2 },
   { q: "If you're in a 33% combined tax bracket and pay $40K in mortgage interest, you save roughly:", opts: ["$4,000/year", "$8,000/year", "$13,200/year", "$40,000/year"], a: 2 },
  ]},
 { id: 9, phase: 3, phaseLabel: "The Finish", title: "Amortization & Equity", icon: "trending-up", housePart: "roof_shingles",
  tabLink: "amort", tabLabel: "Amortization",
  lesson: "Amortization is how your loan balance decreases over time. Understanding it reveals the hidden wealth-building engine inside every mortgage.\n\n**How it works:** Early payments are mostly interest. Over time, more goes to principal. On a $640K loan at 6.5%:\n• Year 1: ~$10K to principal, ~$41K to interest\n• Year 15: ~$22K to principal, ~$22K to interest (the crossover!)\n• Year 30: ~$47K to principal, ~$3K to interest\n\n**Equity = what you own.** It grows two ways:\n1. Principal paydown (forced savings. Happens automatically)\n2. Appreciation (market value increases. Historically 3–5%/year)\n\nOn a $1M home with 20% down: after 7 years at 3% appreciation, your home is worth ~$1.23M. Your loan balance dropped to ~$550K. Your equity: ~$680K from a $200K investment. That's leverage.\n\n**Extra payments are powerful:** Adding just $200/month to a $640K loan at 6.5% saves ~$115K in interest and pays off 4+ years early. The Amortization tab in your calculator shows this side-by-side.\n\n**The refinance ladder:** Every time rates drop 0.5%+, refinance and keep the same payment. You'll shave years off your loan while locking in savings.",
  quiz: [
   { q: "In a 30-year mortgage, the 'crossover point' where more goes to principal than interest is around:", opts: ["Year 5", "Year 10", "Year 15", "Year 25"], a: 2 },
   { q: "Home equity grows through:", opts: ["Principal paydown only", "Appreciation only", "Both principal paydown and appreciation", "Tax deductions"], a: 2 },
   { q: "Adding $200/month extra to a $640K loan at 6.5% saves roughly:", opts: ["$25,000 in interest", "$55,000 in interest", "$115,000 in interest", "$200,000 in interest"], a: 2 },
  ]},
 { id: 10, phase: 3, phaseLabel: "The Finish", title: "The Big Picture", icon: "home", housePart: "complete",
  tabLink: "qualify", tabLabel: "Qualify",
  lesson: "You've learned the pieces. Now let's put it all together, because buying a home isn't just a transaction, it's a wealth-building strategy.\n\n**The true cost of homeownership (monthly):**\nPITI + HOA + maintenance (~1%/year) – tax savings – principal paydown = actual cost.\n\nWhen you subtract tax savings and principal paydown, the effective cost of owning is often LESS than renting the same home, especially after 3–5 years.\n\n**Affordability is personal.** The lender's max DTI isn't YOUR comfort zone. Use the Afford tab to find the purchase price that fits your real budget, not just what you qualify for.\n\n**The wealth equation over 7 years on a $1M home:**\n• Down payment: $200K\n• Appreciation (3%/yr): +$230K\n• Principal paydown: +$90K\n• Tax savings: +$60K\n• Total return: ~$380K on $200K invested = 90% total return\n\n**The homeownership advantage:**\n• Leverage (control $1M asset with $200K)\n• Forced savings (principal paydown happens automatically)\n• Tax benefits (interest + property tax deductions)\n• Inflation hedge (your payment is fixed, rent rises)\n• Generational wealth (your biggest asset grows tax-advantaged)\n\nYou didn't just learn about mortgages. You learned how to build wealth. Now go use the tools. You're ready. ",
  quiz: [
   { q: "The true monthly cost of homeownership should factor in:", opts: ["Just PITI", "PITI + maintenance", "PITI + maintenance – tax savings – principal paydown", "Just the mortgage payment"], a: 2 },
   { q: "A fixed mortgage payment protects you from:", opts: ["Property tax increases", "Rising insurance costs", "Rising rent (inflation hedge)", "HOA increases"], a: 2 },
   { q: "The biggest advantage of homeownership is:", opts: ["Never paying rent again", "Getting a tax write-off", "Leverage: controlling a large asset with a smaller investment", "Having a garage"], a: 2 },
  ]},
];
const PHASE_INFO = [
 { num: 1, title: "The Foundation", sub: "Understanding Your Numbers", color: "#FF9500", chapters: [1,2,3] },
 { num: 2, title: "The Frame", sub: "Qualifying for a Loan", color: "#0A84FF", chapters: [4,5,6,7] },
 { num: 3, title: "The Finish", sub: "The Big Picture", color: "#30D158", chapters: [8,9,10] },
];

// ── localStorage adapter (drop-in replacement for window.storage) ──
// Storage abstraction — swap to @capacitor/preferences for native app
const Storage = {
 async get(key) { try { const v = localStorage.getItem(key); if (v === null) throw new Error("Key not found: " + key); return { key, value: v }; } catch(e) { throw e; } },
 async set(key, value) { try { localStorage.setItem(key, value); return { key, value }; } catch(e) { return null; } },
 async delete(key) { try { localStorage.removeItem(key); return { key, deleted: true }; } catch(e) { return null; } },
 async list(prefix) {
  const keys = [];
  for (let i = 0; i < localStorage.length; i++) {
   const k = localStorage.key(i);
   if (!prefix || k.startsWith(prefix)) keys.push(k);
  }
  return { keys };
 },
};
const LS = Storage; // Alias for backward compat

// Share abstraction — swap to @capacitor/share for native
const ShareUtil = {
 async share(data) {
  // Current: mailto link / Future: native share sheet
  window.location.href = `mailto:?subject=${encodeURIComponent(data.subject || "")}&body=${encodeURIComponent(data.body || "")}`;
 }
};

// Haptics abstraction — swap to @capacitor/haptics for native
const Haptics = {
 async light() { /* no-op on web */ },
 async medium() { /* no-op on web */ },
 async heavy() { /* no-op on web */ },
};

// ── Tab Progression System ──
const TAB_PROGRESSION = ["overview","setup","income","debts","assets","qualify","tax","amort","learn","compare","summary"];
const SKILL_PRESETS = {
 guided: { label: "Guided", sub: "First-Time Homebuyer", icon: "home", desc: "Step-by-step walkthrough. I'll highlight what to fill in next and unlock sections as you go.", unlockedThrough: 1, startsOn: "setup" },
 standard: { label: "Standard", sub: "I Know the Basics", icon: "key", desc: "Full access to everything. Jump to any section.", unlockedThrough: 11, startsOn: "overview" },
};
const TOGGLE_DESCRIPTIONS = {
 firstTimeBuyer: { on: "Enables 3% down conventional on a conforming (not high-balance) primary purchase. No income limit. Also unlocks Rent vs Buy analysis.", off: "Standard down payment minimums (5% conv, 3.5% FHA, 0% VA)." },
 ownsProperties: { on: "Opens the REO (Real Estate Owned) tab to track existing properties, rental income, and reserve requirements.", off: "No existing properties to report." },
 hasSellProperty: { on: "Opens the Seller Net tab. Calculates your net proceeds, capital gains tax, and how sale funds apply to your new purchase.", off: "Not selling a property as part of this transaction." },
 showInvestor: { on: "Opens the Investor tab with NOI, Cap Rate, Cash-on-Cash, DSCR, and IRR analysis for rental properties.", off: "Standard primary/second home analysis only." },
 showProp19: { on: "Opens the Prop 19 tab. Estimate your transferred property-tax base if you're 55+, disabled, or a disaster victim buying a replacement home in California.", off: "Standard full-reassessment property tax only." },
 showRefi3: { on: "Shows the 3-Point Refi Test tab. Rate drop, breakeven, and payoff acceleration checks.", off: "Hides the 3-Point Test tab for this scenario." },
};

// ═══ WORKSPACE HOST ═══
// Bridge component: lives inside WorkspaceProvider, uses useWorkspace() to
// wire BlueprintPane and SellerNetPane callbacks to the shared context.
function WorkspaceHost({ T, isDesktop, sidebarW, incomes, debts, otherIncome, reos, scenarioList, currentScenario, filingStatus }) {
 const { updatePaneCalc, updatePaneState, updateLinkedValue, linkedValues, workspaceMode } = useWorkspace();
 const isSellBuy = workspaceMode === "sell-buy";
 return (
  <Suspense fallback={<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', color: T.textSecondary, fontSize: 13 }}>Loading Workspace...</div>}>
  {/* transparent so the blueprint canvas shows through (Christo 2026-07-18).
      Starts BELOW the header (its real height, --bp-header-h) and scrolls on
      its own: it used to start at 0, so the header hid the top of the picker
      and the workspace toolbar (2026-10-31). */}
  <div style={{ position: "fixed", inset: 0, top: "var(--bp-header-h, 0px)", left: sidebarW, zIndex: 100, background: "transparent", overflowY: "auto" }}>
   <WorkspaceView
    T={T}
    isDesktop={isDesktop}
    scenarioList={scenarioList}
    currentScenario={currentScenario}
    renderBlueprintPane={(paneId, paneConfig, liveRates, loadedScenario) => {
     return (
     <BlueprintPane
      theme={T}
      paneId={paneId}
      paneConfig={paneConfig}
      isRefiMode={paneConfig.type === "blueprint-refi"}
      linkedValues={paneConfig.type === "blueprint-refi" ? linkedValues : undefined}
      liveRates={liveRates}
      loadedScenario={loadedScenario}
      sharedIncomes={incomes}
      sharedDebts={debts}
      sharedOtherIncome={otherIncome}
      sharedReos={reos}
      linkedDownPayment={(paneConfig.type === "blueprint-purchase" && isSellBuy) ? linkedValues.finalDownPayment : undefined}
      onCalcUpdate={(id, calcObj) => {
       updatePaneCalc(id, calcObj);
       // If this is the purchase pane, push loan details + closing costs to linked values
       if (paneConfig.type === "blueprint-purchase" || paneConfig.type === "blueprint") {
        updateLinkedValue("purchaseLoanAmount", calcObj.loan);
        updateLinkedValue("purchasePropertyValue", calcObj.dp + calcObj.loan);
        updateLinkedValue("purchaseClosingCosts", calcObj.totalClosingCosts + calcObj.prepaidInt + (calcObj.ins * 12) + (calcObj.monthlyTax + calcObj.ins) * 3);
       }
      }}
      onStateUpdate={(id, stateObj) => {
       updatePaneState(id, stateObj);
       if (paneConfig.type === "blueprint-purchase" || paneConfig.type === "blueprint") {
        updateLinkedValue("purchaseRate", stateObj.rate);
        updateLinkedValue("purchaseSalesPrice", stateObj.salesPrice);
        updateLinkedValue("purchaseInsurance", stateObj.annualIns);
        updateLinkedValue("purchaseHoa", stateObj.hoa);
        updateLinkedValue("purchaseCity", stateObj.city || "Alameda");
        updateLinkedValue("purchasePropType", stateObj.propType || "Single Family");
       }
      }}
     />
    );
    }}
    renderSellerNetPane={(paneId, paneConfig) => (
     <SellerNetPane
      theme={T}
      paneId={paneId}
      sharedFilingStatus={filingStatus}
      onNetProceedsUpdate={(vals) => {
       updateLinkedValue("sellNetProceeds", vals.sellNetProceeds);
       updateLinkedValue("sellNetAfterTax", vals.sellNetAfterTax);
      }}
     />
    )}
   />
  </div>
  </Suspense>
 );
}
// ═══ NAV CONSTANTS (module scope: rebuilt-per-render arrays were a new prop
// for MobileTabBar on every keystroke) ═══
// Core destinations that stay PINNED above the section index. These are real
// tab switches (not in-page scrolls), in the order Christo specified.
const CORE_TAB_KEYS = ["overview", "flipdeal", "aio", "timeline", "myhome", "refi", "refi3", "compare", "workspace", "learn", "team", "notes", "pipeline", "summary", "changes", "settings"];
// ═══ MOBILE BOTTOM TAB BAR (2026-09-06) ═══
// Five fixed slots, identical for every user and flow (no reflow, no dead
// buttons). Everything else in TABS lives behind "More". Shared with the
// desktop drawer's icon map so the More sheet and sidebar agree.
const NAV_ICONS = { overview: "home", flipdeal: "clipboard", aio: "landmark", timeline: "activity", myhome: "key", setup: "clipboard", calc: "calculator", costs: "dollar", income: "banknote", debts: "credit-card", assets: "landmark", qualify: "check", tax: "bar-chart", amort: "trending-up", invest: "grid", rentvbuy: "scale", learn: "graduation-cap", workspace: "grid", compare: "bar-chart", team: "users", notes: "edit", pipeline: "activity", summary: "share", changes: "clock", settings: "settings", reo: "home", sell: "dollar", refi: "refresh-cw", refi3: "target", prop19: "landmark" };
// PricePoint takes the raised middle slot (Christo 2026-10-01); Learn moves
// into the More sheet (moreSheetTabs picks up anything not on the bar).
const BAR_TAB_KEYS = ["overview", "compare", "summary"];
// Tabs a borrower must never be pulled onto by following the loan officer.
const LO_ONLY_TABS = new Set(["pipeline", "changes"]);
const MOBILE_BAR_ITEMS = [
 { id: "overview",   label: "Overview",   icon: "home" },
 { id: "compare",    label: "Compare",    icon: "bar-chart" },
 { id: "pricepoint", label: "PricePoint", icon: "target", featured: true },
 { id: "summary",    label: "Share",      icon: "share" },
 { id: "more",       label: "More",       icon: "more-horizontal" },
];
// Tabs where the sticky payment pill makes sense (numbers pages only).
const STICKY_PILL_TABS = ["overview", "flipdeal", "aio", "compare", "refi", "refi3", "invest", "rentvbuy", "sell", "reo", "prop19"];

// Guided walk: the step a data-field anchor belongs to, and the step each
// "done" key finishes. Keep in line with the ladder in guidedStep.
const guideGroupOf = (f) => {
 if (f === "add-asset" || f === "assets-section") return "assets";
 if (f === "owns-properties-toggle" || f === "debts-section") return "debts";
 if (f === "reo-section") return "reo";
 if (f === "income-section") return "income";
 if (f === "qualify-section") return "qualify";
 if (f === "tax-filing") return "tax";
 if (f === "amort-section") return "equity";
 return f;
};
const GUIDE_KEY_STEP = {
 "transaction-type-done": "transaction-type", "fico-input-done": "fico-input", "zip-code-done": "zip-code",
 "calc-occupancy-done": "calc-occupancy", "calc-proptype-done": "calc-proptype", "calc-loantype-done": "calc-loantype", "calc-term-done": "calc-term",
 "calc-price-done": "calc-price", "calc-down-done": "calc-down", "get-rates": "get-rates",
 "payment-breakdown-done": "payment-breakdown", "modules-done": "modules",
 "closing-costs-done": "closing-costs", "prepaids-done": "prepaids", "credits-done": "credits",
 "assets-section-done": "assets", "owns-properties-toggle": "debts", "debts-section-done": "debts",
 "reo-section": "reo", "income-section-done": "income", "qualify-section": "qualify",
 "tax-filing": "tax", "amort-section": "equity",
};
export default function MortgageBlueprint({ initialState, borrowerMode }) {
 // ── Borrower mode detection ──
 const isBorrower = !!borrowerMode?.enabled;

 // ── Auth context (from BlueprintAuth wrapper — unused in borrower mode) ──
 const rawAuth = useBlueprintAuth(); // Always called (React hook rules)
 const auth = isBorrower ? null : rawAuth;
 const isCloud = isBorrower ? true : (auth?.isAuthenticated && !auth?.localMode);
 // ── ?listing=<token> (buydown-flyer QR) — captured ONCE at init, before any
 // effect can rewrite the URL. Its presence also blocks the boot "reopen last
 // client" restore and the ?client= deep link, so a signed-in LO who scans a
 // flyer lands detached from every cloud client (see the ?listing effect).
 // Share-link borrower mode never reads it.
 const [listingToken] = useState(() => {
  if (isBorrower) return null;
  try { return readListingToken(window.location.search); } catch { return null; }
 });
 // ── ?plan=<token> (MCP handoff from a ChatGPT / Claude chat, api/plan.js) —
 // same rules as ?listing=: captured once, blocks the boot restore and the
 // ?client= deep link, opens detached as its own local scenario.
 const [planToken] = useState(() => {
  if (isBorrower) return null;
  try { return readPlanToken(window.location.search); } catch { return null; }
 });
 // ── ?st=&county=[&city=]&src=seo-… (static SEO data pages, lib/placePrefill.js)
 // — same rules again, but no token and no fetch: the validated place IS the plan.
 const [placeLink] = useState(() => {
  if (isBorrower) return null;
  try { return readPlaceParams(window.location.search); } catch { return null; }
 });
 // ── ?flyer=<token>: back from a sign-in that started on a scanned flyer
 // (lib/flyerLead.js). Noted once, then taken out of the address; the save
 // itself runs below once the session is known.
 useState(() => {
  if (isBorrower) return null;
  try {
   const t = readFlyerParam(window.location.search);
   if (!t) return null;
   if (!readPendingFlyer()) setPendingFlyer({ token: t });
   const url = new URL(window.location.href);
   url.searchParams.delete("flyer");
   window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  } catch { /* ignore */ }
  return null;
 });
 const [listingScenarios, setListingScenarios] = useState([]); // local scenario names the listing opened as (one per flyer column)
 // Flyer fixed assessments, re-applied whenever a listing scenario loads —
 // loadState maps a saved 0 to its legacy $1,500 default.
 const listingFixedRef = useRef(null);
 // Auto-connect Gmail send for the signed-in LO (silent — one-time consent
 // popup only ever appears on the first send in a fresh browser). Borrowers
 // never get this: their Google accounts aren't in the Ops send allowlist.
 React.useEffect(() => {
  if (!isBorrower && isCloud && auth?.user?.email) warmGmailToken(auth.user.email);
 }, [isBorrower, isCloud, auth?.user?.email]);

 // ── Borrower state (Supabase-synced when authenticated) ──
 const [activeBorrower, setActiveBorrower] = useState(
  isBorrower ? (borrowerMode.borrower || {}) : null
 );
 const [borrowerList, setBorrowerList] = useState([]);           // [ { id, name, email, status }, ... ]
 const [borrowerLoading, setBorrowerLoading] = useState(false);
 const [activeScenarioId, setActiveScenarioId] = useState(
  isBorrower ? (borrowerMode.scenarioId || null) : null
 );
 const [cloudSyncStatus, setCloudSyncStatus] = useState('');     // '', 'saving', 'saved', 'error'
 // Share-link borrowers start with every scenario the LO hasn't hidden (Ops
 // filters them), so the sidebar lists them all (Christo 2026-10-12).
 const [borrowerScenarios, setBorrowerScenarios] = useState(() => (
  isBorrower && Array.isArray(borrowerMode.scenarios) ? borrowerMode.scenarios : []
 )); // Scenarios for selected borrower (step 2)
 const [borrowerScenariosLoading, setBorrowerScenariosLoading] = useState(false);
 const [deleteClientStep, setDeleteClientStep] = useState(0); // Settings "Delete client": 0 idle, 1 confirming
 const [deletingClient, setDeletingClient] = useState(false);
 // ── Cloud scenarios as the source of truth (LO viewing a real client) ──
 // For a signed-in LO with a client open, the sidebar Scenarios list mirrors
 // the client's cloud rows (Supabase, keyed by borrower_id). Each sidebar entry
 // maps 1:1 to a cloud row id, so create/switch/rename/delete hit the Ops API
 // and autosave always targets the right row — no more localStorage-vs-cloud
 // drift or single-row clobbering. Signed-out and borrower-share modes are left
 // on their existing localStorage behavior. (2026-07-08)
 const scenariosAreCloud = isCloud && !isBorrower && !!activeBorrower;
 // Deterministic display-name ↔ cloud-id index for the open client's rows.
 // Legacy duplicate names (e.g. several "Conv - 5%") get a "(2)", "(3)" DISPLAY
 // suffix so every sidebar row is uniquely addressable; the stored cloud name
 // is never changed by this.
 // Sidebar order is shared by the LO and the borrower: scenarios.sort_order
 // (migration 025), set by dragging on either side. Rows without one (made
 // before ordering, or by the borrower's share link) go after every ordered
 // row, keeping their incoming relative order.
 const cloudScenarioIndex = React.useMemo(() => {
  const byName = {}; const names = [];
  const hasOrder = (s) => Number.isFinite(s?.sort_order);
  const ordered = borrowerScenarios.some(hasOrder)
   ? borrowerScenarios.map((s, i) => [s, i]).sort((a, b) => {
     const ao = hasOrder(a[0]), bo = hasOrder(b[0]);
     if (ao && bo) return (a[0].sort_order - b[0].sort_order) || (a[1] - b[1]);
     if (ao !== bo) return ao ? -1 : 1;
     return a[1] - b[1];
    }).map(x => x[0])
   : borrowerScenarios;
  for (const s of ordered) {
   const base = s.name || 'Scenario 1';
   let disp = base, n = 2;
   while (Object.prototype.hasOwnProperty.call(byName, disp)) { disp = `${base} (${n})`; n++; }
   byName[disp] = s.id; names.push(disp);
  }
  const byId = {}; for (const [nm, id] of Object.entries(byName)) byId[id] = nm;
  return { names, byName, byId };
 }, [borrowerScenarios]);
 // A new LO cloud row lands at the END of an ordered list. Only sent once the
 // client has an order (which also proves migration 025 is applied — sending
 // the column before then would make PostgREST reject the create).
 const nextSortOrderField = () => {
  const orders = (borrowerScenariosRef.current || borrowerScenarios).map(x => x?.sort_order).filter(Number.isFinite);
  return orders.length ? { sort_order: Math.max(...orders) + 1 } : {};
 };
 // Resolve a sidebar display-name to its cloud row (or null in local mode).
 const cloudRowForName = (name) => {
  const id = cloudScenarioIndex.byName[name];
  return id ? (borrowerScenarios.find(s => s.id === id) || null) : null;
 };
 const cloudScenarioIndexRef = useRef(cloudScenarioIndex);
 cloudScenarioIndexRef.current = cloudScenarioIndex;
 // ── Borrower view-only (Christo 2026-10-12) ──
 // Most restrictive wins: the scenario's borrower_visibility, the link-level
 // share_access_level, or a 403 the sync endpoint already handed back for this
 // scenario (the LO flipped it mid-session, before our list refresh saw it).
 const [serverSaidReadOnly, setServerSaidReadOnly] = useState({}); // { [scenarioId]: true }
 const activeRow = isBorrower ? (borrowerScenarios.find(s => s.id === activeScenarioId) || null) : null;
 const scenarioReadOnly = isBorrower && (
  activeRow?.borrower_visibility === 'view_only'
  || borrowerMode.accessLevel === 'view_only'
  || !!(activeScenarioId && serverSaidReadOnly[activeScenarioId])
 );
 // Every scenario hidden mid-session → "still building" empty state.
 const borrowerListEmpty = isBorrower && borrowerScenarios.length === 0;
 const supabaseSaveTimer = useRef(null);
 // ── Blueprint switcher shelf (left panel): pinned + recent blueprints ──
 const {
  pinned: pinnedBlueprints,
  recents: recentBlueprints,
  isPinned: isBlueprintPinned,
  recordRecent: recordRecentBlueprint,
  togglePin: toggleBlueprintPin,
  removeEntry: removeBlueprintEntry,
 } = useBlueprintShelf();
 // Format a client's name as "Last, First" for the switcher rows.
 const formatLastFirst = (borrower) => {
  if (!borrower) return 'Client';
  const last = borrower.last_name || borrower.lastName;
  const first = borrower.first_name || borrower.firstName;
  if (last || first) return [last, first].filter(Boolean).join(', ');
  const name = (borrower.name || '').trim();
  if (!name) return 'Client';
  // A name that already contains a comma is already "Last, First" — re-splitting
  // it on spaces is how "Mathias, Masem," rendered as "Masem,, Mathias,"
  // (Christo 2026-08-04). Just tidy the commas and keep the stored order.
  if (name.includes(',')) return name.split(',').map(x => x.trim()).filter(Boolean).join(', ');
  const parts = name.split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[parts.length - 1]}, ${parts.slice(0, -1).join(' ')}`;
 };
 const makeClientEntry = (borrower) => ({
  borrowerId: borrower?.id,
  borrowerName: formatLastFirst(borrower),
  status: borrower?.status || 'active',
  ts: Date.now(),
 });

 // ── Real-Time Sync (Phase 1-6) ──
 // getState/loadState are defined below — sync hook uses refs so this is safe
 const getStateRef = useRef(null);
 const loadStateRef = useRef(null);
 const onSyncReadOnlyRef = useRef(null); // borrower: share-sync PATCH said 403 (set below)
 const sync = useBlueprintSync({
  scenarioId: activeScenarioId,
  roomId: isBorrower ? (borrowerMode.borrower?.id || null) : (activeBorrower?.id || null),
  getState: () => getStateRef.current ? getStateRef.current() : {},
  // A co-editor's change arriving over live sync: commit my pending undo
  // step first, then make theirs the baseline (never an undo step of mine).
  loadState: (s) => { try { undoRef.current.commit?.(); undoRef.current.skipNext = true; } catch { /* undo not ready */ } loadStateRef.current && loadStateRef.current(s); },
  userInfo: isBorrower ? {
   email: borrowerMode.account?.email || '',
   name: borrowerMode.account?.name || '',
   avatarUrl: borrowerMode.account?.picture || '',
  } : {
   email: auth?.user?.email || '',
   name: auth?.user?.name || '',
   avatarUrl: auth?.user?.picture || '',
  },
  userType: isBorrower ? 'borrower' : 'lo',
  shareToken: isBorrower ? borrowerMode.shareToken : null,
  enabled: isBorrower
   ? !!activeScenarioId
   : (isCloud && !!activeBorrower && !!activeScenarioId),
  readOnly: scenarioReadOnly || borrowerListEmpty,
  onReadOnly: (info) => onSyncReadOnlyRef.current?.(info),
 });

 // ── Version History (Phase 3) ──
 const versionHistoryHook = useVersionHistory({
  scenarioId: activeScenarioId,
  userType: isBorrower ? 'borrower' : 'lo',
  // The change log is the loan team's: a borrower never loads or subscribes.
  enabled: isCloud && !isBorrower && !!activeScenarioId,
  onRevert: (fields) => {
   if (loadStateRef.current) loadStateRef.current(fields);
   sync.scheduleSync();
  },
 });
 const versionHistory = versionHistoryHook.history;
 const versionBookmarks = versionHistoryHook.bookmarks;
 const handleVersionUndo = versionHistoryHook.undo;
 const handleVersionRevert = versionHistoryHook.revertTo;
 const handleCreateBookmark = (label) => {
  const state = getStateRef.current ? getStateRef.current() : null;
  versionHistoryHook.createBookmark(label, state);
 };

 // ── Desktop Detection ──
 // 900px and up is desktop. Inside the Ops side panel, the panel's share of
 // the screen decides instead: half or wider = desktop, so the laptop ½
 // panel (~750px) gets the desktop layout (Chris 2026-11-24). Narrower than
 // that, the phone layout's cards stretch to the panel's width.
 // The panel share stays null until Ops reports, so the first paint keeps the
 // width rule instead of guessing.
 const opsPanelFracRef = useRef(null);
 const desktopFor = (w) => {
  const f = EMBED === "ops" ? opsPanelFracRef.current : null;
  return w >= 900 || (f != null && f >= 0.49 && w >= 560);
 };
 const [isDesktop, setIsDesktop] = useState(() => typeof window !== "undefined" && window.innerWidth >= 900);
 useEffect(() => {
  const handleResize = () => setIsDesktop(desktopFor(window.innerWidth));
  window.addEventListener('resize', handleResize);
  return () => window.removeEventListener('resize', handleResize);
 }, []);
 const setOpsPanelFrac = (f) => { opsPanelFracRef.current = f; setIsDesktop(desktopFor(window.innerWidth)); };
 // ── Theme: light or dark only. The 'auto' (time-of-day) mode was
 //    removed (2026-05-03) per Christo — confused users and pretty much
 //    nobody used it. Any legacy 'auto' value falls back to 'light'.
 //    Light is the default everywhere, and only the toggle on this device
 //    turns dark on: a ?theme= link no longer does (Chris 2026-12-01, see
 //    lib/themeMode.js).
 const [themeMode, setThemeMode] = useState(() => initialThemeMode(window.localStorage));
 const [darkMode, setDarkMode] = useState(themeMode === 'dark');
 // Phone "On this page" pill: hideable so it never covers numbers in a
 // screenshot (Christo 2026-10-01). Hide from the sheet header; Settings →
 // Appearance brings it back. Device-local presentation pref.
 const [sectionPillHidden, setSectionPillHidden] = useState(() => {
  try { return localStorage.getItem('bp_hide_section_pill') === '1'; } catch { return false; }
 });
 // Tucks away while scrolling DOWN (reading) and returns on scroll up or
 // near the top, so it never parks on a number someone is reading
 // (Christo 2026-10-27: it sat on Cash to Close and the Yes/No buttons).
 const [sectionPillTucked, setSectionPillTucked] = useState(false);
 useEffect(() => {
  let lastY = window.scrollY;
  const onScroll = () => {
   const y = window.scrollY;
   if (Math.abs(y - lastY) < 6) return;
   setSectionPillTucked(y > 120 && y > lastY);
   lastY = y;
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  return () => window.removeEventListener("scroll", onScroll);
 }, []);
 const setSectionPillHiddenPersist = (v) => { setSectionPillHidden(v); try { localStorage.setItem('bp_hide_section_pill', v ? '1' : '0'); } catch {} };
 // Grange ribbon canvas — freeze control (Settings → Appearance). Persisted.
 const [bgPaused, setBgPaused] = useState(() => {
  try { return localStorage.getItem('bp_bg_paused') === '1'; } catch { return false; }
 });
 // House sketch over the graph paper (Settings → Appearance, Chris 2026-11-21).
 // On unless this device turned it off.
 const [bgSketch, setBgSketch] = useState(() => {
  try { return localStorage.getItem('bp_bg_sketch') !== '0'; } catch { return true; }
 });
 // Background (Settings → Appearance, 2026-10-31; lib/backgrounds.js).
 // null = never chosen: everyone gets the Blueprint graph paper (Chris
 // 2026-11-21, it used to be Match Ops for signed-in LOs, which put the Ops
 // ribbons behind Blueprint). Only the Ops side panel still follows Ops by
 // default, so the panel matches the app around it. Share-link borrowers
 // start on the graph paper too (Chris 2026-11-21, was Plaid) and can pick
 // any background themselves; "ops" means nothing to them.
 // Brand (Settings → Appearance, Chris 2026-11-29; lib/theme.js BRANDS):
 // "plaid" or "blueprint", saved per device.
 const [brand, setBrand] = useState(readBrand);
 const saveBrand = (v) => { setBrand(v); try { localStorage.setItem(BRAND_KEY, v); } catch { /* private mode */ } };
 const [bgChoice, setBgChoice] = useState(readBgChoice);
 const saveBgChoice = (v) => { setBgChoice(v); try { localStorage.setItem(BG_CHOICE_KEY, v); } catch { /* private mode */ } };
 // The LO's Ops look for "Match Ops": bg from Ops (panel message or the
 // appearance route); dark only from the Ops panel (Ops keeps light/dark per
 // browser, so standalone Blueprint keeps its own Light/Dark).
 const [opsLook, setOpsLook] = useState({ bg: null, dark: null });
 const bgEffective = isBorrower ? (bgChoice && bgChoice !== "ops" ? bgChoice : "default") : (bgChoice || (isCloud && EMBED === "ops" ? "ops" : "default"));
 const bgResolved = bgEffective === "ops" ? backgroundById(opsLook.bg) : bgEffective === "default" ? null : backgroundById(bgEffective);
 // Ops side panel state, mirrored into the header controls (EMBED === "ops").
 const [opsPanel, setOpsPanel] = useState({ frac: 0.5, follow: true });
 useEffect(() => {
  if (EMBED !== "ops") return;
  const onMsg = (e) => {
   if (e.origin !== OPS_ORIGIN || e.data?.source !== "ops") return;
   if (e.data.type === "panel-state") { const f = Number(e.data.frac) || 0.5; setOpsPanel({ frac: f, follow: e.data.follow !== false }); setOpsPanelFrac(f); }
   if (e.data.type === "appearance") setOpsLook({ bg: e.data.bg || null, dark: typeof e.data.dark === "boolean" ? e.data.dark : null });
  };
  window.addEventListener("message", onMsg);
  postToHost({ type: "embed-ready", v: 1 });
  return () => window.removeEventListener("message", onMsg);
 }, []);
 // Outside the Ops panel, read the LO's Ops background from Ops itself.
 useEffect(() => {
  if (EMBED === "ops" || bgEffective !== "ops" || !isCloud || isBorrower) return;
  let token = null;
  try { token = localStorage.getItem("bp_token"); } catch { /* ignore */ }
  if (!token) return;
  let cancelled = false;
  fetch(`${import.meta.env.VITE_API_BASE || "https://ops.realstack.app"}/api/pipeline-data?_route=appearance`, { cache: "no-store", headers: { Authorization: `Bearer ${token}` } })
   .then(r => (r.ok ? r.json() : null))
   .then(d => { if (!cancelled && d?.bg) setOpsLook(l => ({ ...l, bg: d.bg })); })
   .catch(() => { /* Blueprint canvas stays */ });
  return () => { cancelled = true; };
 }, [bgEffective, isCloud, isBorrower]);
 // Refi analysis noise control (Christo 2026-08-04): taxes/insurance carry
 // over unchanged on a refi, so their rows are often just noise in the
 // comparison + PDF. Device-local presentation pref, not scenario data.
 const [refiShowTaxIns, setRefiShowTaxIns] = useState(() => {
  try { return localStorage.getItem('bp_refi_show_ti') !== '0'; } catch { return true; }
 });
 const toggleRefiShowTaxIns = () => setRefiShowTaxIns(v => {
  const nv = !v;
  try { localStorage.setItem('bp_refi_show_ti', nv ? '1' : '0'); } catch { /* ignore */ }
  return nv;
 });
 useEffect(() => {
  setDarkMode(themeMode === 'dark');
  // Persist on EVERY themeMode change (not just the header toggle) so a hard
  // refresh always restores the last-used mode. Default stays 'light'.
  try { localStorage.setItem('bp_theme_mode', themeMode); } catch {}
 }, [themeMode]);
 // A ?theme= on the link is ignored (2026-12-01: old marketing links carried
 // ?theme=dark and left visitors in dark mode). Strip it so it doesn't linger
 // in the address bar or in a link someone copies.
 useEffect(() => {
  try {
   const url = new URL(window.location.href);
   if (url.searchParams.has('theme')) {
    url.searchParams.delete('theme');
    window.history.replaceState(null, '', url.pathname + (url.searchParams.toString() ? '?' + url.searchParams.toString() : '') + url.hash);
   }
  } catch { /* ignore */ }
 }, []);
 const cycleTheme = () => {
  const next = themeMode === 'dark' ? 'light' : 'dark';
  setThemeMode(next);
  try { localStorage.setItem('bp_theme_mode', next); } catch {}
 };
 T = themeFor(darkMode, brand, !!bgResolved?.tone); // constant objects — reference is stable per mode, brand and background kind
 // Sidebar corner + app switch palette (Chris 2026-11-29). Navy in light mode
 // to match the top bar (UnifiedHeader); dark mode and the Ops side panel keep
 // the plain sidebar colors.
 const navyChrome = !darkMode && EMBED !== "ops";
 const SH = navyChrome
  ? { bg: "#0B2545", text: "#fff", ter: "rgba(255,255,255,0.72)", stack: "#6E90FF", sep: "rgba(255,255,255,0.14)", segBg: "rgba(255,255,255,0.1)", segOn: "#fff", segOnText: "#0B2545", segText: "rgba(255,255,255,0.8)", segSplit: "rgba(157,187,255,0.28)", dotBg: "#fff", dotText: "#0B2545", dotBorder: "rgba(11,37,69,0.2)" }
  : { bg: "transparent", text: T.text, ter: T.textTertiary, stack: "#3B6BF5", sep: T.separator, segBg: T.pillBg, segOn: T.card, segOnText: T.blue, segText: T.textSecondary, segSplit: `${T.blue}18`, dotBg: T.card, dotText: T.textSecondary, dotBorder: T.cardBorder };
 // Match Ops inside the Ops panel also follows Ops' light/dark (not saved:
 // Blueprint's own Theme setting comes back when the panel lets go).
 useEffect(() => {
  if (EMBED === "ops" && bgEffective === "ops" && typeof opsLook.dark === "boolean") setDarkMode(opsLook.dark);
  else setDarkMode(themeMode === "dark");
 }, [opsLook.dark, bgEffective, themeMode]);
 // ── Desktop sidebar collapsed state ──
 // Embedded (Ops panel / second pane): start on the icon rail to give the
 // numbers the width.
 const [sidebarCollapsed, setSidebarCollapsed] = useState(!!EMBED);
 // Expanded width: drag the sidebar's right edge (Chris 2026-11-21), saved
 // per browser; double-click the edge to reset.
 const [sidebarWidth, setSidebarWidth] = useState(() => {
  try { const v = localStorage.getItem("bp_sidebar_w"); return v ? clampSidebarW(v) : SIDEBAR_W; } catch { return SIDEBAR_W; }
 });
 const saveSidebarWidth = (w) => { try { if (w === SIDEBAR_W) localStorage.removeItem("bp_sidebar_w"); else localStorage.setItem("bp_sidebar_w", String(w)); } catch { /* private window */ } };
 const startSidebarResize = (e) => {
  if (e.button != null && e.button !== 0) return;
  e.preventDefault();
  const root = document.documentElement;
  root.classList.add("bp-sb-resizing"); // kills the width/left transitions while dragging
  let last = sidebarWidth;
  const onMove = (ev) => { last = clampSidebarW(ev.clientX); setSidebarWidth(last); };
  const onUp = () => {
   root.classList.remove("bp-sb-resizing");
   window.removeEventListener("pointermove", onMove); window.removeEventListener("pointerup", onUp); window.removeEventListener("pointercancel", onUp);
   saveSidebarWidth(last);
  };
  window.addEventListener("pointermove", onMove); window.addEventListener("pointerup", onUp); window.addEventListener("pointercancel", onUp);
 };
 const nudgeSidebarWidth = (e) => {
  const d = e.key === "ArrowLeft" ? -16 : e.key === "ArrowRight" ? 16 : 0;
  if (!d) return;
  e.preventDefault();
  const w = clampSidebarW(sidebarWidth + d); setSidebarWidth(w); saveSidebarWidth(w);
 };
 // Mobile RealStack shell drawer — slides in from the left on mobile when
 // the hamburger button in UnifiedHeader is tapped. Replaces the killed
 // Blueprint|PricePoint segmented pill row (2026-05-03).
 const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
 // Mobile bottom tab bar (2026-09-06, council verdict) — "More" sheet, the
 // Overview "On this page" section sheet, the sticky payment pill's
 // scroll-hide state, and the scroll-spied Overview section for its label.
 const [moreSheetOpen, setMoreSheetOpen] = useState(false);
 const [sectionSheetOpen, setSectionSheetOpen] = useState(false);
 const [stickyPillHidden, setStickyPillHidden] = useState(false);
 const [currentSectionId, setCurrentSectionId] = useState("overview-setup");
 const keyboardOpen = useKeyboardOpen();
 // ── iOS Safe Area: ensure viewport-fit=cover ──
 useEffect(() => {
  const meta = document.querySelector('meta[name="viewport"]');
  if (meta && !meta.content.includes("viewport-fit=cover")) {
   meta.content = meta.content + ", viewport-fit=cover";
  }
 }, []);
 // ── Security State ──
 const [privacyMode, setPrivacyMode] = useState(false);
 // ── Realtor Partner (co-branding via /r/slug URL) ──
 const [realtorPartnerSlug, setRealtorPartnerSlug] = useState(() => {
  try {
   const path = window.location.pathname;
   const match = path.match(/^\/r\/([a-zA-Z0-9_-]+)/);
   if (match && REALTOR_PARTNERS[match[1]]) return match[1];
   const params = new URLSearchParams(window.location.search);
   const ref = params.get("ref") || params.get("r");
   if (ref && REALTOR_PARTNERS[ref]) return ref;
  } catch(e) {}
  return null;
 });
 const realtorPartner = realtorPartnerSlug ? REALTOR_PARTNERS[realtorPartnerSlug] : null;
 const [isLocked, setIsLocked] = useState(false);
 const [pinCode, setPinCode] = useState("");
 const [pinSet, setPinSet] = useState(false);
 const [pinInput, setPinInput] = useState("");
 const [pinError, setPinError] = useState("");
 const [pinSetup, setPinSetup] = useState(false);
 const [pinConfirm, setPinConfirm] = useState("");
 const [autoLockMin, setAutoLockMin] = useState(5);
 const [consentGiven, setConsentGiven] = useState(false);
 const [showClearConfirm, setShowClearConfirm] = useState(false);
 const [clearStep, setClearStep] = useState(0);
 const [showFredKey, setShowFredKey] = useState(false);
 const [isOffline, setIsOffline] = useState(!navigator.onLine);
 useEffect(() => {
  const goOffline = () => setIsOffline(true);
  const goOnline = () => setIsOffline(false);
  window.addEventListener('offline', goOffline);
  window.addEventListener('online', goOnline);
  return () => {
    window.removeEventListener('offline', goOffline);
    window.removeEventListener('online', goOnline);
  };
 }, []);
 const lastActivity = useRef(Date.now());
 const lockTimer = useRef(null);
 const [tab, setTab] = useState("overview");
 // The client's loan in process, as Ops last saved it on their row (null for
 // leads, pre-approvals and local scenarios). Drives the Loan timeline tab
 // and the Overview chip. See components/LoanTimelineTab.jsx.
 const liveLoan = readLiveLoan(activeBorrower);
 // The open client's file in Arive (LO only): the header's client name links
 // to it. '' until Ops answers, or when the client has no file in the LO's
 // pipeline; the name then stays plain text.
 const [clientAriveUrl, setClientAriveUrl] = useState('');
 useEffect(() => {
  setClientAriveUrl('');
  if (!isCloud || isBorrower || !activeBorrower?.id) return undefined;
  let live = true;
  let retry = null;
  // A failed lookup (Ops session still warming up on a fresh load) tries
  // again once, so the name doesn't stay plain text until a client switch.
  const look = (again) => fetchAriveUrlFor(activeBorrower)
   .then(u => { if (live) setClientAriveUrl(u || ''); })
   .catch(() => { if (live && again) retry = setTimeout(() => look(false), 4000); });
  look(true);
  return () => { live = false; clearTimeout(retry); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [isCloud, isBorrower, activeBorrower?.id]);
 // Switched to a client without a live loan while on the tab: go home.
 useEffect(() => { if (tab === "timeline" && !liveLoan) setTab("overview"); }, [tab, liveLoan]);
 // The borrower change log (Changes tab): a signed-in loan officer or their
 // team on a client file. Never in borrower mode or "Preview as client".
 const canSeeChanges = isCloud && !isBorrower && !!activeBorrower?.id;
 useEffect(() => { if (tab === "changes" && !canSeeChanges) setTab("overview"); }, [tab, canSeeChanges]);
 // Tab switches get a history entry (state only, URL unchanged) so browser
 // Back returns to the previous tab instead of leaving the app (QA
 // 2026-10-27). Native keeps its own Android back handling below.
 const tabFromPopRef = useRef(false);
 const modeFromPopRef = useRef(false);
 const modeSyncedRef = useRef(false);
 const prevTabRef = useRef(tab);
 useEffect(() => {
  if (Capacitor.isNativePlatform?.()) return;
  const onPop = (e) => {
   // The section follows the path, so Back/Forward across a Blueprint ⇄
   // PricePoint ⇄ Markets switch shows what the URL says (QA 2026-10-27).
   const host = window.location.hostname || '';
   const p = window.location.pathname;
   const mode = host.startsWith('pricepoint.') || host.startsWith('markets.') ? null
    : p === '/pricepoint' ? 'pricepoint' : p === '/markets' ? 'markets' : (p === '/' || p === '/blueprint') ? 'blueprint' : null;
   if (mode) { modeFromPopRef.current = true; setAppMode(mode); }
   const t = e.state && e.state.bpTab;
   if (!t || t === prevTabRef.current) return;
   tabFromPopRef.current = true; setTab(t);
  };
  window.addEventListener("popstate", onPop);
  return () => window.removeEventListener("popstate", onPop);
 }, []);
 useEffect(() => {
  const prev = prevTabRef.current;
  prevTabRef.current = tab;
  if (Capacitor.isNativePlatform?.() || prev === tab) return;
  if (tabFromPopRef.current) { tabFromPopRef.current = false; return; }
  try {
   if (!window.history.state?.bpTab) window.history.replaceState({ ...(window.history.state || {}), bpTab: prev }, "");
   window.history.pushState({ bpTab: tab }, "");
  } catch { /* history unavailable */ }
 }, [tab]);
 // ── App Mode: which top-level app is showing. Blueprint is the default. ──
 // Resolved from the URL on load so a link can deep-link a section, in
 // priority order (most explicit first):
 //   1. ?mode=pricepoint|markets|blueprint     (works everywhere, always)
 //   2. /pricepoint or /markets path segment    (Vercel SPA rewrite serves it)
 //   3. pricepoint.* / markets.* subdomain      (needs the domain added in
 //      Vercel + the host added to Supabase/Google OAuth allow-lists first —
 //      until then the subdomain won't resolve; the ?mode= and path links do).
 const [appMode, setAppMode] = useState(() => {
  try {
   // A reload always lands on Blueprint (Chris 2026-11-29), even from
   // /pricepoint or /markets — only a fresh visit follows the link. The
   // section subdomains still imply their section.
   const host0 = window.location.hostname || '';
   const nav = performance.getEntriesByType?.('navigation')?.[0];
   if (nav?.type === 'reload' && !host0.startsWith('pricepoint.') && !host0.startsWith('markets.')) return 'blueprint';
   const params = new URLSearchParams(window.location.search);
   const m = params.get('mode');
   if (m === 'pricepoint' || m === 'markets' || m === 'blueprint') return m;
   // A ?c= challenge link is a PricePoint deep link — PricePoint owns the token
   // (it reads ?c= on mount to open the challenge), but it only mounts under
   // appMode 'pricepoint', so route there or the link lands on Blueprint.
   if (params.get('c')) return 'pricepoint';
   // Push/email notification links (cron-deliver) use ?v=pricepoint[&board=<zpid>]
   // — never routed before, so every notification tap landed on Blueprint.
   if (params.get('v') === 'pricepoint' || params.get('board')) return 'pricepoint';
   const seg = window.location.pathname.split('/')[1];
   if (seg === 'pricepoint' || seg === 'markets' || seg === 'blueprint') return seg;
   const host = window.location.hostname || '';
   if (host.startsWith('pricepoint.')) return 'pricepoint';
   if (host.startsWith('markets.')) return 'markets';
  } catch {}
  return 'blueprint';
 });
 // Native clock/battery contrast with the top bar: every app's bar is deep
 // navy in light mode (Blueprint 2026-11-29, PricePoint / Markets 2026-12-02),
 // so the status-bar text is light everywhere but the light Ops panel.
 useEffect(() => { syncNativeStatusBar(themeMode === 'dark' || navyChrome); }, [themeMode, navyChrome]);
 // Keep the address bar in sync with the section, so a link is shareable and a
 // refresh stays put. Skipped for co-brand (/r/:slug) paths and for the section
 // subdomains (there the bare host already implies the section — no path needed).
 // Only ever rewrites among the four managed paths, preserving query + hash, so
 // /privacy, /terms, /r/*, ?share=, ?c= are never touched.
 useEffect(() => {
  try {
   if (realtorPartnerSlug) return;
   const host = window.location.hostname || '';
   if (host.startsWith('pricepoint.') || host.startsWith('markets.')) return;
   const cur = window.location.pathname;
   if (!(cur === '/' || cur === '/pricepoint' || cur === '/markets' || cur === '/blueprint')) return;
   const url = new URL(window.location.href);
   url.pathname = appMode === 'blueprint' ? '/' : `/${appMode}`;
   url.searchParams.delete('mode'); // the path now encodes the section
   const next = url.pathname + url.search + url.hash;
   // A user's switch between sections is its own history entry (carrying the
   // tab), so Back returns to it; the first sync, a popstate and native just
   // rewrite the URL. Existing state is kept — the tab history lives there.
   const firstSync = !modeSyncedRef.current;
   modeSyncedRef.current = true;
   const fromPop = modeFromPopRef.current;
   modeFromPopRef.current = false;
   if (next !== cur + window.location.search + window.location.hash) {
    if (firstSync || fromPop || Capacitor.isNativePlatform?.()) {
     window.history.replaceState(window.history.state, '', next);
    } else {
     if (!window.history.state?.bpTab) window.history.replaceState({ ...(window.history.state || {}), bpTab: prevTabRef.current }, '');
     window.history.pushState({ bpTab: prevTabRef.current }, '', next);
    }
   }
  } catch { /* ignore */ }
 }, [appMode, realtorPartnerSlug]);
 // ── PricePoint sidebar tab sync ──
 const [ppSidebarTab, setPpSidebarTab] = useState(null); // triggers PricePoint tab navigation
 const [ppSidebarTabCounter, setPpSidebarTabCounter] = useState(0); // force re-trigger same tab
 const [ppCurrentTab, setPpCurrentTab] = useState("daily"); // PricePoint reports its active tab
 const triggerPPTab = (tab) => { setPpSidebarTab(tab); setPpSidebarTabCounter(c => c + 1); };
 // PricePoint discovery (Christo 2026-10-01): the phone switcher row, the
 // raised tab-bar button, the "Blueprint ▾" app picker and the ZIP home card
 // all open apps through here. ppSeen drops the tab's red dot after the first
 // visit (device-local).
 const [ppSeen, setPpSeen] = useState(() => { try { return localStorage.getItem("bp_pp_seen") === "1"; } catch { return false; } });
 // ppSoldPreset: the price line under Purchase Price opens Sold set to its
 // ZIP's neighborhood and a range around the typed price ({ zip, price, key }).
 const [ppSoldPreset, setPpSoldPreset] = useState(null);
 const openApp = (mode, ppTab, preset) => {
  if (mode === "pricepoint") { setPpSeen(true); try { localStorage.setItem("bp_pp_seen", "1"); } catch {} }
  if (mode === "pricepoint" && preset) setPpSoldPreset({ ...preset, key: Date.now() });
  setMobileMenuOpen(false);
  setAppMode(mode);
  if (mode === "pricepoint" && ppTab) setTimeout(() => triggerPPTab(ppTab), 0);
  try { window.scrollTo({ top: 0 }); } catch {}
 };

 // ── Split-Screen Mode (desktop only) ──
 const [splitMode, setSplitMode] = useState(false); // is split active?
 const [splitApp, setSplitApp] = useState(null); // which mode is in the right pane
 const [splitRatio, setSplitRatio] = useState(50); // left pane width percentage
 const splitDragging = useRef(false);
 const splitContainerRef = useRef(null);
 // Second Blueprint (split app "blueprint2", 2026-10-31): the right pane is
 // this same app in an iframe (?pane=1, lib/embed.js). It opens on the
 // current client, on a different scenario when there is one, and reports
 // what it has open so the pane header can warn when both sides hold the same
 // scenario (each side autosaves, so the later save would win).
 const [paneSrc, setPaneSrc] = useState(null);
 const [paneOpen, setPaneOpen] = useState(null); // { borrowerId, scenarioId } from the pane
 useEffect(() => {
  if (EMBED) return;
  const onMsg = (e) => {
   if (e.origin !== window.location.origin || e.data?.source !== "blueprint" || e.data.type !== "pane-scenario") return;
   setPaneOpen({ borrowerId: e.data.borrowerId ?? null, scenarioId: e.data.scenarioId ?? null });
  };
  window.addEventListener("message", onMsg);
  return () => window.removeEventListener("message", onMsg);
 }, []);
 useEffect(() => {
  if (EMBED !== "pane") return;
  postToHost({ type: "pane-scenario", borrowerId: activeBorrower?.id ?? null, scenarioId: activeScenarioId ?? null });
 }, [activeBorrower?.id, activeScenarioId]);
 const paneSameScenario = !!paneOpen && String(paneOpen.borrowerId ?? "") === String(activeBorrower?.id ?? "") && String(paneOpen.scenarioId ?? "") === String(activeScenarioId ?? "");
 // Open split view with a specific mode in the right pane
 const openSplit = useCallback((mode) => {
  if (!isDesktop) return;
  if (mode === appMode) return; // can't split same mode
  if (mode === "blueprint2") {
   const q = new URLSearchParams({ pane: "1" });
   if (isCloud && !isBorrower && activeBorrower?.id) {
    q.set("client", String(activeBorrower.id));
    const other = (borrowerScenarios || []).find(sc => sc?.id && String(sc.id) !== String(activeScenarioId));
    if (other) q.set("pscn", String(other.id));
   }
   setPaneSrc(`${window.location.origin}/?${q.toString()}`);
   setPaneOpen(null);
  }
  setSplitMode(true);
  setSplitApp(mode);
  setSplitRatio(50);
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [isDesktop, appMode, isCloud, isBorrower, activeBorrower?.id, activeScenarioId, borrowerScenarios]);
 // Close split view
 const closeSplit = useCallback(() => {
  setSplitMode(false);
  setSplitApp(null);
  setSplitRatio(50);
 }, []);
 // Handle split divider drag — uses viewport width for positioning
 const onSplitDragStart = useCallback((e) => {
  e.preventDefault();
  splitDragging.current = true;
  const onMove = (ev) => {
   if (!splitDragging.current) return;
   const x = ev.clientX || ev.touches?.[0]?.clientX || 0;
   const pct = Math.max(30, Math.min(70, (x / window.innerWidth) * 100));
   setSplitRatio(pct);
  };
  const onUp = () => { splitDragging.current = false; window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); window.removeEventListener('touchmove', onMove); window.removeEventListener('touchend', onUp); };
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
  window.addEventListener('touchmove', onMove);
  window.addEventListener('touchend', onUp);
 }, []);
 // PricePoint is now its own component — see PricePoint.jsx
 const [salesPrice, setSalesPrice] = useState(0);
 const [downPct, setDownPct] = useState(0);
 const [downMode, setDownMode] = useState("pct"); // "pct" or "dollar"
 // Loan lock (Chris 2026-12-02): the base loan to hold, or null. While it is
 // set, a price change moves the down payment instead of the loan. Purchase
 // only, saved with the scenario. The rule lives in lib/loanLock.js.
 const [loanLock, setLoanLock] = useState(null);
 const [rate, _setRateRaw] = useState(6.5);
 // Manual-rate lock. Any user edit to the rate (through setRate below) flips this
 // to true so the live-rate auto-apply effect stops overwriting it — the rate
 // "sticks" across loan-type/term changes, tab switches (Compare), and scenario
 // reloads. Only an explicit "Get Today's Rates" fetch clears the lock. Internal
 // code that should NOT lock the rate (the auto-apply effect, a fresh fetch)
 // uses _setRateRaw directly. (2026-07-08)
 //
 // Since 2026-12-02 the lock is saved with the scenario (`rateCustom`) and a
 // click on one of today's rates is NOT an edit: it puts the rate back on
 // today's market rate for the product, so switching Conventional -> FHA moves
 // the rate with it (Chris 2026-12-02). Only a typed rate is custom.
 const rateIsManualRef = useRef(false);
 const [rateCustom, setRateCustomRaw] = useState(false);
 const setRateCustom = (b) => { rateIsManualRef.current = !!b; setRateCustomRaw(!!b); };
 const setRate = (v) => { setRateCustom(true); _setRateRaw(v); };
 // The loan officer's adjustment to today's rate (src/lib/rateAdj.js, Chris
 // 2026-12-02): saved with the scenario, added on top of the market rate while
 // the rate follows it. A typed rate still wins (rateCustom).
 // One per product, keyed by loan type and term (adjKey): switching products
 // picks up that product's adjustment, or none (Chris 2026-12-02).
 const [rateAdjs, setRateAdjs] = useState({});
 const applyMarketRate = (v) => { setRateCustom(false); if (v > 0) _setRateRaw(withAdj(v, rateAdj)); };
 // Set or clear the adjustment (0 clears it). It puts the rate back on the
 // market, so the auto-apply effect below lands it on market + adjustment.
 const setRateAdjustment = (adj, reason) => {
  const a = clampAdj(adj);
  const k = adjKey(loanType, term);
  setRateAdjs(prev => {
   const next = { ...prev };
   if (a) next[k] = { adj: a, reason: String(reason || "").slice(0, 60), setAt: todayLocal(), by: loanOfficer || "", nmls: String(loNmls || "") };
   else delete next[k];
   return next;
  });
  setRateCustom(false);
 };
 const [term, setTerm] = useState(30);
 const [loanType, setLoanType] = useState("Conventional");
 // The open product's rate adjustment (rateAdjs, declared with the rate).
 const adjOf = (lt, tm) => (rateAdjs[adjKey(lt, tm)] || null);
 const curAdj = rateAdjs[adjKey(loanType, term)] || null;
 const rateAdj = curAdj ? curAdj.adj : 0;
 const rateAdjReason = curAdj ? curAdj.reason : "";
 const rateAdjSetAt = curAdj ? curAdj.setAt : "";
 const rateAdjBy = curAdj ? curAdj.by : "";
 const rateAdjNmls = curAdj ? curAdj.nmls : "";
 const [nonQm, setNonQmRaw] = useState(NONQM_DEFAULTS);
 const setNonQm = (patch) => setNonQmRaw(prev => ({ ...prev, ...patch }));
 const [autoJumboSwitch, setAutoJumboSwitch] = useState(false);
 const userLoanTypeRef = useRef("Conventional");
 const [vaUsage, setVaUsage] = useState("First Use");
 const [propType, setPropType] = useState("Single Family");
 const [loanPurpose, setLoanPurpose] = useState("Purchase Primary");
 const [city, setCity] = useState("Alameda");
 const [propertyState, setPropertyState] = useState("California");
 const [propertyAddress, setPropertyAddress] = useState("");
 const [propertyTBD, setPropertyTBD] = useState(true);
 const [propertyZip, setPropertyZip] = useState("");
 const [addressMode, setAddressMode] = useState("address"); // "address" or "zip"
 const [addressInput, setAddressInput] = useState(""); // display value for autocomplete
 const [propertyCounty, setPropertyCounty] = useState("");
 const [hoa, setHoa] = useState(0);
 const [annualIns, setAnnualIns] = useState(1500);
 // Insurance follows price and property type until someone types a figure
 // (Christo 2026-10-27: a flat $125/mo read wrong on an $850K house).
 const [annualInsAuto, setAnnualInsAuto] = useState(true);
 const setAnnualInsManual = (v) => { setAnnualInsAuto(false); setAnnualIns(v); };
 const [propTaxMode, setPropTaxMode] = useState("auto"); // "auto" or "custom"
 const [taxBaseRateOverride, setTaxBaseRateOverride] = useState(0); // e.g. 1.2127 (percent, not decimal)
 const [fixedAssessments, setFixedAssessments] = useState(1500); // annual Mello-Roos / bonds / special assessments
 // Auto = follows the city's starting estimate (src/data/caFixedAssessments.js,
 // shared with the calculator site; Christo 2026-11-29). Typing a figure ends it.
 const [fixedAssessmentsAuto, setFixedAssessmentsAuto] = useState(true);
 const setFixedAssessmentsManual = (v) => { setFixedAssessmentsAuto(false); setFixedAssessments(v); };
 const [propTaxExpanded, setPropTaxExpanded] = useState(false); // UI expand/collapse (separate from mode)
 const [taxExemptionOverride, setTaxExemptionOverride] = useState(7000); // primary res exemption (CA default $7K)
 const [taxRateLocked, setTaxRateLocked] = useState(true); // locked = auto-sync with city/state
 const [taxExemptionLocked, setTaxExemptionLocked] = useState(true); // locked = auto-sync with loanPurpose
 const [propTaxCustomize, setPropTaxCustomize] = useState(false); // Layer 3 customize panel visibility
 const [includeEscrow, setIncludeEscrow] = useState(true);
 // Purchase "Tax only" escrow (Christo 2026-10-12): escrow ON with insurance
 // paid separately. Three modes = includeEscrow × escrowInsWaived:
 //   Tax + Ins → true/false · Tax only → true/true · P&I only → false/*
 const [escrowInsWaived, setEscrowInsWaived] = useState(false);
 const [subjectRentalIncome, setSubjectRentalIncome] = useState(0);
 // Rent entry lives in Payment Breakdown: one combined figure ("total") or one
 // line per rented unit ("perUnit"). Per-unit amounts always sum into
 // subjectRentalIncome, which stays the only number the engine reads.
 const [rentMode, setRentMode] = useState("total");
 const [unitRents, setUnitRents] = useState([]);
 // How many units of a 3–4 unit the borrower lives in. Drives the rented-unit
 // count, the 75% qualifying rent, and the Schedule A / E split.
 const [occupiedUnits, setOccupiedUnits] = useState(1);
 // How many rent lines the Payment Breakdown offers: the rented units on an
 // owner-occupied ADU / 2–4 unit (zero when they live in every unit), every
 // unit on an investment purchase (an
 // investment ADU is the main house plus the ADU).
 const rentUnitCount = loanPurpose === "Purchase Investment"
  ? (UNIT_COUNT[propType] || 1) + (propType === "Single Family with ADU" ? 1 : 0)
  : loanPurpose === "Purchase Primary" ? getRentalUnits(propType, occupiedUnits) : 0;
 // Per-unit mode: the per-unit lines are the source of truth and always sum
 // into subjectRentalIncome, including when the unit count changes.
 useEffect(() => {
  if (rentMode !== "perUnit" || rentUnitCount < 2) return;
  const sum = Array.from({ length: rentUnitCount }, (_, i) => Number(unitRents[i]) || 0).reduce((a, b) => a + b, 0);
  if (sum !== subjectRentalIncome) setSubjectRentalIncome(sum);
 }, [rentMode, unitRents, rentUnitCount]); // eslint-disable-line react-hooks/exhaustive-deps
 const [transferTaxCity, setTransferTaxCity] = useState("Not listed");
 // Buyer's share of CITY transfer tax: "buyer" (100%) | "split50" (50%) | "seller" (0%). Default 50/50.
 const [transferTaxSplit, setTransferTaxSplit] = useState("split50");
 // Buyer's share of COUNTY transfer tax — independent of city per Christo (different deals split these differently).
 const [transferTaxCountySplit, setTransferTaxCountySplit] = useState("split50");
 // San Francisco custom: the SELLER pays 100% of both city and county transfer
 // tax (Christo 2026-09-24); everywhere else defaults to 50/50. Keyed on an SF
 // ZIP (941xx) or the city. The ref holds the SF-ness last applied, so the
 // auto-switch only fires when the LO moves the property into/out of SF —
 // loadState seeds it, so opening a saved scenario keeps its saved split.
 const isSFProperty = (zip, c) => /^941\d\d$/.test(String(zip || "").trim()) || String(c || "").trim().toLowerCase() === "san francisco";
 const ttSfAppliedRef = useRef(null);
 const [discountPts, setDiscountPts] = useState(0);
 // Temporary rate buydown (B2): "none" | "1-0" | "1-1" | "2-1" | "3-2-1". Cash-flow
 // subsidy only — qualification stays at the note rate. Cost is a data point
 // (usually a seller/lender credit), NOT auto-applied to cash-to-close.
 const [buydownType, setBuydownType] = useState("none");
 const [buydownPaidBy, setBuydownPaidBy] = useState("seller"); // "seller" | "lender" | "borrower"
 const [originatorComp, setOriginatorComp] = useState(0);
 // Section A — lender/origination fees (defaults match Christo's fee worksheet)
 const [adminFee, setAdminFee] = useState(795);
 const [lenderWireFee, setLenderWireFee] = useState(295);
 const [underwritingFee, setUnderwritingFee] = useState(1250);
 // Processing Fee lives in Section B (Services You Cannot Shop For) per the fee worksheet
 const [processingFee, setProcessingFee] = useState(695);
 const [appraisalFee, setAppraisalFee] = useState(850);
 const [creditReportFee, setCreditReportFee] = useState(134);
 const [floodCertFee, setFloodCertFee] = useState(8);
 const [mersFee, setMersFee] = useState(25);
 const [taxServiceFee, setTaxServiceFee] = useState(85);
 // Purchase-shaped flat defaults. Refis override these from the tiered
 // schedule (see the refi title/escrow effect) unless the LO has edited them,
 // which is why the two factory values are named rather than inlined.
 const TITLE_INS_DEFAULT = 2000;
 const ESCROW_FEE_DEFAULT = 2400;
 const [titleInsurance, setTitleInsurance] = useState(TITLE_INS_DEFAULT);
 const [titleSearch, setTitleSearch] = useState(0);   // retired fee (2026-07-05) — kept for old scenario loads
 const [settlementFee, setSettlementFee] = useState(0); // retired fee (2026-07-05) — kept for old scenario loads
 const [escrowFee, setEscrowFee] = useState(ESCROW_FEE_DEFAULT);
 // Section C — additional title/escrow line items (from the fee worksheet)
 const [courierFee, setCourierFee] = useState(150);
 const [loanTieInFee, setLoanTieInFee] = useState(150);
 const [notaryFee, setNotaryFee] = useState(175);
 const [envProtectionLien, setEnvProtectionLien] = useState(100);
 const [recordingFee, setRecordingFee] = useState(200);
 // LO-managed fee customization (Christo 2026-07-05): extra fees added per
 // section + built-in fees the LO deleted (their values are zeroed too).
 const [customFees, setCustomFees] = useState([]);   // [{ id, section: 'A'|'B'|'C'|'E'|'H', label, amount }]
 const [hiddenFees, setHiddenFees] = useState([]);   // built-in fee keys removed by the LO
 const [lenderCredit, setLenderCredit] = useState(0);
 const [sellerCredit, setSellerCredit] = useState(0);
 // Seller credit as a % of price (Christo 2026-11-30). null = a dollar amount;
 // a number keeps sellerCredit at that share of the price as the price moves.
 const [sellerCreditPct, setSellerCreditPct] = useState(null);
 useEffect(() => {
  if (sellerCreditPct == null) return;
  const amt = Math.round((Number(salesPrice) || 0) * sellerCreditPct) / 100;
  setSellerCredit(prev => (prev === amt ? prev : amt));
 }, [sellerCreditPct, salesPrice]);
 const [realtorCredit, setRealtorCredit] = useState(0);
 const [emd, setEmd] = useState(0); // legacy $ EMD (kept for back-compat with saved scenarios)
 // EMD entered as a % of price (3% is standard in CA). Only credited if actually paid to escrow.
 const [emdPct, setEmdPct] = useState(3);
 const [emdPaid, setEmdPaid] = useState(false);
 const [emdLocked, setEmdLocked] = useState(true); // locked = % of price; unlocked = flat $ (emdFlat)
 const [emdFlat, setEmdFlat] = useState(0);
 // Section H: Other Costs
 const [ownersTitleIns, setOwnersTitleIns] = useState(3000);
 const [homeWarranty, setHomeWarranty] = useState(500);
 const [hoaTransferFee, setHoaTransferFee] = useState(0); // auto-set to 1 month HOA
 const [buyerPaysComm, setBuyerPaysComm] = useState(false);
 const [buyerCommPct, setBuyerCommPct] = useState(2.5);
 const [sellerTaxBasis, setSellerTaxBasis] = useState(5000);
 // The Side Notes panel's own inputs (seller's tax bill, contract and lock
 // dates). One object so a scenario saved before the panel loads as defaults.
 const [sideNotes, setSideNotes] = useState(() => ({ ...SIDE_NOTES_DEFAULTS }));
 // Home insurance where the property is (California): the Department of
 // Insurance's ZIP figures and CAL FIRE's zone at the address. One lookup,
 // read by Payment Breakdown's Insurance line and the Side Notes card.
 const insArea = useHomeInsurance({ street: propertyAddress, city, state: propertyState, zip: propertyZip, tbd: propertyTBD });
 // Fix & Flip deal inputs (lib/flip.js): rehab, ARV, term, limits. Saved with
 // the scenario; the price, rate and closing costs are the Blueprint's own.
 const [flip, setFlipRaw] = useState(() => normalizeFlip(null));
 const setFlip = (patch) => setFlipRaw(prev => normalizeFlip({ ...prev, ...patch }));
 // When the old home sells and where its proceeds go (lib/afterSale.js): the
 // old Workspace tab's Buy → Sell → Refi, saved with the scenario.
 const [saleAfter, setSaleAfterRaw] = useState(() => normalizeSaleAfter(null));
 const setSaleAfter = (patch) => setSaleAfterRaw(prev => normalizeSaleAfter({ ...prev, ...patch }));
 // All In One inputs (lib/aio.js): the household's deposits and spending, the
 // line's margin and index, the traditional loan beside it. Saved with the scenario.
 const [aio, setAioRaw] = useState(() => normalizeAio(null));
 const setAio = (patch) => setAioRaw(prev => normalizeAio({ ...prev, ...patch }));
 const [prepaidDays, setPrepaidDays] = useState(15);
 const [coeDays, setCoeDays] = useState(30);
 const [debts, setDebts] = useState([]);
 const [debtFree, setDebtFree] = useState(false);
 const [married, setMarried] = useState("Single");
 const [taxState, setTaxState] = useState("California");
 const [appreciationRate, setAppreciationRate] = useState(3);
 // Tax-only income: the borrower's real gross income when it differs from
 // qualifying income (bonus/RSU/1099 not used to qualify, etc.). null = use
 // qualifying income. Never touches DTI (Christo 2026-11-29).
 const [taxIncomeOverride, setTaxIncomeOverride] = useState(null);
 // ── Schedule E modeler ──
 // Assessed land / improvement values, read off the client's property tax bill.
 // Both 0 = fall back to a 50/50 split (Christo 2026-07-21) — a neutral starting
 // point, not a claim about the property. Only the RATIO is used; it's applied
 // to the purchase price, because depreciable basis is what you paid, allocated
 // the way the assessor allocates, not the assessed dollars themselves.
 const [assessedLand, setAssessedLand] = useState(0);
 const [assessedImprovements, setAssessedImprovements] = useState(0);
 // Rental share of an owner-occupied multi-unit, as a percent. Drives BOTH the
 // Schedule A / Schedule E split and the depreciable portion. Defaults to unit
 // count (duplex 50, triplex 67, fourplex 75) but is editable — an ADU is
 // nowhere near half the square footage, and an owner's unit is often larger.
 const [rentalSharePctOverride, setRentalSharePctOverride] = useState(null);
 const [schedEVacancyPct, setSchedEVacancyPct] = useState(5);
 const [schedEMgmtPct, setSchedEMgmtPct] = useState(10);
 const [sellPrice, setSellPrice] = useState(1000000);
 const [sellMortgagePayoff, setSellMortgagePayoff] = useState(0);
 const [sellCommission, setSellCommission] = useState(5);
 const [sellTransferTaxCity, setSellTransferTaxCity] = useState("Oakland");
 const [sellEscrow, setSellEscrow] = useState(3500);
 const [sellTitle, setSellTitle] = useState(2500);
 const [sellOther, setSellOther] = useState(0);
 const [sellSellerCredit, setSellSellerCredit] = useState(0);
 // Same $ / % choice as the buyer's seller credit (Christo 2026-11-30): a
 // percent keeps the credit at that share of the sale price.
 const [sellSellerCreditPct, setSellSellerCreditPct] = useState(null);
 useEffect(() => {
  if (sellSellerCreditPct == null) return;
  const amt = Math.round((Number(sellPrice) || 0) * sellSellerCreditPct) / 100;
  setSellSellerCredit(prev => (prev === amt ? prev : amt));
 }, [sellSellerCreditPct, sellPrice]);
 const [sellProration, setSellProration] = useState(0);
 const [sellCostBasis, setSellCostBasis] = useState(0);
 const [sellImprovements, setSellImprovements] = useState(0);
 const [sellPrimaryRes, setSellPrimaryRes] = useState(true);
 const [sellYearsOwned, setSellYearsOwned] = useState(5);
 const [sellLinkedReoId, setSellLinkedReoId] = useState("");
 const [incomes, setIncomes] = useState([]);
 const [otherIncome, setOtherIncome] = useState(0);
 const [otherIncome2, setOtherIncome2] = useState(0);
 // Borrower roster — supports 1..N borrowers per loan (joint apps with
 // 3+ borrowers exist for guarantor scenarios). numBorrowers controls
 // how many borrower cards render in IncomeContent / Debts / etc.
 // borrowerNames maps borrower-number → display name shown on the card
 // header. Default 2 (the most common case: primary + co-borrower).
 const [numBorrowers, setNumBorrowers] = useState(1); // Default to 1; "+ Add Borrower" bumps as needed. Empty trailing borrowers auto-compact in IncomeContent. (Christo 2026-05-12.)
 const [borrowerNames, setBorrowerNames] = useState({});
 // Other Monthly Income per borrower beyond #2 (kept as a map so
 // 3rd / 4th borrower additions don't require new top-level state).
 const [otherIncomeByBorrower, setOtherIncomeByBorrower] = useState({});
 // Typed breakdown of each borrower's Other Monthly Income — borrower-number
 // → [{ id, type, amount }]. The per-borrower total above stays the source of
 // truth for calc; IncomeContent writes both together.
 const [otherIncomeItems, setOtherIncomeItems] = useState({});
 const [assets, setAssets] = useState([]);
 const [creditScore, setCreditScore] = useState(0);
 // Document-verification locks (LO: Share → Collaboration → Lock). Borrowers
 // see a locked section as read-only (LockedSection); the share-sync endpoint
 // also reverts locked fields server-side. The LO is never locked out.
 const borrowerLocks = isBorrower ? (sync.lockedFields || {}) : {};
 // (Declared after creditScore's useState: referencing it earlier is a TDZ crash.)
 const setCreditScoreUi = borrowerLocks.creditScore ? () => {} : setCreditScore;
 const [pmiRateLocked, setPmiRateLocked] = useState(true);
 const [pmiRateOverride, setPmiRateOverride] = useState(0);
 // LO-edited PMI chart: { [ltvBucket 97|95|90|85]: annual % }. Overrides the
 // Radian matrix for that LTV bucket (Christo 2026-07-05, PMI advanced chart).
 const [pmiChartOverrides, setPmiChartOverrides] = useState({});
 // Which PMI card the auto rate reads: "radian" (Radian's 2021 card, the
 // default) or "uwm" (UWM's own pricing, src/lib/uwmPmi.js; Chris 2026-12-04).
 const [pmiSource, setPmiSource] = useState("radian");
 // LO's max DTI per loan type on this scenario, as percents (AUS caps a file lower).
 const [maxDtiOverrides, setMaxDtiOverrides] = useState({});
 // Tri-merge bureau scores + pull dates (lib/creditReport.js); null until entered.
 const [creditReport, setCreditReport] = useState(null);
 // Where the Middle FICO came from, when an import set it: { src: "arive",
 // score }. Only believed while the score still equals it (Chris 2026-12-03).
 const [creditScoreFrom, setCreditScoreFrom] = useState(null);
 const [vaFundingFeeLocked, setVaFundingFeeLocked] = useState(true);
 const [vaFundingFeeOverride, setVaFundingFeeOverride] = useState(0);
 const [extraPayment, setExtraPayment] = useState(0);
 const [payExtra, setPayExtra] = useState(false);
 const [amortView, setAmortView] = useState("monthly");
 const [scenarioName, setScenarioName] = useState("Scenario 1");
 // Blueprint loan number — sequential per device (BP-<year>-<0001>). The
 // counter lives in localStorage; a number is assigned once per scenario and
 // then persisted inside that scenario's saved state (getState/loadState).
 const [loanNumber, setLoanNumber] = useState("");
 const genLoanNumber = () => {
  try {
   const yr = new Date().getFullYear();
   const n = (parseInt(localStorage.getItem('bp_loan_seq') || '0', 10) || 0) + 1;
   localStorage.setItem('bp_loan_seq', String(n));
   return `BP-${yr}-${String(n).padStart(4, '0')}`;
  } catch { return `BP-${new Date().getFullYear()}-0001`; }
 };
 // Loan number is per BLUEPRINT (a borrower's file), shared by ALL its
 // scenarios — not per scenario. Keyed by borrower id in the cloud, or a
 // single "local" bucket when signed out. Minted once, then reused so you can
 // reference which blueprint you're working from across its loan options.
 // Local blueprint (signed out) or safety fallback: device-local mint.
 const resolveLocalLoanNumber = (key) => {
  try {
   let v = localStorage.getItem(key);
   if (!v) { v = genLoanNumber(); localStorage.setItem(key, v); }
   return v;
  } catch { return genLoanNumber(); }
 };
 // Cloud blueprints carry a DB-assigned, globally-unique loan_number on the
 // borrower row (sequence-backed default — see migration). Prefer it so the
 // same blueprint shows the same number on every device/teammate. Signed-out
 // work stays device-local.
 useEffect(() => {
  if (isCloud && activeBorrower?.id) {
   setLoanNumber(activeBorrower.loan_number || resolveLocalLoanNumber(`bp_loan_number:${activeBorrower.id}`));
  } else {
   setLoanNumber(resolveLocalLoanNumber('bp_loan_number:local'));
  }
 }, [activeBorrower?.id, activeBorrower?.loan_number, isCloud]); // eslint-disable-line react-hooks/exhaustive-deps
 const [scenarioList, setScenarioList] = useState([]);
 const [hasSellProperty, setHasSellProperty] = useState(false);
 const [ownsProperties, setOwnsProperties] = useState(false);
 const [isRefi, setIsRefi] = useState(null);
 const [firstTimeBuyer, setFirstTimeBuyer] = useState(null);
 // LO identity — device-level, seeded from bp_lo_info (survives scenario
 // switches and sync; "Set once — applies to all scenarios" for real now).
 const loInfoSaved = (() => {
  try {
   const saved = JSON.parse(localStorage.getItem("bp_lo_info") || "{}") || {};
   // The built-in company name lost its "Inc." (Chris 2026-12-01): the short
   // name is the contact / brand spelling in both apps, the legal name stays
   // on the license lines only. Every device saved the old default back to
   // bp_lo_info, so read that one value as "never chosen".
   if (saved.companyName === "Xpert Home Lending, Inc.") delete saved.companyName;
   return saved;
  } catch { return {}; }
 })();
 // True only on the very first render of a fresh device (before the persist
 // effect writes the defaults back) — the signal that identity was never
 // customized here, so a signed-in LO should be seeded from their Ops profile.
 const [loInfoWasEmpty] = useState(!loInfoSaved.loanOfficer && !loInfoSaved.loEmail);
 const [loanOfficer, setLoanOfficer] = useState(loInfoSaved.loanOfficer ?? "Chris Granger");
 const [loEmail, setLoEmail] = useState(loInfoSaved.loEmail ?? "cgranger@xperthomelending.com");
 const [loPhone, setLoPhone] = useState(loInfoSaved.loPhone ?? "(415) 987-8489");
 const [loNmls, setLoNmls] = useState(loInfoSaved.loNmls ?? "952015");
 // Where "Get Pre-Approved" sends borrowers — each LO's own 1003 portal.
 // Default stays Chris's portal so the public consumer app is unchanged.
 const [applyUrl, setApplyUrl] = useState(loInfoSaved.applyUrl ?? DEFAULT_APPLY_URL);
 // Email signature (Christo 2026-07-05) — used at the bottom of worksheet
 // emails; device-persisted like Ops' signature (bp_email_signature).
 const [loSignature, setLoSignature] = useState(() => {
  try { return localStorage.getItem("bp_email_signature") || ""; } catch { return ""; }
 });
 useEffect(() => {
  try { localStorage.setItem("bp_email_signature", loSignature); } catch { /* private mode */ }
 }, [loSignature]);
 // HTML signature support (matches Ops): paste real HTML (e.g. from Gmail →
 // Settings → Signature) and it's appended to worksheet emails as rendered
 // HTML instead of being escaped into the plain-text body.
 const loSigIsHtml = /<[a-z][\s\S]*>/i.test(loSignature);
 const [companyName, setCompanyName] = useState(loInfoSaved.companyName ?? "Xpert Home Lending");
 const [companyNmls, setCompanyNmls] = useState(loInfoSaved.companyNmls ?? "2179191");
 // (Effect must sit BELOW every const it references — TDZ in deps array
 //  crashed the 2026-07-05 deploy when it lived above companyName.)
 useEffect(() => {
  try { localStorage.setItem("bp_lo_info", JSON.stringify({ loanOfficer, loEmail, loPhone, loNmls, companyName, companyNmls, applyUrl })); } catch { /* private mode */ }
 }, [loanOfficer, loEmail, loPhone, loNmls, companyName, companyNmls, applyUrl]);
 // ── ?lo=<code>: an LO's personal link (email signature, texts). A guest
 // device adopts that LO as its contact, pre-approval link included, and keeps
 // it (bp_lo_info) for return visits. Never on a device an LO has signed into
 // (bp_lo_info_owner), and never in share-link borrower mode. lib/loLink.js.
 const [loCode] = useState(() => {
  if (isBorrower) return null;
  try { return readLoCode(window.location.search); } catch { return null; }
 });
 useEffect(() => {
  if (!loCode || isBorrower) return;
  // A signed-in LO opening a colleague's ?lo= link keeps their own identity:
  // the Ops identity effect below claims the device, and on a fresh device
  // both effects race, so the auth check closes that window too.
  if (auth?.user?.email) return;
  let owner = "";
  try { owner = localStorage.getItem("bp_lo_info_owner") || ""; } catch { /* private mode */ }
  if (owner) return;
  let alive = true;
  fetchLoCard(loCode).then((data) => {
   const id = alive ? identityFromLoCard(data?.lo) : null;
   if (!id) return;
   setLoanOfficer(id.loanOfficer);
   if (id.loEmail) setLoEmail(id.loEmail);
   setLoPhone(id.loPhone);
   setLoNmls(id.loNmls);
   if (id.companyName) setCompanyName(id.companyName);
   setApplyUrl(id.applyUrl);
  }).catch(() => { /* expired or offline: keep what the device had */ });
  return () => { alive = false; };
 }, [loCode, isBorrower, auth?.user?.email]); // eslint-disable-line react-hooks/exhaustive-deps
 // ── LO identity + signature come from Ops (2026-07-29; every load since
 //    2026-10-31, Christo: "it should just flow in from Ops") ──
 // Name / email / phone / NMLS / company: the Ops marketing profile, then the
 // team roster. Signature: the LO's Signature Studio default (newest if none
 // is marked default). Settings shows them read-only with an Edit in Ops
 // link. An empty Ops value never blanks what the device already has.
 // The device owner (bp_lo_info_owner) still matters for one thing: when a
 // DIFFERENT team member signs in (or a fresh device), the apply URL is
 // cleared so borrowers are never sent to another LO's 1003.
 // opsSigState: "loading" | "ops" (signature from Signature Studio) | "none".
 const [opsSigState, setOpsSigState] = useState("loading");
 // The address my Ops profile (and so my personal photo) sits under. Announced
 // with presence so teammates see that photo on my avatar, even when I sign in
 // with a different address (Chris 2026-11-24).
 const [myPhotoEmail, setMyPhotoEmail] = useState("");
 // My role on the Ops team (lo / team_lo / loa / processor / admin), announced
 // the same way so the who's-here list names it instead of "Loan Officer".
 const [myOpsRole, setMyOpsRole] = useState("");
 useEffect(() => {
  const email = (auth?.user?.email || "").toLowerCase();
  if (!email || isBorrower || !isCloud) return;
  let owner = "";
  try { owner = (localStorage.getItem("bp_lo_info_owner") || "").toLowerCase(); } catch { /* private mode */ }
  const newOwner = owner ? owner !== email : loInfoWasEmpty;
  const claim = () => { try { localStorage.setItem("bp_lo_info_owner", email); } catch { /* private mode */ } };
  let cancelled = false;
  (async () => {
   try {
    const token = localStorage.getItem("bp_token") || "";
    const base = import.meta.env.VITE_API_BASE || "https://ops.realstack.app";
    const hdrs = { Authorization: `Bearer ${token}` };
    const [pRes, lRes, sRes, iRes] = await Promise.all([
     fetch(`${base}/api/pipeline-data?_route=marketing&kind=profiles`, { headers: hdrs }),
     fetch(`${base}/api/pipeline-data?_route=marketing&kind=los`, { headers: hdrs }),
     fetch(`${base}/api/pipeline-data?_route=signatures`, { headers: hdrs, cache: "no-store" }).catch(() => null),
     // Which of this person's emails is their LO identity (Ops → Integrations →
     // Your Blueprint identity, 2026-11-13). Missing or failed = the login itself.
     fetch(`${base}/api/pipeline-data?_route=lo-identity`, { headers: hdrs, cache: "no-store" }).catch(() => null),
    ]);
    if (cancelled) return;
    const profiles = pRes.ok ? await pRes.json() : [];
    const roster = lRes.ok ? await lRes.json() : { los: [] };
    const sigs = sRes?.ok ? await sRes.json() : null;
    const ident = iRes?.ok ? await iRes.json().catch(() => null) : null;
    const idEmail = String(ident?.email || email).toLowerCase();
    if (cancelled) return;
    const me = sigs?.me || {};
    const myName = (auth?.user?.name || "").trim().toLowerCase();
    const prof = (Array.isArray(profiles) ? profiles : []).find((p) => (p.email || "").toLowerCase() === idEmail) || null;
    const row = (roster?.los || []).find((r) => r.email === idEmail)
     || (roster?.los || []).find((r) => (r.name || "").trim().toLowerCase() === myName)
     || null;
    const set = (v, fn) => { if (v) fn(v); };
    set(prof?.name || row?.name || me.name || (newOwner ? auth?.user?.name : ""), setLoanOfficer);
    set(prof?.email || row?.email || idEmail, setLoEmail);
    set(prof?.phone || row?.phone || me.phone, setLoPhone);
    set(prof?.nmls || row?.nmls || me.nmls, setLoNmls);
    // Company: profile value if set (defaults to the brokerage in Ops);
    // company NMLS is brokerage-wide and stays a Blueprint setting.
    set(prof?.company, setCompanyName);
    setMyPhotoEmail(String(prof?.email || row?.email || idEmail || ""));
    setMyOpsRole(String(roster?.me?.role || ""));
    const rows = Array.isArray(sigs?.rows) ? sigs.rows.filter((r) => r?.html) : [];
    const sig = rows.find((r) => r.is_default) || rows[0] || null;
    if (sig) { setLoSignature(sig.html); setOpsSigState("ops"); }
    else if (sigs) { setLoSignature(""); setOpsSigState("none"); }
    else setOpsSigState("none");
    // The LO's pre-approval link now lives on their Ops profile (2026-11-13).
    if (newOwner) setApplyUrl(prof?.apply_url || "");
    else if (prof?.apply_url) setApplyUrl(prof.apply_url);
    claim();
   } catch { if (!cancelled) setOpsSigState("none"); /* offline — keep whatever the device had */ }
  })();
  return () => { cancelled = true; };
 }, [auth?.user?.email, isBorrower, isCloud]); // eslint-disable-line react-hooks/exhaustive-deps
 const [borrowerName, setBorrowerName] = useState("");
 // FRED API key: Set via Settings UI, localStorage, or window.__FRED_API_KEY__ (set in main.jsx from Vite env var)
 const [fredApiKey, setFredApiKey] = useState("");
 const [borrowerEmail, setBorrowerEmail] = useState("");
 // Share-modal phone (Christo 2026-08-25): feeds the Text Live Link sms: send.
 // Ephemeral like the live-link banners — re-seeded from the open client's row
 // every time the share modal opens, so a stale number never follows a client
 // switch. Not part of getState/loadState.
 const [borrowerPhone, setBorrowerPhone] = useState("");
 const [showEmailModal, setShowEmailModal] = useState(false);
 // Share tab (2026-10-31 redesign): Copy link feedback + the folded
 // "Edit permissions & history" section.
 const [shareLinkCopied, setShareLinkCopied] = useState(false);
 const [shareMoreOpen, setShareMoreOpen] = useState(false);
 // Share tab (loan officer): which of the two the composer on screen sends.
 const [shareSend, setShareSend] = useState("live");
 const [showWorksheetModal, setShowWorksheetModal] = useState(false); // Fees Worksheet preview → Gmail send (LO)
 const [showBorrowerSend, setShowBorrowerSend] = useState(false); // "Email me this worksheet" (borrower/local via Resend)
 // Email the live Blueprint from inside the app (2026-12-01): null, or
 // { borrowerId, to: [emails], name } for the SendBlueprintModal.
 const [sendBlueprint, setSendBlueprint] = useState(null);
 const [createClientOpen, setCreateClientOpen] = useState(false);
 const [createClientPrefill, setCreateClientPrefill] = useState("");
 const [importAriveOpen, setImportAriveOpen] = useState(false);
 // Fannie 3.4 (MISMO XML) import into the open scenario — Arive's API has
 // no assets/liabilities, so the 1003 export is the only source. LO-only.
 const [mismoImportOpen, setMismoImportOpen] = useState(false);
 // Set when the 3.4 step opens straight after an Arive import: the borrower
 // name just imported, so the modal reads as step 2 and can flag a file that
 // belongs to someone else. null when opened from Assets/Debts.
 const [mismoAfterArive, setMismoAfterArive] = useState(null);
 const [importArivePrefill, setImportArivePrefill] = useState("");
 // ── Share modal: live-link send state (ephemeral, modal-local) ──
 // liveLinkSending disables both new buttons during the create-borrower →
 // save-scenario chain (~500ms–1.5s). liveLinkError surfaces server / cloud
 // failures inline. liveLinkToast shows a transient success banner. None of
 // these are persisted via getState/loadState — they're modal-local only.
 const [liveLinkSending, setLiveLinkSending] = useState(false);
 const [liveLinkError, setLiveLinkError] = useState(null);
 const [liveLinkToast, setLiveLinkToast] = useState(null);
 // Reset the live-link banners whenever the share modal closes, so the next
 // open is a clean slate (don't surface a stale "Link copied" or stale error).
 useEffect(() => {
  if (!showEmailModal) {
   setLiveLinkError(null);
   setLiveLinkToast(null);
  } else {
   // Re-seed the phone from the open client on every open — never let a
   // previous client's number linger into a text send for the next one.
   setBorrowerPhone(activeBorrower?.phone || "");
  }
 }, [showEmailModal]); // eslint-disable-line react-hooks/exhaustive-deps
 const [realtorName, setRealtorName] = useState("");
 const [reos, setReos] = useState([]);
 const [showInvestor, setShowInvestor] = useState(false);
 // 3-Point Refi Test tab is LO-toggleable per scenario (doc 7.23). Default on
 // so existing scenarios keep the tab.
 const [showRefi3, setShowRefi3] = useState(true);
 // Which refi step the Overview is on, per scenario. Held here, not in
 // OverviewTab, so leaving for the Share tab and coming back keeps the step.
 const [refiStepState, setRefiStepState] = useState({ id: null, step: 0 });
 // Refi steps drive the docked preview on desktop: the statement beside the
 // fields on Current loan, the PDF on Review & send (Refi Hunter Phase 3).
 const onRefiStep = (i) => {
  if (!isDesktop) return;
  if (i === 0 && stmtDocs.docs.length) { setRefiPreviewTab('statement'); setRefiPreviewOpen(true); }
  else if (i === 4) setRefiPreviewTab((t) => (t === 'fees' ? t : 'summary'));
 };
 // ── Prop 19 Transfer state (CA only) ──
 const [showProp19, setShowProp19] = useState(false);
 const [prop19Eligibility, setProp19Eligibility] = useState("age55"); // "age55" | "disabled" | "disaster"
 const [prop19OldTaxableValue, setProp19OldTaxableValue] = useState(0);
 const [prop19OldSalePrice, setProp19OldSalePrice] = useState(0);
 const [prop19TransfersUsed, setProp19TransfersUsed] = useState(0);
 const [prop19SaleDate, setProp19SaleDate] = useState("");
 const [prop19PurchaseDate, setProp19PurchaseDate] = useState("");
 const [prop19RateOverride, setProp19RateOverride] = useState(0);
 const [showRentVsBuy, setShowRentVsBuy] = useState(false);
 // Rate & Points Breakeven module (2026-09-11) — the LO's rate-sheet ladder
 // priced against a baseline; see content/RateLadderContent.jsx. Off by
 // default and switched on per client from Quick Start ▸ Modules.
 const [showRateLadder, setShowRateLadder] = useState(false);
 const [rateLadder, setRateLadder] = useState({ rungs: [], baseIdx: 0, holdYears: 5, taxMode: "auto", taxManualPct: 0, asOf: "", ltvBand: "", estimated: false });
 // VA residual income (2026-09-13): the Form 26-6393 "balance available for
 // family support" test against the VA regional table. On by default for
 // every VA loan (null = auto); the Modules toggle can hide it (false).
 // Inputs persist per scenario as `vaResidual`; see lib/vaResidual.js.
 const [showVaResidual, setShowVaResidual] = useState(null);
 const [vaResidual, setVaResidual] = useState({ ...DEFAULT_VA_RESIDUAL });
 const vaResidualOn = loanType === "VA" && showVaResidual !== false;
 const [invMonthlyRent, setInvMonthlyRent] = useState(4500);
 const [invVacancy, setInvVacancy] = useState(5);
 const [invMgmt, setInvMgmt] = useState(8);
 const [invMaintPct, setInvMaintPct] = useState(1);
 const [invCapEx, setInvCapEx] = useState(1);
 const [invRentGrowth, setInvRentGrowth] = useState(3);
 const [invHoldYears, setInvHoldYears] = useState(7);
 const [invSellerComm, setInvSellerComm] = useState(5);
 const [invSellClosing, setInvSellClosing] = useState(1);
 const [rbCurrentRent, setRbCurrentRent] = useState(3000);
 const [rbRentGrowth, setRbRentGrowth] = useState(3);
 const [rbInvestReturn, setRbInvestReturn] = useState(7);
 const addReo = () => setReos(prev => [...prev, { id: Date.now(), address: "", propType: "Single Family", occupancy: "Invest.", value: 0, mortgageBalance: 0, payment: 0, includesTI: true, reoTax: 0, reoIns: 0, reoHoa: 0, rentalIncome: 0, propUse: "Investment", linkedDebtIdx: -1 }]);
 // Apply a mergeMismoImport() result (rows already appended + deduped).
 const applyMismoImport = (merged) => {
  setAssets(merged.assets);
  setDebts(merged.debts);
  setReos(merged.reos);
  // Credit scores, when the file has them: the Credit Report card, and the
  // qualifying score into Middle FICO (unless the loan officer locked it).
  if (merged.added.scores > 0) {
   setCreditReport(merged.creditReport);
   if (merged.qualifyingScore > 0) setCreditScoreUi(merged.qualifyingScore);
  }
  if (merged.added.debts > 0) setDebtFree(false);
  if (merged.reos.length > 0) setOwnsProperties(true);
  setMismoImportOpen(false);
  setMismoAfterArive(null);
 };
 // Signed-in LOs only — same audience as Import from Arive. Anonymous
 // visitors and borrowers on a share link never see the link.
 const openMismoImport = isCloud && !isBorrower ? () => { setMismoAfterArive(null); setMismoImportOpen(true); } : null;
 const updateReo = (id, k, v) => {
  setReos(prev => prev.map(r => {
   if (r.id !== id) return r;
   const next = { ...r, [k]: v };
   // Auto-sync propUse when occupancy changes — keeps the existing 75% investment netting calc working.
   if (k === "occupancy") next.propUse = occupancyToPropUse(v);
   return next;
  }));
  // The home being sold keeps feeding Seller Net after it is picked: marking
  // it Departing (or Primary) turns Primary Residence on, and its purchase
  // price is the Original Purchase Price (Chris 2026-12-02).
  if (hasSellProperty && sellLinkedReoId && String(id) === String(sellLinkedReoId)) {
   if (k === "occupancy") setSellPrimaryRes(reoIsSellersHome({ occupancy: v }));
   if (k === "purchasePrice") setSellCostBasis(Number(v) || 0);
  }
 };
 // Sync-aware: update REO payment and push to single linked debt (or pull from debts)
 const syncReoPayment = (reoId, newPayment) => {
  setReos(prev => prev.map(r => r.id === reoId ? { ...r, payment: newPayment } : r));
  const linked = debts.filter(d => d.linkedReoId === String(reoId) && (d.type === "Mortgage" || d.type === "HELOC"));
  if (linked.length === 1) {
   setDebts(prev => prev.map(d => d.id === linked[0].id ? { ...d, monthly: newPayment } : d));
  }
 };
 const syncReoBalance = (reoId, newBalance) => {
  setReos(prev => prev.map(r => r.id === reoId ? { ...r, mortgageBalance: newBalance } : r));
  const linked = debts.filter(d => d.linkedReoId === String(reoId) && (d.type === "Mortgage" || d.type === "HELOC"));
  if (linked.length === 1) {
   setDebts(prev => prev.map(d => d.id === linked[0].id ? { ...d, balance: newBalance } : d));
  }
 };
 // Sync-aware: update debt payment and push sum to linked REO
 const syncDebtPayment = (debtId, newPayment) => {
  const debt = debts.find(d => d.id === debtId);
  setDebts(prev => prev.map(d => d.id === debtId ? { ...d, monthly: newPayment } : d));
  if (debt && debt.linkedReoId) {
   const reoId = Number(debt.linkedReoId);
   const otherLinked = debts.filter(d => d.linkedReoId === debt.linkedReoId && d.id !== debtId);
   const total = otherLinked.reduce((s, d) => s + (Number(d.monthly) || 0), 0) + newPayment;
   setReos(prev => prev.map(r => r.id === reoId ? { ...r, payment: total } : r));
  }
 };
 const syncDebtBalance = (debtId, newBalance) => {
  const debt = debts.find(d => d.id === debtId);
  setDebts(prev => prev.map(d => d.id === debtId ? { ...d, balance: newBalance } : d));
  if (debt && debt.linkedReoId) {
   const reoId = Number(debt.linkedReoId);
   const otherLinked = debts.filter(d => d.linkedReoId === debt.linkedReoId && d.id !== debtId);
   const total = otherLinked.reduce((s, d) => s + (Number(d.balance) || 0), 0) + newBalance;
   setReos(prev => prev.map(r => r.id === reoId ? { ...r, mortgageBalance: total } : r));
  }
 };
 const removeReo = (id) => {
  setReos(prev => prev.filter(r => r.id !== id));
  setDebts(prev => prev.map(d => d.linkedReoId === String(id) ? { ...d, linkedReoId: "" } : d));
  if (sellLinkedReoId === String(id)) setSellLinkedReoId("");
 };
 const [refiCurrentRate, setRefiCurrentRate] = useState(7);
 const [refiCurrentBalance, setRefiCurrentBalance] = useState(0);
 const [refiCurrentPayment, setRefiCurrentPayment] = useState(0);
 // Statement split overrides (Christo 7.24): on an adjusted ARM the derived
 // principal/interest split can't be trusted, so the two Current cells in the
 // Monthly Payment comparison are lockable/editable. 0 = auto (derived).
 const [refiCurPrinOverride, setRefiCurPrinOverride] = useState(0);
 const [refiCurIntOverride, setRefiCurIntOverride] = useState(0);
 const [refiRemainingMonths, setRefiRemainingMonths] = useState(360);
 const [refiCashOut, setRefiCashOut] = useState(0);
 const [refiCurrentEscrow, setRefiCurrentEscrow] = useState(0);
 const [refiCurrentMI, setRefiCurrentMI] = useState(0);
 const [refiCurrentMIEstimated, setRefiCurrentMIEstimated] = useState(false); // prefilled from the LTV at funding, until a statement or the LO replaces it
 const [refiCurrentLoanType, setRefiCurrentLoanType] = useState("Conventional");
 const [refiHomeValue, setRefiHomeValue] = useState(0);
 const [refiOriginalAmount, setRefiOriginalAmount] = useState(0);
 const [refiOriginalTerm, setRefiOriginalTerm] = useState(30);
 const [refiPurpose, setRefiPurpose] = useState("Rate/Term");
 const [refiNewLoanAmtOverride, setRefiNewLoanAmtOverride] = useState(0);
 const [refiClosedDate, setRefiClosedDate] = useState("");
 const [refiExtraPaid, setRefiExtraPaid] = useState(0);
 const [refiAnnualTax, setRefiAnnualTax] = useState(0);
 // Refi tax basis (Christo 2026-08-04): false = the county already reassessed
 // at their purchase, so the ACTUAL annual bill / 12 is the number. true =
 // bought within the last year (not yet reassessed) — estimate purchase-style.
 const [refiTaxAssessedMode, setRefiTaxAssessedMode] = useState(false);
 const [refiAnnualIns, setRefiAnnualIns] = useState(0);
 // Escrow, per component and per loan (Christo 2026-07-22). One "escrow
 // yes/no" per loan couldn't represent tax-only or insurance-only impounds,
 // which are common. Current-loan toggles live in Setup → Your Current Loan;
 // new-loan toggles live on the payment donut. New defaults FOLLOW current
 // until the LO touches a new-loan toggle (session-scoped, like the fee
 // schedule's touched ref).
 const [refiCurEscrowTax, setRefiCurEscrowTax] = useState(true);
 const [refiCurEscrowIns, setRefiCurEscrowIns] = useState(true);
 const [refiNewEscrowTax, setRefiNewEscrowTax] = useState(true);
 const [refiNewEscrowIns, setRefiNewEscrowIns] = useState(true);
 const refiNewEscrowTouchedRef = useRef(false);
 const setRefiNewEscrowTaxManual = (v) => { refiNewEscrowTouchedRef.current = true; setRefiNewEscrowTax(v); };
 const setRefiNewEscrowInsManual = (v) => { refiNewEscrowTouchedRef.current = true; setRefiNewEscrowIns(v); };
 React.useEffect(() => {
  if (!refiNewEscrowTouchedRef.current) { setRefiNewEscrowTax(refiCurEscrowTax); setRefiNewEscrowIns(refiCurEscrowIns); }
 }, [refiCurEscrowTax, refiCurEscrowIns]);
 // Whether the CURRENT loan's rate is fixed or adjustable. Split out of the
 // loan-type dropdown (Christo 2026-07-22) — "ARM on a conventional note" is
 // two facts, not one. Informational for now; an adjustable current loan is
 // often the whole reason for the refi.
 const [refiCurrentRateType, setRefiCurrentRateType] = useState("Fixed");
 // ARM history — lets the balance amortize truthfully instead of assuming one
 // constant rate (Christo 2026-07-22): the note starts at refiArmStartRate,
 // adjusts in refiArmAdjustedDate, and refiCurrentRate is the rate it
 // adjusted TO (the rate today).
 const [refiArmStartRate, setRefiArmStartRate] = useState(0);
 const [refiArmAdjustedDate, setRefiArmAdjustedDate] = useState("");
 // Next adjustment, period and caps (Christo 2026-11-24): the current loan's
 // remaining interest is priced on the worst case those caps allow.
 const [refiArmCaps, setRefiArmCaps] = useState({ ...DEFAULT_ARM_CAPS });
 // Which adjustment the current loan is shown at: 0 = current period, 1-3 =
 // next / following / one more (worst case). A view, not saved.
 const [refiArmView, setRefiArmView] = useState(0);
 // Statement anchors — the balance the servicer reports and the month of the
 // most recent payment. When present these beat the amortized estimate, and
 // the paid-through date is what per-diem payoff interest accrues from.
 const [refiLastPaymentDate, setRefiLastPaymentDate] = useState("");
 // Lender payoff fees — reconveyance, recording, doc prep, wire. Rolled into
 // the payoff amount; editable in Setup (doc 7.23).
 const [refiPayoffFees, setRefiPayoffFees] = useState(300);
 // "Will the closing-month payment be made before we close?" null = follow the
 // grace-day rule (auto); true/false = LO override. Closing after the 15th
 // (weekend-adjusted) means the payment is already due, so it MUST be made —
 // which drops the payoff principal and interest days (Christo 2026-07-22).
 const [refiClosingPmtOverride, setRefiClosingPmtOverride] = useState(null);
 // ── Two-flow intake (Christo 2026-07-28) ──────────────────────────────
 // One question decides everything after it: does the borrower have the
 // statement in front of them? Yes reads the loan, No reconstructs it. null =
 // not yet answered, which is what every pre-existing scenario loads as — the
 // old single flow is exactly the "yes" branch, so nulls fall through to it
 // and nothing saved before today changes shape.
 const [refiHasStatement, setRefiHasStatement] = useState(null);
 // Ops Refi Hunter row this refi came from (?hk=). Sending the refi flips that
 // row's Refi Status to Offer Sent (Refi Hunter Phase 3).
 const [refiHunterKey, setRefiHunterKey] = useState("");
 // Statements almost always print escrow as ONE line ("Escrow (Taxes and
 // Insurance)"), so combined is the default and the per-component split is the
 // exception. The combined figure is what the servicer COLLECTS today —
 // cushion and any shortage spread included — so it is deliberately NOT split
 // into refiAnnualTax/refiAnnualIns, which model the new loan's impound.
 const [refiEscrowMode, setRefiEscrowMode] = useState("combined");
 const [refiEscrowCombined, setRefiEscrowCombined] = useState(0);
 const [refiEscrowCombinedPeriod, setRefiEscrowCombinedPeriod] = useState("mo");
 // Second lien. A HELOC's rate is what makes it worth capturing: the new first
 // has to beat the BLENDED cost of both liens, not the first's rate alone.
 const [refiSecondLien, setRefiSecondLien] = useState(false);
 const [refiSecondKind, setRefiSecondKind] = useState("heloc");   // heloc | closed
 const [refiSecondBalance, setRefiSecondBalance] = useState(0);
 const [refiSecondRate, setRefiSecondRate] = useState(0);
 // Default "payoff", matching the third lien: a refi that leaves a junior
 // lien subordinated is the exception, not the rule (Christo 2026-08-25).
 const [refiSecondPlan, setRefiSecondPlan] = useState("payoff");  // sub | payoff
 // Payment overrides: null = auto (interest-only floor); any number — INCLUDING
 // 0 — is the lien's real payment. 0 is common, not an edge case: deferred DPA
 // seconds/thirds carry no monthly payment at all (Christo 2026-08-07).
 const [refiSecondPmtOverride, setRefiSecondPmtOverride] = useState(null);
 // Third lien — DPA stacks are routinely 1st + silent 2nd + silent 3rd.
 const [refiThirdLien, setRefiThirdLien] = useState(false);
 const [refiThirdKind, setRefiThirdKind] = useState("closed");    // heloc | closed
 const [refiThirdBalance, setRefiThirdBalance] = useState(0);
 const [refiThirdRate, setRefiThirdRate] = useState(0);
 const [refiThirdPlan, setRefiThirdPlan] = useState("payoff");    // sub | payoff
 const [refiThirdPmtOverride, setRefiThirdPmtOverride] = useState(null);
 // Cash-out debt consolidation — "Paying off any other non-mortgage debt?"
 // null = unanswered. Yes surfaces the Debts-tab liabilities in the refi
 // setup; any debt marked "Yes - at Escrow" rolls its payoff into the new
 // loan and its retired payment onto the current side of every comparison.
 const [refiPayoffDebts, setRefiPayoffDebts] = useState(null);
 // Review & send's "Full breakdown" (the summary sections the PDF repeats).
 const [refiFullBreakdown, setRefiFullBreakdown] = useState(false);
 // Household interest rate section on the cash-out Refi Summary PDF — the LO
 // switches it per scenario (Christo 2026-11-15). On unless turned off.
 const [refiPdfHousehold, setRefiPdfHousehold] = useState(true);
 // History flags — "" (unanswered) | yes | no | unsure.
 const [refiModified, setRefiModified] = useState("");
 const [refiPrepayPenalty, setRefiPrepayPenalty] = useState("");
 // Extra principal: a monthly amount needs only the amount, but a lump sum
 // needs a DATE — the same $20k in year two and year six leave very different
 // balances (Christo 2026-07-28).
 const [refiExtraCadence, setRefiExtraCadence] = useState("monthly"); // monthly | once
 const [refiExtraOnceDate, setRefiExtraOnceDate] = useState("");
 // Tri-state escrow knowledge for the reconstructed flow, where the borrower
 // genuinely may not know. "" = follow the yes/no booleans above.
 const [refiEscrowUnsure, setRefiEscrowUnsure] = useState("");
 // Maturity straight off the statement (Christo 2026-07-28). When the servicer
 // prints it, it beats anything derived: it survives past modifications and
 // recasts the closing-date estimate cannot see. "" = unanswered, which falls
 // through to the derived term, so nothing saved before today changes shape.
 const [refiHasMaturity, setRefiHasMaturity] = useState("");
 const [refiMaturityDate, setRefiMaturityDate] = useState("");
 // Homeowner's insurance effective (anniversary) month, "YYYY-MM-01" like
 // refiClosedDate. On a refi the policy carries over, so the 12-month premium
 // belongs in the closing costs ONLY when the renewal lands at closing —
 // otherwise the borrower pays it on their normal schedule either way
 // (Christo 2026-07-22). Unset = assume it renews elsewhere in the year.
 const [insEffectiveDate, setInsEffectiveDate] = useState("");
 // Insurance renews on the anniversary of the purchase, so default the
 // effective date to the NEXT anniversary of the close month (Christo
 // 2026-07-22). Only while the LO hasn't set it by hand this session.
 const insDateUserSetRef = useRef(false);
 const setInsEffectiveDateManual = (v) => { insDateUserSetRef.current = true; setInsEffectiveDate(v); };
 React.useEffect(() => {
  if (insDateUserSetRef.current || insEffectiveDate || !refiClosedDate) return;
  const m = Number(refiClosedDate.slice(5, 7));
  if (!m) return;
  const now = new Date();
  const y = m > now.getMonth() + 1 ? now.getFullYear() : now.getFullYear() + 1;
  setInsEffectiveDate(`${y}-${String(m).padStart(2, "0")}-01`);
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [refiClosedDate, insEffectiveDate]);
 const [refiEscrowBalance, setRefiEscrowBalance] = useState(0);
 const [refiSkipMonths, setRefiSkipMonths] = useState(2);
 const [showFedBrackets, setShowFedBrackets] = useState(true);
 const [showStateBrackets, setShowStateBrackets] = useState(true);
 const [loaded, setLoaded] = useState(false);
 const [saving, setSaving] = useState(false);
 // ── Borrower account (self-serve cloud sync on the public calculator) ──
 // Entirely optional: anonymous users never touch this. LO mode (isCloud)
 // and share-link borrower mode are unaffected. LO allowlist emails keep
 // using LO auth — the account button is hidden for them (isCloud check).
 const account = useAccount();
 const selfMode = !isBorrower && !isCloud && account.isSignedIn;
 // Who PricePoint/Markets are signed in as (ShellAccount). The Supabase session
 // is what /api/pp-player keys PricePoint progress to; the LO's Google sign-in
 // creates it too, so prefer its name/picture when present.
 const shellUser = useMemo(() => {
  const u = account.session?.user;
  if (!u?.email) return null;
  const meta = u.user_metadata || {};
  const lo = isCloud && auth?.user?.email === u.email ? auth.user : null;
  return {
   email: u.email,
   name: lo?.name || account.account?.name || meta.full_name || meta.name || "",
   picture: lo?.picture || meta.avatar_url || meta.picture || "",
  };
 }, [account.session, account.account, isCloud, auth?.user]);
 const shellSignIn = !isBorrower && !isCloud ? () => setShowAccountSheet(true) : null;
 const shellSignOut = isBorrower ? null : isCloud ? auth?.signOut : account.signOut;
 // "My Home" sidebar tab: the signed-in client's Homebot report link, from Ops
 // (/api/homebot-report; the Homebot key never leaves Ops). Only clients Chris
 // has in Homebot get a link, so the tab only appears for them. LOs never ask.
 const [homeReportLink, setHomeReportLink] = useState(null);
 const homeReportEmail = (selfMode || isBorrower) ? (account.session?.user?.email || "") : "";
 useEffect(() => {
  if (!homeReportEmail) { setHomeReportLink(null); return; }
  let live = true;
  account.homeReportUrl().then((u) => { if (live) setHomeReportLink(u); }).catch(() => { if (live) setHomeReportLink(null); });
  return () => { live = false; };
 }, [homeReportEmail]); // eslint-disable-line react-hooks/exhaustive-deps
 // "Get Pre-Approved" intent hook: a signed-in homebuyer clicking any
 // pre-approval CTA is explicitly asking to work with the LO — surface them
 // in Ops Pipeline Leads (server creates/links a blueprint-crm borrowers row
 // + copies their latest scenario). Fire-and-forget; the 1003 link opens
 // regardless. Anonymous, LO, and share-link sessions are all no-ops.
 const notifyPreapprovalIntent = () => {
  if (!selfMode) return;
  try { account.requestPreapproval?.({ loEmail }); } catch { /* non-blocking */ }
 };
 // Say where the button goes before the click (QA 2026-10-27: first users
 // hit an off-site account form with no warning, and signed-in clicks also
 // hand the scenario to the LO).
 const applyNote = `Opens the loan application in a new tab${selfMode ? ` · shares this Blueprint with ${(loanOfficer || "your loan officer").split(" ")[0]}` : ""}`;
 // ?account=1 (the share view's Settings → "Export or delete my account")
 // lands on the public calculator with My Account open.
 const [showAccountSheet, setShowAccountSheet] = useState(() => {
  try { return !isBorrower && new URLSearchParams(window.location.search).get("account") === "1"; } catch { return false; }
 });
 const selfSync = useSelfCloudSync({
  enabled: selfMode && account.syncEnabled,
  account: account.account,
  scenarioName,
  setScenarioList,
  getStateRef,
  loadStateRef,
  loaded,
 });
 // First sign-in from this device: record Terms/Privacy consent and turn
 // cloud sync on (signing in to save is the whole point of the flow).
 useEffect(() => {
  if (!account.isSignedIn) return;
  let pending = false;
  try { pending = localStorage.getItem('bp_pending_consent') === '1'; } catch {}
  if (pending) {
   try { localStorage.removeItem('bp_pending_consent'); } catch {}
   account.recordConsent();
   account.setSyncEnabled(true);
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [account.isSignedIn]);
 const [newScenarioName, setNewScenarioName] = useState("");
 // The LO's default fee sheets: { purchase, refi }, each null until edited.
 const [feeDefaults, setFeeDefaults] = useState(() => readFeeDefaults(localStorage));
 // Account sync (Ops `?_route=bp-fee-defaults`): "account" once this device
 // and the account agree, "device" while they do not (offline, signed out).
 const [feeDefaultsSync, setFeeDefaultsSync] = useState("device");
 const feeSyncRef = useRef({ timer: null, store: null, edited: false });
 const feeSyncEmail = (!isBorrower && isCloud) ? (auth?.user?.email || "").toLowerCase() : "";
 const pushFeeDefaults = async (store) => {
  let token = ""; try { token = localStorage.getItem("bp_token") || ""; } catch { /* private mode */ }
  if (!feeSyncEmail || !token) return;
  const ok = await pushAccountFeeDefaults(import.meta.env.VITE_API_BASE || "https://ops.realstack.app", token, store);
  // Only mark it sent if nothing newer was typed while it was in flight.
  if (ok && feeSyncRef.current.store === store) { writeSyncMarker(localStorage, feeSyncEmail, store); setFeeDefaultsSync("account"); }
  else if (!ok) setFeeDefaultsSync("device");
 };
 useEffect(() => {
  if (!feeSyncEmail) { setFeeDefaultsSync("device"); return; }
  let cancelled = false;
  let token = "", deviceOwner = "";
  try { token = localStorage.getItem("bp_token") || ""; deviceOwner = (localStorage.getItem("bp_lo_info_owner") || "").toLowerCase(); } catch { /* private mode */ }
  if (!token) return;
  feeSyncRef.current.edited = false;
  (async () => {
   const got = await fetchAccountFeeDefaults(import.meta.env.VITE_API_BASE || "https://ops.realstack.app", token);
   // Unreachable, or the LO edited a sheet while this was loading (that edit
   // is already on its way up): leave what is on screen alone.
   if (cancelled || !got || feeSyncRef.current.edited) return;
   const local = readFeeDefaults(localStorage);
   const { store, push } = reconcileFeeDefaults({ local, marker: readSyncMarker(localStorage), email: feeSyncEmail, deviceOwner, ...got });
   feeSyncRef.current.store = store;
   setFeeDefaults(store);
   writeFeeDefaults(localStorage, store);
   if (push) pushFeeDefaults(store);
   else { writeSyncMarker(localStorage, feeSyncEmail, store); setFeeDefaultsSync("account"); }
  })();
  return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [feeSyncEmail]);
 const [compareData, setCompareData] = useState([]);
 const [compareLoading, setCompareLoading] = useState(false);
 const [showCompareHint, setShowCompareHint] = useState(false);
 const [affordIncome, setAffordIncome] = useState(0);
 const [affordDebts, setAffordDebts] = useState(0);
 const [affordDown, setAffordDown] = useState(0);
 const [affordRate, setAffordRate] = useState(6.5);
 const [affordTerm, setAffordTerm] = useState(30);
 const [affordTargetDTI, setAffordTargetDTI] = useState(45);
 const [affordLoanType, setAffordLoanType] = useState("Conventional");
 const [confirmAffordApply, setConfirmAffordApply] = useState(false);
 // Closing date defaults to a 30-day close from today (Christo 2026-07-05).
 // Stored as month/day/year so the calc's prepaid-interest and escrow logic
 // keeps its existing month/day inputs; the year makes Dec→Jan closes correct.
 const defaultClose = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
 const [closingMonth, setClosingMonth] = useState(defaultClose.getMonth() + 1);
 const [closingDay, setClosingDay] = useState(defaultClose.getDate());
 // Skipped payments are a function of the estimated closing date, not a
 // choice (Christo 2026-07-22): fund by the 15th and the next TWO payments
 // are skipped; fund after the 15th and only the next one is.
 React.useEffect(() => {
  if (isRefi) setRefiSkipMonths(closingDay <= 15 ? 2 : 1);
 }, [isRefi, closingDay]);
 const [closingYear, setClosingYear] = useState(defaultClose.getFullYear());
 // F. Prepaids — split Property Taxes into Installment + Sellers Prorated Reimbursement
 // Both default to $0 and stay hidden in the UI until the user unlocks Section F.
 // sellersProratedTaxCredit is stored as a POSITIVE dollar amount, applied as a negative
 // credit against the prepaid total at calc time (mirrors the spreadsheet's display).
 const [propertyTaxesInstallment, setPropertyTaxesInstallment] = useState(0);
 const [sellersProratedTaxCredit, setSellersProratedTaxCredit] = useState(0);
 // ── Course State ──
 const [courseProgress, setCourseProgress] = useState({});
 const [courseChapter, setCourseChapter] = useState(null);
 const [courseQuizAnswers, setCourseQuizAnswers] = useState({});
 const [courseView, setCourseView] = useState("library"); // "course" | "library"
 const [courseQuizSubmitted, setCourseQuizSubmitted] = useState(false);
 const [showCourseComplete, setShowCourseComplete] = useState(false);
 // ── Skill Level & Tab Progression ──
 const [skillLevel, setSkillLevel] = useState(null);
 const [sheetContent, setSheetContent] = useState(null); // null | "income" | "debts" | "assets"
 const [completedTabs, setCompletedTabs] = useState({});
 const [scrolledPast80, setScrolledPast80] = useState(false);
 const scrolledPast80Ref = useRef(false);
 const floatBarShownRef = useRef(false);
 const [unlockAll, setUnlockAll] = useState(false);
 const [gameMode, setGameMode] = useState(false);
 const [gameModeEverToggled, setGameModeEverToggled] = useState(false);
 const [toggleHint, setToggleHint] = useState(null);
 const [setupAdvancedOpen, setSetupAdvancedOpen] = useState(false);
 const [buildStep, setBuildStep] = useState(0); // 0=Quick Start, 1=Property & Borrower (refi only), 3=done
 const [setupTeamOpen, setSetupTeamOpen] = useState(false);
 const [highlightField, setHighlightField] = useState(null);
 const touchStartRef = useRef(null);
 const touchStartYRef = useRef(null);
 const tabBarRef = useRef(null);
 const scrollSentinelRef = useRef(null);
 // Loan lock: one rule for every way the price or the down payment can move
 // (typing, Apply to Calculator, a listing, an import, live co-editing).
 const lockPriceRef = useRef(salesPrice);
 useEffect(() => {
  const priceChanged = lockPriceRef.current !== salesPrice;
  lockPriceRef.current = salesPrice;
  const next = loanLockStep({ loanLock, salesPrice, downPct, priceChanged, active: !isRefi && loanType !== "HELOC" && !isFlip(loanType) });
  if (!next) return;
  if (next.unlock) setLoanLock(null);
  else { setDownPct(next.downPct); if (unevenPct(next.downPct)) setDownMode("dollar"); }
 }, [salesPrice, downPct, loanLock, isRefi, loanType]);
 const getState = () => ({
  salesPrice, downPct, loanLock, rate, rateCustom, rateAdjs, term, loanType, nonQm, vaUsage, propType, loanPurpose, city, propertyState, hoa, annualIns, annualInsAuto, includeEscrow, escrowInsWaived, subjectRentalIncome,
  propTaxMode, taxBaseRateOverride, fixedAssessments, fixedAssessmentsAuto, taxExemptionOverride, taxRateLocked, taxExemptionLocked,
  transferTaxCity, discountPts, buydownType, buydownPaidBy, adminFee, lenderWireFee, underwritingFee, processingFee, appraisalFee, creditReportFee, floodCertFee, mersFee, taxServiceFee, titleInsurance, titleSearch, settlementFee, escrowFee, courierFee, loanTieInFee, notaryFee, envProtectionLien, recordingFee, lenderCredit, sellerCredit, sellerCreditPct, realtorCredit, emd, emdPct, emdPaid, emdLocked, emdFlat,
  ownersTitleIns, homeWarranty, hoaTransferFee, buyerPaysComm, buyerCommPct, sellerTaxBasis, sideNotes, flip, aio, saleAfter,
  prepaidDays, coeDays, closingMonth, closingDay, closingYear, propertyTaxesInstallment, sellersProratedTaxCredit, debts, married, taxState, appreciationRate, taxIncomeOverride,
  sellPrice, sellMortgagePayoff, sellCommission, sellTransferTaxCity,
  sellEscrow, sellTitle, sellOther, sellSellerCredit, sellSellerCreditPct, sellProration,
  sellCostBasis, sellImprovements, sellPrimaryRes, sellYearsOwned, sellLinkedReoId,
  incomes, otherIncome, otherIncome2, assets, creditScore, creditScoreFrom, creditReport, pmiRateLocked, pmiRateOverride, pmiChartOverrides, pmiSource, numBorrowers, maxDtiOverrides, vaFundingFeeLocked, vaFundingFeeOverride, extraPayment, payExtra: extraPayment > 0, debtFree, autoJumboSwitch,
  // Borrower roster travels with the scenario so a 2-borrower file (Arive
  // import, or a manually added co-borrower) reopens with both cards.
  numBorrowers, borrowerNames, otherIncomeItems,
  hasSellProperty, ownsProperties, isRefi, firstTimeBuyer, loanOfficer, loEmail, loPhone, loNmls, companyName, companyNmls, borrowerName, realtorName, reos,
  propertyAddress, propertyTBD, propertyZip, propertyCounty, addressMode, addressInput,
  refiCurrentRate, refiCurrentBalance, refiCurrentPayment, refiCurPrinOverride, refiCurIntOverride, refiRemainingMonths, refiCashOut,
  refiCurrentEscrow, refiCurrentMI, refiCurrentLoanType, refiHomeValue, refiOriginalAmount, refiOriginalTerm, refiPurpose,
  refiClosedDate, refiExtraPaid, refiAnnualTax, refiAnnualIns, refiCurEscrowTax, refiCurEscrowIns, refiNewEscrowTax, refiNewEscrowIns, refiEscrowBalance, refiSkipMonths, refiNewLoanAmtOverride, insEffectiveDate, refiCurrentRateType, refiArmStartRate, refiArmAdjustedDate, refiArmCaps, refiLastPaymentDate, refiClosingPmtOverride, refiPayoffFees, showRefi3, borrowerEmail,
  refiHasStatement, refiHunterKey, refiCurrentMIEstimated, refiEscrowMode, refiEscrowCombined, refiEscrowCombinedPeriod,
  refiSecondLien, refiSecondKind, refiSecondBalance, refiSecondRate, refiSecondPlan, refiSecondPmtOverride,
  refiThirdLien, refiThirdKind, refiThirdBalance, refiThirdRate, refiThirdPlan, refiThirdPmtOverride,
  refiModified, refiPrepayPenalty, refiExtraCadence, refiExtraOnceDate, refiEscrowUnsure,
  refiHasMaturity, refiMaturityDate, refiPayoffDebts, refiPdfHousehold,
  showInvestor, showRentVsBuy, invMonthlyRent, invVacancy, invMgmt, invMaintPct, invCapEx, invRentGrowth, invHoldYears, invSellerComm, invSellClosing,
  showRateLadder, rateLadder,
  showVaResidual, vaResidual,
  rbCurrentRent, rbRentGrowth, rbInvestReturn,
  showProp19, prop19Eligibility, prop19OldTaxableValue, prop19OldSalePrice, prop19TransfersUsed, prop19SaleDate, prop19PurchaseDate, prop19RateOverride,
  rentMode, unitRents, occupiedUnits,
  darkMode, themeMode,
 });
 // The state a brand-new scenario starts from, captured once from the real
 // useState defaults so it can never drift from them. A SAVED scenario carries
 // every key, so loadState's `!== undefined` guards act as a full replace — but
 // an Arive prefill is a PARTIAL object, and layering it onto whatever was open
 // leaves the previous client's numbers standing in the imported file (Christo
 // 2026-08-04: an Alameda refi imported showing the prior client's San
 // Francisco address, their $1.6M home value and their $900K/5.625% ARM).
 // Importers layer the prefill onto this instead of onto live state.
 const blankStateRef = useRef(null);
 if (blankStateRef.current === null) blankStateRef.current = getState();
 const loadState = (s) => {
  if (!s) return;
  {
   // Transfer-tax split: restore what was saved (it was saved but never read
   // back, so a manual choice reverted to 50/50 on reload). Older scenarios
   // without it get the location default: Seller for SF, 50/50 elsewhere.
   const sf = isSFProperty(s.propertyZip !== undefined ? s.propertyZip : propertyZip, s.city || city);
   const splitOk = (v) => v === "buyer" || v === "split50" || v === "seller";
   setTransferTaxSplit(splitOk(s.transferTaxSplit) ? s.transferTaxSplit : sf ? "seller" : "split50");
   setTransferTaxCountySplit(splitOk(s.transferTaxCountySplit) ? s.transferTaxCountySplit : sf ? "seller" : "split50");
   ttSfAppliedRef.current = sf;
  }
  if (s.salesPrice !== undefined) setSalesPrice(s.salesPrice);
  if (s.downPct !== undefined) setDownPct(s.downPct);
  // A down payment that was set in dollars (or by a typed or locked loan) opens
  // in dollars: its percent runs to six decimals.
  if (unevenPct(s.downPct)) setDownMode("dollar");
  // Always set, so a scenario saved without a lock never inherits the last one's.
  setLoanLock(Number(s.loanLock) > 0 ? Number(s.loanLock) : null);
  // A scenario's saved rate is treated as locked so the live-rate auto-apply
  // effect can't overwrite it when this scenario loads. A scenario with no saved
  // rate leaves the lock off so live rates can populate it.
  // Saved since 2026-12-02 with `rateCustom`. An older save has no flag: its
  // rate stays locked, except the untouched 6.5% default, which follows the
  // market like a new file.
  if (s.rate !== undefined) { _setRateRaw(s.rate); setRateCustom(s.rateCustom !== undefined ? !!s.rateCustom : Number(s.rate) !== 6.5); }
  else { setRateCustom(false); }
  // Always set, so a scenario with no adjustment never inherits the last one's.
  setRateAdjs(adjsFromState(s));
  if (s.term !== undefined) setTerm(s.term);
  if (s.loanType) setLoanType(s.loanType.startsWith("VA") ? "VA" : s.loanType);
  if (s.vaUsage) setVaUsage(s.vaUsage);
  // A full saved state always carries salesPrice; one from before 2026-10-21
  // has no nonQm, so it resets rather than inheriting the last file's inputs.
  if (s.nonQm) setNonQmRaw({ ...NONQM_DEFAULTS, ...s.nonQm });
  else if (s.salesPrice !== undefined) setNonQmRaw(NONQM_DEFAULTS);
  if (s.loanType === "VA - First Use") { setLoanType("VA"); setVaUsage("First Use"); }
  if (s.loanType === "VA - Subsequent") { setLoanType("VA"); setVaUsage("Subsequent"); }
  if (s.loanType === "VA - Disabled") { setLoanType("VA"); setVaUsage("Disabled"); }
  if (s.autoJumboSwitch !== undefined) { setAutoJumboSwitch(s.autoJumboSwitch); userLoanTypeRef.current = s.autoJumboSwitch ? "Conventional" : (s.loanType || "Conventional"); }
  else { userLoanTypeRef.current = s.loanType || "Conventional"; }
  if (s.propType) setPropType(s.propType);
  if (s.loanPurpose) setLoanPurpose(s.loanPurpose);
  if (s.city) setCity(s.city);
  if (s.propertyState) setPropertyState(s.propertyState);
  if (s.hoa !== undefined) setHoa(s.hoa);
  if (s.annualIns !== undefined) setAnnualIns(s.annualIns);
  // Scenarios saved before the flag existed keep their figure as-is.
  setAnnualInsAuto(s.annualInsAuto === true);
  if (s.propTaxMode) setPropTaxMode(s.propTaxMode);
  if (s.taxBaseRateOverride !== undefined) setTaxBaseRateOverride(s.taxBaseRateOverride);
  setFixedAssessments(s.fixedAssessments || 1500); // default $1,500 for older scenarios that saved 0
  // Older scenarios have no flag: one still on the old $1,500 default was never
  // set by hand, so it follows the city; any other figure was typed and stays.
  setFixedAssessmentsAuto(s.fixedAssessmentsAuto !== undefined ? s.fixedAssessmentsAuto === true : (s.fixedAssessments || 1500) === CA_FIXED_ASSESSMENT_DEFAULT);
  if (s.taxExemptionOverride !== undefined) setTaxExemptionOverride(s.taxExemptionOverride);
  if (s.taxRateLocked !== undefined) setTaxRateLocked(s.taxRateLocked);
  if (s.taxExemptionLocked !== undefined) setTaxExemptionLocked(s.taxExemptionLocked);
  if (s.subjectRentalIncome !== undefined) setSubjectRentalIncome(s.subjectRentalIncome);
  setRentMode(s.rentMode === "perUnit" ? "perUnit" : "total");
  setUnitRents(Array.isArray(s.unitRents) ? s.unitRents.map(v => Number(v) || 0) : []);
  setOccupiedUnits(Number(s.occupiedUnits) || 1);
  if (s.includeEscrow !== undefined) setIncludeEscrow(s.includeEscrow);
  setEscrowInsWaived(!!s.escrowInsWaived);
  if (s.transferTaxCity) {
   const match = TRANSFER_TAX_CITIES.find(t => t.label === s.transferTaxCity);
   setTransferTaxCity(match ? match.city : (TT_CITY_NAMES.includes(s.transferTaxCity) ? s.transferTaxCity : "Not listed"));
  }
  if (s.discountPts !== undefined) setDiscountPts(s.discountPts);
  // Temporary buydown — default back to "none"/"seller" for older scenarios
  // that predate B2 so a stale selection can't leak across scenario switches.
  setBuydownType(s.buydownType !== undefined ? s.buydownType : "none");
  setBuydownPaidBy(s.buydownPaidBy !== undefined ? s.buydownPaidBy : "seller");
  if (s.adminFee !== undefined) setAdminFee(s.adminFee);
  if (s.lenderWireFee !== undefined) setLenderWireFee(s.lenderWireFee);
  if (s.underwritingFee !== undefined) setUnderwritingFee(s.underwritingFee);
  if (s.processingFee !== undefined) setProcessingFee(s.processingFee);
  if (s.appraisalFee !== undefined) setAppraisalFee(s.appraisalFee);
  if (s.creditReportFee !== undefined) setCreditReportFee(s.creditReportFee);
  if (s.floodCertFee !== undefined) setFloodCertFee(s.floodCertFee);
  if (s.mersFee !== undefined) setMersFee(s.mersFee);
  if (s.taxServiceFee !== undefined) setTaxServiceFee(s.taxServiceFee);
  if (s.titleInsurance !== undefined) setTitleInsurance(s.titleInsurance);
  if (s.titleSearch !== undefined) setTitleSearch(s.titleSearch);
  if (s.settlementFee !== undefined) setSettlementFee(s.settlementFee);
  if (s.escrowFee !== undefined) setEscrowFee(s.escrowFee);
  // Each loaded scenario starts back on the tiered schedule (refi only —
  // purchase never auto-applies). Deliberate: the pre-schedule refi UI stored
  // one combined flat fee + an unused $2,000 title default, so stored values
  // are stale for the entire existing population and indistinguishable from
  // custom ones. A custom fee holds within the session it was typed.
  titleEscrowTouchedRef.current = false;
  if (s.courierFee !== undefined) setCourierFee(s.courierFee);
  if (s.loanTieInFee !== undefined) setLoanTieInFee(s.loanTieInFee);
  if (s.notaryFee !== undefined) setNotaryFee(s.notaryFee);
  if (s.envProtectionLien !== undefined) setEnvProtectionLien(s.envProtectionLien);
  if (s.recordingFee !== undefined) setRecordingFee(s.recordingFee);
  if (s.customFees !== undefined) setCustomFees(Array.isArray(s.customFees) ? s.customFees : []);
  if (s.hiddenFees !== undefined) setHiddenFees(Array.isArray(s.hiddenFees) ? s.hiddenFees : []);
  if (s.lenderCredit !== undefined) setLenderCredit(s.lenderCredit);
  if (s.sellerCredit !== undefined) setSellerCredit(s.sellerCredit);
  // Older scenarios saved dollars only; a credit without a percent stays dollars.
  if (s.sellerCreditPct !== undefined) setSellerCreditPct(s.sellerCreditPct);
  else if (s.sellerCredit !== undefined) setSellerCreditPct(null);
  if (s.realtorCredit !== undefined) setRealtorCredit(s.realtorCredit);
  if (s.emd !== undefined) setEmd(s.emd);
  if (s.emdPct !== undefined) setEmdPct(s.emdPct);
  // Back-compat: older scenarios stored a $ EMD with no paid flag — treat a positive EMD as paid.
  if (s.emdPaid !== undefined) setEmdPaid(s.emdPaid);
  if (s.emdLocked !== undefined) setEmdLocked(s.emdLocked);
  if (s.emdFlat !== undefined) setEmdFlat(s.emdFlat);
  else if (s.emd > 0) setEmdPaid(true);
  if (s.ownersTitleIns !== undefined) setOwnersTitleIns(s.ownersTitleIns);
  if (s.homeWarranty !== undefined) setHomeWarranty(s.homeWarranty);
  if (s.hoaTransferFee !== undefined) setHoaTransferFee(s.hoaTransferFee);
  if (s.buyerPaysComm !== undefined) setBuyerPaysComm(s.buyerPaysComm);
  if (s.buyerCommPct !== undefined) setBuyerCommPct(s.buyerCommPct);
  if (s.sellerTaxBasis !== undefined) setSellerTaxBasis(s.sellerTaxBasis);
  // A scenario saved before Side Notes has no key at all: open it with blank
  // dates, not the last scenario's. A key that is there but undefined is a
  // live merge from someone on an older build (useBlueprintSync lays their
  // missing field over ours): keep what's on screen.
  if (!("sideNotes" in s)) setSideNotes({ ...SIDE_NOTES_DEFAULTS });
  else if (s.sideNotes !== undefined) setSideNotes(normalizeSideNotes(s.sideNotes));
  // Same rule for the flip deal: no key, a blank deal; undefined, keep it.
  if (!("flip" in s)) setFlipRaw(normalizeFlip(null));
  else if (s.flip !== undefined) setFlipRaw(normalizeFlip(s.flip));
  if (!("saleAfter" in s)) setSaleAfterRaw(normalizeSaleAfter(null));
  else if (s.saleAfter !== undefined) setSaleAfterRaw(normalizeSaleAfter(s.saleAfter));
  if (!("aio" in s)) setAioRaw(normalizeAio(null));
  else if (s.aio !== undefined) setAioRaw(normalizeAio(s.aio));
  if (s.prepaidDays !== undefined) setPrepaidDays(s.prepaidDays);
  if (s.coeDays !== undefined) setCoeDays(s.coeDays);
  if (s.closingMonth !== undefined) setClosingMonth(s.closingMonth);
  if (s.closingDay !== undefined) setClosingDay(s.closingDay);
  if (s.closingYear !== undefined) setClosingYear(s.closingYear);
  if (s.propertyTaxesInstallment !== undefined) setPropertyTaxesInstallment(s.propertyTaxesInstallment);
  if (s.sellersProratedTaxCredit !== undefined) setSellersProratedTaxCredit(s.sellersProratedTaxCredit);
  if (s.debts) setDebts(s.debts);
  if (s.married) setMarried(s.married === "Yes" ? "MFJ" : s.married === "No" ? "Single" : s.married);
  if (s.taxState) setTaxState(s.taxState);
  if (s.appreciationRate !== undefined) setAppreciationRate(s.appreciationRate);
  setTaxIncomeOverride(Number(s.taxIncomeOverride) > 0 ? Number(s.taxIncomeOverride) : null);
  if (s.sellPrice !== undefined) setSellPrice(s.sellPrice);
  if (s.sellMortgagePayoff !== undefined) setSellMortgagePayoff(s.sellMortgagePayoff);
  if (s.sellCommission !== undefined) setSellCommission(s.sellCommission);
  if (s.sellTransferTaxCity) {
   const match = TRANSFER_TAX_CITIES.find(t => t.label === s.sellTransferTaxCity);
   setSellTransferTaxCity(match ? match.city : (TT_CITY_NAMES.includes(s.sellTransferTaxCity) ? s.sellTransferTaxCity : "Not listed"));
  }
  if (s.sellEscrow !== undefined) setSellEscrow(s.sellEscrow);
  if (s.sellTitle !== undefined) setSellTitle(s.sellTitle);
  if (s.sellOther !== undefined) setSellOther(s.sellOther);
  if (s.sellSellerCredit !== undefined) setSellSellerCredit(s.sellSellerCredit);
  if (s.sellSellerCreditPct !== undefined) setSellSellerCreditPct(s.sellSellerCreditPct);
  else if (s.sellSellerCredit !== undefined) setSellSellerCreditPct(null);
  if (s.sellProration !== undefined) setSellProration(s.sellProration);
  if (s.sellCostBasis !== undefined) setSellCostBasis(s.sellCostBasis);
  if (s.sellImprovements !== undefined) setSellImprovements(s.sellImprovements);
  if (s.sellPrimaryRes !== undefined) setSellPrimaryRes(s.sellPrimaryRes);
  if (s.sellYearsOwned !== undefined) setSellYearsOwned(s.sellYearsOwned);
  if (s.sellLinkedReoId !== undefined) setSellLinkedReoId(s.sellLinkedReoId);
  if (s.incomes) setIncomes(s.incomes);
  if (s.otherIncome !== undefined) setOtherIncome(s.otherIncome);
  if (s.otherIncome2 !== undefined) setOtherIncome2(s.otherIncome2);
  // Roster before/with incomes — IncomeContent renders cards 1..numBorrowers
  // and auto-compacts an empty trailing one, so a stale 2 is self-healing.
  if (s.numBorrowers !== undefined) setNumBorrowers(Math.max(1, Number(s.numBorrowers) || 1));
  if (s.borrowerNames) setBorrowerNames(s.borrowerNames);
  // Reset when absent so an older scenario doesn't inherit the previous one's types.
  setOtherIncomeItems(s.otherIncomeItems && typeof s.otherIncomeItems === "object" ? s.otherIncomeItems : {});
  if (s.assets) setAssets(s.assets);
  if (s.creditScore !== undefined) setCreditScore(s.creditScore);
  if (s.pmiRateLocked !== undefined) setPmiRateLocked(s.pmiRateLocked);
  if (s.pmiRateOverride !== undefined) setPmiRateOverride(s.pmiRateOverride);
  if (s.pmiChartOverrides !== undefined) setPmiChartOverrides(s.pmiChartOverrides || {});
  setPmiSource(s.pmiSource === "uwm" ? "uwm" : "radian");
  // Always set: a scenario saved without one must not inherit the last scenario's cap.
  setMaxDtiOverrides(s.maxDtiOverrides || {});
  setCreditReport(s.creditReport || null);
  setCreditScoreFrom(s.creditScoreFrom || null);
  if (s.vaFundingFeeLocked !== undefined) setVaFundingFeeLocked(s.vaFundingFeeLocked);
  if (s.vaFundingFeeOverride !== undefined) setVaFundingFeeOverride(s.vaFundingFeeOverride);
  if (s.extraPayment !== undefined) setExtraPayment(s.extraPayment);
  if (s.payExtra !== undefined) setPayExtra(s.payExtra);
  // Extra-payment toggle retired 2026-09-23 — the amount alone drives it.
  // A legacy save with the toggle OFF and an amount typed never applied that
  // amount; zero it so reopening doesn't silently change the payoff math.
  if (s.payExtra === false && (Number(s.extraPayment) || 0) > 0) setExtraPayment(0);
  if (s.debtFree !== undefined) setDebtFree(s.debtFree);
  if (s.hasSellProperty !== undefined) setHasSellProperty(s.hasSellProperty);
  if (s.ownsProperties !== undefined) setOwnsProperties(s.ownsProperties);
  if (s.isRefi !== undefined) setIsRefi(s.isRefi);
  if (s.firstTimeBuyer !== undefined) setFirstTimeBuyer(s.firstTimeBuyer);
  // LO identity (loanOfficer/loEmail/loPhone/loNmls/company*) is DEVICE-level
  // (bp_lo_info) since 2026-07-05 — scenario loads and cloud-sync pulls must
  // NOT overwrite it. (Bug: typing a new Company name kept reverting because
  // the sync pull re-applied the scenario's stale copy mid-keystroke.)
  if (s.borrowerName !== undefined) setBorrowerName(s.borrowerName);
  if (s.realtorName !== undefined) setRealtorName(s.realtorName);
  if (s.propertyAddress !== undefined) setPropertyAddress(s.propertyAddress);
  if (s.propertyTBD !== undefined) setPropertyTBD(s.propertyTBD);
  if (s.propertyZip !== undefined) setPropertyZip(s.propertyZip);
  if (s.propertyCounty !== undefined) setPropertyCounty(s.propertyCounty);
  if (s.addressMode !== undefined) setAddressMode(s.addressMode);
  else if (s.propertyZip && !s.addressInput) setAddressMode("zip"); // legacy scenario: had zip, no address — stay in zip mode
  if (s.addressInput !== undefined) setAddressInput(s.addressInput);
  if (s.borrowerEmail !== undefined) setBorrowerEmail(s.borrowerEmail);
  if (s.reos) setReos(s.reos.map(r => {
   // Migrate old taxIns field to separate reoTax/reoIns/reoHoa
   if (r.taxIns && !r.reoTax && !r.reoIns) return { ...r, reoTax: r.taxIns, reoIns: 0, reoHoa: 0 };
   return { ...r, reoTax: r.reoTax || 0, reoIns: r.reoIns || 0, reoHoa: r.reoHoa || 0 };
  }));
  if (s.refiCurrentRate !== undefined) setRefiCurrentRate(s.refiCurrentRate);
  if (s.refiCurrentBalance !== undefined) setRefiCurrentBalance(s.refiCurrentBalance);
  if (s.refiCurrentPayment !== undefined) setRefiCurrentPayment(s.refiCurrentPayment);
  if (s.refiRemainingMonths !== undefined) setRefiRemainingMonths(s.refiRemainingMonths);
  if (s.refiCashOut !== undefined) setRefiCashOut(s.refiCashOut);
  if (s.refiCurrentEscrow !== undefined) setRefiCurrentEscrow(s.refiCurrentEscrow);
  if (s.refiCurrentMI !== undefined) setRefiCurrentMI(s.refiCurrentMI);
  setRefiCurrentMIEstimated(!!s.refiCurrentMIEstimated);
  if (s.refiCurrentLoanType) setRefiCurrentLoanType(s.refiCurrentLoanType);
  if (s.refiHomeValue !== undefined) setRefiHomeValue(s.refiHomeValue);
  if (s.refiOriginalAmount !== undefined) setRefiOriginalAmount(s.refiOriginalAmount);
  if (s.refiOriginalTerm !== undefined) setRefiOriginalTerm(s.refiOriginalTerm);
  if (s.refiPurpose) setRefiPurpose(s.refiPurpose);
  if (s.refiClosedDate) setRefiClosedDate(s.refiClosedDate);
  if (s.refiExtraPaid !== undefined) setRefiExtraPaid(s.refiExtraPaid);
  if (s.refiAnnualTax !== undefined) setRefiAnnualTax(s.refiAnnualTax);
  // SESSION-ONLY, always reset (Christo 2026-08-05): a stuck "bought in the
  // last year" silently swapped the new-loan tax off the real bill TWICE —
  // once by cross-scenario bleed, once by that bleed getting autosaved into
  // the scenario itself. New taxes must equal current taxes on every load;
  // the recent-purchase mode is a deliberate in-session flip, never stored.
  setRefiTaxAssessedMode(false);
  if (s.refiAnnualIns !== undefined) setRefiAnnualIns(s.refiAnnualIns);
  if (s.insEffectiveDate !== undefined) setInsEffectiveDate(s.insEffectiveDate);
  // refiCurrentRateType postdates scenarios that stored "ARM" as the loan
  // TYPE (a one-day option, 2026-07-22) — map those to Conventional/Adjustable.
  if (s.refiCurrentRateType !== undefined) setRefiCurrentRateType(s.refiCurrentRateType);
  if (s.refiArmStartRate !== undefined) setRefiArmStartRate(s.refiArmStartRate);
  if (s.refiArmAdjustedDate !== undefined) setRefiArmAdjustedDate(s.refiArmAdjustedDate);
  setRefiArmCaps({ ...DEFAULT_ARM_CAPS, ...(s.refiArmCaps || {}) });
  if (s.refiLastPaymentDate !== undefined) setRefiLastPaymentDate(s.refiLastPaymentDate);
  if (s.refiClosingPmtOverride !== undefined) setRefiClosingPmtOverride(s.refiClosingPmtOverride);
  if (s.refiPayoffFees !== undefined) setRefiPayoffFees(s.refiPayoffFees);
  if (s.refiCurPrinOverride !== undefined) setRefiCurPrinOverride(s.refiCurPrinOverride);
  if (s.refiCurIntOverride !== undefined) setRefiCurIntOverride(s.refiCurIntOverride);
  // Two-flow intake (2026-07-28). Every key is optional: a scenario saved
  // before today has none of them, loads with refiHasStatement null, and falls
  // through to the read-the-statement branch — which is what the old single
  // flow was. The one inference worth making is the escrow mode: a legacy
  // scenario that carries per-component amounts was entered split, so
  // defaulting it to "combined" would hide figures the LO already typed.
  if (s.refiHasStatement !== undefined) setRefiHasStatement(s.refiHasStatement);
  setRefiHunterKey(typeof s.refiHunterKey === 'string' ? s.refiHunterKey : '');
  if (s.refiEscrowMode !== undefined) setRefiEscrowMode(s.refiEscrowMode);
  else if (s.refiAnnualTax > 0 || s.refiAnnualIns > 0) setRefiEscrowMode("split");
  if (s.refiEscrowCombined !== undefined) setRefiEscrowCombined(s.refiEscrowCombined);
  if (s.refiEscrowCombinedPeriod !== undefined) setRefiEscrowCombinedPeriod(s.refiEscrowCombinedPeriod);
  if (s.refiSecondLien !== undefined) setRefiSecondLien(s.refiSecondLien);
  if (s.refiSecondKind !== undefined) setRefiSecondKind(s.refiSecondKind);
  if (s.refiSecondBalance !== undefined) setRefiSecondBalance(s.refiSecondBalance);
  if (s.refiSecondRate !== undefined) setRefiSecondRate(s.refiSecondRate);
  // Explicit default (like the third lien below): a save without the key
  // must not inherit the previous scenario's plan.
  setRefiSecondPlan(s.refiSecondPlan !== undefined ? s.refiSecondPlan : "payoff");
  // New lien fields default explicitly instead of following the `!== undefined`
  // pattern above: a scenario saved before 2026-08-07 has none of them, and
  // keeping the PREVIOUS scenario's third lien alive would invent debt.
  setRefiSecondPmtOverride(s.refiSecondPmtOverride !== undefined ? s.refiSecondPmtOverride : null);
  setRefiThirdLien(s.refiThirdLien !== undefined ? s.refiThirdLien : false);
  setRefiThirdKind(s.refiThirdKind !== undefined ? s.refiThirdKind : "closed");
  setRefiThirdBalance(s.refiThirdBalance !== undefined ? s.refiThirdBalance : 0);
  setRefiThirdRate(s.refiThirdRate !== undefined ? s.refiThirdRate : 0);
  setRefiThirdPlan(s.refiThirdPlan !== undefined ? s.refiThirdPlan : "payoff");
  setRefiThirdPmtOverride(s.refiThirdPmtOverride !== undefined ? s.refiThirdPmtOverride : null);
  // Same explicit-default rule: carrying the previous scenario's answer over
  // would silently roll one client's debts into another client's loan.
  setRefiPayoffDebts(s.refiPayoffDebts !== undefined ? s.refiPayoffDebts : null);
  setRefiPdfHousehold(s.refiPdfHousehold !== false);
  if (s.refiModified !== undefined) setRefiModified(s.refiModified);
  if (s.refiPrepayPenalty !== undefined) setRefiPrepayPenalty(s.refiPrepayPenalty);
  if (s.refiExtraCadence !== undefined) setRefiExtraCadence(s.refiExtraCadence);
  if (s.refiExtraOnceDate !== undefined) setRefiExtraOnceDate(s.refiExtraOnceDate);
  if (s.refiEscrowUnsure !== undefined) setRefiEscrowUnsure(s.refiEscrowUnsure);
  if (s.refiHasMaturity !== undefined) setRefiHasMaturity(s.refiHasMaturity);
  if (s.refiMaturityDate !== undefined) setRefiMaturityDate(s.refiMaturityDate);
  else if (s.refiCurrentLoanType === "ARM") setRefiCurrentRateType("Adjustable");
  if (s.refiCurrentLoanType === "ARM") setRefiCurrentLoanType("Conventional");
  // Escrow flags. New granular keys win; legacy single flags fan out to both
  // components (refiHasEscrow -> current pair, includeEscrow -> new pair when
  // the scenario is a refi).
  if (s.refiCurEscrowTax !== undefined) setRefiCurEscrowTax(s.refiCurEscrowTax);
  else if (s.refiHasEscrow !== undefined) setRefiCurEscrowTax(s.refiHasEscrow);
  if (s.refiCurEscrowIns !== undefined) setRefiCurEscrowIns(s.refiCurEscrowIns);
  else if (s.refiHasEscrow !== undefined) setRefiCurEscrowIns(s.refiHasEscrow);
  if (s.refiNewEscrowTax !== undefined) setRefiNewEscrowTax(s.refiNewEscrowTax);
  else if (s.isRefi && s.includeEscrow !== undefined) setRefiNewEscrowTax(s.includeEscrow);
  if (s.refiNewEscrowIns !== undefined) setRefiNewEscrowIns(s.refiNewEscrowIns);
  else if (s.isRefi && s.includeEscrow !== undefined) setRefiNewEscrowIns(s.includeEscrow);
  if (s.refiEscrowBalance !== undefined) setRefiEscrowBalance(s.refiEscrowBalance);
  if (s.refiSkipMonths !== undefined) setRefiSkipMonths(s.refiSkipMonths);
  if (s.refiNewLoanAmtOverride !== undefined) setRefiNewLoanAmtOverride(s.refiNewLoanAmtOverride);
  // Theme (dark/light) is a device-level preference, NOT per-scenario. Do not apply
  // a saved scenario's theme on load — that would flip the UI when switching clients.
  // Theme persists via localStorage 'bp_theme_mode' (lib/themeMode.js) instead.
  if (s.showInvestor !== undefined) setShowInvestor(s.showInvestor);
  if (s.showRefi3 !== undefined) setShowRefi3(s.showRefi3);
  if (s.showRentVsBuy !== undefined) setShowRentVsBuy(s.showRentVsBuy);
  if (s.showRateLadder !== undefined) setShowRateLadder(!!s.showRateLadder);
  if (s.rateLadder && typeof s.rateLadder === "object") setRateLadder({ rungs: [], baseIdx: 0, holdYears: 5, taxMode: "auto", taxManualPct: 0, asOf: "", ltvBand: "", estimated: false, ...s.rateLadder });
  if (s.showVaResidual !== undefined) setShowVaResidual(s.showVaResidual);
  if (s.vaResidual && typeof s.vaResidual === "object") setVaResidual({ ...DEFAULT_VA_RESIDUAL, ...s.vaResidual });
  if (s.invMonthlyRent !== undefined) setInvMonthlyRent(s.invMonthlyRent);
  if (s.invVacancy !== undefined) setInvVacancy(s.invVacancy);
  if (s.invMgmt !== undefined) setInvMgmt(s.invMgmt);
  if (s.invMaintPct !== undefined) setInvMaintPct(s.invMaintPct);
  if (s.invCapEx !== undefined) setInvCapEx(s.invCapEx);
  if (s.invRentGrowth !== undefined) setInvRentGrowth(s.invRentGrowth);
  if (s.invHoldYears !== undefined) setInvHoldYears(s.invHoldYears);
  if (s.invSellerComm !== undefined) setInvSellerComm(s.invSellerComm);
  if (s.invSellClosing !== undefined) setInvSellClosing(s.invSellClosing);
  if (s.rbCurrentRent !== undefined) setRbCurrentRent(s.rbCurrentRent);
  if (s.rbRentGrowth !== undefined) setRbRentGrowth(s.rbRentGrowth);
  if (s.rbInvestReturn !== undefined) setRbInvestReturn(s.rbInvestReturn);
  // Prop 19
  if (s.showProp19 !== undefined) setShowProp19(s.showProp19);
  if (s.prop19Eligibility) setProp19Eligibility(s.prop19Eligibility);
  if (s.prop19OldTaxableValue !== undefined) setProp19OldTaxableValue(s.prop19OldTaxableValue);
  if (s.prop19OldSalePrice !== undefined) setProp19OldSalePrice(s.prop19OldSalePrice);
  if (s.prop19TransfersUsed !== undefined) setProp19TransfersUsed(s.prop19TransfersUsed);
  if (s.prop19SaleDate !== undefined) setProp19SaleDate(s.prop19SaleDate);
  if (s.prop19PurchaseDate !== undefined) setProp19PurchaseDate(s.prop19PurchaseDate);
  if (s.prop19RateOverride !== undefined) setProp19RateOverride(s.prop19RateOverride);
 };
 // Wire getState/loadState into the sync hook refs
 getStateRef.current = getState;
 loadStateRef.current = loadState;
 // ── Borrower: open one of the shared scenarios by id (Christo 2026-10-12) ──
 // Used by the sidebar / header switcher, the follow-the-LO effect and the
 // live list refresh. Saves the outgoing scenario through the share-sync path
 // first (a no-op when it's view-only), then reads the incoming row FRESH —
 // a cached copy can be stale if the LO edited it meanwhile, and the next
 // borrower write would put those stale numbers back. Cache / share endpoint
 // are fallbacks (view-only links get no state_data from /api/share).
 const borrowerActiveIdRef = useRef(activeScenarioId);
 borrowerActiveIdRef.current = activeScenarioId;
 const scenarioReadOnlyRef = useRef(scenarioReadOnly);
 scenarioReadOnlyRef.current = scenarioReadOnly;
 const borrowerSwitchingRef = useRef(false);
 const borrowerOpenScenario = async (id, opts = {}) => {
  if (!isBorrower || !id || borrowerSwitchingRef.current) return false;
  borrowerSwitchingRef.current = true;
  try {
   const outgoingId = borrowerActiveIdRef.current;
   if (!opts.skipSave && outgoingId && outgoingId !== id) {
    await sync.flush();
    if (!scenarioReadOnlyRef.current) {
     const outgoing = getState();
     setBorrowerScenarios(prev => prev.map(s => s.id === outgoingId ? { ...s, state_data: outgoing } : s));
    }
   }
   let row = await fetchScenarioRow(id, borrowerMode.borrower?.id).catch(() => null);
   if (!row?.state_data) {
    const cached = (borrowerScenariosRef.current || []).find(s => s.id === id);
    if (cached?.state_data) row = { ...cached, ...(row || {}), state_data: cached.state_data };
   }
   if (!row?.state_data && borrowerMode.shareToken) {
    // Migration 020 not applied / RLS hid it — the share endpoint still has it.
    const shared = await fetchSharedData(borrowerMode.shareToken).catch(() => null);
    row = shared?.scenarios?.find(x => x.id === id) || row;
   }
   if (!row?.state_data) return false;
   loadState(row.state_data);
   setActiveScenarioId(id);
   setScenarioName(cloudScenarioIndexRef.current.byId[id] || row.name || "My Blueprint");
   sync.initSync(row.state_data, row.locked_fields || null);
   if (!opts.keepTab) setTab("overview");
   return true;
  } catch (e) {
   console.warn('[Blueprint] Could not open scenario:', e.message);
   return false;
  } finally {
   borrowerSwitchingRef.current = false;
  }
 };
 // ── Borrower scenario management (Christo 2026-10-12, -13) ──
 // Borrowers can make, copy, rename, delete and reorder scenarios. New ones
 // are real rows on their file (the LO sees them, created_by 'borrower').
 // Rename / delete work on any scenario the LO left editable, the LO's too;
 // view-only ones stay protected (Ops enforces the same), and a deleted one
 // is kept as a version (migration 024). A view-only LINK can't create.
 const borrowerCanManageRow = (row) => !!row && (row.borrower_visibility || 'editable') === 'editable';
 const borrowerCanCreate = isBorrower && borrowerMode.accessLevel !== 'view_only';
 const borrowerCreateScenario = async (name, stateData, type) => {
  if (!borrowerCanCreate || !borrowerMode.shareToken || !stateData) return null;
  try {
   const created = await saveSharedScenario(borrowerMode.shareToken, { name, type: type === 'refi' ? 'refi' : 'purchase', state_data: stateData });
   const row = Array.isArray(created) ? created[0] : created;
   if (!row?.id) return null;
   const next = [...(borrowerScenariosRef.current || []), { borrower_visibility: 'editable', created_by: 'borrower', ...row }];
   borrowerScenariosRef.current = next;
   setBorrowerScenarios(next);
   return row.id;
  } catch (e) {
   console.warn('[Blueprint] Create scenario failed:', e.message);
   return null;
  }
 };
 // ── Live co-editing: the borrower's view follows the LO ──
 // Presence is one room per borrower and says which scenario each person is
 // on. When the LO MOVES to a different scenario of this borrower's file,
 // follow them — otherwise both sides edit different rows and neither sees
 // the other's changes. Only on the LO's move (not whenever the two differ),
 // so a borrower who picks another scenario from the sidebar isn't dragged
 // straight back; and never to a scenario the borrower can't see (an LO
 // working a hidden draft). (Christo 2026-10-12)
 const loOnScenario = isBorrower
  ? (sync.onlineUsers.find(u => u.user_type === 'lo' && u.scenario_id) || null)
  : null;
 // Nobody follows anybody unless an LO presents (Christo 2026-12-01: being
 // in the file at the same time mustn't show a borrower where he is or what
 // he's doing; following is for the first walkthrough call, and he turns it
 // on then). Present is the top bar's live pill or Settings → Live with
 // this client; it is never saved and is off each time a file opens.
 // Presence says lead: true while presenting, and only that counts, so an
 // older client that says nothing is never followed.
 // Anyone following can step off ("Exploring") and back on with the pill.
 const [presenting, setPresenting] = useState(false);
 const [exploring, setExploring] = useState(false);
 const presenterAny = sync.onlineUsers.find(u => u.user_type === 'lo' && u.lead === true) || null;
 const presenter = isBorrower || !presenting ? presenterAny : null;   // a presenter never follows
 const loLead = isBorrower && !exploring ? presenter : null;
 const loScenarioId = loLead?.scenario_id || null;
 const lastLoScenarioRef = useRef(null);
 useEffect(() => {
  if (!isBorrower || !loaded || !loScenarioId) return;
  if (lastLoScenarioRef.current === loScenarioId) return;
  if (!borrowerScenarios.some(s => s.id === loScenarioId)) return; // hidden from the borrower
  lastLoScenarioRef.current = loScenarioId;
  if (loScenarioId === activeScenarioId) return;
  borrowerOpenScenario(loScenarioId, { keepTab: true });
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [isBorrower, loaded, loScenarioId, borrowerScenarios]);

 // ── Live co-editing: where am I / jump to / follow the other person ──
 // My tab goes out with presence (field resets on a tab change);
 // LivePresenceLayer adds the field. Jump switches to their tab and scrolls
 // their field into view; Follow repeats that whenever they move, and stops
 // the moment I scroll, type or tap on my own.
 const [followEmail, setFollowEmail] = useState(null);
 useEffect(() => { sync.setPresenceInfo({ tab, field: null, field_active: false }); }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps
 useEffect(() => { if (myPhotoEmail || myOpsRole) sync.setPresenceInfo({ ...(myPhotoEmail ? { photo_email: myPhotoEmail } : {}), ...(myOpsRole ? { role: myOpsRole } : {}) }); }, [myPhotoEmail, myOpsRole]); // eslint-disable-line react-hooks/exhaustive-deps
 const jumpToPresence = (u) => {
  if (!u) return;
  let t = u.tab;
  if (t === "workspace" && !isDesktop) t = "overview";
  // Per-person / LO-only screens aren't worth following into
  const followable = t && t !== "settings" && !(isBorrower && LO_ONLY_TABS.has(t));
  if (followable && t !== tab) setTab(t);
  if (!u.field) return;
  let tries = 0;
  const seek = () => {
   const el = findByKey(presenceRoot(), u.field);
   if (el) { outlineBoxFor(el).scrollIntoView({ block: "center", behavior: "smooth" }); return; }
   if (++tries < 8) setTimeout(seek, 120);   // new tab may still be rendering
  };
  setTimeout(seek, t !== tab ? 150 : 0);
 };
 const followed = followEmail ? sync.onlineUsers.find(u => u.email === followEmail) : null;
 // What a borrower's screen SHOWS of a loan officer who isn't presenting:
 // that they're here, not where (Christo 2026-12-01). No tab or field in the
 // who's-here list, no field outline, no tax-panel field, no pointer. The
 // follow logic above and below reads sync.onlineUsers itself.
 const shownUsers = useMemo(() => (!isBorrower ? sync.onlineUsers : sync.onlineUsers.map(u => (
  u.user_type === 'lo' && u.lead !== true
   ? { email: u.email, name: u.name, avatar_url: u.avatar_url, user_type: u.user_type, role: u.role, photo_email: u.photo_email, pointer: u.pointer, online_at: u.online_at, private: true }
   : u
 ))), [isBorrower, sync.onlineUsers]);
 // Whose screen mine mirrors (tab, scroll, tax panel): a borrower follows the
 // LO automatically; anyone else (a teammate on an LO account) only after
 // clicking Follow on that person in the presence bar. (Christo 2026-11-30:
 // Peter, on a team account, never saw the tax panel open.)
 const leader = isBorrower ? loLead : (followed || (!exploring ? presenter : null));
 // What I open on the page (chevrons, "How it's calculated", "When it comes
 // off") goes out as ui_open; following someone in this scenario, theirs wins
 // (lib/sharedOpen.js). Everything opened while presenting opens for the client.
 const uiOpenRef = useRef({});
 const syncInfoRef = useRef(null);
 syncInfoRef.current = sync.setPresenceInfo;
 const followOpen = leader && leader.scenario_id === activeScenarioId ? (leader.ui_open || null) : null;
 const sharedOpenCtx = useMemo(() => sharedOpenValue(followOpen, (m) => syncInfoRef.current?.({ ui_open: m }), uiOpenRef), [followOpen]);
 const leaderEmail = leader?.email || null;
 useEffect(() => {
  if (!followEmail) return;
  if (!followed) { setFollowEmail(null); return; }   // they left
  // Newer clients send their scroll position, which the scroll follow below
  // mirrors; only fall back to "scroll their field into view" without it.
  jumpToPresence(followed.page_scroll ? { ...followed, field: null } : followed);
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [followEmail, followed?.tab, followed?.field]);
 useEffect(() => {
  if (!followEmail) return;
  const stop = () => setFollowEmail(null);
  // Programmatic smooth scrolls don't fire these — only a real person does.
  window.addEventListener("wheel", stop, { passive: true });
  window.addEventListener("touchmove", stop, { passive: true });
  window.addEventListener("keydown", stop);
  const onDown = (e) => { if (!e.target.closest?.("[data-presence-bar]")) stop(); };
  window.addEventListener("pointerdown", onDown, true);
  return () => {
   window.removeEventListener("wheel", stop);
   window.removeEventListener("touchmove", stop);
   window.removeEventListener("keydown", stop);
   window.removeEventListener("pointerdown", onDown, true);
  };
 }, [followEmail]);

 // Per-client live switches (Settings → Live with this client): "borrower
 // follows my screen" and "live cursors", both on unless turned off. Saved on
 // the client record (borrowers.live_prefs, Ops migration
 // 2026-11-30_borrower_live_prefs.sql) and mirrored on this device, which is
 // all there is until that SQL runs.
 const [localLivePrefs, setLocalLivePrefs] = useState(() => {
  let m = {};
  try { m = JSON.parse(localStorage.getItem('bp_live_prefs') || '{}') || {}; } catch { /* fresh */ }
  try { for (const id of JSON.parse(localStorage.getItem('bp_follow_off') || '[]')) m[id] = { follow: false, ...(m[id] || {}) }; } catch { /* none */ }
  return m;
 });
 const leadBorrowerId = !isBorrower ? activeBorrower?.id || null : null;
 const livePrefs = { cursors: true, ...(leadBorrowerId ? localLivePrefs[leadBorrowerId] : null), ...(leadBorrowerId && activeBorrower?.live_prefs && typeof activeBorrower.live_prefs === 'object' ? activeBorrower.live_prefs : null) };
 const leadOn = !isBorrower && presenting;
 // A new client file starts with presenting off.
 useEffect(() => { setPresenting(false); }, [activeBorrower?.id]);
 // When the presenter stops or leaves, "Exploring" is over too, so the next
 // Present brings everyone along.
 useEffect(() => { if (!presenterAny) setExploring(false); }, [presenterAny?.email]); // eslint-disable-line react-hooks/exhaustive-deps
 // Borrowers get their own Live cursors switch (Settings), saved on their
 // device: they can't write the client record.
 const [myCursorsOff, setMyCursorsOff] = useState(() => { try { return localStorage.getItem('bp_live_cursors_off') === '1'; } catch { return false; } });
 const cursorsOn = isBorrower ? !myCursorsOff : (!leadBorrowerId || livePrefs.cursors !== false);
 const setLivePref = (k, v) => {
  if (!leadBorrowerId) return;
  const next = { cursors: livePrefs.cursors !== false, [k]: v };
  setLocalLivePrefs(prev => {
   const m = { ...prev, [leadBorrowerId]: next };
   try { localStorage.setItem('bp_live_prefs', JSON.stringify(m)); } catch { /* private mode */ }
   return m;
  });
  setActiveBorrower(b => (b && b.id === leadBorrowerId ? { ...b, live_prefs: next } : b));
  setBorrowerList(prev => prev.map(b => (b.id === leadBorrowerId ? { ...b, live_prefs: next } : b)));
  updateBorrower({ id: leadBorrowerId, live_prefs: next }).catch(() => { /* column not added yet: device copy holds it */ });
 };
 useEffect(() => { if (!isBorrower) sync.setPresenceInfo({ lead: leadOn }); }, [isBorrower, leadOn]); // eslint-disable-line react-hooks/exhaustive-deps
 // Say whether my mouse pointer can show up on their screen, so theirs can
 // explain a missing one: "touch" (phone / tablet, nothing to send), "off"
 // (switched off), "mouse". A client from before this sends nothing, which
 // means an older version still open (Christo 2026-11-30: William's avatar
 // showed but his pointer didn't). A borrower also says whether they're
 // following the LO or exploring on their own.
 useEffect(() => {
  let fine = false;
  try { fine = window.matchMedia("(any-pointer: fine)").matches; } catch { /* old browser */ }
  sync.setPresenceInfo({ pointer: !cursorsOn ? "off" : fine ? "mouse" : "touch", following: !exploring });
 }, [cursorsOn, exploring, isBorrower]); // eslint-disable-line react-hooks/exhaustive-deps

 // ── Live mode pill (top bar) ──
 // One look at the header says how this live session works right now, and
 // one click switches it: Presenting ⇄ Side by side for the LO (the same
 // per-client switch as Settings → Live with this client), Following ⇄
 // Exploring for the borrower, Follow / Stop for a teammate.
 const liveFirst = (u) => String(u?.name || u?.email || "").split(/[\s@]/)[0] || "them";
 // Jump straight to where someone is (tab, scroll, tax panel; a borrower
 // also to their scenario): on Present, on Follow, and back from Exploring.
 const catchUpTo = (u) => {
  if (!u) return;
  const otherScenario = isBorrower && u.scenario_id && u.scenario_id !== activeScenarioId && borrowerScenarios.some(x => x.id === u.scenario_id);
  if (otherScenario) { lastLoScenarioRef.current = u.scenario_id; borrowerOpenScenario(u.scenario_id, { keepTab: true }); }
  if (!otherScenario && u.scenario_id && u.scenario_id !== activeScenarioId) return;   // a scenario I can't follow into
  let t = u.tab;
  if (t === "workspace" && !isDesktop) t = "overview";
  const moveTab = !!t && t !== "settings" && !LO_ONLY_TABS.has(t) && t !== tab;
  if (moveTab) { loTabJustMovedRef.current = Date.now(); setTab(t); }
  if (u.page_scroll) setTimeout(() => scrollToPageAnchor(u.page_scroll), otherScenario ? 600 : moveTab ? 250 : 0);
  if (u.tax_panel) { setTaxPanelOpen(true); setRefiPreviewOpen(false); }
  if (u.side_panel) { setSideOpen(true); setTaxPanelOpen(false); setRefiPreviewOpen(false); }
 };
 const lastLeaderRef = useRef(null);
 useEffect(() => {
  const prev = lastLeaderRef.current;
  lastLeaderRef.current = leaderEmail;
  if (leaderEmail && prev !== leaderEmail) catchUpTo(leader);
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [leaderEmail]);
 let liveMode = null;
 {
  const n = liveFirst(presenterAny);
  const others = sync.onlineUsers;
  if (followed) {
   const f = liveFirst(followed);
   liveMode = { tone: "live", label: `Following ${f}`, action: "Stop", title: `Your screen follows ${f}'s. Click to stop.`, onClick: () => setFollowEmail(null) };
  } else if (!isBorrower && presenting) {
   const away = others.filter(u => u.following === false);
   liveMode = {
    tone: "live",
    label: others.length && away.length === others.length ? `Presenting · ${others.length > 1 ? "all" : liveFirst(away[0])} exploring` : "Presenting",
    action: "Stop",
    title: `Everyone in this file follows your screen: tab, scrolling and the tax panel.${away.length ? ` ${away.map(liveFirst).join(" and ")} stepped off to look around.` : ""} Click to stop.`,
    onClick: () => setPresenting(false),
   };
  } else if (presenter && exploring) {
   liveMode = { tone: "idle", label: "Exploring", action: `Follow ${n}`, title: `You're looking around on your own. Click to follow ${n}'s screen again.`, onClick: () => { setExploring(false); } };
  } else if (presenter) {
   liveMode = { tone: "live", label: `Following ${n}`, action: "Explore", title: `Your screen follows ${n}'s. Click to look around on your own.`, onClick: () => setExploring(true) };
  } else if (others.length) {
   liveMode = isBorrower
    ? { tone: "idle", label: "Side by side", title: "Someone else is in this Blueprint too. Your screens move on their own." }
    : { tone: "idle", label: "Side by side", action: "Present", title: "Others are in this file, moving on their own. Click to have everyone follow your screen (tab, scrolling, tax panel) until you stop. Off again the next time you open a file.", onClick: () => setPresenting(true) };
  }
 }

 // ── Live co-editing: the borrower's page follows the LO's tab + scroll ──
 // Everyone reports where they're scrolled to as a control anchor (key +
 // viewport offset) with a page fraction as fallback, since phone and
 // desktop layouts differ. The borrower follows the LO only when the LO
 // MOVES (tab change or a new scroll position), so they can still scroll
 // around on their own in between. (Christo 2026-11-30)
 useEffect(() => {
  let t = null, last = 0;
  const report = () => {
   t = null; last = Date.now();
   const hdr = parseInt(getComputedStyle(document.documentElement).getPropertyValue("--bp-header-h"), 10) || 80;
   const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
   const y = window.scrollY || 0;
   const frac = max > 0 ? Math.round((y / max) * 1000) / 1000 : 0;
   const anchor = y < 8 || frac > 0.995 ? null : scrollAnchor(presenceRoot(), hdr);
   sync.setPresenceInfo({ page_scroll: { frac, key: anchor?.key || null, off: anchor?.off ?? null, sec: anchor?.sec || null } });
  };
  const onScroll = () => {
   if (t) return;
   t = setTimeout(report, Math.max(0, 250 - (Date.now() - last)));
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  return () => { window.removeEventListener("scroll", onScroll); if (t) clearTimeout(t); };
 }, []); // eslint-disable-line react-hooks/exhaustive-deps
 const loFollowOk = !!leader && leader.scenario_id === activeScenarioId;
 const loTab = loFollowOk ? leader.tab || null : null;
 const lastLoTabRef = useRef(null);
 const loTabJustMovedRef = useRef(0);
 useEffect(() => {
  if (!loTab) return;
  const prev = lastLoTabRef.current;
  lastLoTabRef.current = loTab;
  if (prev === null || prev === loTab) return;
  let t = loTab;
  if (t === "workspace" && !isDesktop) t = "overview";
  if (t === "settings" || LO_ONLY_TABS.has(t) || t === tab) return;
  loTabJustMovedRef.current = Date.now();
  setTab(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [loTab]);
 // Scroll to someone's reported place: their anchor control if it's on
 // screen (retrying while a new tab renders), else the page fraction.
 const scrollToPageAnchor = (s) => {
  if (!s) return;
  let tries = 0;
  // Phones fold Overview sections: open the one the LO is in first.
  if (s.sec) { try { window.dispatchEvent(new CustomEvent("bp:show-section", { detail: { id: s.sec } })); } catch { /* old browser */ } }
  const go = () => {
   let top = null;
   const el = s.key ? findByKey(presenceRoot(), s.key) : null;
   if (el) top = window.scrollY + el.getBoundingClientRect().top - (s.off || 0) * window.innerHeight;
   else if (s.key && ++tries < 6) { setTimeout(go, 120); return; }
   if (top === null) top = (s.frac || 0) * Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
   window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  };
  go();
 };
 const loScroll = loFollowOk && leader.tab === tab ? leader.page_scroll || null : null;
 const loScrollSig = loScroll ? `${leaderEmail}|${loScroll.frac}|${loScroll.key}|${loScroll.off}` : null;
 const lastLoScrollRef = useRef(null);
 useEffect(() => {
  if (!loScrollSig) return;
  const prev = lastLoScrollRef.current;
  lastLoScrollRef.current = loScrollSig;
  if (prev === loScrollSig) return;
  // A borrower arriving mid-session keeps their own place until the LO
  // moves; clicking Follow jumps straight to where that person is.
  const fresh = prev === null || prev.split("|")[0] !== String(leaderEmail);
  if (fresh) return;   // catchUpTo already put me there
  // Right after a tab switch, let the new tab render (and its scroll-to-top run) first.
  const s = loScroll;
  setTimeout(() => scrollToPageAnchor(s), Date.now() - loTabJustMovedRef.current < 600 ? 200 : 0);
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [loScrollSig]);
 useEffect(() => {
  (async () => {
   // ── Borrower mode: load initialState directly, skip localStorage ──
   // View-only links come back from /api/share without state_data — read the
   // row directly (RLS: live share viewer) instead of falling through to the
   // LO's local-storage path and showing someone else's numbers.
   let borrowerStart = initialState;
   // The LO's verification locks for this scenario (from the row, else the
   // /api/share summary) so locked sections open read-only.
   let borrowerLocksStart = isBorrower ? (borrowerMode.scenarios?.find(x => x.id === activeScenarioId)?.locked_fields || null) : null;
   if (isBorrower && !borrowerStart && activeScenarioId) {
    try {
     const row = await fetchScenarioRow(activeScenarioId, borrowerMode.borrower?.id);
     borrowerStart = row?.state_data || null;
     if (row?.locked_fields) borrowerLocksStart = row.locked_fields;
    } catch { /* stays null */ }
   }
   // Every shared scenario is listed (de-duped display names, same index the
   // LO uses); the lockstep effect already set the list, so only fill it if
   // it's still empty — this runs async, after that effect (Christo 2026-10-12).
   // A borrower NEVER falls through to the localStorage path below.
   if (isBorrower) {
    const idx = cloudScenarioIndexRef.current;
    if (borrowerStart) loadState(borrowerStart);
    setScenarioList(prev => (prev && prev.length ? prev : idx.names));
    setScenarioName(idx.byId[activeScenarioId] || borrowerMode.scenarios?.find(x => x.id === activeScenarioId)?.name || "My Blueprint");
    if (activeScenarioId) {
     if (borrowerStart) sync.initSync(borrowerStart, borrowerLocksStart);
     // No readable state → no baseline. Don't let the first autosave write
     // the blank defaults on screen over the real row.
     else setServerSaidReadOnly(m => ({ ...m, [activeScenarioId]: true }));
    }
    setLoaded(true);
    try { if (window.__FRED_API_KEY__) { setFredApiKey(window.__FRED_API_KEY__); } } catch(e) {}
    return;
   }

   // Cloud LO mode: the sidebar list is hydrated from the client's cloud rows
   // (see the lockstep effect above), NOT this device's localStorage. Skip local
   // hydration so a stale per-browser list can't seed the sidebar.
   if (scenariosAreCloud) {
    setLoaded(true);
    try { if (window.__FRED_API_KEY__) { setFredApiKey(window.__FRED_API_KEY__); } } catch(e) {}
    return;
   }

   try {
    const listResult = await LS.list("scenario:");
    let names = listResult?.keys?.map(k => k.replace("scenario:", "")) || [];
    let activeName = "Scenario 1";
    try {
     const active = await LS.get("active-scenario");
     if (active?.value) activeName = active.value;
    } catch(e) {}
    // Purge resurrection artifacts: a tombstoned (deleted) name whose
    // "scenario:" key still exists is junk left by an interrupted delete —
    // remove it so it can't rejoin the list. EXCEPTION: the active scenario
    // is live by definition — un-tombstone it instead (heals devices where
    // the old bug tombstoned the scenario the user is actually working in).
    try {
     const tombs = new Set(JSON.parse(localStorage.getItem("bp_deleted_names") || "[]"));
     if (tombs.has(activeName)) {
      tombs.delete(activeName);
      localStorage.setItem("bp_deleted_names", JSON.stringify([...tombs]));
     }
     const junk = names.filter(n => tombs.has(n));
     for (const n of junk) { try { await LS.delete("scenario:" + n); } catch(e) {} }
     names = names.filter(n => !tombs.has(n));
    } catch(e) {}
    // Honor a saved manual order (sidebar drag-to-reorder). Listed names keep
    // their saved order; any new/unlisted names append at the end.
    try {
     const savedOrder = JSON.parse((await LS.get("scenario-list"))?.value || "null");
     if (Array.isArray(savedOrder) && savedOrder.length) {
      const inSaved = savedOrder.filter(n => names.includes(n));
      const extras = names.filter(n => !savedOrder.includes(n));
      names = [...inSaved, ...extras];
     }
    } catch(e) {}
    setScenarioList(names);
    setScenarioName(activeName);
    try {
     const saved = await LS.get("scenario:" + activeName);
     if (saved?.value) loadState(JSON.parse(saved.value));
    } catch(e) {}
    if (names.length === 0) {
     setScenarioList(["Scenario 1"]);
    }
   } catch(e) {
    setScenarioList(["Scenario 1"]);
   }
   setLoaded(true);
   // Load FRED API key from env variable only (set in main.jsx from Vite VITE_FRED_API_KEY)
   try { if (window.__FRED_API_KEY__) { setFredApiKey(window.__FRED_API_KEY__); } } catch(e) {}
  })();
 }, []);

 // ── Cloud mode: keep the sidebar Scenarios list in lockstep with the open
 //    client's cloud rows. This is what makes scenarios consistent across tabs
 //    and devices — the list is derived from the DB, not this browser's LS. ──
 // Share-link borrowers ride the same index (their rows come from /api/share,
 // already filtered of hidden ones) — Christo 2026-10-12.
 useEffect(() => {
  if (!scenariosAreCloud && !isBorrower) return;
  setScenarioList(cloudScenarioIndex.names);
  if (activeScenarioId && cloudScenarioIndex.byId[activeScenarioId]) {
   setScenarioName(cloudScenarioIndex.byId[activeScenarioId]);
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [scenariosAreCloud, isBorrower, cloudScenarioIndex, activeScenarioId]);

 // ── Live scenario tabs: a teammate adding / duplicating / renaming / deleting
 //    a scenario on this client used to need a refresh (Gina → Christo,
 //    2026-09-24). Refetch the list on INSERT/DELETE or a rename; plain
 //    autosaves (UPDATE with the same name) are ignored. Also catch up when
 //    the tab becomes visible, since realtime drops events while asleep. ──
 const borrowerScenariosRef = useRef(borrowerScenarios);
 useEffect(() => { borrowerScenariosRef.current = borrowerScenarios; }, [borrowerScenarios]);
 // A realtime UPDATE that leaves the sidebar as-is (same name, visibility and
 // order) is a plain autosave. Columns a payload lacks (pre-migration) match.
 const sameScenarioTab = (known, row) => known.name === row?.name
  && (row?.borrower_visibility === undefined || known.borrower_visibility === row.borrower_visibility)
  && (row?.sort_order === undefined || (known.sort_order ?? null) === (row.sort_order ?? null));
 useEffect(() => {
  const bid = scenariosAreCloud ? activeBorrower?.id : null;
  if (!bid) return;
  let timer = null, dead = false;
  const refresh = () => {
   clearTimeout(timer);
   timer = setTimeout(async () => {
    try {
     const scens = await apiFetchScenarios(bid);
     if (dead || !Array.isArray(scens)) return;
     const sig = (list) => list.map(x => `${x.id}:${x.name}:${x.borrower_visibility || ""}:${x.sort_order ?? ""}`).join("|");
     if (sig(scens) !== sig(borrowerScenariosRef.current || [])) setBorrowerScenarios(scens);
    } catch { /* next event or focus retries */ }
   }, 400);
  };
  const sub = subscribeToBorrowerScenarios(bid, (type, row) => {
   if (type === "UPDATE") {
    const known = (borrowerScenariosRef.current || []).find(x => x.id === row?.id);
    // Autosave, not a tab change. A teammate's Hide / View-only toggle does
    // count (it moves the sidebar icon), and so does a drag on another
    // device or by the borrower (sort_order, migration 025).
    if (known && sameScenarioTab(known, row)) return;
   }
   refresh();
  });
  const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
  document.addEventListener("visibilitychange", onVisible);
  return () => { dead = true; clearTimeout(timer); sub.unsubscribe(); document.removeEventListener("visibilitychange", onVisible); };
 }, [scenariosAreCloud, activeBorrower?.id]); // eslint-disable-line react-hooks/exhaustive-deps

 // ── Borrower: live scenario list (Christo 2026-10-12) ──
 // The LO can hide / show / lock a scenario mid-session. Refetch /api/share
 // (already filtered of hidden rows) when the tab comes back, on a realtime
 // change to any of this borrower's rows (RLS-scoped, so a row going hidden
 // may never arrive — hence also), and every 60s. Only touch state when the
 // id / name / visibility signature moved; rows without state_data in the
 // fresh payload (view-only links) keep the copy we already had.
 const borrowerListSig = (list) => (list || []).map(x => `${x.id}:${x.name}:${x.borrower_visibility || ""}:${x.sort_order ?? ""}`).join("|");
 const refreshBorrowerScenarios = async () => {
  if (!isBorrower || !borrowerMode.shareToken) return null;
  let shared = null;
  try { shared = await fetchSharedData(borrowerMode.shareToken); } catch { return null; }
  if (!Array.isArray(shared?.scenarios)) return null;
  const fresh = shared.scenarios;
  const prev = borrowerScenariosRef.current || [];
  if (borrowerListSig(fresh) === borrowerListSig(prev)) return fresh;
  const byId = new Map(prev.map(x => [x.id, x]));
  const merged = fresh.map(x => {
   const old = byId.get(x.id);
   return (!x.state_data && old?.state_data) ? { ...x, state_data: old.state_data } : x;
  });
  borrowerScenariosRef.current = merged;
  setBorrowerScenarios(merged);
  // Visibility moved — forget any 403 we were holding; a still-locked row
  // just answers 403 again on the next write.
  setServerSaidReadOnly({});
  const activeId = borrowerActiveIdRef.current;
  if (merged.length && !merged.some(x => x.id === activeId)) {
   // The open scenario was hidden (or none was open). It's no longer
   // writable, so don't save it on the way out.
   await borrowerOpenScenario(merged[0].id, { skipSave: true });
  }
  return merged;
 };
 const refreshBorrowerScenariosRef = useRef(refreshBorrowerScenarios);
 refreshBorrowerScenariosRef.current = refreshBorrowerScenarios;
 useEffect(() => {
  if (!isBorrower || !borrowerMode.shareToken) return;
  let timer = null, dead = false;
  const refresh = () => {
   clearTimeout(timer);
   timer = setTimeout(() => { if (!dead) refreshBorrowerScenariosRef.current(); }, 400);
  };
  const bid = borrowerMode.borrower?.id;
  const sub = bid ? subscribeToBorrowerScenarios(bid, (type, row) => {
   if (type === "UPDATE") {
    const known = (borrowerScenariosRef.current || []).find(x => x.id === row?.id);
    if (known && sameScenarioTab(known, row)) return; // autosave
   }
   refresh();
  }) : { unsubscribe: () => {} };
  const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
  document.addEventListener("visibilitychange", onVisible);
  const iv = setInterval(() => { if (document.visibilityState === "visible") refresh(); }, 60000);
  return () => { dead = true; clearTimeout(timer); clearInterval(iv); sub.unsubscribe(); document.removeEventListener("visibilitychange", onVisible); };
 }, [isBorrower, borrowerMode?.shareToken, borrowerMode?.borrower?.id]);

 // ── View-only enforcement on the content area (Christo 2026-10-12) ──
 // The shared primitives (Inp/TextInp/Sel/SearchSelect) read ReadOnlyContext.
 // This capture-phase guard is the backstop for raw <input>/<select>/
 // <textarea>/switches in the content files: typing, paste, drop, picking and
 // toggling are swallowed, and any change event that slips through never
 // reaches its handler (React then snaps the controlled value back). Buttons
 // are left alone so navigation keeps working. Settings (device prefs) and
 // Team (the share guest list isn't scenario data) stay usable. React capture
 // props, so portaled sheets inside the root are covered too.
 const roEnforced = scenarioReadOnly && tab !== "settings" && tab !== "team";
 const contentRootRef = useRef(null);
 const roGuard = React.useMemo(() => {
  if (!roEnforced) return {};
  const kindOf = (el) => {
   if (!el || el.closest?.("[data-ro-allow]")) return null;
   const tag = el.tagName;
   if (tag === "TEXTAREA") return "text";
   if (tag === "SELECT") return "pick";
   if (tag === "INPUT") {
    const ty = (el.type || "text").toLowerCase();
    if (["button", "submit", "reset", "image", "hidden", "search"].includes(ty)) return null;
    if (["checkbox", "radio", "range", "file", "color"].includes(ty)) return "pick";
    return "text";
   }
   if (el.isContentEditable) return "text";
   if (el.closest?.('[role="switch"],[role="radio"],[role="checkbox"]')) return "switch";
   return null;
  };
  const block = (e) => { e.preventDefault(); e.stopPropagation(); };
  const EDIT_KEYS = new Set(["Backspace", "Delete"]);
  const PICK_KEYS = new Set([" ", "Enter", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"]);
  return {
   onKeyDownCapture: (e) => {
    const k = kindOf(e.target);
    if (!k) return;
    if (k === "text") {
     const mod = e.ctrlKey || e.metaKey;
     if ((!mod && e.key && e.key.length === 1) || EDIT_KEYS.has(e.key) || (mod && /^[xvzy]$/i.test(e.key || ""))) block(e);
    } else if (k === "pick") { if (PICK_KEYS.has(e.key)) block(e); }
    else if (e.key === " " || e.key === "Enter") block(e);
   },
   onBeforeInputCapture: (e) => { if (kindOf(e.target) === "text") block(e); },
   onPasteCapture: (e) => { if (kindOf(e.target) === "text") block(e); },
   onCutCapture: (e) => { if (kindOf(e.target) === "text") block(e); },
   onDropCapture: (e) => { if (kindOf(e.target) === "text") block(e); },
   onMouseDownCapture: (e) => { const k = kindOf(e.target); if (k === "pick" || k === "switch") e.preventDefault(); },
   onClickCapture: (e) => {
    const k = kindOf(e.target);
    if (k === "switch" || (k === "pick" && e.target.tagName === "INPUT" && /^(checkbox|radio)$/i.test(e.target.type || ""))) block(e);
   },
   onChangeCapture: (e) => { if (kindOf(e.target)) e.stopPropagation(); },
   onInputCapture: (e) => { if (kindOf(e.target)) e.stopPropagation(); },
  };
 }, [roEnforced]);
 // Native beforeinput as well: mobile keyboards (IME, autocorrect, dictation)
 // often report key "Unidentified", so keydown alone misses them.
 useEffect(() => {
  const root = contentRootRef.current;
  if (!roEnforced || !root) return;
  const onBefore = (e) => {
   const el = e.target;
   if (el?.closest?.("[data-ro-allow]")) return;
   if (el?.tagName === "TEXTAREA" || el?.isContentEditable || (el?.tagName === "INPUT" && !/^(button|submit|reset|image|hidden|search|checkbox|radio|range|file|color)$/i.test(el.type || "text"))) {
    if (e.cancelable) e.preventDefault();
   }
  };
  root.addEventListener("beforeinput", onBefore, true);
  return () => root.removeEventListener("beforeinput", onBefore, true);
 }, [roEnforced, borrowerListEmpty, appMode]);

 // The share-sync PATCH came back 403: the LO locked this scenario (or the
 // link) after we loaded it. Lock the UI for it and show the server's copy —
 // the borrower's unsaved edits can't land anyway.
 onSyncReadOnlyRef.current = async (info) => {
  const id = info?.scenarioId || borrowerActiveIdRef.current;
  if (!isBorrower || !id) return;
  setServerSaidReadOnly(m => (m[id] ? m : { ...m, [id]: true }));
  if (info?.borrower_visibility) {
   setBorrowerScenarios(prev => prev.map(x => x.id === id ? { ...x, borrower_visibility: info.borrower_visibility } : x));
  }
  const row = await fetchScenarioRow(id, borrowerMode.borrower?.id).catch(() => null);
  if (row?.state_data && borrowerActiveIdRef.current === id) {
   loadState(row.state_data);
   sync.initSync(row.state_data, row.locked_fields || null);
  }
  // Hidden rather than locked? The refresh moves the borrower off it.
  refreshBorrowerScenariosRef.current();
 };

 // ── Recently touched Blueprints, by ANYONE (Christo 2026-09-24) ──
 // Recents used to be this device's open history only, so a Blueprint the
 // borrower (or Gina, or Christo on another device) edited never surfaced.
 // The Ops dashboard route returns the 100 most recently updated scenarios
 // (updated_at bumps on every save, including share-link borrower edits;
 // last_opened_at on LO opens). Per client, the newest of those is its
 // "last touched" time: it feeds the sidebar Recents and the Pipeline sort.
 const borrowerListRef = useRef([]);
 useEffect(() => { borrowerListRef.current = borrowerList; }, [borrowerList]);
 const [blueprintTouch, setBlueprintTouch] = useState({}); // borrowerId → ms
 const [serverRecents, setServerRecents] = useState([]);   // shelf-shaped entries
 const touchMapFrom = (recent) => {
  const m = {};
  for (const sc of (Array.isArray(recent) ? recent : [])) {
   const t = Math.max(Date.parse(sc.updated_at || "") || 0, Date.parse(sc.last_opened_at || "") || 0);
   if (sc.borrower_id && t > (m[sc.borrower_id] || 0)) m[sc.borrower_id] = t;
  }
  return m;
 };
 const applyRecentScenarios = (recent, borrowers = []) => {
  const m = touchMapFrom(recent);
  setBlueprintTouch(m);
  const byId = {};
  for (const b of borrowers) byId[b.id] = b;
  const seen = new Set();
  const entries = [];
  for (const sc of (Array.isArray(recent) ? recent : [])) {
   const id = sc.borrower_id;
   if (!id || seen.has(id)) continue;
   seen.add(id);
   const b = byId[id] || { id, ...(sc.borrower || {}) };
   if (!b.name && !b.email) continue;
   entries.push({ borrowerId: id, borrowerName: formatLastFirst(b), status: b.status || sc.borrower?.status || '', ts: m[id] || 0 });
  }
  setServerRecents(entries.sort((a, b) => b.ts - a.ts).slice(0, 15));
 };
 // Keep it fresh: someone else's edit should show up without a reload.
 useEffect(() => {
  if (!isCloud || isBorrower) return;
  let stop = false;
  const refresh = () => fetchRecentScenarios().then((r) => { if (!stop) applyRecentScenarios(r, borrowerListRef.current || []); }).catch(() => {});
  const iv = setInterval(refresh, 90000);
  const onFocus = () => { if (document.visibilityState !== "hidden") refresh(); };
  window.addEventListener("focus", onFocus);
  document.addEventListener("visibilitychange", onFocus);
  return () => { stop = true; clearInterval(iv); window.removeEventListener("focus", onFocus); document.removeEventListener("visibilitychange", onFocus); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [isCloud, isBorrower]);

 // Sidebar Recents = server "last touched" (anyone's edits) ∪ this device's
 // open history, newest first, pinned clients excluded (they sit above).
 const mergedRecents = React.useMemo(() => {
  const pinnedIds = new Set(pinnedBlueprints.map((e) => e.borrowerId));
  const best = new Map();
  for (const e of [...recentBlueprints, ...serverRecents]) {
   if (pinnedIds.has(e.borrowerId)) continue;
   const prev = best.get(e.borrowerId);
   if (!prev || (e.ts || 0) > (prev.ts || 0)) best.set(e.borrowerId, { ...prev, ...e, status: e.status || prev?.status || '' });
  }
  return [...best.values()].sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 15);
 }, [recentBlueprints, serverRecents, pinnedBlueprints]);

 // ── Load borrower list from Supabase when authenticated ──
 // Ordered by most-recent BLUEPRINT activity (Christo 7.24): the server's
 // borrower order only tracks borrower-row edits, so we pull the recent
 // scenarios and float each client to their newest scenario's
 // updated_at / last_opened_at. Clients with no recent scenario keep the
 // server order (updated_at desc) via the stable index tiebreak.
 useEffect(() => {
  if (!isCloud) return;
  let cancelled = false;
  (async () => {
   setBorrowerLoading(true);
   try {
    const [list, recent] = await Promise.all([
     fetchBorrowers({ status: 'active' }),
     fetchRecentScenarios().catch(() => []),
    ]);
    if (cancelled) return;
    const rows = Array.isArray(list) ? list : [];
    const lastUsed = touchMapFrom(recent);
    applyRecentScenarios(recent, rows);
    const sorted = rows
     .map((b, i) => [b, lastUsed[b.id] || 0, i])
     .sort((a, b) => (b[1] - a[1]) || (a[2] - b[2]))
     .map((x) => x[0]);
    setBorrowerList(sorted);
   } catch (e) {
    console.warn('[Blueprint] Failed to load borrowers:', e.message);
   } finally {
    if (!cancelled) setBorrowerLoading(false);
   }
  })();
  return () => { cancelled = true; };
 }, [isCloud]);

 // ── Build calc_summary from the current state (called on save) ──
 // Shared builder (lib/calcSummary.js) so every save path writes the same shape.
 const buildCalcSummary = useCallback(() => buildCalcSummaryFromState({
  salesPrice, downPct, rate, term, loanType, incomes, otherIncome, otherIncome2,
  debts, creditScore, loanPurpose, city, propertyState, borrowerName,
 }), [salesPrice, downPct, rate, term, loanType, incomes, otherIncome, otherIncome2, debts, creditScore, loanPurpose, city, propertyState, borrowerName]);

 // ── Supabase write-through: save scenario to cloud ──
 const saveToCloud = useCallback(async (stateData, scenarioId) => {
  if (!isCloud || !activeBorrower) return;
  setCloudSyncStatus('saving');
  try {
   const summary = buildCalcSummary();
   if (scenarioId) {
    // Update the active row's STATE only. Never write `name` here: the sidebar
    // display name may carry a "(2)" de-dupe suffix, and renames are explicit
    // (renameScenario). Writing it back would corrupt the stored name.
    // Register the write with live sync BEFORE sending so its realtime echo is
    // recognized as ours; roll back if the save fails.
    const undoNote = sync.noteLocalWrite(stateData);
    try { await apiUpdateScenario({ id: scenarioId, state_data: stateData, calc_summary: summary }); }
    catch (e) { undoNote(); throw e; }
    // Keep the in-memory cloud row's state fresh so Compare + switch-back are
    // accurate without a refetch.
    setBorrowerScenarios(prev => prev.map(s => s.id === scenarioId ? { ...s, state_data: stateData, calc_summary: summary } : s));
   } else {
    // No active cloud row → do NOT auto-create. Auto-creation on save is exactly
    // what spawned the duplicate/clobbered rows. Scenarios are created
    // explicitly (openClient / onAutoCreateScenario / createScenario). Skip.
    setCloudSyncStatus('');
    return;
   }
   setCloudSyncStatus('saved');
   setTimeout(() => setCloudSyncStatus(''), 2000);
  } catch (e) {
   console.warn('[Blueprint] Cloud save failed:', e.message);
   setCloudSyncStatus('error');
   setTimeout(() => setCloudSyncStatus(''), 3000);
  }
 }, [isCloud, activeBorrower, buildCalcSummary, scenarioName, isRefi]);

 const saveTimer = useRef(null);
 // The debounced save waiting to run. Flushed when the page is hidden or
 // closed — an edit made in the last 1.5s before a reload or app switch was
 // lost (QA 2026-10-27).
 const pendingSaveRef = useRef(null);
 useEffect(() => {
  const flush = () => {
   if (!pendingSaveRef.current) return;
   if (saveTimer.current) clearTimeout(saveTimer.current);
   pendingSaveRef.current();
  };
  const onVis = () => { if (document.visibilityState === "hidden") flush(); };
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", onVis);
  return () => { window.removeEventListener("pagehide", flush); document.removeEventListener("visibilitychange", onVis); };
 }, []);
 // index.css keys the Plaid brand's rainbow-edged buttons off data-brand.
 useEffect(() => { document.documentElement.dataset.brand = brand; }, [brand]);
 // Set status bar / theme-color meta tag and index.css's data-theme to match theme
 useEffect(() => {
  if (darkMode) document.documentElement.dataset.theme = 'dark';
  else delete document.documentElement.dataset.theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  // Every app has the navy top bar in light mode (Blueprint's UnifiedHeader;
  // PricePoint and Markets' phone header since 2026-12-02).
  const barColor = darkMode ? '#0a1120' : navyChrome ? '#0B2545' : '#f4f9fc';
  if (meta) meta.setAttribute('content', barColor);
  else {
   const newMeta = document.createElement('meta');
   newMeta.name = 'theme-color';
   newMeta.content = barColor;
   document.head.appendChild(newMeta);
  }
 }, [darkMode, appMode]);
 // Pinch-zoom stays ON (Christo 2026-10-27: much of the phone type is ≤11px).
 // iOS gets maximum-scale=1 only: Safari still lets people pinch, but it stops
 // the auto-zoom when a <16px input is focused. Android/desktop get no limits.
 useEffect(() => {
  let vp = document.querySelector('meta[name="viewport"]');
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const content = `width=device-width, initial-scale=1${isIOS ? ", maximum-scale=1" : ""}, viewport-fit=cover`;
  if (vp) vp.setAttribute('content', content);
  else { vp = document.createElement('meta'); vp.name = 'viewport'; vp.content = content; document.head.appendChild(vp); }
 }, []);
 // ── Undo / redo: Cmd/Ctrl+Z, Shift+Cmd+Z or Ctrl+Y (Christo 2026-10-13) ──
 // Each burst of edits (700ms quiet) is one step, kept as a field diff, so
 // undo reverts only what THIS person changed: a co-editor's change arriving
 // over live sync becomes the new baseline, never one of my undo steps.
 // History is per scenario and per session; switching scenarios starts fresh.
 const undoRef = useRef({ past: [], future: [], last: null, key: null, timer: null, skipNext: false, commit: null });
 const undoKeyRef = useRef(null);
 undoKeyRef.current = activeScenarioId || `local:${scenarioName}`;
 const [undoToast, setUndoToast] = useState(null);
 const undoToastTimer = useRef(null);
 const flashUndoToast = (msg) => { setUndoToast(msg); clearTimeout(undoToastTimer.current); undoToastTimer.current = setTimeout(() => setUndoToast(null), 2800); };
 const commitUndoPoint = () => {
  const u = undoRef.current;
  clearTimeout(u.timer); u.timer = null;
  const cur = getStateRef.current ? getStateRef.current() : null;
  if (!cur) return;
  if (u.key !== undoKeyRef.current) { u.key = undoKeyRef.current; u.past = []; u.future = []; u.last = cur; u.skipNext = false; return; }
  if (!u.last || u.skipNext) { u.last = cur; u.skipNext = false; return; }
  const keys = changedKeys(u.last, cur).filter(k => k !== "darkMode" && k !== "themeMode");
  if (keys.length) {
   const step = {};
   for (const k of keys) step[k] = { old: u.last[k], new: cur[k] };
   u.past.push(step);
   if (u.past.length > 100) u.past.shift();
   u.future = [];
  }
  u.last = cur;
 };
 undoRef.current.commit = commitUndoPoint;
 const UNDO_NAMES = { salesPrice: "purchase price", downPct: "down payment", rate: "rate", term: "term", loanType: "loan type", propType: "property type", loanPurpose: "occupancy", incomes: "income", debts: "debts", assets: "assets", creditScore: "credit score", annualIns: "insurance", hoa: "HOA", includeEscrow: "escrow", escrowInsWaived: "escrow", city: "city", propertyState: "state", propertyZip: "ZIP", discountPts: "points", sellerCredit: "seller credit", realtorCredit: "realtor credit", isRefi: "transaction type" };
 const undoName = (k) => UNDO_NAMES[k] || k.replace(/([A-Z])/g, " $1").toLowerCase().trim();
 const applyUndo = (dir) => {
  commitUndoPoint();
  const u = undoRef.current;
  const step = (dir === "undo" ? u.past : u.future).pop();
  if (!step) { flashUndoToast(dir === "undo" ? "Nothing to undo" : "Nothing to redo"); return; }
  (dir === "undo" ? u.future : u.past).push(step);
  const cur = getStateRef.current();
  const patch = {};
  for (const [k, d] of Object.entries(step)) patch[k] = dir === "undo" ? d.old : d.new;
  u.skipNext = true;
  sync.noteUserInput?.();
  loadState({ ...cur, ...patch });
  const names = [...new Set(Object.keys(step).map(undoName))];
  const what = names.length > 2 ? `${names.length} changes` : names.join(" and ");
  flashUndoToast(`${dir === "undo" ? "Undid" : "Redid"} ${what}`);
 };
 const applyUndoRef = useRef(applyUndo);
 applyUndoRef.current = applyUndo;
 const undoGateRef = useRef(false);
 undoGateRef.current = appMode === "blueprint" && !roEnforced;
 useEffect(() => {
  const onKey = (e) => {
   if (!(e.metaKey || e.ctrlKey) || e.altKey) return;
   const k = (e.key || "").toLowerCase();
   const isUndo = k === "z" && !e.shiftKey;
   const isRedo = (k === "z" && e.shiftKey) || (k === "y" && e.ctrlKey && !e.metaKey);
   if ((!isUndo && !isRedo) || !undoGateRef.current) return;
   // Free-text boxes (notes) keep the browser's own text undo.
   const t = e.target;
   if (t?.tagName === "TEXTAREA" || t?.isContentEditable) return;
   e.preventDefault();
   // Blur first so a field mid-edit commits; the step lands, then undo.
   const a = document.activeElement;
   if (a && a !== document.body && typeof a.blur === "function") a.blur();
   setTimeout(() => applyUndoRef.current(isUndo ? "undo" : "redo"), 60);
  };
  window.addEventListener("keydown", onKey);
  return () => window.removeEventListener("keydown", onKey);
 }, []);

 // ── Version history (migration 024, Christo 2026-10-13) ──
 // Cloud scenarios only (an LO's client, or a share-link borrower): open the
 // sheet for a scenario (switching to it first), restore a version (the
 // current numbers are saved as "Before restore" first), open one as a copy,
 // or (LO) bring back a deleted scenario.
 const versionsAvailable = scenariosAreCloud || isBorrower;
 const [versionSheet, setVersionSheet] = useState(null); // { id, name }
 const openVersionHistory = async (name) => {
  if (!versionsAvailable) return;
  const row = cloudRowForName(name);
  if (!row) return;
  if (row.id !== activeScenarioId) await switchScenario(name);
  setVersionSheet({ id: row.id, name });
 };
 const flushActiveScenario = async () => {
  if (isBorrower) { await sync.flush(); return; }
  if (scenariosAreCloud && activeScenarioId) {
   if (supabaseSaveTimer.current) clearTimeout(supabaseSaveTimer.current);
   try { await saveToCloud(getState(), activeScenarioId); } catch { /* the restore still applies */ }
  }
 };
 const restoreVersion = async (v) => {
  const id = activeScenarioId;
  if (!id || !v?.state_data || v.scenario_id !== id) return;
  await flushActiveScenario();
  await saveScenarioVersion(id, "Before restore");
  commitUndoPoint();
  sync.noteUserInput?.();
  loadState({ ...getState(), ...v.state_data });
  flashUndoToast(`Restored the version from ${whenLabel(v.as_of || v.created_at)}`);
 };
 const openVersionCopy = async (v) => {
  if (!v?.state_data) return;
  const name = `${v.name || versionSheet?.name || scenarioName} (${whenLabel(v.as_of || v.created_at)})`;
  if (isBorrower) {
   const nid = await borrowerCreateScenario(name, v.state_data, v.type);
   if (nid) { await borrowerOpenScenario(nid); flashUndoToast(`Opened a copy: ${name}`); }
   return;
  }
  if (!scenariosAreCloud || !activeBorrower) return;
  await flushActiveScenario();
  try {
   const created = await apiCreateScenario({ borrower_id: activeBorrower.id, name, type: v.type || 'purchase', status: 'draft', created_by: 'lo', state_data: v.state_data, calc_summary: {}, ...nextSortOrderField() });
   const row = Array.isArray(created) ? created[0] : created;
   if (!row?.id) return;
   setBorrowerScenarios(prev => [...prev, row]);
   loadState(v.state_data); setActiveScenarioId(row.id); setScenarioName(name); sync.initSync(v.state_data, null);
   flashUndoToast(`Opened a copy: ${name}`);
  } catch (e) { console.warn('[Blueprint] Open version as copy failed:', e.message); setCloudSyncStatus('error'); setTimeout(() => setCloudSyncStatus(''), 3000); }
 };
 const recoverDeletedScenario = async (v) => {
  if (!scenariosAreCloud || isBorrower || !activeBorrower || !v?.state_data) return;
  const existing = new Set(borrowerScenarios.map(x => x.name || 'Scenario 1'));
  let name = v.name || 'Restored scenario';
  if (existing.has(name)) name = `${name} (restored)`;
  try {
   const created = await apiCreateScenario({ borrower_id: activeBorrower.id, name, type: v.type || 'purchase', status: 'draft', created_by: 'lo', state_data: v.state_data, calc_summary: {}, ...nextSortOrderField() });
   const row = Array.isArray(created) ? created[0] : created;
   if (row?.id) { setBorrowerScenarios(prev => [...prev, row]); flashUndoToast(`Brought back ${name}`); }
  } catch (e) { console.warn('[Blueprint] Recover deleted scenario failed:', e.message); setCloudSyncStatus('error'); setTimeout(() => setCloudSyncStatus(''), 3000); }
 };

 useEffect(() => {
  if (!loaded) return;
  clearTimeout(undoRef.current.timer);
  undoRef.current.timer = setTimeout(commitUndoPoint, 700);
  if (saveTimer.current) clearTimeout(saveTimer.current);
  const runSave = async () => {
   pendingSaveRef.current = null;
   setSaving(true);
   const stateData = getState();
   // ── Borrower mode: skip localStorage, only sync via Realtime ──
   if (!isBorrower) {
    // Cloud mode persists through Supabase (below); writing a "scenario:<name>"
    // localStorage copy here is what re-forked the local and cloud lists, so
    // skip it. Local (signed-out) mode still snapshots to localStorage.
    if (!scenariosAreCloud) {
     try {
      await LS.set("scenario:" + scenarioName, JSON.stringify(stateData));
      await LS.set("active-scenario", scenarioName);
     } catch(e) {}
    }
    // ── Write-through to Supabase when authenticated + borrower selected ──
    // Skipped when the DB already holds this state, or when the change on
    // screen is only the knock-on of a change that came IN from the other
    // person (derived fees recomputing) — writing either back ping-pongs.
    if (isCloud && activeBorrower && activeScenarioId && sync.shouldWrite(stateData)) {
     if (supabaseSaveTimer.current) clearTimeout(supabaseSaveTimer.current);
     supabaseSaveTimer.current = setTimeout(() => saveToCloud(stateData, activeScenarioId), 500);
    }
    // ── Track this client as recently edited (left-panel switcher) ──
    if (isCloud && activeBorrower) {
     recordRecentBlueprint(makeClientEntry(activeBorrower));
    }
    // ── Self-owned cloud sync (signed-in homebuyer, opt-in) ──
    // No-op unless the user signed in AND turned sync on. A flyer listing
    // opened this session stays on the device (nothing from a ?listing= link
    // is written to any cloud account).
    if (!listingScenarios.includes(scenarioName)) selfSync.schedulePush();
   }
   // ── Real-time sync (borrower pushes via the share endpoint; the LO's write
   // is saveToCloud above — calling this for the LO too double-wrote) ──
   if (isBorrower) sync.scheduleSync();
   setTimeout(() => setSaving(false), 600);
  };
  pendingSaveRef.current = runSave;
  saveTimer.current = setTimeout(runSave, 1500);
  return () => { if (saveTimer.current) clearTimeout(saveTimer.current); pendingSaveRef.current = null; };
 }, [salesPrice, downPct, loanLock, rate, rateCustom, rateAdjs, term, loanType, nonQm, vaUsage, propType, loanPurpose, city, propertyState, hoa, annualIns, includeEscrow, escrowInsWaived, subjectRentalIncome, rentMode, unitRents, occupiedUnits,
  propTaxMode, taxBaseRateOverride, fixedAssessments, taxExemptionOverride, taxRateLocked, taxExemptionLocked,
  transferTaxCity, discountPts, buydownType, buydownPaidBy, adminFee, lenderWireFee, underwritingFee, processingFee, appraisalFee, creditReportFee, floodCertFee, mersFee, taxServiceFee, titleInsurance, titleSearch, settlementFee, escrowFee, courierFee, loanTieInFee, notaryFee, envProtectionLien, recordingFee, lenderCredit, sellerCredit, sellerCreditPct, realtorCredit, emd, emdPct, emdPaid, emdLocked, emdFlat,
  ownersTitleIns, homeWarranty, hoaTransferFee, buyerPaysComm, buyerCommPct, sellerTaxBasis, sideNotes, flip, aio, saleAfter,
  prepaidDays, coeDays, debts, married, taxState, appreciationRate, taxIncomeOverride, sellPrice, sellMortgagePayoff,
  sellCommission, sellTransferTaxCity, sellEscrow, sellTitle, sellOther, sellSellerCredit, sellSellerCreditPct,
  sellProration, sellCostBasis, sellImprovements, sellPrimaryRes, sellYearsOwned,
  incomes, otherIncome, otherIncome2, otherIncomeItems, assets, creditScore, creditScoreFrom, creditReport, extraPayment, payExtra, maxDtiOverrides,
  hasSellProperty, ownsProperties, isRefi, firstTimeBuyer, loanOfficer, loEmail, loPhone, loNmls, companyName, companyNmls, borrowerName, realtorName, reos,
  propertyAddress, propertyTBD, propertyZip, propertyCounty, addressMode, addressInput,
  refiCurrentRate, refiCurrentBalance, refiCurrentPayment, refiCurPrinOverride, refiCurIntOverride, refiRemainingMonths, refiCashOut,
  refiCurrentEscrow, refiCurrentMI, refiCurrentLoanType, refiHomeValue, refiOriginalAmount, refiOriginalTerm, refiPurpose,
  refiClosedDate, refiExtraPaid, refiAnnualTax, refiTaxAssessedMode, refiAnnualIns, refiCurEscrowTax, refiCurEscrowIns, refiNewEscrowTax, refiNewEscrowIns, refiEscrowBalance, refiSkipMonths, refiNewLoanAmtOverride, insEffectiveDate, refiCurrentRateType, refiArmStartRate, refiArmAdjustedDate, refiArmCaps, refiLastPaymentDate, refiClosingPmtOverride, borrowerEmail,
  // These were missing from the autosave deps — a lien-only (or statement/
  // maturity-only) edit never triggered a save until some other field moved.
  refiHasStatement, refiHunterKey, refiCurrentMIEstimated, refiEscrowMode, refiEscrowCombined, refiEscrowCombinedPeriod,
  refiSecondLien, refiSecondKind, refiSecondBalance, refiSecondRate, refiSecondPlan, refiSecondPmtOverride,
  refiThirdLien, refiThirdKind, refiThirdBalance, refiThirdRate, refiThirdPlan, refiThirdPmtOverride,
  refiModified, refiPrepayPenalty, refiExtraCadence, refiExtraOnceDate, refiEscrowUnsure,
  refiHasMaturity, refiMaturityDate, refiPayoffFees, refiPayoffDebts, refiPdfHousehold, showRefi3, debtFree,
  darkMode, loaded, scenarioName]);

 // ── Blueprint switcher (left panel): client callbacks + open helper ──
 const borrowerPickerCallbacks = {
  onSelect: async (b) => {
   if (!b) { setActiveBorrower(null); setActiveScenarioId(null); setBorrowerScenarios([]); return; }
   setActiveBorrower(b); setActiveScenarioId(null); setBorrowerScenariosLoading(true);
   try { const scens = await apiFetchScenarios(b.id); setBorrowerScenarios(scens || []); }
   catch (err) { console.warn('[Blueprint] Failed to load scenarios:', err.message); setBorrowerScenarios([]); }
   setBorrowerScenariosLoading(false);
  },
  onSelectScenario: (scenario) => {
   if (scenario.state_data) loadState(scenario.state_data);
   setActiveScenarioId(scenario.id);
   setScenarioName(scenario.name || 'Scenario 1');
   sync.initSync(scenario.state_data, scenario.locked_fields);
   if (activeBorrower) recordRecentBlueprint(makeClientEntry(activeBorrower));
  },
  onAutoCreateScenario: async (borrower) => {
   try {
    let prefillState = {};
    try { const r = await fetchBorrowerPrefill(borrower.id); if (r?.prefill) prefillState = r.prefill; } catch {}
    // A new blueprint starts from blank defaults + any Ops prefill — never from
    // whatever scenario happened to be open. Before this, a no-prefill create
    // skipped loadState entirely, so the previous client's numbers stayed on
    // screen and the autosave cloned them into the new file (Christo
    // 2026-08-25: new client opened with Mathias Masem's whole blueprint).
    const freshState = { ...blankStateRef.current, ...prefillState };
    // No prefilled rate → leave the key off so the rate lock stays open and
    // live rates can populate the new file (same rule loadState applies).
    if (prefillState.rate === undefined) delete freshState.rate;
    const newScenario = await apiCreateScenario({ borrower_id: borrower.id, name: 'Scenario 1', type: 'purchase', state_data: freshState, calc_summary: {} });
    const s = Array.isArray(newScenario) ? newScenario[0] : newScenario;
    if (s?.id) { loadState(freshState); setActiveScenarioId(s.id); setScenarioName(s.name || 'Scenario 1'); sync.initSync(freshState, null); setBorrowerScenarios([s]); recordRecentBlueprint(makeClientEntry(borrower)); }
   } catch (err) { console.warn('[Blueprint] Failed to auto-create scenario:', err.message); }
  },
  onImportArive: (prefillQuery) => {
   setImportArivePrefill(prefillQuery || "");
   setImportAriveOpen(true);
  },
  // Search-result click → open the client's most-recent loan directly (same
  // path the sidebar recents use), skipping the scenario-picker step.
  onOpenClient: (b) => { if (b) openClient(makeClientEntry(b)); },
 };

 // Rename the active client (borrower) record. Optimistic local update, then the
 // Ops API write; on failure we roll back. The header, Borrower Name field, and
 // downstream PDFs/emails follow activeBorrower via the name-sync effect, and we
 // refresh the recent-shelf entry so its label updates too. (2026-07-08)
 const handleRenameClient = async (newName) => {
  const name = (newName || '').trim();
  if (!isCloud || isBorrower || !activeBorrower?.id || !name || name === activeBorrower.name) return;
  const prevName = activeBorrower.name;
  const updated = { ...activeBorrower, name };
  setActiveBorrower(updated);
  setBorrowerList(prev => prev.map(b => b.id === activeBorrower.id ? { ...b, name } : b));
  try {
   await updateBorrower({ id: activeBorrower.id, name });
   try { recordRecentBlueprint(makeClientEntry(updated)); } catch(e) {}
  } catch (e) {
   console.warn('[Blueprint] Rename client failed:', e.message);
   setActiveBorrower(prev => prev ? { ...prev, name: prevName } : prev);
   setBorrowerList(prev => prev.map(b => b.id === activeBorrower.id ? { ...b, name: prevName } : b));
   setCloudSyncStatus('error'); setTimeout(() => setCloudSyncStatus(''), 3000);
  }
 };

 // The client's own email and phone, from the Team tab's Borrower card (Chris
 // 2026-12-03: a client made without an email had no place to add one). The
 // email is the client's sign-in to their Blueprint, so one already on another
 // client is refused rather than shared. Returns an error message or "".
 const handleUpdateClientContact = async ({ email, phone }) => {
  if (!isCloud || isBorrower || !activeBorrower?.id) return "";
  const patch = {};
  if (email !== undefined) {
   const e = String(email || '').trim();
   if (!e || e.toLowerCase() === String(activeBorrower.email || '').toLowerCase()) { /* nothing to change */ }
   else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return "That doesn't look like an email address.";
   else {
    try {
     const found = await findBorrowersByEmail(e);
     const other = (Array.isArray(found) ? found : []).find(b => b.id !== activeBorrower.id);
     if (other) return `${other.name || 'Another client'} already uses this email.`;
    } catch { /* the lookup failing shouldn't block the save */ }
    patch.email = e;
   }
  }
  if (phone !== undefined) {
   const ph = String(phone || '').trim();
   if (ph !== String(activeBorrower.phone || '').trim()) patch.phone = ph;
  }
  if (!Object.keys(patch).length) return "";
  const prev = { email: activeBorrower.email, phone: activeBorrower.phone };
  const updated = { ...activeBorrower, ...patch };
  setActiveBorrower(updated);
  setBorrowerList(list => list.map(b => b.id === activeBorrower.id ? { ...b, ...patch } : b));
  try {
   await updateBorrower({ id: activeBorrower.id, ...patch });
   try { recordRecentBlueprint(makeClientEntry(updated)); } catch(e) {}
   return "";
  } catch (e) {
   console.warn('[Blueprint] Client contact update failed:', e.message);
   setActiveBorrower(p => p ? { ...p, ...prev } : p);
   setBorrowerList(list => list.map(b => b.id === activeBorrower.id ? { ...b, ...prev } : b));
   return "Couldn't save. Try again.";
  }
 };

 // Permanently delete the active client (borrower) and ALL their blueprints. The
 // Ops DELETE endpoint cascades to scenarios, so one call removes everything.
 // Two-step confirm lives in Settings → Danger Zone. Irreversible. (2026-07-08)
 const handleDeleteClient = async () => {
  if (!scenariosAreCloud || !activeBorrower?.id) return;
  const id = activeBorrower.id;
  setDeletingClient(true);
  try {
   await deleteBorrower(id);
   // Local cleanup: drop from the list + recent shelf, clear the open file.
   setBorrowerList(prev => prev.filter(b => b.id !== id));
   try { removeBlueprintEntry?.(id); } catch(e) {}
   // Don't let the refresh-restore reopen a deleted client.
   try { const saved = JSON.parse(localStorage.getItem('bp_last_client') || 'null'); if (String(saved?.borrowerId) === String(id)) localStorage.removeItem('bp_last_client'); } catch { /* ignore */ }
   setActiveBorrower(null);
   setActiveScenarioId(null);
   setBorrowerScenarios([]);
   setScenarioList([]);
   // Clear the deleted client's name and numbers off the page too (they
   // stayed in the form until a refresh, Chris 2026-11-29). No rate key, so
   // live rates fill the blank file (same rule as a new client).
   const blank = { ...blankStateRef.current };
   delete blank.rate;
   loadState(blank);
   setScenarioName('Scenario 1');
   setDeleteClientStep(0);
   setTab('overview');
  } catch (e) {
   console.warn('[Blueprint] Delete client failed:', e.message);
   setCloudSyncStatus('error'); setTimeout(() => setCloudSyncStatus(''), 3000);
  }
  setDeletingClient(false);
 };

 // ── Import a client from an existing Arive file ──
 // Shared creation core — used by BOTH the sidebar "Import from Arive" modal
 // and the Pipeline tab's per-row Import (2026-07-18). Creates (or dedupes
 // onto) the borrower, merges the file's deal team (existing roster entries
 // win), links the co-borrower email, and adds a fresh scenario prefilled
 // from the loan. Re-importing the same file later just adds another scenario
 // with current numbers — nothing is overwritten. Returns
 // { borrower, scenario, label } and does NOT navigate — callers decide.
 // Turn a FUNDED Arive file into a refi scenario (Ops "Refi in Blueprint"
 // button, Christo 2026-07-22). The Arive prefill describes the loan as it was
 // originated — for a closed purchase that is a PURCHASE shape (salesPrice /
 // downPct / rate / term). A refi treats that same loan as the loan being paid
 // off, so everything shifts one slot: origination terms become the refi*
 // "current loan" fields, and the new loan starts at a default quote.
 const REFI_DEFAULT_RATE_DROP = 0.5; // pts below the closed rate — a starting point, not a quote
 const toRefiPrefill = (p, loanMeta = {}) => {
  const currentRate = Number(p.refiCurrentRate ?? p.rate) || 0;
  const currentTerm = Number(p.term) || 30;
  const salesPrice = Number(p.salesPrice) || 0;
  const downPct = Number(p.downPct) || 0;
  // Original note amount: an Arive refi file already carries a balance; a
  // purchase file only carries price + down, so derive it.
  const originalAmount = Number(p.refiCurrentBalance) > 0
   ? Number(p.refiCurrentBalance)
   : Math.round(salesPrice * (1 - downPct / 100));
  // Today's value. We have no AVM here, so the purchase price is the honest
  // starting point — the LO overwrites Home Value with an actual estimate.
  const homeValue = Number(p.refiHomeValue) > 0 ? Number(p.refiHomeValue) : salesPrice;
  const currentMi = estimateCurrentMi({ loanType: p.loanType || 'Conventional', originalAmount, homeValue, creditScore: p.creditScore });
  // The purchase file's answers describe the borrower at application time.
  // First-time buyer and investor numbers are purchase-only questions, and
  // "owned another home then" says nothing about owning one now (it may have
  // been sold), so those stay open. The file's escrow answer becomes the
  // CURRENT loan's escrow; the new loan's falls back to it in loadState.
  const { firstTimeBuyer: _f, ownsProperties: _o, showInvestor: _i, escrowInsWaived: _w, loanLock: _l, ...rest } = p;
  const escrowAnswer = typeof p.includeEscrow === 'boolean'
   ? { refiCurEscrowTax: p.includeEscrow, refiCurEscrowIns: p.includeEscrow && !p.escrowInsWaived }
   : {};
  return {
   ...rest,
   ...escrowAnswer,
   isRefi: true,
   loanPurpose: 'Refi Rate/Term',
   refiPurpose: p.refiPurpose || 'Rate/Term',
   // ── the closed loan, restated as the loan being refinanced ──
   refiCurrentLoanType: p.loanType || 'Conventional',
   refiOriginalAmount: originalAmount,
   refiOriginalTerm: currentTerm,
   refiCurrentRate: currentRate,
   refiHomeValue: homeValue,
   refiCurrentMI: currentMi,
   refiCurrentMIEstimated: currentMi > 0,
   salesPrice: homeValue, // the refi flow labels this field "Home Value"
   // ── the proposed new loan ──
   // Ops now sends the funding date (loan.funded_date, Refi Hunter Phase 2).
   // With it the balance is rebuilt from the real close date and the file
   // opens in the no-statement flow, labeled Estimate until a statement is
   // uploaded. Without it refiClosedDate stays unset on purpose: Blueprint
   // then shows its manual Balance / Remaining Months inputs instead of
   // silently amortizing from a guessed date.
   ...(/^\d{4}-\d{2}-\d{2}$/.test(String(loanMeta.funded_date || ''))
    ? { refiClosedDate: loanMeta.funded_date, refiHasStatement: false }
    : {}),
   rate: Math.max(0, Number((currentRate - REFI_DEFAULT_RATE_DROP).toFixed(3))),
   term: currentTerm,
   // Same property, and it is definitionally not TBD on a refi.
   propertyTBD: false,
   // Refi fees fall through to Blueprint's own defaults — the purchase-side
   // credits (seller/realtor/EMD) are absent from the payload and stay at 0.
  };
 };

 const createClientFromArivePayload = async (payload, { asRefi = false, extraState = null, label: labelOverride = '' } = {}) => {
  if (!payload?.borrower) throw new Error('Arive returned no borrower data');

  // Normalize the financial rows before they become state_data. Ops is the
  // source of truth, but this keeps us safe against an older deployed Ops
  // (which sent income.borrower as the borrower's NAME — IncomeContent groups
  // by borrower NUMBER, so a string row renders on no card at all) and against
  // any account-number field sneaking into a future payload.
  const basePrefill = normalizeArivePrefill(payload.prefill);
  // Layer the (partial) Arive prefill onto a blank scenario, never onto the
  // scenario that happens to be open — anything Arive doesn't send has to come
  // back as a default, not as the last client's value. This object is both what
  // loadState receives and what gets persisted as state_data, so reopening the
  // imported scenario later behaves like any other saved one.
  const prefill = { ...blankStateRef.current, ...(asRefi ? toRefiPrefill(basePrefill, payload.loan || {}) : basePrefill), ...(extraState || {}) };

  // 1. Client record (POST dedupes by email and returns the existing row).
  //    Lead-stage Arive files (Application / Qualification / Pre-Approved)
  //    land as status 'lead' so the sidebar badge matches the Pipeline tab.
  const ARIVE_LEAD_STATUSES = new Set(['APPLICATION_INTAKE', 'QUALIFICATION', 'PREAPPROVED']);
  const createBody = {
   name: payload.borrower.name,
   status: ARIVE_LEAD_STATUSES.has(payload.loan?.status) ? 'lead' : 'active',
   source: 'blueprint-arive',
  };
  if (payload.borrower.email) createBody.email = payload.borrower.email;
  if (payload.borrower.phone) createBody.phone = payload.borrower.phone;
  if (payload.borrower.credit_score) createBody.credit_score = payload.borrower.credit_score;
  if (payload.borrower.first_time_buyer != null) createBody.first_time_buyer = payload.borrower.first_time_buyer;
  const created = await createBorrower(createBody);
  let b = Array.isArray(created) ? created[0] : created;
  if (!b?.id) throw new Error('Could not create the client');

  // Guarantee share_token visibility (same defensive re-read as the live-link
  // flow) — the Pipeline import's follow-up email links the client's share URL.
  if (!b.share_token) {
   try {
    const fresh = await fetchBorrowerById(b.id);
    if (fresh) b = { ...fresh, _deduplicated: b._deduplicated };
   } catch { /* non-fatal — email falls back to the app origin */ }
  }

  // Existing client: backfill FICO/phone only where empty (never clobber)
  if (b._deduplicated) {
   const patch = { id: b.id };
   if (!b.credit_score && payload.borrower.credit_score) patch.credit_score = payload.borrower.credit_score;
   if (!b.phone && payload.borrower.phone) patch.phone = payload.borrower.phone;
   if (Object.keys(patch).length > 1) { try { await updateBorrower(patch); } catch { /* non-fatal */ } }
  }

  // 2. Deal team — merge, existing entries win; co-borrower email links spouse
  try {
   let existing = [], existingCo = '';
   if (b._deduplicated) {
    try { const cur = await fetchDealTeam(b.id, false); existing = cur.deal_team || []; existingCo = cur.coborrower_email || ''; } catch { /* fresh */ }
   }
   const merged = [...existing];
   for (const e of (payload.deal_team || [])) {
    if (!merged.some(x => x.role === e.role)) merged.push(e);
   }
   const coEmail = existingCo || payload.coborrower?.email || '';
   if (merged.length || coEmail) await saveDealTeam(b.id, merged, coEmail);
  } catch { /* deal team is best-effort — the client + scenario still land */ }

  // 3. Scenario prefilled from the file
  const label = labelOverride || `${asRefi ? 'Refi' : 'Arive Import'}${b._deduplicated || asRefi ? ' ' + new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ''}`;
  const newScenario = await apiCreateScenario({
   borrower_id: b.id, name: label,
   type: prefill.isRefi ? 'refi' : 'purchase',
   state_data: prefill, calc_summary: {},
  });
  const s = Array.isArray(newScenario) ? newScenario[0] : newScenario;

  // 4. Surface the new client in the sidebar (list + recent shelf) without
  //    navigating — the caller decides whether to open it.
  setBorrowerList(prev => prev.some(x => x.id === b.id) ? prev.map(x => x.id === b.id ? b : x) : [...prev, b]);
  recordRecentBlueprint(makeClientEntry(b));

  return { borrower: b, scenario: s, label, prefill };
 };

 // Sidebar "Import from Arive" modal path: create via the shared core, then
 // open the new client's fresh scenario immediately.
 const handleImportAriveLoan = async (searchRow) => {
  const payload = await fetchAriveImport(searchRow.id);
  const { borrower: b, scenario: s, label, prefill } = await createClientFromArivePayload(payload);
  setActiveBorrower(b);
  setBorrowerScenarios(prev => (s?.id ? [s, ...(b._deduplicated ? prev : [])] : prev));
  if (s?.id) {
   loadState(prefill);
   setActiveScenarioId(s.id);
   setScenarioName(s.name || label);
   sync.initSync(prefill, null);
  }
  setImportAriveOpen(false);
  setTab('overview');
  // Arive's API has no debts or assets, so go straight to the 3.4 file step
  // (skippable) instead of leaving the LO to find it on the Debts screen.
  if (s?.id) { setMismoAfterArive(b?.name || searchRow?.name || ""); setMismoImportOpen(true); }
 };

 // Applications that came in on Arive (Ops' Blueprint Sync job marks them):
 // add a scenario from the file to that client, once, without opening it or
 // touching the scenarios already there. Runs a few seconds after a loan
 // officer signs in; Ops hands each file to one tab only (claim), so two open
 // Blueprints never import the same file twice. The client lands in Recents.
 const ariveAutoImportRef = useRef(null);
 ariveAutoImportRef.current = async () => {
  const { pending } = await fetchArivePendingImports();
  for (const p of (pending || []).slice(0, 3)) {
   try {
    const { claimed } = await claimArivePendingImport(p.arive_loan_id);
    if (!claimed) continue;
    const payload = await fetchAriveImport(p.arive_loan_id);
    const when = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    await createClientFromArivePayload(payload, { label: `Application ${when}` });
    await finishArivePendingImport(p.arive_loan_id);
   } catch (e) { console.warn('[Blueprint] Arive auto-import skipped:', e?.message); }
  }
 };
 useEffect(() => {
  if (!isCloud || isBorrower || EMBED === "pane") return;
  const t = setTimeout(() => { ariveAutoImportRef.current?.().catch(() => { /* Ops route not there yet, or offline */ }); }, 5000);
  return () => clearTimeout(t);
 }, [isCloud, isBorrower]);

 // Create a client from the Create New sheet: name + optional email +
 // Add-to-CRM tag (source: blueprint-crm, which makes them a Leads row in Ops).
 const handleCreateClient = async ({ name, email, phone, addToCrm }) => {
  const payload = { name, status: 'active', source: addToCrm ? 'blueprint-crm' : 'blueprint' };
  if (email) payload.email = email;
  if (phone) payload.phone = phone;
  const result = await createBorrower(payload);
  const newB = result?.[0] || result;
  if (!newB?.id) throw new Error('Create failed. Try again');
  // Ops hands back the client who already owns this email instead of making a
  // second one. Open them with their own scenarios; before this the sheet
  // stacked another blank Scenario 1 on them and hid the ones they had.
  if (newB._deduplicated) {
   const { _deduplicated: _d, ...existing } = newB;
   setBorrowerList(prev => (prev.some(x => x.id === existing.id) ? prev : [...prev, existing]));
   // Add to CRM was on: tag them so they show on Leads in Ops, as a new client would.
   if (addToCrm && existing.source !== 'blueprint-crm') {
    try { await updateBorrower({ id: existing.id, source: 'blueprint-crm' }); existing.source = 'blueprint-crm'; } catch { /* non-fatal */ }
   }
   await openClient({ borrowerId: existing.id, borrowerName: existing.name, status: existing.status });
   return;
  }
  setBorrowerList(prev => [...prev, newB]);
  setActiveBorrower(newB);
  setActiveScenarioId(null);
  setBorrowerScenarios([]);
  // Start them with Scenario 1 right away so the LO lands in a working file.
  try { await borrowerPickerCallbacks.onAutoCreateScenario(newB); } catch { /* non-fatal */ }
 };

 // Open a client from the sidebar switcher → load their FIRST blueprint (auto-create if none).
 // opts.preferScenarioId: reopen a specific scenario when we have one (the
 // refresh-restore path) instead of defaulting to the newest.
 const openClient = async (entry, opts = {}) => {
  if (!entry || entry.borrowerId == null || isBorrower) return;
  const b = borrowerList.find(x => x.id === entry.borrowerId) || { id: entry.borrowerId, name: entry.borrowerName, status: entry.status };
  setActiveBorrower(b);
  setActiveScenarioId(null);
  setBorrowerScenariosLoading(true);
  // A client created outside this session (Ops, referral intake) isn't in
  // borrowerList yet, so `b` is a bare stub with no share_token — and the
  // header Share Link pill + Share tab Copy Link both hide. Fill it in.
  if (!b.share_token) {
   fetchBorrowerById(b.id).then(fresh => {
    if (!fresh) return;
    setActiveBorrower(prev => (prev?.id === fresh.id ? { ...prev, ...fresh } : prev));
    setBorrowerList(prev => (prev.some(x => x.id === fresh.id) ? prev : [...prev, fresh]));
   }).catch(() => { /* non-fatal — share controls stay hidden */ });
  }
  try {
   const scens = await apiFetchScenarios(entry.borrowerId);
   setBorrowerScenarios(scens || []);
   if (scens && scens.length > 0) {
    const s = (opts.preferScenarioId && scens.find(x => x.id === opts.preferScenarioId)) || scens[0];
    if (s.state_data) loadState(s.state_data);
    setActiveScenarioId(s.id);
    setScenarioName(s.name || 'Scenario 1');
    sync.initSync(s.state_data, s.locked_fields);
    recordRecentBlueprint(makeClientEntry(b));
   } else {
    await borrowerPickerCallbacks.onAutoCreateScenario(b);
   }
  } catch (err) { console.warn('[Blueprint] openClient failed:', err.message); }
  setBorrowerScenariosLoading(false);
 };

 // ── Refresh keeps the open client (Christo 2026-08-04) ──
 // "If I'm on Mathias Masem's page when I refresh, I want to stay on that
 // page." Remember the open client + scenario on this device; the boot
 // restore below reopens it once the borrower list lands. Device-local like
 // the theme — never synced.
 useEffect(() => {
  if (!isCloud || isBorrower || !activeBorrower?.id || EMBED === "pane") return; // the second pane never becomes "last client"
  try { localStorage.setItem('bp_last_client', JSON.stringify({ borrowerId: activeBorrower.id, scenarioId: activeScenarioId || null })); } catch { /* ignore */ }
 }, [isCloud, isBorrower, activeBorrower?.id, activeScenarioId]);
 const bootRestoreConsumedRef = useRef(false);
 // A refi deep link is mid-import: the boot "reopen last client" restore must
 // not land on top of it (the URL params are stripped before the fetch ends).
 const refiDeepLinkBusyRef = useRef(false);
 // Set by the refresh restore so reopening the last client keeps the page
 // where it was instead of jumping to Monthly Payment (see the effect by
 // jumpToSection).
 const skipClientTopRef = useRef(false);
 useEffect(() => {
  if (bootRestoreConsumedRef.current) return;
  if (!isCloud || isBorrower || !borrowerList.length) return;
  bootRestoreConsumedRef.current = true;
  if (EMBED === "pane") return; // the second pane opens what the left side handed it
  // A ?listing= flyer link (or a ?plan= chat handoff) opens detached from
  // every client — never reopen the last client over it (the restore would
  // land after the listing and autosave its numbers into that client's cloud
  // scenario).
  if (listingToken || planToken || placeLink) return;
  // A ?client= deep link wins — its own effect handles it.
  try { const q = new URLSearchParams(window.location.search); if (q.get('client') || q.get('ariveRefi') || q.get('refiLoan')) return; } catch { /* ignore */ }
  if (refiDeepLinkBusyRef.current) return;           // a Refi Hunter deep link is importing
  if (activeBorrower?.id) return;                    // already in a file (import, share, …)
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem('bp_last_client') || 'null'); } catch { /* ignore */ }
  if (!saved?.borrowerId) return;
  const b = borrowerList.find(x => String(x.id) === String(saved.borrowerId));
  skipClientTopRef.current = true;
  if (b) { openClient({ borrowerId: b.id, borrowerName: b.name, status: b.status }, { preferScenarioId: saved.scenarioId }); return; }
  // The list holds active clients only (and the first 500 of them). A lead
  // is not in it, so ask Ops for the one record before giving up; a deleted
  // or archived client stays on the local file.
  fetchBorrowerById(saved.borrowerId).then(fresh => {
   if (!fresh?.id || fresh.status === 'archived') return;
   openClient({ borrowerId: fresh.id, borrowerName: fresh.name, status: fresh.status }, { preferScenarioId: saved.scenarioId });
  }).catch(() => { /* gone: local file */ });
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [isCloud, isBorrower, borrowerList]);

 // Keep the free-text borrowerName in sync with the active client record for a
 // signed-in LO. loadState() sets borrowerName from each scenario's saved
 // state, and that value can drift between a client's scenarios (one scenario
 // may still carry an old name). Re-keying on the client + scenario forces it
 // back to the client's real name so the header, the Borrower Name field, and
 // downstream PDFs/emails all agree with the sidebar picker. Local mode
 // (no cloud) and the borrower-facing share view are left untouched. (2026-07-08)
 useEffect(() => {
  if (!isCloud || isBorrower) return;
  // Tidy stray commas from the stored record ("Mathias, Masem," → "Mathias,
  // Masem") so the header, Borrower Name field and PDFs never print doubles.
  const clientName = (activeBorrower?.name || "").split(',').map(x => x.trim()).filter(Boolean).join(', ');
  if (!clientName) return;
  setBorrowerName(prev => (prev === clientName ? prev : clientName));
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [isCloud, isBorrower, activeBorrower?.id, activeBorrower?.name, activeScenarioId, scenarioName]);

 // ── Deep link: ?client=<borrower_id> (from Ops BP column) opens that client ──
 // Signed-in LOs only. Waits for borrowerList to load; if the id matches one of
 // the LO's borrowers, open it and strip the param. Unknown id = silent no-op.
 const deepLinkClientConsumedRef = useRef(false);
 useEffect(() => {
  if (deepLinkClientConsumedRef.current) return;
  if (!isCloud || isBorrower || !borrowerList.length) return;
  // ?listing= wins over ?client= (they never ship together; if they do, the
  // flyer is the newer intent and must not be written into a client).
  if (listingToken || planToken || placeLink) { deepLinkClientConsumedRef.current = true; return; }
  let clientId = null;
  let preferScenarioId = null;
  try { const q = new URLSearchParams(window.location.search); clientId = q.get('client'); preferScenarioId = q.get('pscn'); } catch { /* ignore */ }
  if (!clientId) { deepLinkClientConsumedRef.current = true; return; }
  const b = borrowerList.find(x => String(x.id) === String(clientId));
  deepLinkClientConsumedRef.current = true;
  const go = (c) => {
   try { window.history.replaceState(null, '', window.location.pathname); } catch { /* ignore */ }
   openClient({ borrowerId: c.id, borrowerName: c.name, status: c.status }, preferScenarioId ? { preferScenarioId } : {});
  };
  if (b) { go(b); return; }
  // The list holds active clients only, so a lead opened from Ops' Leads tab
  // was not in it and the link silently showed the local sample file instead
  // (Chris 2026-11-23: William Foster's link opened "John Doe"). Ask Ops for
  // that one record; it answers only for a client this LO may open.
  fetchBorrowerById(clientId).then(fresh => { if (fresh?.id) go(fresh); }).catch(() => { /* not theirs: no-op */ });
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [isCloud, isBorrower, borrowerList]);

 // ── Deep link: ?ariveRefi=<arive sysGUID> ──
 // The Ops closed-loan "Refi in Blueprint" button. Pulls the funded file
 // through the SAME /api/arive?action=blueprint-import round-trip the sidebar
 // importer uses, then restates it as a refi (see toRefiPrefill).
 //
 // Only the GUID travels in the URL — no borrower data in the query string,
 // and the endpoint is LO-authenticated, so a leaked link is inert.
 //
 // Arive drops old loans, and the income/asset/liability detail is never
 // persisted anywhere — it exists only for as long as Arive answers for that
 // file. When the fetch comes back empty we say so outright rather than
 // opening a blank refi that looks like a successful import (Christo
 // 2026-07-22).
 const deepLinkRefiConsumedRef = useRef(false);
 const [refiImportError, setRefiImportError] = useState(null);
 // Refi Hunter rows link here every time they're clicked. Reopen this
 // borrower's refi from the last 30 days instead of stacking a new
 // "Refi <date>" scenario per click (Refi Hunter Phase 2). True if reopened.
 const reopenRecentRefi = async ({ email, name }, hunterKey) => {
  const e = String(email || '').trim().toLowerCase();
  const n = String(name || '').trim().toLowerCase();
  try {
   const found = e ? await fetchBorrowers({ email: e }) : (n ? await fetchBorrowers({ status: 'active' }) : []);
   const b0 = (Array.isArray(found) ? found : []).find(x => e ? String(x.email || '').toLowerCase() === e : String(x.name || '').trim().toLowerCase() === n);
   if (!b0) return false;
   const scens = await apiFetchScenarios(b0.id);
   const cutoff = Date.now() - 30 * 864e5;
   const recent = (scens || []).find(x => x.type === 'refi' && new Date(x.updated_at || x.created_at || 0).getTime() >= cutoff);
   if (!recent) return false;
   await openClient({ borrowerId: b0.id, borrowerName: b0.name, status: b0.status }, { preferScenarioId: recent.id });
   if (hunterKey) setRefiHunterKey(hunterKey);
   setTab('overview');
   return true;
  } catch { return false; /* lookup failed: fall through to a fresh import */ }
 };
 const openNewRefiScenario = (b, s, label, prefill) => {
  setActiveBorrower(b);
  setBorrowerScenarios(prev => (s?.id ? [s, ...(b._deduplicated ? prev : [])] : prev));
  if (s?.id) {
   loadState(prefill);
   setActiveScenarioId(s.id);
   setScenarioName(s.name || label);
   sync.initSync(prefill, null);
  }
  setTab('overview');
 };
 useEffect(() => {
  if (deepLinkRefiConsumedRef.current) return;
  if (!isCloud || isBorrower) return;
  let guid = null, hk = '';
  try { const q = new URLSearchParams(window.location.search); guid = q.get('ariveRefi'); hk = cleanHunterKey(q.get('hk')); } catch { /* ignore */ }
  if (!guid) { deepLinkRefiConsumedRef.current = true; return; }
  deepLinkRefiConsumedRef.current = true;
  refiDeepLinkBusyRef.current = true;
  try { window.history.replaceState(null, '', window.location.pathname); } catch { /* ignore */ }
  (async () => {
   try {
    const payload = await fetchAriveImport(guid);
    if (!payload?.borrower) throw new Error('Arive no longer has this file');
    if (await reopenRecentRefi({ email: payload.borrower.email }, hk)) return;
    const { borrower: b, scenario: s, label, prefill } = await createClientFromArivePayload(payload, { asRefi: true, extraState: hk ? { refiHunterKey: hk } : null });
    openNewRefiScenario(b, s, label, prefill);
   } catch (e) {
    setRefiImportError(e.message || 'Could not load that file from Arive.');
   } finally {
    refiDeepLinkBusyRef.current = false;
   }
  })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [isCloud, isBorrower]);

 // ── Deep link: ?refiLoan=<closed_loans.id>&hk=<Hunter row key> ──
 // Refi Hunter rows whose funded file is no longer in Arive (Phase 3). The
 // closed-loan record comes from Ops' LO-authenticated refi-handoff route, so
 // the URL carries only ids. Same reopen-or-create as ?ariveRefi; the current
 // loan is rebuilt from the funding date and labeled Estimate.
 const deepLinkRefiLoanConsumedRef = useRef(false);
 useEffect(() => {
  if (deepLinkRefiLoanConsumedRef.current) return;
  if (!isCloud || isBorrower) return;
  let loanId = null, hk = '';
  try { const q = new URLSearchParams(window.location.search); loanId = q.get('refiLoan'); hk = cleanHunterKey(q.get('hk')); } catch { /* ignore */ }
  if (!loanId) { deepLinkRefiLoanConsumedRef.current = true; return; }
  deepLinkRefiLoanConsumedRef.current = true;
  refiDeepLinkBusyRef.current = true;
  try { window.history.replaceState(null, '', window.location.pathname); } catch { /* ignore */ }
  (async () => {
   try {
    const h = await fetchRefiHandoff(loanId);
    if (!h?.name) throw new Error('That closed loan was not found');
    const key = hk || cleanHunterKey(h.loan_key);
    if (await reopenRecentRefi({ email: h.email, name: h.email ? '' : h.name }, key)) return;
    const prefill = { ...blankStateRef.current, ...refiPrefillFromHandoff(h), ...(key ? { refiHunterKey: key } : {}) };
    const createBody = { name: h.name, status: 'active', source: 'blueprint-refi-hunter' };
    if (h.email) createBody.email = h.email;
    if (h.phone) createBody.phone = h.phone;
    const created = await createBorrower(createBody);
    const b = Array.isArray(created) ? created[0] : created;
    if (!b?.id) throw new Error('Could not create the client');
    const label = `Refi ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
    const ns = await apiCreateScenario({ borrower_id: b.id, name: label, type: 'refi', state_data: prefill, calc_summary: {} });
    const s = Array.isArray(ns) ? ns[0] : ns;
    setBorrowerList(prev => prev.some(x => x.id === b.id) ? prev.map(x => x.id === b.id ? b : x) : [...prev, b]);
    recordRecentBlueprint(makeClientEntry(b));
    openNewRefiScenario(b, s, label, prefill);
   } catch (e) {
    setRefiImportError(e.message || 'Could not open that closed loan.');
   } finally {
    refiDeepLinkBusyRef.current = false;
   }
  })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [isCloud, isBorrower]);

 // ── Deep link: ?listing=<token> (buydown flyer QR) ──
 // Home buyers scan a flyer at an open house (not signed in, on a phone) and
 // land on a scenario mapped out for THAT property. The listing is public
 // JSON from Ops (fetchListing); listingToPrefill maps it onto Blueprint keys
 // and it's layered onto blankStateRef — never live state — so nothing from
 // the previous scenario leaks in.
 //
 // It opens as its OWN local scenario (named after the street; re-scanning
 // the same flyer reuses it), so an anonymous visitor's existing scenario is
 // kept, never overwritten.
 //
 // Cloud safety for a signed-in LO: the listing must never land in a client's
 // cloud scenario. (1) The boot restore and ?client= effects stand down when
 // the token is present, so no client auto-opens. (2) If a client is open by
 // the time the fetch lands (the LO picked one mid-fetch), its own state is
 // flushed to its own row first, then the client is closed — activeBorrower,
 // activeScenarioId and borrowerScenarios cleared in the SAME batch as
 // loadState, so the first render carrying listing numbers already has no
 // active client: saveToCloud bails on !activeBorrower, the autosave's cloud
 // branch needs activeScenarioId, and live sync is disabled without both.
 // (3) Pending autosave timers are cancelled before the swap. The signed-in
 // homebuyer's own opt-in sync (selfSync) is also skipped for the listing
 // scenario this session — see the autosave effect.
 const listingConsumedRef = useRef(false);
 const [listing, setListing] = useState(null);         // payload → banner
 const [listingDismissed, setListingDismissed] = useState(false);
 const [listingFailed, setListingFailed] = useState(false); // 'expired' | 'unavailable' | false → small notice
 const [listingFailKind, setListingFailKind] = useState('listing'); // 'listing' | 'plan' — notice copy
 // Latest values for the async apply (the effect's own closure is from the
 // render that started the fetch).
 const listingLiveRef = useRef(null);
 useEffect(() => {
  listingLiveRef.current = { isCloud, isBorrower, scenariosAreCloud, activeScenarioId, scenarioName, scenarioList, buildCalcSummary };
 });
 useEffect(() => {
  // ?plan= rides the same path: a different fetcher + mapper, everything
  // after (detach, LS writes, loadState batch) shared. A ?st= place link too,
  // with no fetch at all.
  const deepToken = listingToken || planToken || placeLink;
  const isPlan = !listingToken && !!planToken;
  const isPlace = !listingToken && !planToken && !!placeLink;
  if (listingConsumedRef.current || !deepToken || isBorrower) return;
  // Wait for the boot local-restore: applying first would let the saved
  // active scenario load on top of the listing.
  if (!loaded) return;
  listingConsumedRef.current = true;
  // Strip only ?listing= / ?plan= (keep ?theme=, ?mode=, …) so a refresh
  // doesn't re-apply it over the visitor's own edits.
  try {
   const url = new URL(window.location.href);
   url.searchParams.delete('listing');
   url.searchParams.delete('plan');
   if (placeLink) PLACE_PARAMS.forEach((k) => url.searchParams.delete(k));
   window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  } catch { /* ignore */ }
  (async () => {
   let data = null, failStatus = 0;
   try { data = isPlace ? { ...placeLink, kind: "place" } : await (isPlan ? fetchPlan(planToken) : fetchListing(listingToken)); } catch (e) { data = null; failStatus = e?.status || 0; }
   // A 404 (or a plan's 410) means the link is gone; anything else (network,
   // 5xx, rate limit) is a temporary miss and should not be announced as expired.
   if (!data || typeof data !== 'object' || data.error) { setListingFailed(failStatus === 404 || failStatus === 410 || !!data?.error ? 'expired' : 'unavailable'); setListingFailKind(isPlan ? 'plan' : 'listing'); return; }
   if (isPlan) data = { ...data, kind: "plan" };
   const prefillDeps = LISTING_PREFILL_DEPS;
   // One plan per flyer column (Financing flyer) or a single plan (Buydown,
   // or a chat handoff).
   const rawPlans = isPlace
    ? [{ name: placeScenarioName(data), prefill: placeToPrefill(data, prefillDeps) }]
    : isPlan
    ? [{ name: planScenarioName(data), prefill: planToPrefill(data, prefillDeps) }]
    : listingScenarioPlans(data, prefillDeps);
   const plans = freshPlans(rawPlans, blankStateRef.current);
   const { name, prefill, fresh } = plans[0];
   const names = plans.map((x) => x.name);
   const live = listingLiveRef.current;
   // Cancel any pending debounced autosave before the swap.
   if (saveTimer.current) clearTimeout(saveTimer.current); pendingSaveRef.current = null;
   if (supabaseSaveTimer.current) clearTimeout(supabaseSaveTimer.current);
   const detach = !!live.isCloud && !live.isBorrower;
   if (detach && live.scenariosAreCloud && live.activeScenarioId) {
    // A client got opened mid-fetch: save ITS state to ITS row, then detach.
    try { await apiUpdateScenario({ id: live.activeScenarioId, state_data: getStateRef.current(), calc_summary: live.buildCalcSummary() }); }
    catch (e) { console.warn('[Blueprint] listing: flush outgoing client failed:', e.message); }
   }
   // Local scenario list: the current local list, or (coming off a cloud
   // client, whose rows were mirrored into the list) this device's own.
   let baseList = Array.isArray(live.scenarioList) ? live.scenarioList : [];
   if (live.scenariosAreCloud) {
    try { baseList = ((await LS.list("scenario:"))?.keys || []).map(k => k.replace("scenario:", "")); }
    catch { baseList = []; }
   } else if (live.scenarioName && live.scenarioName !== name) {
    // Snapshot the outgoing local scenario (same as switchScenario).
    try { await LS.set("scenario:" + live.scenarioName, JSON.stringify(getStateRef.current())); } catch { /* ignore */ }
   }
   for (const n of names) { try { selfSync.clearTombstone?.(n); } catch { /* ignore */ } }
   // Columns 2..n are written as ordinary local scenarios (switchScenario
   // loads them from LS like any other); column 1 loads live below.
   for (const pl of plans.slice(1)) {
    try { await LS.set("scenario:" + pl.name, JSON.stringify(pl.fresh)); } catch { /* ignore */ }
   }
   if (saveTimer.current) clearTimeout(saveTimer.current); pendingSaveRef.current = null;
   if (supabaseSaveTimer.current) clearTimeout(supabaseSaveTimer.current);
   // ── One synchronous batch from here: detach + load land in one render ──
   if (detach) {
    setActiveBorrower(null);
    setActiveScenarioId(null);
    setBorrowerScenarios([]);
   }
   setListingScenarios(names);
   listingFixedRef.current = prefill.fixedAssessments !== undefined ? prefill.fixedAssessments : null;
   setScenarioList([...baseList, ...names.filter((n) => !baseList.includes(n))]);
   setScenarioName(name);
   if (loadStateRef.current) loadStateRef.current(fresh);
   // loadState maps a saved 0 to its legacy $1,500 default; a flyer's own
   // fixed-assessment figure (including $0) must win. Same batch → this wins.
   if (prefill.fixedAssessments !== undefined) setFixedAssessmentsManual(prefill.fixedAssessments);
   // loadState skips an empty city (keeps the outgoing one), so a county-only
   // place link clears it here, or the last scenario's city lands in this county.
   if (isPlace && !prefill.city) setCity("");
   // Guest devices adopt the flyer's LO as the contact (PDFs, Get
   // Pre-Approved copy). Never on a device an LO has signed into
   // (bp_lo_info_owner set) — LO identity there is theirs, device-level.
   if (!isPlan && !isPlace && !live.isCloud && data.lo && data.lo.name) {
    let owner = "";
    try { owner = localStorage.getItem("bp_lo_info_owner") || ""; } catch { /* private mode */ }
    if (!owner) {
     setLoanOfficer(String(data.lo.name));
     if (data.lo.email) setLoEmail(String(data.lo.email));
     if (data.lo.phone) setLoPhone(String(data.lo.phone));
     if (data.lo.nmls) setLoNmls(String(data.lo.nmls));
     if (data.lo.company) setCompanyName(String(data.lo.company));
     // Ops sends the flyer LO's own pre-approval link; with none, hide the
     // button rather than send their buyer to another LO's portal.
     if ("applyUrl" in data.lo) setApplyUrl(identityFromLoCard(data.lo)?.applyUrl || "");
    }
   }
   try { LS.set("active-scenario", name); } catch { /* ignore */ }
   setListing(data);
   setListingDismissed(false);
   setAppMode("blueprint");
   // A chat handoff lands where the chat left off: Rent vs Buy, the Rate &
   // Points section, or Overview. A place link lands on the Calculator.
   const landing = isPlace ? { tab: "calc", section: null } : isPlan ? planLanding(data) : { tab: "overview", section: null };
   setTab(landing.tab);
   try { window.scrollTo({ top: 0 }); } catch { /* ignore */ }
   // The Overview tab is lazy-loaded, so wait (up to ~4s) for the section to mount.
   if (landing.section) {
    let tries = 0;
    const jump = () => {
     const el = document.getElementById(landing.section);
     if (el) { try { el.scrollIntoView({ block: "start" }); } catch { /* ignore */ } }
     else if (++tries < 20) setTimeout(jump, 200);
    };
    setTimeout(jump, 400);
   }
  })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [loaded, listingToken, planToken, placeLink, isBorrower]);
 // ── Flyer scan → saved Blueprint (lib/flyerLead.js) ──
 // A signed-in visitor saves the flyer they scanned: Ops files them with the
 // flyer's loan officer and gives them their own Blueprint holding these
 // scenarios, and the page then opens it. Runs by itself after a sign-in that
 // started on the flyer (the sign-in sheet says what it shares), or from the
 // banner's Save button for someone who was already signed in.
 const [flyerSave, setFlyerSave] = useState("idle"); // idle | saving | error
 const flyerBusyRef = useRef(false);
 const flyerLiveRef = useRef(null);
 useEffect(() => { flyerLiveRef.current = { listing, scenarioName, account }; });
 const saveFlyerNow = useCallback(async (token) => {
  if (!token || flyerBusyRef.current) return;
  flyerBusyRef.current = true;
  setFlyerSave("saving");
  try {
   const live = flyerLiveRef.current;
   const data = live.listing && !live.listing.kind && live.listing.token === token ? live.listing : await fetchListing(token);
   const plans = freshPlans(listingScenarioPlans(data, LISTING_PREFILL_DEPS), blankStateRef.current);
   // Numbers the visitor already changed on this device go with them.
   const mine = {};
   for (const p of plans) {
    if (p.name === live.scenarioName) { mine[p.name] = getStateRef.current(); continue; }
    try { mine[p.name] = JSON.parse((await LS.get("scenario:" + p.name)).value); } catch { /* untouched column */ }
   }
   const out = await live.account.saveFlyer({ token, scenarios: flyerScenarioPayload(plans, (n) => mine[n] || null) });
   clearPendingFlyer();
   if (out?.share_token) {
    rememberMine(live.account.session?.user?.id, out.share_token);
    const url = new URL("/", window.location.origin);
    url.searchParams.set("share", out.share_token);
    if (out.scenario_id) url.searchParams.set("scenario", out.scenario_id);
    window.location.assign(url.toString());
    return; // keeps "Saving…" up until the page turns
   }
   setFlyerSave("idle"); // the loan team, or a Blueprint whose link expired: nothing to open
  } catch (e) {
   console.warn("[Blueprint] flyer save failed:", e?.message);
   // Refused (flyer gone, email not confirmed): stop trying on later visits.
   // A network miss or a server error keeps the note, so a reload retries.
   if (e?.status >= 400 && e?.status < 500) clearPendingFlyer();
   setFlyerSave("error");
  } finally { flyerBusyRef.current = false; }
 }, []);
 useEffect(() => {
  if (!loaded || !selfMode) return;
  const pending = readPendingFlyer();
  if (!pending) return;
  // A different flyer was scanned since: the newer scan wins, and its banner asks.
  if (listingToken && pending.token !== listingToken) { clearPendingFlyer(); return; }
  // Same flyer, still loading: wait so the visitor's own numbers are on screen.
  if (listingToken && !listing && !listingFailed) return;
  saveFlyerNow(pending.token);
 }, [loaded, selfMode, listing, listingFailed, listingToken, saveFlyerNow]);
 // Headshots of the flyer's loan officer and realtor (their own request).
 const [listingPhotos, setListingPhotos] = useState(null);
 const flyerToken = listing && !listing.kind ? listing.token : null;
 useEffect(() => {
  if (!flyerToken) { setListingPhotos(null); return undefined; }
  let live = true;
  fetchListingPhotos(flyerToken).then((p) => { if (live) setListingPhotos(p); });
  return () => { live = false; };
 }, [flyerToken]);
 // ── My Pipeline's Flyers pill (loan officers): LoPipelinePanel lists the
 // book's flyers with a property link. Opening one loads what a scanner sees
 // through the same ?listing= path, as a fresh page so the open client is
 // saved and set aside first (the pagehide flush), exactly like scanning the
 // QR on this device.
 const openFlyer = useCallback((f) => {
  if (!f?.token) return;
  try {
   const url = new URL(window.location.href);
   ["client", "scenario", "share", "open", "plan", "flyer"].forEach((k) => url.searchParams.delete(k));
   url.searchParams.set("listing", f.token);
   window.location.assign(url.pathname + url.search);
  } catch { /* ignore */ }
 }, []);
 // Banner shows only while the listing's own scenario is on screen and no
 // cloud client is open — switching away retires it.
 const showListingBanner = !!listing && !listingDismissed && !activeBorrower && listingScenarios.includes(scenarioName);
 // A chat handoff (?plan=) gets the shared Note, not the flyer banner.
 const planScenarioOn = listing?.kind === "plan" && !activeBorrower && listingScenarios.includes(scenarioName);
 const planActive = showListingBanner && planScenarioOn;
 // A place link (?st=) gets the shared Note too.
 const placeScenarioOn = listing?.kind === "place" && !activeBorrower && listingScenarios.includes(scenarioName);
 const listingBannerEl = showListingBanner && placeScenarioOn
  ? <Note color={T.blue} onDismiss={() => setListingDismissed(true)} style={{ margin: "4px 0 10px" }}>{placeNoteText(listing)}</Note>
  : planActive
  ? <Note color={T.blue} title={`Opened from ${planClientLabel(listing.client)}`} onDismiss={() => setListingDismissed(true)} style={{ margin: "4px 0 10px" }}>
     {/* Outside Chris's licensed states (data/licensing.js) the note never
         invites contact or a pre-approval for this property. */}
     {planLicensed(listing)
      ? <>These are the numbers from your chat. Add your income and debts to see what you qualify for, or tap Get Pre-Approved to talk to {(loanOfficer || "Chris").split(" ")[0]}.</>
      : <>These are the numbers from your chat. Adjust any of them, add your income and debts, and save the plan.</>}
    </Note>
  : showListingBanner
  ? <ListingBanner T={T} isDesktop={isDesktop} listing={listing} fmt={fmt} onDismiss={() => setListingDismissed(true)} photos={listingPhotos}
     // Save: visitors only (never a signed-in loan officer), flyers only.
     save={!isCloud && flyerOfListing(listing) ? {
      signedIn: selfMode, status: flyerSave, loName: listing.lo?.name || "",
      onClick: () => (selfMode ? saveFlyerNow(listing.token) : setShowAccountSheet(true)),
     } : null} />
  : listingFailed
   ? <ListingNotice T={T} reason={listingFailed} noun={listingFailKind === 'plan' ? 'Blueprint link' : undefined} onDismiss={() => setListingFailed(false)} />
   : null;
 // 1003 attribution: while a chat-handoff scenario is on screen, the
 // Get Pre-Approved links carry source=mcp-<client> instead of the realtor slug.
 // A place link's scenario carries its SEO page source (seo-ll / seo-ptax).
 const applySlug = planScenarioOn ? `mcp-${listing.client || "other"}` : placeScenarioOn && listing.src ? listing.src : realtorPartnerSlug;
 // ── The borrower's team (LO + agent), kept in reach after the top co-brand
 //    card scrolls away: sidebar block on desktop, strip above the tab bar on
 //    phones. Same audience as the card: borrowers and partner-link visitors,
 //    never the LO's own working view. (Council 2026-11-21.)
 // Headshots carry over from Ops on a share link (Chris 2026-11-21): the LO's
 // from their marketing profile, the agent's from the partner record. A photo
 // is only used when it belongs to the person this device is showing.
 const [teamPhotos, setTeamPhotos] = useState(null);
 const teamPhotoToken = isBorrower ? borrowerMode?.shareToken : null;
 useEffect(() => {
  if (!teamPhotoToken) return;
  let alive = true;
  fetchSharedTeamPhotos(teamPhotoToken, loEmail).then((d) => { if (alive) setTeamPhotos(d); });
  return () => { alive = false; };
 }, [teamPhotoToken, loEmail]);
 // A partner link has no share token, so the LO's headshot comes from Ops'
 // public lookup by the address this page shows (Chris 2026-11-21).
 const partnerPhotoEmail = realtorPartner && !isBorrower ? (loEmail || "").trim() : "";
 useEffect(() => {
  if (!partnerPhotoEmail) return;
  let alive = true;
  fetchLoPhoto(partnerPhotoEmail).then((lo) => { if (alive) setTeamPhotos(lo ? { lo, agent: null } : null); });
  return () => { alive = false; };
 }, [partnerPhotoEmail]);
 const samePerson = (a, b) => !!a && String(a).trim().toLowerCase() === String(b || "").trim().toLowerCase();
 const loPhoto = teamPhotos?.lo?.photo && (samePerson(teamPhotos.lo.email, loEmail) || samePerson(teamPhotos.lo.name, loanOfficer)) ? teamPhotos.lo.photo : "";
 const dealAgent = isBorrower && !isRefi ? dealTeamAgent(borrowerMode?.borrower?.deal_team) : null;
 const teamAgent = realtorPartner || (dealAgent && teamPhotos?.agent?.photo && samePerson(teamPhotos.agent.name, dealAgent.name) ? { ...dealAgent, photo: teamPhotos.agent.photo } : dealAgent);
 const teamList = (realtorPartner || isBorrower) ? teamPeople({ loanOfficer, loEmail, loPhone, loNmls, companyName, loPhoto }, teamAgent, T) : [];
 const teamStripOn = teamList.length > 0 && !isDesktop && appMode === "blueprint" && consentGiven && !isLocked && !keyboardOpen;
 const [teamSheetOpen, setTeamSheetOpen] = useState(false);
 // Tap counts (migration 027): which placement people actually use.
 useEffect(() => {
  setTeamTapContext({ audience: realtorPartner ? "partner" : isBorrower ? "borrower" : null, device: isDesktop ? "desktop" : "phone", partner: realtorPartner ? realtorPartnerSlug : null });
 }, [realtorPartner, realtorPartnerSlug, isBorrower, isDesktop]);
 // Everything else pinned above the tab bar (toast, guided steps, On-this-page
 // pill, content padding) reads this to clear the strip.
 useEffect(() => {
  document.documentElement.style.setProperty("--bp-team-strip-h", teamStripOn ? `${TEAM_STRIP_HEIGHT}px` : "0px");
  return () => document.documentElement.style.setProperty("--bp-team-strip-h", "0px");
 }, [teamStripOn]);

 const switchScenario = async (name, opts = {}) => {
  // ── Share-link borrower: switch between the shared rows by id, never by
  //    name (two "Scenario 1"s get a "(2)" display suffix). Never touches
  //    localStorage or the LO-only Ops endpoints. (Christo 2026-10-12) ──
  if (isBorrower) {
   const id = cloudScenarioIndex.byName[name];
   if (!id || id === activeScenarioId) return;
   await borrowerOpenScenario(id, opts);
   return;
  }
  // ── Cloud mode: switch between the client's cloud rows by id. ──
  if (scenariosAreCloud) {
   const row = cloudRowForName(name);
   if (!row) return;
   // Persist the outgoing scenario's edits to its OWN cloud row BEFORE loading
   // the next one — otherwise a still-pending debounced save would fire after
   // the switch and write the incoming scenario's state onto the wrong row (or
   // the edits would be lost). Also snapshot into the in-memory row so Compare
   // and a switch-back are accurate without a refetch.
   if (!opts.skipSave && activeScenarioId && activeScenarioId !== row.id) {
    const outgoing = getState();
    const outgoingSummary = buildCalcSummary();
    setBorrowerScenarios(prev => prev.map(s => s.id === activeScenarioId ? { ...s, state_data: outgoing, calc_summary: outgoingSummary } : s));
    try { await apiUpdateScenario({ id: activeScenarioId, state_data: outgoing, calc_summary: outgoingSummary }); }
    catch (e) { console.warn('[Blueprint] save-on-switch failed:', e.message); }
   }
   if (row.state_data) loadState(row.state_data);
   setActiveScenarioId(row.id);
   setScenarioName(name);
   sync.initSync(row.state_data, row.locked_fields);
   setTab("overview");
   return;
  }
  // skipSave: set when the outgoing scenario was just DELETED — the old
  // unconditional save re-wrote the deleted "scenario:<name>" key, which
  // resurrected it in the list on the next refresh (the "Scenario 1 zombie").
  if (!opts.skipSave) {
   try { await LS.set("scenario:" + scenarioName, JSON.stringify(getState())); } catch(e) {}
  }
  // A scenario you're switching to exists by definition — never leave it
  // tombstoned (a stale tombstone silently blocks its cloud sync).
  try { selfSync.clearTombstone?.(name); } catch(e) {}
  setScenarioName(name);
  try {
   const saved = await LS.get("scenario:" + name);
   if (saved?.value) loadState(JSON.parse(saved.value));
   // A flyer listing scenario keeps the flyer's fixed assessments ($0 included).
   if (listingScenarios.includes(name) && listingFixedRef.current != null) setFixedAssessmentsManual(listingFixedRef.current);
  } catch(e) {}
  try { await LS.set("active-scenario", name); } catch(e) {}
  // Switching a scenario always lands you on that scenario's Overview.
  setTab("overview");
 };
 // ── LO default fees: one sheet for purchases, one for refinances, edited in
 //    Settings (lib/feeDefaults.js, Christo 2026-11-20; first version
 //    2026-07-05 was a single snapshot). A new scenario starts from the
 //    purchase sheet; choosing Refinance swaps in the refinance sheet while
 //    the fees are still untouched. Stored per device in localStorage.
 const FEE_SETTERS = {
  underwritingFee: setUnderwritingFee, adminFee: setAdminFee, lenderWireFee: setLenderWireFee,
  originatorComp: setOriginatorComp, processingFee: setProcessingFee, appraisalFee: setAppraisalFee,
  creditReportFee: setCreditReportFee, floodCertFee: setFloodCertFee, mersFee: setMersFee,
  taxServiceFee: setTaxServiceFee, titleInsurance: setTitleInsurance, escrowFee: setEscrowFee,
  courierFee: setCourierFee, loanTieInFee: setLoanTieInFee, notaryFee: setNotaryFee,
  envProtectionLien: setEnvProtectionLien, recordingFee: setRecordingFee,
  ownersTitleIns: setOwnersTitleIns, homeWarranty: setHomeWarranty,
 };
 const currentFeeState = () => {
  const live = {
   underwritingFee, adminFee, lenderWireFee, originatorComp, processingFee,
   appraisalFee, creditReportFee, floodCertFee, mersFee, taxServiceFee,
   titleInsurance, escrowFee, courierFee, loanTieInFee, notaryFee,
   envProtectionLien, recordingFee, ownersTitleIns, homeWarranty,
  };
  return { fees: Object.fromEntries(FEE_KEYS.map((k) => [k, live[k]])), customFees, hiddenFees };
 };
 // Lay a sheet over the open scenario. A null fee (refinance title/escrow)
 // is left to the tiered schedule.
 const applyFeeSheet = (type) => {
  const sheet = normalizeSheet(type, feeDefaults[type]);
  Object.entries(sheet.fees).forEach(([k, v]) => { if (FEE_SETTERS[k] && typeof v === "number") FEE_SETTERS[k](v); });
  setCustomFees(sheet.customFees.map((f, i) => ({ ...f, id: Date.now() + i })));
  setHiddenFees(sheet.hiddenFees);
 };
 const saveFeeSheet = (type, sheet) => {
  const next = { ...feeDefaults, [type]: sheet };
  setFeeDefaults(next);
  writeFeeDefaults(localStorage, next);
  // Every keystroke saves locally; the account gets the settled result.
  const sync = feeSyncRef.current;
  sync.store = next; sync.edited = true;
  if (sync.timer) clearTimeout(sync.timer);
  sync.timer = setTimeout(() => { sync.timer = null; pushFeeDefaults(sync.store); }, 800);
 };
 // Quick Start's Purchase / Refinance choice. Only swaps the fee sheet when
 // the scenario still carries the other type's sheet exactly, so numbers the
 // LO typed on Costs are never overwritten.
 const pickTransactionType = (val) => {
  const from = isRefi ? "refi" : "purchase";
  const to = val ? "refi" : "purchase";
  if (!isBorrower && from !== to) {
   // "Untouched" = still on the LO's sheet for the old type, or on the
   // standard one (a scenario started before they edited their sheet).
   const cur = currentFeeState();
   if (feesMatchSheet(cur, from, feeDefaults[from]) || feesMatchSheet(cur, from, null)) applyFeeSheet(to);
  }
  setIsRefi(val);
 };
 // What a fresh scenario starts as.
 const freshScenarioState = () => ({ salesPrice: 1000000, downPct: 20, rate: 6.5, term: 30, loanType: "Conventional",
   propType: "Single Family", loanPurpose: "Purchase Primary", city: "Alameda", propertyState: "California", hoa: 0, annualIns: defaultAnnualIns(1000000, "Single Family"), annualInsAuto: true,
   includeEscrow: true, escrowInsWaived: false, discountPts: 0, sellerCredit: 0, realtorCredit: 0, emd: 0, debts: [], incomes: [],
   otherIncome: 0, otherIncome2: 0, assets: [], creditScore: 0, creditReport: null, creditScoreFrom: null, extraPayment: 0, payExtra: false,
   hasSellProperty: false, ownsProperties: false, isRefi: null, showInvestor: false, showProp19: false, darkMode, themeMode });
 const createScenario = async (name, opts = {}) => {
  // Borrower "New scenario" starts from a copy of the one on screen (a blank
  // $1M Alameda default means nothing to them) and opens it. They can still
  // ask for a fresh one from the sidebar menu (opts.fresh): the starting
  // numbers laid over their file, so nothing half-carries from the old one.
  if (isBorrower) {
   const { darkMode: _d, themeMode: _t, ...fresh } = freshScenarioState();
   const st = opts.fresh ? { ...getState(), ...fresh } : getState();
   const id = await borrowerCreateScenario(name, st, !opts.fresh && isRefi ? 'refi' : 'purchase');
   if (id) { await borrowerOpenScenario(id); setShowCompareHint(true); }
   return;
  }
  if (!name || scenarioList.includes(name)) return;
  try { selfSync.clearTombstone?.(name); } catch(e) {}
  if (scenariosAreCloud) {
   // Persist the OUTGOING scenario to its own row and cancel pending debounced
   // saves BEFORE we reset live state to defaults — otherwise a pending save
   // (still pointed at the previous row) would write blank defaults over it.
   if (activeScenarioId) {
    const outgoing = getState(); const outSummary = buildCalcSummary();
    setBorrowerScenarios(prev => prev.map(s => s.id === activeScenarioId ? { ...s, state_data: outgoing, calc_summary: outSummary } : s));
    try { await apiUpdateScenario({ id: activeScenarioId, state_data: outgoing, calc_summary: outSummary }); } catch(e) { console.warn('[Blueprint] save-outgoing-before-create failed:', e.message); }
   }
   if (saveTimer.current) clearTimeout(saveTimer.current); pendingSaveRef.current = null;
   if (supabaseSaveTimer.current) clearTimeout(supabaseSaveTimer.current);
   setActiveScenarioId(null); // suppress autosave (saveToCloud skips a null id) while we build the new row
  } else {
   // Local mode snapshots the outgoing scenario + grows the local list.
   try { await LS.set("scenario:" + scenarioName, JSON.stringify(getState())); } catch(e) {}
   setScenarioList([...scenarioList, name]);
  }
  setScenarioName(name);
  setSalesPrice(1000000); setDownPct(20); _setRateRaw(6.5); setRateCustom(false); setRateAdjs({}); setTerm(30);
  setLoanType("Conventional"); userLoanTypeRef.current = "Conventional"; setAutoJumboSwitch(false); setPropType("Single Family"); setLoanPurpose("Purchase Primary");
  setNonQmRaw(NONQM_DEFAULTS); setFlipRaw(normalizeFlip(null)); setAioRaw(normalizeAio(null)); setSaleAfterRaw(normalizeSaleAfter(null));
  setCity("Alameda"); setPropertyState("California"); setHoa(0); setAnnualIns(defaultAnnualIns(1000000, "Single Family")); setAnnualInsAuto(true); setDiscountPts(0);
  setSellerCredit(0); setRealtorCredit(0); setEmd(0); setEmdPct(3); setEmdPaid(false); setDebts([]); setIncomes([]);
  setOtherIncome(0); setOtherIncome2(0); setAssets([]); setCreditScore(0); setCreditReport(null); setExtraPayment(0); setPayExtra(false);
  setHasSellProperty(false); setOwnsProperties(false); setIsRefi(null); setShowInvestor(false);
  setShowRateLadder(false); setRateLadder({ rungs: [], baseIdx: 0, holdYears: 5, taxMode: "auto", taxManualPct: 0, asOf: "", ltvBand: "", estimated: false });
  setShowVaResidual(null); setVaResidual({ ...DEFAULT_VA_RESIDUAL });
  // Reset Prop 19
  setShowProp19(false); setProp19Eligibility("age55"); setProp19OldTaxableValue(0); setProp19OldSalePrice(0);
  setProp19TransfersUsed(0); setProp19SaleDate(""); setProp19PurchaseDate(""); setProp19RateOverride(0);
  // New scenarios start from the LO's purchase fee sheet (the standard one
  // until they edit it in Settings).
  applyFeeSheet("purchase");
  // Reset completed tabs so new scenario starts fresh (fixes checkbox bug)
  saveCompletedTabs({});
  // Save the new scenario defaults immediately so Compare can read them
  const defaults = freshScenarioState();
  if (scenariosAreCloud) {
   // Create a real cloud row so this scenario is its own saved blueprint (not an
   // overwrite of the active row). The lockstep effect adds it to the sidebar.
   try {
    const created = await apiCreateScenario({ borrower_id: activeBorrower.id, name, type: 'purchase', status: 'draft', created_by: 'lo', state_data: defaults, calc_summary: {}, ...nextSortOrderField() });
    const s = Array.isArray(created) ? created[0] : created;
    if (s?.id) {
     const newId = s.id;
     setBorrowerScenarios(prev => [...prev, s]);
     setActiveScenarioId(newId);
     sync.initSync(defaults, null);
     // The reset applied the LO's default fee sheet to live state; persist that
     // full fresh state (defaults + fees) to the new row using the latest state.
     if (supabaseSaveTimer.current) clearTimeout(supabaseSaveTimer.current);
     supabaseSaveTimer.current = setTimeout(() => { try { saveToCloud(getStateRef.current ? getStateRef.current() : defaults, newId); } catch(e) {} }, 400);
    }
   } catch (e) { console.warn('[Blueprint] Cloud create scenario failed:', e.message); setCloudSyncStatus('error'); setTimeout(() => setCloudSyncStatus(''), 3000); }
  } else {
   try { await LS.set("scenario:" + name, JSON.stringify(defaults)); } catch(e) {}
   try { await LS.set("active-scenario", name); } catch(e) {}
  }
  setNewScenarioName("");
  setShowCompareHint(true);
 };
 const deleteScenario = async (name) => {
  if (isBorrower) {
   const row = cloudRowForName(name);
   if (!row || !borrowerCanManageRow(row) || scenarioList.length <= 1 || !borrowerMode.shareToken) return;
   try { await deleteSharedScenario(borrowerMode.shareToken, row.id); }
   catch (e) { console.warn('[Blueprint] Delete scenario failed:', e.message); return; }
   const remaining = (borrowerScenariosRef.current || []).filter(s => s.id !== row.id);
   borrowerScenariosRef.current = remaining;
   setBorrowerScenarios(remaining);
   if (row.id === activeScenarioId && remaining[0]) await borrowerOpenScenario(remaining[0].id, { skipSave: true });
   return;
  }
  if (scenarioList.length <= 1) return;
  // ── Cloud mode: delete the cloud row; the lockstep effect prunes the sidebar. ──
  if (scenariosAreCloud) {
   const row = cloudRowForName(name);
   if (!row) return;
   try { await deleteScenarioAPI(row.id); }
   catch (e) { console.warn('[Blueprint] Cloud delete scenario failed:', e.message); setCloudSyncStatus('error'); setTimeout(() => setCloudSyncStatus(''), 3000); return; }
   const remaining = borrowerScenarios.filter(s => s.id !== row.id);
   setBorrowerScenarios(remaining);
   if (row.id === activeScenarioId) {
    const next = remaining[0];
    if (next) {
     if (next.state_data) loadState(next.state_data);
     setActiveScenarioId(next.id);
     setScenarioName(next.name || 'Scenario 1');
     sync.initSync(next.state_data, next.locked_fields);
    }
   }
   return;
  }
  const newList = scenarioList.filter(n => n !== name);
  setScenarioList(newList);
  // deleteByName FIRST: it tombstones AND removes the local key in the same
  // synchronous tick (no gap for an in-flight pull to resurrect it), then
  // deletes the cloud row. LS.delete after is belt-and-braces for the
  // signed-out case. Switch away LAST, with skipSave — the old order let
  // switchScenario's "save current" re-write the deleted key (the zombie).
  try { await selfSync.deleteByName?.(name); } catch(e) {}
  try { await LS.delete("scenario:" + name); } catch(e) {}
  if (name === scenarioName) await switchScenario(newList[0], { skipSave: true });
 };
 // Cloud-mode helper: create a copy of `stateData` as a new cloud row for the
 // active client, with a name unique among the client's existing scenarios.
 const cloudDuplicate = async (baseName, stateData, srcType) => {
  const existing = new Set(borrowerScenarios.map(s => s.name || 'Scenario 1'));
  let newName = baseName + " Copy", i = 2;
  while (existing.has(newName)) { newName = baseName + " Copy " + i; i++; }
  try {
   const created = await apiCreateScenario({ borrower_id: activeBorrower.id, name: newName, type: srcType || 'purchase', status: 'draft', created_by: 'lo', state_data: stateData || {}, calc_summary: {}, ...nextSortOrderField() });
   const s = Array.isArray(created) ? created[0] : created;
   if (s?.id) setBorrowerScenarios(prev => [...prev, s]);
  } catch (e) { console.warn('[Blueprint] Cloud duplicate scenario failed:', e.message); setCloudSyncStatus('error'); setTimeout(() => setCloudSyncStatus(''), 3000); }
 };
 const duplicateScenario = async () => {
  if (isBorrower) { await duplicateScenarioByName(scenarioName); return; }
  if (scenariosAreCloud) { await cloudDuplicate(scenarioName, getState(), isRefi ? 'refi' : 'purchase'); setShowCompareHint(true); return; }
  let newName = scenarioName + " Copy";
  let i = 2;
  while (scenarioList.includes(newName)) { newName = scenarioName + " Copy " + i; i++; }
  try { selfSync.clearTombstone?.(newName); } catch(e) {}
  const newList = [...scenarioList, newName];
  setScenarioList(newList);
  try { await LS.set("scenario:" + newName, JSON.stringify(getState())); } catch(e) {}
  setScenarioName(newName);
  try { await LS.set("active-scenario", newName); } catch(e) {}
  setShowCompareHint(true);
 };
 // Duplicate a specific (possibly non-active) scenario without switching to it.
 const duplicateScenarioByName = async (name) => {
  if (isBorrower) {
   const row = cloudRowForName(name);
   if (!row) return;
   let stateData = row.id === activeScenarioId ? getState() : row.state_data;
   if (!stateData) stateData = (await fetchScenarioRow(row.id, borrowerMode.borrower?.id).catch(() => null))?.state_data;
   if (!stateData) return;
   const existing = new Set((borrowerScenariosRef.current || []).map(s => s.name || 'Scenario 1'));
   let newName = (row.name || name) + " Copy", i = 2;
   while (existing.has(newName)) { newName = (row.name || name) + " Copy " + i; i++; }
   await borrowerCreateScenario(newName, stateData, row.type);
   setShowCompareHint(true);
   return;
  }
  if (scenariosAreCloud) {
   const row = cloudRowForName(name);
   if (!row) return;
   const stateData = (row.id === activeScenarioId) ? getState() : (row.state_data || {});
   await cloudDuplicate(row.name || name, stateData, row.type);
   setShowCompareHint(true);
   return;
  }
  let newName = name + " Copy";
  let i = 2;
  while (scenarioList.includes(newName)) { newName = name + " Copy " + i; i++; }
  try { selfSync.clearTombstone?.(newName); } catch(e) {}
  let stateData;
  if (name === scenarioName) { stateData = getState(); }
  else { try { const s = await LS.get("scenario:" + name); stateData = s?.value ? JSON.parse(s.value) : getState(); } catch(e) { stateData = getState(); } }
  const idx = scenarioList.indexOf(name);
  const newList = [...scenarioList];
  newList.splice(idx < 0 ? newList.length : idx + 1, 0, newName);
  setScenarioList(newList);
  try { await LS.set("scenario:" + newName, JSON.stringify(stateData)); } catch(e) {}
  try { await LS.set("scenario-list", JSON.stringify(newList)); } catch(e) {}
  setShowCompareHint(true);
 };
 // Move `fromName` to occupy `toName`'s slot; persist the new order.
 const reorderScenarios = async (fromName, toName) => {
  // ── Cloud rows (LO on a client, or the borrower's share link): one shared
  //    order, scenarios.sort_order (migration 025). Optimistic: every row
  //    gets sort_order = its new index; rolled back if the save fails. ──
  if (scenariosAreCloud || isBorrower) {
   if (!fromName || fromName === toName) return;
   if (isBorrower && (!borrowerCanCreate || !borrowerMode.shareToken)) return; // view-only link
   const names = [...cloudScenarioIndex.names];
   const from = names.indexOf(fromName), to = names.indexOf(toName);
   if (from < 0 || to < 0) return;
   names.splice(from, 1); names.splice(to, 0, fromName);
   const ids = names.map(n => cloudScenarioIndex.byName[n]).filter(Boolean);
   const rank = new Map(ids.map((id, i) => [id, i]));
   const prevRows = borrowerScenariosRef.current || borrowerScenarios;
   const nextRows = prevRows.map(r => rank.has(r.id) ? { ...r, sort_order: rank.get(r.id) } : r);
   const changed = nextRows.filter(r => {
    const before = prevRows.find(p => p.id === r.id);
    return rank.has(r.id) && (before?.sort_order ?? null) !== r.sort_order;
   });
   if (!changed.length) return;
   borrowerScenariosRef.current = nextRows;
   setBorrowerScenarios(nextRows);
   const revert = () => {
    // Only undo if nothing newer replaced the list meanwhile.
    if (borrowerScenariosRef.current !== nextRows) return;
    borrowerScenariosRef.current = prevRows;
    setBorrowerScenarios(prevRows);
   };
   if (isBorrower) {
    try { await reorderSharedScenarios(borrowerMode.shareToken, ids); }
    catch (e) { console.warn('[Blueprint] Reorder scenarios failed:', e.message); revert(); }
    return;
   }
   try { await Promise.all(changed.map(r => apiUpdateScenario({ id: r.id, sort_order: r.sort_order }))); }
   catch (e) {
    console.warn('[Blueprint] Cloud reorder scenarios failed:', e.message);
    revert();
    setCloudSyncStatus('error'); setTimeout(() => setCloudSyncStatus(''), 3000);
   }
   return;
  }
  if (!fromName || fromName === toName) return;
  const from = scenarioList.indexOf(fromName);
  const to = scenarioList.indexOf(toName);
  if (from < 0 || to < 0) return;
  const newList = [...scenarioList];
  newList.splice(from, 1);
  newList.splice(to, 0, fromName);
  setScenarioList(newList);
  try { await LS.set("scenario-list", JSON.stringify(newList)); } catch(e) {}
 };
 const renameScenario = async (oldName, newName) => {
  if (isBorrower) {
   const row = cloudRowForName(oldName);
   const nm = (newName || "").trim();
   if (!row || !borrowerCanManageRow(row) || !nm || nm === oldName || scenarioList.includes(nm) || !borrowerMode.shareToken) return;
   try { await renameSharedScenario(borrowerMode.shareToken, row.id, nm); }
   catch (e) { console.warn('[Blueprint] Rename scenario failed:', e.message); return; }
   setBorrowerScenarios(prev => prev.map(s => s.id === row.id ? { ...s, name: nm } : s));
   return;
  }
  if (!newName || newName === oldName || scenarioList.includes(newName)) return;
  // ── Cloud mode: rename the cloud row; the lockstep effect relabels the sidebar. ──
  if (scenariosAreCloud) {
   const row = cloudRowForName(oldName);
   if (!row) return;
   try { await apiUpdateScenario({ id: row.id, name: newName }); }
   catch (e) { console.warn('[Blueprint] Cloud rename scenario failed:', e.message); setCloudSyncStatus('error'); setTimeout(() => setCloudSyncStatus(''), 3000); return; }
   setBorrowerScenarios(prev => prev.map(s => s.id === row.id ? { ...s, name: newName } : s));
   if (row.id === activeScenarioId) setScenarioName(newName);
   return;
  }
  try {
   const old = await LS.get("scenario:" + oldName);
   if (old) await LS.set("scenario:" + newName, old.value);
   await LS.delete("scenario:" + oldName);
  } catch(e) {}
  // Rename the cloud copy in place so the old name doesn't resync as a dupe.
  try { await selfSync.renameByName?.(oldName, newName); } catch(e) {}
  const newList = scenarioList.map(n => n === oldName ? newName : n);
  setScenarioList(newList);
  try { await LS.set("scenario-list", JSON.stringify(newList)); } catch(e) {}
  if (scenarioName === oldName) {
   setScenarioName(newName);
   try { await LS.set("active-scenario", newName); } catch(e) {}
  }
 };
 // ── LO: who sees a scenario on the borrower's share link (Christo 2026-10-12) ──
 // 'editable' (default) | 'view_only' | 'hidden'. Cloud clients only — a local
 // scenario has no borrower. Optimistic, rolled back if Ops rejects it.
 const setScenarioVisibility = async (name, value) => {
  if (!scenariosAreCloud || isBorrower) return;
  if (!['editable', 'view_only', 'hidden'].includes(value)) return;
  const row = cloudRowForName(name);
  if (!row) return;
  const prevVal = row.borrower_visibility || 'editable';
  if (prevVal === value) return;
  setBorrowerScenarios(prev => prev.map(s => s.id === row.id ? { ...s, borrower_visibility: value } : s));
  try { await apiUpdateScenario({ id: row.id, borrower_visibility: value }); }
  catch (e) {
   console.warn('[Blueprint] Scenario visibility change failed:', e.message);
   setBorrowerScenarios(prev => prev.map(s => s.id === row.id ? { ...s, borrower_visibility: prevVal } : s));
   setCloudSyncStatus('error'); setTimeout(() => setCloudSyncStatus(''), 3000);
  }
 };
 const [editingScenarioName, setEditingScenarioName] = useState(null);
 const [editScenarioValue, setEditScenarioValue] = useState("");
 const [scnMenu, setScnMenu] = useState(null); // sidebar scenario kebab menu: {name,x,y}
 // Sidebar "New scenario" menu (Chris 2026-11-23): fresh, a copy of the one
 // on screen, or (loan officers) the client's Arive file as it stands now.
 const [newScnMenu, setNewScnMenu] = useState(null); // {x, y}: the button's top-left
 const [newScnNote, setNewScnNote] = useState("");   // "Importing…" / what went wrong
 const addFreshScenario = async () => {
  let name = "New Scenario", i = 2;
  while (scenarioList.includes(name)) { name = "New Scenario " + i; i++; }
  await createScenario(name, { fresh: true });
 };
 const addAriveScenario = async () => {
  const email = String(activeBorrower?.email || "").trim().toLowerCase();
  // No client open, or no email to find their file by: search Arive by hand.
  const searchByHand = () => { setImportArivePrefill(activeBorrower?.name || ""); setImportAriveOpen(true); };
  if (!activeBorrower?.id || !email) { searchByHand(); return; }
  setNewScnNote("Importing from Arive...");
  try {
   const { results } = await searchAriveLoans(email);
   const mine = (results || []).filter(r => String(r.email || "").trim().toLowerCase() === email)
    .sort((a, b) => (Number(!!a.archived) - Number(!!b.archived)) || String(b.modified || "").localeCompare(String(a.modified || "")));
   if (!mine.length) { setNewScnNote(""); searchByHand(); return; }
   // Save the scenario on screen to its own row and drop pending saves first,
   // so nothing queued for it lands on the imported one (as createScenario).
   if (scenariosAreCloud && activeScenarioId) {
    const outgoing = getState(); const outSummary = buildCalcSummary();
    setBorrowerScenarios(prev => prev.map(x => x.id === activeScenarioId ? { ...x, state_data: outgoing, calc_summary: outSummary } : x));
    try { await apiUpdateScenario({ id: activeScenarioId, state_data: outgoing, calc_summary: outSummary }); } catch (e) { console.warn('[Blueprint] save-outgoing-before-import failed:', e.message); }
    if (saveTimer.current) clearTimeout(saveTimer.current); pendingSaveRef.current = null;
    if (supabaseSaveTimer.current) clearTimeout(supabaseSaveTimer.current);
   }
   await handleImportAriveLoan(mine[0]);
   setNewScnNote("");
  } catch (e) {
   setNewScnNote(e?.message || "Could not reach Arive. Try again.");
   setTimeout(() => setNewScnNote(""), 6000);
  }
 };
 useEscape(!!scnMenu, () => { setScnMenu(null); setScnDeleteArm(null); });
 // When Delete was armed: a confirm click inside 400ms is the second half of a
 // double-click, not a decision (QA 2026-10-27: a double-click deleted the
 // scenario, then clicked through to the nav item under the closed menu).
 const scnDeleteArmAt = useRef(0);
 // Borrower delete is two-step: the LO's copy is only recoverable from the LO side.
 const [scnDeleteArm, setScnDeleteArm] = useState(null);
 const [dragScenario, setDragScenario] = useState(null);
 const [dragOverScenario, setDragOverScenario] = useState(null);
 // Quick metrics calculator for compare view
 // `basis` carries the on-screen option's real closing costs so estimated
 // columns share its fee basis (title, escrow, lender fees are ~identical
 // across options in one file) instead of a flat 2.5% that made live-vs-est
 // breakevens incomparable. Only discount points differ per option.
 const calcQuickMetrics = (s, basis = null) => {
  if (!s) return null;
  const costsFor = (loanAmt, refi) => (basis && basis.isRefi === !!refi && basis.closing > 0)
   ? Math.max(0, basis.closing - (basis.points || 0) + loanAmt * (Number(s.discountPts) || 0) / 100)
   : loanAmt * 0.025;
  const sp = s.salesPrice || 1000000;
  // Fix & Flip: the same sizing as the live engine (lib/flip.js).
  const qFlip = isFlip(s.loanType) && !s.isRefi ? flipSizing({ price: sp, flip: s.flip, state: s.propertyState || propertyState, rate: s.rate || 0 }) : null;
  const dp = qFlip ? qFlip.down : sp * (s.downPct || 20) / 100;
  // 1st + HELOC: same split and estimated-rate rule as the live engine.
  const qNonQm = { ...NONQM_DEFAULTS, ...(s.nonQm || {}) };
  const qHelocRate = Number(qNonQm.helocRate) > 0 ? Number(qNonQm.helocRate) : (s.rate || 6.5) + HELOC_RATE_EST_SPREAD;
  const qPiggy = s.loanType === "HELOC" && !s.isRefi ? computePiggyback({ price: sp, downPct: s.downPct || 20, firstLtv: Math.min(80, Number(qNonQm.helocFirstLtv) || 80) / 100 }) : null;
  const helocPmt = qPiggy ? qPiggy.heloc * qHelocRate / 100 / 12 : 0;
  const baseLoan = qPiggy ? qPiggy.first : qFlip ? qFlip.base : sp - dp;
  const ltv = sp > 0 ? baseLoan / sp : 0;
  const fhaUp = s.loanType === "FHA" ? baseLoan * 0.0175 : 0;
  const vaFF = s.loanType === "VA" ? baseLoan * 0.023 : 0;
  const loan = baseLoan + fhaUp + vaFF + (qFlip ? qFlip.holdback : 0);
  const n = (s.term || 30) * 12;
  const pi = (isFlip(s.loanType) && !s.isRefi) || isAio(s.loanType) ? loan * (s.rate || 6.5) / 1200 : calcPI(loan, s.rate || 6.5, s.term || 30); // shared engine (re-audit L-1, was inline dup)
  const qAutoRate = getAutoTaxRate(s.propertyState || propertyState, s.city || city);
  const qTaxRate = taxBaseRateOverride > 0 ? taxBaseRateOverride / 100 : qAutoRate;
  const qLP = s.loanPurpose || loanPurpose;
  const qIsPrimary = qLP === "Purchase Primary" || qLP === "Refi Rate/Term" || qLP === "Refi Cash-Out";
  const qExempt = taxExemptionLocked ? (qIsPrimary ? 7000 : 0) : (taxExemptionOverride || 0);
  const yearlyTax = Math.max(0, sp - qExempt) * qTaxRate + (fixedAssessments || 0);
  const monthlyTax = yearlyTax / 12;
  const ins = (s.annualIns || 1500) / 12;
  let mi = 0;
  if (s.loanType === "FHA") mi = loan * 0.0055 / 12;
  else if (!["VA", "DSCR", "Fix & Flip", "Asset Qualifier", "HELOC", "All In One"].includes(s.loanType) && ltv > 0.8) mi = loan * 0.005 / 12;
  const hoaM = s.hoa || 0;
  const monthlyPayment = pi + monthlyTax + ins + mi + hoaM + helocPmt;
  const totalInt = pi * n - loan;
  // simplified cash to close
  const closingCosts = costsFor(loan, false);
  const prepaids = yearlyTax * 0.4 + (s.annualIns || 1500) + (loan * (s.rate || 6.5) / 100 / 365 * 15);
  const cashToClose = dp + closingCosts + prepaids - (s.sellerCredit || 0) - (s.realtorCredit || 0) + (qFlip ? qFlip.cashAdj : 0);
  // simplified DTI (including REO with linked debts)
  // Same income rules as the live engine (was summing a nonexistent
  // `inc.monthly`, so every non-active option's DTI read 0 — fixed 2026-09-23).
  const monthlyInc = quickIncomeMonthly(s.incomes, VARIABLE_PAY_TYPES) + (s.otherIncome || 0) + (s.otherIncome2 || 0);
  const debtArr = s.debts || [];
  const reoArr = (s.reos || []).filter(r => !isSubjectReo(r));
  // Identify linked debts — only exclude those linked to a RENTAL (lib/reoDti.js reoNetsRent)
  const investReoIds = new Set(reoArr.filter(reoNetsRent).map(r => String(r.id)));
  const linkedIds = new Set(debtArr.filter(d => d.linkedReoId && investReoIds.has(d.linkedReoId) && (d.type === "Mortgage" || d.type === "HELOC")).map(d => d.id));
  const monthlyDebts = debtArr.filter(d => !linkedIds.has(d.id)).reduce((sum, d) => sum + (d.payment || d.monthly || 0), 0);
  // Rentals (investment, or a rented departing home): 75% netting
  let reoInvNet = 0;
  reoArr.filter(reoNetsRent).forEach(r => {
   const linked = debtArr.filter(d => d.linkedReoId === String(r.id));
   const linkedPmt = linked.reduce((sum, d) => sum + (Number(d.monthly || d.payment) || 0), 0);
   const pitia = linked.length > 0 ? linkedPmt + (r.includesTI ? 0 : ((Number(r.reoTax)||0)+(Number(r.reoIns)||0)+(Number(r.reoHoa)||0))) : (Number(r.payment) || 0) + (r.includesTI ? 0 : ((Number(r.reoTax)||0)+(Number(r.reoIns)||0)+(Number(r.reoHoa)||0)));
   reoInvNet += ((Number(r.rentalIncome) || 0) * 0.75) - pitia;
  });
  // Primary/Second Home: full PITIA as debt
  let reoPrimDebt = 0;
  reoArr.filter(r => !reoNetsRent(r)).forEach(r => {
   const linked = debtArr.filter(d => d.linkedReoId === String(r.id));
   const extraTI = r.includesTI ? 0 : ((Number(r.reoTax)||0)+(Number(r.reoIns)||0)+(Number(r.reoHoa)||0));
   if (linked.length > 0) { reoPrimDebt += extraTI; }
   else { reoPrimDebt += (Number(r.payment) || 0) + extraTI; }
  });
  const reoIncAdd = reoInvNet > 0 ? reoInvNet : 0;
  const reoDebtAdd = (reoInvNet < 0 ? Math.abs(reoInvNet) : 0) + reoPrimDebt;
  const qualInc = monthlyInc + reoIncAdd;
  const dtiFor = (housing) => qualInc > 0 ? (housing + monthlyDebts + reoDebtAdd) / qualInc : null;
  // ── Refi option (not the one on screen): estimate against its current loan
  // instead of running it through purchase math (Compare rebuild 2026-09-23).
  if (s.isRefi) {
   const curRate = Number(s.refiCurrentRate) || 0;
   // No statement balance → work it out from the original note like the live
   // engine's Flow 2 (amortize from the close date, net of the first-payment lag).
   let curBal = Number(s.refiCurrentBalance) || 0;
   let rem = Number(s.refiRemainingMonths) || 0;
   const origAmt = Number(s.refiOriginalAmount) || 0, origTerm = Number(s.refiOriginalTerm) || 30;
   if (curBal <= 0 && origAmt > 0 && s.refiClosedDate) {
    const cd = new Date(s.refiClosedDate + "T00:00:00");
    if (!isNaN(cd)) {
     const now = new Date();
     const elapsed = Math.max(0, (now.getFullYear() - cd.getFullYear()) * 12 + (now.getMonth() - cd.getMonth()) - 1); // 1 = REFI_FIRST_PMT_LAG (scoped inside the engine)
     curBal = calcBalance(origAmt, curRate, origTerm, elapsed);
     if (rem <= 0) rem = Math.max(0, origTerm * 12 - elapsed);
    }
   }
   const curPI = (curBal > 0 && curRate > 0 && rem > 0) ? calcPI(curBal, curRate, rem / 12) : (Number(s.refiCurrentPayment) || 0);
   const curMI = Number(s.refiCurrentMI) || 0;
   // Standalone HELOC: the first stays, so the "new" payment is the current
   // one plus the HELOC's interest on what's drawn — never a savings.
   if (s.loanType === "HELOC") {
    const hv = Number(s.refiHomeValue) || 0;
    const ln = computeStandaloneLine({ homeValue: hv, firstBalance: curBal, requested: qNonQm.helocLine });
    const drawn = qNonQm.helocDraw !== null && qNonQm.helocDraw !== undefined && qNonQm.helocDraw !== "" ? Math.min(ln.line, Number(qNonQm.helocDraw) || 0) : ln.line;
    const io = drawn * qHelocRate / 100 / 12;
    const rTax = (Number(s.refiAnnualTax) || 0) / 12, rIns = (Number(s.refiAnnualIns) || 0) / 12;
    const payment = curPI + curMI + io + rTax + rIns;
    return {
     isRefi: true, rate: qHelocRate, term: s.term || 30, loanType: "HELOC",
     monthlyPayment: payment, pi: io, mi: curMI, monthlyTax: rTax, ins: rIns, hoaM: 0,
     curPiMi: curPI + curMI, savings: -io, breakeven: null,
     closingCosts: 0, cashOut: drawn, loan: ln.line, ltv: ln.cltv, rateDrop: null, intSaved: null,
     dti: dtiFor(curPI + curMI + rTax + rIns + ln.line * qHelocRate / 100 / 12), monthlyInc: qualInc,
     netSeries: null,
    };
   }
   const cashOut = s.refiPurpose === "Cash-Out" ? (Number(s.refiCashOut) || 0) : 0;
   const newLoan = curBal + cashOut;
   const value = Number(s.refiHomeValue) || 0;
   const rLtv = value > 0 ? newLoan / value : 0;
   const rRate = s.rate || 6.5, rTerm = s.term || 30, rType = s.loanType || "Conventional";
   const newPI = calcPI(newLoan, rRate, rTerm);
   const newMI = rType === "FHA" ? newLoan * 0.0055 / 12 : ((rType === "Conventional" && rLtv > 0.8) ? newLoan * 0.005 / 12 : 0);
   const rTax = (Number(s.refiAnnualTax) || 0) / 12, rIns = (Number(s.refiAnnualIns) || 0) / 12;
   const closing = costsFor(newLoan, true);
   const savings = (curPI + curMI) - (newPI + newMI);
   const payment = newPI + newMI + rTax + rIns;
   const curRemainingInt = rem > 0 ? curPI * rem - curBal : null;
   const newTotalInt = newPI * rTerm * 12 - newLoan;
   return {
    isRefi: true, rate: rRate, term: rTerm, loanType: rType,
    monthlyPayment: payment, pi: newPI, mi: newMI, monthlyTax: rTax, ins: rIns, hoaM: 0,
    curPiMi: curPI + curMI, savings, breakeven: savings > 0 ? Math.ceil(closing / savings) : null,
    closingCosts: closing, cashOut: cashOut - closing, loan: newLoan, ltv: rLtv, rateDrop: curRate > 0 ? curRate - rRate : null,
    intSaved: curRemainingInt == null ? null : curRemainingInt - newTotalInt,
    dti: dtiFor(payment), monthlyInc: qualInc,
    netSeries: refiNetSavingsSeries({ savings, closingCosts: closing, years: 10 }),
   };
  }
  const miMode = miModeFor(s.loanType || "Conventional", ltv, s.downPct || 20);
  // Rent the borrower collects — same rule as the live engine's ladderRentCredit
  // (investment, or a primary with rentable units), so Compare can show net payment.
  const qPropType = s.propType || "Single Family";
  const rent = (qLP === "Purchase Investment" || (qLP === "Purchase Primary" && getRentalUnits(qPropType, s.occupiedUnits) > 0)) ? (Number(s.subjectRentalIncome) || 0) : 0;
  return { isRefi: false, salesPrice: sp, downPct: s.downPct || 20, downAmt: dp, rate: s.rate || 6.5, term: s.term || 30, loanType: s.loanType || "Conventional", loan, pi, monthlyPayment, cashToClose, closingCosts, dti: dtiFor(monthlyPayment), totalInt, monthlyInc: qualInc, monthlyTax, ins, mi, miMode, hoaM, ltv,
   rent, loanPurpose: qLP, propType: qPropType, units: UNIT_COUNT[qPropType] || 1,
   // Estimated APR on the same finance-charge basis as the live engine
   // (lender fees + points + financed upfront MI), for the screenshot disclosure.
   apr: calcAPR(loan, s.rate || 6.5, s.term || 30, ["underwritingFee", "adminFee", "lenderWireFee", "processingFee"].reduce((a, k) => a + (Number(s[k] ?? { underwritingFee, adminFee, lenderWireFee, processingFee }[k]) || 0), 0) + loan * (Number(s.discountPts) || 0) / 100 + fhaUp + vaFF),
   costSeries: borrowCostSeries({ loan, rate: s.rate || 6.5, termYears: s.term || 30, miMonthly: mi, miMode, value: sp, closingCosts }) };
 };
 // Load all scenarios for compare view
 const loadCompareData = async () => {
  setCompareLoading(true);
  try {
   // Force-save current scenario so storage is up-to-date (local mode only —
   // cloud mode reads non-active states from the in-memory cloud rows).
   // Share-link borrowers compare their shared rows (Ops already dropped the
   // hidden ones) and never touch localStorage (2026-10-12).
   const fromCloud = scenariosAreCloud || isBorrower;
   if (!fromCloud) { try { await LS.set("scenario:" + scenarioName, JSON.stringify(getState())); } catch(e) {} }
   const results = [];
   // Live figures for the option on screen — same shape calcQuickMetrics
   // returns, so every column of the Compare table reads the same keys.
   const liveMiMode = miModeFor(loanType, calc.ltv, downPct);
   const liveMetrics = calc.heloc && calc.heloc.standalone ? {
    isRefi: true, rate: calc.heloc.rate, term, loanType,
    monthlyPayment: calc.displayPayment, pi: calc.heloc.pmts.ioPayment, mi: calc.refiCurrentMI || 0, monthlyTax: calc.refiCurMonthlyTax, ins: calc.refiCurMonthlyIns, hoaM: 0,
    curPiMi: (calc.refiEffPI || 0) + (calc.refiCurrentMI || 0), savings: -calc.heloc.pmts.ioPayment, breakeven: null,
    closingCosts: 0, cashOut: calc.heloc.pmts.drawn, loan: calc.heloc.line.line, ltv: calc.heloc.line.cltv,
    rateDrop: null, intSaved: null, dti: calc.yourDTI, monthlyInc: calc.qualifyingIncome, netSeries: null,
   } : isRefi ? {
    isRefi: true, rate, term, loanType,
    monthlyPayment: calc.refiNewTotalPmt, pi: calc.refiNewPi, mi: calc.refiNewMI, monthlyTax: calc.refiNewMonthlyTax, ins: calc.refiNewMonthlyIns, hoaM: 0,
    curPiMi: (calc.refiEffPI || 0) + (calc.refiCurrentMI || 0), savings: calc.refiPiMiSavings,
    breakeven: calc.refiBreakevenMonths > 0 ? calc.refiBreakevenMonths : null,
    closingCosts: calc.totalClosingCosts, cashOut: calc.refiNetCashInHand, loan: calc.refiNewLoanAmt, ltv: calc.refiNewLTV,
    rateDrop: calc.refiRateDrop, intSaved: calc.refiIntSavings, dti: calc.yourDTI, monthlyInc: calc.qualifyingIncome,
    netSeries: refiNetSavingsSeries({ savings: calc.refiPiMiSavings, closingCosts: calc.totalClosingCosts, years: 10 }),
   } : {
    isRefi: false, salesPrice, downPct, downAmt: calc.dp, rate, term, loanType, loan: calc.loan, pi: calc.pi,
    // Full PITI + HOA, same basis as the estimated columns (displayPayment
    // drops tax/ins when escrow is off, which would skew the comparison).
    monthlyPayment: calc.housingPayment, cashToClose: calc.cashToClose, closingCosts: calc.totalClosingCosts,
    dti: calc.yourDTI, totalInt: calc.totalIntStandard, monthlyInc: calc.qualifyingIncome,
    monthlyTax: calc.monthlyTax, ins: calc.ins, mi: calc.monthlyMI, miMode: liveMiMode, hoaM: hoa, ltv: calc.ltv,
    rent: calc.ladderRentCredit || 0, loanPurpose, propType, units: UNIT_COUNT[propType] || 1, apr: calc.apr,
    costSeries: borrowCostSeries({ loan: calc.loan, rate, termYears: term, miMonthly: calc.monthlyMI, miMode: liveMiMode, value: salesPrice, closingCosts: calc.totalClosingCosts }),
   };
   // Build STRICTLY from the current scenario list so a just-deleted scenario
   // can't ghost into the cards. The active scenario (scenarioName) uses live
   // calc values; the rest load from storage (local) or the cloud row (cloud).
   // If scenarioName isn't in the list yet (mid-switch after a delete), it
   // simply isn't shown until things settle.
   for (const name of scenarioList) {
    if (name === scenarioName) {
     results.push({ name, metrics: liveMetrics, isCurrent: true, state: getState() });
    } else {
     try {
      let s = null;
      if (fromCloud) {
       const row = cloudRowForName(name);
       s = row?.state_data || null;
       // View-only links get no state_data from /api/share — read the row
       // (RLS-scoped to this borrower, hidden rows never come back).
       if (!s && isBorrower && row?.id) s = (await fetchScenarioRow(row.id, borrowerMode.borrower?.id))?.state_data || null;
      } else {
       const res = await LS.get("scenario:" + name);
       s = (res && res.value) ? JSON.parse(res.value) : null;
      }
      if (s) {
       const m = calcQuickMetrics(s, { isRefi, closing: calc.totalClosingCosts, points: calc.pointsCost });
       if (m) results.push({ name, metrics: m, isCurrent: false, state: s });
      }
     } catch(e) { /* skip broken scenarios */ }
    }
   }
   setCompareData(results);
  } catch(e) { console.error("Compare load error", e); }
  setCompareLoading(false);
 };
 // Auto-load compare data when switching to compare tab, AND whenever the
 // scenario list or active scenario changes (so deleting/renaming/switching a
 // scenario refreshes the side-by-side cards instead of showing stale data).
 // eslint-disable-next-line react-hooks/exhaustive-deps
 React.useEffect(() => { if (tab === "compare") loadCompareData(); }, [tab, scenarioName, scenarioList, borrowerScenarios]);
 React.useEffect(() => { window.scrollTo({ top: 0, behavior: "instant" }); const mc = document.querySelector('.bp-main-content'); if (mc) mc.scrollTop = 0; }, [tab]);
 React.useEffect(() => { if (loanType === "FHA" || loanType === "VA") { setIncludeEscrow(true); setEscrowInsWaived(false); setRefiNewEscrowTax(true); setRefiNewEscrowIns(true); } }, [loanType]);
 // Escrow flags are per-loan AND per-component (tax/insurance) — see the
 // refiCurEscrow*/refiNewEscrow* state block. includeEscrow remains the
 // purchase flow's single master toggle.
 // Auto-disable Prop 19 tab when leaving California (Prop 19 is CA-specific)
 React.useEffect(() => { if (propertyState !== "California" && showProp19) setShowProp19(false); }, [propertyState]);
 // Auto-disable Prop 19 tab when switching to refinance (Prop 19 applies to purchases)
 React.useEffect(() => { if (isRefi && showProp19) setShowProp19(false); }, [isRefi]);
 React.useEffect(() => {
  // Sync affordability inputs when user lands on Qualify OR Overview (Overview embeds Qualify).
  // Don't reference `calc.X` in the dep array — `calc` is declared later in this component (TDZ).
  if (tab === "qualify" || tab === "overview") {
   setConfirmAffordApply(false);
   if (calc.qualifyingIncome > 0) setAffordIncome(Math.round(calc.qualifyingIncome));
   if ((calc.totalMonthlyDebts + calc.reoNegativeDebt) > 0) setAffordDebts(Math.round(calc.totalMonthlyDebts + calc.reoNegativeDebt));
   if (calc.totalForClosing > 0) setAffordDown(calc.totalForClosing);
   if (rate > 0) setAffordRate(rate);
   if (term > 0) setAffordTerm(term);
   if (loanType) { setAffordLoanType(loanType); setAffordTargetDTI(loanType === "FHA" ? 56.99 : loanType === "VA" ? 60 : loanType === "Jumbo" ? 43 : 50); }
  }
 }, [tab]);
 const generateSummaryText = () => {
  const c = calc;
  const lines = [];
  const ln = (t, v) => lines.push(`${t}: ${v || ""}`);
  const sep = () => lines.push("─".repeat(40));
  lines.push(isRefi ? "REFINANCE ESTIMATE" : "PURCHASE ESTIMATE");
  lines.push("FOR ILLUSTRATIVE PURPOSES ONLY. NOT AN OFFICIAL QUOTE");
  lines.push(`Scenario: ${scenarioName}`);
  if (borrowerName) lines.push(`Prepared for: ${borrowerName}`);
  lines.push(`Prepared by: ${loanOfficer || "Loan Officer"}${loNmls ? " · NMLS #" + loNmls : ""}`);
  if (companyName) lines.push(`${companyName}${companyNmls ? " · NMLS #" + companyNmls : ""}`);
  if (loPhone) lines.push(`Phone: ${loPhone}`);
  if (loEmail) lines.push(`Email: ${loEmail}`);
  if (realtorPartner) { lines.push(`Realtor: ${realtorPartner.name}${realtorPartner.brokerage ? " · " + realtorPartner.brokerage : ""}${realtorPartner.dre ? " · DRE #" + realtorPartner.dre : ""}`); if (realtorPartner.phone) lines.push(`Realtor Phone: ${realtorPartner.phone}`); }
  lines.push(`Date: ${new Date().toLocaleDateString()}`);
  sep();
  if (isRefi) {
   lines.push("CURRENT LOAN");
   ln("  Balance", fmt(c.refiEffBalance));
   ln("  Rate", refiCurrentRate + "%");
   ln("  P&I Payment", fmt(c.refiEffPI));
   ln("  Remaining", c.refiEffRemaining + " months");
   ln("  Total Payment (PITI)", fmt(c.refiCurTotalPmt));
   sep();
   lines.push("PROPOSED NEW LOAN");
   ln("  Loan Amount", fmt(c.refiNewLoanAmt));
   ln("  Rate", rate + "%");
   ln("  Term", term + " years");
   ln("  Type", loanType);
   ln("  P&I Payment", fmt(c.refiNewPi));
   if (refiPurpose === "Cash-Out") ln("  Cash Out", fmt(refiCashOut));
   sep();
   lines.push("SAVINGS");
   ln((c.refiLienPmtSaved > 0 || c.refiDebtPmtSaved > 0) ? "  Monthly P&I + Debt Savings" : "  Monthly P&I Savings", fmt(c.refiMonthlySavings));
   if (c.refiDebtPmtSaved > 0) ln("  Debt Payments Retired", fmt(c.refiDebtPmtSaved) + "/mo");
   ln("  Monthly Total Savings", fmt(c.refiMonthlyTotalSavings));
   ln("  Closing Costs", fmt(c.totalClosingCosts));
   ln("  Breakeven", c.refiBreakevenMonths + " months");
   ln("  Lifetime Interest Savings", fmt(c.refiIntSavings));
   sep();
   lines.push("NET CASH OUT");
   ln("  New Loan Amount", fmt(c.refiNetNewLoan));
   ln("  Closing Costs", "-" + fmt(c.refiNetClosingCosts));
   ln("  Prepaids & Escrow", "-" + fmt(c.refiNetPrepaids));
   ln((c.refiSecondPayoffAmt > 0 || c.refiThirdPayoffAmt > 0 || c.refiDebtPayoffTotal > 0) ? `  Payoffs (${c.refiLienLabel})` : "  Current Loan Payoff", "-" + fmt(c.refiNetPayoff));
   if (c.refiNetCredits >= 0.5) ln("  Credits to Borrower", fmt(c.refiNetCredits));
   ln("  Estimated Cash Out", fmt(c.refiEstCashOut));
   if (c.refiSkipPmtAmt > 0) ln("  Skip " + refiSkipMonths + " Payment(s)", "+" + fmt(c.refiSkipPmtAmt));
   if (c.refiEscrowRefund > 0) ln("  Escrow Balance Refund", "+" + fmt(c.refiEscrowRefund));
   ln("  NET CASH IN HAND", fmt(c.refiNetCashInHand));
   sep();
   lines.push("3-POINT REFI TEST");
   ln("  1. Rate Drop ≥ 0.50%", `${c.refiRateDrop.toFixed(2)}% → ${c.refiTest1Pass ? "✓ PASS" : "✗ FAIL"}`);
   ln("  2. Breakeven < 2 Years", `${c.refiBreakevenMonths} mos → ${c.refiTest2Pass ? "✓ PASS" : "✗ FAIL"}`);
   ln("  3. Payoff 1yr+ Faster", `${c.refiAccelPayoff.yearsFaster.toFixed(1)} yrs → ${c.refiTest3Pass ? "✓ PASS" : "✗ FAIL"}`);
   ln("  Score", `${c.refiTestScore}/3`);
  } else {
   lines.push("PROPERTY");
   if (propertyTBD) ln("  Address", "TBD");
   else if (propertyAddress) ln("  Address", propertyAddress);
   ln("  Location", `${city}, ${propertyState}${propertyZip ? " " + propertyZip : ""}${propertyCounty ? " (" + propertyCounty + " Co.)" : ""}`);
   ln("  Purchase Price", fmt(salesPrice));
   ln("  Down Payment", `${fmt(c.dp)} (${downPct}%)`);
   ln("  Loan Amount", fmt(c.loan));
   if (c.fhaUp > 0) ln("  FHA UFMIP (financed)", fmt(c.fhaUp));
   if (c.vaFundingFee > 0) ln("  VA Funding Fee (financed)", fmt(c.vaFundingFee));
   ln("  Loan Type", `${loanType} · ${term}yr`);
   ln("  Interest Rate", rate + "%");
   ln("  Category", c.loanCategory);
   sep();
   lines.push("MONTHLY PAYMENT");
   ln("  Principal & Interest", fmt(c.pi));
   ln("  Property Tax", fmt(c.monthlyTax));
   ln("  Insurance", fmt(c.ins));
   if (c.monthlyMI > 0) ln("  Mortgage Insurance", fmt(c.monthlyMI));
   if (hoa > 0) ln("  HOA", fmt(hoa));
   ln("  TOTAL", fmt(c.housingPayment));
   sep();
   lines.push("CLOSING");
   ln("  Closing Costs", fmt(c.totalClosingCosts));
   ln("  Prepaids & Escrow", fmt(c.totalPrepaidExp));
   ln("  Cash to Close", fmt(c.cashToClose));
  }
  sep();
  lines.push("");
  lines.push("DISCLAIMER: This is a hypothetical estimate for illustrative purposes only.");
  lines.push("It is NOT a loan offer, pre-approval, or commitment to lend.");
  lines.push("Contact a licensed loan officer for an official quote.");
  return lines.join("\n");
 };
 // PDF strategy (Christo 7.24): ONE document per mode. PURCHASE = the Fees
 // Worksheet (FeesWorksheetPdf.jsx). REFI = the Refi Savings Summary
 // (RefiSummaryPdf.jsx) on EVERY surface — download buttons, share card,
 // print, and the email attachment. The legacy HTML refi estimate is retired
 // (it was a second, diverging version of the same numbers).
 const buildRefiSummaryProps = (includeFees) => ({
  ...buildWorksheetProps(),
  includeFees,
  // Current-loan facts the fees worksheet never needed
  // The ARM view prices the current loan at a future adjustment; the PDF
  // prints that rate and says which adjustment it is.
  refiCurrentRate: calc.refiCurRateEff ?? refiCurrentRate,
  refiArmViewLabel: calc.armViewStep ? `Current loan shown after the ${calc.armViewStep.date.toLocaleDateString("en-US", { month: "long", year: "numeric" })} adjustment, worst case: ${calc.armViewStep.rate.toFixed(3)}%, ${fmt(calc.armViewStep.payment)}/mo P&I.` : "",
  refiOriginalTerm, refiClosedDate, refiEscrowBalance, refiCurrentMI,
  refiSecondKind, refiShowTaxIns, refiPdfHousehold,
 });
 const renderRefiSummaryBlob = async (includeFees) => {
  const [{ pdf }, { RefiSummaryDoc }] = await Promise.all([
   import("@react-pdf/renderer"),
   import("./lib/RefiSummaryPdf.jsx"),
  ]);
  return pdf(React.createElement(RefiSummaryDoc, buildRefiSummaryProps(includeFees))).toBlob();
 };
 // ── Live PDF preview panel state (Christo 2026-08-04) ──
 // A docked, resizable RIGHT panel (the Ops right-panel pattern) that opens
 // automatically on a refi. Open state and width persist per device. The
 // fingerprint memo and render effect live BELOW the calc definition.
 const [refiPreviewOpen, setRefiPreviewOpen] = useState(() => {
  try { return localStorage.getItem('bp_refi_preview_open') !== '0'; } catch { return true; }
 });
 useEffect(() => {
  try { localStorage.setItem('bp_refi_preview_open', refiPreviewOpen ? '1' : '0'); } catch { /* ignore */ }
 }, [refiPreviewOpen]);
 const [refiPreviewBlob, setRefiPreviewBlob] = useState(null);
 // Summary ⇄ Statement toggle. Statements are per-scenario documents in
 // private Supabase Storage (via the Ops API) — several per blueprint (e.g. a
 // first lien plus a HELOC), flipped between with chips, and readable by
 // Claude to autofill the current-loan fields.
 const [refiPreviewTab, setRefiPreviewTab] = useState('summary');
 // Whether the closing costs page rides along with the summary sent from
 // Review & send. The live preview follows it.
 const [refiSendFees, setRefiSendFees] = useState(true);
 // "Summary + Fees" (Chris 2026-12-03): the same PDF with the closing costs
 // page after it, the one Send worksheet attaches with "Closing costs page".
 const refiPreviewFees = refiPreviewTab === 'fees';
 const [stmtDocs, setStmtDocs] = useState({ status: 'idle', docs: [], activeId: null }); // idle|loading|ready|error
 const [stmtBlob, setStmtBlob] = useState({ id: null, blob: null, type: '' }); // active doc's bytes
 const [stmtBusy, setStmtBusy] = useState(''); // '' | 'uploading' | 'extracting'
 const [stmtFill, setStmtFill] = useState(null); // { lines: [], notes } after an autofill
 const stmtAutoReadRef = useRef(false); // set by an upload; the next idle render reads it
 const stmtScenarioRef = useRef(null);
 const stmtFileInputRef = useRef(null);
 const [refiPreviewW, setRefiPreviewW] = useState(() => {
  try { const w = parseInt(localStorage.getItem('bp_refi_preview_w'), 10); if (w >= 420 && w <= 1500) return w; } catch { /* ignore */ }
  // Default: fill the screen right of the form (the Ops marketing layout).
  try { return Math.max(560, Math.round(window.innerWidth * 0.52)); } catch { return 640; }
 });
 const [refiPreviewDragging, setRefiPreviewDragging] = useState(false);
 // Property-tax site docked on the right (Christo 2026-11-29): opened from
 // "All cities' rates", stays open across tabs and reloads until closed.
 const [taxPanelOpen, setTaxPanelOpen] = useState(() => { try { return localStorage.getItem('bp_tax_panel_open') === '1'; } catch { return false; } });
 useEffect(() => { try { localStorage.setItem('bp_tax_panel_open', taxPanelOpen ? '1' : '0'); } catch { /* ignore */ } }, [taxPanelOpen]);
 const [taxPanelWant, setTaxPanelWant] = useState({ site: "tax", n: 0 });
 const [taxPanelW, setTaxPanelW] = useState(() => {
  try { const w = parseInt(localStorage.getItem('bp_tax_panel_w'), 10); if (w >= TAX_PANEL_MIN_W && w <= TAX_PANEL_MAX_W) return w; } catch { /* ignore */ }
  // Wide enough for the map beside the calculator (700px, Chris 2026-12-03); the
  // dock still gives the page its 760px first, so a small window gets less.
  try { return Math.min(820, Math.max(TAX_PANEL_MIN_W, Math.round(window.innerWidth * 0.45))); } catch { return 760; }
 });
 useEffect(() => {
  // detail.site: "tax", "ins" (the insurance map) or "limits" (loan limits).
  const open = (e) => { setTaxPanelWant((w) => ({ site: e?.detail?.site || "tax", n: w.n + 1 })); setTaxPanelOpen(true); setRefiPreviewOpen(false); };
  window.addEventListener('bp:open-tax-site', open);
  return () => window.removeEventListener('bp:open-tax-site', open);
 }, []);
 // Blueprint mode only, on blueprint.realstack.app (the pages refuse other
 // framers), and never on top of the Live PDF panel.
 const taxPanelShown = taxPanelOpen && appMode === "blueprint" && canFrameTaxSite() && !(isRefi && refiPreviewOpen && isDesktop && loanType !== "HELOC");
 // Dock only while the page keeps ~760px for its two columns; on a narrower
 // window the panel floats over the right edge instead of crushing the page.
 // ── Side Notes: reference cards docked on the right (Chris 2026-12-01) ──
 // Property tax, Escrow account and Dates, beside the Blueprint instead of
 // inside it (components/SideNotesPanel.jsx). One dock at a time: the Live
 // PDF and the tax site sit on top of it, opening Side Notes closes both, and
 // closing the tax site brings Side Notes back. Open state and width persist
 // per device. Not inside Ops' panel or the split-view pane: no room.
 // Only my own open and close are remembered (a presenter opening it on my
 // screen isn't my choice), and only a desktop reopens it on load: on a phone
 // it would cover the Blueprint.
 const [sideOpen, setSideOpen] = useState(() => { try { return localStorage.getItem('bp_side_notes_open') === '1' && window.innerWidth >= 900; } catch { return false; } });
 // The shell's dock layer (lib/layers.js): the element the docked panels mount
 // into, so they sit under the top bar and its popovers. Null until the shell
 // is on the page; a docked panel waits for it.
 const [dockEl, setDockEl] = useState(null);
 const [sidePanelW, setSidePanelW] = useState(() => {
  try { const w = parseInt(localStorage.getItem(SIDE_PANEL_W_KEY), 10); if (w >= SIDE_PANEL_MIN_W && w <= SIDE_PANEL_MAX_W) return w; } catch { /* ignore */ }
  return 420;
 });
 const sideAllowed = appMode === "blueprint" && !EMBED;
 const sideShown = sideOpen && sideAllowed && !taxPanelShown && !(isRefi && refiPreviewOpen && isDesktop && loanType !== "HELOC");
 const openSideNotes = () => { setSideOpen(true); setTaxPanelOpen(false); setRefiPreviewOpen(false); try { localStorage.setItem('bp_side_notes_open', '1'); } catch { /* ignore */ } };
 // A link elsewhere that opens the panel at one card (Insurance's "Insurance
 // notes"): the panel unfolds that card and scrolls to it.
 const [sideFocus, setSideFocus] = useState(null);
 const openSideCard = (id) => { openSideNotes(); setSideFocus({ id, at: Date.now() }); };
 const dockShown = taxPanelShown || sideShown;
 const [taxWinW, setTaxWinW] = useState(() => (typeof window !== "undefined" ? window.innerWidth : 1440));
 useEffect(() => {
  if (!dockShown) return;
  const onResize = () => setTaxWinW(window.innerWidth);
  onResize();
  window.addEventListener('resize', onResize);
  return () => window.removeEventListener('resize', onResize);
 }, [dockShown]);
 // Live co-editing (Christo 2026-11-29): the tax panel goes out with presence,
 // and when the LO opens or closes it the borrower's opens or closes too, so
 // they watch the tax figures move with the price. Only on the LO's change
 // (like scenario follow), so a borrower can close it and stay closed.
 useEffect(() => { sync.setPresenceInfo({ tax_panel: !!taxPanelShown }); }, [taxPanelShown]); // eslint-disable-line react-hooks/exhaustive-deps
 // Same for a teammate following someone (leader, above).
 const loTaxPanel = leader ? !!leader.tax_panel : null;
 const lastLoTaxPanelRef = useRef(null);   // "<leader email>|<open>"
 useEffect(() => {
  if (loTaxPanel === null) return;
  const prev = lastLoTaxPanelRef.current;
  const sig = `${leaderEmail}|${loTaxPanel}`;
  lastLoTaxPanelRef.current = sig;
  if (prev === sig) return;
  const fresh = prev === null || prev.split("|")[0] !== String(leaderEmail);
  if (loTaxPanel) { setTaxPanelOpen(true); setRefiPreviewOpen(false); }
  else if (!fresh) setTaxPanelOpen(false);
 }, [leaderEmail, loTaxPanel]);
 const taxDockW = Math.min(taxPanelW, taxWinW - (sidebarCollapsed ? 56 : sidebarWidth) - 760);
 const taxDocked = isDesktop && taxDockW >= TAX_PANEL_MIN_W;
 // Side Notes follows the same way: whether it's open, and (from the panel)
 // which card is at the top and how far through it. A follower's panel opens
 // and closes with the leader's. While the leader has the tax site over it,
 // side_panel reads false; that isn't a close.
 useEffect(() => { sync.setPresenceInfo({ side_panel: !!sideShown }); }, [sideShown]); // eslint-disable-line react-hooks/exhaustive-deps
 const loSidePanel = leader ? !!leader.side_panel : null;
 const lastLoSidePanelRef = useRef(null);   // "<leader email>|<open>"
 useEffect(() => {
  if (loSidePanel === null) return;
  const prev = lastLoSidePanelRef.current;
  const sig = `${leaderEmail}|${loSidePanel}`;
  lastLoSidePanelRef.current = sig;
  if (prev === sig) return;
  const fresh = prev === null || prev.split("|")[0] !== String(leaderEmail);
  if (loSidePanel) { setSideOpen(true); setRefiPreviewOpen(false); if (!leader.tax_panel) setTaxPanelOpen(false); }
  else if (!fresh && !leader.tax_panel) setSideOpen(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [leaderEmail, loSidePanel]);
 const sideDockW = Math.min(sidePanelW, taxWinW - (sidebarCollapsed ? 56 : sidebarWidth) - 760);
 const sideDocked = isDesktop && sideDockW >= SIDE_PANEL_MIN_W;
 const startRefiPreviewResize = (e) => {
  e.preventDefault();
  setRefiPreviewDragging(true);
  const move = (ev) => setRefiPreviewW(Math.min(1500, Math.max(420, window.innerWidth - ev.clientX)));
  const up = () => {
   setRefiPreviewDragging(false);
   window.removeEventListener('pointermove', move);
   window.removeEventListener('pointerup', up);
   setRefiPreviewW(w => { try { localStorage.setItem('bp_refi_preview_w', String(w)); } catch { /* ignore */ } return w; });
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
 };
 // A deploy invalidates the old build's hashed chunk URLs, so a tab opened
 // before the deploy fails the dynamic import above with a fetch error —
 // that was every "Could not generate the PDF" report on deploy days. Reload
 // to pick up the new build instead of asking the user to "try again".
 const handlePdfError = (e) => {
  console.error("Refi summary PDF failed:", e);
  if (/dynamically imported module|Loading chunk|Importing a module script failed|Failed to fetch/i.test(String(e?.message || e))) {
   alert("Blueprint just updated: reloading to grab the new version, then try again.");
   window.location.reload();
   return;
  }
  alert("Could not generate the PDF. Try again.");
 };
 // Open the summary in a tab (browser PDF viewer = preview + its own print).
 const openRefiSummaryPdf = async (autoPrint, includeFees = false) => {
  if (refiPdfBusy) return;
  setRefiPdfBusy(true);
  try {
   const blob = await renderRefiSummaryBlob(!!includeFees);
   const url = URL.createObjectURL(blob);
   const w = window.open(url, "_blank");
   if (autoPrint && w) { try { w.addEventListener("load", () => { try { w.print(); } catch { /* viewer print button remains */ } }); } catch { /* ignore */ } }
   setTimeout(() => URL.revokeObjectURL(url), 60_000);
  } catch (e) {
   handlePdfError(e);
  }
  setRefiPdfBusy(false);
 };
 // One entry point for every "save the PDF" button: worksheet for purchases,
 // legacy refi estimate for refis.
 const handleSaveScenarioPdf = () => {
  if (isRefi) downloadRefiSummaryPdf(false);
  else handleDownloadWorksheet();
 };
 const handleEmailSummary = () => {
  const subject = encodeURIComponent(`${isRefi ? "Refinance" : "Purchase"} Estimate: ${scenarioName}`);
  const body = encodeURIComponent(generateSummaryText());
  const to = encodeURIComponent(borrowerEmail || "");
  const bccParam = loEmail ? `&bcc=${encodeURIComponent(loEmail)}` : "";
  window.open(`mailto:${to}?subject=${subject}&body=${body}${bccParam}`, "_self");
 };
 // ── Fees Worksheet (PDF) — build props + one-click Gmail send ──
 // Explicit-input contract: every value the PDF needs is listed here.
 // If you add a fee to the calc, add it here too.
 const buildWorksheetProps = () => ({
  calc, scenarioName, loanOfficer, companyName, companyNmls, borrowerName,
  propertyTBD, propertyAddress, city, propertyState, propertyZip,
  loNmls, loPhone, loEmail, isRefi, refiSkipMonths, refiPurpose, refiHomeValue, refiCashOut,
  salesPrice, downPct, loanType, term, rate, hoa, creditScore, includeEscrow, escrowInsWaived: includeEscrow && escrowInsWaived,
  closingMonth, closingDay, closingYear,
  discountPts, originatorComp, underwritingFee, adminFee, lenderWireFee,
  appraisalFee, creditReportFee, processingFee, floodCertFee, mersFee, taxServiceFee,
  titleInsurance, escrowFee, courierFee, loanTieInFee,
  notaryFee, envProtectionLien, ownersTitleIns, homeWarranty, recordingFee,
  propertyTaxesInstallment, sellersProratedTaxCredit,
  sellerCredit, lenderCredit, realtorCredit, customFees,
  // Rate & Points Breakeven page (module on + at least one rung) — plain-data
  // snapshot so the PDF prints exactly what the screen showed.
  rateLadder: (showRateLadder && (rateLadder?.rungs || []).length) ? ladderPdfData(buildLadderView({ calc, term, isRefi, rateLadder })) : null,
  // VA Residual Income page (VA loan + module on) — same snapshot pattern.
  vaResidual: vaResidualOn ? vaResidualPdfData(buildVaResidualView({ calc, isRefi, propertyState, married, taxState, vaResidual })) : null,
 });
 // Refi Savings Summary PDF — the one-pager modeled on the spreadsheet Christo
 // has closed refis with for years (2026-07-22). Optional page 2 = the fees
 // worksheet. Same dynamic-import pattern as the fees PDF so react-pdf stays
 // out of the main bundle.
 const [refiPdfBusy, setRefiPdfBusy] = useState(false);
 const downloadRefiSummaryPdf = async (includeFees) => {
  if (refiPdfBusy) return;
  setRefiPdfBusy(true);
  try {
   const blob = await renderRefiSummaryBlob(includeFees);
   const url = URL.createObjectURL(blob);
   const a = document.createElement("a");
   const last = (borrowerName || "").trim().split(/\s+/).pop() || scenarioName || "Scenario";
   const d = new Date();
   a.href = url;
   a.download = `RefiSummary-${last.replace(/[^A-Za-z0-9-_ ]/g, "").trim().replace(/\s+/g, "-")}-${d.toLocaleDateString("en-US", { month: "short" })}${d.getDate()}.pdf`;
   document.body.appendChild(a);
   a.click();
   a.remove();
   setTimeout(() => URL.revokeObjectURL(url), 10_000);
  } catch (e) {
   handlePdfError(e);
  }
  setRefiPdfBusy(false);
 };

 // Short note in Christo's voice + headline figures; the PDF carries the detail.
 const buildWorksheetEmailBody = () => {
  const firstName = (borrowerName || "").trim().split(/\s+/)[0];
  const lines = [
   firstName ? `Hi ${firstName},` : "Hi there,",
   "",
   "Attached is your personalized fees worksheet. The full picture of this scenario on one page.",
   "",
   "The headlines:",
   `• Total monthly payment: ${fmt(isRefi ? calc.refiNewTotalPmt : calc.housingPayment)}`,
   isRefi
    ? `• Monthly savings (P&I + MI): ${fmt(calc.refiPiMiSavings)}`
    : `• Estimated cash to close: ${fmt(calc.cashToClose)}`,
   ...(isRefi ? [`• Net cash in hand after closing: ${fmt(calc.refiNetCashInHand)}`] : []),
   `• Rate: ${rate}% (${loanType}, ${term}-year)`,
   "",
   // Refi emails follow Christo's working template (doc 7.23): next steps +
   // the lock-to-close timeline, so the borrower knows what happens when.
   ...(isRefi
    ? [
       "Next steps:",
       "1. Ask any questions.",
       "2. Confirm you'd like to move forward. If the rates are still available, we'll lock it in and get rolling.",
       "",
       "Once we lock, expect to close within 25–30 days. Please respond to any requests ASAP so we don't lose the deal.",
       "",
       "Take a look at the numbers and let me know if you want me to lock it in.",
      ]
    : ["Look it over and reply with any questions. Happy to walk through it together."]),
   "",
   // HTML signatures are appended as rendered HTML at send time (see
   // SendWorksheetModal signatureHtml) — keep them out of the text body.
   ...(loSigIsHtml
    ? []
    : loSignature.trim()
    ? loSignature.trim().split("\n")
    : [
       [loanOfficer || "Your Loan Officer", loNmls ? `NMLS #${loNmls}` : ""].filter(Boolean).join(" "),
       [companyName, companyNmls ? `NMLS #${companyNmls}` : ""].filter(Boolean).join(" "),
       loPhone || "",
      ]),
  ].filter((l) => l !== null && l !== undefined);
  return lines.join("\n");
 };
 // Primary email action, by audience:
 // - Signed-in LO on web → Gmail preview→send modal (their own Gmail).
 // - Borrower (live link) or local-mode/App Store user → "Email me this
 //   worksheet" via the Ops Resend endpoint (LO auto-BCC'd = lead signal).
 // - Anything else (no client ID at all) → legacy mailto.
 const isSignedInLO = !isBorrower && isCloud && gmailSendAvailable();
 const handleEmailWorksheet = () => {
  if (isSignedInLO) setShowWorksheetModal(true);
  else if (isBorrower || !isCloud) setShowBorrowerSend(true);
  else handleEmailSummary();
 };
 const handleDownloadWorksheet = () => {
  downloadWorksheetPdf(buildWorksheetProps(), scenarioName, borrowerName).catch((e) => {
   console.error("Worksheet download failed:", e);
   alert("Could not generate the PDF. Please try again.");
  });
 };
 // ── Send Live Link handler ──
 // Single async chain that resolves a borrower row, saves the current
 // calculator state as a scenario tied to that borrower, then either copies
 // the share URL or opens a pre-filled mailto. The borrower's `share_token`
 // is server-minted (DB default) — we never compose tokens client-side.
 // Action: 'copy' | 'email' | 'text'.
 // 'text' opens Messages via an sms: URI with the share URL pre-filled — the
 // send itself stays in the LO's hands (no Twilio/A2P infra, no server send).
 // Refi Hunter: the refi went out (Gmail send, or the live link emailed/texted)
 // → the Ops row moves to Offer Sent, unless it's already further along.
 // Best-effort; a failure never blocks the send.
 const markHunterOfferSent = () => {
  if (!isRefi || isBorrower || !refiHunterKey) return;
  markRefiOfferSent(refiHunterKey, borrowerName, canMarkOfferSent)
   .catch(e => console.warn('[Blueprint] Offer Sent update failed:', e.message));
 };
 const handleSendLiveLink = async (action) => {
  setLiveLinkError(null);
  setLiveLinkToast(null);
  // Local-mode bail (Christo: disable + inline error rather than hide).
  if (!isCloud) {
   setLiveLinkError("Sign in to send a live link. The Email Summary, Save PDF, and Copy to Clipboard options below still work.");
   return;
  }
  if (action === "text") {
   // Text needs a phone; it needs an email only when there's no open client
   // row to hang the scenario on.
   if (borrowerPhone.replace(/\D/g, "").length < 10) {
    setLiveLinkError("Add a client phone number to text the link.");
    return;
   }
   if ((!borrowerEmail || !borrowerEmail.trim()) && !activeBorrower?.id) {
    setLiveLinkError("Add a client email (or open an existing client) so the link has a client record to live on.");
    return;
   }
  } else if (!borrowerEmail || !borrowerEmail.trim()) {
   setLiveLinkError("Add a borrower email before sending a live link.");
   return;
  }
  setLiveLinkSending(true);
  try {
   // ── Step 1: Resolve borrower row ──────────────────────────────────────
   // (a) reuse activeBorrower iff the modal email matches it (case-insensitive)
   // (b) otherwise create — the Ops endpoint dedupes on email server-side
   //     and returns the existing row with `_deduplicated: true`
   let borrower = null;
   const modalEmail = (borrowerEmail || "").trim().toLowerCase();
   if (activeBorrower?.email && activeBorrower.email.trim().toLowerCase() === modalEmail) {
    borrower = activeBorrower;
   } else if (action === "text" && !modalEmail && activeBorrower?.id) {
    // Text-only send with the email box blank: the open client is the target.
    borrower = activeBorrower;
   } else {
    const result = await createBorrower({
     name: borrowerName?.trim() || borrowerEmail.split("@")[0],
     email: borrowerEmail.trim(),
     status: "active",
    });
    borrower = result?.[0] || result;
   }
   if (!borrower?.id) {
    throw new Error("Couldn't resolve a borrower row");
   }
   // Texting with a number the row doesn't have yet? Save it so next time
   // the phone is pre-filled (best-effort — a failure must not block the send).
   const phoneClean = borrowerPhone.trim();
   if (action === "text" && phoneClean && phoneClean !== (borrower.phone || "")) {
    try { await updateBorrower({ id: borrower.id, phone: phoneClean }); borrower = { ...borrower, phone: phoneClean }; } catch { /* non-fatal */ }
   }
   // ── Step 2: Defensive re-fetch to guarantee share_token visibility ─────
   // The dedup endpoint spreads `existing[0]` so it should already include
   // share_token, but a legacy row predating the token rollout could come
   // back null. A 50ms re-read sidesteps that whole class of bugs.
   if (!borrower.share_token) {
    const fresh = await fetchBorrowerById(borrower.id);
    if (fresh) borrower = fresh;
   }
   if (!borrower.share_token) {
    setLiveLinkError("Couldn't generate a share link. Contact support so we can backfill this borrower's token.");
    setLiveLinkSending(false);
    return;
   }
   // ── Step 3: Save the current calculator state as a scenario row ────────
   const summary = buildCalcSummary();
   const stateData = getState();
   const scResult = await apiCreateScenario({
    borrower_id: borrower.id,
    name: scenarioName || (isRefi ? "Refi Estimate" : "Purchase Estimate"),
    type: isRefi ? "refi" : "purchase",
    status: "draft",
    created_by: "lo",
    state_data: stateData,
    calc_summary: summary,
   });
   const newScenarioId = Array.isArray(scResult) ? scResult[0]?.id : scResult?.id;
   // ── Step 4: Build URL and dispatch action ──────────────────────────────
   // No per-file link goes out (2026-11-21): the Blueprint is shared with
   // the client's email like a Google Sheet. This page asks them to sign in,
   // then opens the Blueprint shared with that email.
   const shareUrl = OPEN_URL;
   if (action === "copy") {
    try {
     await navigator.clipboard.writeText(shareUrl);
     setLiveLinkToast("Link copied");
    } catch {
     // Safari / sandboxed webview fallback — same shape as the existing
     // Copy Link button in the summary tab (see line ~4940).
     prompt("Copy the sign-in page:", shareUrl);
     setLiveLinkToast("Link ready (copied via prompt)");
    }
   } else if (action === "email") {
    // Opens the in-app send window (preview, edit, send from the LO's own
    // mailbox). Offer Sent is marked there, once it actually goes out.
    setSendBlueprint({ borrowerId: borrower.id, to: [borrowerEmail.trim()], name: borrowerName?.trim() || borrower.name || "" });
   } else if (action === "text") {
    const digits = phoneClean.replace(/[^\d+]/g, "");
    const firstName = (borrowerName || borrower.name || "").trim().split(/\s+/)[0] || "";
    const smsBody = `Hi${firstName ? ` ${firstName}` : ""}! Here's your live Mortgage Blueprint. It updates as we fine-tune your numbers. Sign in with your email here: ${shareUrl}`;
    // `?&body=` is the one separator BOTH iOS and Android honor in sms: URIs.
    window.open(`sms:${digits}?&body=${encodeURIComponent(smsBody)}`, "_self");
    setLiveLinkToast("Messages opened with the link");
    markHunterOfferSent();
   }
   // ── Step 5: Lift the resolved borrower into session state so the rest
   // of the UI (BorrowerPicker, in-pane Copy Link button) reflects it ─────
   setActiveBorrower(borrower);
   setBorrowerList(prev => prev.some(b => b.id === borrower.id)
    ? prev.map(b => b.id === borrower.id ? borrower : b)
    : [...prev, borrower]);
   if (newScenarioId) setActiveScenarioId(newScenarioId);
   // Auto-clear the toast and close the modal on success.
   setTimeout(() => setLiveLinkToast(null), 2500);
   setShowEmailModal(false);
  } catch (err) {
   console.warn("[Blueprint] handleSendLiveLink failed:", err);
   setLiveLinkError(err?.message || "Couldn't generate a share link. Please check your connection and try again.");
  } finally {
   setLiveLinkSending(false);
  }
 };
 const [liveRates, setLiveRates] = useState(null);
 const [ratesLoading, setRatesLoading] = useState(false);
 const [ratesError, setRatesError] = useState(null);
 // `apply: false` just loads the reference grid (the desktop Rate card shows
 // it inline, Christo 2026-10-12) without touching the scenario's rate.
 const fetchRates = async ({ apply = true } = {}) => {
  setRatesLoading(true);
  setRatesError(null);
  const applyRates = (parsed) => {
   parsed.date = parsed.date || todayLocal();
   setLiveRates(parsed);
   if (!apply) return;
   // Published series only — an estimated (spread-filled) rate never becomes
   // the scenario rate; the grid shows it as "est." for reference.
   const matched = liveRateFor(parsed, loanType, term);
   // Explicit "Get Today's Rates" — clear the manual lock so the fetched rate
   // wins and the auto-apply effect can track loan-type/term until the next edit.
   setRateCustom(false);
   if (matched) _setRateRaw(withAdj(matched, rateAdj));
  };
  // Normalize the RealStack Ops market-rates payload → Blueprint's flat shape.
  // Ops returns { provider, asOf, rates: { "30yr_fixed": { rate, change, ... }, ... } }
  // with products keyed 30yr_fixed / 15yr_fixed / 30yr_fha / 30yr_va / 30yr_jumbo / arm_7_6.
  const mapOpsRates = (payload) => {
   const r = (payload && payload.rates) || {};
   const num = (k) => { const v = r[k] && r[k].rate; return (typeof v === "number" && !isNaN(v)) ? v : null; };
   const out = {
    date: (payload && payload.asOf) || todayLocal(),
    "30yr_fixed": num("30yr_fixed"),
    "15yr_fixed": num("15yr_fixed"),
    "30yr_fha": num("30yr_fha"),
    "30yr_va": num("30yr_va"),
    "30yr_jumbo": num("30yr_jumbo"),
    "5yr_arm": num("arm_7_6"),
    source: payload && payload.provider === "fred" ? "FRED / Freddie Mac PMMS" : "Mortgage News Daily",
   };
   // Fill any gaps off the 30yr so the rate table never shows blanks — but
   // flag them `estimated` so they're labelled "est." and never auto-applied.
   const base = out["30yr_fixed"];
   const estimated = [];
   if (base) {
    const fill = (k, spread) => { if (out[k] == null) { out[k] = +(base + spread).toFixed(2); estimated.push(k); } };
    fill("15yr_fixed", -0.6);
    fill("30yr_fha", -0.25);
    fill("30yr_va", -0.35);
    fill("30yr_jumbo", 0.25);
    fill("5yr_arm", -0.3);
   }
   out.estimated = estimated;
   return out;
  };
  // Attempt 1: RealStack Ops market-rates — Mortgage News Daily (updated daily,
  // more current than FRED's weekly survey); Ops falls back to FRED server-side
  // on its end. Absolute URL: Ops is a different origin and CORS-allows this read.
  try {
   const res = await fetch("https://ops.realstack.app/api/market-rates");
   if (res.ok) {
    const parsed = mapOpsRates(await res.json());
    if (parsed["30yr_fixed"] > 2 && parsed["30yr_fixed"] < 15) {
     applyRates(parsed);
     setRatesLoading(false);
     return;
    }
   }
  } catch (e) { if (import.meta.env.DEV) console.log("Ops market-rates fetch failed:", e.message); }
  // Attempt 2: Blueprint's own serverless proxy (legacy FRED; key stays server-side).
  try {
   const res = await fetch(apiUrl("/api/rates"));
   if (res.ok) {
    const data = await res.json();
    if (data["30yr_fixed"] > 2 && data["30yr_fixed"] < 15) {
     applyRates(data);
     setRatesLoading(false);
     return;
    }
   }
  } catch(e) { if (import.meta.env.DEV) console.log("Proxy fetch failed:", e.message); }
  // Both sources failed.
  setRatesError("Could not fetch rates. Try again in a moment");
  setRatesLoading(false);
 };

 useEffect(() => {
  if (!liveRates) return;
  // Respect a manually-entered (or scenario-saved) rate — the auto-apply only
  // runs while the rate is "live-tracking". This is what stopped a hand-typed
  // rate from reverting on loan-type/term changes, Compare-tab visits, and
  // scenario reloads. Clear the lock with "Get Today's Rates". (2026-07-08)
  if (rateIsManualRef.current) return;
  const matched = liveRateFor(liveRates, loanType, term);
  if (matched) _setRateRaw(withAdj(matched, rateAdj));
 }, [loanType, liveRates, term, rateCustom, rateAdj]);
 // addIncome accepts an optional `source` so the "+ Add component"
 // button inside an employer group can pre-fill the employer name. New
 // entries default to Salary / "Amount"; the user types the actual
 // component (Bonus, RSU, etc.) inside the expanded employer.
 // py1Year / py2Year default to last 2 calendar years. Broker can
 // override per-row in the variable averaging panel to skip a
 // distorted year or pick a different historical window.
 const addIncome = (borrower, source = "", extra = {}) => { const cy = new Date().getFullYear(); return setIncomes([...incomes, { id: Date.now(), borrower, source, start: "", end: "", payType: "Salary", amount: 0, frequency: "Annual", ytd: 0, py1: 0, py2: 0, py1Year: cy - 1, py2Year: cy - 2, selection: "Amount", verifiedBy: "", monthlyIncome: 0, ...extra }]); };
 // Functional updates: renaming an employer or toggling Current/Previous
 // calls updateIncome once per component in the same tick. Closing over
 // `incomes` made every call but the last one a no-op, so a 2-component
 // employer split into two groups on rename (found 2026-09-23).
 const updateIncome = (id, f, v) => setIncomes(prev => prev.map(i => i.id === id ? { ...i, [f]: v } : i));
 const removeIncome = (id) => setIncomes(prev => prev.filter(i => i.id !== id));
 // Delete borrower N — drops their incomes and compacts everyone above
 // them down by one. Christo (2026-05-05): "we should be able to delete
 // borrower #2 too." Works for any borrower, not just the last.
 // Uses functional state setters so multiple setStates in the same
 // event handler can't strand a stale closure.
 const removeBorrower = (n) => {
  const shift = (b) => (b > n ? b - 1 : b);
  setIncomes(prev => prev.filter(i => i.borrower !== n).map(i => ({ ...i, borrower: shift(i.borrower) })));
  setBorrowerNames(prev => {
   const next = {};
   Object.keys(prev).forEach(k => {
    const num = Number(k);
    if (num === n) return;
    next[shift(num)] = prev[k];
   });
   return next;
  });
  setOtherIncomeByBorrower(prev => {
   const next = {};
   Object.keys(prev).forEach(k => {
    const num = Number(k);
    if (num === n) return;
    next[shift(num)] = prev[k];
   });
   return next;
  });
  setOtherIncomeItems(prev => {
   const next = {};
   Object.keys(prev).forEach(k => {
    const num = Number(k);
    if (num === n) return;
    next[shift(num)] = prev[k];
   });
   return next;
  });
  // Promote shifted other-income up. Read the legacy values from
  // closure (one-shot at click time — they're fine) but feed them
  // through functional setters.
  if (n === 1) {
   const promote2to1 = otherIncome2 || 0;
   const promote3to2 = otherIncomeByBorrower[3] || 0;
   setOtherIncome(() => promote2to1);
   setOtherIncome2(() => promote3to2);
  } else if (n === 2) {
   const promote3to2 = otherIncomeByBorrower[3] || 0;
   setOtherIncome2(() => promote3to2);
  }
  setNumBorrowers(prev => Math.max(1, prev - 1));
 };
 // Functional updates — same stale-closure class as the updateIncome bug
 // fixed 2026-09-23 (two calls in one tick: all but the last were dropped).
 const addAsset = () => setAssets(prev => [...prev, { id: Date.now(), bank: "", last4: "", owner: "", type: "Checking", value: 0, forClosing: 0 }]);
 // "Use all" (closingAll, Chris 2026-12-03): the whole balance goes to closing
 // and follows the balance; typing a For Closing figure turns it off.
 const updateAsset = (id, f, v) => setAssets(prev => prev.map(a => {
  if (a.id !== id) return a;
  if (f === "closingAll") return { ...a, closingAll: !!v, forClosing: v ? (a.value || 0) : a.forClosing };
  if (f === "value" && a.closingAll) return { ...a, value: v, forClosing: v };
  if (f === "forClosing") return { ...a, forClosing: v, closingAll: false };
  return { ...a, [f]: v };
 }));
 const setAllAssetsClosing = (on) => setAssets(prev => prev.map(a => ({ ...a, closingAll: !!on, forClosing: on ? (a.value || 0) : a.forClosing })));
 const removeAsset = (id) => setAssets(prev => prev.filter(a => a.id !== id));
 // The Team tab's Co-Borrower (a Deal Team entry in Ops): the second name in
 // the Assets Owner menu (Chris 2026-12-03). A borrower's share link carries
 // the team; a loan officer's is read from Ops and kept current by the Team
 // tab's save (bp-deal-team).
 const coNameOf = (team) => String((Array.isArray(team) ? team : []).find(e => e?.role === "coborrower")?.name || "").trim();
 const [teamCoBorrower, setTeamCoBorrower] = useState("");
 useEffect(() => {
  if (isBorrower) { setTeamCoBorrower(coNameOf(borrowerMode?.borrower?.deal_team)); return undefined; }
  setTeamCoBorrower("");
  if (!isCloud || !activeBorrower?.id) return undefined;
  let live = true;
  const id = activeBorrower.id;
  fetchDealTeam(id, false).then(d => { if (live) setTeamCoBorrower(coNameOf(d?.deal_team)); }).catch(() => { /* none */ });
  const onSave = (e) => { if (String(e.detail?.borrowerId) === String(id)) setTeamCoBorrower(coNameOf(e.detail?.team)); };
  window.addEventListener("bp-deal-team", onSave);
  return () => { live = false; window.removeEventListener("bp-deal-team", onSave); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [isCloud, isBorrower, activeBorrower?.id]);
 // The Team tab's Borrower is the client record itself (lib/assetOwners.js
 // turns "Last, First" around).
 const assetClientName = (() => {
  const b = activeBorrower;
  const f = b?.first_name || b?.firstName, l = b?.last_name || b?.lastName;
  if (f || l) return [f, l].filter(Boolean).join(" ");
  return String(b?.name || borrowerName || "").trim();
 })();
 // ── Security: Privacy mode sync ──
 PRIVACY = privacyMode;
 // ── Security: Load consent + PIN from storage ──
 useEffect(() => {
  (async () => {
   try { const c = await LS.get("sec:consent"); if (c?.value === "true") setConsentGiven(true); } catch(e) {}
   try { const p = await LS.get("sec:pin"); if (p?.value) { setPinCode(p.value); setPinSet(true); setIsLocked(true); } } catch(e) {}
   try { const a = await LS.get("sec:autolock"); if (a?.value) setAutoLockMin(parseInt(a.value)||5); } catch(e) {}
  })();
 }, []);
 // ── Course: Load progress from storage ──
 useEffect(() => {
  (async () => {
   try { const cp = await LS.get("course:progress"); if (cp?.value) setCourseProgress(JSON.parse(cp.value)); } catch(e) {}
  })();
 }, []);
 const saveCourseProgress = async (newProgress) => {
  setCourseProgress(newProgress);
  try { await LS.set("course:progress", JSON.stringify(newProgress)); } catch(e) {}
 };
 const completedCount = Object.keys(courseProgress).filter(k => courseProgress[k]).length;
 const courseComplete = completedCount === COURSE_CHAPTERS.length;
 // ── Skill Level & Tab Progression: Load from storage ──
 useEffect(() => {
  (async () => {
   try {
    const sl = await LS.get("app:skillLevel");
    // No saved level → Standard (Christo 2026-10-01: onboarding cut to one
    // screen; the "How familiar are you?" picker is gone. Guided is one tap
    // from the consent card's link, Quick Start, or Settings).
    if (!sl?.value) setSkillLevel("standard");
    if (sl?.value) {
     let level = sl.value;
     // Migrate old 3-tier values to new 2-tier
     if (level === "beginner") level = "guided";
     if (level === "experienced" || level === "expert") level = "standard";
     if (level !== sl.value) {
      try { LS.set("app:skillLevel", level); } catch(e) {}
     }
     setSkillLevel(level);
     // If no saved tab, route based on tier
     const preset = SKILL_PRESETS[level];
     if (preset?.startsOn) {
      // Only set tab if user hasn't navigated yet (still on default "overview")
      setTab(prev => prev === "overview" ? preset.startsOn : prev);
     }
    }
   } catch(e) {}
   try { const ct = await LS.get("app:completedTabs"); if (ct?.value) setCompletedTabs(JSON.parse(ct.value)); } catch(e) {}
   try { const ua = await LS.get("app:unlockAll"); if (ua?.value === "true") setUnlockAll(true); } catch(e) {}
   try { const gm = await LS.get("app:gameMode"); if (gm?.value === "true") setGameMode(true); } catch(e) {}
   try { const bs = await LS.get("app:buildStepV2"); if (bs?.value) setBuildStep(parseInt(bs.value) || 0); else {
    // Existing users who already completed setup should skip the guided flow
    const ct = await LS.get("app:completedTabs"); if (ct?.value) { const parsed = JSON.parse(ct.value); if (parsed.setup) setBuildStep(3); }
   } } catch(e) {}
  })();
 }, []);
 const saveCompletedTabs = (newTabs) => {
  setCompletedTabs(newTabs);
  try { LS.set("app:completedTabs", JSON.stringify(newTabs)); } catch(e) {}
 };
 const saveSkillLevel = (level) => {
  setSkillLevel(level);
  try { LS.set("app:skillLevel", level); } catch(e) {}
  // Saved, unfinished guided progress for this scenario resumes where it
  // left off (Christo 2026-10-27); otherwise the guide starts fresh.
  const savedGuide = level === "guided" ? readGuideProgress(guideKey) : null;
  if (level === "guided" && savedGuide && savedGuide.length && !savedGuide.includes("guide-finish-seen")) {
   setGuideTouched(new Set(savedGuide));
   setTab("overview");
   setGameMode(true);
  } else if (level === "guided") {
   // Restart the guided flow at step 1 (Transaction Type). Wipe the
   // transaction-type toggle and the pulse-touched set so the pulse walks
   // the sequence from the top — but keep the user's real data (FICO,
   // ZIP, price, down, assets, income) intact; they probably don't want
   // to re-enter all of that just to flip into guided mode.
   setIsRefi(null);
   setFirstTimeBuyer(null);
   // Listed properties are real data and still count in DTI: keep the
   // REO section on while there are any.
   setOwnsProperties(reos.length > 0);
   setHasSellProperty(false);
   setShowInvestor(false);
   setShowProp19(false);
   setGuideTouched(new Set());
   try { localStorage.removeItem(guideKey); } catch { /* blocked */ }
   setTab("overview");
   setGameMode(true);
   // Re-lock progression in case unlockAll was true from a prior
   // standard-mode session.
   setUnlockAll(false);
   try { LS.set("app:gameMode", "true"); } catch(e) {}
   try { LS.set("app:unlockAll", "false"); } catch(e) {}
   // Scroll to the top so the first step (Transaction Type in the Quick
   // Start banner) is visible.
   setTimeout(() => { try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch(e) {} }, 100);
  } else if (level === "standard") {
   // Standard mode: unlock every tab and drop the guided pulse machinery.
   setFirstTimeBuyer(false);
   setOwnsProperties(reos.length > 0);
   setHasSellProperty(false);
   setShowInvestor(false);
   setShowProp19(false);
   setTab("overview");
   setGameMode(false);
   setUnlockAll(true);
   try { LS.set("app:gameMode", "false"); } catch(e) {}
   try { LS.set("app:unlockAll", "true"); } catch(e) {}
  }
 };
 const saveUnlockAll = (val) => {
  setUnlockAll(val);
  try { LS.set("app:unlockAll", val ? "true" : "false"); } catch(e) {}
 };
 const saveGameMode = (val) => {
  setGameMode(val);
  setGameModeEverToggled(true);
  try { LS.set("app:gameMode", val ? "true" : "false"); } catch(e) {}
 };
 const saveBuildStep = (step) => {
  setBuildStep(step);
  try { LS.set("app:buildStepV2", String(step)); } catch(e) {}
 };

 // Build Mode: Tab display names for floating bar
 const TAB_DISPLAY_NAMES = { setup:"Setup", calc:"Calculator", costs:"Costs", qualify:"Qualify", debts:"Credit & Debts", income:"Income", assets:"Assets", tax:"Tax Savings", amort:"Amortization", learn:"Learn", compare:"Compare", summary:"Share", reo:"REO", refi:"Refi Summary", refi3:"3-Point Test", sell:"Seller Net", invest:"Investor", rentvbuy:"Rent vs Buy" };
 // ═══ FLOATING "NEXT STEP" BAR ═══
 // Sticky bottom bar that guides user to the next section.
 // Turns active (blue) ONLY when: (1) all required fields on this tab are filled AND (2) user scrolled 90%+ down.
 // isTabFieldsComplete checks actual field values, NOT the scroll-based completedTabs flag.
 const isTabFieldsComplete = (t) => {
  if (t === "setup") {
   const hasLocation = propertyZip.length >= 5 || (city && propertyState);
   const baseComplete = isRefi !== null && hasLocation && creditScore > 0 && salesPrice > 0;
   if (!baseComplete) return false;
   if (isRefi) return refiOriginalAmount > 0 && refiCurrentRate > 0;
   return true;
  }
  // calc and costs tabs folded into Overview — no longer standalone
  if (t === "calc" || t === "costs") return true;
  if (t === "income") return incomes.length > 0 && incomes.some(i => i.amount > 0 || i.py1 > 0);
  if (t === "assets") return assets.length > 0 && assets.some(a => a.value > 0 && a.forClosing > 0);
  if (t === "debts") return (debtFree || debts.length > 0) && (guideTouched.has("owns-properties-toggle") || (ownsProperties && reos.length > 0));
  if (t === "qualify") return creditScore > 0 && incomes.length > 0 && incomes.some(i => i.amount > 0 || i.py1 > 0);
  if (t === "tax") return incomes.length > 0 && incomes.some(i => i.amount > 0 || i.py1 > 0);
  if (t === "amort") return true; // display-only, always complete
  if (t === "reo") return true; // optional tab
  if (t === "learn") return true; // display-only
  if (t === "refi") return refiCurrentRate > 0 && refiCurrentBalance > 0;
  return true;
 };
 const getTabProgressPct = (tabId) => {
  if (tabId === "setup") {
   const fields = [isRefi !== null, propertyZip && propertyZip.length >= 5, creditScore > 0, guideTouched.has("filing-status"), !isRefi ? salesPrice > 0 : true, !isRefi ? (downPct > 0 || guideTouched.has("down-payment")) : true, !isRefi ? guideTouched.has("fthb") : true, guideTouched.has("modules-done")];
   return Math.round((fields.filter(Boolean).length / fields.length) * 100);
  }
  if (tabId === "calc") {
   const fields = [rate > 0, term > 0, loanType];
   return Math.round((fields.filter(Boolean).length / fields.length) * 100);
  }
  // For other tabs, return 0 (no fine-grained progress) or 100 if complete
  return isTabFieldsComplete(tabId) ? 100 : 0;
 };
 const TabProgressUnderline = ({ tabId }) => {
  // Only show progress for guided users on non-overview tabs
  if (skillLevel !== "guided" || tabId === "overview" || tabId === "settings") return null;
  const fieldsComplete = isTabFieldsComplete(tabId);
  const progressPct = fieldsComplete ? 100 : getTabProgressPct(tabId);
  if (progressPct === 0) return null;
  return (
   <div style={{
    position: "absolute",
    bottom: 0,
    left: "10%",
    width: "80%",
    height: 2,
    borderRadius: 1,
    background: T.separator,
    overflow: "hidden"
   }}>
    <div style={{
     height: "100%",
     width: `${progressPct}%`,
     background: fieldsComplete ? T.green : T.blue,
     borderRadius: 1,
     transition: "width 0.4s ease, background 0.3s ease"
    }} />
   </div>
  );
 };
 // ── Guided Next Button ──
 const GuidedNextButton = () => {
  if (skillLevel !== "guided") return null;
  const excludedTabs = ["overview", "settings", "learn", "summary", "compare", "workspace"];
  if (excludedTabs.includes(tab)) return null;
  if (!isTabFieldsComplete(tab)) return null;
  const curIdx = visibleTabs.indexOf(tab);
  const isLastTab = curIdx === -1 || curIdx >= visibleTabs.length - 1;
  let nextTab = null;
  for (let i = curIdx + 1; i < visibleTabs.length; i++) {
   if (!excludedTabs.includes(visibleTabs[i])) { nextTab = visibleTabs[i]; break; }
  }
  const isFinale = !nextTab || isLastTab;
  const buttonLabel = isFinale ? "View Results" : "Next";
  const targetTab = isFinale ? "overview" : nextTab;
  const nextTabName = isFinale ? "Overview" : (TABS.find(([k]) => k === targetTab)?.[1] || targetTab);
  return (
   <div style={{ marginTop: 24, marginBottom: 16, padding: "0 4px", animation: "fadeSlideUp 0.4s ease both" }}>
    <button
     onClick={() => { setTab(targetTab); window.scrollTo({ top: 0, behavior: "smooth" }); }}
     style={{
      width: "100%", padding: "16px 24px",
      background: "linear-gradient(135deg, #3B6BF5, #2B4FCE)",
      border: "none", borderRadius: 9999, color: "#fff",
      fontSize: 16, fontWeight: 700, fontFamily: FONT, cursor: "pointer",
      boxShadow: "0 0 20px rgba(59,107,245,0.3)",
      display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
      transition: "transform 0.15s ease, box-shadow 0.15s ease",
      letterSpacing: "-0.01em",
     }}
     onMouseDown={e => e.currentTarget.style.transform = "scale(0.98)"}
     onMouseUp={e => e.currentTarget.style.transform = "scale(1)"}
     onMouseLeave={e => e.currentTarget.style.transform = "scale(1)"}
    >
     <span>{buttonLabel}</span>
     <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12h14" /><path d="m12 5 7 7-7 7" />
     </svg>
    </button>
    {!isFinale && (
     <div style={{ textAlign: "center", marginTop: 8, fontSize: 11, color: T.textTertiary, fontFamily: FONT, letterSpacing: "0.03em" }}>
      NEXT: {nextTabName.toUpperCase()}
     </div>
    )}
   </div>
  );
 };
 // ClusterContinue — explicit "advance" control for batch steps (Modules,
 // loan-structure pills). Renders ONLY for guided users and ONLY while its
 // cluster is the active pulsing step. Tapping individual controls in the
 // cluster no longer advances the guide; this button does, by setting the
 // "<stepId>-done" key that the matching guideField step waits on.
 const ClusterContinue = ({ stepId, label }) => {
  if (skillLevel !== "guided") return null;
  if (guideField !== stepId) return null;
  return (
   <div style={{ marginTop: 12, animation: "fadeSlideUp 0.35s ease both" }}>
    <button
     type="button"
     onClick={() => { markTouched(stepId + "-done"); }}
     style={{
      width: "100%", padding: "11px 0",
      // washOn: this button also sits straight on the page background,
      // where the bare tint left blue type on blue (2026-11-20).
      background: washOn(T, `${T.blue}14`), border: `1px solid ${T.blue}40`,
      borderRadius: 9999, color: T.blue,
      fontSize: 13, fontWeight: 600, fontFamily: FONT, cursor: "pointer",
      display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
      transition: "background 0.2s ease",
     }}
    >
     <span>{label || "Looks good: continue"}</span>
     <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 5v14" /><path d="m19 12-7 7-7-7" /></svg>
    </button>
   </div>
  );
 };
 // Pillar click navigation — when on Overview, skip the setTab and just scroll-to.
 // When on a per-tab view, switch tabs first then scroll. Adds a 3s blue glow via .pulse-next.
 const handlePillarClick = (label) => {
  // Field targets (data-field attributes exist on both per-tab and Overview-embedded views).
  const targetMap = {
   "FICO": { tab: "qualify", field: "fico-input" },
   "Down": { tab: "calc", field: "calc-down" },
   "DTI": { tab: (incomes.length === 0 && debts.length > 0) ? "income" : "debts", field: (incomes.length === 0 && debts.length > 0) ? "income-section" : "debts-section" },
   "Cash": { tab: "assets", field: "assets-section" },
   "Reserves": { tab: "assets", field: "assets-section" },
  };
  const target = targetMap[label];
  if (!target) return;

  const isOnOverview = tab === "overview";
  // Per-tab path needs the target tab unlocked. Overview path is always allowed since the section is already on screen.
  if (!isOnOverview && !isTabUnlocked(target.tab)) {
   Haptics.light();
   return;
  }

  // Only switch tabs when we're NOT already on Overview.
  if (!isOnOverview) setTab(target.tab);
  setHighlightField(target.field);

  // Wait a tick longer when switching tabs so the per-tab DOM is mounted; on Overview the element already exists.
  setTimeout(() => {
   const el = document.querySelector(`[data-field="${target.field}"]`);
   if (el) {
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.add("pulse-next");
    setTimeout(() => {
     el.classList.remove("pulse-next");
     setHighlightField(null);
    }, 3000);
   }
  }, isOnOverview ? 100 : 400);
 };
 // Determine which tabs are unlocked
 const getUnlockedIndex = () => {
  if (!gameMode || unlockAll || skillLevel === "standard") return TAB_PROGRESSION.length - 1;
  const preset = SKILL_PRESETS[skillLevel];
  let maxUnlocked = preset ? preset.unlockedThrough : 0;
  // Extend by completed tabs
  for (let i = maxUnlocked + 1; i < TAB_PROGRESSION.length; i++) {
   if (completedTabs[TAB_PROGRESSION[i - 1]]) maxUnlocked = i;
   else break;
  }
  return maxUnlocked;
 };
 const unlockedIndex = getUnlockedIndex();
 // All tabs are always unlocked, in every flow (guided/standard).
 // Christo 2026-06-02: no tab should ever be grayed out or gated by flow or
 // input-completion. The sidebar/swipe nav rely on this returning true.
 const isTabUnlocked = (tabId) => true;
 const markTabComplete = (tabId) => {
  if (!completedTabs[tabId]) {
   const newTabs = { ...completedTabs, [tabId]: true };
   saveCompletedTabs(newTabs);
  }
 };
 // Count completed stages for house graphic

 // ═══ ONE-SCREEN: Folded tabs render inside Overview in guided mode ═══
 // setup/calc/costs/income/debts/assets/qualify/tax/amort/compare are embedded
 // in the Overview page and have no standalone sidebar entry, so guided users
 // landing on one (via deep link) get bounced to Overview. Standalone tabs
 // (learn, workspace, reo, sell, invest, rentvbuy, prop19, refi*, summary,
 // settings) are fully navigable in guided mode — Christo 2026-06-02.
 React.useEffect(() => {
  const FOLDED_TABS = ["setup","calc","costs","income","debts","assets","qualify","tax","amort","compare"];
  if (skillLevel === "guided" && FOLDED_TABS.includes(tab)) {
   setTab("overview");
  }
 }, [skillLevel, tab]);

 // ═══ SEQUENTIAL PULSE GUIDE ═══
 // Tracks which fields with defaults have been explicitly interacted with.
 const [guideTouched, setGuideTouched] = useState(new Set());
 // A step can only be finished while the walk is standing on it (Chris
 // 2026-11-21). Fields mark their step done on blur, and the walk moves the
 // cursor itself: Back from Down payment to Price blurred Down payment, which
 // marked it done again and threw the walk forward to the furthest step.
 const guideFieldRef = useRef(null);
 const markTouched = (field) => {
  const owner = GUIDE_KEY_STEP[field];
  const cur = guideFieldRef.current;
  if (owner && cur && owner !== guideGroupOf(cur)) return;
  setGuideTouched(prev => {
   if (prev.has(field)) return prev;
   const next = new Set(prev);
   next.add(field);
   return next;
  });
 };
 // Guided progress is saved per scenario, so a reload or a Guided off/on
 // resumes where the buyer was instead of restarting at step 1 (Christo
 // 2026-10-27). Written only while Guided is on.
 const guideKey = "bp_guide:" + (activeScenarioId || `local:${scenarioName}`);
 const readGuideProgress = (key) => { try { const v = JSON.parse(localStorage.getItem(key) || "null"); return Array.isArray(v) ? v : null; } catch { return null; } };
 const guideLoadSkipRef = useRef(false);
 // The step a bar button was pressed on. Pressing it blurs the field being
 // typed in, which can complete that step and re-render the bar mid-click;
 // without this the click then completed the NEXT step too (Price → Down).
 const guideBarPressRef = useRef(null);
 useEffect(() => {
  const saved = readGuideProgress(guideKey);
  guideLoadSkipRef.current = true;
  // Always replace: a scenario with no saved progress must not inherit the
  // previous scenario's steps, and the skip flag below must be consumed.
  setGuideTouched(new Set(saved || []));
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [guideKey]);
 useEffect(() => {
  if (guideLoadSkipRef.current) { guideLoadSkipRef.current = false; return; }
  if (skillLevel !== "guided") return;
  try { localStorage.setItem(guideKey, JSON.stringify([...guideTouched])); } catch { /* storage full/blocked */ }
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [guideTouched]);
 // ── Quick start (council 2026-12-04) ──
 // A borrower who opens an empty Blueprint gets three steps on the normal
 // page (ZIP, price, down payment) and then sees a payment. It runs on the
 // guided ring and step bar but is not Guided mode: the saved Standard /
 // Guided setting is never touched. Rules in lib/quickStart.js.
 const [quickOn, setQuickOn] = useState(false);
 // Dev server only: /?quick=1 previews it without a share link.
 const [quickDevPreview] = useState(() => { try { return import.meta.env.DEV && new URLSearchParams(window.location.search).get("quick") === "1"; } catch { return false; } });
 const [quickPayoff, setQuickPayoff] = useState(false);
 const quickKey = activeScenarioId || "";
 const quickCanStart = loaded && consentGiven && appMode === "blueprint" && tab === "overview" && skillLevel !== "guided" && !quickOn && !quickPayoff
  && quickStartEligible({ isBorrower: isBorrower || quickDevPreview, embed: EMBED, flyer: !!(listing || listingToken), presenting: !!presenterAny, readOnly: scenarioReadOnly,
   isRefi, zip: propertyZip, price: salesPrice, guided: false, seen: quickStartSeen(quickKey) });
 // It has to stay empty for a moment first: a Blueprint still loading in
 // reads as empty for a beat.
 useEffect(() => {
  if (!quickCanStart) return;
  const t = setTimeout(() => {
   setGuideTouched(new Set());
   setQuickOn(true);
   logUiEvent("quick_start", "started", { audience: "borrower" });
   try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch { /* old browsers */ }
  }, 1200);
  return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [quickCanStart, quickKey]);
 const endQuick = (action) => {
  setQuickOn(false); setQuickPayoff(false);
  markQuickStartSeen(quickKey);
  if (action) logUiEvent("quick_start", action, { audience: "borrower" });
 };
 // Another Blueprint, another tab, the loan officer presenting or Guided
 // switched on: it steps aside without a word.
 useEffect(() => {
  if (!quickOn && !quickPayoff) return;
  if (presenterAny || skillLevel === "guided" || appMode !== "blueprint" || isRefi === true) endQuick(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [quickOn, quickPayoff, presenterAny, skillLevel, appMode, isRefi]);
 useEffect(() => { setQuickOn(false); setQuickPayoff(false); }, [quickKey]);
 // So does a number that changes while this person is not typing: the loan
 // officer is filling the Blueprint in from their side.
 const quickInputAtRef = useRef(0);
 useEffect(() => {
  if (!quickOn) return;
  const mark = () => { quickInputAtRef.current = Date.now(); };
  // "input" covers paste, autofill and phone keyboards; a number the loan
  // officer sends over fires none of these.
  const evs = ["pointerdown", "keydown", "input"];
  evs.forEach(e => document.addEventListener(e, mark, true));
  return () => evs.forEach(e => document.removeEventListener(e, mark, true));
 }, [quickOn]);
 const quickValsRef = useRef("");
 useEffect(() => {
  const sig = `${propertyZip}|${salesPrice}|${downPct}`;
  const was = quickValsRef.current; quickValsRef.current = sig;
  if (!quickOn || !was || was === sig) return;
  if (Date.now() - quickInputAtRef.current > 6000) endQuick(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [propertyZip, salesPrice, downPct, quickOn]);
 const quickField = quickOn ? quickStartField({ zip: propertyZip, price: salesPrice, downPct, loanType, touched: guideTouched }) : null;
 // All three answered: the bar gives way to the payment.
 useEffect(() => {
  if (!quickOn || quickField) return;
  setQuickOn(false); setQuickPayoff(true);
  markQuickStartSeen(quickKey);
  logUiEvent("quick_start", "finished", { audience: "borrower" });
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [quickOn, quickField]);
 // "Keep going": the full walk, picked up where the quick start left off
 // (credit score is next). For this visit only: the saved Standard / Guided
 // setting stays as it was, and Purchase / Refinance is not reset.
 const quickKeepGoing = () => {
  logUiEvent("quick_start", "continued", { audience: "borrower" });
  setQuickOn(false); setQuickPayoff(false);
  if (isRefi === null) setIsRefi(false);
  setGuideTouched(new Set(QUICK_CARRY_KEYS));
  setSkillLevel("guided");
  setGameMode(true);
 };
 // Computes which single field should pulse on the current tab.
 // Returns a string matching a data-field attribute, or null if all fields are filled.
 // CRITICAL PATH ONLY — highlights the single most important next field
 const guideField = (() => {
  if (quickOn) return tab === "overview" ? quickField : null;
  // Only show guide highlights for "guided" tier
  if (skillLevel !== "guided") return null;
  // Highlights run on the Setup tab AND the Overview tab — guided users
  // live on Overview, where every section is embedded on one scrolling page.
  if (tab !== "setup" && tab !== "overview") return null;

  // GUIDED SEQUENCE — highlights one field at a time, in the order Christo
  // wants a first-time buyer walked through the Overview tab. Each returned
  // string MUST match a data-field attribute that exists in the rendered DOM.
  // Text-input steps advance on a "looks complete" signal (valid FICO range,
  // full ZIP length, debounced price/down value) so the pulse doesn't jump
  // away mid-keystroke. Toggle/select/button steps advance on guideTouched.
  // The order follows the page top to bottom (remapped 2026-11-20):
  //  1) Transaction type     — SetupContent
  //  2) ZIP code             — SetupContent
  //  3) FICO score           — SetupContent
  //     — a refinance stops here and hands off to its own four steps —
  //  4) Occupancy, 5) Property type, 6) Loan type, 7) Term — CalculatorContent
  //  then Purchase price, Down payment, Rate, Payment breakdown — CalculatorContent
  //  8) Modules              — "Add to this Blueprint", under the donut
  //  9) Closing costs, 10) Prepaids, 11) Credits — CostsContent
  // 12) Assets               — AssetsContent
  // 13) Credit & Debts       — DebtsContent
  // 14) REO                  — ReoContent (only if they own other property)
  // 15) Income               — IncomeContent
  // 16) Qualify              — QualifyContent's DTI section (the pillars sit
  //                            right under Monthly Payment on a purchase since
  //                            2026-12-02; the step stayed here)
  // 17) Tax Savings          — TaxContent
  // 18) Equity               — AmortContent

  // 1. Transaction type — Purchase or Refinance
  if (isRefi === null || !guideTouched.has("transaction-type-done")) return "transaction-type";

  // 2. ZIP code — advances once all 5 digits are in. Ahead of the credit
  //    score (Chris 2026-11-21).
  if (!propertyZip || propertyZip.length < 5 || !guideTouched.has("zip-code-done")) return "zip-code";

  // 3. FICO score — wait for a full, valid score (300+, the real FICO floor)
  //    before advancing, so typing the first digit doesn't yank the cursor.
  if (creditScore < 300 || !guideTouched.has("fico-input-done")) return "fico-input";

  // A refinance ends the walk here. Refi Overview is its own four steps
  // (Current loan · New loan · Costs · Review, 2026-10-31) that show one
  // section at a time, so every later anchor below is hidden: the bar used
  // to name 12 more steps while pointing at nothing.
  if (isRefi) return null;

  // 4-7. Occupancy, Property type, Loan type, Term — one stop each (Chris
  //    2026-11-21; the single four-dropdown stop was dropped 2026-11-20).
  //    Each has a sensible default, so Continue passes it; changing the
  //    dropdown also moves on.
  if (!guideTouched.has("calc-occupancy-done")) return "calc-occupancy";
  if (!guideTouched.has("calc-proptype-done")) return "calc-proptype";
  if (!guideTouched.has("calc-loantype-done")) return "calc-loantype";
  if (!guideTouched.has("calc-term-done")) return "calc-term";

  // 4. Purchase price (purchase only) — hold the pulse until a full
  //    6-digit price ($100k+) is entered. The input is debounced, but a
  //    short value (2-3 digits) would still advance prematurely, yanking
  //    the cursor to Down. Real homes here are 6+ digits.
  if (!isRefi && (salesPrice < 100000 || !guideTouched.has("calc-price-done"))) return "calc-price";

  // 5. Down payment — a down-payment % has no predictable
  //    digit count, so advance on blur (markTouched fires when the user
  //    clicks/tabs away) rather than per-keystroke.
  if (!isRefi && !guideTouched.has("calc-down-done")) return "calc-down";

  // 6. Rate — pulse today's rate tiles until one is picked or Continue
  if (!guideTouched.has("get-rates")) return "get-rates";

  // 7. Payment Breakdown — comprehension stop. The Continue chip only appears
  //    after the Tax/PMI carets are expanded (gate lives in CalculatorContent);
  //    chip sets "payment-breakdown-done".
  if (!guideTouched.has("payment-breakdown-done")) return "payment-breakdown";

  // Modules — the "Add to this Blueprint" section sits right under the donut
  //    on Overview (2026-09-23), so it follows the payment steps instead of
  //    leading them. Pulse stays on the card until "Continue" ("modules-done").
  if (!guideTouched.has("modules-done")) return "modules";

  // Costs / Cash to Close — comprehension step. Costs auto-calculate, so
  //    there is nothing to type; pulse the costs section, let the buyer review
  //    where their cash-to-close goes, then advance on Continue ("costs-done").
  //    Anchor: data-field="costs". Not in inputFields → scroll, no focus steal.
  if (!guideTouched.has("closing-costs-done")) return "closing-costs";
  if (!guideTouched.has("prepaids-done")) return "prepaids";
  if (!guideTouched.has("credits-done")) return "credits";

  // Assets — add an account, then fill its value and cash-for-closing.
  //    Current Value advances on blur (markTouched) — it has no predictable
  //    digit count. Funds-for-Closing advances once a 4-digit amount
  //    ($1,000+) is entered, which then moves the pulse to the Debts section.
  if ((!assets || assets.length === 0) && !guideTouched.has("assets-section-done")) return "add-asset";
  if (!guideTouched.has("assets-section-done")) return "assets-section";

  // Debts — answer the "do you own other property?" question
  // A property already listed under REO answers it Yes (Chris 2026-12-01).
  if (!guideTouched.has("owns-properties-toggle") && !(ownsProperties && reos.length > 0)) return "owns-properties-toggle";
  if (!guideTouched.has("debts-section-done")) return "debts-section";

  // REO — only when the borrower owns other property
  if (ownsProperties && !guideTouched.has("reo-section")) return "reo-section";

  // Income — at least one borrower needs income entered
  //     Skippable from the step bar: the welcome screen promises income is
  //     optional (QA 2026-10-27: it was a hard gate).
  if (!guideTouched.has("income-section-done")) return "income-section";

  // Qualify — review debt-to-income and what they qualify for
  if (!guideTouched.has("qualify-section")) return "qualify-section";

  // Tax Savings
  if (!guideTouched.has("tax-filing")) return "tax-filing";

  // Equity (amortization)
  if (!guideTouched.has("amort-section")) return "amort-section";

  // All guided steps complete — no more highlights
  return null;
 })();
 guideFieldRef.current = guideField;
 const isPulse = (fieldId) => guideField === fieldId ? "pulse-next" : "";
 // guidedStep — "Step X of N" descriptor for the guided progress strip.
 // Mirrors the guideField ladder; conditional steps are filtered per scenario.
 const guidedStep = (() => {
  if (quickOn) {
   if (!guideField) return null;
   const ladder = quickStartLadder({ zip: propertyZip, price: salesPrice, downPct, loanType });
   const idx = ladder.findIndex(s => s.id === guideField);
   return idx === -1 ? null : { current: idx + 1, total: ladder.length, label: ladder[idx].label, done: false, ladder, idx, step: ladder[idx], quick: true };
  }
  if (skillLevel !== "guided") return null;
  // keys: the guideTouched entries that mark the step done (Continue/Skip
  // add them, Back removes them). ready: Continue is allowed. skip: offer
  // "Skip for now" while there's nothing entered.
  const hasIncome = incomes.some(i => i.amount > 0 || i.py1 > 0);
  const ladder = [
   { id: "transaction-type", label: "Buy or refinance", on: true, keys: ["transaction-type-done"], ready: true,
     hint: "Are you buying a home, or refinancing one you own? Pick one above." },
   { id: "zip-code", label: "ZIP code", on: true, keys: ["zip-code-done"], ready: !!propertyZip && propertyZip.length === 5,
     hint: isRefi ? "Type the 5-digit ZIP code of the home you're refinancing."
      : "Type the 5-digit ZIP code where you want to buy. It sets local taxes and loan limits." },
   { id: "fico-input", label: "Credit score", on: true, keys: ["fico-input-done"], ready: creditScore >= 300,
     hint: "Type your credit score (300 to 850). A rough guess is fine, and nothing here checks your credit. Not sure? Use the score from your bank or card app."
      + (isRefi ? " Next you'll walk through your current loan." : "") },
   // Everything below is purchase only: a refinance stops after the score (see
   // guideField) and its own four steps take over.
   { id: "calc-occupancy", label: "Occupancy", on: !isRefi, keys: ["calc-occupancy-done"], ready: true,
     hint: "Will you live in this home, use it as a second home, or rent it out? Pick one, or press Continue to keep what's there." },
   { id: "calc-proptype", label: "Property type", on: !isRefi, keys: ["calc-proptype-done"], ready: true,
     hint: "What kind of home is it: a house, a condo, a townhouse, or 2 to 4 units?" },
   { id: "calc-loantype", label: "Loan type", on: !isRefi, keys: ["calc-loantype-done"], ready: true,
     hint: "Conventional fits most buyers. Pick FHA or VA if that's your plan. Not sure? Leave it and press Continue." },
   { id: "calc-term", label: "Term", on: !isRefi, keys: ["calc-term-done"], ready: true,
     hint: "How many years to pay the loan off. Most buyers pick 30." },
   { id: "calc-price", label: "Price", on: !isRefi, keys: ["calc-price-done"], ready: salesPrice >= 100000,
     hint: "Type the price of the home you have in mind." },
   // Needs a number (Chris 2026-11-20): Continue at 0% went straight to a red
   // "needs 5% down". VA is the one zero-down loan (calc.minDPpct), so it passes.
   { id: "calc-down", label: "Down payment", on: !isRefi, keys: ["calc-down-done"], ready: downPct > 0 || loanType === "VA",
     hint: loanType === "VA" ? "How much will you put down? VA loans can go with nothing down, so 0 is fine." : "How much will you put down? Type a percent, or switch to $ to type dollars." },
   { id: "get-rates", label: "Rate", on: !isRefi, keys: ["get-rates"], ready: true,
     hint: "This is today's average rate. Keep it, or click a different loan's rate." },
   { id: "payment-breakdown", label: "Monthly payment", on: !isRefi, keys: ["payment-breakdown-done"], ready: true,
     hint: "Your monthly payment, piece by piece. Open the ▾ next to Tax to see how it's figured." },
   { id: "modules", label: "Extras", on: !isRefi, keys: ["modules-done"], ready: true,
     hint: "Optional extras. Answer Yes to any that fit you, or just continue." },
   { id: "closing-costs", label: "Closing costs", on: !isRefi, keys: ["closing-costs-done"], ready: true,
     hint: "One-time fees to get the loan. They're filled in for you; look them over and continue." },
   { id: "prepaids", label: "Prepaid expenses", on: !isRefi, keys: ["prepaids-done"], ready: true,
     hint: "Taxes, insurance and interest you pay ahead at closing. Also filled in for you." },
   { id: "credits", label: "Credits", on: !isRefi, keys: ["credits-done"], ready: true,
     hint: "Money the seller, lender or agent puts toward your costs. Add any you've agreed on." },
   { id: "assets", label: "Savings", on: !isRefi, keys: ["assets-section-done"], ready: assets.length > 0, skip: assets.length === 0,
     hint: "Add the bank or investment accounts you'll use for the down payment and closing." },
   { id: "debts", label: "Credit & Debts", on: !isRefi, keys: ["owns-properties-toggle", "debts-section-done"], ready: true,
     hint: "Do you own any other property? Answer above, then add your monthly payments: car, student loans, credit cards. None? Continue." },
   { id: "reo", label: "Other property", on: !isRefi && ownsProperties, keys: ["reo-section"], ready: true, skip: true,
     hint: "Tell us about the other property you own." },
   { id: "income", label: "Income", on: !isRefi, keys: ["income-section-done"], ready: hasIncome, skip: !hasIncome,
     hint: "Add your income to see what you qualify for. You can skip this and still see your payment." },
   { id: "qualify", label: "Qualify", on: !isRefi, keys: ["qualify-section"], ready: true,
     hint: "Your debt-to-income ratio, then the most you can qualify for. The five pillars near the top show where you stand." },
   { id: "tax", label: "Tax savings", on: !isRefi, keys: ["tax-filing"], ready: true,
     hint: "Pick how you file taxes to estimate what owning saves you." },
   { id: "equity", label: "Equity", on: !isRefi, keys: ["amort-section"], ready: true,
     hint: "How your home builds value over time as you pay it down." },
  ].filter(s => s.on);
  const groupOf = guideGroupOf;
  const total = ladder.length;
  // A refinance has no "all done": its own steps carry on from here, so the
  // progress strip, the bar and the finish card all stand down.
  if (!guideField) return isRefi ? null : { current: total, total, label: "All done", done: true, ladder, idx: total };
  const idx = ladder.findIndex(s => s.id === groupOf(guideField));
  if (idx === -1) return null;
  return { current: idx + 1, total, label: ladder[idx].label, done: false, ladder, idx, step: ladder[idx] };
 })();
 // ── Real-time update highlighting ──
 const [changedFields, setChangedFields] = useState(new Set());
 const prevValsRef = useRef({});
 useEffect(() => {
  const vals = { salesPrice, downPct, rate, term, loanType, creditScore, hoa, annualIns };
  const changed = new Set();
  for (const [k, v] of Object.entries(vals)) {
   if (prevValsRef.current[k] !== undefined && prevValsRef.current[k] !== v) changed.add(k);
  }
  prevValsRef.current = vals;
  if (changed.size > 0) {
   setChangedFields(changed);
   const t = setTimeout(() => setChangedFields(new Set()), 1500);
   return () => clearTimeout(t);
  }
 }, [salesPrice, downPct, rate, term, loanType, creditScore, hoa, annualIns]);
 // Auto-advance: when a required field is completed, scroll to next field and focus its input
 const prevGuideRef = useRef(guideField);
 useEffect(() => {
  if (!guideField || guideField === prevGuideRef.current) { prevGuideRef.current = guideField; return; }
  const prev = prevGuideRef.current;
  prevGuideRef.current = guideField;
  // Only auto-advance if the previous field was on the same tab (user just completed something)
  if (!prev) return;
  // Steps whose anchor contains a text input the user should be dropped into.
  // Non-input steps (modules, get-rates, section banners) just
  // scroll into view — no focus steal.
  const inputFields = ["fico-input","zip-code","calc-occupancy","calc-proptype","calc-loantype","calc-term","calc-price","calc-down","refi-current-rate","refi-current-balance","qualify-fico"];
  const timer = setTimeout(() => {
   const el = document.querySelector(`[data-field="${guideField}"]`);
   if (el) {
    // A card taller than most of the screen (Closing Costs) centred with its
    // title off the top; land on its top edge, under the fixed header.
    const r = el.getBoundingClientRect();
    if (r.height > window.innerHeight * 0.55) window.scrollTo({ top: Math.max(0, window.scrollY + r.top - (isDesktop ? 120 : 150)), behavior: "smooth" });
    else el.scrollIntoView({ behavior: "smooth", block: "center" });
    if (inputFields.includes(guideField)) {
     setTimeout(() => {
      const inp = el.querySelector("input, select");
      if (inp) inp.focus();
     }, 300);
    }
   }
  }, 200);
  return () => clearTimeout(timer);
 }, [guideField]);
 // Scroll-to-bottom detection — marks current tab as complete + tracks 80% scroll for floating bar
 useEffect(() => {
  setScrolledPast80(false);
  scrolledPast80Ref.current = false;
  floatBarShownRef.current = false;
  const handleScroll = () => {
   if (scrolledPast80Ref.current) return; // Already past threshold, stop checking
   const el = document.documentElement;
   const scrollable = el.scrollHeight - el.clientHeight;
   if (scrollable < 100) { scrolledPast80Ref.current = true; setScrolledPast80(true); return; }
   const scrollPct = scrollable > 0 ? el.scrollTop / scrollable : 1;
   const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
   if (scrollPct >= 0.9 || atBottom) {
    scrolledPast80Ref.current = true;
    setScrolledPast80(true);
   }
   if (atBottom && tab !== "settings") markTabComplete(tab);
  };
  setTimeout(handleScroll, 200);
  window.addEventListener("scroll", handleScroll, { passive: true });
  return () => window.removeEventListener("scroll", handleScroll);
 }, [tab]); // Only reset on tab change, NOT on completedTabs change
 // ── Security: Auto-lock on inactivity ──
 useEffect(() => {
  if (!pinSet) return;
  const handleActivity = () => { lastActivity.current = Date.now(); };
  const events = ["mousedown","touchstart","keydown","scroll"];
  events.forEach(e => window.addEventListener(e, handleActivity, {passive:true}));
  lockTimer.current = setInterval(() => {
   if (Date.now() - lastActivity.current > autoLockMin * 60 * 1000 && !isLocked) setIsLocked(true);
  }, 10000);
  return () => { events.forEach(e => window.removeEventListener(e, handleActivity)); if (lockTimer.current) clearInterval(lockTimer.current); };
 }, [pinSet, autoLockMin, isLocked]);
 // Auth abstraction — swap to @capgo/capacitor-native-biometric for native
  const Auth = useRef({
  type: 'pin', // Future: 'biometric' | 'pin' | 'none'
  async verify(pin, storedPin) { return pin === storedPin; },
  async isAvailable() { return true; }
 });
 const handleUnlock = () => {
  if (pinInput === pinCode) { setIsLocked(false); setPinInput(""); setPinError(""); lastActivity.current = Date.now(); }
  else { setPinError("Incorrect PIN"); setPinInput(""); }
 };
 const handleSetPin = async () => {
  if (pinSetup && pinConfirm.length >= 4) {
   if (pinSetup === pinConfirm) {
    setPinCode(pinSetup); setPinSet(true); setPinSetup(false); setPinConfirm("");
    try { await LS.set("sec:pin", pinSetup); } catch(e) {}
   } else { setPinError("PINs don't match"); setPinConfirm(""); }
  }
 };
 const handleRemovePin = async () => {
  setPinCode(""); setPinSet(false); setIsLocked(false);
  try { await LS.delete("sec:pin"); } catch(e) {}
 };
 const handleConsent = async () => {
  setConsentGiven(true);
  try { await LS.set("sec:consent", "true"); } catch(e) {}
 };
 const handleClearAll = async () => {
  try {
   const keys = await LS.list("scenario:");
   if (keys?.keys) for (const k of keys.keys) { try { await LS.delete(k); } catch(e) {} }
   await LS.delete("scenario-list");
   await LS.delete("sec:pin");
   await LS.delete("sec:consent");
   await LS.delete("sec:autolock");
   await LS.delete("app:skillLevel");
   await LS.delete("app:completedTabs");
   await LS.delete("app:unlockAll");
   await LS.delete("app:gameMode");
   await LS.delete("course:progress");
   await LS.delete("has-seen-welcome");
   try { localStorage.removeItem("mb_welcomed"); } catch(e) {}
  } catch(e) {}
  setPinCode(""); setPinSet(false); setConsentGiven(false); setShowClearConfirm(false); setClearStep(0);
  window.location.reload();
 };
 // Auto-sync transfer tax city when property city or state changes
 useEffect(() => {
  const stateCities = getTTCitiesForState(propertyState);
  // If the property's city has its own city transfer tax, use it. Otherwise reset to
  // "Not listed" (rate 0) — most cities (e.g. Danville, CA) have NO city transfer tax,
  // so we must NOT leave a stale default city like "Alameda" applying a phantom rate.
  if (stateCities.includes(city)) setTransferTaxCity(city);
  else setTransferTaxCity("Not listed");
 }, [city, propertyState]);
 // SF ⇄ elsewhere: flip BOTH transfer-tax splits to the local custom when the
 // property moves into or out of San Francisco (see isSFProperty).
 useEffect(() => {
  const sf = isSFProperty(propertyZip, city);
  if (ttSfAppliedRef.current === null) { ttSfAppliedRef.current = sf; return; }
  if (ttSfAppliedRef.current === sf) return;
  ttSfAppliedRef.current = sf;
  setTransferTaxSplit(sf ? "seller" : "split50");
  setTransferTaxCountySplit(sf ? "seller" : "split50");
 }, [propertyZip, city]); // eslint-disable-line react-hooks/exhaustive-deps
 // Auto-fill city, state, county when zip code changes (transfer tax auto-synced by city/state effect above)
 useEffect(() => {
  if (propertyZip.length !== 5) return;
  const match = lookupZip(propertyZip);
  if (match) {
   setCity(match.city);
   setPropertyState(match.state);
   setPropertyCounty(match.county);
  }
 }, [propertyZip]);
 // Auto-sync locked tax rate when city/state changes
 useEffect(() => {
  if (!taxRateLocked) return;
  const autoRate = getAutoTaxRate(propertyState, city);
  setTaxBaseRateOverride(parseFloat((autoRate * 100).toFixed(4)));
 }, [city, propertyState, taxRateLocked]);
 // Auto-sync locked exemption when loanPurpose changes
 useEffect(() => {
  if (!taxExemptionLocked) return;
  const isPrimary = loanPurpose === "Purchase Primary" || loanPurpose === "Refi Rate/Term" || loanPurpose === "Refi Cash-Out";
  setTaxExemptionOverride(isPrimary ? 7000 : 0);
 }, [loanPurpose, taxExemptionLocked]);
 // Auto-switch to Jumbo when loan amount exceeds high-balance limit for unit count
 // Auto-sync refiHomeValue from salesPrice when in refi mode
 useEffect(() => { if (isRefi) setRefiHomeValue(salesPrice); }, [isRefi, salesPrice]);
 // Auto-inject current mortgage into Debts when switching to refi mode
 useEffect(() => {
  if (!isRefi) return;
  // Only add if no mortgage debt already exists
  const hasMortgage = debts.some(d => d.type === "Mortgage");
  if (!hasMortgage && (refiCurrentBalance > 0 || refiCurrentPayment > 0)) {
   setDebts(prev => [...prev, {
    id: Date.now(),
    name: "Current Mortgage",
    type: "Mortgage",
    balance: refiCurrentBalance || 0,
    monthly: refiCurrentPayment || 0,
    rate: refiCurrentRate || 0,
    months: refiRemainingMonths || 0,
    payoff: "Yes - at Escrow",
    linkedReoId: "",
    subjectLien: "first"
   }]);
  }
 }, [isRefi]);
 // Auto-fill refi tax and insurance from setup values
 useEffect(() => {
  if (!isRefi) return;
  const autoRate = getAutoTaxRate(propertyState, city);
  const effRate = taxBaseRateOverride > 0 ? taxBaseRateOverride / 100 : autoRate;
  const rIsPrimary = loanPurpose === "Purchase Primary" || loanPurpose === "Refi Rate/Term" || loanPurpose === "Refi Cash-Out";
  const exempt = taxExemptionLocked ? (rIsPrimary ? 7000 : 0) : (taxExemptionOverride || 0);
  const yearlyTax = Math.max(0, salesPrice - exempt) * effRate + (fixedAssessments || 0);
  if (refiAnnualTax === 0 && yearlyTax > 0) setRefiAnnualTax(Math.round(yearlyTax));
  if (refiAnnualIns === 0 && annualIns > 0) setRefiAnnualIns(annualIns);
 }, [isRefi, salesPrice, city, propertyState, annualIns]);
 // Sync refi insurance to annualIns so Calculator and Costs tabs pick it up
 useEffect(() => {
  if (isRefi && refiAnnualIns > 0) setAnnualIns(refiAnnualIns);
 }, [isRefi, refiAnnualIns]);
 // Fixed assessments track the city's starting estimate while on auto.
 useEffect(() => {
  if (!fixedAssessmentsAuto) return;
  const next = fixedAssessmentEstimate(propertyState === "California" ? city : null);
  if (next !== fixedAssessments) setFixedAssessments(next);
  // Watches the value too, so a loaded scenario still on the old $1,500 picks
  // up its city's estimate; a typed figure turns auto off in the same batch.
 }, [fixedAssessmentsAuto, city, propertyState, fixedAssessments]);
 // Purchase insurance tracks price + property type while it's on auto.
 useEffect(() => {
  if (!annualInsAuto || isRefi) return;
  const next = defaultAnnualIns(salesPrice, propType);
  if (next !== annualIns) setAnnualIns(next);
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [annualInsAuto, isRefi, salesPrice, propType]);
 // Auto-set skip months based on closing day: ≤15th = skip 2, >15th = skip 1
 useEffect(() => {
  if (!isRefi) return;
  setRefiSkipMonths(closingDay <= 15 ? 2 : 1);
 }, [isRefi, closingDay]);
 // Auto-set closing date to today + 30 days for refi
 useEffect(() => {
  if (!isRefi) return;
  const d = new Date();
  d.setDate(d.getDate() + 30);
  setClosingMonth(d.getMonth() + 1);
  setClosingDay(d.getDate());
  setClosingYear(d.getFullYear());
 }, [isRefi]);
 // Section C + appraisal follow the transaction type: a refinance has no
 // itemized title lines and takes a flat escrow fee until the tiered schedule
 // prices it; a purchase gets the itemized lines back. The figures come from
 // the LO's fee sheet for that type (lib/feeDefaults.js), which is the
 // standard sheet until they edit it in Settings.
 useEffect(() => {
  const type = isRefi ? "refi" : "purchase";
  const f = normalizeSheet(type, feeDefaults[type]).fees;
  setTitleSearch(0);   // retired fee (2026-07-05)
  setSettlementFee(0); // retired fee (2026-07-05)
  if (isRefi) {
   setTitleInsurance(f.titleInsurance ?? 0);
   setEscrowFee(f.escrowFee ?? 1995);
   setAppraisalFee(f.appraisalFee);
   setCourierFee(0);
   setLoanTieInFee(0);
   setNotaryFee(0);
   setEnvProtectionLien(0);
  } else {
   // A fee the LO removed on this scenario stays removed.
   const v = (k) => (hiddenFees.includes(k) ? 0 : f[k]);
   setTitleInsurance(v("titleInsurance"));
   setEscrowFee(v("escrowFee"));
   setAppraisalFee(v("appraisalFee"));
   setCourierFee(v("courierFee"));
   setLoanTieInFee(v("loanTieInFee"));
   setNotaryFee(v("notaryFee"));
   setEnvProtectionLien(v("envProtectionLien"));
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [isRefi]);
 // County-aware FHFA limits, with a deliberately PERMISSIVE fallback.
 //
 // When we don't actually know the county we keep the old national-ceiling
 // behavior instead of collapsing high-balance to the baseline. Collapsing
 // would silently reclassify e.g. a $1M California loan as Jumbo and trip the
 // auto-jumbo switch into 20% down / 700 FICO / 43% DTI — a hard failure on a
 // form the user simply hasn't finished filling in. Tightening on unknown data
 // is the wrong direction; we only narrow the limit once we can name the county.
 //
 // "Don't know the county" means: no county entered, OR Connecticut (FHFA
 // publishes CT by planning region, and a legacy CT county spans regions with
 // different limits — see the header of src/data/loanLimits.js).
 // A county that IS named and simply isn't high-cost is a real baseline county,
 // and its baseline high-balance limit is correct — no fallback there.
 const countyLimitsFor = React.useCallback((pt) => {
  const units = UNIT_COUNT[pt] || 1;
  const r = getCountyLimits(propertyState, propertyCounty, units);
  const unknownCounty = !String(propertyCounty || "").trim() || propertyState === "Connecticut";
  if (unknownCounty && r.highBalance === r.conforming) {
   return { ...r, highBalance: r.ceiling, assumedCeiling: true,
            source: propertyState === "Connecticut"
             ? "national ceiling assumed: FHFA publishes CT by planning region"
             : "national ceiling assumed: county not set" };
  }
  return { ...r, assumedCeiling: false };
 }, [propertyState, propertyCounty]);
 const getCountyHighBal = React.useCallback((pt) => countyLimitsFor(pt).highBalance, [countyLimitsFor]);
 // Auto-Jumbo lives BELOW the calc memo — it needs calc.refiNewLoanAmt, which
 // does not exist until calc runs. See the effect after calc.
 const calc = useMemo(() => {
  // Fix & Flip (lib/flip.js): the deal sizes the loan. The rehab budget is
  // held back for draws, so the down payment is price − the money at closing,
  // and the loan is that advance plus the holdback.
  const flipOn = isFlip(loanType) && !isRefi;
  // All In One (lib/aio.js): a first-lien line. Interest only, on what is
  // owed; the rate (index + margin) is kept in the rate field by an effect.
  const aioOn = isAio(loanType);
  const flipSize = flipOn ? flipSizing({ price: salesPrice, flip, state: propertyState, rate }) : null;
  const flipHoldback = flipSize ? flipSize.holdback : 0;
  const dp = flipSize ? flipSize.down : salesPrice * downPct / 100;
  // 1st + HELOC (purchase): the first lien stops at helocFirstLtv (capped at
  // 80%, so never any PMI) and the HELOC finances the rest, fully drawn at
  // closing. On a refi, HELOC means a standalone line behind the current first.
  const helocPiggy = loanType === "HELOC" && !isRefi;
  const helocStandalone = loanType === "HELOC" && !!isRefi;
  const piggy = helocPiggy ? computePiggyback({ price: salesPrice, downPct, firstLtv: Math.min(80, Number(nonQm.helocFirstLtv) || 80) / 100 }) : null;
  // A flip's base is the sizing's own: the purchase advance, or on a flip
  // refinance the payoff + cash out (the price there is the as-is value).
  const baseLoan = piggy ? piggy.first : flipSize ? flipSize.base : salesPrice - dp;
  // HELOCs are prime-based and aren't in the live feed. Until the LO enters a
  // quote the rate is an estimate off the first-lien rate, and the UI says so.
  const helocRateEstimated = !(Number(nonQm.helocRate) > 0);
  const helocRate = helocRateEstimated ? Math.round((rate + HELOC_RATE_EST_SPREAD) * 1000) / 1000 : Number(nonQm.helocRate);
  const piggyHeloc = piggy && piggy.heloc > 0 ? computeHelocPayments({ line: piggy.heloc, drawn: piggy.heloc, rate: helocRate }) : null;
  const piggyHelocPmt = piggyHeloc ? piggyHeloc.ioPayment : 0;
  const ltv = computeLTV(baseLoan, salesPrice);
  const fhaUp = loanType === "FHA" ? baseLoan * 0.0175 : 0;
  const vaFFRate = vaFundingFeeRate(vaUsage, downPct);
  const autoVAFF = loanType === "VA" ? baseLoan * vaFFRate : 0;
  const vaFundingFee = (!vaFundingFeeLocked && vaFundingFeeOverride > 0) ? vaFundingFeeOverride : autoVAFF;
  const usdaFee = loanType === "USDA" ? baseLoan * 0.01 : 0;
  const loan = baseLoan + fhaUp + vaFundingFee + usdaFee + flipHoldback;
  const mr = rate / 100 / 12, np = term * 12;
  // Fix & Flip is interest-only on the whole loan from closing.
  const pi = flipOn ? flipInterest({ loan, rate, months: 1 }).monthly : aioOn ? loan * rate / 1200 : calcPI(loan, rate, term);
  // ── Property Tax Calculator ──
  const autoTaxRate = getAutoTaxRate(propertyState, city);
  const taxRate = taxBaseRateOverride > 0 ? taxBaseRateOverride / 100 : autoTaxRate;
  const isPrimary = loanPurpose === "Purchase Primary" || loanPurpose === "Refi Rate/Term" || loanPurpose === "Refi Cash-Out";
  const exemption = taxExemptionLocked ? (isPrimary ? 7000 : 0) : (taxExemptionOverride || 0);
  const taxableValue = Math.max(0, salesPrice - exemption);
  const baseTax = taxableValue * taxRate;
  const yearlyFixedAssess = fixedAssessments || 0;
  const yearlyTax = baseTax + yearlyFixedAssess;
  const effectiveTaxRate = salesPrice > 0 ? yearlyTax / salesPrice : 0;
  const monthlyTax = yearlyTax / 12;
  const ins = annualIns / 12;
  // PMI chart overrides (LO-edited Radian matrix) take precedence over the
  // built-in matrix for the current LTV bucket; the per-scenario rate
  // override (pmiRateOverride) still wins over everything when unlocked.
  const pmiLtvPct = ltv * 100;
  const pmiBucket = pmiLtvPct > 95 ? 97 : pmiLtvPct > 90 ? 95 : pmiLtvPct > 85 ? 90 : 85;
  const pmiChartRate = pmiChartOverrides && pmiChartOverrides[pmiBucket] > 0 ? pmiChartOverrides[pmiBucket] / 100 : 0;
  // The card behind the auto rate: Radian's (default) or UWM's, per scenario.
  const pmiCardRate = (l) => pmiSource === "uwm"
   ? getUwmPmiRate({ ltv: l, fico: creditScore, borrowers: numBorrowers, termYears: term, occupancy: loanPurpose === "Purchase Investment" ? "investment" : "primary" })
   : getPMIRate(l, creditScore);
  const autoPmiRate = ltv > 0.80 ? (pmiChartRate || pmiCardRate(ltv)) : 0;
  const pmiRate = (!pmiRateLocked && pmiRateOverride > 0) ? pmiRateOverride / 100 : autoPmiRate;
  const monthlyPMI = loanType === "Conventional" ? (baseLoan * pmiRate) / 12 : 0;
  // FHA MIP: own HUD schedule (not the Radian PMI matrix). Rate by base
  // loan amount + LTV; charged on the base loan amount (consistent with
  // how conventional PMI and USDA MI are computed just above/below).
  const fhaMipRate = loanType === "FHA" ? getFHAMipRate(baseLoan, ltv) : 0;
  const monthlyMIP = loanType === "FHA" ? (baseLoan * fhaMipRate) / 12 : 0;
  const usdaMI = loanType === "USDA" ? (baseLoan * 0.0035) / 12 : 0;
  const monthlyMI = monthlyPMI + monthlyMIP + usdaMI;
  const escrowAmount = monthlyTax + ins;
  const housingPayment = pi + monthlyTax + ins + monthlyMI + hoa + piggyHelocPmt;
  // FHA/VA always impound both, whatever the saved flags say.
  const escrowLockedType = loanType === "FHA" || loanType === "VA";
  // Fix & Flip lenders don't impound: the investor pays taxes and insurance.
  const purchEscTax = !flipOn && (includeEscrow || escrowLockedType);
  const purchEscIns = !flipOn && ((includeEscrow && !escrowInsWaived) || escrowLockedType);
  // HOA dues go to the association, never through the servicer (Christo
  // 2026-11-25): out of the mortgage payment, still in housingPayment / DTI.
  const displayPayment = pi + monthlyMI + piggyHelocPmt + (purchEscTax ? monthlyTax : 0) + (purchEscIns ? ins : 0);
  // Income: one engine for the Income tab rows, this total, Compare, the Side
  // Notes card and the saved summary (finance.js incomeRowMonthly). Fixed pay
  // is amount × frequency, variable pay is its averaging method on the row's
  // own paystub date, and an underwriter override wins. It replaced a copy of
  // the row math here that disagreed with the tab: a Salary row still carrying
  // an averaging pick showed $11,939/mo on its row and counted as $0 here.
  //
  // Previous employers do NOT count toward qualifying income (Christo
  // 2026-05-12). An employer is previous when ANY of its rows has an end date,
  // so the whole group is left out, not just the end-dated row.
  const previousEmployerKeys = new Set();
  incomes.forEach(i => {
   if (i.end && i.end !== "") previousEmployerKeys.add(`${i.borrower}::${i.source || ""}`);
  });
  // Current employers only, in the order they were entered. The total below
  // and the Side Notes Income card both read these rows, so they can't differ.
  const incomeRows = incomes
   .filter(i => !previousEmployerKeys.has(`${i.borrower}::${i.source || ""}`))
   .map(i => ({
    id: i.id, borrower: i.borrower, source: i.source || "", payType: i.payType || "",
    monthly: incomeRowMonthly(i),
    method: (i.moOverride !== undefined && i.moOverride !== null && i.moOverride !== "") ? "override" : incomeMethodOf(i),
   }));
  const totalIncomeFromEntries = incomeRows.reduce((s, r) => s + r.monthly, 0);
  const monthlyIncome = totalIncomeFromEntries + otherIncome + otherIncome2;
  // REO DTI (lib/reoDti.js): a rental (an investment property, or a departing
  // home with rent typed in) nets 75% of rent against its payment, and its
  // linked liens leave the ordinary debt count. A primary or second home
  // counts its full PITIA as debt. The subject property's own row is skipped.
  const { reoLinkedDebtIds, reoInvestmentNet, reoPrimaryDebt } = reoDti(reos, debts);
  const reoPositiveIncome = reoInvestmentNet > 0 ? reoInvestmentNet : 0;
  const reoNegativeDebt = (reoInvestmentNet < 0 ? Math.abs(reoInvestmentNet) : 0) + reoPrimaryDebt;
  // ── Subject Property Rental Income ──
  // Investment: 75% of rent offsets PITIA of subject property
  // Multi-unit Primary: 75% of non-occupying unit rents added as income
  const units = UNIT_COUNT[propType] || 1;
  const rentalUnits = getRentalUnits(propType, occupiedUnits);
  const isInvestment = loanPurpose === "Purchase Investment";
  // A primary can carry rental income without being an investment: an SFR with
  // an ADU, or a 2–4 unit the borrower lives in. Both are primary occupancy.
  const isRentalPrimary = loanPurpose === "Purchase Primary" && rentalUnits > 0;
  // Retained alias — older saved scenarios / share payloads read this key.
  const isMultiUnitPrimary = isRentalPrimary;
  const subjectRent75 = (subjectRentalIncome || 0) * 0.75;
  // Investment: net = 75% rent - PITIA. Positive = income, negative = debt (already captured in housingPayment)
  const investRentalOffset = isInvestment ? subjectRent75 : 0;
  // Rental primary (ADU or 2–4 unit): 75% of non-occupying rents added as qualifying income
  const multiUnitRentalIncome = isRentalPrimary ? subjectRent75 : 0;
  // ── Schedule A / Schedule E apportionment ──
  // How much of the building is rented out. A pure investment is 100%; an
  // owner-occupied duplex is 50% by unit count, a triplex with one unit
  // occupied is 67%, a fourplex 75%. Editable, because unit count is a proxy
  // for square footage and a poor one for an ADU.
  const defaultRentalSharePct = isInvestment ? 100 : (units > 1 ? Math.round((rentalUnits / units) * 100) : (rentalUnits > 0 ? 33 : 0));
  // No rent entered means no rental activity yet, so the whole property stays
  // on Schedule A instead of losing the rented share to an empty Schedule E.
  const rentalSharePct = isInvestment ? 100
   : (!isRentalPrimary || !(Number(subjectRentalIncome) > 0) ? 0
   : (rentalSharePctOverride === null ? defaultRentalSharePct : Math.max(0, Math.min(100, Number(rentalSharePctOverride) || 0))));
  const rentalShare = rentalSharePct / 100;
  // The other side of the same building. Schedule A only ever sees this much of
  // the property tax and mortgage interest.
  const personalUseShare = 1 - rentalShare;
  const qualifyingIncome = monthlyIncome + reoPositiveIncome + multiUnitRentalIncome + (investRentalOffset > 0 ? investRentalOffset : 0);
  const annualIncome = qualifyingIncome * 12;
  const totalAssetValue = assets.reduce((s, a) => s + (a.value || 0), 0);
  const totalForClosing = assets.reduce((s, a) => s + (a.forClosing || 0), 0);
  const totalReserves = assets.reduce((s, a) => {
   const rf = getReserveFactor(a.type, loanType);
   const remainingValue = Math.max(0, (a.value || 0) - (a.forClosing || 0));
   return s + (remainingValue * rf);
  }, 0);
  const addDebt = (type, extra) => setDebts(prev => [...prev, { id: Date.now(), name: "", type, borrower: "Joint", balance: 0, monthly: 0, rate: 0, months: 0, payoff: "No", payoffAmount: 0, linkedReoId: "", ...extra }]);
  const updateDebt = (id, f, v) => setDebts(prev => prev.map(d => d.id === id ? { ...d, [f]: v } : d));
  const removeDebt = (id) => setDebts(prev => prev.filter(d => d.id !== id));
  const qualifyingDebts = debtFree ? [] : debts.filter(d => d.payoff !== "Yes - at Escrow" && d.payoff !== "Yes - POC" && d.payoff !== "Omit" && !reoLinkedDebtIds.has(d.id));
  const totalMonthlyDebts = qualifyingDebts.reduce((s, d) => s + (d.monthly || 0), 0);
  // ── Non-mortgage debts paid off through a cash-out refi (2026-08-25) ──
  // Debt consolidation is half the reason cash-out refis happen. The Debts
  // tab stays the single source of truth: on a cash-out refi where the LO
  // answered Yes to "paying off any other non-mortgage debt?", every debt
  // marked "Yes - at Escrow" rolls its payoff into the new loan and its
  // retired payment onto the CURRENT side of the cash-flow comparison.
  // Mortgage/HELOC-type debts are excluded — subject-property liens are the
  // 2nd/3rd lien model's job, other properties' liens are REO territory.
  const refiPaidDebts = (isRefi && refiPurpose === "Cash-Out" && refiPayoffDebts === true && !debtFree)
   ? debts.filter(d => d.payoff === "Yes - at Escrow" && d.type !== "Mortgage" && d.type !== "HELOC" && !reoLinkedDebtIds.has(d.id))
   : [];
  const refiPaidDebtIds = new Set(refiPaidDebts.map(d => d.id));
  const refiDebtPayoffTotal = refiPaidDebts.reduce((s, d) => s + (Number(d.payoffAmount) || Number(d.balance) || 0), 0);
  const refiDebtPmtSaved = refiPaidDebts.reduce((s, d) => s + (Number(d.monthly) || 0), 0);
  const refiDebtBalTotal = refiPaidDebts.reduce((s, d) => s + (Number(d.balance) || 0), 0);
  // Debts financed through the refi are NOT cash due at closing — they live in
  // the refi payoff walk instead. Payoff honors the per-debt payoffAmount when
  // one is entered (the Debts tab already did; this used to read balance only).
  // On a refi the subject property's own liens (1st, HELOC) are paid through
  // the refi payoff walk ("Old Loan Payoff"), so they never count here too:
  // that double count put step 2's cash to close hundreds of thousands
  // negative (2026-11-24). Liens on OTHER properties still count.
  const payoffAtClosing = debtFree ? 0 : debts.filter(d => d.payoff === "Yes - at Escrow" && !refiPaidDebtIds.has(d.id) && !(isRefi && isRefiSubjectLien(d, reos))).reduce((s, d) => s + (Number(d.payoffAmount) || Number(d.balance) || 0), 0);
  // For investment properties, 75% rent offsets housing payment in DTI
  const effectiveHousingForDTI = isInvestment ? Math.max(0, housingPayment - subjectRent75) : housingPayment;
  const totalPayment = effectiveHousingForDTI + totalMonthlyDebts + reoNegativeDebt;
  // Real FHFA limits for THIS county — not baseline×1.5. This drives
  // loanCategory (Conforming / High Balance / Jumbo), which drives which rate
  // the borrower is quoted, so the county lookup matters materially.
  const countyLimit = countyLimitsFor(propType);
  const confLimit = countyLimit.conforming, highBalLimit = countyLimit.highBalance;
  // loanCategory moved below refiNewLoanAmt — on a refi it has to measure the
  // NEW loan, not the purchase-shaped baseLoan. Same root cause as the
  // auto-Jumbo bug: baseLoan is homeValue×(1−downPct) on a refi, which is
  // meaningless (Christo 2026-07-22).
  const maxDTIDefault = MAX_DTI[loanType] || 0.50;
  const maxDtiOverride = maxDtiOverrideFor(maxDtiOverrides, loanType);
  const maxDTI = maxDtiOverride != null ? maxDtiOverride / 100 : maxDTIDefault;
  const yourDTI = computeDTI(totalPayment, qualifyingIncome); // fraction (0.43 = 43%) or null
  // ── Refi current-loan math — moved ABOVE the fee section (2026-07-05) so
  //    refiNewLoanAmt exists when points + prepaid interest are computed.
  //    Previously those used the purchase `loan` even in refi mode. ──
  const refiOrigNp = refiOriginalTerm * 12;
  const refiOrigMr = (refiCurrentRate / 100) / 12;
  const refiCurMrEarly = (refiCurrentRate / 100) / 12;
  // On an ARM the note starts at refiArmStartRate and the payment RECASTS at
  // the adjustment: the balance re-amortizes over the remaining term at the
  // new rate. A constant-rate estimate is wrong on both sides of that date —
  // the reason Christo's real UWM file didn't match ("in Abe, it's not
  // calculating correctly").
  const armActive = refiCurrentRateType === "Adjustable" && refiArmStartRate > 0;
  const refiCalcPI = calcPI(refiOriginalAmount, armActive ? refiArmStartRate : refiCurrentRate, refiOriginalTerm);
  // The first payment is due the 1st of the SECOND month after closing — the
  // closing month's interest is prepaid at the table, and payments run in
  // arrears from there (close in January -> first payment March 1, covering
  // February). Counting raw calendar months since closing therefore books one
  // payment that has not been made, and the estimate lands exactly one
  // principal reduction too low.
  //
  // Caught against Christo's own Fay statement (2026-07-28): closed Jan 2026,
  // 7.126% on $1,162,500. Five payments (Mar–Jul) land at $1,157,797.24 — the
  // statement's Outstanding Principal Balance to the cent, with payment 5's
  // split ($951.72 / $6,881.04) matching its transaction line. The old count
  // of six gave $1,156,840, low by exactly one $957 principal payment.
  // The gate. null (every scenario saved before 2026-07-28) reads as "has a
  // statement", so legacy files keep the behaviour they were built with.
  const refiFromStatement = refiHasStatement !== false;
  // Statement figures only count in the branch that has a statement. State is
  // kept, not cleared, so flipping the gate back restores what was typed.
  const stmtBalance = refiFromStatement ? refiCurrentBalance : 0;
  const stmtPayment = refiFromStatement ? refiCurrentPayment : 0;
  const stmtPrin    = refiFromStatement ? refiCurPrinOverride : 0;
  const stmtInt     = refiFromStatement ? refiCurIntOverride : 0;
  const REFI_FIRST_PMT_LAG = 1; // skipped months between closing and payment #1
  const refiMonthsElapsed = (() => {
   if (!refiClosedDate) return 0;
   const cd = new Date(refiClosedDate + "T00:00:00");
   if (isNaN(cd)) return 0;
   const now = new Date();
   const cal = (now.getFullYear() - cd.getFullYear()) * 12 + (now.getMonth() - cd.getMonth());
   return Math.max(0, cal - REFI_FIRST_PMT_LAG);
  })();
  const refiCalcRemainingMonths = Math.max(0, refiOrigNp - refiMonthsElapsed);
  // Months from close to the ARM adjustment (Infinity = never adjusted /
  // fixed loan) — the amortization switches rate & payment at this index.
  // Indexed in PAYMENTS, not calendar months, so it carries the same
  // first-payment lag: payment m is due at close + 1 + REFI_FIRST_PMT_LAG + m.
  const armAdjMonth = (() => {
   if (!armActive || !refiArmAdjustedDate || !refiClosedDate) return Infinity;
   const cd = new Date(refiClosedDate + "T00:00:00");
   const ad = new Date(refiArmAdjustedDate + "T00:00:00");
   if (isNaN(cd) || isNaN(ad)) return Infinity;
   const cal = (ad.getFullYear() - cd.getFullYear()) * 12 + (ad.getMonth() - cd.getMonth());
   return Math.max(0, cal - REFI_FIRST_PMT_LAG - 1);
  })();
  // Extra principal, split by cadence (Christo 2026-07-28). A monthly amount
  // applies every month; a lump sum applies at ONE payment index, because the
  // same $20k in year two and year six leave very different balances. Indexed
  // in payments, so it carries the first-payment lag like armAdjMonth.
  const refiExtraMonthly = refiExtraCadence === "once" ? 0 : (refiExtraPaid || 0);
  const refiExtraLump = refiExtraCadence === "once" ? (refiExtraPaid || 0) : 0;
  const refiLumpMonth = (() => {
   if (refiExtraLump <= 0 || !refiExtraOnceDate || !refiClosedDate) return Infinity;
   const cd = new Date(refiClosedDate + "T00:00:00");
   const ld = new Date(refiExtraOnceDate + "T00:00:00");
   if (isNaN(cd) || isNaN(ld)) return Infinity;
   const cal = (ld.getFullYear() - cd.getFullYear()) * 12 + (ld.getMonth() - cd.getMonth());
   return Math.max(0, cal - REFI_FIRST_PMT_LAG - 1);
  })();
  const armSim = (() => {
   if (refiOriginalAmount <= 0 || refiCalcPI <= 0) return { balance: 0, pi: refiCalcPI };
   let bal = refiOriginalAmount;
   let pi = refiCalcPI;                       // start-rate payment
   let mr = armActive ? (refiArmStartRate / 100) / 12 : refiOrigMr;
   for (let m = 0; m < refiMonthsElapsed && bal > 0; m++) {
    if (m === armAdjMonth) {
     // Recast: remaining balance re-amortized over the remaining term at the
     // adjusted rate (= refiCurrentRate, the rate today).
     const remMonths = Math.max(1, refiOrigNp - m);
     pi = calcPI(bal, refiCurrentRate, remMonths / 12);
     mr = refiCurMrEarly;
    }
    const intPmt = bal * mr;
    bal -= (pi + refiExtraMonthly - intPmt);
    if (m === refiLumpMonth) bal -= refiExtraLump;   // one-time principal drop
   }
   // Adjustment lands exactly this month (loop ran m < elapsed, so index
   // armAdjMonth was never reached) — today's payment is still the recast one.
   if (armAdjMonth !== Infinity && refiMonthsElapsed === armAdjMonth) {
    pi = calcPI(bal, refiCurrentRate, Math.max(1, refiOrigNp - armAdjMonth) / 12);
   }
   return { balance: Math.max(0, bal), pi };
  })();
  const refiCalcBalance = armSim.balance;
  const refiMinBalance = (() => {
   if (refiOriginalAmount <= 0 || refiCalcPI <= 0) return 0;
   let bal = refiOriginalAmount;
   for (let m = 0; m < refiMonthsElapsed && bal > 0; m++) {
    const intPmt = bal * refiOrigMr;
    bal -= (refiCalcPI - intPmt);
   }
   return Math.max(0, bal);
  })();
  // Statement P&I beats every estimate (Christo 7.24): an adjusted ARM's real
  // payment is whatever the servicer says it is — recast math only approximates
  // it. When the LO types the statement's Regular Monthly Payment, that number
  // drives the payoff walk, savings, and the PDF.
  const refiEffPIBaseToday = stmtPayment > 0
   ? stmtPayment
   : refiOriginalAmount > 0 ? (armActive ? armSim.pi : refiCalcPI) : 0;
  // Statement balance is ground truth when the LO has it — the amortized
  // figure assumes minimum payments at a constant rate, which breaks for
  // extra-payers and adjusted ARMs (Christo 2026-07-22).
  const refiEffBalanceToday = stmtBalance > 0
   ? stmtBalance
   : (refiOriginalAmount > 0 && refiClosedDate ? refiCalcBalance : 0);
  // Remaining term, most-trustworthy source first (Christo 2026-07-28):
  //   1. a maturity date printed on the statement — survives modifications and
  //      recasts that the closing-date estimate cannot see;
  //   2. the closing date plus the original term;
  //   3. a manually typed remaining count.
  const refiStatedMaturityMonths = (() => {
   if (refiHasMaturity !== "yes" || !refiMaturityDate) return null;
   const d = new Date(refiMaturityDate + "T00:00:00");
   if (isNaN(d)) return null;
   const now = new Date();
   return Math.max(0, (d.getFullYear() - now.getFullYear()) * 12 + (d.getMonth() - now.getMonth()));
  })();
  const refiEffRemainingToday = refiStatedMaturityMonths != null
   ? refiStatedMaturityMonths
   : (refiClosedDate ? refiCalcRemainingMonths : refiRemainingMonths);
  // The maturity we show: stated when we have it, otherwise projected from the
  // remaining count.
  const refiEffMaturity = (() => {
   const now = new Date();
   if (refiStatedMaturityMonths != null) return new Date(refiMaturityDate + "T00:00:00");
   if (!refiEffRemainingToday) return null;
   return new Date(now.getFullYear(), now.getMonth() + refiEffRemainingToday, 1);
  })();
  // ── ARM "as of" view (Christo 2026-11-24) ──
  // Current period / next adjustment / the one after / one more: the current
  // loan as it would stand on that adjustment date in the worst case (the
  // caps path from lib/armWorstCase.js): that step's rate and recast payment,
  // the balance paid down to it, and the months left. Everything below reads
  // the effective values, so savings, the 3-Point Test and the PDF follow the
  // view; the historical schedule below keeps the real rate.
  const refiArmTodayPath = (isRefi && refiCurrentRateType === "Adjustable" && refiEffPIBaseToday > 0)
   ? armWorstCase({ balance: refiEffBalanceToday, rate: refiCurrentRate, payment: refiEffPIBaseToday, remainingMonths: refiEffRemainingToday, startRate: refiArmStartRate, adjustedDate: refiArmAdjustedDate, caps: refiArmCaps })
   : null;
  const refiArmTodaySteps = refiArmTodayPath ? refiArmTodayPath.steps.slice(0, 3) : [];
  const armViewStep = refiArmView > 0 ? (refiArmTodaySteps[refiArmView - 1] || null) : null;
  const refiCurRateEff = armViewStep ? armViewStep.rate : refiCurrentRate;
  const refiEffBalance = armViewStep
   ? (armViewStep.month > 0 ? refiArmTodayPath.rows[armViewStep.month - 1].bal : refiEffBalanceToday)
   : refiEffBalanceToday;
  const refiEffPIBase = armViewStep ? armViewStep.payment : refiEffPIBaseToday;
  const refiEffRemaining = armViewStep ? Math.max(1, refiEffRemainingToday - armViewStep.month) : refiEffRemainingToday;
  const refiCurMr = (refiCurRateEff / 100) / 12;
  // ── Current-loan amortization schedule (Christo 7.28) ──
  // The estimate box shows one number; this is the walk that produced it, so
  // the LO can reconcile it against the servicer's statement row by row. Same
  // recurrence as armSim (start rate → recast at the adjustment → extra
  // principal every month), just recorded instead of collapsed. Payment #1 is
  // due the 1st of the SECOND month after close (see REFI_FIRST_PMT_LAG), and
  // each row's interest is the month it covers, in arrears.
  const refiCurSchedule = (() => {
   if (refiOriginalAmount <= 0 || refiCalcPI <= 0 || !refiClosedDate) return [];
   const cd = new Date(refiClosedDate + "T00:00:00");
   if (isNaN(cd)) return [];
   const rows = [];
   let bal = refiOriginalAmount;
   let pi = refiCalcPI;
   let mr = armActive ? (refiArmStartRate / 100) / 12 : refiOrigMr;
   for (let m = 0; m < refiOrigNp && bal > 0.005; m++) {
    let recast = false;
    if (m === armAdjMonth) {
     pi = calcPI(bal, refiCurrentRate, Math.max(1, refiOrigNp - m) / 12);
     mr = refiCurMrEarly;
     recast = true;
    }
    const int = bal * mr;
    const prin = Math.min(Math.max(0, pi - int), bal);
    // Monthly extra every month; a lump sum only on the month it landed.
    const wantExtra = refiExtraMonthly + (m === refiLumpMonth ? refiExtraLump : 0);
    const extra = Math.min(wantExtra, Math.max(0, bal - prin));
    bal = Math.max(0, bal - prin - extra);
    const d = new Date(cd.getFullYear(), cd.getMonth() + m + 1 + REFI_FIRST_PMT_LAG, 1);
    rows.push({
     m: m + 1,
     label: d.toLocaleDateString("en-US", { month: "short", year: "2-digit" }),
     pi, int, prin, extra, bal,
     recast,
     isNow: m + 1 === refiMonthsElapsed,      // balance here = the est. balance
     isPast: m + 1 <= refiMonthsElapsed,
    });
   }
   return rows;
  })();
  // Reconciliation: what the schedule says the balance should be right now vs.
  // what the statement says. A statement below the schedule means principal
  // paid ahead; above means the estimate's assumptions are off (missed
  // payments, a rate that moved, a recast we don't know about).
  const refiScheduleNowBal = refiMonthsElapsed > 0
   ? (refiCurSchedule.find(r => r.isNow)?.bal ?? (refiCurSchedule.length ? refiCurSchedule[refiCurSchedule.length - 1].bal : 0))
   : refiOriginalAmount;
  const refiStatementDelta = stmtBalance > 0 && refiCurSchedule.length > 0
   ? stmtBalance - refiScheduleNowBal
   : null;
  // ── Escrow as the statement prints it (Christo 2026-07-28) ──
  // Combined mode carries the servicer's single "Escrow (Taxes and Insurance)"
  // line. That is what they COLLECT — cushion and any shortage spread included
  // — so it drives the CURRENT payment only. It is deliberately never split
  // into tax and insurance: doing so would import someone else's shortage into
  // the new loan's impound, which is built from the assessor's bill and the
  // real premium instead.
  const refiEscrowCombinedMo = refiEscrowMode === "combined"
   ? (refiEscrowCombined || 0) / (refiEscrowCombinedPeriod === "mo" ? 1 : 12)
   : 0;
  const refiEscrowOn = refiCurEscrowTax || refiCurEscrowIns || refiEscrowCombinedMo > 0;
  // With no annual bills, fall back to whichever escrow figure exists — the
  // per-component monthly or, in combined mode, the statement's single line —
  // so the tax/ins split rows never print $0 against a nonzero collection.
  const refiCurEscrowEffective = (refiAnnualTax > 0 || refiAnnualIns > 0) ? (refiAnnualTax + refiAnnualIns) / 12 : (refiCurrentEscrow || refiEscrowCombinedMo);
  const refiCurMonthlyTax = refiAnnualTax > 0 ? refiAnnualTax / 12 : (refiCurEscrowEffective > 0 ? refiCurEscrowEffective * 0.6 : 0);
  const refiCurMonthlyIns = refiAnnualIns > 0 ? refiAnnualIns / 12 : (refiCurEscrowEffective > 0 ? refiCurEscrowEffective * 0.4 : 0);
  // Current-month split, lockable (Christo 7.24). Auto: interest = balance ×
  // rate, principal = payment − interest. A locked cell replaces its auto
  // value, and once ANY cell is locked the effective P&I becomes the SUM of
  // the two — so typing the statement's own Principal + Interest reproduces
  // the statement's payment exactly and drives the payoff walk with it.
  const refiCurIntThisMonth = stmtInt > 0 && !armViewStep ? stmtInt : refiEffBalance * refiCurMr; // statement split = today only
  const refiCurPrinThisMonth = stmtPrin > 0 && !armViewStep ? stmtPrin : Math.max(0, refiEffPIBase - refiCurIntThisMonth);
  const refiEffPI = (!armViewStep && (stmtPrin > 0 || stmtInt > 0))
   ? refiCurPrinThisMonth + refiCurIntThisMonth
   : refiEffPIBase;
  // Per-component escrow: tax and insurance can be impounded independently on
  // each loan (Christo 2026-07-22). Combined mode replaces both with the
  // servicer's single line.
  const refiCurEscrowMo = refiEscrowMode === "combined"
   ? refiEscrowCombinedMo
   : (refiCurEscrowTax ? refiCurMonthlyTax : 0) + (refiCurEscrowIns ? refiCurMonthlyIns : 0);
  const refiCurTotalPmt = refiEffPI + refiCurEscrowMo + refiCurrentMI;
  // ── Comparison basis (Christo 2026-08-14) ──
  // refiCurTotalPmt is the STATEMENT total: in combined mode its escrow is the
  // servicer's COLLECTION line, cushion and shortage spread included. Setting
  // that against the new loan's bills-built escrow printed a "Monthly Payment
  // saved" hundreds above the P&I+MI verdict with nothing in the table rows to
  // account for it (the $733-vs-$471 riddle). Every Current-vs-New comparison
  // prices the current side's taxes and insurance at the same bills the new
  // side uses; the collection figure keeps driving the payment receipt,
  // skipped payments, and net-cash math, where real outlay is the point.
  const refiCurCmpEscrowMo = refiEscrowMode === "combined"
   ? refiCurMonthlyTax + refiCurMonthlyIns
   : refiCurEscrowMo;
  const refiCurCmpTotalPmt = refiEffPI + refiCurCmpEscrowMo + refiCurrentMI;
  // ── The payment receipt (Christo 2026-07-28) ──
  // Mirrors the statement's "Explanation of Amount Due" so the LO reads down
  // one column and down the other. The statement's bolded Regular Monthly
  // Payment is Principal + Interest + Escrow (+ MI), so P&I alone stops being
  // the reconciliation number the moment there is mortgage insurance or an
  // impound. Principal and interest stay itemised because only they amortize.
  const refiPaymentRows = (() => {
   const rows = [
    { label: "Principal", amt: refiCurPrinThisMonth },
    { label: "Interest", amt: refiCurIntThisMonth },
   ];
   if (refiCurrentMI > 0) {
    rows.push({ label: refiCurrentLoanType === "FHA" ? "Mortgage insurance (MIP)" : "Mortgage insurance (PMI)", amt: refiCurrentMI });
   }
   if (refiEscrowMode === "combined") {
    if (refiEscrowCombinedMo > 0) rows.push({ label: "Escrow (taxes and insurance)", amt: refiEscrowCombinedMo });
   } else {
    if (refiCurEscrowTax && refiCurMonthlyTax > 0) rows.push({ label: "Escrow: taxes", amt: refiCurMonthlyTax });
    if (refiCurEscrowIns && refiCurMonthlyIns > 0) rows.push({ label: "Escrow: insurance", amt: refiCurMonthlyIns });
   }
   return rows;
  })();
  const refiPaymentTotal = refiPaymentRows.reduce((t, r) => t + r.amt, 0);
  // ── Remaining term solved from the statement itself ──
  // n = -ln(1 - r*B/P) / ln(1+r). Given the balance, the P&I split and the
  // rate, the term falls out with no original amount and no funded date — so
  // the maturity question is a cross-check, not a fork (Christo 2026-07-28).
  // Penny rounding in the servicer's own figures leaves a fractional
  // remainder (his loan solves to 355.0004); a bare ceil would invent a
  // phantom final payment, so snap to the nearest integer when within 0.02.
  const refiSolvedTerm = (() => {
   if (refiEffBalance <= 0 || refiEffPI <= 0) return null;
   if (refiCurMr <= 0) return Math.ceil(refiEffBalance / refiEffPI);
   const x = 1 - (refiCurMr * refiEffBalance) / refiEffPI;
   if (x <= 0) return null;                 // payment doesn't cover interest
   const raw = -Math.log(x) / Math.log(1 + refiCurMr);
   if (!isFinite(raw) || raw <= 0) return null;
   return Math.abs(raw - Math.round(raw)) < 0.02 ? Math.round(raw) : Math.ceil(raw);
  })();
  const refiSolvedMaturity = (() => {
   if (!refiSolvedTerm) return null;
   const now = new Date();
   return new Date(now.getFullYear(), now.getMonth() + refiSolvedTerm, 1);
  })();
  // ── Junior liens (2nd + 3rd) ──
  // The rate is what earns the question: a new first has to beat the BLENDED
  // cost of every lien, not the first's rate alone.
  const refiSecondBal = refiSecondLien ? (refiSecondBalance || 0) : 0;
  const refiThirdBal = refiSecondLien && refiThirdLien ? (refiThirdBalance || 0) : 0;
  const refiCLTV = refiHomeValue > 0 ? (refiEffBalance + refiSecondBal + refiThirdBal) / refiHomeValue : 0;
  // Blended rate weighs every balance the refi retires — liens AND consumer
  // debts being consolidated. A 24% card balance in the blend is exactly the
  // story a debt-consolidation refi tells: the new rate has to beat the
  // blended cost of everything, not the first's rate alone.
  const refiBlendedRate = ((refiSecondBal > 0 || refiThirdBal > 0 || refiDebtBalTotal > 0) && refiEffBalance > 0)
   ? (refiEffBalance * refiCurRateEff + refiSecondBal * (refiSecondRate || 0) + refiThirdBal * (refiThirdRate || 0)
      + refiPaidDebts.reduce((s, d) => s + (Number(d.balance) || 0) * (Number(d.rate) || 0), 0))
     / (refiEffBalance + refiSecondBal + refiThirdBal + refiDebtBalTotal)
   : refiCurRateEff;
  // A HELOC in its draw period bills interest only; a closed-end second
  // amortizes, but we don't ask its term, so interest-only is the floor.
  // A DEFERRED lien (CalHFA MyHome at 1% simple, ZIP at 0%) bills NOTHING —
  // no monthly payment at all; the balance (plus any accrued simple interest)
  // is due when the loan is paid off, sold, or refinanced (Christo 2026-08-07).
  // The LO can still pin the real payment (override; 0 allowed) on any kind.
  const refiSecondPmtAuto = refiSecondBal > 0 && refiSecondKind !== "deferred"
   ? refiSecondBal * ((refiSecondRate || 0) / 100) / 12 : 0;
  const refiSecondPmt = refiSecondBal > 0 ? (refiSecondPmtOverride ?? refiSecondPmtAuto) : 0;
  const refiThirdPmtAuto = refiThirdBal > 0 && refiThirdKind !== "deferred"
   ? refiThirdBal * ((refiThirdRate || 0) / 100) / 12 : 0;
  const refiThirdPmt = refiThirdBal > 0 ? (refiThirdPmtOverride ?? refiThirdPmtAuto) : 0;
  // ── The honest exit ──
  // PMI cancels off the FIRST lien's LTV, not CLTV, so a second doesn't block
  // it. When they're conventional, still paying MI, and appreciation has them
  // under 80%, the answer is a cancellation request rather than a new loan.
  const refiPmiDropEligible = refiCurrentLoanType === "Conventional"
   && refiCurrentMI > 0 && refiHomeValue > 0 && refiEffBalance > 0
   && (refiEffBalance / refiHomeValue) < 0.80;
  // ── Confidence ──
  // Only things that undermine the NUMBER downgrade it. A modification breaks
  // a reconstruction but a statement balance is still ground truth, so it
  // degrades the estimated flow and not the read one. A prepayment penalty
  // changes the deal's economics, never the balance — it warns without
  // touching confidence.
  const refiUnsure = (() => {
   const u = [];
   if (!refiFromStatement) {
    if (refiEscrowUnsure === "unsure") u.push("whether taxes or insurance are impounded");
    if (refiExtraCadence === "unsure") u.push("whether extra principal was paid");
   }
   if (refiModified === "unsure") u.push("whether the loan was modified");
   if (refiPrepayPenalty === "unsure") u.push("whether there's a prepayment penalty");
   // A deferred lien at 0% (ZIP) or a pinned payment (even $0) means the LO
   // modeled the lien deliberately — it isn't "missing" its rate.
   if (refiSecondLien && refiSecondBal > 0 && !(refiSecondRate > 0) && refiSecondKind !== "deferred" && refiSecondPmtOverride == null) u.push("the rate on the second lien");
   if (refiThirdLien && refiThirdBal > 0 && !(refiThirdRate > 0) && refiThirdKind !== "deferred" && refiThirdPmtOverride == null) u.push("the rate on the third lien");
   return u;
  })();
  const refiHardFlags = (() => {
   const f = [];
   if (refiModified === "yes") {
    f.push(refiFromStatement
     ? "The loan has been modified. The statement balance still stands, but the original terms no longer describe it and seasoning rules may apply."
     : "The loan has been modified. The payment, rate and term all moved, so this reconstructed balance can't be trusted. Get the statement.");
   }
   if (refiPrepayPenalty === "yes") f.push("There's a prepayment penalty. Price it into the breakeven before quoting savings.");
   if (armActive && !refiFromStatement) f.push("Reconstructing an ARM: the balance amortizes at the start rate, then recasts at the adjustment. Treat it as directional until a statement confirms it.");
   return f;
  })();
  const refiBalanceSuspect = !refiFromStatement && (refiModified === "yes" || armActive);
  const refiConfidence = (refiUnsure.length || refiBalanceSuspect)
   ? "verify"
   : (refiFromStatement && stmtBalance > 0) ? "statement" : "estimated";
  const refiCurRemainingIntFlat = (() => { if (!isRefi || refiEffPI <= 0) return 0; let bal = refiEffBalance, total = 0; for (let m = 0; m < refiEffRemaining && bal > 0; m++) { const intPmt = bal * refiCurMr; total += intPmt; bal -= (refiEffPI - intPmt); } return total; })();
  // ARM still adjusting: price the rest of the loan on the worst case its caps
  // allow (lib/armWorstCase.js), not today's rate held flat to maturity.
  const refiArmPath = (isRefi && refiCurrentRateType === "Adjustable" && refiArmCaps?.worstCase !== false && refiEffPI > 0)
   ? (armViewStep
    ? armWorstCase({ balance: refiEffBalance, rate: refiCurRateEff, payment: refiEffPI, remainingMonths: refiEffRemaining, startRate: refiArmStartRate,
      adjustedDate: `${armViewStep.date.getFullYear()}-${String(armViewStep.date.getMonth() + 1).padStart(2, "0")}-01`, caps: { ...refiArmCaps, nextAdj: "" }, now: armViewStep.date })
    : armWorstCase({ balance: refiEffBalance, rate: refiCurrentRate, payment: refiEffPI, remainingMonths: refiEffRemaining, startRate: refiArmStartRate, adjustedDate: refiArmAdjustedDate, caps: refiArmCaps }))
   : null;
  const refiArmWorst = refiArmPath && refiArmPath.steps.length > 0 ? refiArmPath : null;
  const refiCurRemainingInt = refiArmWorst ? refiArmWorst.totalInt : refiCurRemainingIntFlat;
  const refiCurTotalRemaining = refiCurRemainingInt + refiEffBalance;
  const refiCurTotalCostRemaining = refiArmWorst ? refiArmWorst.totalPaid : refiEffPI * refiEffRemaining;
  const refiCurLTV = refiHomeValue > 0 ? refiEffBalance / refiHomeValue : 0;
  // ── Payoff (the UWM-payoff-sheet math) ──
  // Balance + per-diem interest from the paid-through date to the estimated
  // closing date. Interest is paid in arrears (a payment made in month M pays
  // through the end of M-1; per-diem accrues from the 1st of M).
  //
  // Payments made before closing (Christo 2026-07-22, the Abe Diekman case):
  // every month strictly before the closing month is assumed paid (the loan
  // would be 30+ days late otherwise), PLUS the closing-month payment when
  // closing lands after the grace day. Grace day is the 15th, rolled to the
  // next business day if it falls on a weekend. Each assumed payment drops the
  // principal and moves the paid-through date forward, so both the payoff
  // principal AND its accrued-interest days shrink.
  const estCloseDateEarly = new Date(closingYear || new Date().getFullYear(), closingMonth - 1, closingDay);
  // Last payment defaults to the calendar, not a choice (doc 7.23): through
  // the 15th we assume last month's payment was the most recent; past the
  // 15th we assume this month's has been made. An explicit month wins.
  const refiLastPaymentEff = refiLastPaymentDate || (() => {
   const now = new Date();
   const d = new Date(now.getFullYear(), now.getMonth() - (now.getDate() <= 15 ? 1 : 0), 1);
   return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
  })();
  const refiGraceDay = (() => {
   const y = closingYear || new Date().getFullYear();
   const dow = new Date(y, closingMonth - 1, 15).getDay(); // 0 Sun .. 6 Sat
   return dow === 6 ? 17 : dow === 0 ? 16 : 15;            // weekend -> next business day
  })();
  const refiClosingPmtDue = closingDay > refiGraceDay;
  const refiAssumeClosingPmt = refiClosingPmtOverride == null ? refiClosingPmtDue : refiClosingPmtOverride;
  const refiMonthsToClose = (() => {
   if (!refiLastPaymentEff) return 0;
   const pt = new Date(refiLastPaymentEff + "T00:00:00");
   if (isNaN(pt)) return 0;
   const closeM = (closingYear || new Date().getFullYear()) * 12 + (closingMonth - 1);
   return Math.max(0, closeM - (pt.getFullYear() * 12 + pt.getMonth()));
  })();
  // Months strictly before the closing month are always paid; the closing
  // month itself only when assumed.
  const refiPaymentsBeforeClose = Math.max(0, refiMonthsToClose - 1) + (refiMonthsToClose >= 1 && refiAssumeClosingPmt ? 1 : 0);
  const refiPayoff = (() => {
   const bal0 = refiEffBalance;
   if (bal0 <= 0 || !refiLastPaymentEff) {
    return { balance: bal0, perDiem: 0, days: 0, interest: 0, amount: bal0, payments: 0, effLabel: "" };
   }
   const mr = (refiCurRateEff / 100) / 12;
   let bal = bal0;
   for (let i = 0; i < refiPaymentsBeforeClose && bal > 0; i++) {
    const intPart = bal * mr;
    bal = Math.max(0, bal - Math.max(0, refiEffPI - intPart)); // never negative-amortize on an unknown payment
   }
   const pt = new Date(refiLastPaymentEff + "T00:00:00");
   const effMonth = new Date(pt.getFullYear(), pt.getMonth() + refiPaymentsBeforeClose, 1);
   const days = Math.max(0, Math.round((estCloseDateEarly - effMonth) / 86400000));
   const perDiem = bal * (refiCurRateEff / 100) / 365;
   const interest = perDiem * days;
   return { balance: bal, perDiem, days, interest, amount: bal + interest + (Number(refiPayoffFees) || 0), payments: refiPaymentsBeforeClose,
            effLabel: effMonth.toLocaleDateString("en-US", { month: "long", year: "numeric" }) };
  })();
  const refiPayoffBalance = refiPayoff.balance;
  const refiPayoffPerDiem = refiPayoff.perDiem;
  const refiPayoffDays = refiPayoff.days;
  const refiPayoffInterest = refiPayoff.interest;
  const refiPayoffAmount = refiPayoff.amount;
  // ── Second-lien payoff (the Mathias Masem case, 2026-08-04) ──
  // When the plan is "pay off", the new first swallows the second's balance
  // plus its own per-diem to closing — and the savings math gets credit for
  // the payment that disappears. Interest bills in arrears on the second too,
  // so assume it's paid through the 1st of the closing month.
  // NOTE: for a deferred lien, enter the PAYOFF balance (statement balance
  // incl. accrued simple interest — CalHFA MyHome accrues at 1%); the proration
  // below only adds the closing month's days at the stated rate.
  const lienPayoffFor = (plan, bal, ratePct) => {
   if (plan !== "payoff" || bal <= 0) return { perDiem: 0, days: 0, interest: 0, amount: 0 };
   const monthStart = new Date(closingYear || new Date().getFullYear(), closingMonth - 1, 1);
   const days = Math.max(0, Math.round((estCloseDateEarly - monthStart) / 86400000));
   const perDiem = bal * ((ratePct || 0) / 100) / 365;
   const interest = perDiem * days;
   return { perDiem, days, interest, amount: bal + interest };
  };
  const refiSecondPayoff = lienPayoffFor(refiSecondPlan, refiSecondBal, refiSecondRate);
  const refiThirdPayoff = lienPayoffFor(refiThirdPlan, refiThirdBal, refiThirdRate);
  const refiSecondPayoffAmt = refiSecondPayoff.amount;
  const refiThirdPayoffAmt = refiThirdPayoff.amount;
  // The monthly carry each payoff eliminates. Subordinating keeps the payment,
  // so it saves nothing; a deferred lien has no payment to save — but its
  // balance still rolls into the new loan.
  const refiSecondPmtSaved = refiSecondPlan === "payoff" ? refiSecondPmt : 0;
  const refiThirdPmtSaved = refiThirdPlan === "payoff" ? refiThirdPmt : 0;
  const refiLienPmtSaved = refiSecondPmtSaved + refiThirdPmtSaved;
  // What the borrower pays on junior liens today / after the refi (sub liens
  // keep billing; paid-off and deferred ones don't).
  const refiLienPmtCur = refiSecondPmt + refiThirdPmt;
  const refiLienPmtNew = refiLienPmtCur - refiLienPmtSaved;
  const refiLienPayoffBalTotal = (refiSecondPlan === "payoff" ? refiSecondBal : 0) + (refiThirdPlan === "payoff" ? refiThirdBal : 0);
  // What the new loan REPLACES: the first's balance plus every junior lien
  // being paid off. This is the "current loan amount" every comparison should
  // print — first alone makes the new-loan delta look like fresh borrowing
  // when it's really consolidation (Christo 2026-08-04).
  // Secured debt only — the honest numerator for current LTV/equity rows.
  const refiCurSecuredDebt = refiEffBalance + refiLienPayoffBalTotal;
  // Consumer debts being consolidated join the "what the new loan replaces"
  // total (they're unsecured, so they stay OUT of refiCurSecuredDebt/LTV).
  const refiCurTotalDebt = refiCurSecuredDebt + refiDebtBalTotal;
  // "(1st + 2nd + 3rd + Debts)" label for every payoff-labeled surface.
  const refiLienLabel = ["1st", refiSecondPayoffAmt > 0 && "2nd", refiThirdPayoffAmt > 0 && "3rd", refiDebtPayoffTotal > 0 && "Debts"].filter(Boolean).join(" + ");
  // Per-lien display array — every surface (table, PDFs, header) maps this
  // instead of hand-rolling second/third pairs.
  const refiLiens = [
   refiSecondBal > 0 && { pos: "2nd", kind: refiSecondKind, bal: refiSecondBal, rate: refiSecondRate || 0, pmt: refiSecondPmt, pmtAuto: refiSecondPmtAuto, plan: refiSecondPlan, payoffAmt: refiSecondPayoffAmt, payoffInterest: refiSecondPayoff.interest, payoffDays: refiSecondPayoff.days, pmtSaved: refiSecondPmtSaved },
   refiThirdBal > 0 && { pos: "3rd", kind: refiThirdKind, bal: refiThirdBal, rate: refiThirdRate || 0, pmt: refiThirdPmt, pmtAuto: refiThirdPmtAuto, plan: refiThirdPlan, payoffAmt: refiThirdPayoffAmt, payoffInterest: refiThirdPayoff.interest, payoffDays: refiThirdPayoff.days, pmtSaved: refiThirdPmtSaved },
  ].filter(Boolean);
  // Cash-out builds the loan as payoff + consolidated debts + cash in hand —
  // refiCashOut stays "extra cash beyond the debt payoffs".
  const refiAutoLoanAmt = (refiPurpose === "Cash-Out" ? (refiPayoffAmount + refiCashOut + refiDebtPayoffTotal) : refiPayoffAmount) + refiSecondPayoffAmt + refiThirdPayoffAmt;
  const refiNewLoanAmt = refiNewLoanAmtOverride > 0 ? refiNewLoanAmtOverride : refiAutoLoanAmt;
  // Household interest rate — one balance-weighted rate across the mortgage
  // and every debt, today and (on a refi) after the new loan. Debts tab card +
  // refi Loan Comparison row. See lib/householdRate.js for the rules.
  const householdRateInfo = householdRate({
   isRefi, debts, debtFree, reos,
   refi: isRefi ? {
    firstBalance: refiEffBalance, firstRate: refiCurRateEff,
    liens: refiLiens.map(l => ({ pos: l.pos, bal: l.bal, rate: l.rate, kind: l.kind, plan: l.plan })),
    newLoanAmt: refiNewLoanAmt, newRate: rate,
    consolidatedIds: refiPaidDebtIds, cashOut: refiPurpose === "Cash-Out",
   } : null,
  });
  // Which rate sheet this loan prices off. Measures whichever loan actually
  // exists — the new refi loan, or the purchase loan.
  const categoryLoan = isRefi ? refiNewLoanAmt : baseLoan;
  const loanCategory = categoryLoan <= confLimit ? "Conforming" : categoryLoan <= highBalLimit ? "High Balance" : "Jumbo";
  // Loan basis for $-fees that scale with the loan: refi uses the NEW refi
  // loan amount; purchase uses the purchase loan.
  const feeLoanBasis = isRefi ? (refiNewLoanAmt || loan) : loan;
  const ttEntry = getTTForCity(transferTaxCity, salesPrice);
  // Two independent splits — buyer's share of city vs county.
  const cityBuyerShare = transferTaxSplit === "buyer" ? 1.0 : transferTaxSplit === "seller" ? 0.0 : 0.5;
  const countyBuyerShare = transferTaxCountySplit === "buyer" ? 1.0 : transferTaxCountySplit === "seller" ? 0.0 : 0.5;
  // CA Documentary Transfer Tax: $1.10 per $1,000 of sale price, except SF
  // (city-county — its tiers already are the whole tax). Other states 0 for now.
  const countyTTRate = countyTTRateFor(propertyState, transferTaxCity);
  const buyerCityTT = isRefi ? 0 : ttEntry.amount * cityBuyerShare;
  const buyerCountyTT = isRefi ? 0 : (salesPrice / 1000 * countyTTRate) * countyBuyerShare;
  // Custom LO fees roll into their section subtotals.
  const customFeeSum = (sec) => (customFees || []).reduce((t, f) => t + (f.section === sec ? (f.amount || 0) : 0), 0);
  const pointsCost = feeLoanBasis * (discountPts / 100);
  const origCharges = underwritingFee + adminFee + lenderWireFee + pointsCost + originatorComp + customFeeSum('A');
  const hoaCert = (!isRefi && (propType === "Condo" || propType === "Townhouse")) ? 500 : 0;
  const cannotShop = appraisalFee + creditReportFee + floodCertFee + mersFee + processingFee + taxServiceFee + customFeeSum('B');
  // Title Search + Settlement Agent Fee removed from defaults (Christo
  // 2026-07-05) — state vars remain for old saved scenarios but no longer
  // count toward totals or render anywhere.
  const titleEscrowTotal = titleInsurance + escrowFee + courierFee + loanTieInFee + notaryFee + envProtectionLien;
  const canShop = titleEscrowTotal + hoaCert + customFeeSum('C');
  const govCharges = buyerCityTT + buyerCountyTT + recordingFee + customFeeSum('E');
  const buyerCommAmt = buyerPaysComm ? salesPrice * (buyerCommPct / 100) : 0;
  const hoaTransferActual = hoa > 0 ? (hoaTransferFee > 0 ? hoaTransferFee : hoa) : 0;
  const sectionH = (isRefi ? 0 : ownersTitleIns) + (isRefi ? 0 : homeWarranty) + (isRefi ? 0 : hoaTransferActual) + buyerCommAmt + customFeeSum('H');
  const totalClosingCosts = origCharges + cannotShop + canShop + govCharges + sectionH;
  const closeYear = closingYear || new Date().getFullYear();
  const closeDate = new Date(closeYear, closingMonth - 1, closingDay);
  const daysInCloseMonth = new Date(closeYear, closingMonth, 0).getDate();
  const daysToMonthEnd = daysInCloseMonth - closingDay;
  const autoPrepaidDays = daysToMonthEnd + 1;
  const dailyInt = (feeLoanBasis * rate / 100) / 365;
  const prepaidInt = dailyInt * autoPrepaidDays;
  // Prepaid homeowner's insurance.
  // PURCHASE — a new policy always starts at closing: 12 months due. Unchanged.
  // REFI — the trigger is the CLOSING DATE relative to the policy renewal
  // (Christo 2026-07-22, lender-overlay rule of thumb):
  //   ESCROWED insurance + renewal within ~60 days of closing → collect the
  //     next year's premium at closing (Section F) and the escrow account
  //     starts a fresh 12-month cycle.
  //   ESCROWED + renewal outside the window → nothing prepaid; the renewal is
  //     funded through the Section G reserves.
  //   NON-ESCROWED → collect nothing, ever. The borrower pays the carrier
  //     directly; a renewal inside the window is a DOCS CONDITION (proof of
  //     paid-through coverage before docs), not a closing cost.
  // Renewal date = the next anniversary of insEffectiveDate on/after closing.
  const INS_RENEWAL_WINDOW_DAYS = 60;
  const insRenewalDays = (() => {
   if (!isRefi || !insEffectiveDate) return null;
   const effMonth = Number(insEffectiveDate.slice(5, 7));
   if (!effMonth) return null;
   let renewal = new Date(closeDate.getFullYear(), effMonth - 1, 1);
   if (renewal < closeDate) renewal = new Date(closeDate.getFullYear() + 1, effMonth - 1, 1);
   return Math.round((renewal - closeDate) / 86400000);
  })();
  const insRenewalAtClose = isRefi
   ? (insRenewalDays !== null && insRenewalDays <= INS_RENEWAL_WINDOW_DAYS)
   : true;
  // The month escrow pays the premium out (1–12): the existing policy's
  // renewal month on a refi, else null (a new policy renews on its
  // closing-month anniversary). Feeds the escrow calendar.
  const insRenewalMonth = isRefi && insEffectiveDate ? (Number(insEffectiveDate.slice(5, 7)) || null) : null;
  // Docs condition, not a dollar: waived-escrow insurance renewing inside the window.
  const insDocCondition = isRefi && !refiNewEscrowIns && insRenewalAtClose;
  const prepaidIns = isRefi
   ? (refiNewEscrowIns && insRenewalAtClose ? (refiAnnualIns || annualIns) : 0)
   : annualIns;
  const daysToYearEnd = Math.ceil((new Date(closeDate.getFullYear(), 11, 31) - closeDate) / (1000 * 60 * 60 * 24));
  const sellerProration = 0;
  // Section F now includes: prepaid interest + 12mo insurance + property tax installment
  // − sellers prorated tax credit (stored as positive, applied as negative).
  // Old single "Property Taxes" row in Section F was display-only (already counted in
  // initialEscrow / Section G), so removing it doesn't affect totals.
  const totalPrepaids = prepaidInt + prepaidIns + propertyTaxesInstallment - sellersProratedTaxCredit;
  const closeMonth = closingMonth;
  const escrowTaxMonths = (closeMonth >= 3 && closeMonth <= 9) ? closeMonth : 7;
  const escrowInsMonths = 3;
  // Section G reserves, per component. Refi uses the refi-side monthly
  // figures (the purchase-shaped monthlyTax/ins are wrong there) and each
  // component only funds reserves when the NEW loan escrows it.
  const refiEscrowTaxMo = refiAnnualTax > 0 ? refiAnnualTax / 12 : monthlyTax;
  const refiEscrowInsMo = refiAnnualIns > 0 ? refiAnnualIns / 12 : ins;
  const initialEscrow = isRefi
   ? (refiNewEscrowTax ? refiEscrowTaxMo * escrowTaxMonths : 0) + (refiNewEscrowIns ? refiEscrowInsMo * escrowInsMonths : 0)
   : (purchEscTax ? monthlyTax * escrowTaxMonths : 0) + (purchEscIns ? ins * escrowInsMonths : 0);
  const totalPrepaidExp = totalPrepaids + initialEscrow;
  // EMD: a % of price, only credited toward cash-to-close once it's actually been paid to escrow.
  const emdAmt = isRefi ? 0 : (!emdLocked && emdFlat > 0 ? emdFlat : salesPrice * (emdPct / 100));
  const emdCredit = (!isRefi && emdPaid) ? emdAmt : 0;
  const totalCredits = (isRefi ? lenderCredit : (sellerCredit + realtorCredit + emdCredit + lenderCredit)) + customFeeSum('CR');
  // Fix & Flip: the interest reserve the lender holds comes in at closing, and a
  // flip refinance's cash out goes back to the investor (lib/flip.js cashAdj).
  const cashToClose = (isRefi ? 0 : dp) + totalClosingCosts + totalPrepaidExp + payoffAtClosing - totalCredits + (flipSize ? flipSize.cashAdj : 0);
  const ficoMin = loanType === "FHA" ? 580 : loanType === "Jumbo" ? 700 : loanType === "VA" ? 580
   : loanType === "DSCR" ? DSCR_RULES.minFico : aioOn ? AIO_RULES.minFico : flipOn ? FLIP_MIN_FICO : loanType === "Asset Qualifier" ? AQ_MIN_FICO : loanType === "HELOC" ? HELOC_RULES.minFico : 620;
  const ficoCheck = creditScore > 0 ? (creditScore >= ficoMin ? "Good!" : "Too Low") : "—";
  // 3% down conventional — two Fannie Mae paths, both 1-unit primary purchase
  // on a conforming (NOT high-balance) loan (Christo 2026-09-24):
  //   • Standard 97% LTV: a first-time buyer. No income limit.
  //   • HomeReady: anyone whose QUALIFYING income ≤ 80% of the county AMI.
  //     Only the income used to qualify counts, so leaving bonus / RSUs out
  //     can bring a borrower under the limit.
  // FHFA's figure for the county (data/countyAmi.js). A county split between
  // two income areas has none: there it depends on the address.
  const countyAmi = getCountyAmi(propertyState, propertyCounty);
  const amiAnnual = countyAmi.ami;
  const homeReadyLimit = Math.round(amiAnnual * 0.8);
  // Qualifying income, not monthlyIncome: REO / subject rental used to
  // qualify counts toward the AMI limit too.
  const qualifyingAnnual = qualifyingIncome * 12;
  const homeReadyIncomeOk = homeReadyLimit > 0 && qualifyingAnnual > 0 && qualifyingAnnual <= homeReadyLimit;
  // A second income line, for first-time buyers only (Chris 2026-12-02):
  // Fannie and Freddie waive their upfront pricing fees (LLPAs) when
  // qualifying income is at or under 100% of the median, or 120% in a
  // high-cost county (one whose loan limit is above the baseline). Alaska,
  // Hawaii, Guam and the Virgin Islands stay at 100%. It is a pricing break,
  // not the 3% down rule: a first-time buyer has no income limit for 3% down.
  const amiCountyLimits = getCountyLimits(propertyState, propertyCounty, 1);
  const amiHighCost = !!String(propertyCounty || "").trim() && amiCountyLimits.isHighCost && !["AK", "HI", "GU", "VI"].includes(amiCountyLimits.state);
  const fthbAmiPct = amiHighCost ? 120 : 100;
  const fthbAmiLimit = Math.round(amiAnnual * fthbAmiPct / 100);
  // 97% LTV is 1-unit only; 2–4 units need 5%+.
  const threePctEligible = !isRefi && loanPurpose === "Purchase Primary" && loanCategory === "Conforming" && units === 1;
  const threePctPath = !threePctEligible ? null : firstTimeBuyer ? "fthb" : homeReadyIncomeOk ? "homeready" : null;
  // DSCR purchases top out at 80% LTV; the most generous asset program (UHM)
  // and a 1st + HELOC both reach 90% CLTV.
  // Fix & Flip: the deal sets the down payment, so there is no minimum to miss.
  const minDPpct = flipOn ? 0 : aioOn ? 100 - aioMaxLtv(loanPurpose === "Purchase Investment", creditScore) : loanType === "VA" ? 0 : loanType === "FHA" ? 3.5 : loanType === "Jumbo" ? 20
   : loanType === "DSCR" ? Math.round((1 - DSCR_RULES.maxLtvPurchase) * 100)
   : loanType === "Asset Qualifier" || loanType === "HELOC" ? 10
   : threePctPath ? 3 : 5;
  const recDPpct = minDPpct;
  const dpWarning = downPct < minDPpct ? "fail" : null;
  const dtiCheck = qualifyingIncome > 0 && yourDTI !== null ? (yourDTI <= maxDTI ? "Good!" : "Too High") : "—";
  const cashCheck = totalForClosing > 0 ? (totalForClosing >= cashToClose ? "Good!" : "Short") : "—";
  // Asset Qualifier reserves are built into each program's own test.
  const reserveMonths = flipOn ? normalizeFlip(flip).reserveMonths : loanType === "Jumbo" ? 12 : loanType === "DSCR" ? DSCR_RULES.reserveMonths : loanType === "Asset Qualifier" ? 0 : (isRefi ? 0 : 3);
  // Fix & Flip: months of interest plus the rehab contingency (lib/flip.js).
  const flipCashNeed = flipSize ? flipCash({ sizing: flipSize, flip, monthlyInterest: pi, cashToClose }) : null;
  const reservesReq = flipOn ? (flipCashNeed ? flipCashNeed.reserve + flipCashNeed.contingency : 0) : totalPayment * reserveMonths;
  const resCheck = totalReserves > 0 ? (totalReserves >= reservesReq ? "Good!" : "Short") : "—";
  // Tax base: qualifying income WITHOUT the subject property's 75% rent. That
  // 75% is a DTI convention; the rental's real tax effect comes in once, at
  // its actual Schedule E net, via computeRentalTaxEffect below (2026-10-27).
  const qualYearlyInc = annualIncome - multiUnitRentalIncome * 12;
  // LO/borrower can replace it with their actual income for the tax estimate
  // only (Tax tab, Filing Status). DTI keeps qualifying income.
  const taxIncomeOverridden = Number(taxIncomeOverride) > 0;
  const yearlyInc = taxIncomeOverridden ? Number(taxIncomeOverride) : qualYearlyInc;
  // Tax-savings engine extracted to lib/finance.js (audit M-1) — year-1 estimate.
  const {
   fedStdDeduction, stStdDeduction, fedPropTax, saltCap, mortIntDeductLimit,
   totalMortInt, deductibleLoanPct, fedMortInt, fedItemized, stateMortInt, stateItemized,
   schedATax, schedAMortInt,
   fedTaxBefore, fedTaxAfter, fedSavings, stateTaxBefore, stateTaxAfter, stateSavings,
   totalTaxSavings, fedDelta, fedItemizes, stateDelta, stateItemizes,
   fedWaterfall, stWaterfall, fedTopRate, stTopRate, combinedTopRate,
   fedTaxableBeforeDelta, stTaxableBeforeDelta,
   stateIncomeTax, fedStateIncomeTax, saltUncapped, fedSalt, fedDeductionBefore, fedDeductionAfter,
   propTaxFedValue, propTaxFedValueMonthly, stMortIntLimit, stateDeductibleLoanPct, stateTaxYear,
  } = computeTaxSavings({ yearlyInc, married, taxState, yearlyTax, loan, rate, schedAShare: personalUseShare });
  const monthlyTaxSavings = totalTaxSavings / 12;
  // ── Net-payment ladder — SINGLE SOURCE OF TRUTH ──
  // Rendered by components/NetPaymentLadder.jsx in two places (the Advanced
  // disclosure under Payment Breakdown, and the bottom of Tax Savings). Never
  // re-derive these terms in a content file — that's how the top and bottom of
  // the app drifted apart before (Christo 2026-07-21).
  //
  // Rent enters the ladder at FULL gross (Christo 2026-07-21). The 75% factor
  // is a lender underwriting convention for DTI, not a real expense — the
  // borrower actually collects the whole rent, so a cash-flow ladder that
  // showed 75% would understate reality. DTI keeps using subjectRent75 above;
  // these two intentionally differ and the ladder says so on its face.
  const ladderRentCredit = (isInvestment || isRentalPrimary) ? (Number(subjectRentalIncome) || 0) : 0;
  const netPayment = housingPayment - ladderRentCredit;
  const monthlyPrinReduction = pi - (loan * mr);
  const monthlyAppreciation = salesPrice * (appreciationRate / 100) / 12;
  // ── Schedule E (Investment Property) Pro Forma ──
  const schedEGrossRent = subjectRentalIncome * 12;
  const schedEVacancy = Math.round(schedEGrossRent * (schedEVacancyPct / 100));
  const schedEGrossIncome = schedEGrossRent - schedEVacancy;
  // ── Depreciable basis ──
  // Land is never depreciable, so only the improvement portion counts. The
  // allocation comes from the assessor's own land/improvement split on the tax
  // bill — the ratio is applied to the PURCHASE PRICE (what was actually paid),
  // which is the standard method; the assessed dollars themselves are usually
  // far off market and are only used to derive the percentage. With nothing
  // entered we fall back to 50/50 rather than guessing at the property.
  const assessedTotal = (Number(assessedLand) || 0) + (Number(assessedImprovements) || 0);
  const improvementPct = assessedTotal > 0 ? (Number(assessedImprovements) || 0) / assessedTotal : 0.5;
  const depreciableBasis = salesPrice * improvementPct * rentalShare;
  const schedEDepreciation = Math.round(depreciableBasis / 27.5); // straight line, 27.5 yr
  const schedEMgmt = Math.round(schedEGrossIncome * (schedEMgmtPct / 100));
  const yearlyMortInt = totalMortInt;
  const yearlyIns = ins * 12;
  // Every carrying cost is apportioned: only the rented share of tax, insurance,
  // HOA, MI and interest is a Schedule E expense. The rest went to Schedule A
  // above (via schedAShare), so nothing is deducted twice.
  const schedETax = yearlyTax * rentalShare;
  const schedEIns = yearlyIns * rentalShare;
  const schedEHoa = hoa * 12 * rentalShare;
  const schedEMI = monthlyMI * 12 * rentalShare;
  const schedEInterest = yearlyMortInt * rentalShare;
  const schedECashExpenses = schedETax + schedEIns + schedEHoa + schedEMI + schedEMgmt;
  const schedETotalExpenses = schedECashExpenses + schedEInterest + schedEDepreciation;
  const schedENetIncome = schedEGrossIncome - schedETotalExpenses;
  // Cash flow charges only the rented share of debt service, to stay consistent
  // with the apportioned expenses above.
  const schedECashFlow = schedEGrossIncome - schedECashExpenses - (pi * 12 * rentalShare);
  // ── §469 passive activity loss limitation ──
  // Rental activity is passive by default. The $25,000 special allowance
  // (§469(i)) requires active participation and PHASES OUT starting at $100K
  // MAGI — 50¢ per dollar — reaching zero at $150K. The app previously implied
  // a clean "under $150K gets $25K" rule, which overstates the benefit for
  // anyone in the phase-out band and badly overstates it above $150K, where the
  // allowance is zero and the loss simply suspends (Christo 2026-07-21).
  //
  // NOTE: paMagi is an APPROXIMATION. True MAGI for this test has add-backs and
  // is computed before the passive loss itself; yearlyInc is qualifying income
  // annualized. Close enough to drive the phase-out, not close enough to
  // present as a tax figure — the UI labels it as an estimate.
  const paMagi = yearlyInc;
  const schedELoss = Math.max(0, -schedENetIncome);
  // Formula lives in lib/finance.js per that file's own rule — every money
  // formula belongs there, where it's pure and unit-tested.
  const {
   allowance: paAllowance, deductibleNow: paDeductibleNow, suspended: paSuspended,
   phaseOutStart: paPhaseOutStart, phaseOutEnd: paPhaseOutEnd, maxAllowance: paMaxAllowance,
  } = computePassiveLossAllowance({ magi: paMagi, loss: schedELoss, married });
  // ── Rented side's tax effect (owner-occupied 2–4 unit or ADU) ──
  // Schedule A above covers only the occupied share. The rented share's net
  // Schedule E result also moves the owner's tax: a profit is taxed, a loss
  // saves tax up to what §469 lets them deduct this year (suspended losses
  // carry forward and are excluded). Investment purchases stay out: their
  // tax story is the Schedule E pro forma, not this ladder.
  const schedETaxableNow = isRentalPrimary && rentalShare > 0
   ? (schedENetIncome >= 0 ? schedENetIncome : -paDeductibleNow) : 0;
  const { rentalTaxEffect, fedEffect: rentalFedEffect, stateEffect: rentalStateEffect } = computeRentalTaxEffect({
   yearlyInc, married, taxState, yearlyTax, loan, rate, schedAShare: personalUseShare, schedEIncome: schedETaxableNow,
  });
  // Investment deductions run through Schedule E, not the itemized
  // primary-residence model computeTaxSavings uses — so no tax row there.
  // A rental primary nets both schedules into one Year-1 figure.
  const ladderTaxSavings = isInvestment ? 0 : monthlyTaxSavings + rentalTaxEffect / 12;
  const afterTaxPayment = netPayment - ladderTaxSavings;
  const adjustedHousingExpense = afterTaxPayment - monthlyPrinReduction;
  const netPostSaleExpense = adjustedHousingExpense - monthlyAppreciation;
  const refiNewMr = mr;
  const refiNewPi = aioOn ? refiNewLoanAmt * rate / 1200 : calcPI(refiNewLoanAmt, rate, term);
  // Bill-first: the county reassessed at their purchase, so the actual annual
  // bill / 12 is the truth. refiTaxAssessedMode (bought in the last year — not
  // reassessed yet) falls back to the purchase-style estimate.
  const refiNewMonthlyTax = (!refiTaxAssessedMode && refiAnnualTax > 0) ? refiAnnualTax / 12 : yearlyTax / 12;
  const refiNewMonthlyIns = refiAnnualIns > 0 ? refiAnnualIns / 12 : (salesPrice * 0.0035 / 12);
  const refiNewEscrow = refiNewMonthlyTax + refiNewMonthlyIns;
  // MI on a refi must price off the ACTUAL new loan and its LTV — monthlyMI
  // upstream is charged on the purchase-shaped baseLoan (homeValue×(1−downPct)),
  // meaningless here (same root cause as the auto-Jumbo bug). The old code only
  // zeroed it at ≤80% LTV and otherwise kept the wrong basis. Rate precedence
  // matches the purchase path: unlocked custom rate → LO chart override →
  // Radian matrix / HUD schedule.
  const refiMiRate = (() => {
   if (refiHomeValue <= 0 || refiNewLoanAmt <= 0) return 0;
   const rLtv = refiNewLoanAmt / refiHomeValue;
   if (loanType === "Conventional") {
    if (rLtv <= 0.80) return 0;
    const bktPct = rLtv * 100;
    const bkt = bktPct > 95 ? 97 : bktPct > 90 ? 95 : bktPct > 85 ? 90 : 85;
    const chart = pmiChartOverrides && pmiChartOverrides[bkt] > 0 ? pmiChartOverrides[bkt] / 100 : 0;
    const auto = chart || pmiCardRate(rLtv);
    return (!pmiRateLocked && pmiRateOverride > 0) ? pmiRateOverride / 100 : auto;
   }
   if (loanType === "FHA") return getFHAMipRate(refiNewLoanAmt, rLtv);
   if (loanType === "USDA") return 0.0035;
   return 0; // VA / Jumbo carry no monthly MI
  })();
  const refiNewMI = refiHomeValue <= 0 ? monthlyMI : (refiNewLoanAmt * refiMiRate) / 12;
  const refiNewEscrowPortion = (refiNewEscrowTax ? refiNewMonthlyTax : 0) + (refiNewEscrowIns ? refiNewMonthlyIns : 0);
  const refiNewTotalPmt = refiNewPi + refiNewEscrowPortion + refiNewMI;
  const refiNewIntThisMonth = refiNewLoanAmt * refiNewMr;
  const refiNewPrinThisMonth = refiNewPi - refiNewIntThisMonth;
  const refiNewTotalInt = (() => { if (refiNewPi <= 0) return 0; let bal = refiNewLoanAmt, total = 0; for (let m = 0; m < np && bal > 0; m++) { const intPmt = bal * refiNewMr; total += intPmt; bal -= (refiNewPi - intPmt); } return total; })();
  const refiNewTotalCost = refiNewPi * np + totalClosingCosts;
  const refiNewLTV = refiHomeValue > 0 ? refiNewLoanAmt / refiHomeValue : 0;
  // A paid-off second's payment is part of what the borrower stops paying, so
  // it joins the "current" side of every savings comparison (2026-08-04).
  const refiMonthlySavings = isRefi ? ((refiEffPI + refiLienPmtSaved + refiDebtPmtSaved) - refiNewPi) : 0;
  // Savings the borrower actually keeps: P&I + MI delta. Taxes, insurance and
  // HOA carry over unchanged on a refi, so they cancel out of the comparison
  // (doc 7.23) — and the number no longer swings with the escrow toggles.
  // Consolidated debts' retired payments join the current side, same as
  // paid-off liens — that's the whole consolidation story.
  const refiPiMiSavings = isRefi ? ((refiEffPI + (Number(refiCurrentMI) || 0) + refiLienPmtSaved + refiDebtPmtSaved) - (refiNewPi + refiNewMI)) : 0;
  // Bills basis on the current side (see refiCurCmpTotalPmt) so this equals
  // refiPiMiSavings whenever taxes/insurance genuinely carry over unchanged.
  const refiMonthlyTotalSavings = isRefi ? ((refiCurCmpTotalPmt + refiLienPmtSaved + refiDebtPmtSaved) - refiNewTotalPmt) : 0;
  const refiIntSavings = refiCurRemainingInt - refiNewTotalInt;
  const refiBreakevenMonths = refiPiMiSavings > 0 ? Math.ceil(totalClosingCosts / refiPiMiSavings) : 0;
  // ── Net Cash Out ──
  const refiNetNewLoan = refiNewLoanAmt;
  const refiNetClosingCosts = totalClosingCosts;
  const refiNetPrepaids = totalPrepaidExp;
  const refiNetPayoff = refiPayoffAmount + refiSecondPayoffAmt + refiThirdPayoffAmt + refiDebtPayoffTotal;
  // Credits (lender credit + custom CR lines) belong in here too. Leaving them
  // out made this disagree with the Cash to Close Summary card, which nets
  // totalCredits, by exactly the credit (CMG test file: $30,712 vs $43,189).
  const refiNetCredits = totalCredits;
  const refiEstCashOut = refiNetNewLoan - refiNetClosingCosts - refiNetPrepaids - refiNetPayoff + refiNetCredits;
  // The skipped months skip the WHOLE outlay: when the second (or a
  // consolidated consumer debt) is being paid off at closing, its carry
  // stops too (Christo 2026-08-05).
  const refiSkipPmtAmt = (refiCurTotalPmt + refiLienPmtSaved + refiDebtPmtSaved) * (refiSkipMonths || 0);
  const refiEscrowRefund = refiEscrowBalance || 0;
  const refiNetCashInHand = refiEstCashOut + refiSkipPmtAmt + refiEscrowRefund;
  // ── Cost of Waiting Matrix ──
  const refiCostOfWaiting = (() => {
   if (!isRefi || refiPiMiSavings <= 0) return [];
   const waitYears = [1, 2, 3, 4];
   const rateDrops = [0.125, 0.25, 0.5, 1.0];
   return rateDrops.map(drop => {
    const futureRate = (rate || 0) - drop;
    const futureMr = futureRate > 0 ? (futureRate / 100) / 12 : 0;
    const futurePi = calcPI(refiNewLoanAmt, futureRate, term);
    const futureSavings = refiNewPi - futurePi;
    return {
     drop,
     years: waitYears.map(y => {
      const lostSavings = refiPiMiSavings * y * 12;
      const breakeven = futureSavings > 0 ? Math.ceil(lostSavings / futureSavings) : 999;
      return { lostSavings, breakeven };
     })
    };
   });
  })();
  const refiLifetimeSavings = refiCurTotalCostRemaining - refiNewTotalCost;
  const refiAmortCompare = (() => {
   if (!isRefi || refiNewPi <= 0) return [];
   let curBal = refiEffBalance, newBal = refiNewLoanAmt;
   let curIntYr = 0, newIntYr = 0, curPrinYr = 0, newPrinYr = 0;
   const rows = []; const maxMonths = Math.max(refiEffRemaining, np);
   for (let m = 1; m <= maxMonths; m++) {
    if (refiArmWorst) { const row = refiArmWorst.rows[m - 1]; if (row) { curIntYr += row.int; curPrinYr += row.prin; curBal = row.bal; } else curBal = 0; }
    else if (curBal > 0) { const ci = curBal * refiCurMr; const cp = Math.min(refiEffPI - ci, curBal); curIntYr += ci; curPrinYr += cp; curBal -= cp; }
    if (newBal > 0) { const ni = newBal * refiNewMr; const nprin = Math.min(refiNewPi - ni, newBal); newIntYr += ni; newPrinYr += nprin; newBal -= nprin; }
    if (m % 12 === 0 || m === maxMonths) {
     rows.push({ year: Math.ceil(m / 12), curBal: Math.max(0, curBal), newBal: Math.max(0, newBal), curInt: curIntYr, newInt: newIntYr, curPrin: curPrinYr, newPrin: newPrinYr });
     curIntYr = 0; newIntYr = 0; curPrinYr = 0; newPrinYr = 0;
    }
   }
   return rows;
  })();
  const refiRateDrop = refiCurRateEff - (rate || 0);
  const refiTest1Pass = isRefi && refiCurRateEff > 0 ? refiRateDrop >= 0.50 : null;
  const refiTest2Pass = isRefi && refiBreakevenMonths > 0 ? refiBreakevenMonths <= 24 : isRefi && refiMonthlySavings <= 0 ? false : null;
  const refiAccelPayoff = (() => {
   if (!isRefi || refiNewPi <= 0 || refiMonthlySavings <= 0) return { newPayoffMos: 0, curPayoffMos: refiEffRemaining, yearsFaster: 0 };
   let curBal = refiEffBalance, curMos = 0;
   while (curBal > 0.01 && curMos < 600) { const ci = curBal * refiCurMr; curBal -= (refiEffPI - ci); curMos++; }
   let newBal = refiNewLoanAmt, newMos = 0;
   const extraPrin = refiMonthlySavings;
   while (newBal > 0.01 && newMos < 600) { const ni = newBal * refiNewMr; const totalPmt = refiNewPi + extraPrin; newBal -= (totalPmt - ni); newMos++; }
   const yearsFaster = (curMos - newMos) / 12;
   return { newPayoffMos: newMos, curPayoffMos: curMos, yearsFaster };
  })();
  const refiTest3Pass = isRefi && refiAccelPayoff.yearsFaster > 0 ? refiAccelPayoff.yearsFaster >= 1 : isRefi && refiMonthlySavings > 0 ? false : null;
  const refiTestScore = [refiTest1Pass, refiTest2Pass, refiTest3Pass].filter(t => t === true).length;
  const reoTotalValue = reos.reduce((s, r) => s + (Number(r.value) || 0), 0);
  const reoTotalDebt = reos.reduce((s, r) => s + (Number(r.mortgageBalance) || 0), 0);
  const reoTotalEquity = reoTotalValue - reoTotalDebt;
  const reoTotalPayments = reos.reduce((s, r) => s + (Number(r.payment) || 0), 0);
  const reoTotalIncome = reos.reduce((s, r) => s + (Number(r.rentalIncome) || 0), 0);
  const reoNetCashFlow = reoTotalIncome - reoTotalPayments;
  const sellTTEntry = getTTForCity(sellTransferTaxCity, sellPrice);
  const sellIsSF = sellTTEntry.sfSeller === true;
  const sellCityTT = sellTTEntry.amount;
  const sellCountyTT = sellPrice / 1000 * (sellIsSF ? 0 : 1.1); // SF tiers already include the county piece
  const sellCityTTShare = sellIsSF ? sellCityTT : sellCityTT * 0.5; // the seller pays half of a non-SF city tax
  const sellTotalTT = sellCountyTT + sellCityTTShare;
  const sellCommAmt = sellPrice * (sellCommission / 100);
  const sellFixedFees = 525;
  const sellTotalCosts = sellCommAmt + sellTotalTT + sellEscrow + sellTitle + sellOther + sellSellerCredit + sellFixedFees;
  const sellNetProceeds = sellPrice - sellMortgagePayoff - sellTotalCosts - sellProration;
  const sellAdjBasis = sellCostBasis + sellImprovements;
  const sellGrossGain = sellPrice - sellAdjBasis - sellTotalCosts;
  const sellExclusionLimit = (sellPrimaryRes && sellYearsOwned >= 2) ? (married === "MFJ" ? 500000 : 250000) : 0;
  const sellTaxableGain = Math.max(0, sellGrossGain - sellExclusionLimit);
  const sellIsLongTerm = sellYearsOwned > 1; // IRC 1222: long-term means held MORE than one year; exactly 1 yr is short-term
  const sellFedGainTax = sellIsLongTerm ? longTermGainFedTax(sellTaxableGain, annualIncome, married) : shortTermGainFedTax(sellTaxableGain, annualIncome, married);
  const fedLTCGRate = sellIsLongTerm && sellTaxableGain > 0 ? sellFedGainTax / sellTaxableGain : null; // average: one gain can span brackets
  const sellNIIT = gainNIIT(sellTaxableGain, annualIncome, married);
  const sellFedCapGainsTax = sellFedGainTax + sellNIIT;
  const sellStateSale = { longTerm: sellIsLongTerm, acquiredYear: new Date().getFullYear() - sellYearsOwned };
  const sellStateCapGainsTax = stateGainTax(sellTaxableGain, annualIncome, taxState, married, sellStateSale);
  const sellStateGainNote = stateGainBreakNote(sellTaxableGain, annualIncome, taxState, married, sellStateSale);
  const sellStateCapGainsRate = sellTaxableGain > 0 ? sellStateCapGainsTax / sellTaxableGain : 0; // average: one gain can span brackets
  const sellTotalCapGainsTax = sellFedCapGainsTax + sellStateCapGainsTax;
  const sellNetAfterTax = sellNetProceeds - sellTotalCapGainsTax;
  // ── Net sale proceeds available as an asset toward the new purchase ──
  // When "Selling a Property" is on, the after-tax net proceeds become liquid cash the buyer
  // can apply to closing. We surface it as a read-only asset row and fold it into the asset
  // totals + cash check (fully allocated to closing → adds nothing to reserves).
  // A home that sells AFTER closing brings nothing to the closing table: its
  // proceeds go to the new loan later (lib/afterSale.js), so they are not an
  // asset here. Counting them in both places would spend the money twice.
  const saleAfterOk = hasSellProperty && !isRefi && saleAfterApplies(loanType) && !piggyHeloc;
  const sellsAfterClosing = saleAfterOk && saleAfter.when === "after";
  const saleProceedsAsset = (hasSellProperty && sellNetAfterTax > 0 && !sellsAfterClosing) ? Math.round(sellNetAfterTax) : 0;
  const afterSaleView = sellsAfterClosing ? afterSale({
   loan, rate, termYears: term, pi, other: monthlyTax + ins + hoa, mi: monthlyMI, loanType, value: salesPrice,
   net: sellNetAfterTax, marketRate: liveRates ? liveRateFor(liveRates, loanType, term) : null, saleAfter,
   oldPayment: oldHomePayment(sellLinkedReoId ? reos.find(r => String(r.id) === String(sellLinkedReoId)) : null, debts),
  }) : null;
  const totalAssetValueAll = totalAssetValue + saleProceedsAsset;
  const totalForClosingAll = totalForClosing + saleProceedsAsset;
  const cashCheckAll = totalForClosingAll > 0 ? (totalForClosingAll >= cashToClose ? "Good!" : "Short") : "—";
  // ── DSCR / Asset Qualifier / standalone HELOC (lib/nonQm.js) ──
  // DSCR and Asset Qualifier replace the DTI test outright; the "DTI" pillar
  // carries their verdict instead (calc.qualMethod says which).
  const qualMethod = loanType === "DSCR" ? "dscr" : loanType === "Asset Qualifier" ? "assets" : flipOn ? "flip" : "dti";
  const refiNewPitia = refiNewPi + refiNewMonthlyTax + refiNewMonthlyIns + refiNewMI + hoa;
  // Full PITIA whatever the escrow toggles say — DSCR divides rent by it.
  const dscr = qualMethod === "dscr" ? computeDscr({ rent: subjectRentalIncome, pitia: isRefi ? refiNewPitia : housingPayment }) : null;
  const aqResults = qualMethod === "assets" ? evaluateAssetPrograms({
   assets, extraDeposit: saleProceedsAsset,
   borrowerAge: nonQm.borrowerAge, householdSize: nonQm.householdSize, dependents: nonQm.dependents, otherFinancedHomes: nonQm.otherFinancedHomes,
   cashToClose: isRefi ? 0 : cashToClose, loanAmount: isRefi ? refiNewLoanAmt : baseLoan, termMonths: term * 12,
   ltv: isRefi ? refiNewLTV : ltv, fico: creditScore,
   // Refi occupancy is primary-only today.
   isPrimary: isRefi || loanPurpose === "Purchase Primary", units, isCashOut: !!isRefi && refiPurpose === "Cash-Out",
   housingPayment: isRefi ? refiNewPitia : housingPayment,
   otherMonthlyDebts: totalMonthlyDebts, reoMonthlyDebt: reoNegativeDebt, otherIncome: qualifyingIncome,
   otherMortgageBalances: reoTotalDebt,
   otherDebtBalances: reoTotalDebt + qualifyingDebts.filter(d => d.type !== "Mortgage" && d.type !== "HELOC").reduce((s, d) => s + (Number(d.balance) || 0), 0),
   agencyLoanLimit: highBalLimit,
  }) : null;
  const aqSummary = aqResults ? summarizeAssetPrograms(aqResults) : null;
  // Standalone HELOC: the current first stays, so DTI carries its full PITI
  // plus the HELOC's qualifying payment (interest-only on the whole line).
  const standaloneLine = helocStandalone ? computeStandaloneLine({ homeValue: refiHomeValue, firstBalance: refiEffBalance, requested: nonQm.helocLine }) : null;
  const helocDrawSet = nonQm.helocDraw !== null && nonQm.helocDraw !== undefined && nonQm.helocDraw !== "";
  const standaloneHeloc = standaloneLine ? computeHelocPayments({ line: standaloneLine.line, drawn: helocDrawSet ? Number(nonQm.helocDraw) : standaloneLine.line, rate: helocRate }) : null;
  const standaloneFirstPiti = helocStandalone ? refiEffPI + refiCurMonthlyTax + refiCurMonthlyIns + (Number(refiCurrentMI) || 0) + hoa : 0;
  const standaloneTotalPayment = helocStandalone ? standaloneFirstPiti + standaloneHeloc.qualifyingPayment + totalMonthlyDebts + reoNegativeDebt : 0;
  const finalTotalPayment = helocStandalone ? standaloneTotalPayment : totalPayment;
  const finalYourDTI = helocStandalone ? computeDTI(standaloneTotalPayment, qualifyingIncome) : yourDTI;
  // The Leverage pillar: the loan sits inside every limit (lib/flip.js).
  const flipInt = flipSize ? flipInterest({ loan, rate, months: normalizeFlip(flip).months }) : null;
  const flipView = flipOn ? {
   sizing: flipSize, interest: flipInt, cash: flipCashNeed,
   exit: flipSize ? flipExit({ sizing: flipSize, flip, monthlyInterest: flipInt.monthly, cashToClose }) : null,
  } : null;
  const finalDtiCheck = qualMethod === "flip" ? (!flipSize ? "—" : flipSize.overMax ? "Too High" : "Good!")
   : qualMethod === "dscr" ? (dscr.pass === null ? "—" : dscr.pass ? "Good!" : "Too High")
   : qualMethod === "assets" ? (aqSummary.passCount > 0 ? "Good!" : aqSummary.anyData ? "Too High" : "—")
   : helocStandalone ? (qualifyingIncome > 0 && finalYourDTI !== null ? (finalYourDTI <= maxDTI ? "Good!" : "Too High") : "—")
   : dtiCheck;
  // ── APR Calculation ──
  // APR includes all finance charges: origination, discount points, MI upfront, prepaid interest
  // Excluded per TILA: appraisal, title, escrow, recording, credit report, flood cert
  const aprFinanceCharges = (pointsCost || 0) + (fhaUp || 0) + (vaFundingFee || 0) + (usdaFee || 0) + (underwritingFee || 0) + (adminFee || 0) + (lenderWireFee || 0) + (processingFee || 0);
  // A business-purpose flip loan has no amortizing APR to show: it reads the note rate.
  const apr = flipOn || aioOn ? rate : calcAPR(loan, rate, term, aprFinanceCharges);
  // No toggle (retired 2026-09-23): any positive amount is an extra payment.
  const extra = extraPayment > 0 ? extraPayment : 0;
  // Amortization engine extracted to lib/finance.js (audit M-1).
  const { amortSchedule, amortStandard, totalIntWithExtra, totalIntStandard, yearlyData, intSaved, monthsSaved, lastPayDate, firstPayDate } =
   buildAmortization({ loan, mr, np, pi, extra, closeDate });
  // In refi mode, override displayPayment to use the new refi P&I so donut matches "New" box
  const finalDisplayPayment = helocStandalone
   ? (refiCurTotalPmt + standaloneHeloc.ioPayment)
   : (isRefi && refiNewLoanAmt > 0)
   ? (refiNewPi + refiNewEscrowPortion + refiNewMI)
   : displayPayment;
  // ── Temporary rate buydown (B2) ──
  // Early-year cash-flow subsidy at the note rate's expense — qualification
  // (DTI) stays at the note rate, so nothing above changes. totalCost is a
  // seller/lender-concession data point; NOT folded into cash-to-close
  // (kept explicit — the UI notes it next to the total).
  const buydown = (buydownType !== "none" && loan > 0 && term > 0)
   ? calcTempBuydown(loan, rate, term, buydownType)
   : null;
  return {
   dp, baseLoan, loan, fhaUp, vaFundingFee, autoVAFF, vaFFRate, usdaFee, ltv, pi, ins, yearlyTax, monthlyTax, pmiRate, autoPmiRate, pmiCardRate, monthlyPMI, monthlyMIP, fhaMipRate, usdaMI, monthlyMI,
   taxRate, autoTaxRate, taxableValue, baseTax, yearlyFixedAssess, effectiveTaxRate, exemption,
   housingPayment, displayPayment: finalDisplayPayment, escrowAmount, purchEscTax, purchEscIns, monthlyIncome, employmentMonthlyIncome: totalIncomeFromEntries, incomeRows, qualifyingIncome, reoPositiveIncome, reoNegativeDebt, reoPrimaryDebt, reoInvestmentNet, annualIncome, totalAssetValue: totalAssetValueAll, totalForClosing: totalForClosingAll, totalReserves, saleProceedsAsset, saleAfterOk, sellsAfterClosing, afterSale: afterSaleView,
   subjectRent75, investRentalOffset, multiUnitRentalIncome, effectiveHousingForDTI, isInvestment, isMultiUnitPrimary, isRentalPrimary, rentalUnits,
   qualifyingDebts, totalMonthlyDebts, reoLinkedDebtIds, payoffAtClosing, totalPayment: finalTotalPayment, addDebt, updateDebt, removeDebt,
   confLimit, highBalLimit, countyLimit, limitYear: LIMIT_YEAR, loanCategory, maxDTI, maxDTIDefault, maxDTIOverridden: maxDtiOverride != null, yourDTI: finalYourDTI,
   qualMethod, dscr, aqResults, aqSummary, piggyHelocPmt, flip: flipView,
   heloc: { piggy: helocPiggy, standalone: helocStandalone, split: piggy, piggyPmts: piggyHeloc, rate: helocRate, rateEstimated: helocRateEstimated,
            line: standaloneLine, pmts: standaloneHeloc, firstPiti: standaloneFirstPiti, firstBalance: helocStandalone ? refiEffBalance : 0 },
   ttEntry, buyerCityTT, buyerCountyTT, countyTTRate, pointsCost, origCharges, hoaCert, cannotShop, canShop, titleEscrowTotal,
   govCharges, sectionH, buyerCommAmt, hoaTransferActual, totalClosingCosts, dailyInt, prepaidInt, prepaidIns, insRenewalAtClose, insRenewalDays, insRenewalMonth, insDocCondition,
   refiCurEscrowTax, refiCurEscrowIns, refiNewEscrowTax, refiNewEscrowIns, refiNewEscrowPortion, sellerProration, autoPrepaidDays,
   totalPrepaids, initialEscrow, escrowTaxMonths, escrowInsMonths, closeMonth, totalPrepaidExp, totalCredits, cashToClose, emdAmt, emdCredit,
   reserveMonths, reservesReq, ficoMin, ficoCheck, dtiCheck: finalDtiCheck, cashCheck: cashCheckAll, resCheck, minDPpct, recDPpct, dpWarning, threePctPath, threePctEligible, homeReadyLimit, homeReadyIncomeOk, amiAnnual, amiSplit: countyAmi.split, amiHighCost, fthbAmiPct, fthbAmiLimit, qualifyingAnnual, homeReadyRelevant: threePctEligible && !firstTimeBuyer && loanType === "Conventional" && homeReadyLimit > 0,
   yearlyInc, qualYearlyInc, taxIncomeOverridden, fedStdDeduction, stStdDeduction, fedPropTax, saltCap, mortIntDeductLimit, totalMortInt, deductibleLoanPct, fedMortInt, fedItemized,
   stateMortInt, stateItemized, schedATax, schedAMortInt, fedTaxBefore, fedTaxAfter, fedSavings,
   stateTaxBefore, stateTaxAfter, stateSavings, totalTaxSavings, monthlyTaxSavings,
   fedDelta, fedItemizes, stateDelta, stateItemizes, fedWaterfall, stWaterfall, fedTopRate, stTopRate, combinedTopRate,
   fedTaxableBeforeDelta, stTaxableBeforeDelta,
   stateIncomeTax, fedStateIncomeTax, saltUncapped, fedSalt, fedDeductionBefore, fedDeductionAfter,
   propTaxFedValue, propTaxFedValueMonthly, stMortIntLimit, stateDeductibleLoanPct, stateTaxYear,
   ladderRentCredit, netPayment, ladderTaxSavings, afterTaxPayment, monthlyPrinReduction, monthlyAppreciation, adjustedHousingExpense, netPostSaleExpense,
   schedEGrossIncome, schedEDepreciation, schedEMgmt, schedECashExpenses, schedETotalExpenses, schedENetIncome, schedECashFlow,
   schedEGrossRent, schedEVacancy, schedETax, schedEIns, schedEHoa, schedEMI, schedEInterest,
   schedETaxableNow, rentalTaxEffect, rentalFedEffect, rentalStateEffect, units,
   paMagi, paAllowance, paPhaseOutStart, paPhaseOutEnd, paMaxAllowance, schedELoss, paDeductibleNow, paSuspended,
   rentalSharePct, rentalShare, personalUseShare, defaultRentalSharePct, improvementPct, depreciableBasis, assessedTotal,
   yearlyMortInt, yearlyIns, monthlyHOA: hoa,
   refiCalcPI, refiMonthsElapsed, refiCalcRemainingMonths, refiCalcBalance, refiMinBalance,
   refiCurSchedule, refiScheduleNowBal, refiStatementDelta,
   refiEscrowCombinedMo, refiEscrowOn, refiCurEscrowMo,
   refiPaymentRows, refiPaymentTotal,
   refiSolvedTerm, refiSolvedMaturity,
   refiStatedMaturityMonths, refiEffMaturity,
   refiSecondBal, refiCLTV, refiBlendedRate, refiSecondPmt,
   refiSecondPayoffAmt, refiSecondPayoffInterest: refiSecondPayoff.interest, refiSecondPayoffDays: refiSecondPayoff.days, refiSecondPmtSaved, refiCurTotalDebt,
   refiThirdBal, refiThirdPmt, refiThirdPmtAuto, refiSecondPmtAuto, refiThirdPayoffAmt, refiThirdPayoffInterest: refiThirdPayoff.interest, refiThirdPayoffDays: refiThirdPayoff.days, refiThirdPmtSaved,
   refiLienPmtSaved, refiLienPmtCur, refiLienPmtNew, refiLienPayoffBalTotal, refiLienLabel, refiLiens,
   refiPaidDebts, refiDebtPayoffTotal, refiDebtPmtSaved, refiDebtBalTotal, refiCurSecuredDebt,
   householdRate: householdRateInfo,
   refiPmiDropEligible, refiFromStatement, refiUnsure, refiHardFlags,
   refiBalanceSuspect, refiConfidence,
   refiExtraMonthly, refiExtraLump, refiLumpMonth,
   refiEffPI, refiEffBalance, refiEffRemaining,
   refiCurMr, refiCurTotalPmt, refiCurCmpEscrowMo, refiCurCmpTotalPmt, refiCurIntThisMonth, refiCurPrinThisMonth,
   refiCurMonthlyTax, refiCurMonthlyIns, refiCurEscrowEffective, refiCurrentMI: Number(refiCurrentMI) || 0,
   refiPayoffPerDiem, refiPayoffDays, refiPayoffInterest, refiPayoffAmount, refiPayoffBalance, armActive, armAdjMonth,
   refiGraceDay, refiClosingPmtDue, refiAssumeClosingPmt, refiMonthsToClose, refiPaymentsBeforeClose, refiPayoffEffLabel: refiPayoff.effLabel,
   refiNewMonthlyTax, refiNewMonthlyIns,
   refiCurRemainingInt, refiCurRemainingIntFlat, refiArmWorst, refiCurRateEff, refiArmTodaySteps, armViewStep, refiEffBalanceToday, refiEffPIBaseToday, refiCurTotalRemaining, refiCurTotalCostRemaining, refiCurLTV,
   refiAutoLoanAmt, refiNewLoanAmt, refiNewPi, refiNewEscrow, refiNewMI, refiMiRate, refiNewTotalPmt,
   refiNewIntThisMonth, refiNewPrinThisMonth, refiNewTotalInt, refiNewTotalCost, refiNewLTV,
   refiMonthlySavings, refiPiMiSavings, refiMonthlyTotalSavings, refiIntSavings,
   refiBreakevenMonths, refiLifetimeSavings, refiAmortCompare, refiLastPaymentEff,
   refiEstCashOut, refiNetCredits, refiSkipPmtAmt, refiEscrowRefund, refiNetCashInHand,
   refiNetClosingCosts, refiNetPrepaids, refiNetPayoff, refiNetNewLoan,
   refiCostOfWaiting,

   refiRateDrop, refiTest1Pass, refiTest2Pass, refiTest3Pass, refiAccelPayoff, refiTestScore,
   reoTotalValue, reoTotalDebt, reoTotalEquity, reoTotalPayments, reoTotalIncome, reoNetCashFlow,
   sellTTEntry, sellCountyTT, sellCityTTShare, sellTotalTT, sellFixedFees, sellCommAmt, sellTotalCosts, sellNetProceeds,
   sellAdjBasis, sellGrossGain, sellExclusionLimit, sellTaxableGain, sellIsLongTerm,
   fedLTCGRate, sellNIIT, sellFedCapGainsTax, sellStateCapGainsRate, sellStateCapGainsTax, sellStateGainNote,
   sellTotalCapGainsTax, sellNetAfterTax,
   apr, aprFinanceCharges, buydown,
   amortSchedule, amortStandard, yearlyData, totalIntWithExtra, totalIntStandard,
   intSaved, monthsSaved, lastPayDate, closeDate, firstPayDate, mr, np, extra,
  };
 }, [salesPrice, downPct, rate, term, loanType, nonQm, flip, vaUsage, propType, loanPurpose, firstTimeBuyer, city, propertyState, propertyCounty, countyLimitsFor, hoa, annualIns, includeEscrow, escrowInsWaived, subjectRentalIncome, rentMode, unitRents, occupiedUnits, assessedLand, assessedImprovements, rentalSharePctOverride, schedEVacancyPct, schedEMgmtPct,

  propTaxMode, taxBaseRateOverride, fixedAssessments, taxExemptionOverride, taxRateLocked, taxExemptionLocked,
  transferTaxCity, transferTaxSplit, transferTaxCountySplit, discountPts, buydownType, adminFee, lenderWireFee, underwritingFee, processingFee, appraisalFee, creditReportFee, floodCertFee, mersFee, taxServiceFee, titleInsurance, titleSearch, settlementFee, escrowFee, courierFee, loanTieInFee, notaryFee, envProtectionLien, recordingFee, lenderCredit, sellerCredit, sellerCreditPct, realtorCredit, emd, emdPct, emdPaid, emdLocked, emdFlat,
  customFees, hiddenFees,
  sellerTaxBasis, prepaidDays, coeDays, closingMonth, closingDay, closingYear, debts, married, taxState, appreciationRate, taxIncomeOverride,
  sellPrice, sellMortgagePayoff, sellCommission, sellTransferTaxCity,
  sellEscrow, sellTitle, sellOther, sellSellerCredit, sellSellerCreditPct, sellProration,
  sellCostBasis, sellImprovements, sellPrimaryRes, sellYearsOwned, saleAfter, liveRates, sellLinkedReoId, hasSellProperty,
  incomes, otherIncome, otherIncome2, assets, payExtra, extraPayment, creditScore, pmiRateLocked, pmiRateOverride, pmiChartOverrides, pmiSource, numBorrowers, maxDtiOverrides, vaFundingFeeLocked, vaFundingFeeOverride,
  isRefi, reos, refiCurrentRate, refiCurrentBalance, refiCurrentPayment, refiRemainingMonths, refiCashOut,
  refiCurrentEscrow, refiCurrentMI, refiCurrentLoanType, refiHomeValue, refiOriginalAmount, refiOriginalTerm, refiPurpose,
  refiClosedDate, refiExtraPaid, refiAnnualTax, refiAnnualIns, refiCurEscrowTax, refiCurEscrowIns, refiNewEscrowTax, refiNewEscrowIns, refiEscrowBalance, refiSkipMonths, refiNewLoanAmtOverride, insEffectiveDate, refiCurrentRateType, refiArmStartRate, refiArmAdjustedDate, refiArmCaps, refiArmView, refiLastPaymentDate, refiClosingPmtOverride, refiPayoffFees, refiCurPrinOverride, refiCurIntOverride,
  refiHasStatement, refiEscrowMode, refiEscrowCombined, refiEscrowCombinedPeriod,
  refiSecondLien, refiSecondKind, refiSecondBalance, refiSecondRate, refiSecondPlan, refiSecondPmtOverride,
  refiThirdLien, refiThirdKind, refiThirdBalance, refiThirdRate, refiThirdPlan, refiThirdPmtOverride,
  refiModified, refiPrepayPenalty, refiExtraCadence, refiExtraOnceDate, refiEscrowUnsure,
  refiHasMaturity, refiMaturityDate, refiPayoffDebts, debtFree]);
 // Fix & Flip: the deal sets the down payment (lib/flip.js). Keep the Price /
 // Down card's field in step, so every place that reads downPct agrees.
 // The Flip Deal tab exists only while the loan type is Fix & Flip.
 useEffect(() => { if (tab === "flipdeal" && !(isFlip(loanType) && !isRefi)) setTab("overview"); }, [tab, loanType, isRefi]);
 // All In One (lib/aio.js): the rate is the index plus the margin, so the
 // rate field follows them, and the line runs 30 years. The All In One tab
 // exists only while the loan type is All In One.
 const aioInvestment = loanPurpose === "Purchase Investment";
 useEffect(() => {
  if (!isAio(loanType) || scenarioReadOnly) return;
  const r = aioRate({ aio, investment: aioInvestment }).rate;
  if (Math.abs(r - Number(rate)) > 0.0005) setRate(r);
  if (term !== 30) setTerm(30);
 }, [loanType, aio.margin, aio.index, aioInvestment, rate, term, scenarioReadOnly]);
 useEffect(() => { if (tab === "aio" && !isAio(loanType)) setTab("overview"); }, [tab, loanType]);
 const aioLoanAmt = isRefi ? calc.refiNewLoanAmt : calc.loan;
 const aioMarket = (liveRates && liveRateFor(liveRates, "Conventional", 30)) || 0;
 const aioView = useMemo(
  () => (isAio(loanType) ? aioCompare({ loan: aioLoanAmt, aio, investment: aioInvestment, marketRate: aioMarket }) : null),
  [loanType, aioLoanAmt, aio, aioInvestment, aioMarket]);
 // Broker points typed in the Flip Deal tab are Costs' Originator Comp, kept
 // in step with the loan. The loan officer's device writes it; a borrower's
 // never does.
 const flipCompTarget = !isBorrower && calc.flip?.sizing && flip?.brokerPts != null
  ? Math.round(calc.flip.sizing.loan * flip.brokerPts / 100) : null;
 useEffect(() => {
  if (flipCompTarget === null || flipCompTarget === originatorComp) return;
  setOriginatorComp(flipCompTarget);
 }, [flipCompTarget]); // eslint-disable-line react-hooks/exhaustive-deps
 const flipDownPct = calc.flip?.sizing ? calc.flip.sizing.downPct : null;
 useEffect(() => {
  if (flipDownPct === null || Math.abs(flipDownPct - downPct) < 1e-9) return;
  setDownPct(flipDownPct);
  if (unevenPct(flipDownPct)) setDownMode("dollar");
 }, [flipDownPct]); // eslint-disable-line react-hooks/exhaustive-deps

 // Keep "What Can I Afford?" in step with the calculator (Christo 2026-09-24).
 // The tab-change sync above runs once when Overview mounts, often before the
 // Blueprint has loaded, so the affordability panel priced at the 6.5% default
 // and stale income/debts/cash ($9,831/mo vs the calculator's $10,461). Re-sync
 // whenever the calculator's inputs change.
 React.useEffect(() => {
  if (calc.qualifyingIncome > 0) setAffordIncome(Math.round(calc.qualifyingIncome));
  setAffordDebts(Math.round((calc.totalMonthlyDebts || 0) + (calc.reoNegativeDebt || 0)));
  setAffordDown(Math.max(0, calc.totalForClosing || 0));
  if (rate > 0) setAffordRate(rate);
  if (term > 0) setAffordTerm(term);
  if (loanType) { setAffordLoanType(loanType); setAffordTargetDTI(loanType === "FHA" ? 56.99 : loanType === "VA" ? 60 : loanType === "Jumbo" ? 43 : 50); }
 }, [calc.qualifyingIncome, calc.totalMonthlyDebts, calc.reoNegativeDebt, calc.totalForClosing, rate, term, loanType]);

 // ── Live PDF preview: re-render the actual Refi Summary as numbers settle ──
 // Debounced — @react-pdf renders cost a few hundred ms, so wait for typing
 // to stop. The fingerprint is the serialized PDF props: if nothing the PDF
 // prints changed, no re-render.
 const refiPreviewFingerprint = useMemo(() => {
  // No Refi Summary for a standalone HELOC — the first mortgage isn't replaced.
  if (!refiPreviewOpen || !isRefi || loanType === "HELOC") return "";
  try { return JSON.stringify(buildRefiSummaryProps(refiPreviewFees)); } catch { return ""; }
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [refiPreviewOpen, isRefi, loanType, calc, refiShowTaxIns, refiPdfHousehold, borrowerName, scenarioName, refiPreviewFees]);
 useEffect(() => {
  if (!refiPreviewOpen || !isRefi || !refiPreviewFingerprint) return;
  let stale = false;
  const t = setTimeout(async () => {
   try {
    const blob = await renderRefiSummaryBlob(refiPreviewFees);
    if (stale) return;
    // The blob object itself, never a blob: URL — the prod CSP's connect-src
    // has no blob:, so anything that must FETCH the URL (pdfjs's worker)
    // would be refused. Bytes travel by value instead.
    setRefiPreviewBlob(blob);
   } catch (e) { console.warn("[Blueprint] live preview render failed:", e?.message); }
  }, 600);
  return () => { stale = true; clearTimeout(t); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [refiPreviewOpen, isRefi, refiPreviewFingerprint]);

 // ── Mortgage statements: per-scenario documents behind the preview toggle ──
 // LO-only and cloud-only (a local scenario has no id to key the storage on).
 // Share-link borrowers upload their own statement too (Refi Hunter Phase 3):
 // their calls carry the share token and Ops checks the scenario is theirs and
 // editable. The LO path is unchanged.
 const stmtShare = isBorrower ? (borrowerMode?.shareToken || null) : null;
 const stmtAvailable = (isCloud && !isBorrower && !!activeScenarioId)
  || (!!stmtShare && !!activeScenarioId && !scenarioReadOnly);

 // ── Notes tab (2026-11-29): the LO's page of notes, calc lines and pasted
 // screenshots for this scenario, kept in Ops storage (never state_data). The
 // LO always has the tab; a share-link borrower gets it read-only only when
 // the LO turned on "Visible to client". See components/NotesTab.jsx.
 const notesApi = useScenarioNotes({
  scenarioId: activeScenarioId || null,
  shareToken: stmtShare,
  enabled: !!activeScenarioId && ((isCloud && !isBorrower) || !!stmtShare),
 });
 const showNotesTab = (isCloud && !isBorrower)
  || (!!stmtShare && notesApi.status === "ready" && notesApi.notes.visibleToClient === true && notesApi.notes.blocks.length > 0);
 useEffect(() => {
  if (tab === "notes" && !showNotesTab && notesApi.status !== "loading") setTab("overview");
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [tab, showNotesTab, notesApi.status]);
 // Scenario numbers the calc lines can use by name (read-only).
 const noteVars = useMemo(() => {
  const m = (v) => ({ v: Number(v) || 0, k: "money" });
  return {
   price: m(salesPrice), down: m(calc.dp), loan: m(calc.loan),
   rate: { v: (Number(rate) || 0) / 100, k: "pct" }, term: { v: Number(term) || 0, k: "num" },
   pi: m(calc.pi), payment: m(calc.housingPayment), tax: m(calc.yearlyTax), monthlyTax: m(calc.monthlyTax),
   insurance: m(annualIns), hoa: m(hoa), cashToClose: m(calc.cashToClose),
  };
 }, [salesPrice, rate, term, annualIns, hoa, calc.dp, calc.loan, calc.pi, calc.housingPayment, calc.yearlyTax, calc.monthlyTax, calc.cashToClose]);
 useEffect(() => {
  // Scenario switched: whatever we held belongs to the old loan.
  if (stmtScenarioRef.current !== activeScenarioId) {
   stmtScenarioRef.current = activeScenarioId;
   setStmtDocs({ status: 'idle', docs: [], activeId: null });
   setStmtBlob({ id: null, blob: null, type: '' });
   setStmtFill(null);
   setStmtBusy('');
   setRefiArmView(0);
   stmtAutoReadRef.current = false;
   setRefiPreviewTab('summary');
  }
 }, [activeScenarioId]);

 // Fetch the document list the first time the panel needs it. Staleness is
 // judged against the scenario, NOT this effect's lifetime — the 'loading'
 // status change re-runs the effect, and an effect-scoped stale flag would
 // cancel our own in-flight fetch.
 useEffect(() => {
  // The in-flow statement card (Setup) needs the list on every device, not
  // just the desktop preview panel (Refi Hunter Phase 2, 2026-10-31).
  if (!stmtAvailable || !isRefi) return;
  if (!refiPreviewOpen && refiHasStatement === false) return;
  if (stmtDocs.status !== 'idle') return;
  const sid = activeScenarioId;
  setStmtDocs({ status: 'loading', docs: [], activeId: null });
  (async () => {
   try {
    const docs = await listStatements(sid, stmtShare);
    if (stmtScenarioRef.current !== sid) return;
    setStmtDocs({ status: 'ready', docs, activeId: docs[0]?.id || null });
   } catch (e) {
    if (stmtScenarioRef.current !== sid) return;
    console.warn('[Blueprint] statement list failed:', e.message);
    setStmtDocs({ status: 'error', docs: [], activeId: null });
   }
  })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [stmtAvailable, refiPreviewOpen, isRefi, refiHasStatement, stmtDocs.status, activeScenarioId]);

 // Fetch the active document's bytes (signed URL → direct from storage).
 useEffect(() => {
  const id = stmtDocs.activeId;
  if (!stmtAvailable || !id || stmtBlob.id === id) return;
  const sid = activeScenarioId;
  (async () => {
   try {
    const r = await fetchStatementDoc(sid, id, stmtShare);
    if (stmtScenarioRef.current !== sid) return;
    setStmtBlob({ id, blob: r.blob, type: r.contentType });
   } catch (e) {
    if (stmtScenarioRef.current !== sid) return;
    console.warn('[Blueprint] statement download failed:', e.message);
    setStmtBlob({ id, blob: null, type: 'error' });
   }
  })();
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [stmtAvailable, stmtDocs.activeId, stmtBlob.id, activeScenarioId]);

 // Photographed statements over ~5MB get downscaled; smaller ones and PDFs
 // upload as-is (the 10MB cap is enforced server-side too).
 const compressStatementImage = async (file) => {
  let bmp;
  try { bmp = await createImageBitmap(file); }
  catch { throw new Error("That photo format can't be read here. Take a screenshot or export a PDF."); }
  const maxDim = 2400;
  const scale = Math.min(1, maxDim / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  for (const q of [0.85, 0.7, 0.55]) {
   const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', q));
   if (blob && blob.size <= 5_000_000) return blob;
  }
  throw new Error('Photo could not be compressed enough. Try a PDF export instead.');
 };

 const handleStatementFile = async (file) => {
  if (!file || !stmtAvailable) return;
  try {
   let blob = file;
   let type = file.type;
   let name = file.name || 'statement';
   if (type === 'application/pdf') {
    if (file.size > 10_000_000) {
     throw new Error(`PDF is ${(file.size / 1e6).toFixed(1)}MB: statements must stay under 10MB.`);
    }
   } else if (/^image\//.test(type)) {
    if (file.size > 5_000_000 || !['image/jpeg', 'image/png', 'image/webp'].includes(type)) {
     blob = await compressStatementImage(file);
     type = 'image/jpeg';
     name = name.replace(/\.[^.]+$/, '') + '.jpg';
    }
   } else {
    throw new Error('Only PDF or photo (JPEG/PNG/WebP) statements are supported.');
   }
   setStmtBusy('uploading');
   const sid = activeScenarioId;
   const { doc, upload_url } = await signStatementUpload(sid, name, type, blob.size, stmtShare);
   await putStatementToSignedUrl(upload_url, blob, type);
   if (stmtScenarioRef.current !== sid) return;
   setStmtDocs((p) => ({ status: 'ready', docs: [...p.docs, doc], activeId: doc.id }));
   setStmtBlob({ id: doc.id, blob, type });
   setRefiPreviewTab('statement');
   stmtAutoReadRef.current = true; // read it as soon as the upload settles (effect below)
  } catch (e) {
   console.warn('[Blueprint] statement upload failed:', e.message);
   alert(`Statement upload failed: ${e.message}`);
  } finally {
   setStmtBusy('');
  }
 };

 const handleStatementRemove = async (docId) => {
  const id = typeof docId === 'string' ? docId : stmtDocs.activeId;
  if (!stmtAvailable || !id) return;
  const doc = stmtDocs.docs.find((d) => d.id === id);
  if (!window.confirm(`Remove "${doc?.name || 'this statement'}" from the blueprint?`)) return;
  const prev = stmtDocs;
  const rest = stmtDocs.docs.filter((d) => d.id !== id);
  setStmtDocs({ status: 'ready', docs: rest, activeId: rest[0]?.id || null });
  if (!rest.length) setRefiPreviewTab('summary');
  try { await deleteStatementDoc(activeScenarioId, id, stmtShare); }
  catch (e) {
   console.warn('[Blueprint] statement delete failed:', e.message);
   setStmtDocs(prev);
  }
 };

 // "Autofill" — Claude reads every uploaded statement and the extraction
 // lands in the refi current-loan fields. Only non-null values are applied,
 // and the banner lists exactly what was set.
 const handleStatementAutofill = async () => {
  if (!stmtAvailable || stmtBusy || !stmtDocs.docs.length) return;
  setStmtBusy('extracting');
  setStmtFill(null);
  try {
   const sid = activeScenarioId;
   const { extraction } = await extractStatements(sid, stmtShare);
   if (stmtScenarioRef.current !== sid) return;
   const lines = [];
   const money = (v) => `$${Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
   const num = (v) => typeof v === 'number' && isFinite(v) && v > 0;
   const f = extraction?.first_lien || {};
   setRefiHasStatement(true);
   if (num(f.principal_balance)) { setRefiCurrentBalance(f.principal_balance); lines.push(`Principal balance ${money(f.principal_balance)}`); }
   if (num(f.interest_rate_pct) && f.interest_rate_pct < 20) { setRefiCurrentRate(f.interest_rate_pct); lines.push(`Rate ${f.interest_rate_pct}%`); }
   if (num(f.regular_payment_total)) { setRefiCurrentPayment(f.regular_payment_total); lines.push(`Monthly payment ${money(f.regular_payment_total)}`); }
   if (num(f.principal_amount)) { setRefiCurPrinOverride(f.principal_amount); lines.push(`Principal portion ${money(f.principal_amount)}`); }
   if (num(f.interest_amount)) { setRefiCurIntOverride(f.interest_amount); lines.push(`Interest portion ${money(f.interest_amount)}`); }
   if (num(f.escrow_amount)) {
    setRefiEscrowCombined(f.escrow_amount);
    setRefiEscrowCombinedPeriod('mo');
    setRefiEscrowMode('combined');
    setRefiCurEscrowTax(true);
    setRefiCurEscrowIns(true);
    lines.push(`Escrow (tax & ins) ${money(f.escrow_amount)}/mo`);
   }
   if (num(f.mortgage_insurance_amount)) { setRefiCurrentMI(f.mortgage_insurance_amount); setRefiCurrentMIEstimated(false); lines.push(`Mortgage insurance ${money(f.mortgage_insurance_amount)}/mo`); }
   else if (refiCurrentMIEstimated && (num(f.regular_payment_total) || num(f.principal_balance))) { setRefiCurrentMI(0); setRefiCurrentMIEstimated(false); lines.push('No mortgage insurance on the statement'); }
   if (num(f.escrow_balance)) { setRefiEscrowBalance(f.escrow_balance); lines.push(`Escrow balance ${money(f.escrow_balance)}`); }
   if (typeof f.maturity_date === 'string' && /^\d{4}-\d{2}$/.test(f.maturity_date)) {
    setRefiHasMaturity('yes');
    setRefiMaturityDate(`${f.maturity_date}-01`);
    lines.push(`Maturity ${f.maturity_date}`);
   }
   if (f.loan_type && f.loan_type !== 'unknown') {
    setRefiCurrentLoanType(f.loan_type === 'conventional' ? 'Conventional' : f.loan_type.toUpperCase());
    lines.push(`Loan type ${f.loan_type.toUpperCase()}`);
   }
   const s = extraction?.second_lien;
   if (s && (num(s.balance) || num(s.interest_rate_pct))) {
    setRefiSecondLien(true);
    setRefiSecondKind(s.kind === 'fixed' ? 'closed' : 'heloc');
    if (num(s.balance)) { setRefiSecondBalance(s.balance); lines.push(`2nd lien balance ${money(s.balance)}`); }
    if (num(s.interest_rate_pct) && s.interest_rate_pct < 25) { setRefiSecondRate(s.interest_rate_pct); lines.push(`2nd lien rate ${s.interest_rate_pct}%`); }
    if (num(s.payment)) { setRefiSecondPmtOverride(s.payment); lines.push(`2nd lien payment ${money(s.payment)}`); }
    // A HELOC behind the statement's loan is paid off at closing too
    // (Christo 2026-11-24). Subordinating stays a manual choice.
    setRefiSecondPlan('payoff');
    lines.push('2nd lien paid off at closing');
   }
   // The statement's loan (and any HELOC) go on the Debts tab as paid at
   // closing, the property goes on REO as the subject, and the debts are
   // linked to it (Christo 2026-11-24). lib/subjectLiens.js keeps them out
   // of every cash and DTI sum: the refi payoff walk already pays them.
   if (num(f.principal_balance)) {
    const matMonths = (typeof f.maturity_date === 'string' && /^\d{4}-\d{2}$/.test(f.maturity_date))
     ? (() => { const [y, m] = f.maturity_date.split('-').map(Number); const now = new Date(); return Math.max(0, (y - now.getFullYear()) * 12 + (m - (now.getMonth() + 1))); })()
     : 0;
    const secBal = s && num(s.balance) ? s.balance : 0;
    const secRate = s && num(s.interest_rate_pct) ? s.interest_rate_pct : 0;
    const synced = syncSubjectLiens({
     debts, reos,
     first: {
      servicer: typeof f.servicer === 'string' ? f.servicer.trim() : '',
      balance: f.principal_balance,
      rate: num(f.interest_rate_pct) ? f.interest_rate_pct : refiCurrentRate,
      payment: num(f.regular_payment_total) ? f.regular_payment_total : refiCurrentPayment,
      months: matMonths || refiRemainingMonths,
      escrowed: num(f.escrow_amount),
     },
     second: secBal > 0 ? {
      kind: s.kind === 'fixed' ? 'closed' : 'heloc',
      balance: secBal,
      rate: secRate,
      payment: num(s.payment) ? s.payment : Math.round(secBal * secRate / 1200 * 100) / 100,
     } : null,
     secondPlan: 'payoff',
     property: {
      address: [propertyAddress, city, propertyState].filter(Boolean).join(', '),
      value: refiHomeValue || salesPrice,
      propType, loanPurpose,
      annualTax: refiAnnualTax, annualIns: refiAnnualIns, hoa,
     },
    });
    setDebts(synced.debts);
    setReos(synced.reos);
    setDebtFree(false);
    setOwnsProperties(true);
    lines.push(...synced.changes);
   }
   if (!lines.length) {
    setStmtFill({ lines: [], notes: extraction?.notes || 'Nothing readable was found on the statement. Fields were left untouched.' });
   } else {
    setStmtFill({ lines, notes: extraction?.notes || '' });
   }
  } catch (e) {
   console.warn('[Blueprint] statement autofill failed:', e.message);
   alert(`Autofill failed: ${e.message}`);
  } finally {
   setStmtBusy('');
  }
 };
 // Upload → read, no second click (Refi Hunter Phase 2): the statement is how
 // a refi starts. Waits for the upload's busy flag to clear so the handler's
 // closure sees the new document in stmtDocs.
 useEffect(() => {
  if (!stmtAutoReadRef.current || stmtBusy || !stmtDocs.docs.length) return;
  stmtAutoReadRef.current = false;
  handleStatementAutofill();
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [stmtBusy, stmtDocs.docs.length]);
 // The in-flow statement card, rendered by SetupContent under "Do you have a
 // mortgage statement?" (Overview and Setup both mount SetupContent).
 // LO: ask the borrower for the statement on their existing share link, where
 // they can now upload it themselves. Opens the LO's mail app, like the live
 // link email; no new scenario is created.
 const requestStatementHref = (!isBorrower && activeBorrower?.share_token) ? (() => {
  const first = (borrowerName || activeBorrower?.name || '').trim().split(/\s+/)[0] || '';
  const link = OPEN_URL;
  const body = [
   `Hi${first ? ` ${first}` : ''},`,
   '',
   "To finish your refinance numbers I just need your latest mortgage statement. You can upload a PDF or snap a photo of it right in your Blueprint:",
   '',
   link,
   '',
   "Open it, tap Upload or take a photo of the statement on the Your Current Loan step, and it fills in your loan for us automatically.",
   '',
   loanOfficer ? `Thanks,\n${loanOfficer}` : 'Thanks!',
  ].join('\n');
  const to = activeBorrower?.email || borrowerEmail || '';
  const bcc = loEmail ? `&bcc=${encodeURIComponent(loEmail)}` : '';
  return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent('Your mortgage statement for the refinance')}&body=${encodeURIComponent(body)}${bcc}`;
 })() : null;
 const refiStatementNode = isRefi ? (
  <StatementIntake
   T={T} isDesktop={isDesktop}
   borrower={isBorrower}
   requestHref={requestStatementHref}
   available={stmtAvailable}
   docs={stmtDocs.docs} loading={stmtDocs.status === 'loading'}
   busy={stmtBusy} fill={stmtFill}
   onFile={handleStatementFile}
   onAutofill={handleStatementAutofill}
   onRemove={handleStatementRemove}
   onView={(id) => { setStmtDocs((p) => ({ ...p, activeId: id })); setRefiPreviewTab('statement'); setRefiPreviewOpen(true); }}
   onDismissFill={() => setStmtFill(null)}
  />
 ) : null;

 // Photographed statements render as an <img> (CSP allows img-src blob:).
 const stmtImgUrl = useMemo(
  () => (stmtBlob.blob && stmtBlob.type !== 'application/pdf' && stmtBlob.type !== 'error')
   ? URL.createObjectURL(stmtBlob.blob) : null,
  [stmtBlob]
 );
 useEffect(() => () => { if (stmtImgUrl) URL.revokeObjectURL(stmtImgUrl); }, [stmtImgUrl]);

 // ── Refi title & escrow defaults, tiered on the new loan amount ──
 // The flat $2,400 escrow / $2,000 title defaults are purchase-shaped guesses.
 // A refi prices off a published tier table (src/data/titleEscrowFees.js), so
 // the estimate should move with the loan (Christo 2026-07-22).
 //
 // Only auto-applies while the figure is still ours: lastAutoTitleEscrowRef
 // holds what we last wrote, and we re-apply only if the current value still
 // matches it. The moment an LO types their own number we stop touching it.
 // Purchase is never affected, and an out-of-region county returns null so the
 // existing defaults stand rather than Bay Area pricing being applied blindly.
 // Tracks whether the LO has typed over either figure in THIS session. A
 // stored value is not evidence of intent here: refi previously showed a
 // single combined "Title / Escrow Flat Fee" and never used titleInsurance at
 // all, so old scenarios carry a stale combined number and a $0 title row.
 // Keying off session edits is what lets the schedule seed those correctly
 // while still never overwriting a number the LO just typed.
 const titleEscrowTouchedRef = useRef(false);
 const setTitleInsuranceManual = (v) => { titleEscrowTouchedRef.current = true; setTitleInsurance(v); };
 const setEscrowFeeManual = (v) => { titleEscrowTouchedRef.current = true; setEscrowFee(v); };
 const refiTitleEscrow = React.useMemo(
  () => (isRefi ? lookupTitleEscrow(calc.refiNewLoanAmt, propertyState) : null),
  [isRefi, calc.refiNewLoanAmt, propertyState]
 );
 useEffect(() => {
  if (!refiTitleEscrow || titleEscrowTouchedRef.current) return;
  setTitleInsurance(refiTitleEscrow.loanPolicy);
  setEscrowFee(refiTitleEscrow.escrow);
 }, [refiTitleEscrow]);

 // Auto-switch to Jumbo when the loan exceeds the county high-balance limit.
 //
 // This used to read `salesPrice * (1 - downPct/100)` unconditionally, which is
 // only the loan amount on a PURCHASE. In a refi salesPrice is the HOME VALUE
 // and downPct is a leftover default (20%), so a $1.65M home refinancing
 // $775K was measured as a $1.32M loan and force-switched to Jumbo — wrong
 // type, wrong rate, and a banner quoting a loan amount that appeared nowhere
 // on the page (Christo 2026-07-22). The refi's real figure is refiNewLoanAmt,
 // which is why this now sits below the calc memo.
 const jumboTestLoan = isRefi ? (calc.refiNewLoanAmt || 0) : calc.baseLoan;
 useEffect(() => {
  const hbl = getCountyHighBal(propType);
  const userType = userLoanTypeRef.current;
  // A purchase waits for a down payment: at the 0% default every price over
  // the limit flipped the loan to Jumbo mid-typing (QA 2026-10-27).
  // A rate that was today's published rate for the old type follows the
  // switch (QA 2026-10-27: Jumbo kept the conforming 7.33%, so going over the
  // limit LOWERED the payment). A hand-typed rate is left alone.
  const followLiveRate = (from, to) => {
   const a = liveRateFor(liveRates, from, term), b = liveRateFor(liveRates, to, term);
   if (a != null && b != null && Math.abs(Number(rate) - withAdj(a, adjOf(from, term)?.adj)) < 0.0005) _setRateRaw(withAdj(b, adjOf(to, term)?.adj));
  };
  if (userType === "Conventional" && jumboTestLoan > hbl && loanType !== "Jumbo" && (isRefi || downPct > 0)) {
   setLoanType("Jumbo");
   setAutoJumboSwitch(true);
   followLiveRate("Conventional", "Jumbo");
  } else if (autoJumboSwitch && jumboTestLoan <= hbl && loanType === "Jumbo") {
   setLoanType(userLoanTypeRef.current);
   setAutoJumboSwitch(false);
   followLiveRate("Jumbo", userLoanTypeRef.current);
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [jumboTestLoan, propType, getCountyHighBal]);
 // ── Automatic scenario names (Chris 2026-12-04, lib/scenarioName.js) ──
 // "Conv. - 20%" follows the open scenario's loan type and down
 // payment (a refinance: "FHA - 80% LTV"), plus the street once there is an
 // address ("... - 2034 Beach Street"), until someone types a name.
 // Debounced so typing 2 then 20 renames once. Two people on the same file
 // both rename to the same name, which is harmless. Not on a flyer scenario,
 // and not for someone who cannot rename this one.
 const autoNameTarget = autoScenarioName({ loanType, downPct, isRefi: !!isRefi, ltvPct: (calc.ltv || 0) * 100, address: propertyTBD ? "" : propertyAddress });
 const pendingAutoNameRef = useRef(null);
 const canRenameActive = !isBorrower || (borrowerCanCreate && borrowerCanManageRow(cloudRowForName(scenarioName)));
 useEffect(() => {
  if (!scenarioName || showListingBanner || !canRenameActive) return;
  const forced = pendingAutoNameRef.current === scenarioName;
  if (!forced && !isAutoScenarioName(scenarioName)) return;
  const next = uniqueScenarioName(autoNameTarget, scenarioList, scenarioName);
  if (next === scenarioName) { if (forced) pendingAutoNameRef.current = null; return; }
  const t = setTimeout(() => { pendingAutoNameRef.current = null; renameScenario(scenarioName, next); }, forced ? 600 : 1500);
  return () => clearTimeout(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [autoNameTarget, scenarioName, scenarioList, showListingBanner, canRenameActive]);
 // "Use automatic name" from a scenario's menu. Another scenario's figures
 // only live in its own state, so that one opens first and is named once loaded.
 const applyAutoScenarioName = (name) => {
  if (name === scenarioName) {
   const next = uniqueScenarioName(autoNameTarget, scenarioList, name);
   if (next !== name) renameScenario(name, next);
   return;
  }
  pendingAutoNameRef.current = name;
  switchScenario(name);
 };
 // === INVESTMENT PROPERTY CALCULATIONS ===
 const invCalc = useMemo(() => {
  const annualRent = invMonthlyRent * 12;
  const vacancyLoss = annualRent * invVacancy / 100;
  const egi = annualRent - vacancyLoss;
  const annualTax = calc.yearlyTax;
  const invAnnualIns = calc.ins * 12;
  const annualHOA = hoa * 12;
  const annualMgmt = egi * invMgmt / 100;
  const annualMaint = salesPrice * invMaintPct / 100;
  const annualCapEx = salesPrice * invCapEx / 100;
  const totalOpEx = annualTax + invAnnualIns + annualHOA + annualMgmt + annualMaint + annualCapEx;
  const noi = egi - totalOpEx;
  const annualDebt = calc.pi * 12;
  const annualCashFlow = noi - annualDebt - (calc.monthlyMI * 12);
  const monthlyCashFlow = annualCashFlow / 12;
  const capRate = salesPrice > 0 ? (noi / salesPrice) * 100 : 0;
  const cashInvested = calc.cashToClose;
  const cashOnCash = cashInvested > 0 ? (annualCashFlow / cashInvested) * 100 : 0;
  const dscr = annualDebt > 0 ? noi / annualDebt : 0;
  const grm = annualRent > 0 ? salesPrice / annualRent : 0;
  const opExRatio = egi > 0 ? (totalOpEx / egi) * 100 : 0;
  const breakEvenOcc = annualRent > 0 ? ((totalOpEx + annualDebt + calc.monthlyMI * 12) / annualRent) * 100 : 0;
  const onePercentRule = salesPrice > 0 ? (invMonthlyRent / salesPrice) * 100 : 0;
  const onePercentPass = onePercentRule >= 1;
  const fiftyPercentCheck = opExRatio;
  // Year-by-year projection
  const projections = [];
  let cumCashFlow = 0;
  let bal = calc.loan;
  const mr = calc.mr;
  const np = calc.np;
  for (let yr = 0; yr <= Math.min(invHoldYears, 30); yr++) {
   const rentYr = invMonthlyRent * 12 * Math.pow(1 + invRentGrowth / 100, yr);
   const vacYr = rentYr * invVacancy / 100;
   const egiYr = rentYr - vacYr;
   const valueYr = salesPrice * Math.pow(1 + appreciationRate / 100, yr);
   const maintYr = valueYr * invMaintPct / 100;
   const capExYr = valueYr * invCapEx / 100;
   const mgmtYr = egiYr * invMgmt / 100;
   const opExYr = annualTax + invAnnualIns + annualHOA + mgmtYr + maintYr + capExYr;
   const noiYr = egiYr - opExYr;
   // Amortization: compute balance at end of year
   let princPaid = 0;
   if (yr > 0 && mr > 0) {
    const startMonth = (yr - 1) * 12 + 1;
    const endMonth = yr * 12;
    let b = calc.loan;
    // fast forward to start
    if (startMonth > 1) {
     const paid = startMonth - 1;
     b = balanceAfter(calc.loan, mr, np, paid);
    }
    const bEnd = balanceAfter(calc.loan, mr, np, endMonth);
    princPaid = b - (bEnd > 0 ? bEnd : 0);
    bal = bEnd > 0 ? bEnd : 0;
   }
   const debtYr = calc.pi * 12;
   const miYr = calc.monthlyMI * 12;
   const cfYr = yr === 0 ? 0 : noiYr - debtYr - miYr;
   cumCashFlow += cfYr;
   const equity = valueYr - bal;
   // Sale proceeds at this year
   const saleGross = valueYr;
   const saleComm = saleGross * invSellerComm / 100;
   const saleClosing = saleGross * invSellClosing / 100;
   const saleNet = saleGross - bal - saleComm - saleClosing;
   const totalReturn = saleNet + cumCashFlow - calc.cashToClose;
   const totalReturnPct = calc.cashToClose > 0 ? (totalReturn / calc.cashToClose) * 100 : 0;
   // IRR calculation - simple Newton's method
   let irr = 0;
   if (yr > 0) {
    const flows = [-calc.cashToClose];
    for (let y = 1; y <= yr; y++) {
     const rY = invMonthlyRent * 12 * Math.pow(1 + invRentGrowth / 100, y);
     const vY = rY * invVacancy / 100;
     const eY = rY - vY;
     const vV = salesPrice * Math.pow(1 + appreciationRate / 100, y);
     const mY = vV * invMaintPct / 100;
     const cY = vV * invCapEx / 100;
     const gY = eY * invMgmt / 100;
     const oY = annualTax + invAnnualIns + annualHOA + gY + mY + cY;
     const nY = eY - oY;
     const cfY = nY - debtYr - miYr;
     if (y < yr) flows.push(cfY);
     else {
      const bY = mr > 0 ? balanceAfter(calc.loan, mr, np, y * 12) : calc.loan * (1 - y * 12 / np);
      const sN = vV - (bY > 0 ? bY : 0) - vV * invSellerComm / 100 - vV * invSellClosing / 100;
      flows.push(cfY + sN);
     }
    }
    // Newton's method for IRR
    let r = 0.1;
    for (let iter = 0; iter < 100; iter++) {
     let npv = 0, dnpv = 0;
     for (let t = 0; t < flows.length; t++) {
      npv += flows[t] / Math.pow(1 + r, t);
      if (t > 0) dnpv -= t * flows[t] / Math.pow(1 + r, t + 1);
     }
     if (Math.abs(dnpv) < 1e-10) break;
     const newR = r - npv / dnpv;
     if (Math.abs(newR - r) < 1e-8) { r = newR; break; }
     r = newR;
     if (r < -0.99) { r = -0.99; break; }
     if (r > 10) { r = 10; break; }
    }
    irr = r * 100;
   }
   projections.push({ yr, rent: rentYr, egi: egiYr, opEx: opExYr, noi: noiYr, cashFlow: cfYr, cumCashFlow, value: valueYr, balance: bal, equity, princPaid, saleNet, totalReturn, totalReturnPct, irr });
  }
  return {
   annualRent, vacancyLoss, egi, annualTax, annualIns: invAnnualIns, annualHOA, annualMgmt, annualMaint, annualCapEx,
   totalOpEx, noi, annualDebt, annualCashFlow, monthlyCashFlow, capRate, cashInvested, cashOnCash, dscr,
   grm, opExRatio, breakEvenOcc, onePercentRule, onePercentPass, fiftyPercentCheck, projections,
  };
 }, [invMonthlyRent, invVacancy, invMgmt, invMaintPct, invCapEx, invRentGrowth, invHoldYears, invSellerComm, invSellClosing,
  salesPrice, appreciationRate, hoa, calc]);
 // === CALIFORNIA PROP 19 TRANSFER CALCULATIONS ===
 const prop19 = useMemo(() => {
  // Prop 19 engine extracted to lib/finance.js (audit M-1; incl. the L-6
  // local-midnight date-parse fix for the 730-day window check).
  const autoCountyRate = propertyState === "California"
   ? (CITY_TAX_RATES[city] || 0.012)
   : 0.012;
  return computeProp19({
   replacementPrice: salesPrice,
   autoCountyRate,
   rateOverridePct: prop19RateOverride,
   oldTaxableValue: prop19OldTaxableValue,
   oldSalePrice: prop19OldSalePrice,
   isPrimary: loanPurpose === "Purchase Primary",
   fixedAssessments,
   transfersUsed: prop19TransfersUsed,
   saleDate: prop19SaleDate,
   purchaseDate: prop19PurchaseDate,
   isCalifornia: propertyState === "California",
  });
 }, [
  salesPrice, city, propertyState, loanPurpose,
  prop19OldTaxableValue, prop19OldSalePrice, prop19RateOverride,
  prop19TransfersUsed, prop19SaleDate, prop19PurchaseDate,
  fixedAssessments,
 ]);
 // === RENT VS BUY CALCULATIONS ===
 // Rent vs Buy projection — math lives in lib/rentVsBuy.js (shared with the MCP server).
 const rbCalc = useMemo(() => computeRentVsBuy({
  rent: rbCurrentRent, rentGrowthPct: rbRentGrowth, investReturnPct: rbInvestReturn,
  salesPrice, appreciationPct: appreciationRate,
  loan: calc.loan, mr: calc.mr, np: calc.np, dp: calc.dp, cashToClose: calc.cashToClose,
  housingPayment: calc.housingPayment, annualTaxSavings: calc.totalTaxSavings,
 }), [rbCurrentRent, rbRentGrowth, rbInvestReturn, salesPrice, appreciationRate, calc]);
 const helocSegTip = "Interest-only during the 10-year draw period, on what's drawn. After that the balance pays off over 20 years.";
 const paySegs = calc.heloc && calc.heloc.standalone ? [
  { v: calc.refiCurTotalPmt, c: T.blue, l: "1st Mortgage", tip: "Your current first mortgage payment stays exactly as it is. A standalone HELOC doesn't touch it." },
  { v: calc.heloc.pmts ? calc.heloc.pmts.ioPayment : 0, c: T.pink, l: "HELOC", tip: helocSegTip },
 ] : (isRefi && calc.refiNewLoanAmt > 0) ? [
  { v: calc.refiNewPrinThisMonth, c: T.cyan, l: "Principal", tip: "The portion of your new refi payment that reduces your loan balance. This is equity you're building." },
  { v: calc.refiNewIntThisMonth, c: T.blue, l: "Interest", tip: "The interest cost on your new refinanced loan. Lower rate = less interest each month." },
  ...(refiNewEscrowTax ? [{ v: calc.refiNewMonthlyTax, c: T.orange, l: "Tax", tip: "Property tax escrowed monthly on your new loan." }] : []),
  ...(refiNewEscrowIns ? [{ v: calc.refiNewMonthlyIns, c: T.green, l: "Insurance", tip: "Homeowner's insurance escrowed monthly on your new loan." }] : []),
  { v: calc.refiNewMI, c: T.red, l: loanType === "FHA" ? "MIP" : "PMI", tip: "Mortgage insurance on your new refinanced loan. Drops off at 80% LTV for conventional loans." },
 ] : [
  { v: calc.monthlyPrinReduction, c: T.cyan, l: "Principal", tip: "The portion of your payment that reduces your loan balance. This is equity you're building, like a forced savings account." },
  { v: calc.pi - calc.monthlyPrinReduction, c: T.blue, l: "Interest", tip: "The cost of borrowing money. This is the lender's profit. Early in the loan, most of your payment goes here. As you pay down the balance, this shrinks." },
  ...(calc.purchEscTax ? [{ v: calc.monthlyTax, c: T.orange, l: "Tax", tip: "Your annual property tax divided by 12 and collected monthly by your lender. In California, property tax is typically 1.1–1.25% of your home's assessed value." }] : []),
  ...(calc.purchEscIns ? [{ v: calc.ins, c: T.green, l: "Insurance", tip: "Homeowner's insurance protects your home against fire, theft, and natural disasters. Lenders require it. Typical cost: $1,200–$3,000/year depending on location and coverage." }] : []),
  { v: calc.monthlyMI, c: T.red, l: loanType === "FHA" ? "MIP" : "PMI", tip: loanType === "FHA" ? "Mortgage Insurance Premium (MIP) is required on all FHA loans regardless of down payment. The annual rate runs 0.50%–0.75% of the base loan amount depending on loan size and LTV (HUD schedule). FHA MIP lasts the life of the loan unless LTV is 90% or below at origination. You'd otherwise need to refinance to remove it." : "Private Mortgage Insurance (PMI) is required on conventional loans with less than 20% down. It protects the lender if you default. PMI automatically drops off when you reach 20% equity." },
  ...(calc.piggyHelocPmt > 0 ? [{ v: calc.piggyHelocPmt, c: T.pink, l: "HELOC", tip: helocSegTip }] : []),
 ];
 const TAB_DESC = {
  setup: "Start here: enter the subject property address and zip code to auto-fill tax rates and transfer taxes, then set your borrower profile.",
  calc: "Your core mortgage calculator. Enter purchase price, rate, and terms to see your monthly payment breakdown and loan details.",
  costs: "Full closing cost breakdown: lender fees, title, escrow, transfer taxes, prepaids, and credits. This is your total cash needed.",
  qualify: "The 5-pillar qualification check: FICO, down payment, DTI, cash to close, and reserves. All 5 must clear for pre-approval.",
  debts: "Enter all monthly obligations from your credit report. These payments plus your new housing payment determine your DTI ratio.",
  income: "Enter employment income for each borrower. Each pay type (salary, bonus, commission) is qualified separately using its own method.",
  assets: "List your bank accounts and investments. Lenders verify you have enough for down payment, closing costs, and reserve requirements.",
  reo: "Real Estate Owned: existing investment properties. Rental income (at 75%) offsets mortgage payments in your DTI calculation.",
  tax: "See how mortgage interest and property tax deductions lower your effective cost of homeownership through federal and state tax savings.",
  amort: "Amortization shows how your loan balance decreases over time. Early payments are mostly interest. Later payments build equity faster.",
  sell: "Estimate your net proceeds from selling a property after commissions, transfer taxes, closing costs, and capital gains tax.",
  invest: "Analyze rental properties: cash flow, cap rate, cash-on-cash return, and break-even rent to evaluate investment deals.",
  rentvbuy: "Compare the true cost of renting vs. buying over time, including tax savings, equity buildup, and appreciation.",
  learn: "Interactive courses that teach you how mortgages work, from credit scores to closing day. Earn badges as you complete each module.",
  compare: "Side-by-side comparison of all your saved loan options: payment, cash to close, DTI, total interest, and more.",
  refi: "Compare your current loan to a new refinance: monthly savings, breakeven timeline, and total interest comparison.",
  refi3: "The 3-point refinance test: does the new loan save money, break even fast enough, and accelerate your payoff?",
 };
 const TabIntro = ({ id }) => {
  const desc = TAB_DESC[id];
  if (!desc) return null;
  return (
   // No tinted box (2026-10-31): a 2%-alpha fill counted as a "surface" on
   // colored backgrounds, so the line stayed tertiary gray on blue.
   <div style={{ padding: "12px 2px 0", marginTop: 8, marginBottom: -4 }}>
    <div style={{ fontSize: 12.5, lineHeight: 1.5, color: T.textSecondary }}>{desc}</div>
   </div>
  );
 };
 // ═══════════════════════════════════════════
 // PRICEPOINT — Now in PricePoint.jsx
 // ═══════════════════════════════════════════
 // (all PricePoint logic moved to PricePoint.jsx)
 // If the LO hides the 3-Point Test while it's the open tab, bounce to the
 // Refi Summary instead of rendering a blank pane.
 useEffect(() => { if (tab === "refi3" && (!isRefi || !showRefi3)) setTab("refi"); }, [tab, isRefi, showRefi3]);
 // Refi default (Christo 7.24): pre-fill the amort Extra Monthly Payment with
 // the monthly P&I+MI savings — "keep the old payment on the new loan" — so
 // the payoff-acceleration story shows without any input. We only overwrite a
 // value we defaulted ourselves (or 0); an LO-typed amount always wins. The
 // toggle flips on only on the FIRST auto-fill, so turning it off sticks.
 const autoExtraRef = useRef(null);
 useEffect(() => {
  if (!isRefi) return;
  const target = Math.max(0, Math.round(calc.refiPiMiSavings || 0));
  if (autoExtraRef.current === "user") return; // a typed amount (even $0) always wins
  const isAuto = extraPayment === 0 || extraPayment === autoExtraRef.current;
  if (!isAuto || target <= 0 || extraPayment === target) return;
  setExtraPayment(target);
  autoExtraRef.current = target;
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [isRefi, calc.refiPiMiSavings]);
 // What the Amort input calls: marks the amount as user-owned so the refi
 // auto-fill above never overwrites it (the retired toggle used to be the
 // way to "turn it off"; now typing $0 is).
 const setExtraPaymentByUser = (v) => { autoExtraRef.current = "user"; setExtraPayment(v); };

 // ── Refi Summary + 3-Point Test section bodies ──
 // Single source of truth for BOTH surfaces (Christo 7.24 — "one screen
 // as we scroll down"): the standalone routable tabs below AND the
 // Overview fold-in sections both render these.
 // Household-rate switch for the Refi Summary PDF. Only offered when the PDF
 // would print the section: a cash-out with debt beyond the first mortgage
 // (same test as RefiSummaryPdf's showHousehold).
 const householdPdfEligible = (() => {
  const h = calc.householdRate;
  return isRefi && refiPurpose === "Cash-Out" && !!h && h.mode === "refi" && !!h.after
   && h.today.items.length > 1 && h.today.rate != null && h.after.rate != null;
 })();
 const householdPdfToggle = (small) => householdPdfEligible ? (
  <button type="button" role="switch" aria-checked={refiPdfHousehold} onClick={() => setRefiPdfHousehold(v => !v)}
   title={refiPdfHousehold ? "Leave the household interest rate off the Refi Summary PDF" : "Print the household interest rate on the Refi Summary PDF"}
   style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: small ? "3px 10px" : "5px 12px", borderRadius: 9999, fontSize: small ? 10 : 11, fontWeight: 600, fontFamily: FONT, cursor: "pointer", whiteSpace: "nowrap",
    background: refiPdfHousehold ? `${T.blue}18` : "none", color: refiPdfHousehold ? T.blue : T.textSecondary, border: `1px solid ${refiPdfHousehold ? T.blue + "55" : T.separator}` }}>
   <span aria-hidden="true" style={{ width: small ? 20 : 24, height: small ? 12 : 14, borderRadius: 99, padding: 1, boxSizing: "border-box", display: "inline-flex", justifyContent: refiPdfHousehold ? "flex-end" : "flex-start", background: refiPdfHousehold ? T.blue : T.inputBg, border: `1px solid ${refiPdfHousehold ? T.blue : T.separator}`, transition: "all 0.2s" }}>
    <span style={{ width: small ? 8 : 10, height: small ? 8 : 10, borderRadius: 99, background: refiPdfHousehold ? "#fff" : T.textTertiary }} />
   </span>
   Household rate on PDF
  </button>
 ) : null;
 // compact (refi steps' Review & send, Christo 2026-11-24): the live PDF sits
 // beside it, so the sections that repeat it fold under "Full breakdown".
 const renderRefiSummarySection = ({ compact = false } = {}) => { const showFull = !compact || refiFullBreakdown; return (<>
 {/* The verdict on the brand band (Chris 2026-12-03). It replaced a thin
     green strip, two PDF buttons and a sentence that repeated the strip. */}
 <div data-field="refi-current-rate" className={isPulse("refi-current-rate") || isPulse("refi-current-balance")} style={{ borderRadius: 20, transition: "all 0.3s" }}>
  <RefiVerdict T={T} calc={calc} fmt={fmt} rate={rate} term={term} loanType={loanType} refiPurpose={refiPurpose} refiCashOut={refiCashOut}
   onSetup={() => setTab("setup")} />
 </div>
 {/* ARM still adjusting: cycle the current loan through today and the next
     three worst-case adjustments, then send a PDF for each (2026-11-24). */}
 {calc.refiArmTodaySteps?.length > 0 && (
  <div style={{ marginTop: 10 }}>
   <ArmViewToggle T={T} fmt={fmt} steps={calc.refiArmTodaySteps} view={refiArmView} onView={setRefiArmView} todayRate={refiCurrentRate} todayPayment={calc.refiEffPIBaseToday} />
  </div>
 )}
 {/* No statement: everything on this page is rebuilt from the original note
     (Refi Hunter Phase 2). Same label prints on the Summary PDF. */}
 {calc.refiFromStatement === false && (
  <Note color={T.orange} title="Estimate" style={{ marginTop: 12, marginBottom: 0 }}
   action="Add the statement" onClick={() => { setRefiHasStatement(true); setTab("setup"); }}>
   The current loan is rebuilt from the original note, not read from a statement, so the balance and payment are approximate. The PDF says so too.
  </Note>
 )}
 {/* Send, already open (Chris 2026-12-03): one composer with the email as it
     arrives beside it. It replaced a Share card, a second Email / Print PDF
     row and the two PDF buttons that sat under the old hero. */}
 {isSignedInLO ? (
  <RefiSendComposer key={`${activeScenarioId || "local"}:${scenarioName}`} T={T}
   firstName={firstNameOf(borrowerName)} borrowerName={borrowerName} scenarioName={scenarioName}
   defaultTo={borrowerEmail}
   figures={refiEmailFigures({ calc, rate, term, loanType, currentRate: calc.refiCurTotalDebt > calc.refiEffBalance && calc.refiBlendedRate > 0 ? calc.refiBlendedRate : calc.refiCurRateEff })}
   loInfo={{ loanOfficer, loEmail, loPhone, loNmls, companyName, companyNmls }}
   signature={loSignature}
   borrowerId={activeBorrower?.id || null} authEmail={auth?.user?.email || ""} realtorPartner={realtorPartner}
   buildPdfProps={buildRefiSummaryProps}
   includeFees={refiSendFees}
   onIncludeFees={(v) => { setRefiSendFees(v); setRefiPreviewTab(v ? "fees" : "summary"); }}
   attachExtra={householdPdfEligible ? householdPdfToggle(false) : null}
   onViewPdf={() => { if (isDesktop) { setRefiPreviewTab(refiSendFees ? "fees" : "summary"); setRefiPreviewOpen(true); } else openRefiSummaryPdf(false, refiSendFees); }}
   onDownloadPdf={() => downloadRefiSummaryPdf(refiSendFees)}
   onPrintPdf={() => openRefiSummaryPdf(true, refiSendFees)}
   pdfBusy={refiPdfBusy}
   onSent={(list) => { if (!borrowerEmail.trim() && list[0]) setBorrowerEmail(list[0]); markHunterOfferSent(); }}
  />
 ) : (
  <div id="refi-send" style={{ background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 18, boxShadow: T.cardShadow, padding: "18px 20px", marginTop: 12, marginBottom: 12, scrollMarginTop: 120 }}>
   <div style={{ fontFamily: FONT, fontSize: 17, fontWeight: 700, letterSpacing: "-0.01em", color: T.text }}>Keep a copy</div>
   <div style={{ fontFamily: FONT, fontSize: 13, color: T.textSecondary, lineHeight: 1.5, marginTop: 4 }}>The savings summary as a PDF, with the closing costs on page 2.</div>
   <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 14 }}>
    <button type="button" onClick={handleEmailWorksheet} style={{ flex: "1 1 180px", padding: "13px 18px", borderRadius: 9999, border: "none", background: T.cta || T.blue, color: "#fff", fontFamily: FONT, fontSize: 14, fontWeight: 700, cursor: "pointer" }}>Email it to me</button>
    <button type="button" onClick={() => downloadRefiSummaryPdf(true)} disabled={refiPdfBusy} style={{ flex: "1 1 180px", padding: "13px 18px", borderRadius: 9999, border: `1px solid ${T.separator}`, background: T.card, color: T.text, fontFamily: FONT, fontSize: 14, fontWeight: 600, cursor: refiPdfBusy ? "default" : "pointer", opacity: refiPdfBusy ? 0.6 : 1 }}>{refiPdfBusy ? "Generating…" : "Download the PDF"}</button>
   </div>
  </div>
 )}
 {compact && (
  <div style={{ display: "flex", justifyContent: "center", marginTop: 12 }}>
   <button type="button" onClick={() => setRefiFullBreakdown(v => !v)} aria-expanded={refiFullBreakdown}
    style={{ background: "none", border: "none", padding: "4px 8px", cursor: "pointer", fontFamily: FONT, fontSize: 12.5, fontWeight: 600, color: T.blue }}>
    {refiFullBreakdown ? "Hide the full breakdown" : "Full breakdown: comparison, payment, cost and cash (same as the PDF)"}
   </button>
  </div>
 )}
 {/* Side-by-side comparison */}
 {showFull && <Sec title="Loan Comparison">
  <Card>
   <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 0, fontSize: 11, color: T.textTertiary, fontWeight: 600, paddingBottom: 8, borderBottom: `1px solid ${T.separator}` }}>
    <span></span><span style={{textAlign:"right"}}>Current</span><span style={{textAlign:"right"}}>New</span>
   </div>
   {[
    ["Loan Type", refiCurrentLoanType, loanType + (loanType === "VA" ? " - " + vaUsage : "")],
    ["Purpose", "—", refiPurpose],
    // Current side = everything the new loan replaces (first + paid-off 2nd),
    // priced at the blended rate — the number the new rate has to beat.
    [calc.refiCurTotalDebt > calc.refiEffBalance ? `Loan Amount (${calc.refiLienLabel})` : "Loan Amount", fmt(calc.refiCurTotalDebt), fmt(calc.refiNewLoanAmt)],
    [calc.refiCurTotalDebt > calc.refiEffBalance ? `Blended Rate (${calc.refiLienLabel})` : "Interest Rate",
     (calc.refiCurTotalDebt > calc.refiEffBalance && calc.refiBlendedRate > 0 ? calc.refiBlendedRate : calc.refiCurRateEff).toFixed(3) + "%",
     rate.toFixed(3) + "%"],
    // Household rate: the blend across EVERY debt, not just what the loan
    // replaces. Only when it says something the rate row doesn't.
    ...(calc.householdRate?.mode === "refi" && calc.householdRate.today.items.length > 1 && calc.householdRate.today.rate != null && calc.householdRate.after?.rate != null
     ? [["Household Rate (all debts)", calc.householdRate.today.rate.toFixed(3) + "%", calc.householdRate.after.rate.toFixed(3) + "%"]] : []),
    ["Term", `${calc.refiEffRemaining} mos left`, `${term * 12} mos (${term}yr)`],
   ].map(([l, c, n], i) => (
    <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 0, padding: "8px 0", borderBottom: `1px solid ${T.separator}`, fontSize: 13 }}>
     <span style={{ color: T.textSecondary, fontWeight: i === 0 ? 600 : 400 }}>{l}</span>
     <span style={{ textAlign: "right", fontFamily: FONT, fontWeight: 600 }}>{c}</span>
     <span style={{ textAlign: "right", fontFamily: FONT, fontWeight: 600, color: T.blue }}>{n}</span>
    </div>
   ))}
   {refiHomeValue > 0 && [
    ["Home Value", fmt(refiHomeValue), fmt(refiHomeValue)],
    // With a second being paid off, current LTV/equity count BOTH liens so the
    // columns compare like against like.
    // Secured debt only — consolidated credit cards aren't liens, so they
    // don't belong in the current LTV/equity numerator.
    ["LTV", pct(refiHomeValue > 0 ? calc.refiCurSecuredDebt / refiHomeValue : 0, 1), pct(calc.refiNewLTV, 1)],
    ["Equity", fmt(refiHomeValue - calc.refiCurSecuredDebt), fmt(refiHomeValue - calc.refiNewLoanAmt)],
   ].map(([l, c, n], i) => (
    <div key={"ltv" + i} style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 0, padding: "8px 0", borderBottom: `1px solid ${T.separator}`, fontSize: 13 }}>
     <span style={{ color: T.textSecondary }}>{l}</span>
     <span style={{ textAlign: "right", fontFamily: FONT, fontWeight: 600 }}>{c}</span>
     <span style={{ textAlign: "right", fontFamily: FONT, fontWeight: 600, color: T.blue }}>{n}</span>
    </div>
   ))}
  </Card>
 </Sec>}
 {/* Monthly Payment Comparison */}
 {showFull && <Sec title="Monthly Payment">
  <Card>
   {/* Noise control: tax/ins rows carry over unchanged, so they can be hidden
       to keep the analysis (and the PDF) on the numbers that actually move. */}
   <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 8 }}>
    <button onClick={toggleRefiShowTaxIns} style={{ padding: "4px 12px", borderRadius: 9999, fontSize: 11, fontWeight: 600, fontFamily: FONT, cursor: "pointer", background: refiShowTaxIns ? T.pillBg : `${T.blue}18`, color: refiShowTaxIns ? T.textSecondary : T.blue, border: `1px solid ${refiShowTaxIns ? T.separator : T.blue + "55"}` }}>
     {refiShowTaxIns ? "Hide taxes & insurance" : "Show taxes & insurance"}
    </button>
   </div>
   {/* Header */}
   <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr 1fr", gap: 0, fontSize: 10, color: T.textTertiary, fontWeight: 700, paddingBottom: 8, borderBottom: `2px solid ${T.separator}`, letterSpacing: 0.5 }}>
    <span></span><span style={{textAlign:"right"}}>Current</span><span style={{textAlign:"right"}}>New</span><span style={{textAlign:"right"}}>Delta</span>
   </div>
   {/* Rows */}
   {(() => {
    const curPrin = calc.refiCurPrinThisMonth;
    const curInt = calc.refiCurIntThisMonth;
    const newPrin = calc.refiNewPrinThisMonth;
    const newInt = calc.refiNewIntThisMonth;
    const curTax = calc.refiCurMonthlyTax;
    const curIns = calc.refiCurMonthlyIns;
    const newTax = calc.refiNewMonthlyTax;
    const newIns = calc.refiNewMonthlyIns;
    const curMI = refiCurrentMI;
    const newMI = calc.refiNewMI;
    const rows = [
     // Current Principal + Interest are lockable/editable (Christo 7.24) —
     // an adjusted ARM's split can't be derived reliably, so the LO can pin
     // the statement's own numbers. Locking either makes the effective P&I
     // the sum of the two (see calc).
     { label: "Principal", cur: curPrin, nw: newPrin, edit: { override: refiCurPrinOverride, set: setRefiCurPrinOverride } },
     { label: "Interest", cur: curInt, nw: newInt, edit: { override: refiCurIntOverride, set: setRefiCurIntOverride } },
     ...(!refiShowTaxIns ? [] : refiCurEscrowTax || refiNewEscrowTax ? [
      { label: "Taxes", cur: refiCurEscrowTax ? curTax : 0, nw: refiNewEscrowTax ? newTax : 0, note: !refiNewEscrowTax ? "paid separately on new loan" : !refiCurEscrowTax ? "newly escrowed" : undefined },
     ] : refiAnnualTax > 0 ? [{ label: "Taxes", cur: curTax, nw: curTax, note: "paid separately" }] : []),
     ...(!refiShowTaxIns ? [] : refiCurEscrowIns || refiNewEscrowIns ? [
      { label: "Insurance", cur: refiCurEscrowIns ? curIns : 0, nw: refiNewEscrowIns ? newIns : 0, note: !refiNewEscrowIns ? "paid separately on new loan" : !refiCurEscrowIns ? "newly escrowed" : undefined },
     ] : refiAnnualIns > 0 ? [{ label: "Insurance", cur: curIns, nw: curIns, note: "paid separately" }] : []),
     { label: "MI/MIP", cur: curMI, nw: newMI },
     // One row per junior lien, always visible while the lien exists — even at
     // $0/$0 (CalHFA/ZIP deferred liens bill nothing but still get retired at
     // closing, and the LO needs to see that stated, Christo 2026-08-07). The
     // current payment is editable: auto is the interest-only floor (deferred
     // kinds auto to $0), the override pins the statement's real number — 0 is
     // a valid manual value, hence the null-based lock.
     ...(calc.refiLiens || []).map((L) => ({
      label: L.pos === "2nd"
       ? (L.kind === "heloc" ? "HELOC Payment" : "2nd Lien Payment")
       : (L.kind === "heloc" ? "3rd Lien (HELOC) Payment" : "3rd Lien Payment"),
      cur: L.pmt,
      nw: L.plan === "payoff" ? 0 : L.pmt,
      note: L.plan === "payoff"
       ? (L.kind === "deferred" && L.pmt === 0 ? "no payment: paid off at closing" : "paid off at closing")
       : "subordinated: payment continues",
      edit: L.pos === "2nd"
       ? { nullable: true, override: refiSecondPmtOverride, set: setRefiSecondPmtOverride }
       : { nullable: true, override: refiThirdPmtOverride, set: setRefiThirdPmtOverride },
     })),
     // Consolidated consumer debts — one aggregate row at the bottom
     // (Christo 2026-08-25): the payments they're making today vs $0 after
     // the refi pays them off. THE debt-consolidation line.
     ...((calc.refiPaidDebts || []).length > 0 ? [{
      label: "Other Debts",
      cur: calc.refiDebtPmtSaved,
      nw: 0,
      note: `${calc.refiPaidDebts.length} debt${calc.refiPaidDebts.length === 1 ? "" : "s"} paid off at closing`,
     }] : []),
    ].filter(r => r.cur > 0 || r.nw > 0 || r.note);
    return rows.map((r, i) => {
     const delta = r.nw - r.cur;
     // Two override dialects: the classic P&I fields treat >0 as "manual" (0
     // can't be a real P&I split), lien payments use null = auto so a manual
     // $0 sticks — deferred DPA liens genuinely bill nothing.
     const manual = r.edit && (r.edit.nullable ? r.edit.override != null : r.edit.override > 0);
     return (
      <div key={i} style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr 1fr", gap: 0, padding: "8px 0", borderBottom: `1px solid ${T.separator}`, fontSize: 13, alignItems: "center" }}>
       <span style={{ color: T.textSecondary }}>
        {r.label}
        {r.note && <span style={{ fontSize: 9, color: T.orange, display: "block", marginTop: 1 }}>({r.note})</span>}
       </span>
       {r.edit ? (
        <span style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: 4 }}>
         <button aria-label={manual ? "Use calculated value" : "Edit value"}
          onClick={() => r.edit.set(manual ? (r.edit.nullable ? null : 0) : Math.round(r.cur * 100) / 100)}
          title={manual ? "Unlock: back to the calculated value" : "Lock to edit: pin the statement's number"}
          style={{ background: "none", border: "none", cursor: "pointer", padding: 2, display: "inline-flex" }}
         >
          <Icon name={manual ? "lock" : "unlock"} size={11} style={{ color: manual ? T.blue : T.textTertiary }} />
         </button>
         {manual ? (
          <LockedMoneyInput
           value={r.edit.override}
           onChange={r.edit.set}
           style={{ width: 84, textAlign: "right", fontFamily: FONT, fontWeight: 600, fontSize: 13, color: T.text, background: T.inputBg, border: `1px solid ${T.blue}55`, borderRadius: 8, padding: "3px 6px", outline: "none" }}
          />
         ) : (
          <span style={{ fontFamily: FONT, fontWeight: 600 }}>{fmt(r.cur)}</span>
         )}
        </span>
       ) : (
        <span style={{ textAlign: "right", fontFamily: FONT, fontWeight: 600 }}>{fmt(r.cur)}</span>
       )}
       <span style={{ textAlign: "right", fontFamily: FONT, fontWeight: 600, color: T.blue }}>{fmt(r.nw)}</span>
       <span style={{ textAlign: "right", fontFamily: FONT, fontWeight: 600, fontSize: 12, color: delta < -0.5 ? T.green : delta > 0.5 ? T.red : T.textTertiary }}>
        {Math.abs(delta) < 0.5 ? "—" : (delta > 0 ? "+" : "") + fmt(delta)}
       </span>
      </div>
     );
    });
   })()}
   {/* Total row */}
   {(() => {
    // Current side carries every junior lien's payment so the column sums to
    // what the borrower actually pays today; the new side keeps subordinated
    // liens' payments (they continue billing). With tax/ins hidden, the totals
    // drop to P&I + MI (+ liens) so the columns still sum on their face.
    // Comparison basis: bills, not the servicer's escrow collection — so this
    // total foots against the tax/ins rows printed above it.
    const curTotalAll = (refiShowTaxIns
     ? calc.refiCurCmpTotalPmt
     : calc.refiEffPI + (Number(refiCurrentMI) || 0)) + (calc.refiLienPmtCur || 0) + (calc.refiDebtPmtSaved || 0);
    const newTotalAll = (refiShowTaxIns ? calc.refiNewTotalPmt : calc.refiNewPi + calc.refiNewMI) + (calc.refiLienPmtNew || 0);
    const totalDelta = newTotalAll - curTotalAll;
    return (
     <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr 1fr", gap: 0, padding: "10px 0", borderTop: `2px solid ${T.separator}`, marginTop: 4, fontSize: 14 }}>
      <span style={{ fontWeight: 700 }}>{refiShowTaxIns ? "Total Payment" : "Total P&I + MI"}</span>
      <span style={{ textAlign: "right", fontFamily: FONT, fontWeight: 700 }}>{fmt(curTotalAll)}</span>
      <span style={{ textAlign: "right", fontFamily: FONT, fontWeight: 700, color: T.blue }}>{fmt(newTotalAll)}</span>
      <span style={{ textAlign: "right", fontFamily: FONT, fontWeight: 700, fontSize: 13, color: totalDelta < -0.5 ? T.green : totalDelta > 0.5 ? T.red : T.textTertiary }}>
       {Math.abs(totalDelta) < 0.5 ? "—" : (totalDelta > 0 ? "+" : "") + fmt(totalDelta)}
      </span>
     </div>
    );
   })()}
   {/* Savings card — tracks the visible basis so it always matches the table above. */}
   {(() => {
    const sv = refiShowTaxIns ? calc.refiMonthlyTotalSavings : calc.refiPiMiSavings;
    return (
     <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 0, padding: "10px 0", marginTop: 4, background: sv > 0 ? T.successBg : sv < 0 ? T.errorBg : T.pillBg, borderRadius: 8, paddingLeft: 10, paddingRight: 10 }}>
      <span style={{ fontWeight: 600, fontSize: 13, color: sv > 0 ? T.green : T.red }}>Monthly {sv >= 0 ? "Savings" : "Increase"}</span>
      <span style={{ textAlign: "right", fontFamily: FONT, fontWeight: 700, fontSize: 16, color: sv > 0 ? T.green : T.red }}>{fmt(Math.abs(sv))}</span>
     </div>
    );
   })()}
   {!(refiNewEscrowTax && refiNewEscrowIns) && (refiAnnualTax > 0 || refiAnnualIns > 0) && (
    <Note color={T.orange} style={{ marginTop: 8 }}>No escrow: tax ({fmt(calc.refiCurMonthlyTax)}/mo) and insurance ({fmt(calc.refiCurMonthlyIns)}/mo) paid separately on both current and new loan. Total: {fmt(calc.refiCurMonthlyTax + calc.refiCurMonthlyIns)}/mo outside of your mortgage payment.</Note>
   )}
  </Card>
 </Sec>}
 {/* Interest comparison */}
 <Sec title="Interest Analysis">
  <Card>
   <MRow label="Current: This Month's Interest" value={fmt(calc.refiCurIntThisMonth)} />
   <MRow label="New: This Month's Interest" value={fmt(calc.refiNewIntThisMonth)} color={calc.refiNewIntThisMonth < calc.refiCurIntThisMonth ? T.green : T.red} />
   <div style={{ borderTop: `1px solid ${T.separator}`, marginTop: 6, paddingTop: 6 }}>
    <MRow label={calc.refiArmWorst ? "Current: Remaining Interest (ARM worst case)" : "Current: Remaining Interest"} value={fmt(calc.refiCurRemainingInt)} sub={calc.refiArmWorst ? `over ${calc.refiEffRemaining} months, rising to ${calc.refiArmWorst.maxRate.toFixed(3)}%; ${fmt(calc.refiCurRemainingIntFlat)} if it stayed at today's rate` : `over ${calc.refiEffRemaining} months`} />
    <MRow label="New: Total Interest" value={fmt(calc.refiNewTotalInt)} sub={`over ${term * 12} months`} color={calc.refiNewTotalInt < calc.refiCurRemainingInt ? T.green : T.red} />
   </div>
   <div style={{ borderTop: `2px solid ${T.separator}`, marginTop: 8, paddingTop: 8 }}>
    <MRow label="Interest Savings" value={fmt(calc.refiIntSavings)} color={calc.refiIntSavings > 0 ? T.green : T.red} bold />
    {calc.refiIntSavings < 0 && <Note color={T.orange} style={{ marginTop: 6 }}>New loan pays more total interest. Often due to longer term or cash-out. Monthly savings may still justify it.</Note>}
   </div>
  </Card>
 </Sec>
 {/* Cost to refinance + breakeven */}
 {showFull && <Sec title="Cost to Refinance">
  <Card>
   <MRow label="Closing Costs" value={fmt(calc.totalClosingCosts)} />
   <MRow label="Discount Points" value={fmt(calc.loan * discountPts / 100)} sub={discountPts > 0 ? `${discountPts} pts` : "none"} />
   {refiPurpose === "Cash-Out" && refiCashOut > 0 && <MRow label="Cash Proceeds" value={fmt(refiCashOut)} color={T.blue} />}
   <div style={{ borderTop: `1px solid ${T.separator}`, marginTop: 6, paddingTop: 6 }}>
    <MRow label={calc.refiLienPmtSaved > 0 ? "P&I + Lien Monthly Savings" : "P&I Monthly Savings"} value={fmt(calc.refiMonthlySavings)} sub={calc.refiLienPmtSaved > 0 ? `incl. ${fmt(calc.refiLienPmtSaved)}/mo in retired lien payments` : undefined} color={calc.refiMonthlySavings > 0 ? T.green : T.red} bold />
    <MRow label="Breakeven Period" value={calc.refiBreakevenMonths > 0 ? `${calc.refiBreakevenMonths} months (${(calc.refiBreakevenMonths / 12).toFixed(1)} yrs)` : "N/A"} bold />
   </div>
   {calc.refiBreakevenMonths > 0 && <div style={{ marginTop: 10 }}>
    <div style={{ fontSize: 11, color: T.textTertiary, marginBottom: 4 }}>Breakeven Progress</div>
    <div style={{ position: "relative", height: 24, background: T.inputBg, borderRadius: 12, overflow: "hidden" }}>
     <div style={{ height: "100%", width: `${Math.min(100, (12 / calc.refiBreakevenMonths) * 100)}%`, background: T.green, borderRadius: 12, transition: "width 0.5s" }} />
     <span style={{ position: "absolute", top: 4, left: 8, fontSize: 11, fontWeight: 600, color: T.text, fontFamily: FONT }}>1 yr = {fmt(calc.refiMonthlySavings * 12)} saved</span>
    </div>
    {[2, 3, 5].filter(y => y * 12 > calc.refiBreakevenMonths).slice(0, 2).map(y => (
     <div key={y} style={{ fontSize: 12, color: T.textTertiary, marginTop: 4 }}>{y}yr net savings: <strong style={{ color: T.green }}>{fmt((calc.refiMonthlySavings * y * 12) - calc.totalClosingCosts)}</strong></div>
    ))}
   </div>}
  </Card>
 </Sec>}
 {/* Lifetime comparison */}
 <Sec title="Lifetime Comparison">
  <Card>
   <MRow label={calc.refiArmWorst ? "Current: Remaining Payments (ARM worst case)" : "Current: Remaining Payments"} value={fmt(calc.refiCurTotalCostRemaining)} sub={calc.refiArmWorst ? `payment recasts at each cap step, up to ${calc.refiArmWorst.maxRate.toFixed(3)}%` : `${calc.refiEffRemaining} × ${fmt(calc.refiEffPI)}`} />
   <MRow label="New: Total Payments + Costs" value={fmt(calc.refiNewTotalCost)} sub={`${term * 12} × ${fmt(calc.refiNewPi)} + ${fmt(calc.totalClosingCosts)}`} />
   <div style={{ borderTop: `2px solid ${T.separator}`, marginTop: 8, paddingTop: 8 }}>
    <MRow label="Lifetime Savings" value={fmt(calc.refiLifetimeSavings)} color={calc.refiLifetimeSavings > 0 ? T.green : T.red} bold />
   </div>
  </Card>
 </Sec>
 {/* ── Net Cash Out ── */}
 {showFull && <Sec title="Net Cash Out">
  <Card>
   <div style={{ fontSize: 11, fontWeight: 600, color: T.textTertiary, letterSpacing: 1, marginBottom: 10, textTransform: "uppercase" }}>Cash to Close Summary</div>
   <MRow label="New Loan Amount" value={fmt(calc.refiNetNewLoan)} color={T.blue} />
   <MRow label="− Closing Costs" value={`-${fmt(calc.refiNetClosingCosts)}`} />
   <MRow label="− Prepaids & Escrow" value={`-${fmt(calc.refiNetPrepaids)}`} />
   <MRow label={(calc.refiSecondPayoffAmt > 0 || calc.refiThirdPayoffAmt > 0 || calc.refiDebtPayoffTotal > 0) ? `− Payoffs (${calc.refiLienLabel})` : "− Current Loan Payoff"} value={`-${fmt(calc.refiNetPayoff)}`} sub={(calc.refiSecondPayoffAmt > 0 || calc.refiThirdPayoffAmt > 0 || calc.refiDebtPayoffTotal > 0) ? [`${fmt(calc.refiPayoffAmount)} first`, calc.refiSecondPayoffAmt > 0 && `${fmt(calc.refiSecondPayoffAmt)} second`, calc.refiThirdPayoffAmt > 0 && `${fmt(calc.refiThirdPayoffAmt)} third`, calc.refiDebtPayoffTotal > 0 && `${fmt(calc.refiDebtPayoffTotal)} debts`].filter(Boolean).join(" + ") : undefined} />
   {calc.refiNetCredits >= 0.5 && <MRow label="+ Credits to Borrower" value={`+${fmt(calc.refiNetCredits)}`} color={T.green} />}
   <div style={{ borderTop: `2px solid ${T.separator}`, marginTop: 8, paddingTop: 8 }}>
    <MRow label={calc.refiEstCashOut >= 0 ? "Estimated Cash Out" : "Estimated Cash to Close"} value={calc.refiEstCashOut >= 0 ? fmt(calc.refiEstCashOut) : fmt(Math.abs(calc.refiEstCashOut))} color={calc.refiEstCashOut >= 0 ? T.green : T.red} bold />
   </div>
   {(calc.refiSkipPmtAmt > 0 || calc.refiEscrowRefund > 0) && <>
    <div style={{ fontSize: 11, fontWeight: 600, color: T.textTertiary, letterSpacing: 1, marginTop: 16, marginBottom: 10, textTransform: "uppercase" }}>Money Back in Your Pocket</div>
    {calc.refiSkipPmtAmt > 0 && <MRow label={`Skip ${refiSkipMonths} Payment${refiSkipMonths > 1 ? "s" : ""}`} value={`+${fmt(calc.refiSkipPmtAmt)}`} color={T.green} sub={`${refiSkipMonths} × ${fmt(calc.refiCurTotalPmt + calc.refiLienPmtSaved + calc.refiDebtPmtSaved)}/mo${calc.refiLienPmtSaved > 0 || calc.refiDebtPmtSaved > 0 ? " incl. paid-off debts" : ""}`} />}
    {calc.refiEscrowRefund > 0 && <MRow label="Current Escrow Balance Refund" value={`+${fmt(calc.refiEscrowRefund)}`} color={T.green} />}
   </>}
   <div style={{ marginTop: 12, padding: "14px 16px", background: calc.refiNetCashInHand >= 0 ? T.successBg : T.errorBg, borderRadius: 14 }}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
     <span style={{ fontSize: 14, fontWeight: 700, color: calc.refiNetCashInHand >= 0 ? T.green : T.red }}>{calc.refiNetCashInHand >= 0 ? "Net Cash in Hand" : "Cash to Close at Signing"}</span>
     <span style={{ fontSize: 22, fontWeight: 800, fontFamily: FONT, color: calc.refiNetCashInHand >= 0 ? T.green : T.red }}>{calc.refiNetCashInHand >= 0 ? fmt(calc.refiNetCashInHand) : fmt(Math.abs(calc.refiNetCashInHand))}</span>
    </div>
    <div style={{ fontSize: 11, color: T.textTertiary, marginTop: 4 }}>
     {calc.refiNetCashInHand >= 0 ? "You receive this amount at or after closing" : "You need to bring this amount to closing"}
    </div>
   </div>
  </Card>
 </Sec>}
 {/* Year-by-year amort comparison */}
 {calc.refiAmortCompare.length > 0 && <Sec title="Year-by-Year Balance">
  <Card>
   <div style={{ display: "grid", gridTemplateColumns: "40px 1fr 1fr 1fr", gap: 0, fontSize: 10, color: T.textTertiary, fontWeight: 600, paddingBottom: 6, borderBottom: `1px solid ${T.separator}` }}>
    <span>Yr</span><span style={{textAlign:"right"}}>Cur Bal</span><span style={{textAlign:"right"}}>New Bal</span><span style={{textAlign:"right"}}>Diff</span>
   </div>
   <div style={{ maxHeight: 320, overflowY: "auto" }}>
    {calc.refiAmortCompare.map((row, i) => {
     const diff = row.curBal - row.newBal;
     return (
      <div key={i} style={{ display: "grid", gridTemplateColumns: "40px 1fr 1fr 1fr", gap: 0, padding: "5px 0", borderBottom: `1px solid ${T.separator}`, fontSize: 12 }}>
       <span style={{ color: T.textTertiary, fontWeight: 600 }}>{row.year}</span>
       <span style={{ textAlign: "right", fontFamily: FONT, fontWeight: 500, color: row.curBal > 0 ? T.text : T.textTertiary }}>{row.curBal > 0 ? fmt(row.curBal) : "Paid"}</span>
       <span style={{ textAlign: "right", fontFamily: FONT, fontWeight: 500, color: row.newBal > 0 ? T.blue : T.textTertiary }}>{row.newBal > 0 ? fmt(row.newBal) : "Paid"}</span>
       <span style={{ textAlign: "right", fontFamily: FONT, fontWeight: 600, color: diff > 0 ? T.green : diff < 0 ? T.red : T.textTertiary }}>{diff !== 0 ? fmt(diff) : "—"}</span>
      </div>
     );
    })}
   </div>
  </Card>
 </Sec>}
 {!compact && <Sec title="">
  <Card style={{ background: T.pillBg }}>
   <Note>Edit new loan on <strong>Calculator</strong> tab. Edit current loan on <strong>Setup</strong> tab. Closing costs on <strong>Costs</strong> tab.</Note>
  </Card>
 </Sec>}
 </>); };
 const renderRefi3Section = () => (<>
 <div style={{ marginTop: 20, textAlign: "center" }}>
  <div style={{ fontSize: 14, fontWeight: 600, color: T.textTertiary, letterSpacing: "0.05em", marginBottom: 4 }}>THE</div>
  <div style={{ fontSize: 28, fontWeight: 800, fontFamily: FONT, color: T.text, letterSpacing: "-0.03em" }}>3-Point Refi Test</div>
  <div style={{ fontSize: 13, color: T.textTertiary, marginTop: 6 }}>Does this refinance make sense?</div>
 </div>
 {/* Score badge */}
 <div style={{ display: "flex", justifyContent: "center", margin: "20px 0" }}>
  <div style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "14px 28px", borderRadius: 99, background: washOn(T, calc.refiTestScore === 3 ? `${T.green}18` : calc.refiTestScore >= 2 ? `${T.orange}18` : `${T.red}18`) }}>
   <span style={{ fontSize: 28 }}>{calc.refiTestScore === 3 ? "●" : calc.refiTestScore >= 2 ? "●" : "●"}</span>
   <div>
    <div style={{ fontSize: 22, fontWeight: 800, fontFamily: FONT, color: calc.refiTestScore === 3 ? T.green : calc.refiTestScore >= 2 ? T.orange : T.red }}>{calc.refiTestScore} / 3</div>
    <div style={{ fontSize: 11, color: T.textTertiary }}>{calc.refiTestScore === 3 ? "ALL CLEAR: Refi makes sense!" : calc.refiTestScore === 2 ? "Close: worth discussing" : calc.refiTestScore === 1 ? "Proceed with caution" : "Refi may not be advisable"}</div>
   </div>
  </div>
 </div>
 {/* The 3 tests */}
 <Sec title="The Tests">
  <Card>
   <RefiTestLight
    passed={calc.refiTest1Pass}
    label={`1. Rate Improvement ≥ 0.50%`}
    detail={calc.refiTest1Pass !== null ? `Current ${calc.refiCurRateEff.toFixed(3)}% → New ${rate.toFixed(3)}% = ${calc.refiRateDrop >= 0 ? "-" : "+"}${Math.abs(calc.refiRateDrop).toFixed(3)}% ${calc.refiTest1Pass ? "✓" : "(need 0.50%+)"}` : "Enter current rate on Setup tab"}
   />
   <RefiTestLight
    passed={calc.refiTest2Pass}
    label="2. Breakeven Under 2 Years"
    detail={calc.refiTest2Pass !== null ? (calc.refiBreakevenMonths > 0 ? `Breakeven: ${calc.refiBreakevenMonths} months (${(calc.refiBreakevenMonths / 12).toFixed(1)} yrs) ${calc.refiTest2Pass ? "✓" : "✕ too long"}` : "No monthly savings to break even") : "Need monthly savings to calculate"}
   />
   <div style={{ borderBottom: "none" }}>
    <RefiTestLight
     passed={calc.refiTest3Pass}
     label="3. Accelerated Payoff (1+ Year Faster)"
     detail={calc.refiTest3Pass !== null ? `Reinvesting ${fmt(calc.refiMonthlySavings)}/mo savings: new loan pays off in ${calc.refiAccelPayoff.newPayoffMos} mos vs current ${calc.refiAccelPayoff.curPayoffMos} mos = ${calc.refiAccelPayoff.yearsFaster.toFixed(1)} years faster ${calc.refiTest3Pass ? "✓" : "✕ not enough"}` : "Need monthly savings to calculate"}
    />
   </div>
  </Card>
 </Sec>
 {/* Detailed explanation cards */}
 <Sec title="Test 1: Rate">
  <Card>
   <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, textAlign: "center" }}>
    <div><div style={{ fontSize: 11, color: T.textTertiary }}>Current Rate</div><div style={{ fontSize: 20, fontWeight: 700, fontFamily: FONT }}>{calc.refiCurRateEff.toFixed(3)}%</div></div>
    <div><div style={{ fontSize: 11, color: T.textTertiary }}>New Rate</div><div style={{ fontSize: 20, fontWeight: 700, fontFamily: FONT, color: T.blue }}>{rate.toFixed(3)}%</div></div>
    <div><div style={{ fontSize: 11, color: T.textTertiary }}>Improvement</div><div style={{ fontSize: 20, fontWeight: 700, fontFamily: FONT, color: calc.refiRateDrop >= 0.5 ? T.green : T.red }}>{calc.refiRateDrop.toFixed(3)}%</div></div>
   </div>
   <Note color={calc.refiTest1Pass ? T.green : T.orange}>A minimum 0.50% rate drop ensures enough savings to justify closing costs and reset the amortization clock.</Note>
  </Card>
 </Sec>
 <Sec title="Test 2: Breakeven">
  <Card>
   <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, textAlign: "center" }}>
    <div><div style={{ fontSize: 11, color: T.textTertiary }}>Closing Costs</div><div style={{ fontSize: 20, fontWeight: 700, fontFamily: FONT }}>{fmt(calc.totalClosingCosts)}</div></div>
    <div><div style={{ fontSize: 11, color: T.textTertiary }}>Monthly Savings</div><div style={{ fontSize: 20, fontWeight: 700, fontFamily: FONT, color: calc.refiMonthlySavings > 0 ? T.green : T.red }}>{fmt(calc.refiMonthlySavings)}</div></div>
   </div>
   {calc.refiBreakevenMonths > 0 && <div style={{ marginTop: 12 }}>
    <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 4 }}>
     <span style={{ color: T.textTertiary }}>0 months</span>
     <span style={{ fontWeight: 700, color: calc.refiTest2Pass ? T.green : T.red, fontFamily: FONT }}>{calc.refiBreakevenMonths} mos</span>
     <span style={{ color: T.textTertiary }}>24 months</span>
    </div>
    <div style={{ height: 14, background: T.ringTrack, borderRadius: 99, overflow: "hidden", position: "relative" }}>
     <div style={{ height: "100%", width: `${Math.min(100, (calc.refiBreakevenMonths / 24) * 100)}%`, background: calc.refiTest2Pass ? T.green : T.red, borderRadius: 99, transition: "width 0.5s" }} />
    </div>
   </div>}
   <Note color={calc.refiTest2Pass ? T.green : T.orange}>Under 2 years means you recoup closing costs quickly. If you plan to stay shorter than the breakeven period, the refi doesn't pay for itself.</Note>
  </Card>
 </Sec>
 <Sec title="Test 3: Accelerated Payoff">
  <Card>
   {calc.refiMonthlySavings > 0 ? <>
    <div style={{ fontSize: 13, color: T.textSecondary, marginBottom: 10 }}>If you take your <strong style={{ color: T.green }}>{fmt(calc.refiMonthlySavings)}/mo</strong> savings and apply it as extra principal:</div>
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, textAlign: "center" }}>
     <div><div style={{ fontSize: 11, color: T.textTertiary }}>Current Payoff</div><div style={{ fontSize: 18, fontWeight: 700, fontFamily: FONT }}>{calc.refiAccelPayoff.curPayoffMos}<span style={{ fontSize: 12 }}> mos</span></div><div style={{ fontSize: 11, color: T.textTertiary }}>{(calc.refiAccelPayoff.curPayoffMos / 12).toFixed(1)} yrs</div></div>
     <div><div style={{ fontSize: 11, color: T.textTertiary }}>New + Extra</div><div style={{ fontSize: 18, fontWeight: 700, fontFamily: FONT, color: T.blue }}>{calc.refiAccelPayoff.newPayoffMos}<span style={{ fontSize: 12 }}> mos</span></div><div style={{ fontSize: 11, color: T.textTertiary }}>{(calc.refiAccelPayoff.newPayoffMos / 12).toFixed(1)} yrs</div></div>
     <div><div style={{ fontSize: 11, color: T.textTertiary }}>Faster By</div><div style={{ fontSize: 18, fontWeight: 700, fontFamily: FONT, color: calc.refiAccelPayoff.yearsFaster >= 1 ? T.green : T.red }}>{calc.refiAccelPayoff.yearsFaster.toFixed(1)}<span style={{ fontSize: 12 }}> yrs</span></div></div>
    </div>
    <Note color={calc.refiTest3Pass ? T.green : T.orange}>{calc.refiTest3Pass ? "Reinvesting savings accelerates payoff by 1+ year. The refi creates real wealth." : "Savings don't accelerate payoff enough. Consider if other benefits (cash flow, dropping MI) still make it worthwhile."}</Note>
   </> : <Note color={T.orange}>No monthly savings to reinvest. This test requires a lower P&I payment on the new loan.</Note>}
  </Card>
 </Sec>
 <Card style={{ marginTop: 8, background: T.pillBg }}>
  <div style={{ fontSize: 12, color: T.textTertiary, lineHeight: 1.6, textAlign: "center" }}>The 3-Point Refi Test is a framework by Three Point Thursday. Not all 3 points need to pass, but if they do, the refi is a no-brainer.</div>
 </Card>
 {/* ── Cost of Waiting / Breakeven Analysis ── */}
 {calc.refiPiMiSavings > 0 && calc.refiCostOfWaiting.length > 0 && (
  <Sec title="Cost of Waiting">
   <Card>
    <div style={{ fontSize: 13, color: T.textSecondary, lineHeight: 1.5, marginBottom: 14 }}>
     If you <strong>wait</strong> for rates to drop further, how long would a future lower-rate refi take to <strong>catch up</strong> to the savings you missed by not refinancing now?
    </div>
    <div style={{ fontSize: 11, fontWeight: 600, color: T.textTertiary, letterSpacing: 1, marginBottom: 8, textTransform: "uppercase" }}>Breakeven Months to Recoup Lost Savings</div>
    {/* Header row */}
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr 1fr", gap: 0, fontSize: 10, fontWeight: 700, color: T.textTertiary, paddingBottom: 6, borderBottom: `2px solid ${T.separator}` }}>
     <span>Wait for</span>
     <span style={{ textAlign: "center" }}>1 Year</span>
     <span style={{ textAlign: "center" }}>2 Years</span>
     <span style={{ textAlign: "center" }}>3 Years</span>
     <span style={{ textAlign: "center" }}>4 Years</span>
    </div>
    {/* Data rows */}
    {calc.refiCostOfWaiting.map((row, i) => (
     <div key={i} style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr 1fr", gap: 0, padding: "8px 0", borderBottom: `1px solid ${T.separator}`, fontSize: 12, alignItems: "center" }}>
      <span style={{ fontWeight: 600, color: T.text }}>-{row.drop}%</span>
      {row.years.map((cell, j) => (
       <span key={j} style={{ textAlign: "center", fontFamily: FONT, fontWeight: 600, fontSize: 11, color: cell.breakeven >= 120 ? T.red : cell.breakeven >= 60 ? T.orange : T.green }}>
        {cell.breakeven >= 999 ? "Never" : cell.breakeven >= 120 ? `${Math.round(cell.breakeven / 12)}+ yrs` : `${cell.breakeven} mo`}
       </span>
      ))}
     </div>
    ))}
    {/* Legend */}
    <div style={{ marginTop: 12, padding: "10px 12px", background: T.pillBg, borderRadius: 10, fontSize: 11, color: T.textTertiary, lineHeight: 1.6 }}>
     <strong>How to read:</strong> If you wait <strong>2 years</strong> hoping rates drop <strong>0.50%</strong>, the lost savings during that wait would take the future refi's savings a certain number of months to recoup. High numbers mean <strong>don't wait</strong>.
    </div>
    {/* Lost savings summary */}
    <div style={{ marginTop: 10, display: "grid", gridTemplateColumns: "1fr 1fr 1fr 1fr", gap: 6 }}>
     {[1, 2, 3, 4].map(yr => (
      <div key={yr} style={{ background: T.inputBg, borderRadius: 10, padding: "8px 6px", textAlign: "center" }}>
       <div style={{ fontSize: 14, fontWeight: 700, color: T.red, fontFamily: FONT }}>{fmt(calc.refiPiMiSavings * yr * 12)}</div>
       <div style={{ fontSize: 9, color: T.textTertiary, marginTop: 2 }}>Lost if wait {yr}yr</div>
      </div>
     ))}
    </div>
   </Card>
  </Sec>
 )}
 <GuidedNextButton />
 </>);
 const TABS = [["overview","Overview"],
  // Flip Deal: Kim Silverman's Fix & Flip intake form (Chris 2026-12-04),
  // there while the loan type is Fix & Flip.
  ...(isFlip(loanType) && !isRefi ? [["flipdeal","Flip Deal"]] : []),
  // All In One: the comparison simulator, there while the loan type is All In One.
  ...(isAio(loanType) ? [["aio","All In One"]] : []),
  // Loan timeline — only once Ops has saved a snapshot of this client's loan
  // in process (liveLoan). Leads and pre-approvals never see it.
  ...(liveLoan ? [["timeline","Loan timeline"]] : []),
  // My Home — the client's own Homebot home report (2026-10-21). Only shown
  // when Ops returned a report link for the signed-in email (homeReportLink).
  ...(homeReportLink ? [["myhome","My Home"]] : []),
  // setup, income, debts, assets, qualify, tax, amort folded into Overview and
  // hidden from the sidebar (2026-05-21, per Christo). calc + costs were folded
  // earlier. All of these remain routable tabs — Overview's jump links (setTab)
  // and deep links still resolve; they're just removed from the nav rail.
  // A standalone HELOC keeps the first mortgage, so there's no old-vs-new
  // refi to summarize or test; its numbers live in the HELOC panel.
  ...(isRefi && loanType !== "HELOC" ? [["refi","Refi Summary"], ...(showRefi3 ? [["refi3","3-Point Test"]] : [])] : []),
  // Tabs below are gated only by the module/feature toggles they belong to —
  // never by flow (guided vs standard). Christo 2026-06-02: every tab shows in
  // every flow.
  ...(ownsProperties ? [["reo","REO"]] : []),
  // Compare gets its own sidebar tab (Christo 2026-07-03) — side-by-side of all
  // saved loan options. Available on every device (unlike Workspace, which is
  // the desktop-only multi-pane editor).
  ["compare","Compare"],
  ...(isDesktop ? [["workspace","Workspace"]] : []),
  ...(hasSellProperty ? [["sell","Seller Net"]] : []),
  ...(showInvestor ? [["invest","Investor"]] : []),
  ...((firstTimeBuyer || showRentVsBuy) && !isRefi ? [["rentvbuy","Rent vs Buy"]] : []),
  ["learn","Learn"],
  ...(showProp19 ? [["prop19","Prop 19"]] : []),
  // Deal Team — per-client contact roster (borrowers, loan team, agents,
  // escrow/title/insurance). Shared with Ops; borrowers get a read-only
  // tap-to-call view. (2026-07-06)
  ["team","Team"],
  // Notes — the LO's notes, calc lines and pasted screenshots (2026-11-29).
  // Borrowers see it only when the LO made it visible to the client.
  ...(showNotesTab ? [["notes","Notes"]] : []),
  // Share sits right under Team (Chris 2026-11-23).
  ["summary","Share"],
  // My Pipeline — LO-only view of THEIR Ops/Arive loans (B5, 2026-07-17).
  // Gated on a live LO session AND not borrower mode: borrowers must never
  // see this tab (the render block re-checks the same gate).
  ...(isCloud && !isBorrower ? [["pipeline","Pipeline"]] : []),
  // Changes — what the borrower side changed, who and when (Chris
  // 2026-12-03). Loan officer and their team ONLY: never in borrower mode,
  // never followed into (LO_ONLY_TABS), and Ops refuses anyone off the
  // team roster.
  ...(canSeeChanges ? [["changes","Changes"]] : []),
  // Settings is now visible to borrowers too (2026-05-12, per Christo: "i want
  // them all to have the same view"). Multi-client BorrowerPicker remains
  // broker-only via the gate inside UnifiedHeader.jsx line 337.
  ["settings","Settings"]];
 const visibleTabs = TABS.map(([k]) => k).filter(k => isTabUnlocked(k));
 // ═══ "ON THIS PAGE" SECTION INDEX (Standard-mode sidebar table of contents) ═══
 // Mirrors the section ORDER + visibility conditions in OverviewTab.jsx. Each
 // `id` matches a <CollapsibleSection id="..."> rendered there, so a click can
 // scroll-jump straight to it. KEEP THIS IN SYNC WITH OverviewTab.jsx — if a
 // section is added/removed/reordered there, mirror it here. Conditional rows
 // use the same guards as OverviewTab so the list never lists a hidden section.
 const OVERVIEW_SECTIONS = [
  { id: "overview-setup",         label: "Quick Start" },
  { id: "overview-payment",       label: "Monthly Payment" },
  // Purchase: Pre-Qualified? sits right under Monthly Payment. Refi: after Costs.
  ...(!isRefi ? [{ id: "overview-qualification", label: "Pre-Qualified?" }, { id: "overview-modules", label: "Add Sections" }] : []),
  ...(isRefi && loanType !== "HELOC" ? [{ id: "overview-refi", label: "Refi Summary" }] : []),
  ...(isRefi && showRefi3 && loanType !== "HELOC" ? [{ id: "overview-refi3", label: "3-Point Test" }] : []),
  { id: "overview-costs",         label: isRefi ? "Refi Costs" : "Costs" },
  ...(showRateLadder && calc.qualMethod !== "flip" ? [{ id: "overview-rateladder", label: "Rate & Points" }] : []),
  ...(isRefi ? [{ id: "overview-qualification", label: "Pre-Qualified?" }] : []),
  { id: "overview-assets",        label: "Assets" },
  { id: "overview-credit",        label: "Credit" },
  { id: "overview-debts",         label: "Debts" },
  ...(ownsProperties ? [{ id: "overview-reo", label: "REO" }] : []),
  ...(hasSellProperty ? [{ id: "overview-seller", label: "Seller Net" }] : []),
  ...(calc.qualMethod !== "flip" ? [{ id: "overview-income", label: "Income" }] : []),
  ...(vaResidualOn ? [{ id: "overview-varesidual", label: "VA Residual" }] : []),
  { id: "overview-dti",           label: calc.qualMethod === "flip" ? "Fix & Flip" : calc.qualMethod === "dscr" ? "DSCR" : calc.qualMethod === "assets" ? "Asset Qualifier" : "DTI" },
  // Fix & Flip: no income, max-price, tax-savings or 30-year equity story.
  ...(!isRefi && calc.qualMethod !== "flip" ? [{ id: "overview-afford", label: "What Can I Qualify For?" }] : []),
  ...(!isRefi && calc.qualMethod !== "flip" ? [{ id: "overview-tax", label: "Tax Savings" }] : []),
  ...(calc.qualMethod !== "flip" ? [{ id: "overview-equity", label: "Equity" }] : []),
  ...((showRentVsBuy && !isRefi && calc.qualMethod !== "flip") ? [{ id: "overview-rentvbuy", label: "Rent vs Buy" }] : []),
  ...(showInvestor ? [{ id: "overview-investor", label: "Investor" }] : []),
  ...((showProp19 && propertyState === "California" && !isRefi) ? [{ id: "overview-prop19", label: "Prop 19" }] : []),
 ];
 const moreSheetTabs = TABS.filter(([k]) => !BAR_TAB_KEYS.includes(k) && k !== "workspace");
 // ═══ NEW on an add-on tab that just appeared (Chris 2026-12-04) ═══
 // Picking Fix & Flip adds Flip Deal, a refinance adds Refi Summary, and so
 // on: the tab (and its jump-list row) wears NEW until it is opened. Rules in
 // lib/newTabs.js. Nothing is new while a file, client or scenario loads in.
 const [newKeys, setNewKeys] = useState([]);
 const navKeyStr = [...TABS.map(([k]) => k), ...OVERVIEW_SECTIONS.map((x) => x.id)].join("|");
 const newFileKey = [activeScenarioId || "", scenarioName || "", activeBorrower?.id || "", loaded ? 1 : 0, borrowerLoading ? 1 : 0].join("|");
 const newSeen = useRef({ file: null, keys: null, at: 0 });
 useEffect(() => {
  const was = newSeen.current, now = Date.now();
  const next = navKeyStr.split("|");
  if (was.file !== newFileKey) { newSeen.current = { file: newFileKey, keys: next, at: now }; setNewKeys([]); return; }
  newSeen.current = { ...was, keys: next };
  setNewKeys((m) => nextNewKeys({ prev: was.keys, next, marked: m, settling: now - was.at < NEW_SETTLE_MS }));
 }, [navKeyStr, newFileKey]);
 useEffect(() => { setNewKeys((m) => seenKey(m, tab)); }, [tab]);
 useEffect(() => { if (tab === "overview") setNewKeys((m) => seenKey(m, currentSectionId)); }, [tab, currentSectionId]);
 const newPill = (key) => (
  <span key={key} aria-label="new" style={{ fontFamily: MONO, fontSize: 9.5, fontWeight: 600, letterSpacing: "0.08em", lineHeight: 1, color: "#fff", background: T.blue, borderRadius: 9999, padding: "3px 6px", flexShrink: 0 }}>NEW</span>
 );
 const newDot = <span aria-label="new" style={{ position: "absolute", top: 5, right: 9, width: 7, height: 7, borderRadius: 4, background: T.blue }} />;
 // Bar / sheet tab switch — same body as the drawer's renderTabItem click.
 // Re-tapping the active Overview tab scrolls to top (the one sanctioned
 // re-tap gesture). Locked tabs (guided flow) are a no-op, as in the drawer.
 const goTab = (k) => {
  if (!isTabUnlocked(k)) return;
  setMoreSheetOpen(false); setSectionSheetOpen(false); setMobileMenuOpen(false);
  if (k === tab) { try { window.scrollTo({ top: 0, behavior: "smooth" }); } catch (e) { window.scrollTo(0, 0); } return; }
  setTab(k);
  const mc = document.querySelector('.bp-main-content'); if (mc) mc.scrollTop = 0;
  try { window.scrollTo({ top: 0 }); } catch (e) {}
 };
 // Jump to an Overview section: make sure we're on the Overview tab, then scroll
 // the section into view. Polls briefly because OverviewTab is lazy-loaded and
 // may not be mounted on the same frame we switch tabs. scroll-margin-top (CSS,
 // [id^="overview-"]) keeps the sticky header from covering the section.
 const jumpToSection = (sectionId) => {
  if (!isDesktop) setMobileMenuOpen(false);
  // Refi steps show one step at a time: let the Overview switch to the step
  // that holds this section first; the retry below then finds it.
  try { window.dispatchEvent(new CustomEvent("bp:show-section", { detail: { id: sectionId } })); } catch { /* old browser */ }
  const tryScroll = (attempts) => {
   const el = document.getElementById(sectionId);
   if (el) { el.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
   if (attempts > 0) setTimeout(() => tryScroll(attempts - 1), 80);
  };
  if (tab !== "overview") { setTab("overview"); setTimeout(() => tryScroll(10), 90); }
  else tryScroll(10);
 };
 // Switching clients lands on the Overview at the top of Monthly Payment
 // (Chris 2026-12-03), once the new client's scenario has loaded. Not for the
 // refresh restore, a borrower's own view or the split-view pane.
 const clientTopPendingRef = useRef(false);
 const clientTopPrevRef = useRef(null);
 React.useEffect(() => {
  const id = activeBorrower?.id ?? null;
  if (id === clientTopPrevRef.current) return;
  clientTopPrevRef.current = id;
  if (id == null || isBorrower || EMBED === "pane") return;
  if (skipClientTopRef.current) { skipClientTopRef.current = false; return; }
  clientTopPendingRef.current = true;
 }, [activeBorrower?.id, isBorrower]);
 React.useEffect(() => {
  if (!clientTopPendingRef.current || borrowerScenariosLoading || !activeBorrower?.id) return;
  clientTopPendingRef.current = false;
  // On a phone the docks (tax site, Side Notes, Live PDF) cover the whole
  // screen, so close them or Monthly Payment is hidden under one (Chris
  // 2026-12-03). A desktop keeps them beside the page.
  if (!isDesktop) { setMobileMenuOpen(false); setTaxPanelOpen(false); setSideOpen(false); setRefiPreviewOpen(false); }
  try { window.dispatchEvent(new CustomEvent("bp:show-section", { detail: { id: "overview-payment" } })); } catch { /* old browser */ }
  const tryScroll = (attempts) => {
   const el = document.getElementById("overview-payment");
   if (el) { el.scrollIntoView({ behavior: "auto", block: "start" }); return; }
   if (attempts > 0) setTimeout(() => tryScroll(attempts - 1), 80);
  };
  if (tab !== "overview") setTab("overview");
  setTimeout(() => tryScroll(15), 120);
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [borrowerScenariosLoading, activeBorrower?.id]);
 // ── Mobile chrome effects (2026-09-06) ──
 // Sticky payment pill: hide on scroll-down, show on scroll-up, always shown
 // near the top. 8px hysteresis so momentum jitter doesn't flicker it.
 React.useEffect(() => {
  if (isDesktop || appMode !== "blueprint") { setStickyPillHidden(false); return; }
  let last = window.scrollY || 0, ticking = false;
  const onScroll = () => {
   if (ticking) return; ticking = true;
   requestAnimationFrame(() => {
    const y = window.scrollY || 0;
    if (y < 80) setStickyPillHidden(false);
    else if (y - last > 8) setStickyPillHidden(true);
    else if (last - y > 8) setStickyPillHidden(false);
    last = y; ticking = false;
   });
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  return () => window.removeEventListener("scroll", onScroll);
 }, [isDesktop, appMode]);
 // Overview scroll-spy for the "On this page" pill label: the last section
 // whose top has scrolled up to (or past) the header bottom is "current".
 const overviewSectionKey = OVERVIEW_SECTIONS.map((x) => x.id).join(",");
 React.useEffect(() => {
  // Runs on desktop too (Chris 2026-12-02): the sidebar's "Overview: Jump to"
  // list highlights the section on screen, same as the phone pill.
  if (appMode !== "blueprint" || tab !== "overview" || skillLevel === "guided") return;
  const ids = overviewSectionKey ? overviewSectionKey.split(",") : [];
  let ticking = false;
  const spy = () => {
   if (ticking) return; ticking = true;
   requestAnimationFrame(() => {
    ticking = false;
    const hv = parseInt(getComputedStyle(document.documentElement).getPropertyValue("--bp-header-h"), 10) || 92;
    let cur = ids[0] || "overview-setup";
    for (const id of ids) { const el = document.getElementById(id); if (el && el.getBoundingClientRect().top <= hv + 48) cur = id; }
    // At the very bottom the last short sections can never reach the header:
    // pick the last one whose top is on screen so the end of the list lights up.
    const doc = document.documentElement;
    if (window.innerHeight + (window.scrollY || 0) >= doc.scrollHeight - 4) {
     for (const id of ids) { const el = document.getElementById(id); if (el) { const t = el.getBoundingClientRect().top; if (t < window.innerHeight - 80) cur = id; } }
    }
    setCurrentSectionId((prev) => (prev === cur ? prev : cur));
   });
  };
  spy();
  window.addEventListener("scroll", spy, { passive: true });
  return () => window.removeEventListener("scroll", spy);
 }, [isDesktop, appMode, tab, skillLevel, overviewSectionKey]);
 // Keep the lit "Jump to" row visible when the sidebar is taller than the
 // window: scroll only the sidebar's own scroller, never the page.
 React.useEffect(() => {
  if (!isDesktop || tab !== "overview") return;
  const row = document.querySelector('.bp-sidebar-item[aria-current="location"]');
  if (!row) return;
  let box = row.parentElement;
  while (box && box !== document.body) {
   const oy = getComputedStyle(box).overflowY;
   if ((oy === "auto" || oy === "scroll") && box.scrollHeight > box.clientHeight) break;
   box = box.parentElement;
  }
  if (!box || box === document.body) return;
  const r = row.getBoundingClientRect(), b = box.getBoundingClientRect();
  if (r.top < b.top + 8) box.scrollTop -= (b.top + 8 - r.top);
  else if (r.bottom > b.bottom - 8) box.scrollTop += (r.bottom - b.bottom + 8);
 }, [currentSectionId, isDesktop, tab]);
 // Android hardware back (Capacitor): close open mobile chrome first, then
 // fall back to Overview, then let the app exit. iOS never fires this.
 React.useEffect(() => {
  if (isDesktop || !Capacitor.isNativePlatform?.()) return;
  let handle = null, cancelled = false;
  CapApp.addListener("backButton", () => {
   if (moreSheetOpen) setMoreSheetOpen(false);
   else if (sectionSheetOpen) setSectionSheetOpen(false);
   else if (mobileMenuOpen) setMobileMenuOpen(false);
   else if (appMode === "blueprint" && tab !== "overview") setTab("overview");
   else CapApp.exitApp();
  }).then((h) => { if (cancelled) h.remove(); else handle = h; }).catch(() => {});
  return () => { cancelled = true; if (handle) handle.remove(); };
 }, [isDesktop, moreSheetOpen, sectionSheetOpen, mobileMenuOpen, tab, appMode]);
 // Swipe navigation between apps REMOVED (Christo 2026-07-24): accidental
 // horizontal swipes kept flipping Blueprint→PricePoint mid-scroll. Apps are
 // switched via the sidebar/mode toggle only. Handlers are inert no-ops so the
 // attachment points don't need touching (and a future gesture can slot back in).
 const handleTouchStart = () => {};
 const handleTouchEnd = () => {};
 // Auto-scroll tab bar to center active tab
 React.useEffect(() => {
  if (!tabBarRef.current) return;
  const activeBtn = tabBarRef.current.querySelector(`[data-tab="${tab}"]`);
  if (activeBtn) {
   const container = tabBarRef.current;
   const scrollLeft = activeBtn.offsetLeft - container.offsetWidth / 2 + activeBtn.offsetWidth / 2;
   container.scrollTo({ left: scrollLeft, behavior: "smooth" });
  }
 }, [tab]);
 const dpOk = isRefi ? true : calc.dpWarning === null;
 const refiLtvOk = !isRefi ? true
  : calc.heloc.standalone ? (calc.heloc.line.cltv > 0 ? calc.heloc.line.cltv <= HELOC_RULES.maxCltv + 1e-9 : null)
  : (calc.refiNewLTV > 0 ? calc.refiNewLTV <= (refiPurpose === "Cash-Out" ? 0.80 : 0.95) : null);
 const refiLtvCheck = refiLtvOk === true ? "Good!" : refiLtvOk === false ? "High" : "—";
 const allGood = isRefi
  ? calc.ficoCheck === "Good!" && calc.dtiCheck === "Good!" && refiLtvCheck === "Good!"
  : calc.ficoCheck === "Good!" && calc.dtiCheck === "Good!" && calc.cashCheck === "Good!" && calc.resCheck === "Good!" && dpOk;
 const someGood = isRefi
  ? calc.ficoCheck === "Good!" || calc.dtiCheck === "Good!" || refiLtvCheck === "Good!"
  : calc.ficoCheck === "Good!" || calc.dtiCheck === "Good!" || calc.cashCheck === "Good!" || calc.resCheck === "Good!" || dpOk;
 const qualStatus = allGood ? "approved" : someGood ? "almost" : "none";
 const refiPillarCount = [calc.ficoCheck, calc.dtiCheck, refiLtvCheck].filter(c => c === "Good!").length;
 // Live PDF (Christo 2026-10-31: the old pill sat unnoticed above "Your
 // Current Loan" on Setup only). A solid blue header button on every refi
 // tab: desktop toggles the docked Refi Summary preview, phones (no docked
 // preview) open the PDF itself.
 // ── Pull the tax bill (Chris 2026-12-04) ──
 // The current owner's bill for the property address fills the tax rate, the
 // fixed assessments and, on a purchase, the seller's yearly taxes in Side
 // Notes (a refinance fills the owner's own yearly bill). The county's bill
 // where it can be read, else the listing record's tax history, which is
 // shown as an estimate. A typed figure still wins afterwards, and Undo puts
 // back what was there. Rules in lib/taxBill.js; the lookup is api/tax-bill.js.
 // A loan officer's pull also leaves a block on this scenario's Notes page
 // (figures, the fixed assessments line by line, source and date). Undo takes
 // it back. Nobody else can write Notes, so their pulls leave nothing there.
 const taxNoteRef = useRef(null);
 const taxBill = useTaxBill({
  address: propertyTBD ? "" : propertyAddress, city, county: propertyCounty, state: propertyState,
  enabled: !scenarioReadOnly && appMode === "blueprint",
  cityRatePct: (calc.autoTaxRate || 0) * 100,
  snapshot: () => ({ fixedAssessments, fixedAssessmentsAuto, taxRateLocked, taxBaseRateOverride, sellerTaxes: sideNotes.sellerTaxes, refiAnnualTax }),
  apply: (f, bill) => {
   if (f.fixed !== null) setFixedAssessmentsManual(f.fixed);
   if (f.ratePct) { setTaxRateLocked(false); setTaxBaseRateOverride(f.ratePct); }
   if (isRefi) setRefiAnnualTax(f.sellerTaxes);
   else setSideNotes(prev => normalizeSideNotes({ ...prev, sellerTaxes: f.sellerTaxes }));
   taxNoteRef.current = null;
   const text = isCloud && !isBorrower && !notesApi.readOnly && notesApi.status === "ready" ? billNoteText(bill, f) : "";
   if (!text) return { noted: false };
   const id = `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
   notesApi.update(n => {
    const r = upsertBillNote(n.blocks, text, id);
    taxNoteRef.current = { was: r.was, text };
    return { ...n, blocks: r.blocks };
   });
   return { noted: true };
  },
  restore: (b) => {
   setFixedAssessments(b.fixedAssessments); setFixedAssessmentsAuto(b.fixedAssessmentsAuto);
   setTaxRateLocked(b.taxRateLocked); setTaxBaseRateOverride(b.taxBaseRateOverride);
   if (isRefi) setRefiAnnualTax(b.refiAnnualTax);
   else setSideNotes(prev => normalizeSideNotes({ ...prev, sellerTaxes: b.sellerTaxes }));
   const note = taxNoteRef.current;
   taxNoteRef.current = null;
   if (note) notesApi.update(n => ({ ...n, blocks: revertBillNote(n.blocks, note.was, note.text) }));
  },
 });
 // ── PricePoint's Add to Blueprint (Chris 2026-12-04) ──
 // The home on PricePoint's screen comes into the open scenario: price,
 // address, ZIP (and so the county), property type, and the HOA dues when the
 // listing states them. Insurance goes back to the estimate for this price
 // and type, and the tax bill is pulled for the address once it is in. With
 // PricePoint in the split pane Blueprint stays where it is; full screen, it
 // opens. Returns an undo that puts every field back.
 const ppBillPullRef = useRef("");
 const addHomeFromPricePoint = ({ price, state, city: toCity, zip, address, propertyType, hoa: hoaDues, tab: toTab }) => {
  if (scenarioReadOnly) { setAppMode("blueprint"); return null; }
  const before = { salesPrice, propertyState, city, propertyZip, propertyCounty, propertyAddress, addressInput, propertyTBD, propType, hoa, annualIns, annualInsAuto };
  const z = zip && String(zip).length === 5 ? lookupZip(String(zip)) : null;
  if (price) setSalesPrice(price);
  if (z) { setPropertyState(z.state); setCity(z.city); setPropertyCounty(z.county); }
  else { if (state) setPropertyState(state); if (toCity) setCity(toCity); }
  if (zip) setPropertyZip(zip);
  if (address) {
   const newHome = address !== propertyAddress || propertyTBD;
   setPropertyAddress(address); setAddressInput(address); setPropertyTBD(false);
   const pt = { "Single Family": "Single Family", Condo: "Condo", Townhouse: "Townhouse" }[propertyType];
   if (pt) setPropType(pt);
   // The dues the listing states; a different home never keeps the last one's.
   if (hoaDues > 0) setHoa(hoaDues); else if (newHome) setHoa(0);
   if (!isRefi) setAnnualInsAuto(true);
   ppBillPullRef.current = address;
  }
  const paneIsPricePoint = splitMode && splitApp === "pricepoint";
  if (!paneIsPricePoint) setAppMode("blueprint");
  setTab(toTab || "calc");
  return () => {
   ppBillPullRef.current = "";
   setSalesPrice(before.salesPrice); setPropertyState(before.propertyState); setCity(before.city); setPropertyZip(before.propertyZip); setPropertyCounty(before.propertyCounty);
   setPropertyAddress(before.propertyAddress); setAddressInput(before.addressInput); setPropertyTBD(before.propertyTBD);
   setPropType(before.propType); setHoa(before.hoa); setAnnualInsAuto(before.annualInsAuto); setAnnualIns(before.annualIns);
  };
 };
 useEffect(() => {
  const want = ppBillPullRef.current;
  if (!want || propertyTBD || propertyAddress !== want || !taxBill.canPull) return;
  ppBillPullRef.current = "";
  taxBill.pull();
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [propertyAddress, propertyTBD, propertyCounty, taxBill.canPull]);
 // ── Side Notes: what the panel reads ──
 // Views of figures the Blueprint already has; the only stored inputs are
 // the few under sideNotes (lib/sideNotes.js).
 const closeSideNotes = () => { setSideOpen(false); try { localStorage.setItem('bp_side_notes_open', '0'); } catch { /* ignore */ } };
 const toggleSideNotes = () => { if (sideShown) closeSideNotes(); else openSideNotes(); };
 let sidePanelProps = null;
 if (sideShown) {
  const california = propertyState === "California";
  // A refinance with a real tax bill has no price × rate story to show.
  const taxFromBill = isRefi && !refiTaxAssessedMode && refiAnnualTax > 0;
  const sideYearly = isRefi ? (calc.refiNewMonthlyTax || 0) * 12 : (calc.yearlyTax || 0);
  const showSupplemental = !isRefi && california;
  const escTaxOn = isRefi ? !!calc.refiNewEscrowTax : !!calc.purchEscTax;
  const escInsOn = isRefi ? !!calc.refiNewEscrowIns : !!calc.purchEscIns;
  const escTaxMo = isRefi ? (calc.refiNewMonthlyTax || 0) : (calc.monthlyTax || 0);
  const escInsMo = isRefi ? (calc.refiNewMonthlyIns || 0) : (calc.ins || 0);
  const sideReadOnly = isBorrower || scenarioReadOnly;
  const me = String(auth?.user?.email || "").toLowerCase();
  const watchers = leadOn ? sync.onlineUsers.filter(u => u.user_type !== 'lo' && String(u.email || "").toLowerCase() !== me) : [];
  const clientName = String(activeBorrower?.name || borrowerName || "").trim();
  // Mortgage insurance: the loan's own figures, whichever kind it carries.
  const miLoan = isRefi ? (calc.refiNewLoanAmt || 0) : (calc.baseLoan || 0);
  const miValue = isRefi ? (refiHomeValue || 0) : (calc.ltv > 0 ? miLoan / calc.ltv : salesPrice);
  const miLtv = miValue > 0 ? miLoan / miValue : 0;
  const miRate = isRefi ? (calc.refiMiRate || 0) : loanType === "Conventional" ? (calc.pmiRate || 0) : loanType === "FHA" ? (calc.fhaMipRate || 0) : loanType === "USDA" ? 0.0035 : 0;
  const miMonthly = isRefi ? (calc.refiNewMI || 0) : (calc.monthlyMI || 0);
  const miBucket = (l) => (l * 100 > 95 ? 97 : l * 100 > 90 ? 95 : l * 100 > 85 ? 90 : 85);
  const pmiCustom = !pmiRateLocked && pmiRateOverride > 0;
  const pmiChart = (l) => (pmiChartOverrides && pmiChartOverrides[miBucket(l)] > 0 ? pmiChartOverrides[miBucket(l)] / 100 : 0);
  const miKind = miMonthly <= 0 || miRate <= 0 ? "none" : loanType === "Conventional" ? "pmi" : loanType === "FHA" ? "mip" : loanType === "USDA" ? "usda" : "none";
  const sideMi = {
   kind: miKind,
   why: loanType === "Conventional" ? "No PMI: the loan is at or under 80% of the home's value."
    : loanType === "FHA" || loanType === "USDA" ? "Enter a price and loan amount to see the mortgage insurance."
    : `No monthly mortgage insurance on ${/^[AEIOU]/.test(loanType) ? "an" : "a"} ${loanType} loan.`,
   loan: miLoan, ltv: miLtv, rate: miRate, monthly: miMonthly,
   fico: creditScore > 0 ? creditScore : 700, ficoNote: creditScore > 0 ? null : "assumed until a score is entered",
   rateNote: miKind !== "pmi" ? null : pmiCustom ? "your custom rate" : pmiChart(miLtv) ? "from your PMI chart" : pmiSource === "uwm" ? "from UWM's rate card" : "from the rate card",
   // What more down would save: purchases only, and not under a custom rate,
   // which is one number for this loan, not a card.
   byDown: miKind === "pmi" && !isRefi && !pmiCustom ? pmiByDown({ price: salesPrice, rateFor: (l) => pmiChart(l) || (calc.pmiCardRate ? calc.pmiCardRate(l) : getPMIRate(l, creditScore)) }) : null,
   // The row this loan sits in. Under 3% down there isn't one.
   curDown: miLtv > 0.9701 ? null : { 97: 3, 95: 5, 90: 10, 85: 15 }[miBucket(miLtv)],
   removal: miKind !== "none" ? miRemoval({ kind: miKind, ltv: miLtv, termYears: term }) : null,
   drop: miKind === "pmi" ? pmiDropOff({ loan: miLoan, annualRate: rate, termYears: term, value: miValue, firstPayment: calc.firstPayDate || null }) : null,
   lifeNote: miKind === "mip" ? (miLtv > 0.90 ? "FHA mortgage insurance stays for the life of the loan when the down payment is under 10%." : "With 10% or more down, FHA mortgage insurance comes off after 11 years.")
    : miKind === "usda" ? "The USDA annual fee stays for the life of the loan." : null,
  };
  // Blank rows (no employer, no income) stay off the card.
  const sideIncomeRows = (calc.incomeRows || []).filter(r => r.monthly > 0 || r.source)
   .map(r => ({ ...r, who: String(borrowerNames[r.borrower] || "").trim() || `Borrower ${r.borrower}` }));
  sidePanelProps = {
   who: [!isBorrower ? clientName : "", isRefi ? "Refinance" : "Purchase"].filter(Boolean).join(" · ").toUpperCase(),
   isRefi, california, readOnly: sideReadOnly,
   showShared: !isBorrower && isCloud && !!activeBorrower,
   tax: {
    breakdown: !taxFromBill, place: city || (propertyCounty ? `${propertyCounty} County` : ""),
    price: salesPrice, exemption: calc.exemption || 0, taxable: calc.taxableValue || 0, rate: calc.taxRate || 0,
    baseTax: calc.baseTax || 0, fixed: calc.yearlyFixedAssess || 0,
    yearly: sideYearly, monthly: sideYearly / 12, effective: salesPrice > 0 ? sideYearly / salesPrice : 0,
    showSupplemental, supplemental: showSupplemental ? supplementalEstimate({ yearlyTax: sideYearly, sellerTaxes: sideNotes.sellerTaxes }) : null,
    bill: sideReadOnly ? null : taxBill,
   },
   escrow: {
    on: escTaxOn || escInsOn, taxOn: escTaxOn, insOn: escInsOn,
    schedule: escrowSchedule({
     closingMonth, monthlyTax: escTaxOn ? escTaxMo : 0, monthlyIns: escInsOn ? escInsMo : 0,
     startingBalance: (escTaxOn ? escTaxMo * calc.escrowTaxMonths : 0) + (escInsOn ? escInsMo * calc.escrowInsMonths : 0),
     insMonth: calc.insRenewalMonth || closingMonth,
    }),
   },
   dates: keyDates({ closing: calc.closeDate, notes: sideNotes, isRefi, california }),
   mi: sideMi,
   assets: {
    rows: assets.map(a => ({ id: a.id, name: String(a.bank || "").trim() || a.type || "Account", type: a.type || "", value: a.value || 0, forClosing: a.forClosing || 0 })),
    saleProceeds: calc.saleProceedsAsset || 0,
    // calc's totals already include the sale proceeds.
    total: calc.totalAssetValue || 0, forClosing: calc.totalForClosing || 0, reserves: calc.totalReserves || 0,
    need: calc.cashToClose || 0, reserveMonths: calc.reserveMonths || 0, reservesReq: calc.reservesReq || 0,
   },
   // Income used to qualify: calc's own rows and totals, so the card adds
   // up to the same qualifying income the DTI is run on.
   income: {
    rows: sideIncomeRows, showWho: new Set(sideIncomeRows.map(r => r.borrower)).size > 1,
    other: Math.max(0, (calc.monthlyIncome || 0) - (calc.employmentMonthlyIncome || 0)),
    rental: Math.max(0, (calc.qualifyingIncome || 0) - (calc.monthlyIncome || 0)),
    monthly: calc.qualifyingIncome || 0,
    dti: calc.qualMethod === "dti" && calc.qualifyingIncome > 0 && calc.yourDTI != null
     ? { payments: calc.totalPayment || 0, ratio: calc.yourDTI, max: calc.maxDTI || 0 } : null,
    qualNote: calc.qualMethod === "dscr" ? "This loan qualifies on the property's rent, not on income."
     : calc.qualMethod === "assets" ? "This loan qualifies on assets, not on income." : null,
   },
   // Area median income and the 80% limit behind HomeReady's 3% down.
   ami: {
    county: String(propertyCounty || "").replace(/\s+[A-Z]{2}$/, ""), year: AMI_YEAR, split: !!calc.amiSplit, ami: calc.amiAnnual || 0, limit: calc.homeReadyLimit || 0,
    income: calc.qualifyingAnnual || 0, under: !!calc.homeReadyIncomeOk,
    fthbPct: calc.fthbAmiPct || 100, fthbLimit: calc.fthbAmiLimit || 0, highCost: !!calc.amiHighCost, firstTimeBuyer: !!firstTimeBuyer,
    eligible: !!calc.threePctEligible && loanType === "Conventional", path: calc.threePctPath || null,
    why: isRefi ? "It is for purchases, and this is a refinance."
     : loanType !== "Conventional" ? "It is a conventional loan program."
     : loanPurpose !== "Purchase Primary" ? "It is for a primary home."
     : calc.loanCategory !== "Conforming" ? "It needs a loan within the standard conforming limit."
     : calc.units !== 1 ? "It is for one-unit homes." : null,
   },
   // The home being sold. Only when there is one: same rule as the
   // Overview's Seller Net section, so the jump always lands.
   seller: hasSellProperty && sellPrice > 0 ? {
    price: sellPrice, payoff: sellMortgagePayoff || 0,
    commission: calc.sellCommAmt || 0, commissionPct: sellCommission,
    transferTax: calc.sellTotalTT || 0, escrowTitle: (sellEscrow || 0) + (sellTitle || 0),
    other: (sellOther || 0) + (calc.sellFixedFees || 0), credit: sellSellerCredit || 0, proration: sellProration || 0,
    costs: calc.sellTotalCosts || 0, net: calc.sellNetProceeds || 0,
    gainsTax: calc.sellTotalCapGainsTax || 0,
    netAfterTax: calc.sellNetAfterTax || 0, toPurchase: calc.saleProceedsAsset || 0,
   } : null,
   // The Notes tab's own page. A borrower has the card exactly when they
   // have the tab: "Visible to client" is on and there is something on it.
   loanNotes: showNotesTab ? {
    mine: !isBorrower, visible: notesApi.notes.visibleToClient === true,
    status: notesApi.status, blocks: notesApi.notes.blocks || [], images: notesApi.images || {}, vars: noteVars,
    onOpen: () => { if (!(isDesktop && sideDocked)) closeSideNotes(); setTab("notes"); },
    onAdd: notesApi.readOnly || isBorrower ? null : (text) => notesApi.update(n => ({ ...n, blocks: [...n.blocks, { id: `b${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, type: "text", text }] })),
   } : null,
   // The Fix & Flip workup: calc's own figures (lib/flip.js) and the deal inputs.
   flip: calc.flip ? {
    sub: `${normalizeFlip(flip).months} mo · interest-only`,
    flipCalc: calc.flip, flip, setFlip: sideReadOnly ? null : setFlip, readOnly: sideReadOnly,
    price: salesPrice, rate, cashToClose: calc.cashToClose || 0, assetsOnFile: calc.totalAssetValue || 0, propertyState,
   } : null,
   notes: sideNotes,
   setNote: (partial) => setSideNotes(prev => normalizeSideNotes({ ...prev, ...partial })),
   // The Calculator's cells save with the scenario like the dates do. Someone
   // who can only read gets the card once there is something on it.
   sheet: !sideReadOnly || Object.keys(sideNotes.sheet || {}).length > 0 ? {
    cells: sideNotes.sheet || {}, vars: noteVars,
    onSet: sideReadOnly ? null : (ref, text) => setSideNotes(prev => normalizeSideNotes({ ...prev, sheet: { ...prev.sheet, [ref]: text } })),
    onClear: sideReadOnly ? null : () => setSideNotes(prev => normalizeSideNotes({ ...prev, sheet: {} })),
   } : null,
   setClosing: (d) => { setClosingMonth(d.getMonth() + 1); setClosingDay(d.getDate()); setClosingYear(d.getFullYear()); },
   onJump: (which) => {
    if (!(isDesktop && sideDocked)) closeSideNotes();   // floating or full screen: get out of the way
    if (which === "tax") { setPropTaxExpanded(true); jumpToSection("overview-payment"); }
    else if (which === "mi") jumpToSection("overview-payment");
    else if (which === "assets") jumpToSection("overview-assets");
    else if (which === "income" || which === "ami") jumpToSection("overview-income");
    else if (which === "seller") jumpToSection("overview-seller");
    else if (which === "flip") jumpToSection("overview-dti");
    else jumpToSection("overview-costs");
   },
   onOpenRates: california && canFrameTaxSite() ? () => openTaxSitePanel() : null,
   strip: (leader?.side_panel && leader.scenario_id === activeScenarioId)
    ? { kind: "following", name: liveFirst(leader), onExplore: followEmail ? () => setFollowEmail(null) : () => setExploring(true) }
    : watchers.length > 0
     ? { kind: "presenting", name: watchers.length === 1 ? liveFirst(watchers[0]) : `${watchers.length} people`, count: watchers.length }
     : null,
   follow: (leader?.side_panel && leader.scenario_id === activeScenarioId && leader.side_card) ? { card: leader.side_card, off: leader.side_off || 0 } : null,
   focus: sideFocus,
   // Home insurance (California, a ZIP with figures): the shared lookup,
   // the coverage typed on the card, and Use for the Insurance box.
   insurance: insArea?.ins ? {
    area: insArea, isRefi,
    monthly: isRefi ? (calc.refiNewMonthlyIns || 0) : (calc.ins || 0),
    coverage: sideNotes.insCoverage,
    setCoverage: sideReadOnly ? null : (v) => setSideNotes(prev => normalizeSideNotes({ ...prev, insCoverage: v })),
    onUse: sideReadOnly ? null : (yr) => (isRefi ? setRefiAnnualIns(yr) : setAnnualInsManual(yr)),
   } : null,
  };
 }
 // The header's Side Notes pill: an outline on the navy bar, filled while the
 // panel is open. Desktop only; a phone opens it from the More sheet.
 const sideNotesButton = sideAllowed && isDesktop ? (
  <button type="button" onClick={toggleSideNotes} aria-pressed={sideShown}
   title={sideShown ? "Hide Side Notes" : "Side Notes: notes, taxes, escrow, PMI, dates, income and a calculator beside the Blueprint"}
   style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "6px 14px", borderRadius: 9999, fontSize: 12, fontWeight: 700, fontFamily: FONT, cursor: "pointer", flexShrink: 0, whiteSpace: "nowrap",
    ...(navyChrome
     ? { background: sideShown ? "#fff" : "rgba(255,255,255,0.14)", color: sideShown ? "#0B2545" : "#fff", border: "1px solid rgba(255,255,255,0.85)" }
     : { background: sideShown ? `${T.blue}18` : T.pillBg, color: sideShown ? T.blue : T.text, border: `1px solid ${sideShown ? T.blue : T.inputBorder}` }) }}>
   <Icon name="clipboard" size={13} />
   Side Notes
  </button>
 ) : null;
 const livePdfButton = (isRefi && loanType !== "HELOC") ? (
  <button type="button" onClick={() => { if (isDesktop) setRefiPreviewOpen(v => !v); else openRefiSummaryPdf(false); }}
   aria-pressed={isDesktop ? refiPreviewOpen : undefined}
   title={isDesktop ? (refiPreviewOpen ? "Hide the live Refi Summary PDF" : "Show the Refi Summary PDF beside the numbers, updating as you type") : "Open the Refi Summary PDF"}
   style={{ display: "flex", alignItems: "center", gap: 6, padding: isDesktop ? "6px 14px" : "6px 11px", borderRadius: 9999, fontSize: 12, fontWeight: 700, fontFamily: FONT, cursor: "pointer", flexShrink: 0, whiteSpace: "nowrap",
    background: isDesktop && refiPreviewOpen ? `${T.blue}18` : T.blue, color: isDesktop && refiPreviewOpen ? T.blue : "#fff",
    border: `1px solid ${T.blue}`, boxShadow: isDesktop && refiPreviewOpen ? "none" : "0 2px 8px rgba(59,107,245,0.35)" }}>
   <Icon name="file" size={13} />
   {isDesktop ? (refiPreviewOpen ? "Hide live PDF" : "Live PDF") : "PDF"}
  </button>
 ) : null;
 const purchPillarCount = [calc.ficoCheck, calc.dtiCheck, calc.cashCheck, calc.resCheck].filter(c => c === "Good!").length + (dpOk ? 1 : 0);
 return (
  <WorkspaceProvider>
  <SharedOpenContext.Provider value={sharedOpenCtx}>
  {/* Settings → Appearance → Background: a picked gradient/solid replaces the
      per-mode canvas; Grange Ribbons is the canvas's ribbons variant. */}
  {bgResolved && bgResolved.kind !== "ribbons"
   ? <div aria-hidden="true" style={{ position: "fixed", inset: 0, zIndex: 0, background: bgResolved.css, pointerEvents: "none" }} />
   : <AppBackground darkMode={darkMode} paused={bgPaused} sketch={bgSketch} variant={bgResolved ? "ribbons" : appMode === "blueprint" ? "house" : appMode === "pricepoint" ? "target" : "chart"} complete={appMode === "blueprint" && tab === "workspace"} />}
  {/* Refi deep-link failure. Loud on purpose — the alternative is an empty
      refi that reads as a successful import (see the ?ariveRefi effect). */}
  {refiImportError && (
   <div role="alert" style={{
    position: "fixed", top: 0, left: 0, right: 0, zIndex: 2000,
    background: T.red, color: "#fff", fontFamily: FONT, fontSize: 13, fontWeight: 600,
    padding: "10px 16px", display: "flex", alignItems: "center", gap: 10,
    boxShadow: "0 2px 12px rgba(0,0,0,0.3)",
   }}>
    <Icon name="alert-triangle" size={15} />
    <span style={{ flex: 1 }}>Refi import failed: {refiImportError}. Nothing was prefilled; build the refi manually.</span>
    <button aria-label="Dismiss" onClick={() => setRefiImportError(null)} style={{ background: "rgba(255,255,255,0.2)", border: "none", borderRadius: 8, color: "#fff", cursor: "pointer", fontSize: 15, lineHeight: 1, padding: "4px 9px", fontFamily: FONT }}>✕</button>
   </div>
  )}
  {/* ── Docked live PDF preview — a resizable RIGHT panel, the Ops pattern
      (Christo 2026-08-04). Flush to the edge, full height, drag the left rail
      to resize; the main container gets matching right padding. Desktop only. */}
  {taxPanelShown && (!isDesktop || dockEl) && (
   <TaxSitePanel host={dockEl} T={T} darkMode={darkMode} onClose={() => setTaxPanelOpen(false)} city={propertyState === "California" ? city : ""} price={salesPrice} homeowner={calc.exemption > 0}
     zip={propertyZip} state={propertyState} county={propertyCounty} downPct={downPct} california={propertyState === "California"} want={taxPanelWant} docked={isDesktop} squeezes={taxDocked} width={taxDocked ? taxDockW : Math.min(taxPanelW, Math.round(taxWinW * 0.5))} setWidth={setTaxPanelW}
     onLocal={(p) => sync.setPresenceInfo({ ...(p.view ? { tax_view: p.view } : {}), ...(typeof p.scroll === "number" ? { tax_scroll: p.scroll } : {}), ...(p.field ? { tax_field: p.field, tax_field_active: !!p.field_active } : {}) })}
     follow={leader?.tax_panel ? { view: leader.tax_view, scroll: leader.tax_scroll } : null}
     others={shownUsers.filter(u => u.tax_panel && u.tax_field && u.scenario_id === activeScenarioId).map(u => ({ email: u.email, name: u.name, field: u.tax_field, active: u.tax_field_active, view: u.tax_view }))} />
  )}
  {sidePanelProps && (!isDesktop || dockEl) && (
   <SideNotesPanel host={dockEl} T={T} darkMode={darkMode} Note={Note} fmt2={fmt2} onClose={closeSideNotes}
    docked={isDesktop} squeezes={sideDocked} width={sideDocked ? sideDockW : Math.min(sidePanelW, Math.round(taxWinW * 0.5))} setWidth={setSidePanelW}
    onLocal={(p) => sync.setPresenceInfo({ side_card: p.card, side_off: p.off })}
    {...sidePanelProps} />
  )}
  {isRefi && refiPreviewOpen && isDesktop && loanType !== "HELOC" && dockEl && createPortal(
   <div style={{ position: "fixed", top: 96, right: 0, bottom: 0, width: refiPreviewW, zIndex: DOCK_Z, display: "flex", flexDirection: "column", background: darkMode ? "rgba(10,17,32,0.88)" : "rgba(240,246,252,0.92)", backdropFilter: "blur(14px)", WebkitBackdropFilter: "blur(14px)", borderLeft: `1px solid ${T.glassBorder || T.separator}`, boxShadow: darkMode ? "-8px 0 30px rgba(0,0,0,0.35)" : "-8px 0 30px rgba(10,17,32,0.10)", overflow: "hidden" }}>
    {/* Resize rail */}
    <div
     onPointerDown={startRefiPreviewResize}
     title="Drag to resize"
     style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 7, cursor: "col-resize", zIndex: 2, background: refiPreviewDragging ? `${T.blue}33` : "transparent" }}
    />
    {/* Microline header — the Ops marketing preview's exact vocabulary. With a
        cloud scenario, the left microline becomes the Summary ⇄ Statement
        toggle so the actual mortgage statement can sit beside the numbers. */}
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "12px 16px 8px 20px", flexShrink: 0 }}>
     {/* Summary · Summary + Fees · Statement (the last only with a cloud
         scenario). */}
      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
       {[['summary', 'Summary'], ['fees', 'Summary + Fees'], ...(stmtAvailable ? [['statement', 'Statement']] : [])].map(([k, label]) => (
        <button key={k} onClick={() => setRefiPreviewTab(k)} style={{
         background: refiPreviewTab === k ? `${T.blue}1f` : "none",
         border: `1px solid ${refiPreviewTab === k ? T.blue : T.separator}`,
         borderRadius: 9999, color: refiPreviewTab === k ? T.blue : T.textTertiary,
         cursor: "pointer", fontSize: 10, fontWeight: 700, fontFamily: MONO,
         letterSpacing: 1.2, textTransform: "uppercase", padding: "3px 11px",
        }}>{label}</button>
       ))}
      </div>
     <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      {refiPreviewTab === 'statement' && stmtAvailable && stmtDocs.docs.length > 0 && (
       <>
        <button onClick={handleStatementAutofill} disabled={!!stmtBusy} title="Read the statements and prefill the current-loan fields" style={{ background: stmtBusy === 'extracting' ? `${T.blue}1f` : T.blue, border: "none", borderRadius: 9999, color: stmtBusy === 'extracting' ? T.blue : "#fff", cursor: stmtBusy ? "wait" : "pointer", fontSize: 10, fontWeight: 600, padding: "3px 12px", fontFamily: FONT }}>{stmtBusy === 'extracting' ? 'Reading…' : 'Autofill'}</button>
        <button onClick={() => stmtFileInputRef.current?.click()} disabled={!!stmtBusy} title="Upload another statement" style={{ background: "none", border: `1px solid ${T.separator}`, borderRadius: 9999, color: T.textSecondary, cursor: "pointer", fontSize: 10, fontWeight: 600, padding: "3px 10px", fontFamily: FONT }}>Add</button>
        <button onClick={handleStatementRemove} disabled={!!stmtBusy} title="Remove the shown statement" style={{ background: "none", border: `1px solid ${T.separator}`, borderRadius: 9999, color: T.textSecondary, cursor: "pointer", fontSize: 10, fontWeight: 600, padding: "3px 10px", fontFamily: FONT }}>Remove</button>
       </>
      )}
      {(refiPreviewTab !== 'statement' || !stmtAvailable) && householdPdfToggle(true)}
      {(refiPreviewTab !== 'statement' || !stmtAvailable) && (
       <button onClick={() => openRefiSummaryPdf(false, refiPreviewFees)} title="Open in a new tab" style={{ background: "none", border: `1px solid ${T.separator}`, borderRadius: 9999, color: T.textSecondary, cursor: "pointer", fontSize: 10, fontWeight: 600, padding: "3px 10px", fontFamily: FONT }}>Open ↗</button>
      )}
      <button aria-label="Close preview" onClick={() => setRefiPreviewOpen(false)} title="Close preview" style={{ background: "none", border: "none", color: T.textTertiary, cursor: "pointer", fontSize: 15, lineHeight: 1, padding: 2, fontFamily: FONT }}>✕</button>
     </div>
    </div>
    {/* Statement chips — flip between the blueprint's documents (e.g. first
        lien + HELOC). Shown only when more than one is uploaded. */}
    {refiPreviewTab === 'statement' && stmtAvailable && stmtDocs.docs.length > 1 && (
     <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "0 20px 8px", flexWrap: "wrap", flexShrink: 0 }}>
      {stmtDocs.docs.map((d) => (
       <button key={d.id} onClick={() => setStmtDocs((p) => ({ ...p, activeId: d.id }))} title={d.name} style={{
        background: stmtDocs.activeId === d.id ? `${T.blue}1f` : "none",
        border: `1px solid ${stmtDocs.activeId === d.id ? T.blue : T.separator}`,
        borderRadius: 9999, color: stmtDocs.activeId === d.id ? T.blue : T.textTertiary,
        cursor: "pointer", fontSize: 10, fontWeight: 600, padding: "3px 10px", fontFamily: FONT,
        maxWidth: 180, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
       }}>{d.name}</button>
      ))}
     </div>
    )}
    {/* Hidden picker for statement upload/replace (PDF or photo). */}
    {stmtAvailable && (
     <input
      ref={stmtFileInputRef}
      type="file"
      accept="application/pdf,image/*"
      style={{ display: "none" }}
      onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) handleStatementFile(f); }}
     />
    )}
    {/* The letter itself — white paper pages rasterized straight from the PDF
        (no browser viewer chrome), always filling the panel's width and
        rescaling as the rail drags, exactly like the Ops flyer preview. */}
    <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: "4px 20px 24px" }}>
     {refiPreviewTab === 'statement' && stmtAvailable ? (
      <>
       {/* Autofill result banner — exactly what Claude read and set. */}
       {stmtFill && (
        <div style={{ background: `${T.blue}12`, border: `1px solid ${T.blue}40`, borderRadius: 12, padding: "10px 14px", marginBottom: 12, fontFamily: FONT }}>
         <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ flex: 1, fontSize: 11, fontWeight: 700, color: T.blue }}>
           {stmtFill.lines.length ? `Filled ${stmtFill.lines.length} field${stmtFill.lines.length !== 1 ? 's' : ''} from the statement${stmtDocs.docs.length > 1 ? 's' : ''}` : 'Nothing filled'}
          </div>
          <span onClick={() => setStmtFill(null)} style={{ cursor: "pointer", color: T.textTertiary, fontSize: 13 }}>&times;</span>
         </div>
         {stmtFill.lines.length > 0 && (
          <div style={{ fontSize: 11, color: T.text, marginTop: 6, lineHeight: 1.6 }}>
           {stmtFill.lines.join(' · ')}
          </div>
         )}
         {stmtFill.notes && (
          <div style={{ fontSize: 10.5, color: T.textTertiary, marginTop: 6, lineHeight: 1.5 }}>{stmtFill.notes}</div>
         )}
        </div>
       )}
       {stmtBusy === 'extracting' && (
        <div style={{ background: T.card, border: `1px solid ${T.separator}`, borderRadius: 12, padding: "10px 14px", marginBottom: 12, fontSize: 11, color: T.textSecondary, fontFamily: FONT }}>
         Reading the statement{stmtDocs.docs.length > 1 ? 's' : ''}: this can take a minute or two…
        </div>
       )}
       {stmtDocs.status === 'ready' && stmtDocs.docs.length > 0 ? (
        stmtBlob.id === stmtDocs.activeId && stmtBlob.blob ? (
         stmtBlob.type === 'application/pdf'
          ? <RefiPdfPagesPreview blob={stmtBlob.blob} width={refiPreviewW - 47} darkMode={darkMode} />
          : (
           <div style={{ background: "#fff", borderRadius: 10, overflow: "hidden", boxShadow: darkMode ? "0 16px 50px rgba(0,0,0,0.5)" : "0 16px 50px rgba(10,17,32,0.18)" }}>
            <img src={stmtImgUrl} alt="Mortgage statement" style={{ width: "100%", display: "block" }} />
           </div>
          )
        ) : stmtBlob.id === stmtDocs.activeId && stmtBlob.type === 'error' ? (
         <div style={{ display: "grid", placeItems: "center", height: "60%" }}>
          <div style={{ textAlign: "center", color: T.textTertiary, fontSize: 12, fontFamily: FONT }}>
           Couldn't load this statement.
           <div style={{ marginTop: 8 }}>
            <button onClick={() => setStmtBlob({ id: null, blob: null, type: '' })} style={{ background: "none", border: `1px solid ${T.separator}`, borderRadius: 9999, color: T.textSecondary, cursor: "pointer", fontSize: 11, fontWeight: 600, padding: "4px 12px", fontFamily: FONT }}>Retry</button>
           </div>
          </div>
         </div>
        ) : (
         <div style={{ display: "grid", placeItems: "center", height: "60%", color: T.textTertiary, fontSize: 12, fontFamily: FONT }}>Loading statement…</div>
        )
       ) : stmtDocs.status === 'loading' || stmtBusy === 'uploading' ? (
        <div style={{ display: "grid", placeItems: "center", height: "60%", color: T.textTertiary, fontSize: 12, fontFamily: FONT }}>
         {stmtBusy === 'uploading' ? 'Uploading statement…' : 'Loading statements…'}
        </div>
       ) : stmtDocs.status === 'error' ? (
        <div style={{ display: "grid", placeItems: "center", height: "60%" }}>
         <div style={{ textAlign: "center", color: T.textTertiary, fontSize: 12, fontFamily: FONT }}>
          Couldn't load the statements.
          <div style={{ marginTop: 8 }}>
           <button onClick={() => setStmtDocs({ status: 'idle', docs: [], activeId: null })} style={{ background: "none", border: `1px solid ${T.separator}`, borderRadius: 9999, color: T.textSecondary, cursor: "pointer", fontSize: 11, fontWeight: 600, padding: "4px 12px", fontFamily: FONT }}>Retry</button>
          </div>
         </div>
        </div>
       ) : (
        <div style={{ display: "grid", placeItems: "center", height: "100%" }}>
         <div
          onClick={() => stmtFileInputRef.current?.click()}
          style={{
           border: `2px dashed ${T.separator}`, borderRadius: 14, padding: "36px 32px",
           textAlign: "center", cursor: "pointer", maxWidth: 340,
          }}
         >
          <Icon name="file-text" size={26} color={T.blue} />
          <div style={{ fontSize: 13, fontWeight: 600, color: T.text, fontFamily: FONT, marginTop: 10 }}>Upload mortgage statements</div>
          <div style={{ fontSize: 11, color: T.textTertiary, fontFamily: FONT, marginTop: 4, lineHeight: 1.5 }}>
           PDF or photo, up to 10MB each. Add every statement on the deal (first lien, HELOC, second). They stay with this blueprint, and Autofill reads them into the current-loan fields.
          </div>
          <div style={{ marginTop: 14 }}>
           <span style={{ background: T.cta || T.blue, border: "none", borderRadius: 9999, color: "#fff", fontSize: 11, fontWeight: 600, padding: "6px 16px", fontFamily: FONT }}>Choose file</span>
          </div>
         </div>
        </div>
       )}
      </>
     ) : refiPreviewBlob
      ? <RefiPdfPagesPreview blob={refiPreviewBlob} width={refiPreviewW - 47} darkMode={darkMode} />
      : <div style={{ display: "grid", placeItems: "center", height: "100%", color: T.textTertiary, fontSize: 12, fontFamily: FONT }}>Rendering preview…</div>}
    </div>
   </div>, dockEl
  )}
  <div style={{ minHeight: "100vh", background: "transparent", position: "relative", zIndex: 1, color: T.text, fontFamily: FONT, width: "100%", overflowX: "clip", boxSizing: "border-box", display: isDesktop ? "flex" : "block", paddingRight: (isRefi && refiPreviewOpen && isDesktop && loanType !== "HELOC") ? refiPreviewW : (taxPanelShown && taxDocked) ? taxDockW : (sideShown && sideDocked) ? sideDockW : 0 }}>
   {/* Dock layer: Side Notes, the tax site and the Live PDF mount here, inside
       this shell's stacking context and one step under the top bar, so the
       bar's popovers land on top of them (lib/layers.js). `display: contents`
       keeps it out of the flex row. */}
   <div id={DOCK_LAYER_ID} ref={setDockEl} style={{ display: "contents" }} />
   <style>{`html, body, #root { overflow-x: hidden !important; max-width: 100vw !important; width: 100% !important; -webkit-text-size-adjust: 100%; box-sizing: border-box !important; background: ${T.bg}; }
    *, *::before, *::after { box-sizing: border-box; }
    input::placeholder { color: ${T.textTertiary} !important; opacity: 0.7; font-weight: 400 !important; }
    @viewport { width: device-width; }
    @supports (padding-top: env(safe-area-inset-top)) {
     .mb-safe-top { padding-top: env(safe-area-inset-top) !important; }
     .mb-safe-bottom { padding-bottom: env(safe-area-inset-bottom) !important; }
    }
    @media all and (display-mode: standalone) {
     .mb-safe-top { padding-top: env(safe-area-inset-top, 20px) !important; }
    }
    @keyframes buildGlow { 0%, 100% { box-shadow: 0 0 0 2px rgba(74,144,217,0.5), 0 0 20px rgba(74,144,217,0.15); } 50% { box-shadow: 0 0 0 2px rgba(74,144,217,0.8), 0 0 30px rgba(74,144,217,0.25); } }
    @keyframes pulseBlue { 0%, 100% { box-shadow: 0 0 0 3px rgba(74,144,217,0.3), 0 0 12px rgba(74,144,217,0.1); } 50% { box-shadow: 0 0 0 3px rgba(74,144,217,0.7), 0 0 24px rgba(74,144,217,0.25); } }
    @keyframes floatBarSlide { 0% { transform: translateY(100%); opacity: 0; } 100% { transform: translateY(0); opacity: 1; } }
    @keyframes fadeSlide { 0% { opacity: 0; transform: translateY(-8px); } 100% { opacity: 1; transform: translateY(0); } }
    @keyframes highlightPulse { 0% { background: rgba(10,132,255,0.15); } 100% { background: transparent; } }
    @keyframes fadeSlideUp { 0% { opacity: 0; transform: translateY(12px); } 100% { opacity: 1; transform: translateY(0); } }
    @keyframes sheetFadeIn { from { opacity: 0; } to { opacity: 1; } }
    @keyframes sheetFadeOut { from { opacity: 1; } to { opacity: 0; } }
    @keyframes sheetSlideUp { from { transform: translateY(100%); } to { transform: translateY(0); } }
    @keyframes sheetSlideDown { from { transform: translateY(0); } to { transform: translateY(100%); } }
    .build-active { animation: buildGlow 2.5s ease-in-out infinite; border-radius: 20px; }
    /* The guided "fill this next" ring breathes so the eye finds it (Christo 2026-10-21: "if it's not pulsing, it should be"). */
    @keyframes pulseNext { 0%, 100% { box-shadow: 0 0 0 2px rgba(59,107,245,0.45), 0 0 6px rgba(59,107,245,0.12); } 50% { box-shadow: 0 0 0 3px rgba(59,107,245,0.85), 0 0 18px rgba(59,107,245,0.3); } }
    .pulse-next { box-shadow: 0 0 0 2px rgba(59,107,245,0.5), 0 0 8px rgba(59,107,245,0.15); border-radius: 14px; padding: 4px 5px; animation: pulseNext 1.8s ease-in-out infinite; }
    @media (prefers-reduced-motion: reduce) { .pulse-next { animation: none; } }
    /* The pulse is an overlay, never the card's own background: animating the
       background replaced the solid fill, so the donut card and the loan
       summary went see-through for 1.5s whenever a blueprint loaded. */
    .field-updated { position: relative; }
    .field-updated::after { content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; animation: highlightPulse 1.5s ease-out both; }
    input[type="range"]::-webkit-slider-thumb { -webkit-appearance: none; width: 20px; height: 20px; border-radius: 50%; background: #fff; box-shadow: 0 1px 4px rgba(0,0,0,0.4); cursor: pointer; margin-top: -7px; }
    input[type="range"]::-moz-range-thumb { width: 20px; height: 20px; border-radius: 50%; background: #fff; box-shadow: 0 1px 4px rgba(0,0,0,0.4); cursor: pointer; border: none; }
    input[type="range"]::-webkit-slider-runnable-track { height: 6px; border-radius: 3px; }
    /* Desktop sidebar styles */
    .bp-sidebar { scrollbar-width: thin; scrollbar-color: ${T.separator} transparent; }
    .bp-sidebar::-webkit-scrollbar { width: 4px; }
    .bp-sidebar::-webkit-scrollbar-thumb { background: ${T.separator}; border-radius: 2px; }
    .bp-sidebar-item { transition: all 0.15s ease; }
    .bp-sidebar-item:hover { background: ${T.tabActiveBg}; }
    .scn-menu-btn { opacity: 0; transition: opacity 0.15s; }
    .bp-sidebar-item:hover .scn-menu-btn { opacity: 0.75; }
    .scn-menu-btn:hover { opacity: 1 !important; }
    .scn-menu-btn.open { opacity: 1; }
    .scn-txt { display: inline-block; max-width: 100%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    /* Sidebar "On this page" jump-links land below the fixed header, not under it. */
    [id^="overview-"] { scroll-margin-top: calc(var(--bp-header-h, calc(92px + env(safe-area-inset-top, 0px))) + ${isDesktop ? 8 : 44}px); }
    /* Split button appears on hover */
    .split-btn { opacity: 0 !important; }
    div:hover > .split-btn { opacity: 0.85 !important; }
    .split-btn:hover { opacity: 1 !important; }
    /* Split divider */
    .split-divider { width: 6px; cursor: col-resize; background: transparent; position: relative; flex-shrink: 0; transition: background 0.15s; }
    .split-divider:hover, .split-divider:active { background: ${T.blue}30; }
    .split-divider::after { content: ''; position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); width: 2px; height: 40px; background: ${T.separator}; border-radius: 1px; transition: background 0.15s; }
    .split-divider:hover::after { background: ${T.blue}; }
    /* Desktop smooth scrollbar */
    html { scrollbar-width: thin; scrollbar-color: ${T.separator} transparent; }
    html::-webkit-scrollbar { width: 6px; }
    html::-webkit-scrollbar-thumb { background: ${T.separator}; border-radius: 3px; }
    /* Settings → Appearance → Background (2026-10-31), ported from Ops theme.js:
       anything sitting DIRECTLY on a colored background (overline labels,
       links, toolbars) follows its tone. "Directly" = no ancestor with its own
       inline background; cards, hero bars, pills and inputs are surfaces and
       keep theme colors (color inherits, so each surface resets it). */
    .bp-content.bp-bg-dark *:not(:is([style*="background"]:not([style*="background: none"]):not([style*="background: transparent"]):not([style*="background-color: transparent"]):not([style*="background: rgba(0, 0, 0, 0)"]), [style*="background"]:not([style*="background: none"]):not([style*="background: transparent"]):not([style*="background-color: transparent"]):not([style*="background: rgba(0, 0, 0, 0)"]) *, input, select, textarea, option, svg *)) { color: #fff !important; text-shadow: 0 1px 2px rgba(0,0,0,0.3); }
    .bp-content.bp-bg-light *:not(:is([style*="background"]:not([style*="background: none"]):not([style*="background: transparent"]):not([style*="background-color: transparent"]):not([style*="background: rgba(0, 0, 0, 0)"]), [style*="background"]:not([style*="background: none"]):not([style*="background: transparent"]):not([style*="background-color: transparent"]):not([style*="background: rgba(0, 0, 0, 0)"]) *, input, select, textarea, option, svg *)) { color: #1f2937 !important; }
    .bp-content:is(.bp-bg-dark, .bp-bg-light) [style*="background"]:not([style*="background: none"]):not([style*="background: transparent"]):not([style*="background-color: transparent"]):not([style*="background: rgba(0, 0, 0, 0)"]) { color: ${T.text}; text-shadow: none; }
    .bp-main-content { scrollbar-width: thin; scrollbar-color: ${T.separator} transparent; }
    .bp-main-content::-webkit-scrollbar { width: 6px; }
    .bp-main-content::-webkit-scrollbar-thumb { background: ${T.separator}; border-radius: 3px; }
   `}</style>
   {/* ═══ SIDEBAR — desktop persistent OR mobile slide-in drawer ═══
       On desktop the sidebar is always visible (collapsed or expanded).
       On mobile (2026-05-03) it doubles as the RealStack shell drawer:
       the hamburger button in UnifiedHeader sets mobileMenuOpen=true,
       this sidebar slides in from the left, and tapping a product or
       the backdrop closes it. */}
   {/* Borrowers now see the same sidebar nav as the LO (2026-05-12). The
       only LO-only piece inside the sidebar is the multi-client BorrowerPicker,
       which is rendered by UnifiedHeader and stays gated there. */}
   {!isDesktop && mobileMenuOpen && (
    <div onClick={() => setMobileMenuOpen(false)} style={{
     position: "fixed", inset: 0, zIndex: 999,
     background: "rgba(0,0,0,0.55)", backdropFilter: "blur(2px)",
     transition: "opacity 0.25s ease",
    }} />
   )}
   {(isDesktop || mobileMenuOpen) && (
    <div className="bp-sidebar" style={{
     width: !isDesktop ? 280 : (sidebarCollapsed ? 56 : sidebarWidth),
     minWidth: !isDesktop ? 280 : (sidebarCollapsed ? 56 : sidebarWidth),
     height: "100vh", position: "fixed", top: 0, left: 0,
     background: darkMode ? "#0d0d0f" : "#FFFFFF",
     borderRight: `1px solid ${T.separator}`,
     boxShadow: !isDesktop ? "0 0 32px rgba(0,0,0,0.35)" : "none",
     display: "flex", flexDirection: "column",
     transition: "width 0.2s, min-width 0.2s, transform 0.25s ease",
     overflow: "hidden", zIndex: !isDesktop ? 1000 : 60, flexShrink: 0,
     paddingTop: !isDesktop && !navyChrome ? "max(0px, env(safe-area-inset-top))" : 0,
    }}>
     {/* Mobile-only dark/light toggle — sits to the left of the close X,
         matching the desktop sidebar's monochrome sun/moon icon. */}
     {!isDesktop && (
      <button aria-label={themeMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} onClick={cycleTheme} title={themeMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
       style={{
        position: "absolute", top: 12, right: 48, zIndex: 1,
        background: "transparent", border: "none", cursor: "pointer",
        width: 32, height: 32, padding: 0,
        display: "flex", alignItems: "center", justifyContent: "center",
        color: SH.ter, borderRadius: 8,
       }}>
       <Icon name={themeMode === 'dark' ? "sun" : "moon"} size={18} />
      </button>
     )}
     {/* Mobile-only close button — top-right corner of the drawer */}
     {!isDesktop && (
      <button onClick={() => setMobileMenuOpen(false)}
       aria-label="Close menu"
       style={{
        position: "absolute", top: 12, right: 12, zIndex: 1,
        background: "transparent", border: "none", cursor: "pointer",
        width: 32, height: 32, padding: 0,
        display: "flex", alignItems: "center", justifyContent: "center",
        color: SH.ter, borderRadius: 8,
       }}>
       <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
      </button>
     )}
     {/* Sidebar Header — Logo + Mode Toggle (matches PricePoint/Markets pattern).
         Logo, wordmark and collapse toggle match Ops' sidebar header (Chris
         2026-11-17): same 32px logo, product overline, 18px toggle with hover;
         collapsed keeps the logo with the toggle under it. Keep in step with
         loan-pipeline/src/MortgagePipeline.jsx. */}
     {/* The corner (Chris 2026-11-29): navy in light mode and exactly as tall as
         the top bar beside it, so the bar reads as one flat strip across. Row
         one is the logo, row two the app switch, level with the bar's numbers. */}
     <div style={{ padding: (sidebarCollapsed && isDesktop) ? "10px 8px" : "10px 12px 9px", background: SH.bg, borderBottom: `1px solid ${SH.sep}`, boxSizing: "border-box", flexShrink: 0,
       display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 10,
       ...(isDesktop ? { height: appMode === "blueprint" ? "var(--bp-header-h, 96px)" : 96 } : { paddingTop: navyChrome ? "calc(12px + max(0px, env(safe-area-inset-top)))" : 12 }) }}>
      {(!sidebarCollapsed || !isDesktop) && <>
       <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 9 }}>
         <svg viewBox="0 0 100 100" fill="none" aria-label="RealStack" style={{width:32,height:32,borderRadius:8,overflow:"hidden",flexShrink:0,boxShadow:"0 6px 16px -4px rgba(59,107,245,0.6)"}}>
          <defs><linearGradient id="bp-bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#3B6BF5"/><stop offset="100%" stopColor="#2B4FCE"/></linearGradient></defs>
          <rect width="100" height="100" fill="url(#bp-bg)"/>
          <polygon points="50,12 8,30 50,25 92,30" fill="rgba(255,255,255,0.95)"/>
          <polygon points="50,25 92,30 92,34 50,29" fill="rgba(255,255,255,0.48)"/>
          <polygon points="50,25 8,30 8,34 50,29" fill="rgba(255,255,255,0.68)"/>
          <polygon points="8,38 50,33 92,38 50,43" fill="rgba(255,255,255,0.90)"/>
          <polygon points="8,38 50,43 50,46 8,41" fill="rgba(255,255,255,0.58)"/>
          <polygon points="50,43 92,38 92,41 50,46" fill="rgba(255,255,255,0.40)"/>
          <polygon points="8,52 50,47 92,52 50,57" fill="rgba(255,255,255,0.70)"/>
          <polygon points="8,52 50,57 50,60 8,55" fill="rgba(255,255,255,0.45)"/>
          <polygon points="50,57 92,52 92,55 50,60" fill="rgba(255,255,255,0.28)"/>
          <polygon points="8,66 50,61 92,66 50,71" fill="rgba(255,255,255,0.50)"/>
          <polygon points="8,66 50,71 50,74 8,69" fill="rgba(255,255,255,0.32)"/>
          <polygon points="50,71 92,66 92,69 50,74" fill="rgba(255,255,255,0.18)"/>
          <polygon points="8,80 50,75 92,80 50,85" fill="rgba(255,255,255,0.34)"/>
          <polygon points="8,80 50,85 50,88 8,83" fill="rgba(255,255,255,0.20)"/>
          <polygon points="50,85 92,80 92,83 50,88" fill="rgba(255,255,255,0.10)"/>
         </svg>
         <div>
          <div style={{ fontSize: 15, fontWeight: 700, letterSpacing: "-0.03em", lineHeight: 1.1 }}><span style={{ color: SH.text }}>Real</span><span style={{ color: SH.stack }}>Stack</span></div>
          <div style={{ fontSize: 9, color: SH.ter, fontWeight: 600, letterSpacing: "0.15em", fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif", textTransform: "uppercase", lineHeight: 1, marginTop: 2 }}>Blueprint</div>
         </div>
        </div>
        {/* Collapse is a desktop-only affordance; on mobile the drawer just closes. */}
        {isDesktop && (
         <div style={{ display: "flex", alignItems: "center", gap: 2 }}>
          <button aria-label={themeMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} onClick={cycleTheme} title={themeMode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} style={{ background: "none", border: "none", cursor: "pointer", color: SH.ter, padding: "4px", display: "flex", borderRadius: 4 }}>
           <Icon name={themeMode === 'dark' ? "sun" : "moon"} size={16} />
          </button>
          <button aria-label="Collapse sidebar" onClick={() => setSidebarCollapsed(true)} title="Collapse sidebar" style={{ background: "none", border: "none", cursor: "pointer", color: SH.ter, padding: 4, display: "flex", borderRadius: 4, transition: "color 0.2s" }}
           onMouseEnter={e => e.currentTarget.style.color = SH.text} onMouseLeave={e => e.currentTarget.style.color = SH.ter}>
           <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="9" y1="3" x2="9" y2="21"/></svg>
          </button>
         </div>
        )}
       </div>
       {/* App switch (Chris 2026-11-29): one slim three-way switch instead of
           three stacked rows, so the corner stays as short as the top bar.
           Hover a segment for its split-view button; the app open on the
           right in split view carries a close button instead. */}
       <div role="tablist" aria-label="RealStack apps" style={{ display: "flex", gap: 2, background: SH.segBg, borderRadius: 9999, padding: 2 }}>
        {[["blueprint","Blueprint"],["pricepoint","PricePoint"],["markets","Markets"]].map(([k,l]) => {
         const isActive = k === appMode;
         // Blueprint's split slot is a second Blueprint ("blueprint2"), so it
         // works beside Blueprint itself as well as beside PricePoint/Markets.
         const splitKey = k === "blueprint" ? "blueprint2" : k;
         const isSplit = splitMode && splitKey === splitApp;
         const dot = { position: "absolute", top: -5, right: -1, width: 16, height: 16, padding: 0, borderRadius: 9999, cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center",
          background: SH.dotBg, color: SH.dotText, border: `1px solid ${SH.dotBorder}`, boxShadow: "0 1px 3px rgba(0,0,0,0.25)", zIndex: 1 };
         return (
          <div key={k} style={{ position: "relative", flex: "1 1 auto", display: "flex", minWidth: 0 }}>
           <button role="tab" aria-selected={isActive} onClick={() => { if (splitMode && k !== appMode && k !== splitApp) { setSplitApp(k); } else { closeSplit(); setAppMode(k); } if (!isDesktop) setMobileMenuOpen(false); }} style={{
            flex: 1, minWidth: 0, padding: isDesktop ? "4px 6px" : "7px 6px", borderRadius: 9999, border: "none", fontSize: 11, fontWeight: isActive || isSplit ? 700 : 600, fontFamily: FONT,
            whiteSpace: "nowrap", cursor: "pointer", transition: "background 0.2s, color 0.2s",
            background: isActive ? SH.segOn : isSplit ? SH.segSplit : "transparent",
            color: isActive ? SH.segOnText : SH.segText,
            boxShadow: isActive ? "0 1px 2px rgba(0,0,0,0.18)" : "none",
           }}>{l}</button>
           {/* Split button: shown on hover (the .split-btn rule above). */}
           {(k !== appMode || k === "blueprint") && !isSplit && !EMBED && isDesktop && (
            <button aria-label={k === appMode ? "Open a second Blueprint side by side" : `Open ${l} in split view`} onClick={(e) => { e.stopPropagation(); openSplit(splitKey); }}
             title={k === appMode ? "Open a second Blueprint side by side" : `Open ${l} in split view`}
             className="split-btn" style={{ ...dot, opacity: 0, transition: "opacity 0.15s" }}>
             <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="12" y1="3" x2="12" y2="21"/></svg>
            </button>
           )}
           {isSplit && (
            <button aria-label="Close split view" onClick={(e) => { e.stopPropagation(); closeSplit(); }} title="Close split view" style={dot}>
             <svg width="8" height="8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
           )}
          </div>
         );
        })}
       </div>
      </>}
      {(sidebarCollapsed && isDesktop) && (
       <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, flex: 1, justifyContent: "center" }}>
        <svg viewBox="0 0 100 100" fill="none" aria-label="RealStack" style={{width:32,height:32,borderRadius:8,overflow:"hidden",flexShrink:0,boxShadow:"0 6px 16px -4px rgba(59,107,245,0.6)"}}>
         <defs><linearGradient id="bp-bg2" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stopColor="#3B6BF5"/><stop offset="100%" stopColor="#2B4FCE"/></linearGradient></defs>
         <rect width="100" height="100" fill="url(#bp-bg2)"/>
         <polygon points="50,12 8,30 50,25 92,30" fill="rgba(255,255,255,0.95)"/>
         <polygon points="50,25 92,30 92,34 50,29" fill="rgba(255,255,255,0.48)"/>
         <polygon points="50,25 8,30 8,34 50,29" fill="rgba(255,255,255,0.68)"/>
         <polygon points="8,38 50,33 92,38 50,43" fill="rgba(255,255,255,0.90)"/>
         <polygon points="8,38 50,43 50,46 8,41" fill="rgba(255,255,255,0.58)"/>
         <polygon points="50,43 92,38 92,41 50,46" fill="rgba(255,255,255,0.40)"/>
         <polygon points="8,52 50,47 92,52 50,57" fill="rgba(255,255,255,0.70)"/>
         <polygon points="8,52 50,57 50,60 8,55" fill="rgba(255,255,255,0.45)"/>
         <polygon points="50,57 92,52 92,55 50,60" fill="rgba(255,255,255,0.28)"/>
         <polygon points="8,66 50,61 92,66 50,71" fill="rgba(255,255,255,0.50)"/>
         <polygon points="8,66 50,71 50,74 8,69" fill="rgba(255,255,255,0.32)"/>
         <polygon points="50,71 92,66 92,69 50,74" fill="rgba(255,255,255,0.18)"/>
         <polygon points="8,80 50,75 92,80 50,85" fill="rgba(255,255,255,0.34)"/>
         <polygon points="8,80 50,85 50,88 8,83" fill="rgba(255,255,255,0.20)"/>
         <polygon points="50,85 92,80 92,83 50,88" fill="rgba(255,255,255,0.10)"/>
        </svg>
        <button aria-label="Expand sidebar" onClick={() => setSidebarCollapsed(false)} title="Expand sidebar" style={{ background: "none", border: "none", cursor: "pointer", color: SH.ter, padding: 4, display: "flex", borderRadius: 4, transition: "color 0.2s" }}
         onMouseEnter={e => e.currentTarget.style.color = SH.text} onMouseLeave={e => e.currentTarget.style.color = SH.ter}>
         <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="9" y1="3" x2="9" y2="21"/></svg>
        </button>
       </div>
      )}
     </div>
     {/* Mode-specific nav items */}
     <div style={{ flex: 1, overflowY: "auto", padding: "8px 0" }}>
      {/* Client switcher — picker + selected-client card + recents. Docked at the
          TOP of the nav (below the Blueprint/PricePoint/Markets toggle, above the
          Scenarios list) so brokers see which client/file they're in first. Moved
          up from the bottom of the nav on 2026-07-08. */}
      {appMode === "blueprint" && isCloud && !isBorrower && (!sidebarCollapsed || !isDesktop) && (
       <SidebarSwitcher
        pinned={pinnedBlueprints}
        recents={mergedRecents}
        activeBorrowerId={activeBorrower?.id}
        onOpen={openClient}
        onTogglePin={toggleBlueprintPin}
        isPinned={isBlueprintPinned}
        T={T}
        borrowerProps={{
         borrowers: borrowerList,
         activeBorrower,
         loading: borrowerLoading,
         scenarios: borrowerScenarios,
         scenariosLoading: borrowerScenariosLoading,
         onSelect: borrowerPickerCallbacks.onSelect,
         onOpenClient: borrowerPickerCallbacks.onOpenClient,
         onSelectScenario: borrowerPickerCallbacks.onSelectScenario,
         onAutoCreateScenario: borrowerPickerCallbacks.onAutoCreateScenario,
         onImportArive: borrowerPickerCallbacks.onImportArive,
         onRenameClient: handleRenameClient,
         isDesktop,
        }}
       />
      )}
      {/* Divider between the client switcher and the Scenarios list. */}
      {isDesktop && appMode === "blueprint" && !sidebarCollapsed && scenarioList.length > 0 && (
       <div style={{ height: 1, background: T.separator, margin: "6px 12px 8px" }} />
      )}
      {/* Scenarios switcher — quick toggle between saved scenarios, docked
          right below the Blueprint/PricePoint/Markets switcher and above the
          Overview nav so brokers can click between scenarios fast. (2026-07-07)
          Share-link borrowers get it in the mobile drawer too, with the ⋮
          menu (rename / delete their own only) — Christo 2026-10-12. */}
      {(isDesktop ? !sidebarCollapsed : isBorrower) && appMode === "blueprint" && scenarioList.length > 0 && (
       <>
        <div style={{ display: "flex", alignItems: "center", gap: 6, padding: "2px 18px 6px" }}>
         <span style={{ fontFamily: FONT, fontSize: 11, fontWeight: 600, letterSpacing: 0.2, color: T.textTertiary }}>Scenarios</span>
         <span style={{ marginLeft: "auto", fontFamily: FONT, fontSize: 11, fontWeight: 500, color: T.textTertiary }}>{scenarioList.length}</span>
        </div>
        {scenarioList.map((name) => {
         const active = name === scenarioName;
         const editing = editingScenarioName === name;
         const isDragOver = dragOverScenario === name && dragScenario && dragScenario !== name;
         return (
          <div key={name} className="bp-sidebar-item"
           draggable={!editing && isDesktop && (!isBorrower || borrowerCanCreate)}
           onDragStart={(e) => { setDragScenario(name); e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", name); } catch(err){} }}
           onDragOver={(e) => { if (dragScenario) { e.preventDefault(); if (dragOverScenario !== name) setDragOverScenario(name); } }}
           onDrop={(e) => { e.preventDefault(); if (dragScenario && dragScenario !== name) reorderScenarios(dragScenario, name); setDragScenario(null); setDragOverScenario(null); }}
           onDragEnd={() => { setDragScenario(null); setDragOverScenario(null); }}
           onClick={() => { if (!editing && name !== scenarioName) switchScenario(name); if (!isDesktop && !editing) setMobileMenuOpen(false); }}
           onMouseEnter={(e) => { const c = e.currentTarget.querySelector(".scn-clip"); const t = e.currentTarget.querySelector(".scn-txt"); if (!c || !t) return; const over = t.scrollWidth - c.clientWidth; if (over > 2) { t.style.maxWidth = "none"; t.style.textOverflow = "clip"; t.style.transition = `transform ${Math.max(1.4, over / 40)}s linear`; t.style.transform = `translateX(-${over}px)`; } }}
           onMouseLeave={(e) => { const t = e.currentTarget.querySelector(".scn-txt"); if (!t) return; t.style.transition = "transform 0.25s ease"; t.style.transform = "translateX(0)"; setTimeout(() => { if (t) { t.style.maxWidth = "100%"; t.style.textOverflow = "ellipsis"; } }, 250); }}
           style={{
            padding: "7px 8px 7px 12px", cursor: editing ? "default" : "pointer", display: "flex", alignItems: "center", gap: 8, margin: "1px 6px", borderRadius: 8, position: "relative",
            background: active ? T.tabActiveBg : "transparent",
            borderLeft: active ? `3px solid ${T.blue}` : "3px solid transparent",
            boxShadow: isDragOver ? `inset 0 2px 0 ${T.blue}` : "none",
            opacity: dragScenario === name ? 0.4 : 1,
           }}>
           <span style={{ flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", color: active ? T.blue : T.textSecondary }}><Icon name="copy" size={15} /></span>
           {editing ? (
            <input value={editScenarioValue} autoFocus
             onClick={(e) => e.stopPropagation()}
             onChange={(e) => setEditScenarioValue(e.target.value)}
             onKeyDown={(e) => { if (e.key === "Enter") { renameScenario(name, editScenarioValue.trim()); setEditingScenarioName(null); } if (e.key === "Escape") setEditingScenarioName(null); }}
             onBlur={() => { const v = editScenarioValue.trim(); if (v) renameScenario(name, v); setEditingScenarioName(null); }}
             style={{ flex: 1, minWidth: 0, background: T.inputBg, border: `1px solid ${T.blue}`, borderRadius: 6, padding: "3px 6px", fontSize: 13, fontWeight: 600, color: T.text, fontFamily: FONT, outline: "none" }} />
           ) : (
            <span className="scn-clip" style={{ flex: 1, minWidth: 0, overflow: "hidden" }}>
             <span className="scn-txt" style={{ fontSize: 13, fontWeight: active ? 700 : 500, color: active ? T.blue : T.text }}>{name}</span>
            </span>
           )}
           {/* Borrower visibility marker (LO, cloud rows only): eye-slash =
               hidden from the borrower, lock = view-only. Nothing = default. */}
           {!editing && scenariosAreCloud && (() => {
            const vis = cloudRowForName(name)?.borrower_visibility;
            if (vis !== "hidden" && vis !== "view_only") return null;
            const lbl = vis === "hidden" ? "Hidden from borrower" : "View-only for borrower";
            return <span title={lbl} aria-label={lbl} role="img" style={{ flexShrink: 0, display: "flex", alignItems: "center", color: T.textTertiary }}><Icon name={vis === "hidden" ? "eye-off" : "lock"} size={13} /></span>;
           })()}
           {!editing && (!isBorrower || borrowerCanCreate) && (
            <button aria-label="Scenario menu"
             className={"scn-menu-btn" + (scnMenu?.name === name ? " open" : "")}
             title="Options"
             onClick={(e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); setScnMenu(scnMenu?.name === name ? null : { name, x: r.right, y: r.bottom }); }}
             style={{ flexShrink: 0, width: 22, height: 22, display: "flex", alignItems: "center", justifyContent: "center", background: "transparent", border: "none", borderRadius: 6, cursor: "pointer", color: T.textSecondary, padding: 0, opacity: isDesktop ? undefined : 0.7 }}>
             <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="12" cy="19" r="1.7"/></svg>
            </button>
           )}
          </div>
         );
        })}
        {/* Add a scenario right where they are listed (Chris 2026-11-23). It
            starts as a copy of the one on screen: a blank file means nothing
            to a borrower, and an LO's next option is usually a variation. */}
        {(!isBorrower || borrowerCanCreate) && (
         <button type="button" className="bp-sidebar-item" aria-haspopup="menu" aria-expanded={!!newScnMenu}
          onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); setNewScnMenu(newScnMenu ? null : { x: r.left, y: r.top }); }}
          style={{ display: "flex", alignItems: "center", gap: 8, width: "calc(100% - 12px)", boxSizing: "border-box", margin: "1px 6px", padding: "7px 8px 7px 12px", minHeight: isDesktop ? undefined : 44, background: newScnMenu ? T.tabActiveBg : "transparent", border: "none", borderLeft: "3px solid transparent", borderRadius: 8, cursor: "pointer", fontFamily: FONT, fontSize: 13, fontWeight: 500, color: T.textSecondary, textAlign: "left" }}>
          <span style={{ flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center" }}><Icon name="plus" size={15} /></span>
          New scenario
         </button>
        )}
        {newScnNote && (
         <div role="status" style={{ padding: "2px 18px 4px 21px", fontFamily: FONT, fontSize: 12, lineHeight: 1.4, color: T.textTertiary }}>{newScnNote}</div>
        )}
        {newScnMenu && (
         <>
          <div onClick={() => setNewScnMenu(null)} onWheel={() => setNewScnMenu(null)} style={{ position: "fixed", inset: 0, zIndex: 9998 }} />
          <div role="menu" style={{ position: "fixed", left: Math.max(8, newScnMenu.x), bottom: Math.max(8, window.innerHeight - newScnMenu.y + 4), width: 216, background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 10, boxShadow: "0 10px 30px rgba(0,0,0,0.38)", zIndex: 9999, overflow: "hidden", padding: 4 }}>
           {[
            ["Fresh scenario", "file", addFreshScenario],
            ["Duplicate this one", "copy", () => duplicateScenario()],
            // Loan officers only: borrowers have no Arive.
            ...(!isBorrower && isCloud ? [["Import from Arive", "download", addAriveScenario]] : []),
           ].map(([label, ico, fn]) => (
            <button key={label} role="menuitem" onClick={() => { setNewScnMenu(null); fn(); }}
             onMouseEnter={(e) => { e.currentTarget.style.background = T.tabActiveBg; }}
             onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
             style={{ display: "flex", alignItems: "center", gap: 9, width: "100%", boxSizing: "border-box", padding: "8px 10px", minHeight: isDesktop ? undefined : 44, background: "transparent", border: "none", borderRadius: 7, cursor: "pointer", fontSize: 13, fontWeight: 500, fontFamily: FONT, color: T.text, textAlign: "left" }}>
             <Icon name={ico} size={14} color={T.textSecondary} /> {label}
            </button>
           ))}
          </div>
         </>
        )}
        {scnMenu && (
         <>
          <div onClick={() => { setScnMenu(null); setScnDeleteArm(null); }} onWheel={() => { setScnMenu(null); setScnDeleteArm(null); }} style={{ position: "fixed", inset: 0, zIndex: 9998 }} />
          <div style={{ position: "fixed", left: Math.max(8, scnMenu.x - (scenariosAreCloud ? 190 : 158)), top: scnMenu.y + 4, width: scenariosAreCloud ? 190 : 158, background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 10, boxShadow: "0 10px 30px rgba(0,0,0,0.38)", zIndex: 9999, overflow: "hidden", padding: 4 }}>
           {(() => {
            // Borrower visibility toggles — cloud clients only (2026-10-12).
            const vis = scenariosAreCloud ? (cloudRowForName(scnMenu.name)?.borrower_visibility || "editable") : null;
            // Share-link borrowers can't rename / delete a view-only scenario.
            const mine = !isBorrower || borrowerCanManageRow(cloudRowForName(scnMenu.name));
            return [
            ...(mine ? [["Rename", "edit", () => { setEditingScenarioName(scnMenu.name); setEditScenarioValue(scnMenu.name); }]] : []),
            // A typed name can go back to following the loan (Chris 2026-12-04).
            ...(mine && !isAutoScenarioName(scnMenu.name) && !(showListingBanner && scnMenu.name === scenarioName) ? [["Use automatic name", "refresh-cw", () => applyAutoScenarioName(scnMenu.name)]] : []),
            ["Duplicate", "copy", () => duplicateScenarioByName(scnMenu.name)],
            ...(versionsAvailable ? [["Version history", "history", () => openVersionHistory(scnMenu.name)]] : []),
            ...(vis ? [
             vis === "hidden" ? ["Show to borrower", "eye", () => setScenarioVisibility(scnMenu.name, "editable")] : ["Hide from borrower", "eye-off", () => setScenarioVisibility(scnMenu.name, "hidden")],
             vis === "view_only" ? ["Allow borrower edits", "unlock", () => setScenarioVisibility(scnMenu.name, "editable")] : ["Make view-only", "lock", () => setScenarioVisibility(scnMenu.name, "view_only")],
            ] : []),
            ...(scenarioList.length > 1 && mine ? [
             scnDeleteArm !== scnMenu.name
              ? ["Delete", "trash", () => { scnDeleteArmAt.current = Date.now(); setScnDeleteArm(scnMenu.name); }, true]
              : [isDesktop ? "Click again to delete" : "Tap again to delete", "trash", () => { if (Date.now() - scnDeleteArmAt.current <= 400) return; deleteScenario(scnMenu.name); setTimeout(() => { setScnMenu(null); setScnDeleteArm(null); }, 350); }, true],
            ] : []),
           ]; })().map(([label, ico, fn, keepOpen]) => (
            <button key={label} onClick={() => { fn(); if (!keepOpen) { setScnMenu(null); setScnDeleteArm(null); } }}
             onMouseEnter={(e) => { e.currentTarget.style.background = T.tabActiveBg; }}
             onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
             style={{ display: "flex", alignItems: "center", gap: 9, width: "100%", boxSizing: "border-box", padding: "8px 10px", background: "transparent", border: "none", borderRadius: 7, cursor: "pointer", fontSize: 13, fontWeight: 500, fontFamily: FONT, color: ico === "trash" ? T.red : T.text, textAlign: "left" }}>
             <Icon name={ico} size={14} color={ico === "trash" ? T.red : T.textSecondary} /> {label}
            </button>
           ))}
          </div>
         </>
        )}
        <div style={{ height: 1, background: T.separator, margin: "8px 12px 2px" }} />
       </>
      )}
      {/* Shared with you: Blueprints a loan officer shared with this email,
          live (opening a share link saves it here; there is no copy). Shown
          on a signed-in borrower's own calculator and, for someone on more
          than one file, inside a shared Blueprint too. (2026-11-21) */}
      {(selfMode || isBorrower) && appMode === "blueprint" && (!isDesktop || !sidebarCollapsed) && (
       <SharedBlueprints T={T} items={account.sharedBlueprints}
        currentToken={isBorrower ? borrowerMode?.shareToken : null}
        onNavigate={() => { if (!isDesktop) setMobileMenuOpen(false); }} />
      )}
      {/* Blueprint nav */}
      {/* Mobile (2026-09-06): tabs live in the bottom bar / More sheet and the
          "Jump to" index in the Overview "On this page" pill, so the drawer
          renders none of this below 900px. */}
      {isDesktop && appMode === "blueprint" && (() => {
       // Collapsed (icon-only) styling is a DESKTOP affordance only. The mobile
       // drawer is always full-width with labels — without this gate the desktop
       // sidebarCollapsed state leaked into mobile, forcing the icon to width:100%
       // and squeezing every label to zero width (icons-only, broken). (2026-06-02)
       const navCollapsed = sidebarCollapsed && isDesktop;
       const icons = NAV_ICONS;
       // Renders one core/destination nav item (real tab switch). Unchanged markup.
       const renderTabItem = ([k, l]) => {
        const locked = !isTabUnlocked(k);
        const completed = !!completedTabs[k];
        const active = tab === k;
        return (
         <div key={k} className="bp-sidebar-item" onClick={() => { if (!locked) { setTab(k); const mc = document.querySelector('.bp-main-content'); if (mc) mc.scrollTop = 0; if (!isDesktop) setMobileMenuOpen(false); } }}
          style={{
           padding: navCollapsed ? "8px 0" : "7px 12px", cursor: locked ? "not-allowed" : "pointer", position: "relative",
           display: "flex", alignItems: "center", gap: 8, margin: "1px 6px", borderRadius: 8,
           background: active ? T.tabActiveBg : "transparent", opacity: locked ? 0.35 : 1,
           borderLeft: active ? `3px solid ${T.blue}` : "3px solid transparent",
          }}>
          <span style={{ textAlign: "center", width: navCollapsed ? "100%" : "auto", flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", color: active ? T.blue : locked ? T.textTertiary : T.textSecondary }}><Icon name={icons[k] || "file"} size={navCollapsed ? 18 : 15} /></span>
          {!navCollapsed && (
           <span style={{ fontSize: 13, fontWeight: active ? 700 : 500, color: active ? T.blue : locked ? T.textTertiary : T.text, flex: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{l}</span>
          )}
          {newKeys.includes(k) && (navCollapsed ? newDot : newPill("n"))}
          {/* Completed-tab checkmarks removed 2026-07-05 (Christo: no checkmarks on any tabs) */}
         </div>
        );
       };
       // GUIDED MODE: leave the sidebar exactly as it was — the full tab list.
       // The council flagged that letting guided users jump around the page
       // mid-wizard risks the known stale-closure soft-locks, so the "On this
       // page" jump index is a Standard-mode feature only. (2026-06-15)
       // Share is listed again (Chris 2026-11-23): on the Share screen nothing
       // in the sidebar was highlighted. The header pill stays as the shortcut.
       if (skillLevel === "guided") return TABS.map(renderTabItem);
       // STANDARD MODE: pinned core destinations, then a labeled "On this page"
       // index whose rows scroll-jump to Overview sections (single source of
       // truth: OVERVIEW_SECTIONS, mirroring OverviewTab.jsx order/conditions).
       const coreTabs = TABS.filter(([k]) => CORE_TAB_KEYS.includes(k));
       return (
        <>
         {coreTabs.map(renderTabItem)}
         {!navCollapsed && OVERVIEW_SECTIONS.length > 0 && (
          <>
           <div style={{ height: 1, background: T.separator, margin: "10px 12px 0" }} />
           <div style={{ padding: "10px 18px 4px" }}>
            <span style={{ fontFamily: FONT, fontSize: 11, fontWeight: 600, letterSpacing: 0.2, color: T.textTertiary }}>Overview: Jump to</span>
           </div>
           {OVERVIEW_SECTIONS.map((s) => {
            const active = tab === "overview";
            // The section on screen (scroll-spy, currentSectionId) is highlighted.
            const here = active && s.id === currentSectionId;
            return (
             <div key={s.id} className="bp-sidebar-item" onClick={() => jumpToSection(s.id)} aria-current={here ? "location" : undefined}
              style={{
               padding: "6px 12px 6px 14px", cursor: "pointer",
               display: "flex", alignItems: "center", gap: 9, margin: "1px 6px", borderRadius: 8,
               background: here ? T.tabActiveBg : "transparent",
               transition: "background 0.15s",
              }}>
              <span style={{ width: here ? 6 : 5, height: here ? 6 : 5, borderRadius: "50%", background: here ? T.blue : T.textTertiary, opacity: here ? 1 : active ? 0.55 : 0.35, flexShrink: 0 }} />
              <span style={{ fontSize: 12.5, fontWeight: here ? 700 : 500, color: here ? T.blue : T.textSecondary, flex: 1, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{s.label}</span>
              {newKeys.includes(s.id) && newPill("n")}
             </div>
            );
           })}
          </>
         )}
        </>
       );
      })()}
      {/* Blueprint switcher moved to the top of the nav (below Markets, above Scenarios). (2026-07-08) */}
      {/* PricePoint nav (when PP is primary) */}
      {isDesktop && appMode === "pricepoint" && !sidebarCollapsed && [["daily","target","Daily"],["free","play","Sold"],["live","radio","For Sale"],["stats","bar-chart","Stats"],["board","award","Board"]].map(([k,ico,l]) => {
       const active = ppCurrentTab === k;
       return (
        <div key={k} className="bp-sidebar-item" onClick={() => { triggerPPTab(k); if (!isDesktop) setMobileMenuOpen(false); }} style={{
         padding: "7px 12px", cursor: "pointer", display: "flex", alignItems: "center", gap: 8, margin: "1px 6px", borderRadius: 8,
         background: active ? `${T.blue}15` : "transparent",
         borderLeft: active ? `3px solid ${T.blue}` : "3px solid transparent",
         color: active ? T.blue : T.textSecondary,
        }}>
         <Icon name={ico} size={15} />
         <span style={{ fontSize: 13, fontWeight: active ? 700 : 500, color: active ? T.blue : T.text }}>{l}</span>
        </div>
       );
      })}
      {/* Markets nav (when Markets is primary) */}
      {isDesktop && appMode === "markets" && !sidebarCollapsed && [["live","trending-up","Live Markets"],["practice","target","Practice"],["portfolio","banknote","Portfolio"]].map(([k,ico,l]) => (
       <div key={k} className="bp-sidebar-item" style={{
        padding: "7px 12px", cursor: "pointer", display: "flex", alignItems: "center", gap: 8, margin: "1px 6px", borderRadius: 8,
        background: "transparent",
        color: T.textSecondary,
       }}><Icon name={ico} size={15} /><span style={{ fontSize: 13, fontWeight: 500 }}>{l}</span></div>
      ))}
     </div>
     {/* Sidebar Footer */}
     {/* Account — Blueprint shows it in its header; PricePoint and Markets
         have no header on desktop, so it docks here (2026-10-22). */}
     {isDesktop && appMode !== "blueprint" && (
      // PricePoint's fixed tab bar spans the full width on desktop too; lift
      // the footer above it.
      <div style={{ padding: sidebarCollapsed ? "8px 4px" : "8px 8px 10px", marginBottom: appMode === "pricepoint" ? MOBILE_TAB_BAR_HEIGHT : 0, borderTop: `1px solid ${T.separator}`, display: "flex", justifyContent: "center" }}>
       <ShellAccount variant={sidebarCollapsed ? "collapsed" : "row"} user={shellUser} appMode={appMode}
        onSignIn={shellSignIn} onSignOut={shellSignOut} T={T} />
      </div>
     )}
     {isDesktop && appMode === "blueprint" && teamList.length > 0 && (
      sidebarCollapsed ? <TeamRail T={T} people={teamList} /> : <TeamSidebarBlock T={T} people={teamList} />
     )}
     {isDesktop && appMode === "blueprint" && applyUrl && !sidebarCollapsed && (
      <div style={{ padding: "10px 10px 12px", borderTop: `1px solid ${T.separator}` }}>
       <a href={applyHref(applyUrl, applySlug)} target="_blank" rel="noopener noreferrer" onClick={notifyPreapprovalIntent}
        style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, width: "100%", boxSizing: "border-box", padding: "10px 12px", background: `linear-gradient(135deg, ${T.green}, #059669)`, border: "none", borderRadius: 10, color: "#fff", fontWeight: 700, fontSize: 12, cursor: "pointer", fontFamily: FONT, textAlign: "center", textDecoration: "none", letterSpacing: "0.02em", boxShadow: `0 2px 10px ${T.green}30` }}>
        <Icon name="check-circle" size={14} />
        Get Pre-Approved
       </a>
       <div style={{ fontSize: 10.5, color: T.textTertiary, textAlign: "center", marginTop: 6, lineHeight: 1.35, fontFamily: FONT }}>{applyNote}</div>
      </div>
     )}
     {sidebarCollapsed && isDesktop && appMode === "blueprint" && applyUrl && (
      <div style={{ padding: "8px 4px", borderTop: `1px solid ${T.separator}`, textAlign: "center" }}>
       <a href={applyHref(applyUrl, applySlug)} target="_blank" rel="noopener noreferrer" onClick={notifyPreapprovalIntent}
        style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 2, textDecoration: "none", cursor: "pointer", padding: "4px 0" }}>
        <div style={{ width: 28, height: 28, borderRadius: 8, background: `linear-gradient(135deg, ${T.green}, #059669)`, display: "flex", alignItems: "center", justifyContent: "center" }}>
         <Icon name="check-circle" size={14} color="#fff" />
        </div>
       </a>
       <div style={{ fontSize: 9, fontWeight: 700, color: T.blue, fontFamily: FONT, marginTop: 4 }}>{fmt(calc.housingPayment)}</div>
      </div>
     )}
    </div>
   )}
   {/* ═══ MAIN CONTENT AREA ═══ */}
   <div className={`${isDesktop ? "bp-main-content " : ""}bp-content${bgResolved?.tone ? ` bp-bg-${bgResolved.tone}` : ""}`} style={{ flex: 1, maxWidth: isDesktop && splitMode ? `calc(${splitRatio}vw - ${sidebarCollapsed ? 56 : sidebarWidth}px)` : isDesktop ? `calc(100% - ${sidebarCollapsed ? 56 : sidebarWidth}px)` : "none", margin: isDesktop ? 0 : "0 auto", marginLeft: isDesktop ? (sidebarCollapsed ? 56 : sidebarWidth) : undefined, paddingBottom: isDesktop ? 40 : `calc(${MOBILE_TAB_BAR_HEIGHT + 24}px + env(safe-area-inset-bottom, 0px) + var(--bp-team-strip-h, 0px))`, overflowY: "visible", height: "auto", width: isDesktop ? `calc(100% - ${sidebarCollapsed ? 56 : sidebarWidth}px)` : "100%", overflow: splitMode ? "hidden" : "visible" }}>
  {/* ═══ UNIFIED HEADER — persistent across all Blueprint tabs ═══
       Now rendered for borrowers too (2026-05-12). UnifiedHeader has its
       own internal isBorrower gate that hides the multi-client picker row
       while keeping the brand + scenario name + qualification chips visible. */}
  {appMode === "blueprint" && (
   <UnifiedHeader
    salesPrice={salesPrice} calc={calc} creditScore={creditScore}
    downPct={downPct} loanType={loanType} isRefi={isRefi}
    hoa={hoa} includeEscrow={includeEscrow}
    subjectRentalIncome={subjectRentalIncome} otherIncome={otherIncome} otherIncome2={otherIncome2}
    onJumpToSection={jumpToSection}
    refiPurpose={refiPurpose} firstTimeBuyer={firstTimeBuyer}
    allGood={allGood} someGood={someGood}
    purchPillarCount={purchPillarCount} refiPillarCount={refiPillarCount}
    dpOk={dpOk} refiLtvCheck={refiLtvCheck}
    scenarioName={scenarioName} scenarioList={scenarioList} switchScenario={switchScenario}
    saving={saving} loaded={loaded} cloudSyncStatus={cloudSyncStatus} sync={sync} presenceUsers={shownUsers}
    onOpenApp={openApp} ppSeen={ppSeen}
    liveMode={liveMode}
    presencePanel={sync.onlineUsers.length > 0 ? (
     <PresenceBar T={T} onlineUsers={shownUsers} followEmail={followEmail} pointerNotes={cursorsOn}
      onJump={(u) => { setFollowEmail(null); jumpToPresence(u); }}
      onToggleFollow={(email) => { setFollowEmail(email); const u = email && sync.onlineUsers.find(x => x.email === email); if (u) jumpToPresence(u); }} />
    ) : null}
    borrowerName={borrowerName}
    loanNumber={loanNumber}
    darkMode={darkMode} themeMode={themeMode} cycleTheme={cycleTheme}
    privacyMode={privacyMode} setPrivacyMode={setPrivacyMode}
    isDesktop={isDesktop} sidebarCollapsed={sidebarCollapsed} sidebarWidth={sidebarWidth} T={T}
    skillLevel={skillLevel}
    onToggleSkillLevel={() => saveSkillLevel(skillLevel === 'guided' ? 'standard' : 'guided')}
    appMode={appMode} setAppMode={setAppMode}
    onOpenMobileMenu={() => setMobileMenuOpen(true)}
    mobileMenuOpen={mobileMenuOpen}
    scenarioActions={{ rename: renameScenario, autoName: applyAutoScenarioName, isCustomName: (n) => !isAutoScenarioName(n) && !(showListingBanner && n === scenarioName), duplicate: duplicateScenarioByName, remove: deleteScenario, create: createScenario, ...(isBorrower ? { canManage: (n) => borrowerCanManageRow(cloudRowForName(n)) } : {}), ...(versionsAvailable ? { history: openVersionHistory } : {}) }}
    canEditScenarios={!isBorrower || borrowerCanCreate}
    embed={EMBED}
    headerActions={<>{sideNotesButton}{livePdfButton}</>}
    panelControls={EMBED === "ops" ? (
     <EmbedPanelControls T={T} frac={opsPanel.frac} follow={opsPanel.follow}
      popoutUrl={isCloud && !isBorrower && activeBorrower?.id ? `${window.location.origin}/?client=${encodeURIComponent(activeBorrower.id)}` : `${window.location.origin}/`} />
    ) : null}
    rightInset={splitMode && isDesktop && splitApp ? `${100 - splitRatio}vw` : 0}
    tab={tab}
    tabLabel={(TABS.find(([k]) => k === tab) || [])[1] || ''}
    setTab={setTab} onCompare={() => setTab("compare")}
    isCloud={isCloud} isBorrower={isBorrower} auth={auth}
    onCreateNewBlueprint={isCloud && !isBorrower ? () => { setCreateClientPrefill(""); setCreateClientOpen(true); } : null}
    showAccountButton={!isBorrower && !isCloud}
    selfAccount={selfMode ? (account.account || { email: account.session?.user?.email || '' }) : null}
    sharedBlueprints={(selfMode || isBorrower) ? { items: account.sharedBlueprints, currentToken: isBorrower ? borrowerMode?.shareToken : null } : null}
    onOpenAccountSheet={() => setShowAccountSheet(true)}
    selfSyncStatus={selfMode && account.syncEnabled ? selfSync.status : ''}
    borrowerList={borrowerList} activeBorrower={activeBorrower} clientAriveUrl={clientAriveUrl}
    borrowerLoading={borrowerLoading}
    borrowerScenarios={borrowerScenarios}
    borrowerScenariosLoading={borrowerScenariosLoading}
    BorrowerPicker={BorrowerPicker}
    borrowerPickerCallbacks={{
     onSelect: async (b) => {
      if (!b) { setActiveBorrower(null); setActiveScenarioId(null); setBorrowerScenarios([]); return; }
      setActiveBorrower(b); setActiveScenarioId(null); setBorrowerScenariosLoading(true);
      try { const scens = await apiFetchScenarios(b.id); setBorrowerScenarios(scens || []); }
      catch (err) { console.warn('[Blueprint] Failed to load scenarios:', err.message); setBorrowerScenarios([]); }
      setBorrowerScenariosLoading(false);
     },
     onSelectScenario: (scenario) => {
      if (scenario.state_data) loadState(scenario.state_data);
      setActiveScenarioId(scenario.id);
      setScenarioName(scenario.name || 'Scenario 1');
      sync.initSync(scenario.state_data, scenario.locked_fields);
     },
     onAutoCreateScenario: async (borrower) => {
      try {
       let prefillState = {};
       try { const r = await fetchBorrowerPrefill(borrower.id); if (r?.prefill) prefillState = r.prefill; } catch {}
       // Blank slate + prefill, same as the main picker's implementation above
       // — a new blueprint must never inherit the open scenario's numbers.
       const freshState = { ...blankStateRef.current, ...prefillState };
       if (prefillState.rate === undefined) delete freshState.rate;
       const newScenario = await apiCreateScenario({ borrower_id: borrower.id, name: 'Scenario 1', type: 'purchase', state_data: freshState, calc_summary: {} });
       const s = Array.isArray(newScenario) ? newScenario[0] : newScenario;
       if (s?.id) { loadState(freshState); setActiveScenarioId(s.id); setScenarioName(s.name || 'Scenario 1'); sync.initSync(freshState, null); setBorrowerScenarios([s]); }
      } catch (err) { console.warn('[Blueprint] Failed to auto-create scenario:', err.message); }
     },
     onCreateNew: (prefillName) => {
      setCreateClientPrefill(prefillName || "");
      setCreateClientOpen(true);
     },
    }}
    mobileTabBar={null /* horizontal scroll tab strip removed (2026-05-03)
      — all tabs now live in the RealStack shell drawer (hamburger top-left).
      Saved ~50px of sticky fold and removed nav-redundancy with the drawer. */}
   />
  )}
  {/* ═══ MOBILE BOTTOM TAB BAR · MORE SHEET · ON-THIS-PAGE SHEET · STICKY PAYMENT PILL (2026-09-06) ═══
      Council verdict: the bar carries pages only (Overview · Compare · Share ·
      Learn · More). Scenario = header pill, product = wordmark tap, Jump-to =
      the On-this-page pill. Never on desktop, never over the consent/lock
      screens. Both the bar and the pill unmount while a text field has
      focus so they don't ride the keyboard. */}
  {!isDesktop && appMode === "blueprint" && consentGiven && !isLocked && (
   <>
    <MobileTabBar T={T} items={MOBILE_BAR_ITEMS.map(it => it.id === "pricepoint" ? { ...it, dot: !ppSeen } : it.id === "more" && moreSheetTabs.some(([k]) => newKeys.includes(k)) ? { ...it, dot: true } : it)}
     activeId={BAR_TAB_KEYS.includes(tab) ? tab : "more"}
     onSelect={(id) => { if (id === "more") { setMoreSheetOpen(true); return; } if (id === "pricepoint") { openApp("pricepoint"); return; } goTab(id); }} />
    {teamStripOn && (
     <TeamStrip T={T} people={teamList} onOpen={() => setTeamSheetOpen(true)}
      bottom={`calc(${MOBILE_TAB_BAR_HEIGHT}px + env(safe-area-inset-bottom, 0px))`} />
    )}
    {teamList.length > 0 && (
     <Suspense fallback={null}>
      <BottomSheet isOpen={teamSheetOpen} onClose={() => setTeamSheetOpen(false)} T={T} height="70vh" showHeader={false}>
       <TeamSheetBody T={T} people={teamList} />
      </BottomSheet>
     </Suspense>
    )}
    {/* Floating "Monthly · Qualified" pill removed (Christo 2026-09-23):
        redundant with the header stat strip's Payment + qualification chip. */}
    <Suspense fallback={null}>
     <BottomSheet isOpen={moreSheetOpen} onClose={() => setMoreSheetOpen(false)} T={T} height="70vh" showHeader={false}>
      <div style={{ display: "flex", alignItems: "center", padding: "0 0 10px" }}>
       <span style={{ fontFamily: MONO, fontSize: 10, fontWeight: 600, letterSpacing: "0.15em", textTransform: "uppercase", color: T.textTertiary }}>More · this loan</span>
      </div>
      <div role="list" style={{ display: "flex", flexDirection: "column", gap: 2 }}>
       {moreSheetTabs.map(([k, l]) => {
        const locked = !isTabUnlocked(k);
        const active = tab === k;
        return (
         <button key={k} type="button" role="listitem" aria-current={active ? "page" : undefined} disabled={locked}
          onClick={() => goTab(k)}
          style={{ display: "flex", alignItems: "center", gap: 12, minHeight: 48, padding: "0 12px", borderRadius: 12, border: "none", textAlign: "left", width: "100%",
           background: active ? T.tabActiveBg : "transparent", color: active ? T.blue : T.text, opacity: locked ? 0.35 : 1, cursor: locked ? "not-allowed" : "pointer", fontFamily: FONT, WebkitTapHighlightColor: "transparent" }}>
          <Icon name={NAV_ICONS[k] || "grid"} size={18} color={active ? T.blue : T.textSecondary} />
          <span style={{ fontSize: 14, fontWeight: 600, flex: 1 }}>{l}</span>
          {newKeys.includes(k) && newPill("n")}
          {locked && <Icon name="lock" size={14} color={T.textTertiary} />}
         </button>
        );
       })}
       {/* Side Notes on a phone: here, not the top bar, where one more
           button squeezed the scenario name down to a letter. */}
       {sideAllowed && (
        <button type="button" role="listitem" onClick={() => { setMoreSheetOpen(false); openSideNotes(); }}
         style={{ display: "flex", alignItems: "center", gap: 12, minHeight: 48, padding: "0 12px", borderRadius: 12, border: "none", textAlign: "left", width: "100%", background: "transparent", color: T.text, cursor: "pointer", fontFamily: FONT, WebkitTapHighlightColor: "transparent" }}>
         <Icon name="clipboard" size={18} color={T.textSecondary} />
         <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: "block", fontSize: 14, fontWeight: 600 }}>Side Notes</span>
          <span style={{ display: "block", fontSize: 11.5, color: T.textTertiary }}>Notes, taxes, escrow, dates, income, calculator</span>
         </span>
        </button>
       )}
      </div>
      {applyUrl && (
       <a href={applyHref(applyUrl, applySlug)} target="_blank" rel="noopener noreferrer" onClick={notifyPreapprovalIntent}
        style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, width: "100%", boxSizing: "border-box", marginTop: 12, padding: "12px 14px", background: `linear-gradient(135deg, ${T.green}, #059669)`, border: "none", borderRadius: 9999, color: "#fff", fontSize: 13, fontWeight: 700, fontFamily: FONT, textDecoration: "none", cursor: "pointer" }}>
        <Icon name="check-circle" size={14} />
        Get Pre-Approved
       </a>
      )}
      {applyUrl && <div style={{ fontSize: 11, color: T.textTertiary, textAlign: "center", marginTop: 6, lineHeight: 1.35, fontFamily: FONT }}>{applyNote}</div>}
      <div style={{ height: 1, background: T.separator, margin: "12px 0" }} />
      {/* The other RealStack apps (Christo 2026-11-29): the phone Overview's
          Blueprint / PricePoint / Markets row is gone, and Markets had no other
          shortcut on a phone besides the header's "3 apps" menu. */}
      <div style={{ fontFamily: MONO, fontSize: 10, fontWeight: 600, letterSpacing: "0.15em", textTransform: "uppercase", color: T.textTertiary, padding: "0 0 6px" }}>More apps</div>
      <div role="list" style={{ display: "flex", flexDirection: "column", gap: 2, marginBottom: 10 }}>
       {[["pricepoint", "PricePoint", "target", "Guess home prices near you"], ["markets", "Markets", "trending-up", "Play-money trading practice"]].map(([k, l, ico, sub]) => (
        <button key={k} type="button" role="listitem" onClick={() => { setMoreSheetOpen(false); openApp(k); }}
         style={{ display: "flex", alignItems: "center", gap: 12, minHeight: 48, padding: "0 12px", borderRadius: 12, border: "none", textAlign: "left", width: "100%", background: "transparent", color: T.text, cursor: "pointer", fontFamily: FONT, WebkitTapHighlightColor: "transparent" }}>
         <Icon name={ico} size={18} color={T.textSecondary} />
         <span style={{ fontSize: 14, fontWeight: 600 }}>{l}</span>
         <span style={{ fontSize: 12, color: T.textTertiary, flex: 1, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{sub}</span>
         {k === "pricepoint" && !ppSeen && <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#ef4444" }} />}
        </button>
       ))}
      </div>
      <div style={{ fontSize: 12, color: T.textTertiary, lineHeight: 1.5, fontFamily: FONT }}>Investor, Rent vs Buy and Seller Net appear here when this loan turns them on.</div>
     </BottomSheet>
     <BottomSheet isOpen={sectionSheetOpen} onClose={() => setSectionSheetOpen(false)} T={T} title="On this page" height="60vh"
      headerAction={
       <button type="button" onClick={() => { setSectionSheetOpen(false); setSectionPillHiddenPersist(true); }} title="Hide the On this page button (turn it back on in Settings → Appearance)"
        style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "6px 12px", borderRadius: 9999, border: `1px solid ${T.separator}`, background: "transparent", color: T.textSecondary, fontSize: 13, fontWeight: 600, fontFamily: FONT, cursor: "pointer" }}>
        <Icon name="eye-off" size={14} color={T.textSecondary} />Hide
       </button>
      }>
      <div role="list" style={{ display: "flex", flexDirection: "column", gap: 2 }}>
       {OVERVIEW_SECTIONS.map((sec) => {
        const cur = sec.id === currentSectionId;
        return (
         <button key={sec.id} type="button" role="listitem" onClick={() => { setSectionSheetOpen(false); setTimeout(() => jumpToSection(sec.id), 260); }}
          style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 44, padding: "0 12px", borderRadius: 10, border: "none", textAlign: "left", width: "100%", background: cur ? T.tabActiveBg : "transparent", color: cur ? T.blue : T.text, cursor: "pointer", fontFamily: FONT, WebkitTapHighlightColor: "transparent" }}>
          <span style={{ width: 6, height: 6, borderRadius: "50%", background: cur ? T.blue : T.textTertiary, flexShrink: 0 }} />
          <span style={{ fontSize: 14, fontWeight: cur ? 700 : 500, flex: 1 }}>{sec.label}</span>
          {newKeys.includes(sec.id) && newPill("n")}
         </button>
        );
       })}
      </div>
     </BottomSheet>
    </Suspense>
   </>
  )}
  {/* ═══ ACCOUNT SHEET + FIRST-RUN CLOUD MERGE (public calculator only) ═══ */}
  {!isBorrower && !isCloud && (
   <AccountSheet
    open={showAccountSheet}
    onClose={() => setShowAccountSheet(false)}
    accountHook={account}
    onResetSync={selfSync.resetSync}
    T={T} darkMode={darkMode}
    flyer={showListingBanner ? flyerOfListing(listing) : null}
   />
  )}
  {selfMode && account.syncEnabled && Array.isArray(selfSync.mergeCandidates) && selfSync.mergeCandidates.length > 0 && (
   <CloudMergeSheet
    candidates={selfSync.mergeCandidates}
    onUpload={async (names) => { await selfSync.uploadLocal(names); }}
    onSkip={selfSync.skipMerge}
    T={T} darkMode={darkMode}
   />
  )}
  {isOffline && <div style={{ background: '#d98a0b22', border: '1px solid #d98a0b44', borderRadius: 8, padding: '8px 16px', margin: '8px 16px 0', fontSize: 12, color: '#d98a0b', textAlign: 'center' }}>You're offline: some features may be unavailable</div>}
  {/* ── Borrower mode header bar (removed 2026-05-12) ──
      Was a gradient pill reading "Your Blueprint · PREPARED FOR <name>"
      shown when isBorrower. UnifiedHeader now renders for borrowers too
      (scenario name + qualification chips + sync status), so this
      duplicate header is gone. PresenceBar below still surfaces who's on
      the page in real time. */}
  {/* Real-time presence bar — shows who else is viewing this blueprint.
      Phones only: on desktop it lives in the header's "N online" dropdown,
      because as an in-flow row it left a ~90px band above the Overview. */}
  {sync.onlineUsers.length > 0 && !isDesktop && (
   <div style={{ padding: '8px 16px 0' }}>
    <PresenceBar T={T} onlineUsers={shownUsers} followEmail={followEmail} pointerNotes={cursorsOn}
     onJump={(u) => { setFollowEmail(null); jumpToPresence(u); }}
     onToggleFollow={(email) => { setFollowEmail(email); const u = email && sync.onlineUsers.find(x => x.email === email); if (u) jumpToPresence(u); }} />
   </div>
  )}
  {activeScenarioId && (
   <LivePresenceLayer users={shownUsers} tab={tab}
    onLocalField={(field, active) => sync.setPresenceInfo({ field, field_active: active })} />
  )}
  {activeScenarioId && (
   <LiveCursorLayer users={shownUsers.filter(u => !u.private)} tab={tab} scenarioId={activeScenarioId}
    sendCursor={cursorsOn ? sync.sendCursor : null} subscribeCursor={cursorsOn ? sync.subscribeCursor : null} />
  )}
  {/* ═══ CONSENT MODAL ═══ */}
  {/* Blueprint only: it's about entering income/debts/credit. On PricePoint
      or Markets it stood in front of a shared link and read as a sign-up
      wall; first-time guessers closed the tab (feedback 2026-10-16). It
      still appears the first time they switch into Blueprint. */}
  {!consentGiven && appMode === "blueprint" && <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.85)", zIndex: 9999, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
   <div style={{ background: T.card, borderRadius: 24, maxWidth: 400, width: "100%", padding: "28px 22px", boxShadow: "0 20px 60px rgba(0,0,0,0.5)" }}>
    <div style={{ fontSize: 20, fontWeight: 700, textAlign: "center", marginBottom: 6 }}>{isBorrower ? "Your Blueprint is ready" : "See your real payment"}</div>
    {/* Softer welcome (Christo 2026-10-27): it read like a loan application
        and a legal wall. Same three promises, consent stays clickwrap.
        Share-link borrowers just signed in, so "no account" would be false
        for them (2026-10-31): they get the shared-Blueprint promises. */}
    <div style={{ fontSize: 13, color: T.textSecondary, lineHeight: 1.6, marginBottom: 14, textAlign: "center" }}>
     {isBorrower
      ? "Your loan officer built this for you. Change any number and the payment updates. They'll see what you try."
      : "Start with just a price and ZIP. Add income, debts and savings later if you want to see what you qualify for."}
    </div>
    <div style={{ background: T.pillBg, borderRadius: 14, padding: "12px 14px", marginBottom: 14, fontSize: 12.5, color: T.textSecondary, lineHeight: 1.7 }}>
     {isBorrower ? <>
      <div><strong>Private.</strong> Only you, the people you add and your loan officer's team can open it</div>
      <div><strong>Saved for you.</strong> Changes save automatically, on every device you sign in on</div>
     </> : <>
      <div><strong>Free.</strong> No account, no contact info</div>
      <div><strong>Private.</strong> Your numbers stay on this device unless you turn on sync</div>
     </>}
     <div><strong>Estimates only.</strong> Not an offer to lend</div>
    </div>
    <div style={{ fontSize: 11, color: T.textTertiary, textAlign: "center", marginBottom: 14, lineHeight: 1.6 }}>
     Built by Chris Granger, a licensed loan officer · NMLS #952015 · Xpert Home Lending, Inc. NMLS #2179191
     <div>By continuing you confirm you're 18 or older and agree to the <a href={`${WEB_ORIGIN}/terms.html`} target="_blank" rel="noopener noreferrer" style={{ color: T.blue }}>Terms</a> and <a href={`${WEB_ORIGIN}/privacy.html`} target="_blank" rel="noopener noreferrer" style={{ color: T.blue }}>Privacy Policy</a>.</div>
    </div>
    <button onClick={handleConsent} style={{ width: "100%", padding: 15, background: T.cta || T.blue, border: "none", borderRadius: 9999, color: "#fff", fontWeight: 700, fontSize: 16, cursor: "pointer", fontFamily: FONT }}>
     Get started
    </button>
    {/* Replaces the experience picker: Standard by default, Guided one tap away. */}
    {!isBorrower && <button onClick={() => { handleConsent(); saveSkillLevel("guided"); }} style={{ display: "block", margin: "10px auto 0", background: "none", border: "none", color: T.blue, fontSize: 13, fontWeight: 600, cursor: "pointer", fontFamily: FONT }}>
     New to buying? Walk me through it
    </button>}
   </div>
  </div>}
  {/* 5-slide welcome tour removed (2026-10-01): it described tabs that no
      longer exist, and seven screens stood between a visitor and a number. */}
  {isLocked && consentGiven && <div style={{ position: "fixed", inset: 0, background: T.bg, zIndex: 9998, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: 20 }}>
   <div style={{ fontSize: 48, marginBottom: 16 }}></div>
   <div style={{ fontSize: 22, fontWeight: 700, marginBottom: 8 }}>App Locked</div>
   <div style={{ fontSize: 13, color: T.textTertiary, marginBottom: 24 }}>Enter your PIN to unlock</div>
   <div style={{ display: "flex", gap: 12, marginBottom: 16 }}>
    {[0,1,2,3,4,5].map(i => (
     <div key={i} style={{ width: 16, height: 16, borderRadius: "50%", background: pinInput.length > i ? T.blue : T.ringTrack, transition: "all 0.2s" }} />
    ))}
   </div>
   <input type="password" inputMode="numeric" pattern="[0-9]*" maxLength={6} value={pinInput} onChange={e => { const v = e.target.value.replace(/\D/g,""); setPinInput(v); setPinError(""); }}
    onKeyDown={e => { if (e.key === "Enter") handleUnlock(); }}
    style={{ width: 200, textAlign: "center", fontSize: 28, letterSpacing: 12, background: T.inputBg, border: `2px solid ${pinError ? T.red : T.separator}`, borderRadius: 16, padding: "14px", color: T.text, outline: "none", fontFamily: FONT }}
    autoFocus placeholder="••••" />
   {pinError && <div style={{ color: T.red, fontSize: 13, fontWeight: 600, marginTop: 8 }}>{pinError}</div>}
   <button onClick={handleUnlock} style={{ marginTop: 16, padding: "12px 40px", background: T.cta || T.blue, border: "none", borderRadius: 12, color: "#fff", fontWeight: 700, fontSize: 15, cursor: "pointer", fontFamily: FONT }}>Unlock</button>
  </div>}
  {/* ═══ CLEAR DATA CONFIRMATION ═══ */}
  {showClearConfirm && <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", zIndex: 9997, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
   <div style={{ background: T.card, borderRadius: 20, maxWidth: 380, width: "100%", padding: "24px 20px" }}>
    <div style={{ fontSize: 28, textAlign: "center", marginBottom: 8 }}></div>
    <div style={{ fontSize: 18, fontWeight: 700, textAlign: "center", marginBottom: 8, color: T.red }}>
     {clearStep === 0 ? "Clear All Data?" : "Are You ABSOLUTELY Sure?"}
    </div>
    <div style={{ fontSize: 13, color: T.textSecondary, textAlign: "center", lineHeight: 1.6, marginBottom: 20 }}>
     {clearStep === 0 ? "This will permanently delete ALL scenarios, borrower data, PIN, and preferences. This cannot be undone." : "This is your FINAL confirmation. All financial data, scenarios, and settings will be permanently erased from this device."}
    </div>
    <div style={{ display: "flex", gap: 10 }}>
     <button onClick={() => { setShowClearConfirm(false); setClearStep(0); }} style={{ flex: 1, padding: 14, background: T.pillBg, border: `1px solid ${T.separator}`, borderRadius: 12, color: T.text, fontWeight: 600, cursor: "pointer", fontFamily: FONT }}>Cancel</button>
     <button onClick={() => { if (clearStep === 0) setClearStep(1); else handleClearAll(); }} style={{ flex: 1, padding: 14, background: T.red, border: "none", borderRadius: 12, color: "#fff", fontWeight: 700, cursor: "pointer", fontFamily: FONT }}>
      {clearStep === 0 ? "Yes, Clear" : "DELETE EVERYTHING"}
     </button>
    </div>
   </div>
  </div>}
  {/* ═══ FEES WORKSHEET → GMAIL SEND MODAL ═══ */}
  {showWorksheetModal && <SendWorksheetModal
   open={showWorksheetModal}
   onClose={() => setShowWorksheetModal(false)}
   T={T}
   docKind={isRefi ? "refi" : "fees"}
   buildWorksheetProps={isRefi ? (opts) => buildRefiSummaryProps(opts?.includeFees !== false) : buildWorksheetProps}
   defaultTo={borrowerEmail}
   defaultSubject={isRefi ? `Your Refinance Savings Summary: ${scenarioName}` : `Your Purchase Fees Worksheet: ${scenarioName}`}
   defaultBody={buildWorksheetEmailBody()}
   loEmail={loEmail}
   loanOfficer={loanOfficer}
   scenarioName={scenarioName}
   borrowerName={borrowerName}
   realtorPartner={realtorPartner}
   borrowerId={activeBorrower?.id || null}
   authEmail={auth?.user?.email || ""}
   signatureHtml={loSigIsHtml ? loSignature : ""}
   onFallbackMailto={handleEmailSummary}
   onSent={isRefi ? markHunterOfferSent : undefined}
  />}
  {/* ═══ EMAIL THE LIVE BLUEPRINT (preview → send from the LO's mailbox) ═══ */}
  {sendBlueprint && <SendBlueprintModal
   open
   onClose={() => setSendBlueprint(null)}
   T={T}
   borrowerId={sendBlueprint.borrowerId}
   defaultTo={sendBlueprint.to}
   firstName={firstNameOf(sendBlueprint.name)}
   borrowerName={sendBlueprint.name}
   isRefi={isRefi}
   shareUrl={OPEN_URL}
   loInfo={{ loanOfficer, loEmail, loPhone, loNmls, companyName, companyNmls }}
   signature={loSignature}
   realtorPartner={realtorPartner}
   authEmail={auth?.user?.email || ""}
   onSent={markHunterOfferSent}
  />}
  {/* ═══ CREATE NEW CLIENT ═══ */}
  {createClientOpen && <CreateClientModal
   open={createClientOpen}
   onClose={() => setCreateClientOpen(false)}
   onCreate={handleCreateClient}
   initialName={createClientPrefill}
   clients={borrowerList}
   onOpenExisting={(b) => openClient({ borrowerId: b.id, borrowerName: b.name, status: b.status })}
   searchArive={searchAriveLoans}
   onImportArive={handleImportAriveLoan}
   fetchOpsContacts={fetchOpsContacts}
   T={T}
  />}
  {/* ═══ IMPORT CLIENT FROM ARIVE ═══ */}
  {mismoImportOpen && <Mismo34ImportModal
   open={mismoImportOpen}
   onClose={() => { setMismoImportOpen(false); setMismoAfterArive(null); }}
   onApply={applyMismoImport}
   existing={{ assets, debts, reos, creditReport }}
   afterArive={mismoAfterArive}
   ariveUrl={!isBorrower ? clientAriveUrl : ""}
   clientName={(() => { const n = String(activeBorrower?.name || "").trim(); return (n.includes(",") ? n.split(",")[1] : n).trim().split(/\s+/)[0] || ""; })()}
   T={T} fmt={fmt}
  />}
  {importAriveOpen && <ImportAriveModal
   open={importAriveOpen}
   onClose={() => setImportAriveOpen(false)}
   onImport={handleImportAriveLoan}
   searchArive={searchAriveLoans}
   initialQuery={importArivePrefill}
   T={T}
  />}
  {/* ═══ BORROWER "EMAIL ME THIS WORKSHEET" (Resend via Ops) ═══ */}
  {showBorrowerSend && <BorrowerSendModal
   open={showBorrowerSend}
   onClose={() => setShowBorrowerSend(false)}
   T={T}
   docKind={isRefi ? "refi" : "fees"}
   buildWorksheetProps={isRefi ? () => buildRefiSummaryProps(true) : buildWorksheetProps}
   scenarioName={scenarioName}
   borrowerName={borrowerName}
   defaultTo={borrowerEmail}
   loanOfficer={loanOfficer}
   loEmail={loEmail}
  />}
  {/* ═══ SHARE MODAL ═══ */}
  {showEmailModal && <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 16 }} onClick={() => setShowEmailModal(false)}>
   <div style={{ background: T.card, borderRadius: 20, maxWidth: 480, width: "100%", maxHeight: "calc(100vh - 32px)", overflowY: "auto", padding: "20px 18px 24px", boxShadow: "0 24px 64px rgba(0,0,0,0.35)" }} onClick={e => e.stopPropagation()}>
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
     <div style={{ fontSize: 18, fontWeight: 700, fontFamily: FONT }}>Share {isRefi ? "Refi" : "Purchase"} Estimate</div>
     <button aria-label="Close" onClick={() => setShowEmailModal(false)} style={{ background: T.pillBg, border: "none", borderRadius: 20, width: 32, height: 32, fontSize: 16, cursor: "pointer", color: T.textSecondary }}>✕</button>
    </div>
    <div style={{ marginBottom: 12 }}>
     <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: T.textSecondary, marginBottom: 6, fontFamily: FONT }}>Borrower Name</label>
     <input value={borrowerName} onChange={e => setBorrowerName(e.target.value)} placeholder="Client's full name"
      style={{ width: "100%", boxSizing: "border-box", background: T.inputBg, borderRadius: 12, border: `1px solid ${T.inputBorder}`, padding: "12px 14px", color: T.text, fontSize: 15, outline: "none", fontFamily: FONT }} />
    </div>
    <div style={{ marginBottom: 12 }}>
     <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: T.textSecondary, marginBottom: 6, fontFamily: FONT }}>Borrower Email</label>
     <input value={borrowerEmail} onChange={e => setBorrowerEmail(e.target.value)} placeholder="borrower@email.com"
      style={{ width: "100%", boxSizing: "border-box", background: T.inputBg, borderRadius: 12, border: `1px solid ${T.inputBorder}`, padding: "12px 14px", color: T.text, fontSize: 15, outline: "none", fontFamily: FONT }} />
    </div>
    <div style={{ marginBottom: 16 }}>
     <label style={{ display: "block", fontSize: 13, fontWeight: 500, color: T.textSecondary, marginBottom: 6, fontFamily: FONT }}>Borrower Phone <span style={{ fontWeight: 400, color: T.textTertiary }}>(for Text Link)</span></label>
     <input value={borrowerPhone} onChange={e => setBorrowerPhone(e.target.value)} placeholder="(510) 555-0123" inputMode="tel"
      style={{ width: "100%", boxSizing: "border-box", background: T.inputBg, borderRadius: 12, border: `1px solid ${T.inputBorder}`, padding: "12px 14px", color: T.text, fontSize: 15, outline: "none", fontFamily: FONT }} />
    </div>
    {loEmail && <div style={{ fontSize: 12, color: T.textTertiary, marginBottom: 12, padding: "8px 12px", background: T.pillBg, borderRadius: 8 }}>
     BCC: {loEmail} <span style={{ fontSize: 11 }}>(you'll get a copy)</span>
    </div>}
    {!loEmail && <Note color={T.orange}>Add your email in Settings → Team to auto-BCC yourself.</Note>}
    {/* ── Static summary row: Email Summary + Save PDF ── */}
    <div style={{ display: "flex", gap: 10, marginBottom: 10 }}>
     <button onClick={() => { setShowEmailModal(false); handleEmailWorksheet(); }} style={{ flex: 1, padding: 16, background: T.cta || T.blue, border: "none", borderRadius: 14, color: "#fff", fontWeight: 700, fontSize: 15, cursor: "pointer", fontFamily: FONT, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
      Email Worksheet (PDF)
     </button>
     {/* Purchase → fees worksheet download; refi → legacy refi estimate. */}
     <button onClick={() => { handleSaveScenarioPdf(); setShowEmailModal(false); }} style={{ flex: 1, padding: 16, background: `${T.blue}12`, border: `1px solid ${T.blue}30`, borderRadius: 14, color: T.blue, fontWeight: 700, fontSize: 15, cursor: "pointer", fontFamily: FONT, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
      Save PDF
     </button>
    </div>
    {/* Live links are the LO's tool (they create the client + share token).
        A share-link borrower already has their link: Copy Link in the Share
        tab and "Email Me This Worksheet" cover them (2026-10-31). */}
    {!isBorrower && (<>
    {/* ── Divider: "OR SEND A LIVE LINK" ── */}
    <div style={{
     display: "flex", alignItems: "center", gap: 10, margin: "14px 0 12px",
     fontSize: 11, fontFamily: MONO,
     letterSpacing: 2, textTransform: "uppercase",
     color: T.textTertiary, fontWeight: 600,
    }}>
     <div style={{ flex: 1, height: 1, background: T.separator }} />
     Or send a live link
     <div style={{ flex: 1, height: 1, background: T.separator }} />
    </div>
    {/* ── Live-link row: Email Live Link + Copy Live Link ── */}
    {/* Live link saves the current scenario to a borrower row and ships the
        share URL by email or clipboard. The borrower clicks the link, signs
        in via magic-link, and lands inside Blueprint pre-filled — every
        change they make round-trips back to Ops where the LO can see it. */}
    <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
     <button
      disabled={liveLinkSending || !borrowerEmail || !isCloud}
      onClick={() => handleSendLiveLink('email')}
      style={{
       flex: 1, padding: "16px 8px",
       background: 'linear-gradient(135deg, #3B6BF5, #2B4FCE)',
       border: 'none', borderRadius: 14, color: '#fff',
       fontWeight: 700, fontSize: 14,
       cursor: (liveLinkSending || !borrowerEmail || !isCloud) ? 'not-allowed' : 'pointer',
       fontFamily: FONT,
       display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
       opacity: (liveLinkSending || !borrowerEmail || !isCloud) ? 0.5 : 1,
       boxShadow: (liveLinkSending || !borrowerEmail || !isCloud) ? 'none' : '0 4px 14px rgba(59,107,245,0.3)',
      }}
     >
      <Icon name="mail" size={14} />
      {liveLinkSending ? 'Sending…' : 'Email Link'}
     </button>
     {/* Text Link: opens Messages with the share URL pre-filled (sms: URI) —
         the LO reviews and hits send themselves; nothing is sent server-side. */}
     <button
      disabled={liveLinkSending || borrowerPhone.replace(/\D/g, "").length < 10 || !isCloud}
      onClick={() => handleSendLiveLink('text')}
      style={{
       flex: 1, padding: "16px 8px",
       background: `${T.green}12`, border: `1px solid ${T.green}30`,
       borderRadius: 14, color: T.green,
       fontWeight: 700, fontSize: 14,
       cursor: (liveLinkSending || borrowerPhone.replace(/\D/g, "").length < 10 || !isCloud) ? 'not-allowed' : 'pointer',
       fontFamily: FONT,
       display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
       opacity: (liveLinkSending || borrowerPhone.replace(/\D/g, "").length < 10 || !isCloud) ? 0.5 : 1,
      }}
     >
      <Icon name="phone" size={14} />
      Text Link
     </button>
     <button
      disabled={liveLinkSending || !isCloud}
      onClick={() => handleSendLiveLink('copy')}
      style={{
       flex: 1, padding: "16px 8px",
       background: `${T.blue}12`, border: `1px solid ${T.blue}30`,
       borderRadius: 14, color: T.blue,
       fontWeight: 700, fontSize: 14,
       cursor: (liveLinkSending || !isCloud) ? 'not-allowed' : 'pointer',
       fontFamily: FONT,
       display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
       opacity: (liveLinkSending || !isCloud) ? 0.5 : 1,
      }}
     >
      <Icon name="link" size={14} />
      Copy Link
     </button>
    </div>
    {/* ── Passive disabled-state hint ──
        When the user can't actually click the live-link buttons (not signed
        in, or modal email blank), tell them WHY before they wonder. We hide
        this once an error or toast banner takes over so we never stack two
        explanatory rows on top of each other. */}
    {!liveLinkError && !liveLinkToast && (!isCloud || !borrowerEmail) && (
     <div style={{
      fontSize: 12, color: T.textTertiary, lineHeight: 1.4,
      padding: '8px 12px', marginBottom: 8,
      background: T.pillBg, borderRadius: 8,
      fontFamily: FONT,
     }}>
      {!isCloud
       ? "Sign in to send a live link. The Email Summary, Save PDF, and Copy to Clipboard options below still work."
       : "Add a borrower email above to email the live link, or a phone number to text it."}
     </div>
    )}
    {liveLinkError && (
     <div style={{
      fontSize: 12, color: T.red, lineHeight: 1.4,
      padding: '8px 12px', marginBottom: 8,
      background: `${T.red}10`, borderRadius: 8,
      fontFamily: FONT,
     }}>
      {liveLinkError}
     </div>
    )}
    {liveLinkToast && (
     <div style={{
      fontSize: 12, color: T.green, fontWeight: 600,
      padding: '8px 12px', marginBottom: 8,
      background: `${T.green}12`, borderRadius: 8,
      fontFamily: FONT,
      display: 'flex', alignItems: 'center', gap: 6,
     }}>
      <Icon name="check" size={12} /> {liveLinkToast}
     </div>
    )}
    </>)}
    <button onClick={() => { navigator.clipboard.writeText(generateSummaryText()); setShowEmailModal(false); }} style={{ width: "100%", padding: 12, background: "transparent", border: "none", color: T.textTertiary, fontWeight: 600, fontSize: 13, cursor: "pointer", fontFamily: FONT }}>
     Copy to Clipboard
    </button>
    <div style={{ background: `${T.orange}10`, borderRadius: 10, padding: "8px 12px", marginTop: 8 }}>
     <div style={{ fontSize: 10, color: T.textTertiary, lineHeight: 1.5 }}>Email is not encrypted. This is not an official loan quote. Only send to verified recipients.</div>
    </div>
   </div>
  </div>}
   {/* PricePoint / Markets header for mobile — mirrors Blueprint's
       UnifiedHeader pattern (2026-05-03): hamburger button on the left
       opens the RealStack shell drawer, wordmark in the same bold font
       as "Blueprint". The Blueprint|PricePoint segmented pill that used
       to live here was removed because cross-product nav now lives in
       the drawer. Desktop continues to use the sidebar switcher. */}
   {/* Navy in light mode (Chris 2026-12-02), the same bar as Blueprint's and
       as PricePoint's on desktop. Solid, no blur: iOS 26 Safari only tints the
       status-bar strip from a solid bar (see UnifiedHeader). */}
   {!isDesktop && appMode !== "blueprint" && (
    <div style={{
      position: "sticky", top: 0,
      zIndex: 60, background: navyChrome ? "#0B2545" : T.headerBg,
      ...(navyChrome ? {} : { backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)" }),
      borderBottom: `1px solid ${navyChrome ? "rgba(255,255,255,0.14)" : T.separator}`,
      paddingTop: "max(0px, env(safe-area-inset-top))",
    }}>
     <div style={{
       display: "flex", alignItems: "center", gap: 8,
       padding: "0 14px", minHeight: 40,
     }}>
      {/* Wordmark — tapping it opens the RealStack shell drawer (the hamburger
          was retired 2026-09-06). Same bold style as the Blueprint wordmark,
          with the one-per-surface "powered by" microline beneath. */}
      <button type="button" onClick={() => setMobileMenuOpen(true)} aria-label="Open RealStack menu" aria-expanded={mobileMenuOpen} aria-haspopup="dialog"
       style={{ background: "transparent", border: "none", padding: 0, margin: 0, cursor: "pointer", textAlign: "left", display: "flex", flexDirection: "column", gap: 2, minHeight: 36, justifyContent: "center", WebkitTapHighlightColor: "transparent" }}>
       <span style={{ fontSize: 15, fontWeight: 800, letterSpacing: "-0.03em", color: navyChrome ? "#fff" : T.text, whiteSpace: "nowrap", lineHeight: 1, fontFamily: FONT }}>{appMode === "pricepoint" ? "PricePoint" : appMode === "markets" ? "Markets" : ""}</span>
       <span style={{ fontFamily: MONO, fontSize: 8.5, fontWeight: 500, letterSpacing: "0.15em", textTransform: "uppercase", color: navyChrome ? "rgba(255,255,255,0.68)" : T.textTertiary, lineHeight: 1, whiteSpace: "nowrap" }}>Powered by RealStack</span>
      </button>
      {/* PricePoint portals its notifications bell in here (top-right, in line
          with the wordmark) — see ppBellSlot in PricePoint.jsx. */}
      {appMode === "pricepoint" && <div id="pp-header-actions" style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8 }} />}
      <div style={{ marginLeft: appMode === "pricepoint" ? 0 : "auto", display: "flex" }}>
       <ShellAccount variant="avatar" user={shellUser} appMode={appMode}
        onSignIn={shellSignIn} onSignOut={shellSignOut} T={T} />
      </div>
     </div>
    </div>
   )}
   {/* Experience picker removed (onboarding cut to one screen, 2026-10-01). */}
   {/* ── Blueprint Mode ── */}
   {appMode === "blueprint" && <>
   {/* ── Content area (pushed down by fixed UnifiedHeader) ──
       Mobile header: Row 1 (48) + stats (~46) = 94px + safe-area.
       Cloud mode adds the LO picker row (+24) = 118px + safe-area.
       Desktop: Row 1 (44) + stats (48) + border = 96, no safe-area. */}
   {/* Header spacer — the Share Link row folded into header Row 1 (2026-07-07),
       so LO mode no longer needs the taller 116px variant. */}
   {/* --bp-header-h is published by UnifiedHeader's ResizeObserver (real
       rendered height, safe-area included). The fallback only applies before
       the first layout pass. */}
   <div style={{ paddingTop: isDesktop ? "var(--bp-header-h, 96px)" : "var(--bp-header-h, calc(92px + env(safe-area-inset-top, 0px)))" }} />
   {/* ── LO / Realtor Co-Brand Bar (rendered below the header spacer so the
        fixed header can't cover the realtor's name on phones; audit #5) — LO always paired with the referring
        realtor when one is active. With no realtor it still shows (LO-only)
        on borrower-facing surfaces (isBorrower), but NOT in the LO's own
        working view — Christo doesn't need his own banner while working. ── */}
   {/* A purchase client's buyer's agent (Deal Team) sits beside the LO when
       no partner link named a realtor (Chris 2026-11-20). */}
   {(realtorPartner || isBorrower) && (
    <CoBrandBar
     isDesktop={isDesktop}
     loInfo={{ loanOfficer, loEmail, loPhone, loNmls, companyName, companyNmls, loPhoto }}
     realtorPartner={teamAgent}
    />
   )}
   {/* View-only scenario (borrower share link, Christo 2026-10-12): one slim
       note under the header, in the shared Note style. */}
   {scenarioReadOnly && !borrowerListEmpty && (
    <div style={{ padding: isDesktop ? "0 32px" : "0 20px", maxWidth: isDesktop ? "min(1600px, 92vw)" : "none", margin: isDesktop ? "0 auto 8px" : "0 0 8px" }}>
     <Note strong style={{ marginTop: 8 }}>
      <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
       <span style={{ display: "flex", flexShrink: 0, color: T.textSecondary }}><Icon name="lock" size={14} /></span>
       <span>View only. Your loan officer has locked this scenario.</span>
      </span>
     </Note>
    </div>
   )}
   {borrowerListEmpty ? (
    <div style={{ padding: isDesktop ? "0 32px" : "0 20px" }}>
     <div style={{ maxWidth: 440, margin: "48px auto", textAlign: "center", background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 16, boxShadow: T.cardShadow, padding: "28px 20px", fontFamily: FONT }}>
      <div style={{ display: "flex", justifyContent: "center", color: T.blue, marginBottom: 10 }}><Icon name="home" size={24} /></div>
      <div style={{ fontSize: 16, fontWeight: 700, color: T.text, marginBottom: 6 }}>Almost ready</div>
      <div style={{ fontSize: 13, color: T.textSecondary, lineHeight: 1.5 }}>Your loan officer is still building your Blueprint. Check back soon.</div>
     </div>
    </div>
   ) : (
   <ReadOnlyContext.Provider value={roEnforced}>
   <div data-presence-root="" ref={contentRootRef} {...roGuard} style={{ padding: isDesktop ? "0 32px" : "0 20px", maxWidth: isDesktop ? "min(1600px, 92vw)" : "none", margin: isDesktop ? "0 auto" : 0 }} onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
{/* ?listing= flyer banner / expired-link notice on the Calculator tab. The
    Overview copy renders with the Overview content instead, so the
    fixed "On this page" pill can't sit on top of the banner. */}
{tab === "calc" && listingBannerEl}
{/* Version history sheet + the undo / restore message (Christo 2026-10-13). */}
{versionSheet && (
 <Suspense fallback={null}>
  <VersionHistorySheet T={T} isOpen onClose={() => setVersionSheet(null)}
   scenarioId={versionSheet.id} scenarioName={versionSheet.name} borrowerId={activeBorrower?.id}
   canRestore={!scenarioReadOnly} canCopy={!isBorrower || borrowerCanCreate} showDeleted={scenariosAreCloud && !isBorrower}
   onRestore={restoreVersion} onOpenCopy={openVersionCopy} onRecoverDeleted={recoverDeletedScenario} />
 </Suspense>
)}
{undoToast && (
 <div role="status" aria-live="polite" style={{ position: "fixed", left: "50%", transform: "translateX(-50%)", bottom: isDesktop ? 24 : `calc(${MOBILE_TAB_BAR_HEIGHT}px + env(safe-area-inset-bottom, 0px) + var(--bp-team-strip-h, 0px) + 56px)`, zIndex: 10000, background: T.text, color: T.bg, borderRadius: 9999, padding: "9px 18px", fontSize: 13, fontWeight: 600, fontFamily: FONT, boxShadow: "0 8px 24px rgba(15,23,41,0.25)", maxWidth: "calc(100vw - 32px)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis", pointerEvents: "none" }}>
  {undoToast}
 </div>
)}
<TabIntro id={tab} />
<Suspense fallback={null}>
{/* ═══ CALCULATOR ═══ */}
{tab === "calc" && <CalculatorContent {...{T, isDesktop, calc, fmt, fmt2, pct, changedFields, paySegs, nonQm, setNonQm, flip, setFlip, aio, setAio, aioView, setTab, salesPrice, setSalesPrice, city, taxState, isRefi, downPct, setDownPct, downMode, setDownMode, loanType, setLoanType, firstTimeBuyer, includeEscrow, setIncludeEscrow, escrowInsWaived, setEscrowInsWaived, loanPurpose, setLoanPurpose, refiCurrentRate, rate, setRate, rateCustom, applyMarketRate, rateAdj, rateAdjReason, rateAdjSetAt, rateAdjBy, rateAdjs, setRateAdjustment, canAdjustRate: isCloud && !isBorrower && !showListingBanner, rateAdjLo: { name: rateAdjBy || loanOfficer, nmls: rateAdjBy ? rateAdjNmls : loNmls }, term, setTerm, refiPurpose, refiCashOut, refiNewLoanAmtOverride, setRefiNewLoanAmtOverride, isPulse, markTouched, fetchRates, ratesLoading, ratesError, liveRates, fredApiKey, userLoanTypeRef, setAutoJumboSwitch, autoJumboSwitch, LOAN_TYPES, vaUsage, setVaUsage, VA_USAGE, getHighBalLimit: getCountyHighBal, UNIT_COUNT, propType, setPropType, PROP_TYPES, subjectRentalIncome, setSubjectRentalIncome, rentMode, setRentMode, unitRents, setUnitRents, occupiedUnits, setOccupiedUnits, rentUnitCount, appreciationRate, setAppreciationRate, propertyState, setPropertyState, setCity, propertyCounty, setPropertyCounty, STATE_NAMES_PROP, CITY_NAMES, STATE_CITIES, propTaxMode, STATE_PROPERTY_TAX_RATES, taxRateLocked, setTaxRateLocked, taxExemptionLocked, setTaxExemptionLocked, taxBaseRateOverride, setTaxBaseRateOverride, propTaxExpanded, setPropTaxExpanded, fixedAssessments, setFixedAssessments: setFixedAssessmentsManual, resetFixedAssessments: () => setFixedAssessmentsAuto(true), taxBill, CITY_TAX_RATES, taxExemptionOverride, setTaxExemptionOverride, propTaxCustomize, setPropTaxCustomize, pmiRateLocked, setPmiRateLocked, pmiRateOverride, setPmiRateOverride, pmiChartOverrides, setPmiChartOverrides, pmiSource, setPmiSource, annualIns, setAnnualIns: setAnnualInsManual, setRefiAnnualIns, refiAnnualTax, setRefiAnnualTax, refiTaxAssessedMode, setRefiTaxAssessedMode, refiNewEscrowTax, setRefiNewEscrowTax: setRefiNewEscrowTaxManual, refiNewEscrowIns, setRefiNewEscrowIns: setRefiNewEscrowInsManual, hoa, setHoa, buydownType, setBuydownType, buydownPaidBy, setBuydownPaidBy, buydownAutoOpen: showListingBanner && !placeScenarioOn, underwritingFee, processingFee, propertyZip, setPropertyZip, insArea, onInsuranceNotes: sideAllowed && isDesktop ? () => openSideCard("ins") : null, creditScore, StopLight, handlePillarClick, allGood, someGood, refiPillarCount, purchPillarCount, refiLtvCheck, PayRing, Card, Inp, Sel, Note, SearchSelect, InfoTip, Icon, GuidedNextButton, ClusterContinue}} />}
{tab === "amort" && <AmortContent {...{T, isDesktop, calc, fmt, payExtra, setPayExtra, extraPayment, setExtraPayment: setExtraPaymentByUser, amortView, setAmortView, term, rate, salesPrice, appreciationRate, setAppreciationRate, isPulse, markTouched, Hero, Card, Inp, Tab, MRow, GuidedNextButton}} />}
{/* ═══ COSTS ═══ */}
{tab === "costs" && <CostsContent {...{T, isDesktop, calc, fmt, fmt2, isRefi, downPct, underwritingFee, setUnderwritingFee, processingFee, setProcessingFee, adminFee, setAdminFee, lenderWireFee, setLenderWireFee, discountPts, setDiscountPts, originatorComp, setOriginatorComp, appraisalFee, setAppraisalFee, creditReportFee, setCreditReportFee, floodCertFee, setFloodCertFee, mersFee, setMersFee, taxServiceFee, setTaxServiceFee, escrowFee, setEscrowFee: setEscrowFeeManual, courierFee, setCourierFee, loanTieInFee, setLoanTieInFee, notaryFee, setNotaryFee, envProtectionLien, setEnvProtectionLien, titleInsurance, setTitleInsurance: setTitleInsuranceManual, titleSearch, setTitleSearch, settlementFee, setSettlementFee, transferTaxCity, setTransferTaxCity, transferTaxSplit, setTransferTaxSplit, transferTaxCountySplit, setTransferTaxCountySplit, city, propertyState, propertyCounty, salesPrice, getTTCitiesForState, getTTForCity, recordingFee, setRecordingFee, ownersTitleIns, setOwnersTitleIns, homeWarranty, setHomeWarranty, hoa, hoaTransferFee, setHoaTransferFee, buyerPaysComm, setBuyerPaysComm, buyerCommPct, setBuyerCommPct, closingMonth, setClosingMonth, closingDay, setClosingDay, closingYear, setClosingYear, propertyTaxesInstallment, setPropertyTaxesInstallment, sellersProratedTaxCredit, setSellersProratedTaxCredit, annualIns, setAnnualIns: setAnnualInsManual, includeEscrow, setIncludeEscrow, setRefiNewEscrowTax: setRefiNewEscrowTaxManual, setRefiNewEscrowIns: setRefiNewEscrowInsManual, lenderCredit, setLenderCredit, sellerCredit, setSellerCredit, sellerCreditPct, setSellerCreditPct, realtorCredit, setRealtorCredit, emd, setEmd, emdPct, setEmdPct, emdPaid, setEmdPaid, emdLocked, setEmdLocked, emdFlat, setEmdFlat, customFees, setCustomFees, hiddenFees, setHiddenFees, Hero, Card, Sec, Inp, Sel, Note, MRow, GuidedNextButton, skillLevel, isPulse, markTouched, ClusterContinue}} />}
{/* ═══ INCOME ═══ */}
{tab === "income" && <LockedSection locked={!!borrowerLocks.incomes} T={T} label="Income"><IncomeContent {...{T, isDesktop, calc, fmt, incomes, addIncome, updateIncome, removeIncome, removeBorrower, otherIncome, setOtherIncome, otherIncome2, setOtherIncome2, numBorrowers, setNumBorrowers, borrowerNames, setBorrowerNames, otherIncomeByBorrower, setOtherIncomeByBorrower, otherIncomeItems, setOtherIncomeItems, Hero, Card, Sec, TextInp, Inp, Sel, Note, Progress, VARIABLE_PAY_TYPES, PAY_TYPES, loanType, isPulse, GuidedNextButton, ClusterContinue, isBorrower, assets, term, nonQm, isRefi}} /></LockedSection>}
{/* ═══ ASSETS ═══ */}
{tab === "assets" && <LockedSection locked={!!borrowerLocks.assets} T={T} label="Assets"><AssetsContent {...{T, isDesktop, calc, fmt, assets, addAsset, updateAsset, removeAsset, openMismoImport, borrowerNames, numBorrowers, assetClientName, teamCoBorrower, setAllAssetsClosing, Hero, Card, Progress, Sec, TextInp, Inp, Sel, Note, RESERVE_FACTORS, ASSET_TYPES, getReserveFactor, loanType, guideField, isPulse, GuidedNextButton, ClusterContinue}} /></LockedSection>}
{/* ═══ DEBTS ═══ */}
{tab === "debts" && <LockedSection locked={!!borrowerLocks.debts} T={T} label="Credit & Debts"><DebtsContent {...{T, isDesktop, calc, fmt, creditReport, setCreditReport, creditScoreFrom, canEditCredit: !isBorrower, creditScore, setCreditScore: setCreditScoreUi, loanType, borrowerNames, numBorrowers, assetClientName, teamCoBorrower, debts, debtFree, setDebtFree, openMismoImport, ownsProperties, setOwnsProperties, reos, setReos, syncDebtBalance, syncDebtPayment, guideTouched, markTouched, isPulse, Hero, Card, Sec, TextInp, Inp, Sel, Note, Progress, DEBT_TYPES, PAYOFF_OPTIONS, GuidedNextButton, ClusterContinue}} /></LockedSection>}
{/* ═══ REO (Real Estate Owned) ═══ */}
{tab === "reo" && <ReoContent {...{T, isDesktop, calc, fmt, reos, addReo, updateReo, removeReo, syncReoPayment, syncReoBalance, debts, setReos, debtFree, hasSellProperty, setHasSellProperty, sellLinkedReoId, setSellLinkedReoId, sellPrice, setSellPrice, sellMortgagePayoff, setSellMortgagePayoff, sellCommission, setSellCommission, sellTransferTaxCity, setSellTransferTaxCity, sellEscrow, setSellEscrow, sellTitle, setSellTitle, sellOther, setSellOther, sellSellerCredit, setSellSellerCredit, sellSellerCreditPct, setSellSellerCreditPct, sellCostBasis, setSellCostBasis, sellImprovements, setSellImprovements, sellYearsOwned, setSellYearsOwned, sellPrimaryRes, setSellPrimaryRes, married, taxState, TT_CITY_NAMES, getTTForCity, MRow, ownsProperties, setOwnsProperties, Hero, Card, Sec, Inp, Sel, TextInp, Note, Progress, REO_PROPERTY_TYPES, REO_OCCUPANCY_TYPES, isPulse, markTouched, GuidedNextButton}} />}
{/* ═══ QUALIFY ═══ */}
{tab === "qualify" && <QualifyContent {...{T, isDesktop, calc, fmt, pct, setLoanLock, maxDtiOverrides, setMaxDtiOverrides, canEditMaxDti: isCloud && !isBorrower, isRefi, loanType, firstTimeBuyer, downPct, setDownPct, creditScore, setCreditScore: setCreditScoreUi, refiPurpose, refiLtvCheck, allGood, someGood, refiPillarCount, purchPillarCount, setTab, handlePillarClick, isPulse, isTabUnlocked, affordIncome, affordDebts, affordDown, affordTerm, affordRate, affordLoanType, affordTargetDTI, setAffordTargetDTI, debts, debtFree, salesPrice, setSalesPrice, rate, setRate, term, setTerm, setLoanType, userLoanTypeRef, setAutoJumboSwitch, confirmAffordApply, setConfirmAffordApply, getHighBalLimit: getCountyHighBal, propType, incomes, subjectRentalIncome, otherIncome, otherIncome2, reos, propertyCounty, propertyState, StopLight, Card, Sec, Inp, Note, Progress, Hero, MRow, GuidedNextButton}} />}
{/* ═══ TAX SAVINGS / SCHEDULE E ═══ */}
{tab === "tax" && <TaxContent {...{T, isDesktop, calc, fmt, taxIncomeOverride, setTaxIncomeOverride, loanPurpose, subjectRentalIncome, appreciationRate, setAppreciationRate, assessedLand, setAssessedLand, assessedImprovements, setAssessedImprovements, rentalSharePctOverride, setRentalSharePctOverride, schedEVacancyPct, setSchedEVacancyPct, schedEMgmtPct, setSchedEMgmtPct, occupiedUnits, setOccupiedUnits, propType, married, setMarried, FILING_STATUSES, taxState, setTaxState, STATE_NAMES, STATE_TAX, FED_BRACKETS, FED_STD_DEDUCTION, showFedBrackets, setShowFedBrackets, showStateBrackets, setShowStateBrackets, isPulse, markTouched, setTab, Hero, Card, Sec, Inp, Sel, Note, MRow, InfoTip, GuidedNextButton}} />}
{/* ═══ CALIFORNIA PROP 19 TRANSFER ═══ */}
{tab === "prop19" && <Prop19Content {...{T, isDesktop, fmt, prop19, prop19Eligibility, setProp19Eligibility, prop19OldTaxableValue, setProp19OldTaxableValue, prop19OldSalePrice, setProp19OldSalePrice, prop19SaleDate, setProp19SaleDate, prop19PurchaseDate, setProp19PurchaseDate, prop19TransfersUsed, setProp19TransfersUsed, city, propertyCounty, prop19RateOverride, setProp19RateOverride, fixedAssessments, setFixedAssessments: setFixedAssessmentsManual, Hero, Card, Sec, Inp, Note, MRow}} />}
{/* ═══ SELLER NET ═══ */}
{tab === "sell" && <SellContent {...{T, isDesktop, calc, fmt, reos, debts, saleAfter, setSaleAfter, saleAfterLocked: roEnforced, openCompare: () => setTab("compare"), sellLinkedReoId, setSellLinkedReoId, sellPrice, setSellPrice, sellMortgagePayoff, setSellMortgagePayoff, sellCommission, setSellCommission, sellTransferTaxCity, setSellTransferTaxCity, sellEscrow, setSellEscrow, sellTitle, setSellTitle, sellOther, setSellOther, sellSellerCredit, setSellSellerCredit, sellSellerCreditPct, setSellSellerCreditPct, sellCostBasis, setSellCostBasis, sellImprovements, setSellImprovements, sellYearsOwned, setSellYearsOwned, sellPrimaryRes, setSellPrimaryRes, married, taxState, TT_CITY_NAMES, getTTForCity, Hero, Card, Sec, Inp, Sel, Note, MRow, GuidedNextButton}} />}
{/* ═══ DEAL TEAM ═══ */}
{tab === "myhome" && homeReportLink && <MyHomeTab T={T} url={homeReportLink} />}
{tab === "notes" && showNotesTab && <NotesTab T={T} isDesktop={isDesktop} isBorrower={isBorrower} clientName={activeBorrower?.name || ""} scenarioId={activeScenarioId} notesApi={notesApi} vars={noteVars} />}
{tab === "changes" && canSeeChanges && (
 <Suspense fallback={<div style={{ padding: 40, textAlign: "center", color: T.textTertiary, fontFamily: FONT, fontSize: 13 }}>Loading changes...</div>}>
  <ChangesTab T={T} isDesktop={isDesktop} borrowerId={activeBorrower.id} clientName={activeBorrower?.name || ""} Sec={Sec} Note={Note} />
 </Suspense>
)}
{tab === "timeline" && liveLoan && <LoanTimelineTab {...{T, isDesktop, isBorrower, liveLoan, Sec, Note}} clientName={activeBorrower?.name || ""} />}
{tab === "team" && <TeamContent {...{T, isDesktop, isBorrower, isCloud, isRefi, activeBorrower, borrowerMode, auth, Hero, Card, Sec, Note, TextInp, onRenameClient: handleRenameClient, onUpdateClientContact: handleUpdateClientContact}} />}
{/* ═══ MY PIPELINE (LO only — per-LO Ops/Arive loans, B5) ═══ */}
{tab === "pipeline" && isCloud && !isBorrower && (
 <Suspense fallback={<div style={{ padding: 40, textAlign: "center", color: T.textTertiary, fontFamily: FONT, fontSize: 13 }}>Loading Pipeline...</div>}>
  <LoPipelinePanel T={T} FONT={FONT} auth={auth} isDesktop={isDesktop} blueprintTouch={blueprintTouch} onOpenFlyer={openFlyer} onOpenClient={(entry) => { setTab("overview"); openClient(entry); }}
   importCtx={{
    // row.guid (sysGUID) is the Arive detail key; older deployed Ops rows
    // lack it — row.id then degrades to a friendly in-modal error.
    fetchPayload: (row) => fetchAriveImport(row.guid || row.id),
    create: createClientFromArivePayload,
    loInfo: { loanOfficer, loEmail, loPhone, loNmls, companyName, companyNmls, loSignature, authEmail: auth?.user?.email || "" },
   }} />
 </Suspense>
)}
{/* ═══ SUMMARY ═══ */}
{tab === "summary" && (() => {
 // A refinance walked in steps ends on Review & send, whose Share button
 // lands here. The train comes along so the way back is right there (Chris
 // 2026-12-03, John Meeney's refi: the train vanished and there was no way
 // back). Any station returns to that step on the Overview.
 const refiTrain = isRefi && !(() => { try { return localStorage.getItem("bp_refi_show_all") === "1"; } catch { return false; } })() ? (
  <RefiSteps T={T} isDesktop={isDesktop} step={REFI_STEPS.length - 1} calc={calc} fmt={fmt}
   onStep={(i) => {
    setRefiStepState({ id: activeScenarioId, step: i });
    onRefiStep(i);
    setTab("overview");
    setTimeout(() => { try { window.scrollTo({ top: 0 }); } catch { /* old browsers */ } }, 50);
   }} />
 ) : null;
 // ═══ SHARE (redesigned 2026-10-31, Christo: "too many places to click") ═══
 // First principles: this tab answers ONE question per audience.
 //  · LO: how does the client get this? Two answers, side by side:
 //    the live Blueprint (link, the default) or a PDF worksheet (snapshot).
 //    Who can open the link sits with the link. Edit locks + version history
 //    fold away below. The numbers themselves live in the header and their
 //    own tabs, so the old Loan Overview / Monthly Breakdown / Qualification
 //    recap is gone.
 //  · Borrower / public app: get pre-approved, or keep a copy.
 // previewUrl opens this exact file for the LO (the team can open any file).
 // What the client gets is OPEN_URL: sign in, and their Blueprint opens.
 const previewUrl = activeBorrower?.share_token ? `${WEB_ORIGIN}?share=${activeBorrower.share_token}` : "";
 const shareUrl = previewUrl ? OPEN_URL : "";
 const firstName = (activeBorrower?.name || "").trim().split(/\s+/)[0] || "";
 const toEmail = (activeBorrower?.email || "").trim();
 const toPhone = String(activeBorrower?.phone || "").replace(/[^\d+]/g, "");
 const isLO = isCloud && !isBorrower;
 const copyShareUrl = () => {
  if (!shareUrl) return;
  navigator.clipboard.writeText(shareUrl).then(() => {
   setShareLinkCopied(true); setTimeout(() => setShareLinkCopied(false), 2000);
  }).catch(() => { prompt("Copy this link:", shareUrl); });
 };
 // The open client already has the link: email / text it straight from
 // their file (the old modal re-saved the scenario as a new row first).
 const emailShareUrl = () => {
  if (!shareUrl || !toEmail) return;
  setSendBlueprint({ borrowerId: activeBorrower.id, to: [toEmail], name: activeBorrower?.name || "" });
 };
 const textShareUrl = () => {
  if (!shareUrl || toPhone.replace(/\D/g, "").length < 10) return;
  const body = `Hi${firstName ? ` ${firstName}` : ""}! Here's your live Mortgage Blueprint. It updates as we fine-tune your numbers. Sign in with your email here: ${shareUrl}`;
  window.open(`sms:${toPhone}?&body=${encodeURIComponent(body)}`, "_self");
  markHunterOfferSent();
 };
 const pill = (primary, disabled) => ({
  display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 7,
  padding: "10px 16px", borderRadius: 9999, fontSize: 13.5, fontWeight: 700, fontFamily: FONT,
  cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.45 : 1, textDecoration: "none", whiteSpace: "nowrap",
  ...(primary
   ? { background: "linear-gradient(135deg, #3B6BF5, #2B4FCE)", color: "#fff", border: "none" }
   : { background: T.card, color: T.text, border: `1px solid ${T.separator}` }),
 });
 const optionHead = (icon, title, sub) => (
  <div style={{ display: "flex", gap: 12, alignItems: "flex-start", marginBottom: 14 }}>
   <div style={{ width: 38, height: 38, borderRadius: 12, background: `${T.blue}14`, color: T.blue, display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}><Icon name={icon} size={18} /></div>
   <div style={{ minWidth: 0 }}>
    <div style={{ fontSize: 16, fontWeight: 700, color: T.text, fontFamily: FONT, letterSpacing: "-0.01em" }}>{title}</div>
    <div style={{ fontSize: 12.5, color: T.textSecondary, lineHeight: 1.5, marginTop: 2, fontFamily: FONT }}>{sub}</div>
   </div>
  </div>
 );
 const disclaimer = (
  <div style={{ fontSize: 11, lineHeight: 1.5, marginTop: 14, fontFamily: FONT, color: T.textTertiary }}>An estimate from the numbers entered, not a pre-qualification or a commitment to lend. Rates change daily; subject to lender requirements.</div>
 );

 // ── LO ──
 const pdfTitle = isRefi ? "Savings summary PDF" : "Fees worksheet PDF";
 const phoneOk = toPhone.replace(/\D/g, "").length >= 10;
 const quietLink = { background: "none", border: "none", padding: 0, color: T.blue, fontWeight: 600, fontSize: 12.5, cursor: "pointer", fontFamily: FONT, textDecoration: "none", display: "inline-flex", alignItems: "center", gap: 5 };
 const sendPick = (key, icon, title, sub) => {
  const on = shareSend === key;
  return (
   <button key={key} type="button" role="radio" aria-checked={on} onClick={() => setShareSend(key)}
    style={{ display: "flex", gap: 12, alignItems: "flex-start", textAlign: "left", padding: "14px 16px", borderRadius: 16, cursor: "pointer", fontFamily: FONT,
     background: T.card, color: T.text, border: `1.5px solid ${on ? T.blue : T.cardBorder}`, boxShadow: on ? `0 0 0 3px ${T.blue}22` : "none" }}>
    <span style={{ width: 36, height: 36, borderRadius: 11, flexShrink: 0, display: "flex", alignItems: "center", justifyContent: "center", background: on ? T.blue : `${T.blue}14`, color: on ? "#fff" : T.blue }}><Icon name={icon} size={17} /></span>
    <span style={{ minWidth: 0, flex: 1 }}>
     <span style={{ display: "block", fontSize: 15.5, fontWeight: 700, letterSpacing: "-0.01em", color: T.text }}>{title}</span>
     <span style={{ display: "block", fontSize: 12.5, color: T.textSecondary, lineHeight: 1.5, marginTop: 2 }}>{sub}</span>
    </span>
    <span aria-hidden="true" style={{ width: 18, height: 18, borderRadius: 9999, flexShrink: 0, marginTop: 2, border: `1.5px solid ${on ? T.blue : T.separator}`, background: on ? T.blue : "transparent", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center" }}>{on && <Icon name="check" size={11} />}</span>
   </button>
  );
 };
 // The other ways the live Blueprint gets to them, under the Send button.
 const liveLinks = shareUrl ? (
  <div style={{ marginTop: 14 }}>
   <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px 16px" }}>
    <button type="button" onClick={copyShareUrl} style={quietLink}><Icon name={shareLinkCopied ? "check" : "copy"} size={13} />{shareLinkCopied ? "Link copied" : "Copy the link"}</button>
    {phoneOk && <button type="button" onClick={textShareUrl} title={`Text ${activeBorrower.phone}`} style={quietLink}><Icon name="phone" size={13} />Text it</button>}
    <a href={previewUrl} target="_blank" rel="noopener noreferrer" title="Open it the way they'll see it" style={quietLink}><Icon name="eye" size={13} />Preview as {firstName || "them"}</a>
   </div>
   {(!toEmail || !phoneOk) && (
    <div style={{ fontSize: 12, color: T.textTertiary, marginTop: 8, fontFamily: FONT }}>
     {!toEmail && !phoneOk ? "No email or phone on file" : !toEmail ? "No email on file" : "No phone on file"}: add it on <button type="button" onClick={() => setTab("team")} style={{ ...quietLink, fontSize: 12 }}>Deal Team</button>.
    </div>
   )}
  </div>
 ) : null;
 // A purchase has no PDF dock: the worksheet opens in its own tab.
 const viewWorksheetPdf = () => {
  const w = window.open("", "_blank");
  renderWorksheetBlob(buildWorksheetProps(), "fees").then((blob) => {
   const u = URL.createObjectURL(blob);
   if (w) w.location.href = u; else window.open(u, "_blank");
  }).catch((e) => { console.error("Worksheet preview failed:", e); try { w?.close(); } catch { /* already gone */ } alert("Could not generate the PDF. Please try again."); });
 };
 if (isLO) return (
  <div style={{ maxWidth: 1080, margin: "0 auto", paddingTop: 18 }}>
   {refiTrain}
   <div style={{ marginBottom: 14 }}>
    <div style={{ fontSize: 24, fontWeight: 800, letterSpacing: "-0.03em", fontFamily: FONT, color: T.text }}>{firstName ? `Share with ${firstName}` : "Share"}</div>
    <div style={{ fontSize: 13.5, color: T.textSecondary, marginTop: 4, fontFamily: FONT }}>{scenarioName ? <><strong style={{ fontWeight: 600 }}>{scenarioName}</strong>: </> : null}pick what they get. The email is ready below.</div>
   </div>
   {/* Which one goes out. The composer for the pick is already open under
       it, with the email as it arrives (Chris 2026-12-03). */}
   <div role="radiogroup" aria-label="What to send" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 12, marginBottom: 4 }}>
    {sendPick("live", "link", "Live Blueprint", "The file itself, like a shared Google Sheet. They sign in and it opens, with every scenario, and it updates as you do.")}
    {sendPick("pdf", "file", pdfTitle, isRefi ? "A snapshot of today's savings and closing costs to print or forward. It won't update when you do." : "A snapshot of today's numbers and fees to print or forward. It won't update when you do.")}
   </div>
   {shareSend === "live" ? (
    !activeBorrower ? (
     <Card style={{ marginTop: 12 }}>
      {optionHead("user", "Open a client first", "The live Blueprint lives on a client's file. Pick one from the client picker above, or create one for this scenario.")}
      <button onClick={() => setCreateClientOpen(true)} style={pill(true)}><Icon name="plus" size={14} />New client</button>
     </Card>
    ) : !shareUrl ? (
     <Card style={{ marginTop: 12 }}>
      <div style={{ fontSize: 13, color: T.textSecondary, fontFamily: FONT }}>This client isn't set up to share yet. Reopen them from the client picker.</div>
     </Card>
    ) : isSignedInLO ? (
     <div style={{ marginTop: 12 }}>
      <SendBlueprintModal key={activeBorrower.id} inline open T={T}
       borrowerId={activeBorrower.id}
       defaultTo={toEmail ? [toEmail] : []}
       firstName={firstName}
       borrowerName={activeBorrower?.name || ""}
       isRefi={isRefi}
       shareUrl={OPEN_URL}
       loInfo={{ loanOfficer, loEmail, loPhone, loNmls, companyName, companyNmls }}
       signature={loSignature}
       realtorPartner={realtorPartner}
       authEmail={auth?.user?.email || ""}
       onSent={markHunterOfferSent}
       footer={liveLinks}
      />
     </div>
    ) : (
     <Card style={{ padding: 18, marginTop: 12 }}>
      {optionHead("link", "Live Blueprint", `Shared with ${toEmail || "the email on file"}. They sign in at blueprint.realstack.app and it opens. There is no copy: you both work in the same file.`)}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
       <button onClick={emailShareUrl} disabled={!toEmail} title={toEmail ? `Email ${toEmail}` : "No email on file"} style={pill(true, !toEmail)}><Icon name="mail" size={14} />Email</button>
      </div>
      {liveLinks}
     </Card>
    )
   ) : isSignedInLO ? (
    <RefiSendComposer key={`share:${activeScenarioId || "local"}:${scenarioName}:${isRefi ? "refi" : "fees"}`} T={T}
     docKind={isRefi ? "refi" : "fees"}
     firstName={firstName || firstNameOf(borrowerName)} borrowerName={borrowerName} scenarioName={scenarioName}
     defaultTo={toEmail || borrowerEmail}
     figures={isRefi
      ? refiEmailFigures({ calc, rate, term, loanType, currentRate: calc.refiCurTotalDebt > calc.refiEffBalance && calc.refiBlendedRate > 0 ? calc.refiBlendedRate : calc.refiCurRateEff })
      : purchaseEmailFigures({ calc, rate, term, loanType, salesPrice })}
     loInfo={{ loanOfficer, loEmail, loPhone, loNmls, companyName, companyNmls }}
     signature={loSignature}
     borrowerId={activeBorrower?.id || null} authEmail={auth?.user?.email || ""} realtorPartner={realtorPartner}
     buildPdfProps={isRefi ? buildRefiSummaryProps : () => buildWorksheetProps()}
     includeFees={isRefi ? refiSendFees : false}
     onIncludeFees={isRefi ? setRefiSendFees : undefined}
     attachExtra={isRefi && householdPdfEligible ? householdPdfToggle(false) : null}
     onViewPdf={isRefi ? () => openRefiSummaryPdf(false, refiSendFees) : viewWorksheetPdf}
     onDownloadPdf={isRefi ? () => downloadRefiSummaryPdf(refiSendFees) : handleDownloadWorksheet}
     onPrintPdf={isRefi ? () => openRefiSummaryPdf(true, refiSendFees) : undefined}
     pdfBusy={isRefi ? refiPdfBusy : false}
     onSent={(list) => { if (!borrowerEmail.trim() && list[0]) setBorrowerEmail(list[0]); if (isRefi) markHunterOfferSent(); }}
    />
   ) : (
    <Card style={{ padding: 18, marginTop: 12 }}>
     {optionHead("file", pdfTitle, "A snapshot of today's numbers and fees to print or forward. It won't update when you do.")}
     <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
      <button onClick={handleEmailWorksheet} style={pill(true)}><Icon name="send" size={14} />Email it</button>
      <button onClick={handleSaveScenarioPdf} style={pill(false)}><Icon name="download" size={14} />Download PDF</button>
     </div>
    </Card>
   )}
   {activeBorrower && shareUrl && <ShareAccessCard key={activeBorrower.id} T={T} Card={Card} isBorrower={false} borrowerId={activeBorrower.id} shareToken={activeBorrower.share_token} hideCopy />}
   {/* ── Folded: what the borrower can edit + version history ── */}
   {activeScenarioId && (
    <div style={{ marginTop: 16 }}>
     <button onClick={() => setShareMoreOpen(o => !o)} aria-expanded={shareMoreOpen} style={{ ...pill(false), padding: "8px 14px", fontSize: 12.5 }}>
      <Icon name={shareMoreOpen ? "chevron-up" : "chevron-down"} size={13} />Edit permissions & history
     </button>
     {shareMoreOpen && (
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16, alignItems: "start", marginTop: 12 }}>
       <LockControls
        T={T}
        scenarioId={activeScenarioId}
        lockedFields={sync.lockedFields}
        userType="lo"
        lockableSections={{
         incomes: { label: 'Income', description: 'Annual income, sources, and frequency' },
         debts: { label: 'Credit & Debts', description: 'Bureau scores, monthly debts, car payments, student loans' },
         creditScore: { label: 'Credit Score', description: 'FICO score: verified from credit pull' },
         assets: { label: 'Assets', description: 'Bank balances, retirement, gift funds' },
         employmentInfo: { label: 'Employment', description: 'Employer, years at job, title' },
        }}
        onLockChange={() => { /* LockControls saves internally */ }}
       />
       <VersionTimeline
        T={T}
        history={versionHistory}
        bookmarks={versionBookmarks}
        onUndo={handleVersionUndo}
        onRevertTo={handleVersionRevert}
        onCreateBookmark={handleCreateBookmark}
        userType="lo"
        maxVisible={10}
       />
      </div>
     )}
    </div>
   )}
   {disclaimer}
  </div>
 );

 // ── Borrower (share link) / public app ──
 const canApply = !!(loanOfficer && applyUrl);
 return (
  <div style={{ maxWidth: 1080, margin: "0 auto", paddingTop: 18 }}>
   {refiTrain}
   <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: 16, alignItems: "start" }}>
    {canApply ? (
     <Card style={{ padding: 18 }}>
      {optionHead("check", "Ready to make it official?", applyNote || "Start your application. It takes about 15 minutes.")}
      <a href={applyHref(applyUrl, applySlug)} target="_blank" rel="noopener noreferrer" onClick={notifyPreapprovalIntent}
       style={{ ...pill(false), width: "100%", boxSizing: "border-box", padding: 14, fontSize: 15, background: `linear-gradient(135deg, ${T.green}, #059669)`, color: "#fff", border: "none" }}>
       Get pre-approved
      </a>
      <div style={{ fontSize: 11.5, color: T.textTertiary, textAlign: "center", marginTop: 8, fontFamily: FONT }}>48-hour turnaround · No hard credit pull · Direct access to your loan officer</div>
     </Card>
    ) : (
     <Card style={{ padding: 18 }}>
      {loanOfficer
       ? optionHead("info", "Application link coming", `${loanOfficer} hasn't added an application link yet. Email or call to get started.`)
       : optionHead("info", "Apply when a loan officer is set", "Add your loan officer's name and email in Settings to turn on Get pre-approved.")}
     </Card>
    )}
    <div>
     <Card style={{ padding: 18 }}>
      {optionHead("file", "Keep a copy", "Your numbers and fees as a PDF worksheet.")}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
       <button onClick={handleEmailWorksheet} style={pill(true)}><Icon name="send" size={14} />Email it to me</button>
       <button onClick={handleSaveScenarioPdf} style={pill(false)}><Icon name="download" size={14} />Download PDF</button>
      </div>
     </Card>
     {isBorrower && borrowerMode?.shareToken && <ShareAccessCard T={T} Card={Card} isBorrower borrowerId={borrowerMode?.borrower?.id} shareToken={borrowerMode.shareToken} />}
    </div>
   </div>
   {loanOfficer && (
    <div style={{ fontSize: 12.5, marginTop: 14, fontFamily: FONT, color: T.textSecondary }}>
     Questions? {loanOfficer}{loPhone ? ` · ${fmtPhone(loPhone)}` : ""}{loNmls ? ` · NMLS #${loNmls}` : ""}{companyName ? ` · ${companyName}` : ""}
    </div>
   )}
   {disclaimer}
  </div>
 );
})()}
{/* ═══ WORKSPACE (Multi-pane calculator) ═══ */}
{tab === "workspace" && isDesktop && (
 <WorkspaceHost T={T} isDesktop={isDesktop} sidebarW={sidebarCollapsed ? 56 : sidebarWidth} incomes={incomes} debts={debts} otherIncome={otherIncome} reos={reos} scenarioList={scenarioList} currentScenario={scenarioName} filingStatus={married} />
)}
{/* ═══ OVERVIEW ═══ */}
{/* Mobile "On this page" strip (2026-09-06) — replaces the drawer's "Overview:
    Jump to" index. Sticks under the fixed header; the pill reads the current
    section (scroll-spy) and opens the section sheet. Standard mode only, as
    the drawer index was (guided flow keeps its wizard). */}
{/* ── Guided step bar (Christo 2026-10-27) ──
    One place that always says which step you're on, what to do, and how to
    move: Back / Skip for now / Continue. It replaces hunting for Continue
    buttons that sat off-screen (closing costs, prepaids, credits) and makes
    optional steps (savings, income) skippable. Docked at the bottom, above
    the phone tab bar; hidden while the phone keyboard is up. */}
{tab === "overview" && (skillLevel === "guided" || quickOn) && guidedStep && !guidedStep.done && guidedStep.step && !(keyboardOpen && !isDesktop) && (() => {
 const { step, ladder, idx, current, total, quick } = guidedStep;
 const quickLo = (loanOfficer || "").trim().split(/\s+/)[0];
 const addKeys = (keys) => setGuideTouched(prev => { const n = new Set(prev); keys.forEach(k => n.add(k)); return n; });
 const pressed = () => {
  const id = guideBarPressRef.current; guideBarPressRef.current = null;
  const i = id ? ladder.findIndex(s => s.id === id) : -1;
  return i === -1 ? { s: step, i: idx } : { s: ladder[i], i };
 };
 const press = { onMouseDown: (e) => e.preventDefault(), onPointerDown: () => { guideBarPressRef.current = step.id; } };
 const onContinue = () => {
  const { s: st } = pressed();
  if (!st.ready) return;
  if (st.id === "transaction-type" && isRefi === null) setIsRefi(false);
  addKeys(st.keys);
 };
 const onSkip = () => addKeys(pressed().s.keys);
 const onBack = () => {
  const { i } = pressed();
  const prevStep = ladder[i - 1];
  if (!prevStep) return;
  setGuideTouched(prev => { const n = new Set(prev); prevStep.keys.forEach(k => n.delete(k)); return n; });
 };
 // Reset (Chris 2026-11-21): back to step 1. Only the walk restarts; every
 // number already typed stays where it is.
 const onReset = () => { guideBarPressRef.current = null; setGuideTouched(new Set()); };
 const btn = { border: "none", cursor: "pointer", fontFamily: FONT, fontWeight: 600, fontSize: 13, borderRadius: 9999, minHeight: 36, padding: "8px 14px", background: "transparent", color: T.textSecondary };
 return (
  <div style={{ position: "fixed", left: isDesktop ? (sidebarCollapsed ? 56 : sidebarWidth) : 0, right: 0, bottom: isDesktop ? 16 : `calc(${MOBILE_TAB_BAR_HEIGHT}px + env(safe-area-inset-bottom, 0px) + var(--bp-team-strip-h, 0px) + 8px)`, zIndex: 40, padding: "0 12px", pointerEvents: "none" }}>
   {/* The share-link "Add to my Blueprints" pill (App.jsx) is pinned to the
       same corner and sat on top of Back. It reads this height and rides
       above the bar (Chris 2026-11-21). Unmount sets it back to 0. */}
   <div role="region" aria-label="Guided steps" ref={(el) => { try { document.documentElement.style.setProperty("--bp-guide-bar-top", el ? `${Math.max(0, Math.round(window.innerHeight - el.getBoundingClientRect().top))}px` : "0px"); } catch { /* no DOM */ } }} style={{ maxWidth: 640, margin: "0 auto", pointerEvents: "auto", background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 16, boxShadow: "0 10px 30px rgba(15,23,41,0.18)", padding: isDesktop ? "12px 14px" : "10px 12px", fontFamily: FONT }}>
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 6 }}>
     <div style={{ fontFamily: MONO, fontSize: 10.5, letterSpacing: "0.12em", textTransform: "uppercase", color: T.blue, fontWeight: 600, whiteSpace: "nowrap" }}>Step {current} of {total} · {step.label}</div>
     <div style={{ flex: 1, height: 3, background: T.separator, borderRadius: 2, overflow: "hidden" }}>
      <div style={{ height: "100%", width: `${Math.round(((current - 1) / total) * 100)}%`, background: T.cta || T.blue, borderRadius: 2, transition: "width 0.4s ease" }} />
     </div>
     {quick && <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => endQuick("skipped")} title="Close these steps and look around on your own"
      style={{ ...btn, minHeight: 0, padding: "2px 4px", fontSize: 12, fontWeight: 500, textDecoration: "underline", textUnderlineOffset: 3, whiteSpace: "nowrap" }}>I'll look around</button>}
     {!quick && idx > 0 && <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onReset} title="Start the guide over at step 1. Your numbers stay."
      style={{ ...btn, minHeight: 0, padding: "2px 4px", fontSize: 12, fontWeight: 500, textDecoration: "underline", textUnderlineOffset: 3 }}>Reset</button>}
    </div>
    {quick && idx === 0 && <div style={{ fontSize: 15, fontWeight: 700, color: T.text, lineHeight: 1.35, marginBottom: 4 }}>{quickLo ? `${quickLo} set this up for you. ` : ""}Three quick answers and you'll see your monthly payment.</div>}
    <div style={{ fontSize: 13.5, color: T.text, lineHeight: 1.45, marginBottom: 8 }}>{step.hint}</div>
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
     {idx > 0 && <button type="button" {...press} onClick={onBack} style={btn}>← Back</button>}
     <div style={{ flex: 1 }} />
     {quick && step.id === "calc-price" && !step.ready && <button type="button" onMouseDown={(e) => e.preventDefault()}
      onClick={() => { endQuick("no_price"); setTimeout(() => { try { document.getElementById("overview-income")?.scrollIntoView({ behavior: "smooth", block: "start" }); } catch { /* old browsers */ } }, 80); }}
      title="Add your income and savings and What Can I Qualify For? works out a price for you"
      style={{ ...btn, color: T.blue }}>No price yet? Start with income</button>}
     {step.skip && <button type="button" {...press} onClick={onSkip} style={btn}>Skip for now</button>}
     <button type="button" {...press} onClick={onContinue} disabled={!step.ready}
      title={step.ready ? undefined : "Fill this in first"}
      style={{ ...btn, background: step.ready ? (T.cta || T.blue) : T.pillBg, color: step.ready ? "#fff" : T.textTertiary, cursor: step.ready ? "pointer" : "not-allowed", padding: "8px 18px" }}>
      {quick ? (current === total ? "See my payment" : "Continue") : current === total && !isRefi ? "Finish" : "Continue"}
     </button>
    </div>
   </div>
  </div>
 );
})()}
{/* ── Quick start payoff (2026-12-04): the three answers are in, so the bar
    turns into the payment and one offer: carry on into the full walk. */}
{quickPayoff && tab === "overview" && appMode === "blueprint" && !(keyboardOpen && !isDesktop) && (() => {
 const btn = { border: "none", cursor: "pointer", fontFamily: FONT, fontWeight: 600, fontSize: 13, borderRadius: 9999, minHeight: 36, padding: "8px 14px", background: "transparent", color: T.textSecondary };
 return (
  <div style={{ position: "fixed", left: isDesktop ? (sidebarCollapsed ? 56 : sidebarWidth) : 0, right: 0, bottom: isDesktop ? 16 : `calc(${MOBILE_TAB_BAR_HEIGHT}px + env(safe-area-inset-bottom, 0px) + var(--bp-team-strip-h, 0px) + 8px)`, zIndex: 40, padding: "0 12px", pointerEvents: "none" }}>
   <div role="region" aria-label="Your estimated payment" style={{ maxWidth: 640, margin: "0 auto", pointerEvents: "auto", background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 16, boxShadow: "0 10px 30px rgba(15,23,41,0.18)", padding: isDesktop ? "14px 16px" : "12px 12px", fontFamily: FONT }}>
    <div style={{ fontFamily: MONO, fontSize: 10.5, letterSpacing: "0.12em", textTransform: "uppercase", color: T.green, fontWeight: 600, marginBottom: 4 }}>Your estimated payment</div>
    <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginBottom: 6 }}>
     <span style={{ fontSize: 26, fontWeight: 700, color: T.text, letterSpacing: "-0.02em" }}>{fmt(calc.displayPayment)}</span>
     <span style={{ fontSize: 13, color: T.textTertiary }}>/mo</span>
    </div>
    <div style={{ fontSize: 13.5, color: T.text, lineHeight: 1.45, marginBottom: 10 }}>An estimate from your three answers; everything on the page can be changed. Next is your credit score (a rough guess is fine, nothing here checks your credit), then what you can qualify for.</div>
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
     <button type="button" onClick={() => endQuick("explore")} style={btn}>I'll look around</button>
     <div style={{ flex: 1 }} />
     <button type="button" onClick={quickKeepGoing} style={{ ...btn, background: T.cta || T.blue, color: "#fff", padding: "8px 18px" }}>Keep going</button>
    </div>
   </div>
  </div>
 );
})()}
{/* ── Guided finish (Christo 2026-10-27): the walk used to just stop at the
    bottom of a very long page. One summary card, shown once per scenario. */}
{skillLevel === "guided" && tab === "overview" && guidedStep && guidedStep.done && !guideTouched.has("guide-finish-seen") && appMode === "blueprint" && consentGiven && (() => {
 const close = (then) => { markTouched("guide-finish-seen"); if (then) then(); else { setTab("overview"); setTimeout(() => { try { window.scrollTo({ top: 0 }); } catch { /* old browsers */ } }, 50); } };
 const row = (label, value) => (
  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", padding: "8px 0", borderBottom: `1px solid ${T.separator}` }}>
   <span style={{ fontSize: 13, color: T.textSecondary }}>{label}</span>
   <span style={{ fontSize: 17, fontWeight: 700, color: T.text }}>{value}</span>
  </div>
 );
 return (
  <div role="dialog" aria-modal="true" aria-label="You're done" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.55)", zIndex: 9990, display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
   <div style={{ background: T.card, borderRadius: 24, maxWidth: 400, width: "100%", padding: "26px 22px", boxShadow: "0 20px 60px rgba(0,0,0,0.4)", fontFamily: FONT }}>
    <div style={{ fontFamily: MONO, fontSize: 10.5, letterSpacing: "0.15em", textTransform: "uppercase", color: T.green, fontWeight: 600, textAlign: "center", marginBottom: 6 }}>All done</div>
    <div style={{ fontSize: 20, fontWeight: 700, textAlign: "center", marginBottom: 14 }}>Here's your Blueprint</div>
    {row("Monthly payment", `${fmt(calc.displayPayment)}/mo`)}
    {row("Cash to close", fmt(calc.cashToClose))}
    {row("Qualification", isRefi ? `${refiPillarCount} of 3 checks` : allGood ? "Pre-qualified" : `${purchPillarCount} of 5 checks`)}
    <div style={{ fontSize: 12, color: T.textTertiary, margin: "10px 0 16px", lineHeight: 1.5 }}>Estimates from what you entered. Everything stays editable on the page.</div>
    <button type="button" onClick={() => close()} style={{ width: "100%", padding: 14, background: T.cta || T.blue, border: "none", borderRadius: 9999, color: "#fff", fontWeight: 700, fontSize: 15, cursor: "pointer", fontFamily: FONT }}>See my Blueprint</button>
    <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
     <button type="button" onClick={() => close(() => setTab("summary"))} style={{ flex: 1, padding: 11, background: "transparent", border: `1px solid ${T.separator}`, borderRadius: 9999, color: T.text, fontWeight: 600, fontSize: 13, cursor: "pointer", fontFamily: FONT }}>Share it</button>
     {applyUrl && <a href={applyHref(applyUrl, applySlug)} target="_blank" rel="noopener noreferrer" onClick={() => { notifyPreapprovalIntent(); markTouched("guide-finish-seen"); }}
      style={{ flex: 1, padding: 11, background: "transparent", border: `1px solid ${T.green}55`, borderRadius: 9999, color: T.green, fontWeight: 700, fontSize: 13, textAlign: "center", textDecoration: "none", fontFamily: FONT, whiteSpace: "nowrap" }}>Get Pre-Approved</a>}
    </div>
    {applyUrl && <div style={{ fontSize: 10.5, color: T.textTertiary, textAlign: "center", marginTop: 6 }}>{applyNote}</div>}
   </div>
  </div>
 );
})()}
{tab === "overview" && !isDesktop && skillLevel !== "guided" && OVERVIEW_SECTIONS.length > 0 && !keyboardOpen && !sectionPillHidden && (
 <>
  {/* Fixed (html/body carry overflow-x:hidden, so sticky would scroll away).
      Lower right, just above the bottom tab bar (Christo 2026-10-13: it sat
      under the header, upper right, and cost a 40px row at the top). */}
  <div aria-hidden={sectionPillTucked || undefined} style={{ position: "fixed", bottom: `calc(${MOBILE_TAB_BAR_HEIGHT}px + env(safe-area-inset-bottom, 0px) + var(--bp-team-strip-h, 0px) + 10px)`, left: 0, right: 0, zIndex: 20, pointerEvents: "none", opacity: sectionPillTucked ? 0 : 1, transform: sectionPillTucked ? "translateY(12px)" : "none", transition: "opacity 0.2s, transform 0.2s", visibility: sectionPillTucked ? "hidden" : "visible" }}>
   <div style={{ margin: "0 auto", display: "flex", alignItems: "center", gap: 8, padding: "0 16px" }}>
    <button type="button" onClick={() => setSectionSheetOpen(true)} aria-haspopup="dialog" aria-label="Jump to a section"
     style={{ marginLeft: "auto", pointerEvents: "auto", display: "flex", alignItems: "center", gap: 4, minHeight: 32, padding: "5px 10px 5px 12px", borderRadius: 9999, background: T.sideBg || T.glass, border: `1px solid ${T.glassBorder || T.cardBorder}`, backdropFilter: "blur(16px)", WebkitBackdropFilter: "blur(16px)", boxShadow: "0 4px 16px rgba(15,23,41,0.16)", color: T.text, fontSize: 12, fontWeight: 600, fontFamily: FONT, cursor: "pointer", WebkitTapHighlightColor: "transparent" }}>
     {(OVERVIEW_SECTIONS.find((x) => x.id === currentSectionId) || OVERVIEW_SECTIONS[0]).label}
     {/* The section sheet rises from the bottom now, so the chevron points up. */}
     <Icon name="chevron-up" size={13} color={T.textSecondary} />
    </button>
   </div>
  </div>
 </>
)}
{tab === "overview" && <LoanTimelineChip T={T} liveLoan={liveLoan} onOpen={() => setTab("timeline")} />}
{tab === "overview" && listingBannerEl}
{tab === "overview" && (
 <Suspense fallback={<div style={{ padding: 40, textAlign: "center", color: T.textTertiary }}>Loading Overview...</div>}>
  <OverviewTab {...{
   /* Core */
   T, isDesktop, darkMode, calc, fmt, fmt2, pct, paySegs, changedFields, loanNumber,
   onOpenApp: openApp, ppSeen,
   /* The price line's recent sales (PricePointPriceCheck): borrowers and
      visitors only. Never the loan officer, never while a loan officer is
      presenting, never on a flyer Blueprint, never embedded (council
      2026-12-02). */
   // false, or who is looking ("borrower" / "visitor"), which the line's
   // tap counts carry (api/ui-event.js).
   priceCheckOk: (!(isCloud && !isBorrower) && !presenterAny && !listing && !listingToken && !EMBED) && (isBorrower ? "borrower" : "visitor"),
   setTab, isCloud, auth, isBorrower,
   shareLabel: (() => { const f = isCloud && !isBorrower ? (activeBorrower?.name || "").trim().split(/\s+/)[0] : ""; return f ? `Send to ${f}` : "Share"; })(),
   /* Scenario */
   scenarioName, scenarioList, switchScenario, onCompare: () => setTab("compare"),
   blueprintLoaded: loaded, activeScenarioId,
   /* Borrower account (self-serve cloud sync) */
   showAccountButton: !isBorrower && !isCloud,
   selfAccount: selfMode ? (account.account || { email: account.session?.user?.email || '' }) : null,
   syncEnabled: selfMode && account.syncEnabled,
   onOpenAccountSheet: () => setShowAccountSheet(true),
   /* Skill / guided */
   skillLevel, onToggleSkillLevel: (level) => saveSkillLevel(typeof level === 'string' ? level : (skillLevel === 'guided' ? 'standard' : 'guided')),
   sheetContent, setSheetContent,
   isPulse, markTouched, guideField, guideTouched,
   gameMode, TAB_PROGRESSION, completedTabs, isTabFieldsComplete,
   SKILL_PRESETS, showCompareHint, setShowCompareHint,
   /* Setup / core loan */
   salesPrice, setSalesPrice, downPct, setDownPct, downMode, setDownMode, loanLock, setLoanLock,
   rate, setRate, rateCustom, applyMarketRate, rateAdj, rateAdjReason, rateAdjSetAt, rateAdjBy, rateAdjs, setRateAdjustment, canAdjustRate: isCloud && !isBorrower && !showListingBanner, rateAdjLo: { name: rateAdjBy || loanOfficer, nmls: rateAdjBy ? rateAdjNmls : loNmls }, term, setTerm, loanType, setLoanType, nonQm, setNonQm, flip, setFlip, aio, setAio, aioView, flipInSide: sideAllowed && isDesktop, flipReadOnly: isBorrower || scenarioReadOnly, openSideNotes: () => openSideNotes(), openFlipDeal: () => setTab("flipdeal"),
   insArea, onInsuranceNotes: sideAllowed && isDesktop ? () => openSideCard("ins") : null,
   propType, setPropType, propTypes: PROP_TYPES, PROP_TYPES, UNIT_COUNT,
   loanPurpose, setLoanPurpose, loanTypes: LOAN_TYPES, LOAN_TYPES,
   propertyState, setPropertyState, propertyCounty, setPropertyCounty, city, setCity, propertyZip, setPropertyZip,
   /* Refi Quick Start asks for the subject address instead of a bare ZIP */
   propertyAddress, setPropertyAddress, propertyTBD, setPropertyTBD, addressInput, setAddressInput, AddressAutocomplete,
   annualIns, setAnnualIns: setAnnualInsManual, hoa, setHoa,
   /* ?listing= flyer: open the buydown year table in the payment section */
   buydownAutoOpen: showListingBanner && !placeScenarioOn,
   includeEscrow, setIncludeEscrow, escrowInsWaived, setEscrowInsWaived,
   closingMonth, setClosingMonth, closingDay, setClosingDay,
   closingYear, setClosingYear,
   customFees, setCustomFees, hiddenFees, setHiddenFees,
   propertyTaxesInstallment, setPropertyTaxesInstallment,
   sellersProratedTaxCredit, setSellersProratedTaxCredit,
   closingMonths: [1,2,3,4,5,6,7,8,9,10,11,12],
   isRefi, setIsRefi: pickTransactionType,
   firstTimeBuyer, setFirstTimeBuyer, creditScore, setCreditScore: setCreditScoreUi, borrowerLocks,
   married, setMarried, taxState, setTaxState,
   refiPurpose, setRefiPurpose, refiCurrentRate, refiCashOut,
   refiNewLoanAmtOverride, setRefiNewLoanAmtOverride,
   /* Qualification */
   allGood, someGood, purchPillarCount, refiPillarCount, dpOk, refiLtvCheck,
   affordIncome, affordDebts, affordDown, affordTerm, affordRate, affordLoanType,
   affordTargetDTI, setAffordTargetDTI, confirmAffordApply, setConfirmAffordApply,
   maxDtiOverrides, setMaxDtiOverrides, canEditMaxDti: isCloud && !isBorrower, creditReport, setCreditReport, creditScoreFrom, canEditCredit: !isBorrower,
   handlePillarClick, isTabUnlocked, userLoanTypeRef, setAutoJumboSwitch, autoJumboSwitch,
   getHighBalLimit: getCountyHighBal,
   /* Debts */
   debts, debtFree, setDebtFree,
   ownsProperties, setOwnsProperties, reos, setReos,
   syncDebtBalance, syncDebtPayment,
   DEBT_TYPES, PAYOFF_OPTIONS,
   openMismoImport,
   /* REO — addReo/updateReo/removeReo so the embedded REO section in Overview can function.
      Sell-related props (sellLinkedReoId, setSellPrice, setSellMortgagePayoff,
      setSellPrimaryRes) used to be duplicated here; they're now only in the Sell block
      below to avoid Vite duplicate-key errors. */
   addReo, updateReo, removeReo, syncReoBalance, syncReoPayment,
   REO_PROPERTY_TYPES, REO_OCCUPANCY_TYPES,
   /* Modules */
   showInvestor, setShowInvestor, showRentVsBuy, setShowRentVsBuy,
   showProp19, setShowProp19,
   showRateLadder, setShowRateLadder, rateLadder, setRateLadder,
   showVaResidual, setShowVaResidual, vaResidualOn, vaResidual, setVaResidual,
   /* Refi fold-in sections (Christo 7.24) */
   renderRefiSummarySection: loanType === "HELOC" ? null : renderRefiSummarySection,
   renderRefi3Section: loanType === "HELOC" ? null : renderRefi3Section,
   hasSellProperty, setHasSellProperty,
   /* Income */
   incomes, addIncome, updateIncome, removeIncome, removeBorrower,
   otherIncome, setOtherIncome,
   otherIncome2, setOtherIncome2,
   numBorrowers, setNumBorrowers,
   borrowerNames, setBorrowerNames,
   otherIncomeByBorrower, setOtherIncomeByBorrower,
   otherIncomeItems, setOtherIncomeItems,
   VARIABLE_PAY_TYPES, PAY_TYPES,
   subjectRentalIncome, setSubjectRentalIncome,
   /* Assets */
   assets, addAsset, updateAsset, removeAsset, assetClientName, teamCoBorrower, setAllAssetsClosing,
   ASSET_TYPES, RESERVE_FACTORS, getReserveFactor,
   /* Amortization */
   payExtra, setPayExtra, extraPayment, setExtraPayment: setExtraPaymentByUser,
   amortView, setAmortView,
   appreciationRate, setAppreciationRate,
   /* Schedule E modeler — must be here too, not only in the tab==="tax"
      spread: Overview renders TaxContent through this object, so anything
      missing here silently arrives undefined (vacancy read 0% instead of 5%). */
   assessedLand, setAssessedLand, assessedImprovements, setAssessedImprovements,
   rentalSharePctOverride, setRentalSharePctOverride,
   schedEVacancyPct, setSchedEVacancyPct, schedEMgmtPct, setSchedEMgmtPct,
   /* Tax-only income override (Filing Status card, 2026-11-29) */
   taxIncomeOverride, setTaxIncomeOverride,
   /* Rent line in Payment Breakdown + units occupied (2026-10-27) */
   rentMode, setRentMode, unitRents, setUnitRents, occupiedUnits, setOccupiedUnits, rentUnitCount,
   /* Sell */
   sellPrice, setSellPrice, sellMortgagePayoff, setSellMortgagePayoff,
   sellLinkedReoId, setSellLinkedReoId,
   saleAfter, setSaleAfter, saleAfterLocked: roEnforced, openCompare: () => setTab("compare"),
   sellCommission, setSellCommission,
   sellTransferTaxCity, setSellTransferTaxCity,
   sellEscrow, setSellEscrow, sellTitle, setSellTitle, sellOther, setSellOther,
   sellSellerCredit, setSellSellerCredit, sellSellerCreditPct, setSellSellerCreditPct,
   sellCostBasis, setSellCostBasis, sellImprovements, setSellImprovements,
   sellYearsOwned, setSellYearsOwned, sellPrimaryRes, setSellPrimaryRes,
   TT_CITY_NAMES,
   /* Fees for IFW-style costs */
   underwritingFee, setUnderwritingFee, processingFee, setProcessingFee,
   adminFee, setAdminFee, lenderWireFee, setLenderWireFee,
   discountPts, setDiscountPts, originatorComp, setOriginatorComp,
   buydownType, setBuydownType, buydownPaidBy, setBuydownPaidBy,
   appraisalFee, setAppraisalFee, creditReportFee, setCreditReportFee,
   floodCertFee, setFloodCertFee, mersFee, setMersFee, taxServiceFee, setTaxServiceFee,
   /* Manual setters flag the fee as LO-edited so the refi tier schedule
      stops auto-applying (see titleEscrowTouchedRef). */
   titleInsurance, setTitleInsurance: setTitleInsuranceManual, titleSearch, setTitleSearch,
   settlementFee, setSettlementFee, escrowFee, setEscrowFee: setEscrowFeeManual,
   courierFee, setCourierFee, loanTieInFee, setLoanTieInFee,
   notaryFee, setNotaryFee, envProtectionLien, setEnvProtectionLien,
   transferTaxCity, setTransferTaxCity, transferTaxSplit, setTransferTaxSplit, transferTaxCountySplit, setTransferTaxCountySplit,
   recordingFee, setRecordingFee,
   lenderCredit, setLenderCredit, sellerCredit, setSellerCredit, sellerCreditPct, setSellerCreditPct,
   realtorCredit, setRealtorCredit, emd, setEmd, emdPct, setEmdPct, emdPaid, setEmdPaid, emdLocked, setEmdLocked, emdFlat, setEmdFlat,
   ownersTitleIns, setOwnersTitleIns, homeWarranty, setHomeWarranty,
   hoaTransferFee, setHoaTransferFee,
   buyerPaysComm, setBuyerPaysComm, buyerCommPct, setBuyerCommPct,
   payoffAtClosing: calc.payoffAtClosing,
   /* Property tax */
   propTaxMode, setPropTaxMode,
   taxBaseRateOverride, setTaxBaseRateOverride,
   taxExemptionOverride, setTaxExemptionOverride,
   fixedAssessments, setFixedAssessments: setFixedAssessmentsManual, resetFixedAssessments: () => setFixedAssessmentsAuto(true), taxBill,
   taxRateLocked, setTaxRateLocked,
   taxExemptionLocked, setTaxExemptionLocked,
   propTaxExpanded, setPropTaxExpanded,
   propTaxCustomize, setPropTaxCustomize,
   STATE_PROPERTY_TAX_RATES, CITY_TAX_RATES,
   /* PMI pill + advanced chart */
   pmiRateLocked, setPmiRateLocked, pmiRateOverride, setPmiRateOverride,
   pmiChartOverrides, setPmiChartOverrides, pmiSource, setPmiSource,
   /* VA Funding Fee */
   vaUsage, setVaUsage, VA_USAGE,
   vaFundingFeeLocked, setVaFundingFeeLocked,
   vaFundingFeeOverride, setVaFundingFeeOverride,
   /* Tax savings */
   FILING_STATUSES, STATE_NAMES, STATE_TAX, FED_BRACKETS, FED_STD_DEDUCTION,
   showFedBrackets, setShowFedBrackets,
   showStateBrackets, setShowStateBrackets,
   /* Prop 19 */
   prop19, prop19Eligibility, setProp19Eligibility,
   prop19OldTaxableValue, setProp19OldTaxableValue,
   prop19OldSalePrice, setProp19OldSalePrice,
   prop19SaleDate, setProp19SaleDate,
   prop19PurchaseDate, setProp19PurchaseDate,
   prop19TransfersUsed, setProp19TransfersUsed,
   prop19RateOverride, setProp19RateOverride,
   /* Rent vs Buy */
   rbCalc, rbCurrentRent, setRbCurrentRent,
   rbRentGrowth, setRbRentGrowth,
   rbInvestReturn, setRbInvestReturn,
   /* Investor */
   invCalc, invMonthlyRent, setInvMonthlyRent,
   invVacancy, setInvVacancy, invRentGrowth, setInvRentGrowth,
   invMgmt, setInvMgmt, invMaintPct, setInvMaintPct, invCapEx, setInvCapEx,
   invHoldYears, setInvHoldYears,
   invSellerComm, setInvSellerComm, invSellClosing, setInvSellClosing,
   /* Refi (for SetupContent) */
   refiCurrentLoanType, setRefiCurrentLoanType, refiCurrentRateType, setRefiCurrentRateType, refiArmStartRate, setRefiArmStartRate, refiArmAdjustedDate, setRefiArmAdjustedDate, refiArmCaps, setRefiArmCaps, refiArmView, setRefiArmView, refiLastPaymentDate, setRefiLastPaymentDate, refiClosingPmtOverride, setRefiClosingPmtOverride,
   refiOriginalAmount, setRefiOriginalAmount,
   refiOriginalTerm, setRefiOriginalTerm, setRefiCurrentRate,
   refiClosedDate, setRefiClosedDate,
   refiCurrentBalance, setRefiCurrentBalance,
   refiRemainingMonths, setRefiRemainingMonths,
   refiCurrentPayment, setRefiCurrentPayment,
   refiCurPrinOverride, setRefiCurPrinOverride, refiCurIntOverride, setRefiCurIntOverride,
   refiHasStatement, setRefiHasStatement, refiEscrowMode, setRefiEscrowMode, refiEscrowCombined, setRefiEscrowCombined, refiEscrowCombinedPeriod, setRefiEscrowCombinedPeriod, refiSecondLien, setRefiSecondLien, refiSecondKind, setRefiSecondKind, refiSecondBalance, setRefiSecondBalance, refiSecondRate, setRefiSecondRate, refiSecondPlan, setRefiSecondPlan, refiSecondPmtOverride, setRefiSecondPmtOverride, refiThirdLien, setRefiThirdLien, refiThirdKind, setRefiThirdKind, refiThirdBalance, setRefiThirdBalance, refiThirdRate, setRefiThirdRate, refiThirdPlan, setRefiThirdPlan, refiThirdPmtOverride, setRefiThirdPmtOverride, refiModified, setRefiModified, refiPrepayPenalty, setRefiPrepayPenalty, refiExtraCadence, setRefiExtraCadence, refiExtraOnceDate, setRefiExtraOnceDate, refiEscrowUnsure, setRefiEscrowUnsure, refiHasMaturity, setRefiHasMaturity, refiMaturityDate, setRefiMaturityDate, 
   refiAnnualTax, setRefiAnnualTax, refiTaxAssessedMode, setRefiTaxAssessedMode,
   refiAnnualIns, setRefiAnnualIns, insEffectiveDate, setInsEffectiveDate: setInsEffectiveDateManual,
   refiCurrentEscrow, setRefiCurrentEscrow,
   refiCurEscrowTax, setRefiCurEscrowTax, refiCurEscrowIns, setRefiCurEscrowIns,
   refiNewEscrowTax, setRefiNewEscrowTax: setRefiNewEscrowTaxManual, refiNewEscrowIns, setRefiNewEscrowIns: setRefiNewEscrowInsManual,
   refiEscrowBalance, setRefiEscrowBalance,
   refiSkipMonths, setRefiSkipMonths,
   refiCurrentMI, setRefiCurrentMI, refiCurrentMIEstimated, setRefiCurrentMIEstimated, setRefiCashOut,
   refiExtraPaid, setRefiExtraPaid,
   refiHomeValue, setRefiHomeValue,
   refiPayoffFees, setRefiPayoffFees, showRefi3, setShowRefi3,
   refiPreviewOpen, setRefiPreviewOpen, refiStatementNode,
   // Refi steps drive the docked preview on desktop: the statement beside the
   // fields on Current loan, the PDF on Review & send (Refi Hunter Phase 3).
   onRefiStep, refiStepState, setRefiStepState,
   refiPayoffDebts, setRefiPayoffDebts,
   /* Live rates */
   liveRates, fetchRates, ratesLoading, ratesError, fredApiKey,
   /* Helper lookups */
   getTTCitiesForState, getTTForCity, lookupZip,
   /* Constants */
   STATE_NAMES_PROP, CITY_NAMES, STATE_CITIES,
   /* Shared UI components */
   PayRing, StopLight, Progress, Hero, Card, Sec, MRow,
   Inp, Sel, TextInp, Note, SearchSelect, InfoTip, Icon, Tab, FieldLabel,
   GuidedNextButton, ClusterContinue, guidedStep, quickBar: quickOn || quickPayoff,
  }} />
 </Suspense>
)}
{/* ═══ BOTTOM SHEETS (One-Screen Architecture) ═══ */}
<Suspense fallback={null}>
 <BottomSheet isOpen={sheetContent === "income"} onClose={() => setSheetContent(null)} title="Income" T={T}>
  <IncomeSheet
   incomes={incomes} addIncome={(borrower, source = "", extra = {}) => { const cy = new Date().getFullYear(); return setIncomes([...incomes, { id: Date.now(), borrower, source, start: "", end: "", payType: "Salary", amount: 0, frequency: "Annual", ytd: 0, py1: 0, py2: 0, py1Year: cy - 1, py2Year: cy - 2, selection: "Amount", verifiedBy: "", monthlyIncome: 0, ...extra }]); }}
   updateIncome={(id, f, v) => setIncomes(incomes.map(i => i.id === id ? { ...i, [f]: v } : i))}
   removeIncome={(id) => setIncomes(incomes.filter(i => i.id !== id))}
   otherIncome={otherIncome} setOtherIncome={setOtherIncome}
   otherIncome2={otherIncome2} setOtherIncome2={setOtherIncome2}
   T={T} Inp={Inp} Sel={Sel} TextInp={TextInp} Note={Note} calc={calc}
  />
 </BottomSheet>
 <BottomSheet isOpen={sheetContent === "debts"} onClose={() => setSheetContent(null)} title="Debts & Liabilities" T={T}>
  <DebtsSheet
   debts={debts} addDebt={calc.addDebt}
   updateDebt={(id, f, v) => setDebts(prev => prev.map(d => d.id === id ? { ...d, [f]: v } : d))}
   removeDebt={(id) => setDebts(prev => prev.filter(d => d.id !== id))}
   debtFree={debtFree} setDebtFree={setDebtFree}
   ownsProperties={ownsProperties} setOwnsProperties={setOwnsProperties}
   reos={reos} setReos={setReos}
   syncDebtPayment={syncDebtPayment} syncDebtBalance={syncDebtBalance}
   T={T} Inp={Inp} Sel={Sel} TextInp={TextInp} Note={Note} calc={calc}
  />
 </BottomSheet>
 <BottomSheet isOpen={sheetContent === "assets"} onClose={() => setSheetContent(null)} title="Assets" T={T}>
  <AssetsSheet
   assets={assets} addAsset={() => setAssets([...assets, { id: Date.now(), bank: "", last4: "", owner: "", type: "Checking", value: 0, forClosing: 0 }])}
   updateAsset={(id, f, v) => setAssets(assets.map(a => a.id === id ? { ...a, [f]: v } : a))}
   removeAsset={(id) => setAssets(assets.filter(a => a.id !== id))}
   T={T} Inp={Inp} Sel={Sel} TextInp={TextInp} Note={Note} calc={calc} Progress={Progress}
  />
 </BottomSheet>
</Suspense>
{/* ═══ SETUP (Redesigned) ═══ */}
{tab === "setup" && <SetupContent {...{T, isRefi, setIsRefi: pickTransactionType, salesPrice, setSalesPrice, downPct, setDownPct, downMode, setDownMode, loanType, setLoanType, propType, setPropType, loanPurpose, setLoanPurpose, propertyState, setPropertyState, propertyCounty, setPropertyCounty, city, setCity, propertyZip, setPropertyZip, propertyAddress, setPropertyAddress, propertyTBD, setPropertyTBD, addressInput, setAddressInput, AddressAutocomplete, annualIns, setAnnualIns: setAnnualInsManual, hoa, setHoa, rate, setRate, term, setTerm, creditScore, setCreditScore: setCreditScoreUi, married, setMarried, firstTimeBuyer, setFirstTimeBuyer, refiPurpose, setRefiPurpose, taxState, scenarioName, ownsProperties, setOwnsProperties, hasSellProperty, setHasSellProperty, showInvestor, setShowInvestor, showRentVsBuy, setShowRentVsBuy, showProp19, setShowProp19, showRateLadder, setShowRateLadder, showVaResidual, setShowVaResidual, skillLevel, onToggleSkillLevel: (level) => saveSkillLevel(typeof level === 'string' ? level : (skillLevel === 'guided' ? 'standard' : 'guided')), Inp, Sel, SearchSelect, Note, Hero, Card, InfoTip, gameMode, TAB_PROGRESSION, completedTabs, isTabFieldsComplete, markTouched, isPulse, calc, fmt, CITY_NAMES, STATE_NAMES_PROP, STATE_CITIES, SKILL_PRESETS, FILING_STATUSES, showCompareHint, setShowCompareHint, setTab, scenarioList, isDesktop, darkMode, propTaxMode, getTTCitiesForState, getTTForCity, lookupZip, Icon, TextInp, FieldLabel, Sec, GuidedNextButton, refiCurrentLoanType, setRefiCurrentLoanType, refiCurrentRateType, setRefiCurrentRateType, refiArmStartRate, setRefiArmStartRate, refiArmAdjustedDate, setRefiArmAdjustedDate, refiArmCaps, setRefiArmCaps, refiArmView, setRefiArmView, refiLastPaymentDate, setRefiLastPaymentDate, refiClosingPmtOverride, setRefiClosingPmtOverride, closingMonth, setClosingMonth, closingDay, setClosingDay, closingYear, setClosingYear, refiOriginalAmount, setRefiOriginalAmount, refiOriginalTerm, setRefiOriginalTerm, refiCurrentRate, setRefiCurrentRate, refiClosedDate, setRefiClosedDate, refiCurrentBalance, setRefiCurrentBalance, refiRemainingMonths, setRefiRemainingMonths, refiCurrentPayment, setRefiCurrentPayment, refiCurPrinOverride, setRefiCurPrinOverride, refiCurIntOverride, setRefiCurIntOverride, refiHasStatement, setRefiHasStatement, refiEscrowMode, setRefiEscrowMode, refiEscrowCombined, setRefiEscrowCombined, refiEscrowCombinedPeriod, setRefiEscrowCombinedPeriod, refiSecondLien, setRefiSecondLien, refiSecondKind, setRefiSecondKind, refiSecondBalance, setRefiSecondBalance, refiSecondRate, setRefiSecondRate, refiSecondPlan, setRefiSecondPlan, refiSecondPmtOverride, setRefiSecondPmtOverride, refiThirdLien, setRefiThirdLien, refiThirdKind, setRefiThirdKind, refiThirdBalance, setRefiThirdBalance, refiThirdRate, setRefiThirdRate, refiThirdPlan, setRefiThirdPlan, refiThirdPmtOverride, setRefiThirdPmtOverride, refiModified, setRefiModified, refiPrepayPenalty, setRefiPrepayPenalty, refiExtraCadence, setRefiExtraCadence, refiExtraOnceDate, setRefiExtraOnceDate, refiEscrowUnsure, setRefiEscrowUnsure, refiHasMaturity, setRefiHasMaturity, refiMaturityDate, setRefiMaturityDate, refiAnnualTax, setRefiAnnualTax, refiAnnualIns, setRefiAnnualIns, insEffectiveDate, setInsEffectiveDate: setInsEffectiveDateManual, refiCurrentEscrow, setRefiCurrentEscrow, refiCurEscrowTax, setRefiCurEscrowTax, refiCurEscrowIns, setRefiCurEscrowIns, refiEscrowBalance, setRefiEscrowBalance, refiSkipMonths, setRefiSkipMonths, refiCurrentMI, setRefiCurrentMI, refiCurrentMIEstimated, setRefiCurrentMIEstimated, refiCashOut, setRefiCashOut, refiExtraPaid, setRefiExtraPaid, refiHomeValue, setRefiHomeValue, refiPayoffFees, setRefiPayoffFees, showRefi3, setShowRefi3, ClusterContinue, refiPreviewOpen, setRefiPreviewOpen, refiStatementNode, refiPayoffDebts, setRefiPayoffDebts, debts, debtFree}} />}
{/* ═══ REFI SUMMARY ═══ */}
{tab === "refi" && renderRefiSummarySection()}
{/* ═══ 3-POINT REFI TEST ═══ */}
{tab === "refi3" && renderRefi3Section()}
{/* ═══ INVESTMENT PROPERTY ═══ */}
{tab === "aio" && isAio(loanType) && <AioContent {...{T, isDesktop, aio, setAio: scenarioReadOnly ? null : setAio, readOnly: scenarioReadOnly, canPrice: !isBorrower, view: aioView,
  loanAmount: aioLoanAmt, homeValue: isRefi ? refiHomeValue : salesPrice, investment: aioInvestment, fico: creditScore, marketRate: aioMarket, isRefi, Card, Sec, Note}} />}
{tab === "flipdeal" && isFlip(loanType) && !isRefi && <FlipDealContent {...{T, isDesktop, calc, flip, setFlip: isBorrower || scenarioReadOnly ? null : setFlip, readOnly: isBorrower || scenarioReadOnly,
  salesPrice, setSalesPrice, rate, setRate, creditScore, setCreditScore: setCreditScoreUi, propType, setPropType, PROP_TYPES, propertyAddress, setPropertyAddress,
  closingMonth, setClosingMonth, closingDay, setClosingDay, closingYear, setClosingYear, processingFee, setProcessingFee, propertyState,
  lo: { name: loanOfficer, nmls: loNmls, company: companyName, email: loEmail }, Card, Sec, Note,
  setDiscountPts: isBorrower || scenarioReadOnly ? null : setDiscountPts, setUnderwritingFee: isBorrower || scenarioReadOnly ? null : setUnderwritingFee,
  canSend: !isBorrower, signature: loSignature, borrowerId: activeBorrower?.id, authEmail: auth?.user?.email || ""}} />}
{tab === "invest" && <InvestContent {...{T, isDesktop, calc, fmt, invCalc, invMonthlyRent, setInvMonthlyRent, invVacancy, setInvVacancy, invRentGrowth, setInvRentGrowth, invMgmt, setInvMgmt, invMaintPct, setInvMaintPct, invCapEx, setInvCapEx, hoa, invHoldYears, setInvHoldYears, invSellerComm, setInvSellerComm, invSellClosing, setInvSellClosing, appreciationRate, setAppreciationRate, Hero, Card, Sec, Inp, MRow, GuidedNextButton}} />}
{/* ═══ RENT VS BUY ═══ */}
{tab === "rentvbuy" && listingBannerEl}
{tab === "rentvbuy" && <RentVsBuyContent {...{T, isDesktop, calc, fmt, rbCalc, rbCurrentRent, setRbCurrentRent, rbRentGrowth, setRbRentGrowth, rbInvestReturn, setRbInvestReturn, Hero, Card, Sec, Inp, Note, MRow, GuidedNextButton}} />}
</Suspense>
{/* ═══ LEARNING CENTER ═══ */}
{tab === "learn" && (<>
 <div style={{ marginTop: 20 }}>
  <Hero value="Homebuyer Academy" label={courseComplete ? "Course complete" : `${completedCount} of ${COURSE_CHAPTERS.length} chapters done`} color={T.blue} />
 </div>
 {/* Toggle: Course / Library / Guidelines. Solid pill track so the
     unselected labels read on any background (2026-10-31: they vanished
     blue-on-blue under Match Ops). */}
 <div role="tablist" style={{ display: "flex", gap: 4, background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 9999, padding: 4, marginTop: 12 }}>
  {[["course","Build Your Home"],["library","Article Library"],["guidelines","Loan Guidelines"]].map(([v,l]) => (
   <button key={v} role="tab" aria-selected={courseView === v} onClick={() => setCourseView(v)} style={{ flex: 1, padding: "9px 6px", borderRadius: 9999, border: "none", fontSize: 13, fontWeight: 600, fontFamily: FONT, cursor: "pointer", background: courseView === v ? T.blue : T.card, color: courseView === v ? "#fff" : T.textSecondary, transition: "all 0.2s", whiteSpace: "nowrap" }}>{l}</button>
  ))}
 </div>
 {/* Newsletter: one slim row instead of a centered banner. */}
 <Card style={{ marginTop: 12, padding: "12px 16px", display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
  <div style={{ flex: "1 1 220px", minWidth: 0 }}>
   <div style={{ fontSize: 14, fontWeight: 700, fontFamily: FONT, color: T.text }}>Three Point Thursday</div>
   <div style={{ fontSize: 12, color: T.textSecondary, marginTop: 2, lineHeight: 1.45 }}>3 actionable mortgage insights in your inbox every Thursday.</div>
  </div>
  <a href="https://chrisgranger.substack.com/subscribe" target="_blank" rel="noopener noreferrer" style={{ padding: "9px 18px", background: "linear-gradient(135deg, #3B6BF5, #2B4FCE)", color: "#fff", borderRadius: 9999, display: "inline-block", fontWeight: 600, fontSize: 13, fontFamily: FONT, textDecoration: "none", whiteSpace: "nowrap" }}>Subscribe free</a>
 </Card>

 {courseView === "course" && (<>
  {/* ── SVG HOUSE ILLUSTRATION ── */}
  {courseChapter === null && (
  <>
  <Card style={{ marginTop: 12, overflow: "hidden" }}>
   <div style={{ display: "flex", justifyContent: "center", padding: "16px 0 8px" }}>
    <svg viewBox="0 0 300 240" style={{ width: "100%", maxWidth: 320 }}>
     {/* Sky gradient */}
     <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={darkMode?"#1a1a3e":"#87CEEB"}/><stop offset="100%" stopColor={darkMode?"#0d0d1a":"#E0F0FF"}/></linearGradient>
      <linearGradient id="grass" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={darkMode?"#1a3a1a":"#4CAF50"}/><stop offset="100%" stopColor={darkMode?"#0f250f":"#388E3C"}/></linearGradient>
     </defs>
     <rect width="300" height="240" fill="url(#sky)" rx="12"/>
     {/* Ground */}
     <rect y="190" width="300" height="50" fill="url(#grass)" rx="0"/>
     <ellipse cx="150" cy="192" rx="120" ry="8" fill={darkMode?"#2a4a2a":"#66BB6A"} opacity="0.5"/>

     {/* 1. Foundation slab */}
     <g opacity={courseProgress[1] ? 1 : 0.12}>
      <rect x="55" y="178" width="190" height="14" fill={darkMode?"#555":"#9E9E9E"} rx="2"/>
      <rect x="58" y="180" width="184" height="2" fill={darkMode?"#666":"#BDBDBD"} opacity="0.5"/>
     </g>
     {/* 2. Foundation walls */}
     <g opacity={courseProgress[2] ? 1 : 0.12}>
      <rect x="60" y="160" width="180" height="20" fill={darkMode?"#5D4037":"#795548"} rx="1"/>
      <rect x="60" y="165" width="180" height="2" fill={darkMode?"#4E342E":"#6D4C41"} opacity="0.6"/>
     </g>
     {/* 3. Foundation complete - basement window */}
     <g opacity={courseProgress[3] ? 1 : 0.12}>
      <rect x="130" y="163" width="40" height="12" fill={darkMode?"#333":"#546E7A"} rx="2"/>
      <line x1="150" y1="163" x2="150" y2="175" stroke={darkMode?"#555":"#78909C"} strokeWidth="1"/>
     </g>
     {/* 4. Floor/subfloor framing */}
     <g opacity={courseProgress[4] ? 1 : 0.12}>
      <rect x="58" y="155" width="184" height="6" fill={darkMode?"#8D6E63":"#D7CCC8"} rx="1"/>
      {[0,1,2,3,4,5,6,7,8].map(i => <rect key={i} x={65+i*20} y="155" width="3" height="6" fill={darkMode?"#6D4C41":"#BCAAA4"} opacity="0.7"/>)}
     </g>
     {/* 5. Wall framing */}
     <g opacity={courseProgress[5] ? 1 : 0.12}>
      <rect x="65" y="90" width="6" height="65" fill={darkMode?"#8D6E63":"#D7CCC8"}/>
      <rect x="229" y="90" width="6" height="65" fill={darkMode?"#8D6E63":"#D7CCC8"}/>
      {[0,1,2,3,4].map(i => <rect key={i} x={95+i*30} y="95" width="4" height="60" fill={darkMode?"#8D6E63":"#D7CCC8"} opacity="0.6"/>)}
      <rect x="65" y="90" width="170" height="5" fill={darkMode?"#A1887F":"#BCAAA4"}/>
     </g>
     {/* 6. Roof framing / trusses */}
     <g opacity={courseProgress[6] ? 1 : 0.12}>
      <line x1="55" y1="92" x2="150" y2="35" stroke={darkMode?"#8D6E63":"#BCAAA4"} strokeWidth="5" strokeLinecap="round"/>
      <line x1="245" y1="92" x2="150" y2="35" stroke={darkMode?"#8D6E63":"#BCAAA4"} strokeWidth="5" strokeLinecap="round"/>
      <line x1="100" y1="92" x2="150" y2="50" stroke={darkMode?"#6D4C41":"#D7CCC8"} strokeWidth="3" opacity="0.5"/>
      <line x1="200" y1="92" x2="150" y2="50" stroke={darkMode?"#6D4C41":"#D7CCC8"} strokeWidth="3" opacity="0.5"/>
     </g>
     {/* 7. Windows & door */}
     <g opacity={courseProgress[7] ? 1 : 0.12}>
      <rect x="80" y="105" width="35" height="35" fill={darkMode?"#1565C0":"#90CAF9"} rx="2" stroke={darkMode?"#eee":"#fff"} strokeWidth="2"/>
      <line x1="97.5" y1="105" x2="97.5" y2="140" stroke={darkMode?"#eee":"#fff"} strokeWidth="1.5"/>
      <line x1="80" y1="122.5" x2="115" y2="122.5" stroke={darkMode?"#eee":"#fff"} strokeWidth="1.5"/>
      <rect x="185" y="105" width="35" height="35" fill={darkMode?"#1565C0":"#90CAF9"} rx="2" stroke={darkMode?"#eee":"#fff"} strokeWidth="2"/>
      <line x1="202.5" y1="105" x2="202.5" y2="140" stroke={darkMode?"#eee":"#fff"} strokeWidth="1.5"/>
      <line x1="185" y1="122.5" x2="220" y2="122.5" stroke={darkMode?"#eee":"#fff"} strokeWidth="1.5"/>
      <rect x="133" y="115" width="34" height="42" fill={darkMode?"#5D4037":"#8D6E63"} rx="2"/>
      <circle cx="161" cy="137" r="2.5" fill={darkMode?"#FFD54F":"#FFC107"}/>
     </g>
     {/* 8. Siding / exterior walls */}
     <g opacity={courseProgress[8] ? 1 : 0.12}>
      <rect x="66" y="92" width="63" height="63" fill={darkMode?"#37474F":"#ECEFF1"} opacity="0.85" rx="1"/>
      <rect x="171" y="92" width="63" height="63" fill={darkMode?"#37474F":"#ECEFF1"} opacity="0.85" rx="1"/>
      <rect x="66" y="142" width="168" height="13" fill={darkMode?"#37474F":"#ECEFF1"} opacity="0.85"/>
      {[0,1,2,3,4,5,6].map(i => <line key={i} x1="66" y1={97+i*9} x2="234" y2={97+i*9} stroke={darkMode?"#455A64":"#CFD8DC"} strokeWidth="0.5" opacity="0.5"/>)}
     </g>
     {/* 9. Roof shingles */}
     <g opacity={courseProgress[9] ? 1 : 0.12}>
      <polygon points="150,30 45,92 255,92" fill={darkMode?"#B71C1C":"#E53935"}/>
      <polygon points="150,30 45,92 255,92" fill="none" stroke={darkMode?"#D32F2F":"#EF5350"} strokeWidth="2"/>
      {[0,1,2,3].map(i => <line key={i} x1={75+i*15} y1={80-i*10} x2={225-i*15} y2={80-i*10} stroke={darkMode?"#C62828":"#EF5350"} strokeWidth="0.7" opacity="0.4"/>)}
     </g>
     {/* 10. Complete - chimney, path, landscaping */}
     <g opacity={courseProgress[10] ? 1 : 0.12}>
      <rect x="190" y="32" width="18" height="38" fill={darkMode?"#5D4037":"#795548"} rx="2"/>
      <rect x="187" y="28" width="24" height="6" fill={darkMode?"#6D4C41":"#8D6E63"} rx="1"/>
      {/* Smoke */}
      <circle cx="199" cy="20" r="4" fill={darkMode?"#666":"#ccc"} opacity="0.4"/>
      <circle cx="205" cy="12" r="3" fill={darkMode?"#555":"#ddd"} opacity="0.3"/>
      {/* Path */}
      <path d="M150,192 Q145,205 140,215 Q135,225 130,240" stroke={darkMode?"#8D6E63":"#D7CCC8"} strokeWidth="12" fill="none" strokeLinecap="round" opacity="0.7"/>
      {/* Bushes */}
      <circle cx="55" cy="187" r="10" fill={darkMode?"#2E7D32":"#66BB6A"}/>
      <circle cx="245" cy="187" r="10" fill={darkMode?"#2E7D32":"#66BB6A"}/>
      <circle cx="42" cy="185" r="8" fill={darkMode?"#388E3C":"#81C784"}/>
      <circle cx="258" cy="185" r="8" fill={darkMode?"#388E3C":"#81C784"}/>
      {/* Mailbox */}
      <rect x="270" y="176" width="2" height="16" fill={darkMode?"#666":"#999"}/>
      <rect x="265" y="172" width="14" height="8" fill={darkMode?"#B71C1C":"#E53935"} rx="2"/>
     </g>
     {/* Progress label */}
     {courseComplete && <text x="150" y="222" textAnchor="middle" fill="#FFF" fontSize="11" fontWeight="700" fontFamily="-apple-system,sans-serif">Welcome Home!</text>}
    </svg>
   </div>
   <div style={{ textAlign: "center", padding: "4px 0 12px" }}>
    <div style={{ fontSize: 22, fontWeight: 800, fontFamily: FONT, color: courseComplete ? T.green : T.text }}>{courseComplete ? "You Built Your Home!" : "Build Your Home"}</div>
    <div style={{ fontSize: 13, color: T.textSecondary, marginTop: 4 }}>Complete each chapter to add a new piece. {completedCount}/{COURSE_CHAPTERS.length} built.</div>
    {/* Progress bar */}
    <div style={{ margin: "12px auto 0", width: "80%", height: 8, background: T.inputBg, borderRadius: 4, overflow: "hidden" }}>
     <div style={{ width: `${(completedCount / COURSE_CHAPTERS.length) * 100}%`, height: "100%", background: `linear-gradient(90deg, #FF9500, #0A84FF, #30D158)`, borderRadius: 4, transition: "width 0.5s ease" }}/>
    </div>
   </div>
  </Card>

  {/* ── PHASE SECTIONS ── */}
  {PHASE_INFO.map(phase => {
   const phaseChapters = COURSE_CHAPTERS.filter(c => c.phase === phase.num);
   const phaseComplete = phaseChapters.every(c => courseProgress[c.id]);
   const phaseCount = phaseChapters.filter(c => courseProgress[c.id]).length;
   return (
    <Sec key={phase.num} title={`Phase ${phase.num}: ${phase.title}`} color={phase.color}>
     <Card>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
       <div style={{ flex: 1 }}>
        <div style={{ fontSize: 12, color: T.textTertiary }}>{phase.sub}</div>
        <div style={{ height: 4, background: T.inputBg, borderRadius: 2, marginTop: 4, overflow: "hidden" }}>
         <div style={{ width: `${(phaseCount/phaseChapters.length)*100}%`, height: "100%", background: phase.color, borderRadius: 2, transition: "width 0.4s" }}/>
        </div>
       </div>
       {phaseComplete && <div style={{ fontSize: 20 }}></div>}
      </div>
      {phaseChapters.map((ch, ci) => {
       const done = courseProgress[ch.id];
       const prevDone = ch.id === 1 || courseProgress[ch.id - 1];
       const locked = !prevDone && !done;
       return (
        <div key={ch.id} onClick={() => !locked && (setCourseChapter(ch.id), setCourseQuizAnswers({}), setCourseQuizSubmitted(false))}
         style={{ display: "flex", gap: 12, padding: "12px 0", borderTop: ci > 0 ? `1px solid ${T.separator}` : "none", cursor: locked ? "not-allowed" : "pointer", opacity: locked ? 0.4 : 1 }}>
         <div style={{ width: 44, height: 44, borderRadius: 14, background: done ? `${T.green}20` : locked ? T.inputBg : `${phase.color}15`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 22, flexShrink: 0, border: done ? `2px solid ${T.green}` : `2px solid transparent`, color: done ? T.green : locked ? T.textTertiary : phase.color }}>
          <Icon name={done ? "check" : locked ? "lock" : ch.icon} size={22} />
         </div>
         <div style={{ flex: 1 }}>
          <div style={{ fontSize: 14, fontWeight: 600, color: done ? T.green : locked ? T.textTertiary : T.text }}>Ch. {ch.id}: {ch.title}</div>
          <div style={{ fontSize: 12, color: T.textTertiary, marginTop: 2 }}>{done ? "Completed" : locked ? "Complete previous chapter first" : "Tap to start"}</div>
         </div>
         {!locked && <div style={{ display: "flex", alignItems: "center", color: T.textTertiary, fontSize: 16 }}>›</div>}
        </div>
       );
      })}
     </Card>
    </Sec>
   );
  })}

  {/* Reset course */}
  {completedCount > 0 && <Card style={{ marginTop: 8 }}>
   <div style={{ textAlign: "center", padding: 4 }}>
    <span onClick={() => { saveCourseProgress({}); setCourseChapter(null); }} style={{ fontSize: 12, color: T.textTertiary, cursor: "pointer", textDecoration: "underline" }}>Reset course progress</span>
   </div>
  </Card>}
  </>)}

  {/* ── CHAPTER VIEW ── */}
  {courseChapter !== null && (() => {
   const ch = COURSE_CHAPTERS.find(c => c.id === courseChapter);
   if (!ch) return null;
   const done = courseProgress[ch.id];
   const allCorrect = ch.quiz.every((q, i) => courseQuizAnswers[i] === q.a);
   return (<>
    {/* Back nav */}
    <div onClick={() => setCourseChapter(null)} style={{ display: "flex", alignItems: "center", gap: 6, padding: "14px 0 6px", cursor: "pointer", color: T.blue, fontSize: 14, fontWeight: 600 }}>
     ← Back to Course
    </div>
    {/* Chapter header */}
    <Card style={{ background: `linear-gradient(135deg, ${PHASE_INFO[ch.phase-1].color}12, ${PHASE_INFO[ch.phase-1].color}00), ${T.card}`, border: `1px solid ${PHASE_INFO[ch.phase-1].color}30` }}>
     <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      <div style={{ width: 52, height: 52, borderRadius: 16, background: `${PHASE_INFO[ch.phase-1].color}20`, display: "flex", alignItems: "center", justifyContent: "center", color: PHASE_INFO[ch.phase-1].color }}><Icon name={ch.icon} size={28} /></div>
      <div>
       <div style={{ fontSize: 11, fontWeight: 700, color: PHASE_INFO[ch.phase-1].color, textTransform: "uppercase", letterSpacing: 1 }}>Phase {ch.phase} · Chapter {ch.id}</div>
       <div style={{ fontSize: 18, fontWeight: 800, color: T.text, fontFamily: FONT }}>{ch.title}</div>
      </div>
     </div>
    </Card>
    {/* Lesson content */}
    <Sec title="Lesson">
     <Card>
      {ch.lesson.split("\n\n").map((para, pi) => (
       <div key={pi} style={{ fontSize: 14, color: T.textSecondary, lineHeight: 1.7, marginBottom: 12 }}>
        {para.split("\n").map((line, li) => {
         const parts = line.split(/(\*\*[^*]+\*\*)/g);
         return (
          <span key={li}>{li > 0 && <br/>}{parts.map((p, pk) =>
           p.startsWith("**") && p.endsWith("**")
            ? <strong key={pk} style={{ color: T.text, fontWeight: 700 }}>{p.slice(2,-2)}</strong>
            : <span key={pk}>{p.startsWith("•") ? <span style={{ color: T.blue }}>  •  </span> : ""}{p.startsWith("•") ? p.slice(1).trim() : p}</span>
          )}</span>
         );
        })}
       </div>
      ))}
      {/* Link to app tab */}
      <div style={{ marginTop: 8, padding: "10px 14px", background: `${T.blue}10`, borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "space-between", cursor: "pointer" }}
       onClick={() => { setTab(ch.tabLink); setCourseChapter(null); }}>
       <div>
        <div style={{ fontSize: 12, fontWeight: 700, color: T.blue }}>Try it yourself →</div>
        <div style={{ fontSize: 11, color: T.textTertiary }}>Open the {ch.tabLabel} tab</div>
       </div>
       <div style={{ fontSize: 20 }}></div>
      </div>
     </Card>
    </Sec>
    {/* Quiz */}
    <Sec title={done ? "Quiz " : "Quiz: Pass to Build"}>
     <Card>
      {ch.quiz.map((q, qi) => {
       const answered = courseQuizAnswers[qi] !== undefined;
       const correct = courseQuizAnswers[qi] === q.a;
       return (
        <div key={qi} style={{ marginBottom: qi < ch.quiz.length - 1 ? 16 : 0 }}>
         <div style={{ fontSize: 14, fontWeight: 700, color: T.text, marginBottom: 8 }}>{qi+1}. {q.q}</div>
         {q.opts.map((opt, oi) => {
          const selected = courseQuizAnswers[qi] === oi;
          const isCorrect = oi === q.a;
          const showResult = courseQuizSubmitted && selected;
          return (
           <div key={oi} onClick={() => { if (!courseQuizSubmitted && !done) { setCourseQuizAnswers({...courseQuizAnswers, [qi]: oi}); Haptics.light(); } }}
            style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", marginBottom: 4, borderRadius: 10, cursor: (courseQuizSubmitted || done) ? "default" : "pointer",
             background: showResult ? (correct ? `${T.green}15` : `${T.red}15`) : (courseQuizSubmitted && isCorrect) ? `${T.green}10` : selected ? `${T.blue}12` : T.inputBg,
             border: selected ? `2px solid ${showResult ? (correct ? T.green : T.red) : T.blue}` : `2px solid transparent`,
             transition: "all 0.15s" }}>
            <div style={{ width: 22, height: 22, borderRadius: "50%", border: `2px solid ${selected ? (showResult ? (correct ? T.green : T.red) : T.blue) : T.textTertiary}40`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 12, flexShrink: 0, background: selected ? (showResult ? (correct ? T.green : T.red) : T.blue) : "transparent", color: selected ? "#FFF" : "transparent" }}>
             {showResult ? (correct ? "✓" : "✕") : selected ? "●" : ""}
            </div>
            <div style={{ fontSize: 13, color: T.text, flex: 1 }}>{opt}</div>
           </div>
          );
         })}
        </div>
       );
      })}
      {/* Submit / Result */}
      {!done && !courseQuizSubmitted && (
       <button onClick={() => { if (Object.keys(courseQuizAnswers).length === ch.quiz.length) setCourseQuizSubmitted(true); }}
        disabled={Object.keys(courseQuizAnswers).length < ch.quiz.length}
        style={{ width: "100%", padding: "14px 0", borderRadius: 12, border: "none", fontSize: 15, fontWeight: 700, fontFamily: FONT, cursor: Object.keys(courseQuizAnswers).length === ch.quiz.length ? "pointer" : "not-allowed",
         background: Object.keys(courseQuizAnswers).length === ch.quiz.length ? T.blue : T.inputBg,
         color: Object.keys(courseQuizAnswers).length === ch.quiz.length ? "#FFF" : T.textTertiary, marginTop: 12 }}>
        Check Answers ({Object.keys(courseQuizAnswers).length}/{ch.quiz.length})
       </button>
      )}
      {courseQuizSubmitted && !done && (
       <div style={{ marginTop: 12, textAlign: "center", padding: 16, borderRadius: 12, background: allCorrect ? `${T.green}12` : `${T.red}08` }}>
        {allCorrect ? (<>
         <div style={{ fontSize: 32, marginBottom: 8 }}></div>
         <div style={{ fontSize: 16, fontWeight: 800, color: T.green, fontFamily: FONT }}>Perfect Score!</div>
         <div style={{ fontSize: 13, color: T.textSecondary, marginTop: 4, marginBottom: 12 }}>You just built the {ch.title.toLowerCase()} of your home!</div>
         <button onClick={() => { const np = {...courseProgress, [ch.id]: true}; saveCourseProgress(np); const next = COURSE_CHAPTERS.find(c => c.id === ch.id + 1); if (next) { setCourseChapter(next.id); setCourseQuizAnswers({}); setCourseQuizSubmitted(false); } else { setCourseChapter(null); setShowCourseComplete(true); } }}
          style={{ padding: "12px 28px", borderRadius: 12, border: "none", fontSize: 15, fontWeight: 700, fontFamily: FONT, cursor: "pointer", background: T.green, color: "#FFF" }}>
          {ch.id < 10 ? "Next Chapter →" : "Complete Course "}
         </button>
        </>) : (<>
         <div style={{ fontSize: 32, marginBottom: 8 }}></div>
         <div style={{ fontSize: 16, fontWeight: 700, color: T.red, fontFamily: FONT }}>Not Quite: Try Again</div>
         <div style={{ fontSize: 13, color: T.textSecondary, marginTop: 4, marginBottom: 12 }}>Review the lesson and fix the red answers.</div>
         <button onClick={() => { setCourseQuizAnswers({}); setCourseQuizSubmitted(false); }}
          style={{ padding: "12px 28px", borderRadius: 12, border: "none", fontSize: 15, fontWeight: 600, fontFamily: FONT, cursor: "pointer", background: T.cta || T.blue, color: "#FFF" }}>
          Retry Quiz
         </button>
        </>)}
       </div>
      )}
      {done && (
       <div style={{ marginTop: 12, textAlign: "center", padding: 12, borderRadius: 12, background: `${T.green}10` }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: T.green }}>Chapter completed: house piece built!</div>
       </div>
      )}
     </Card>
    </Sec>
    {/* Nav between chapters */}
    <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
     {ch.id > 1 && <button onClick={() => { setCourseChapter(ch.id - 1); setCourseQuizAnswers({}); setCourseQuizSubmitted(false); }} style={{ flex: 1, padding: "12px 0", borderRadius: 12, border: `1px solid ${T.cardBorder}`, background: T.card, fontSize: 13, fontWeight: 600, color: T.textSecondary, cursor: "pointer", fontFamily: FONT }}>← Ch. {ch.id-1}</button>}
     {ch.id < 10 && courseProgress[ch.id] && <button onClick={() => { setCourseChapter(ch.id + 1); setCourseQuizAnswers({}); setCourseQuizSubmitted(false); }} style={{ flex: 1, padding: "12px 0", borderRadius: 12, border: "none", background: T.cta || T.blue, fontSize: 13, fontWeight: 600, color: "#FFF", cursor: "pointer", fontFamily: FONT }}>Ch. {ch.id+1} →</button>}
    </div>
   </>);
  })()}

  {/* Course complete celebration */}
  {showCourseComplete && (
   <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.7)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 999, padding: 20 }}
    onClick={() => setShowCourseComplete(false)}>
    <div onClick={e => e.stopPropagation()} style={{ background: T.card, borderRadius: 24, padding: 32, maxWidth: 340, width: "100%", textAlign: "center", boxShadow: "0 20px 60px rgba(0,0,0,0.3)" }}>
     <div style={{ fontSize: 60, marginBottom: 16 }}></div>
     <div style={{ fontSize: 24, fontWeight: 800, fontFamily: FONT, color: T.text }}>Welcome Home!</div>
     <div style={{ fontSize: 15, color: T.textSecondary, marginTop: 8, lineHeight: 1.6 }}>You completed all 10 chapters and built your home from the ground up. You went from "where do I start?" to "I can totally do this."</div>
     <div style={{ fontSize: 13, color: T.blue, fontWeight: 600, marginTop: 12 }}>You're ready. Let's find you a home.</div>
     <button onClick={() => { setShowCourseComplete(false); setTab("qualify"); }} style={{ marginTop: 20, padding: "14px 32px", borderRadius: 12, border: "none", background: T.green, color: "#FFF", fontSize: 16, fontWeight: 700, fontFamily: FONT, cursor: "pointer" }}>
      See What I Can Afford →
     </button>
    </div>
   </div>
  )}
 </>)}

 {courseView === "library" && (<>
  <Card pad={14} style={{ marginTop: 12 }}>
   <div style={{ fontSize: 13, color: T.textSecondary, lineHeight: 1.6 }}>Bite-sized mortgage education from <strong style={{ color: T.text }}>Three Point Thursday</strong>: the weekly newsletter that breaks down complex mortgage topics into 3 actionable points.</div>
  </Card>
  {[
   { cat: "Getting Started", items: [
    { title: "The 5 Pillars of Qualifying", icon: "check", desc: "What lenders really look at before saying yes", body: "Every mortgage approval comes down to 5 pillars:\n\n1. Credit Score (FICO): Minimum 580 for FHA, 620 for Conventional, 700 for Jumbo. A 740+ score unlocks the best pricing tiers.\n\n2. Down Payment: VA: 0%, FHA: 3.5%, Conventional: 3% (first-time buyer, conforming, ≤100% AMI) or 5%. Jumbo: 20%.\n\n3. Debt-to-Income Ratio (DTI): Your total monthly debts divided by gross monthly income. Max DTI varies: Conventional 50%, FHA 57% (but also checks Housing-to-Income at 47%), VA 60%, Jumbo 43–50%.\n\n4. Cash to Close: Down payment + closing costs + prepaids – credits. You need to show you have enough liquid funds.\n\n5. Reserves: Most lenders want 6 months of mortgage payments in savings after closing. Reserves can include 401(k), stocks, and savings." },
    { title: "How Mortgage Rates Work", icon: "trending-up", desc: "Rates follow the 10-Year Treasury, not the Fed", body: "A common misconception: the Fed controls mortgage rates. They don't.\n\nMortgage rates are tied to the 10-Year Treasury yield. When inflation cools, bond markets relax, yields drop, and mortgage rates usually follow.\n\nThe Fed Funds Rate directly affects HELOCs and adjustable-rate products (tied to Prime), but fixed mortgage rates move independently based on bond market sentiment, inflation data (CPI), and economic outlook.\n\nKey signals to watch: CPI reports (monthly), Fed meetings (8x/year), and the 10-Year Treasury yield (daily). When the 10-Year drops, expect mortgage rates to follow, usually within days." },
    { title: "Conforming vs High Balance vs Jumbo", icon: "bar-chart", desc: "Loan limits determine your pricing and guidelines", body: "Your loan amount determines which \"bucket\" you fall into, and that changes everything about your rate, down payment, and qualification.\n\nConforming: Up to $855,400 (2027). Best rates, most flexible guidelines, lowest down payments.\n\nHigh Balance: $855,401 – $1,283,100 (the ceiling in the priciest counties; your county may be lower). Slightly higher rates, still conventional guidelines.\n\nJumbo: Above your county's limit (at most $1,283,100). Higher rates, 700+ FICO typically required, 10–20% down, stricter DTI (43% max), and more reserves needed.\n\nWhy it matters: If your loan amount is just above a limit, even a small increase in down payment can drop you into a better bucket. Saving you thousands over the life of the loan." },
    { title: "Property Taxes & Your Tax Bill", icon: "landmark", desc: "Every California city's rate, a tax calculator, and your county's bill lookup", href: CA_TAX_HUB_URL },
   ]},
   { cat: "Loan Programs", items: [
    { title: "VA Loans: The Best Loan in America", icon: "shield", desc: "0% down, no PMI, lower rates, no loan limits", body: "If you're a veteran or active-duty service member, the VA loan is hands down the best mortgage product available.\n\n• 0% Down Payment. Buy a home with nothing down.\n• No PMI: Save hundreds per month vs. FHA or Conventional with <20% down.\n• Lower Rates: VA rates are typically 0.25–0.50% lower than conventional.\n• No Loan Limits. With full entitlement and no active VA loans, there's no cap from the VA. Many lenders go up to $4,000,000.\n• Lenient DTI: Up to 60% DTI allowed.\n• Min 580 FICO.\n\nThe VA Funding Fee (1.25–3.3% depending on use) can be rolled into the loan. Disabled veterans are exempt.\n\nMyth-busting: Sellers used to avoid VA offers. With longer days on market and softened competition, that's changing fast." },
    { title: "FHA Loans & The FHA Duplex", icon: "home", desc: "3.5% down, 580 FICO, and a house-hacking cheat code", body: "FHA loans are government-backed mortgages designed for buyers who need a lower barrier to entry: 3.5% down with a 580+ credit score.\n\nThe trade-off: FHA requires both upfront (1.75%) and monthly mortgage insurance (MIP) for the life of the loan. If you put 20%+ down, conventional is usually the better play.\n\nThe Power Move: FHA Duplex:\nBuy a duplex with 3.5% down, live in one unit, rent the other. A $1M duplex requires just $35K down. If rent covers $2,000/mo of your $7,500 payment, your net housing cost is $5,500. For a million-dollar income-producing asset.\n\nFHA duplex limits are higher than single-family: " + fmt(FHA_LIMITS.floor[2]) + " in most counties, up to " + fmt(FHA_LIMITS.ceiling[2]) + " in high-cost areas like the Bay Area (" + FHA_LIMITS.year + ").\n\nOccupancy rule: You must live in one unit for at least 12 months. After that, you can move out and keep it as an investment." },
    { title: "ARMs: Lower Rates for Strategic Buyers", icon: "activity", desc: "~0.50% lower starting rate, but have a game plan", body: "An Adjustable-Rate Mortgage (ARM) gives you a lower starting rate, typically about 0.50% below a 30-year fixed. On a $600K loan, that can save ~$300+/month.\n\nHow it works: Your rate is fixed for an initial period (3, 5, 7, or 10 years), then adjusts annually based on market conditions.\n\nARMs make sense when you:\n• Plan to sell before the adjustment period\n• Expect to refinance when rates drop\n• Want to maximize cash flow in the short term\n\nARMs do NOT make sense when:\n• This is your forever home\n• You have no exit strategy\n• You can't absorb a potential payment increase\n\nAvailable on Conventional, FHA, and VA loans. Always have a game plan before going adjustable." },
    { title: "1% Down Programs", icon: "info", desc: "Bring 1%, get a 2% grant. 3% total down from you", body: "Some lenders offer programs where you bring just 1% down and receive a 2% grant. Giving you 3% total down payment with only 1% out of pocket. The grant does not need to be repaid.\n\nWho qualifies:\n• First-time homebuyers\n• Income caps apply (varies by area. Check AMI limits)\n• Must be a primary residence\n• Conforming loan amounts\n\nThis is one of the most powerful affordability tools available right now for buyers who have income but limited savings." },
   ]},
   { cat: "Refinancing", items: [
    { title: "The 3-Point Refi Test", icon: "scale", desc: "Only refinance if it passes all 3 checkpoints", body: "Before refinancing, run every scenario through the 3-Point Refi Test. Only move forward if the new loan:\n\n1. Saves at least 0.500% on your rate OR $300+/month on your payment\n2. Requires no points (keep upfront costs low)\n3. Shaves 1+ year off your loan if you keep the same monthly payment\n\nIf it checks all three boxes: it's a no-brainer.\n\nThink of refinancing like rock climbing down the mountain. Every time you can lock in a lower rate and shave 0.500% off your loan. Clip in. Secure the savings. Then keep climbing down." },
    { title: "Rate & Term vs Cash-Out Refi", icon: "banknote", desc: "Different purposes, different rules, different rates", body: "Rate & Term Refi: You're refinancing to get a better rate, shorter term, or both. Small cash out is allowed (greater of $2,000 or 1% of loan amount). This gets the best pricing.\n\nCash-Out Refi: You're pulling equity from your home. To pay off debt, fund renovations, or invest. Higher rate (typically +0.25–0.50%) but more flexibility.\n\nKey refi facts:\n• You can refinance every 6 months (start the process around month 4)\n• Choose any term from 8–30 years. No need to reset to 30\n• You'll skip 1–2 mortgage payments at closing\n• You'll get an escrow refund from your old lender\n• Your payoff will be higher than your balance (lenders collect interest in arrears)\n\nNet Cash Out = Refi proceeds + skipped payments + escrow refund" },
    { title: "How to Remove PMI", icon: "unlock", desc: "Ditch the training wheels and save hundreds per month", body: "If you didn't put 20% down, you're likely paying Private Mortgage Insurance (PMI). It protects the lender, not you, and you want to remove it ASAP.\n\nWhen can you remove PMI?\n• Automatically removed at 78% LTV (based on original purchase price)\n• Request removal at 80% LTV (also based on original price)\n• Loan is 2+ years old: remove at 75% LTV using current appraised value\n• Loan is 5+ years old: remove at 80% LTV using current appraised value\n\nSteps: Contact your servicer, submit a written request with your loan number, may need an appraisal, and must show on-time payment history.\n\nImportant: FHA mortgage insurance (MIP) lasts for the life of the loan. The only way to remove FHA MIP is to refinance into a conventional loan once you have 20%+ equity." },
   ]},
   { cat: "Strategy & Wealth", items: [
    { title: "Buying Before Selling", icon: "home", desc: "Three financing structures to move up without moving twice", body: "The classic dilemma: you need to sell your current home to buy the next one. Here are three ways to buy first:\n\nOption 1: Conventional Loan: Works if you can qualify carrying two mortgage payments AND have cash for the down payment. Best pricing, but only fits a small slice of buyers.\n\nOption 2: Bridge Loan: Short-term (6–12 months) using your current home's equity. No sale contingency, you move once. But they're pricey: ~10% interest + 2–3 points, often $30–40K+ all-in.\n\nOption 3: Conventional-Bridge Hybrid (the sweet spot): Conventional pricing with bridge-like flexibility. You can exclude your current mortgage from qualifying if you have 30%+ equity in your departing home AND it's listed on the MLS.\n\nDown payment solutions: 401(k) loan (repaid after sale), gift funds, HELOC on departing home, or a 60-day retirement rollover." },
    { title: "HELOCs: Your Rich Grandma", icon: "landmark", desc: "A safety net that costs nothing when unused", body: "A Home Equity Line of Credit (HELOC) is a revolving credit line secured by your home's equity. It costs nothing when unused and gives you fast, low-cost access to cash.\n\nBest uses:\n• Buy before you sell. Use as a built-in bridge for your next down payment\n• Emergency cushion. Job change, medical bills, unexpected repairs\n• Home improvements. Kitchen remodel, ADU, solar (interest may be tax-deductible)\n• Tax & business flexibility. Cover quarterly taxes or smooth out self-employment cash flow\n\nHELOC rates are tied to Prime (Fed Funds Rate + 3%), so they move with Fed decisions.\n\nPro tip: Open a HELOC BEFORE you need one. When you actually need it, it's usually too late to get one quickly. For HELOCs, going direct to a bank or credit union is typically best. Smaller regional banks often offer the best speed and service." },
    { title: "Mortgage Points: Pay or Skip?", icon: "diamond", desc: "When buying down your rate makes sense, and when it doesn't", body: "Mortgage points (discount points) are prepaid interest. You pay upfront at closing in exchange for a permanently lower rate. 1 point = 1% of your loan amount.\n\nExample on a $600K loan:\n• Paying 1 point ($6,000) might save ~$148/month\n• Breakeven: ~40 months (just over 3 years)\n• After breakeven, you're saving every month\n\nPay points when: You'll keep the loan 5+ years and want the lowest possible payment.\n\nSkip points (or take lender credit) when: You plan to refinance, sell, or move in a few years. A lender credit gives you money toward closing costs in exchange for a slightly higher rate.\n\nTaking a lender credit vs paying 1 point = a $12,000 swing in upfront costs on a $600K loan.\n\nTax note: Points paid on a purchase may be tax-deductible in the year you close. Check with your CPA." },
    { title: "Lowkey Homebuying Season", icon: "target", desc: "The Black Friday of housing that most buyers miss", body: "Spring and summer are the typical homebuying seasons. But deal hunters should circle November through February. Lowkey Homebuying SZN.\n\nWhy it works:\n• Less competition: many buyers pause for the holidays\n• More motivated sellers. Winter listings usually mean sellers need to move, not just want to. Carrying costs add up, and that's your leverage.\n• Real-time inspections: rainy season gives you an instant reality check on roofs, drainage, and leaks\n\nIf you could wait until spring, you would, but so would the seller. That mismatch is your opportunity." },
   ]},
   { cat: "Investor Corner", items: [
    { title: "Fix & Flip Loans", icon: "calculator", desc: "Short-term, asset-based loans for buy-renovate-resell", body: "Fix & Flip loans are short-term (6–18 months), interest-only loans for investors looking to buy, renovate, and resell.\n\nKey features:\n• Asset-based: approval is based on After-Repair Value (ARV), not your income or credit\n• Fast closings: often 5–7 days\n• Lenders typically fund 75–90% of purchase + 100% of rehab, capped at 75% of ARV\n\nThe 70% Rule: Don't pay more than 70% of ARV minus repair costs. If ARV = $1,000,000 and reno = $100,000, cap your purchase at $600,000.\n\nWhat lenders want to see: A detailed scope of work, realistic timeline, contractor bids, and your experience level.\n\nFirst-time flipper? Start small, partner with an experienced contractor, and expect the unexpected." },
    { title: "House Hacking with FHA", icon: "key", desc: "Live in one unit, rent the other. Build wealth from day one", body: "House hacking means buying a multi-unit property, living in one unit, and renting the others to offset your mortgage.\n\nWith an FHA loan, you can buy a duplex with just 3.5% down. The rental income from the other unit can dramatically reduce your effective housing cost.\n\nThe math: $1M duplex → $35K down → $7,500/mo PITI. Rent the other unit for $2,000/mo → your net cost is $5,500/mo for a million-dollar appreciating, income-producing asset.\n\nAfter 12 months of occupancy, you can move out and keep it as a full rental property. Then repeat with your next primary residence.\n\nThis is one of the most reliable paths to building a real estate portfolio starting from scratch." },
   ]},
  ].map((section, si) => <LearnSec key={si} cat={section.cat} items={section.items} />)}
 </>)}

 {courseView === "guidelines" && (<>
  <Card pad={14} style={{ marginTop: 12 }}>
   <div style={{ fontSize: 13, color: T.textSecondary, lineHeight: 1.6 }}>Qualification guidelines by loan program. Your current selection (<strong style={{ color: T.blue }}>{loanType}</strong>) is highlighted.</div>
  </Card>

  {(() => {
   const programs = [
    { name: "Conventional", sub: "Conforming & High Balance", icon: "landmark", active: loanType === "Conventional",
      rows: [
       ["Min Down Payment", "3% (FTHB, or income ≤80% AMI)\n5% standard", "3% needs a conforming (not high-balance) primary purchase plus either a first-time buyer (no income limit) or qualifying income ≤ 80% of area median (HomeReady). Otherwise 5% min."],
       ["Min FICO", "620", "Below 680 may trigger pricing adjustments (LLPAs). 740+ gets the best rates."],
       ["Max DTI", "50%", "With strong compensating factors (reserves, high FICO). Standard comfort zone is 45%."],
       ["Reserves", "2–6 months PITI", "2 months for conforming, up to 6 for high-balance or investment. 401(k), stocks, and savings all count at face value."],
       ["PMI", "Required until 80% LTV", "Auto-removed at 78% LTV. Request removal at 80%. After 2 yrs: remove at 75% with new appraisal. After 5 yrs: 80%."],
       [`Loan Limits (${LIMIT_YEAR})`, `Conforming: ${fmt(calc.confLimit)}\nHigh Bal: ${fmt(calc.highBalLimit)}`, `${LIMIT_YEAR} FHFA limits. High-balance applies in high-cost counties. Above high-balance = Jumbo.`],
       ["Occupancy", "Primary, 2nd Home, Investment", "Investment properties require 15–25% down and higher reserves."],
      ]},
    { name: "FHA", sub: "Government-Backed", icon: "home", active: loanType === "FHA",
      rows: [
       ["Min Down Payment", "3.5%", "With 580+ FICO. Minimum score for FHA is 580."],
       ["Min FICO", "580", "Many lenders overlay at 620. FHA allows 2 yrs post-bankruptcy, 3 yrs post-foreclosure."],
       ["Max DTI / HTI", "DTI: 57%\nHTI: 47%", "FHA looks at both total DTI (all debts) and Housing-to-Income ratio (housing payment only). HTI max of 47% is the more common limiting factor."],
       ["Reserves", "0–1 month", "Rarely required for 1–2 unit primary. 3–4 unit = 3 months."],
       ["Mortgage Insurance", "Upfront: 1.75% (financed)\nMonthly: varies by LTV & loan amt", "MIP rate depends on loan amount and down payment:\n• ≤$726,200 & >95% LTV: 0.55%/yr (life of loan)\n• ≤$726,200 & 90.01–95% LTV: 0.50% (life of loan)\n• ≤$726,200 & ≤90% LTV: 0.50% (11 years)\n• >$726,200 & >95% LTV: 0.75% (life of loan)\n• >$726,200 & 90.01–95% LTV: 0.70% (life of loan)\n• >$726,200 & ≤90% LTV: 0.70% (11 years)"],
       [`Loan Limits (${FHA_LIMITS.year})`, `Floor: ${fmt(FHA_LIMITS.floor[1])}\nHigh-cost max: ${fmt(FHA_LIMITS.ceiling[1])}`, `FHA sets its own limit for each county, from the floor (most of the country) up to the ceiling in high-cost areas. FHA limits are lower than conforming outside high-cost areas. 2-unit: ${fmt(FHA_LIMITS.floor[2])} floor, ${fmt(FHA_LIMITS.ceiling[2])} high-cost max. The higher duplex limits help with house-hacking. Source: ${FHA_LIMITS.source}.`],
       ["Occupancy", "Primary residence only", "Must occupy within 60 days. 12-month occupancy requirement."],
      ]},
    { name: "VA", sub: "Veterans & Active Duty", icon: "", active: loanType === "VA",
      rows: [
       ["Min Down Payment", "0%", "True zero down. For veterans, active duty, National Guard, reservists, and surviving spouses."],
       ["Min FICO", "580", "VA has no official minimum. Most lenders overlay at 580–620."],
       ["Max DTI", "60%", "Most flexible DTI of any program. VA also uses residual income analysis."],
       ["Reserves", "None required", "Standard purchases. Lender may require reserves above $1M or for lower FICO."],
       ["Mortgage Insurance", "None: No PMI ever", "VA Funding Fee (1.25–3.3%) can be financed. First use 0% down = 2.15%. Waived if 10%+ disability."],
       ["Loan Limits", "No limit (full entitlement)", "No VA cap with full entitlement. Lenders may cap at $2–4M."],
       ["Occupancy", "Primary residence only", "Must certify intent to occupy. Refi to conventional to convert to rental."],
       ["Residual Income", "Required", "Leftover monthly income after all obligations. Varies by region and family size."],
      ]},
    { name: "Jumbo", sub: "Non-Conforming", icon: "diamond", active: loanType === "Jumbo",
      rows: [
       ["Min Down Payment", "20%", "Standard minimum for Jumbo. Some niche programs allow 10–15% with strong compensating factors."],
       ["Min FICO", "700", "Some lenders require 720. Below 700 severely limits options."],
       ["Max DTI", "43–50%", "43% is standard. Some programs allow up to 50% with exceptional reserves and credit."],
       ["Reserves", "6–12 months PITI", "6 months minimum, 12 preferred. Liquid reserves are critical."],
       ["PMI", "Required if <20% down", "Jumbo PMI is more expensive than conforming. Most put 20%+ down to avoid."],
       [`Loan Limits (${LIMIT_YEAR})`, `Above ${fmt(calc.highBalLimit)}`, `Anything above the ${LIMIT_YEAR} high-balance limit for your county.`],
       ["Occupancy", "Primary, 2nd Home, Investment", "Investment Jumbo available, typically 25–30% down with 12+ months reserves."],
       ["Asset Docs", "Full verification", "Manual underwriting. Expect large deposit explanations, full sourcing, business docs if self-employed."],
      ]},
   ];
   return programs.map((prog, pi) => (
    <Card key={pi} style={{ marginTop: 12, border: prog.active ? `2px solid ${T.blue}` : `1px solid ${T.cardBorder}`, position: "relative", overflow: "hidden" }}>
     {prog.active && <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 3, background: T.blue }} />}
     <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 12 }}>
      <div style={{ display: "flex", alignItems: "center", color: prog.active ? T.blue : T.textSecondary }}>{prog.icon ? <Icon name={prog.icon} size={28} /> : null}</div>
      <div>
       <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <div style={{ fontSize: 17, fontWeight: 800, fontFamily: FONT, color: T.text }}>{prog.name}</div>
        {prog.active && <div style={{ fontSize: 10, fontWeight: 700, color: T.blue, background: `${T.blue}15`, padding: "2px 8px", borderRadius: 6 }}>YOUR LOAN</div>}
       </div>
       <div style={{ fontSize: 12, color: T.textTertiary }}>{prog.sub}</div>
      </div>
     </div>
     {prog.rows.map(([label, value, note], ri) => (
      <div key={ri} style={{ borderTop: `1px solid ${T.separator}`, padding: "10px 0" }}>
       <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12 }}>
        <div style={{ fontSize: 13, fontWeight: 600, color: T.text, minWidth: 110 }}>{label}</div>
        <div style={{ fontSize: 13, fontWeight: 700, color: prog.active ? T.blue : T.text, textAlign: "right", whiteSpace: "pre-line" }}>{value}</div>
       </div>
       {note && <div style={{ fontSize: 11, color: T.textTertiary, marginTop: 4, lineHeight: 1.5 }}>{note}</div>}
      </div>
     ))}
    </Card>
   ));
  })()}

  <Card style={{ marginTop: 12, overflow: "auto" }}>
   <div style={{ fontSize: 15, fontWeight: 700, fontFamily: FONT, color: T.text, marginBottom: 10 }}>Side-by-Side Comparison</div>
   <div style={{ overflowX: "auto" }}>
    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
     <thead>
      <tr style={{ borderBottom: `2px solid ${T.separator}` }}>
       {["", "Conv.", "FHA", "VA", "Jumbo"].map((h, i) => (
        <th key={i} style={{ padding: "8px 6px", textAlign: i === 0 ? "left" : "center", fontWeight: 700, color: (h === "Conv." && loanType === "Conventional") || (h === loanType) ? T.blue : T.text, fontSize: 12 }}>{h}</th>
       ))}
      </tr>
     </thead>
     <tbody>
      {[
       ["Min Down", "3–5%", "3.5%", "0%", "20%"],
       ["Min FICO", "620", "580", "580", "700"],
       ["Max DTI", "50%", "57% / 47% HTI", "60%", "43–50%"],
       ["Reserves", "2–6 mo", "0–1 mo", "None", "6–12 mo"],
       ["PMI/MIP", "Until 80%", "Life of loan*", "None", "Until 80%"],
       ["Investment", "Yes (15%+)", "No", "No", "Yes (25%+)"],
      ].map(([label, ...vals], ri) => (
       <tr key={ri} style={{ borderBottom: `1px solid ${T.separator}` }}>
        <td style={{ padding: "8px 6px", fontWeight: 600, color: T.text, whiteSpace: "nowrap" }}>{label}</td>
        {vals.map((v, vi) => {
         const types = ["Conventional", "FHA", "VA", "Jumbo"];
         const isActive = loanType === types[vi];
         return <td key={vi} style={{ padding: "8px 6px", textAlign: "center", color: isActive ? T.blue : T.textSecondary, fontWeight: isActive ? 700 : 400, background: isActive ? `${T.blue}08` : "transparent" }}>{v}</td>;
        })}
       </tr>
      ))}
     </tbody>
    </table>
   </div>
  </Card>

  <Card style={{ marginTop: 12, border: `1px solid ${T.blue}33`, background: `${T.blue}06` }}>
   <div style={{ fontSize: 14, fontWeight: 700, fontFamily: FONT, color: T.blue, marginBottom: 10 }}>Your Current Thresholds</div>
   <div style={{ fontSize: 12, color: T.textTertiary, marginBottom: 10 }}>Based on your {loanType} loan setup</div>
   {[["Loan Type", loanType], ["Min Down %", calc.minDPpct + "%" + (loanType === "Conventional" && calc.threePctPath === "fthb" ? " (FTHB)" : loanType === "Conventional" && calc.threePctPath === "homeready" ? " (HomeReady)" : "")], ["Max DTI", pct(calc.maxDTI, 0)], ["Min FICO", calc.ficoMin.toString()],
    ["Reserve Months", calc.reserveMonths.toString()], ["Conforming Limit", fmt(calc.confLimit)], ["High Balance", fmt(calc.highBalLimit)]
   ].map(([l, v], i) => (
    <MRow key={i} label={l} value={v} />
   ))}
  </Card>
 </>)}
</>)}
{tab === "compare" && (
 <CompareContent T={T} isDesktop={isDesktop} fmt={fmt} pct={pct} privacy={privacyMode}
  compareData={compareData} compareLoading={compareLoading} scenarioName={scenarioName}
  switchScenario={switchScenario} isRefi={isRefi}
  afterSale={calc.afterSale} salesPrice={salesPrice} purchaseRate={rate} openSellerNet={() => setTab("sell")}
  // "Line them up by" re-quotes an option at another price / down payment.
  // Auto insurance follows price the way the live engine's does; a typed
  // premium scales with price.
  requote={(s, o) => calcQuickMetrics({ ...s, ...o, annualIns: s.annualInsAuto ? defaultAnnualIns(o.salesPrice, s.propType) : (s.annualIns || 1500) * o.salesPrice / (s.salesPrice || o.salesPrice) }, { isRefi, closing: calc.totalClosingCosts, points: calc.pointsCost })}
  onAddOption={isBorrower && !borrowerCanCreate ? null : async () => { await duplicateScenario(); setTimeout(loadCompareData, 500); }} />
)}
{tab === "settings" && (<>
 {/* Two columns when the screen is wide (2026-10-31 settings rework); each
     shell stays whole (SetShell breakInside: avoid). */}
 <div style={{ containerType: "inline-size" }}>
 <div style={{ columnWidth: 420, columnGap: 18, maxWidth: 1180, margin: "0 auto" }}>
 <SetShell title="Appearance">
   <SetRow title="Theme" sub={themeMode === 'dark' ? 'Dark mode' : 'Light mode'}
    right={
     <div style={{ display: "flex", gap: 4, background: T.pillBg, borderRadius: 9999, padding: 3 }}>
      {[['light', 'Light'], ['dark', 'Dark']].map(([k, lbl]) => (
       <button key={k} type="button" aria-pressed={themeMode === k} onClick={() => { setThemeMode(k); try { localStorage.setItem('bp_theme_mode', k); } catch {} Haptics.light(); }}
        style={{ padding: "6px 14px", borderRadius: 9999, border: "none", cursor: "pointer", fontFamily: FONT, fontSize: 12, fontWeight: 600,
         background: themeMode === k ? T.card : "transparent", color: themeMode === k ? T.text : T.textTertiary,
         boxShadow: themeMode === k ? T.cardShadow : "none" }}>{lbl}</button>
      ))}
     </div>
    } />
   {!isDesktop && <SetRow title="On this page button" sub={sectionPillHidden ? 'Hidden: the section jump pill stays off for screenshots' : 'On: the pill under the header jumps between Overview sections'}
    right={<SetSwitch on={!sectionPillHidden} label="On this page button" onClick={() => { setSectionPillHiddenPersist(!sectionPillHidden); Haptics.light(); }} />} />}
   <SetRow title="Background" sub={bgEffective === "ops" ? `Match Ops: ${(bgResolved?.label || "loading your Ops background")}${EMBED === "ops" ? ", light/dark follows Ops too" : ""}` : bgEffective === "default" ? `${brand === "plaid" ? "Plaid" : "Blueprint"} look on graph paper; target in PricePoint, stock line in Markets` : (bgResolved?.label || "")}>
    <BackgroundPicker T={T} value={bgEffective} brand={brand} showOps={isCloud && !isBorrower} onChange={(v) => { saveBgChoice(v); Haptics.light(); }} onBrand={(b) => { saveBrand(b); saveBgChoice("default"); Haptics.light(); }} />
   </SetRow>
   {bgEffective === "default" && <SetRow title="House sketch" sub={bgSketch ? "On: the blueprint house draws over the graph paper" : "Off: plain graph paper"}
    right={<SetSwitch on={bgSketch} label="House sketch" onClick={() => { const next = !bgSketch; setBgSketch(next); try { localStorage.setItem('bp_bg_sketch', next ? '1' : '0'); } catch {} Haptics.light(); }} />} />}
   <SetRow last title="Animated background" sub={bgResolved && bgResolved.kind !== "ribbons" ? "Only moves on the Blueprint default background" : `${bgPaused ? 'Paused' : 'On'}: blueprint house here, target in PricePoint, stock line in Markets`}
    right={<SetSwitch on={!bgPaused} label="Animated background" onClick={() => { const next = !bgPaused; setBgPaused(next); try { localStorage.setItem('bp_bg_paused', next ? '1' : '0'); } catch {} Haptics.light(); }} />} />
 </SetShell>
 {/* Share-link borrowers had no way to see who they're signed in as, sign
     out, or reach their account (export / delete) from inside the shared
     view (2026-10-31). Signing out returns them to the share sign-in screen. */}
 {isBorrower && <SetShell title="Working together">
   <SetRow last title="Live cursors"
    sub={cursorsOn ? "On: you and your loan officer see each other's mouse pointer when you're both in your Blueprint." : "Off: no pointers either way. You still see which field each of you is in."}
    right={<SetSwitch on={cursorsOn} label="Live cursors" onClick={() => { const off = cursorsOn; setMyCursorsOff(off); try { localStorage.setItem('bp_live_cursors_off', off ? '1' : '0'); } catch { /* private mode */ } Haptics.light(); }} />} />
 </SetShell>}
 {isBorrower && <SetShell title="Your account">
   <SetRow title={account.session?.user?.email || borrowerMode.account?.email || "Signed in"} sub="You're signed in with this email. Your loan officer's link only opens for emails on your file." />
   <SetRow last title="Export or delete my account" sub="Opens Blueprint on its own, where My Account has Export my data and Delete my account"
    right={<a href={`${WEB_ORIGIN}/?account=1`} target="_blank" rel="noopener noreferrer" style={{ color: T.blue, fontSize: 13, fontWeight: 600, textDecoration: "none", fontFamily: FONT, whiteSpace: "nowrap" }}>Open</a>} />
   <button onClick={async () => { try { await account.signOut(); } catch { /* still reload */ } window.location.reload(); }}
    style={{ width: "100%", boxSizing: "border-box", padding: 12, marginTop: 8, background: "transparent", border: `1px solid ${T.separator}`, borderRadius: 9999, color: T.red, fontWeight: 600, fontSize: 13, cursor: "pointer", fontFamily: FONT }}>
    Sign out
   </button>
 </SetShell>}
 {!isBorrower && isCloud && activeBorrower?.id && <SetShell title="Live with this client" meta={activeBorrower.name || undefined}>
   <SetRow title="Present my screen"
    sub={presenting
     ? "On: everyone in this file follows your tab, scrolling and tax panel. Turns off the next time you open a file."
     : `Off: ${activeBorrower.name ? activeBorrower.name.split(" ")[0] : "your client"} and your team move around the file on their own and don't follow you. Turn on for a walkthrough (also the Present button in the top bar).`}
    right={<SetSwitch on={presenting} label="Present my screen" onClick={() => { setPresenting(p => !p); Haptics.light(); }} />} />
   <SetRow last title="Live cursors"
    sub={cursorsOn
     ? `On: you and ${activeBorrower.name ? activeBorrower.name.split(" ")[0] : "your client"} see each other's mouse pointer when you're both in this file.`
     : `Off: no pointers either way. Field outlines still show where each of you is.`}
    right={<SetSwitch on={cursorsOn} label="Live cursors" onClick={() => { setLivePref('cursors', !cursorsOn); Haptics.light(); }} />} />
 </SetShell>}
 {/* Loan-officer setup only for a signed-in LO (Christo 2026-10-27): a
     homebuyer saw Chris's contact fields as editable inputs, plus email
     signature and default-fee tools. Everyone else gets the sign-in door. */}
 {!isBorrower && !isCloud && <SetShell title="Loan officers">
    <button onClick={() => rawAuth?.requestLogin?.()}
     style={{ width: "100%", boxSizing: "border-box", padding: 12, marginTop: 8, background: "transparent", border: `1px solid ${T.separator}`, borderRadius: 9999, color: T.textSecondary, fontWeight: 600, fontSize: 13, cursor: "pointer", fontFamily: FONT }}>
     Loan officer? Sign in
    </button>
 </SetShell>}
 {/* Your profile (2026-10-31, Christo: "why a separate signature? It should
     just flow in from Ops"). Name, licensing, contact and signature are read
     from Ops on every sign-in (marketing profile + roster + Signature Studio,
     see the LO-identity effect) and shown here read-only, with one door back
     to Ops. Only what Ops doesn't hold stays editable here. */}
 {!isBorrower && isCloud && <SetShell title="Your profile" meta="From RealStack Ops">
   {[["Name", loanOfficer], ["NMLS", loNmls ? `#${loNmls}` : ""], ["Phone", loPhone], ["Email", loEmail], ["Company", companyName]].map(([l, v]) => (
    <div key={l} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "9px 0", borderBottom: `1px solid ${T.separator}`, fontFamily: FONT }}>
     <span style={{ fontSize: 13, color: T.textSecondary }}>{l}</span>
     <span style={{ fontSize: 13.5, fontWeight: 600, color: v ? T.text : T.textTertiary, textAlign: "right", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{v || "Not set in Ops"}</span>
    </div>
   ))}
   <div style={{ padding: "10px 0 4px" }}>
    <div style={{ fontSize: 13, color: T.textSecondary, fontFamily: FONT, marginBottom: 8 }}>Email signature</div>
    {opsSigState === "ops" && loSigIsHtml ? (
     <div style={{ background: "#fff", border: `1px solid ${T.inputBorder}`, borderRadius: 12, padding: "12px 14px", color: "#171717", overflowX: "auto" }}
      dangerouslySetInnerHTML={{ __html: loSignature }} />
    ) : (
     <div style={{ fontSize: 12.5, color: T.textTertiary, fontFamily: FONT, lineHeight: 1.5 }}>
      {opsSigState === "loading" ? "Loading your signature from Ops…" : "No signature in Ops yet. Worksheet emails sign off with your name, company, NMLS and phone until you build one in Signature Studio."}
     </div>
    )}
   </div>
   <a href={`${OPS_ORIGIN}/#account`} target={EMBED === "ops" ? "_top" : "_blank"} rel="noopener noreferrer"
    style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 10, padding: "8px 14px", borderRadius: 9999, background: `${T.blue}12`, border: `1px solid ${T.blue}30`, color: T.blue, fontSize: 13, fontWeight: 600, fontFamily: FONT, textDecoration: "none" }}>
    <Icon name="edit" size={13} />Edit in Ops
   </a>
 </SetShell>}
 {/* Security and Danger Zone sit ahead of Blueprint settings so they land in the left column
     on wide screens: the fee sheets make Blueprint settings the tallest card,
     and everything after it stacked on the right (Christo 2026-11-20). */}
 <SetShell title="Security & Privacy">
   <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "12px 0", borderBottom: `1px solid ${T.separator}` }}>
    <div>
     <div style={{ fontSize: 14, fontWeight: 600, fontFamily: FONT }}>Privacy Mode</div>
     <div style={{ fontSize: 12, color: T.textTertiary, marginTop: 2 }}>Mask all dollar amounts & sensitive numbers</div>
    </div>
    <button type="button" role="switch" aria-checked={!!privacyMode} aria-label="Privacy mode" onClick={() => { setPrivacyMode(!privacyMode); Haptics.light(); }} style={{ width: 52, height: 30, borderRadius: 15, background: privacyMode ? T.green : T.ringTrack, border: "none", cursor: "pointer", position: "relative", transition: "background 0.3s" }}>
     <div style={{ width: 24, height: 24, borderRadius: "50%", background: "#FFF", position: "absolute", top: 3, left: privacyMode ? 25 : 3, transition: "left 0.3s" }} />
    </button>
   </div>
   <div style={{ padding: "12px 0", borderBottom: `1px solid ${T.separator}` }}>
    <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 8, fontFamily: FONT }}>PIN Lock</div>
    {!pinSet ? (
     <div>
      <div style={{ fontSize: 12, color: T.textTertiary, marginBottom: 8 }}>Set a PIN to auto-lock the app after inactivity</div>
      {!pinSetup ? (
       <button onClick={() => setPinSetup("")} style={{ padding: "10px 20px", background: T.cta || T.blue, border: "none", borderRadius: 10, color: "#fff", fontWeight: 600, fontSize: 13, cursor: "pointer", fontFamily: FONT }}>Set PIN</button>
      ) : (
       <div>
        <input type="password" inputMode="numeric" pattern="[0-9]*" maxLength={6} placeholder={pinConfirm === "" && typeof pinSetup === "string" && pinSetup.length >= 4 ? "Confirm PIN" : "Enter 4-6 digit PIN"} value={typeof pinSetup === "string" && pinSetup.length < 4 ? pinSetup : pinConfirm}
         onChange={e => { const v = e.target.value.replace(/\D/g,"");
          if (typeof pinSetup === "string" && pinSetup.length < 4) setPinSetup(v);
          else if (typeof pinSetup === "string" && pinSetup.length >= 4 && pinConfirm.length < 6) setPinConfirm(v);
         }}
         onKeyDown={e => { if (e.key === "Enter" && typeof pinSetup === "string" && pinSetup.length >= 4 && pinConfirm.length >= 4) handleSetPin(); }}
         style={{ width: "100%", boxSizing: "border-box", textAlign: "center", fontSize: 22, letterSpacing: 8, background: T.inputBg, border: `1px solid ${T.separator}`, borderRadius: 12, padding: "10px", color: T.text, outline: "none", fontFamily: FONT, marginBottom: 8 }} autoFocus />
        {typeof pinSetup === "string" && pinSetup.length >= 4 && <div style={{ fontSize: 11, color: T.blue, marginBottom: 6 }}>Now confirm your PIN</div>}
        {pinError && <div style={{ fontSize: 12, color: T.red, marginBottom: 6 }}>{pinError}</div>}
        <div style={{ display: "flex", gap: 8 }}>
         <button onClick={() => { setPinSetup(false); setPinConfirm(""); setPinError(""); }} style={{ flex: 1, padding: 10, background: T.pillBg, border: `1px solid ${T.separator}`, borderRadius: 10, color: T.textSecondary, fontWeight: 600, fontSize: 13, cursor: "pointer", fontFamily: FONT }}>Cancel</button>
         <button onClick={handleSetPin} disabled={!(typeof pinSetup === "string" && pinSetup.length >= 4 && pinConfirm.length >= 4)} style={{ flex: 1, padding: 10, background: T.cta || T.blue, border: "none", borderRadius: 10, color: "#fff", fontWeight: 600, fontSize: 13, cursor: "pointer", fontFamily: FONT, opacity: typeof pinSetup === "string" && pinSetup.length >= 4 && pinConfirm.length >= 4 ? 1 : 0.5 }}>Confirm</button>
        </div>
       </div>
      )}
     </div>
    ) : (
     <div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
       <div style={{ width: 10, height: 10, borderRadius: "50%", background: T.green }} />
       <span style={{ fontSize: 13, color: T.green, fontWeight: 600 }}>PIN active: auto-locks after {autoLockMin} min</span>
      </div>
      <div style={{ display: "flex", gap: 8 }}>
       {[2,5,10].map(m => (
        <button key={m} onClick={async () => { setAutoLockMin(m); try { await LS.set("sec:autolock", String(m)); } catch(e) {} }} style={{ flex: 1, padding: "8px 0", background: autoLockMin === m ? `${T.blue}22` : T.pillBg, border: autoLockMin === m ? `2px solid ${T.blue}` : `1px solid ${T.separator}`, borderRadius: 10, color: autoLockMin === m ? T.blue : T.textSecondary, fontWeight: 600, fontSize: 12, cursor: "pointer", fontFamily: FONT }}>{m} min</button>
       ))}
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
       <button onClick={() => setIsLocked(true)} style={{ flex: 1, padding: 10, background: T.pillBg, border: `1px solid ${T.separator}`, borderRadius: 10, color: T.textSecondary, fontWeight: 600, fontSize: 13, cursor: "pointer", fontFamily: FONT }}>Lock Now</button>
       <button onClick={handleRemovePin} style={{ flex: 1, padding: 10, background: `${T.red}15`, border: `1px solid ${T.red}33`, borderRadius: 10, color: T.red, fontWeight: 600, fontSize: 13, cursor: "pointer", fontFamily: FONT }}>Remove PIN</button>
      </div>
     </div>
    )}
   </div>
   <div style={{ padding: "12px 0", borderBottom: `1px solid ${T.separator}` }}>
    {/* Real links to the published policies (QA 2026-10-27): the inline
        copy here was a stale Feb-2026 policy ("no accounts", "FRED") that
        contradicted /privacy. */}
    {[["Privacy Policy", "/privacy.html"], ["Terms of Service", "/terms.html"]].map(([label, path]) => (
     <a key={path} href={`${WEB_ORIGIN}${path}`} target="_blank" rel="noopener noreferrer"
      style={{ display: "flex", justifyContent: "space-between", alignItems: "center", minHeight: 36, color: T.text, textDecoration: "none" }}>
      <span style={{ fontSize: 14, fontWeight: 600, fontFamily: FONT }}>{label}</span>
      <span aria-hidden="true" style={{ fontSize: 18, color: T.textTertiary }}>›</span>
     </a>
    ))}
   </div>
   <div style={{ padding: "12px 0" }}>
    {/* The intro tour is gone (2026-10-01); this turns on the step-by-step
        Guided mode instead, which is the walkthrough that stays current. */}
    <div style={{ fontSize: 14, fontWeight: 600, marginBottom: 4, fontFamily: FONT }}>Guided walkthrough</div>
    <div style={{ fontSize: 12, color: T.textTertiary, marginBottom: 10 }}>Step through the Blueprint one field at a time</div>
    <button onClick={() => saveSkillLevel("guided")} style={{ width: "100%", padding: 14, background: `${T.blue}12`, border: `1px solid ${T.blue}33`, borderRadius: 12, color: T.blue, fontWeight: 700, fontSize: 14, cursor: "pointer", fontFamily: FONT }}>{skillLevel === "guided" ? "Guided mode is on" : "Turn on Guided mode"}</button>
   </div>
 </SetShell>
 {/* Danger Zone — its own red-banner card so destructive controls never
     sit inside an ordinary settings list. */}
 <SetShell title="Danger Zone" tone="danger">
   <div style={{ padding: "12px 0 0" }}>
    {/* Delete this client — cloud LO view only. Cascades to all the client's
        blueprints on the server. Two-step confirm; irreversible. (2026-07-08) */}
    {scenariosAreCloud && activeBorrower && (
     <div style={{ marginBottom: 12, padding: 12, background: `${T.red}0a`, border: `1px solid ${T.red}22`, borderRadius: 12 }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: T.text, fontFamily: FONT, marginBottom: 2 }}>Delete this client</div>
      <div style={{ fontSize: 12, color: T.textTertiary, marginBottom: 10, lineHeight: 1.5, fontFamily: FONT }}>
       Permanently delete <strong style={{ color: T.text }}>{activeBorrower.name}</strong> and all {borrowerScenarios.length} blueprint{borrowerScenarios.length === 1 ? "" : "s"}. This can't be undone.
      </div>
      {deleteClientStep === 0 ? (
       <button onClick={() => setDeleteClientStep(1)} style={{ width: "100%", padding: 12, background: `${T.red}12`, border: `1px solid ${T.red}33`, borderRadius: 10, color: T.red, fontWeight: 700, fontSize: 13, cursor: "pointer", fontFamily: FONT }}>Delete Client</button>
      ) : (
       <div style={{ display: "flex", gap: 8 }}>
        <button disabled={deletingClient} onClick={() => setDeleteClientStep(0)} style={{ flex: 1, padding: 12, background: "transparent", border: `1px solid ${T.separator}`, borderRadius: 10, color: T.textSecondary, fontWeight: 600, fontSize: 13, cursor: "pointer", fontFamily: FONT }}>Cancel</button>
        <button disabled={deletingClient} onClick={handleDeleteClient} style={{ flex: 2, padding: 12, background: T.red, border: "none", borderRadius: 10, color: "#fff", fontWeight: 700, fontSize: 13, cursor: deletingClient ? "default" : "pointer", opacity: deletingClient ? 0.6 : 1, fontFamily: FONT, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{deletingClient ? "Deleting…" : `Yes, delete ${activeBorrower.name}`}</button>
       </div>
      )}
     </div>
    )}
    <div style={{ fontSize: 12, color: T.textTertiary, marginBottom: 10 }}>Wipe this device's local scenarios, borrower data, and preferences</div>
    <button onClick={() => { setShowClearConfirm(true); setClearStep(0); }} style={{ width: "100%", padding: 14, background: `${T.red}12`, border: `1px solid ${T.red}33`, borderRadius: 12, color: T.red, fontWeight: 700, fontSize: 14, cursor: "pointer", fontFamily: FONT }}> Clear All Data</button>
   </div>
 </SetShell>
 {/* The browser's own column balancing put Danger Zone on top of the right
     column, so the break is forced here whenever two columns fit
     (.bp-set-colbreak, a container query in index.css). */}
 {!isBorrower && isCloud && <div className="bp-set-colbreak"><SetShell title="Blueprint settings" meta="Not in Ops">
   {/* Each LO's own 1003 portal — where every "Get Pre-Approved" button sends
       borrowers. Blank hides those buttons entirely (better no CTA than the
       wrong LO's application). */}
   <Inp label="Application (1003) link" value={applyUrl} onChange={setApplyUrl} prefix="" type="text" placeholder="https://…my1003app.com/…/register" />
   <Inp label="Company NMLS" value={companyNmls} onChange={setCompanyNmls} prefix="" type="text" />
   <SetSub title="Default fees" />
   <FeeDefaultsEditor T={T} isDesktop={isDesktop} store={feeDefaults} onChange={saveFeeSheet} synced={feeDefaultsSync === "account"}
    scenarioType={isRefi ? "refi" : "purchase"}
    onApply={applyFeeSheet}
    onUseScenario={(type) => saveFeeSheet(type, sheetFromScenario(type, currentFeeState()))} />
 </SetShell></div>}
 {/* Settings ▸ Modules section removed (2026-06-02, Christo): it duplicated the
     Quick Start module toggles (same isRefi/ownsProperties/hasSellProperty/
     showInvestor/showRentVsBuy state). Quick Start is the single source of truth. */}
 {/* Settings ▸ Integrations section hidden (2026-06-02, Christo): read-only,
     admin-managed; nothing actionable for the user. FRED/Freddie Mac rate
     attribution lives in the footer blurb if needed. */}
 {/* Loan Settings section removed (Christo 2026-07-05) — coeDays/sellerTaxBasis
     state remains for saved scenarios; the closing-date picker on the Costs tab
     supersedes COE Days as the user-facing control. */}
 <Card style={{ background: T.pillBg, marginTop: 8 }}>
  <div style={{ fontFamily: MONO, fontSize: 10, fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.15em", color: T.textTertiary, marginBottom: 6 }}>Powered by RealStack</div>
  <div style={{ fontSize: 13, color: T.textSecondary, lineHeight: 1.6 }}>Mortgage Blueprint v5: 13 modules, Investor analysis, Rent vs Buy, 50-state property tax rates + 153 CA city rates, Federal + state brackets, 5-pillar qualification engine, PIN lock + full privacy masking + input validation.</div>
 </Card>
 {realtorPartner && (
  <SetShell title="Realtor Partner Link">
    <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
     {realtorPartner.photo ? (
      <img src={realtorPartner.photo} alt={realtorPartner.name} style={{ width: 36, height: 36, borderRadius: 18, objectFit: "cover" }} />
     ) : (
      <div style={{ width: 36, height: 36, borderRadius: 18, background: `${T.blue}18`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 16, fontWeight: 700, color: T.blue }}>
       {realtorPartner.name.split(" ").map(n => n[0]).join("")}
      </div>
     )}
     <div>
      <div style={{ fontSize: 14, fontWeight: 700, color: T.text }}>{realtorPartner.name}</div>
      <div style={{ fontSize: 11, color: T.textTertiary }}>{realtorPartner.title}{realtorPartner.brokerage ? ` · ${realtorPartner.brokerage}` : ""}{realtorPartner.dre ? ` · DRE #${realtorPartner.dre}` : ""}</div>
     </div>
    </div>
    <div style={{ fontSize: 12, color: T.textTertiary, lineHeight: 1.5 }}>This app was shared via <strong>{realtorPartner.name}</strong>'s partner link. Source tracking is active. All pre-approval clicks attribute to <strong>{realtorPartnerSlug}</strong>.</div>
  </SetShell>
 )}
 </div>
 </div>
</>)}
   </div>
   </ReadOnlyContext.Provider>
   )}
   </>}
   {/* ═══════════════════════════════════════════ */}
   {/* PRICEPOINT MODE */}
   {/* ═══════════════════════════════════════════ */}
   {/* PricePoint's top bar on desktop (Chris 2026-12-02): the same strip as
       Blueprint's, navy in light mode and as tall as the sidebar corner
       beside it, so switching apps (or splitting the window) keeps one bar
       across the top. PricePoint fills it through the slot: wordmark, bell,
       then level / wins / hits / XP where Blueprint has its numbers. */}
   {appMode === "pricepoint" && isDesktop && <>
    <div id="pp-topbar" style={{ position: "fixed", top: 0, left: sidebarCollapsed ? 56 : sidebarWidth, right: splitMode && splitApp ? `${100 - splitRatio}vw` : 0, height: 96, boxSizing: "border-box", zIndex: 50,
      background: navyChrome ? "#0B2545" : darkMode ? "rgba(5,5,5,0.92)" : "#FFFFFF",
      ...(navyChrome ? {} : { backdropFilter: "blur(20px) saturate(180%)", WebkitBackdropFilter: "blur(20px) saturate(180%)" }),
      borderBottom: `1px solid ${navyChrome ? "rgba(255,255,255,0.14)" : T.separator}`, transition: "left 0.2s" }} />
    <div style={{ height: 96 }} />
   </>}
   {appMode === "pricepoint" && (
    <div onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
    <Suspense fallback={<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '60vh', color: T.textDim, fontSize: 13 }}>Loading PricePoint...</div>}>
    <PricePoint
     T={T}
     isDesktop={isDesktop}
     topBarSlotId={isDesktop ? "pp-topbar" : null}
     navyBar={navyChrome}
     FONT={FONT}
     realtorPartner={realtorPartner}
     appMode={null}
     setAppMode={null}
     sidebarTab={ppSidebarTab}
     sidebarTabKey={ppSidebarTabCounter}
     onTabChange={setPpCurrentTab}
     onRunNumbers={addHomeFromPricePoint}
     onBackToBlueprint={() => setAppMode("blueprint")}
     onOpenMarkets={() => setAppMode("markets")}
     homeZip={propertyZip}
     soldPreset={ppSoldPreset}
    />
    </Suspense>
    </div>
   )}
   {/* ═══════════════════════════════════════════ */}
   {/* MARKETS MODE */}
   {/* ═══════════════════════════════════════════ */}
   {appMode === "markets" && (
    <div onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
    <Suspense fallback={<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '60vh', color: T.textDim, fontSize: 13 }}>Loading Markets...</div>}>
    <Markets
     T={T}
     isDesktop={isDesktop}
     FONT={FONT}
     appMode={null}
     setAppMode={null}
     onBackToBlueprint={() => setAppMode("blueprint")}
    />
    </Suspense>
    </div>
   )}
   {/* Drag the sidebar's right edge to resize it; double-click resets. */}
   {isDesktop && !sidebarCollapsed && (
    <div className="bp-sb-resize" role="separator" aria-orientation="vertical" aria-label="Resize sidebar" tabIndex={0}
     aria-valuenow={sidebarWidth} title="Drag to resize. Double-click to reset."
     onPointerDown={startSidebarResize} onKeyDown={nudgeSidebarWidth}
     onDoubleClick={() => { setSidebarWidth(SIDEBAR_W); saveSidebarWidth(SIDEBAR_W); }}
     style={{ position: "fixed", top: 0, bottom: 0, left: sidebarWidth - 4, width: 8, zIndex: 901, cursor: "col-resize", touchAction: "none", "--bp-sb-line": T.blue }} />
   )}
   {/* FloatingNextBar removed — replaced by TabProgressUnderline */}

   {/* ═══════════════════════════════════════════ */}
   {/* SPLIT-SCREEN MODE (desktop only) */}
   {/* ═══════════════════════════════════════════ */}
   {/* ═══ SPLIT-SCREEN: Right-side panel (desktop only) ═══ */}
   {splitMode && isDesktop && splitApp && (() => {
    const sidebarW = appMode === "blueprint" ? (sidebarCollapsed ? 56 : sidebarWidth) : 180;
    const splitW = `${100 - splitRatio}vw`;
    const splitLeft = `${splitRatio}vw`;

    const renderSplitPane = (mode) => {
     if (mode === "pricepoint") return (
      <Suspense fallback={<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: T.textDim, fontSize: 13 }}>Loading...</div>}>
      <PricePoint
       T={T}
       isDesktop={false}
       fill
       topBarSlotId="pp-topbar-split"
       navyBar={navyChrome}
       FONT={FONT}
       realtorPartner={realtorPartner}
       appMode={null}
       setAppMode={null}
       onRunNumbers={addHomeFromPricePoint}
       onBackToBlueprint={() => { closeSplit(); setAppMode("blueprint"); }}
       onOpenMarkets={() => { closeSplit(); setAppMode("markets"); }}
      />
      </Suspense>
     );
     if (mode === "blueprint2") return paneSrc ? (
      <iframe key={paneSrc} src={paneSrc} title="Second Blueprint"
       style={{ position: "absolute", top: 41, left: 0, right: 0, bottom: 0, width: "100%", height: "calc(100% - 41px)", border: "none", background: "transparent" }} />
     ) : null;
     if (mode === "markets") return (
      <Suspense fallback={<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: T.textDim, fontSize: 13 }}>Loading...</div>}>
      <Markets
       T={T}
       isDesktop={false}
       FONT={FONT}
       appMode={null}
       setAppMode={null}
       onBackToBlueprint={() => { closeSplit(); setAppMode("blueprint"); }}
      />
      </Suspense>
     );
     return null;
    };

    return (
     <>
      {/* Divider — draggable */}
      <div ref={splitContainerRef} className="split-divider"
       onMouseDown={onSplitDragStart} onTouchStart={onSplitDragStart}
       style={{ position: "fixed", top: 0, bottom: 0, left: `calc(${splitRatio}vw)`, width: 6, zIndex: 20 }} />
      {/* Right Pane — secondary mode */}
      {/* The outer frame carries a transform so position:fixed children (the
          PricePoint / Markets bottom tab bar) anchor to THIS pane, not the
          window, and don't stretch under the Blueprint side (Christo
          2026-10-01). It doesn't scroll; the inner div does, so the bar stays
          pinned to the pane's bottom edge. */}
      <div style={{ position: "fixed", top: 0, bottom: 0, right: 0, left: `calc(${splitRatio}vw + 6px)`, background: T.bg, zIndex: 15, overflow: "hidden", borderLeft: `1px solid ${T.separator}`, transform: "translateZ(0)" }}>
       <div style={{ position: "absolute", inset: 0, overflow: "auto" }}>
       {/* Pane header: navy in light mode like the top bar it sits beside
           (Chris 2026-12-02). PricePoint's is the full bar, exactly as tall as
           the one on the left, filled through the slot; the others keep the
           one-line strip. */}
       {splitApp === "pricepoint" ? (
        <div style={{ position: "sticky", top: 0, zIndex: 10, height: appMode === "blueprint" ? "var(--bp-header-h, 96px)" : 96, boxSizing: "border-box",
          background: navyChrome ? "#0B2545" : T.headerBg, ...(navyChrome ? {} : { backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)" }),
          borderBottom: `1px solid ${navyChrome ? "rgba(255,255,255,0.14)" : T.separator}` }}>
         <div id="pp-topbar-split" style={{ height: "100%" }} />
         <button aria-label="Close split view" onClick={closeSplit} style={{ position: "absolute", top: 8, right: 10, background: "none", border: "none", cursor: "pointer", color: navyChrome ? "rgba(255,255,255,0.8)" : T.textTertiary, padding: 4, display: "flex" }}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
         </button>
        </div>
       ) : (
       <div style={{ padding: "8px 12px", borderBottom: `1px solid ${navyChrome ? "rgba(255,255,255,0.14)" : T.separator}`, display: "flex", justifyContent: "space-between", alignItems: "center", background: navyChrome ? "#0B2545" : T.headerBg, ...(navyChrome ? {} : { backdropFilter: "blur(20px)", WebkitBackdropFilter: "blur(20px)" }), color: navyChrome ? "#fff" : T.text, position: "sticky", top: 0, zIndex: 10 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
         <Icon name={splitApp === "markets" ? "trending-up" : "settings"} size={14} />
         <span style={{ fontSize: 13, fontWeight: 700 }}>{splitApp === "markets" ? "Markets" : "Second Blueprint"}</span>
         {splitApp === "blueprint2" && paneSameScenario && (
          <span role="status" style={{ marginLeft: 6, fontSize: 11, fontWeight: 600, color: navyChrome ? "#FFC978" : T.orange, background: navyChrome ? "rgba(255,201,120,0.14)" : `${T.orange}18`, border: `1px solid ${navyChrome ? "rgba(255,201,120,0.4)" : `${T.orange}40`}`, borderRadius: 9999, padding: "2px 9px" }}>
           Same scenario as the left side: switch one so edits don't overwrite each other
          </span>
         )}
        </div>
        <button aria-label="Close split view" onClick={closeSplit} style={{ background: "none", border: "none", cursor: "pointer", color: navyChrome ? "rgba(255,255,255,0.8)" : T.textTertiary, padding: 4, display: "flex" }}>
         <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
       </div>
       )}
       {renderSplitPane(splitApp)}
       </div>
      </div>
     </>
    );
   })()}
  </div>{/* end main content wrapper */}
  </div>
  </SharedOpenContext.Provider>
  </WorkspaceProvider>
 );
}
