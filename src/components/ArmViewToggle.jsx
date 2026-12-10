import { FONT, MONO } from "../lib/fonts.js";
import React from "react";

// ArmViewToggle — one pill that cycles the current ARM through Current period
// → Next adjustment → Following adjustment → One more adjustment
// (Christo 2026-11-24). Each step is the worst-case caps path, so the LO can
// send "here's today", then "here's after next November", and so on.
// Only the adjustments that exist are offered (a loan at its ceiling stops).
//
// Props: T, fmt, steps (calc.refiArmTodaySteps), view (0-3), onView(n),
//        todayRate, todayPayment, compact
//        balToday, onBalToday(b): with an adjustment picked, a switch for the
//          balance it is priced on (Chris 2026-12-10): "At adjustment" (paid
//          down to that date) or "Today" (as if it adjusted today).
//        viewPayment, viewBalance, todayBalance: the engine's figures for the
//          view shown (calc.armViewStep.payment, calc.refiEffBalance).

const NAMES = ["Current period", "Next adjustment", "Following adjustment", "One more adjustment"];

export default function ArmViewToggle({ T, fmt, steps = [], view = 0, onView, todayRate, todayPayment, compact = false, balToday = false, onBalToday, viewPayment, viewBalance, todayBalance }) {
  if (!steps.length || !onView) return null;
  const count = steps.length + 1;
  const v = Math.min(view, count - 1);
  const st = v > 0 ? steps[v - 1] : null;
  const when = st ? st.date.toLocaleDateString("en-US", { month: "short", year: "numeric" }) : "today";
  const r = st ? st.rate : Number(todayRate) || 0;
  const p = st ? (Number(viewPayment) > 0 ? Number(viewPayment) : st.payment) : Number(todayPayment) || 0;
  const today = st && balToday;
  const seg = (on) => ({
    border: "none", cursor: "pointer", borderRadius: 9999, padding: "5px 11px", fontFamily: FONT, fontSize: 12, fontWeight: 600, whiteSpace: "nowrap",
    background: on ? T.card : "transparent", color: on ? T.text : T.textSecondary, boxShadow: on ? "0 1px 2px rgba(0,0,0,0.12)" : "none",
  });
  const next = (v + 1) % count;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", justifyContent: compact ? "flex-start" : "center", fontFamily: FONT }}>
      <button type="button" onClick={() => onView(next)}
        title={`Show the current loan at: ${NAMES[next]}`}
        aria-label={`Current loan shown at ${NAMES[v]}. Click for ${NAMES[next]}.`}
        style={{
          display: "inline-flex", alignItems: "center", gap: 8, padding: "7px 14px 7px 10px", borderRadius: 9999, cursor: "pointer",
          border: `1px solid ${v ? T.orange : T.blue}55`, background: v ? `${T.orange}14` : `${T.blue}10`,
          color: v ? T.orange : T.blue, fontSize: 13, fontWeight: 700, whiteSpace: "nowrap",
        }}>
        <span style={{ display: "inline-flex", gap: 3 }} aria-hidden="true">
          {Array.from({ length: count }, (_, i) => (
            <span key={i} style={{ width: 7, height: 7, borderRadius: "50%", background: i === v ? (v ? T.orange : T.blue) : T.separator }} />
          ))}
        </span>
        {NAMES[v]}
        <span style={{ fontFamily: MONO, fontSize: 10, opacity: 0.75 }}>▸</span>
      </button>
      {st && onBalToday && (
        <div role="group" aria-label="Balance the adjustment is priced on" style={{ display: "inline-flex", alignItems: "center", gap: 2, padding: 2, borderRadius: 9999, background: T.inputBg, border: `1px solid ${T.separator}` }}>
          <span style={{ fontFamily: MONO, fontSize: 9.5, letterSpacing: "0.12em", textTransform: "uppercase", color: T.textTertiary, padding: "0 6px 0 8px" }}>Balance</span>
          <button type="button" aria-pressed={!balToday} onClick={() => onBalToday(false)} title={`The balance paid down to ${when}`} style={seg(!balToday)}>At {when}</button>
          <button type="button" aria-pressed={!!balToday} onClick={() => onBalToday(true)} title="Today's balance, as if the adjustment happened today" style={seg(!!balToday)}>Today</button>
        </div>
      )}
      <span style={{ fontSize: 12, color: T.textSecondary }}>
        Current loan {today ? `at the ${when} rate on today's balance${Number(todayBalance) > 0 ? ` of ${fmt(todayBalance)}` : ""} (worst case)` : st ? `after the ${when} adjustment (worst case)${Number(viewBalance) > 0 ? `, balance ${fmt(viewBalance)}` : ""}` : "as it stands today"}: <strong style={{ color: T.text }}>{r.toFixed(3)}%</strong>, {fmt(p)}/mo P&amp;I
      </span>
    </div>
  );
}
