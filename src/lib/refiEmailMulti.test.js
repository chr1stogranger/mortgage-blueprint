import { describe, it, expect } from "vitest";
import { buildRefiEmailHtml } from "./refiEmail.js";
import { worksheetFileName } from "../components/SendWorksheetModal.jsx";

// Several scenarios' Refi Summaries in one email (Chris 2026-12-10).
describe("refinance email with several scenarios attached", () => {
  it("lists every PDF and says there is one per scenario", () => {
    const html = buildRefiEmailHtml({ message: "Hi John,\n\nHere they are.", attachmentName: ["RefiSummary-Meaney-2026-Dec10.pdf", "RefiSummary-Meaney-2027-Dec10.pdf"], includeFees: true });
    expect(html).toContain("RefiSummary-Meaney-2026-Dec10.pdf, RefiSummary-Meaney-2027-Dec10.pdf");
    expect(html).toContain("A savings summary for each scenario");
  });
  it("keeps the one-PDF wording for a single attachment", () => {
    const html = buildRefiEmailHtml({ message: "Hi", attachmentName: ["RefiSummary-Meaney-Dec10.pdf"], includeFees: true });
    expect(html).toContain("The savings summary, with your closing costs on page 2.");
    expect(buildRefiEmailHtml({ message: "Hi", attachmentName: "A.pdf" })).toContain("A.pdf.");
  });
  it("names each file by its scenario only when there are several", () => {
    expect(worksheetFileName("John Meaney", "30 Year Fixed - 2027", "refi", { withScenario: true })).toMatch(/^RefiSummary-Meaney-30-Year-Fixed-2027-/);
    expect(worksheetFileName("John Meaney", "2027", "refi", { withScenario: true })).toMatch(/^RefiSummary-Meaney-2027-[A-Z][a-z]{2}\d+\.pdf$/);
    expect(worksheetFileName("John Meaney", "2027", "refi")).toMatch(/^RefiSummary-Meaney-[A-Z][a-z]{2}\d+\.pdf$/);
  });
});
