import { describe, it, expect } from "vitest";
import {
  BLUEPRINT_EMAIL_BUTTON, buildBlueprintEmailHtml, buildBlueprintEmailText, buildBlueprintMailto,
  defaultBlueprintMessage, defaultBlueprintSubject, fillEmailTemplate, firstNameOf, signInLine,
} from "./blueprintEmail.js";

const URL = "https://blueprint.realstack.app?open=1";
const lo = { loanOfficer: "Chris Granger", loNmls: "111", companyName: "Xpert Home Lending", companyNmls: "222", loPhone: "(415) 555-0100", loEmail: "lo@example.com" };

describe("default wording", () => {
  it("greets by first name and never claims the numbers are final", () => {
    const msg = defaultBlueprintMessage({ firstName: "Willard" });
    expect(msg.startsWith("Hi Willard,")).toBe(true);
    expect(msg).toMatch(/I update it as your application and documents come in/);
    expect(msg).not.toMatch(/everything is filled in|final|looks off/i);
  });
  it("falls back without a name", () => {
    expect(defaultBlueprintMessage().startsWith("Hi there,")).toBe(true);
    expect(defaultBlueprintSubject({ isRefi: true })).toBe("Your Refinance Blueprint is ready");
    expect(defaultBlueprintSubject({ firstName: "Willard" })).toBe("Willard, your Purchase Blueprint is ready");
  });
  it("takes the first name from a full name", () => {
    expect(firstNameOf("Willard J Foxley")).toBe("Willard");
    expect(firstNameOf("")).toBe("");
  });
});

describe("buildBlueprintEmailHtml", () => {
  const html = buildBlueprintEmailHtml({ message: "Hi <b>Will</b> & co,\n\nSecond line", shareUrl: URL, signInEmails: ["will@example.com"], loInfo: lo });

  it("escapes the LO's words", () => {
    expect(html).toContain("Hi &lt;b&gt;Will&lt;/b&gt; &amp; co,");
    expect(html).not.toContain("<b>Will</b>");
  });
  it("links the button and the fallback straight to the sign-in page", () => {
    const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    expect(hrefs).toEqual([URL, URL]);
    expect(html).not.toContain("google.com/url");
    expect(html).toContain(`>${BLUEPRINT_EMAIL_BUTTON}</a>`);
    expect(html).toContain(">blueprint.realstack.app</a>");
  });
  it("names the sign-in email for one recipient, not for several", () => {
    expect(html).toContain("Sign in with will@example.com.");
    expect(signInLine(["a@x.com", "b@x.com"])).toMatch(/the email address this was sent to/);
  });
  it("signs off with name, company and both NMLS numbers when there is no Ops signature", () => {
    expect(html).toContain("Chris Granger, NMLS #111");
    expect(html).toContain("Xpert Home Lending, NMLS #222");
  });
  it("uses the Ops signature alone when there is one", () => {
    const withSig = buildBlueprintEmailHtml({ message: "Hi", shareUrl: URL, signature: '<table><tr><td>SIG</td></tr></table>', loInfo: lo });
    expect(withSig).toContain("<td>SIG</td>");
    expect(withSig).not.toContain("NMLS #111");
  });
  it("keeps body copy out of <p> tags (Ops restyles bare <p>s on send)", () => {
    expect(html).not.toMatch(/<p[\s>]/i);
  });
  it("takes a custom button label, escaped, and forces https", () => {
    const h = buildBlueprintEmailHtml({ message: "Hi", buttonLabel: "Click <here>", shareUrl: "blueprint.realstack.app?open=1", loInfo: lo });
    expect(h).toContain(">Click &lt;here&gt;</a>");
    expect(h).toContain('href="https://blueprint.realstack.app?open=1"');
  });
  it("carries no loan numbers of its own", () => {
    expect(html).not.toMatch(/\$\s?\d|\d\.\d+%|APR/);
  });
});

