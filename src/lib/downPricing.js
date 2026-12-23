// src/lib/downPricing.js
//
// "Would the rate change if I put less down?" (Chris 2026-12-21, on William
// Morthel's file.) A lender's sheet is priced for ONE loan: the product changes
// with the down payment (no MI at 80% and under, MI above it, high balance once
// the loan passes the conforming limit) and so do the LTV adjustments. A sheet
// priced at 20% down showed a client 7.125% with no points at 5% down, where
// the real cost was 1.553 points.
//
// So every priced sheet remembers what it was priced for, and a sheet is only
// used where it fits:
//   rateLadder.priced  what the matrix's own rungs were priced for
//   rateLadder.alts    the other down payments' sheets, borrower prices only
//                      (rate + points, comp already in, like the rungs)
//   fitsPricing        same LTV pricing band AND same side of the loan limits
//   sheetNow           the ladder to show at today's loan: the matrix, another
//                      down payment's sheet, or none (`misfit`)
//
// A ladder typed by hand has no `priced`, so nothing is known and nothing is
// held back. Purchases only: a refinance has no down payment.
// Pure: no React, no DOM.

import { calcPI } from "./finance.js";
import { checkRows, priceForBorrower, compSettled, escrowAdj, escrowShift } from "./lenderPricing.js";
import { rungFields, sameRate } from "./rateLock.js";

const round2 = (v) => Math.round(v * 100) / 100;
const cents = (v) => Math.round(v * 100) / 100;

/** Top of each LTV pricing band (Fannie and Freddie's price grid). */
export const LTV_EDGES = [30, 60, 70, 75, 80, 85, 90, 95, 97];
export function pricingBand(ltvPct) {
  const p = round2(Number(ltvPct) || 0);
  const i = LTV_EDGES.findIndex((e) => p <= e);
  return i < 0 ? LTV_EDGES.length : i;
}
export const bandLabel = (ltvPct) => {
  const i = pricingBand(ltvPct);
  return i === 0 ? "30% and under" : i >= LTV_EDGES.length ? "over 97%" : `${(LTV_EDGES[i - 1] + 0.01).toFixed(2)} to ${LTV_EDGES[i]}%`;
};

/** Conforming / High Balance / Jumbo, by the county's limits. "" when unknown. */
export function loanClass(loan, limits) {
  const conf = Number(limits?.confLimit) || 0, high = Number(limits?.highBalLimit) || 0;
  if (!(conf > 0) || !(loan > 0)) return "";
  return loan <= conf ? "Conforming" : loan <= Math.max(high, conf) ? "High Balance" : "Jumbo";
}

/** What a sheet for this loan on this price was priced for. */
export function pricedAt({ loan, price, limits, prog = "" }) {
  if (!(loan > 0) || !(price > 0)) return null;
  const ltv = round2((loan / price) * 100);
  return { loan: Math.round(loan), ltv, down: round2(100 - ltv), cls: loanClass(loan, limits), ...(prog ? { prog } : {}) };
}

/** The kind of loan a sheet is priced for (Chris 2026-12-21: more than the
 *  down payment decides a fit). A primary single-family 30-year conventional
 *  sheet never shows on a condo, an investment property, a 15-year or FHA. */
export const progKey = (f) => [f?.loanType, Number(f?.term) || "", f?.occ, f?.prop].map((v) => String(v ?? "").trim()).join("|");
export function progWords(prog) {
  const [loanType, term, occ, prop] = String(prog || "").split("|");
  return [loanType, term ? `${term}-year` : "", String(occ || "").replace(/^Purchase\s+/, ""), prop].filter(Boolean).join(" · ");
}

/** Is a sheet priced there good here? */
export function fitsPricing(priced, now) {
  if (!priced || !now || !(priced.ltv > 0) || !(now.ltv > 0)) return false;
  return pricingBand(priced.ltv) === pricingBand(now.ltv) && (!priced.cls || !now.cls || priced.cls === now.cls)
    && (!priced.prog || !now.prog || priced.prog === now.prog);
}

const cleanRungs = (list) => (Array.isArray(list) ? list : [])
  .filter((r) => r && Number(r.rate) > 0 && Number.isFinite(Number(r.pts)))
  .map((r) => ({ rate: Number(r.rate), pts: Number(r.pts) }));

