import { describe, it, expect } from "vitest";
import { parsePrebuildList, earlierResults, pickPrebuildClient, readPrebuildQueue, runPrebuild } from "./prebuildRunner.js";
import { prebuiltRefiState, closedIsOf, closedNear, loanFacts } from "./prebuiltRefi.js";
import { closedFile as file } from "./prebuiltRefi.fixtures.js";

// Ops, in memory. Every call is counted, so a write that should not happen shows.
function world(files, { clients = [], scenarios = [] } = {}) {
  const w = { clients: [...clients], scenarios: [...scenarios], writes: [], id: 0 };
  w.deps = {
    sleep: async () => {}, now: () => new Date(2026, 11, 24).getTime(),
    fetchImport: async (g) => { if (files[g] instanceof Error) throw files[g]; return files[g]; },
    fetchBookClients: async () => [...w.clients],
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
    const w = world({ [g(1)]: file() }, { clients: [{ id: "c9", email: "sample@example.com" }], scenarios: [{ id: "s9", borrower_id: "c9", name: "As Closed", state_data: { prebuiltFrom: g(1) } }] });
    const [r] = await w.run(g(1));
    expect(r).toMatchObject({ clientId: "c9", closed: "exists", closedScenarioId: "s9", refi: "created" });
    expect(w.writes).toEqual(["Refi at 0.5% lower"]);
  });
  it("a new client is saved as closed; one already there keeps their status, which is only reported", async () => {
    const w = world({ [g(1)]: file() }), [r] = await w.run(g(1));
    expect(w.clients[0].status).toBe("closed"); expect(r.clientStatus).toBeUndefined();
    const w2 = world({ [g(1)]: file() }, { clients: [{ id: "c9", email: "sample@example.com", status: "lead" }] }), [r2] = await w2.run(g(1));
    expect(r2.clientStatus).toBe("lead"); expect(w2.clients[0].status).toBe("lead"); expect(w2.writes).not.toContain("client");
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
  describe("a dropped connection", () => {
    /** The nth calls of one dep fail with no answer; `arrives` = the write was made all the same. */
    const flaky = (w, dep, times, { arrives = false } = {}) => { const f = w.deps[dep]; let n = 0; w.calls = 0; w.deps[dep] = async (...a) => { w.calls += 1; if (n < times) { n += 1; if (arrives) await f(...a); throw new TypeError("Failed to fetch"); } return f(...a); }; };
    it.each(["fetchImport", "fetchBookClients", "createBorrower", "fetchScenarios", "createScenario"])("%s is tried again up to three times", async (dep) => {
      const w = world({ [g(1)]: file() }), waits = []; flaky(w, dep, 3); w.deps.sleep = async (ms) => { waits.push(ms); };
      const [r] = await w.run(g(1));
      expect(r).toMatchObject({ closed: "created", refi: "created", error: null }); expect(waits.slice(0, 3)).toEqual([2000, 4000, 8000]);
      expect(w.clients).toHaveLength(1); expect(w.scenarios).toHaveLength(2);
    });
    it("after that it is an error, and the next file still runs", async () => {
      const w = world({ [g(1)]: file(), [g(2)]: file() }); flaky(w, "fetchImport", 4);
      const r = await w.run(`${g(1)},${g(2)}`);
      expect(r[0]).toMatchObject({ refi: "error", error: "Failed to fetch" }); expect(r[1].refi).toBe("created"); expect(w.calls).toBe(5);
    });
    it.each(["createBorrower", "createScenario"])("%s that arrived though its answer was lost is not made twice", async (dep) => {
      const w = world({ [g(1)]: file() }); flaky(w, dep, 1, { arrives: true });
      const [r] = await w.run(g(1));
      expect(r).toMatchObject({ closed: "created", refi: "created", error: null, clientId: w.clients[0].id }); expect(w.writes).toEqual(["client", "As closed", "Refi at 0.5% lower"]);
      expect(w.scenarios.map((s) => s.id)).toEqual([r.closedScenarioId, r.refiScenarioId]);
    });
    it("any other failed write is not repeated", async () => {
      const w = world({ [g(1)]: file() }); let n = 0; w.deps.createScenario = async () => { n += 1; throw new Error("API error: 500"); };
      const [r] = await w.run(g(1)); expect(r.refi).toBe("error"); expect(n).toBe(2); // one for each row
    });
  });
  it("results are handed over after every file, and an interrupted run's survive the next", async () => {
    const w = world({ [g(1)]: file(), [g(2)]: file({}, {}, { name: "Other Sample", email: "other@example.com" }) }), done = [];
    w.deps.onProgress = (p) => { if (!p.step) done.push([p.done, p.results.length, p.results[p.done - 1].refi]); };
    await w.run(`${g(1)},${g(2)}`); expect(done).toEqual([[1, 1, "created"], [2, 2, "created"]]);
    const store = (v) => ({ getItem: () => v });
    expect(earlierResults(store(JSON.stringify({ done: false, earlier: [{ guid: "a" }], results: [{ guid: "b" }] })))).toEqual([{ guid: "a" }, { guid: "b" }]);
    expect(earlierResults(store(JSON.stringify({ done: true, results: [{ guid: "b" }] })))).toEqual([]);
    expect(earlierResults(store(null))).toEqual([]); expect(earlierResults(store("junk"))).toEqual([]);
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
  const closed = { id: "s1", borrower_id: "c1", name: "As closed", type: "purchase", state_data: { isRefi: false, propertyAddress: "", rate: 6.625, salesPrice: 800000, downPct: 25 } };
  const marked = { ...closed, state_data: { ...closed.state_data, prebuiltFrom: g(1) } };
  const go = async (row, { list = `${g(1)}:rebuild`, flag = false } = {}) => {
    const w = world({ [g(1)]: file() }, { clients: [person], scenarios: [flag ? { ...closed } : marked, row] }), updates = [];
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
    // The as-closed row gets its file's id and not one other key; the refinance is the only one rebuilt.
    const mark = updates.shift(); expect(mark).toEqual({ id: "s1", state_data: { ...closed.state_data, prebuiltFrom: g(1) } });
    expect(updates.map((u) => u.id)).toEqual(["s2"]); expect(Object.keys(updates[0]).sort()).toEqual(["calc_summary", "id", "state_data"]);
    expect(updates[0].state_data.refiPrebuilt).toMatchObject({ on: true, rate: 6.125 }); expect(updates[0].state_data.refiPrebuilt.sig).toBeGreaterThan(0);
    expect(w.writes).toEqual([]);
    // …and what it wrote can be rebuilt again, until somebody changes a figure.
    const again = pilot({ updated_at: "2027-02-01T00:00:00Z" }); again.state_data = updates[0].state_data;
    expect((await go(again, { flag: true })).r.refi).toBe("rebuilt");
    expect((await go({ ...again, state_data: { ...again.state_data, processingFee: 1 } }, { flag: true })).r.refi).toBe("exists");
  });
  it.each([
    ["shown to the client", { borrower_visibility: "view" }],
    ["another rate", { state_data: { rate: 5.99 } }],
    ["a statement added", { state_data: { refiHasStatement: true } }],
    ["repriced: the mark is off", { state_data: { refiPrebuilt: { on: false, rate: 6.125 } } }],
    ["given a typed loan amount", { state_data: { refiNewLoanAmtOverride: 590000 } }],
    ["another closing day", { state_data: { refiClosedDate: "2026-04-22" } }],
  ])("leaves one alone that was %s, and says so", async (_, o) => {
    const { r, updates } = await go(pilot(o));
    expect(updates).toEqual([]); expect(r.refi).toBe("exists"); expect(r.warnings.join()).toMatch(/not rebuilt/);
  });
  it.each([["later", { updated_at: "2026-12-26T17:03:00Z" }], ["with the name and transfer tax city an open fills in", { state_data: { borrowerName: "Sample Person", transferTaxCity: "Oakland" } }]])("saved again %s is not a person's edit: it is rebuilt", async (_, o) => {
    const { r, updates } = await go(pilot(o)); expect(r.refi).toBe("rebuilt"); expect(updates).toHaveLength(1);
  });
  it("another loan's refinance under that name is left as it is; this loan gets its own", async () => {
    const row = pilot({ state_data: { refiOriginalAmount: 450000, refiHasStatement: true } }), { r, updates, w } = await go(row);
    expect(updates).toEqual([]); expect(r).toMatchObject({ refi: "created", pair: "first" }); expect(w.writes).toEqual(["Refi at 0.5% lower · Apr 2026"]);
  });
  it("another name is never touched, and without rebuild nothing is", async () => {
    expect((await go(pilot(), { list: g(1) })).updates).toEqual([]);
    const { updates, r } = await go(pilot({ name: "refi at 0.5% LOWER" })); expect(updates).toEqual([]); expect(r.refi).toBe("exists");
    const b = await go(pilot({ name: "Option B" })); expect(b.updates).toEqual([]);
  });
});

// One client, two closed loans. `old` rows are as the batch left them before
// scenarios carried their file: no prebuiltFrom.
describe("two closed loans for one client", () => {
  const today = new Date(2026, 11, 24);
  const loans = {
    homes: {
      A: file({ propertyAddress: "123 Main St, Oakland, CA", salesPrice: 800000 }, { funded_date: "2026-02-10" }),
      B: file({ propertyAddress: "77 Oak Ave, Oakland, CA", salesPrice: 600000, rate: 7.125 }, { funded_date: "2026-08-14", base_loan_amount: 450000, total_loan_amount: 450000, property_value: 600000 }),
    },
    sameHome: {
      A: file({ propertyAddress: "123 Main St, Oakland, CA", rate: 6.875 }, { funded_date: "2026-04-10" }),
      B: file({ propertyAddress: "123 Main St., Oakland, CA", isRefi: true, refiPurpose: "Rate/Term", refiHomeValue: 800000, salesPrice: undefined, rate: 6.25 }, { funded_date: "2026-10-16", purpose: "Refinance", base_loan_amount: 598000, total_loan_amount: 598000 }),
    },
  };
  const closedState = (p) => (p.prefill.isRefi ? { isRefi: true, rate: p.prefill.rate, refiNewLoanAmtOverride: p.loan.base_loan_amount, refiAnnualIns: 1000 + p.loan.base_loan_amount / 1000, propertyAddress: p.prefill.propertyAddress }
    : { isRefi: false, rate: p.prefill.rate, loanLock: p.loan.base_loan_amount, salesPrice: p.prefill.salesPrice, annualIns: 1000 + p.loan.base_loan_amount / 1000, propertyAddress: p.prefill.propertyAddress });
  const setup = (pair, scenarios = []) => {
    const w = world({ [g(1)]: pair.A, [g(2)]: pair.B }, { clients: [{ id: "c1", email: "sample@example.com" }], scenarios });
    w.deps.closedState = closedState;
    w.deps.refiState = (p, c) => prebuiltRefiState(p, { today, closed: c, illustration: true });
    w.deps.updateScenario = async ({ id, ...u }) => { Object.assign(w.scenarios.find((s) => s.id === id), u); w.writes.push("update"); return [{}]; };
    return w;
  };
  const strip = (rows) => rows.map((r) => { const { prebuiltFrom: _p, ...state_data } = r.state_data; return { ...r, state_data }; });
  const oldRows = async (pair, k) => { const w = setup(pair); await w.run(k === "A" ? g(1) : g(2)); return strip(w.scenarios).map((s) => ({ ...s, id: `${k}-${s.type}-${s.name.slice(0, 4)}` })); };
  /** Both pairs are there once, each refinance on its own loan and with its own loan's insurance. */
  const check = (w, pair) => {
    expect(w.scenarios).toHaveLength(4); expect(new Set(w.scenarios.map((s) => s.name)).size).toBe(4);
    for (const p of [pair.A, pair.B]) {
      const amount = p.loan.base_loan_amount;
      const refi = w.scenarios.filter((s) => s.state_data.refiOriginalAmount === amount), closed = w.scenarios.filter((s) => (s.state_data.loanLock || s.state_data.refiNewLoanAmtOverride) === amount);
      expect([refi.length, closed.length]).toEqual([1, 1]);
      expect(refi[0].state_data).toMatchObject({ refiCurrentRate: p.prefill.rate, refiClosedDate: p.loan.funded_date, refiAnnualIns: 1000 + amount / 1000 });
      expect(refi[0].name.replace("Refi at 0.5% lower", "")).toBe(closed[0].name.replace("As closed", ""));
    }
  };
  const orders = [[g(1), g(2)], [g(2), g(1)]];
  describe.each(["homes", "sameHome"])("%s", (which) => {
    const pair = loans[which];
    it.each(orders)("a fresh run, %s then %s, ends in two correct pairs; running again writes nothing", async (a, b) => {
      const w = setup(pair), [x, y] = await w.run(`${a},${b}`);
      expect([x.pair, x.loanIndex, y.pair, y.loanIndex]).toEqual(["first", 1, "second", 2]); check(w, pair);
      const n = w.writes.length, again = await w.run(`${b},${a}`);
      expect(again.map((r) => [r.closed, r.refi, r.pair])).toEqual([["exists", "exists", "second"], ["exists", "exists", "first"]]); expect(w.writes).toHaveLength(n);
      const re = await w.run(`${b}:rebuild,${a}:rebuild`); expect(re.map((r) => r.refi)).toEqual(["rebuilt", "rebuilt"]); check(w, pair);
    });
    it.each(orders)("the newer loan's rows are already there, from before (%s then %s)", async (a, b) => {
      for (const list of [`${a},${b}`, `${a}:rebuild,${b}:rebuild`]) {
        const w = setup(pair, await oldRows(pair, "B")), r = await w.run(list); check(w, pair);
        const byGuid = Object.fromEntries(r.map((x) => [x.guid, x])); expect(byGuid[g(1)]).toMatchObject({ closed: "created", refi: "created", pair: "second" }); expect(byGuid[g(2)]).toMatchObject({ closed: "exists", pair: "first" });
      }
    });
    it.each(orders)("the mix-up a rebuild left, one loan's As closed beside the other's refinance (%s then %s)", async (a, b) => {
      const mixed = [(await oldRows(pair, "A"))[0], (await oldRows(pair, "B"))[1]];
      const w = setup(pair, mixed), r = await w.run(`${a}:rebuild,${b}:rebuild`), byGuid = Object.fromEntries(r.map((x) => [x.guid, x]));
      check(w, pair);
      expect(byGuid[g(1)]).toMatchObject({ closed: "exists", refi: "created", pair: "first" }); expect(byGuid[g(2)]).toMatchObject({ closed: "created", refi: "rebuilt", pair: "second" });
      expect(w.scenarios.map((s) => s.name).sort()).toEqual(["As closed", which === "homes" ? "As closed · 77 Oak Ave" : "As closed · 123 Main St. · Oct 2026", "Refi at 0.5% lower", which === "homes" ? "Refi at 0.5% lower · 77 Oak Ave" : "Refi at 0.5% lower · 123 Main St. · Oct 2026"].sort());
      expect(JSON.stringify(r)).not.toMatch(/Main|Oak/);
    });
  });
  it("a person's own changed refinance of the other loan is never renamed or written", async () => {
    const [a] = await oldRows(loans.homes, "A"), [, b] = await oldRows(loans.homes, "B"); b.state_data.processingFee = 1;
    const w = setup(loans.homes, [a, b]), [r] = await w.run(`${g(1)}:rebuild`);
    expect(b.name).toBe("Refi at 0.5% lower"); expect(w.writes).toEqual(["update", "Refi at 0.5% lower · 123 Main St"]); expect(r.stamped).toBe(true); expect(r.refi).toBe("created");
  });
});

describe("an As closed corrected from its closing statement", () => {
  const f = (pf = {}, loan = {}) => loanFacts(file({ propertyAddress: "12 Sample St, Oakland, CA 94601", ...pf }, loan), new Date(2026, 11, 24));
  const s = (o = {}) => ({ isRefi: false, rate: 6.625, salesPrice: 800000, downPct: (1 - 607000 / 800000) * 100, propertyAddress: "12 Sample Street, Oakland, CA", ...o });
  it("is the file's loan at the same rate within 2%, at the same home, and never at another", () => {
    expect(closedIsOf(s(), f())).toBe(false); expect(closedNear(s(), f())).toBe("near");
    expect(closedNear(s({ downPct: 20 }), f())).toBe("rate"); // 640,000: only a lone loan
    expect(closedNear(s({ rate: 6.5 }), f())).toBe(""); expect(closedNear(s({ isRefi: true, refiNewLoanAmtOverride: 607000 }), f())).toBe("");
    expect(closedNear(s({ propertyAddress: "99 Other Ave" }), f())).toBe("");
    // No street on one side: the ZIP, then a closing day within 45 days.
    const none = { propertyAddress: "" };
    expect([closedNear(s({ ...none, propertyZip: "94601" }), f()), closedNear(s({ ...none, propertyZip: "90001" }), f())]).toEqual(["near", ""]);
    const at = (m) => closedNear(s({ ...none, closingYear: 2026, closingMonth: m, closingDay: 20 }), f()); expect([at(5), at(8)]).toEqual(["near", ""]);
  });
  const lone = (rows, files = { [g(1)]: file({ propertyAddress: "12 Sample St" }) }) => {
    const w = world(files, { clients: [{ id: "c1", email: "sample@example.com" }], scenarios: rows });
    w.deps.updateScenario = async ({ id, ...u }) => { Object.assign(w.scenarios.find((x) => x.id === id), u); w.writes.push("update"); return [{}]; };
    return w;
  };
  const row = (o, id = "s1") => ({ id, borrower_id: "c1", name: "As closed", type: "purchase", borrower_visibility: "hidden", state_data: s(o) });
  it("a client's one loan matches on the rate alone, with both amounts in the warning; beside another file it does not", async () => {
    const w = lone([row({ downPct: 20 })]), [r] = await w.run(g(1));
    expect(r).toMatchObject({ closed: "exists", stamped: true, closedAmountDiffers: { scenario: 640000, file: 600000 } });
    expect(r.warnings.join()).toContain("closedAmountDiffers: as closed $640,000, Arive file $600,000"); expect(w.writes).toEqual(["update", "Refi at 0.5% lower"]);
    const two = lone([row({ downPct: 20 }), { ...row({ prebuiltFrom: g(9), rate: 7 }, "s9"), name: "As closed · 9 Else Rd" }]), [q] = await two.run(g(1));
    expect(q).toMatchObject({ closed: "created" }); expect(q.stamped).toBeUndefined();
  });
  it("reads prune=1 from the address only", () => {
    const store = { getItem: () => g(3) };
    expect(readPrebuildQueue(`?prebuild=${g(1)}&rebuild=1&prune=1`, store)).toEqual([{ guid: g(1), client: "", rebuild: true, prune: true }]);
    expect(readPrebuildQueue(`?prebuild=${g(1)}&rebuild=1`, store)[0].prune).toBeUndefined();
  });
  // Kept original (a statement on it) and the copy a second run made.
  const pair = (copy = {}, o = {}) => {
    const stl = { isRefi: false, price: 800000, loan: 607000, due: 1, date: "2026-04-22", rate: 6.625 };
    const kept = row({ settled: stl, closingYear: 2026, closingMonth: 4, closingDay: 22 });
    return [kept, { ...row({}, "s2"), name: "As closed · 12 Sample St", state_data: { isRefi: false, salesPrice: 800000, downPct: 25, prebuiltFrom: g(1), ...copy }, ...o }];
  };
  const clean = async (rows, list) => {
    const w = lone(rows); w.deleted = [];
    w.deps.closedState = () => ({ isRefi: false, salesPrice: 800000, downPct: 25 });
    w.deps.refiState = (p, c) => prebuiltRefiState(p, { today: new Date(2026, 11, 24), closed: c, illustration: true });
    w.deps.deleteScenario = async (id) => { w.deleted.push(id); w.scenarios = w.scenarios.filter((x) => x.id !== id); };
    const [r] = await runPrebuild(list, w.deps); return { w, r };
  };
  const q = (o) => [{ guid: g(1), client: "", ...o }];
  it("deletes only an untouched copy, only when asked, and only once the refinance is built from the one that stays", async () => {
    expect((await clean(pair(), q({ rebuild: true })))).toMatchObject({ w: { deleted: [] }, r: { orphan: "s2", closedScenarioId: "s1", originalFrom: "statement" } });
    const done = await clean(pair(), q({ rebuild: true, prune: true }));
    expect(done.w.deleted).toEqual(["s2"]); expect(done.r.deleted).toEqual(["s2"]); expect(done.w.scenarios.map((x) => x.name)).toEqual(["As closed", "Refi at 0.5% lower"]);
    expect(done.w.scenarios[1].state_data).toMatchObject({ refiOriginalAmount: 607000, refiClosedDate: "2026-04-22" });
  });
  it.each([["edited", { processingFee: 5 }, {}], ["given a statement", { settled: { isRefi: false } }, {}], ["shown to the client", {}, { borrower_visibility: "view_only" }], ["chosen", {}, { chosen_at: "2026-12-24" }]])("a second one that was %s is never an orphan", async (_, copy, o) => {
    const { w, r } = await clean(pair(copy, o), q({ rebuild: true, prune: true }));
    expect(w.deleted).toEqual([]); expect(r.orphan).toBeUndefined(); expect(r.warnings.join()).toMatch(/left alone, look at both/);
  });
  it("prune without rebuild, over a refinance somebody edited, or when the rows moved meanwhile, deletes nothing", async () => {
    const own = { id: "s3", borrower_id: "c1", name: "Refi at 0.5% lower", type: "refi", borrower_visibility: "hidden", state_data: { isRefi: true, prebuiltFrom: g(1), refiPrebuilt: { on: true, sig: 1 }, rate: 6 } };
    for (const o of [{ prune: true }, { prune: true, rebuild: true }]) {
      const { w, r } = await clean([...pair(), own], q(o)); expect(w.deleted).toEqual([]); expect(r).toMatchObject({ orphan: "s2", refi: "exists" }); expect(r.warnings.join()).toMatch(/not deleted/);
    }
    const w = lone(pair()), reads = []; w.deps.closedState = () => ({ isRefi: false, salesPrice: 800000, downPct: 25 }); w.deps.deleteScenario = async () => { throw new Error("must not"); };
    w.deps.fetchScenarios = async () => { reads.push(1); return w.scenarios.map((x) => (reads.length > 1 && x.id === "s2" ? { ...x, state_data: { ...x.state_data, hoa: 1 } } : x)); };
    const [r] = await runPrebuild(q({ rebuild: true, prune: true }), w.deps); expect(r.deleted).toEqual([]); expect(r.warnings.join()).toMatch(/changed while this was running/);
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
