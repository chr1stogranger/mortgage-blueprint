import { describe, it, expect } from "vitest";
import { loanPeople, ownerOptions, ownerLabel, assetFlags, firstLast, ownerSlot, debtOwnerOptions } from "./assetOwners.js";

describe("asset owners", () => {
  it("names borrower 1 from the client until one is typed", () => {
    expect(loanPeople({ clientName: "Doe-Smith, Jane" })).toEqual([{ n: 1, name: "Jane Doe-Smith", named: true }]);
    expect(loanPeople({ borrowerNames: { 1: "Jane" } })[0].name).toBe("Jane");
  });
  it("takes the Team tab's borrowers over the Income tab", () => {
    const p = loanPeople({ clientName: "Doe, John", coBorrowerName: "Jane Doe", borrowerNames: { 1: "Johnny", 2: "J" } });
    expect(p.map((x) => x.name)).toEqual(["John Doe", "Jane Doe"]);
  });
  it("lists every named borrower and a joint option", () => {
    const people = loanPeople({ borrowerNames: { 1: "John Doe", 2: "Jane Doe" }, numBorrowers: 2 });
    const opts = ownerOptions(people);
    expect(opts.map((o) => o.label)).toEqual(["—", "John Doe", "Jane Doe", "Joint: John & Jane", "A trust"]);
    expect(opts.map((o) => o.value)).toEqual(["", "Borrower", "Co-Borrower", "Joint", "Trust"]);
  });
  it("never shows the words Borrower / Co-Borrower for a named person", () => {
    const people = loanPeople({ borrowerNames: { 2: "Jane Doe" }, clientName: "Doe, John" });
    expect(ownerOptions(people).some((o) => /Co-Borrower/.test(o.label))).toBe(false);
  });
  it("keeps a saved owner the roster no longer has", () => {
    const opts = ownerOptions(loanPeople({ clientName: "A B" }), "Co-Borrower");
    expect(opts.find((o) => o.value === "Co-Borrower").label).toMatch(/Borrower 2/);
  });
  it("reads owners and flags", () => {
    const people = loanPeople({ borrowerNames: { 1: "John Doe", 2: "Jane Doe" } });
    expect(ownerLabel({ owner: "Joint" }, people)).toBe("John & Jane");
    expect(ownerLabel({ owner: "Trust", trustName: "Doe Family Trust" }, people)).toBe("Doe Family Trust");
    expect(assetFlags([{ id: 1, bank: "Chase", owner: "Borrower", otherHolders: "Mary Doe" }, { id: 2, bank: "Wells", owner: "Joint" }]))
      .toEqual([{ id: 1, bank: "Chase", others: "Mary Doe", trust: false, trustName: "" }]);
  });
  it("names debt owners, keeping the stored values", () => {
    const people = loanPeople({ clientName: "Doe, John", coBorrowerName: "Jane Doe" });
    expect(debtOwnerOptions(people)).toEqual([
      { value: "Joint", label: "Joint: John & Jane" },
      { value: "Borrower 1", label: "John Doe" },
      { value: "Borrower 2", label: "Jane Doe" },
    ]);
    expect(debtOwnerOptions(loanPeople({ clientName: "A B" }), "Borrower 2").pop().value).toBe("Borrower 2");
  });
  it("helpers", () => {
    expect(firstLast("Doe, John")).toBe("John Doe");
    expect(ownerSlot("Borrower 3")).toBe(3);
  });
});
