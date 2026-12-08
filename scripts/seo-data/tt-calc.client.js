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
}

if (typeof document !== "undefined") start();
