// src/lib/refiGap.js
//
// What is missing before a refinance can be compared to the current loan
// (2026-12-23). With no current payment entered, every comparison counted the
// old loan as costing $0 a month: the top bar read "−$2,900/mo", the old
// balance grew to millions and the refinance "lost" its whole cost. Now the
// engine says what is missing and every screen shows that instead of a number.

/**
 * "" when the current loan can be compared; "payment" when none is entered;
 * "interest" when the one entered is less than the interest on the balance,
 * so the old loan would never pay off (the payment or the balance is wrong).
 * A home with no loan on it taking cash out has nothing to compare, so it is
 * never asked for a payment.
 *   mr: the current loan's monthly rate. armWorst: priced step by step.
 */
export function refiSavingsGap({ isRefi, standalone = false, balance = 0, payment = 0, mr = 0, cashOut = false, armWorst = false }) {
  if (!isRefi || standalone) return "";
  const bal = Number(balance) || 0, pay = Number(payment) || 0;
  if (!(pay > 0)) return bal > 0 || !cashOut ? "payment" : "";
  return !armWorst && bal > 0 && pay < bal * (Number(mr) || 0) - 1 ? "interest" : "";
}

/** The line shown where a figure would be. */
export const refiGapNote = (gap) => gap === "payment"
  ? "Enter the current loan's payment to see what this refinance saves."
  : gap === "interest" ? "The current payment entered doesn't cover the interest on the current balance. Check both to compare the two loans over time." : "";

/** A figure that needs the current payment, or "--" without it. */
export const knownOr = (gap, value) => (gap === "payment" ? "--" : value);
/** A figure that follows the old loan to its payoff: needs a payment that pays it off. */
export const overTimeOr = (gap, value) => (gap ? "--" : value);
