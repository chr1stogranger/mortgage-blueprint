import React, { useEffect, useState, useTransition } from "react";
import { FONT } from "../lib/fonts.js";
import { useWidth } from "../lib/useWidth.js";
import { parseYmd, addDays, daysBetween, toYmd } from "../lib/sideNotes.js";
import { sameRate, shortKey } from "../lib/rateLock.js";

/* ═══════════════════════════════════════════════════════════════
   THE RATE CARD ONCE THE RATE SHEET IS LOCKED (Chris 2026-12-15, option B of
   .claude/mockups/rate-locked-options.html).
   What is locked is the day's whole sheet, not one rate. Today's market
   leaves the card. On top: the sheet's lock and how long it is good for.
   Under it: rates from that sheet; anyone who can edit taps one and the rate
   moves WITH its points or credit. Figures: lib/rateLock.js. CSS: "Locked
   rate" in index.css.
   ═══════════════════════════════════════════════════════════════ */

const pct = (r) => `${Number(r).toFixed(3)}%`;
const day = (d) => (d ? d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");
const daysText = (n) => `${n} day${n === 1 ? "" : "s"}`;

export const LockIcon = ({ size = 16, open = false }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden style={{ flexShrink: 0 }}><rect x="4.5" y="10.5" width="15" height="10" rx="2.5" /><path d={`M8 10.5V7a4 4 0 0 1 8 0${open ? "" : "v3.5"}`} /></svg>
);

const vars = (T) => ({ fontFamily: FONT, "--lk-ink": T.text, "--lk-sub": T.textSecondary, "--lk-dim": T.textTertiary, "--lk-line": T.separator, "--lk-blue": T.blue, "--lk-card": T.card, "--lk-foot": T.subFoot, "--lk-in": T.inputBg, "--lk-edge": T.inputBorder, "--lk-track": T.ringTrack, "--lk-good": T.green, "--lk-warn": T.orange, "--lk-bad": T.red, "--lk-cta": T.cta || T.blue });

/** Lock date, length and the last day. `relock` puts the sheet on screen in
 *  place of the one that was locked; without it an existing lock only changes dates. */
export function RateLockForm({ T, api, onDone, relock = false }) {
  const { lock, dates, fromArive } = api;
  const fresh = !lock || relock;
  const [date, setDate] = useState(fresh && api.sheetDate && !fromArive ? api.sheetDate : dates.lockDate || toYmd(new Date()));
  const [days, setDays] = useState(dates.lockDays || 30);
  // Back to Arive's dates, or off them: the boxes follow.
  useEffect(() => { if (fromArive) { setDate(dates.lockDate); setDays(dates.lockDays); } }, [fromArive, dates.lockDate, dates.lockDays]);
  const from = parseYmd(date), end = from && days > 0 ? addDays(from, days) : null;
  const short = end && api.closing ? daysBetween(end, api.closing) : 0;
  return (
    <div className="bp-lk bp-lk-form" style={vars(T)} role="group" aria-label="Lock the rate sheet">
      <label className="f"><span>{fresh ? "Sheet locked on" : "Locked on"}</span>{fromArive ? <b>{day(from)}</b> : <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />}</label>
      <div className="f"><span>{fromArive ? "Days" : "For how many days"}</span>
        {fromArive ? <b>{days}</b> : <div className="dys">
          {[15, 30, 45, 60].map((n) => <button key={n} type="button" aria-pressed={days === n} onClick={() => setDays(n)}>{n}</button>)}
          <input type="text" inputMode="numeric" aria-label="Lock length in days" value={days || ""} onChange={(e) => setDays(Math.min(365, parseInt(e.target.value.replace(/\D/g, ""), 10) || 0))} />
        </div>}
      </div>
      <div className="f"><span>Good through</span><b>{end ? day(end) : "--"}</b>{short > 0 && <em>{daysText(short)} before closing</em>}</div>
      {api.arive && <div className="f"><span>{fromArive ? "Dates from Arive" : "Arive has this lock"}</span><button type="button" className="lnk" onClick={() => api.useArive(!fromArive)}>{fromArive ? "Type them instead" : "Use Arive's dates"}</button></div>}
      <div className="go">
        {(fresh || !fromArive) && <button type="button" className="pri" disabled={!end} onClick={() => { api.save({ lockDate: date, lockDays: days, sheet: fresh }); onDone(); }}>{fresh ? `Lock all ${api.sheetCount} rates` : "Save"}</button>}
        <button type="button" className="lnk q" onClick={onDone}>{fresh || !fromArive ? "Cancel" : "Done"}</button>
        {!fresh && <button type="button" className="lnk bad" onClick={() => { api.clear(); onDone(); }}>Unlock</button>}
      </div>
    </div>
  );
}

function Timeline({ s, narrow }) {
  const a = s.from, days = [s.expires, s.closing, s.today].filter(Boolean).map((d) => daysBetween(a, d));
  const span = Math.max(1, ...days);
  const at = (d) => Math.max(0, Math.min(100, (daysBetween(a, d) / span) * 100));
  const x = at(s.expires), t = at(s.today), c = s.closing && daysBetween(a, s.closing) >= 0 ? at(s.closing) : null;
  const place = (p) => (p > 78 ? { right: `${100 - p}%` } : p < (narrow ? 50 : 32) ? { left: `${Math.max(p, narrow ? 30 : 18)}%` } : { left: `${p}%`, transform: "translateX(-50%)" });
  const low = (p) => (p > 78 ? { right: `${100 - p}%` } : p < 14 ? { left: `${p}%` } : { left: `${p}%`, transform: "translateX(-50%)" });
  return (
    <div className="bp-lk-tl" role="img" aria-label={`Locked ${day(a)}, good through ${day(s.expires)}${c != null ? `, closing ${day(s.closing)}` : ""}`}>
      <span className="tr" /><span className="cov" style={{ width: `${x}%` }} />
      {c != null && c > x && <span className="gap" style={{ left: `${x}%`, width: `${c - x}%` }} />}
      <i style={{ left: 0, marginLeft: 0 }} /><i style={{ left: `${x}%` }} />{c != null && <i className="c" style={{ left: `${c}%` }} />}<i className="now" style={{ left: `${t}%` }} />
      <span className="up" style={{ left: 0 }}>Locked <b>{day(a)}</b></span>
      <span className="up" style={place(x)}>Good through <b>{day(s.expires)}</b></span>
      {c != null && <span className="dn" style={low(c)}>Closing <b>{day(s.closing)}</b></span>}
      {(c == null || Math.abs(t - c) > (narrow ? 34 : 22)) && <span className="dn" style={low(t)}>Today</span>}
    </div>
  );
}

export default function LockedRateCard({ T, api, fmt, Note, extra = null }) {
  const { lock, status: s, fromArive, options, apr, canLock, canPick, loFirst, isRefi } = api;
  const [ref, w] = useWidth();
  const narrow = w > 0 && w < 470;
  // The live PDF docked beside a refinance leaves this card about 160px.
  const tiny = w > 0 && w < 300, micro = w > 0 && w < 210;
  const [form, setForm] = useState(false);
  const [tap, setTap] = useState(null);   // answers the tap before the page redraws
  const [, start] = useTransition();
  useEffect(() => { setTap(null); }, [api.rate]);
  const rate = tap ?? api.rate;
  const cur = options.find((o) => sameRate(o.rate, rate));
  const lo = loFirst || "Your loan officer";
  const over = s.state === "expired";
  const pick = (o) => { if (!canPick || sameRate(o.rate, rate)) return; setTap(o.rate); start(() => api.pick(o)); };
  const cost = (o) => (Math.abs(o.points) < 50 ? (narrow ? "No points" : "No points, no credit") : o.points < 0 ? `${fmt(-o.points)} credit` : `${fmt(o.points)} ${narrow ? "points" : "in points"}`);
  const pill = s.state === "nodate" ? null : over ? <span className="st bad">Expired {day(s.expires)}</span>
    : s.state === "short" ? <span className="st warn">{daysText(s.short)} short of closing</span>
    : <span className="st ok">{s.daysLeft === 0 ? "Last day" : `${daysText(s.daysLeft)} left`}</span>;
  return (
    <div ref={ref} className={`bp-lk${narrow ? " narrow" : ""}${tiny ? " tiny" : ""}${micro ? " micro" : ""}`} style={vars(T)}>
      <div className="bp-lk-top">
        <div className="hd">
          <span className="big"><LockIcon size={18} open={over} />{over ? "Rate sheet lock" : "Rate sheet locked"}</span>
          <span className="rt">{pill}{canLock && !form && <button type="button" className="lnk" onClick={() => setForm(true)}>{over && !fromArive ? "Extend" : "Edit lock"}</button>}</span>
        </div>
        {s.expires && tiny ? <div className="dates"><span>Locked <b>{day(s.from)}</b></span><span>Good through <b>{day(s.expires)}</b></span>{s.closing && <span>Closing <b>{day(s.closing)}</b></span>}</div> : s.expires ? <Timeline s={s} narrow={narrow} /> : <div className="foot" style={{ marginTop: 4 }}>{canLock ? "No lock date yet. Edit the lock to add one." : "Locked"}</div>}
        <div className="use">Using <b>{pct(rate)}</b>{apr > 0 ? <> · APR {apr.toFixed(3)}%</> : null}</div>
      </div>
      {form && <RateLockForm T={T} api={api} onDone={() => setForm(false)} />}
      {over && <Note label="Rate lock · expired" color={T.red} title={`The lock ran out ${day(s.expires)}`} style={{ margin: "10px 0 0" }}>{canLock ? `${fromArive ? "These dates come from Arive: extend it there and this follows. Otherwise" : "Extend it, or"} unlock and price it again. The rates on that sheet are no longer held.` : `${lo} will confirm your rates.`}</Note>}
      {s.state === "short" && lock.shortOk !== shortKey(s) && <Note label="Rate lock · short" color={T.orange} onDismiss={canLock && api.clearShort ? api.clearShort : undefined} title="The lock runs out before closing" style={{ margin: "10px 0 0" }}>{canLock ? "Extend the lock or move closing up." : `${lo} will extend it or go over the dates with you.`}</Note>}

      {!over && extra}
      {!over && api.misfit && <Note label="Rates · down payment" color={T.orange} title={canLock ? "Your client is not shown these rates" : "Rates for this down payment are on the way"} style={{ margin: "10px 0 0" }}>{api.misfit}</Note>}
      {!over && options.length > 0 && <>
        <div className="sub"><b>Your options</b> · all locked{s.from ? `, from the ${day(s.from)} sheet` : ""}</div>
        <div className="opts">
          {options.map((o) => {
            const on = sameRate(o.rate, rate);
            return (
              <button key={o.rate} type="button" className="op" aria-pressed={on} aria-disabled={!canPick || undefined} onClick={() => pick(o)}>
                <span className="ic"><span className={`dot${on ? " on" : ""}`} /></span>
                <b>{pct(o.rate)}</b>
                <span className={`c${o.points <= -50 ? " good" : ""}`}>{cost(o)}</span>
                <span className="p"><b>{fmt(o.pi)}<small>/mo</small></b><em>{on ? "in use" : !cur || o.morePay == null || tap != null ? "" : `${o.morePay >= 0 ? "+" : "−"}${fmt(Math.abs(o.morePay))} a month`}</em></span>
              </button>
            );
          })}
        </div>
        {!cur && <div className="foot" style={{ color: T.orange, fontWeight: 600 }}>{pct(rate)} is not on the locked sheet.{canPick ? " Pick one above to use a locked rate." : ""}</div>}
        <div className="foot">
          {canPick && options.length > 1 ? `Tap a rate to use it. The payment and cash ${isRefi ? "at" : "to"} close change with it. ` : ""}{canLock ? (options.length > 1 ? "Your client can switch between these too." : "Star more rates and your client can switch between them.") : options.length > 1 ? `Tell ${loFirst || "your loan officer"} which one you want before closing papers go out.` : ""}
        </div>
        {canLock && api.openSheet && <button type="button" className="lnk" style={{ marginTop: 6 }} onClick={api.openSheet}>{lock.sheet.length > options.length ? `Star more of the ${lock.sheet.length} rates in Rate & Points` : "Open Rate & Points"}</button>}
      </>}
    </div>
  );
}

/** One line over the ordinary Rate card when the loan is no longer the one that was locked. */
export function LockElsewhere({ T, api, Note }) {
  const { lock } = api;
  return (
    <Note label="Rate lock · different loan" color={T.orange} title={`The locked rate sheet is for a ${lock.term}-year ${lock.loanType} loan`} style={{ margin: "0 0 12px" }}
      action={api.canLock ? <button type="button" onClick={api.clear} style={{ background: "none", border: "none", padding: 4, cursor: "pointer", color: T.blue, fontWeight: 600, fontSize: 12.5, fontFamily: FONT }}>Unlock</button> : null}>
      The rates here are for the loan on screen and are not locked.
    </Note>
  );
}
