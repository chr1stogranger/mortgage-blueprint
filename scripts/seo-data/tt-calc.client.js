// Transfer tax calculator for /transfer-tax/california/, served as
// /seo/tt-calc.js (an ES module, copied as-is by scripts/seo-data-pages.mjs).
//
// Progressive enhancement, like the other calculators: render.js pre-renders
// the answer and the "at this price" column with computeTT below, so crawlers
// and no-JS readers get real numbers. In a browser this makes the price and
// the city live, marks the city's rows and the band the price lands in, and
// reads ?city=&price= (how Blueprint's side panel opens it on the scenario).
//
// The math mirrors getTTForCity in src/data/transferTax.js; model.test.js
// checks the two against each other for every city.

import { liveCommas } from "./num-input.js";

const usd0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
export const money = (n) => usd0.format(Math.round(n));
export const perK = (r) => `$${r.toFixed(2)}`;

/**
 * @param {object|null} c  a city from caTransferTaxMatrix(), or null (no city tax)
 * @param {number} price
 * @param {number} countyRate  $ per $1,000
 * @returns {{ price, cityTax, countyTax, total, rate, tier }}  tier = index of the band the price is in (-1 = none)
 */
export function computeTT(c, price, countyRate) {
  const p = Number.isFinite(price) && price > 0 ? price : 0;
  let cityTax = 0, rate = 0, tier = -1;
  if (c && c.marginal) {
    let lower = 0;
    c.marginal.forEach((b, i) => {
      const top = b.upTo == null ? Infinity : b.upTo;
      if (p > lower) { cityTax += (Math.min(p, top) - lower) * b.pct; tier = i; }
      lower = top;
    });
    if (c.cap != null) cityTax = Math.min(cityTax, c.cap);
    rate = p > 0 ? Math.round((cityTax / (p / 1000)) * 100) / 100 : 0;
  } else if (c) {
    tier = c.tiers.findIndex((t) => t.max == null || p <= t.max);
    if (tier < 0) tier = c.tiers.length - 1;
    rate = c.tiers[tier].rate;
    cityTax = (p / 1000) * rate;
  }
  const countyTax = c && c.own ? 0 : (p / 1000) * countyRate;
  return { price: p, cityTax, countyTax, total: cityTax + countyTax, rate, tier };
}

/** The bands of a city as the table shows them: [{ band, rate }]. */
export function bandsOf(c) {
  if (c.marginal) {
    return c.marginal.map((b, i) => {
      const lo = i ? c.marginal[i - 1].upTo : 0;
      const band = !i ? `Up to ${money(b.upTo)}` : b.upTo == null ? `The part over ${money(lo)}` : `The part from ${money(lo)} to ${money(b.upTo)}`;
      return { band, rate: b.pct ? perK(b.pct * 1000) : "None" };
    });
  }
  return c.tiers.map((t, i) => {
    const lo = i ? c.tiers[i - 1].max : 0;
    const band = c.tiers.length === 1 ? "Any price" : !i ? `Up to ${money(t.max)}` : t.max == null ? `Over ${money(lo)}` : `Over ${money(lo)} to ${money(t.max)}`;
    return { band, rate: perK(t.rate) };
  });
}

/** The output cells, keyed by their data-out attribute. */
export function formatTT(c, r, countyRate) {
  const cityLine = !c ? "No city transfer tax here"
    : c.marginal ? (r.cityTax ? `${c.city}: on the part of the price over ${money(c.marginal[0].upTo)}` : `${c.city}: none at this price`)
    : `${perK(r.rate)} per $1,000 of the whole price`;
  return {
    city: money(r.cityTax),
    cityLine,
    county: money(r.countyTax),
    countyLine: c && c.own ? "Included in the city's tax" : `${perK(countyRate)} per $1,000, every county`,
    total: money(r.total),
    totalLine: r.total ? `Split evenly: ${money(r.total / 2)} each` : "",
    note: c && c.note ? c.note : "",
    at: `At ${money(r.price)}`,
  };
}

const findCity = (cities, name) => {
  const n = String(name || "").trim().toLowerCase();
  return cities.find((c) => c.city.toLowerCase() === n) || null;
};

