/**
 * LoPipelinePanel — a signed-in LO's live loan pipeline, inside Blueprint.
 *
 * Data: GET {API_BASE}/api/pipeline-data?_route=my-pipeline via authFetch
 * (fetchMyPipeline in src/api.js). The Ops server filters to the
 * AUTHENTICATED LO's own loans — nothing another LO owns can appear here.
 *
 * v2 (2026-07-17): rows are classified Live vs Leads (server `class` field:
 * "live" | "funded" | "lead"; leads arrive in a separate `leads` array).
 * Segmented filter pills All | Live | Leads + borrower-name search. Rows
 * whose borrower email matched a Blueprint client (`bpClientId`) get a
 * "Blueprint" pill that opens that client in-app via onOpenClient.
 * Backward-compatible: against an older Ops deploy (no `class`/`leads`)
 * every loan is treated as live and no leads/links render.
 *
 * Sort (2026-12-01): "Stage" groups by milestone (the default); "Recent" is
 * one list, Blueprints opened or edited most recently on top. The pick sticks
 * (localStorage `bp_pipeline_sort`).
 *
 * Filter pills (Chris 2026-12-31): Everyone | Live | Pre-Approved |
 * Applications | Funded | Flyers on one row under the title block. The title
 * block's cells still filter too; both read the same `filter`.
 *
 * Signed in | Not yet (Chris 2026-12-31): a second switch that narrows
 * whichever stage is picked to clients who have, or have not, signed in to
 * their Blueprint. Only rows with a Blueprint are in either. Not yet lists the
 * people who were emailed it first. Ops works it out (`signIns` on the answer);
 * without it the switch is not drawn.
 *
 * Flyers (2026-12-01): the last pill lists the book's flyers that have a
 * property link (Ops Marketing tab). They live here and not in the sidebar
 * (Christo 2026-12-01). A row opens what someone who scans the flyer sees and
 * shows how many phones scanned it and how many became leads. Flyers are not loans, so they are
 * kept out of All.
 *
 * Layout (Grange): glass stat tiles (chrome) up top — Live / Pre-Approved /
 * Leads / Funded YTD, the same stages and names as the sidebar badges
 * (lib/clientStage.js, Chris 2026-12-03) — then a SOLID T.card list (dense data
 * stays solid) grouped by milestone. FONT for names + figures (tabular-nums
 * is global), MONO only for the uppercase micro-labels. Pill radius 9999,
 * shared Icon, no emojis.
 */
import React, { useState, useEffect, useCallback, useRef } from "react";
import { FONT, MONO } from "../lib/fonts.js";
import Icon from "../Icon.jsx";
import { fetchMyPipeline, fetchMyFlyers, lastMyPipeline, lastMyFlyers, pipelineImported } from "../api.js";
import { clientStage, STAGES } from "../lib/clientStage.js";
import { matchesWords } from "../lib/clientSearch.js";
import { readPipelineSort, writePipelineSort, splitByRecent, flyerKind, filterFlyers, flyerLeadsLabel, flyerScansLabel, matchClients, JOURNEY, journeyStep, daysUntil, runwayItems, runwayLanes, runwaySpan, runwayTicks, readRunwayRange, writeRunwayRange, RUNWAY_MAX, signInState, splitByInvite } from "../lib/pipelineView.js";
import { useWidth } from "../lib/useWidth.js";
import { CountUp, useShown } from "./Motion.jsx";
import PipelineImportModal from "./PipelineImportModal.jsx";

// Milestone group order — mirrors the server's MY_PIPELINE_MILESTONES labels.
const MILESTONE_ORDER = [
  "Loan Setup", "Disclosures Out", "In Underwriting", "Conditions",
  "Clear to Close", "Docs & Signing", "Funded", "In Process",
];

// Lead-stage group order — mirrors MY_PIPELINE_LEAD_MILESTONES on the server.
const LEAD_MILESTONE_ORDER = ["Application", "Qualification", "Pre-Approved", "Leads"];

const LEAD_STATUSES = new Set(["APPLICATION_INTAKE", "QUALIFICATION", "PREAPPROVED"]);

function statusColor(status, T) {
  const s = String(status || "").toUpperCase();
  if (s === "PREAPPROVED") return STAGES.pre_approved.color; // teal, the sidebar badge's (Chris 2026-12-03)
  if (LEAD_STATUSES.has(s)) return T.purple; // leads — distinct from loan blues; green stays funded/CTC-only
  if (s.includes("FUNDED") || s.includes("COMMISSION") || s.includes("BROKER_CHECK") || s.includes("CLEAR_TO_CLOSE")) return T.green;
  if (s.includes("CONDITION")) return T.orange;
  if (s.includes("SUSPEND") || s.includes("ADVERSE") || s.includes("DENIED") || s.includes("WITHDRAWN")) return T.red;
  return T.accent; // in-process default
}

function shortStatus(status) {
  const MAP = {
    LOAN_SETUP: "Setup", DISCLOSURE_SENT: "Disclosed",
    UNDERWRITING_SUBMITTED: "In UW", RE_SUBMITTAL: "Resubmitted",
    APPROVED_WITH_CONDITION: "Conditions", CLEAR_TO_CLOSE: "CTC",
    DOCS_OUT: "Docs Out", DOCS_SIGNED: "Docs Signed",
    LOAN_FUNDED: "Funded", BROKER_CHECK_RECEIVED: "Funded",
    COMMISSION_PAID: "Funded",
    APPLICATION_INTAKE: "Application", QUALIFICATION: "Qualifying",
    PREAPPROVED: "Pre-Approved",
  };
  return MAP[status] || String(status || "").replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) || "—";
}

