import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FONT, MONO } from "../lib/fonts.js";
import Icon from "../Icon";
import { CA_TAX_HUB_PATH, SEO_ORIGIN, caCityTaxUrl, caInsurancePath, caTransferTaxPath, loanLimitsPath } from "../lib/seoPaths.js";
import { DOCK_Z, dockHost } from "../lib/layers.js";
import { controlFor, keyFor, findByKey, outlineBoxFor, initialsOf, presenceColor } from "../lib/fieldPresence";

// ── Property-tax site in a docked right panel (Christo 2026-11-29) ──
// "All cities' rates" in the Tax breakdown opens the public CA tax hub
// (/property-tax/california/: map, city search, every rate) beside the
// Blueprint. It docks like the Live PDF panel: the page squeezes to make room
// (MortgageBlueprint pads its root by the panel's width), so both stay usable,
// and it stays open across tabs and reloads until closed. A window too narrow
// to spare the page ~760px floats it over the right edge instead (squeezes=false). Phones get it as a
// full-screen overlay with its own header: title and a 44px close button on
// one row (under the status bar's safe area), the site switch on a second row
// that scrolls sideways. A phone never reopens it on load. The pages only allow same-origin framing (vercel.json
// frame-ancestors / frame-src 'self'), so callers check canFrameTaxSite()
// first and fall back to the in-app sheet elsewhere (native app, localhost).
//
// Three sites share the panel (Chris 2026-12-03): property tax, the home
// insurance map and the loan limit pages, with a switch between them in the
// header. Which one is showing is the panel's `view` ("hub" / "city" are the
// tax pages, "ins", "limits"), so it follows a presenter like the tax tabs do.
// Tax and insurance are California pages; loan limits are every state.
// A fourth, Transfer tax (Chris 2026-12-07): every California city's rates by
// price, opened from the "i" on the Costs tab's transfer tax lines ("transfer").

export const canFrameTaxSite = () => {
 try { return window.location.origin === SEO_ORIGIN; } catch { return false; }
};

/** Ask the shell (MortgageBlueprint) to open the docked panel, on "tax", "ins", "limits" or "transfer". */
export const openTaxSitePanel = (site = "tax") => {
 try { window.dispatchEvent(new CustomEvent("bp:open-tax-site", { detail: { site } })); } catch { /* ignore */ }
};
/**
 * Open one of the sites: in the panel where the pages can be framed,
 * else in a new tab (the phone app, localhost).
 */
export const openSite = (site, path) => {
 if (canFrameTaxSite()) { openTaxSitePanel(site); return; }
 try { window.open(SEO_ORIGIN + path, "_blank", "noopener"); } catch { /* ignore */ }
};
const SITES = [
 { id: "tax", label: "Property tax", title: "California property tax rates" },
 { id: "ins", label: "Insurance", title: "California home insurance map" },
 { id: "limits", label: "Loan limits", title: "Loan limits by county" },
 { id: "transfer", label: "Transfer tax", title: "California transfer tax by city" },
];
const OWN_VIEW = new Set(["ins", "limits", "transfer"]);
const siteOf = (view) => (OWN_VIEW.has(view) ? view : "tax");

export const TAX_PANEL_MIN_W = 380;
export const TAX_PANEL_MAX_W = 1100;