const cleanPriced = (p) => (p && Number(p.ltv) > 0 && Number(p.loan) > 0
  ? { loan: Number(p.loan), ltv: Number(p.ltv), down: round2(100 - Number(p.ltv)), cls: String(p.cls || ""), ...(p.prog ? { prog: String(p.prog).slice(0, 120) } : {}) } : null);

export function normalizeAlts(v) {
  return (Array.isArray(v) ? v : []).map((a) => {
    const p = cleanPriced(a), rungs = cleanRungs(a?.rungs);
    const esc = Number(a?.esc) > 0 && Number(a.esc) <= 5 ? Number(a.esc) : 0; // its escrow add-on, in points
    return p && rungs.length ? { ...p, product: String(a.product || "").slice(0, 80), rungs, ...(esc ? { esc } : {}) } : null;
  }).filter(Boolean).slice(0, 8);
}

/**
 * The ladder to show at today's loan.
 *   source: "main"  the matrix's own rungs (also when nothing is known)
 *           "alt"   another down payment's sheet
 *           "none"  priced somewhere else, and no sheet fits here: `misfit`
 * `ladder` is safe to hand to buildLadderView; on "alt" it carries that
 * sheet's rungs and the automatic stars.
 */
export function sheetNow(rateLadder, now) {
  const L = rateLadder || {};
  const main = cleanPriced(L.priced);
  const known = !!main && !!now && now.ltv > 0 && (L.rungs || []).length > 0 && !L.estimated;
  if (!known || fitsPricing(main, now)) return { source: "main", ladder: L, priced: main, product: "", misfit: false };
  const alt = normalizeAlts(L.alts).filter((a) => fitsPricing(a, now))
    .sort((a, b) => Math.abs(a.ltv - now.ltv) - Math.abs(b.ltv - now.ltv))[0];
  if (alt) return { source: "alt", ladder: { ...L, rungs: alt.rungs, estimated: false, baseAuto: true, baseIdx: 0, stars: {} }, priced: alt, product: alt.product, misfit: false };
  return { source: "none", ladder: { ...L, rungs: [] }, priced: main, product: "", misfit: true };
}

/** "20% down" / "3.5% down" */
export const downLabel = (d) => `${+Number(d).toFixed(2)}% down`;

/** One line on why nothing is shown, for the client and for the loan officer. */
export function misfitText(priced, now, { lo = "", client = false } = {}) {
  if (!priced || !now) return "";
  if (priced.prog && now.prog && priced.prog !== now.prog) {
    return `These rates were priced for ${progWords(priced.prog)}. This Blueprint is now ${progWords(now.prog)}, which the lender prices on its own sheet. ${client ? `${lo || "Your loan officer"} will send the rates for it.` : "Add the lender's sheet for it on the Pricing tab and your client's rate options come back."}`;
  }
  const cls = priced.cls && now.cls && priced.cls !== now.cls;
  const why = cls ? `At ${downLabel(now.down)} the loan is ${now.cls === "Conforming" ? "a conforming" : now.cls === "High Balance" ? "a high balance" : "a jumbo"} loan, which is priced on its own sheet.`
    : `At ${downLabel(now.down)} the lender prices the loan differently.`;
  return `These rates were priced at ${downLabel(priced.down)}. ${why} ${client ? `${lo || "Your loan officer"} will send the rates for this down payment.` : "Add the lender's sheet for this down payment and your client's rate options come back."}`;
}

/* ── From the loan officer's sheets to the scenario ─────────── */

/**
 * The other down payments' sheets as the scenario keeps them: the borrower's
 * price at each rate, comp in, nothing else. `sheet` is the saved lender sheet
 * (its `alts` are the lender's rows). Empty until the comp is settled.
 */
