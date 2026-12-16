// ─── "NEW" on an add-on tab that just appeared (Chris 2026-12-04) ────────────
// Picking Fix & Flip adds the Flip Deal tab; picking refinance adds Refi
// Summary; owning a property adds REO. A small NEW pill on the tab (and on its
// row in the Overview's jump list) says where the new page is, until it is
// opened. Pure rules; MortgageBlueprint keeps the state.
//
// Only tabs and sections the person's own edits turn on. A tab that arrives
// because Ops answered (Loan timeline, My Home, Notes) or the window got wider
// (Workspace) is not news, and nothing is new while a file is loading in.

export const ADDON_TABS = Object.freeze([
  "flipdeal", "aio", "refi", "refi3", "reo", "sell", "invest", "rentvbuy", "prop19",
]);
export const ADDON_SECTIONS = Object.freeze([
  "overview-refi", "overview-refi3", "overview-reo", "overview-seller", "overview-vaelig", "overview-varesidual",
  "overview-rentvbuy", "overview-investor", "overview-prop19", "overview-rateladder", "overview-downopt", "overview-dpa",
]);
const WATCHED = new Set([...ADDON_TABS, ...ADDON_SECTIONS]);

/** After a file, client or scenario changes, this long is the file loading in. */
export const NEW_SETTLE_MS = 2000;

/**
 * The next set of NEW keys. `prev` and `next` are the keys on screen before
 * and now; `marked` is what is NEW already. A key that leaves stops being NEW.
 */
export function nextNewKeys({ prev, next, marked = [], settling = false }) {
  const now = new Set(next);
  const kept = marked.filter((k) => now.has(k));
  if (settling || !Array.isArray(prev)) return kept;
  const was = new Set(prev);
  const added = next.filter((k) => WATCHED.has(k) && !was.has(k) && !kept.includes(k));
  return added.length ? [...kept, ...added] : kept;
}

/** Opened, so no longer NEW. */
export function seenKey(marked, key) {
  return marked.includes(key) ? marked.filter((k) => k !== key) : marked;
}
