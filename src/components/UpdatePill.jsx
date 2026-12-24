import React, { useEffect, useRef, useState } from "react";
import { FONT, MONO } from "../lib/fonts.js";
import { changesSince } from "../lib/releaseNotes.js";

// Header Update pill (shown when useDeployVersion sees a newer bundle). Hover
// shows "What's new": the changes deployed since this tab's build, read from
// the live /version.json (vite.releaseNotes.js). Click reloads with a cache-bust.
// Same as Ops' UpdatePill.jsx. `P` is the page theme (the popover hangs off the bar).
const OWN_SHA = typeof __BUILD_SHA__ !== "undefined" ? __BUILD_SHA__ : ""; // eslint-disable-line no-undef
const MAX_LINES = 6;
const KIND_COLOR = { New: "#12a150", Fixed: "#EF4444", Improved: "#F59E0B" };

export default function UpdatePill({ P, compact = false, round = false }) {
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState(null); // { notes, complete } | { error: true }
  const loading = useRef(false);
  const closeTimer = useRef(null);

  const load = async () => {
    if (info || loading.current) return;
    loading.current = true;
    try {
      const res = await fetch(`/version.json?_vc=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      setInfo(changesSince(await res.json(), OWN_SHA));
    } catch { setInfo({ error: true }); }
    finally { loading.current = false; }
  };
  // Fetch as soon as the pill shows, so the card is filled by the time someone hovers.
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps, react-hooks/set-state-in-effect
  useEffect(() => () => clearTimeout(closeTimer.current), []);

  const show = () => { clearTimeout(closeTimer.current); setOpen(true); load(); };
  const hide = () => { clearTimeout(closeTimer.current); closeTimer.current = setTimeout(() => setOpen(false), 120); };

  const notes = info && !info.error ? info.notes : [];
  const shown = notes.slice(0, MAX_LINES);
  const extra = notes.length - shown.length;

  return (
    <span style={{ position: "relative", display: "inline-flex", flexShrink: 0 }} onMouseEnter={show} onMouseLeave={hide}>
      <button
        onClick={() => location.replace("?_cb=" + Date.now() + location.hash)}
        onFocus={show} onBlur={hide}
        aria-label="Update to the latest version"
        style={{
          background: "#3B6BF5", border: "1px solid #3B6BF5", borderRadius: 9999,
          ...(round ? { width: 36, height: 36, justifyContent: "center" } : {}),
          padding: round ? 0 : compact ? "4px 9px" : "4px 12px", cursor: "pointer",
          display: "flex", alignItems: "center", gap: 5, color: "#fff",
          fontSize: 11, fontWeight: 700, fontFamily: FONT, flexShrink: 0,
        }}
      >
        <svg width={round ? 15 : 11} height={round ? 15 : 11} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/></svg>
        {!round && "Update"}
      </button>
      {open && (
        <div role="tooltip" style={{ position: "absolute", top: "calc(100% + 10px)", right: 0, zIndex: 1000, width: 320, maxWidth: "90vw", background: P.card, border: `1px solid ${P.cardBorder || P.separator}`, borderRadius: 16, boxShadow: "0 12px 32px rgba(15,23,41,.18)", padding: "12px 14px", fontFamily: FONT, color: P.text, textAlign: "left", cursor: "default" }}>
          <div style={{ fontFamily: MONO, fontSize: 9, letterSpacing: "0.08em", textTransform: "uppercase", color: P.textTertiary, marginBottom: 8 }}>What's new in Blueprint</div>
          {!info && <div style={{ fontSize: 12, color: P.textSecondary }}>Loading…</div>}
          {info && (info.error || !notes.length) && (
            <div style={{ fontSize: 12, color: P.textSecondary, lineHeight: 1.45 }}>
              {info.error ? "A new version is ready." : "Behind-the-scenes fixes and tune-ups."}
            </div>
          )}
          {shown.length > 0 && (
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
              {shown.map(n => (
                <li key={n.sha + n.text} style={{ display: "flex", gap: 8, alignItems: "baseline", fontSize: 12, lineHeight: 1.4 }}>
                  <span style={{ flexShrink: 0, width: 6, height: 6, borderRadius: 3, background: KIND_COLOR[n.kind] || P.textTertiary, transform: "translateY(-1px)" }} title={n.kind} />
                  <span>{n.area && <strong style={{ fontWeight: 600 }}>{n.area}: </strong>}{n.text}</span>
                </li>
              ))}
            </ul>
          )}
          {(extra > 0 || (info && !info.error && !info.complete && notes.length > 0)) && (
            <div style={{ fontSize: 11, color: P.textTertiary, marginTop: 8 }}>
              {info && !info.complete ? "and earlier changes" : `and ${extra} more ${extra === 1 ? "change" : "changes"}`}
            </div>
          )}
          <div style={{ fontSize: 11, color: P.textTertiary, marginTop: 10, paddingTop: 8, borderTop: `1px solid ${P.separator}` }}>Click Update to reload this window.</div>
        </div>
      )}
    </span>
  );
}
