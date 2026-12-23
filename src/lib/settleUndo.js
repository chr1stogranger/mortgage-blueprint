// src/lib/settleUndo.js: Undo for a settlement statement, kept through a page
// reload. What was there before lives in this browser tab only (sessionStorage),
// never on the saved scenario: a borrower's or a realtor's copy is made from
// that, and the figures before a read are nobody else's business.
//
// It is offered only while the fees on screen are still that read's (`at` is
// feesFrom.at), so a later read, here or on another computer, ends it.

const KEY = "bp_settle_undo";
const store = () => { try { return typeof sessionStorage === "undefined" ? null : sessionStorage; } catch { return null; } };

/** Only the last read is kept. */
export function saveUndo(undo, at, s = store()) {
  try { s?.setItem(KEY, JSON.stringify({ at, undo })); } catch { /* no room: Undo lasts until the reload, as before */ }
}
export function loadUndo(id, at, s = store()) {
  if (!at) return null;
  try {
    const v = JSON.parse(s?.getItem(KEY) || "null");
    return v && v.at === at && v.undo?.id === id && v.undo.before && v.undo.note ? v.undo : null;
  } catch { return null; }
}
export function clearUndo(s = store()) { try { s?.removeItem(KEY); } catch { /* nothing kept */ } }
