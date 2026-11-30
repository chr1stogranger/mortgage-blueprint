// Property-tax calculator for the static CA tax pages, served as
// /seo/tax-calc.js (an ES module, copied as-is by scripts/seo-data-pages.mjs).
//
// Progressive enhancement: the page's HTML already shows this calculator
// filled in for a default case (render.js computes it with computeTax below),
// so crawlers and no-JS readers get real numbers. In a browser this script
// makes the form live: a search across the sourced cities
// (/seo/ca-tax-rates.json), price, rate, the homeowners' exemption and fixed
// assessments. On the hub it also loads the map (/seo/tax-map.js).
//
// Same math as Blueprint's Tax breakdown (MortgageBlueprint.jsx calc):
// taxable = max(0, price - exemption); base = taxable x rate;
// annual = base + fixed assessments. The true (effective) tax rate is annual /
// price: on a new purchase the price is the assessed value. The generator and
// the tests import computeTax from this file, so the static and live numbers
// can't disagree.

import { liveCommas } from "./num-input.js";

export const HOMEOWNERS_EXEMPTION = 7000;

// Disabled veterans' exemption under SB 296 (Rev. & Tax. Code 205.5.1), lien
// dates 2027 through 2031. The basic amount and income limit rise every year
// with the Board of Equalization's inflation factor, so refresh them each May.
export const VET_VALUE_CAP = 1000000;
export const VET_BASIC_EXEMPTION = 185889;
export const VET_INCOME_LIMIT = 83474;

export const EXEMPTION_NAMES = {
  home: "Homeowners' exemption",
  vet: "Disabled veteran exemption",
  "vet-low": "Disabled veteran exemption",
  none: "No exemption",
};

/**
 * Dollars off the assessed value. A home gets one exemption, never two. Veterans
 * exempt half of the first $1M (all of it at or under the income limit); homes
 * up to twice the basic amount keep the basic exemption, which is worth more there.
 * @param {"home" | "vet" | "vet-low" | "none"} mode
 */
export function exemptionAmount(mode, price) {
  const capped = Math.min(price, VET_VALUE_CAP);
  if (mode === "home") return Math.min(HOMEOWNERS_EXEMPTION, price);
  if (mode === "vet-low") return capped;
  if (mode === "vet") return Math.max(capped * 0.5, Math.min(price, VET_BASIC_EXEMPTION));
  return 0;
}

/**
 * @param {{ price: number, ratePct: number, mode: "home" | "vet" | "vet-low" | "none", fixed: number }} v
 * @returns {{ exemption: number, taxable: number, base: number, fixed: number, annual: number, monthly: number, effectivePct: number }}
 */
export function computeTax({ price, ratePct, mode, fixed }) {
  const p = Number.isFinite(price) && price > 0 ? price : 0;
  const r = Number.isFinite(ratePct) && ratePct > 0 ? ratePct / 100 : 0;
  const f = Number.isFinite(fixed) && fixed > 0 ? fixed : 0;
  const exemption = exemptionAmount(mode, p);
  const taxable = Math.max(0, p - exemption);
  const base = taxable * r;
  const annual = base + f;
  return { price: p, exemption, taxable, base, fixed: f, annual, monthly: annual / 12, effectivePct: p > 0 ? (annual / p) * 100 : 0 };
}

const usd0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const usd2 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** The output cells, keyed by their data-out attribute. */
export function formatTax(t) {
  return {
    price: usd0.format(t.price),
    exemption: t.exemption ? `-${usd0.format(t.exemption)}` : "$0",
    taxable: usd0.format(t.taxable),
    base: usd2.format(t.base),
    fixed: usd2.format(t.fixed),
    annual: usd2.format(t.annual),
    monthly: usd2.format(t.monthly),
    effective: `${t.effectivePct.toFixed(3)}%`,
  };
}

/**
 * A city's starting fixed-assessment estimate and the sentence that labels it
 * as one. `table` is { default, cities } (see src/data/caFixedAssessments.js).
 * @returns {{ est: number, note: string }}
 */
export function fixedEstimate(city, table) {
  const row = table.cities[city];
  const dollars = (n) => usd0.format(n);
  if (row) return { est: row.est, note: `In ${city} they often run ${dollars(row.low)} to ${dollars(row.high)} a year, so we start at ${dollars(row.est)}. They vary by parcel, so check the actual bill.` };
  return { est: table.default, note: `We start with an estimate of ${dollars(table.default)} a year. They vary by parcel, so check the actual bill.` };
}

const fold = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Cities matching a search, best first: the name itself, then the start of a
 * word in it, then anywhere in it, then the county ("marin county" lists Marin).
 * @param {{ city: string, county: string }[]} cities
 */
