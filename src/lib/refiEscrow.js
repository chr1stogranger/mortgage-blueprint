// src/lib/refiEscrow.js
//
// Tax and insurance on the two sides of a refinance (2026-12-24). Each can be
// inside the current payment, inside the new one, both or neither. When one
// moves out of the payment the payment drops, but the owner pays that bill
// directly from then on, so the drop is not savings (and one moving in is not
// a cost). Savings count tax and insurance only when both payments hold them.

const n = (v) => Number(v) || 0;
const list = (a) => (a.length > 1 ? `${a.slice(0, -1).join(", ")} and ${a[a.length - 1]}` : a[0] || "");
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * How much of "current payment less new payment" is only a bill changing
 * hands. Above zero: it left the payment. Below zero: it joined it.
 *   cur, nw: { tax, ins } monthly amounts; curIn, newIn: { tax, ins } switches.
 */
export function refiEscrowShift({ cur = {}, nw = {}, curIn = {}, newIn = {} }) {
  return ["tax", "ins"].reduce((t, k) => (!!curIn[k] === !!newIn[k] ? t : t + (curIn[k] ? n(cur[k]) : 0) - (newIn[k] ? n(nw[k]) : 0)), 0);
}

/**
 * The new loan's switches follow the current loan's as a person answers them,
 * until somebody sets the new loan's own. Opening a file is not an answer:
 * until 2026-12-24 it was treated as one, so a file whose new loan escrows and
 * whose current loan does not came back with the new loan's escrow off.
 *   last: the current pair as last seen; cur: it now; own: the new loan's were set on their own.
 * Returns the pair the new loan takes, or null to leave it alone.
 */
export function followEscrow({ last, cur, own }) {
  if (own || (!!last.tax === !!cur.tax && !!last.ins === !!cur.ins)) return null;
  return { tax: !!cur.tax, ins: !!cur.ins };
}

/** The row that accounts for the shift where Current less New is shown as savings, or null. */
export function refiShiftRow(shift) {
  if (!(Math.abs(n(shift)) >= 0.5)) return null;
  return { label: shift > 0 ? "Tax / insurance you now pay yourself" : "Tax / insurance now in the payment", amount: -shift };
}

/**
 * Where the tax and insurance bills are paid, by the two loans' own switches.
 * "" when both loans hold every bill there is (nothing to explain).
 */
export function refiEscrowNote({ cur = {}, nw = {}, curIn = {}, newIn = {}, fmt }) {
  const names = { tax: "tax", ins: "insurance" };
  const keys = ["tax", "ins"].filter((k) => n(cur[k]) > 0 || n(nw[k]) > 0);
  const name = (ks, of) => list(ks.map((k) => `${names[k]} (${fmt(n(of[k]))}/mo)`));
  const total = (ks, of) => fmt(ks.reduce((t, k) => t + n(of[k]), 0));
  const at = (a, b) => keys.filter((k) => !!curIn[k] === a && !!newIn[k] === b);
  const out = at(true, false), into = at(false, true), never = at(false, false), both = at(true, true);
  if (both.length === keys.length) return "";
  const parts = [];
  if (out.length) parts.push(`${cap(name(out, cur))} ${out.length > 1 ? "are" : "is"} in the current payment and not in the new one. The payment drops by ${total(out, cur)}/mo for that, but the owner now pays ${out.length > 1 ? "those bills" : "that bill"} directly, so it is not savings.`);
  if (into.length) parts.push(`${cap(name(into, nw))} ${into.length > 1 ? "are" : "is"} paid directly today and will be in the new payment. The payment rises by ${total(into, nw)}/mo for that, but it is the same bill, so it is not an added cost.`);
  if (never.length) parts.push(`${cap(name(never, nw))} ${never.length > 1 ? "are" : "is"} paid separately on both the current and the new loan, outside the mortgage payment.`);
  if (both.length) parts.push(`${cap(name(both, nw))} ${both.length > 1 ? "are" : "is"} in both payments.`);
  return parts.join(" ");
}
