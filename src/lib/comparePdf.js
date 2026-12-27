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
    // Prepaids apart from credits (Chris 2026-12-22). Prepaids are what is left
    // of cash to close once the other rows are out, so the rows always add up.
    credits: Number(m.credits) || 0, payoffs: Number(m.payoffs) || 0,
    prepaids: (m.cashToClose || 0) - (m.downAmt || 0) - (m.closingCosts || 0) - (Number(m.payoffs) || 0) + (Number(m.credits) || 0),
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

// ── Short names and what the options share (Chris 2026-12-21) ──────────────
// "Conv. - 20% - 4934 Stoneridge Court" four times over muddies the page: the
// address is the same home every time. A name is cut into its parts; a part
// every option carries, and the property's own address, are said once (in the
// document's header) and dropped from the name. What is left is the
// difference: "20% down". Names that would collide keep their full form.
const SPLIT = /\s+[-–—·|]\s+|\s*,\s+/;
const norm = v => String(v || "").toLowerCase().replace(/[^a-z0-9%.]+/g, " ").trim();
const streetOf = st => (!st || st.propertyTBD) ? "" : String(st.propertyAddress || "").split(",")[0].trim();

const TYPE_ABBR = { Conventional: "Conv." };
const typeWord = t => TYPE_ABBR[t] || String(t || "").trim();
const isPctSeg = k => /^\d+(\.\d+)?%( down( payment)?)?$/.test(k);

/**
 * entries ({ name, metrics, state }) → { [name]: short name }
 * A name is the loan type and the percent down ("Conv. · 20% down": Chris,
 * "what loan type and what percentage down"), plus whatever in the saved name
 * says something more (a second home's street, "with buydown").
 */
export function shortNames(entries = []) {
  const list = entries.filter(Boolean);
  const parts = list.map(e => String(e.name || "").split(SPLIT).map(x => x.trim()).filter(Boolean));
  const streets = new Set(list.map(e => norm(streetOf(e.state))).filter(Boolean));
  const oneHome = streets.size <= 1;
  const shorts = list.map((e, i) => {
    const m = e.metrics || {};
    const tw = norm(typeWord(m.loanType)), tf = norm(m.loanType);
    const extra = parts[i].filter(seg => {
      const k = norm(seg);
      if (!k || isPctSeg(k) || k === tw || k === tf || k === tw.replace(/\.$/, "")) return false;
      if (oneHome && streets.has(k)) return false;
      return !(list.length > 1 && parts.every(ps => ps.some(x => norm(x) === k)));
    });
    // "20% (2)" is the percent again plus a copy mark: keep only the mark.
    const more = extra.map(seg => seg.replace(/^\d+(\.\d+)?%\s*(down( payment)?)?\s*/i, "").trim()).filter(Boolean);
    const base = [typeWord(m.loanType), m.downPct != null ? `${pctTxt(m.downPct)} down` : ""].filter(Boolean).join(" · ");
    return [base, ...more].filter(Boolean).join(" · ") || String(e.name || "");
  });
  const out = {};
  list.forEach((e, i) => { out[e.name] = shorts.filter(x => norm(x) === norm(shorts[i])).length > 1 ? e.name : shorts[i]; });
  return out;
}

/** The loan officer's Points switch on Compare (this device; on until switched off). */
export function savedComparePoints() {
  try { return localStorage.getItem("bp_compare_points") !== "0"; } catch { return true; }
}
/** An option's points or lender credit as one cell: "$12,538 · 1.553 pts", "−$10,838 credit", "None". */
export function pointsText(m) {
  const pts = Number(m.points) || 0, cr = Number(m.lenderCredit) || 0;
  // A credit says its points too (Chris 2026-12-22): $16 on $800,000 is 0.002.
  const inPts = v => (m.loan > 0 ? ` · ${(v / m.loan * 100).toFixed(3).replace(/0+$/, "").replace(/\.$/, "") || "0"} pts` : "");
  if (pts > 0.5) return `${usd(pts)}${inPts(pts)}`;
  if (cr > 0.5) return `−${usd(cr)} credit${inPts(cr)}`;
  return "None";
}

