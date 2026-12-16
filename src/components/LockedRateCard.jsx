import React, { useEffect, useState, useTransition } from "react";
import { FONT } from "../lib/fonts.js";
import { useWidth } from "../lib/useWidth.js";
import { parseYmd, addDays, daysBetween, toYmd } from "../lib/sideNotes.js";
import { sameRate } from "../lib/rateLock.js";

/* ═══════════════════════════════════════════════════════════════
   THE RATE CARD ONCE THE RATE IS LOCKED (Chris 2026-12-15, option B of
   .claude/mockups/rate-locked-options.html).
   Today's market leaves the card. On top: the locked rate and how long it is
   good for. Under it: the starred rates from the sheet it was locked on.
   Anyone who can edit the Blueprint taps one and the rate moves WITH its
   points or credit; the padlock stays on the rate the lender holds until the
   loan officer moves it. Figures: lib/rateLock.js. CSS: "Locked rate" in
   index.css.
   ═══════════════════════════════════════════════════════════════ */

const pct = (r) => `${Number(r).toFixed(3)}%`;
const day = (d) => (d ? d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) : "");
const daysText = (n) => `${n} day${n === 1 ? "" : "s"}`;

export const LockIcon = ({ size = 16, open = false }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden style={{ flexShrink: 0 }}><rect x="4.5" y="10.5" width="15" height="10" rx="2.5" /><path d={`M8 10.5V7a4 4 0 0 1 8 0${open ? "" : "v3.5"}`} /></svg>
);

const vars = (T) => ({ fontFamily: FONT, "--lk-ink": T.text, "--lk-sub": T.textSecondary, "--lk-dim": T.textTertiary, "--lk-line": T.separator, "--lk-blue": T.blue, "--lk-card": T.card, "--lk-foot": T.subFoot, "--lk-in": T.inputBg, "--lk-edge": T.inputBorder, "--lk-track": T.ringTrack, "--lk-good": T.green, "--lk-warn": T.orange, "--lk-bad": T.red, "--lk-cta": T.cta || T.blue });