export function searchCities(cities, query, limit = 100) {
  const q = fold(query).replace(/\bcounty\b/g, "").replace(/\s+/g, " ").trim();
  if (!q) return [];
  const rank = (c) => {
    const name = fold(c.city), county = fold(c.county);
    if (name === q) return 0;
    if (name.startsWith(q)) return 1;
    if (` ${name}`.includes(` ${q}`)) return 2;
    if (county === q || county.startsWith(q)) return 3;
    if (name.includes(q)) return 4;
    return ` ${county}`.includes(` ${q}`) ? 5 : -1;
  };
  return cities
    .map((c) => [rank(c), c])
    .filter(([r]) => r >= 0)
    // Among name matches the shorter name is the closer one: "san jo" is San Jose before San Joaquin.
    .sort((a, b) => a[0] - b[0] || (a[0] < 3 ? a[1].city.length - b[1].city.length : 0) || a[1].city.localeCompare(b[1].city))
    .slice(0, limit)
    .map(([, c]) => c);
}

const countyLabel = (county) => (county === "San Francisco" ? "San Francisco" : `${county} County`);

const num = (s) => {
  const n = parseFloat(String(s).replace(/[^0-9.]/g, ""));
  return Number.isFinite(n) ? n : 0;
};
const commas = (n) => (n ? Math.round(n).toLocaleString("en-US") : "");

