# Mortgage Blueprint: product principles

How we decide what Blueprint (and PricePoint and Markets inside it) should do. Distilled on 2026-12-24 from decisions already recorded in `CLAUDE.md` (the dates there say who decided what and when). `CLAUDE.md` holds the per-feature detail; this file holds the rules that keep coming up. When the two disagree, fix this file.

## Who it is for

- **A borrower** trying to understand a payment, a cash to close and whether they qualify, often on a phone, often with their loan officer on the line.
- **A loan officer** working a file up, presenting it live and sending it.
- **A guest** (a realtor, a co-borrower, a parent) who sees only what their level allows.
- It replaces a shared spreadsheet. The test for a feature is whether it is clearer than the sheet was, with nothing the sheet got right now wrong.

## Principles

1. **One engine per answer.** What an income row counts for, what mortgage insurance costs, what a rental brings in, what the payment is: each is decided once (`incomeRowMonthly`, `miRate.js`, `reoRentCounted`, `calc.housingPayment`) and every screen, estimate, PDF and email reads it. Never re-derive a figure somewhere else; a second copy once counted a salary as $0.
2. **Views, not copies.** A new card shows figures the Blueprint already calculates. Stored inputs are things a person typed; everything else is worked out.
3. **Never a made-up number.** A blank input shows "--" or asks for the input. No default seller's tax bill, rehab budget, household deposit, market return or square footage. An estimate is always labelled as one, with what it is based on. A comparison against a payment nobody entered shows nothing. A scenario the software built and nobody has priced says it is an illustration on every screen, email, PDF and export, until a person types a rate (2026-12-24).
4. **The same figure reads the same everywhere.** Top bar, section, Compare, the PDF and the email agree to the dollar, and an estimate of a scenario that is not open must equal that scenario once opened.
5. **Show the math, quietly.** Arithmetic sits in small gray type beside the figure it explains. An adjustment, a spread or a lender charge is never hidden inside a rate or a total: it is its own line with its own words.
6. **It is the borrower's one Blueprint.** Shared like a document, by email, with no copies and no per-file links. What a client is sent always opens the same thing.
7. **The client's screen is honest and calm.** A client sees the shortlist, not the matrix; the estimate notice; "an estimate, not a rate lock". Never a rate that reads as something to haggle over, never comp, never internal words (LTV becomes down payment or equity).
8. **A loan officer's tools never leak to a client's screen**, including by live follow, a screenshot or a screen share: comp and lender pricing have a hide switch; LO-only tabs never pull a follower onto them.
9. **Typing wins.** A lookup, an import or a market feed fills a field until a person types one; after that the person's figure stays, and Undo puts back what a fill changed.
10. **Never the wrong home, never the wrong person.** Two matches ask "which one?"; a failed load leaves the open client as they were; name and numbers change together. A scenario belongs to a loan, never to a name: a client's second loan gets its own pair (2026-12-24).
11. **A reader, not an agent.** A model copies what is printed on a document into a fixed shape; code checks that the figures add up and decides what is kept. The file is not stored and names are not read. Whether a document is final is worked out from its dates and stamps, never taken as the reader's opinion, and a second read never relabels one the scenario already holds (2026-12-26).
12. **The person's own settings stay the person's.** Sort order, folded cards, cents, theme, an assumed increase: kept on the device, never in the scenario, never sent to a follower. What describes the loan is saved with the scenario and follows it.
13. **Honest comparisons.** Both sides start with the same cash and spend the same each month; the fair counter-case stays on the page even when it makes a product look worse.
14. **Not advice.** Tax and investment sections say "an estimate, not tax advice" and "an illustration, not investment advice", and say to confirm with a CPA.
15. **Say what is shared before it is shared**, where the choice is made.

## What we turn down

- A second control for something that already has one; a figure shown three times on one screen; a section that repeats another section.
- Guessing a county rate, a flood premium, a street direction, a paid status or a step on a journey.
- Working around a site's CAPTCHA; storing a document that can carry a seller's name.
- A lender's rule stated from memory. Rules carry their source and the date they were read; placeholders are marked as unconfirmed.

## Writing it up

- A new stored field goes in `liveState`, `loadState`, the autosave deps and the calc deps, or it is lost on reload.
- A user-facing change updates the internal product map in `loan-pipeline/feature-maps/`.
- No client's name, email, phone, address or loan number goes in the repo: not in a comment, a test, a mockup or a commit message. Write "a client" or use a made-up name (2026-12-25).
- SQL in `migrations/` or `sql/` is pasted by hand: say so in the same message that ships it.