// ── The map ──
// Each city with a tax of its own, shaded by its rate at the price typed.
// Geometry is /seo/ca-transfer-tax-map.json: every county's outline and the
// 30 cities' shapes, cut from the property tax map's file by model.js.
// A tap picks the city, the same as the City menu (the keyboard route).

export const TT_BREAKS = [3, 7.5, 13, 20];
export const ttBucket = (rate) => {
  let i = 0;
  while (i < TT_BREAKS.length && rate >= TT_BREAKS[i]) i++;
  return i;
};
const CORE_BAY = ["Alameda", "Contra Costa", "San Francisco", "San Mateo", "Santa Clara", "Marin"];
const SOUTH = ["Los Angeles", "Riverside"];
/** [name, does this city belong], tightest first: a picked city opens the first region that holds it. */
export const TT_REGIONS = [
  ["Bay Area", (c) => CORE_BAY.includes(c.county)],
  ["Los Angeles area", (c) => SOUTH.includes(c.county)],
  ["Northern California", (c) => !SOUTH.includes(c.county)],
  ["California", null],
];
const SVG = "http://www.w3.org/2000/svg";
const svgEl = (tag, attrs = {}) => {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

const MAX_K = 80; // whole state = 1; 80 is a few blocks of one city
const DOTS_UNDER = 0.2; // pixels per map unit: below this a city's shape is a speck, so it is a dot

function startMap(host, d, geo, { onPick }) {
  const shape = new Map(geo.cities.map((g) => [g.city, g]));
  const cities = d.cities.filter((c) => shape.has(c.city));
  let region = 0; // the chip in force, or null once the view is moved by hand
  let price = 0, picked = null, hover = null;

  const chips = el("div", "m-chips");
  const frame = el("div", "m-frame tt-frame");
  const svg = svgEl("svg", { role: "img", "aria-label": "Map of California cities with their own transfer tax" });
  const land = svgEl("g", { class: "m-land" });
  const lines = svgEl("g", { class: "m-lines" });
  for (const c of geo.counties) { land.append(svgEl("path", { d: c.d })); lines.append(svgEl("path", { d: c.d })); }
  const shapes = svgEl("g", { class: "m-cities" });
  const dotsG = svgEl("g", { class: "m-dots" });
  const sel = svgEl("path", { class: "m-sel" });
  const selDot = svgEl("circle", { class: "m-sel-dot" });
  const labels = svgEl("g", { class: "m-labels" });
  // One shape and one dot per city, made once; the zoom decides which of the two shows.
  const marks = cities.map((c, i) => {
    const g = shape.get(c.city);
    const m = { c, g, path: svgEl("path", { d: g.d, "data-i": i }), dot: svgEl("circle", { cx: g.x, cy: g.y, "data-i": i }) };
    shapes.append(m.path);
    dotsG.append(m.dot);
    return m;
  });
  svg.append(land, lines, shapes, dotsG, sel, selDot, labels);
  const tip = el("div", "m-tip tt-tip");
  const zoomBar = el("div", "m-zoom");
  const zoomBtn = (text, label, f) => {
    const b = el("button", null, text);
    b.type = "button";
    b.setAttribute("aria-label", label);
    b.addEventListener("click", () => { markChip(null); animateTo(view.x, view.y, view.k * f); });
    return b;
  };
  zoomBar.append(zoomBtn("+", "Zoom in", 2), zoomBtn("−", "Zoom out", 0.5));
  frame.append(svg, tip, zoomBar);
  const legend = el("div", "m-legend");
  legend.append(el("span", "m-legend-title", "City rate per $1,000"));
  const keys = ["Under $3", "$3 to $7.50", "$7.50 to $13", "$13 to $20", "$20 and up"];
  keys.forEach((k, i) => { const s = el("span", "m-key"); s.append(el("i", `q${i}`), document.createTextNode(k)); legend.append(s); });
  host.append(chips, frame, legend);
  host.hidden = false;

  const markChip = (i) => {
    region = i;
    [...chips.children].forEach((b, n) => b.setAttribute("aria-pressed", String(n === i)));
  };
  TT_REGIONS.forEach(([name], i) => {
    const b = el("button", "m-chip", name);
    b.type = "button";
    b.addEventListener("click", () => { markChip(i); const v = regionView(i); animateTo(v.x, v.y, v.k); });
    chips.append(b);
  });

  // ── view: center (x, y) in map units, zoom k (1 = the whole state fits) ──
  let vpW = 0, vpH = 0, base = 1, anim = 0;
  const view = { x: geo.width / 2, y: geo.height / 2, k: 1 };
  const scale = () => base * view.k;
  const dots = () => scale() < DOTS_UNDER;

  /** The view that frames one chip's cities. */
  const regionView = (i) => {
    const inRegion = TT_REGIONS[i][1];
    const pts = inRegion ? cities.filter(inRegion).map((c) => shape.get(c.city)) : [];
    if (!pts.length) return { x: geo.width / 2, y: geo.height / 2, k: 1 };
    let x0 = Math.min(...pts.map((g) => g.x)), x1 = Math.max(...pts.map((g) => g.x));
    let y0 = Math.min(...pts.map((g) => g.y)), y1 = Math.max(...pts.map((g) => g.y));
    const pad = Math.max(x1 - x0, y1 - y0) * 0.16 + 40;
    x0 -= pad; x1 += pad; y0 -= pad; y1 += pad;
    const k = Math.min(vpW / (x1 - x0), vpH / (y1 - y0)) / base;
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, k: Math.min(MAX_K, Math.max(1, k)) };
  };

  const paintSel = () => {
    const m = picked && marks.find((n) => n.c === picked);
    const asDot = dots();
    if (m && !asDot) sel.setAttribute("d", m.g.d); else sel.removeAttribute("d");
    selDot.toggleAttribute("hidden", !(m && asDot));
    if (m) { selDot.setAttribute("cx", m.g.x); selDot.setAttribute("cy", m.g.y); selDot.setAttribute("r", 11 / scale()); }
  };

  const applyView = () => {
    const s = scale();
    const w = vpW / s, ht = vpH / s;
    view.x = w >= geo.width ? geo.width / 2 : Math.min(geo.width - w / 2, Math.max(w / 2, view.x));
    view.y = ht >= geo.height ? geo.height / 2 : Math.min(geo.height - ht / 2, Math.max(ht / 2, view.y));
    svg.setAttribute("viewBox", `${view.x - w / 2} ${view.y - ht / 2} ${w} ${ht}`);
    const asDot = dots();
    shapes.style.display = asDot ? "none" : "";
    dotsG.style.display = asDot ? "" : "none";
    if (asDot) for (const m of marks) m.dot.setAttribute("r", (m.c === picked ? 7.5 : 6) / s);
    paintSel();
    // Zoomed out, one finger scrolls the page; zoomed in, it pans the map.
    svg.style.touchAction = view.k > 1.02 ? "none" : "pan-y";
    svg.classList.toggle("can-pan", view.k > 1.02);
  };

  // Names where they fit: the picked city first, then the highest rates.
  const drawLabels = () => {
    const s = scale();
    const x0 = view.x - vpW / s / 2, y0 = view.y - vpH / s / 2;
    const asDot = dots();
    labels.replaceChildren();
    const taken = [];
    const rate = (c) => computeTT(c, price, d.countyRate).rate;
    const order = [...marks].sort((a, b) => (b.c === picked) - (a.c === picked) || rate(b.c) - rate(a.c));
    for (const { c, g } of order) {
      const sx = (g.x - x0) * s, sy = (g.y - y0) * s - (asDot ? 14 : 0); // over a dot, on a shape
      const tw = c.city.length * 6.4 + 8;
      const box = [sx - tw / 2, sy - 9, sx + tw / 2, sy + 9];
      if (box[0] < 2 || box[2] > vpW - 2 || box[1] < 2 || box[3] > vpH - 2) continue;
      if (taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) continue;
      taken.push(box);
      const t = svgEl("text", { x: g.x, y: g.y + (asDot ? -10 : 4) / s, "font-size": 11.5 / s, "stroke-width": 3 / s, class: c === picked ? "on" : "" });
      t.textContent = c.city;
      labels.append(t);
    }
  };

  // Glide to a view (zoom eased on a log scale, so it reads as one move).
  const animateTo = (x, y, k) => {
    cancelAnimationFrame(anim);
    const to = { x, y, k: Math.min(MAX_K, Math.max(1, k)) };
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || document.hidden || !vpW) {
      Object.assign(view, to);
      applyView();
      drawLabels();
      return;
    }
    labels.replaceChildren();
    const from = { ...view };
    const t0 = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - t0) / 380);
      const e = 1 - (1 - t) ** 3;
      view.k = from.k * (to.k / from.k) ** e;
      view.x = from.x + (to.x - from.x) * e;
      view.y = from.y + (to.y - from.y) * e;
      applyView();
      if (t < 1) anim = requestAnimationFrame(step);
      else drawLabels();
    };
    anim = requestAnimationFrame(step);
  };

  const paintRates = () => {
    for (const m of marks) {
      const cls = `q${ttBucket(computeTT(m.c, price, d.countyRate).rate)}`;
      m.path.setAttribute("class", cls);
      m.dot.setAttribute("class", cls);
    }
  };

  const showTip = () => {
    const c = hover || picked;
    tip.hidden = !c;
    if (!c) return;
    const r = computeTT(c, price, d.countyRate);
    tip.replaceChildren(
      el("strong", null, c.city),
      el("span", "m-tip-rate", c.marginal ? (r.cityTax ? `${money(r.cityTax)} city tax` : "No city tax at this price") : `${perK(r.rate)} per $1,000`),
      el("span", null, `City + county at ${money(price)}: ${money(r.total)}`),
    );
  };

  // The frame's size is known (or changed): a chip's view is framed again, a hand-set view keeps its center.
  const layout = () => {
    const w = frame.clientWidth || 600, ht = frame.clientHeight || 420;
    if (w === vpW && ht === vpH) return;
    vpW = w; vpH = ht;
    base = Math.min(vpW / geo.width, vpH / geo.height);
    cancelAnimationFrame(anim);
    if (region != null) Object.assign(view, regionView(region));
    applyView();
    drawLabels();
  };

  // ── pointer: drag to pan, wheel or pinch to zoom, tap to pick ──
  const toMap = (e) => {
    const f = svg.getBoundingClientRect();
    const s = scale();
    return { x: view.x + (e.clientX - f.left - f.width / 2) / s, y: view.y + (e.clientY - f.top - f.height / 2) / s };
  };
  const cityOf = (target) => {
    const i = target?.dataset?.i;
    return i !== undefined ? marks[+i].c : null;
  };
  const pointers = new Map();
  let dragged = false, wheelTimer = 0, pinch = null;
  let active = false; // a plain wheel only zooms once the map has been clicked, so it can't hijack page scroll

  svg.addEventListener("pointerdown", (e) => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
    dragged = false;
    active = true;
    cancelAnimationFrame(anim);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), k: view.k };
    }
  });
  svg.addEventListener("pointermove", (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) {
      if (e.pointerType === "mouse") { hover = cityOf(e.target); showTip(); }
      return;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (pointers.size === 2 && pinch) {
      const [a, b] = [...pointers.values()];
      view.k = Math.min(MAX_K, Math.max(1, (pinch.k * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.d));
      dragged = true;
      markChip(null);
      labels.replaceChildren();
      applyView();
      return;
    }
    if (!dragged && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) > 5) {
      dragged = true;
      if (view.k > 1.02) svg.setPointerCapture?.(e.pointerId);
    }
    if (dragged && view.k > 1.02) {
      const s = scale();
      view.x -= dx / s;
      view.y -= dy / s;
      markChip(null);
      labels.replaceChildren();
      applyView();
    }
  });
  const endPointer = (e) => {
    const had = pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (!had) return;
    if (dragged) {
      if (!pointers.size) drawLabels();
      return;
    }
    if (e.type !== "pointerup") return;
    // Pointer capture retargets events to the svg, so ask the document.
    const c = cityOf(document.elementFromPoint(e.clientX, e.clientY));
    if (c) onPick(c.city);
  };
  svg.addEventListener("pointerup", endPointer);
  svg.addEventListener("pointercancel", endPointer);
  svg.addEventListener("pointerleave", () => { active = false; hover = null; showTip(); });
  svg.addEventListener("dblclick", (e) => e.preventDefault());
  svg.addEventListener("wheel", (e) => {
    if (!active && !e.ctrlKey) return;
    e.preventDefault();
    const p = toMap(e);
    const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002));
    const k = Math.min(MAX_K, Math.max(1, view.k * f));
    const ratio = view.k / k;
    view.x = p.x - (p.x - view.x) * ratio;
    view.y = p.y - (p.y - view.y) * ratio;
    view.k = k;
    markChip(null);
    applyView();
    clearTimeout(wheelTimer);
    wheelTimer = setTimeout(drawLabels, 120);
  }, { passive: false });

  markChip(0);
  layout();
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(layout).observe(frame);
  return {
    /** The price or the picked city changed. A newly picked city that is off screen opens the tightest region that shows it. */
    set(nextPrice, city) {
      const next = cities.find((c) => c.city === city) || null;
      const fresh = next && next !== picked;
      price = nextPrice; picked = next;
      paintRates();
      if (fresh) {
        const g = shape.get(next.city);
        const s = scale();
        const seen = region == null
          ? Math.abs(g.x - view.x) < vpW / s / 2 && Math.abs(g.y - view.y) < vpH / s / 2
          : !TT_REGIONS[region][1] || TT_REGIONS[region][1](next);
        if (!seen) {
          const i = TT_REGIONS.findIndex(([, f]) => !f || f(next));
          markChip(i);
          const v = regionView(i);
          animateTo(v.x, v.y, v.k);
          showTip();
          return;
        }
      }
      applyView();
      drawLabels();
      showTip();
    },
  };
}

