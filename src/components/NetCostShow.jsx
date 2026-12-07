import React from "react";
import { FONT, MONO } from "../lib/fonts.js";
import { useInView, CountUp } from "./TaxShow";
import { useWidth } from "../lib/useWidth.js";

/* ═══════════════════════════════════════════════════════════════
   ADJUSTED HOUSING EXPENSE: the waterfall (Chris 2026-12-06)
   The full-size walkdown at the foot of Tax Savings. Same steps and
   same figures as the compact rows in NetPaymentLadder.jsx (which
   mounts this for variant="full"); every number is the calc memo's.

   Each running total is a bar on one scale, the full payment. Each
   thing taken off is the hatched slice that leaves the bar, so the
   payment visibly shrinks step by step down to the finale band: the
   true net cost, and how the payment splits.

   Plays once when it scrolls into view (the .bp-tax-* motion classes
   in index.css); reduced motion, print and a presentation get the
   finished frame.
   ═══════════════════════════════════════════════════════════════ */

const MINT = "#B4FBE2";
const hatch = (c) => `repeating-linear-gradient(135deg, ${c} 0 5px, ${c}66 5px 10px)`;

export default function NetCostShow({ T, fmt, calc, appreciationRate, setAppreciationRate, includeEscrow = true }) {
  const [ref, seen] = useInView(0.12);
  const [wRef, w] = useWidth();
  const wide = w ? w >= 600 : true;

  const C = {
    rent: "#8B6CFF",
    tax: T.green,
    prin: T.blue,
    appr: "#12B5A5",
    cost: T.orange,
    run: T.banner || T.blue,
  };

  const full = calc.housingPayment || 0;
  const rentCredit = calc.ladderRentCredit || 0;
  const taxSavings = calc.ladderTaxSavings || 0;
  const prin = calc.monthlyPrinReduction || 0;
  const appr = calc.monthlyAppreciation || 0;
  const netCost = calc.netPostSaleExpense || 0;
  const rate = appreciationRate || 0;

  const rentalTax = (calc.rentalTaxEffect || 0) / 12;
  const hasRentalTax = calc.isRentalPrimary && (calc.schedETaxableNow || 0) !== 0;
  const showTax = taxSavings > 0 || (hasRentalTax && taxSavings !== 0);

  // The steps, in order. `take` rows come off the running total above them;
  // `run` rows are the total that is left.
  const steps = [{ kind: "run", label: "Full Payment (PITIA)", value: full, note: !includeEscrow ? "Your loan has no escrow account, but tax and insurance are still monthly cost. The walkdown starts from the full payment." : null }];
  if (rentCredit > 0) {
    steps.push({ kind: "take", label: "Rental Income", value: rentCredit, color: C.rent, note: `Full gross rent: what actually lands in your account. Lenders count only 75% (${fmt(rentCredit * 0.75)}) when qualifying you for the loan, but that haircut is an underwriting rule, not an expense. Vacancy and upkeep will still take a bite out of this.` });
    steps.push({ kind: "run", label: "Net Payment", value: calc.netPayment || 0 });
  }
  if (showTax) {
    steps.push({
      kind: "take", label: taxSavings < 0 ? "Tax on Rental Income (Yr 1)" : "Tax Savings (Yr 1)", value: taxSavings, color: C.tax,
      note: hasRentalTax
        ? `Schedule A (the ${100 - (calc.rentalSharePct || 0)}% you live in) saves ${fmt(calc.monthlyTaxSavings || 0)}. Schedule E (the rented ${calc.rentalSharePct || 0}%) ${rentalTax >= 0 ? `saves ${fmt(rentalTax)}: its loss after depreciation offsets other income` : `costs ${fmt(-rentalTax)}: its profit is taxable`}.`
        : "What the write-offs take off your income tax",
    });
    steps.push({ kind: "run", label: "After-Tax Cash Flow", value: calc.afterTaxPayment || 0 });
  }
  if (calc.isInvestment) {
    steps.push({ kind: "text", note: "Tax savings aren't shown here. An investment property deducts through Schedule E, not the itemized primary-residence deductions. See the Schedule E pro forma in Tax Savings." });
  }
  steps.push({ kind: "take", label: "Principal Reduction", value: prin, color: C.prin, note: "The part of each payment that pays down your loan" });
  steps.push({ kind: "run", label: "Adjusted Housing Expense", value: calc.adjustedHousingExpense || 0 });
  steps.push({ kind: "take", label: "Monthly Appreciation", value: appr, color: C.appr, stepper: true });

  // One scale for every bar: the largest running total (a rental profit's tax
  // can push a total above the full payment).
  const runs = steps.filter((s) => s.kind === "run").map((s) => s.value);
  const scale = Math.max(full, ...runs, 1);
  const pct = (v) => Math.max(0, Math.min(100, (v / scale) * 100));
  let before = full;
  const rows = steps.map((s) => {
    if (s.kind === "run") { before = s.value; return s; }
    if (s.kind !== "take") return s;
    const after = before - s.value;
    const r = { ...s, lo: pct(Math.min(before, after)), hi: pct(Math.max(before, after)) };
    before = after;
    return r;
  });

  // How the full payment splits, for the finale: only when every piece is a
  // real share of it (no added tax, no negative net cost).
  const parts = [
    rentCredit > 0 && { label: "Rent", value: rentCredit, color: "#C9BFFF" },
    showTax && { label: "Tax savings", value: taxSavings, color: MINT },
    { label: "Principal", value: prin, color: "#9CC5FF" },
    { label: "Appreciation", value: appr, color: "#5FE3E3" },
    { label: "Net cost", value: netCost, color: "#fff", solid: true },
  ].filter(Boolean);
  const splitOk = full > 0 && netCost > 0 && parts.every((p) => p.value >= 0);
  const share = full > 0 ? Math.round((netCost / full) * 100) : 0;

  const cols = wide ? "minmax(200px, 1.05fr) minmax(0, 2fr) 104px" : "minmax(0, 1fr) auto";
  const track = { position: "relative", height: 12, borderRadius: 99, background: T.inputBg || `${T.textTertiary}18`, overflow: "hidden", ...(wide ? {} : { gridColumn: "1 / -1", marginTop: 6 }) };
  const stepBtn = { background: "none", border: "none", color: T.textSecondary, width: 26, height: 26, borderRadius: 99, cursor: "pointer", padding: 0, display: "inline-flex", alignItems: "center", justifyContent: "center" };
  const glyph = (plus) => (
    <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d={plus ? "M1 5h8M5 1v8" : "M1 5h8"} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
  );

  let n = 0;
  return (
    <div ref={ref} className={`bp-ahe${seen ? " bp-tax-in" : ""}`} style={{ fontFamily: FONT }}>
      <div ref={wRef}>
      {rows.map((s, i) => {
        const delay = 120 * n++;
        if (s.kind === "text") {
          return <div key={i} className="bp-tax-row" style={{ transitionDelay: `${delay}ms`, fontSize: 11.5, color: T.textTertiary, lineHeight: 1.6, padding: "4px 0 10px" }}>{s.note}</div>;
        }
        if (s.kind === "run") {
          const first = i === 0;
          return (
            <div key={i} className="bp-tax-row" style={{ transitionDelay: `${delay}ms`, display: "grid", gridTemplateColumns: cols, alignItems: "center", columnGap: 16, padding: first ? "2px 0 12px" : "12px 0" }}>
              <span style={{ fontSize: 14.5, fontWeight: 700, color: T.text, letterSpacing: "-0.01em", minWidth: 0 }}>{s.label}</span>
              {wide && (
                <div style={track}>
                  <div className="bp-tax-bar" style={{ width: seen ? `${pct(s.value)}%` : 0, transitionDelay: `${delay + 100}ms`, background: C.run, borderRadius: 99, opacity: first ? 1 : 0.92 }} />
                </div>
              )}
              <span style={{ fontSize: 16, fontWeight: 750, color: T.text, textAlign: "right", letterSpacing: "-0.02em" }}>
                <CountUp value={s.value} format={fmt} run={seen} />
              </span>
              {!wide && (
                <div style={track}>
                  <div className="bp-tax-bar" style={{ width: seen ? `${pct(s.value)}%` : 0, transitionDelay: `${delay + 100}ms`, background: C.run, borderRadius: 99 }} />
                </div>
              )}
              {s.note && <div style={{ gridColumn: "1 / -1", fontSize: 11.5, color: T.textTertiary, lineHeight: 1.5, marginTop: 6 }}>{s.note}</div>}
            </div>
          );
        }
        // Something taken off (or, for tax owed on rental profit, added).
        const cost = s.value < 0;
        const c = cost ? C.cost : s.color;
        const bar = (
          <div style={{ ...track, height: 8, background: "transparent" }}>
            <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: `${s.lo}%`, background: C.run, opacity: 0.1, borderRadius: "99px 0 0 99px" }} />
            <div style={{ position: "absolute", left: `${s.lo}%`, top: 0, bottom: 0, width: `${s.hi - s.lo}%`, display: "flex" }}>
              <div className="bp-tax-bar" style={{ width: seen ? "100%" : 0, transitionDelay: `${delay + 250}ms`, background: hatch(c), borderRadius: 99 }} />
            </div>
          </div>
        );
        return (
          <div key={i} className="bp-tax-row" style={{ transitionDelay: `${delay}ms`, display: "grid", gridTemplateColumns: cols, alignItems: "center", columnGap: 16, padding: "3px 0" }}>
            {/* The accent sits on the label only: the bar column has to line up
                with the running totals above and below it. */}
            <div style={{ minWidth: 0, marginLeft: 5, padding: "7px 8px 7px 14px", borderLeft: `2px solid ${c}`, background: `linear-gradient(90deg, ${c}12, transparent 85%)`, borderRadius: "0 10px 10px 0" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 13.5, fontWeight: 600, color: T.text }}>
                <span aria-hidden="true" style={{ width: 16, height: 16, borderRadius: 99, background: c, color: "#fff", display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>{glyph(cost)}</span>
                {s.label}
              </div>
              {s.stepper ? (
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6, fontSize: 11.5, color: T.textTertiary, flexWrap: "wrap" }}>
                  <span>Annual Appreciation</span>
                  <span style={{ display: "inline-flex", alignItems: "center", background: T.pillBg, borderRadius: 99, padding: 2, border: `1px solid ${T.separator}` }}>
                    <button type="button" onClick={() => setAppreciationRate(Math.max(0, Number((rate - 0.5).toFixed(1))))} aria-label="Decrease appreciation rate" style={stepBtn}>{glyph(false)}</button>
                    <span style={{ fontSize: 13, fontWeight: 700, color: c, minWidth: 44, textAlign: "center" }}>{rate}%</span>
                    <button type="button" onClick={() => setAppreciationRate(Math.min(15, Number((rate + 0.5).toFixed(1))))} aria-label="Increase appreciation rate" style={stepBtn}>{glyph(true)}</button>
                  </span>
                </div>
              ) : s.note && wide ? (
                <div style={{ fontSize: 11.5, color: T.textTertiary, lineHeight: 1.5, marginTop: 3 }}>{s.note}</div>
              ) : null}
            </div>
            {wide && bar}
            <span style={{ fontSize: 15, fontWeight: 700, color: c, textAlign: "right", letterSpacing: "-0.01em", alignSelf: wide ? "center" : "start" }}>
              {cost ? "+" : "−"}<CountUp value={Math.abs(s.value)} format={fmt} run={seen} />
            </span>
            {!wide && s.note && !s.stepper && <div style={{ gridColumn: "1 / -1", fontSize: 11.5, color: T.textTertiary, lineHeight: 1.5, margin: "4px 0 0 21px" }}>{s.note}</div>}
            {!wide && bar}
          </div>
        );
      })}

      {/* The finale: what owning really costs a month, and how the payment splits. */}
      <div className={`bp-tax-hero${seen ? " in" : ""}`} style={{ ...T.band, transitionDelay: `${120 * n}ms`, position: "relative", overflow: "hidden", borderRadius: 18, padding: wide ? "24px 28px" : "20px 18px", marginTop: 14, display: "grid", gridTemplateColumns: wide && splitOk ? "auto minmax(0, 1fr)" : "1fr", gap: wide ? 36 : 18, alignItems: "center" }}>
        <div className="bp-tax-sheen" />
        <div style={{ position: "relative", minWidth: 0 }}>
          <div style={{ fontFamily: MONO, fontSize: 10.5, fontWeight: 600, letterSpacing: "0.15em", textTransform: "uppercase", color: "rgba(255,255,255,0.82)" }}>True Net Cost of Owning</div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginTop: 6 }}>
            <span style={{ fontSize: wide ? 44 : 38, fontWeight: 800, letterSpacing: "-0.04em", lineHeight: 1, color: netCost < 0 ? MINT : "#fff" }}>
              <CountUp value={netCost} format={fmt} run={seen} ms={1500} />
            </span>
            <span style={{ fontSize: 14, fontWeight: 600, color: "rgba(255,255,255,0.8)" }}>/mo</span>
          </div>
          {splitOk && <div style={{ fontSize: 12.5, color: "rgba(255,255,255,0.86)", marginTop: 8 }}>{share}% of the {fmt(full)} payment</div>}
          {netCost < 0 && (
            <div style={{ fontSize: 12.5, color: MINT, fontWeight: 600, lineHeight: 1.55, marginTop: 8, maxWidth: 520 }}>
              Negative means the property builds wealth faster than it costs to own. Rent, tax savings, equity and appreciation together more than cover the payment.
            </div>
          )}
        </div>
        {splitOk && (
          <div style={{ position: "relative", minWidth: 0 }}>
            <div style={{ fontFamily: MONO, fontSize: 10, fontWeight: 600, letterSpacing: "0.15em", textTransform: "uppercase", color: "rgba(255,255,255,0.75)", marginBottom: 10 }}>Where the payment goes</div>
            <div style={{ display: "flex", gap: 3, height: 14 }}>
              {parts.map((p, k) => (
                <div key={p.label} style={{ flex: `${Math.max(p.value, full * 0.012)} 1 0`, minWidth: 0, display: "flex", borderRadius: 99, background: "rgba(255,255,255,0.14)", overflow: "hidden" }}>
                  <div className="bp-tax-bar" style={{ width: seen ? "100%" : 0, transitionDelay: `${120 * n + 250 + k * 140}ms`, background: p.solid ? p.color : hatch(p.color), borderRadius: 99 }} />
                </div>
              ))}
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "8px 18px", marginTop: 12 }}>
              {parts.map((p) => (
                <span key={p.label} style={{ display: "inline-flex", alignItems: "baseline", gap: 6, fontSize: 12, color: "rgba(255,255,255,0.86)", whiteSpace: "nowrap" }}>
                  <i style={{ width: 8, height: 8, borderRadius: 99, background: p.color, display: "inline-block", alignSelf: "center" }} />
                  {p.label}
                  <b style={{ color: "#fff", fontWeight: 700 }}>{fmt(p.value)}</b>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      <div style={{ fontSize: 11.5, color: T.textTertiary, lineHeight: 1.6, marginTop: 12 }}>
        Year-1 estimate. Tax savings decline as the loan amortizes, principal reduction grows, and appreciation is a projection, not a guarantee. Not tax advice.
      </div>
      </div>
    </div>
  );
}
