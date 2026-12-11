// California home insurance map (/home-insurance/california/), served as
// /seo/ins-map.js (an ES module, copied as-is by scripts/seo-data-pages.mjs).
//
// The page is pre-rendered for one ZIP (render.js calls formatIns() from this
// file, so the first paint and the live readout are the same words). In the
// browser this file makes the ZIP search live and draws the map:
//   - figures: /seo/ca-home-insurance.json (model.js insData; one row per ZIP,
//     from the Department of Insurance's ZIP report, src/data/caHomeInsurance.js)
//   - geometry: /seo/ins-map-geo.json (build-ins-map.mjs), already projected to
//     map units (100 m, y down), so this file draws SVG and handles the pointer.
// The verdict for each ZIP is worked out in model.js by src/lib/homeInsurance.js,
// the same rule the app uses, and arrives in the data: nothing here re-decides it.

// A row of the data: [county, avg, homes, coverage, per1k, hiPct, nonRenewed, firstAvg, verdict]
const COL = { county: 0, avg: 1, homes: 2, cov: 3, per1k: 4, hi: 5, nr: 6, first: 7, verdict: 8 };
export const VERDICT_KEYS = ["easy", "shop", "hard"];

export const MODES = [
  { id: "avg", chip: "Average premium", title: "Average premium", col: COL.avg, breaks: [1200, 1600, 2200, 3000], fmt: (v) => `$${v.toLocaleString("en-US")}` },
  { id: "hi", chip: "Wildfire risk", title: "Homes insurers rate high risk", col: COL.hi, breaks: [1, 10, 25, 50], fmt: (v) => `${v}%` },
  { id: "nr", chip: "Non-renewals", title: "Policies not renewed", col: COL.nr, breaks: [7, 9, 12, 16], fmt: (v) => `${Number(v).toFixed(1).replace(/\.0$/, "")}%` },
];
const FIRE = [
  { cls: 1, label: "Moderate" },
  { cls: 2, label: "High" },
  { cls: 3, label: "Very High" },
];
// FEMA flood zones (build-ins-flood.mjs), their own file: fetched the first
// time the layer is turned on.
const FLOOD = [
  { cls: 1, label: "Moderate (0.2% a year)" },
  { cls: 2, label: "High risk (A, AE)" },
  { cls: 3, label: "Coastal high risk (V, VE)" },
];
const MAX_K = 120;
const DRAG_PX = 5;

// The figures are a few years old: the page adds an assumed increase to guess
// at today's premium, and the visitor can change it. Same key and default as
// the app (src/lib/insUplift.js), so the docked panel and Blueprint agree.
export const UPLIFT_DEFAULT = 30;
const UPLIFT_MAX = 150;
const UPLIFT_KEY = "bp_ins_uplift";
const cleanUplift = (v) => {
  if (v === null || v === undefined || v === "") return UPLIFT_DEFAULT;
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(UPLIFT_MAX, Math.max(0, n)) : UPLIFT_DEFAULT;
};
const readUplift = () => { try { return cleanUplift(localStorage.getItem(UPLIFT_KEY)); } catch { return UPLIFT_DEFAULT; } };

const usd = (n) => `$${Math.round(n).toLocaleString("en-US")}`;
const countyLabel = (c) => (c === "San Francisco" ? "San Francisco" : `${c} County`);

/**
 * Display strings for one ZIP (pre-render and live readout share them).
 * @param {string} zip
 * @param {Array} r  a data row (see COL)
 * @param {{ year: number, nrYear: number, since: number, stateAvg: number, stateNr: number, verdicts: object }} meta
 * @param {number} [uplift]  percent assumed on top of the reported average, to guess at today
 */
