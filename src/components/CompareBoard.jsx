import React from "react";
import { FONT, MONO } from "../lib/fonts.js";
import { useWidth } from "../lib/useWidth.js";
import { sortWord } from "../lib/compareSort.js";
import { bestIndex } from "../lib/comparePdf.js";

/* ═══════════════════════════════════════════════════════════════
   CompareBoard — "At a glance", the top of the Compare tab (Chris
   2026-12-21: "too many words, it needs to immediately have a
   scannability", and the options have to be rearranged: most down
   to least, lowest payment first, lowest cash to close first).

   One row per option, one column per figure. Every figure sits over
   a bar on its column's own scale, the best in a column is green and
   the rest say how far off they are. A column head (or a Sort chip)
   puts the options in that order; a second tap flips it. A column
   that reads the same for every option is left out: it is in the
   "Same for all" strip under the board.

   It draws what it is handed. The order, the figures and the picks
   are CompareContent's.
   ═══════════════════════════════════════════════════════════════ */

const WIDE_MIN = 780; // the table; narrower (a phone, the Ops panel) is one card per option

const Arrow = ({ dir }) => (
  <svg width="9" height="9" viewBox="0 0 10 10" aria-hidden="true" style={{ flexShrink: 0, transform: dir === "desc" ? "rotate(180deg)" : "none" }}>
    <path d="M5 1.5v7M2 4.5l3-3 3 3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const Check = () => (
  <svg width="10" height="10" viewBox="0 0 16 16" aria-hidden="true" style={{ flexShrink: 0 }}><path d="M3.5 8.5l3 3L12.5 5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

// The row of sort chips. Also used by the refinance spec sheet.
export function SortChips({ T, keys, sort, onSort, scroll }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6, fontFamily: FONT, minWidth: 0, ...(scroll ? { overflowX: "auto", WebkitOverflowScrolling: "touch", scrollbarWidth: "none", margin: "0 -14px", padding: "0 14px" } : { flexWrap: "wrap" }) }}>
      <span style={{ fontFamily: MONO, fontSize: 10, letterSpacing: "0.15em", textTransform: "uppercase", color: T.textTertiary, fontWeight: 600, flexShrink: 0, marginRight: 2 }}>Sort</span>
      {keys.map(k => {
        const on = sort.key === k.key;
        return (
          <button key={k.key} type="button" aria-pressed={on} onClick={() => onSort(k.key)}
            title={on && k.key !== "saved" ? `${k.label}, ${sortWord(sort)}. Tap to flip.` : `Sort by ${k.label.toLowerCase()}`}
            style={{ display: "inline-flex", alignItems: "center", gap: 5, font: `600 12px ${FONT}`, padding: "6px 12px", minHeight: 30, borderRadius: 9999, cursor: "pointer", whiteSpace: "nowrap", flexShrink: 0,
              color: on ? "#fff" : T.textSecondary, background: on ? T.blue : T.card, border: `1px solid ${on ? T.blue : T.separator}` }}>
            {k.label}{on && k.key !== "saved" && <Arrow dir={sort.dir} />}
          </button>
        );
      })}
    </div>
  );
}

