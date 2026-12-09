/**
 * Pure helpers for My Pipeline (LoPipelinePanel): the Recent sort and the
 * Flyers list. No React, no network.
 */

export const PIPELINE_SORT_KEY = "bp_pipeline_sort";
export const PIPELINE_SORTS = ["stage", "recent"];

/** The saved sort, or "stage" when nothing (or junk) is stored. */
export function readPipelineSort(storage) {
  try {
    const v = (storage || globalThis.localStorage)?.getItem(PIPELINE_SORT_KEY);
    return PIPELINE_SORTS.includes(v) ? v : "stage";
  } catch { return "stage"; }
}

export function writePipelineSort(sort, storage) {
  try { (storage || globalThis.localStorage)?.setItem(PIPELINE_SORT_KEY, sort); } catch { /* ignore */ }
}

/**
 * Split rows for the Recent sort: the ones whose Blueprint was opened or
 * edited, newest first, then everything else in the order it arrived (stage
 * order). `touchedAt(row)` answers a time in ms, 0 when never touched.
 */
export function splitByRecent(rows, touchedAt) {
  const used = [];
  const rest = [];
  (Array.isArray(rows) ? rows : []).forEach((row, i) => {
    const t = Number(touchedAt(row)) || 0;
    if (t > 0) used.push([row, t, i]); else rest.push(row);
  });
  used.sort((a, b) => (b[1] - a[1]) || (a[2] - b[2]));
  return { used: used.map((x) => x[0]), rest };
}

const FLYER_KINDS = { openhouse: "Financing", buydown: "Buydown" };

/** "Financing" / "Buydown" for a flyer row, "" for a template with no name here. */
export function flyerKind(flyer) {
  return FLYER_KINDS[flyer?.template] || "";
}

/** Flyers whose address holds the search words (all of them when the box is empty). */
export function filterFlyers(flyers, query) {
  const list = Array.isArray(flyers) ? flyers : [];
  const q = String(query || "").trim().toLowerCase();
  if (!q) return list;
  return list.filter((f) => String(f?.label || "").toLowerCase().includes(q));
}

/** "1 lead" / "3 leads", "" for none. */
export function flyerLeadsLabel(n) {
  const c = Number(n) || 0;
  if (c <= 0) return "";
  return `${c.toLocaleString("en-US")} ${c === 1 ? "lead" : "leads"}`;
}

// Blueprint clients whose name or email holds the search, minus the ones
// already on a pipeline row. Nothing without a search; at most 20.
export function matchClients(clients, query, shownIds = [], off = false) {
  const q = String(query || "").trim().toLowerCase();
  if (off || !q || !Array.isArray(clients)) return [];
  const shown = new Set(shownIds.filter((x) => x != null).map(String));
  return clients
    .filter((c) => c && c.id != null && !shown.has(String(c.id)))
    .filter((c) => String(c.name || "").toLowerCase().includes(q) || String(c.email || "").toLowerCase().includes(q))
    .slice(0, 20);
}

// ── The journey bar and the closing runway (Chris 2026-12-09) ──────────────
// One scale for every file, application to funded. A row's place on it comes
// from its Arive status; a status that is not on the scale has no bar.
export const JOURNEY = [
  "Application", "Qualifying", "Pre-Approved", "Setup", "Disclosed",
  "Underwriting", "Conditions", "Clear to Close", "Docs", "Funded",
];
const JOURNEY_STEP = {
  APPLICATION_INTAKE: 0, QUALIFICATION: 1, PREAPPROVED: 2,
  LOAN_SETUP: 3, DISCLOSURE_SENT: 4,
  UNDERWRITING_SUBMITTED: 5, RE_SUBMITTAL: 5,
  APPROVED_WITH_CONDITION: 6, CLEAR_TO_CLOSE: 7,
  DOCS_OUT: 8, DOCS_SIGNED: 8,
  LOAN_FUNDED: 9, BROKER_CHECK_RECEIVED: 9, COMMISSION_PAID: 9,
};

/** 0 to 9 on JOURNEY, or null for a status the scale does not hold. */
export function journeyStep(status) {
  const s = JOURNEY_STEP[String(status || "").toUpperCase()];
  return s == null ? null : s;
}

/** Whole calendar days from today to a date (negative once past), null with no date. */
export function daysUntil(dateStr, now = Date.now()) {
  if (!dateStr) return null;
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(dateStr) ? `${dateStr}T12:00:00` : dateStr;
  const d = new Date(iso);
  if (isNaN(d.getTime())) return null;
  const a = new Date(now); a.setHours(12, 0, 0, 0);
  d.setHours(12, 0, 0, 0);
  return Math.round((d.getTime() - a.getTime()) / 86400000);
}

/** Loans closing from today through `span` days out, soonest first. */
export function runwayItems(loans, now = Date.now(), span = 60) {
  return (Array.isArray(loans) ? loans : [])
    .map((loan) => ({ loan, days: daysUntil(loan?.estClosing, now) }))
    .filter((x) => x.days != null && x.days >= 0 && x.days <= span)
    .sort((a, b) => a.days - b.days);
}

/**
 * Where each runway item sits on a line `width` px long. `x` is its dot,
 * `left` its label's left edge (kept inside the line), `lane` which row the
 * label takes: 0 above, 1 below, 2 further above, 3 further below. A label
 * with no free row gets lane -1: the dot alone.
 */
export function runwayLanes(items, width, chipW = 176, span = 60, gap = 8) {
  const ends = [-Infinity, -Infinity, -Infinity, -Infinity];
  const usable = Math.max(0, width - 12);
  return (Array.isArray(items) ? items : []).map((it) => {
    const x = 6 + (Math.min(span, Math.max(0, it.days)) / span) * usable;
    const left = Math.max(0, Math.min(width - chipW, x - chipW / 2));
    let lane = ends.findIndex((end) => end + gap <= left);
    if (width < chipW) lane = -1;
    if (lane >= 0) ends[lane] = left + chipW;
    return { ...it, x, left, lane };
  });
}
