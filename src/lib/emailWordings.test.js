// Every wording in the composer keeps its own saved default (Next steps used to
// save over New client).
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { EMAIL_WORDINGS, clearEmailTemplate, loadEmailTemplate, saveEmailTemplate } from "./blueprintEmail.js";

beforeEach(() => {
  const m = new Map();
  vi.stubGlobal("localStorage", { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) });
});
afterEach(() => vi.unstubAllGlobals());

it("saves, loads and resets each wording on its own", () => {
  for (const { key } of EMAIL_WORDINGS) saveEmailTemplate({ message: `Wording ${key}`, kind: key });
  for (const { key } of EMAIL_WORDINGS) expect(loadEmailTemplate(key).message).toBe(`Wording ${key}`);
  clearEmailTemplate("next");
  expect(loadEmailTemplate("next")).toBeNull();
  expect(loadEmailTemplate("new").message).toBe("Wording new");
  expect(loadEmailTemplate("past").message).toBe("Wording past");
});

it("keeps the defaults people already saved", () => {
  localStorage.setItem("bp_share_email_tpl", JSON.stringify({ message: "Mine" }));
  localStorage.setItem("bp_share_email_tpl_past", JSON.stringify({ message: "Mine, past" }));
  expect(loadEmailTemplate().message).toBe("Mine");
  expect(loadEmailTemplate("past").message).toBe("Mine, past");
});
