import { describe, it, expect } from "vitest";
import { ccChips, loanTeamCc } from "./emailCc.js";
import { buildBlueprintMailto } from "./blueprintEmail.js";

const roster = [
  { name: "Head Lo", email: "head@co.com", role: "lo", linked_los: [] },
  { name: "Head Lo", email: "head.personal@gmail.com", role: "admin", linked_los: [] },
  { name: "Tess Teamlo", email: "tess@co.com", role: "team_lo", linked_los: ["head@co.com"] },
  { name: "Lou Loa", email: "lou@co.com", role: "loa", linked_los: ["head.personal@gmail.com"] },
  { name: "Other Proc", email: "proc@else.com", role: "processor", linked_los: ["someone@else.com"] },
];

describe("loanTeamCc", () => {
  it("copies the teammates the roster links to the signed-in LO, never the LO", () => {
    const cc = loanTeamCc([], roster, "head@co.com");
    expect(cc.map((c) => c.email)).toEqual(["tess@co.com", "lou@co.com"]);
    expect(cc[0]).toMatchObject({ name: "Tess Teamlo", role: "team_lo", label: "Team Loan Officer" });
  });
  it("prefers who is actually on this client's Deal Team", () => {
    const deal = [
      { role: "lo", name: "Head Lo", email: "head@co.com" },
      { role: "processor", name: "Pat Proc", email: "Pat@Co.com" },
      { role: "buyers_agent", name: "Rae Realtor", email: "rae@homes.com" },
    ];
    const cc = loanTeamCc(deal, roster, "head@co.com");
    expect(cc.map((c) => c.email)).toEqual(["tess@co.com", "lou@co.com", "pat@co.com"]);
  });
  it("leaves out the To line and anyone without a real email", () => {
    const deal = [{ role: "loa", name: "No Email", email: "" }, { role: "processor", name: "Pat", email: "pat@co.com" }];
    expect(loanTeamCc(deal, [], "head@co.com", ["PAT@co.com"])).toEqual([]);
  });
  it("copies a teammate with two roles once, at their work address", () => {
    const two = [
      { name: "Head Lo", email: "head@co.com", role: "lo", linked_los: [] },
      { name: "Gee Na", email: "gee@gmail.com", role: "loa", linked_los: ["head@co.com"] },
      { name: "Gee Na", email: "gee@co.com", role: "processor", linked_los: ["head@co.com"] },
    ];
    const cc = loanTeamCc([], two, "head@co.com");
    expect(cc.map((c) => [c.email, c.name])).toEqual([["gee@co.com", "Gee Na"]]);
    // A saved Deal Team that lists them in both slots still copies them once.
    const deal = [{ role: "loa", name: "Gee Na", email: "gee@co.com" }, { role: "processor", name: "Gee Na", email: "Gee@Co.com" }];
    expect(loanTeamCc(deal, two, "head@co.com").map((c) => c.email)).toEqual(["gee@co.com"]);
  });
  it("copies the head LO when a team LO is the one sending", () => {
    const cc = loanTeamCc([], roster, "tess@co.com");
    expect(cc.map((c) => c.email)).toEqual(["head@co.com"]);
  });
});

describe("ccChips", () => {
  const team = [{ email: "tess@co.com", name: "Tess", role: "team_lo", label: "Team Loan Officer" }];
  it("ticks the team and the saved addresses by default", () => {
    const { chips, on } = ccChips(team, { always: ["team@co.com"], off: [] });
    expect(chips.map((c) => [c.email, c.kind])).toEqual([["tess@co.com", "team"], ["team@co.com", "always"]]);
    expect(on).toEqual(["tess@co.com", "team@co.com"]);
  });
  it("keeps a teammate the LO switched off unticked, and drops anyone in To", () => {
    const { chips, on } = ccChips(team, { always: ["team@co.com", "client@x.com"], off: ["tess@co.com"] }, ["client@x.com"]);
    expect(chips.map((c) => c.email)).toEqual(["tess@co.com", "team@co.com"]);
    expect(on).toEqual(["team@co.com"]);
  });
});

describe("mail-app fallback", () => {
  it("carries the CC line", () => {
    const m = buildBlueprintMailto({ to: ["c@x.com"], subject: "S", cc: ["a@co.com", "b@co.com"], bcc: "lo@co.com", message: "Hi", shareUrl: "https://blueprint.realstack.app?open=1" });
    expect(m).toContain("&cc=a%40co.com,b%40co.com&bcc=lo%40co.com");
  });
});