export function altsForScenario(sheet, { price, limits, term = 30 }) {
  if (!sheet || !(price > 0)) return [];
  return (Array.isArray(sheet.alts) ? sheet.alts : []).map((a) => {
    const loan = Number(a.sheetLoan) > 0 ? Number(a.sheetLoan) : Math.round(price * (1 - (Number(a.down) || 0) / 100));
    if (!compSettled(sheet.comp, loan)) return null;
    const { rungs } = priceForBorrower(checkRows(a.rows, { loan, termYears: term }), { comp: sheet.comp, loan, keep: sheet.keep ?? 6, offRates: !!sheet.offRates });
    const p = pricedAt({ loan, price, limits });
    return p && rungs.length ? { ...p, product: String(a.product || "").slice(0, 80), rungs } : null;
  }).filter(Boolean).sort((a, b) => b.down - a.down);
}

/** The down payment a pasted sheet is for, read off its own loan amount. */
export const downOfSheet = (sheetLoan, price) => (sheetLoan > 0 && price > 0 && sheetLoan < price ? round2((1 - sheetLoan / price) * 100) : null);

/**
 * The rate in use came off one sheet; the loan or the sheet changed under it.
 * Returns the points / credit it has on the new sheet at the new loan, or null
 * when the old figures were not that sheet's (typed by hand) or nothing moves.
 */
export function followSheet({ oldRungs, rungs, rate, discountPts, lenderCredit, oldLoan, loan }) {
  const was = (oldRungs || []).find((r) => sameRate(r.rate, rate)), is = (rungs || []).find((r) => sameRate(r.rate, rate));
  if (!was || !is || !(loan > 0) || !(oldLoan > 0)) return null;
  const a = rungFields(was, oldLoan);
  if (Math.abs(a.discountPts - (Number(discountPts) || 0)) > 0.0006 || Math.abs(a.lenderCredit - (Number(lenderCredit) || 0)) > 1) return null;
  const b = rungFields(is, loan);
  return b.discountPts === a.discountPts && b.lenderCredit === a.lenderCredit ? null : b;
}

/* ── The comparison ─────────────────────────────────────────── */

