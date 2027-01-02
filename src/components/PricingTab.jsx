import { liveComma, restoreCaret } from "../lib/liveComma.js";
import React, { useMemo, useRef, useState } from "react";
import { FONT, MONO } from "../lib/fonts.js";
import { apiUrl } from "../apiBase";
import TabCard from "./TabCard.jsx";
import PricingSource from "./PricingSource.jsx";
import UnitToggle from "./UnitToggle.jsx";
import { CompBox } from "./LenderPricingPanel.jsx";
import { CompEye, CompHideButton, useCompHidden } from "./CompHide.jsx";
import { useWidth } from "../lib/useWidth.js";
import { toBase64, shrinkPhoto } from "../lib/useTaxBill.js";
import { useLenderSheet } from "../lib/useLenderSheet.js";
import { imageToKeep, textToKeep, saveShot, loadShot } from "../lib/sheetShot.js";
import {
  parsePricingText, rowsFromReading, checkRows, priceForBorrower, compDollars, compPoints,
  compSettled, lenderPaid, loadComp, saveComp, escrowAdj, escrowShift,
} from "../lib/lenderPricing.js";
import {
  loanClass, progKey, progWords, sheetPriced, bookLadders, bookForScenario, fitsPricing, downLabel, parRung,
} from "../lib/downPricing.js";

/* ═══════════════════════════════════════════════════════════════
   PRICING TAB — the file's pricing book (Chris 2026-12-21: "a pricing
   tab that's only available to the loan officers where we plug in the
   matrix ... as the down payments change and the scenarios change, it
   pulls in the pricing"). Loan officers only.

   Every lender sheet priced for this client is kept here with what it
   was priced for (price, loan, kind of loan), and one comp for the file.
   Each scenario pulls the sheet that fits (lib/downPricing.js
   `bookForScenario`, applied in MortgageBlueprint.jsx); only the
   borrower's price at each rate reaches a scenario. The book is saved
   through Ops for the book's loan officers (lib/useLenderSheet.js
   `usePricingBook`), never on a scenario.
   ═══════════════════════════════════════════════════════════════ */

