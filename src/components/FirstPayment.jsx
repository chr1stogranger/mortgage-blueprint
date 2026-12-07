// When Is My First Payment? (Chris 2026-12-06). The four sentences the Costs
// tab used to end on, as one line from closing day to the first payment: the
// days of interest paid at closing, the month with no payment, the due date
// and the last day before it is late. Views only: `days` is the engine's
// calc.autoPrepaidDays, the same number the Prepaid Interest row uses.
// With `onDate` the closing date is a date box in the card (Chris 2026-12-07):
// the same closing date the Prepaid Interest row edits, never a second copy.
// CSS: "When Is My First Payment?" in index.css.
import React from "react";
import TabCard from "./TabCard.jsx";
import { useShown } from "./Motion.jsx";
import { useWidth } from "../lib/useWidth.js";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export default function FirstPayment({ T, closingMonth, closingDay, closingYear, onDate, days, style }) {
  const [wRef, w] = useWidth();
  const [sRef, shown] = useShown("first-payment", 0.35);
  const ref = React.useCallback((el) => { wRef.current = el; sRef(el); }, [wRef, sRef]);
  const cm = (Number(closingMonth) || 1) - 1;
  const close = MONTHS[cm], skip = MONTHS[(cm + 1) % 12], first = MONTHS[(cm + 2) % 12];
  const short = (m) => m.slice(0, 3);
  const stack = w > 0 && w < 640;
  const n = Number(days) || 0;
  const iso = `${closingYear || new Date().getFullYear()}-${String(cm + 1).padStart(2, "0")}-${String(closingDay).padStart(2, "0")}`;
  const vars = { "--fp-track": T.ringTrack, "--fp-card": T.card, "--fp-dim": T.textTertiary, "--fp-ink": T.text, "--fp-sub": T.textSecondary, "--fp-line": T.separator, "--fp-good": T.green, "--fp-in": T.inputBg, "--fp-inb": T.inputBorder };
  return (
    <TabCard T={T} title="When Is My First Payment?" figure={`${short(first)} 1`} sub="first payment"
      style={{ background: T.card, borderRadius: 16, boxShadow: T.cardShadow, padding: stack ? "18px 16px 16px" : "22px 24px 18px", marginBottom: 12, ...style }}>
      <div ref={ref} className={`bp-fp${stack ? " stack" : ""}${shown ? " in" : ""}`} style={vars}>
        <div className="bp-fp-track">
          <div className="bp-fp-seg s0" style={{ flex: `${Math.max(0.75, Math.min(1.1, n / 28))} 1 0`, "--i": 0 }}>
            <i className="bp-fp-dot" aria-hidden />
            {onDate ? (
              <label className="bp-fp-date">
                <span className="bp-fp-when">Closing date</span>
                <input type="date" value={iso} aria-label="Closing date"
                  onChange={(e) => { const [y, m, d] = (e.target.value || "").split("-").map(Number); if (y && m && d) onDate(y, m, d); }} />
              </label>
            ) : <div className="bp-fp-when">{short(close)} {closingDay}</div>}
            <div className="bp-fp-what">Closing day</div>
            <div className="bp-fp-why"><b>{n} {n === 1 ? "day" : "days"}</b> of interest, closing day through the end of {close}, {n === 1 ? "is" : "are"} paid at closing.</div>
          </div>
          <div className="bp-fp-seg s1" style={{ flex: "1.1 1 0", "--i": 1 }}>
            <i className="bp-fp-dot" aria-hidden />
            <div className="bp-fp-when">{skip}</div>
            <div className="bp-fp-what">No mortgage payment</div>
            <div className="bp-fp-why">Your first full month in the home. Its interest is paid with the {first} payment.</div>
          </div>
          <div className="bp-fp-seg s2" style={{ flex: "1.15 1 0", "--i": 2 }}>
            <i className="bp-fp-dot" aria-hidden />
            <i className="bp-fp-dot bp-fp-end" aria-hidden />
            <div className="bp-fp-pair">
              <div>
                <div className="bp-fp-when">{short(first)} 1</div>
                <div className="bp-fp-what">First payment due</div>
                <div className="bp-fp-why">Due on the 1st of every month from here.</div>
              </div>
              <div className="bp-fp-last">
                <div className="bp-fp-when">{short(first)} 15</div>
                <div className="bp-fp-why" style={{ paddingRight: 0 }}>Not late until{" "}<br />after the 15th</div>
              </div>
            </div>
          </div>
        </div>
        <div className="bp-fp-foot">
          <b>About {closingDay <= 15 ? "1.5 to 2" : "1 to 1.5"} months</b>
          <span>with no mortgage payment after closing.</span>
        </div>
      </div>
    </TabCard>
  );
}
