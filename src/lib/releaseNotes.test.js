import { describe, it, expect } from "vitest";
import { noteFromSubject, notesFromCommits, changesSince } from "./releaseNotes.js";

describe("noteFromSubject", () => {
  it("turns a conventional subject into a plain line", () => {
    expect(noteFromSubject("feat(refi-hunter): per-LO refi lists")).toEqual({ kind: "New", area: "Refi hunter", text: "Per-LO refi lists" });
    expect(noteFromSubject("fix(closed): every closed loan opens in the side panel")).toEqual({ kind: "Fixed", area: "Closed", text: "Every closed loan opens in the side panel" });
    expect(noteFromSubject("feat: Price buttons stand out")).toEqual({ kind: "New", area: "", text: "Price buttons stand out" });
  });
  it("keeps a plain subject as an improvement", () => {
    expect(noteFromSubject("Closed tab: lender cell shows a link")).toEqual({ kind: "Improved", area: "", text: "Closed tab: lender cell shows a link" });
  });
  it("drops housekeeping", () => {
    for (const s of ["docs: founder count", "chore(deps): bump", "test: more", "refactor(x): y", "Merge branch 'main'", "COLUMN_RULES: Closed lenderLink", "Revert \"feat: x\"", ""]) {
      expect(noteFromSubject(s)).toBeNull();
    }
  });
});

describe("changesSince", () => {
  const commits = [
    { sha: "e", subject: "feat(a): five" },
    { sha: "d", subject: "docs: four" },
    { sha: "c", subject: "fix(b): three" },
    { sha: "b", subject: "feat(c): two" },
    { sha: "a", subject: "feat(d): one" },
  ];
  const version = { sha: "e", shas: commits.map(c => c.sha), notes: notesFromCommits(commits) };

  it("lists only what came after this tab's build", () => {
    const r = changesSince(version, "b");
    expect(r.complete).toBe(true);
    expect(r.notes.map(n => n.text)).toEqual(["Five", "Three"]);
  });
  it("is empty when the tab is current", () => {
    expect(changesSince(version, "e")).toEqual({ notes: [], complete: true });
  });
  it("shows everything, marked incomplete, when the build is too old to find", () => {
    const r = changesSince(version, "zzz");
    expect(r.complete).toBe(false);
    expect(r.notes).toHaveLength(4);
  });
});