async function start() {
  const form = document.querySelector("[data-ttcalc]");
  if (!form) return;
  const d = await fetch(form.dataset.src).then((r) => r.json());
  const price = form.elements.price;
  const pick = form.elements.city;
  liveCommas(price);
  const q = new URLSearchParams(location.search);
  if (Number(q.get("price")) > 0) price.value = Math.round(Number(q.get("price"))).toLocaleString("en-US");
  if (q.has("city")) pick.value = findCity(d.cities, q.get("city"))?.city || "";
  let map = null;
  const draw = () => {
    const p = Number(price.value.replace(/\D/g, "")) || 0;
    const c = findCity(d.cities, pick.value);
    const out = formatTT(c, computeTT(c, p, d.countyRate), d.countyRate);
    for (const el of document.querySelectorAll("[data-out]")) el.textContent = out[el.dataset.out] ?? "";
    const note = document.querySelector("[data-ttnote]");
    if (note) note.hidden = !out.note;
    for (const cell of document.querySelectorAll("[data-total]")) {
      const row = findCity(d.cities, cell.dataset.total);
      cell.textContent = money(computeTT(row, p, d.countyRate).total);
    }
    map?.set(p, c ? c.city : "");
    for (const tr of document.querySelectorAll("tr[data-city]")) {
      const mine = !!c && tr.dataset.city === c.city;
      const row = findCity(d.cities, tr.dataset.city);
      tr.classList.toggle("tt-on", mine);
      const bands = row ? (row.marginal || row.tiers).length : 0;
      tr.classList.toggle("tt-tier", bands > 1 && computeTT(row, p, d.countyRate).tier === Number(tr.dataset.tier));
    }
  };
  form.addEventListener("input", draw);
  form.addEventListener("submit", (e) => e.preventDefault());
  draw();
  // The map is an extra: the page is whole without it.
  const host = document.querySelector("[data-ttmap]");
  if (host) {
    try {
      const geo = await fetch(host.dataset.src).then((r) => r.json());
      map = startMap(host, d, geo, { onPick: (city) => { pick.value = city; draw(); } });
      draw();
    } catch { /* no map */ }
  }
}

if (typeof document !== "undefined") start();
