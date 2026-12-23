// ─── Side Notes — the math behind the docked right panel (2026-12-01) ────────
// Pure helpers for components/SideNotesPanel.jsx: the escrow account's first
// year, the first-year supplemental tax estimate and the contract / lock /
// after-closing dates. The Costs tab's Escrow Calendar draws from the same
// escrowSchedule, so the two can't disagree.
//
// Dates are local calendar days, never through UTC (that lands a day early).
import { normalizeSheet } from "./miniSheet.js";

/** What a scenario stores under `sideNotes`. Everything else in the panel is
 *  read from figures the Blueprint already has. */
export const SIDE_NOTES_DEFAULTS = Object.freeze({
  sellerTaxes: null, // the seller's current yearly tax bill, for the supplemental estimate
  ratified: "",      // contract ratified, "YYYY-MM-DD"
  apprDays: 17,      // appraisal contingency, days from ratified
  loanDays: 17,      // loan contingency, days from ratified
  lockDate: "",      // rate locked on, "YYYY-MM-DD"
  lockDays: 30,      // lock period
  lockOwn: false,    // true = use the typed dates even when Arive has the lock
  sheet: Object.freeze({}), // the Calculator card's cells, { A1: "typed text" } (lib/miniSheet.js)
  insCoverage: null, // dwelling coverage (rebuild cost) typed on the Home insurance card; blank until typed
  taxPaid: Object.freeze({ first: null, second: null }), // this year's tax bill, each installment: "paid" | "unpaid" | null (not marked)
});

const paidMark = (v) => (v === "paid" || v === "unpaid" ? v : null);
/** One line for the two installment marks, or "" when neither is marked. */
export function taxPaidText(taxPaid) {
  const say = (v, n) => (v === "paid" ? `${n} installment paid` : v === "unpaid" ? `${n} installment not paid` : "");
  return [say(taxPaid?.first, "1st"), say(taxPaid?.second, "2nd")].filter(Boolean).join(" · ");
}

// ── The panel's cards: which, in what order, which are folded shut ──
// A person's own arrangement, kept on the device (never in the scenario):
// the loan officer moving Dates up must not move it on the borrower's screen.
// "flip" (the Fix & Flip workup) shows only on a Fix & Flip loan, second under Loan notes.
// "ins" (Home insurance) shows only in California, once the ZIP has figures.
export const SIDE_CARD_IDS = Object.freeze(["notes", "flip", "tax", "ins", "escrow", "mi", "dates", "assets", "income", "ami", "seller", "calc"]);
export const SIDE_CARDS_KEY = "bp_side_notes_cards";

/** Whatever was saved (or nothing) → { order, closed } holding every card once. */
export function cardLayout(saved) {
  const s = saved && typeof saved === "object" ? saved : {};
  const known = (list) => (Array.isArray(list) ? list : []).filter((id, i, a) => SIDE_CARD_IDS.includes(id) && a.indexOf(id) === i);
  const order = known(s.order);
  // A card added since the order was saved goes where it sits by default:
  // after the nearest earlier card that the saved order has.
  SIDE_CARD_IDS.forEach((id, i) => {
    if (order.includes(id)) return;
    const before = SIDE_CARD_IDS.slice(0, i).reverse().find((x) => order.includes(x));
    order.splice(before ? order.indexOf(before) + 1 : 0, 0, id);
  });
  return { order, closed: known(s.closed) };
}

/** Move a card one place up (-1) or down (1) among the cards on screen. */
export function moveCard(order, id, dir, shown = order) {
  const seen = order.filter((x) => shown.includes(x));
  const at = seen.indexOf(id);
  const other = seen[at + (dir < 0 ? -1 : 1)];
  if (at < 0 || !other) return order;
  const next = [...order];
  const i = next.indexOf(id), j = next.indexOf(other);
  next.splice(i, 1);
  next.splice(j, 0, id);
  return next;
}

const pad = (n) => String(n).padStart(2, "0");

/** "2026-12-01" → a local Date, or null when it isn't a real day. */
export function parseYmd(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || ""));
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.getMonth() === Number(m[2]) - 1 && d.getDate() === Number(m[3]) ? d : null;
}
export const toYmd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
/** Whole calendar days from a to b (negative when b is earlier). */
export const daysBetween = (a, b) => Math.round(
  (Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86400000,
);

const dayCount = (v, fallback) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 0 && n <= 365 ? n : fallback;
};

/** Whatever was saved (or nothing) → a complete, safe sideNotes object. */
export function normalizeSideNotes(v) {
  const s = v && typeof v === "object" ? v : {};
  const seller = s.sellerTaxes === null || s.sellerTaxes === undefined || s.sellerTaxes === "" ? null : Number(s.sellerTaxes);
  return {
    sellerTaxes: Number.isFinite(seller) && seller >= 0 ? seller : null,
    ratified: parseYmd(s.ratified) ? s.ratified : "",
    apprDays: dayCount(s.apprDays, SIDE_NOTES_DEFAULTS.apprDays),
    loanDays: dayCount(s.loanDays, SIDE_NOTES_DEFAULTS.loanDays),
    lockDate: parseYmd(s.lockDate) ? s.lockDate : "",
    lockDays: dayCount(s.lockDays, SIDE_NOTES_DEFAULTS.lockDays),
    lockOwn: s.lockOwn === true,
    sheet: normalizeSheet(s.sheet),
    insCoverage: Number(s.insCoverage) > 0 ? Math.round(Number(s.insCoverage)) : null,
    taxPaid: { first: paidMark(s.taxPaid?.first), second: paidMark(s.taxPaid?.second) },
  };
}

