// src/components/EmailPreview.jsx
//
// An email as it arrives, drawn from the exact HTML that is sent. Shared by the
// live-Blueprint send window and the refinance send composer.
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { EMAIL_CARD_WIDTH } from "../lib/blueprintEmail.js";

// On a wide pane the email is laid out at its desktop width and scaled down to
// fit. On a narrow pane (a phone) it is fluid, the way a phone shows it, at no
// less than a phone's own width. Either way it is never clipped: anything that
// will not shrink (a Signature Studio signature runs to about 510px) is
// measured, and the whole email is scaled until it fits the pane.
const PREVIEW_PAD = 14;
const DESIGN_W = EMAIL_CARD_WIDTH + 2 + PREVIEW_PAD * 2;
const FLUID_BELOW = 440;
const PHONE_W = 360;
export default function EmailPreview({ html }) {
  const ref = useRef(null);
  const innerRef = useRef(null);
  const [paneW, setPaneW] = useState(0);
  const [over, setOver] = useState(1); // how many times wider than its box the content is
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([entry]) => setPaneW(Math.round(entry.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const fluid = paneW < FLUID_BELOW;
  const layoutW = fluid ? Math.max(paneW, PHONE_W) : DESIGN_W;
  // The box has a fixed width, so scaling it never reflows the content and the
  // ratio holds still once measured.
  useLayoutEffect(() => {
    const el = innerRef.current;
    if (!el || !el.clientWidth) return;
    const r = el.scrollWidth / el.clientWidth;
    setOver(r > 1.01 ? r : 1);
  }, [html, layoutW]);
  const zoom = paneW > 0 ? Math.min(1, paneW / (layoutW * over)) : 1;
  return (
    <div ref={ref} aria-label="Email preview" style={{ color: "#171717", overflow: "hidden" }}>
      {/* The exact HTML that is sent. Links are inert here. */}
      <div ref={innerRef} style={{ boxSizing: "border-box", width: layoutW, zoom, pointerEvents: "none", padding: `${PREVIEW_PAD}px ${PREVIEW_PAD}px 4px` }}
        dangerouslySetInnerHTML={{ __html: html }} />
    </div>
  );
}