/** Every priced down payment as a column, most down first. */
export function downColumns(rateLadder, lockSheet) {
  const L = rateLadder || {};
  const main = cleanPriced(L.priced), rungs = cleanRungs(lockSheet || L.rungs);
  const cols = normalizeAlts(L.alts).map((a) => ({ ...a, main: false }));
  if (main && rungs.length && !L.estimated) cols.push({ ...main, product: String(L.product || ""), rungs, main: true });
  // One column per pricing band and loan class: the matrix's own wins.
  const seen = new Set();
  return cols.sort((a, b) => (b.main - a.main)).filter((c) => { const k = `${pricingBand(c.ltv)}|${c.cls}|${c.loan}`; if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => b.down - a.down);
}

/** Rates every column has, highest first. */
export function anchorRates(cols) {
  if (!cols.length) return [];
  return cols[0].rungs.map((r) => r.rate).filter((rt) => cols.every((c) => c.rungs.some((r) => sameRate(r.rate, rt)))).sort((a, b) => b - a);
}

/** The rate priced closest to no points (ties go to the side with no credit). */
export function parRung(rungs) {
  return (rungs || []).reduce((best, r) => {
    if (!best) return r;
    const d = Math.abs(r.pts), bd = Math.abs(best.pts);
    return d < bd - 1e-9 || (Math.abs(d - bd) < 1e-9 && r.pts >= 0 && best.pts < 0) ? r : best;
  }, null);
}

/**
 * Side by side at one rate. `miRate(col)` is the yearly mortgage insurance
 * rate as a fraction; `cashAt({ loan, rate, pts })` is this Blueprint's cash
 * to close with that loan. Dollars always use the column's own loan.
 * The baseline is `baseDown` (the most down when not given).
 */
export function compareDowns({ cols, anchor, term = 30, miRate, cashAt, limits, baseDown }) {
  if (!cols || !cols.length) return null;
  const base0 = cols.find((c) => baseDown != null && Math.abs(c.down - baseDown) < 0.01) || cols[0];
  const one = (c) => {
    const r = c.rungs.find((x) => sameRate(x.rate, anchor)) || null;
    const mi = cents((c.loan * (miRate ? miRate(c) || 0 : 0)) / 12);
    const pi = cents(calcPI(c.loan, anchor, term));
    const par = parRung(c.rungs);
    return {
      down: c.down, loan: c.loan, ltv: c.ltv, cls: c.cls, product: c.product, main: !!c.main,
      pts: r ? r.pts : null, usd: r ? cents((r.pts * c.loan) / 100) : null,
      pi, mi, miPct: c.loan > 0 ? round2(((mi * 12) / c.loan) * 100) : 0, total: cents(pi + mi),
      cash: r && cashAt ? cashAt({ loan: c.loan, rate: anchor, pts: r.pts }) : null,
      par: par ? { rate: par.rate, pts: par.pts, usd: cents((par.pts * c.loan) / 100) } : null,
    };
  };
  const rows = cols.map(one);
  const base = rows[cols.indexOf(base0)];
  rows.forEach((x, i) => {
    x.base = x === base;
    x.dTotal = cents(x.total - base.total);
    x.dUsd = x.usd != null && base.usd != null ? cents(x.usd - base.usd) : null;
    x.dCash = x.cash != null && base.cash != null ? Math.round(x.cash - base.cash) : null;
    x.why = whyLine(x, i > 0 ? rows[i - 1] : null, base, limits);
  });
  return { anchor, rows, base };
}

const usd0 = (v) => "$" + Math.round(Math.abs(v)).toLocaleString("en-US");

/** Why this column costs what it does, against the one with more down. */
export function whyLine(x, prev, base, limits) {
  if (x.base) return "The comparison is against this one.";
  const out = [];
  const from = prev || base;
  if (x.mi > 0 && !(from.mi > 0)) out.push(`Under 20% down, monthly mortgage insurance starts: ${usd0(x.mi)} a month.`);
  const step = x.pts != null && from.pts != null ? x.pts - from.pts : null;
  if (x.cls && from.cls && x.cls !== from.cls) {
    const conf = Number(limits?.confLimit) || 0;
    const over = x.cls === "High Balance" ? `The loan passes the conforming limit${conf ? ` (${usd0(conf)})` : ""}, so it prices as a high balance loan` : `The loan prices as ${x.cls.toLowerCase()}`;
    out.push(`${over}${step != null && Math.abs(step) >= 0.005 ? `: ${Math.abs(step).toFixed(3)} points ${step > 0 ? "more" : "less"} than at ${downLabel(from.down)}` : ""}.`);
  } else if (step != null && Math.abs(step) < 0.005) {
    out.push(`It prices the same as ${downLabel(from.down)}; only the loan size${x.mi !== from.mi ? " and the mortgage insurance" : ""} change${x.mi !== from.mi ? "" : "s"}.`);
  } else if (step != null) {
    out.push(`The price moves ${Math.abs(step).toFixed(3)} points ${step > 0 ? "up" : "down"} from ${downLabel(from.down)}${pricingBand(x.ltv) !== pricingBand(from.ltv) ? ": a higher loan-to-value band" : ""}.`);
  }
  return out.join(" ");
}

/**
 * The why lines for the client (Chris 2026-12-22): what the comparison email
 * can carry. The figures are already on the email's board, so this is only
 * why the cost moves at each down payment. A borrower reads down payment,
 * never loan-to-value, so the band is said as a pricing tier.
 */
export function clientWhy({ cmp, price = 0, lockLine = "" }) {
  if (!cmp || cmp.rows.length < 2) return "";
  const lines = cmp.rows.filter((x) => !x.base && x.why)
    .map((x) => `${downLabel(x.down)}: ${x.why.replace(": a higher loan-to-value band", ": less down puts the loan in a higher pricing tier")}`);
  if (!lines.length) return "";
  return [
    `At ${(+cmp.anchor).toFixed(3)}%${price > 0 ? ` on the ${usd0(price)} home` : ""}:`,
    "", ...lines, "",
    `Taxes and insurance are the same in every case.${lockLine ? ` ${lockLine}.` : ""}`,
  ].join("\n");
}

/** "no points" / "$1,173 in points" / "a $10,200 credit" */
export const costWords = (usd) => (usd == null ? "not priced at this rate" : Math.abs(usd) < 50 ? "no points" : usd < 0 ? `a ${usd0(usd)} credit` : `${usd0(usd)} in points`);

/**
 * A short text for the client, built from the comparison. Plain words, whole
 * dollars, and the loan officer's own name is left to the sender.
 */
export function clientText({ cmp, first = "", price = 0, lockLine = "", limits }) {
  if (!cmp || cmp.rows.length < 2) return "";
  const rate = `${(+cmp.anchor).toFixed(3)}%`;
  const lines = cmp.rows.map((x) => {
    const pay = x.mi > 0 ? `${usd0(x.total)} a month (${usd0(x.pi)} principal and interest + ${usd0(x.mi)} mortgage insurance)` : `${usd0(x.pi)} a month principal and interest, no mortgage insurance`;
    return `${downLabel(x.down)} (${usd0(x.loan)} loan): ${costWords(x.usd)}, ${pay}.`;
  });
  const jump = cmp.rows.find((x, i) => i > 0 && x.cls && cmp.rows[i - 1].cls && x.cls !== cmp.rows[i - 1].cls && x.pts != null && cmp.rows[i - 1].pts != null && x.pts - cmp.rows[i - 1].pts > 0.25);
  const conf = Number(limits?.confLimit) || 0;
  const why = jump ? `The jump at ${downLabel(jump.down)} is the loan size, not the down payment itself: over ${conf ? usd0(conf) : "the conforming limit"} it is a high balance loan, and the lender prices those higher.` : "";
  return [
    `${first ? `Hi ${first}, here` : "Here"} is what a smaller down payment does at ${rate}${price > 0 ? ` on the ${usd0(price)} home` : ""}:`,
    "", ...lines, "", why,
    `Taxes and insurance are the same in every case.${lockLine ? ` ${lockLine}.` : ""}`,
  ].filter((l, i, a) => l !== "" || (a[i - 1] !== "" && i > 0)).join("\n").trim();
}

/* ── The file's pricing book (Chris 2026-12-21) ─────────────────
   Every lender sheet priced for one client lives on the Pricing tab (loan
   officers only, saved through Ops). A scenario pulls from it: the sheet that
   fits is the matrix, the other sheets for the same kind of loan ride along as
   `alts`, so the client's own changes still land on the right one. */

/** What one of the book's sheets was priced for. */
export function sheetPriced(s) {
  const loan = Number(s?.sheetLoan) || 0, price = Number(s?.f?.price) || 0;
  if (!(loan > 0) || !(price > 0)) return null;
  const ltv = round2((loan / price) * 100);
  return { loan: Math.round(loan), ltv, down: round2(100 - ltv), cls: String(s.f.cls || ""), prog: progKey(s.f) };
}

/** Each sheet as borrower prices (comp in): every rate on it, never trimmed
 *  around par. Skipped until the comp is settled. */
export function bookLadders(book, { escrowed } = {}) {
  return (Array.isArray(book?.sheets) ? book.sheets : []).map((s) => {
    const p = sheetPriced(s);
    if (!p || !compSettled(book.comp, p.loan)) return null;
    // A sheet with an escrow add-on is priced for the scenario's own answer:
    // tax and insurance both in the payment, or not (Chris 2026-12-23).
    const esc = escrowAdj(s.escrow);
    const { rungs } = priceForBorrower(checkRows(s.rows, { loan: p.loan, termYears: Number(s.f.term) || 30 }), { comp: book.comp, loan: p.loan, keep: 0, offRates: true, adj: escrowShift(esc, escrowed) }); // every rate on the sheet (Chris 2026-12-21)
    return rungs.length ? { ...p, id: s.id, product: String(s.product || "").slice(0, 80), asOf: s.asOf || "", rungs, esc: esc ? esc.pts : 0 } : null;
  }).filter(Boolean);
}

const nearest = (list, now) => [...list].sort((a, b) => Math.abs(a.ltv - now.ltv) - Math.abs(b.ltv - now.ltv))[0];
const sameSheet = (a, b) => !!a && !!b && a.loan === b.loan && (a.prog || "") === (b.prog || "");

/**
 * What the scenario's rate ladder takes from the book at `now` ({ ltv, cls,
 * prog }). The matrix is the sheet that fits; with none fitting it stays on
 * the sheet it had (else the one with the most down), and `sheetNow` holds it
 * back from the client. Null when the book has no sheet for this kind of loan.
 */
export function bookForScenario(book, now, current) {
  if (!now) return null;
  const all = bookLadders(book, { escrowed: now.escrowed }).filter((l) => l.prog === now.prog);
  if (!all.length) return null;
  const fits = all.filter((l) => fitsPricing(l, now));
  const main = (fits.length ? nearest(fits, now) : null) || all.find((l) => sameSheet(l, current?.priced)) || [...all].sort((a, b) => b.down - a.down)[0];
  const pick = ({ loan, ltv, down, cls, prog }) => ({ loan, ltv, down, cls, prog });
  const alts = all.filter((l) => l !== main).sort((a, b) => b.down - a.down).slice(0, 8);
  // `escrow` rides on the ladder when any of its sheets has the add-on: what
  // the rungs are priced for now, so a client's own switch can move them
  // (escrowReprice) on a device that has no pricing book.
  const hasEsc = now.escrowed !== undefined && now.escrowed !== null && (main.esc > 0 || alts.some((l) => l.esc > 0));
  return {
    rungs: main.rungs, priced: pick(main), product: main.product, asOf: main.asOf, id: main.id,
    alts: alts.map((l) => ({ ...pick(l), product: l.product, rungs: l.rungs, ...(l.esc ? { esc: l.esc } : {}) })),
    escrow: hasEsc ? { pts: main.esc, escrowed: !!now.escrowed } : null,
  };
}

/** The ladder's escrow add-on, or null: { pts, escrowed }. `pts` is the sheet
 *  in the matrix's own; `escrowed` is what every rung is priced for now. */
export function ladderEscrow(L) {
  const e = L?.escrow;
  if (!e || typeof e !== "object") return null;
  const pts = Number(e.pts) > 0 && Number(e.pts) <= 5 ? Number(e.pts) : 0;
  return { pts, escrowed: !!e.escrowed };
}

const r3 = (v) => Math.round(v * 1000) / 1000;
/**
 * The scenario's escrow answer changed under a ladder that carries the add-on:
 * every rung moves by its sheet's add-on, off when tax and insurance both go
 * into the payment, back on when they come out. Null when nothing moves. The
 * same figures the pricing book gives (bookForScenario), for a device without
 * the book: the client's.
 */
export function escrowReprice(L, escrowed) {
  const e = ladderEscrow(L);
  if (!e || e.escrowed === !!escrowed || L.estimated) return null;
  const move = (rungs, pts) => (pts > 0 ? cleanRungs(rungs).map((r) => ({ rate: r.rate, pts: r3(r.pts + (escrowed ? -pts : pts)) })) : rungs);
  return {
    ...L, rungs: move(L.rungs, e.pts), escrow: { pts: e.pts, escrowed: !!escrowed },
    ...(Array.isArray(L.alts) ? { alts: L.alts.map((a) => (Number(a?.esc) > 0 ? { ...a, rungs: move(a.rungs, Number(a.esc)) } : a)) } : {}),
  };
}

/** The add-on the sheet shown at today's loan carries, in points (0 = none). */
export function escrowPtsNow(L, now) {
  const e = ladderEscrow(L);
  if (!e) return 0;
  const eff = sheetNow(L, now);
  if (eff.misfit) return 0;
  return eff.source === "alt" ? (Number(eff.priced?.esc) > 0 ? Number(eff.priced.esc) : 0) : e.pts;
}

const rungsKey = (list) => (list || []).map((r) => `${+r.rate}:${+r.pts}`).join(",");
/** Does the ladder already hold exactly this pull? */
export function sameBookPull(L, next) {
  if (!L || !next) return false;
  const a = (x) => [x.loan, x.ltv, x.cls, x.prog || "", x.product || "", x.esc || 0, rungsKey(x.rungs)].join("|");
  const e = (x) => (x ? `${Number(x.pts) || 0}:${!!x.escrowed}` : "");
  return !!L.book && e(L.escrow) === e(next.escrow) && sameSheet(L.priced, next.priced) && (L.priced?.cls || "") === next.priced.cls && rungsKey(L.rungs) === rungsKey(next.rungs)
    && (L.product || "") === next.product && normalizeAlts(L.alts).map(a).join(";") === next.alts.map(a).join(";");
}
