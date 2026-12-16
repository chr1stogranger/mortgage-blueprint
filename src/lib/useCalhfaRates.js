// CalHFA's posted rates of the day, from /api/calhfa-rates (Chris 2026-12-16).
// Asked for only while the Down Payment Assistance section is on, once per
// page load (the route is cached at the edge for an hour). On a miss the
// section shows the help and the cash and says the rates are not available:
// never a remembered rate.
import { useEffect, useState } from "react";
import { apiUrl } from "../apiBase";

let cached = null; // one answer per page load, shared by every scenario

export function useCalhfaRates(enabled) {
  const [state, setState] = useState(() => cached || { loading: !!enabled, ok: false });
  useEffect(() => {
    if (!enabled || cached) { if (cached) setState(cached); return undefined; }
    let live = true;
    setState({ loading: true, ok: false });
    fetch(apiUrl("/api/calhfa-rates"))
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const next = j && j.ok && j.rates ? { ok: true, asOf: j.asOf || "", rates: j.rates, source: j.source } : { ok: false, source: j?.source || "https://www.calhfa.ca.gov/apps/rates/" };
        if (next.ok) cached = next;
        if (live) setState(next);
      })
      .catch(() => { if (live) setState({ ok: false, source: "https://www.calhfa.ca.gov/apps/rates/" }); });
    return () => { live = false; };
  }, [enabled]);
  return state;
}
