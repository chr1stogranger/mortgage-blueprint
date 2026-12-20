import { describe, it, expect } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import Pennies, { setShowCents } from "./Pennies.jsx";

// The app's fmt2 (MortgageBlueprint.jsx) answers "$•••••" while Privacy mode
// is on and the plain figure otherwise. Pennies must honor that mask: the
// Income tab lost it once when fmt(...) became <Pennies n=... /> (Dec 2026).
const fmt2Of = (privacy) => (v) => privacy ? "$•••••" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v);

const html = (el) => renderToStaticMarkup(el);

describe("Pennies and Privacy mode", () => {
  it("masks the whole figure, cents included, when fmt says privacy is on", () => {
    setShowCents(true);
    const out = html(<Pennies n={1234.5} fmt={fmt2Of(true)} />);
    expect(out).toContain("•");
    expect(out).not.toMatch(/\d/);
    expect(out).not.toContain("bp-cents");
  });

  it("masks with cents off too", () => {
    setShowCents(false);
    const out = html(<Pennies n={1234.5} fmt={fmt2Of(true)} />);
    expect(out).toContain("•");
    expect(out).not.toMatch(/\d/);
    setShowCents(true);
  });

  it("lifts the cents when privacy is off", () => {
    setShowCents(true);
    const out = html(<Pennies n={1234.5} fmt={fmt2Of(false)} />);
    expect(out).toContain("$1,234");
    expect(out).toContain('class="bp-cents"');
    expect(out).toContain(".50");
    expect(out).not.toContain("•");
  });

  it("without fmt it cannot mask, so every Income site must pass fmt2", () => {
    setShowCents(true);
    expect(html(<Pennies n={1234.5} />)).toContain("$1,234");
  });
});
