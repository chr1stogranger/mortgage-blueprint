// What a refinance hands the tax estimate (Chris 2026-12-06): the loan being
// paid off is the "Current" side, the new loan is the other. Same home, so the
// property tax is the same on both sides and only the interest moves.
//
// Rules, all real ones (no lender conventions):
//  - Interest is the next 12 months on each loan (firstYearInterest), or
//    balance × rate where no payment is known (an interest-only line).
//  - A lien that stays (not paid off by the refinance) is on both sides.
//  - A deferred lien bills nothing, so it has no interest to write off.
//  - Cash taken out and consumer debts paid off are not home debt: interest
//    on that part of the new loan is deductible only if the money goes into
//    the home, which the app does not ask. None of it is counted, and the
//    section says so (`nonHome`).
//  - Nothing is guessed: no balance or no rate on the current loan is
//    reported as unknown (`rateKnown: false`) and counted as $0.
import { firstYearInterest } from "./finance.js";

const num = (v) => Number(v) || 0;

/**
 * @param {object} p
 * @param {number} p.yearlyTax        the home's property tax, a year
 * @param {{balance:number, rate:number, pi:number}} p.first  the loan being paid off (rate in %)
 * @param {Array<{bal:number, rate:number, kind:string, plan:string}>} p.liens  2nd / 3rd
 * @param {{loan:number, rate:number, pi:number, interestOnly:boolean}} p.next  the new loan
 * @param {number} p.nonHome          cash out + consumer debts paid off through the loan
 * @returns {{ yearlyTax, loan, yearOneInterest, nonHome, current: { refi:true, yearlyTax, mortInt, loan, taxKnown, rateKnown, rate } }}
 */
export function refiTaxInputs({ yearlyTax, first, liens = [], next, nonHome = 0 }) {
  const tax = Math.max(0, num(yearlyTax));
  const bal = Math.max(0, num(first?.balance));
  const rate = num(first?.rate);
  const firstInt = bal > 0 && rate > 0
    ? (firstYearInterest({ loan: bal, mr: rate / 1200, pi: num(first.pi) }) || bal * rate / 100)
    : 0;
  const billed = (liens || []).filter((l) => l && num(l.bal) > 0 && l.kind !== "deferred");
  const lienInt = (l) => num(l.bal) * num(l.rate) / 100;
  const kept = billed.filter((l) => l.plan !== "payoff");
  const allBal = billed.reduce((s, l) => s + num(l.bal), 0);
  const allInt = billed.reduce((s, l) => s + lienInt(l), 0);
  const keptBal = kept.reduce((s, l) => s + num(l.bal), 0);
  const keptInt = kept.reduce((s, l) => s + lienInt(l), 0);

  const newLoan = Math.max(0, num(next?.loan));
  const newRate = num(next?.rate);
  const newInt = newLoan > 0 && newRate > 0
    ? ((!next.interestOnly && firstYearInterest({ loan: newLoan, mr: newRate / 1200, pi: num(next.pi) })) || newLoan * newRate / 100)
    : 0;
  const out = Math.max(0, Math.min(newLoan, num(nonHome)));
  const homeShare = newLoan > 0 ? (newLoan - out) / newLoan : 1;

  const curLoan = bal + allBal;
  const curInt = firstInt + allInt;
  return {
    yearlyTax: tax,
    loan: newLoan - out + keptBal,
    yearOneInterest: newInt * homeShare + keptInt,
    nonHome: out,
    current: {
      refi: true,
      yearlyTax: tax,
      mortInt: curInt,
      loan: curLoan,
      taxKnown: tax > 0,
      rateKnown: bal > 0 && rate > 0 && billed.every((l) => num(l.rate) > 0),
      rate: curLoan > 0 && curInt > 0 ? (bal * rate + billed.reduce((s, l) => s + num(l.bal) * num(l.rate), 0)) / curLoan : null,
    },
  };
}
