import { describe, it, expect } from "vitest";
import { lienToMismo, lienFromMismo, isLienDebt } from "./lienPosition.js";

describe("lien position", () => {
  it("maps to and from the 3.4 file's words", () => {
    expect(lienToMismo("2nd")).toBe("SecondLien");
    expect(lienFromMismo("ThirdLien")).toBe("3rd");
    expect(lienToMismo("")).toBe("");
    expect(lienFromMismo("Other")).toBe("");
  });
  it("only mortgages and HELOCs have one", () => {
    expect(isLienDebt({ type: "HELOC" })).toBe(true);
    expect(isLienDebt({ type: "Revolving" })).toBe(false);
  });
});
