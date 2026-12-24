import { describe, it, expect } from "vitest";
import { parsePrebuildList, pickPrebuildClient, readPrebuildQueue, runPrebuild } from "./prebuildRunner.js";
import { prebuiltRefiState } from "./prebuiltRefi.js";
import { closedFile as file } from "./prebuiltRefi.fixtures.js";

// Ops, in memory. Every call is counted, so a write that should not happen shows.
function world(files, { clients = [], scenarios = [] } = {}) {
  const w = { clients: [...clients], scenarios: [...scenarios], writes: [], id: 0 };
  w.deps = {
    sleep: async () => {}, now: () => new Date(2026, 11, 24).getTime(),
    fetchImport: async (g) => { if (files[g] instanceof Error) throw files[g]; return files[g]; },
    fetchBookClients: async () => w.clients,
    createBorrower: async (b) => { w.writes.push("client"); const c = { id: `c${w.id += 1}`, ...b }; w.clients.push(c); return [c]; },
    fetchScenarios: async (id) => w.scenarios.filter((s) => s.borrower_id === id),
    createScenario: async (s) => { w.writes.push(s.name); const r = { id: `s${w.id += 1}`, ...s }; w.scenarios.push(r); return [r]; },
    closedState: () => ({ isRefi: false }), refiState: (p) => prebuiltRefiState(p, { today: new Date(2026, 11, 24) }),
    compute: async (state) => ({ state, calcSummary: { ok: 1 }, calc: { refiEffBalance: 597000, refiEffPI: 3841.87, refiNewLoanAmt: 599000, refiNewPi: 3639.59, refiPiMiSavings: 202.28, totalClosingCosts: 7000, refiBreakevenMonths: 35, refiNewLTV: 0.74875, refiGap: "" } }),
  };
  w.run = (list) => runPrebuild(parsePrebuildList(list), w.deps);
  return w;
}
const g = (i) => `guid-000${i}`;

describe("the list", () => {
  it("reads commas, lines or JSON, drops junk and repeats, and takes a client by hand", () => {
    expect(parsePrebuildList(`${g(1)},${g(2)}\n${g(1)} <x>`).map((x) => x.guid)).toEqual([g(1), g(2)]);
    expect(parsePrebuildList(JSON.stringify([g(1), `${g(2)}:new`]))[1]).toEqual({ guid: g(2), client: "new" });
    expect(parsePrebuildList(null)).toEqual([]);
  });
  it("comes from the address first, then the tab's own list", () => {
    const store = { getItem: () => g(3) };
    expect(readPrebuildQueue(`?prebuild=${g(1)}`, store)[0].guid).toBe(g(1));
    expect(readPrebuildQueue("", store)[0].guid).toBe(g(3));
  });
});

describe("whose file it is", () => {
  const p = file({}, {}, { name: "Sample Person", email: "sample@example.com", phone: "5105550100" });
  it("goes by either borrower's email, then by an unclaimed name", () => {
    expect(pickPrebuildClient([{ id: 1, email: "SAMPLE@example.com" }], p).client.id).toBe(1);
    expect(pickPrebuildClient([{ id: 1, email: "b@example.com", coborrower_email: "sample@example.com" }], p).client.id).toBe(1);
    expect(pickPrebuildClient([{ id: 1, email: "co@example.com" }], { ...p, coborrower: { email: "co@example.com" } }).client.id).toBe(1);
    expect(pickPrebuildClient([{ id: 1, name: "sample  person", email: "" }], p)).toMatchObject({ client: { id: 1 }, byName: true });
    expect(pickPrebuildClient([{ id: 1, name: "Sample Person", email: "old@example.com", phone: "+1 (510) 555-0100" }], p).client.id).toBe(1);
    expect(pickPrebuildClient([{ id: 1, name: "Other" }], p)).toEqual({ client: null });
  });
  it("asks instead of guessing", () => {
    expect(pickPrebuildClient([{ id: 1, name: "Sample Person", email: "other@example.com" }], p).ask).toMatch(/different email/);
    expect(pickPrebuildClient([{ id: 1, name: "Sample Person" }, { id: 2, name: "Sample Person" }], p).ask).toMatch(/more than one/);
  });
});

