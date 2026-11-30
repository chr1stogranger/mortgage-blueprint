import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { FONT, MONO } from "../lib/fonts.js";
import Icon from "../Icon";
import { CA_TAX_HUB_PATH, SEO_ORIGIN, caCityTaxUrl } from "../lib/seoPaths.js";

// ── Property-tax site in a right panel (Christo 2026-11-29) ──
// "All cities' rates" in the Tax breakdown opens the public CA tax hub
// (/property-tax/california/: map, city search, every rate) beside the
// payment instead of in a new tab. The pages only allow same-origin framing
// (vercel.json frame-ancestors / frame-src 'self'), so callers check
// canFrameTaxSite() first and fall back to the in-app sheet elsewhere
// (native app, localhost).

export const canFrameTaxSite = () => {
 try { return window.location.origin === SEO_ORIGIN; } catch { return false; }
};

export default function TaxSitePanel({ T, isOpen, onClose, city }) {
 const cityUrl = caCityTaxUrl(city);
 const [view, setView] = useState("hub");
 useEffect(() => { if (isOpen) setView("hub"); }, [isOpen]);
 useEffect(() => {
  if (!isOpen) return;
  const onKey = (e) => { if (e.key === "Escape") onClose(); };
  window.addEventListener("keydown", onKey);
  return () => window.removeEventListener("keydown", onKey);
 }, [isOpen, onClose]);
 if (!isOpen) return null;

 const src = view === "city" && cityUrl ? cityUrl.replace(SEO_ORIGIN, "") : CA_TAX_HUB_PATH;
 const narrow = typeof window !== "undefined" && window.innerWidth < 760;
 const tab = (v, label) => (
  <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v}
   style={{ border: "none", cursor: "pointer", borderRadius: 9999, padding: "5px 12px", fontSize: 12, fontWeight: 600, fontFamily: FONT,
    background: view === v ? (T.cta || T.blue) : "transparent", color: view === v ? "#fff" : T.textSecondary, whiteSpace: "nowrap" }}>
   {label}
  </button>
 );

 return createPortal(
  <div style={{ position: "fixed", inset: 0, zIndex: 1200, display: "flex", justifyContent: "flex-end" }}>
   <div onClick={onClose} style={{ position: "absolute", inset: 0, background: "rgba(11,37,69,0.28)" }} />
   <aside role="dialog" aria-label="California property tax rates"
    style={{ position: "relative", width: narrow ? "100%" : "min(560px, 46vw)", height: "100%", background: T.card,
     borderLeft: `1px solid ${T.cardBorder}`, boxShadow: "-12px 0 40px rgba(11,37,69,0.22)", display: "flex", flexDirection: "column",
     animation: "bpTaxPanelIn 0.22s ease-out" }}>
    <style>{"@keyframes bpTaxPanelIn{from{transform:translateX(40px);opacity:0}to{transform:none;opacity:1}}"}</style>
    <div style={{ display: "flex", alignItems: "center", gap: 8, padding: "10px 12px", borderBottom: `1px solid ${T.separator}`, fontFamily: FONT }}>
     <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ fontFamily: MONO, fontSize: 10, letterSpacing: "0.15em", color: T.textTertiary }}>CALIFORNIA</div>
      <div style={{ fontSize: 15, fontWeight: 700, color: T.text }}>Property tax rates</div>
     </div>
     {cityUrl && (
      <div style={{ display: "flex", gap: 2, background: T.pillBg || T.bg, borderRadius: 9999, padding: 2 }}>
       {tab("hub", "All cities")}{tab("city", city)}
      </div>
     )}
     <a href={src} target="_blank" rel="noopener noreferrer" title="Open in a new tab"
      style={{ display: "inline-flex", padding: 6, color: T.textSecondary, borderRadius: 8 }}>
      <Icon name="external-link" size={16} />
     </a>
     <button type="button" onClick={onClose} aria-label="Close"
      style={{ border: "none", background: "none", cursor: "pointer", padding: 6, color: T.textSecondary, display: "inline-flex" }}>
      <Icon name="x" size={18} />
     </button>
    </div>
    <iframe key={src} src={src} title="California property tax rates" style={{ flex: 1, width: "100%", border: "none", background: "#fff" }} />
   </aside>
  </div>,
  document.body,
 );
}
