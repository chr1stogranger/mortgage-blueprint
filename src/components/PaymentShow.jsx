import React, { useEffect, useRef } from "react";
import { amortPayment, simulatePayoff, spanText } from "../lib/payoffSim.js";
import { commaEdit, groupDigits } from "../lib/liveComma.js";
import { centsText, centsHtml } from "./Pennies.jsx";

/* ═══════════════════════════════════════════════════════════════
   MONTHLY PAYMENT: the card that opens the Overview (Chris 2026-12-04)
   Two views of the same payment, switched in the corner (the pick is the
   person's own, kept on the device as bp_pay_view):

     Today      a 270° arc of beads, one per piece of the payment, drawn by
                a spark; the total as rolling digits; a chip per piece.
     Over time  the same payment stretched across the life of the loan: how
                much of it pays the loan down in any year, a marker to drag,
                Play, and an Extra principal what-if (never saved, never
                changes the Blueprint's own figures).

   Every figure is handed in by CalculatorContent. The only math here is
   lib/payoffSim.js, and only for the Over time view.

   Light mode gets the light look, dark mode the night look (".dark").
   CSS is under ".bp-pay" in index.css. It draws itself with one animation
   loop that runs only while the card is on screen; prefers-reduced-motion
   gets the finished frame and no loop.
   ═══════════════════════════════════════════════════════════════ */

