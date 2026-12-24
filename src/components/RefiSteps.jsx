import { FONT, MONO } from "../lib/fonts.js";
import React, { useEffect, useRef, useState } from "react";
import { refiGapNote } from "../lib/refiGap.js";
import { REFI_STEPS } from "../lib/refiSteps.js";

// RefiSteps — the refi as four steps with a live verdict (Refi Hunter Phase 3,
// Christo 2026-10-31: "steps for everyone", with a Show everything switch).
//
// The bar heads every step: the steps on the left, the verdict on the right —
// the three 3-Point Test dots, monthly savings, breakeven and cash at closing. It is
// NOT sticky: html/body/#root carry overflow-x:hidden (MortgageBlueprint), which
// makes sticky scroll away, so it sits at the top of each step instead (step
// changes scroll to the top) while the fixed header keeps savings and cash at closing
// in view. OverviewTab decides which existing sections each step shows.
//
// Props: T, isDesktop, step, onStep(i), calc, fmt, onShowAll, would
// (prebuiltVerdict: the rate is an illustration, so the tests "would" pass)

export default function RefiSteps({ T, isDesktop, step, onStep, calc = {}, fmt, onShowAll, would = null }) {
  const tests = [calc.refiTest1Pass, calc.refiTest2Pass, calc.refiTest3Pass];
  const passed = tests.filter((t) => t === true).length;
  const known = tests.some((t) => t === true || t === false);
  const savings = Number(calc.refiPiMiSavings) || 0;
  const be = Number(calc.refiBreakevenMonths) || 0;
  const cash = Number(calc.refiEstCashOut ?? calc.refiNetCashInHand) || 0;
  const signed = (v) => (v < 0 ? "−" : "") + fmt(Math.abs(Math.round(v)));
  // The bar's own width, not the window's: with the PDF preview docked the
  // page column can be narrow on a wide screen. Narrow → steps scroll in one
  // row and the verdict sits on the row below (two rows, never four).
  const barRef = useRef(null);
  const [wide, setWide] = useState(isDesktop);
  // A phone too narrow for four labels in a row: each label goes under its dot.
  const [tight, setTight] = useState(!isDesktop);
  useEffect(() => {
    const el = barRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([e]) => { setWide(e.contentRect.width >= 760); setTight(!isDesktop && e.contentRect.width < 520); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [isDesktop]);
  const label = { fontFamily: MONO, fontSize: 9, fontWeight: 600, letterSpacing: "0.12em", textTransform: "uppercase", color: T.textTertiary };
  const figure = (color) => ({ fontFamily: FONT, fontSize: isDesktop ? 15 : 13, fontWeight: 800, color, letterSpacing: "-0.01em" });

  return (
    <div ref={barRef} style={{
      position: "relative", zIndex: 2,
      margin: isDesktop ? "4px 0 12px" : "4px -4px 10px",
      padding: isDesktop ? "8px 10px" : "8px",
      background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 18, boxShadow: T.cardShadow,
      display: "flex", flexWrap: "wrap", alignItems: "center", gap: isDesktop ? 12 : 8,
    }}>
      {/* The train (Christo 2026-11-24): numbered stations joined by a track.
          Done stations and the track behind you fill green, the current one
          is solid blue with a halo, the ones ahead are hollow. */}
      <nav aria-label="Refinance steps" style={{ display: "flex", alignItems: tight ? "flex-start" : "center", flexWrap: "nowrap", overflowX: tight ? "visible" : "auto", scrollbarWidth: "none", flex: wide ? "1 1 auto" : "1 1 100%", minWidth: 0, padding: tight ? "4px 0 0" : "2px 4px" }}>
        {REFI_STEPS.map((s, i) => {
          const on = i === step;
          const done = i < step;
          const dot = isDesktop ? 26 : 22;
          return (
            <React.Fragment key={s}>
              {i > 0 && (
                <span aria-hidden="true" style={{
                  flex: tight ? "0 0 14px" : "1 1 24px", minWidth: tight ? 0 : isDesktop ? 18 : 12, maxWidth: 120, height: 3, borderRadius: 2, margin: tight ? "11.5px -5px 0" : "0 6px",
                  background: i <= step ? T.green : T.separator,
                  transition: "background 200ms ease",
                }} />
              )}
              <button type="button" onClick={() => onStep(i)} aria-current={on ? "step" : undefined}
                aria-label={`Step ${i + 1}: ${s}${done ? " (done)" : ""}`}
                style={{
                  display: "inline-flex", alignItems: "center", gap: 8, padding: "2px 4px", borderRadius: 9999, cursor: "pointer",
                  background: "none", border: "none", flexShrink: 0,
                  fontFamily: FONT, fontSize: isDesktop ? 13 : 12, fontWeight: on ? 800 : 600, whiteSpace: "nowrap",
                  ...(tight ? { flexDirection: "column", gap: 5, padding: "2px 0", borderRadius: 10, flex: "1 1 0", minWidth: 0, minHeight: 44, whiteSpace: "normal", textAlign: "center", fontSize: 10.5, letterSpacing: "-0.01em", lineHeight: 1.2 } : null),
                  color: on ? T.text : done ? T.green : T.textSecondary,
                }}>
                <span style={{
                  width: dot, height: dot, borderRadius: "50%", flexShrink: 0,
                  display: "inline-flex", alignItems: "center", justifyContent: "center",
                  fontFamily: FONT, fontSize: isDesktop ? 12 : 11, fontWeight: 800,
                  background: on ? T.blue : done ? T.green : T.card,
                  color: on || done ? "#fff" : T.textSecondary,
                  border: on || done ? "none" : `2px solid ${T.separator}`,
                  boxSizing: "border-box",
                  boxShadow: on ? `0 0 0 4px ${T.blue}2e` : "none",
                  transition: "background 200ms ease, box-shadow 200ms ease",
                }}>{done ? "✓" : i + 1}</span>
                {s}
              </button>
            </React.Fragment>
          );
        })}
      </nav>

      <div style={{ display: "flex", alignItems: "center", columnGap: wide ? 16 : 12, rowGap: 6, marginLeft: wide ? "auto" : 0, flexWrap: wide ? "nowrap" : "wrap", minWidth: 0, flex: wide ? "0 1 auto" : "1 1 100%" }} aria-label="Refinance verdict">
        <div title={calc.refiGap ? refiGapNote(calc.refiGap) : known ? would ? would.head : `${passed} of 3 refi tests pass` : "Enter the current loan to run the 3-Point Test"} style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ display: "inline-flex", gap: 3 }}>
            {tests.map((t, i) => (
              <span key={i} style={{ width: 9, height: 9, borderRadius: "50%", display: "inline-block", background: t === true ? T.green : t === false ? T.red : T.ringTrack, opacity: t === false ? 0.55 : 1 }} />
            ))}
          </span>
          <span style={figure(passed === 3 ? T.green : T.text)}>{known && !calc.refiGap ? `${passed}/3` : "–/3"}</span>
        </div>
        <div>
          <div style={label}>Savings</div>
          <div style={figure(savings > 0 ? T.green : savings < 0 ? T.red : T.textSecondary)}>{savings ? `${signed(savings)}/mo` : "—"}</div>
        </div>
        <div>
          <div style={label}>Breakeven</div>
          <div style={figure(T.text)}>{be > 0 ? `${be} mo` : "—"}</div>
        </div>
        <div>
          {/* The closing table alone, the top bar's figure. Skipped payments and
              the escrow refund come later and are never netted in here. */}
          <div style={label}>{!known || cash > -0.5 ? "Cash back" : "Cash to close"}</div>
          <div style={figure(!known ? T.textSecondary : cash >= 0 ? T.green : T.red)}>{known ? fmt(Math.abs(Math.round(cash))) : "—"}</div>
        </div>
        {onShowAll && (
          <button type="button" onClick={onShowAll} title="Show every section on one page"
            style={{ marginLeft: "auto", background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: FONT, fontSize: 11, fontWeight: 600, color: T.blue, whiteSpace: "nowrap" }}>
            Show everything
          </button>
        )}
      </div>
    </div>
  );
}