describe("mail-app fallback", () => {
  it("spells the button out as a link with the full https URL", () => {
    const text = buildBlueprintEmailText({ message: "Hi Will,", shareUrl: URL, signInEmails: ["will@example.com"], loInfo: lo });
    expect(text).toContain(`${BLUEPRINT_EMAIL_BUTTON}: ${URL}`);
    expect(text).toContain("Chris Granger, NMLS #111");
  });
  it("builds a mailto with recipients, subject and bcc", () => {
    const m = buildBlueprintMailto({ to: ["will@example.com"], subject: "Hello there", bcc: "lo@example.com", message: "Hi", shareUrl: URL, loInfo: lo });
    expect(m.startsWith("mailto:will%40example.com?subject=Hello%20there&body=")).toBe(true);
    expect(m.endsWith("&bcc=lo%40example.com")).toBe(true);
  });
});

describe("saved wording", () => {
  it("fills {first} for the next client", () => {
    expect(fillEmailTemplate({ message: "Hi {first},", buttonLabel: "" }, { firstName: "Dana" })).toEqual({ message: "Hi Dana,", buttonLabel: BLUEPRINT_EMAIL_BUTTON });
    expect(fillEmailTemplate({ message: "Hi {first}," }, {}).message).toBe("Hi there,");
  });
});

describe("past-client wording", () => {
  it("greets by first name and keeps the spreadsheet", async () => {
    const { pastClientMessage, pastClientSubject, wordingDefaults } = await import("./blueprintEmail.js");
    const msg = pastClientMessage({ firstName: "Dana" });
    expect(msg.startsWith("Hi Dana,")).toBe(true);
    expect(msg).toContain("Your Google Sheet isn't going anywhere");
    expect(pastClientSubject({ firstName: "Dana" })).toBe("Dana, your Blueprint got an upgrade");
    expect(pastClientSubject()).toBe("Your Blueprint got an upgrade");
    expect(wordingDefaults("past", { firstName: "Dana" }).message).toBe(msg);
    expect(wordingDefaults("new", { firstName: "Dana", isRefi: true }).subject).toBe("Dana, your Refinance Blueprint is ready");
  });

  it("carries no loan numbers and no long dashes", async () => {
    const { pastClientMessage, APP_STORE_URL } = await import("./blueprintEmail.js");
    const full = pastClientMessage({ firstName: "Dana" });
    expect(full).toContain("It works on the web");
    expect(full).toContain(`[Mortgage Blueprint on the App Store](${APP_STORE_URL})`);
    const msg = full.replace(APP_STORE_URL, "");
    expect(/[$%]|\d{3}/.test(msg)).toBe(false);
    expect(/[–—]/.test(msg)).toBe(false);
  });
});

describe("pre-approved wording", () => {
  it("talks about the home search, keeps the spreadsheet and links the App Store", async () => {
    const m = await import("./blueprintEmail.js");
    const { subject, message } = m.wordingDefaults("preapp", { firstName: "Dana", now: new Date(2027, 1, 1) });
    expect(subject).toBe("Dana, your Blueprint is now an app for your home search");
    expect(m.preApprovedSubject({ now: new Date(2027, 1, 1) })).toBe("Your Blueprint is now an app for your home search");
    expect(message.startsWith("Hi Dana,")).toBe(true);
    expect(message).toContain("Your Google Sheet isn't going anywhere");
    expect(message).toContain("write an offer");
    expect(message).toContain("It works on the web, on any computer or phone, and there's an iPhone app too");
    expect(message).not.toMatch(/refinance/i);
    expect(message).toContain(`[Mortgage Blueprint on the App Store](${m.APP_STORE_URL})`);
    expect(m.EMAIL_WORDINGS.map((w) => w.key)).toEqual(["new", "past", "preapp", "next"]);
  });

  it("carries no loan numbers and no long dashes", async () => {
    const m = await import("./blueprintEmail.js");
    const msg = m.preApprovedMessage({ firstName: "Dana" }).replace(m.APP_STORE_URL, "");
    expect(/[$%]|\d{3}/.test(msg)).toBe(false);
    expect(/[–—]/.test(msg)).toBe(false);
  });
});

