// Whose book is open, and the other books this person works in (lib/book.js).
// The desktop pill sits beside Side Notes; a phone gets the same list as rows.
// Drawn only for someone who works in two or more books.
import React, { useEffect, useRef, useState } from "react";
import { FONT, MONO } from "../lib/fonts.js";
import Icon from "../Icon";
import { HEADER_Z } from "../lib/layers.js";

const roleLine = (b) => (b.role === "owner" ? "Your own clients" : b.name || "Loan officer");

/** The rows: the open book checked, a tap on another one opens it. */
export function BookRows({ T, books, onPick, busy }) {
  return (
    <div role="group" aria-label="Books you work in">
      {books.map((b) => (
        <button key={b.id} type="button" disabled={!!busy} aria-pressed={b.active} onClick={() => { if (!b.active) onPick(b); }}
          style={{ display: "flex", alignItems: "center", gap: 12, minHeight: 48, width: "100%", padding: "6px 12px", borderRadius: 12, border: "none", textAlign: "left",
            background: b.active ? T.tabActiveBg : "transparent", color: T.text, cursor: b.active ? "default" : "pointer", fontFamily: FONT, WebkitTapHighlightColor: "transparent" }}>
          <Icon name="briefcase" size={17} color={b.active ? T.blue : T.textSecondary} />
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", fontSize: 14, fontWeight: 600, color: b.active ? T.blue : T.text }}>{b.label}</span>
            <span style={{ display: "block", fontSize: 11.5, color: T.textTertiary, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{busy === b.id ? "Opening…" : roleLine(b)}</span>
          </span>
          {b.active && <Icon name="check" size={15} color={T.blue} />}
        </button>
      ))}
    </div>
  );
}

export default function BookSwitcher({ T, navy, books, onPick, busy }) {
  const [open, setOpen] = useState(false);
  const boxRef = useRef(null);
  const open_ = books.find((b) => b.active);
  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (!boxRef.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  if (!open_) return null;
  return (
    <span ref={boxRef} style={{ position: "relative", display: "inline-flex", flexShrink: 0 }}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-haspopup="true" aria-expanded={open}
        title={open_.role === "owner" ? "You're in your own book. Switch to another one here." : `You're in ${open_.name || "this"}'s book. Switch to another one here.`}
        style={{ display: "flex", alignItems: "center", gap: 6, padding: "6px 12px 6px 14px", borderRadius: 9999, fontSize: 12, fontWeight: 700, fontFamily: FONT, cursor: "pointer", whiteSpace: "nowrap",
          ...(navy
            ? { background: "#fff", color: "#0B2545", border: "1px solid #fff" }
            : { background: `${T.blue}18`, color: T.blue, border: `1px solid ${T.blue}` }) }}>
        <Icon name="briefcase" size={13} />
        {busy ? "Opening…" : open_.label}
        <Icon name="chevron-down" size={12} />
      </button>
      {open && (
        <div style={{ position: "absolute", top: "calc(100% + 10px)", right: 0, zIndex: HEADER_Z + 51, width: 268, padding: 6, background: T.card, borderRadius: 16, border: `1px solid ${T.cardBorder}`, boxShadow: T.cardShadow || "0 18px 40px rgba(15,23,41,.22)" }}>
          <div style={{ padding: "8px 12px 6px", fontFamily: MONO, fontSize: 10, fontWeight: 600, letterSpacing: "0.15em", textTransform: "uppercase", color: T.textTertiary }}>Whose book</div>
          <BookRows T={T} books={books} onPick={onPick} busy={busy} />
        </div>
      )}
    </span>
  );
}