export default function TaxSitePanel({ T, darkMode, onClose, city, price, homeowner, zip, state, county, downPct, transferCity, california = true, want = null, docked, squeezes, width, setWidth, onLocal, follow, others = [], host }) {
 const cityUrl = caCityTaxUrl(city);
 // want = { site, n }: the site a link asked for (n counts the asks, so asking
 // for the same one twice still switches back to it).
 const startView = (site) => (OWN_VIEW.has(site) ? site : "hub");
 const [view, setView] = useState(() => startView(california ? want?.site : "limits"));
 useEffect(() => { if (want?.n) setView(startView(want.site)); }, [want?.n]); // eslint-disable-line react-hooks/exhaustive-deps
 // Outside California only the loan limit pages apply.
 useEffect(() => { if (!california && view !== "limits") setView("limits"); }, [california, view]);
 const site = siteOf(view);
 const frameRef = useRef(null);
 // ── Live co-editing (Chris 2026-11-29) ──
 // onLocal({ view, scroll }) reports where I am in the panel (scroll as a 0–1
 // fraction, so a narrow phone and a wide desktop line up on the same part of
 // the page). follow = the LO's { view, scroll } on the borrower's side: the
 // panel moves with them. The pages are same-origin, so the frame is readable.
 const onLocalRef = useRef(onLocal);
 onLocalRef.current = onLocal;
 const followRef = useRef(follow);
 followRef.current = follow;
 useEffect(() => { onLocalRef.current?.({ view }); }, [view]);
 useEffect(() => { if (follow?.view && (follow.view !== "city" || cityUrl)) setView(follow.view); }, [follow?.view, cityUrl]);
 const applyScroll = () => {
  const f = followRef.current;
  const w = frameRef.current?.contentWindow;
  if (!w || typeof f?.scroll !== "number") return;
  try {
   const max = w.document.documentElement.scrollHeight - w.innerHeight;
   if (max <= 0) return;
   w.scrollTo({ top: Math.round(f.scroll * max), behavior: "smooth" });
  } catch { /* cross-origin (never on the live site) */ }
 };
 useEffect(applyScroll, [follow?.scroll]); // eslint-disable-line react-hooks/exhaustive-deps
 const onFrameLoad = () => {
  const w = frameRef.current?.contentWindow;
  if (!w) return;
  try {
   let t = null;
   w.addEventListener("scroll", () => {
    if (t) return;
    t = setTimeout(() => {
     t = null;
     const max = w.document.documentElement.scrollHeight - w.innerHeight;
     onLocalRef.current?.({ scroll: max > 0 ? Math.round((w.scrollY / max) * 1000) / 1000 : 0 });
    }, 120);
   }, { passive: true });
   // The field I'm in, same keys as the Blueprint's outline (LivePresenceLayer),
   // with the frame's body as the root.
   const d = w.document;
   let lastKey = null;
   const send = (target, active) => {
    const el = controlFor(target, d.body);
    const key = el && keyFor(el, d.body);
    if (!key) return;
    lastKey = key;
    onLocalRef.current?.({ field: key, field_active: active });
   };
   d.addEventListener("focusin", (e) => send(e.target, true));
   d.addEventListener("focusout", () => setTimeout(() => {
    if (!controlFor(d.activeElement, d.body) && lastKey) onLocalRef.current?.({ field: lastKey, field_active: false });
   }, 0));
   d.addEventListener("pointerdown", (e) => {
    const el = controlFor(e.target, d.body);
    if (el && el.matches('button,[role="button"],[role="switch"],[role="tab"],[role="checkbox"]')) send(el, false);
   }, true);
  } catch { /* cross-origin */ }
  // A reload (new price) starts at the top; put the follower back where the LO is.
  setTimeout(applyScroll, 250);
 };
 // Everyone else's field in the panel: outline + initials over the frame,
 // solid while they're in it, dashed for the last one they touched. Only
 // when they're on the same page of the panel (All cities vs. the city).
 const targets = others.filter(u => u.field && (u.view || "hub") === view);
 const sig = targets.map(u => `${u.email}|${u.field}|${u.active ? 1 : 0}`).join(",");
 const [boxes, setBoxes] = useState([]);
 useEffect(() => {
  if (!targets.length) { setBoxes([]); return; }
  let raf = 0, lastResolve = 0, prevStr = "", els = new Map();
  const frame = (t) => {
   const f = frameRef.current;
   let d = null;
   try { d = f?.contentWindow?.document; } catch { /* cross-origin */ }
   if (d?.body) {
    if (t - lastResolve > 500) {
     lastResolve = t;
     els = new Map();
     for (const u of targets) { const el = findByKey(d.body, u.field); if (el) els.set(u.email, outlineBoxFor(el)); }
    }
    const fr = f.getBoundingClientRect();
    const next = [];
    for (const u of targets) {
     const el = els.get(u.email);
     if (!el || !el.isConnected) continue;
     const r = el.getBoundingClientRect();
     if (r.width === 0 || r.bottom < 0 || r.top > fr.height) continue;
     next.push({ email: u.email, top: fr.top + r.top, left: fr.left + r.left, width: r.width, height: r.height,
      active: !!u.active, color: presenceColor(u.email), initials: initialsOf(u.name, u.email), name: u.name || u.email,
      clipTop: Math.max(0, -r.top), frameTop: fr.top, frameBottom: fr.bottom });
    }
    const str = JSON.stringify(next);
    if (str !== prevStr) { prevStr = str; setBoxes(next); }
   }
   raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
  // eslint-disable-next-line react-hooks/exhaustive-deps
 }, [sig, view]);
 const [dragging, setDragging] = useState(false);
 useEffect(() => { if (!cityUrl && view === "city") setView("hub"); }, [cityUrl, view]);

 // Prefill with the borrower's city, price and exemption (Christo 2026-11-29).
 // Debounced so typing a price in the Blueprint reloads the page once, after
 // the typing stops, instead of on every keystroke.
 const wantQuery = (() => {
  const q = new URLSearchParams();
  if (city) q.set("city", city);
  if (price > 0) q.set("price", String(Math.round(price)));
  if (homeowner != null) q.set("ex", homeowner ? "home" : "none");
  const str = q.toString();
  return str ? `?${str}` : "";
 })();
 const [query, setQuery] = useState(wantQuery);
 useEffect(() => {
  if (wantQuery === query) return;
  const t = setTimeout(() => setQuery(wantQuery), 900);
  return () => clearTimeout(t);
 }, [wantQuery, query]);
 const base = view === "city" && cityUrl ? cityUrl.replace(SEO_ORIGIN, "") : CA_TAX_HUB_PATH;
 // The loan limit page takes the price and down payment the same way, and
 // waits for the typing to stop like the tax page does.
 const wantLimits = loanLimitsPath(state, county, { price, downPct });
 const [limitsSrc, setLimitsSrc] = useState(wantLimits);
 useEffect(() => {
  if (wantLimits === limitsSrc) return;
  const t = setTimeout(() => setLimitsSrc(wantLimits), 900);
  return () => clearTimeout(t);
 }, [wantLimits, limitsSrc]);
 // The transfer tax page opens on the scenario's city and price the same way.
 const wantTransfer = caTransferTaxPath(transferCity, price);
 const [transferSrc, setTransferSrc] = useState(wantTransfer);
 useEffect(() => {
  if (wantTransfer === transferSrc) return;
  const t = setTimeout(() => setTransferSrc(wantTransfer), 900);
  return () => clearTimeout(t);
 }, [wantTransfer, transferSrc]);
 const src = site === "ins" ? caInsurancePath(zip) : site === "limits" ? limitsSrc : site === "transfer" ? transferSrc : base + query;
 const meta = SITES.find((x) => x.id === site);

 const startResize = (e) => {
  e.preventDefault();
  setDragging(true);
  const move = (ev) => setWidth(Math.min(TAX_PANEL_MAX_W, Math.max(TAX_PANEL_MIN_W, window.innerWidth - ev.clientX)));
  const up = () => {
   setDragging(false);
   window.removeEventListener("pointermove", move);
   window.removeEventListener("pointerup", up);
   setWidth((w) => { try { localStorage.setItem("bp_tax_panel_w", String(w)); } catch { /* ignore */ } return w; });
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
 };

 // A phone gets the panel full screen (not docked): bigger targets there.
 const phone = !docked;
 const tab = (v, label, on = view === v) => (
  <button key={`${v}-${label}`} type="button" onClick={() => setView(v)} aria-pressed={on}
   style={{ border: "none", cursor: "pointer", borderRadius: 9999, padding: phone ? "8px 14px" : "5px 12px", fontSize: 12, fontWeight: 600, fontFamily: FONT,
    background: on ? (T.cta || T.blue) : "transparent", color: on ? "#fff" : T.textSecondary, whiteSpace: "nowrap", flexShrink: 0 }}>
   {label}
  </button>
 );
 const siteSwitch = california && (
  <div role="group" aria-label="What to look up" style={{ display: "flex", gap: 2, background: T.pillBg || T.bg, borderRadius: 9999, padding: 2, flexShrink: phone ? 0 : 1 }}>
   {SITES.map((x) => tab(x.id === "tax" ? (view === "city" ? "city" : "hub") : x.id, x.label, site === x.id))}
  </div>
 );
 const cityTabs = site === "tax" && cityUrl && (
  <div style={{ display: "flex", gap: 2, background: T.pillBg || T.bg, borderRadius: 9999, padding: 2, minWidth: 0, flexShrink: phone ? 0 : 1 }}>
   {tab("hub", "All cities")}{tab("city", city)}
  </div>
 );
 const newTab = (
  <a href={src} target="_blank" rel="noopener noreferrer" title="Open in a new tab" aria-label="Open in a new tab"
   style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", flexShrink: 0, color: T.textSecondary, borderRadius: 8,
    ...(phone ? { width: 44, height: 44 } : { padding: 6 }) }}>
   <Icon name="external-link" size={phone ? 18 : 16} />
  </a>
 );
 // The way out. On a phone the panel covers the whole Blueprint, so this is
 // the only exit: a full 44px target, drawn as a filled circle so it reads as
 // a button, and kept below the status bar by the header's safe-area padding
 // (Chris 2026-12-05: on an iPhone the X sat under the clock and could not
 // be tapped, and the panel came back on every reload).
 const closeBtn = (
  <button type="button" onClick={onClose} aria-label="Close panel" title="Close"
   style={phone
    ? { width: 44, height: 44, border: "none", borderRadius: 9999, background: T.pillBg || T.bg, color: T.text, display: "grid", placeItems: "center", padding: 0, cursor: "pointer", flexShrink: 0 }
    : { border: "none", background: "none", cursor: "pointer", padding: 6, color: T.textSecondary, display: "inline-flex" }}>
   <Icon name="x" size={18} />
  </button>
 );

 const panel = (
  <aside aria-label={meta.title}
   style={{ position: "fixed", top: docked ? "var(--bp-header-h, 96px)" : 0, right: 0, bottom: 0, width: docked ? width : "100%",
    zIndex: docked ? DOCK_Z : 1200, background: T.card, borderLeft: `1px solid ${T.glassBorder || T.separator}`,
    boxShadow: darkMode ? "-8px 0 30px rgba(0,0,0,0.35)" : `-8px 0 30px rgba(10,17,32,${squeezes ? 0.10 : 0.22})`, display: "flex", flexDirection: "column" }}>
   {docked && (
    <div onPointerDown={startResize} title="Drag to resize"
     style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 7, cursor: "col-resize", zIndex: 2, background: dragging ? `${T.blue}33` : "transparent" }} />
   )}
   {phone ? (
    <div style={{ flexShrink: 0, paddingTop: "env(safe-area-inset-top, 0px)", borderBottom: `1px solid ${T.separator}`, fontFamily: FONT }}>
     <div style={{ display: "flex", alignItems: "center", gap: 4, padding: "8px 10px 6px 16px" }}>
      <div style={{ flex: 1, minWidth: 0 }}>
       {!california && <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: "0.15em", color: T.textTertiary }}>{String(state || "").toUpperCase()}</div>}
       <div style={{ fontSize: 15, fontWeight: 700, color: T.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{california ? meta.title : "Loan limits"}</div>
      </div>
      {newTab}
      {closeBtn}
     </div>
     {(siteSwitch || cityTabs) && (
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "2px 12px 10px", overflowX: "auto", scrollbarWidth: "none" }}>
       {siteSwitch}{cityTabs}
      </div>
     )}
    </div>
   ) : (
    <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 12px 10px 16px", borderBottom: `1px solid ${T.separator}`, fontFamily: FONT }}>
     <div style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      {siteSwitch || (
       <div>
        <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: "0.15em", color: T.textTertiary }}>{String(state || "").toUpperCase()}</div>
        <div style={{ fontSize: 15, fontWeight: 700, color: T.text, whiteSpace: "nowrap" }}>Loan limits</div>
       </div>
      )}
      {cityTabs}
     </div>
     {newTab}
     {closeBtn}
    </div>
   )}
   {/* While dragging, the frame would swallow pointer events and stall the resize. */}
   <iframe key={src} ref={frameRef} onLoad={onFrameLoad} src={src} title={meta.title}
    style={{ flex: 1, minHeight: 0, width: "100%", border: "none", background: "#fff", pointerEvents: dragging ? "none" : "auto" }} />
   {targets.length > 0 && boxes.map(b => (
    <div key={b.email} aria-hidden="true" style={{
     position: "fixed", top: b.top - 3, left: b.left - 3, width: b.width + 6, height: b.height + 6,
     borderRadius: 14, boxSizing: "border-box", pointerEvents: "none", zIndex: 3,
     border: `2px ${b.active ? "solid" : "dashed"} ${b.color}`, opacity: b.active ? 1 : 0.6,
     clipPath: `inset(${b.clipTop ? b.clipTop + 3 : 0}px 0 ${Math.max(0, b.top + b.height + 3 - b.frameBottom)}px 0)`,
     transition: "opacity .2s",
    }}>
     <div title={b.name} style={{
      position: "absolute", top: -10, right: 10, height: 18, minWidth: 18, padding: "0 6px",
      borderRadius: 9999, background: b.color, color: "#fff", boxSizing: "border-box",
      fontSize: 10, fontWeight: 700, fontFamily: FONT, letterSpacing: "0.04em",
      display: b.clipTop ? "none" : "flex", alignItems: "center", justifyContent: "center",
      boxShadow: "0 2px 6px rgba(10,17,32,0.25)",
     }}>{b.initials}</div>
    </div>
   ))}
  </aside>
 );
 return createPortal(panel, dockHost(docked, host));
}
