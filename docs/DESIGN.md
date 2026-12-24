# Mortgage Blueprint: design principles

The look and the reasons behind it. Distilled on 2026-12-24 from `CLAUDE.md`. Token values live in `src/lib/theme.js`; fonts in `src/lib/fonts.js`. This file does not repeat values a token already holds.

## The look

- **A drawing set.** Graph paper behind the page, navy title blocks with a faint grid for sections, glass tabs for subsections, a glass plate where a section ends. It should feel like a blueprint of a loan.
- **Two brands, each complete: Blueprint and Plaid.** Read the brand through tokens (`T.plaid`, `T.band`, `T.banner`, `T.cta`), never by comparing colors. New look-specific styling goes in both, in light and dark. Never mix them.
- **Light is the default**, whatever the OS says.
- **Glass is for chrome and tiles; dense data stays solid** (`T.card`).

## The parts, and when to use which

| Part | Use | Never |
|---|---|---|
| Section header (`CollapsibleSection`) | An Overview section: navy bar, sheet number, title, figure, action | A white tile; a hard-coded sheet number |
| Subsection (`TabCard`, `TabBand`) | A card inside a section: the glass tab on top | A tinted header row inside the card |
| Section summary (`SummaryCard`) | The one card a section ends on | A total card with detail cards under it |
| Note (`Note`) | Any alert or aside: the ledger line, with a "Topic · state" label | A hand-built tinted box |
| Add row (`AddLinkRow`) | Adding another row once a table has one | A full-width dashed bar |
| Unit switch, toggles | Pills with a sliding thumb | Jargon ("P&I only") or a control that changes a box's unit |

A new card uses these. If none fits, that is a design decision for Chris, with mockups.

## Rules that do not bend

1. **Pill buttons; no emoji; the shared `Icon`.**
2. **Inter for everything including numbers; Geist Mono only for uppercase labels.** Self-hosted fonts.
3. **One formatter per kind**, never a raw value on screen, in a PDF or in an email (`fmtPhone`, `boxText`, `pctText`, `Pennies`).
4. **Green means money saved or good news.** Insurance is violet, HOA slate, tax orange, on every surface.
5. **A primary button fills with `T.cta || T.blue`.** On a colored background, go through `src/lib/onColor.js`.
6. **Nothing is shown half cut.** On a narrow bar the figure or the action steps aside whole before the title loses a letter.
7. **Keep the headline clean.** The Monthly Payment card never shows cents; the rate box stays modest.

## Layout

- **Measure the container, not the window** (`useWidth`). The same card lives in a full window, a split pane, the Ops side panel and a phone.
- **The split pane is a desktop surface**, not a stretched phone.
- **Phone width is part of done**: check 375 wide (and 320 and 430 for anything with chips). A full-screen panel pads for the status bar and has a real close button.
- **Fill the card; keep neighbours the same height.** No small figure in a tall empty card.
- **Docked panels mount in `#bp-dock-layer`**, one at a time, never on `<body>`.

## Motion

- **Play once, the first time the thing is on screen, then sit still; after that only a real change moves.**
- Reduced motion, print and a live presentation get the finished frame.
- A tap answers at once: the control changes first, the page follows in a transition.
- Loud is allowed where a quiet version went unnoticed (the rate tile), but it ends within a couple of seconds.

## Words

- Plain words a borrower uses: down payment, equity, "in payment" / "I pay it". Names, not roles ("Joint: John & Jane").
- Say what a thing costs as what it is: a point is a closing cost, never a higher rate.
- Short product name where space is tight; the "powered by RealStack" line once per surface.
- An empty or blocked state says what to add next.

## Email and PDF

- Tables and `bgcolor` only; no image that carries meaning; no media query.
- One page stays one page: a new row must keep the page-count test green.
- A send window always has To, CC, the preview as it arrives, one Send, and Link and Video buttons.

## How a look gets picked

Chris picks from side-by-side mockups in `.claude/mockups/`, often over several rounds, sometimes after a council. Build the options, show them, build the one picked, and record what was turned down in `CLAUDE.md` with the date so it does not come back.