function fmtMoney(n) {
  if (!Number.isFinite(Number(n)) || !n) return "—";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(Number(n));
}

function fmtVolume(n) {
  const v = Number(n) || 0;
  if (v >= 999500) return `$${(v / 1e6).toFixed(v >= 1e7 ? 0 : 1)}M`;
  if (v >= 1e3) return `$${Math.round(v / 1e3)}K`;
  return `$${v}`;
}

function fmtRate(r) {
  const n = Number(r);
  if (!Number.isFinite(n) || n <= 0) return "—";
  const pctVal = n <= 1 ? n * 100 : n; // tolerate decimal (0.06125) or percent (6.125) forms
  return `${pctVal.toFixed(3).replace(/0+$/, "").replace(/\.$/, "")}%`;
}

// Date-only strings parse as UTC and can display a day early — pin to local noon.
// "2h ago" / "3d ago" for the last Blueprint touch.
function touchAgo(ms) {
  const mins = Math.max(0, Math.round((Date.now() - ms) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.round(hrs / 24);
  return days < 30 ? `${days}d ago` : `${Math.round(days / 30)}mo ago`;
}

function fmtDate(s) {
  if (!s) return "—";
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T12:00:00` : s;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// "today" / "in 1 day" / "in 20 days" for a closing date.
function daysOut(d) {
  return d <= 0 ? "today" : `in ${d} ${d === 1 ? "day" : "days"}`;
}

// The closing runway's geometry: how far it looks ahead, and its labels' size.
const CHIP_W = 176;
const CHIP_H = 40;
const LANE_H = 48;
const STEM = 10;
const RANGE_LABEL = { auto: "Auto", 30: "30 days", 60: "60 days" };

function agoLabel(ts) {
  if (!ts) return "";
  const mins = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (mins < 1) return "updated just now";
  if (mins < 60) return `updated ${mins}m ago`;
  const hrs = Math.round(mins / 60);
  return `updated ${hrs}h ago`;
}

// One file in the ledger. Memoized: a book runs to hundreds of rows, and typing
// in the search or a refresh should redraw only the rows that changed.
const PipelineRow = React.memo(function PipelineRow({ l, T, bpId, ago, signNote, onOpen, onImport }) {
  const sc = statusColor(l.status, T);
  const st = clientStage({ ...l, class: l.class || "live" });
  const isLead = (l.class || "live") === "lead";
  const step = journeyStep(l.status);
  const loanBits = [l.loanType || null, l.rate ? fmtRate(l.rate) : null, l.lender || null].filter(Boolean);
  const amount = l.loanAmount ? fmtMoney(l.loanAmount) : null;
  const dateStr = isLead ? l.created : l.estClosing;
  const days = st === "live" ? daysUntil(l.estClosing) : null;
  const initials = String(l.borrower || "").trim().split(/\s+/).filter(Boolean).map((w) => w[0]).filter((_, k, a) => k === 0 || k === a.length - 1).join("").toUpperCase();
  return (
    <div className="bp-pl-row bp-pl-grid" style={{ "--c": sc }}>
      <div className="bp-pl-who">
        <span className="bp-pl-av">{initials || "?"}</span>
        <div style={{ minWidth: 0 }}>
          <div className="bp-pl-nm">{l.borrower || "—"}</div>
          <div className="bp-pl-sub">
            <span className="w">{amount || "No amount yet"}</span>
            <span className="n">{[l.loanType || null, amount, l.rate ? fmtRate(l.rate) : null, l.lender || null].filter(Boolean).join(" · ") || "—"}</span>
          </div>
        </div>
      </div>
      <div className="bp-pl-ln">{loanBits.join(" · ") || "—"}</div>
      <div className="bp-pl-jw">
        {step == null ? (
          <span className="bp-pl-st">{shortStatus(l.status)}</span>
        ) : (
          <>
            <div className="bp-pl-jr" role="img" aria-label={`${JOURNEY[step]}, step ${step + 1} of ${JOURNEY.length}`}>
              {JOURNEY.map((name, k) => <i key={name} className={`${k <= step ? "on" : ""}${k === step ? " cur" : ""}${k === 3 ? " gap" : ""}`} />)}
            </div>
            <div className="bp-pl-jl"><b>{shortStatus(l.status)}</b><span>{step + 1} of {JOURNEY.length}</span></div>
          </>
        )}
      </div>
      <div className="bp-pl-bp">
        {!bpId && onImport && (
          <button className="bp-pl-btn dash" onClick={() => onImport(l)} title={`Import ${l.borrower || "this file"} from Arive into Blueprint`}>
            <Icon name="download" size={11} /> Import
          </button>
        )}
        {bpId && onOpen && (
          <button className="bp-pl-btn" onClick={() => onOpen({ borrowerId: bpId, borrowerName: l.borrower || "" })} title={`Open ${l.borrower || "this client"} in Blueprint`}>
            <Icon name="external-link" size={11} /> Blueprint
          </button>
        )}
        {(signNote || ago) && <span className="bp-pl-ago">{signNote || ago}</span>}
      </div>
      <div className="bp-pl-dt" title={isLead ? "Lead received" : st === "funded" ? "Closing date" : "Estimated closing"}>
        <b style={dateStr ? undefined : { color: T.textTertiary }}>{fmtDate(dateStr)}</b>
        {isLead && dateStr ? <small>received</small>
          : st === "funded" ? <small>funded</small>
          : days != null ? <small className={days <= 21 ? "soon" : ""}>{days < 0 ? "date passed" : daysOut(days)}</small> : null}
      </div>
    </div>
  );
});

// Rows drawn with the first frame (more than a screen), then a batch at a time.
const FIRST_ROWS = 30;
const MORE_ROWS = 80;

export default function LoPipelinePanel({ T, FONT: FONT_PROP, auth, isDesktop, onOpenClient, onOpenFlyer, importCtx, blueprintTouch = {}, clients = [] }) {
  const font = FONT_PROP || FONT;
  // The tab opens on the last pipeline this page or device has, and a newer one
  // is fetched behind it (Chris 2026-12-31). A full wait only with no copy.
  const [first] = useState(lastMyPipeline);
  const [data, setData] = useState(first?.res || null);
  const [loading, setLoading] = useState(!first?.fresh);
  const [error, setError] = useState(null); // { kind: 'auth' | 'network', message }
  const [fetchedAt, setFetchedAt] = useState(first?.at || null);
  const [filter, setFilter] = useState("all"); // 'all' | 'live' | 'pre' | 'leads' | 'funded' | 'flyers'
  const [signed, setSigned] = useState(null); // null | 'in' | 'not'
  const [sort, setSort] = useState(() => readPipelineSort()); // 'stage' | 'recent'
  const [runRange, setRunRange] = useState(() => readRunwayRange()); // 'auto' | '30' | '60'
  const [flyers, setFlyers] = useState(lastMyFlyers);
  const [rowCap, setRowCap] = useState(FIRST_ROWS);
  const [query, setQuery] = useState("");
  // Import-from-Arive (2026-07-18): the row currently in the import modal, and
  // rowId → Blueprint client id for rows imported this session (flips the
  // Import pill to the normal Blueprint pill without waiting for a refetch).
  const [importRow, setImportRow] = useState(null);
  const [importedIds, setImportedIds] = useState({});
  const [, setTick] = useState(0); // re-render so "updated Xm ago" stays honest
  const mounted = useRef(true);
  const [rootRef, rootW] = useWidth();
  const [setTbEl, tbShown, tbFresh] = useShown("pipeline-title-block");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchMyPipeline();
      if (!mounted.current) return;
      setData(res);
      setFetchedAt(Date.now());
    } catch (e) {
      if (!mounted.current) return;
      const msg = String(e?.message || "");
      // authFetch clears bp_token and throws these on 401 / missing token —
      // same signals the borrowers/scenarios calls surface for re-auth.
      const isAuth = msg.includes("Session expired") || msg.includes("Not authenticated");
      setError({ kind: isAuth ? "auth" : "network", message: msg });
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    if (!first?.fresh) load();
    // Flyers are their own request and never fail the pipeline (a miss = none).
    fetchMyFlyers().then((f) => { if (mounted.current) setFlyers(f); });
    const t = setInterval(() => setTick((n) => n + 1), 30000);
    return () => { mounted.current = false; clearInterval(t); };
  }, [load, first]);

  // The rest of a long book follows the first screen in small batches, so the
  // tap is answered before hundreds of rows are built.
  const rowTotal = (data?.loans?.length || 0) + (data?.leads?.length || 0);
  useEffect(() => {
    if (rowCap >= rowTotal) return undefined;
    const t = setTimeout(() => setRowCap((n) => n + MORE_ROWS), 30);
    return () => clearTimeout(t);
  }, [rowCap, rowTotal]);

  // One handler for every row, so a row is not redrawn because the page was.
  const openRef = useRef(onOpenClient);
  openRef.current = onOpenClient;
  const openRow = useCallback((entry) => openRef.current?.(entry), []);

  const loans = data?.loans || [];
  // Older deployed Ops has no `leads` array / `class` field — degrade to
  // live-only (missing class counts as "live", leads simply absent).
  const leads = Array.isArray(data?.leads) ? data.leads : [];
  // One stage per row, the sidebar badge's rule (lib/clientStage.js): Live,
  // Pre-Approved, Lead (Application / Qualification), Funded.
  const stageOf = (l) => clientStage({ ...l, class: l.class || "live" });
  const countOf = (st) => [...loans, ...leads].filter((l) => stageOf(l) === st).length;
  const signOf = (l) => signInState(l, l.bpClientId || importedIds[l.id]);
  const liveCount = countOf("live");
  const preCount = countOf("pre_approved");
  const leadCount = countOf("lead");
  const fundedCount = countOf("funded");
  const PILL_STAGE = { live: "live", pre: "pre_approved", leads: "lead", funded: "funded" };

  const q = query.trim().toLowerCase();
  const matches = (l) => !q || matchesWords(q, l.borrower);
  // The Flyers pill only exists while the book has flyers; without it, All.
  const view = filter === "flyers" && flyers.length === 0 ? "all" : filter;
  const onFlyers = view === "flyers";
  const inStage = (l, key) => key === "all" || stageOf(l) === PILL_STAGE[key];
  const signOn = data?.signIns && !onFlyers ? signed : null;
  const inView = (l) => !onFlyers && matches(l) && inStage(l, view) && (!signOn || signOf(l) === signOn);
  // What a tap would show: a stage pill counts under the switch, the switch
  // counts inside the stage.
  const pillCount = (key) => [...loans, ...leads].filter((l) => inStage(l, key) && (!signOn || signOf(l) === signOn)).length;
  const signCount = (key) => [...loans, ...leads].filter((l) => inStage(l, view) && signOf(l) === key).length;
  const visibleLoans = loans.filter(inView);
  const visibleLeads = leads.filter(inView);
  const visibleFlyers = onFlyers ? filterFlyers(flyers, query) : [];

  // Most recently touched first inside each milestone (Christo 2026-09-24):
  // a row whose Blueprint anyone edited or opened (blueprintTouch, from the
  // recent-scenarios feed) floats up by that time; untouched rows keep the
  // server order below them.
  const touchedAt = (l) => {
    const id = l.bpClientId || importedIds[l.id] || null;
    return id ? (blueprintTouch[id] || 0) : 0;
  };
  const byTouch = (list) => list
    .map((l, i) => [l, touchedAt(l), i])
    .sort((a, b) => (b[1] - a[1]) || (a[2] - b[2]))
    .map((x) => x[0]);
  // Group by milestone, in pipeline order — live groups first, lead groups after.
  const loanGroups = MILESTONE_ORDER
    .map((m) => [m, byTouch(visibleLoans.filter((l) => (l.milestone || "In Process") === m))])
    .filter(([, list]) => list.length > 0);
  const leadGroups = LEAD_MILESTONE_ORDER
    .map((m) => [m, byTouch(visibleLeads.filter((l) => (l.milestone || "Leads") === m))])
    .filter(([, list]) => list.length > 0);
  // Recent: one list across every stage. Blueprints someone opened or edited
  // come first, newest on top; the rest follow in stage order.
  const recent = sort === "recent" ? splitByRecent([...visibleLoans, ...visibleLeads], touchedAt) : null;
  // Not yet: the people who were emailed their Blueprint come first, whatever
  // the sort. They are the ones to nudge. The others are never called "not
  // sent": a text, or an email from before 2026-12-07, is not on record.
  const byInvite = signOn === "not" ? splitByInvite([...visibleLoans, ...visibleLeads]) : null;
  const signNoteOf = (l) => (signOn === "in" ? `signed in ${fmtDate(l.signedInAt)}`
    : signOn === "not" && l.invitedAt ? `emailed ${fmtDate(l.invitedAt)}` : "");
  const invitedIds = new Set((byInvite?.invited || []).map((l) => l.id));
  const stageGroups = recent
    ? [["Recently used", recent.used], ["No recent Blueprint activity", recent.rest]].filter(([, list]) => list.length > 0)
    : [...loanGroups, ...leadGroups];
  const groups = invitedIds.size === 0 ? stageGroups : [
    ["Blueprint emailed, not signed in", byInvite.invited],
    ...stageGroups.map(([name, list]) => [name, list.filter((l) => !invitedIds.has(l.id))]).filter(([, list]) => list.length > 0),
  ];
  const visibleCount = visibleLoans.length + visibleLeads.length;
  let room = rowCap;
  const drawn = groups.map(([name, list]) => {
    const part = list.slice(0, Math.max(0, room));
    room -= list.length;
    return [name, part, list.length];
  }).filter(([, part]) => part.length > 0);
  // A search also looks through the LO's Blueprint clients (Chris 2026-12-07:
  // a test file with no Arive loan never showed here). Clients already on a
  // pipeline row are left out, so a name shows once.
  const clientHits = matchClients(clients, query, [...loans, ...leads].map((l) => l.bpClientId || importedIds[l.id]), onFlyers || Boolean(signOn) || !onOpenClient);

  // The title block's four cells. Funded counts the year; its filter lists the
  // files funded recently, so the cell says how many of those there are.
  const hasLeads = !data || Array.isArray(data.leads);
  const liveLoans = [...loans, ...leads].filter((l) => stageOf(l) === "live");
  const liveVol = liveLoans.reduce((sum, l) => sum + (Number(l.loanAmount) || 0), 0);
  const tbCells = [
    { key: "live", label: "Live", n: liveCount, sub: liveVol > 0 ? `${fmtVolume(liveVol)} in process` : "in process", c: "#6B9BFF" },
    { key: "pre", label: "Pre-Approved", n: hasLeads ? preCount : null, sub: "pre-approval issued", c: "#38D3E4" },
    { key: "leads", label: "Applications", n: hasLeads ? leadCount : null, sub: "leads in application", c: "#A994FF" },
    {
      key: "funded", label: "Funded YTD", n: data?.closedYTD ?? null, c: "#5EEAD4", off: fundedCount === 0,
      sub: [data?.fundedVolumeYTD ? `${fmtVolume(data.fundedVolumeYTD)} volume` : null, fundedCount > 0 ? `${fundedCount} in the list` : null].filter(Boolean).join(" · ") || "this year",
    },
  ];

  // Layout goes by the panel's own width (the Ops side panel is narrow on a
  // wide screen). 0 = not measured yet, drawn wide.
  const layout = rootW && rootW < 700 ? "narrow" : rootW && rootW < 980 ? "mid" : "wide";

  // The closing runway: live loans closing soon. Shown over the whole book
  // or the live filter, never over a search. How far it looks is the
  // person's pick (Auto = a week past the last closing, 30 or 60 days).
  const runNow = Date.now();
  const runAhead = runwayItems(liveLoans, runNow, RUNWAY_MAX);
  const runSpan = runwaySpan(runRange, liveLoans, runNow);
  const runway = runAhead.filter((r) => r.days <= runSpan);
  const runEnd = new Date(runNow + runSpan * 86400000).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const showRunway = Boolean(data) && !onFlyers && !signOn && !q && (view === "all" || view === "live") && runAhead.length > 0;
  const runW = layout === "narrow" ? 0 : Math.max(0, rootW - 300 - 52);
  const runList = runW < 420;
  const placed = runList ? [] : runwayLanes(runway, runW, CHIP_W, runSpan);
  const lanesUsed = new Set(placed.map((p) => p.lane));
  const upLevels = lanesUsed.has(2) ? 2 : lanesUsed.has(0) ? 1 : 0;
  const downLevels = lanesUsed.has(3) ? 2 : lanesUsed.has(1) ? 1 : 0;
  const axisY = upLevels ? upLevels * LANE_H + STEM : 14;
  const runH = axisY + Math.max(12, downLevels * LANE_H + STEM) + 22;
  const runTicks = runList ? [] : runwayTicks(runW, runSpan, runNow);

  const microLabel = {
    fontFamily: MONO, fontSize: 10, fontWeight: 600, letterSpacing: 1.2,
    textTransform: "uppercase", color: T.textTertiary,
  };

  const pillBtn = {
    display: "inline-flex", alignItems: "center", gap: 6,
    padding: "6px 14px", borderRadius: 9999, cursor: "pointer",
    background: T.card, border: `1px solid ${T.cardBorder}`,
    color: T.text, fontFamily: font, fontSize: 12, fontWeight: 600,
  };

  // ── Session expired → re-auth prompt ──
  if (error?.kind === "auth") {
    return (
      <div style={{ marginTop: 16, padding: "36px 24px", textAlign: "center", background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 16 }}>
        <Icon name="lock" size={22} style={{ color: T.textTertiary }} />
        <div style={{ marginTop: 10, fontFamily: font, fontSize: 14, fontWeight: 600, color: T.text }}>Your session expired</div>
        <div style={{ marginTop: 4, fontFamily: font, fontSize: 12.5, color: T.textSecondary }}>Sign in again to see your pipeline.</div>
        <button onClick={() => auth?.requestLogin?.()} style={{ ...pillBtn, marginTop: 14, background: T.cta || T.accent, border: "none", color: "#fff" }}>
          <Icon name="key" size={13} /> Sign in
        </button>
      </div>
    );
  }

  const emptyCard = (icon, title, sub) => (
    <div style={{ padding: "40px 24px", textAlign: "center", background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 16 }}>
      <Icon name={icon} size={22} style={{ color: T.textTertiary }} />
      <div style={{ marginTop: 10, fontFamily: font, fontSize: 14, fontWeight: 600, color: T.text }}>{title}</div>
      <div style={{ marginTop: 4, fontFamily: font, fontSize: 12.5, color: T.textSecondary }}>{sub}</div>
    </div>
  );

  return (
    <div
      ref={rootRef}
      className={`bp-pl ${layout}`}
      style={{
        marginTop: 8, fontFamily: font,
        "--pl-card": T.card, "--pl-ink": T.text, "--pl-t2": T.textSecondary, "--pl-t3": T.textTertiary,
        "--pl-sep": T.separator, "--pl-border": T.cardBorder, "--pl-acc": T.accent, "--pl-orange": T.orange,
        "--pl-shadow": T.cardShadow || "none", "--pl-pill": T.pillBg || T.inputBg || "rgba(127,127,127,0.12)",
      }}
    >
      {/* Header: title + refresh pill + updated caption */}
      <div className="bp-pl-hd">
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="bp-pl-title">My Pipeline</div>
          {data?.lo?.name ? <div className="bp-pl-by">{data.lo.name}</div> : null}
        </div>
        <span className="bp-pl-upd">{agoLabel(fetchedAt)}</span>
        <button onClick={load} disabled={loading} style={{ ...pillBtn, opacity: loading ? 0.6 : 1 }}>
          <Icon name="refresh-cw" size={13} /> {loading ? "Refreshing…" : "Refresh"}
        </button>
      </div>

      {/* The title block (Chris 2026-12-09): the four counts on one navy
          drawing-grid bar, and they are the filter. A tap on the one that is
          on goes back to everyone. */}
      <div ref={setTbEl} className="bp-pl-tb" role="group" aria-label="Filter by stage">
        {tbCells.map((c) => {
          const active = view === c.key;
          const Tag = c.off ? "div" : "button";
          return (
            <Tag
              key={c.key}
              className={`bp-pl-cell${active ? " on" : ""}`}
              style={{ "--c": c.c }}
              {...(c.off ? {} : { type: "button", "aria-pressed": active, onClick: () => setFilter(active ? "all" : c.key), title: active ? "Show everyone" : `Show ${c.label.toLowerCase()} only` })}
            >
              <i>{c.label}</i>
              <b>{loading && !data ? "…" : c.n == null ? "—" : <CountUp value={c.n} shown={tbShown} ms={900} />}</b>
              <s>{c.sub}</s>
            </Tag>
          );
        })}
      </div>

      {/* Stage filters + search + sort. Funded counts the files in the list,
          not the year: that is what a tap shows. */}
      <div className="bp-pl-bar">
        <div className="bp-pl-fl" role="group" aria-label="Show">
          {[
            ["all", "Everyone", pillCount("all")],
            ["live", "Live", pillCount("live")],
            ["pre", "Pre-Approved", pillCount("pre")],
            ["leads", "Applications", pillCount("leads")],
            ["funded", "Funded", pillCount("funded")],
            // Shown only when the book has a flyer with a property link.
            ...(flyers.length > 0 ? [["flyers", "Flyers", flyers.length]] : []),
          ].map(([key, label, count]) => (
            <button key={key} type="button" className={view === key ? "on" : ""} aria-pressed={view === key} onClick={() => setFilter(key)}>
              {label}{data || key === "flyers" ? <span>{count}</span> : null}
            </button>
          ))}
        </div>
        {/* Signed in or not: narrows the stage that is on. A tap on the one
            that is on takes it off. */}
        {data?.signIns && !onFlyers && (
          <div className="bp-pl-sgn" role="group" aria-label="Signed in to their Blueprint">
            {[
              ["in", "Signed in", "Clients who have signed in to their Blueprint"],
              ["not", "Not yet", "Clients with a Blueprint who have not signed in. The ones you emailed it to come first"],
            ].map(([key, label, tip]) => {
              const on = signOn === key;
              return (
                <button key={key} type="button" className={on ? "on" : ""} aria-pressed={on} title={on ? "Show both" : tip} onClick={() => setSigned(on ? null : key)}>
                  {label}<span>{signCount(key)}</span>{on ? <Icon name="x" size={11} /> : null}
                </button>
              );
            })}
          </div>
        )}
        <div style={{ flex: 1, minWidth: 160, maxWidth: 320, display: "flex", alignItems: "center", gap: 7, padding: "6px 12px", borderRadius: 9999, background: T.card, border: `1px solid ${T.cardBorder}` }}>
          <Icon name="search" size={13} style={{ color: T.textTertiary, flexShrink: 0 }} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={onFlyers ? "Search address…" : "Search borrower…"}
            style={{ flex: 1, minWidth: 0, background: "transparent", border: "none", outline: "none", fontFamily: font, fontSize: 12.5, color: T.text }}
          />
          {query ? (
            <button onClick={() => setQuery("")} aria-label="Clear search" style={{ display: "inline-flex", padding: 0, background: "none", border: "none", cursor: "pointer", color: T.textTertiary }}>
              <Icon name="x" size={13} />
            </button>
          ) : null}
        </div>
        {/* Sort: a quieter two-way switch, apart from the filters (which pick
            the rows; this picks their order). Flyers are always newest first. */}
        {!onFlyers && (
          <div role="group" aria-label="Sort" style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 2, padding: 2, borderRadius: 9999, background: T.card, border: `1px solid ${T.cardBorder}` }}>
            <span style={{ ...microLabel, fontSize: 9.5, padding: "0 6px 0 10px" }}>Sort</span>
            {[
              ["stage", "Stage", "Grouped by where each file is in the process"],
              ["recent", "Recent", "Blueprints opened or edited most recently on top"],
            ].map(([key, label, tip]) => {
              const active = sort === key;
              return (
                <button
                  key={key}
                  title={tip}
                  aria-pressed={active}
                  onClick={() => { setSort(key); writePipelineSort(key); }}
                  style={{
                    padding: "4px 12px", borderRadius: 9999, cursor: "pointer", border: "none",
                    background: active ? `${T.accent}18` : "transparent",
                    color: active ? T.accent : T.textSecondary,
                    fontFamily: font, fontSize: 12, fontWeight: active ? 700 : 600,
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Error (network) */}
      {error?.kind === "network" && (
        <div style={{ padding: "20px 18px", textAlign: "center", background: T.errorBg, border: `1px solid ${T.errorBorder}`, borderRadius: 16, marginBottom: 14 }}>
          <div style={{ fontFamily: font, fontSize: 13.5, fontWeight: 600, color: T.red }}>Couldn't reach Ops</div>
          <div style={{ marginTop: 3, fontFamily: font, fontSize: 12, color: T.textSecondary }}>{error.message || "The pipeline service didn't respond."}</div>
          <button onClick={load} style={{ ...pillBtn, marginTop: 12 }}>
            <Icon name="refresh-cw" size={13} /> Retry
          </button>
        </div>
      )}

      {/* Loading skeleton (first load only) */}
      {loading && !data && !error && (
        <div style={{ background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 16, padding: 16 }}>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} style={{ display: "flex", alignItems: "center", gap: 12, padding: "12px 4px", borderBottom: i < 3 ? `1px solid ${T.separator}` : "none" }}>
              <div style={{ width: "34%", height: 13, borderRadius: 6, background: T.pillBg }} />
              <div style={{ width: "22%", height: 11, borderRadius: 6, background: T.pillBg, opacity: 0.7 }} />
              <div style={{ marginLeft: "auto", width: 64, height: 18, borderRadius: 9999, background: T.pillBg }} />
            </div>
          ))}
        </div>
      )}

      {/* Empty states */}
      {/* Blueprint clients that match the search (no Arive row of their own) */}
      {(data || !loading) && clientHits.length > 0 && (
        <div style={{ marginBottom: 14 }}>
          <div style={{ ...microLabel, padding: "0 4px 6px" }}>Blueprint clients · {clientHits.length}</div>
          <div style={{ background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 14, overflow: "hidden" }}>
            {clientHits.map((c, i) => (
              <button key={c.id} type="button" onClick={() => onOpenClient({ borrowerId: c.id, borrowerName: c.name || "" })}
                title={`Open ${c.name || "this client"} in Blueprint`}
                style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", minHeight: 48, padding: "10px 14px", background: "transparent", border: "none", borderBottom: i < clientHits.length - 1 ? `1px solid ${T.separator}` : "none", cursor: "pointer", textAlign: "left", fontFamily: font }}>
                <Icon name="user" size={15} style={{ color: T.textTertiary, flexShrink: 0 }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600, color: T.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{c.name || c.email || "Unnamed client"}</div>
                  <div style={{ marginTop: 2, fontSize: 12, color: T.textSecondary, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                    {[c.email || null, blueprintTouch[c.id] ? `Blueprint ${touchAgo(blueprintTouch[c.id])}` : null].filter(Boolean).join(" · ") || "No Arive file"}
                  </div>
                </div>
                <span style={{ flexShrink: 0, display: "inline-flex", alignItems: "center", gap: 5, padding: "3px 10px", borderRadius: 9999, background: `${T.accent}14`, border: `1px solid ${T.accent}40`, color: T.accent, fontSize: 11, fontWeight: 700 }}>
                  Open
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {!error && data && !onFlyers && visibleCount === 0 && clientHits.length === 0 && (
        signOn && !q
          ? emptyCard("user", signOn === "in" ? "Nobody here has signed in yet" : "Nobody here is waiting to sign in", signOn === "in" ? "Clients show up here once they sign in to their Blueprint." : "Every client here with a Blueprint has signed in.")
        : q
          ? emptyCard("search", "No matches", `Nothing in ${({ all: "your pipeline", live: "live loans", pre: "pre-approved files", leads: "applications", funded: "funded loans" })[view] || "your pipeline"} matches "${query.trim()}".`)
          : view === "leads"
            ? emptyCard("user", "No applications right now", "Arive files assigned to you at Application or Qualification will show up here.")
            : view === "pre"
              ? emptyCard("user", "No pre-approved files right now", "Arive files assigned to you at Pre-Approved will show up here.")
              : view === "live"
                ? emptyCard("clipboard", "No live loans right now", "Arive files from Submitted through Clear to Close will show up here.")
                : view === "funded"
                ? emptyCard("clipboard", "No recently funded loans", "Loans show up here once they fund.")
                : emptyCard("clipboard", "Nothing in your pipeline yet", "Arive loans and leads assigned to you will show up here automatically.")
      )}

      {/* Flyers: the book's flyers with a property link. Each opens what a
          scanner sees; scans and leads are counted per flyer. */}
      {onFlyers && (
        <div style={{ marginBottom: 14 }}>
          <div style={{ ...microLabel, padding: "0 4px 6px" }}>Flyers · {visibleFlyers.length}</div>
          {visibleFlyers.length === 0
            ? emptyCard("search", "No matches", `No flyer matches "${query.trim()}".`)
            : (
              <div style={{ background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 14, overflow: "hidden" }}>
                {visibleFlyers.map((f, i) => {
                  const kind = flyerKind(f);
                  const leadsLabel = flyerLeadsLabel(f.leads);
                  return (
                    <div key={f.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "11px 14px", borderBottom: i < visibleFlyers.length - 1 ? `1px solid ${T.separator}` : "none" }}>
                      <Icon name="home" size={15} style={{ color: T.textTertiary, flexShrink: 0 }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontFamily: font, fontSize: 13.5, fontWeight: 600, color: T.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                          {f.label}
                        </div>
                        <div style={{ marginTop: 2, fontFamily: font, fontSize: 12, color: T.textSecondary }}>
                          {kind ? `${kind} flyer` : "Flyer"}
                          {f.updated_at ? <span style={{ color: T.textTertiary }}> · updated {fmtDate(f.updated_at)}</span> : null}
                          {flyerScansLabel(f.scans) ? <span style={{ color: T.textTertiary }}> · {flyerScansLabel(f.scans)}</span> : null}
                        </div>
                      </div>
                      {leadsLabel && (
                        <span
                          title={`${leadsLabel} from this flyer`}
                          style={{ flexShrink: 0, display: "inline-flex", alignItems: "center", background: `${T.purple}18`, color: T.purple, borderRadius: 9999, padding: "3px 10px", fontFamily: font, fontSize: 11, fontWeight: 700 }}
                        >
                          {leadsLabel}
                        </span>
                      )}
                      {onOpenFlyer && (
                        <button
                          onClick={() => onOpenFlyer(f)}
                          title="Opens what someone who scans this flyer sees"
                          style={{
                            flexShrink: 0, display: "inline-flex", alignItems: "center", gap: 5,
                            padding: "3px 10px", borderRadius: 9999, cursor: "pointer",
                            background: `${T.accent}14`, border: `1px solid ${T.accent}40`,
                            color: T.accent, fontFamily: font, fontSize: 11, fontWeight: 700,
                          }}
                        >
                          <Icon name="external-link" size={11} />
                          Open
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          <div style={{ marginTop: 8, padding: "0 4px", fontFamily: font, fontSize: 11.5, color: T.textTertiary }}>
            Flyers from the Ops Marketing tab that have a QR link. Open shows what someone who scans it sees.
          </div>
        </div>
      )}

      {/* The closing runway (Chris 2026-12-09): every live loan closing in the
          next 60 days on one line, beside the dollars in process. */}
      {showRunway && (
        <div className="bp-pl-hero">
          <div className={`bp-pl-plate${tbFresh ? " fresh" : ""}`}>
            <div className="bp-pl-over"><i />In process</div>
            <div className="bp-pl-big">{fmtVolume(liveVol)}</div>
            <div className="bp-pl-bigsub">{liveCount} live {liveCount === 1 ? "loan" : "loans"}</div>
            <div className="bp-pl-next">
              Next to close
              <b>{runAhead[0].loan.borrower || "—"} · {fmtDate(runAhead[0].loan.estClosing)}</b>
              {daysOut(runAhead[0].days)} · {shortStatus(runAhead[0].loan.status)}
            </div>
          </div>
          <div className="bp-pl-run">
            <div className="bp-pl-run-h">
              <b>Closing runway</b>
              <span>{runway.length} closing · {runRange === "auto" ? `through ${runEnd}` : `next ${runSpan} days`}</span>
              <div className="bp-pl-range" role="group" aria-label="How far the runway looks ahead">
                {["auto", "30", "60"].map((r) => (
                  <button key={r} type="button" className={runRange === r ? "on" : ""} aria-pressed={runRange === r}
                    title={r === "auto" ? "A week past the last closing" : `The next ${r} days`}
                    onClick={() => { setRunRange(r); writeRunwayRange(r); }}>{RANGE_LABEL[r]}</button>
                ))}
              </div>
            </div>
            {runway.length === 0 ? (
              <div className="bp-pl-run-none">Nothing closes in the next {runSpan} days. Next is {runAhead[0].loan.borrower || "a file"} on {fmtDate(runAhead[0].loan.estClosing)}.</div>
            ) : runList ? (
              <div className="bp-pl-rl">
                {runway.map(({ loan, days }) => {
                  const sc = statusColor(loan.status, T);
                  const bpId = loan.bpClientId || importedIds[loan.id] || null;
                  const open = bpId && onOpenClient ? () => onOpenClient({ borrowerId: bpId, borrowerName: loan.borrower || "" }) : null;
                  const Tag = open ? "button" : "div";
                  return (
                    <Tag key={loan.id} className="bp-pl-rli" style={{ "--c": sc }} {...(open ? { type: "button", onClick: open } : {})}>
                      <span className="dot" />
                      <span className="t"><b>{loan.borrower || "—"}</b><small>{[loan.loanAmount ? fmtVolume(loan.loanAmount) : null, shortStatus(loan.status)].filter(Boolean).join(" · ")}</small></span>
                      <span className="d"><b>{fmtDate(loan.estClosing)}</b><small>{daysOut(days)}</small></span>
                    </Tag>
                  );
                })}
              </div>
            ) : (
              <div className="bp-pl-rw" style={{ height: runH }}>
                <div className="bp-pl-tk now" style={{ left: 6 }}><span>Today</span></div>
                {runTicks.map((t) => <div key={t.label} className="bp-pl-tk" style={{ left: t.x }}><span>{t.label}</span></div>)}
                <div className="bp-pl-ax" style={{ top: axisY }} />
                {placed.map(({ loan, days, x, left, lane }) => {
                  const sc = statusColor(loan.status, T);
                  const bpId = loan.bpClientId || importedIds[loan.id] || null;
                  const open = bpId && onOpenClient ? () => onOpenClient({ borrowerId: bpId, borrowerName: loan.borrower || "" }) : null;
                  const tip = `${loan.borrower || ""} · closes ${fmtDate(loan.estClosing)} · ${daysOut(days)}`;
                  const up = lane === 0 || lane === 2;
                  const far = lane >= 2 ? 1 : 0;
                  const stem = STEM + far * LANE_H;
                  const Tag = open ? "button" : "div";
                  return (
                    <React.Fragment key={loan.id}>
                      {lane >= 0 && <span className="bp-pl-stem" style={{ left: x, top: up ? axisY - stem : axisY, height: stem, background: sc }} />}
                      <span className="bp-pl-dot" title={tip} style={{ left: x, top: axisY, "--c": sc }} />
                      {lane >= 0 && (
                        <Tag className="bp-pl-chip" title={open ? `Open ${loan.borrower || "this client"} in Blueprint` : tip} style={{ left, top: up ? axisY - stem - CHIP_H : axisY + stem, width: CHIP_W, "--c": sc }} {...(open ? { type: "button", onClick: open } : {})}>
                          <b>{loan.borrower || "—"}</b>
                          <small>{[fmtDate(loan.estClosing), loan.loanAmount ? fmtVolume(loan.loanAmount) : null].filter(Boolean).join(" · ")} · <em>{shortStatus(loan.status)}</em></small>
                        </Tag>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* The ledger: one solid card per group (dense data stays solid). Every
          row carries a journey bar on one scale, application to funded. */}
      {data && visibleCount > 0 && layout === "wide" && (
        <div className="bp-pl-cols bp-pl-grid"><span>Borrower</span><span>Loan</span><span>Journey</span><span>Blueprint</span><span>Date</span></div>
      )}
      {data && visibleCount > 0 && drawn.map(([milestone, list, total]) => (
        <div key={milestone} style={{ marginBottom: 14 }}>
          <div className="bp-pl-grp">{milestone} · {total}</div>
          <div className="bp-pl-led">
            {list.map((l, i) => (
              <PipelineRow key={l.id || `${milestone}-${i}`} l={l} T={T} bpId={l.bpClientId || importedIds[l.id] || null}
                signNote={signNoteOf(l)} ago={touchedAt(l) > 0 ? touchAgo(touchedAt(l)) : ""}
                onOpen={onOpenClient ? openRow : null} onImport={importCtx ? setImportRow : null} />
            ))}
          </div>
        </div>
      ))}

      {/* Import-from-Arive confirm + email flow */}
      {importCtx && (
        <PipelineImportModal
          open={!!importRow}
          row={importRow}
          T={T}
          fetchPayload={importCtx.fetchPayload}
          createClient={importCtx.create}
          costsFor={importCtx.costsFor}
          loInfo={importCtx.loInfo}
          onClose={(result) => {
            if (result?.borrowerId && importRow) {
              setImportedIds((prev) => ({ ...prev, [importRow.id]: result.borrowerId }));
              pipelineImported(result.borrowerId, importRow.id);
            }
            setImportRow(null);
          }}
        />
      )}
    </div>
  );
}
