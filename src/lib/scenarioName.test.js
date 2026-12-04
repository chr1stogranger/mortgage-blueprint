import { describe, it, expect } from "vitest";
import { autoScenarioName, isAutoScenarioName, uniqueScenarioName } from "./scenarioName.js";

describe("autoScenarioName", () => {
  it("names a purchase by loan type and down payment", () => {
    expect(autoScenarioName({ loanType: "Conventional", downPct: 20 })).toBe("Conv. - 20%");
    expect(autoScenarioName({ loanType: "FHA", downPct: 3.5 })).toBe("FHA - 3.5%");
    expect(autoScenarioName({ loanType: "Fix & Flip", downPct: 12.3456 })).toBe("Fix & Flip - 12.35%");
    expect(autoScenarioName({ loanType: "VA", downPct: 0 })).toBe("VA - 0%");
  });
  it("ends with the street, never the city, state or ZIP", () => {
    expect(autoScenarioName({ loanType: "Conventional", downPct: 20, address: "2034 Beach Street, San Francisco, CA 94123" }))
      .toBe("Conv. - 20% - 2034 Beach Street");
    expect(autoScenarioName({ loanType: "FHA", downPct: 3.5, address: "  " })).toBe("FHA - 3.5%");
    expect(autoScenarioName({ loanType: "VA", isRefi: true, ltvPct: 80, address: "4855 Mission St #6, San Francisco, CA" }))
      .toBe("VA - 80% LTV - 4855 Mission St #6");
  });
  it("names a refinance by LTV", () => {
    expect(autoScenarioName({ loanType: "Conventional", isRefi: true, ltvPct: 75 })).toBe("Conv. - 75% LTV");
  });
});

describe("isAutoScenarioName", () => {
  it("treats generated names and the old defaults as automatic", () => {
    for (const n of ["Scenario 1", "New Scenario", "New Scenario 3", "Scenario 1 Copy 2", "Scenario 1 (2)",
      "Conventional - 20%", "Fix & Flip - 15% (2)", "FHA - 3.5% Copy 2", "VA - 80% LTV", "Asset Qualifier - 30%", "Conventional - 20% - 2034 Beach Street", "Conv. - 20% - 2034 Beach Street", "Conv. - 3% (2)", "FHA - 5% - 4855 Mission St #6 (2)", ""]) {
      expect(isAutoScenarioName(n)).toBe(true);
    }
  });
  it("treats typed names as custom", () => {
    for (const n of ["Loan - Fix & Flip", "Option A", "Scenario with seller credit", "Jane's pick", "Loan - FHA - low down", "Option A - 5%", "Conv - 20%", "ConvX - 20%", "Loan - Conventional - 20%"]) {
      expect(isAutoScenarioName(n)).toBe(false);
    }
  });
});

describe("uniqueScenarioName", () => {
  it("adds (2), (3) when another scenario has the name", () => {
    expect(uniqueScenarioName("A", ["B"])).toBe("A");
    expect(uniqueScenarioName("A", ["A"])).toBe("A (2)");
    expect(uniqueScenarioName("A", ["A", "A (2)"])).toBe("A (3)");
  });
  it("never counts the scenario's own name", () => {
    expect(uniqueScenarioName("A", ["A", "B"], "A")).toBe("A");
    expect(uniqueScenarioName("A", ["A", "A (2)"], "A (2)")).toBe("A (2)");
  });
});
