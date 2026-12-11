// The home-insurance picture for the scenario's property (California only):
// the ZIP's figures from the Department of Insurance and, once there is a
// street address, CAL FIRE's fire zone and FEMA's flood zone there. Shared by the Payment Breakdown line
// (InsuranceAreaLine) and the Side Notes card. See src/lib/homeInsurance.js
// and src/lib/floodZone.js.
import { useEffect, useState } from "react";
import { loadInsuranceData, fetchFireZone, insuranceVerdict, isCalifornia } from "./homeInsurance.js";
import { fetchFloodZone, floodSummary } from "./floodZone.js";

/** "5800 Skyline Blvd" + Oakland + 94611 -> one line the geocoder can place, or null. */
export function geocodableAddress(street, city, zip) {
  const s = String(street || "").trim();
  if (!/^\d+[A-Za-z]?\s+\S/.test(s)) return null; // needs a house number and a street
  if (/\b9\d{4}\b/.test(s)) return s;              // already carries its ZIP
  return [s, city, `CA ${zip || ""}`.trim()].filter(Boolean).join(", ");
}

export function useHomeInsurance({ street, city, state, zip, tbd, enabled = true }) {
  const ca = enabled && isCalifornia(state);
  const z5 = String(zip || "").replace(/\D/g, "").slice(0, 5);
  const [mod, setMod] = useState(null);
  const [zone, setZone] = useState({ key: null, value: null, loading: false });
  // Its own state: FEMA can take seconds, and the fire zone should not wait.
  const [floodAt, setFloodAt] = useState({ key: null, value: null, loading: false });

  useEffect(() => {
    if (!ca || mod) return;
    let live = true;
    loadInsuranceData().then((m) => { if (live) setMod(m); }, () => {});
    return () => { live = false; };
  }, [ca, mod]);

  const address = ca && !tbd ? geocodableAddress(street, city, z5) : null;
  useEffect(() => {
    if (!address) return;
    let live = true;
    // Typing an address fires this per keystroke: wait for a pause.
    const t = setTimeout(() => {
      setZone((p) => (p.key === address ? p : { key: address, value: null, loading: true }));
      fetchFireZone(address).then((v) => { if (live) setZone({ key: address, value: v, loading: false }); });
      setFloodAt((p) => (p.key === address ? p : { key: address, value: null, loading: true }));
      fetchFloodZone(address).then((v) => { if (live) setFloodAt({ key: address, value: v, loading: false }); });
    }, 700);
    return () => { live = false; clearTimeout(t); };
  }, [address]);

  if (!ca || z5.length !== 5) return null;
  const ins = mod ? mod.insuranceForZip(z5) : null;
  const zoneHere = address && zone.key === address ? zone : { value: null, loading: !!address };
  const fire = zoneHere.value; // { zone, label, area } or null
  const floodHere = address && floodAt.key === address ? floodAt : { value: null, loading: !!address };
  return {
    zip: z5,
    ins,
    ready: !!mod,
    hasAddress: !!address,
    fire,
    fireLoading: zoneHere.loading,
    flood: floodSummary(floodHere.value), // { tone, chip, label, text } or null
    floodError: floodHere.value?.error || null,
    floodLoading: floodHere.loading,
    verdict: insuranceVerdict(fire ? fire.zone : null, ins),
    lastYear: mod?.INS_LAST_YEAR,
    nrYear: mod?.INS_NR_YEAR,
    stateAvg: mod?.INS_STATE_AVG,
    stateNr: mod?.INS_STATE_NR,
  };
}