describe("the batch", () => {
  it("makes the client and both rows, hidden, and a second run writes nothing", async () => {
    const w = world({ [g(1)]: file() });
    const [r] = await w.run(g(1));
    expect(r).toMatchObject({ closed: "created", refi: "created", error: null, warnings: [], summary: { originalAmount: 600000, newRate: 6.125, monthlySavings: 202.28 } });
    expect(w.scenarios.map((s) => [s.name, s.type, s.borrower_visibility])).toEqual([["As closed", "purchase", "hidden"], ["Refi at 0.5% lower", "refi", "hidden"]]);
    expect(JSON.stringify(r)).not.toMatch(/Sample|example/);
    const before = w.writes.length;
    const [again] = await w.run(g(1));
    expect(again).toMatchObject({ closed: "exists", refi: "exists", refiScenarioId: r.refiScenarioId, clientId: r.clientId, warnings: [] });
    expect(w.writes.length).toBe(before);
  });
  it("leaves an existing as-closed row alone, whatever its capitals", async () => {
    const w = world({ [g(1)]: file() }, { clients: [{ id: "c9", email: "sample@example.com" }], scenarios: [{ id: "s9", borrower_id: "c9", name: "As Closed" }] });
    const [r] = await w.run(g(1));
    expect(r).toMatchObject({ clientId: "c9", closed: "exists", closedScenarioId: "s9", refi: "created" });
    expect(w.writes).toEqual(["Refi at 0.5% lower"]);
  });
  it("a second loan for one client is flagged, not written over", async () => {
    const w = world({ [g(1)]: file(), [g(2)]: file({}, { base_loan_amount: 450000, total_loan_amount: 450000 }) });
    const [, b] = await w.run(`${g(1)},${g(2)}`);
    expect(b.refi).toBe("exists"); expect(b.warnings.join()).toMatch(/not on this file's loan/);
  });
  it("no email: the second run finds the client by name", async () => {
    const w = world({ [g(1)]: file({}, {}, { email: "" }) });
    await w.run(g(1)); await w.run(g(1));
    expect(w.clients).toHaveLength(1);
  });
  it("one failure does not stop the rest, and a HELOC touches nothing", async () => {
    const w = world({ [g(1)]: new Error("Arive lookup failed"), [g(2)]: file({}, { mortgage_type: "HELOC" }), [g(3)]: file() });
    const r = await w.run([g(1), g(2), g(3)].join());
    expect(r.map((x) => x.refi)).toEqual(["error", "skipped", "created"]);
    expect(r[0].error).toMatch(/lookup failed/);
    expect(w.writes).toEqual(["client", "As closed", "Refi at 0.5% lower"]);
  });
  it("signed out: stops, and says which files were not run", async () => {
    const w = world({ [g(1)]: new Error("Session expired. Please sign in again"), [g(2)]: file() });
    const r = await w.run(`${g(1)},${g(2)}`);
    expect(r.map((x) => x.refi)).toEqual(["error", "error"]); expect(r[1].error).toMatch(/Sign in/); expect(w.writes).toEqual([]);
  });
});

describe("rebuild", () => {
  const T0 = "2026-12-24T17:00:00.000Z", person = { id: "c1", email: "sample@example.com" };
  const today = new Date(2026, 11, 24);
  const pilot = (o = {}) => ({ id: "s2", borrower_id: "c1", name: "Refi at 0.5% lower", type: "refi", borrower_visibility: "hidden", created_at: T0, updated_at: T0, ...o,
    state_data: { ...prebuiltRefiState(file(), { today }), ...o.state_data } });
  const closed = { id: "s1", borrower_id: "c1", name: "As closed", type: "purchase", state_data: { isRefi: false, propertyAddress: "" } };
  const go = async (row, { list = `${g(1)}:rebuild`, flag = false } = {}) => {
    const w = world({ [g(1)]: file() }, { clients: [person], scenarios: [closed, row] }), updates = [];
    w.deps.updateScenario = async (u) => { updates.push(u); return [u]; };
    if (flag) w.deps.refiState = (p, c) => prebuiltRefiState(p, { today, closed: c, illustration: true });
    const [r] = await w.run(list); return { r, updates, w };
  };
  it("reads guid:rebuild, guid:client:rebuild and &rebuild=1", () => {
    expect(parsePrebuildList(`${g(1)}:rebuild,${g(2)}:abc:rebuild`)).toEqual([{ guid: g(1), client: "", rebuild: true }, { guid: g(2), client: "abc", rebuild: true }]);
    expect(readPrebuildQueue(`?prebuild=${g(1)}&rebuild=1`, { getItem: () => null })).toEqual([{ guid: g(1), client: "", rebuild: true }]);
  });
  it("writes over the pilot's untouched refinance, in place, and nothing else", async () => {
    const { r, updates, w } = await go(pilot(), { flag: true });
    expect(r).toMatchObject({ refi: "rebuilt", closed: "exists", refiScenarioId: "s2", error: null });
    expect(updates.map((u) => u.id)).toEqual(["s2"]); expect(Object.keys(updates[0]).sort()).toEqual(["calc_summary", "id", "state_data"]);
    expect(updates[0].state_data.refiPrebuilt).toMatchObject({ on: true, rate: 6.125 }); expect(updates[0].state_data.refiPrebuilt.sig).toBeGreaterThan(0);
    expect(w.writes).toEqual([]);
    // …and what it wrote can be rebuilt again, until somebody changes a figure.
    const again = pilot({ updated_at: "2027-02-01T00:00:00Z" }); again.state_data = updates[0].state_data;
    expect((await go(again, { flag: true })).r.refi).toBe("rebuilt");
    expect((await go({ ...again, state_data: { ...again.state_data, processingFee: 1 } }, { flag: true })).r.refi).toBe("exists");
  });
  it.each([
    ["saved again later", { updated_at: "2026-12-24T17:03:00Z" }],
    ["shown to the client", { borrower_visibility: "view" }],
    ["another rate", { state_data: { rate: 5.99 } }],
    ["a statement added", { state_data: { refiHasStatement: true } }],
    ["another loan", { state_data: { refiOriginalAmount: 450000 } }],
    ["repriced: the mark is off", { state_data: { refiPrebuilt: { on: false, rate: 6.125 } } }],
    ["no dates to judge by", { created_at: undefined, updated_at: undefined }],
  ])("leaves one alone that was %s, and says so", async (_, o) => {
    const { r, updates } = await go(pilot(o));
    expect(updates).toEqual([]); expect(r.refi).toBe("exists"); expect(r.warnings.join()).toMatch(/not rebuilt/);
  });
  it("another name is never touched, and without rebuild nothing is", async () => {
    expect((await go(pilot(), { list: g(1) })).updates).toEqual([]);
    const { updates, r } = await go(pilot({ name: "refi at 0.5% LOWER" })); expect(updates).toEqual([]); expect(r.refi).toBe("exists");
  });
});

describe("who and what it will not guess at", () => {
  const p = file({ propertyAddress: "12 Sample St" }, {}, { email: "" });
  const at = (address) => world({ [g(1)]: p }, { clients: [{ id: "c1", name: "Sample Person", email: "" }], scenarios: [{ id: "s1", borrower_id: "c1", name: "Scenario 1", state_data: { propertyAddress: address } }] });
  it("a name-only match on another home stops; on the same home it is a warning", async () => {
    const w = at("900 Other Ave"), [r] = await w.run(g(1)); expect(r.error).toMatch(/different property address/); expect(w.writes).toEqual([]);
    const [ok] = await at("12 Sample Street, Oakland").run(g(1)); expect(ok.refi).toBe("created"); expect(ok.warnings.join()).toMatch(/matched by name/);
  });
  it("part of a file: says what is missing, and builds nothing without a rate", async () => {
    const part = { ...file({ rate: undefined }), partial: true, missing: ["rate", "term"], reason: "Arive refused the loan detail (HTTP 401)" };
    const w = world({ [g(1)]: part }), [r] = await w.run(g(1));
    expect(r.error).toMatch(/HTTP 401/); expect(r.missing).toEqual(["rate", "term"]); expect(w.writes).toEqual([]);
  });
  it("the as-closed scenario's figures reach the refinance", async () => {
    const w = world({ [g(1)]: file() }); let got = null;
    w.deps.closedState = () => ({ isRefi: false, annualIns: 2222, hoa: 75, includeEscrow: false });
    w.deps.refiState = (x, c) => { got = c; return prebuiltRefiState(x, { today: new Date(2026, 11, 24), closed: c }); };
    await w.run(g(1)); expect(got).toMatchObject({ annualIns: 2222, hoa: 75, taxIn: false });
    expect(w.scenarios[1].state_data).toMatchObject({ refiAnnualIns: 2222, hoa: 75, refiCurEscrowTax: false });
  });
});
