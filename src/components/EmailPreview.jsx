// src/components/EmailPreview.jsx
//
// An email as it arrives, drawn from the exact HTML that is sent. Shared by the
// live-Blueprint send window and the refinance send composer.
import React, { useEffect, useRef, useState } from "react";
import { EMAIL_CARD_WIDTH } from "../lib/blueprintEmail.js";

// The email as it arrives. On a wide pane it is laid out at its desktop width
// and scaled down to fit, so a wide signature can't push the card out of the
// pane. On a narrow pane (a phone) it is fluid, the way a phone shows it.
const PREVIEW_PAD = 14;
const DESIGN_W = EMAIL_CARD_WIDTH + 2 + PREVIEW_PAD * 2;
const FLUID_BELOW = 440;
const PHONE_W = 360;
export default function EmailPreview({ html }) {
  const ref = useRef(null);
  const [paneW, setPaneW] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([entry]) => setPaneW(Math.round(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const fluid = paneW < FLUID_BELOW;
  // A pane narrower than a phone's own mail app (the composer inside a card on
  // a small phone) is drawn at phone width and scaled, never clipped.
  const fluidW = Math.max(paneW, PHONE_W);
  const zoom = fluid ? (paneW > 0 ? Math.min(1, paneW / fluidW) : 1) : Math.min(1, paneW / DESIGN_W);
  return (
    <div ref={ref} aria-label="Email preview" style={{ color: "#171717", overflowX: "hidden" }}>
      {/* The exact HTML that is sent. Links are inert here. */}
      <div style={{ boxSizing: "border-box", width: fluid ? (paneW >= PHONE_W ? "100%" : PHONE_W) : DESIGN_W, zoom, pointerEvents: "none", padding: `${PREVIEW_PAD}px ${PREVIEW_PAD}px 4px` }}
        dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}
