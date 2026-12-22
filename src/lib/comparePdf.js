// src/lib/comparePdf.js
//
// The comparison as a document (Chris 2026-12-21: "save a PDF or send the PDF
// from here"). One builder, read by the foot of the Compare tab and by the
// Share tab's "Comparison PDF" pick, so the two can never disagree: the
// at-a-glance table (every option, the best in each column marked) and the
// breakdown of up to four of them. Plain data out; lib/ComparePdf.jsx only
// draws it. Figures are the ones Compare shows: nothing is worked out here
// beyond compareDetail, which Compare itself reads.
import { netOf } from "./compareLens.js";
import { DEFAULT_SORT, SORT_KEYS, parseSort, sortItems } from "./compareSort.js";

export const PDF_MAX_COLS = 4;
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** What a Compare column needs beyond the option's own metrics. */
export function compareDetail(m) {
  const r = (Number(m.rate) || 0) / 1200, loan = Number(m.loan) || 0, pi = Number(m.pi) || 0;
  const interest = loan * r;
  let bal = loan, int5 = 0;
  for (let i = 0; i < 60; i++) { const it = bal * r; int5 += it; bal = Math.max(0, bal - (pi - it)); }
  const cost5 = m.costSeries ? m.costSeries[Math.min(5, m.costSeries.length - 1)] : null;
  // Whatever the payment carries beyond PITI + MI + HOA (a piggyback HELOC,
  // live-engine extras) gets its own line so the rows add up to the total.
  const other = (m.monthlyPayment || 0) - (pi + (m.monthlyTax || 0) + (m.ins || 0) + (m.mi || 0) + (m.hoaM || 0));
  return {
    interest, principal: Math.max(0, pi - interest), int5, cost5,
    mi5: cost5 != null ? Math.max(0, cost5 - int5 - (m.closingCosts || 0)) : (m.mi || 0) * 60,
    other: other > 0.5 ? other : 0, net: netOf(m),
    prepaids: (m.cashToClose || 0) - (m.downAmt || 0) - (m.closingCosts || 0),
    equity5: m.loanType === "HELOC" ? null : (m.salesPrice || 0) - bal,
  };
}

export const BOARD_GET = {
  price: c => c.m.salesPrice, down: c => c.m.downAmt, rate: c => c.m.rate,
  net: c => c.d.net, cash: c => c.m.cashToClose, cost5: c => c.d.cost5,
};

const usd = v => (v == null || !isFinite(v)) ? "—" : `${v < 0 ? "−" : ""}$${Math.round(Math.abs(v)).toLocaleString("en-US")}`;
const pctTxt = v => `${Number(v).toFixed(Math.abs(v - Math.round(v)) < 0.05 ? 0 : 1)}%`;
const rateTxt = v => `${Number(v).toFixed(3).replace(/0+$/, "").replace(/\.$/, "")}%`;

/** The saved sort for purchases on this device (Saved order when never picked). */
export function savedCompareSort() {
  try { return parseSort(localStorage.getItem("bp_compare_sort"), SORT_KEYS) || DEFAULT_SORT; } catch { return DEFAULT_SORT; }
}

/**
 * Columns from the Compare tab's own data, as entered (no "line them up"),
 * for a place that has no Compare on screen (the Share tab).
 * → { all: every purchase option in the saved order, picked: the four broken down }
 */
export function compareColsFrom(compareData, sort = DEFAULT_SORT) {
  const list = (compareData || []).filter(e => e.metrics && !e.metrics.isRefi);
  const letterOf = name => LETTERS[Math.max(0, list.findIndex(e => e.name === name))] || "?";
  const all = sortItems(list.map(e => ({ e, m: e.metrics, d: compareDetail(e.metrics), adj: false })), sort, BOARD_GET);
  const first = [list.find(e => e.isCurrent), ...list.filter(e => !e.isCurrent)].filter(Boolean).slice(0, PDF_MAX_COLS);
  return { all, picked: all.filter(c => first.includes(c.e)), letterOf };
}

// The lowest in a list, or -1 when two are within the tolerance (no winner
// is named between options that read the same).
function bestIndex(vals, tol) {
  const ok = vals.map((v, i) => [v, i]).filter(([v]) => v != null && isFinite(v)).sort((a, b) => a[0] - b[0]);
  if (ok.length < 2 || Math.abs(ok[1][0] - ok[0][0]) < tol) return -1;
  return ok[0][1];
}

/**
 * @param all     every option's column ({ e, m, d }), in the order shown
 * @param picked  the (up to four) columns the breakdown covers, same order
 * @param letterOf name → the option's letter
 * → plain data for ComparePdf, or null with fewer than two options.
 */
