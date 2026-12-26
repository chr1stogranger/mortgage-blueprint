// src/lib/refiPayTable.js
//
// The bills under P&I in the Refi Summary's monthly table, and its total, for
// the screen and the PDF alike (2026-12-26). The total used to be what the two
// loans collect, so a home with nothing escrowed got a "Total Payment" that was
// P&I alone, and HOA dues were missing. Tax, insurance and HOA are the home's
// bills, owed on both sides whoever sends them in, so they are on both sides
// here. Current less New comes to calc.refiMonthlyTotalSavings either way: a
// bill moving in or out of the payment is never savings (lib/refiEscrow.js).

const n = (v) => Number(v) || 0;

/**
 * Rows for tax, insurance and HOA: { label, cur, nw, note, short }.
 * `cur` null = no bill was entered for the home, so the new loan's figure is
 * only our estimate: it shows, and stays out of both totals.
 */
export function refiBillRows({ calc = {}, hoa = 0 }) {
  const bill = (label, cur, nw, curIn, newIn) => {
    if (curIn && newIn) return cur > 0 || nw > 0 ? { label, cur, nw } : null;
    if (!(cur > 0)) return nw > 0 ? { label, cur: null, nw, note: "estimate, no bill entered: not in the total", short: "estimate, not in total" } : null;
    const [note, short] = curIn ? ["in the payment today, paid directly after", "now paid directly"]
      : newIn ? ["paid directly today, in the new payment", "newly escrowed"]
        : ["paid directly on both loans", "paid directly"];
    return { label, cur, nw: cur, note, short };
  };
  return [
    bill("Taxes", n(calc.refiCurMonthlyTax), n(calc.refiNewMonthlyTax), calc.refiCurHasTax, calc.refiNewEscrowTax),
    bill("Insurance", n(calc.refiCurMonthlyIns), n(calc.refiNewMonthlyIns), calc.refiCurHasIns, calc.refiNewEscrowIns),
    n(hoa) > 0 ? { label: "HOA", cur: n(hoa), nw: n(hoa) } : null,
  ].filter(Boolean);
}

/** Both totals: P&I, MI, liens and debts, plus the bills above when they are shown (`bills` = the rows, or []). */
export function refiPayTotals({ calc = {}, currentMI = 0, bills = [] }) {
  const pi = calc.refiEffPI != null ? n(calc.refiEffPI) : n(calc.refiCurPrinThisMonth) + n(calc.refiCurIntThisMonth);
  const add = (side) => bills.reduce((t, r) => (r.cur == null ? t : t + n(r[side])), 0);
  return {
    cur: pi + n(currentMI) + n(calc.refiLienPmtCur) + n(calc.refiDebtPmtSaved) + add("cur"),
    nw: n(calc.refiNewPi) + n(calc.refiNewMI) + n(calc.refiLienPmtNew) + add("nw"),
  };
}

export const refiTotalLabel = (withBills) => (withBills ? "Total Monthly Payment" : "Total P&I + MI");
