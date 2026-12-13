// src/components/MessageLinkTools.jsx
//
// The Link and Video buttons over every email message box (Chris 2026-12-11:
// "any times that we send emails, we should have the ability to link it").
// Link puts the selected words over a web address; Video adds a card with a
// play button ("Here's a run-through of what this looks like"). The message
// stays plain text: a link is written [words](https://…) and a video
// [video: title](https://…) on a line of its own, and the email draws both
// (lib/emailLinks.js, the same file as Ops'). Every new message box gets this.
import React, { useEffect, useRef, useState } from "react";
import { FONT } from "../lib/fonts.js";
import { VIDEO_TITLE, cleanUrl, dropLink, linkAt, openingEnd, putLink, putVideo } from "../lib/emailLinks.js";

const svg = (d, fill) => (
  <svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true" fill={fill ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">{d}</svg>
);

export default function MessageLinkTools({ T, boxRef, value, onChange, disabled = false }) {
  const [form, setForm] = useState(null); // { kind: "link" | "video", words, url, editing }
  const [err, setErr] = useState("");
  const at = useRef(null);      // where it goes: { start, end, hit } or null (never clicked in)
  const touched = useRef(false);
  const urlRef = useRef(null);
  const kind = form?.kind;

  // A box nobody has clicked in still reports a caret, at one end of the text.
  // The textarea renders beside this component, so the ref is set by the time
  // the effect runs; subscribe once, not on every keystroke.
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return undefined;
    const on = () => { touched.current = true; };
    el.addEventListener("focus", on);
    return () => el.removeEventListener("focus", on);
  }, [boxRef]);
  useEffect(() => { if (kind) urlRef.current?.focus(); }, [kind]);

  const open = (want) => {
    if (kind === want) { setForm(null); return; }
    setErr("");
    const el = boxRef.current;
    const start = el?.selectionStart ?? 0;
    const end = el?.selectionEnd ?? 0;
    const found = touched.current ? linkAt(value, start, end) : null;
    const hit = want === "video" && !found?.video ? null : found; // Video pressed in a link adds a video
    at.current = touched.current ? { start, end, hit } : null;
    setForm({
      kind: hit ? (hit.video ? "video" : "link") : want,
      words: hit ? hit.words : want === "link" && touched.current ? value.slice(start, end).trim() : "",
      url: hit?.url || "", editing: !!hit,
    });
  };
  const close = () => { setForm(null); setErr(""); };
  const apply = (next) => {
    onChange(next.text);
    close();
    requestAnimationFrame(() => { const el = boxRef.current; if (el) { el.focus(); el.setSelectionRange(next.caret, next.caret); } });
  };
  const add = () => {
    const url = cleanUrl(form.url);
    if (!url) { setErr("Paste the full web address, like https://www.loom.com/share/…"); return; }
    const p = at.current;
    if (form.kind === "video") {
      if (!p?.hit) { apply(putVideo(value, p ? p.end : openingEnd(value), form.words, url)); return; }
      const card = putVideo("", 0, form.words, url).text;
      apply({ text: value.slice(0, p.hit.start) + card + value.slice(p.hit.end), caret: p.hit.start + card.length });
      return;
    }
    if (!p) { setErr("Click in the message where the link should go, then press Link again."); return; }
    apply(p.hit ? putLink(value, p.hit.start, p.hit.end, form.words, url) : putLink(value, p.start, p.end, form.words, url));
  };

  const video = kind === "video";
  const pill = (on) => ({
    display: "inline-flex", alignItems: "center", gap: 6, minHeight: 32, padding: "0 14px", borderRadius: 9999, fontFamily: FONT, fontSize: 12.5, fontWeight: 600,
    cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.5 : 1, color: on ? T.blue : T.textSecondary,
    background: on ? `${T.blue}14` : "transparent", border: `1px solid ${on ? `${T.blue}50` : T.separator}`,
  });
  const field = {
    width: "100%", boxSizing: "border-box", background: T.inputBg, borderRadius: 12, border: `1px solid ${T.inputBorder}`,
    padding: "10px 13px", color: T.text, fontSize: 16, outline: "none", fontFamily: FONT,
  };
  const note = { fontSize: 12, fontFamily: FONT, lineHeight: 1.5, color: T.textTertiary };
  const keep = { onMouseDown: (e) => e.preventDefault() }; // a click must not drop the selection
  const onKey = (e) => {
    if (e.key === "Enter" && e.target.tagName === "INPUT") { e.preventDefault(); add(); }
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); }
  };

  return (
    <div style={{ marginBottom: 8 }}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <button type="button" {...keep} disabled={disabled} onClick={() => open("link")} aria-expanded={kind === "link"} style={pill(kind === "link")}
          title="Select words in the message, then link them to a web page">
          {svg(<><path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7" /><path d="M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7" /></>)}Add link
        </button>
        <button type="button" {...keep} disabled={disabled} onClick={() => open("video")} aria-expanded={video} style={pill(video)}
          title="Paste a video's link (Loom, YouTube, Vimeo, Drive, anything)">
          {svg(<path d="M7 4.5v15l12-7.5z" />, true)}Add video
        </button>
      </div>
      {form && (
        <div role="group" aria-label={video ? "Video" : "Link"} onKeyDown={onKey}
          style={{ display: "grid", gap: 8, marginTop: 8, padding: 12, borderRadius: 14, border: `1px solid ${T.separator}`, background: T.pillBg }}>
          <input ref={urlRef} value={form.url} onChange={(e) => { setForm({ ...form, url: e.target.value }); setErr(""); }} style={field} inputMode="url" autoCapitalize="none" spellCheck={false}
            aria-label={video ? "Video link" : "Link address"} placeholder={video ? "Paste the video link" : "https://…"} />
          <input value={form.words} onChange={(e) => setForm({ ...form, words: e.target.value })} style={field} maxLength={160}
            aria-label={video ? "What the video is" : "Words to show"} placeholder={video ? VIDEO_TITLE : "Words to show"} />
          {err ? <div role="alert" style={{ ...note, color: T.red, fontWeight: 600 }}>{err}</div>
            : video && !form.editing ? <div style={note}>Goes out as a card with a play button. Loom, YouTube, Vimeo or any other link works.</div> : null}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <button type="button" onClick={add} style={{ ...pill(false), minHeight: 36, background: T.cta || T.blue, borderColor: "transparent", color: "#fff" }}>{form.editing ? "Save" : video ? "Add video" : "Add link"}</button>
            <button type="button" onClick={close} style={{ ...pill(false), minHeight: 36 }}>Cancel</button>
            {form.editing && <button type="button" onClick={() => apply(dropLink(value, at.current.hit))} style={{ ...pill(false), minHeight: 36, marginLeft: "auto" }}>{video ? "Remove video" : "Remove link"}</button>}
          </div>
        </div>
      )}
    </div>
  );
}