/** Lock date, length and the last day. Used by the Rate card and by Rate & Points. */
export function RateLockForm({ T, rate, api, onDone, title }) {
  const { lock, dates } = api;
  const moving = lock && !sameRate(lock.rate, rate);
  const [date, setDate] = useState(dates.lockDate || toYmd(new Date()));
  const [days, setDays] = useState(dates.lockDays || 30);
  const from = parseYmd(date), end = from && days > 0 ? addDays(from, days) : null;
  const short = end && api.closing ? daysBetween(end, api.closing) : 0;
  return (
    <div className="bp-lk bp-lk-form" style={vars(T)} role="group" aria-label={title || "Lock a rate"}>
      <div className="f"><span>{title || (lock ? (moving ? "Move the lock to" : "Locked at") : "Lock")}</span><b className="r">{pct(rate)}</b></div>
      <label className="f"><span>Locked on</span><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <div className="f"><span>For how many days</span>
        <div className="dys">
          {[15, 30, 45, 60].map((n) => <button key={n} type="button" aria-pressed={days === n} onClick={() => setDays(n)}>{n}</button>)}
          <input type="text" inputMode="numeric" aria-label="Lock length in days" value={days || ""} onChange={(e) => setDays(Math.min(365, parseInt(e.target.value.replace(/\D/g, ""), 10) || 0))} />
        </div>
      </div>
      <div className="f"><span>Good through</span><b>{end ? day(end) : "--"}</b>{short > 0 && <em>{daysText(short)} before closing</em>}</div>
      <div className="go">
        <button type="button" className="pri" disabled={!end} onClick={() => { api.save({ rate, lockDate: date, lockDays: days }); onDone(); }}>{lock ? (moving ? `Lock ${pct(rate)}` : "Save") : "Lock it in"}</button>
        <button type="button" className="lnk q" onClick={onDone}>Cancel</button>
        {lock && !moving && <button type="button" className="lnk bad" onClick={() => { api.clear(); onDone(); }}>Unlock</button>}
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

export default function LockedRateCard({ T, api, fmt, Note }) {
  const { lock, status: s, options, apr, canLock, canPick, loFirst, isRefi } = api;
  const [ref, w] = useWidth();
  const narrow = w > 0 && w < 470;
  // The live PDF docked beside a refinance leaves this card about 160px.
  const tiny = w > 0 && w < 300, micro = w > 0 && w < 210;
  const [form, setForm] = useState(null); // the rate being edited, or null
  const [tap, setTap] = useState(null);   // answers the tap before the page redraws
  const [, start] = useTransition();
  useEffect(() => { setTap(null); }, [api.rate]);
  const rate = tap ?? api.rate;
  const held = options.find((o) => o.locked), cur = options.find((o) => sameRate(o.rate, rate));
  const trying = !sameRate(rate, lock.rate);
  const lo = loFirst || "Your loan officer";
  const lone = lock.sheet.length < 2; // locked as a typed rate, no sheet behind it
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
          <span className="big"><LockIcon size={18} open={over} />{pct(lock.rate)}</span>
          {!trying && apr > 0 && <span className="apr">APR {apr.toFixed(3)}%</span>}
          <span className="rt">{pill}{canLock && form == null && <button type="button" className="lnk" onClick={() => setForm(lock.rate)}>{over ? "Extend" : "Edit lock"}</button>}</span>
        </div>
        {s.expires && tiny ? <div className="dates"><span>Locked <b>{day(s.from)}</b></span><span>Good through <b>{day(s.expires)}</b></span>{s.closing && <span>Closing <b>{day(s.closing)}</b></span>}</div> : s.expires ? <Timeline s={s} narrow={narrow} /> : <div className="foot" style={{ marginTop: 4 }}>{canLock ? "No lock date yet. Edit the lock to add one." : "Locked"}</div>}
      </div>
      {form != null && <RateLockForm key={form} T={T} rate={form} api={api} onDone={() => setForm(null)} />}
      {over && <Note label="Rate lock · expired" color={T.red} title={`The lock ran out ${day(s.expires)}`} style={{ margin: "10px 0 0" }}>{canLock ? "Extend it, or unlock and price it again. These figures are no longer held." : `${lo} will confirm your rate.`}</Note>}
      {s.state === "short" && <Note label="Rate lock · short" color={T.orange} title="The lock runs out before closing" style={{ margin: "10px 0 0" }}>{canLock ? "Extend the lock or move closing up." : `${lo} will extend it or go over the dates with you.`}</Note>}

      {!over && options.length > 0 && <>
        <div className="sub"><b>{lone ? "Your rate" : "Your options"}</b>{lone ? "" : s.from ? ` · from the ${day(s.from)} rate sheet` : " · from the locked rate sheet"}</div>
        <div className="opts">
          {options.map((o) => {
            const on = sameRate(o.rate, rate);
            return (
              <button key={o.rate} type="button" className="op" aria-pressed={on} aria-disabled={!canPick || undefined} onClick={() => pick(o)}>
                <span className="ic">{o.locked ? <LockIcon size={17} /> : <span className={`dot${on ? " on" : ""}`} />}</span>
                <b>{pct(o.rate)}</b>
                <span className={`c${o.points <= -50 ? " good" : ""}`}>{cost(o)}</span>
                <span className="p"><b>{fmt(o.pi)}<small>/mo</small></b><em>{o.locked ? "locked" : `${o.morePay >= 0 ? "+" : "−"}${fmt(Math.abs(o.morePay))} a month`}</em></span>
              </button>
            );
          })}
        </div>
        {trying ? (
          <div className="try" aria-live="polite">
            <span>{cur ? <><b>Trying {pct(rate)}</b>{apr > 0 && tap == null ? ` · APR ${apr.toFixed(3)}%` : ""}{held && Math.abs(cur.moreClose) >= 50 ? ` · ${fmt(Math.abs(cur.moreClose))} ${cur.moreClose > 0 ? "more" : "less"} at closing` : ""}</> : <><b>{pct(rate)}</b> is not on the locked sheet</>}</span>
            <span className="bt">
              {canPick && held && <button type="button" className="sec" onClick={() => pick(held)}>Back to {pct(lock.rate)}</button>}
              {canLock && cur && form == null && <button type="button" className="pri" onClick={() => setForm(rate)}>Lock {pct(rate)}</button>}
            </span>
          </div>
        ) : null}
        <div className="foot">
          {canPick && options.length > 1 ? `Tap a rate to try it. The payment and cash ${isRefi ? "at" : "to"} close change with it. ` : ""}
          {lone && canLock ? "No other rates came with this lock. Put the lender's sheet in Rate & Points and tap Lock there, and your client can try the rest." : canLock ? `Your client can try these too. The lock stays at ${pct(lock.rate)} until you move it.` : `The lock stays at ${pct(lock.rate)} until ${loFirst || "your loan officer"} changes it with the lender.`}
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
    <Note label="Rate lock · different loan" color={T.orange} title={`${pct(lock.rate)} is locked for a ${lock.term}-year ${lock.loanType} loan`} style={{ margin: "0 0 12px" }}
      action={api.canLock ? <button type="button" onClick={api.clear} style={{ background: "none", border: "none", padding: 4, cursor: "pointer", color: T.blue, fontWeight: 600, fontSize: 12.5, fontFamily: FONT }}>Unlock</button> : null}>
      The rates here are for the loan on screen and are not locked.
    </Note>
  );
}