function init(form) {
  const $ = (name) => form.elements.namedItem(name);
  const city = $("city"), price = $("price"), rate = $("rate"), fixed = $("fixed");
  const list = form.querySelector("[data-citylist]");
  const hint = form.querySelector("[data-cityhint]");
  const bill = form.querySelector("[data-bill]");
  const fyOut = form.querySelector("[data-fy]");
  const fixedNote = form.querySelector("[data-fixednote]");
  const vetNote = form.querySelector("[data-vetnote]");
  let fixedTouched = false; // once someone enters their own figure, picking a city keeps it
  let data = null;
  let map = null;
  let current = city.value; // the last real city, restored when a search is abandoned
  let results = [];
  let active = -1;

  const exemptionMode = () => {
    const choice = $("exemption").value;
    return choice === "vet" && $("vetlow").checked ? "vet-low" : choice;
  };
  const render = () => {
    const mode = exemptionMode();
    const out = formatTax(computeTax({ price: num(price.value), ratePct: num(rate.value), mode, fixed: num(fixed.value) }));
    for (const [k, v] of Object.entries(out)) {
      for (const el of form.querySelectorAll(`[data-out="${k}"]`)) el.textContent = v;
    }
    for (const el of form.querySelectorAll("[data-exname]")) el.textContent = EXEMPTION_NAMES[mode];
    for (const el of form.querySelectorAll("[data-ratepct]")) el.textContent = `${num(rate.value).toFixed(4)}%`;
    vetNote.hidden = !mode.startsWith("vet");
  };
  const setBill = (county) => {
    const url = data?.bills[county];
    if (!bill) return;
    bill.hidden = !url;
    if (url) {
      bill.href = url;
      bill.textContent = `Look up your ${countyLabel(county)} tax bill`;
    }
  };
  // A city someone picks becomes the page's address, so the link they copy or
  // share is that city's own page (and its own preview card), not the hub's.
  const followCity = (x) => {
    window.va?.("event", { name: "Tax city picked", data: { city: x.city, county: x.county } });
    if (!x.path || x.path === location.pathname) return;
    try { history.replaceState(history.state, "", x.path); } catch { /* sandboxed frames can refuse */ }
  };
  const pickCity = (name, mapOpts, { user = true } = {}) => {
    const x = data?.cities.find((c) => c.city === name);
    if (!x) return;
    if (user) followCity(x);
    current = x.city;
    city.value = x.city;
    rate.value = x.pct.toFixed(4);
    if (fyOut) fyOut.textContent = `FY ${x.fy}`;
    setBill(x.county);
    const est = fixedEstimate(x.city, data.fixed);
    if (fixedNote) fixedNote.textContent = est.note;
    if (!fixedTouched) fixed.value = commas(est.est);
    map?.select(x.city, mapOpts);
    render();
  };

  // ── city search (ARIA combobox) ──
  const closeList = () => {
    list.hidden = true;
    results = [];
    active = -1;
    city.setAttribute("aria-expanded", "false");
    city.removeAttribute("aria-activedescendant");
  };
  const setActive = (i) => {
    active = i;
    [...list.children].forEach((li, n) => {
      const on = n === i;
      li.setAttribute("aria-selected", on ? "true" : "false");
      if (on) {
        city.setAttribute("aria-activedescendant", li.id);
        li.scrollIntoView({ block: "nearest" });
      }
    });
  };
  const openList = () => {
    if (!data) return;
    results = searchCities(data.cities, city.value);
    list.textContent = "";
    if (!results.length) {
      const li = document.createElement("li");
      li.className = "none";
      li.textContent = `No match. Rates cover ${data.cities.length} California cities and communities.`;
      list.append(li);
    }
    results.forEach((c, i) => {
      const li = document.createElement("li");
      li.id = `tax-city-opt-${i}`;
      li.setAttribute("role", "option");
      li.dataset.i = i;
      const name = document.createElement("span");
      name.textContent = c.city;
      const county = document.createElement("span");
      county.className = "sub";
      county.textContent = countyLabel(c.county);
      const pct = document.createElement("span");
      pct.className = "pct";
      pct.textContent = `${c.pct.toFixed(4)}%`;
      li.append(name, county, pct);
      list.append(li);
    });
    list.hidden = false;
    list.scrollTop = 0;
    city.setAttribute("aria-expanded", "true");
    if (results.length) setActive(0);
    else city.removeAttribute("aria-activedescendant");
  };
  const choose = (c) => {
    closeList();
    pickCity(c.city, { frame: true });
  };

  city.addEventListener("focus", () => city.select());
  city.addEventListener("input", openList);
  city.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      city.value = current;
      closeList();
      city.select();
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (results[active]) choose(results[active]);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (list.hidden) openList();
      else if (results.length) setActive((active + (e.key === "ArrowDown" ? 1 : results.length - 1)) % results.length);
    }
  });
  city.addEventListener("blur", () => {
    city.value = current;
    closeList();
  });
  // mousedown keeps focus in the input, so blur doesn't close the list under the click.
  list.addEventListener("mousedown", (e) => e.preventDefault());
  list.addEventListener("click", (e) => {
    const c = results[e.target.closest("li")?.dataset.i];
    if (c) choose(c);
  });

  form.addEventListener("submit", (e) => e.preventDefault());
  // Counted in Vercel Web Analytics (public/va.js): who goes on to look up a real bill.
  bill?.addEventListener("click", () => window.va?.("event", { name: "Tax bill lookup", data: { county: bill.textContent.replace(/^Look up your | tax bill$/g, "") } }));
  form.addEventListener("input", (e) => {
    if (e.target === fixed) fixedTouched = true;
    if (e.target !== city) render();
  });
  for (const el of [price, fixed]) liveCommas(el);
  for (const el of [price, fixed]) el.addEventListener("blur", () => { el.value = commas(num(el.value)) || (el === fixed ? "0" : ""); render(); });
  form.classList.add("live");

  // Prefill from the link (Christo 2026-11-29): Blueprint's tax panel opens
  // this page with the borrower's ?city=&price=&ex=home|none. An unknown city
  // is ignored; the URL keeps the query so a reload shows the same numbers.
  const qs = (() => { try { return new URLSearchParams(location.search); } catch { return new URLSearchParams(); } })();
  const qCity = qs.get("city");
  const qPrice = num(qs.get("price") || "");
  const qEx = qs.get("ex");
  if (qPrice > 0) price.value = commas(qPrice);
  if (qEx === "home" || qEx === "none") {
    const radio = form.querySelector(`input[name="exemption"][value="${qEx}"]`);
    if (radio) radio.checked = true;
  }
  if (qPrice > 0 || qEx) render();

  fetch(form.dataset.src)
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((d) => {
      data = d;
      if (hint) hint.textContent = `Search ${d.cities.length} cities by name or county`;
      if (qCity && d.cities.some((c) => c.city === qCity)) {
        current = qCity;
        pickCity(qCity, undefined, { user: false }); // the map re-selects it once loaded
      }
      const mapEl = form.querySelector("[data-taxmap]");
      if (!mapEl) return;
      mapEl.hidden = false; // holds its space while the geometry loads, so the page doesn't jump
      return import(mapEl.dataset.js)
        .then((m) => m.initTaxMap(mapEl, { data: d, onPick: (name) => pickCity(name, { frame: "auto" }), onCounty: setBill }))
        .then((m) => {
          map = m;
          pickCity(current, undefined, { user: false });
        })
        .catch(() => { mapEl.hidden = true; form.classList.add("no-map"); });
    })
    .catch(() => { form.classList.add("no-map"); /* keep the one pre-rendered city; the rest still works */ });
}

if (typeof document !== "undefined") {
  for (const f of document.querySelectorAll("form[data-taxcalc]")) init(f);
}
