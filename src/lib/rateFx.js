// What a tapped rate tile does beyond its own CSS (Chris 2026-12-06: "high end
// sexy pizzaz"): a ripple of light from the tap, a burst of small stars, and a
// comet that flies from the tile to the rate box and lands as the digits roll.
// Everything is drawn in one fixed layer on <body>, never inside React's DOM,
// and removes itself. Colors come from CSS (.bp-fx in index.css), so each
// brand has its own. Reduced motion and a live presentation get none of it.

/** How long the comet takes to reach the rate box, in ms. The rate box waits this long to answer. */
export const RATE_FX_FLIGHT = 620;

export function rateFxOn() {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  if (!Element.prototype.animate) return false;
  if (document.documentElement.hasAttribute("data-bp-still")) return false;
  return !(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

const visible = (el) => {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < window.innerHeight;
};

const rateBox = () => [...document.querySelectorAll('[data-rate-box], input[aria-label="Interest rate"]')].find(visible) || null;

const el = (cls, css) => {
  const d = document.createElement("div");
  d.className = cls;
  if (css) d.style.cssText = css;
  return d;
};

const rnd = (a, b) => a + Math.random() * (b - a);

// A burst of four-point stars thrown out from (x, y).
function stars(layer, x, y, count, reach, delay) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rnd(-0.35, 0.35);
    const d = rnd(reach * 0.45, reach);
    const size = rnd(5, 11);
    const s = el(`bp-fx-star c${i % 4}`, `left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px;`);
    layer.appendChild(s);
    const dx = Math.cos(a) * d, dy = Math.sin(a) * d - rnd(4, 14);
    s.animate([
      { transform: "translate(0,0) scale(0) rotate(0deg)", opacity: 0 },
      { transform: `translate(${dx * 0.55}px,${dy * 0.55}px) scale(1.15) rotate(${rnd(40, 110)}deg)`, opacity: 1, offset: 0.35 },
      { transform: `translate(${dx}px,${dy + 10}px) scale(0) rotate(${rnd(140, 240)}deg)`, opacity: 0 },
    ], { duration: rnd(700, 1150), delay: delay + rnd(0, 120), easing: "cubic-bezier(0.15, 0.7, 0.3, 1)", fill: "both" });
  }
}

/**
 * Play it. `tile` is the tapped element; (cx, cy) the tap, or the tile's
 * centre for a keyboard pick. Returns true when the comet is on its way, so
 * the caller can hold the rate box's answer until it lands.
 */
export function playRateFx(tile, cx, cy) {
  if (!rateFxOn() || !tile || !tile.getBoundingClientRect) return false;
  const t = tile.getBoundingClientRect();
  if (!t.width) return false;
  const inside = cx > t.left && cx < t.right && cy > t.top && cy < t.bottom;
  const px = inside ? cx : t.left + t.width / 2;
  const py = inside ? cy : t.top + t.height / 2;

  const layer = el("bp-fx");
  document.body.appendChild(layer);
  setTimeout(() => layer.remove(), 2400);

  // 1. Light spreads across the tile from the tap, clipped to the tile's shape.
  const radius = getComputedStyle(tile).borderRadius || "11px";
  const clip = el("bp-fx-clip", `left:${t.left}px;top:${t.top}px;width:${t.width}px;height:${t.height}px;border-radius:${radius};`);
  const reach = Math.hypot(Math.max(px - t.left, t.right - px), Math.max(py - t.top, t.bottom - py)) * 2;
  const rip = el("bp-fx-ripple", `left:${px - t.left - reach / 2}px;top:${py - t.top - reach / 2}px;width:${reach}px;height:${reach}px;`);
  clip.appendChild(rip);
  layer.appendChild(clip);
  rip.animate([
    { transform: "scale(0)", opacity: 0.95 },
    { transform: "scale(1)", opacity: 0 },
  ], { duration: 900, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)", fill: "both" });

  // 2. Stars off the tile.
  stars(layer, px, py, 10, Math.max(46, Math.min(84, t.width * 0.55)), 40);

  // 3. The comet, along an arc from the tap to the rate box.
  const box = rateBox();
  if (!box || box === tile || box.contains(tile)) return false;
  const b = box.getBoundingClientRect();
  const ex = b.left + Math.min(b.width * 0.5, 46), ey = b.top + b.height / 2;
  const dist = Math.hypot(ex - px, ey - py);
  if (dist < 40) return false;
  // Control point: lifted off the straight line, so it flies an arc.
  const lift = Math.min(120, 30 + dist * 0.22);
  const mx = (px + ex) / 2, my = Math.min(py, ey) - lift;
  const at = (k) => {
    const u = 1 - k;
    return [u * u * px + 2 * u * k * mx + k * k * ex, u * u * py + 2 * u * k * my + k * k * ey];
  };
  const STEPS = 18;
  const path = (scaleFrom, scaleTo) => Array.from({ length: STEPS + 1 }, (_, i) => {
    const k = i / STEPS, [x, y] = at(k);
    const fade = k < 0.08 ? k / 0.08 : k > 0.94 ? (1 - k) / 0.06 : 1;
    return { transform: `translate(${x}px,${y}px) scale(${scaleFrom + (scaleTo - scaleFrom) * k})`, opacity: fade };
  });
  const TAIL = 12;
  for (let i = 0; i < TAIL; i++) {
    const head = i === 0;
    const dot = el(head ? "bp-fx-comet" : `bp-fx-tail c${i % 3}`);
    layer.appendChild(dot);
    const size = head ? 1 : 1 - i / (TAIL + 2);
    dot.animate(path(size, size * (head ? 0.75 : 0.35)), {
      duration: RATE_FX_FLIGHT, delay: 60 + i * 16, easing: "cubic-bezier(0.5, 0, 0.25, 1)", fill: "both",
    });
  }
  // 4. It lands: a bloom and a few stars at the rate box.
  const bloom = el("bp-fx-bloom", `left:${ex - 30}px;top:${ey - 30}px;`);
  layer.appendChild(bloom);
  bloom.animate([
    { transform: "scale(0.2)", opacity: 0 },
    { transform: "scale(1)", opacity: 0.95, offset: 0.25 },
    { transform: "scale(2.4)", opacity: 0 },
  ], { duration: 720, delay: RATE_FX_FLIGHT, easing: "ease-out", fill: "both" });
  stars(layer, ex, ey, 7, 44, RATE_FX_FLIGHT);
  return true;
}