export function formatIns(zip, r, meta, uplift = UPLIFT_DEFAULT) {
  const today = Math.round(r[COL.avg] * (1 + uplift / 100));
  const v = meta.verdicts[VERDICT_KEYS[r[COL.verdict]]];
  const trend = r[COL.first] > 0 ? Math.round((r[COL.avg] / r[COL.first] - 1) * 100) : null;
  const vsState = Math.round((r[COL.avg] / meta.stateAvg - 1) * 100);
  return {
    zip,
    where: `ZIP ${zip}, ${countyLabel(r[COL.county])}`,
    avg: usd(r[COL.avg]),
    monthly: usd(r[COL.avg] / 12),
    today: usd(today),
    monthlyToday: usd(today / 12),
    vsState: vsState === 0 ? "the California average" : `${Math.abs(vsState)}% ${vsState > 0 ? "above" : "below"} the California average`,
    homes: Number(r[COL.homes]).toLocaleString("en-US"),
    coverage: r[COL.cov] ? usd(r[COL.cov]) : "n/a",
    per1k: r[COL.per1k] ? `$${Number(r[COL.per1k]).toFixed(2)}` : "n/a",
    trend: trend == null ? "n/a" : `${trend >= 0 ? "+" : "−"}${Math.abs(trend)}%`,
    hi: `${r[COL.hi]}%`,
    nr: r[COL.nr] == null ? "n/a" : `${Number(r[COL.nr]).toFixed(1)}%`,
    nrState: `${meta.stateNr}% statewide`,
    verdict: v.label,
    verdictKey: VERDICT_KEYS[r[COL.verdict]],
    verdictText: v.text,
  };
}

export const bucketOf = (v, breaks) => {
  let i = 0;
  while (i < breaks.length && v >= breaks[i]) i++;
  return i;
};

const h = (tag, cls, text) => {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text != null) el.textContent = text;
  return el;
};

// ── the ZIP search and readout ──
function initForm(form, data, onPick) {
  const input = form.querySelector("[name=zip]");
  const list = form.querySelector("[data-ziplist]");
  const hint = form.querySelector("[data-ziphint]");
  const zips = Object.keys(data.zips).sort();
  const up = form.querySelector("[data-uplift]");
  let opts = [], active = -1;
  let uplift = readUplift(), shown = input.value;

  const show = (zip) => {
    const r = data.zips[zip];
    if (!r) return;
    shown = zip;
    const out = formatIns(zip, r, data, uplift);
    for (const el of form.querySelectorAll("[data-out]")) el.textContent = out[el.dataset.out] ?? "";
    form.querySelector("[data-verdict]")?.setAttribute("data-level", out.verdictKey);
    input.value = zip;
    if (hint) hint.textContent = countyLabel(r[COL.county]);
  };

  const close = () => { list.hidden = true; input.setAttribute("aria-expanded", "false"); active = -1; };
  const pick = (zip, from) => { close(); show(zip); onPick?.(zip, from); };
  const render = () => {
    list.replaceChildren();
    if (!opts.length) { list.append(h("li", "none", "No California ZIP with figures matches that.")); }
    opts.forEach((zip, i) => {
      const r = data.zips[zip];
      const li = h("li");
      li.id = `ins-opt-${zip}`;
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", i === active ? "true" : "false");
      li.append(document.createTextNode(zip), h("span", "sub", countyLabel(r[COL.county])), h("span", "pct", `${usd(r[COL.avg])}/yr`));
      li.addEventListener("mousedown", (e) => { e.preventDefault(); pick(zip, "search"); });
      list.append(li);
    });
    if (active >= 0) input.setAttribute("aria-activedescendant", `ins-opt-${opts[active]}`);
    else input.removeAttribute("aria-activedescendant");
    list.hidden = false;
    input.setAttribute("aria-expanded", "true");
  };
  input.addEventListener("input", () => {
    const q = input.value.trim().toLowerCase();
    if (!q) { close(); return; }
    opts = /^\d/.test(q)
      ? zips.filter((z) => z.startsWith(q.replace(/\D/g, "")))
      : zips.filter((z) => data.zips[z][COL.county].toLowerCase().startsWith(q.replace(/\s*county$/, "")));
    opts = opts.slice(0, 60);
    active = opts.length ? 0 : -1;
    render();
    if (/^\d{5}$/.test(q) && data.zips[q]) { show(q); onPick?.(q, "search"); }
  });
  input.addEventListener("keydown", (e) => {
    if (list.hidden) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!opts.length) return;
      active = (active + (e.key === "ArrowDown" ? 1 : -1) + opts.length) % opts.length;
      render();
      list.children[active]?.scrollIntoView({ block: "nearest" });
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (opts[active]) pick(opts[active], "search");
    } else if (e.key === "Escape") close();
  });
  input.addEventListener("focus", () => input.select());
  input.addEventListener("blur", () => setTimeout(close, 120));
  form.addEventListener("submit", (e) => { e.preventDefault(); if (opts[active]) pick(opts[active], "search"); });

  // The assumed increase: typed here, kept on the device, shared with the app.
  if (up) {
    up.value = String(uplift);
    if (uplift !== UPLIFT_DEFAULT) show(shown);
    const set = (v, tidy) => {
      uplift = cleanUplift(v);
      try { localStorage.setItem(UPLIFT_KEY, String(uplift)); } catch { /* private mode */ }
      if (tidy) up.value = String(uplift);
      show(shown);
    };
    up.addEventListener("input", () => { if (up.value !== "") set(up.value, false); });
    up.addEventListener("change", () => set(up.value, true));
    up.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); up.blur(); } });
    window.addEventListener("storage", (e) => { if (e.key === UPLIFT_KEY) { uplift = readUplift(); up.value = String(uplift); show(shown); } });
  }
  return { show };
}

