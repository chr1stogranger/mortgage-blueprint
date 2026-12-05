import { useEffect, useReducer, useRef, useState } from "react";

// Also true while html[data-bp-still] is set: a live presentation, where a
// follower's screen should show finished figures, not motion (2026-12-05).
export function prefersReducedMotion() {
  try { return document.documentElement.hasAttribute("data-bp-still") || window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; }
}

const now = () => (typeof performance !== "undefined" ? performance.now() : Date.now());
const num = (v) => (Number.isFinite(v) ? v : 0);

/**
 * A number, or a list of numbers, that glides to its new value instead of
 * jumping (ease-out, `ms` long). A list that changes length jumps. Reduced
 * motion jumps. A browser that is not drawing frames (a hidden tab) gets the
 * final value from a timer, so nothing is left half way.
 */
export function useTween(target, ms = 500) {
  const isArr = Array.isArray(target);
  const key = isArr ? target.join(",") : target;
  const cur = useRef(target);
  const [, bump] = useReducer((x) => x + 1, 0);
  useEffect(() => {
    const from = cur.current, to = target;
    const comparable = isArr ? Array.isArray(from) && from.length === to.length : typeof from === "number";
    const same = comparable && (isArr ? from.every((v, i) => v === to[i]) : from === to);
    if (same) return undefined;
    if (!comparable || ms <= 0 || prefersReducedMotion() || typeof requestAnimationFrame === "undefined") {
      cur.current = to; bump(); return undefined;
    }
    let raf = 0, done = false;
    const t0 = now();
    const step = () => {
      const k = Math.min(1, (now() - t0) / ms), e = 1 - Math.pow(1 - k, 3);
      cur.current = isArr ? to.map((v, i) => num(from[i]) + (num(v) - num(from[i])) * e) : num(from) + (num(to) - num(from)) * e;
      if (k >= 1) { done = true; cur.current = to; }
      bump();
      if (!done) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    const fallback = setTimeout(() => { if (!done) { done = true; cancelAnimationFrame(raf); cur.current = to; bump(); } }, ms + 300);
    return () => { cancelAnimationFrame(raf); clearTimeout(fallback); };
  }, [key, ms]); // eslint-disable-line react-hooks/exhaustive-deps
  return cur.current;
}

/** [ref, seen]: seen turns true the first time the element is on screen, and stays. */
export function useSeen(threshold = 0.2) {
  const ref = useRef(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return undefined;
    if (typeof IntersectionObserver === "undefined") { setSeen(true); return undefined; }
    const io = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) setSeen(true); }, { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [seen, threshold]);
  return [ref, seen];
}
