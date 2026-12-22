import { describe, it, expect } from "vitest";
import { SORT_KEYS, REFI_SORT_KEYS, DEFAULT_SORT, nextSort, parseSort, sortText, sortItems, sortWord } from "./compareSort.js";

const opts = [
  { name: "20% down", down: 160000, net: 5200, cash: 185000 },
  { name: "3% down", down: 24000, net: 7687, cash: 45323 },
  { name: "10% down", down: 80000, net: 6400, cash: 102000 },
  { name: "No figures", down: null, net: undefined, cash: NaN },
];
const G = { down: o => o.down, net: o => o.net, cash: o => o.cash };
const names = list => list.map(o => o.name);

describe("sortItems", () => {
  it("keeps the saved order", () => {
    expect(names(sortItems(opts, DEFAULT_SORT, G))).toEqual(names(opts));
  });
  it("biggest down payment to lowest, and back", () => {
    expect(names(sortItems(opts, { key: "down", dir: "desc" }, G))).toEqual(["20% down", "10% down", "3% down", "No figures"]);
    expect(names(sortItems(opts, { key: "down", dir: "asc" }, G))).toEqual(["3% down", "10% down", "20% down", "No figures"]);
  });
  it("lowest payment and lowest cash to close first", () => {
    expect(names(sortItems(opts, { key: "net", dir: "asc" }, G))[0]).toBe("20% down");
    expect(names(sortItems(opts, { key: "cash", dir: "asc" }, G))[0]).toBe("3% down");
  });
  it("an option with no figure is last in both directions", () => {
    expect(names(sortItems(opts, { key: "cash", dir: "desc" }, G)).pop()).toBe("No figures");
    expect(names(sortItems(opts, { key: "cash", dir: "asc" }, G)).pop()).toBe("No figures");
  });
  it("ties keep the saved order and the list handed in is left alone", () => {
    const tie = [{ name: "a", net: 5 }, { name: "b", net: 5 }, { name: "c", net: 1 }];
    expect(names(sortItems(tie, { key: "net", dir: "desc" }, G))).toEqual(["a", "b", "c"]);
    expect(names(tie)).toEqual(["a", "b", "c"]);
  });
  it("a key with no getter is the saved order", () => {
    expect(names(sortItems(opts, { key: "rate", dir: "asc" }, G))).toEqual(names(opts));
  });
});

describe("nextSort", () => {
  it("a new key starts the way people ask for it", () => {
    expect(nextSort(DEFAULT_SORT, "down")).toEqual({ key: "down", dir: "desc" });
    expect(nextSort(DEFAULT_SORT, "net")).toEqual({ key: "net", dir: "asc" });
    expect(nextSort(DEFAULT_SORT, "cash")).toEqual({ key: "cash", dir: "asc" });
    expect(nextSort(DEFAULT_SORT, "savings", REFI_SORT_KEYS)).toEqual({ key: "savings", dir: "desc" });
  });
  it("the key in use flips", () => {
    expect(nextSort({ key: "down", dir: "desc" }, "down")).toEqual({ key: "down", dir: "asc" });
    expect(nextSort({ key: "down", dir: "asc" }, "down")).toEqual({ key: "down", dir: "desc" });
  });
  it("saved order has no direction", () => {
    expect(nextSort({ key: "net", dir: "desc" }, "saved")).toEqual(DEFAULT_SORT);
  });
});

describe("saved pick", () => {
  it("round trips", () => {
    const s = { key: "cash", dir: "desc" };
    expect(parseSort(sortText(s))).toEqual(s);
  });
  it("anything unreadable is the saved order", () => {
    expect(parseSort("")).toEqual(DEFAULT_SORT);
    expect(parseSort(null)).toEqual(DEFAULT_SORT);
    expect(parseSort("nonsense:desc")).toEqual(DEFAULT_SORT);
    expect(parseSort("savings:desc")).toEqual(DEFAULT_SORT); // a refinance key on a purchase
    expect(parseSort("savings:desc", REFI_SORT_KEYS)).toEqual({ key: "savings", dir: "desc" });
  });
  it("every key has a label", () => {
    [...SORT_KEYS, ...REFI_SORT_KEYS].forEach(k => expect(k.label).toBeTruthy());
  });
  it("says which way it runs", () => {
    expect(sortWord(DEFAULT_SORT)).toBe("");
    expect(sortWord({ key: "net", dir: "asc" })).toBe("lowest first");
    expect(sortWord({ key: "down", dir: "desc" })).toBe("highest first");
  });
});