const OCC = { "Purchase Primary": "Primary residence", "Purchase 2nd Home": "Second home", "Purchase Investment": "Investment property", "Refi 2nd Home": "Second home", "Refi Investment": "Investment property" };
const same = vals => vals.length > 0 && vals.every(v => v != null && v !== "" && v === vals[0]) ? vals[0] : null;

/** What every option shares, for the header: each key only when all agree. */
export function compareShared(all = []) {
  const st = all.map(c => c.e.state || null);
  const street = same(st.map(streetOf));
  const cityLine = x => !x ? "" : [x.city, [x.propertyState, x.propertyZip].filter(Boolean).join(" ")].filter(Boolean).join(", ");
  const full = same(st.map(x => (!x || x.propertyTBD) ? "" : String(x.propertyAddress || "").trim()));
  const loc = same(st.map(cityLine));
  return {
    address: street ? (full && full.includes(",") ? full : [street, loc].filter(Boolean).join(", ")) : (loc || null),
    hasStreet: !!street,
    propType: same(all.map(c => c.m.propType || (c.e.state && c.e.state.propType) || "")),
    occupancy: (v => v ? (OCC[v] || String(v).replace(/^Purchase\s+/, "")) : null)(same(all.map(c => c.m.loanPurpose || (c.e.state && c.e.state.loanPurpose) || ""))),
    price: Math.max(...all.map(c => c.m.salesPrice || 0)) - Math.min(...all.map(c => c.m.salesPrice || 0)) < 1 ? all[0].m.salesPrice : null,
    rate: Math.max(...all.map(c => c.m.rate || 0)) - Math.min(...all.map(c => c.m.rate || 0)) < 0.0005 ? all[0].m.rate : null,
    // Loan type and term are two facts (Chris 2026-12-22): Conv. against FHA
    // on the same 30 years still says the term once, up top.
    loanType: same(all.map(c => String(c.m.loanType || ""))),
    term: same(all.map(c => (c.m.term ? `${c.m.term}-yr fixed` : ""))),
  };
}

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
// is named between options that read the same). The board on screen
// (CompareBoard) paints its green by the same rule as the PDF and the email.
export function bestIndex(vals, tol) {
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
export function buildComparePdf({ all = [], picked = [], letterOf = () => "", borrowerName = "", lo = {}, sortLabel = "", lined = "", link = "", points = true } = {}) {
  if (all.length < 2) return null;
  const cols = (picked.length ? picked : all).slice(0, PDF_MAX_COLS);
  const anyRent = all.some(c => (c.m.rent || 0) > 0);
  const shared = compareShared(all), short = shortNames(all.map(c => c.e));
  // The header says once what every option shares; the board keeps only the
  // columns that differ. Down payment, never loan-to-value: that is how a
  // borrower reads it (Chris 2026-12-21).
  const facts = [
    shared.address && [shared.hasStreet ? "Property" : "Location", shared.address],
    shared.propType && ["Property type", shared.propType],
    shared.occupancy && ["Occupancy", shared.occupancy],
    shared.price != null && ["Purchase price", usd(shared.price)],
    shared.loanType && ["Loan type", shared.loanType],
    shared.term && ["Term", shared.term],
    shared.rate != null && ["Rate", rateTxt(shared.rate)],
  ].filter(Boolean).map(([label, value]) => ({ label, value }));
  const BOARD = [
    shared.price == null && ["price", "Price", c => usd(c.m.salesPrice), null, BOARD_GET.price],
    // The percent has its own column, so it is said once (Chris 2026-12-22):
    // loan type, down (%), down ($), loan amount, payment, cash to close, 5-yr cost.
    ["downPct", "Down", c => pctTxt(c.m.downPct), null, c => c.m.downPct],
    ["down", "Down payment", c => usd(c.m.downAmt), null, BOARD_GET.down],
    ["loan", "Loan amount", c => usd(c.m.loan), null, c => c.m.loan],
    shared.rate == null && ["rate", "Rate", c => rateTxt(c.m.rate), 0.0005, BOARD_GET.rate],
    ["net", anyRent ? "Net payment" : "Payment", c => `${usd(c.d.net)}/mo`, 3, BOARD_GET.net],
    ["cash", "Cash to close", c => usd(c.m.cashToClose), 300, BOARD_GET.cash],
    ["cost5", "5-yr cost", c => usd(c.d.cost5), 300, BOARD_GET.cost5],
  ].filter(Boolean);
  const board = {
    keys: BOARD.map(([k]) => k),
    heads: BOARD.map(([, l]) => l),
    rows: all.map(c => ({ letter: letterOf(c.e.name), name: emailTitle(short[c.e.name] || c.e.name), spec: [!shared.loanType && c.m.loanType, !shared.term && c.m.term && `${c.m.term}-yr fixed`].filter(Boolean).join(" · "), cells: BOARD.map(([, , f]) => f(c)) })),
    best: BOARD.map(([, , , tol, get]) => tol == null ? -1 : bestIndex(all.map(get), tol)),
  };

  const line = (label, get, { fmt = usd, suffix = "", tol = null, band = false, skipZero = false } = {}) => {
    const vals = cols.map(get);
    if (skipZero && vals.every(v => !(v > 0.5))) return null;
    return { label, band, cells: vals.map(v => (skipZero && !(v > 0.5)) || v == null ? "—" : `${fmt(v)}${suffix}`), best: tol == null ? -1 : bestIndex(vals, tol) };
  };
  const sections = [
    { title: "Monthly payment", rows: [
      // Only the totals say "/mo" (Chris 2026-12-22): the section is named Monthly payment.
      line("Principal", c => c.d.principal, {}),
      line("Interest", c => c.d.interest, {}),
      line("Tax", c => c.m.monthlyTax || 0, { skipZero: true }),
      line("Insurance", c => c.m.ins || 0, { skipZero: true }),
      line("Mortgage insurance", c => c.m.mi || 0, { skipZero: true }),
      line("HELOC & other", c => c.d.other, { skipZero: true }),
      line("HOA", c => c.m.hoaM || 0, { skipZero: true }),
      anyRent ? line("Total payment", c => c.m.monthlyPayment, { suffix: "/mo" }) : null,
      anyRent ? line("Unit rents", c => c.m.rent || 0, { fmt: v => `−${usd(v)}`, skipZero: true }) : null,
      line(anyRent ? "Net payment" : "Total payment", c => c.d.net, { suffix: "/mo", tol: 3, band: true }),
    ] },
    { title: "Cash to close", rows: [
      line("Down payment", c => c.m.downAmt),
      line("Closing costs", c => c.m.closingCosts),
      // Points sit inside closing costs: shown beside them, never added twice.
      points && cols.some(c => (c.m.points || 0) > 0.5 || (c.m.lenderCredit || 0) > 0.5)
        ? { label: "Points (in closing costs)", band: false, best: -1, cells: cols.map(c => pointsText(c.m)) } : null,
      line("Prepaids", c => c.d.prepaids),
      line("Debts paid at closing", c => c.d.payoffs, { skipZero: true }),
      line("Credits", c => c.d.credits, { fmt: v => `−${usd(v)}`, skipZero: true }),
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
    sortLabel, lined, facts, link: String(link || ""),
    board,
    options: cols.map(c => ({ letter: letterOf(c.e.name), name: short[c.e.name] || c.e.name, sub: `${usd(c.m.downAmt)} down`, est: !c.e.isCurrent || !!c.adj })),
    partial: cols.length < all.length,
    sections,
    lo: {
      loanOfficer: lo.loanOfficer || "", loNmls: lo.loNmls || "", loPhone: lo.loPhone || "", loEmail: lo.loEmail || "",
      companyName: lo.companyName || "", companyNmls: lo.companyNmls || "",
    },
  };
}

const EMAIL_MAX = 4;

// In the email an option reads top to bottom (Chris 2026-12-22): the loan
// type spelled out, then "15% Down", then the dollars. So the percent leaves
// the short name (it heads the Down column) and "Conv." is written in full.
const emailTitle = (name) => {
  const parts = String(name).split(" · ");
  const rest = parts.filter(p => !/^\d+(\.\d+)?% down$/i.test(p));
  if (rest.length === parts.length || !rest.length) return name;
  return rest.map((p, i) => (i === 0 ? p.replace(/^Conv\./, "Conventional") : p)).join(" · ");
};

/**
 * The email's figures: the three "lowest" lines (the plain-text copy), and on
 * the array's `board` the at-a-glance table the HTML email draws in their
 * place (Chris 2026-12-22: the fourth box sat empty; the board says it all).
 * Each cell carries its text, how full its bar is, and how far it is from the
 * best, so the email works nothing out.
 */
export function compareEmailFigures({ all: every = [], picked = [], letterOf = null } = {}) {
  if (every.length < 2) return [];
  // An email is not the place for twelve rows (Chris 2026-12-22): past four
  // options it carries the four the breakdown covers, and says how many more
  // are on the PDF. The lowest marks are among the ones shown.
  const all = every.length > EMAIL_MAX ? (picked.length >= 2 ? picked : every).slice(0, EMAIL_MAX) : every;
  const out = [], short = shortNames(all.map(c => c.e));
  const pick = (label, key, tol, fmt) => {
    const i = bestIndex(all.map(BOARD_GET[key]), tol);
    if (i >= 0) out.push({ label, value: fmt(BOARD_GET[key](all[i])), sub: short[all[i].e.name] || all[i].e.name });
  };
  pick("Lowest payment", "net", 3, v => `${usd(v)}/mo`);
  pick("Least cash to close", "cash", 300, usd);
  pick("Lowest 5-year cost", "cost5", 300, usd);
  const anyRent = all.some(c => (c.m.rent || 0) > 0.5);
  const COLS = [
    ["down", "Down", null, c => `${pctTxt(c.m.downPct)} Down`, ""],
    ["net", anyRent ? "Net payment" : "Payment", 3, c => usd(c.d.net), "/mo"],
    ["cash", "Cash to close", 300, c => usd(c.m.cashToClose), ""],
    ["cost5", "5-yr cost", 300, c => usd(c.d.cost5), ""],
  ].filter(([k]) => all.every(c => Number.isFinite(BOARD_GET[k](c))));
  const cols = COLS.map(([key, head, tol, fmt, unit]) => {
    const vals = all.map(BOARD_GET[key]);
    const max = Math.max(...vals.map(v => Math.abs(v)), 1);
    const best = tol == null ? -1 : bestIndex(vals, tol);
    const low = Math.min(...vals);
    return { key, head, cells: all.map((c, i) => ({
      text: fmt(c), unit, best: i === best,
      fill: Math.max(4, Math.min(100, Math.round(Math.abs(vals[i]) / max * 100))),
      note: key === "down" ? usd(c.m.downAmt) : i === best ? "Lowest" : vals[i] - low > (tol || 0) ? `+${usd(vals[i] - low)}` : "",
    })) };
  });
  // Nothing to tell apart: no panel at all, as before.
  if (!out.length) return out;
  out.board = {
    more: every.length - all.length,
    heads: cols.map(c => c.head),
    rows: all.map((c, i) => ({ letter: letterOf ? letterOf(c.e.name) : String.fromCharCode(65 + i), name: emailTitle(short[c.e.name] || c.e.name), cells: cols.map(col => col.cells[i]) })),
  };
  return out;
}
