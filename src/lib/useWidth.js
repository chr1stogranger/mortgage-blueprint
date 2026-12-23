import { useEffect, useRef, useState } from "react";

/**
 * Point the measuring at whatever element is on screen now. A component that
 * draws nothing at first has no element on its first pass, and one that swaps
 * its element has a new one: both are picked up on the next render.
 */
export function follow(store, el, setWidth, Observer) {
  if (el === store.el) return;
  store.ro?.disconnect();
  store.el = el;
  store.ro = null;
  if (!el) return;
  setWidth(Math.round(el.getBoundingClientRect().width));
  if (!Observer) return;
  store.ro = new Observer((entries) => setWidth(Math.round(entries[0].contentRect.width)));
  store.ro.observe(el);
}

/** Width of an element, kept current. 0 until measured (and in a hidden tab). */
export function useWidth() {
  const ref = useRef(null);
  const store = useRef({ el: null, ro: null });
  const [width, setWidth] = useState(0);
  // Every render on purpose: the element may have just appeared. follow() does nothing for the same one.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { follow(store.current, ref.current, setWidth, typeof ResizeObserver === "undefined" ? null : ResizeObserver); });
  useEffect(() => {
    const s = store.current;
    return () => follow(s, null);
  }, []);
  return [ref, width];
}
