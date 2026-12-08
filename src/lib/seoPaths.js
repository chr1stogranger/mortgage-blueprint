// Paths of the static SEO pages (scripts/seo-data-pages.mjs), shared by the
// generator and the app so an in-app link can never point at a page the build
// didn't make. Absolute URLs use the production origin: in the native app
// (Capacitor serves from https://localhost) a relative link would be dead.

import { CA_CITY_COUNTY } from "../data/caCityCounty.js";

export const SEO_ORIGIN = "https://blueprint.realstack.app";
export const CA_TAX_HUB_PATH = "/property-tax/california/";

/** "St. Helena" -> "st-helena", "Alameda County" -> "alameda-county". */
export function slugify(s) {
 return String(s)
  .normalize("NFD").replace(/[̀-ͯ]/g, "")
  .toLowerCase().replace(/['’.]/g, "")
  .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

export const caCityTaxPath = (city) => `${CA_TAX_HUB_PATH}${slugify(city)}/`;
export const caCountyTaxPath = (county) => `${CA_TAX_HUB_PATH}${slugify(county)}-county/`;

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const PAGE_COUNTIES = new Set(Object.values(CA_CITY_COUNTY));

/** Absolute URL of a sourced city's page, or null (no page is generated for it). */
export const caCityTaxUrl = (city) => (city && has(CA_CITY_COUNTY, city) ? SEO_ORIGIN + caCityTaxPath(city) : null);
/** Absolute URL of a county's tax page ("Alameda"), or null when it has no sourced cities. */
export const caCountyTaxUrl = (county) => (PAGE_COUNTIES.has(county) ? SEO_ORIGIN + caCountyTaxPath(county) : null);
export const CA_TAX_HUB_URL = SEO_ORIGIN + CA_TAX_HUB_PATH;

export const CA_INS_HUB_PATH = "/home-insurance/california/";
/** The California home insurance map, opened on a ZIP when there is one. */
export const caInsurancePath = (zip) => CA_INS_HUB_PATH + (/^\d{5}$/.test(String(zip || "")) ? `?zip=${zip}` : "");

export const CA_TRANSFER_TAX_PATH = "/transfer-tax/california/";
/** Every California city's transfer tax, opened on a city (as the Costs tab names it) and price. */
export function caTransferTaxPath(city, price) {
 const q = new URLSearchParams();
 if (city && city !== "Not listed") q.set("city", city);
 if (price > 0) q.set("price", String(Math.round(price)));
 const str = q.toString();
 return CA_TRANSFER_TAX_PATH + (str ? `?${str}` : "");
}

export const LOAN_LIMITS_PATH = "/loan-limits/";
/**
 * The loan limit pages: the state's page opened on the county when both are
 * known ("California", "Alameda"), the state's page, or the national map.
 * price / downPct pre-fill the page's checker.
 * A county the page doesn't know just leaves the state page as it is.
 */
export function loanLimitsPath(state, county, { price, downPct } = {}) {
 if (!state) return LOAN_LIMITS_PATH;
 const c = String(county || "").trim();
 const q = new URLSearchParams();
 if (c) q.set("county", slugify(/ (county|parish|borough|municipio|census area|city)$/i.test(c) ? c : `${c} County`));
 // The buyer's own price and down payment, so the page answers for their loan.
 if (price > 0) q.set("price", String(Math.round(price)));
 if (price > 0 && downPct >= 0) q.set("down", String(Math.round(downPct * 10) / 10));
 const str = q.toString();
 return `${LOAN_LIMITS_PATH}${slugify(state)}/${str ? `?${str}` : ""}`;
}
