import React from "react";
import TabCard from "./TabCard.jsx";
import { Roll, useShown } from "./Motion.jsx";
import { useWidth } from "../lib/useWidth.js";
import { HOLD_STOPS, holdPos, nearestStop } from "../lib/rateShortlist.js";

/* ═══════════════════════════════════════════════════════════════
   THE SHORTLIST (Chris 2026-12-15): the starred rates side by side, and one
   question, how long will you keep the loan? The slider's track IS the
   answer: it is colored by whichever rate costs least at each point, so
   dragging across a boundary hands the glass plate to the next card.
   A client sees this instead of the matrix. Figures: lib/rateShortlist.js.
   CSS: "Rate shortlist" in index.css.
   ═══════════════════════════════════════════════════════════════ */

const money = (v) => "$" + Math.round(Math.abs(v)).toLocaleString("en-US");
const rateText = (r) => (+r).toFixed(3);
// 2026-12-15 → Dec 15, 2026; anything typed another way prints as typed.
const dayText = (d) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ""); return m ? new Date(+m[1], m[2] - 1, +m[3]).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : d; };
const TICKS = [1, 2, 3, 5, 7, 10, 15, 30];

export const StarIcon = ({ on, size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={on ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z" /></svg>
);

const kindOf = (o) => Math.abs(o.points) < 100 ? "No points" : o.points < 0 ? "Lender credit" : "Pay points";

export default function RateShortlist({ T, short, holdYears, onHold, onUse, onUnstar, onStar, onAuto, client, taxOn, asOf, estimated, currentRate, locked = "" }) {
  const [wRef, w] = useWidth();
  const [sRef, shown, fresh] = useShown("rate-shortlist", 0.25);
  const { options, best, windows, maxMonths, cheaperOff } = short;
  const narrow = w > 0 && w < 620;
  const maxYears = maxMonths / 12;
  const years = Math.min(holdYears, maxYears);
  const yearsText = `${years} ${years === 1 ? "year" : "years"}`;
  const lastStop = nearestStop(maxYears);
  const end = holdPos(maxYears);
  const at = (y) => (holdPos(y) / end) * 100;
  const single = options.length < 2;

  return (
    <TabCard T={T} title={client ? "Your rate options" : "Best-value rates"} style={{ background: T.card, boxShadow: T.cardShadow, borderRadius: 18, marginBottom: 18 }}
      right={!client && short.custom ? <button type="button" className="bp-rs-reset" onClick={onAuto} style={{ background: T.card, color: T.blue }}>Back to automatic stars</button> : null}>
      <div ref={wRef}>
        <div ref={sRef} className={`bp-rs${narrow ? " narrow" : ""}${shown ? " on" : ""}${fresh ? " fresh" : ""}`}
          style={{ "--rs-ink": T.text, "--rs-sub": T.textSecondary, "--rs-dim": T.textTertiary, "--rs-line": T.separator, "--rs-blue": T.blue, "--rs-card": T.card, "--rs-track": T.ringTrack, "--rs-good": T.green, "--rs-tint": T.pillBg }}>

          <div className="bp-rs-top">
            <div>
              <div className="bp-rs-q">How long will you keep this loan?</div>
              <div className="bp-rs-yrs"><Roll text={String(years)} /><small>{years === 1 ? "year" : "years"}, until you sell or refinance</small></div>
            </div>
            {best && !single && (
              <div className="bp-rs-ans" aria-live="polite"><b>{rateText(best.rate)}%</b> costs the least over {yearsText}</div>
            )}
          </div>

          <div className="bp-rs-slide">
            <div className="bp-rs-track" aria-hidden>
              {windows.map((win, i) => {
                const a = at(win.from / 12), b = at(win.to / 12), hot = best && win.rate === best.rate;
                return (
                  <span key={win.rate} className={`bp-rs-seg${hot ? " hot" : ""}`} style={{ left: `${a}%`, width: `${Math.max(0, b - a)}%`, transitionDelay: `${i * 90}ms` }}>
                    {!single && b - a > (narrow ? 19 : 10) && <i>{rateText(win.rate)}%</i>}
                  </span>
                );
              })}
            </div>
            <input type="range" min="0" max={lastStop} step="1" value={Math.min(lastStop, nearestStop(years))} onChange={(e) => onHold(HOLD_STOPS[+e.target.value])}
              aria-label="Expected hold in years" aria-valuetext={`${yearsText}${best ? `, ${rateText(best.rate)}% costs the least` : ""}`} />
            <div className="bp-rs-ticks" aria-hidden>
              {TICKS.filter((y) => y <= maxYears).map((y) => <span key={y} style={{ left: `${at(y)}%` }}>{y}{y === 1 ? " yr" : ""}</span>)}
            </div>
          </div>

          <div className="bp-rs-cards" style={{ gridTemplateColumns: narrow ? "minmax(0, 1fr)" : `repeat(${options.length > 4 ? 3 : options.length === 4 && w < 1120 ? 2 : Math.max(1, options.length)}, minmax(0, 1fr))` }}>
            {options.map((o) => {
              const none = Math.abs(o.points) < 100;
              const inUse = Math.abs(currentRate - o.rate) < 0.0005;
              return (
                <div key={o.rate} className={`bp-rs-card${o.best ? " best" : ""}`}>
                  <span className="bp-rs-plate" aria-hidden />
                  <div className="bp-rs-kind"><span>{kindOf(o)}</span>
                    {onUnstar && <button type="button" className="bp-rs-star" onClick={() => onUnstar(o.rate)} aria-label={`Take ${rateText(o.rate)}% off the shortlist`} title="Take it off the shortlist"><StarIcon on size={17} /></button>}
                  </div>
                  <div className="bp-rs-rate">{rateText(o.rate)}<small>%</small></div>
                  <dl>
                    <div><dt>{o.points < 0 && !none ? "Back at closing" : "Points at closing"}</dt><dd className={o.points < 0 && !none ? "good" : ""}>{none ? "None" : money(o.points)}</dd></div>
                    <div><dt>Principal &amp; interest</dt><dd>{money(o.pi)}<small>/mo</small></dd></div>
                  </dl>
                  {!single && <div className="bp-rs-verdict">
                    <b>{o.best ? "Costs the least" : `${money(o.extra)} more`}</b><span> over {yearsText}</span>
                    <em>{o.label}</em>
                  </div>}
                  {onUse && <button type="button" className="bp-rs-use" disabled={inUse} onClick={() => onUse(o)}>{inUse ? "In this Blueprint" : `Use ${rateText(o.rate)}%`}</button>}
                </div>
              );
            })}
          </div>
          {!options.length && <div className="bp-rs-foot" style={{ fontSize: 13 }}>No rates are starred. Star one in the matrix below to put it on the client's shortlist.</div>}

          {!client && cheaperOff && (
            <div className="bp-rs-off"><span><b>{rateText(cheaperOff.rate)}%</b> isn't starred, and would cost {money(cheaperOff.by)} less over {yearsText}.</span>
              <button type="button" onClick={() => onStar(cheaperOff.rate)}><StarIcon size={14} /> Star it</button></div>
          )}
          <div className="bp-rs-foot">
            {client ? "" : "Your client sees this shortlist, not the matrix. "}Cost over time is cash at closing plus the monthly principal and interest{taxOn ? ", after estimated tax savings" : ""}. It leaves out the loan balance, which a lower rate pays down faster.{estimated ? " Pricing is an estimate." : ""}{asOf ? ` Pricing as of ${dayText(asOf)}.` : ""} {locked ? `${locked} is the rate locked with the lender` : "Not a rate lock"}{taxOn ? ". Check tax questions with your CPA" : ""}.
          </div>
        </div>
      </div>
    </TabCard>
  );
}