describe("pre-approved wording over New Year", () => {
  it("opens as New Year, New Look, still says the sheet is now an app, and ends with January", async () => {
    const m = await import("./blueprintEmail.js");
    for (const now of [new Date(2026, 11, 31), new Date(2027, 0, 1), new Date(2027, 0, 31, 23)]) {
      const { subject, message } = m.wordingDefaults("preapp", { firstName: "Dana", now });
      expect(subject).toBe("New Year, New Look: your Blueprint is now an app");
      expect(message).toContain("**New year, new look!** The Blueprint spreadsheet I built for you is now a real app");
      expect(message).toContain("Your Google Sheet isn't going anywhere");
      const words = message.replace(m.APP_STORE_URL, "");
      expect(/[$%–—]|\d{3}/.test(words)).toBe(false);
    }
    for (const now of [new Date(2026, 11, 30), new Date(2027, 1, 1)]) {
      const { subject, message, closing } = m.wordingDefaults("preapp", { firstName: "Dana", now });
      expect(closing).toBe("");
      expect(subject + message).not.toMatch(/new year/i);
    }
  });
});

describe("bold words and the line under the button", () => {
  it("draws **words** bold, and as plain words in the plain-text copy", async () => {
    const m = await import("./blueprintEmail.js");
    const args = { ...m.wordingDefaults("preapp", { firstName: "Dana", now: new Date(2027, 0, 1) }), shareUrl: URL, loInfo: lo };
    const html = m.buildBlueprintEmailHtml(args);
    expect(html).toMatch(/<strong [^>]*>Take it to an open house<\/strong>/);
    expect(html).not.toContain("**");
    expect(m.buildBlueprintEmailText(args)).not.toContain("**");
    expect(m.buildBlueprintEmailHtml({ message: "2 ** 3 and **<i>x</i>**", shareUrl: URL })).toContain("2 ** 3 and <strong");
  });
  it("puts the New Year line between the button and the signature, for the right year", async () => {
    const m = await import("./blueprintEmail.js");
    const line = "Happy New Year! Here's to a great 2027.";
    expect(m.preApprovedClosing({ now: new Date(2026, 11, 31) })).toBe(line);
    expect(m.preApprovedClosing({ now: new Date(2027, 0, 20) })).toBe(line);
    const html = m.buildBlueprintEmailHtml({ message: "Hi", closing: line, shareUrl: URL, loInfo: lo });
    const at = html.indexOf("Here&#39;s to a great 2027.");
    expect(html).toContain('<span style="display:inline-block;">Here&#39;s to a great 2027.</span>');
    expect(at).toBeGreaterThan(html.indexOf(BLUEPRINT_EMAIL_BUTTON));
    expect(at).toBeLessThan(html.indexOf("NMLS #111"));
    expect(m.buildBlueprintEmailText({ message: "Hi", closing: line, shareUrl: URL })).toContain(line);
  });
});

describe("next steps wording", () => {
  it("links the App Store and the loan officer's application", async () => {
    const m = await import("./blueprintEmail.js");
    const { subject, message } = m.wordingDefaults("next", { firstName: "Jon", applyUrl: "https://apply.example.com/x?a=1&b=2" });
    expect(subject).toBe("Jon, next steps and your Mortgage Blueprint");
    expect(message).toMatch(/\*\*1\. Your part: the application\*\*\n\[Complete the online loan application\]\(https:\/\/apply\.example\.com\/x\?a=1&b=2\)/);
    expect(message).toContain(`[Mortgage Blueprint on the App Store](${m.APP_STORE_URL})`);
    const html = m.buildBlueprintEmailHtml({ message, shareUrl: "https://blueprint.realstack.app/?open=1" });
    expect(html).toContain('<a href="https://apply.example.com/x?a=1&amp;b=2"');
    expect(html).toContain(">Complete the online loan application</a>");
    expect(html).not.toContain("](");
    const text = m.buildBlueprintEmailText({ message, shareUrl: "https://blueprint.realstack.app/" });
    expect(text).toContain("Complete the online loan application (https://apply.example.com/x?a=1&b=2)");
  });
  it("leaves the words unlinked without an https application link", async () => {
    const m = await import("./blueprintEmail.js");
    const msg = m.nextStepsMessage({ applyUrl: "" });
    expect(msg).toMatch(/\nComplete the online loan application\./);
    expect(m.linkify("[x](javascript:alert(1))")).not.toContain("<a");
  });
});