export default function CompareBoard({ T, rows, sort, onSort, sortKeys, get, held = [], anyRent, money, short, pctTxt, rateTxt, privacy, letterOf, nameOf = n => n, switchScenario, pick, over }) {
  const [ref, w] = useWidth();
  const wide = w === 0 || w >= WIDE_MIN;
  const n = rows.length;

  const same = (g, tol) => { const v = rows.map(g).filter(x => x != null); return v.length === n && v.every(x => Math.abs(x - v[0]) < tol); };
  const rateGap = d => privacy ? "" : `+${d.toFixed(3).replace(/0+$/, "").replace(/\.$/, "")}%`;
  const COLS = [
    { key: "price", label: "Price", tol: 1, f: money, s: short },
    { key: "down", label: "Down", tol: 1, f: money, s: short, sub: c => pctTxt(c.m.downPct) },
    { key: "rate", label: "Rate", tol: 0.0001, f: rateTxt, s: rateTxt, best: true, bar: false, gap: rateGap },
    { key: "net", label: anyRent ? "Net payment" : "Payment", tol: 3, f: money, s: money, unit: "/mo", best: true, keep: true, big: true },
    { key: "cash", label: "Cash to close", tol: 300, f: money, s: short, best: true, keep: true, big: true },
    { key: "cost5", label: "5-yr cost", tol: 300, f: money, s: short, best: true },
  ].map(col => {
    const vals = rows.map(c => { const v = get[col.key](c); return v == null || !isFinite(v) ? null : v; });
    const nums = vals.filter(v => v != null);
    const flat = same(get[col.key], col.tol), isHeld = held.includes(col.key);
    const ranked = !!col.best && !flat && !isHeld && nums.length > 1;
    // One winner per column, the PDF's and the email's rule (bestIndex): no
    // winner between options that read the same. Two "Lowest" on screen and
    // none on the client's PDF was the old way.
    return { ...col, vals, max: nums.length ? Math.max(...nums) : 0, min: nums.length ? Math.min(...nums) : 0, flat, isHeld,
      ranked, bestIdx: ranked ? bestIndex(vals, col.tol) : -1 };
  }).filter(col => col.keep || !col.flat);

  const chips = sortKeys.filter(k => k.key === "saved" || COLS.some(c => c.key === k.key));
  const fig = (col, c, i, phone) => {
    const v = col.vals[i];
    if (v == null) return { text: "—", best: false, note: null, pctW: 0 };
    const best = col.ranked && i === col.bestIdx;
    const overBy = over ? over(col.key, c) : 0;
    // An option tied with the lowest gets no "+$0" and no green: nothing.
    const d = v - col.min, tied = Math.abs(d) < col.tol;
    // On a phone a gap under $10,000 is said in full: "$300" rounded to
    // thousands read "+$0K".
    const gap = col.ranked && !best && !tied ? (col.gap ? col.gap(d) : `+${(phone && Math.abs(d) >= 10000 ? short : money)(d)}`) : null;
    const note = overBy > 0 ? { t: `${money(overBy)} over`, c: T.orange }
      : best ? { t: "Lowest", c: T.green, check: true }
      : gap ? { t: gap, c: T.textTertiary }
      : col.isHeld ? { t: "Held equal", c: T.blue }
      : col.sub ? { t: col.sub(c), c: T.textSecondary } : null;
    return { text: (phone ? col.s : col.f)(v), best, note, pctW: col.max > 0 ? Math.max(3, Math.min(100, v / col.max * 100)) : 0 };
  };
  const bar = (col, f) => col.bar === false ? null : (
    <span style={{ display: "block", height: 5, borderRadius: 9, background: T.separator, overflow: "hidden", marginTop: 5 }}>
      <span style={{ display: "block", height: "100%", width: `${f.pctW}%`, borderRadius: 9, background: f.best ? T.green : col.best ? `${T.blue}99` : `${T.blue}55`, transition: "width .35s ease" }} />
    </span>
  );
  const note = f => f.note ? (
    <span style={{ display: "flex", alignItems: "center", gap: 3, marginTop: 4, fontSize: 11, fontWeight: f.note.c === T.textTertiary || f.note.c === T.textSecondary ? 500 : 700, color: f.note.c, whiteSpace: "nowrap" }}>
      {f.note.check && <Check />}{f.note.t}
    </span>
  ) : <span style={{ display: "block", height: 4 }} />;

  const badge = name => <span style={{ width: 24, height: 24, borderRadius: 8, background: `${T.blue}1c`, color: T.blue, font: `700 12px ${FONT}`, display: "inline-grid", placeItems: "center", flexShrink: 0 }}>{letterOf(name)}</span>;
  const openBtn = c => (
    <button type="button" onClick={() => switchScenario(c.e.name)}
      style={{ font: `600 11px ${FONT}`, borderRadius: 9999, padding: "4px 11px", whiteSpace: "nowrap", flexShrink: 0, background: "none", color: c.e.isCurrent ? T.textTertiary : T.blue, border: `1px solid ${c.e.isCurrent ? T.separator : T.blue + "4d"}`, cursor: "pointer" }}>{c.e.isCurrent ? "Viewing" : "Open"}</button>
  );
  const tick = c => {
    if (!pick) return null;
    const on = pick.on(c.e.name), off = !on && pick.full;
    return (
      <button type="button" role="checkbox" aria-checked={on} disabled={off} onClick={() => pick.toggle(c.e.name)}
        title={on ? "In the detail below. Tap to take it out." : off ? `The detail below holds ${pick.max} options` : "Add to the detail below"}
        style={{ width: 20, height: 20, borderRadius: 6, flexShrink: 0, display: "inline-grid", placeItems: "center", padding: 0, cursor: off ? "not-allowed" : "pointer", opacity: off ? 0.4 : 1,
          color: "#fff", background: on ? T.blue : "transparent", border: `1.5px solid ${on ? T.blue : T.inputBorder || T.separator}` }}>{on && <Check />}</button>
    );
  };
  const tint = c => c.e.isCurrent ? `${T.blue}0b` : "transparent";
  const card = { background: T.card, border: `1px solid ${T.cardBorder}`, borderRadius: 14, boxShadow: T.cardShadow, overflow: "hidden" };
  const foot = pick ? (
    <div style={{ padding: "9px 16px", borderTop: `1px solid ${T.separator}`, background: T.inputBg, fontSize: 12, color: T.textTertiary, fontFamily: FONT }}>
      Ticked options ({pick.count} of {pick.max}) are broken down below.
    </div>
  ) : null;

  const grid = `${pick ? "34px " : ""}minmax(210px, 2fr) repeat(${COLS.length}, minmax(0, 1fr))`;
  const clamp2 = { display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 2, overflow: "hidden", lineHeight: 1.25, overflowWrap: "anywhere" };

  return (
    <div ref={ref} style={{ display: "flex", flexDirection: "column", gap: 10, minWidth: 0 }}>
      <SortChips T={T} keys={chips} sort={sort} onSort={onSort} scroll={!wide} />
      {wide ? (
        <div style={card} role="table" aria-label="Options at a glance">
          <div role="row" style={{ display: "grid", gridTemplateColumns: grid, background: T.subHead, borderBottom: `1px solid ${T.subHeadBorder}`, alignItems: "stretch" }}>
            {pick && <span />}
            <div role="columnheader" style={{ padding: "10px 16px", fontFamily: MONO, fontSize: 10, letterSpacing: "0.15em", textTransform: "uppercase", color: T.subHeadText, fontWeight: 600, alignSelf: "center" }}>{n} options</div>
            {COLS.map(col => {
              const on = sort.key === col.key;
              return (
                <button key={col.key} type="button" role="columnheader" aria-sort={on ? (sort.dir === "asc" ? "ascending" : "descending") : "none"} onClick={() => onSort(col.key)}
                  title={on ? `${sortWord(sort)}. Click to flip.` : `Sort by ${col.label.toLowerCase()}`}
                  style={{ display: "flex", alignItems: "center", gap: 5, textAlign: "left", padding: "10px 12px", background: on ? `${T.blue}14` : "none", border: "none", borderLeft: `1px solid ${T.separator}`, cursor: "pointer", minWidth: 0,
                    fontFamily: MONO, fontSize: 10, letterSpacing: "0.12em", textTransform: "uppercase", fontWeight: 600, color: on ? T.blue : T.subHeadText }}>
                  <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{col.label}</span>
                  <span style={{ opacity: on ? 1 : 0.35, display: "inline-flex" }}><Arrow dir={on ? sort.dir : "asc"} /></span>
                </button>
              );
            })}
          </div>
          {rows.map((c, i) => (
            <div key={c.e.name} role="row" style={{ display: "grid", gridTemplateColumns: grid, borderTop: i ? `1px solid ${T.separator}` : "none", background: tint(c), alignItems: "center", fontFamily: FONT }}>
              {pick && <span style={{ display: "grid", placeItems: "center", paddingLeft: 12 }}>{tick(c)}</span>}
              <div role="cell" style={{ padding: "8px 14px 8px 16px", display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                {badge(c.e.name)}
                {/* The name is the way in: no button beside it, so a long name gets the whole cell. */}
                <button type="button" onClick={() => switchScenario(c.e.name)} title={`Open ${c.e.name}`}
                  style={{ minWidth: 0, flex: 1, textAlign: "left", background: "none", border: "none", padding: 0, fontFamily: FONT, cursor: "pointer" }}>
                  <b style={{ ...clamp2, fontSize: 13.5, color: T.text }}>{nameOf(c.e.name)}</b>
                  <span style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 11, color: T.textTertiary, marginTop: 3, minWidth: 0 }}>
                    <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.m.loanType} · {c.m.term}-yr</span>
                    <b style={{ flexShrink: 0, fontWeight: 600, color: c.e.isCurrent ? T.textTertiary : T.blue, whiteSpace: "nowrap" }}>· {c.e.isCurrent ? "Viewing" : "Open"}</b>
                  </span>
                </button>
              </div>
              {COLS.map(col => {
                const f = fig(col, c, i, false);
                return (
                  <div key={col.key} role="cell" style={{ padding: "8px 12px", borderLeft: `1px solid ${T.separator}`, minWidth: 0, alignSelf: "stretch", background: sort.key === col.key ? `${T.blue}08` : "transparent" }}>
                    <span style={{ display: "block", fontSize: col.big ? 17 : 14, fontWeight: col.big ? 800 : 600, letterSpacing: col.big ? "-0.02em" : 0, color: f.best ? T.green : col.flat ? T.textSecondary : T.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                      {f.text}{col.unit && f.text !== "—" && <span style={{ fontSize: 11, color: T.textTertiary, fontWeight: 500 }}>{col.unit}</span>}
                    </span>
                    {bar(col, f)}
                    {note(f)}
                  </div>
                );
              })}
            </div>
          ))}
          {foot}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {rows.map((c, i) => {
            const main = COLS.filter(col => col.big), rest = COLS.filter(col => !col.big);
            return (
              <div key={c.e.name} style={{ ...card, borderColor: c.e.isCurrent ? `${T.blue}66` : T.cardBorder, fontFamily: FONT }}>
                <div style={{ display: "flex", alignItems: "center", gap: 9, padding: "11px 14px", background: tint(c), borderBottom: `1px solid ${T.separator}` }}>
                  {tick(c)}{badge(c.e.name)}
                  <b title={c.e.name} style={{ ...clamp2, flex: 1, minWidth: 0, fontSize: 14, color: T.text }}>{nameOf(c.e.name)}</b>
                  {openBtn(c)}
                </div>
                <div style={{ display: "grid", gridTemplateColumns: `repeat(${main.length}, minmax(0, 1fr))`, gap: 14, padding: "12px 14px 10px" }}>
                  {main.map(col => {
                    const f = fig(col, c, i, false);
                    return (
                      <div key={col.key} style={{ minWidth: 0 }}>
                        <span style={{ display: "block", fontFamily: MONO, fontSize: 9.5, letterSpacing: "0.12em", textTransform: "uppercase", fontWeight: 600, color: sort.key === col.key ? T.blue : T.textTertiary, marginBottom: 3 }}>{col.label}</span>
                        <span style={{ display: "block", fontSize: 19, fontWeight: 800, letterSpacing: "-0.02em", color: f.best ? T.green : T.text, whiteSpace: "nowrap" }}>
                          {f.text}{col.unit && <span style={{ fontSize: 11, color: T.textTertiary, fontWeight: 500 }}>{col.unit}</span>}
                        </span>
                        {bar(col, f)}
                        {note(f)}
                      </div>
                    );
                  })}
                </div>
                {rest.length > 0 && (
                  <div style={{ display: "grid", gridTemplateColumns: `repeat(${rest.length}, minmax(0, 1fr))`, gap: 10, padding: "9px 14px 11px", borderTop: `1px solid ${T.separator}` }}>
                    {rest.map(col => {
                      const f = fig(col, c, i, true);
                      return (
                        <div key={col.key} style={{ minWidth: 0 }}>
                          <span style={{ display: "block", fontSize: 10.5, color: sort.key === col.key ? T.blue : T.textTertiary, fontWeight: sort.key === col.key ? 700 : 500 }}>{col.label}</span>
                          <span style={{ display: "block", fontSize: 13.5, fontWeight: 700, color: f.best ? T.green : T.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{f.text}</span>
                          {f.note && !f.note.check && <span style={{ display: "block", fontSize: 10.5, color: f.note.c, fontWeight: 500, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{f.note.t}</span>}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
          {pick && <div style={{ fontSize: 12, color: T.textTertiary, fontFamily: FONT }}>Ticked options ({pick.count} of {pick.max}) are broken down below.</div>}
        </div>
      )}
    </div>
  );
}