const NS = "http://www.w3.org/2000/svg";
const VIEW_KEY = "bp_pay_view";
const EXTRA_MAX = 5000;
let UID = 0;

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const seg = (p, a, b) => clamp((p - a) / (b - a));
const eo = (t) => 1 - Math.pow(1 - t, 3);
const eio = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const back = (t) => { const c = 2.2; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const money = (v) => "$" + Math.round(v || 0).toLocaleString("en-US");
const pt = (cx, cy, r, deg) => { const a = (deg - 90) * Math.PI / 180; return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; };
const arcD = (cx, cy, r, a0, a1) => {
  const [x0, y0] = pt(cx, cy, r, a0), [x1, y1] = pt(cx, cy, r, a1);
  return `M${x0.toFixed(2)} ${y0.toFixed(2)}A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
};
const svgEl = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
const put = (n, attrs) => { for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
const readView = () => { try { return localStorage.getItem(VIEW_KEY) === "time" ? "time" : "today"; } catch { return "today"; } };
const saveView = (v) => { try { localStorage.setItem(VIEW_KEY, v); } catch { /* private mode */ } };

const A0 = -135, SW = 270, NT = 60, MAX_PIECES = 8;

const template = (u) => `
<div class="ps-tog" data-r="tog" data-v="today">
  <span class="ps-thumb"></span>
  <button type="button" data-v="today" class="on"><svg viewBox="0 0 14 14"><path d="M2.5 11A5.6 5.6 0 1 1 11.5 11" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>Today</button>
  <button type="button" data-v="time"><svg viewBox="0 0 14 14"><path d="M1 11.5C5 11.5 8 9.5 13 2.5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>Over time</button>
</div>
<div class="ps-views">
  <div class="ps-view ps-today on" data-r="vToday">
    <div class="ps-aur"><i></i><i></i><i></i></div>
    <div class="ps-grid"></div>
    <div class="ps-tilt" data-r="tilt">
      <div class="ps-arcbox" data-r="arcBox">
        <svg data-r="arcSvg"></svg>
        <div class="ps-ctr" data-r="ctr"><span class="ps-over" data-r="over"></span><div class="ps-odo" data-r="num"></div><div class="ps-sub" data-r="sub"></div><div class="ps-sub2" data-r="sub2"></div></div>
      </div>
      <div class="ps-chips" data-r="chips"></div>
      <div class="ps-line" data-r="line"><span data-r="lineA"><b data-r="lineN"></b> of your first payment pays down the loan</span><span data-r="lineB" style="display:none"></span></div>
    </div>
  </div>
  <div class="ps-view ps-time" data-r="vTime">
    <div class="ps-thead">
      <div class="ps-tnum"><span class="ps-over" data-r="tOver">Monthly payment</span><div class="ps-num" data-r="tNum"></div></div>
      <button type="button" class="ps-play" data-r="play"><svg class="i-play" viewBox="0 0 12 12"><path d="M3 1.5v9l7.5-4.5z" fill="currentColor"/></svg><svg class="i-pause" viewBox="0 0 12 12"><path d="M2.5 1.5h2.6v9H2.5zM6.9 1.5h2.6v9H6.9z" fill="currentColor"/></svg><span data-r="playT">Play</span></button>
    </div>
    <div class="ps-tagrow"><div class="ps-tag" data-r="tag"><span class="ps-yr" data-r="tYr"></span><span><b data-r="tPrin"></b> <strong>to your loan</strong></span><span class="ps-dim"><span data-r="tInt"></span> interest</span><span class="ps-dim ps-owe">you owe <span data-r="tBal"></span></span></div></div>
    <svg class="ps-chart" data-r="tSvg" height="190" tabindex="0" role="slider" aria-label="Month" aria-valuemin="1" aria-valuemax="360" aria-valuenow="1">
      <defs>
        <linearGradient id="psP${u}" x1="0" y1="0" x2="0" y2="1"><stop class="ps-p0" offset="0"/><stop class="ps-p1" offset="1"/></linearGradient>
        <linearGradient id="psX${u}" x1="0" y1="0" x2="1" y2="0"><stop class="ps-x0" offset="0"/><stop class="ps-x1" offset="1"/></linearGradient>
        <linearGradient id="psI${u}" x1="0" y1="0" x2="0" y2="1"><stop class="ps-i0" offset="0"/><stop class="ps-i1" offset="1"/></linearGradient>
        <linearGradient id="psS${u}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".2"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
        <linearGradient id="psB${u}" x1="0" y1="0" x2="0" y2="1"><stop class="ps-beam" offset="0" stop-opacity="0"/><stop class="ps-beam" offset=".18" stop-opacity=".95"/><stop class="ps-beam" offset=".85" stop-opacity=".95"/><stop class="ps-beam" offset="1" stop-opacity="0"/></linearGradient>
        <pattern id="psH${u}" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect class="ps-hatch-bg" width="9" height="9"/><line class="ps-hatch-ln" x1="0" y1="0" x2="0" y2="9" stroke-width="1.5"/></pattern>
        <clipPath id="psR${u}"><rect data-r="clipR" y="8" height="152" rx="10"/></clipPath>
        <clipPath id="psW${u}"><rect data-r="wipeR" y="0" width="0" height="172"/></clipPath>
        <filter id="psF${u}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>
        <filter id="psG${u}" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="7"/></filter>
      </defs>
      <g data-r="grid"></g>
      <g clip-path="url(#psW${u})">
        <g clip-path="url(#psR${u})">
          <g data-r="others"></g>
          <rect class="ps-miR" data-r="miR"/>
          <rect data-r="intR" fill="url(#psI${u})"/>
          <text class="ps-year" data-r="year" y="134"></text>
          <path data-r="area" fill="url(#psP${u})"/>
          <path class="ps-extra" data-r="extraP" fill="url(#psX${u})"/>
          <g data-r="parts"></g>
          <path class="ps-ghost" data-r="ghost" fill="none" stroke-width="1.2" stroke-dasharray="3 5"/>
          <line class="ps-piline" data-r="piLine" stroke-width="1"/>
          <line class="ps-otherline" data-r="otherLine" stroke-width="1"/>
          <path class="ps-bloom" data-r="bloom" fill="none" stroke-width="7" filter="url(#psG${u})"/>
          <path class="ps-curve" data-r="curve" fill="none" stroke-width="2.2" stroke-linejoin="round"/>
          <path class="ps-shim" data-r="shim" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" filter="url(#psF${u})" pathLength="820"/>
          <rect data-r="hole" fill="url(#psH${u})"/>
          <rect class="ps-holeedge" data-r="holeEdge" width="2"/>
          <rect data-r="slice" y="8" width="56" height="152" fill="url(#psS${u})"/>
        </g>
        <g data-r="otherLs"></g>
        <text class="ps-tl ps-l-int" data-r="lInt">INTEREST</text>
        <text class="ps-tl ps-l-prin" data-r="lPrin" text-anchor="end">YOUR LOAN, PAID DOWN</text>
        <text class="ps-tl ps-l-free" data-r="lFree" text-anchor="middle"></text>
        <text class="ps-tl ps-l-free" data-r="lFree2" text-anchor="middle"></text>
        <g data-r="half"><circle class="ps-halfdot" data-r="halfDot" r="4" stroke-width="1.5"/><text class="ps-tl ps-l-half" data-r="halfT" text-anchor="end"></text></g>
      </g>
      <rect class="ps-edge" data-r="edge" y="2" width="3" height="164" rx="1.5"/>
      <g data-r="axis"></g>
      <text class="ps-tl ps-l-free" data-r="payT" y="180" text-anchor="middle"></text>
      <g data-r="scrub">
        <rect data-r="beam" y="0" width="1.5" height="168" fill="url(#psB${u})"/>
        <circle class="ps-dot2" data-r="dot2" r="2.5"/>
        <circle class="ps-burst" data-r="burst" r="6" fill="none" stroke-width="2"/>
        <circle class="ps-burst2" data-r="burst2" r="6" fill="none" stroke-width="1"/>
        <circle class="ps-pulse" data-r="pulse" r="6"/>
        <circle class="ps-dot" data-r="dot" r="5.5"/>
      </g>
    </svg>
    <div class="ps-xrow">
      <div>
        <span class="ps-over">Extra principal each month</span>
        <div class="ps-xin"><input type="range" data-r="extra" min="0" max="${EXTRA_MAX}" step="50" value="0" aria-label="Extra principal each month"><input type="text" inputmode="numeric" class="ps-xval" data-r="xVal" value="$0" aria-label="Extra principal amount"></div>
      </div>
      <div class="ps-xres" data-r="xRes">
        <div class="ps-idle">Slide to add a little to each payment and see what it saves. A what-if: it does not change your payment.</div>
        <div class="ps-won"><div class="ps-big"><b data-r="xSave"></b>less interest</div><div class="ps-sm">Paid off <b data-r="xSoon"></b> sooner, in <b data-r="xWhen"></b>.</div></div>
      </div>
    </div>
  </div>
</div>`;

function createShow(root) {
  const uid = ++UID;
  root.innerHTML = template(uid);
  const R = {};
  root.querySelectorAll("[data-r]").forEach((n) => { R[n.dataset.r] = n; });
  const STILL = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ── state ──
  let P = { pieces: [], total: 0, sub: "", sub2: "", label: "", loan: 0, rate: 0, months: 360, mi: null, other: 0, firstPay: null, timeOk: false, empty: true, dark: false };
  let W = 0, view = "today", extra = 0, alive = true, visible = false, raf = 0, last = 0, seenOnce = false;
  const intro = { today: { t0: 0, p: 0, dur: 2600 }, time: { t0: 0, p: 0, dur: 3200 } };
  const An = { vals: new Array(MAX_PIECES).fill(0), total: 0, loan: 0, other: 0, mi: 0, extra: 0 };
  const hov = { i: -1 };
  const G = { R: 118, cx: 280, cy: 166, k: 1 }; // arc geometry, set by layout()
  const fitS = { key: "", cap: 9, room: 0 }; // the fit's ceiling, see layout()

  // ── Today: build ──
  const arcSvg = R.arcSvg;
  const guide = svgEl("path", { class: "ps-guide", fill: "none", "stroke-width": 1, pathLength: 1, "stroke-dasharray": 1 }, arcSvg);
  const ticks = Array.from({ length: NT + 1 }, (_, i) => ({ a: A0 + SW * i / NT, big: i % 5 === 0, n: svgEl("line", { class: "ps-tick", "stroke-linecap": "round" }, arcSvg) }));
  const track = svgEl("path", { class: "ps-track", fill: "none", "stroke-width": 16, "stroke-linecap": "round" }, arcSvg);
  const segs = Array.from({ length: MAX_PIECES }, (_, i) => { const n = svgEl("path", { class: "ps-seg", fill: "none", "stroke-linecap": "round" }, arcSvg); n.addEventListener("mouseenter", () => { hov.i = i; kick(); }); n.addEventListener("mouseleave", () => { hov.i = -1; kick(); }); return n; });
  const glint = svgEl("path", { class: "ps-glint", fill: "none", stroke: "#fff", "stroke-width": 9, "stroke-linecap": "round", pathLength: 820 }, arcSvg);
  const gSp = svgEl("g", {}, arcSvg);
  const sparks = Array.from({ length: 60 }, () => ({ life: 0, n: svgEl("circle", { r: 1.5, opacity: 0 }, gSp) }));
  const emit = (x, y, vx, vy, c, life) => { const s = sparks.find((q) => q.life <= 0); if (s) { Object.assign(s, { x, y, vx, vy, life, max: life }); s.n.setAttribute("fill", c); } };
  const comet = svgEl("circle", { class: "ps-comet", r: 5.5 }, arcSvg);
  const chips = Array.from({ length: MAX_PIECES }, (_, i) => {
    const d = document.createElement("div"); d.className = "ps-chip"; d.style.display = "none";
    d.innerHTML = `<div class="ps-cl"><i></i><span></span><em></em></div><div class="ps-cv"></div><u><i></i></u><button type="button" class="ps-sw" role="switch"><b></b><span></span></button>`;
    // Tax and Insurance carry their own escrow switch (Chris 2026-12-05).
    d.querySelector(".ps-sw").addEventListener("click", (ev) => { ev.stopPropagation(); const pc = P.pieces[i]; if (pc && pc.toggle && !pc.toggle.locked && P.onToggle) P.onToggle(pc.k, !pc.toggle.on); });
    d.addEventListener("mouseenter", () => { hov.i = i; kick(); }); d.addEventListener("mouseleave", () => { hov.i = -1; kick(); });
    R.chips.appendChild(d);
    return { d, name: d.querySelector(".ps-cl span"), tag: d.querySelector("em"), val: d.querySelector(".ps-cv"), bar: d.querySelector("u i"), barBox: d.querySelector("u"), sw: d.querySelector(".ps-sw"), swT: d.querySelector(".ps-sw span") };
  });
  const arcS = { done: new Array(MAX_PIECES).fill(0), rolled: false, ranges: [], out: [], note: null, chipW: 132 };

  // The total as rolling digits: each digit is a strip of 0-9 twice, so the first roll goes a full turn.
  const odo = (() => {
    let cur = "", cols = [];
    const build = (text, start) => {
      R.num.innerHTML = ""; cols = []; let box = R.num;
      [...text].forEach((ch) => {
        if (ch === ".") { box = document.createElement("span"); box.className = "ps-cents"; R.num.appendChild(box); }
        const s = document.createElement("span");
        if (/\d/.test(ch)) { s.className = "ps-strip"; s.style.transition = "none"; s.innerHTML = Array.from({ length: 20 }, (_, i) => `<span>${i % 10}</span>`).join(""); s.style.transform = `translateY(${-(start ? 0 : 10 + +ch) * 1.14}em)`; cols.push(s); }
        else { s.className = "ps-ch"; s.textContent = ch; cols.push(null); }
        box.appendChild(s);
      });
      void R.num.offsetWidth;
    };
    const set = (text, color, roll) => {
      R.num.style.color = color || "";
      if (!roll && text === cur) return;
      if (roll || text.length !== cur.length || STILL) build(text, roll && !STILL);
      cur = text;
      [...text].forEach((ch, i) => { const s = cols[i]; if (!s) return; s.style.transition = STILL ? "none" : ""; s.style.transitionDelay = roll ? `${roll + i * 90}ms` : "0ms"; s.style.transform = `translateY(${-(10 + +ch) * 1.14}em)`; });
    };
    set.clear = () => { cur = ""; R.num.innerHTML = ""; };
    return set;
  })();

  const tiltS = { tx: 0, ty: 0, x: 0, y: 0, inside: false };
  const onMove = (ev) => { if (view !== "today" || ev.pointerType === "touch") return; const b = root.getBoundingClientRect(); tiltS.tx = (ev.clientX - b.left) / b.width - 0.5; tiltS.ty = (ev.clientY - b.top) / b.height - 0.5; tiltS.inside = true; };
  const onLeave = () => { tiltS.tx = 0; tiltS.ty = 0; tiltS.inside = false; };
  root.addEventListener("pointermove", onMove); root.addEventListener("pointerleave", onLeave);

  // ── Over time: build ──
  const T = { X0: 14, W: 500, YT: 8, H: 152, YB: 160 };
  let axis = [];
  const parts = Array.from({ length: 30 }, () => ({ u: Math.random(), v: Math.random(), s: 0.018 + Math.random() * 0.04, r: 0.6 + Math.random() * 1.2, ph: Math.random() * 6.28, n: svgEl("circle", { fill: "#fff" }, R.parts) }));
  // tax, insurance, HOA: a band each above the loan payment, in the colors Today uses
  const bands = Array.from({ length: 4 }, () => ({ r: svgEl("rect", { class: "ps-oband" }, R.others), t: svgEl("text", { class: "ps-tl ps-l-top" }, R.otherLs) }));
  let dragged = false, shownM = 1, month = 1, lastM = 360, autoRun = false, sliderKey = "";
  const lapse = { t0: 0, fwd: 0, hold: 1300, back: 1400, end: 360 };
  const nMonths = () => Math.max(12, Math.round(P.months || 360));
  const tX = (m) => T.X0 + (m - 1) / (nMonths() - 1) * T.W;
  const startLapse = (ms) => { lapse.t0 = performance.now(); lapse.fwd = ms * Math.max(0.6, lastM / nMonths()); lapse.end = lastM; month = 1; kick(); };
  const lapseAt = (now) => {
    if (!lapse.t0) return null;
    const t = now - lapse.t0, end = Math.min(lapse.end, lastM);
    if (t < lapse.fwd) return { m: 1 + (end - 1) * (0.5 - 0.5 * Math.cos(Math.PI * t / lapse.fwd)), ph: "run" };
    if (t < lapse.fwd + lapse.hold) return { m: end, ph: "hold", q: (t - lapse.fwd) / lapse.hold };
    if (t < lapse.fwd + lapse.hold + lapse.back) return { m: end - (end - 1) * eio((t - lapse.fwd - lapse.hold) / lapse.back), ph: "back" };
    lapse.t0 = 0; month = 1; return null;
  };
  const scrub = (ev) => {
    const box = R.tSvg.getBoundingClientRect(), x = ev.clientX - box.left;
    month = Math.min(lastM, Math.round(clamp((x - T.X0) / T.W) * (nMonths() - 1)) + 1); lapse.t0 = 0; autoRun = false;
    if (!dragged) { dragged = true; R.pulse.style.display = "none"; }
    kick();
  };
  R.tSvg.addEventListener("pointerdown", (ev) => { try { R.tSvg.setPointerCapture(ev.pointerId); } catch { /* fine */ } scrub(ev); });
  R.tSvg.addEventListener("pointermove", (ev) => { if (ev.buttons) scrub(ev); });
  // keyboard: a year per arrow, Home and End to the first and last payment
  R.tSvg.addEventListener("keydown", (ev) => {
    const cur = clamp(Math.round(shownM), 1, lastM); let next = null;
    if (ev.key === "ArrowRight" || ev.key === "ArrowUp") next = cur + 12; else if (ev.key === "ArrowLeft" || ev.key === "ArrowDown") next = cur - 12; else if (ev.key === "Home") next = 1; else if (ev.key === "End") next = lastM;
    if (next == null) return;
    ev.preventDefault(); month = clamp(next, 1, lastM); lapse.t0 = 0; autoRun = false;
    if (!dragged) { dragged = true; R.pulse.style.display = "none"; }
    kick();
  });
  R.play.addEventListener("click", () => { if (lapse.t0) { month = Math.round(shownM); lapse.t0 = 0; kick(); } else startLapse(11000); });
  const showExtra = () => { R.xVal.value = (extra ? "+" : "") + money(extra); R.xVal.classList.toggle("on", extra > 0); R.extra.style.setProperty("--f", Math.min(100, extra / EXTRA_MAX * 100) + "%"); R.xRes.classList.toggle("on", extra > 0); };
  R.extra.addEventListener("input", () => { extra = +R.extra.value || 0; showExtra(); kick(); });
  R.xVal.addEventListener("focus", () => { R.xVal.value = extra ? groupDigits(String(extra)) : ""; });
  R.xVal.addEventListener("input", () => { const ce = commaEdit(R.xVal.value, R.xVal.selectionStart ?? R.xVal.value.length); if (ce.text !== R.xVal.value) { R.xVal.value = ce.text; try { R.xVal.setSelectionRange(ce.caret, ce.caret); } catch { /* not focused */ } } extra = clamp(parseInt(R.xVal.value.replace(/[^\d]/g, ""), 10) || 0, 0, 99999); R.extra.value = Math.min(EXTRA_MAX, extra); R.extra.style.setProperty("--f", Math.min(100, extra / EXTRA_MAX * 100) + "%"); R.xRes.classList.toggle("on", extra > 0); kick(); });
  R.xVal.addEventListener("blur", showExtra);
  R.xVal.addEventListener("keydown", (ev) => { if (ev.key === "Enter") R.xVal.blur(); });

  // ── layout (everything is laid out from the measured width) ──
  function layout() {
    const w = Math.round(root.getBoundingClientRect().width);
    if (!w) return;
    // The mockup was drawn 560 wide: everything in Today scales from that.
    const kW = w < 470 ? clamp(w / 400, 0.6, 1) : clamp(w / 560, 0.8, 0.95);
    // A card held taller than its content (the column beside it is longer)
    // grows the dial to fill it instead of leaving blank space (Chris
    // 2026-12-06). It aims 8px short of the height it is given, so it never
    // becomes the thing that holds the row open: if the other column gets
    // shorter, this steps back down with it.
    let k = kW;
    if (P.fit && view === "today" && W) {
      const have = R.tilt.offsetHeight, room = Math.round(root.clientHeight) - 8, kCur = G.k || kW;
      const live = Math.max(4, (P.pieces || []).filter((q) => q.value >= 1).length);
      // The card's height is not a straight line in k: at some size the line
      // under the chips wraps and the card jumps 30px. Growing into the jump
      // and stepping back out of it, every frame, shook the whole page (a
      // refinance with tax and insurance paid outside, card about 700 to 720
      // wide; Chris 2026-12-09). So a size that had to be stepped back from is
      // a ceiling: the dial never grows past it again until the card's width,
      // its pieces or the room it is given really change.
      const key = w + "|" + live + "|" + (P.note ? 1 : 0);
      if (fitS.key !== key || room > fitS.room + 16) { fitS.key = key; fitS.cap = 9; fitS.room = room; }
      const kT = have > 40 && room > 40 ? clamp(kCur * room / have, kW, Math.max(kW, Math.min(1.4, fitS.cap, (w - 20) / 300, w < 470 ? 9 : (w + 8) / (102 * live + 1)))) : kW; // never so big the chips wrap to a second row
      k = Math.abs(kT - kCur) < 0.012 ? kCur : kT;
      if (k < kCur) { fitS.cap = k; fitS.room = room; }
    }
    if (w === W && Math.abs(k - (G.k || 0)) < 0.0005) return;
    W = w; root.classList.toggle("narrow", W < 470); root.classList.toggle("tiny", W < 290);
    // Today
    G.k = k; root.style.setProperty("--k", k.toFixed(3));
    G.R = Math.round(118 * k); G.cx = W / 2;
    // the arc sits as high as it can without running under the switch in the corner
    const Ro = G.R + 22 * k, room = W / 2 - 194;
    G.cy = Math.round(Math.max(G.R + 48 * k, room >= Ro ? 0 : room > 0 ? 40 + Math.sqrt(Ro * Ro - room * room) : Ro + 44));
    const h = Math.round(G.cy + G.R * 0.7072 + 15 * k);
    put(arcSvg, { width: W, height: h, viewBox: `0 0 ${W} ${h}` });
    R.ctr.style.top = (G.cy - 12 * k) + "px"; arcS.fs = 0; comet.setAttribute("r", 5.5 * k);
    const d = arcD(G.cx, G.cy, G.R, A0, A0 + SW);
    track.setAttribute("d", d); glint.setAttribute("d", d); glint.setAttribute("stroke-width", 9 * k);
    guide.setAttribute("d", arcD(G.cx, G.cy, G.R + 11 * k, A0, A0 + SW));
    ticks.forEach((t) => { const [x0, y0] = pt(G.cx, G.cy, G.R + 14 * k, t.a), [x1, y1] = pt(G.cx, G.cy, G.R + (t.big ? 21 : 18) * k, t.a); put(t.n, { x1: x0, y1: y0, x2: x1, y2: y1, "stroke-width": t.big ? 1.5 : 1 }); });
    // Over time
    T.W = W - 2 * T.X0;
    // the chart grows with the card so Over time is as tall as Today
    T.H = Math.round(152 * clamp(W / 560, 1, 1.4)); T.YB = T.YT + T.H;
    put(R.tSvg, { width: W, height: T.H + 38, viewBox: `0 0 ${W} ${T.H + 38}` });
    put(R.clipR, { x: T.X0, width: T.W, height: T.H }); put(R.wipeR, { x: T.X0, height: T.H + 20 });
    put(R.year, { y: T.YB - 26 }); put(R.edge, { height: T.H + 12 }); put(R.beam, { height: T.H + 16 }); put(R.slice, { height: T.H }); put(R.payT, { y: T.YB + 20 });
    axisKey = "";
    drawAxis();
  }
  let axisKey = "";
  function drawAxis() {
    const n = nMonths(), yrs = n / 12, key = `${W}|${n}`;
    if (key === axisKey) return; axisKey = key;
    R.grid.innerHTML = ""; R.axis.innerHTML = "";
    const step = yrs > 20 ? 10 : yrs > 10 ? 5 : yrs > 5 ? 2 : 1, marks = [1];
    for (let y = step; y < yrs - step * 0.4; y += step) marks.push(y * 12);
    marks.push(n);
    marks.forEach((m) => svgEl("line", { class: "ps-gl", x1: tX(m), x2: tX(m), y1: T.YT - 6, y2: T.YB + 6, "stroke-opacity": 0.09 }, R.grid));
    [1, 2, 3].forEach((i) => svgEl("line", { class: "ps-gl", x1: T.X0, x2: T.X0 + T.W, y1: T.YB - i * T.H / 4, y2: T.YB - i * T.H / 4, "stroke-opacity": 0.07, "stroke-dasharray": "2 7" }, R.grid));
    svgEl("line", { class: "ps-gl", x1: T.X0, x2: T.X0 + T.W, y1: T.YB + 0.5, y2: T.YB + 0.5, "stroke-opacity": 0.22 }, R.grid);
    axis = marks.map((m, i) => {
      const endL = i === marks.length - 1, anc = i === 0 ? "start" : endL ? "end" : "middle";
      const tx = svgEl("text", { class: "ps-ax", x: tX(m), y: T.YB + 20, "text-anchor": anc }, R.axis);
      tx.textContent = i === 0 ? "TODAY" : `YR ${Math.round(m / 12)}`;
      return { tx, end: endL, yr: Math.round(m / 12), x: anc === "end" ? tX(m) - 20 : anc === "start" ? tX(m) + 18 : tX(m) };
    });
  }

  // ── Today: draw ──
  function drawToday(p, now, dt) {
    const pcs = P.pieces, vals = pcs.map((_, i) => Math.max(0, An.vals[i])), tot = vals.reduce((x, y) => x + y, 0) || 1;
    const { cx, cy } = G, RR = G.R, sw = Math.max(10, 16 * G.k), cap = (sw / 2 / RR) * 57.3 + 1.2;
    track.setAttribute("stroke-width", sw); track.style.opacity = eo(seg(p, 0, 0.2));
    guide.setAttribute("stroke-dashoffset", 1 - eio(seg(p, 0, 0.34)));
    const hf = eio(seg(p, 0.1, 0.72)), head = A0 + SW * hf, running = p > 0.1 && p < 0.74;
    let a = A0, headC = pcs[0] ? pcs[0].color : "#fff"; arcS.ranges = [];
    for (let i = 0; i < MAX_PIECES; i++) {
      const s = segs[i], ch = chips[i], pc = pcs[i];
      if (!pc || P.empty) { s.setAttribute("d", ""); ch.d.style.display = "none"; continue; }
      const span = vals[i] / tot * SW; let s0 = a + cap, s1 = a + span - cap; const mid = a + span / 2;
      arcS.ranges[i] = [a, a + span]; if (head >= a && span > 1) headC = pc.color; a += span;
      if (s1 <= s0) { s0 = mid - 0.01; s1 = mid + 0.01; }
      const end = Math.min(s1, head - cap * (1 - seg(p, 0.6, 0.72))), shown = !(span < 1.2 || end <= s0 - 0.02);
      // a piece paid outside the mortgage springs out of the ring and thins
      const outT = pc.separate ? 1 : 0, o0 = arcS.out[i] == null ? outT : arcS.out[i];
      const out = arcS.out[i] = STILL || Math.abs(outT - o0) < 0.004 ? outT : o0 + (outT - o0) * Math.min(1, dt / 130);
      s.setAttribute("d", shown ? arcD(cx, cy, RR + out * sw * 1.05, s0, Math.max(end, s0 + 0.02)) : "");
      s.setAttribute("stroke", pc.color);
      s.style.filter = P.dark ? `drop-shadow(0 0 7px ${pc.color})` : `drop-shadow(0 5px 7px ${pc.color}77)`;
      // a bead springs as the spark finishes it
      if (shown && end >= s1 - 0.01 && !arcS.done[i] && p > 0 && p < 1) {
        arcS.done[i] = now; const [bx, by] = pt(cx, cy, RR, s1);
        for (let j = 0; j < 9; j++) { const an = Math.random() * 6.28, sp = 40 + Math.random() * 110; emit(bx, by, Math.cos(an) * sp, Math.sin(an) * sp, pc.color, 500 + Math.random() * 500); }
      }
      const since = arcS.done[i] ? now - arcS.done[i] : 1e6, pop = since < 900 ? 8 * Math.exp(-since / 190) * Math.cos(since / 62) : 0;
      s.style.opacity = hov.i >= 0 && hov.i !== i ? 0.2 : 1; s.setAttribute("stroke-width", Math.max(5, sw * (1 - 0.52 * out) + (pop + (hov.i === i ? 6 : 0)) * G.k));
      const ce = back(seg(p, 0.6 + i * 0.04, Math.min(1, 0.84 + i * 0.04))), on = hov.i === i; // every chip lands by the end, a fifth one included
      ch.d.style.display = vals[i] < 1 && pc.value < 1 ? "none" : ""; ch.d.style.opacity = clamp(ce * 1.4);
      ch.d.style.transform = `translateY(${(1 - ce) * 18 - (on ? 4 : 0)}px) scale(${on ? 1.05 : 1})`;
      ch.d.classList.toggle("on", on); ch.d.style.setProperty("--cc", pc.color);
      ch.name.textContent = pc.label; const tg = pc.toggle || null; ch.tag.textContent = pc.separate && !tg ? "you pay" : ""; ch.d.classList.toggle("self", !!pc.separate);
      // a piece with a switch shows it in place of its share bar
      ch.sw.style.display = tg ? "" : "none"; ch.barBox.style.display = tg ? "none" : "";
      if (tg) { ch.sw.setAttribute("aria-checked", tg.on ? "true" : "false"); ch.sw.classList.toggle("lock", !!tg.locked); ch.swT.textContent = tg.on ? (arcS.chipW < 104 ? "included" : "in payment") : "I pay it"; ch.sw.title = tg.locked || (tg.on ? `In your payment: the lender collects 1/12 of this bill each month and pays it for you (escrow). Switch off to pay it yourself.` : `You pay this bill yourself. Switch on to have the lender collect it with your payment (escrow).`); ch.sw.setAttribute("aria-label", `${pc.label} in the payment (escrow)`); } ch.val.innerHTML = centsHtml(vals[i]);
      ch.bar.style.width = (vals[i] / tot * 100 * clamp(ce)).toFixed(1) + "%";
    }
    // chips: one line when they fit (four always do), never more than two
    const nCh = pcs.filter((pc, i) => !(vals[i] < 1 && pc.value < 1)).length, per = W < 470 ? Math.max(4, Math.floor((W + 4) / 60)) : Math.max(4, Math.floor((W + 8) / (102 * G.k)));
    const cols = Math.max(1, nCh <= per ? nCh : Math.ceil(nCh / 2));
    if (arcS.cols !== cols) { arcS.cols = cols; R.chips.style.setProperty("--cols", cols); R.chips.dataset.cols = cols; }
    arcS.chipW = Math.min(132 * G.k, (W - (cols - 1) * 8 * G.k) / cols); // short switch words on a narrow chip
    R.chips.classList.toggle("tight", W < 470 && (W + 4) / cols < 80); // small type when a phone row is crowded
    // tick ring: drawn in behind the spark, then a slow wave keeps travelling it
    const wave = running ? hf : ((now / 5200) % 1.5) - 0.25, hr = hov.i >= 0 ? arcS.ranges[hov.i] : null;
    ticks.forEach((t, i) => {
      const f = i / NT, drawn = seg(p, 0.02 + f * 0.3, 0.08 + f * 0.3), lit = STILL ? 0 : Math.exp(-Math.pow((f - wave) / 0.045, 2)), inH = hr && t.a >= hr[0] && t.a <= hr[1];
      t.n.style.stroke = inH && pcs[hov.i] ? pcs[hov.i].color : "";
      t.n.style.opacity = drawn * (inH ? 1 : Math.min(1, (t.big ? 0.5 : 0.26) + lit * 0.75));
    });
    // the spark and what it throws off
    const [hx, hy] = pt(cx, cy, RR, head);
    put(comet, { cx: hx, cy: hy }); comet.style.opacity = p <= 0.1 || p >= 1 || P.empty ? 0 : 1 - seg(p, 0.7, 0.8);
    if (running && !STILL && !P.empty) for (let j = 0; j < 2; j++) {
      const an = (head - 90) * Math.PI / 180 - Math.PI / 2 + (Math.random() - 0.5) * 1.5, sp = 30 + Math.random() * 90;
      emit(hx, hy, Math.cos(an) * sp + (Math.random() - 0.5) * 30, Math.sin(an) * sp + (Math.random() - 0.5) * 30, Math.random() < 0.3 ? "#fff" : headC, 380 + Math.random() * 520);
    }
    for (const s of sparks) {
      if (s.life <= 0) continue;
      s.life -= dt; s.x += s.vx * dt / 1000; s.y += s.vy * dt / 1000; s.vy += 150 * dt / 1000; s.vx *= 0.985;
      const q = Math.max(0, s.life / s.max); put(s.n, { cx: s.x, cy: s.y, r: 0.5 + 1.9 * q, opacity: q });
    }
    glint.style.opacity = P.empty ? 0 : eo(seg(p, 0.8, 1));
    // centre
    const c = eo(seg(p, 0.12, 0.4)), H = hov.i >= 0 ? pcs[hov.i] : null;
    R.ctr.style.opacity = c; R.ctr.style.transform = `translate(-50%,-50%) translateZ(44px) scale(${0.9 + 0.1 * back(seg(p, 0.12, 0.5))})`;
    // the total never runs into the arc: a long figure ($12,165 on a phone) steps the type down to fit inside the ring
    const HEAD = P.head != null ? P.head : P.total;
    const ems = [...money(HEAD)].reduce((x, ch) => x + (ch === "," ? 0.3 : 0.6), 0) + 0.95, fs = Math.round(Math.min(54 * G.k, (2 * (RR - sw / 2) * 0.86 - 6) / ems));
    if (arcS.fs !== fs) { arcS.fs = fs; R.num.style.fontSize = fs + "px"; }
    R.over.textContent = H ? H.label : (P.label || "Monthly payment");
    if (P.empty) { odo.clear(); R.num.textContent = "--"; arcS.rolled = false; }
    else if (p > 0 && !arcS.rolled) { arcS.rolled = true; odo(centsText(HEAD), "", STILL ? 0 : 60); }
    else if (arcS.rolled) odo(centsText(H ? H.value : HEAD), H ? H.color : "");
    R.sub.textContent = H ? (H.separate ? "you pay this yourself" : (H.value / (HEAD || 1) * 100).toFixed(0) + "% of the payment") : P.sub;
    R.sub2.textContent = H ? "" : W < 470 ? (P.sub2 || "").replace(" · ", "\n") : (P.sub2 || ""); // a phone stacks the two, clear of the beads
    const prin = pcs.find((q) => q.k === "prin");
    R.line.style.opacity = eo(seg(p, 0.85, 1)); R.line.style.display = !P.empty && prin && prin.value > 0 ? "" : "none";
    R.lineN.innerHTML = centsHtml(prin ? prin.value : 0);
    if (arcS.note !== (P.note || "")) { arcS.note = P.note || ""; R.lineA.style.display = arcS.note ? "none" : ""; R.lineB.textContent = arcS.note; R.lineB.style.display = arcS.note ? "" : "none"; }
    // tilt
    const idle = tiltS.inside || STILL ? 0 : 1;
    tiltS.x += (tiltS.tx - tiltS.x) * 0.09; tiltS.y += (tiltS.ty - tiltS.y) * 0.09;
    const ry = tiltS.x * 11 + idle * Math.sin(now / 1900) * 1.4, rx = -tiltS.y * 8 + idle * Math.cos(now / 2300) * 1.1;
    R.tilt.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
  }

  // ── Over time: draw ──
  function drawTime(p, now, dt) {
    const N = nMonths(), X1 = T.X0 + T.W, { YT, YB, H } = T;
    const e = Math.max(0, An.extra), has = e > 1, loan = An.loan, pi = amortPayment(loan, P.rate, N);
    const mi = P.mi && P.mi.monthly > 0 ? { ...P.mi, monthly: An.mi, value: P.mi.value } : null;
    const tot = Math.max(1, pi + e + An.other + An.mi), sc = H / tot;
    R.tNum.innerHTML = centsHtml(An.total);
    R.tOver.innerHTML = has ? `${P.label || "Monthly payment"} <b>+ ${money(e)} extra</b>` : (P.label || "Monthly payment");
    R.vTime.toggleAttribute("data-x", has);
    const wipe = eio(seg(p, 0.06, 0.5)), g = back(seg(p, 0.46, 0.86)), g1 = clamp(g), on = eo(seg(p, 0.84, 1));
    R.grid.style.opacity = eo(seg(p, 0, 0.25)); R.axis.style.opacity = eo(seg(p, 0.05, 0.3));
    R.wipeR.setAttribute("width", T.W * wipe + 0.5);
    put(R.edge, { x: T.X0 + T.W * wipe - 1.5 }); R.edge.style.opacity = wipe > 0 && wipe < 1 ? 1 : 0;
    const L = simulatePayoff({ loan, ratePct: P.rate, months: N, extra: e, mi }); lastM = L.last;
    const pay = pi + e, p1 = L.prin[1] || 0, lastFull = Math.max(1, L.last - 1);
    const early = N - L.payoff, xEnd = early > 0.4 ? tX(clamp(L.payoff, 1, N)) : X1;
    const prinAt = (m) => L.prin[clamp(Math.round(m), 1, lastFull)];
    const yOf = (pr) => YB - clamp(p1 + (pr - p1) * g, 0, pay * 0.998) * sc;
    const yPI = YB - pay * sc, yOther = yPI - An.other * sc;
    put(R.intR, { x: T.X0, y: yPI, height: Math.max(0, YB - yPI), width: Math.max(0, xEnd - T.X0) });
    put(R.piLine, { x1: T.X0, x2: xEnd, y1: yPI, y2: yPI }); put(R.otherLine, { x1: T.X0, x2: X1, y1: yOther, y2: yOther });
    const os = (P.others || []).filter((o) => o.value > 0), oSum = os.reduce((x, o) => x + o.value, 0) || 1; let oy = yPI;
    bands.forEach((b, i) => {
      const o = os[i], h = o ? (yPI - yOther) * o.value / oSum : 0; oy -= h;
      put(b.r, { x: T.X0, width: T.W, y: oy, height: Math.max(0, h), fill: o ? o.color : "none" });
      b.t.textContent = o ? o.label.toUpperCase() : ""; put(b.t, { x: T.X0 + 10, y: oy + h / 2 + 3 }); b.t.style.opacity = h > 11 ? 1 : 0;
    });
    const miEndX = L.miLast > 0 ? (L.miLast >= L.last && early > 0.4 ? xEnd : tX(Math.min(N, L.miLast + 0.5))) : T.X0;
    put(R.miR, { x: T.X0, width: Math.max(0, miEndX - T.X0) * g1, y: YT - 2, height: Math.max(0, yOther - YT + 2) });
    let top = "", low = "", ghost = "";
    const add = (x, pr) => { const y = yOf(pr); top += (top ? "L" : "M") + `${x.toFixed(1)} ${y.toFixed(1)}`; low = `L${x.toFixed(1)} ${Math.min(YB, y + e * sc).toFixed(1)}` + low; };
    const step = Math.max(1, Math.round(N / 60));
    for (let m = 1; m < L.last; m += step) add(tX(m), L.prin[m]);
    add(xEnd, L.prin[lastFull]);
    if (loan > 0) {
      const r = P.rate / 1200, Gn = Math.pow(1 + r, N), share = (m) => (r > 0 ? Math.pow(1 + r, m - 1) / Gn : 1 / N * 0 + 1);
      for (let m = 1; m <= N; m = m === N ? N + 1 : Math.min(N, m + step)) ghost += (ghost ? "L" : "M") + `${tX(m).toFixed(1)} ${(YB - pi * (share(1) + (share(m) - share(1)) * g1) * sc).toFixed(1)}`;
    }
    R.area.setAttribute("d", `${top}L${xEnd.toFixed(1)} ${YB}L${T.X0} ${YB}Z`);
    R.extraP.setAttribute("d", has ? `${top}${low}Z` : "");
    R.curve.setAttribute("d", top); R.bloom.setAttribute("d", top);
    R.shim.setAttribute("d", top); R.shim.style.opacity = STILL ? 0 : on * 0.9;
    R.ghost.setAttribute("d", ghost); R.ghost.style.opacity = seg(e, 0, 60) * 0.55 * on;
    // the years with no payment
    const hw = Math.max(0, X1 - xEnd), showHole = early > 0.4 ? g1 : 0;
    for (const n of [R.hole, R.holeEdge]) { put(n, { x: xEnd, y: yPI, height: Math.max(0, YB - yPI) }); n.style.opacity = showHole; }
    R.hole.setAttribute("width", hw);
    const mid = (yPI + YB) / 2, y0 = P.firstPay instanceof Date && !isNaN(P.firstPay) ? P.firstPay : new Date(), yBase = y0.getFullYear(), mBase = y0.getMonth();
    const yearOf = (m) => yBase + Math.floor((mBase + m - 1) / 12);
    R.lFree.textContent = hw > 124 ? "NO PAYMENT" : ""; R.lFree2.textContent = hw > 124 ? spanText(early).toUpperCase() + " EARLY" : "";
    put(R.lFree, { x: xEnd + hw / 2, y: mid - 3 }); put(R.lFree2, { x: xEnd + hw / 2, y: mid + 11 }); R.lFree.style.opacity = showHole; R.lFree2.style.opacity = showHole;
    const payX = clamp(xEnd, T.X0 + 46, X1 - 46);
    put(R.payT, { x: payX }); R.payT.textContent = `PAID OFF ${yearOf(L.last)}`; R.payT.style.opacity = showHole * on;
    axis.forEach((a) => { a.tx.style.opacity = showHole && Math.abs(a.x - payX) < 78 ? 0 : 1; if (a.end) a.tx.textContent = early > 0.4 || W < 400 ? `YR ${a.yr}` : `YR ${a.yr} · PAID OFF`; });
    // band labels
    put(R.lInt, { x: T.X0 + 10, y: yPI + 15 });
    put(R.lPrin, { x: Math.min(X1 - 12, xEnd - 12), y: YB - 10 }); R.lPrin.style.opacity = seg(g, 0.7, 1) * (xEnd - T.X0 > 260 ? 1 : 0);
    let half = 0; for (let m = 1; m < L.last; m++) if (L.prin[m] >= pay / 2) { half = m; break; }
    R.half.style.opacity = half ? on : 0;
    if (half) { const hy = yOf(L.prin[half]); put(R.halfDot, { cx: tX(half), cy: hy }); R.halfT.textContent = `HALF AND HALF · YR ${Math.ceil(half / 12)}`; put(R.halfT, { x: tX(half) - 10, y: hy - 9 }); R.halfT.style.opacity = tX(half) > 200 ? 1 : 0; }
    // marker
    if (autoRun && p >= 1) { autoRun = false; if (!dragged && !STILL) startLapse(5600); }
    const la = STILL ? null : lapseAt(now); let m;
    if (la) m = la.m;
    else { const tgt = Math.min(month, L.last); shownM = STILL ? tgt : shownM + (tgt - shownM) * 0.3; if (Math.abs(tgt - shownM) < 0.5) shownM = tgt; m = shownM; }
    shownM = m; const mi2 = clamp(Math.round(m), 1, L.last), x = Math.min(tX(m), xEnd), y = yOf(prinAt(m));
    R.scrub.style.opacity = on; R.tag.style.opacity = on;
    put(R.beam, { x: x - 0.75 }); put(R.slice, { x: x - 28 }); R.slice.style.opacity = on;
    put(R.dot, { cx: x, cy: y }); put(R.pulse, { cx: x, cy: y }); put(R.dot2, { cx: x, cy: yPI });
    R.pulse.style.visibility = la || STILL ? "hidden" : "";
    const hold = la && la.ph === "hold" ? la.q : -1;
    put(R.burst, { cx: x, cy: y, r: 6 + 54 * eo(Math.max(0, hold)) }); R.burst.style.opacity = hold < 0 ? 0 : 1 - hold;
    put(R.burst2, { cx: x, cy: y, r: 6 + 30 * eo(clamp(hold * 1.6 - 0.25)) }); R.burst2.style.opacity = hold < 0.16 ? 0 : clamp(1.2 - hold * 1.6);
    R.year.textContent = yearOf(mi2); put(R.year, { x: T.X0 + 6 }); R.year.style.opacity = on * (la ? 0.2 : 0.11);
    R.tYr.textContent = mi2 === 1 ? "TODAY" : mi2 === L.last ? (hold >= 0 ? "PAID OFF" : "LAST ONE") : `YEAR ${Math.ceil(mi2 / 12)}`;
    if (sliderKey !== `${mi2}|${L.last}`) { sliderKey = `${mi2}|${L.last}`; put(R.tSvg, { "aria-valuenow": mi2, "aria-valuemax": L.last, "aria-valuetext": `Month ${mi2} of ${L.last}, year ${Math.ceil(mi2 / 12)}` }); }
    R.tPrin.textContent = money(L.prin[mi2]); R.tInt.textContent = money(L.intr[mi2]); R.tBal.textContent = money(L.bal[mi2]);
    const w = R.tag.offsetWidth || 300;
    R.tag.style.transform = `translateX(${clamp(x - w / 2, 0, Math.max(0, W - w))}px) translateY(${(1 - on) * 8}px)`;
    if (la) R.play.setAttribute("data-run", ""); else R.play.removeAttribute("data-run");
    R.playT.textContent = la ? "Pause" : `Play ${Math.ceil(L.payoff / 12)} years`;
    // lights drifting through the blue
    for (const q of parts) {
      if (!STILL) { q.u += q.s * dt / 1000; if (q.u > 1) { q.u -= 1; q.v = Math.random(); } }
      const px = T.X0 + q.u * (xEnd - T.X0), yt = yOf(prinAt(1 + (px - T.X0) / T.W * (N - 1))) + e * sc;
      put(q.n, { cx: px, cy: YB - 2 - q.v * Math.max(0, YB - yt - 5), r: q.r });
      q.n.style.opacity = STILL ? 0 : Math.sin(Math.PI * q.u) * (0.25 + 0.45 * (0.5 + 0.5 * Math.sin(now / 500 + q.ph))) * on;
    }
    // what the extra buys
    const base = extra > 0 ? simulatePayoff({ loan, ratePct: P.rate, months: N, mi }) : L;
    R.xSave.textContent = money(Math.max(0, base.totInt - L.totInt)); R.xSoon.textContent = spanText(early); R.xWhen.textContent = spanText(L.payoff);
  }

  // ── loop ──
  function frame(now) {
    const dt = Math.min(64, now - last || 16); last = now;
    layout();
    if (!W) return;
    const k = 1 - Math.exp(-dt / 150);
    for (const o of ["today", "time"]) { const I = intro[o]; I.p = STILL ? (I.t0 ? 1 : 0) : I.t0 ? clamp((now - I.t0) / I.dur) : 0; }
    const I = intro[view], go = STILL || (I.t0 && now - I.t0 > 250), slow = !STILL && I.t0 && now - I.t0 < 1500, kk = STILL ? 1 : slow ? k * 0.55 : k;
    const ease = (cur, tgt) => { if (!go) return cur; const v = cur + (tgt - cur) * kk; return Math.abs(tgt - v) < 0.5 ? tgt : v; };
    for (let i = 0; i < MAX_PIECES; i++) An.vals[i] = ease(An.vals[i], P.pieces[i] ? P.pieces[i].value : 0);
    An.total = ease(An.total, P.total); An.loan = ease(An.loan, P.loan); An.other = ease(An.other, P.other); An.mi = ease(An.mi, P.mi ? P.mi.monthly : 0); An.extra = ease(An.extra, extra);
    if (view === "today") drawToday(intro.today.p, now, dt); else drawTime(intro.time.p, now, dt);
  }
  const loop = (now) => { raf = 0; if (!alive || !visible) return; frame(now); raf = requestAnimationFrame(loop); };
  // Reduced motion draws on demand; otherwise make sure the loop is going.
  function kick() { if (!alive) return; if (STILL) { const n = performance.now(); frame(n); frame(n + 16); } else if (visible && !raf) raf = requestAnimationFrame(loop); }

  function play(o, wait = 0) {
    intro[o].t0 = performance.now() + wait;
    An.vals.fill(0); An.total = 0; An.loan = 0; An.other = 0; An.mi = 0; An.extra = 0;
    if (o === "time") { month = 1; shownM = 1; lapse.t0 = 0; autoRun = true; }
    if (o === "today") { arcS.done.fill(0); arcS.rolled = false; sparks.forEach((s) => { s.life = 0; s.n.setAttribute("opacity", 0); }); odo.clear(); }
    kick();
  }
  function setView(v, from, quiet) {
    if (v === "time" && !P.timeOk) v = "today";
    const db = root.getBoundingClientRect(), ob = (from || R.tog).getBoundingClientRect();
    R.vTime.style.setProperty("--ox", (ob.left + ob.width / 2 - db.left) + "px"); R.vTime.style.setProperty("--oy", (ob.top + ob.height / 2 - db.top) + "px");
    view = v; R.tog.dataset.v = v;
    R.tog.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.v === v));
    R.vToday.classList.toggle("on", v === "today"); R.vTime.classList.toggle("on", v === "time");
    if (!quiet) { saveView(v); play(v, v === "today" ? 320 : 250); }
  }
  R.tog.querySelectorAll("button").forEach((b) => b.addEventListener("click", () => { if (b.dataset.v !== view) setView(b.dataset.v); }));

  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => kick()) : null;
  if (ro) ro.observe(root);
  const io = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver((es) => {
    visible = es.some((x) => x.isIntersecting);
    if (visible && !seenOnce) { seenOnce = true; play(view); }
    kick();
  }, { threshold: 0.15 }) : null;
  if (io) io.observe(root); else { visible = true; seenOnce = true; }
  showExtra();

  return {
    set(next) {
      const wasOk = P.timeOk;
      P = next;
      root.classList.toggle("dark", !!P.dark);
      R.tog.style.display = P.timeOk ? "" : "none";
      if (!seenOnce && !wasOk && P.timeOk && readView() === "time") setView("time", null, true);
      if (view === "time" && !P.timeOk) setView("today", null, true);
      axisKey === "" || drawAxis();
      if (!io && !intro[view].t0) play(view);
      kick();
    },
    destroy() {
      alive = false; if (raf) cancelAnimationFrame(raf);
      if (ro) ro.disconnect(); if (io) io.disconnect();
      root.removeEventListener("pointermove", onMove); root.removeEventListener("pointerleave", onLeave);
      root.innerHTML = "";
    },
  };
}

/**
 * pieces   [{ k, label, value, color, separate }] in ring order (at most 8)
 * total    the headline figure (everything paid each month)
 * sub      the line under the total (product and rate); sub2 a second quiet line (APR, mortgage-only figure)
 * loan / rate / months   the amortizing first mortgage, for Over time
 * mi       mortgage insurance rule for lib/payoffSim.js, or null
 * other    what is in the total besides principal, interest and mortgage insurance; others [{ label, value, color }] splits it into bands
 * timeOk   false hides Over time (interest-only, HELOC, buydown: anything the simple schedule would misstate)
 */
export default function PaymentShow(props) {
  const ref = useRef(null);
  const eng = useRef(null);
  useEffect(() => { eng.current = createShow(ref.current); return () => { eng.current.destroy(); eng.current = null; }; }, []);
  useEffect(() => { if (eng.current) eng.current.set({ ...props, pieces: (props.pieces || []).slice(0, MAX_PIECES) }); });
  return <div ref={ref} className="bp-pay" data-testid="payment-show" />;
}
