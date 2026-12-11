import { describe, expect, it } from "vitest";
import {
  VIDEO_TITLE, cleanUrl, dropLink, hostOf, linkAt, linkify, messageLineHtml, nameToToken, openingEnd, putLink, putVideo, unlinkify, videoCard,
} from "./emailLinks.js";

const LOOM = "https://www.loom.com/share/abc123";

describe("an address someone pasted", () => {
  it("gets https and is refused when it is not a web page", () => {
    expect(cleanUrl("loom.com/share/a")).toBe("https://loom.com/share/a");
    expect(cleanUrl("http://loom.com/share/a")).toBe("https://loom.com/share/a");
    expect(cleanUrl(" https://youtu.be/x?t=3 ")).toBe("https://youtu.be/x?t=3");
    for (const bad of ["", "my video", "javascript:alert(1)", "data:text/html,x", "https://localhost", "https://me:pw@evil.com"]) expect(cleanUrl(bad)).toBe("");
  });
  it("cannot end the link early", () => {
    expect(cleanUrl("https://en.wikipedia.org/wiki/Escrow_(law)")).toBe("https://en.wikipedia.org/wiki/Escrow_%28law%29");
    expect(cleanUrl('https://a.com/"onclick=x')).not.toContain('"');
  });
  it("allows an email, a phone and a merge field only in the HTML editors", () => {
    expect(cleanUrl("mailto:a@b.com")).toBe("");
    expect(cleanUrl("mailto:a@b.com", { rich: true })).toBe("mailto:a@b.com");
    expect(cleanUrl("{{link.schedule}}", { rich: true })).toBe("{{link.schedule}}");
  });
});

describe("what the email draws", () => {
  it("draws a link, and a bare address without the sentence's period", () => {
    expect(linkify(`See [this page](${LOOM}) now`)).toContain(`<a href="${LOOM}"`);
    const out = linkify(`Watch ${LOOM}.`);
    expect(out).toContain(`>${LOOM}</a>.`);
    expect(linkify("[x](javascript:alert(1))")).not.toContain("<a");
  });
  it("draws a video on its own line as a card, and inside a sentence as a link", () => {
    const card = messageLineHtml(`[video: Here&#39;s your run-through](${LOOM})`);
    expect(card).toContain("data-rs-video");
    expect(card).toContain("Here&#39;s your run-through");
    expect(card).toContain("Watch the video on loom.com");
    expect(card).not.toContain("<img");
    const inline = messageLineHtml(`Here: [video: the tour](${LOOM}) ok`);
    expect(inline).not.toContain("data-rs-video");
    expect(inline).toContain(">the tour</a>");
  });
  it("escapes the title and falls back to the standard one", () => {
    expect(videoCard({ url: LOOM, title: "<b>x</b>" })).toContain("&lt;b&gt;x&lt;/b&gt;");
    expect(messageLineHtml(`[video: ](${LOOM})`)).toContain("run-through of what this looks like");
    expect(hostOf("{{link.x}}")).toBe("");
  });
  it("spells links out in plain text", () => {
    expect(unlinkify(`[here](${LOOM})\n[video: Tour](${LOOM})`)).toBe(`here (${LOOM})\nTour: ${LOOM}`);
  });
  it("leaves a first name inside an address alone when a default is saved", () => {
    expect(nameToToken("Hi Sam, https://x.com/Sam and Sam", "Sam")).toBe("Hi {first}, https://x.com/Sam and {first}");
  });
});

describe("editing a message box", () => {
  const msg = "Hi Sam,\n\nYour numbers are ready.\n\nChris";
  it("links the selected words, finds the link again and takes it off", () => {
    const s = msg.indexOf("numbers");
    const put = putLink(msg, s, s + 7, "numbers", LOOM);
    expect(put.text).toContain(`Your [numbers](${LOOM}) are`);
    const hit = linkAt(put.text, s + 3);
    expect(hit).toMatchObject({ words: "numbers", url: LOOM, video: false });
    expect(dropLink(put.text, hit).text).toBe(msg);
  });
  it("puts a video on its own line and takes it out again", () => {
    const put = putVideo(msg, msg.indexOf("ready"), "", LOOM);
    expect(put.text).toBe(`Hi Sam,\n\nYour numbers are ready.\n\n[video: ${VIDEO_TITLE}](${LOOM})\n\nChris`);
    expect(dropLink(put.text, linkAt(put.text, put.caret - 2)).text).toBe(msg);
  });
  it("goes after the first paragraph when nobody clicked in", () => {
    expect(msg.slice(0, openingEnd(msg))).toBe("Hi Sam,\n\nYour numbers are ready.");
    expect(openingEnd("")).toBe(0);
  });
});
