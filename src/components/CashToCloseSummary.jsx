import { FONT } from "../lib/fonts.js";
import React from "react";
import TabCard from "./TabCard.jsx";
import { liftCents } from "./Pennies.jsx";
import { useShown, useCount } from "./Motion.jsx";


// Cash-to-Close summary card — used in both the Costs tab (top of fees) and the
// Calculator tab (right column, opposite Payment Breakdown). Brand-kit styled.
//
// PURCHASE — Down Payment + Closing Costs + Prepaids + Payoffs − Credits =
// Estimated Cash to Close.
// REFI (Christo 2026-07-22) — the full cash-out walk, mirroring his
// spreadsheet: (+) New Loan (−) Old Loan payoff (−) Closing Costs
// (−) Prepaids (−) the financed upfront fee, less FHA's refund (−) Debts paid
// at closing (+) Credits to Borrower = Estimated Cash to Close (Cash Out). Positive = cash TO the borrower,
// negative = the borrower brings money.
//
// `stretch` — fill the parent's height with the total band pinned to the
// bottom edge, so it lines up with Payment Breakdown's Total Payment band.
export default function CashToCloseSummary({
  T, ACCENT, fmt,
  downPayment, closingCosts, prepaids, payoffs = 0, credits = 0,
  // A refinance hands over its closing table (refiCashTable, lib/refiUpfront.js):
  // rows and total off the engine, so this card, the header and the Refi
  // Summary cannot disagree. It used to add up its own and missed the
  // financed upfront fee on FHA and VA.
  refi = null,
  stretch = false,
  // Transparent strip rendered BELOW the total band, matching the Payment
  // Breakdown card's "Advanced" expander (which sits below ITS band) so the
  // two total bands stay on the same line at rest (Christo 2026-07-22).
  footerReserve = 0,
  // Empty space BELOW the card (outside its border) — the height of Payment
  // Breakdown's open Advanced ladder. The card ends at its total band instead
  // of stretching, so the band stays level with Total Payment.
  outsideReserve = 0,
  // No purchase price yet: the total reads "--" (QA 2026-10-27), and so do
  // closing costs and prepaids, which would be figured on a $0 house.
  empty = false,
  // Costs tab (Chris 2026-12-15): every fee above the card shows its cents, so
  // the card does too: `fmt` is then fmt2, and the cents are drawn small and
  // lifted like Payment Breakdown's. The Monthly Payment section's copy stays
  // rounded to the dollar.
  cents = false,
  // On a settlement statement's own figures (Chris 2026-12-23): what escrow has
  // already received, and the balance that leaves. null = a plain estimate.
  received: receivedIn = null,
}) {
  const isRefi = !!refi, received = isRefi ? refi.received : receivedIn;
  const money = (v) => {
    const s = fmt(v);
    return cents ? liftCents(s) : s;
  };
  const total = isRefi ? refi.total : downPayment + closingCosts + prepaids + payoffs - credits;
  // The bar that builds (Chris 2026-12-05, purchase): each cost is a piece of
  // one bar, laid in turn the first time the card is on screen while the total
  // counts up with it; credits take a hatched bite off the end.
  const [shownRef, shown] = useShown(isRefi ? "ctc-refi" : "ctc");
  const INS = T.purple || "#8B7BF0", SLATE = "#94A3B8";
  const adds = /^(New Loan|Credits to Borrower|Old FHA Upfront MIP Refund)$/;
  const rows = isRefi ? refi.rows.map(([label, v]) => ({ label, sign: (v ? v > 0 : adds.test(label)) ? "+" : "−", value: Math.abs(v), credit: label !== "New Loan" && adds.test(label) })) : [
    { label: "Down Payment",           sign: "+", value: downPayment, c: T.blue },
    { label: "Closing Costs",          sign: "+", value: closingCosts, c: T.cyan },
    { label: "Prepaid Expenses",       sign: "+", value: prepaids, c: INS },
    { label: "Loans / Debts to Payoff", sign: "+", value: payoffs, c: SLATE },
    { label: "Credits To Buyer",        sign: "−", value: credits, credit: true, c: T.green },
  ];
  // Refi label follows the direction of the money (doc 7.23): cash TO the
  // borrower reads "Estimated Cash Out", borrower bringing money reads
  // "Estimated Cash to Close".
  const totalLabel = isRefi
    ? (total >= 0 ? "Estimated Cash Out" : "Estimated Cash to Close")
    : "Estimated Cash To Close";
  // Due from the borrower, or to them when negative.
  const due = received === null ? 0 : Math.round(((isRefi ? -total : total) - received) * 100) / 100;
  const totalColor = isRefi ? (total >= 0 ? (T.green || ACCENT) : ACCENT) : ACCENT;

  const gross = isRefi ? 0 : rows.reduce((a, r) => a + (r.credit ? 0 : Math.max(0, r.value)), 0);
  const stackOn = !isRefi && !empty && gross > 0;
  const shownTotal = useCount(received === null ? total : Math.abs(due), shown, 1100);
  const settledRows = received === null ? [] : [
    { label: isRefi ? (total >= 0 ? "Cash out" : "Cash to close") : "Total cash needed", value: Math.abs(total) },
    { label: "Funds received by escrow", sign: "−", value: received, credit: true },
  ].slice(received > 0 ? 0 : 2);

  const card = (
    <TabCard T={T} title="Cash To Close Summary" style={{
      background: T.card,
      border: `1px solid ${T.cardBorder}`,
      borderRadius: 14,
      overflow: "hidden",
      marginBottom: 16,
      boxShadow: `0 0 0 1px ${ACCENT}10`,
      ...(stretch ? { flex: 1, display: "flex", flexDirection: "column" } : {}),
    }}>
      {/* Rows */}
      {/* Body — styled to match Payment Breakdown rows (no dividers, same
          label color/weight, gap between rows instead of borders). Flex-grows
          under `stretch` so the total band pins to the bottom edge. */}
      <div ref={shownRef} style={{ padding: "12px 18px 14px", display: "flex", flexDirection: "column", gap: 10, ...(stretch ? { flex: 1 } : {}) }}>
        {stackOn && (
          <div className="bp-stack" role="img" aria-label="What cash to close is made of" style={{ background: T.ringTrack, marginBottom: 2 }}>
            {rows.filter(r => !r.credit && r.value > 0).map((r, i) => (
              <i key={r.label} style={{ background: r.c, width: shown ? `${(r.value / gross) * 100}%` : 0, transitionDelay: `${i * 260}ms` }} />
            ))}
            {credits > 0 && <i className="bp-bite" style={{ width: shown ? `${Math.min(100, (credits / gross) * 100)}%` : 0, transitionDelay: "1000ms", background: `repeating-linear-gradient(45deg, ${T.card} 0 3px, ${T.green} 3px 6px)` }} />}
          </div>
        )}
        {[...rows, ...settledRows].map((r) => (
          <React.Fragment key={r.label}>
          <div style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            minHeight: 28,
          }}>
            <span style={{ fontSize: 13, color: T.textSecondary, fontFamily: FONT, display: "inline-flex", alignItems: "center", gap: 8 }}>
              {stackOn && <span aria-hidden="true" style={{ width: 8, height: 8, borderRadius: "50%", flexShrink: 0, background: r.value > 0 ? r.c : T.ringTrack }} />}
              {r.label}
            </span>
            <div style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
              {/* Credits render green whichever sign they carry (− on
                  purchase, + on the refi walk). */}
              <span style={{
                fontFamily: FONT,
                fontSize: 13,
                color: r.credit ? T.green : T.textTertiary,
                fontWeight: 700,
                width: 12,
                textAlign: "center",
              }}>{r.sign}</span>
              <span style={{
                fontFamily: FONT,
                fontSize: 14,
                fontWeight: 600,
                color: T.text,
                textAlign: "right",
              }}>{empty && (r.label === "Closing Costs" || r.label === "Prepaid Expenses") ? "--" : money(r.value)}</span>
            </div>
          </div>
          {/* Already inside the two loan rows: a note with no sign, never a row to add. */}
          {isRefi && refi.held && r.label === "Old Loan Payoff" && (
            <div style={{ fontSize: 12, lineHeight: 1.4, color: T.textTertiary, fontFamily: FONT, marginTop: -6 }}>{refi.held.label}: {fmt(refi.held.amount)}</div>
          )}
          </React.Fragment>
        ))}
      </div>

      {/* Total band: the headline figure on the Plaid band, white type
          (Chris 2026-11-29), same as the tabs' summary totals. */}
      <div style={{
        ...(T.plaid ? { ...T.band, boxShadow: "none" } : { background: T.subFoot, borderTop: `1.5px solid ${T.subHeadBorder}` }),
        padding: "16px 18px",
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
      }}>
        <div style={{
          fontSize: 12,
          fontWeight: 700,
          color: T.plaid ? "rgba(255,255,255,0.85)" : totalColor,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
          fontFamily: FONT,
        }}>
          {received === null ? totalLabel : due === 0 ? "Balance Due" : due > 0 ? "Due From Borrower" : "Due To Borrower"}
        </div>
        <div style={{
          fontFamily: FONT,
          fontSize: 22,
          fontWeight: 800,
          color: !T.plaid ? totalColor : totalColor === ACCENT ? "#fff" : "#B4FBE2",
          letterSpacing: "-0.02em",
        }}>{empty ? "--" : received === null && isRefi && total < 0 ? <>−{money(Math.abs(shownTotal))}</> : money(shownTotal)}</div>
      </div>
      {/* Reserve matching Payment Breakdown's Advanced expander so the total
          bands align at rest. Transparent — nothing to show here. */}
      {stretch && footerReserve > 0 && <div aria-hidden="true" style={{ height: footerReserve }} />}
    </TabCard>
  );
  if (!stretch || outsideReserve <= 0) return card;
  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column" }}>
      {card}
      <div aria-hidden="true" style={{ height: outsideReserve, flexShrink: 0 }} />
    </div>
  );
}
