// GET /api/calhfa-rates — CalHFA's posted rates, read from its own page
// (Chris 2026-12-16). The page is plain HTML (https://www.calhfa.ca.gov/apps/rates/),
// parsed by parseCalhfaRates in src/lib/calhfa.js, the same function the tests
// pin to a saved copy. Cached at the edge for an hour (CalHFA posts once each
// morning and can change a rate during the day), served stale for a day while
// it refreshes. When the page cannot be read or no longer looks the same, the
// answer is { ok: false }: the section then says the rates are not available,
// never a remembered rate.
import { applyCors } from "./_cors.js";
import { rateLimited } from "./_ratelimit.js";
import { parseCalhfaRates } from "../src/lib/calhfa.js";

const PAGE = "https://www.calhfa.ca.gov/apps/rates/";

export default async function handler(req, res) {
  if (applyCors(req, res)) return;
  if (rateLimited(req, res, { limit: 30 })) return;
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 9000);
    const r = await fetch(PAGE, { signal: ctl.signal, headers: { "User-Agent": "Mozilla/5.0 (compatible; RateReader/1.0)", Accept: "text/html" } });
    clearTimeout(t);
    if (!r.ok) throw new Error(`CalHFA answered ${r.status}`);
    const parsed = parseCalhfaRates(await r.text());
    if (!parsed) {
      res.setHeader("Cache-Control", "s-maxage=300");
      return res.status(200).json({ ok: false, reason: "layout", source: PAGE });
    }
    res.setHeader("Cache-Control", "s-maxage=3600, stale-while-revalidate=86400");
    return res.status(200).json({ ok: true, asOf: parsed.asOf, rates: parsed.rates, source: PAGE, readAt: new Date().toISOString() });
  } catch (e) {
    res.setHeader("Cache-Control", "s-maxage=120");
    return res.status(200).json({ ok: false, reason: "unreachable", source: PAGE });
  }
}