export function buildComparePdf({ all = [], picked = [], letterOf = () => "", borrowerName = "", lo = {}, sortLabel = "", lined = "" } = {}) {
  if (all.length < 2) return null;
  const cols = (picked.length ? picked : all).slice(0, PDF_MAX_COLS);
  const anyRent = all.some(c => (c.m.rent || 0) > 0);
  const BOARD = [
    ["price", "Price", c => usd(c.m.salesPrice), null],
    ["down", "Down", c => `${usd(c.m.downAmt)} · ${pctTxt(c.m.downPct)}`, null],
    ["rate", "Rate", c => rateTxt(c.m.rate), 0.0005],
    ["net", anyRent ? "Net payment" : "Payment", c => `${usd(c.d.net)}/mo`, 3],
    ["cash", "Cash to close", c => usd(c.m.cashToClose), 300],
    ["cost5", "5-yr cost", c => usd(c.d.cost5), 300],
  ];
  const board = {
    heads: BOARD.map(([, l]) => l),
    rows: all.map(c => ({ letter: letterOf(c.e.name), name: c.e.name, spec: `${c.m.loanType} · ${c.m.term}-yr`, cells: BOARD.map(([, , f]) => f(c)) })),
    best: BOARD.map(([k, , , tol]) => tol == null ? -1 : bestIndex(all.map(BOARD_GET[k]), tol)),
  };

  const line = (label, get, { fmt = usd, suffix = "", tol = null, band = false, skipZero = false } = {}) => {
    const vals = cols.map(get);
    if (skipZero && vals.every(v => !(v > 0.5))) return null;
    return { label, band, cells: vals.map(v => (skipZero && !(v > 0.5)) || v == null ? "—" : `${fmt(v)}${suffix}`), best: tol == null ? -1 : bestIndex(vals, tol) };
  };
  const sections = [
    // Price, down and rate are on the board above: only what it leaves out.
    { title: "The loan", rows: [
      line("Loan amount", c => c.m.loan),
      { label: "Loan to value", band: false, best: -1, cells: cols.map(c => pctTxt((c.m.ltv != null ? c.m.ltv : (c.m.loan || 0) / (c.m.salesPrice || 1)) * 100)) },
    ] },
    { title: "Monthly payment", rows: [
      line("Principal", c => c.d.principal, { suffix: "/mo" }),
      line("Interest", c => c.d.interest, { suffix: "/mo" }),
      line("Tax", c => c.m.monthlyTax || 0, { suffix: "/mo", skipZero: true }),
      line("Insurance", c => c.m.ins || 0, { suffix: "/mo", skipZero: true }),
      line("Mortgage insurance", c => c.m.mi || 0, { suffix: "/mo", skipZero: true }),
      line("HELOC & other", c => c.d.other, { suffix: "/mo", skipZero: true }),
      line("HOA", c => c.m.hoaM || 0, { suffix: "/mo", skipZero: true }),
      anyRent ? line("Total payment", c => c.m.monthlyPayment, { suffix: "/mo" }) : null,
      anyRent ? line("Unit rents", c => c.m.rent || 0, { fmt: v => `−${usd(v)}`, suffix: "/mo", skipZero: true }) : null,
      line(anyRent ? "Net payment" : "Total payment", c => c.d.net, { suffix: "/mo", tol: 3, band: true }),
    ] },
    { title: "Cash to close", rows: [
      line("Down payment", c => c.m.downAmt),
      line("Closing costs", c => c.m.closingCosts),
      line("Prepaids and credits", c => c.d.prepaids),
      line("Cash to close", c => c.m.cashToClose, { tol: 300, band: true }),
    ] },
    { title: "Over the first 5 years", rows: [
      line("Interest", c => c.d.int5),
      line("Mortgage insurance", c => c.d.mi5, { skipZero: true }),
      line("Closing costs", c => c.m.closingCosts),
      line("Cost to borrow, 5 years", c => c.d.cost5, { tol: 300, band: true }),
      line("Equity after 5 years, no appreciation", c => c.d.equity5),
    ] },
  ].map(s => ({ ...s, rows: s.rows.filter(Boolean) }));

  return {
    borrowerName: String(borrowerName || "").trim(),
    count: all.length,
    sortLabel, lined,
    board,
    options: cols.map(c => ({ letter: letterOf(c.e.name), name: c.e.name, est: !c.e.isCurrent || !!c.adj })),
    partial: cols.length < all.length,
    sections,
    lo: {
      loanOfficer: lo.loanOfficer || "", loNmls: lo.loNmls || "", loPhone: lo.loPhone || "", loEmail: lo.loEmail || "",
      companyName: lo.companyName || "", companyNmls: lo.companyNmls || "",
    },
  };
}

/** Headline figures for the email's panel: who is lowest on each of the three. */
export function compareEmailFigures({ all = [] } = {}) {
  if (all.length < 2) return [];
  const out = [];
  const pick = (label, key, tol, fmt) => {
    const i = bestIndex(all.map(BOARD_GET[key]), tol);
    if (i >= 0) out.push({ label, value: fmt(BOARD_GET[key](all[i])), sub: all[i].e.name });
  };
  pick("Lowest payment", "net", 3, v => `${usd(v)}/mo`);
  pick("Least cash to close", "cash", 300, usd);
  pick("Lowest 5-year cost", "cost5", 300, usd);
  return out;
}
