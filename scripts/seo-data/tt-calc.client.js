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

function startMap(host, d, geo, { onPick }) {
  const shape = new Map(geo.cities.map((g) => [g.city, g]));
  const cities = d.cities.filter((c) => shape.has(c.city));
  let region = 0, price = 0, picked = null, hover = null;

  const chips = el("div", "m-chips");
  const frame = el("div", "m-frame tt-frame");
  const svg = svgEl("svg", { role: "img", "aria-label": "Map of California cities with their own transfer tax" });
  const land = svgEl("g", { class: "m-land" });
  const lines = svgEl("g", { class: "m-lines" });
  for (const c of geo.counties) { land.append(svgEl("path", { d: c.d })); lines.append(svgEl("path", { d: c.d })); }
  const marks = svgEl("g");
  const labels = svgEl("g", { class: "m-labels" });
  svg.append(land, lines, marks, labels);
  const tip = el("div", "m-tip tt-tip");
  frame.append(svg, tip);
  const legend = el("div", "m-legend");
  legend.append(el("span", "m-legend-title", "City rate per $1,000"));
  const keys = ["Under $3", "$3 to $7.50", "$7.50 to $13", "$13 to $20", "$20 and up"];
  keys.forEach((k, i) => { const s = el("span", "m-key"); s.append(el("i", `q${i}`), document.createTextNode(k)); legend.append(s); });
  host.append(chips, frame, legend);
  host.hidden = false;

  TT_REGIONS.forEach(([name], i) => {
    const b = el("button", "m-chip", name);
    b.type = "button";
    b.addEventListener("click", () => { region = i; draw(); });
    chips.append(b);
  });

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

  function draw() {
    [...chips.children].forEach((b, i) => b.setAttribute("aria-pressed", String(i === region)));
    const W = frame.clientWidth || 600, H = frame.clientHeight || 420;
    const inRegion = TT_REGIONS[region][1];
    const pts = inRegion ? cities.filter(inRegion).map((c) => shape.get(c.city)) : [];
    let x0 = 0, y0 = 0, x1 = geo.width, y1 = geo.height;
    if (pts.length) {
      x0 = Math.min(...pts.map((g) => g.x)); x1 = Math.max(...pts.map((g) => g.x));
      y0 = Math.min(...pts.map((g) => g.y)); y1 = Math.max(...pts.map((g) => g.y));
      const pad = Math.max(x1 - x0, y1 - y0) * 0.16 + 40;
      x0 -= pad; x1 += pad; y0 -= pad; y1 += pad;
    }
    // Grow the box to the frame's shape, so one map unit is the same number of pixels both ways.
    let w = x1 - x0, h = y1 - y0;
    if (w / h < W / H) { const nw = h * (W / H); x0 -= (nw - w) / 2; w = nw; } else { const nh = w / (W / H); y0 -= (nh - h) / 2; h = nh; }
    svg.setAttribute("viewBox", `${x0} ${y0} ${w} ${h}`);
    const px = W / w; // screen pixels per map unit
    const dots = px < 0.2; // the whole state: a city's shape would be a speck
    marks.setAttribute("class", dots ? "m-dots" : "m-cities");
    marks.replaceChildren();
    labels.replaceChildren();
    const taken = [];
    const order = [...cities].sort((a, b) => (b === picked) - (a === picked) || computeTT(b, price, d.countyRate).rate - computeTT(a, price, d.countyRate).rate);
    for (const c of cities) {
      const g = shape.get(c.city);
      const r = computeTT(c, price, d.countyRate);
      const cls = `q${ttBucket(r.rate)}`;
      const m = dots ? svgEl("circle", { cx: g.x, cy: g.y, r: (c === picked ? 7.5 : 6) / px, class: cls }) : svgEl("path", { d: g.d, class: cls });
      m.addEventListener("pointerenter", () => { hover = c; showTip(); });
      m.addEventListener("pointerleave", () => { hover = null; showTip(); });
      m.addEventListener("click", () => onPick(c.city));
      marks.append(m);
      if (c === picked) marks.append(dots ? svgEl("circle", { cx: g.x, cy: g.y, r: 11 / px, class: "m-sel-dot" }) : svgEl("path", { d: g.d, class: "m-sel" }));
    }
    // Names where they fit: the picked city first, then the highest rates.
    for (const c of order) {
      const g = shape.get(c.city);
      const sx = (g.x - x0) * px, sy = (g.y - y0) * px - (dots ? 14 : 0); // over a dot, on a shape
      const tw = c.city.length * 6.4 + 8;
      const box = [sx - tw / 2, sy - 9, sx + tw / 2, sy + 9];
      if (box[0] < 2 || box[2] > W - 2 || box[1] < 2 || box[3] > H - 2) continue;
      if (taken.some((t) => box[0] < t[2] && box[2] > t[0] && box[1] < t[3] && box[3] > t[1])) continue;
      taken.push(box);
      const t = svgEl("text", { x: g.x, y: g.y + (dots ? -10 : 4) / px, "font-size": 11.5 / px, "stroke-width": 3 / px, class: c === picked ? "on" : "" });
      t.textContent = c.city;
      labels.append(t);
    }
    showTip();
  }

  if (typeof ResizeObserver !== "undefined") new ResizeObserver(draw).observe(frame);
  return {
    /** The price or the picked city changed. A newly picked city opens the tightest region that shows it. */
    set(nextPrice, city) {
      const next = cities.find((c) => c.city === city) || null;
      if (next && next !== picked) {
        const cur = TT_REGIONS[region][1];
        if (cur && !cur(next)) region = TT_REGIONS.findIndex(([, f]) => !f || f(next));
      }
      price = nextPrice; picked = next;
      draw();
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
