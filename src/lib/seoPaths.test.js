import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { caCityTaxUrl, caCountyTaxUrl, CA_TAX_HUB_URL, SEO_ORIGIN, caInsurancePath, loanLimitsPath } from "./seoPaths.js";
import { CA_TAX_COUNTIES } from "../data/caTaxRates.js";
import { buildSite, parseLimitSource } from "../../scripts/seo-data/model.js";

const site = buildSite({ now: "2026-10-22", limitSource: parseLimitSource(readFileSync("src/data/loanLimits.js", "utf8")) });
const urls = new Set(site.pages.map((p) => p.url));

describe("in-app links to the SEO pages", () => {
  it("every city and county in the rates sheet links to a page the build makes", () => {
    let n = 0;
    for (const c of CA_TAX_COUNTIES) {
      expect(urls.has(caCountyTaxUrl(c.county)), c.county).toBe(true);
      for (const city of Object.keys(c.rates)) {
        expect(urls.has(caCityTaxUrl(city)), city).toBe(true);
        n++;
      }
    }
    expect(n).toBeGreaterThan(500);
    expect(urls.has(CA_TAX_HUB_URL)).toBe(true);
  });

  it("returns null instead of a dead link", () => {
    expect(caCityTaxUrl("Irvine-Not-A-City")).toBeNull();
    expect(caCityTaxUrl("")).toBeNull();
    expect(caCityTaxUrl("constructor")).toBeNull();
    expect(caCountyTaxUrl("Atlantis")).toBeNull();
  });

  it("uses the production origin (works inside the native app)", () => {
    expect(caCityTaxUrl("Fremont")).toBe(`${SEO_ORIGIN}/property-tax/california/fremont/`);
    expect(caCountyTaxUrl("Contra Costa")).toBe(`${SEO_ORIGIN}/property-tax/california/contra-costa-county/`);
  });
});

describe("side panel sites", () => {
  const paths = new Set(site.pages.map((p) => p.path));
  it("the insurance map opens on a ZIP, or plain", () => {
    expect(caInsurancePath("94611")).toBe("/home-insurance/california/?zip=94611");
    expect(caInsurancePath("")).toBe("/home-insurance/california/");
    expect(paths.has(caInsurancePath(""))).toBe(true);
  });
  it("loan limits open on the state's page, the county and the buyer's numbers", () => {
    expect(loanLimitsPath("California", "Alameda", { price: 630000, downPct: 10 })).toBe("/loan-limits/california/?county=alameda-county&price=630000&down=10");
    expect(loanLimitsPath("Louisiana", "Orleans Parish")).toBe("/loan-limits/louisiana/?county=orleans-parish");
    expect(loanLimitsPath("Texas", "")).toBe("/loan-limits/texas/");
    expect(loanLimitsPath("", "")).toBe("/loan-limits/");
    for (const p of ["/loan-limits/", "/loan-limits/california/", "/loan-limits/texas/"]) expect(paths.has(p)).toBe(true);
  });
});
