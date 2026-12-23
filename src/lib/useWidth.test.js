import { describe, it, expect } from "vitest";
import { follow } from "./useWidth.js";

const box = (width) => ({ getBoundingClientRect: () => ({ width }) });
class Observer {
  static live = 0;
  constructor(cb) { this.cb = cb; }
  observe(el) { this.el = el; Observer.live += 1; }
  disconnect() { Observer.live -= 1; }
}

describe("measuring an element", () => {
  it("picks up one that appears after a first render that drew nothing", () => {
    const store = { el: null, ro: null }; const seen = [];
    follow(store, null, (w) => seen.push(w), Observer);
    expect(seen).toEqual([]);
    const el = box(343.4);
    follow(store, el, (w) => seen.push(w), Observer);
    follow(store, el, (w) => seen.push(w), Observer); // the same element is measured once
    expect(seen).toEqual([343]);
    store.ro.cb([{ contentRect: { width: 700 } }]);
    expect(seen).toEqual([343, 700]);
  });
  it("moves to a new element and lets go of the old one", () => {
    const store = { el: null, ro: null }; let w = 0;
    follow(store, box(100), (v) => { w = v; }, Observer);
    follow(store, box(200), (v) => { w = v; }, Observer);
    expect(w).toBe(200);
    const { ro } = store;
    const before = Observer.live;
    follow(store, null);
    expect(Observer.live).toBe(before - 1);
    expect(ro).not.toBe(null);
    expect(store).toEqual({ el: null, ro: null });
  });
});
