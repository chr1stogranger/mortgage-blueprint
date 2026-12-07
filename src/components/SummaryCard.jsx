import React from "react";
import { useWidth } from "../lib/useWidth.js";
import { useShown, CountUp } from "./Motion.jsx";

/**
 * The card a section ends on (Chris 2026-12-03; the look is from 2026-12-06):
 * the section's headline total on a glass plate on the left and what it is
 * made of beside it, in ONE card. Income's Total Monthly Income is the same
 * frame (SumFrame + SumHero) with its mix bar in place of the panels.
 *
 * hero:   { label, value, num, fmt, unit, sub, good }
 *         `num` + `fmt` make the figure count up the first time it is on
 *         screen; without them `value` is drawn as it is.
 * panels: [{ label, action, rows: [[key, value]], total: { key, value, tone },
 *            bar: { value, max, tone }, foot: { text, tone }, empty }]
 * action: { text, onClick, title }: a quiet link beside the panel's label
 * tone:   "good" | "bad" | "warn" | "info" | undefined (plain)
 *
 * The glass plate is the Blueprint brand's; under Plaid the whole card is the
 * Plaid band and every figure a step of white. CSS: "Section summary" in
 * index.css. Layout goes by the card's measured width, not the window: three
 * across from 860px, the total over two panels from 520px, one column under.
 */

const Check = () => (
  <svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3.5 8.5l3 3 6-7" /></svg>
);

/** The card itself. `size` is "wide" | "mid" | "narrow". */
export function SumFrame({ T, size, innerRef, children, style }) {
  const on = !!T.plaid;
  const vars = on
    ? { "--sum-lab": T.sumLab, "--sum-key": T.sumLab, "--sum-val": T.sumNum, "--sum-good": T.sumGood, "--sum-bad": "#FFC2B8", "--sum-warn": "#FFD9A0", "--sum-info": T.sumLab, "--sum-line": "rgba(255,255,255,0.25)", "--sum-track": "rgba(255,255,255,0.14)", "--sum-link": T.sumNum }
    : { "--sum-lab": T.textTertiary, "--sum-key": T.textSecondary, "--sum-val": T.text, "--sum-good": T.green, "--sum-bad": T.red, "--sum-warn": T.orange, "--sum-info": T.blue, "--sum-line": T.separator, "--sum-track": T.ringTrack, "--sum-link": T.blue };
  return (
    <div ref={innerRef} className={`bp-sum ${size}${on ? " plaid" : ""}`}
      style={{ ...vars, background: T.card, boxShadow: T.cardShadow, ...(on ? T.band : null), ...style }}>
      {children}
    </div>
  );
}

/** The headline total on its plate. */
export function SumHero({ label, value, num, fmt, unit, sub, good, shown = true, fresh, children }) {
  return (
    <div className={`bp-sum-hero${good ? " good" : ""}${fresh ? " fresh" : ""}`}>
      <span className="bp-sum-sh" aria-hidden />
      <div className="bp-sum-over"><span className="bp-sum-led" aria-hidden />{label}</div>
      <div className="bp-sum-fig">
        {num != null && fmt ? <CountUp value={num} shown={shown} ms={1100} format={fmt} /> : value}
        {unit && <span className="bp-sum-unit">{unit}</span>}
      </div>
      {sub && <div className="bp-sum-sub">{sub}</div>}
      {children}
    </div>
  );
}

// A meter with a mark where the limit falls. Up to the mark it is solid; past
// it (a surplus, or a ratio over its max) it is hatched. Under the limit it
// is a plain fill and the track's end is the limit.
function Meter({ bar, shown }) {
  const { value = 0, max = 0, tone } = bar;
  const over = max > 0 && value > max;
  const solid = max > 0 ? (over ? max / value : Math.max(0, value / max)) : 1;
  const c = `var(--sum-${tone || "val"})`;
  return (
    <div className="bp-sum-meter" style={{ "--m": c }}>
      <span className="bp-sum-fill" style={{ width: shown ? `${solid * 100}%` : 0 }} />
      {over && <span className="bp-sum-more" style={{ width: shown ? `${(1 - solid) * 100}%` : 0 }} />}
      {over && <i className="bp-sum-mark" style={{ left: `${solid * 100}%`, opacity: shown ? 1 : 0 }} aria-hidden />}
    </div>
  );
}

export default function SummaryCard({ T, isDesktop, hero, panels = [] }) {
  const [wRef, w] = useWidth();
  const [sRef, shown, fresh] = useShown(`sum:${hero.label}`, 0.3);
  const wide = w > 0 ? w >= 860 : !!isDesktop;
  const mid = !wide && (w > 0 ? w >= 520 : false);
  const ref = React.useCallback((el) => { wRef.current = el; sRef(el); }, [wRef, sRef]);

  return (
    <SumFrame T={T} size={wide ? "wide" : mid ? "mid" : "narrow"} innerRef={ref}>
      <SumHero {...hero} shown={shown} fresh={fresh} />
      <div className="bp-sum-panels" style={{ gridTemplateColumns: wide || mid ? `repeat(${panels.length}, minmax(0, 1fr))` : "minmax(0, 1fr)" }}>
        {panels.map((p) => (
          <div key={p.label} className="bp-sum-panel">
            <div className="bp-sum-ph">
              <div className="bp-sum-pl">{p.label}</div>
              {p.action && (
                <button type="button" className="bp-sum-act" onClick={p.action.onClick} title={p.action.title} aria-expanded={p.action.open}>{p.action.text}</button>
              )}
            </div>
            {p.empty ? (
              <div className="bp-sum-empty">{p.empty}</div>
            ) : (<>
              {(p.rows || []).map(([k, v]) => (
                <div key={k} className="bp-sum-row"><span>{k}</span><b>{v}</b></div>
              ))}
              {p.total && (
                <div className="bp-sum-total">
                  <span>{p.total.key}</span>
                  <b style={{ color: `var(--sum-${p.total.tone || "val"})` }}>{p.total.value}</b>
                </div>
              )}
              {p.bar && <Meter bar={p.bar} shown={shown} />}
              {p.foot && (
                <div className="bp-sum-foot" style={{ "--m": `var(--sum-${p.foot.tone || "val"})` }}>
                  {p.foot.tone === "good" && <span className="bp-sum-ok"><Check /></span>}
                  <span>{p.foot.text}</span>
                </div>
              )}
            </>)}
          </div>
        ))}
      </div>
    </SumFrame>
  );
}
