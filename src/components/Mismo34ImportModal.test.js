import { describe, it, expect } from "vitest";
import { fileMatchesBorrower } from "./Mismo34ImportModal.jsx";

describe("fileMatchesBorrower", () => {
  it("matches on a shared last name", () => {
    expect(fileMatchesBorrower("Jane Doe", ["JANE A DOE", "John Doe"])).toBe(true);
  });
  it("matches a co-borrower's name", () => {
    expect(fileMatchesBorrower("Maria Lopez", ["Sam Carter", "Maria Lopez"])).toBe(true);
  });
  it("flags a file for someone else", () => {
    expect(fileMatchesBorrower("Jane Doe", ["Sam Carter"])).toBe(false);
  });
  it("never warns without names to compare", () => {
    expect(fileMatchesBorrower("", ["Sam Carter"])).toBe(true);
    expect(fileMatchesBorrower("Jane Doe", [])).toBe(true);
  });
});
