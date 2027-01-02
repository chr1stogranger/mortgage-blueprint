// The home someone owns and lives in today, for the Tax Savings "Current"
// column and the before side of the tax estimate (Chris 2026-12-06).
//
// It is the REO row marked Primary or Departing (never the "(Subj)" row, which
// is the home being bought). Property tax is the row's monthly Tax × 12.
// Mortgage interest is each linked Mortgage / HELOC's balance × its rate from
// the Debts tab. Nothing is guessed: a row with no tax typed in, or a lien
// with no rate, is reported as unknown and counted as $0.

import { reoTypedHeloc, reoTypedMortgage } from "./reoDti.js";

const num = (v) => Number(v) || 0;
const isLien = (d) => d && (d.type === "Mortgage" || d.type === "HELOC");
const isSubject = (r) => /\(Subj\)\s*$/.test(String(r.occupancy || ""));

/** The row for the home they live in now: Departing first, then Primary. */
export function currentHomeRow(reos = []) {
  const rows = (reos || []).filter((r) => r && !isSubject(r));
  return rows.find((r) => r.occupancy === "Departing")
    || rows.find((r) => (r.occupancy ? String(r.occupancy).startsWith("Primary") : r.propUse === "Primary"))
    || null;
}

/**
 * @returns {null | { id, address:string, yearlyTax:number, taxKnown:boolean,
 *   mortInt:number, loan:number, rateKnown:boolean, rate:number|null }}
 *   null when no home is owned (renting). `rate` is the balance-weighted rate
 *   of the liens that have one.
 */
export function currentHomeForTax(reos = [], debts = []) {
  const r = currentHomeRow(reos);
  if (!r) return null;
  const linked = (debts || []).filter((d) => isLien(d) && d.linkedReoId === String(r.id) && num(d.balance) > 0);
  // A loan typed on the row has no rate to work interest from.
  const typedBal = reoTypedHeloc(r, debts).balance + reoTypedMortgage(r, debts).balance;
  const loan = linked.reduce((s, d) => s + num(d.balance), 0) + typedBal;
  const rated = linked.filter((d) => num(d.rate) > 0);
  const mortInt = rated.reduce((s, d) => s + num(d.balance) * (num(d.rate) / 100), 0);
  const ratedBal = rated.reduce((s, d) => s + num(d.balance), 0);
  const yearlyTax = num(r.reoTax) * 12;
  return {
    id: r.id,
    address: String(r.address || "").trim(),
    yearlyTax,
    taxKnown: yearlyTax > 0,
    mortInt,
    loan,
    // Free and clear is known ($0); a balance with no rate on every lien is not.
    rateKnown: loan <= 0 || (typedBal <= 0 && linked.length > 0 && rated.length === linked.length),
    rate: ratedBal > 0 ? (mortInt / ratedBal) * 100 : null,
  };
}
