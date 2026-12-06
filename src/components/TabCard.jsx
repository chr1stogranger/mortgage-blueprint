// Subsection headers: the glass tab (Chris 2026-12-06, option C of
// .claude/mockups/subsection-header-round2.html). One header for every card
// inside a section: a glossy navy → blue → aqua tab standing on top of the
// card with the title in it, and the card's figure floating beside it in its
// own pill. No header row inside the card.
//
//   <TabCard T={T} title="Payment Breakdown" figure="$7,279/mo" style={card}>
//     …rows…
//   </TabCard>
//
// `style` is the card's own style (background, border, radius…); the keys
// that place it in its parent (margins, flex, grid, order, width) move to the
// wrapper. Everything beside the tab sits on the page background, so it must
// be a pill with its own fill: `figure` (with a dim `sub` after it), `chip`
// (any node, wrapped in a pill) or `right` (a node that brings its own fill).
// `onToggle` + `open` make the tab a button with a chevron; closed, the tab
// stands alone. TabBand is the same tab for a heading inside a card.
// CSS: "Subsection headers" in index.css.
import React from "react";
import { useShown } from "./Motion.jsx";

const OUTER = ["margin", "marginTop", "marginBottom", "marginLeft", "marginRight", "flex", "flexGrow", "flexShrink", "flexBasis", "gridColumn", "gridRow", "gridArea", "order", "width", "maxWidth", "alignSelf", "breakInside"];

const Chev = ({ open }) => (
  <svg className="bp-tc-chev" width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden style={{ transform: open ? "none" : "rotate(-90deg)" }}><path d="M4 6l4 4 4-4" /></svg>
);

function Tab({ title, onToggle, open, fresh, id }) {
  const inner = (<>
    <span className="bp-tc-sh" aria-hidden />
    <span className="bp-tc-led" aria-hidden />
    <span className="bp-tc-t">{title}</span>
    {onToggle && <Chev open={open} />}
  </>);
  const cls = `bp-tc-tab${fresh ? " fresh" : ""}`;
  return onToggle
    ? <button type="button" className={cls} onClick={onToggle} aria-expanded={!!open} id={id}>{inner}</button>
    : <span className={cls} role="heading" aria-level={3} id={id}>{inner}</span>;
}

const vars = (T) => ({ "--tc-card": T.card, "--tc-fig": T.blue, "--tc-dim": T.textTertiary, "--tc-ink": T.text, "--tc-sep": T.separator });

function Beside({ figure, sub, chip, right, figColor }) {
  if (figure == null && !chip && !right) return null;
  return (
    <span className={`bp-tc-rt${chip ? " busy" : ""}`}>
      {right}
      {chip && <span className="bp-tc-chip">{chip}</span>}
      {figure != null && figure !== "" && <span className="bp-tc-fig" style={figColor ? { color: figColor } : undefined}>{figure}{sub ? <small>{sub}</small> : null}</span>}
    </span>
  );
}

export default function TabCard({ T, title, figure, sub, chip, right, figColor, style, wrapStyle, cardProps, className, children, open = true, onToggle, tone, ...rest }) {
  const [ref, , fresh] = useShown(`tc:${typeof title === "string" ? title : "x"}`, 0.2);
  const outer = {}, inner = {};
  for (const [k, v] of Object.entries(style || {})) (OUTER.includes(k) ? outer : inner)[k] = v;
  const grows = "flex" in outer || "flexGrow" in outer;
  return (
    <div ref={ref} className={`bp-tc${open ? "" : " shut"}${tone ? ` ${tone}` : ""}${className ? ` ${className}` : ""}`} style={{ ...vars(T), ...outer, ...wrapStyle }} {...rest}>
      <div className="bp-tc-bar">
        <Tab title={title} onToggle={onToggle} open={open} fresh={fresh} />
        <Beside figure={figure} sub={sub} chip={chip} right={right} figColor={figColor} />
      </div>
      {open && <div {...cardProps} className={`bp-tc-card${cardProps?.className ? ` ${cardProps.className}` : ""}`} style={{ ...inner, ...(grows ? { flex: "1 1 auto" } : {}) }}>{children}</div>}
    </div>
  );
}

/** The same tab as a heading inside a card: it stands on a line of light
 *  across the card. `meta` is plain text on the right (it sits on the card). */
export function TabBand({ T, title, meta, style, first }) {
  return (
    <div className={`bp-tc-band${first ? " first" : ""}`} style={{ ...vars(T), ...style }}>
      <Tab title={title} />
      {meta ? <span className="bp-tc-meta">{meta}</span> : null}
    </div>
  );
}