const money = (v) => (v < 0 ? "−" : "") + "$" + Math.round(Math.abs(v)).toLocaleString("en-US");
const pts3 = (v) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(3);
const usDate = (iso) => { const m = String(iso || "").match(/(\d{4})-(\d{2})-(\d{2})/); return m ? `${+m[2]}/${+m[3]}/${m[1]}` : ""; };
const cost = (p) => (p < 0 ? `${Math.abs(p).toFixed(3)} credit` : `${p.toFixed(3)} pts`);
const newId = () => `s${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
// A browser won't open a data: address in a new tab; a blob address it will.
const fullSize = (shot) => {
  try {
    const bin = atob(shot.data), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([bytes], { type: shot.type }));
    window.open(url, "_blank", "noopener");
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  } catch { /* stays as the picture on the page */ }
};
const READ_WHY = {
  not_sheet: "That picture doesn't look like a rate table.", unclear: "The picture was too hard to read. Try a sharper screenshot, or copy the table as text.",
  file: "That file can't be read. Use a PNG or JPG screenshot.", busy: "The reader is busy. Try again in a minute, or copy the table as text.",
  off: "The screenshot reader isn't switched on. Copy the table as text instead.", error: "The reader didn't answer. Try again, or copy the table as text.",
};

export default function PricingTab({ T, Note, feesEl = null, clientName, borrowerId, book: saved, pricingSwitch, scenario, rateLadder, setRateLadder }) {
  const hidden = useCompHidden();
  const [boxRef, boxW] = useWidth();
  const narrow = boxW > 0 && boxW < 620;
  const book = saved.sheet && Array.isArray(saved.sheet.sheets) ? saved.sheet : null;
  const [usual] = useState(loadComp);
  const comp = book?.comp || usual;
  const sheets = book?.sheets || [];
  const own = useLenderSheet(scenario?.id || null);   // a sheet kept on this scenario from before the tab
  const [text, setText] = useState("");
  const [status, setStatus] = useState({ kind: "idle" });
  const [drag, setDrag] = useState(false);
  const [priceBox, setPriceBox] = useState("");
  const [downBox, setDownBox] = useState("");
  const [openId, setOpenId] = useState(null);
  // What each sheet was read from (the screenshot or the pasted text), asked
  // for only when someone opens it: lib/sheetShot.js.
  const [srcId, setSrcId] = useState(null);
  const [shots, setShots] = useState({});
  const canKeep = saved.where === "file" && !!borrowerId;
  const showSource = (s) => {
    if (srcId === s.id) { setSrcId(null); return; }
    setSrcId(s.id);
    if (shots[s.id]?.shot || shots[s.id]?.st === "loading") return;
    setShots((m) => ({ ...m, [s.id]: { st: "loading" } }));
    loadShot(borrowerId, s.id).then((shot) => setShots((m) => ({ ...m, [s.id]: shot ? { st: "ok", shot } : { st: "none" } })), () => setShots((m) => ({ ...m, [s.id]: { st: "error" } })));
  };
  const fileRef = useRef(null);

  const sc = scenario || {};
  const f0 = sc.f || null;                              // the open scenario's kind of loan
  const typedPrice = parseFloat(String(priceBox).replace(/[$,]/g, ""));
  const price = isFinite(typedPrice) && typedPrice > 0 ? typedPrice : (f0?.price || 0);
  const write = (patch) => saved.save({ comp, keep: book?.keep ?? 6, offRates: !!book?.offRates, sheets, ...patch });

  // Priced for the open scenario's own escrow answer where a sheet has the add-on.
  const ladders = useMemo(() => bookLadders(book, { escrowed: sc.now?.escrowed }), [book, sc.now?.escrowed]);
  const setEscrow = (id, esc) => write({ sheets: sheets.map((x) => { if (x.id !== id) return x; const { escrow: _old, ...rest } = x; const e = escrowAdj(esc); return e ? { ...rest, escrow: e } : rest; }) });
  const pull = useMemo(() => (book && sc.now ? bookForScenario(book, sc.now, rateLadder) : null), [book, sc.now, rateLadder]);
  const pullFits = !!pull && fitsPricing(pull.priced, sc.now);
  const handLadder = (rateLadder?.rungs || []).length > 0 && !rateLadder?.estimated && !rateLadder?.book;

  const take = (parsed, source, kept) => {
    if (!parsed.rows.length) { setStatus({ kind: "bad", msg: "No rate rows found. Copy the whole table, rate column first, or drop a screenshot of it." }); return; }
    if (!f0 || !(price > 0)) { setStatus({ kind: "bad", msg: "Open a purchase scenario with a price first: a sheet is kept with the price and kind of loan it was priced for." }); return; }
    const d = parseFloat(downBox);
    const loan = parsed.sheetLoan > 0 ? parsed.sheetLoan : (isFinite(d) && d >= 0 && d < 100 ? Math.round(price * (1 - d / 100)) : Math.round(sc.loan || 0));
    if (!(loan > 0) || loan > price) { setStatus({ kind: "bad", msg: "That sheet has no loan amount. Type the down payment it was priced for, then read it again." }); return; }
    const f = { ...f0, price, cls: loanClass(loan, sc.limits) };
    const keep = canKeep ? kept : null;
    const key = (x) => `${x.sheetLoan}|${x.f.price}|${progKey(x.f)}`;
    // Re-adding a sheet keeps the escrow add-on typed on the one it replaces:
    // it is typed, never read off the sheet, so a fresh paste would set it to 0.
    const prev = sheets.find((x) => key(x) === key({ sheetLoan: loan, f }));
    const s = { id: newId(), rows: parsed.rows, sheetLoan: loan, asOf: parsed.asOf || "", product: parsed.product || "", lender: parsed.lender || "", source, ...(keep ? { shot: keep.kind } : {}), ...(prev?.escrow ? { escrow: prev.escrow } : {}), f };
    const replaced = !!prev;
    write({ sheets: [...sheets.filter((x) => key(x) !== key(s)), s] });
    setText(""); setDownBox("");
    if (keep) {
      setShots((m) => ({ ...m, [s.id]: { st: "ok", shot: keep } }));
      saveShot(borrowerId, s.id, keep).catch(() => setStatus((x) => (x.kind === "added" ? { ...x, msg: `${x.msg} The ${keep.kind === "image" ? "screenshot" : "pasted text"} itself could not be saved.` } : x)));
    }
    setStatus({ kind: "added", msg: `${replaced ? "Replaced" : "Added"}: ${downLabel(sheetPriced(s).down)} on ${money(price)}, a ${money(loan)} loan${parsed.sheetLoan > 0 ? "" : " (no loan amount on the sheet)"}.${parsed.locked ? " Read from the locked final price column, not today's." : ""}` });
  };
  const readImage = async (file) => {
    if (!file || !/^image\/(png|jpeg|webp)$/.test(file.type)) { setStatus({ kind: "bad", msg: READ_WHY.file }); return; }
    setStatus({ kind: "reading" });
    try {
      const blob = file.size > 900_000 ? await shrinkPhoto(file) : file;
      const r = await fetch(apiUrl("/api/pricing-read"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ file: await toBase64(blob), type: blob.type || file.type }) });
      const data = await r.json().catch(() => null);
      if (r.status === 429) return setStatus({ kind: "bad", msg: READ_WHY.busy });
      if (!data?.ok) return setStatus({ kind: "bad", msg: READ_WHY[data?.reason] || READ_WHY.error });
      take(rowsFromReading(data.reading), "screenshot", canKeep ? await imageToKeep(file) : null);
    } catch { setStatus({ kind: "bad", msg: READ_WHY.error }); }
  };
  const onPaste = (e) => {
    const file = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith("image/"));
    if (file) { e.preventDefault(); readImage(file); return; }
    const t = e.clipboardData?.getData("text/plain");
    if (t && /\d\.\d/.test(t)) { e.preventDefault(); take(parsePricingText(t, { loan: 0 }), "text", textToKeep(t)); }
  };
  // The sheet(s) this scenario kept before the tab existed.
  const ownSheet = own.sheet && Array.isArray(own.sheet.rows) && own.sheet.rows.length ? own.sheet : null;
  const bringIn = () => {
    if (!ownSheet || !f0) return;
    const mk = (x, loan) => ({ id: newId(), rows: x.rows, sheetLoan: Math.round(loan), asOf: x.asOf || "", product: x.product || "", lender: x.lender || "", source: x.source === "screenshot" ? "screenshot" : "text", f: { ...f0, cls: loanClass(loan, sc.limits) } });
    const list = [mk(ownSheet, ownSheet.sheetLoan || sc.loan), ...(ownSheet.alts || []).map((a) => mk(a, a.sheetLoan || f0.price * (1 - a.down / 100)))].filter((x) => x.sheetLoan > 0);
    const key = (x) => `${x.sheetLoan}|${x.f.price}|${progKey(x.f)}`, has = new Set(list.map(key));
    write({ sheets: [...sheets.filter((x) => !has.has(key(x))), ...list], ...(book ? {} : { comp: ownSheet.comp || comp, keep: ownSheet.keep ?? 6, offRates: !!ownSheet.offRates }) });
    if (setRateLadder) setRateLadder({ ...(rateLadder || {}), book: true });
    setStatus({ kind: "added", msg: `Brought in ${list.length} sheet${list.length === 1 ? "" : "s"} from this scenario.` });
  };

  const cp = compPoints(comp, sc.loan || 0), cd = compDollars(comp, sc.loan || 0), byLender = lenderPaid(comp);
  const btn = (label, onClick, primary, disabled) => (
    <button type="button" onClick={onClick} disabled={disabled} style={{ border: `1px solid ${T.blue}`, background: primary ? (T.cta || T.blue) : "transparent", color: primary ? "#fff" : T.blue, borderRadius: 9999, padding: "7px 15px", minHeight: 34, fontSize: 12.5, fontWeight: 700, cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.5 : 1, fontFamily: FONT, whiteSpace: "nowrap" }}>{label}</button>
  );
  const chip = (on, label, onClick) => (
    <button type="button" onClick={onClick} aria-pressed={on} style={{ border: `1px solid ${on ? T.blue : T.inputBorder}`, background: on ? `${T.blue}18` : "transparent", color: on ? T.blue : T.textSecondary, borderRadius: 9999, padding: "5px 12px", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: FONT, whiteSpace: "nowrap" }}>{label}</button>
  );
  const link = { background: "none", border: "none", padding: 0, color: T.blue, fontSize: 12.5, fontWeight: 600, cursor: "pointer", fontFamily: FONT };
  const over = { fontFamily: MONO, fontSize: 9.5, letterSpacing: "0.12em", textTransform: "uppercase", color: T.textTertiary, fontWeight: 600 };
  const card = { background: T.card, boxShadow: T.cardShadow, borderRadius: 18, marginBottom: 14 };
  const box = { background: T.inputBg, border: `1px solid ${T.inputBorder}`, borderRadius: 8, padding: "5px 8px", minHeight: 32, color: T.text, fontSize: 13, fontWeight: 700, fontFamily: FONT, textAlign: "right", outline: "none" };
  const shared = saved.where === "file" && !saved.mine;
  const tag = <span style={{ fontFamily: MONO, fontSize: 9.5, letterSpacing: "0.14em", fontWeight: 700, color: T.orange, border: `1px solid ${T.orange}66`, borderRadius: 9999, padding: "2px 8px", whiteSpace: "nowrap" }}>{shared ? "LOAN OFFICERS ONLY" : "ONLY YOU"}</span>;
  const when = saved.at ? new Date(saved.at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "";

  if (hidden) {
    return (<div ref={boxRef} style={{ fontFamily: FONT, padding: "8px 0" }}>
      <div style={{ ...card, padding: 18, display: "flex", alignItems: "center", gap: 10, color: T.textSecondary, fontSize: 13 }}>
        <span style={{ flex: 1 }}>Off the screen on this device.</span><CompEye T={T} />
      </div>
      {/* Nothing about the comp in it, so Hide leaves it (Chris 2027-01-01: "permanently"). */}
      {feesEl && <div style={{ marginTop: 14 }}>{feesEl}</div>}
    </div>);
  }
  if (saved.where === "loading") return <div ref={boxRef} style={{ padding: 40, textAlign: "center", color: T.textTertiary, fontFamily: FONT, fontSize: 13 }}>Looking for saved rate sheets…</div>;

  // Sheets by kind of loan and price, most down first.
  const groups = [];
  for (const s of sheets) {
    const k = `${progKey(s.f)}|${s.f.price}`;
    let g = groups.find((x) => x.k === k);
    if (!g) { g = { k, f: s.f, list: [] }; groups.push(g); }
    g.list.push(s);
  }
  groups.forEach((g) => g.list.sort((a, b) => a.sheetLoan - b.sheetLoan));
  const usedId = pull && pullFits && rateLadder?.book ? pull.id : null;

  const scenarioLine = () => {
    if (!sc.now) return <Note T={T} color={T.blue} label="This scenario · not matched" title="Sheets are matched by down payment, so they are pulled on a purchase with a price.">A refinance, a HELOC split or a Fix &amp; Flip keeps the rate sheet in Rate &amp; Points.</Note>;
    const where = `${downLabel(sc.now.down)} · ${money(sc.now.loan)} loan${sc.now.cls ? ` · ${sc.now.cls}` : ""} · ${progWords(sc.now.prog)}`;
    if (!sheets.length) return <Note T={T} color={T.blue} label="This scenario · no sheets yet" title="Add the lender's sheet for each down payment you want to offer.">{sc.name ? `${sc.name}: ` : ""}{where}.</Note>;
    if (pricingSwitch?.manual) return (
      <Note T={T} color={T.orange} label="This scenario · manual pricing" title="This scenario's rates and points are typed by hand. Nothing is pulled from this tab." action={<PricingSource T={T} sw={pricingSwitch} />}>
        {where}. Switch to Rate sheet and it takes the sheet that fits.
      </Note>
    );
    if (handLadder && !pull) return (
      <Note T={T} color={T.orange} label="This scenario · its own rates" title="This scenario's rates were typed in or came from its own sheet, so it is not pulling from this tab." action={pull ? btn("Pull from this tab", () => setRateLadder({ ...(rateLadder || {}), book: true }), true) : null}>
        {where}. {pull ? "Pulling replaces the rates in its matrix with the sheet that fits." : "No sheet here is for this kind of loan."}
      </Note>
    );
    if (!ladders.length) return <Note T={T} color={T.orange} label="Comp · not set" title="Set the comp below, or mark it lender paid, and the sheets are priced for the client.">{where}.</Note>;
    if (pull && pullFits) return <Note T={T} color={T.green} label="This scenario · priced" title={`Pulls the ${downLabel(pull.priced.down)} sheet${pull.product ? `: ${pull.product}` : ""}.`} action={<PricingSource T={T} sw={pricingSwitch} />}>{where}. Change the down payment, the price or the scenario and it pulls the sheet that fits.</Note>;
    return <Note T={T} color={T.orange} label="This scenario · no sheet fits" title="Your client is shown no rate options on this scenario.">{where}. Add the lender's sheet priced for a {money(sc.now.loan)} loan{pull ? "" : ` on ${progWords(sc.now.prog)}`}.</Note>;
  };

  return (<div ref={boxRef} style={{ fontFamily: FONT, padding: "8px 0 40px" }}>
    <TabCard T={T} title={`Pricing${clientName ? ` · ${clientName}` : ""}`} figure={narrow ? undefined : `${sheets.length} sheet${sheets.length === 1 ? "" : "s"}`} style={card}>
      <div style={{ padding: narrow ? 12 : 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
          {tag}
          <span style={{ fontSize: 12, color: T.textTertiary, flex: "1 1 200px" }}>{shared && saved.by ? `Saved by ${saved.by}, ${when}` : shared ? "Saved on this file for the loan officers in this book" : "Kept on this device"}</span>
          <CompHideButton T={T} />
        </div>
        <div style={{ fontSize: 13, color: T.textSecondary, lineHeight: 1.55 }}>
          Every lender sheet priced for this client, one per down payment and kind of loan. Every scenario of that kind takes its rates and points from the sheet that fits its loan, so a change of down payment, price or scenario lands on the right pricing by itself. Your client never sees this tab, the lender's price or your comp: only the rate and what it costs them.
        </div>
        {saved.note && <div role="status" style={{ marginTop: 10, padding: "8px 10px", borderRadius: 10, background: `${T.orange}14`, color: T.orange, fontSize: 12, fontWeight: 600 }}>{saved.note}</div>}
        {saved.mine && saved.where === "file" && (
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 10, fontSize: 12.5, color: T.textSecondary }}>
            <span style={{ flex: "1 1 240px" }}>These sheets are on your device only. Sharing lets the other loan officers in this book see and change them, comp included.</span>
            {btn("Share with the loan officers", saved.share, true)}
          </div>
        )}
        <div style={{ marginTop: 12 }}>{scenarioLine()}</div>
        {ownSheet && sc.now && !rateLadder?.book && (
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 10, padding: "9px 12px", borderRadius: 10, border: `1px solid ${T.cardBorder}`, background: T.pillBg }}>
            <span style={{ flex: "1 1 240px", fontSize: 12.5, color: T.textSecondary, lineHeight: 1.45 }}>This scenario has {1 + (ownSheet.alts || []).length} sheet{(ownSheet.alts || []).length ? "s" : ""} of its own from Rate &amp; Points. Bring {(ownSheet.alts || []).length ? "them" : "it"} in and every scenario on this file can pull {(ownSheet.alts || []).length ? "them" : "it"}.</span>
            {btn("Bring into Pricing", bringIn, true)}
          </div>
        )}
      </div>
    </TabCard>

    <TabCard T={T} title="Add a sheet" style={card}>
      <div style={{ padding: narrow ? 12 : 16 }}>
        <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); const file = [...(e.dataTransfer?.files || [])][0]; if (file) readImage(file); }}
          style={{ border: `1.5px dashed ${drag ? T.blue : T.inputBorder}`, borderRadius: 12, padding: 10, background: drag ? `${T.blue}0d` : "transparent" }}>
          <textarea value={text} onChange={(e) => setText(e.target.value)} onPaste={onPaste} rows={3} aria-label="Paste the lender's rate table"
            placeholder="Copy the rate table on the lender's page and paste it here (Cmd+V). A screenshot works too: paste it or drop it here. One sheet for each down payment."
            style={{ width: "100%", boxSizing: "border-box", resize: "vertical", background: T.inputBg, border: `1px solid ${T.inputBorder}`, borderRadius: 10, padding: "8px 10px", color: T.text, fontSize: 13, fontFamily: FONT, outline: "none" }} />
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginTop: 8 }}>
            {btn("Read the pasted text", () => take(parsePricingText(text, { loan: 0 }), "text", textToKeep(text)), false, !text.trim())}
            {btn("Choose a screenshot", () => fileRef.current?.click())}
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" style={{ display: "none" }} onChange={(e) => { readImage(e.target.files?.[0]); e.target.value = ""; }} />
            {status.kind === "reading" && <span style={{ fontSize: 12.5, color: T.textSecondary }}>Reading the screenshot…</span>}
            {status.kind === "bad" && <span role="alert" style={{ fontSize: 12.5, color: T.red }}>{status.msg}</span>}
            {status.kind === "added" && <span role="status" style={{ fontSize: 12.5, color: T.green, fontWeight: 600 }}>{status.msg}</span>}
          </div>
        </div>
        <div style={{ display: "flex", gap: "8px 16px", alignItems: "center", flexWrap: "wrap", marginTop: 10, fontSize: 12.5, color: T.textSecondary, lineHeight: 1.5 }}>
          <span style={over}>Priced for</span>
          {f0 ? (<>
            <b style={{ color: T.text }}>{progWords(progKey(f0))}</b>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>price
              <input aria-label="Purchase price the sheet was priced on" type="text" inputMode="decimal" value={priceBox} onChange={(e) => { const r = liveComma(e); setPriceBox(r.text); restoreCaret(e.target, r.caret); }} placeholder={Math.round(f0.price).toLocaleString("en-US")} style={{ ...box, width: 104 }} />
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>no loan amount on the sheet? it is for
              <input aria-label="Down payment the sheet was priced for, in percent" type="text" inputMode="decimal" value={downBox} onChange={(e) => setDownBox(e.target.value)} placeholder={sc.now ? String(+sc.now.down.toFixed(2)) : "20"} style={{ ...box, width: 50 }} />% down
            </span>
          </>) : <span>Open a purchase scenario with a price: the kind of loan comes from it.</span>}
        </div>
        {f0 && <div style={{ fontSize: 12, color: T.textTertiary, marginTop: 6, lineHeight: 1.5 }}>The kind of loan is the open scenario's. For a sheet priced on a condo, an investment property or another term, open a scenario set up that way and add it there.</div>}
      </div>
    </TabCard>

    {(sheets.length > 0 || book) && (
      <TabCard T={T} title="Comp" style={card}>
        <div style={{ padding: narrow ? 12 : 16 }}>
          <div style={{ display: "flex", gap: "10px 18px", flexWrap: "wrap", alignItems: "center" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <UnitToggle T={T} pct={comp.mode === "pts"} label="Comp in dollars or points" pctTitle="Points of the loan"
                onChange={(isPct) => write({ comp: isPct ? { ...comp, mode: "pts", pts: compPoints(comp, sc.loan || 0) } : { ...comp, mode: "usd", usd: compDollars(comp, sc.loan || 0) } })} />
              {comp.mode === "pts"
                ? <CompBox T={T} value={comp.pts} decimals={3} width={70} suffix="pts" aria="Comp in points" onCommit={(v) => write({ comp: { ...comp, pts: v } })} />
                : <CompBox T={T} value={comp.usd} decimals={0} width={90} prefix="$" aria="Comp in dollars" onCommit={(v) => write({ comp: { ...comp, usd: v } })} />}
              {sc.loan > 0 && <span style={{ fontSize: 12, color: T.textTertiary }}>{comp.mode === "pts" ? `${money(cd)} on this scenario` : `${cp.toFixed(3)} pts on this scenario`}</span>}
            </span>
            <span role="group" aria-label="Who pays the comp" style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
              {chip(!byLender, "Add to the price", () => write({ comp: { ...comp, paidBy: "borrower" } }))}
              {chip(byLender, "Lender paid", () => write({ comp: { ...comp, paidBy: "lender" } }))}
            </span>
            <button type="button" onClick={() => saveComp(comp)} style={link}>Make this my usual comp</button>
          </div>
          <div style={{ fontSize: 12, color: T.textTertiary, marginTop: 8, lineHeight: 1.5 }}>
            {byLender ? "The lender pays the comp out of its price, so nothing is added: the client's price is the sheet's price." : "One comp for the file. It is added to every sheet's price before a scenario sees it."}
          </div>
        </div>
      </TabCard>
    )}

    {/* The statement reader for the open scenario's fees (Chris 2027-01-01): always here, on Costs only in contract. */}
    {feesEl}

    {groups.map((g) => {
      const dates = [...new Set(g.list.map((s) => s.asOf).filter(Boolean))];
      return (
        <TabCard key={g.k} T={T} title={`${progWords(progKey(g.f))}`} figure={narrow ? undefined : `${money(g.f.price)} price`} style={card}>
          <div style={{ padding: narrow ? 12 : 16 }}>
            {narrow && <div style={{ fontSize: 12.5, color: T.textSecondary, marginBottom: 6 }}>{money(g.f.price)} price</div>}
            {dates.length > 1 && <div style={{ marginBottom: 8, padding: "8px 10px", borderRadius: 10, background: `${T.orange}14`, color: T.orange, fontSize: 12, fontWeight: 600, lineHeight: 1.45 }}>These sheets are from different days ({dates.map(usDate).join(", ")}). Reprice the older ones before quoting them side by side.</div>}
            {g.list.map((s) => {
              const p = sheetPriced(s), lad = ladders.find((l) => l.id === s.id), par = lad ? parRung(lad.rungs) : null;
              const open = openId === s.id, used = usedId === s.id;
              const srcOpen = srcId === s.id && !!s.shot, src = shots[s.id] || {};
              const beside = open && srcOpen && boxW >= 980;
              const checked = open ? checkRows(s.rows, { loan: s.sheetLoan, termYears: s.f.term || 30 }) : [];
              const esc = escrowAdj(s.escrow), escNow = escrowShift(esc, sc.now?.escrowed);
              const rows = open ? priceForBorrower(checked, { comp, loan: s.sheetLoan, keep: 0, offRates: true, adj: escNow }).rows : [];
              return (
                <div key={s.id} style={{ borderTop: `1px solid ${T.separator}`, padding: "10px 0" }}>
                  <div style={{ display: "flex", gap: "4px 12px", alignItems: "baseline", flexWrap: "wrap" }}>
                    <b style={{ color: T.text, fontSize: 15, minWidth: 92 }}>{downLabel(p.down)}</b>
                    <span style={{ color: T.textSecondary, fontSize: 12.5, flex: "1 1 240px", minWidth: 0, lineHeight: 1.5 }}>
                      {money(s.sheetLoan)} loan{p.cls ? ` · ${p.cls}` : ""}{s.lender ? ` · ${s.lender}` : ""}{s.product ? ` · ${s.product}` : ""}{s.asOf ? ` · priced ${usDate(s.asOf)}` : ""} · {s.rows.length} rates
                      {par ? <> · closest to no points: <b style={{ color: T.text }}>{par.rate.toFixed(3)}%</b> at {cost(par.pts)}</> : !compSettled(comp, s.sheetLoan) ? <span style={{ color: T.orange }}> · set the comp to price it</span> : null}
                      {used && <span style={{ color: T.green, fontWeight: 700 }}> · this scenario uses it</span>}
                    </span>
                    <span style={{ display: "inline-flex", gap: 14 }}>
                      {s.shot && canKeep && <button type="button" onClick={() => showSource(s)} aria-expanded={srcOpen} style={link}>{srcOpen ? "Hide" : "View"} {s.shot === "image" ? "screenshot" : "pasted text"}</button>}
                      <button type="button" onClick={() => setOpenId(open ? null : s.id)} aria-expanded={open} style={link}>{open ? "Hide rates" : "Show rates"}</button>
                      <button type="button" onClick={() => write({ sheets: sheets.filter((x) => x.id !== s.id) })} style={{ ...link, color: T.textTertiary }}>Remove</button>
                    </span>
                  </div>
                  {/* The escrow add-on (Chris 2026-12-23): a lender that prices a loan
                      worse when the borrower pays tax and insurance themselves. */}
                  <div style={{ display: "flex", gap: "6px 10px", alignItems: "center", flexWrap: "wrap", marginTop: 8, fontSize: 12.5, color: T.textSecondary }}>
                    <span style={over}>No escrows</span>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>adds
                      <CompBox T={T} value={esc ? esc.pts : 0} decimals={3} width={64} suffix="pts" aria={`Points this lender adds when tax and insurance are not in the payment, ${downLabel(p.down)} sheet`} onCommit={(v) => setEscrow(s.id, { pts: v, basis: esc?.basis || "waived" })} />
                    </span>
                    {esc && (<>
                      <span>this sheet was priced</span>
                      <span role="group" aria-label="What the sheet's prices were quoted for" style={{ display: "inline-flex", gap: 6, flexWrap: "wrap" }}>
                        {chip(esc.basis === "waived", "Without escrows", () => setEscrow(s.id, { ...esc, basis: "waived" }))}
                        {chip(esc.basis === "escrowed", "With escrows", () => setEscrow(s.id, { ...esc, basis: "escrowed" }))}
                      </span>
                      <span style={{ flex: "1 1 220px", minWidth: 0, color: T.textTertiary, fontSize: 12, lineHeight: 1.45 }}>
                        {sc.now ? (sc.now.escrowed
                          ? `This scenario has tax and insurance in the payment, so ${esc.basis === "waived" ? `${esc.pts.toFixed(3)} comes off the sheet's price` : "it pays the sheet's price"}.`
                          : `This scenario pays tax or insurance outside the payment, so ${esc.basis === "waived" ? "it pays the sheet's price" : `${esc.pts.toFixed(3)} is added to the sheet's price`}.`) : "Each scenario is priced for its own Tax and Insurance switches."}
                      </span>
                    </>)}
                    {!esc && <span style={{ color: T.textTertiary, fontSize: 12 }}>Leave at 0 when the lender prices it the same either way.</span>}
                  </div>
                  <div style={beside ? { display: "grid", gridTemplateColumns: "minmax(0, 1fr) minmax(0, 1fr)", gap: 16, alignItems: "start" } : undefined}>
                  {srcOpen && (
                    <div style={{ marginTop: 8, order: 2, minWidth: 0 }}>
                      <div style={{ ...over, padding: "5px 0", borderBottom: `1px solid ${T.separator}`, marginBottom: 8 }}>{s.shot === "image" ? "The lender's screenshot" : "The text that was pasted"}</div>
                      {src.st === "loading" && <div style={{ fontSize: 12.5, color: T.textTertiary }}>Getting it...</div>}
                      {src.st === "none" && <div style={{ fontSize: 12.5, color: T.textTertiary }}>Nothing was kept for this sheet. Add it again to keep its {s.shot === "image" ? "screenshot" : "text"}.</div>}
                      {src.st === "error" && <div style={{ fontSize: 12.5, color: T.red }}>Couldn't get it. Close this and try again.</div>}
                      {src.shot?.kind === "image" && (
                        <button type="button" onClick={() => fullSize(src.shot)} title="Open full size in a new tab" style={{ display: "block", width: "100%", padding: 0, border: "none", background: "none", cursor: "zoom-in" }}>
                          <img src={`data:${src.shot.type};base64,${src.shot.data}`} alt={`The lender's rate sheet for ${downLabel(p.down)}`} style={{ display: "block", width: "100%", height: "auto", borderRadius: 10, border: `1px solid ${T.cardBorder}` }} />
                        </button>
                      )}
                      {src.shot?.kind === "text" && <pre style={{ margin: 0, padding: 10, borderRadius: 10, background: T.inputBg, border: `1px solid ${T.cardBorder}`, color: T.textSecondary, fontSize: 12, lineHeight: 1.5, fontFamily: FONT, whiteSpace: "pre-wrap", overflowWrap: "anywhere", maxHeight: 520, overflowY: "auto" }}>{src.shot.text}</pre>}
                    </div>
                  )}
                  {open && (
                    <div style={{ overflowX: "auto", marginTop: 8, order: 1, minWidth: 0 }}>
                      <table style={{ borderCollapse: "collapse", width: "100%", fontSize: 12.5 }}>
                        <thead><tr>{["Rate", "Lender final", byLender ? "Comp" : "+ Comp", escNow ? `Client pays (${escNow > 0 ? "+" : "−"}${Math.abs(escNow).toFixed(3)} escrow)` : "Client pays"].map((h, i) => (
                          <th key={h} style={{ textAlign: i === 0 ? "left" : "right", padding: "5px 8px", ...over, borderBottom: `1px solid ${T.separator}` }}>{h}</th>
                        ))}</tr></thead>
                        <tbody>{rows.map((r) => (
                          <tr key={r.rate}>
                            <td style={{ padding: "5px 8px", fontWeight: 700, color: T.text, borderBottom: `1px solid ${T.separator}` }}>{r.rate.toFixed(3)}%</td>
                            <td style={{ padding: "5px 8px", textAlign: "right", color: T.textSecondary, borderBottom: `1px solid ${T.separator}` }}>{pts3(r.final)}</td>
                            <td style={{ padding: "5px 8px", textAlign: "right", color: T.textSecondary, borderBottom: `1px solid ${T.separator}` }}>{byLender ? "in the price" : pts3(r.comp)}</td>
                            <td style={{ padding: "5px 8px", textAlign: "right", fontWeight: 700, color: r.pts < 0 ? T.green : T.text, borderBottom: `1px solid ${T.separator}`, whiteSpace: "nowrap" }}>{cost(r.pts)} <span style={{ fontWeight: 500, color: T.textTertiary }}>{r.pts < 0 ? `${money(Math.abs(r.pts) * s.sheetLoan / 100)} back` : money(r.pts * s.sheetLoan / 100)}</span></td>
                          </tr>
                        ))}</tbody>
                      </table>
                      {checked.some((r) => !r.ok) && <div style={{ marginTop: 6, fontSize: 12, color: T.red }}>Left out, didn't add up: {checked.filter((r) => !r.ok).map((r) => r.rate.toFixed(3)).join(", ")}.</div>}
                    </div>
                  )}
                  </div>
                </div>
              );
            })}
          </div>
        </TabCard>
      );
    })}
  </div>);
}
