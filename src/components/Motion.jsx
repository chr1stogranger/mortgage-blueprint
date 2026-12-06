// Small motion pieces shared across the Overview (Chris 2026-12-05, picked
// from .claude/mockups/overview-motion-options.html). The rules for all of
// them: play once, the first time the thing is on screen, then sit still;
// after that only a real change moves. Reduced motion, print and a live
// presentation (html[data-bp-still], set in MortgageBlueprint.jsx) get the
// finished frame. CSS is under "Overview motion" in index.css.
import React, { useEffect, useRef, useState } from "react";
import { MONO } from "../lib/fonts.js";
import { useTween, prefersReducedMotion } from "../lib/useTween.js";

// What has already played since the page loaded. Coming back to the Overview
// from another tab remounts everything; it should not all play again.
const played = new Set();

/** [ref, shown, fresh]: shown is true once the element has been on screen (or
 *  at once when this spot already played, or motion is off). fresh is true
 *  only when it came on screen in this mount: one-shot CSS animations key off
 *  it so they do not replay on a remount. */
export function useShown(key, threshold = 0.2) {
  const was = useRef(key != null && played.has(key)).current;
  // A callback ref held in state: the element may arrive after the first
  // render (a card that only draws once there is income), and it is watched
  // from whenever it does.
  const [el, setEl] = useState(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (!el || seen) return undefined;
    if (typeof IntersectionObserver === "undefined") { setSeen(true); return undefined; }
    const io = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) setSeen(true); }, { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [el, seen, threshold]);
  useEffect(() => { if (seen && key != null) played.add(key); }, [seen, key]);
  return [setEl, was || seen || prefersReducedMotion(), seen && !was];
}

/** A figure that counts up from zero when first shown, then glides on change. */
export function useCount(target, shown, ms = 900) {
  return useTween(shown ? (Number(target) || 0) : 0, ms);
}

/** The same, as an element, for places that cannot call a hook. */
export function CountUp({ value, shown, ms = 1300, format = (v) => String(Math.round(v)) }) {
  return format(useCount(value, shown, ms));
}

/**
 * Rolling digits. Each digit is a strip of 0-9 that slides to its place, so a
 * change rolls instead of blinking. `from` rolls once on mount (the rate
 * overlay), after `wait` ms; without it the first paint is already the figure. Digits are keyed
 * from the right, so "$999" to "$1,000" keeps the ones in the ones place. The
 * strip's digits are CSS content: the DOM text is only the real figure.
 */
export function Roll({ text, from, style, className, wait = 40 }) {
  const [boot, setBoot] = useState(from != null && String(from) !== String(text));
  useEffect(() => {
    if (!boot) return undefined;
    const t = setTimeout(() => setBoot(false), wait);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const s = String(boot ? from : text), chars = [...s], n = chars.length;
  return (
    <span className={`bp-roll${className ? ` ${className}` : ""}`} style={style}>
      <span className="bp-roll-sr">{String(text)}</span>
      {chars.map((ch, i) => (ch >= "0" && ch <= "9")
        ? <span key={`d${n - i}`} className="bp-roll-d" aria-hidden="true"><span className="bp-roll-s" style={{ transform: `translateY(${-Number(ch) * 10}%)`, transitionDelay: `${Math.min(6, n - 1 - i) * 28}ms` }} /></span>
        : <span key={`c${n - i}${ch}`} className="bp-roll-c" aria-hidden="true">{ch}</span>)}
    </span>
  );
}

// "$1.8M" → 1800000, "43.2%" → 43.2, "--" → null.
const figureOf = (v) => {
  const m = typeof v === "string" ? v.replace(/,/g, "").match(/-?\d+(\.\d+)?/) : null;
  if (!m) return null;
  const mult = /\dM/.test(v) ? 1e6 : /\dK/.test(v) ? 1e3 : 1;
  return Number(m[0]) * mult;
};

/** "up" / "dn" for a couple of seconds after a figure moves; null otherwise,
 *  on first paint, and while `quiet()` says a file is loading in. */
export function useDelta(value, quiet) {
  const prev = useRef(value);
  const [dir, setDir] = useState(null);
  useEffect(() => {
    const a = figureOf(prev.current), b = figureOf(value);
    prev.current = value;
    if (a == null || b == null || a === b || (quiet && quiet()) || prefersReducedMotion()) { setDir(null); return undefined; }
    setDir(b > a ? "up" : "dn");
    const t = setTimeout(() => setDir(null), 2200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return dir;
}

/** The half-dial behind Debt-to-Income: a needle that swings to the ratio,
 *  the limit marked on the dial. `value` and `max` are fractions (0.432). */
export function DtiGauge({ T, value, max, maxLabel, shown, label, size = 260 }) {
  const scale = Math.max(0.6, max * 1.2, Math.min(1, value * 1.08));
  const ang = (v) => -90 + Math.max(0, Math.min(1, v / scale)) * 180;
  const la = (ang(max) * Math.PI) / 180;
  const lx = (r) => 130 + r * Math.sin(la), ly = (r) => 130 - r * Math.cos(la);
  const over = value > max;
  // Green up to the limit, then orange into red: the stops follow the limit.
  const stop = Math.max(0.05, Math.min(0.95, max / scale));
  const id = React.useId().replace(/:/g, "");
  const ink = T.text;
  return (
    <svg viewBox="0 0 260 150" role="img" aria-label={label} style={{ display: "block", width: "100%", maxWidth: size, margin: "0 auto", overflow: "visible" }}>
      <defs>
        <linearGradient id={`g${id}`} x1="0" x2="1">
          <stop offset="0" stopColor={T.green} />
          <stop offset={Math.max(0, stop - 0.12)} stopColor={T.green} stopOpacity="0.75" />
          <stop offset={stop} stopColor={T.orange} />
          <stop offset="1" stopColor={T.red} />
        </linearGradient>
      </defs>
      <path d="M30 130A100 100 0 0 1 230 130" fill="none" stroke={T.ringTrack} strokeWidth="18" strokeLinecap="round" />
      <path d="M30 130A100 100 0 0 1 230 130" fill="none" stroke={`url(#g${id})`} strokeWidth="13" strokeLinecap="round" />
      <line x1={lx(86)} y1={ly(86)} x2={lx(115)} y2={ly(115)} stroke={ink} strokeWidth="2.5" strokeLinecap="round" />
      <text x={lx(127)} y={ly(127) + 3} fontSize="9" letterSpacing="1.2" fill={T.textSecondary} textAnchor={ang(max) > 25 ? "start" : ang(max) < -25 ? "end" : "middle"} style={{ fontFamily: MONO, textTransform: "uppercase" }}>MAX {maxLabel != null ? maxLabel : Math.round(max * 100)}%</text>
      <g className="bp-gauge-needle" style={{ transform: `rotate(${shown ? ang(value) : -90}deg)` }}>
        <path d="M127 130L130 48L133 130Z" fill={over ? T.red : ink} />
      </g>
      <circle cx="130" cy="130" r="8" fill={over ? T.red : ink} />
      <circle cx="130" cy="130" r="3" fill={T.card} />
    </svg>
  );
}
