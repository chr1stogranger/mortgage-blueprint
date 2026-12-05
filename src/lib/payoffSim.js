// The loan month by month, with an optional extra amount toward principal
// each month. Pure math for the Monthly Payment card's "Over time" view
// (Chris 2026-12-04): what a payment is made of in any year, when the loan
// ends, and how much interest an extra payment saves.

/** Level payment that pays `loan` off in `months` at `ratePct` a year. */
export function amortPayment(loan, ratePct, months) {
  const L = Number(loan) || 0, n = Math.round(Number(months) || 0);
  if (L <= 0 || n <= 0) return 0;
  const r = (Number(ratePct) || 0) / 1200;
  return r > 0 ? (L * r) / (1 - Math.pow(1 + r, -n)) : L / n;
}

/**
 * Mortgage insurance rule for the simulation:
 *   { monthly, mode: "ltv", value }   conventional: off once the balance is at 78% of `value`
 *   { monthly, mode: "months", months } a fixed number of payments (FHA with 10%+ down: 132)
 *   { monthly, mode: "life" }          the whole loan
 */
const miDue = (mi, m, balBefore) => {
  if (!mi || !(mi.monthly > 0)) return 0;
  if (mi.mode === "ltv") return mi.value > 0 && balBefore > mi.value * 0.78 + 0.005 ? mi.monthly : 0;
  if (mi.mode === "months") return m <= (mi.months || 0) ? mi.monthly : 0;
  return mi.monthly;
};

/**
 * Arrays are 1-based (index = payment number), 0 after the last payment.
 *   payoff   payments it takes, fractional (the last one is usually partial)
 *   last     the payment number that clears the loan
 *   totInt   interest paid over the life of the loan
 *   miLast   the last payment that carries mortgage insurance (0 = none)
 */
export function simulatePayoff({ loan, ratePct, months, extra = 0, mi = null }) {
  const n = Math.max(1, Math.round(Number(months) || 0));
  const L = Math.max(0, Number(loan) || 0), e = Math.max(0, Number(extra) || 0);
  const r = (Number(ratePct) || 0) / 1200, pi = amortPayment(L, ratePct, n);
  const prin = new Float64Array(n + 2), intr = new Float64Array(n + 2), bal = new Float64Array(n + 2), miArr = new Float64Array(n + 2);
  let B = L, totInt = 0, totMi = 0, payoff = n, last = n, miLast = 0;
  for (let m = 1; m <= n; m++) {
    if (B <= 0.005) continue;
    const i = B * r, due = B + i, pay = Math.min(pi + e, due);
    const miM = miDue(mi, m, B);
    if (miM > 0) { miArr[m] = miM; totMi += miM; miLast = m; }
    intr[m] = i; prin[m] = pay - i; totInt += i; B = due - pay; bal[m] = B;
    if (B <= 0.005) { last = m; payoff = m - 1 + (pi + e > 0 ? pay / (pi + e) : 1); }
  }
  return { n, pi, prin, intr, bal, mi: miArr, totInt, totMi, payoff, last, miLast };
}

/** What `extra` a month buys against paying the loan as written. */
export function extraSavings({ loan, ratePct, months, extra = 0, mi = null }) {
  const base = simulatePayoff({ loan, ratePct, months, extra: 0, mi });
  const fast = extra > 0 ? simulatePayoff({ loan, ratePct, months, extra, mi }) : base;
  return { interestSaved: Math.max(0, base.totInt - fast.totInt), monthsSaved: Math.max(0, base.payoff - fast.payoff), payoff: fast.payoff };
}

/** "7 yr 6 mo" / "9 mo" / "30 yr". */
export function spanText(months) {
  const m = Math.max(0, Math.round(months)), y = Math.floor(m / 12), mo = m % 12;
  return (y ? `${y} yr` : "") + (y && mo ? " " : "") + (mo || !y ? `${mo} mo` : "");
}
