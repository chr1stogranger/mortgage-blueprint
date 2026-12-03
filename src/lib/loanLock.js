// Loan lock (Chris 2026-12-02): hold the loan amount and let the down payment
// absorb a price change. The scenario stores the base loan to hold (`loanLock`,
// price less down, before any financed FHA / VA fee) or null.
//
// One rule, run after every change to price, down payment or the lock itself:
//   - the loan already matches the lock: nothing to do;
//   - the price moved: the down payment moves so the loan stays put;
//   - the price did not move, so the down payment was changed by hand (or by
//     anything else that sets it): that releases the lock.
// A price below the locked loan can't be borrowed against in full: the down
// payment stops at zero and the lock stays, so the loan comes back when the
// price does.

const round6 = (n) => Math.round(n * 1e6) / 1e6;

// The down payment percent that leaves `loan` on `price`, clamped to 0..100.
export function downPctForLoan(price, loan) {
  const p = Number(price) || 0;
  if (!(p > 0)) return 0;
  return round6(Math.min(100, Math.max(0, ((p - (Number(loan) || 0)) / p) * 100)));
}

// A percent that does not come out to two decimals (11.111111) reads badly in the
// Down box, so the box shows dollars for it instead.
export const unevenPct = (pct) => Math.abs((Number(pct) || 0) * 100 - Math.round((Number(pct) || 0) * 100)) > 1e-6;

// Returns null (leave everything alone), { downPct } (set it), or
// { unlock: true } (clear the lock). `active` is false where the lock does not
// apply: a refinance, or 1st + HELOC, whose first lien comes from its LTV pick.
export function loanLockStep({ loanLock, salesPrice, downPct, priceChanged, active = true }) {
  const lock = Number(loanLock);
  if (!(lock > 0)) return null;
  if (!active) return { unlock: true };
  const price = Number(salesPrice) || 0;
  if (!(price > 0)) return null;
  const want = Math.min(price, lock);
  const have = price * (1 - (Number(downPct) || 0) / 100);
  // Percent is kept to six places, so the loan can sit a few cents off.
  if (Math.abs(have - want) < 1) return null;
  if (priceChanged) return { downPct: downPctForLoan(price, want) };
  return { unlock: true };
}
