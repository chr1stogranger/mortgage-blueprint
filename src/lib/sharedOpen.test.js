import { describe, it, expect } from "vitest";
import { sharedOpenValue, openFor, mergeFollowed } from "./sharedOpen.js";

describe("sharedOpen", () => {
  it("publishes only real changes", () => {
    const sent = [];
    const ref = { current: {} };
    const v = sharedOpenValue(null, (m) => sent.push(m), ref);
    v.report("pay.miOff", false); // closed and never opened: nothing to say
    v.report("pay.miOff", true);
    v.report("pay.miOff", true);
    v.report("pay.tax", true);
    v.report("pay.miOff", false);
    expect(sent).toEqual([{ "pay.miOff": true }, { "pay.miOff": true, "pay.tax": true }, { "pay.miOff": false, "pay.tax": true }]);
  });
  it("the leader wins for keys they set; mine for the rest", () => {
    expect(openFor("pay.miOff", false, { "pay.miOff": true })).toBe(true);
    expect(openFor("pay.miOff", true, { "pay.miOff": false })).toBe(false);
    expect(openFor("pay.split", true, { "pay.miOff": true })).toBe(true);
    expect(openFor("pay.split", true, null)).toBe(true);
  });
  it("a keyed set takes the leader's rows under its prefix", () => {
    expect(mergeFollowed("inc.emp.", { a: true }, { "inc.emp.b": true, "inc.emp.a": false, "pay.tax": true })).toEqual({ a: false, b: true });
    expect(mergeFollowed("inc.emp.", { a: true }, null)).toEqual({ a: true });
  });
});
