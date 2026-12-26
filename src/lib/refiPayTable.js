// src/lib/refiPayTable.js
//
// The bills under P&I in the Refi Summary's monthly table, and its total, for
// every place that prints a refinance's monthly total: the Refi Summary on
// screen and in its PDF, the fees worksheet PDF and its email, the text
// summary, the Savings pop-up and Compare (2026-12-26). The total used to be what the two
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

/** Everything a refinance's monthly total is, with every bill in it: { bills, cur, nw }. */
export function refiMonthly({ calc = {}, hoa = 0 }) {
  const bills = refiBillRows({ calc, hoa });
  return { bills, ...refiPayTotals({ calc, currentMI: calc.refiCurrentMI, bills }) };
}

/**
 * One loan's own lines under its total, for a page with no Current | New table:
 * [[label, amount]], P&I first. Added up they are the total, but for a bill whose
 * label says it is not in it. side: "cur" (today's loan) or "nw" (the new one).
 */
export function refiMonthlyLines({ calc = {}, hoa = 0, side = "nw" }) {
  const now = side === "cur", { bills } = refiMonthly({ calc, hoa });
  const pi = now ? refiPayTotals({ calc }).cur - n(calc.refiLienPmtCur) - n(calc.refiDebtPmtSaved) : n(calc.refiNewPi);
  return [
    ["Principal & Interest", pi],
    ...bills.filter((r) => r[side] != null).map((r) => [r.short ? `${r.label} (${now && r.short === "now paid directly" ? "in the payment today" : now && r.short === "newly escrowed" ? "paid directly today" : r.short})` : r.label, r[side]]),
    ["Mortgage Insurance", n(now ? calc.refiCurrentMI : calc.refiNewMI)],
    [now ? "2nd / 3rd Lien Payments" : "2nd / 3rd Lien Payments (kept)", n(now ? calc.refiLienPmtCur : calc.refiLienPmtNew)],
    ...(now ? [["Other Debts (paid off by the refinance)", n(calc.refiDebtPmtSaved)]] : []),
  ].filter(([, v], i) => i === 0 || v > 0);
}

/** What the new loan's total holds, in a few words, for a line with no rows beside it. */
export function refiTotalNote({ calc = {}, hoa = 0 }) {
  const { bills } = refiMonthly({ calc, hoa });
  const say = (l) => l.map((r) => (r.label === "HOA" ? "HOA" : r.label.toLowerCase())).join(", ").replace(/, ([^,]*)$/, " and $1");
  const held = say(bills.filter((r) => r.cur != null)), out = say(bills.filter((r) => r.cur == null));
  return [held && `includes ${held}`, out && `${out} not included, no bill entered yet`].filter(Boolean).join("; ");
}

export const refiTotalLabel = (withBills) => (withBills ? "Total Monthly Payment" : "Total P&I + MI");
