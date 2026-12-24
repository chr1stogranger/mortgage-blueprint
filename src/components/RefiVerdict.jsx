// src/components/RefiVerdict.jsx
//
// The head of the Refi Summary (Chris 2026-12-03): the answer to "is this
// refinance worth it" on the brand band, in the order a client asks it. What
// do I save, at what rate, how soon does it pay for itself, what do I bring or
// take home. It replaced a thin green strip, two PDF buttons and a sentence
// that repeated the strip.
//
// Every figure is the engine's own (calc.*); nothing is worked out here.
// Layout goes by the band's measured width, not the window: the live PDF docks
// beside the page and narrows it on a wide screen.
import React from "react";
import { FONT, MONO } from "../lib/fonts.js";
import Icon from "../Icon.jsx";
import { blueFill } from "../lib/onColor.js";
import { refiGapNote } from "../lib/refiGap.js";
import { useWidth } from "../lib/useWidth.js";

export default function RefiVerdict({
  T, calc = {}, fmt,
  rate, term, loanType, refiPurpose, refiCashOut = 0,
  onSetup,                    // current loan missing: where to enter it
  would = null,               // prebuiltVerdict: the rate is an illustration
}) {
  const [ref, width] = useWidth();
  const wide = width >= 640;
  const tests = [calc.refiTest1Pass, calc.refiTest2Pass, calc.refiTest3Pass];
  const known = tests.some((t) => t === true || t === false);
  const passed = tests.filter((t) => t === true).length;
  const sv = Number(calc.refiPiMiSavings) || 0;
  const be = Number(calc.refiBreakevenMonths) || 0;
  const cash = Number(calc.refiNetCashInHand) || 0;
  // Due at signing, before the skipped payments and the escrow refund come
  // back: the PDF's "Estimated Cash to Close". Never the net figure.
  const due = calc.refiEstCashOut == null ? cash : Number(calc.refiEstCashOut) || 0;
  const netSub = Math.abs(cash - due) >= 0.5 ? `net ${cash < -0.5 ? "\u2212" : ""}${fmt(Math.abs(Math.round(cash)))} in hand` : "due at signing";
  const life = Number(calc.refiLifetimeSavings) || 0;
  const liens = Number(calc.refiLienPmtSaved) || 0;
  const blended = calc.refiCurTotalDebt > calc.refiEffBalance && calc.refiBlendedRate > 0;
  const wasRate = Number(blended ? calc.refiBlendedRate : calc.refiCurRateEff) || 0;
  const newRate = Number(rate) || 0;
  const money = (v) => fmt(Math.abs(Math.round(v)));
  const cashOut = refiPurpose === "Cash-Out" && refiCashOut > 0;

  const band = {
    ...T.band, background: blueFill(T, T.band.background),
    borderRadius: 20, padding: wide ? "26px 30px 22px" : "20px 18px 18px", marginTop: 20, color: "#fff",
    position: "relative", overflow: "hidden",
  };
  const over = { fontFamily: MONO, fontSize: 10, fontWeight: 600, letterSpacing: "0.15em", textTransform: "uppercase", color: "rgba(255,255,255,0.72)" };

  const gap = calc.refiGap;
  if (!known || gap === "payment") {
    return (
      <div ref={ref} style={band}>
        <div style={over}>Refinance verdict</div>
        <div style={{ fontFamily: FONT, fontSize: wide ? 26 : 21, fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.2, marginTop: 8 }}>{known && gap ? refiGapNote(gap) : "Enter the current loan to see what this refinance saves."}</div>
        {known && gap && Math.abs(due) > 0.5 && <div style={{ fontFamily: FONT, fontSize: 14, fontWeight: 500, color: "rgba(255,255,255,0.88)", marginTop: 8 }}>{due < 0 ? "Cash to close" : "Cash back at closing"} {money(due)}.</div>}
        {onSetup && (
          <button type="button" onClick={onSetup} style={{ marginTop: 16, padding: "10px 20px", borderRadius: 9999, border: "none", background: "#fff", color: "#0B2545", fontFamily: FONT, fontSize: 14, fontWeight: 700, cursor: "pointer" }}>{known && gap ? "Add the payment" : "Add the current loan"}</button>
        )}
      </div>
    );
  }

  // The headline is the thing this refinance is for. A cash-out that raises
  // the payment leads with the cash; everything else leads with the payment.
  const head = sv > 0.5
    ? { big: money(sv), unit: "/mo", line: `${would ? "would be saved" : "saved"} on principal, interest and mortgage insurance${liens > 0 ? ", with the junior lien paid off" : ""}` }
    : cashOut
      ? { big: money(refiCashOut), unit: "", line: sv < -0.5 ? `cash out, for ${money(sv)}/mo more on principal, interest and mortgage insurance` : "cash out, at the same payment" }
      : sv < -0.5
        ? { big: `+${money(sv)}`, unit: "/mo", line: "more on principal, interest and mortgage insurance" }
        : { big: "Even", unit: "", line: "the payment stays where it is" };

  const stats = [
    be > 0 && { label: "Breakeven", value: `${be} mo`, sub: be >= 12 ? `${(be / 12).toFixed(1)} years` : "under a year" },
    Math.abs(life) >= 1 && { label: life > 0 ? "Lifetime savings" : "Lifetime cost", value: money(life), sub: `over ${term} years`, good: life > 0 },
    due < -0.5
      ? { label: "Cash to close", value: money(due), sub: netSub }
      : due > 0.5
        ? { label: "Cash back", value: money(due), sub: Math.abs(cash - due) >= 0.5 ? `net ${fmt(Math.abs(Math.round(cash)))} in hand` : "at closing", good: true }
        : { label: cash >= 0 ? "Net cash in hand" : "Cash to close", value: money(cash), sub: cash >= 0 ? "after closing" : "due at signing", good: cash > 0 },
    { label: "3-Point Test", value: gap ? "--" : `${passed} of 3`, sub: gap ? "check the current payment" : would ? "at this rate" : passed === 3 ? "all clear" : `${3 - passed} to review`, good: passed === 3 },
  ].filter(Boolean);

  return (
    <div ref={ref} style={band} aria-label="Refinance verdict">
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-start", justifyContent: "space-between", gap: "14px 24px" }}>
        <div style={{ minWidth: 0, flex: "1 1 300px" }}>
          <div style={over}>{refiPurpose ? `${refiPurpose} refinance` : "Refinance"} · {would ? `if rates reach ${newRate.toFixed(3)}%` : "the verdict"}</div>
          <div style={{ display: "flex", alignItems: "baseline", gap: 4, marginTop: 6 }}>
            <span style={{ fontFamily: FONT, fontSize: wide ? 60 : 44, fontWeight: 800, letterSpacing: "-0.035em", lineHeight: 1.05, color: (sv > 0.5 || cashOut) && T.plaid ? T.sumGood : "#fff" }}>{head.big}</span>
            {head.unit && <span style={{ fontFamily: FONT, fontSize: wide ? 24 : 19, fontWeight: 700, letterSpacing: "-0.01em", color: "rgba(255,255,255,0.85)" }}>{head.unit}</span>}
          </div>
          <div style={{ fontFamily: FONT, fontSize: wide ? 15 : 13.5, fontWeight: 500, lineHeight: 1.45, color: "rgba(255,255,255,0.88)", marginTop: 4, maxWidth: 460 }}>{head.line}</div>
        </div>

        {/* Rate, today → new. */}
        {newRate > 0 && (
          <div style={{ flex: "0 1 auto", minWidth: 0, textAlign: wide ? "right" : "left" }}>
            <div style={over}>{blended ? "Blended rate" : "Rate"}</div>
            <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginTop: 8, justifyContent: wide ? "flex-end" : "flex-start", flexWrap: "wrap" }}>
              {wasRate > 0 && Math.abs(wasRate - newRate) >= 0.001 && (
                <>
                  <span style={{ fontFamily: FONT, fontSize: wide ? 20 : 17, fontWeight: 600, color: "rgba(255,255,255,0.66)", textDecoration: "line-through", textDecorationThickness: 1.5 }}>{wasRate.toFixed(3)}%</span>
                  <span aria-hidden="true" style={{ color: "rgba(255,255,255,0.66)", fontSize: 16 }}>→</span>
                </>
              )}
              <span style={{ fontFamily: FONT, fontSize: wide ? 30 : 24, fontWeight: 800, letterSpacing: "-0.02em" }}>{newRate.toFixed(3)}%</span>
            </div>
            <div style={{ fontFamily: FONT, fontSize: 12.5, color: "rgba(255,255,255,0.75)", marginTop: 2 }}>{[term ? `${term}-year` : "", loanType].filter(Boolean).join(" ")}</div>
          </div>
        )}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: `repeat(${wide ? stats.length : 2}, minmax(0, 1fr))`, gap: wide ? 0 : "14px 16px", marginTop: wide ? 24 : 18, paddingTop: wide ? 18 : 16, borderTop: "1px solid rgba(255,255,255,0.22)" }}>
        {stats.map((s, i) => (
          <div key={s.label} style={{ minWidth: 0, paddingLeft: wide && i > 0 ? 20 : 0, borderLeft: wide && i > 0 ? "1px solid rgba(255,255,255,0.18)" : "none" }}>
            <div style={over}>{s.label}</div>
            <div style={{ fontFamily: FONT, fontSize: wide ? 22 : 19, fontWeight: 700, letterSpacing: "-0.02em", lineHeight: 1.25, marginTop: 4, display: "flex", alignItems: "center", gap: 6 }}>
              {s.value}
              {s.label === "3-Point Test" && s.good && <Icon name="check" size={16} />}
            </div>
            <div style={{ fontFamily: FONT, fontSize: 12, color: "rgba(255,255,255,0.72)", marginTop: 1 }}>{s.sub}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