/**
 * The lock as Arive has it (Ops keeps it on the client's live loan), or null:
 * { lockDate, lockDays }. Only for the same kind of loan: a client's purchase
 * lock says nothing about a refinance scenario.
 */
export function ariveLockDates(liveLoan, isRefi) {
  const from = parseYmd(liveLoan?.key_dates?.lock_date), to = parseYmd(liveLoan?.key_dates?.lock_expiration);
  if (!from || !to || (liveLoan.purpose === "refinance") !== !!isRefi) return null;
  const days = daysBetween(from, to);
  return days > 0 && days <= 365 ? { lockDate: toYmd(from), lockDays: days } : null;
}

/**
 * The escrow account's first 12 payments.
 *
 *   closingMonth    1–12
 *   monthlyTax      escrowed taxes per month (0 when taxes aren't escrowed)
 *   monthlyIns      escrowed insurance per month (0 when it isn't escrowed)
 *   startingBalance the reserves collected at closing (Section G)
 *   insMonth        1–12, the month the insurance premium is paid out;
 *                   defaults to the closing month (a new policy renews on
 *                   its anniversary)
 *   taxMonths       months a half-year tax installment is paid out
 *                   (California: December and April)
 *
 * The first deposit rides with the first payment, the 1st of the SECOND
 * month after closing (close in January → March 1), so the calendar starts
 * there. Starting a month early showed a deposit nobody makes and carried
 * every balance one deposit too high.
 */
export function escrowSchedule({ closingMonth, monthlyTax = 0, monthlyIns = 0, startingBalance = 0, insMonth, taxMonths = [12, 4] }) {
  const cm = Math.min(12, Math.max(1, Math.round(Number(closingMonth)) || 1));
  const tax = Math.max(0, Number(monthlyTax) || 0);
  const ins = Math.max(0, Number(monthlyIns) || 0);
  const annualTax = tax * 12;
  const annualIns = ins * 12;
  const monthlyDeposit = tax + ins;
  const firstMonthIdx = (cm - 1 + 2) % 12;
  const im = Math.round(Number(insMonth));
  const insMonthIdx = (im >= 1 && im <= 12 ? im : cm) - 1;
  const rows = [];
  let balance = Number(startingBalance) || 0;
  for (let i = 0; i < 12; i++) {
    const monthIdx = (firstMonthIdx + i) % 12;
    let disbursement = 0;
    if (taxMonths.includes(monthIdx + 1)) disbursement += annualTax / taxMonths.length;
    if (monthIdx === insMonthIdx) disbursement += annualIns;
    balance = balance + monthlyDeposit - disbursement;
    rows.push({ monthIdx, deposit: monthlyDeposit, disbursement, balance });
  }
  let lowIdx = 0;
  rows.forEach((r, i) => { if (r.balance < rows[lowIdx].balance) lowIdx = i; });
  const peak = rows.reduce((m, r) => Math.max(m, r.balance), Math.max(0, Number(startingBalance) || 0));
  return { monthlyDeposit, annualTax, annualIns, startingBalance: Number(startingBalance) || 0, firstMonthIdx, insMonthIdx, rows, lowIdx, peak };
}

/**
 * First-year supplemental property tax (California): the county bills the
 * gap between the seller's assessed taxes and the buyer's, apart from the
 * regular bills, usually in two installments. An estimate of the first 12
 * months: new yearly taxes less the seller's current yearly taxes.
 * null until the seller's bill is known.
 */
export function supplementalEstimate({ yearlyTax, sellerTaxes }) {
  if (sellerTaxes === null || sellerTaxes === undefined || !Number.isFinite(Number(sellerTaxes))) return null;
  const total = Math.max(0, (Number(yearlyTax) || 0) - Number(sellerTaxes));
  return { total, each: total / 2 };
}

/**
 * Every date the panel shows, in three groups, plus what's next.
 *
 *   closing     Date (the Blueprint's closing date)
 *   notes       normalized sideNotes
 *   isRefi      no contract on a refinance
 *   california  adds the next two property-tax due dates (Apr 10 / Dec 10)
 *   today       Date, for "next up"
 *
 * Each row: { id, label, date: Date|null, days?: number|null, sub?: string }.
 */
