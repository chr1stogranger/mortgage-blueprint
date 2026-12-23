import { FONT } from "../lib/fonts.js";
import React, { useEffect, useMemo, useState } from "react";
import { apiUrl } from "../apiBase.js";
import Icon from "../Icon.jsx";
import { marketForZip, hoodForZip } from "../lib/ppMarkets.js";
import { logUiEvent } from "../lib/uiEvent.js";

/**
 * PricePointPriceCheck: one quiet line under Purchase Price that points to
 * homes near this price that recently SOLD in this ZIP, and opens PricePoint's
 * Sold game set to that neighborhood and price range.
 *
 * It replaced the "Guess this home" card (council 2026-12-02,
 * council/council-report-2026-12-02-pricepoint-banner.html):
 * - Sold, not for sale. A guess on a sale that has already closed is answered
 *   right away, so it really tells a buyer whether their price is normal. A
 *   closed sale is a comp, not a competing listing shown to a realtor's client.
 * - A line, not a banner. It answers the question the price field raises and
 *   stays out of the payment numbers.
 * - The caller decides who sees it (`priceCheckOk` in MortgageBlueprint.jsx):
 *   never the loan officer, never while following a loan officer who is
 *   presenting, never on a flyer Blueprint.
 * - Shown only when at least MIN_SALES real sales match (no pretend UI).
 *   Closing it hides it for that ZIP for good, on this device.
 * - Counted (api/ui-event.js, event "pp_price_check"): shown once per ZIP per
 *   page load, every tap, every dismissal. Counts only, no ZIP or identity.
 *
 * Data: /api/sold-comps for the ZIP's launch market, the same Supabase sold
 * pool PricePoint's Sold game plays (about 1s, no listing-API call), and the
 * same rules: sales in the market's own city, the last 12 months. One request
 * per market per device per day (cached here); typing a price only re-filters
 * the cached sales.
 */
const MIN_SALES = 3;
const BAND = 0.2;           // ±20% of the typed price
const RECENT_MONTHS = 12;   // PricePoint's own Sold window
const CACHE_KEY = (marketId) => `bp_pp_sold_${marketId}`;
const OFF_KEY = "bp_pp_pricecheck_off";

// ZIPs already counted as "shown" in this page load, so re-renders and price
// edits don't count it again.
const shownZips = new Set();

const readOff = () => { try { const v = JSON.parse(localStorage.getItem(OFF_KEY) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; } };

function readCache(marketId) {
  try {
    const raw = JSON.parse(localStorage.getItem(CACHE_KEY(marketId)) || "null");
    if (raw && Date.now() - raw.at < 24 * 3600 * 1000 && Array.isArray(raw.sold)) return raw.sold;
  } catch { /* ignore */ }
  return null;
}

const shortMoney = (n) => n >= 999500 ? `$${(n / 1e6).toFixed(n >= 1e7 ? 0 : 2).replace(/\.?0+$/, "")}M` : `$${Math.round(n / 1000)}K`;

export default function PricePointPriceCheck({ T, zip, city, price, onPlay, audience, style }) {
  const z = String(zip || "").slice(0, 5);
  const market = /^\d{5}$/.test(z) ? marketForZip(z) : null;
  const marketId = market?.id || null;
  const [off, setOff] = useState(readOff);
  const [sold, setSold] = useState(null);
  const hidden = off.includes(z);

  useEffect(() => {
    setSold(null);
    if (!market || hidden) return;
    const cached = readCache(market.id);
    if (cached) { setSold(cached); return; }
    let cancelled = false;
    // Deferred so it never competes with the Blueprint's first paint. It is a
    // single line, so arriving late doesn't push the payment around.
    const t = setTimeout(() => {
      fetch(apiUrl(`/api/sold-comps?city=${encodeURIComponent(market.name)}`))
        .then(r => (r.ok ? r.json() : null))
        .then(d => {
          if (cancelled || !d) return;
          const cityLc = market.name.toLowerCase();
          const list = (d.soldListings || [])
            .filter(l => l && l.soldPrice > 0 && (!l.city || String(l.city).toLowerCase().trim() === cityLc))
            .map(l => ({ zip: String(l.zip || ""), soldPrice: l.soldPrice, soldDate: l.soldDate || null }));
          try { localStorage.setItem(CACHE_KEY(market.id), JSON.stringify({ at: Date.now(), sold: list })); } catch { /* quota */ }
          setSold(list);
        })
        .catch(() => {});
    }, 1500);
    return () => { cancelled = true; clearTimeout(t); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marketId, hidden]);

  const count = useMemo(() => {
    if (!sold || !(price > 0)) return 0;
    const cutoff = new Date(); cutoff.setMonth(cutoff.getMonth() - RECENT_MONTHS);
    return sold.filter(l => l.zip === z
      && l.soldPrice >= price * (1 - BAND) && l.soldPrice <= price * (1 + BAND)
      && (!l.soldDate || new Date(l.soldDate) >= cutoff)).length;
  }, [sold, price, z]);

  const visible = !!market && !hidden && count >= MIN_SALES;
  const track = (action) => logUiEvent("pp_price_check", action, { market: marketId, audience: typeof audience === "string" ? audience : undefined });
  useEffect(() => {
    if (!visible || shownZips.has(z)) return;
    shownZips.add(z);
    track("shown");
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, z]);

  if (!visible) return null;

  const where = hoodForZip(z) || city || z;
  const hide = () => {
    track("dismiss");
    const next = [...new Set([...readOff(), z])];
    try { localStorage.setItem(OFF_KEY, JSON.stringify(next)); } catch { /* ignore */ }
    setOff(next);
  };

  return (
    <div data-field="pp-price-check" style={{ display: "flex", alignItems: "center", gap: 8, minWidth: 0, fontFamily: FONT, fontSize: 12.5, lineHeight: 1.35, color: T.textSecondary, ...style }}>
      <Icon name="target" size={14} style={{ color: T.textTertiary, flexShrink: 0 }} />
      <button type="button" onClick={() => { track("tap"); onPlay({ zip: z, price }); }}
        style={{ flex: 1, minWidth: 0, textAlign: "left", background: "none", border: "none", padding: "4px 0", margin: 0, cursor: "pointer", fontFamily: FONT, fontSize: 12.5, color: T.textSecondary }}>
        {/* No count in the copy: the game loads more of the pool once open,
            so any number here would disagree with the one it shows. */}
        Homes near {shortMoney(price)} have been selling in {where}.{" "}
        <span style={{ color: T.blue, fontWeight: 600, whiteSpace: "nowrap" }}>Guess what they went for<Icon name="chevron-right" size={12} style={{ verticalAlign: "-2px", marginLeft: 1 }} /></span>
      </button>
      <button type="button" onClick={hide} aria-label="Don't show sales for this ZIP again"
        style={{ flexShrink: 0, background: "none", border: "none", padding: 4, cursor: "pointer", color: T.textTertiary, lineHeight: 0 }}>
        <Icon name="x" size={13} />
      </button>
    </div>
  );
}
