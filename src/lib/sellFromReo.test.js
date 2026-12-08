import { describe, it, expect } from "vitest";
import { reoIsSellersHome, sellFillFromReo } from "./sellFromReo.js";

describe("reoIsSellersHome", () => {
  it("is true for a primary and for a departing home", () => {
    expect(reoIsSellersHome({ occupancy: "Primary" })).toBe(true);
    expect(reoIsSellersHome({ occupancy: "Departing" })).toBe(true);
    // Occupancy wins over a stale propUse left from when the row was added as a rental.
    expect(reoIsSellersHome({ occupancy: "Departing", propUse: "Investment" })).toBe(true);
  });
  it("is false for a second home or a rental", () => {
    expect(reoIsSellersHome({ occupancy: "Second", propUse: "Second Home" })).toBe(false);
    expect(reoIsSellersHome({ occupancy: "Invest.", propUse: "Investment" })).toBe(false);
  });
  it("falls back to propUse on a row with no occupancy", () => {
    expect(reoIsSellersHome({ propUse: "Primary" })).toBe(true);
    expect(reoIsSellersHome({ propUse: "Investment" })).toBe(false);
    expect(reoIsSellersHome(null)).toBe(false);
  });
});

describe("sellFillFromReo", () => {
  const reo = { id: 1, occupancy: "Departing", propUse: "Primary", value: 900000, mortgageBalance: 500000, purchasePrice: 725000 };

  it("fills a departing home as the primary residence, with what was paid for it", () => {
    const debts = [{ id: "m", type: "Mortgage", balance: 541462, linkedReoId: "1" }];
    expect(sellFillFromReo(reo, debts)).toEqual({ price: 900000, payoff: 541462, primaryRes: true, costBasis: 725000 });
  });
  it("uses the row's balance when no lien is linked, and adds a linked HELOC", () => {
    expect(sellFillFromReo(reo, []).payoff).toBe(500000);
    const debts = [
      { id: "m", type: "Mortgage", balance: 400000, linkedReoId: "1" },
      { id: "h", type: "HELOC", balance: 50000, linkedReoId: "1" },
      { id: "c", type: "Auto", balance: 9000, linkedReoId: "1" },
    ];
    expect(sellFillFromReo(reo, debts).payoff).toBe(450000);
  });
  it("leaves the purchase price alone when the row has none", () => {
    expect(sellFillFromReo({ ...reo, purchasePrice: 0 }, []).costBasis).toBeNull();
    expect(sellFillFromReo({ ...reo, purchasePrice: undefined }, []).costBasis).toBeNull();
  });
  it("a rental is not a primary residence", () => {
    expect(sellFillFromReo({ ...reo, occupancy: "Invest.", propUse: "Investment" }, []).primaryRes).toBe(false);
  });
});

import { reoAddressLine, sellTTCityFromReo } from "./sellFromReo.js";
import { TRANSFER_TAX_CITIES } from "../data/transferTax.js";

describe("reoAddressLine", () => {
  it("adds the city and state to the street", () => {
    expect(reoAddressLine({ address: "188 West Saint James Street", city: "San Jose", state: "CA" })).toBe("188 West Saint James Street, San Jose, CA");
  });
  it("leaves a typed-out address and a row with no city alone", () => {
    expect(reoAddressLine({ address: "188 W St James St, San Jose CA", city: "San Jose", state: "CA" })).toBe("188 W St James St, San Jose CA");
    expect(reoAddressLine({ address: "12 Elm St" })).toBe("12 Elm St");
    expect(reoAddressLine({ city: "San Jose" })).toBe("");
  });
});

describe("sellTTCityFromReo", () => {
  const names = { CA: "California", OR: "Oregon" };
  it("is the property's own city when the table has it", () => {
    expect(sellTTCityFromReo({ city: "San Jose", state: "CA" }, TRANSFER_TAX_CITIES, names)).toBe("San Jose");
    expect(sellTTCityFromReo({ city: "oakland", state: "California" }, TRANSFER_TAX_CITIES, names)).toBe("Oakland");
  });
  it("is Not listed for a city with no transfer tax of its own, or the same name in another state", () => {
    expect(sellTTCityFromReo({ city: "Campbell", state: "CA" }, TRANSFER_TAX_CITIES, names)).toBe("Not listed");
    expect(sellTTCityFromReo({ city: "San Jose", state: "OR" }, TRANSFER_TAX_CITIES, names)).toBe("Not listed");
  });
  it("is null when the row has no city", () => {
    expect(sellTTCityFromReo({ address: "12 Elm St" }, TRANSFER_TAX_CITIES, names)).toBe(null);
    expect(sellTTCityFromReo(null, TRANSFER_TAX_CITIES, names)).toBe(null);
  });
});