export function keyDates({ closing, notes, isRefi = false, california = false, today = new Date() }) {
  const n = normalizeSideNotes(notes);
  const ratified = parseYmd(n.ratified);
  const locked = parseYmd(n.lockDate);
  const expires = locked ? addDays(locked, n.lockDays) : null;

  const contract = isRefi
    ? [{ id: "coe", label: "Closing", date: closing }]
    : [
      { id: "ratified", label: "Ratified", date: ratified },
      { id: "appr", label: "Appraisal contingency", date: ratified ? addDays(ratified, n.apprDays) : null, days: n.apprDays },
      { id: "loan", label: "Loan contingency", date: ratified ? addDays(ratified, n.loanDays) : null, days: n.loanDays },
      { id: "coe", label: "Close of escrow", date: closing, days: ratified && closing ? daysBetween(ratified, closing) : null },
    ];

  const lock = [
    { id: "locked", label: "Locked", date: locked },
    { id: "expires", label: "Lock expires", date: expires, days: n.lockDays },
  ];

  const after = [];
  if (closing) {
    if (!isRefi) after.push({ id: "ins", label: "Insurance effective", date: closing });
    // The 1st of the second month after closing.
    after.push({ id: "first", label: "First payment", date: new Date(closing.getFullYear(), closing.getMonth() + 2, 1) });
    if (california) {
      const y = closing.getFullYear();
      [
        { date: new Date(y, 3, 10), sub: "installment 2" },
        { date: new Date(y, 11, 10), sub: "installment 1" },
        { date: new Date(y + 1, 3, 10), sub: "installment 2" },
        { date: new Date(y + 1, 11, 10), sub: "installment 1" },
      ].filter((t) => t.date > closing).slice(0, 2)
        .forEach((t, i) => after.push({ id: `tax${i + 1}`, label: "Property tax due", date: t.date, sub: t.sub }));
    }
  }

  // Days the lock falls short of closing (0 = it covers closing, or no lock yet).
  const lockShort = expires && closing && expires < closing ? daysBetween(expires, closing) : 0;

  const upcoming = [...contract.filter((r) => r.id !== "ratified"), lock[1], ...after.filter((r) => r.id === "first")]
    .filter((r) => r.date && daysBetween(today, r.date) >= 0)
    .sort((a, b) => a.date - b.date);
  const next = upcoming.length ? { id: upcoming[0].id, label: upcoming[0].label, date: upcoming[0].date, days: daysBetween(today, upcoming[0].date) } : null;

  return { contract, lock, after, lockShort, next };
}

/**
 * Conventional PMI at each common down payment, for the "what would more
 * down save me" table.
 *
 *   price    purchase price
 *   rateFor  (ltv fraction) → annual PMI rate as a fraction; the caller owns
 *            the rate card and any chart overrides
 *   downs    down payments to show, in percent
 *
 * Rows: { downPct, loan, ltv, rate, monthly }. At 80% or under there is no
 * PMI, whatever rateFor says.
 */
export function pmiByDown({ price, rateFor, downs = [3, 5, 10, 15, 20] }) {
  const p = Math.max(0, Number(price) || 0);
  return downs.map((downPct) => {
    const ltv = Math.round((100 - downPct) * 100) / 10000;
    const loan = p * ltv;
    const rate = ltv > 0.80 ? Math.max(0, Number(rateFor(ltv)) || 0) : 0;
    return { downPct, loan, ltv, rate, monthly: (loan * rate) / 12 };
  });
}

/**
 * When conventional PMI comes off on the regular payment schedule: the
 * borrower can ask at 80% of the original value, and it ends on its own at
 * 78%. Extra principal or a new appraisal can get there sooner; this is the
 * schedule alone.
 *
 *   loan, annualRate (percent, 7.25), termYears, value (original)
 *   firstPayment   Date of payment 1 (optional; adds a date to each answer)
 *
 * Returns { at80, at78 }, each { n, date } (n = the payment that gets
 * there, date null without firstPayment), or null for one already there or
 * never reached. null overall when the inputs can't make a schedule.
 */
export function pmiDropOff({ loan, annualRate, termYears, value, firstPayment = null }) {
  const L = Number(loan) || 0;
  const V = Number(value) || 0;
  const n = Math.round((Number(termYears) || 0) * 12);
  if (L <= 0 || V <= 0 || n <= 0) return null;
  const mr = (Number(annualRate) || 0) / 100 / 12;
  const pmt = mr > 0 ? (L * mr) / (1 - Math.pow(1 + mr, -n)) : L / n;
  const when = (target) => {
    if (L <= target) return null;
    let bal = L;
    for (let i = 1; i <= n; i++) {
      bal = bal * (1 + mr) - pmt;
      if (bal <= target + 0.005) {
        return { n: i, date: firstPayment ? new Date(firstPayment.getFullYear(), firstPayment.getMonth() + i - 1, 1) : null };
      }
    }
    return null;
  };
  return { at80: when(V * 0.80), at78: when(V * 0.78) };
}

/** "today", "tomorrow", "in 12 days". */
export const inDays = (n) => (n === 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`);

// The side notes dock: its width range and the key the width is kept under.
// Here, not in SideNotesPanel.jsx, so the panel itself can load on demand.
export const SIDE_PANEL_MIN_W = 360;
export const SIDE_PANEL_MAX_W = 640;
export const SIDE_PANEL_W_KEY = "bp_side_notes_w";
