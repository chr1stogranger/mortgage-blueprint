// Every email with a message box draws its links and videos (Chris 2026-12-11).
import { describe, expect, it } from "vitest";
import { buildBlueprintEmailHtml } from "./blueprintEmail.js";
import { buildRefiEmailHtml, buildRefiEmailText } from "./refiEmail.js";
import { flipLenderEmailHtml } from "./flipEmail.js";
import { bodyToHtml } from "../components/SendWorksheetModal.jsx";

const url = "https://www.loom.com/share/abc?a=1&b=2";
const message = `Hi Sam,\n\n[video: Here's a run-through](${url})\n\nSee [the page](https://example.com/x).`;
const check = (html) => {
  expect(html).toContain("data-rs-video");
  expect(html).toContain('href="https://www.loom.com/share/abc?a=1&amp;b=2"');
  expect(html).toContain('<a href="https://example.com/x"');
  expect(html).not.toContain("[video:");
};
describe("links and videos go out in every message", () => {
  it("Blueprint invite", () => check(buildBlueprintEmailHtml({ message, shareUrl: "https://blueprint.realstack.app/?open=1" })));
  it("refinance summary, HTML and plain text", () => {
    check(buildRefiEmailHtml({ message }));
    expect(buildRefiEmailText({ message })).toContain(`Here's a run-through: ${url}`);
  });
  it("flip lender email", () => check(flipLenderEmailHtml({ message })));
  it("worksheet email", () => check(bodyToHtml(message)));
});
