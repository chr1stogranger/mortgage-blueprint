import { FONT } from "../lib/fonts.js";
import React, { useEffect, useState } from "react";
import Icon from "../Icon";

/**
 * MobileTabBar — the ONE bottom tab bar for the RealStack shell on phones.
 *
 * Lifted from PricePoint's bar (2026-09-06, council verdict: "bar = pages").
 * Each product mounts its own item list under its own appMode, so two bars
 * can never render in the same shell at once.
 *
 *   <MobileTabBar T={T} items={[{ id, label, icon }]} activeId="overview" onSelect={fn} />
 *
 * Hides itself while a text input has focus: Blueprint's Overview is
 * form-heavy and a fixed bar rides the Android keyboard / jitters on iOS.
 */

// 10 top + 20 icon + 2 gap + 12 label + 1 + 4 dot + 8 bottom ≈ 57, plus the
// 1px border. Callers use this to size padding and stack pills above the bar.
export const MOBILE_TAB_BAR_HEIGHT = 58;

const isTextField = (el) => {
  if (!el || el === document.body) return false;
  const tag = el.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag === "INPUT") {
    const t = (el.getAttribute("type") || "text").toLowerCase();
    return !["checkbox", "radio", "range", "button", "submit", "reset", "file", "color"].includes(t);
  }
  return el.isContentEditable === true;
};

/** True while a text field has focus (with a short blur grace period). */
export function useKeyboardOpen() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (typeof document === "undefined") return;
    let timer = null;
    const onFocusIn = (e) => { if (timer) { clearTimeout(timer); timer = null; } if (isTextField(e.target)) setOpen(true); };
    const onFocusOut = () => { timer = setTimeout(() => { if (!isTextField(document.activeElement)) setOpen(false); }, 120); };
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => { document.removeEventListener("focusin", onFocusIn); document.removeEventListener("focusout", onFocusOut); if (timer) clearTimeout(timer); };
  }, []);
  return open;
}

export default function MobileTabBar({ items, activeId, onSelect, T, maxWidth = 480, hideOnKeyboard = true }) {
  const keyboardOpen = useKeyboardOpen();
  if (hideOnKeyboard && keyboardOpen) return null;
  const accent = T.accent || T.blue || "#3B6BF5";
  return (
    // The share-link "Add to my Blueprints" pill (App.jsx) is pinned to the
    // bottom too and sat on top of these tabs. It reads this height and rides
    // above the bar (Chris 2026-11-21). Unmount sets it back to 0.
    <div ref={(el) => { try { document.documentElement.style.setProperty("--bp-tab-bar-top", el ? `${Math.max(0, Math.round(window.innerHeight - el.getBoundingClientRect().top))}px` : "0px"); } catch { /* no DOM */ } }} style={{
      position: "fixed", bottom: 0, left: 0, right: 0, zIndex: 100,
      // Solid, no backdrop filter (2026-12-01): iOS 26 Safari tints the strip
      // around its floating toolbar from a solid fixed bar at the bottom, and
      // ignores a blurred one, which left a light band under the tabs. The
      // home-indicator gap is trimmed to 60%: the full inset read as dead space.
      background: T.card || T.sideBg, borderTop: `1px solid ${T.cardBorder}`,
      paddingBottom: "calc(env(safe-area-inset-bottom, 0px) * 0.6)",
    }}>
      <div role="tablist" aria-label="Sections" style={{ display: "flex", maxWidth, margin: "0 auto", width: "100%" }}>
        {items.map((it) => {
          const active = it.id === activeId;
          // "More" opens a sheet rather than switching pages, so it is a
          // menu button, not a tab (screen readers would otherwise announce
          // it as "tab 5 of 5, not selected").
          const isMenu = it.id === "more";
          const a11y = isMenu
            ? { "aria-haspopup": "dialog" }
            : { role: "tab", "aria-selected": active };
          // Featured item (Blueprint's PricePoint, 2026-10-01): a raised
          // gradient circle in the middle slot, a touch larger than the rest,
          // with an optional red dot until it's been opened once.
          if (it.featured) return (
            <button key={it.id} type="button" aria-label={it.label} onClick={() => onSelect && onSelect(it.id)}
              style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", gap: 2, padding: "0 0 8px", minHeight: 44, background: "none", border: "none", cursor: "pointer", fontFamily: FONT, WebkitTapHighlightColor: "transparent", color: accent }}>
              <span style={{ position: "relative", width: 44, height: 44, marginTop: -14, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", color: "#fff", background: `linear-gradient(135deg, ${accent}, ${T.accentDeep || "#2B4FCE"})`, boxShadow: `0 6px 16px ${accent}55`, border: `3px solid ${T.sideBg || T.card}` }}>
                <Icon name={it.icon} size={22} />
                {it.dot && <span style={{ position: "absolute", top: 1, right: 1, width: 9, height: 9, borderRadius: "50%", background: "#ef4444", border: `2px solid ${T.sideBg || T.card}` }} />}
              </span>
              <span style={{ fontSize: 10, fontWeight: 700, fontFamily: FONT, letterSpacing: 0.5 }}>{it.label}</span>
            </button>
          );
          return (
            <button key={it.id} type="button" aria-label={it.label} {...a11y}
              onClick={() => onSelect && onSelect(it.id)}
              style={{
                flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
                gap: 2, padding: "10px 0 8px", minHeight: 44, background: "none", border: "none", cursor: "pointer",
                color: active ? accent : T.textTertiary, transition: "color 0.2s", fontFamily: FONT,
                WebkitTapHighlightColor: "transparent",
              }}>
              <span style={{ position: "relative", display: "flex" }}>
                <Icon name={it.icon} size={20} />
                {/* A new add-on tab waits behind More (lib/newTabs.js). */}
                {it.dot && <span aria-label="new" style={{ position: "absolute", top: -2, right: -4, width: 8, height: 8, borderRadius: "50%", background: accent, border: `2px solid ${T.sideBg || T.card}` }} />}
              </span>
              <span style={{ fontSize: 10, fontWeight: 600, fontFamily: FONT, letterSpacing: 0.5 }}>{it.label}</span>
              <div style={{ width: 4, height: 4, borderRadius: 2, background: active ? accent : "transparent", marginTop: 1 }} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
