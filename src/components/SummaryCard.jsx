import React from "react";
import { FONT } from "../lib/fonts.js";
import { useWidth } from "../lib/useWidth.js";

/**
 * The card a section ends on (Chris 2026-12-03): the section's headline total
 * on the left and what it is made of beside it, in ONE card, the same shape as
 * Income's Total Monthly Income. REO, Debts and Assets each used to end on
 * three cards (a total, then two detail cards under it).
 *
 * hero:   { label, value, unit, sub, good }
 * panels: [{ label, action, rows: [[key, value]], total: { key, value, tone },
 *            bar: { value, max, tone }, foot: { text, tone }, empty }]
 * action: { text, onClick, title }: a quiet link beside the panel's label
 * tone:   "good" | "bad" | "warn" | "info" | undefined (plain)
 *
 * Layout goes by the card's measured width, not the window: three across from
 * 860px, the total over two panels from 520px, one column under that.
 */
export default function SummaryCard({ T, Card, isDesktop, hero, panels = [] }) {
  const [ref, w] = useWidth();
  const wide = w > 0 ? w >= 860 : isDesktop;
  const mid = !wide && (w > 0 ? w >= 520 : false);
  // On the Plaid band everything is a step of white; on a white card the
  // palette's own colors.
  const on = !!T.plaid;
  const c = {
    lab: on ? T.sumLab : T.textTertiary,
    key: on ? T.sumLab : T.textSecondary,
    val: on ? T.sumNum : T.text,
    good: on ? T.sumGood : T.green,
    bad: on ? "#FFC2B8" : T.red,
    warn: on ? "#FFD9A0" : T.orange,
    info: on ? T.sumLab : T.blue,
    line: on ? "rgba(255,255,255,0.25)" : T.separator,
    track: on ? "rgba(255,255,255,0.14)" : T.ringTrack,
  };
  const tone = (t) => c[t] || c.val;
  const labelStyle = { fontSize: 11, fontFamily: FONT, letterSpacing: 1, textTransform: "uppercase", fontWeight: 700 };
  const n = panels.length;
  const cols = wide ? `auto ${"minmax(0, 1fr) ".repeat(n).trim()}` : mid ? `repeat(${n}, minmax(0, 1fr))` : "minmax(0, 1fr)";

  return (
    <div ref={ref}>
      <Card plaid pad={wide ? 20 : 16}>
        <div style={{ display: "grid", gridTemplateColumns: cols, alignItems: "start", columnGap: wide ? 28 : 24, rowGap: 16 }}>
          <div style={{ gridColumn: mid ? "1 / -1" : undefined, paddingRight: wide ? 8 : 0 }}>
            <div style={{ ...labelStyle, color: T.sumLab }}>{hero.label}</div>
            <div style={{ fontSize: wide ? 36 : 30, fontWeight: 800, fontFamily: FONT, color: hero.good ? T.sumGood : T.sumNum, letterSpacing: "-0.03em", lineHeight: 1.05, marginTop: 2, whiteSpace: "nowrap" }}>
              {hero.value}{hero.unit && <span style={{ fontSize: 14, color: T.sumLab, fontWeight: 600, letterSpacing: 0 }}>{hero.unit}</span>}
            </div>
            {hero.sub && <div style={{ fontSize: 12, color: T.sumLab, marginTop: 4, maxWidth: wide ? 260 : undefined }}>{hero.sub}</div>}
          </div>
          {panels.map((p, i) => {
            // A hairline sets each panel off from what is beside or above it.
            const left = { borderLeft: `1px solid ${c.line}`, paddingLeft: wide ? 28 : 24 };
            const top = { borderTop: `1px solid ${c.line}`, paddingTop: 14 };
            const divide = wide ? left : mid && i > 0 ? { ...top, ...left } : top;
            return (
              <div key={p.label} style={{ minWidth: 0, ...divide }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, marginBottom: 6 }}>
                  <div style={{ ...labelStyle, color: c.lab }}>{p.label}</div>
                  {p.action && (
                    <button type="button" onClick={p.action.onClick} title={p.action.title} aria-expanded={p.action.open}
                      style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: on ? T.sumNum : T.blue, fontSize: 12, fontWeight: 600, fontFamily: FONT, textDecoration: on ? "underline" : "none" }}>
                      {p.action.text}
                    </button>
                  )}
                </div>
                {p.empty ? (
                  <div style={{ fontSize: 12, color: c.key, lineHeight: 1.5 }}>{p.empty}</div>
                ) : (<>
                  {(p.rows || []).map(([k, v]) => (
                    <div key={k} style={{ display: "flex", justifyContent: "space-between", padding: "3px 0", fontSize: 13, gap: 12 }}>
                      <span style={{ color: c.key }}>{k}</span>
                      <span style={{ fontFamily: FONT, fontWeight: 600, color: c.val, whiteSpace: "nowrap" }}>{v}</span>
                    </div>
                  ))}
                  {p.total && (
                    <div style={{ display: "flex", justifyContent: "space-between", padding: "7px 0 0", fontSize: 14, gap: 12, borderTop: `1px solid ${c.line}`, marginTop: 4 }}>
                      <span style={{ fontWeight: 700, color: c.val }}>{p.total.key}</span>
                      <span style={{ fontFamily: FONT, fontWeight: 700, color: tone(p.total.tone), whiteSpace: "nowrap" }}>{p.total.value}</span>
                    </div>
                  )}
                  {p.bar && (
                    <div style={{ height: 8, borderRadius: 9999, overflow: "hidden", background: c.track, marginTop: 10 }}>
                      <span style={{ display: "block", height: "100%", borderRadius: 9999, background: tone(p.bar.tone), width: `${(p.bar.max > 0 ? Math.max(0, Math.min(1, p.bar.value / p.bar.max)) : 1) * 100}%` }} />
                    </div>
                  )}
                  {p.foot && <div style={{ fontSize: 11, color: tone(p.foot.tone), fontWeight: 500, marginTop: 6 }}>{p.foot.text}</div>}
                </>)}
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