// ── the map ──
async function initMap(el, data, { onPick }) {
  const res = await fetch(el.dataset.src);
  if (!res.ok) throw new Error(`ins map: ${res.status}`);
  const geo = await res.json();
  el.hidden = false;

  let mode = MODES[0];
  let fireOn = true; // the zones are the first thing people look for
  let floodOn = false;
  let floodState = "none"; // none | loading | ready | failed
  let selected = null;
  const year = data.year;

  const chips = h("div", "m-chips");
  const frame = h("div", "m-frame");
  const legend = h("div", "m-legend");
  el.append(chips, frame, legend);
  el.setAttribute("role", "group");
  el.setAttribute("aria-label", "Map of California ZIP codes shaded by home insurance figures. The ZIP search reaches the same figures by keyboard.");

  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("preserveAspectRatio", "xMidYMid meet");
  // Bottom to top: the shallows (a soft band off the coast), the land around
  // California, California, its ZIPs, lakes, the CAL FIRE zones, outlines, names.
  svg.innerHTML =
    `<path class="m-shore s2" d="${geo.land || ""}"/><path class="m-shore s1" d="${geo.land || ""}"/>` +
    `<path class="m-around" d="${geo.around || ""}"/>` +
    `<path class="m-base" d="${geo.land || ""}"/>` +
    `<g class="m-zips">${geo.zips.map((z) => `<path data-z="${z.z}" d="${z.d}"/>`).join("")}</g>` +
    `<g class="m-fire" hidden>${FIRE.map((f) => `<path class="f${f.cls}" d="${(geo.fire[f.cls] || []).join("")}"/>`).join("")}</g>` +
    `<defs>${FLOOD.map((x) => `<pattern id="m-hatch-w${x.cls}" class="m-hatch" patternUnits="userSpaceOnUse" patternTransform="rotate(45)" width="6" height="6"><rect class="hb w${x.cls}" width="6" height="6"/><rect class="hs w${x.cls}" width="2.6" height="6"/></pattern>`).join("")}</defs>` +
    `<g class="m-flood" hidden></g>` +
    `<path class="m-lakes" d="${geo.lakes || ""}"/>` +
    `<path class="m-coast" d="${geo.land || ""}"/>` +
    `<path class="m-hover"/><path class="m-sel-halo"/><path class="m-sel"/><g class="m-pin" hidden><circle class="p2"/><circle class="p1"/></g><g class="m-places"></g><g class="m-labels"></g>`;
  const floodG = svg.querySelector(".m-flood");
  const [zipG, fireG, hoverP, selP, selHaloP, labelsG, placesG] = [".m-zips", ".m-fire", ".m-hover", ".m-sel", ".m-sel-halo", ".m-labels", ".m-places"].map((s) => svg.querySelector(s));
  const pathOf = new Map([...zipG.children].map((p) => [p.dataset.z, p]));
  const tip = h("div", "m-tip");
  tip.hidden = true;
  const zoomBar = h("div", "m-zoom");
  const zoomBtn = (text, label, f) => {
    const b = h("button", null, text);
    b.type = "button";
    b.setAttribute("aria-label", label);
    b.addEventListener("click", () => (f ? flyTo(view.x, view.y, view.k * f) : flyTo(geo.width / 2, geo.height / 2, 1)));
    return b;
  };
  const homeBtn = zoomBtn("", "Show all of California", 0);
  homeBtn.className = "m-home";
  homeBtn.innerHTML = '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M2 6V2h4M10 2h4v4M14 10v4h-4M6 14H2v-4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  zoomBar.append(zoomBtn("+", "Zoom in", 2), zoomBtn("−", "Zoom out", 0.5), homeBtn);
  // The year, large: these are the newest figures California has published, not this year's.
  const stamp = h("div", "m-stamp");
  stamp.append(h("strong", null, `${year}`), h("span", null, "data"), h("small", null, "The most recent year California has published"));
  frame.append(svg, tip, zoomBar, stamp);

  // One control for what the ZIP shading shows, and a switch for the CAL FIRE
  // zones laid over it.
  const seg = h("div", "m-seg");
  seg.setAttribute("role", "group");
  seg.setAttribute("aria-label", "Shade ZIP codes by");
  const modeBtns = MODES.map((m) => {
    const b = h("button", "m-chip", m.chip);
    b.type = "button";
    b.addEventListener("click", () => { mode = m; paint(); });
    seg.append(b);
    return b;
  });
  const fireBtn = h("button", "m-chip m-firechip");
  fireBtn.type = "button";
  fireBtn.append(h("i"), document.createTextNode("CAL FIRE zones"));
  fireBtn.addEventListener("click", () => { fireOn = !fireOn; paint(); });
  const floodBtn = h("button", "m-chip m-firechip m-floodchip");
  floodBtn.type = "button";
  floodBtn.append(h("i"), document.createTextNode("FEMA flood zones"));
  floodBtn.addEventListener("click", () => { floodOn = !floodOn; if (floodOn) loadFlood(); paint(); });
  chips.append(seg, fireBtn, floodBtn);

  async function loadFlood() {
    if (floodState === "loading" || floodState === "ready" || !el.dataset.flood) return;
    floodState = "loading";
    try {
      const r = await fetch(el.dataset.flood);
      if (!r.ok) throw new Error(`flood map: ${r.status}`);
      const fg = await r.json();
      floodG.innerHTML = FLOOD.map((x) => `<path class="w${x.cls}" fill="url(#m-hatch-w${x.cls})" d="${(fg.flood[x.cls] || []).join("")}"/>`).join("");
      floodState = "ready";
    } catch {
      floodState = "failed";
    }
    paint();
  }

  function paint() {
    modeBtns.forEach((b, i) => b.setAttribute("aria-pressed", MODES[i] === mode ? "true" : "false"));
    fireBtn.setAttribute("aria-pressed", fireOn ? "true" : "false");
    fireG.toggleAttribute("hidden", !fireOn); // SVG elements have no .hidden property
    el.classList.toggle("fire-on", fireOn || floodOn); // quiets the ZIP shading so the zone colors read true
    floodBtn.setAttribute("aria-pressed", floodOn ? "true" : "false");
    floodG.toggleAttribute("hidden", !floodOn);
    for (const [z, p] of pathOf) {
      const r = data.zips[z];
      const v = r ? r[mode.col] : null;
      p.setAttribute("class", v == null ? "nd" : `q${bucketOf(v, mode.breaks)}`);
    }
    legend.replaceChildren(h("span", "m-legend-title", `${mode.title}, ${mode.id === "nr" ? data.nrYear : year}`));
    const b = mode.breaks;
    [...b, null].forEach((x, i) => {
      const text = i === 0 ? `under ${mode.fmt(x)}` : x == null ? `${mode.fmt(b[i - 1])}+` : `${mode.fmt(b[i - 1])} to ${mode.fmt(x)}`;
      const item = h("span", "m-key");
      item.append(h("i", `q${i}`), document.createTextNode(text));
      legend.append(item);
    });
    const nd = h("span", "m-key");
    nd.append(h("i", "nd"), document.createTextNode("too few homes to report"));
    legend.append(nd);
    if (fireOn) {
      legend.append(h("span", "m-legend-title m-legend-fire", "CAL FIRE hazard zone"));
      for (const f of FIRE) {
        const item = h("span", "m-key");
        item.append(h("i", `f${f.cls}`), document.createTextNode(f.label));
        legend.append(item);
      }
    }
    if (floodOn) {
      legend.append(h("span", "m-legend-title m-legend-fire", "FEMA flood zone"));
      if (floodState === "failed") legend.append(h("span", "m-key", "The flood zones did not load. Try again later."));
      else if (floodState !== "ready") legend.append(h("span", "m-key", "Loading the flood zones..."));
      else for (const x of FLOOD) {
        const item = h("span", "m-key");
        item.append(h("i", `w${x.cls}`), document.createTextNode(x.label));
        legend.append(item);
      }
      if (floodState === "ready") legend.append(h("span", "m-legend-note", "Most mortgages require flood insurance in A and V zones. Check the address on FEMA's map."));
    }
  }

  // ── view: center (x, y) in map units, zoom k (1 = whole state fits) ──
  const view = { x: geo.width / 2, y: geo.height / 2, k: 1 };
  let vpW = 1, vpH = 1;
  const fitScale = () => Math.min(vpW / geo.width, vpH / geo.height) * 0.94;
  const scale = () => fitScale() * view.k; // screen px per map unit
  function apply() {
    const s = scale();
    const w = vpW / s, hh = vpH / s;
    svg.setAttribute("viewBox", `${view.x - w / 2} ${view.y - hh / 2} ${w} ${hh}`);
    // Like the tax and loan-limit maps: the whole state lets the page scroll past it.
    svg.style.touchAction = view.k > 1.02 ? "none" : "pan-y";
    drawLabels(s);
    drawPin(s);
    sizeHatch(s);
  }
  // The flood hatching: 7 px a stripe pair on screen, whatever the zoom.
  const hatches = [...svg.querySelectorAll(".m-hatch")];
  function sizeHatch(s) {
    const u = 7 / s;
    for (const p of hatches) {
      p.setAttribute("width", u); p.setAttribute("height", u);
      const [b, st] = p.children;
      b.setAttribute("width", u); b.setAttribute("height", u);
      st.setAttribute("width", u * 0.45); st.setAttribute("height", u);
    }
  }
  // A picked ZIP too small to see on screen gets a pin on it.
  let selBox = null;
  function drawPin(s) {
    const pin = svg.querySelector(".m-pin");
    const small = selBox && Math.max(selBox.width, selBox.height) * s < 44;
    pin.toggleAttribute("hidden", !small);
    if (!small) return;
    for (const c of pin.children) {
      c.setAttribute("cx", selBox.x + selBox.width / 2);
      c.setAttribute("cy", selBox.y + selBox.height / 2);
      c.setAttribute("r", 5 / s);
    }
  }
  const clampK = (k) => Math.max(1, Math.min(MAX_K, k));
  function clampView() {
    view.k = clampK(view.k);
    view.x = Math.max(0, Math.min(geo.width, view.x));
    view.y = Math.max(0, Math.min(geo.height, view.y));
  }
  function zoomAt(x, y, k, about = null) {
    // about: a map point to keep under the same screen spot (wheel / pinch).
    const k2 = clampK(k);
    if (about) {
      const f = view.k / k2;
      view.x = about[0] + (view.x - about[0]) * f;
      view.y = about[1] + (view.y - about[1]) * f;
    } else { view.x = x; view.y = y; }
    view.k = k2;
    clampView();
    apply();
  }
  // Glide to a view (zoom eased on a log scale, so it reads as one move).
  // A hidden tab gets no animation frames, and some people ask for no motion.
  let fly = 0;
  const still = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  function flyTo(x, y, k, ms = 520) {
    cancelAnimationFrame(fly);
    const to = { x, y, k: clampK(k) };
    if (still || document.hidden || !ms) { Object.assign(view, to); clampView(); apply(); return; }
    const from = { ...view };
    const t0 = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - t0) / ms);
      const e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
      view.k = from.k * (to.k / from.k) ** e;
      // Move with the zoom, so the target stays put on screen as it grows.
      const m = to.k === from.k ? e : (1 / from.k - 1 / view.k) / (1 / from.k - 1 / to.k);
      view.x = from.x + (to.x - from.x) * m;
      view.y = from.y + (to.y - from.y) * m;
      clampView();
      apply();
      if (t < 1) fly = requestAnimationFrame(step);
    };
    fly = requestAnimationFrame(step);
  }
  function frameBox(b, pad = 1.6, glide = true) {
    const s0 = fitScale();
    const k = Math.min(vpW / ((b.width || 1) * pad), vpH / ((b.height || 1) * pad)) / s0;
    flyTo(b.x + b.width / 2, b.y + b.height / 2, Math.min(k, 40), glide ? 620 : 0);
  }

  function drawLabels(s) {
    const px = 12 / s;
    const keep = geo.cities.filter((c) => c.rank === 1 || (c.rank === 2 && view.k >= 2.2) || (c.rank === 3 && view.k >= 4.5));
    labelsG.innerHTML = keep.map((c) => `<text x="${c.x}" y="${c.y}" font-size="${px}" stroke-width="${3.5 / s}">${c.name}</text>`).join("");
    // The neighbors and the ocean, named quietly; they step back once zoomed in.
    const fade = Math.max(0, Math.min(1, (9 - view.k) / 5));
    placesG.style.opacity = fade;
    placesG.innerHTML = fade ? (geo.places || []).map((p) => `<text class="${p.kind}" x="${p.x}" y="${p.y}" font-size="${(p.kind === "sea" ? 13 : 10.5) / s}" letter-spacing="${(p.kind === "sea" ? 3 : 2.4) / s}">${p.name}</text>`).join("") : "";
  }

  const ro = new ResizeObserver(() => {
    const r = frame.getBoundingClientRect();
    if (r.width < 10 || r.height < 10) return;
    vpW = r.width; vpH = r.height;
    apply();
  });
  ro.observe(frame);
  { const r = frame.getBoundingClientRect(); if (r.width >= 10 && r.height >= 10) { vpW = r.width; vpH = r.height; } }

  // ── pointer: drag to pan, wheel / pinch to zoom, tap to pick ──
  const toMap = (cx, cy) => {
    const r = svg.getBoundingClientRect();
    const s = scale();
    return [view.x + (cx - r.left - r.width / 2) / s, view.y + (cy - r.top - r.height / 2) / s];
  };
  const ptrs = new Map();
  let drag = null, pinch = null, moved = false;
  svg.classList.add("can-pan");
  svg.addEventListener("pointerdown", (e) => {
    cancelAnimationFrame(fly);
    svg.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    moved = false;
    if (ptrs.size === 1) drag = { sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y };
    if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), k: view.k, mid: toMap((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) };
      drag = null;
    }
  });
  svg.addEventListener("pointermove", (e) => {
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && ptrs.size === 2) {
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      moved = true;
      zoomAt(0, 0, pinch.k * (d / pinch.d), pinch.mid);
      return;
    }
    if (drag) {
      const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
      if (!moved && Math.hypot(dx, dy) < DRAG_PX) return;
      moved = true;
      tip.hidden = true;
      const s = scale();
      view.x = drag.vx - dx / s; view.y = drag.vy - dy / s;
      clampView();
      apply();
      return;
    }
    if (e.pointerType === "mouse") hoverAt(e);
  });
  const end = (e) => {
    const wasTap = !moved && ptrs.size === 1 && drag;
    ptrs.delete(e.pointerId);
    if (ptrs.size < 2) pinch = null;
    if (!ptrs.size) drag = null;
    if (wasTap && e.type === "pointerup") {
      const z = zipAt(e.clientX, e.clientY);
      if (z && data.zips[z]) { select(z); onPick(z); }
    }
  };
  svg.addEventListener("pointerup", end);
  svg.addEventListener("pointercancel", end);
  svg.addEventListener("pointerleave", () => { hoverP.setAttribute("d", ""); tip.hidden = true; });
  svg.addEventListener("wheel", (e) => {
    e.preventDefault();
    cancelAnimationFrame(fly);
    const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0025));
    zoomAt(0, 0, view.k * f, toMap(e.clientX, e.clientY));
  }, { passive: false });
  svg.addEventListener("dblclick", (e) => { const [x, y] = toMap(e.clientX, e.clientY); flyTo((view.x + x) / 2, (view.y + y) / 2, view.k * 2, 360); });

  function zipAt(cx, cy) {
    // Pointer capture retargets events to the svg, so ask the document.
    const t = document.elementFromPoint(cx, cy);
    return t?.closest?.(".m-zips path")?.dataset.z || null;
  }
  function hoverAt(e) {
    const z = zipAt(e.clientX, e.clientY);
    if (!z) { hoverP.setAttribute("d", ""); tip.hidden = true; return; }
    hoverP.setAttribute("d", pathOf.get(z).getAttribute("d"));
    const r = data.zips[z];
    tip.replaceChildren(h("strong", null, r ? `${z}, ${countyLabel(r[COL.county])}` : z),
      h("span", "m-tip-rate", r ? (r[mode.col] == null ? "n/a" : `${mode.fmt(r[mode.col])}${mode.id === "avg" ? " a year" : ""}`) : "Too few homes to report"));
    if (r && mode.id !== "avg") tip.append(h("span", null, `Average premium ${usd(r[COL.avg])}`));
    tip.hidden = false;
    const fr = frame.getBoundingClientRect();
    const x = e.clientX - fr.left, y = e.clientY - fr.top;
    tip.style.left = `${Math.min(x + 14, fr.width - tip.offsetWidth - 8)}px`;
    tip.style.top = `${Math.max(8, y - tip.offsetHeight - 12)}px`;
  }

  function select(z, { frame: doFrame = false } = {}) {
    selected = z;
    const p = pathOf.get(z);
    selP.setAttribute("d", p ? p.getAttribute("d") : "");
    selHaloP.setAttribute("d", p ? p.getAttribute("d") : "");
    selBox = p ? p.getBBox() : null;
    // A picked ZIP fills about a tenth of the map; the opening view shows its
    // region, and is set at once (nothing to glide from).
    if (p && doFrame) frameBox(selBox, doFrame === "region" ? 28 : 9, doFrame === true);
    else apply();
  }

  paint();
  return { select };
}

/** Wires one [data-inscalc] form: the search, and the map when the page has one. */
export async function initInsurance(form) {
  const res = await fetch(form.dataset.src);
  if (!res.ok) throw new Error(`ins data: ${res.status}`);
  const data = await res.json();
  let map = null;
  const panel = initForm(form, data, (zip) => map?.select(zip, { frame: true }));
  const el = form.querySelector("[data-insmap]");
  if (el) {
    map = await initMap(el, data, { onPick: (zip) => panel.show(zip) });
    // ?zip=94611 (the link in Blueprint's Side Notes) opens on that ZIP, up close.
    const asked = new URLSearchParams(location.search).get("zip");
    const start = form.querySelector("[name=zip]")?.value;
    if (asked && data.zips[asked]) { panel.show(asked); map.select(asked, { frame: "zip" }); }
    else if (start && data.zips[start]) map.select(start, { frame: "region" });
  }
}

if (typeof document !== "undefined") {
  for (const form of document.querySelectorAll("[data-inscalc]")) {
    initInsurance(form).catch((e) => console.warn(e));
  }
}
