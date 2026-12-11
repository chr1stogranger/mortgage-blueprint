import { describe, it, expect, beforeEach, vi } from "vitest";

const KIM = "80496565-c419-4b7a-9963-975a300242c6";
const CHRIS = "784a8ac9-23ca-4cf5-916a-35d9eee05563";
const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
let href;
const load = async (url = "https://blueprint.realstack.app/") => {
  href = url;
  vi.resetModules();
  vi.stubGlobal("window", { location: { get href() { return href; } }, history: { state: null, replaceState: (_s, _t, to) => { href = new URL(to, href).href; } } });
  return import("./book.js");
};
beforeEach(() => { vi.stubGlobal("sessionStorage", mem()); vi.stubGlobal("localStorage", mem()); });

const gina = (active = CHRIS) => ({
  active, workspaces: [
    { id: CHRIS, name: "Chris Granger — Xpert", role: "processor", owner: { name: "Chris Granger", lo: "chris@x.com" } },
    { id: KIM, name: "Kimberly Silverman", role: "loa", owner: { name: "Kimberly Silverman", lo: "KS@team.org" } },
  ],
});

describe("the book a tab has open", () => {
  it("one book, nothing picked: no header, plain device keys", async () => {
    const b = await load();
    expect(b.bookHeader()).toEqual({});
    expect(b.bookKey("bp_last_client")).toBe("bp_last_client");
    expect(b.inOtherBook()).toBe(false);
  });
  it("?book= opens that book in this tab, leaves the rest of the link, and is not the new default", async () => {
    const b = await load(`https://blueprint.realstack.app/?client=abc&book=${KIM}`);
    expect(b.bookHeader()).toEqual({ "X-Tenant-Id": KIM });
    expect(href).toBe("https://blueprint.realstack.app/?client=abc");
    expect(b.bookKey("bp_last_client")).toBe(`bp_last_client:${KIM}`);
    vi.stubGlobal("sessionStorage", mem()); // a new tab
    expect((await load()).pickedBook()).toBe("");
  });
  it("a switch by hand is where the next tab starts, and tabs stay apart", async () => {
    let b = await load();
    b.pickBook(KIM, { byHand: true });
    vi.stubGlobal("sessionStorage", mem());
    b = await load();
    expect(b.pickedBook()).toBe(KIM);
    b.pickBook(CHRIS);
    expect(b.bookKey("bp_recent_clients")).toBe("bp_recent_clients");
  });
  it("junk in the link is not a book", async () => {
    const b = await load("https://blueprint.realstack.app/?book=../../x");
    expect(b.pickedBook()).toBe("");
  });
});

describe("naming and settling", () => {
  it("names each book by its loan officer", async () => {
    const b = await load();
    expect(b.booksFrom(gina()).map((x) => [x.label, x.active])).toEqual([["Chris's book", true], ["Kimberly's book", false]]);
  });
  it("support access is never offered", async () => {
    const b = await load();
    const chris = { active: CHRIS, workspaces: [{ id: CHRIS, role: "owner", name: "Chris Granger — Xpert" }, { id: KIM, role: "manager", name: "Kimberly Silverman" }] };
    expect(b.booksFrom(chris).map((x) => x.label)).toEqual(["My book"]);
    expect(b.settleBook({ ...chris, active: KIM }, KIM)).toEqual({ action: "reset" });
  });
  it("two officers with one first name get their full names", async () => {
    const b = await load();
    const a = gina(); a.workspaces[1].owner.name = "Chris Silver";
    expect(b.booksFrom(a).map((x) => x.label)).toEqual(["Chris Granger's book", "Chris Silver's book"]);
  });
  it("a pick Ops did not honor is dropped; a first visit holds the one it chose", async () => {
    const b = await load();
    expect(b.settleBook(gina(CHRIS), KIM)).toEqual({ action: "reset" });
    expect(b.settleBook(gina(KIM), KIM)).toEqual({ action: "keep" });
    expect(b.settleBook(gina(CHRIS), "")).toEqual({ action: "pin", id: CHRIS, reload: false });
    expect(b.settleBook(gina(KIM), "")).toEqual({ action: "pin", id: KIM, reload: true });
    expect(b.settleBook({ active: CHRIS, workspaces: [gina().workspaces[0]] }, "")).toEqual({ action: "keep" });
  });
  it("the loan officer on the numbers is the book's, for assistants and processors only", async () => {
    const b = await load();
    const [chris, kim] = b.booksFrom(gina(KIM));
    expect(b.loanOfficerOf(kim)).toEqual({ name: "Kimberly Silverman", email: "ks@team.org" });
    expect(b.loanOfficerOf(chris)).toEqual({ name: "Chris Granger", email: "chris@x.com" });
    for (const role of ["owner", "lo", "team_lo"]) expect(b.loanOfficerOf({ ...kim, role })).toBeNull();
    expect(b.loanOfficerOf({ ...kim, lo: "" })).toBeNull();
  });
});
