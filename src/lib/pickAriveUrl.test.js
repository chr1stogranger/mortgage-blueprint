import { describe, it, expect } from "vitest";
import { pickAriveUrl } from "../api.js";

const res = {
  loans: [{ borrower: "Someone Else", ariveUrl: "u0", bpClientId: "x" }],
  leads: [
    { borrower: "Jane J Doe-Smith", ariveUrl: "u1", bpClientId: null },
    { borrower: "Jane Doe-Smith", ariveUrl: "u2", bpClientId: null },
  ],
};
describe("pickAriveUrl", () => {
  it("prefers the client id", () => expect(pickAriveUrl(res, { id: "x", name: "Nope" })).toBe("u0"));
  it("matches by first and last name in any order, first file wins", () => {
    expect(pickAriveUrl(res, { id: "b", name: "Jane Doe-Smith" })).toBe("u1");
    expect(pickAriveUrl(res, { id: "b", name: "Doe-Smith, Jane" })).toBe("u1");
  });
  it("no match, no link", () => expect(pickAriveUrl(res, { id: "b", name: "Nobody" })).toBe(""));
  it("a last name alone matches one file, never two", () => {
    expect(pickAriveUrl({ leads: [{ borrower: "Sam Rivera", ariveUrl: "v1" }] }, { id: "b", name: "Rivera" })).toBe("v1");
    expect(pickAriveUrl(res, { id: "b", name: "Doe-Smith" })).toBe("");
  });
});
