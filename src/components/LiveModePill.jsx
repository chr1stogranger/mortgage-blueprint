import React from "react";
import { FONT } from "../lib/fonts.js";
import Icon from "../Icon.jsx";

/**
 * LiveModePill — says in the top bar how a live session is set up right now
 * (Christo 2026-11-30): "Presenting" (the borrower's screen follows mine),
 * "Following Chris", "Exploring" (a borrower who stepped away from the LO's
 * screen), or "Side by side" (both in the file, screens move on their own).
 * The second word is the one-click way out of, or back into, that mode.
 *
 * mode: { tone: 'live' | 'idle', label, action?, title, onClick? }
 * short (a phone): one word ("Following"), so the client's name has room.
 * round (a loan officer's phone, which has the "+" too): "Live", or a round
 * people icon while everyone moves on their own. tiny (320px): always the icon,
 * green while live.
 * T is the header's palette (white type on the navy bar).
 */
export default function LiveModePill({ T, mode, compact = false, short = false, round = false, tiny = false }) {
  if (!mode) return null;
  const live = mode.tone === "live";
  const dot = live ? (T.green || "#7CF0B4") : (T.textTertiary || "rgba(255,255,255,0.55)");
  const icon = tiny || (short && mode.label === "Side by side");
  const label = !short ? mode.label : round && live ? "Live" : mode.label.split(" ")[0];
  const Tag = mode.onClick ? "button" : "span";
  return (
    <Tag
      onClick={mode.onClick || undefined}
      title={mode.title}
      aria-label={mode.title}
      style={{
        display: "inline-flex", alignItems: "center", gap: 7, flexShrink: 0,
        ...(short ? { minHeight: 36, boxSizing: "border-box" } : {}),
        ...(icon ? { width: 36, justifyContent: "center" } : {}),
        padding: icon ? 0 : compact ? "4px 9px" : "4px 12px", borderRadius: 9999,
        border: `1px solid ${live ? "rgba(124,240,180,0.45)" : (T.glassBorder || T.separator)}`,
        background: live ? "rgba(124,240,180,0.12)" : (T.pillBg || "transparent"),
        color: T.text, fontFamily: FONT, fontSize: 11.5, fontWeight: 600, lineHeight: 1.3,
        whiteSpace: "nowrap", cursor: mode.onClick ? "pointer" : "default",
        maxWidth: compact ? 180 : 320,
      }}
    >
      {icon ? <Icon name="users" size={16} color={live ? dot : T.text} /> : <span aria-hidden="true" style={{
        width: 7, height: 7, borderRadius: "50%", background: dot, flexShrink: 0,
        boxShadow: live ? "0 0 8px rgba(124,240,180,0.7)" : "none",
        animation: live ? "bp-live-pulse 2s infinite" : "none",
      }} />}
      {!icon && <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{label}</span>}
      {mode.action && !compact && (
        <span style={{
          paddingLeft: 7, marginLeft: 1, borderLeft: `1px solid ${T.separator || "rgba(255,255,255,0.2)"}`,
          fontWeight: 500, color: T.textSecondary || T.text,
        }}>{mode.action}</span>
      )}
      <style>{`@keyframes bp-live-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }`}</style>
    </Tag>
  );
}
