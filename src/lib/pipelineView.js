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
