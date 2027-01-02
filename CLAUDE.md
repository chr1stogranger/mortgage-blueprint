# Mortgage Blueprint — repo-level Claude instructions

## Principles (added 2026-12-24)
- Three short files hold the rules that keep coming up, so they are not re-derived from the per-feature notes below: `docs/PRODUCT.md` (how we decide what Blueprint does), `docs/DESIGN.md` (the look, the shared parts and when to use which), `docs/SECURITY.md` (what we protect, from whom, and what is deliberately fine). **Read the one that applies before designing a feature, a screen or anything that touches access, saving, sending or a model.** When a decision changes a principle, change the file in the same commit.
- **Check your work with the `verify` skill** (`.claude/skills/verify/`): tests, build, then the app opened at desktop and phone width.

## Never a real client's name (2026-12-25)
- No client's name, email, phone, address or loan number goes in this repo: not in a comment, a test, a mockup, this file or a commit message. Write "a client", or use a made-up name (Willard Sample). The figures of a case may stay when nothing ties them to a person. Team members, lenders and partners may be named.

## Product naming (adopted 2026-07-24)
- Consumer products are product-first with a platform badge:
  **Mortgage Blueprint — powered by RealStack** and
  **PricePoint — powered by RealStack**. The LO console is
  **RealStack Ops** and never takes the badge — Ops *is* the platform,
  so "powered by" would be circular.
- The badge appears **once per surface**, never inline in body copy.
  Prose/`<title>`/OG use the em-dash form; UI chrome uses a `MONO`
  uppercase microline (`POWERED BY REALSTACK`, ~10px, `0.15em`,
  `T.textTertiary`) under the wordmark.
- Full name on external surfaces (titles, OG, legal, PDF footers); short
  name ("Blueprint") where space is tight — PWA `short_name`,
  `apple-mobile-web-app-title` (iOS truncates ~12 chars), nav labels, and
  the mobile `UnifiedHeader` wordmark (desktop shows the full name).
- The RealStack shell drawer is the umbrella surface: it carries the
  RealStack logo/wordmark and short product names in its nav. It gets
  **no** badge — a platform doesn't badge its own products.
- **Company name (Chris 2026-12-01):** "Xpert Home Lending" wherever the
  company is shown as a contact or brand (the built-in default, contact
  cards, signatures, flyers; Ops already does this). "Xpert Home Lending,
  Inc." only on the license lines that carry the company NMLS #2179191
  (Terms, Privacy, disclosures, email footers).
- **"Homebase" is reserved** for a possible future borrower portal. Don't
  use it as a product name; note that `loan-pipeline` already uses
  `homebase*` as internal localStorage keys and a realtime topic.

## Brand (Grange kit, adopted 2026-07-17)
- Grange blue `#3B6BF5` is the primary accent (`#2B4FCE` is the gradient
  partner ONLY — never a flat fill). All palette tokens live in
  `src/lib/theme.js` (`DARK`/`LIGHT` + glass tokens + `RIBBONS`).
- Fonts come from `src/lib/fonts.js` — never re-declare local FONT/MONO
  consts. `FONT` (Inter) for everything including numerals (alignment via
  the global `font-variant-numeric: tabular-nums` in index.css). `MONO`
  (Geist Mono) ONLY for uppercase labels/overlines/NMLS accents.
  **JetBrains Mono is retired — never reintroduce it** (its name survives
  only as a last-resort fallback inside the MONO stack).
- Visual language is "Grange" liquid-glass: navy `#0a1120` dark ground /
  bright-cool light ground, with a per-mode background canvas
  (`src/components/AppBackground.jsx`, decision by Christo 2026-07-17):
  Blueprint = blueprint-paper 3D wireframe-house canvas ("house" variant),
  PricePoint = thin-line target canvas ("target"), Markets = ascending
  stock-line canvas ("chart", Christo 2026-07-18). The woven ribbons
  ("ribbons", palette in `theme.js` `RIBBONS`) are retired from all modes
  but remain the code default — do not reintroduce them. Glass chrome via
  `T.glass`/`T.glassStrong`/`T.glassBorder`. Dense data
  surfaces stay solid (`T.card`) — glass is chrome + tiles. The Pause
  control lives in Settings → Appearance; the canvas honors
  `prefers-reduced-motion`.
- Pill buttons (`border-radius: 9999px`); no emojis in UI (shared `Icon`).
- **Overview section headers are a title block (Chris 2026-12-06; closed look changed 2026-12-07)**, picked over three rounds of mockups (`.claude/mockups/section-header-round3.html`, option J). One component, `CollapsibleSection` in `OverviewTab.jsx`; CSS under "Section headers" in `index.css`. Open or closed it is the same bar: a navy cap with a faint drawing grid, ruled into cells (SHEET number, title, the action, the chevron). **Closed is the same navy bar, never a white tile** (Chris 2026-12-07: the white tile with a navy corner tab looked like a subsection once those got their glass tabs): the section's `figure` (payment, cash to close, debts, income, DTI: figures the top bar already reads, nothing until there is one), its action and its one-line summary sit on the right of the bar, and the chevron points right. Navy in both brands in light mode and on colored backgrounds; a lighter blueprint blue in dark mode, where navy would vanish. The sheet number is a CSS counter on `.bp-sec-root`, so it follows the sections on the page: never hard-code one. An action in the cap (Share, Edit) is `.bp-sec-act`, plain white type; hidden on a phone's closed bar when a figure is there. The old blue bar and the faint rule between sections are gone: don't bring them back. On a bar too narrow for both (a phone), the figure or the action steps aside whole, before the title loses a letter; nothing is ever shown half cut (`.bp-sec-right` wraps what doesn't fit onto a hidden line; its empty first `<i>` is what lets a lone figure wrap away). The space between sections is the header's own margin, so closed bars sit evenly (`SectionDivider` draws nothing). `T.banner` still colors the other banners (`Hero`, the Quick Start Guided chip).
- **Subsection headers are a glass tab (Chris 2026-12-06)**, picked over two rounds of mockups (`.claude/mockups/subsection-header-round2.html`, option C). The old tinted header row inside a card (`T.subHead*`) blended into the page. One component, `src/components/TabCard.jsx`; CSS under "Subsection headers: the glass tab" in `index.css`. The card's title is a glossy navy → blue → aqua tab standing on top of the card (mint dot, one sheen the first time it is on screen), a 2px blue → aqua edge runs along the card's top, and there is no header row inside the card. `<TabCard T title figure sub chip right open onToggle tone>` wraps the card: `style` is the card's own (margins, flex and grid keys go to the wrapper). `figure` is the card's headline number in a pill beside the tab: leave it off when the card already ends on a total band (Payment Breakdown, Cash To Close Summary), so no figure shows twice. `chip` is a control (Debts' Debt-free switch); on a phone a chip wins over the figure and the title is never cut short. `onToggle` makes the tab the fold button (Costs boxes). `TabBand` (same file) is the same tab as a heading part-way down a card (refinance setup, Settings groups). One level down (Costs A / B / C) is `.bp-ls-h`: a glass disc with the letter, a blue → aqua hairline, the subtotal in a tinted pill. Anything beside the tab sits on the page background, so it has its own fill. Used on every subsection card: Overview, Costs, Qualifying, Tax Savings, refinance setup, Settings, Flip Deal, All In One. A new card uses TabCard; never draw a `T.subHead` header row again. Not tabs on purpose: the send composers' title rows, Side Notes cards, Compare's table headings.
- **Section banners use `T.banner` (2026-11-18), never `T.blue`:** Plaid navy `#0B2545` in light mode and on colored backgrounds, Grange blue on the dark navy canvas, where navy would vanish. Blue banners disappeared on blue backgrounds. The banner's Share / Send to pill is `.bp-rainbow-pill` (`src/index.css`), the same ink pill with a rainbow edge as Ops' Plaid theme.
- **Anything painted straight on a colored background (Plaid etc., `T.onColor`) goes through `src/lib/onColor.js` (2026-11-18):** `canvasCta` (primary button → rainbow ink pill), `canvasGhost` (secondary → white/navy), `washOn` (tinted wash → solid card under it), `blueFill` (big blue fill → navy). `Hero` banners take `T.banner` when blue. Inside white cards, Grange blue stays.
- **Notes and alerts are the "Ledger line" (Chris 2026-12-06, picked from `.claude/mockups/alert-options.html`):** the shared `Note` (MortgageBlueprint.jsx) is a solid `T.card` with a hairline in the note's color drawn across the top (`.bp-note` in `index.css`), no colored left edge and no grip. `label` is a small uppercase MONO overline in the note's color, and the title is then ink; without a label the title keeps the color. `fact` pulls the figure or state out on the right (`{ value, unit, label }`, or `{ icon, value, label }` for a state such as "Locked on"), so the title drops the number. Under 440px of its own width the fact / button go under the words. It rises in once on arrival and honors reduced motion. An alert's button is the primary pill (`alertBtn` in `CalculatorContent.jsx`). Every note carries a label ("Topic · state", e.g. `SALT · capped`, `DTI · needs income`); a new note gets one too. Only the auto-Jumbo note stays one line with no label. Never hand-build a tinted note.
- **Two brands (2026-11-29), `src/lib/theme.js` `BRANDS` + `themeFor(dark, brand, onColor)`:** Settings → Appearance → Background offers **Blueprint** and **Plaid** (plus Match Ops), saved per device as `bp_brand`, Blueprint when never chosen (Chris 2026-11-29). Each is a complete look; never mix them.
  - **Plaid:** navy section banners, navy-tint card headings (`T.subHead*`), headline totals on the Plaid band (`T.band`, deep blue → aqua with engraved lines), white detail cards with a Plaid edge (`<Card pastel>`), Plaid blue accent `#0B5CB8` in light mode, primary buttons as rainbow-edged ink pills.
  - **Blueprint:** the look before the Plaid work began on 2026-11-18. Grange blue `#3B6BF5` section banners and buttons, blue-wash card headings with blue lettering, plain white summary cards with amber totals, blue-wash total bands.
  - Read the brand through tokens (`T.plaid`, `T.band`, `T.banner`, `T.subHead*`, `T.sumNum`/`T.sumLab`/`T.sumGood`), never by comparing colors. A primary button fills with `T.cta || T.blue`: under Plaid `T.cta` is one step off the accent so `index.css` (`html[data-brand="plaid"]`) can turn it into the ink pill while selected toggles, filled with `T.blue`, keep the accent. New look-specific styling goes in both brands.
- **Top bar is deep navy `#0B2545` in light mode (2026-11-29), both brands** (`src/UnifiedHeader.jsx`): inside the header `T` is the bar's palette (white type; mint / sky / coral for green / blue / red) and `P` is the page theme, used by every dropdown and popover that hangs off the bar. Dark mode and the Ops side panel keep their old bar. The sidebar's top-left corner matches it (same navy, same height via `--bp-header-h`): logo on row one, a three-way Blueprint / PricePoint / Markets switch on row two (palette `SH` in MortgageBlueprint.jsx); split view is the dot that appears when hovering a segment.
- **The navy top bar carries the drawing grid (Chris 2026-12-06):** `.bp-navy-grid` in `index.css`, on Blueprint's bar and the sidebar corner beside it, at about half the section caps' strength because the bar holds live figures. It is fixed to the window so the lines run unbroken from the corner into the bar. Light mode only, never in the Ops panel (no navy bar there), and never on PricePoint's bar: in split view the grid is what marks the Blueprint half. The bar's bottom line is brighter so a section's navy cap does not merge into it when it scrolls under. The bar and corner set `backgroundColor`, never the `background` shorthand, which would wipe the grid.
- **Loan Amount is in the desktop top bar, not on the page (2026-12-02):** a purchase reads Price · Down · Loan Amount · Cash to Close · Payment · DTI. The Loan Summary strip left the desktop purchase Overview (`stripHidden` in `CalculatorContent.jsx`): with the pillar tiles gone it was three figures across both columns, and Cash to Close was on screen three times. The bar's Loan Amount dropdown carries what the strip's tip did (how the loan is built, LTV, category, the county limits, "county not set"). What rides beside the amount goes by the bar's measured width (`barW`): LTV from 1200px, category or "set county" from 1560px, rounded big figures under 880px. Phones, refinances and the standalone calculator keep the strip. On the page it is a third box in the Price / Down card ("Loan Amount · 80% LTV"): typing a loan sets the down payment (`setLoanAmt`; Down flips to dollars when the percent comes out uneven), for the buyer who knows what they want to borrow. It edits the base loan; a financed FHA / VA fee shows under the box as the total, alongside set county / first lien / above conforming. The lock in the box (`loanLock` on the scenario, the base loan to hold; one rule, `loanLockStep` in `src/lib/loanLock.js`) holds the loan: change the price and the down payment moves, type a down payment and the lock lets go, type a loan and the lock follows it. A price under the locked loan stops at 0% down and keeps the lock ("locked at $800,000" in orange). Purchase only; a refinance or 1st + HELOC clears it. Unlocked, a price change keeps the down percent. A percent past two decimals shows Down in dollars (`unevenPct`). Read-only on 1st + HELOC, where the first lien comes from its LTV pick. A card too narrow for three across (`loanThree`, off the measured donut slot) puts the label left and the box under Down.
- **PricePoint has the same top bar on desktop (2026-12-02):** the shell draws it (`#pp-topbar` in MortgageBlueprint.jsx, 96px like the sidebar corner; `#pp-topbar-split` over the split-view pane, as tall as Blueprint's bar) and `PricePoint.jsx` fills it through the slot (`topBarSlotId`, `renderTopBar`): wordmark and section, the bell, then level / wins / hits / badges / XP where Blueprint has its numbers. Navy in light mode (`navyBar`), so Blueprint and PricePoint read as one product side by side. On phones the shared PricePoint / Markets header is the same navy (solid, no blur, and `theme-color` follows it); the scoreline stays a card at the top of the view there.
- **PricePoint in the split pane, and its map pins (Chris 2026-12-04):** in the pane (`fill`, under 1000px) the For Sale / Sold card is `paneStack` in `PricePoint.jsx`: the photo across the full width on top, then the home's details (address, specs, prediction, the read in small type; the column scrolls on a short window) on the left and the live map on the right. Never photo-over-details there: it read as the phone layout. With a mouse a pin previews on hover and opens the home on one click (`PPMapView.jsx`, `canHover`); clicking another pin on the card's map changes the card. Touch keeps tap for the preview and its button to open. "Request this city" never shows for a city that is already a market or while a PricePoint home is being followed (`marketForCity`). After a call is locked the map stays beside it on desktop and in the pane (`lockedMap`, Chris 2026-12-05), and Next Property goes to the nearest home still to call, measured from the one just called (`nearestUnguessedLiveIdx`; the Near me list keeps its own order).
- **PricePoint's wide card is two columns (2026-12-02):** with 1000px or more beside the sidebar (`TWO_COL_MIN`), Sold / For Sale / challenge cards put the home, the prediction and the read in a left rail and the whole photo on the right with the map under it. The photo is never cropped there (`contain` on `PhotoCarouselBase`: the full photo over a blurred copy of itself). Narrower desktops keep photo | map across the top, capped so the photo box never gets taller than 4:3.
- **Light is the default (2026-11-04)**, whatever the OS is set to. Dark only
  from a saved choice (`bp_theme_mode`), `?theme=dark`, or Match Ops inside the
  Ops panel. Pre-React CSS keys off `html[data-theme="dark"]`, never
  `prefers-color-scheme`.
- **Background setting (2026-10-31):** Settings → Appearance → Background =
  Blueprint default (the per-mode canvas above) / Match Ops / any of Ops'
  backgrounds (`src/lib/backgrounds.js`, VENDORED from loan-pipeline
  `src/theme.js` `BACKGROUNDS` — keep in sync). Everyone defaults to the Blueprint graph paper (2026-11-21; signed-in LOs
  used to default to Match Ops, which put ribbons behind Blueprint). Only the
  Ops side panel still defaults to Match Ops (read from Ops `?_route=appearance`); share-link borrowers start on the graph paper too (2026-11-21, was Plaid) and
  can pick any background themselves, never Match Ops. The house sketch over the graph paper is a
  Settings → Appearance toggle (`bp_bg_sketch`, on by default). Ribbons appear only when the person picks them (directly or
  via Match Ops) — never as a default.
- **Embedded modes (`src/lib/embed.js`, 2026-10-31):** `EMBED === "ops"` when
  ops.realstack.app frames us (its Blueprint side panel): compact header, no
  account pill, the panel's width/pin/pop-out/close drawn by
  `EmbedPanelControls` and sent to Ops by postMessage; Ops sends back
  panel-state + appearance (light/dark follows Ops under Match Ops).
  `EMBED === "pane"` is the second Blueprint in split view (`?pane=1`,
  split app `blueprint2`): it reports its scenario so the pane header warns
  when both sides hold the same one, and never writes `bp_last_client`.
- The Fees Worksheet PDF (`src/lib/FeesWorksheetPdf.jsx`) bundles Inter
  TTFs; figures render Inter/Inter-Bold — do not re-add mono ttfs.

## Workflow
- Deploy target: `https://blueprint.realstack.app` (Vercel auto-deploy from
  `main`). `npm run build` must pass before any commit.
- **Parallel sessions use separate `git worktree`s** — three working-tree
  collisions to date (July 2026). Never `git add -A` at repo root; stage
  exact paths. Never touch `Chris Saves Here/` (scratch folder).
- This is a PWA + Capacitor app (iOS/Android in `ios/`, `android/`).
  Native icons/splash/App Store screenshots ship with releases via Xcode —
  web changes alone don't update them.

### Verifying a deploy
1. Wait for Vercel (30–90s), open blueprint.realstack.app, hard-reload with
   `location.replace('?_cb=' + Date.now())` — stale-bundle/service-worker
   phantoms are a repeat offender here (black screen ≈ stale SW, never
   auth/API; a kill-switch SW pattern exists in ops for reference).
2. Confirm the bundle hash changed; console clean; spot-check the change.
   Then check it at phone width (mobile preset, ~375 x 812, reload) and
   screenshot it before calling it done (Chris 2026-12-07).
3. Fonts are self-hosted in `public/fonts/` (`fonts.css` + Inter/Geist Mono
   variable woff2) since 2026-10-28 — never load Google Fonts (visitor IPs
   would go to Google; CSP no longer allows it). The SW precaches them with
   revision hashes, so font changes ship with the next build.

## Microsoft sign-in and Outlook sending (2026-11-03)
- `src/lib/microsoftAuth.js` (MSAL 4 popup flow, redirect page `public/msal-redirect.html`); hidden until `VITE_MICROSOFT_CLIENT_ID` is set. Sign-in posts the ID token to Ops' session exchange, which only accepts an email Microsoft vouches for (see loan-pipeline CLAUDE.md).
- `gmailAuth.js` returns an `ms:`-prefixed Graph token for these LOs, and Ops' `/api/gmail` sends it through Outlook. Tokens stay under separate keys, so a leftover Gmail token can't send for an Outlook sign-in.
- Live co-editing needs a Supabase session from `signInWithIdToken({ provider: 'azure' })`. The Supabase Azure provider is on (2026-11-15): client ID = the RealStack Entra app, Tenant URL left blank (= common, so any company plus personal accounts), secret "Supabase" in Entra expires 2028-11. Never set a Tenant URL, it would refuse every other tenant's tokens.

## Google sign-in always asks which account (Chris 2026-12-05)
- Every Google sign-in through Supabase (`signInWithGoogle` in
  `src/lib/supabaseClient.js`: page redirect, the framed popup, the native
  app) sends `prompt=select_account` (`GOOGLE_PICK_ACCOUNT`), like Microsoft
  already did. Without it Google signs a phone with one remembered account
  straight back in: Chris signed in with a personal Gmail, signed out, even
  deleted the account, and could not get to his Xpert account. Never drop it.
- `AccountSheet` picks what to draw from sign-in state first (`view`), then
  `phase`. `phase` outlives the state it was set under (the delete
  confirmation after the account is gone), which drew a sheet with a title
  and nothing under it. A new phase needs a `view` it maps to.
- **A silent sign-back-in is only for the address that was signed in**
  (`src/BlueprintAuth.jsx`, Google One Tap, separate from the Supabase
  sign-in above): the lapsed loan officer session's email goes to Google as
  `login_hint`, and a credential Google picked on its own (`select_by`
  contains "auto", `isAutoPick`) for any other address is dropped. The daily
  refresh of the stored sign-in writes it only when the email matches too.
  Several of Chris's addresses are on the team, so a wrong pick would sign
  in cleanly as the wrong one. A tap on Sign in turns auto-select off and
  takes whichever account the person picks.

## Phone status bar on a home-screen install (Chris 2026-12-05)
- `apple-mobile-web-app-status-bar-style` is **`default`, never
  `black-translucent`**. From iOS 26.1 a home-screen install that draws under
  the status bar gets the system's own blur and gray gradient over its top
  edge (the first row of the top bar was unreadable), and no CSS removes it.
  With `default` the status bar sits above the page and takes the page's
  colour, so `env(safe-area-inset-top)` is 0 there; keep the padding anyway
  for the native app and older installs.
- iOS reads that tag when the app is added to the home screen: an existing
  install keeps the haze until it is removed and added again.
- The page colour in dark mode is navy (`html[data-theme="dark"]` in
  `index.css`), so the status bar is not a light strip over a dark app.
- Not checked on a real iPhone from here: ask Chris to confirm after a change.

## Phone top bar and section titles: nothing cut in half (Chris 2026-12-24)
- On a phone row under 480px (`roundRow` in `UnifiedHeader.jsx`) the wordmark never shrinks, and the controls beside it are 36px rounds (Update, the account's initial, a people icon for "Side by side"; "Live" while presenting or following, the icon alone on a 320px phone). A borrower's pill is one word ("Following"). What is left is the client's name; one too long drops its last word whole. A new button in that row is a 36px round too.
- With too many buttons the idle "Side by side" one steps aside (`liveRoom`), and Update waits until a live session is over (`loLive`).
- Payment chips drop their dot at five or six across. At 350px and under the qualification pill is its count, and money boxes (`.bp-inp`) and section titles go a size down. Look at 320, 375 and 430.
- An open section bar on a phone shows no subtitle, and its action is one word ("Send", not "Send to Dimple").

## Number and phone formats (Chris 2026-12-23)
- One helper per kind, never a raw value on screen, in a PDF or an email. Phones: `fmtPhone` to show, `livePhone` in a box (`<TextInp phone>`), `src/lib/phone.js`. Number boxes: `boxText` at rest ($1,234.50; a percent to three decimals), `liveComma` while typing, `src/lib/liveComma.js`. A percent in a sentence: `pctText` (`downPct` is stored uneven, 55.555556, when the down payment is typed in dollars). A short figure turns to M at 999,500, so nothing reads $1000K.

## Compliance (2026-10-28)
- Users must be 18+ (Terms §1, first-run consent line, AccountSheet checkbox).
  Markets is play money only — keep that stated wherever balances appear.
- Every PricePoint email needs the one-click unsubscribe + footer from
  `api/_ppUnsub.js` (List-Unsubscribe headers, `/api/pp-unsubscribe` link,
  NMLS, postal address). The address is read from the legacy workspace's Ops
  `campaign_settings.postal_address` (Ops → CRM → Sender & compliance);
  `MAILING_ADDRESS` env overrides.

## Flyer scans become saved Blueprints (2026-12-01)
- A flyer QR opens `/?listing=<token>`: the flyer's scenarios load as LOCAL
  scenarios under `ListingBanner` (property, realtor and loan officer, with
  headshots from Ops `/api/listing?t=&part=photos`).
- **Saving them** (`src/lib/flyerLead.js`): the banner's Save button opens the
  sign-in sheet (or saves at once for someone already signed in). After sign-in
  `saveFlyerNow` in `MortgageBlueprint.jsx` POSTs Ops
  `collab?resource=account&action=flyer-lead` with one scenario per flyer
  column (the visitor's own edits kept), and the page opens the Blueprint Ops
  answers with (`/?share=<token>`). Ops files the person with the flyer's loan
  officer; from then on it is their one shared Blueprint, like any other.
- The flyer survives the sign-in round trip two ways: `bp_flyer_pending` in
  localStorage (2 hours) and `?flyer=<token>` on the sign-in redirect. `App.jsx`
  holds its "open my shared Blueprint" switch while one is pending.
- **Say what is shared before it is shared.** The banner and the sign-in sheet
  both say that saving shares the visitor's name and email with the flyer's
  loan officer; the contact card says they may call, text or email. Someone who
  only looks is only counted as a scan, and a sign-in
  started with no flyer on screen clears any pending one. Never save a flyer
  for a signed-in loan officer.
- **Contact card (2026-12-11, `FlyerContactCard.jsx`, rules in
  `src/lib/flyerContact.js`):** asked, not forced. A signed-out (or borrower)
  visitor on the flyer's own scenarios is asked for a name plus a phone or an
  email ~20s after the welcome closes, or 2.5s after their last number change;
  "Just looking" is kept 12 hours per flyer, sent for good. `requireContact`
  on the listing makes it cover the page, keeps `?listing=` in the address bar
  so a reload asks again, and lets the visitor through if Ops fails. It POSTs
  Ops `/api/listing` (`sendFlyerContact`) with the flyer's scenarios and the
  visitor's edits. `postFlyerScan` counts one scan per browser (random id).
  Never for a loan officer, in an embed, or over the sign-in sheet. The welcome
  has its own wording on a flyer: never "no contact info" there.
- **My Pipeline's Flyers pill** (loan officers, `LoPipelinePanel`) lists the
  book's flyers from Ops `_route=my-flyers` with scans and leads each; Open goes
  to `/?listing=<token>`, the same thing a scanner sees. Flyers are not loans,
  so they stay out of All, and they are **not in the sidebar** (Christo
  2026-12-01: the rail is clients only). Scenarios are built in the flyer (Ops
  Marketing tab), never here.

## My Pipeline: title block, closing runway, journey bars (Chris 2026-12-09)
- Picked from `.claude/mockups/pipeline-reimagined.html`: option A with option
  C's runway on top. One component, `LoPipelinePanel.jsx`; CSS under "My
  Pipeline" in `index.css` (`.bp-pl`, colors passed in as `--pl-*`); the
  pure pieces are in `src/lib/pipelineView.js` (`journeyStep`, `daysUntil`,
  `runwayItems`, `runwayLanes`), pinned in its test.
- **The four counts are one navy title block** (Live, Pre-Approved,
  Applications, Funded YTD). A tap on one still filters, but nothing on screen
  says so, so **every stage is also a pill on the search row (Chris
  2026-12-31: "easily filter the loans between the stages")**: Everyone |
  Live | Pre-Approved | Applications | Funded | Flyers, each with its count.
  Both read one `filter`. This replaces the 2026-12-09 rule that kept only
  Everyone and Flyers as pills. Applications is the `lead` stage (Application
  and Qualification); the sidebar badge still says Lead. Funded YTD counts the
  year; the Funded pill counts the files funded recently, which is what it
  lists, and stays with an empty state when there are none.
- **Signed in | Not yet (Chris 2026-12-31)** is a two-part switch beside the
  pills, never another stage: it narrows the stage that is on, and every
  count on the row is what a tap would show. Ops decides (`signedInAt`,
  `invitedAt` per row, `signIns` on the answer; no `signIns`, no switch): the
  client or co-borrower by email, never a guest. A file with no Blueprint is
  in neither. Not yet lists the clients who were emailed their Blueprint
  first. Never label the rest "not sent": texts, copied links and emails from
  before 2026-12-07 are not on record.
- **Closing runway:** live loans closing soon on one line, beside a glass
  plate (dollars in process, next to close). Over the whole book or the Live
  filter only, never over a search, and not drawn at all when nothing closes
  in the next 90 days. **How far it looks is a switch in its corner: Auto |
  30 days | 60 days** (Chris 2026-12-09; the person's own, `bp_pipeline_runway`,
  Auto when never picked). Auto ends a week past the last closing
  (`runwaySpan`, never under three weeks): on a fixed 60 days a book closing
  this month sat squeezed at the left and stacked four rows high. A short
  line has weekly guides, a long one the 1st and 15th (`runwayTicks`). Keep
  the card short: 40px labels, 48px a row. Labels take up to four rows (two
  above the line, two below); a loan with no free row is its dot alone, with
  the count in the card's corner. A label opens the Blueprint when the file
  has one. Under 700px of panel (a phone, the Ops side panel) it is a list.
  "Next to close" on the plate is the next closing whatever the range.
- **Every row has a journey bar on one scale**, application to funded
  (`JOURNEY`, ten steps from the Arive status). A status that is not on the
  scale (suspended, withdrawn) shows its status pill and no bar: never guess
  a step. A live loan's date says "in N days", orange inside three weeks.
- Layout goes by the panel's measured width (`wide` / `mid` under 980 /
  `narrow` under 700), never the window.
- **It opens at once (Chris 2026-12-31: "super zippy fast").** Every tap used to
  run its own three-second Arive scan and then build every row in one go. Now
  the tab draws the last pipeline (`lastMyPipeline` in `src/api.js`: this page's,
  else the device's) and refreshes behind it when that is over a minute old; one
  scan at a time for the sidebar, the header link and the tab. Never put a wait
  back in front of a copy we have. The device copy (`src/lib/pipelineCopy.js`)
  names clients: only for the person and book that loaded it, a day at most,
  removed at sign-out. Rows are a memoized `PipelineRow`, 30 with the first
  frame and the rest in batches. An import calls `pipelineImported`, or its row
  would still say Import.

## My Pipeline sort, and the sidebar search bar (2026-12-01)
- My Pipeline has a **Sort: Stage | Recent** switch beside the filter pills
  (the pick sticks, localStorage `bp_pipeline_sort`). Stage groups by
  milestone. Recent is one list: Blueprints opened or edited most recently on
  top (`blueprintTouch`, the same feed as the sidebar's Recent), then the rest
  in stage order. Pure helpers in `src/lib/pipelineView.js`.
- The sidebar's "Find or add client" bar is **always a plain search bar**. It
  never turns into a chip for the open client: the name is already in the page
  header and on the highlighted Recent row. Closing the open client is the
  "Close <name>" row at the top of the search dropdown.

- **The search finds everyone in the book (Chris 2026-12-16).** Willard Foxley,
  saved as a lead, was on My Pipeline and not in the search: it looked through
  `borrowerList`, which is active clients only (500 at most). Every client
  search reads `searchableClients` / `thisBookClients` (that list plus Ops'
  `borrowers?fields=search`: every status, search fields only) through one
  rule, `src/lib/clientSearch.js`: every word typed, in any order, in the
  name, emails or phone. Arive files with no Blueprint are listed with Import;
  the other book's clients show for someone who works in two. Never search
  `borrowerList` directly.

## Side Notes panel (2026-12-01)
- The old spreadsheet's "Side Notes" column: a docked right panel
  (`src/components/SideNotesPanel.jsx`) with reference cards: Property tax
  (with the first-year supplemental bill, California purchases), Escrow account
  (first 12 payments), Mortgage insurance (PMI by down payment and when it
  comes off; FHA and USDA get their own rate and how long it stays), Dates
  (contract, lock, after closing), Assets (accounts, what covers closing and
  reserves), Income (each current employer's qualifying monthly figure, the
  total, DTI), Area median income (the 80% HomeReady limit against qualifying
  income), Seller net (only while the scenario is selling a home and has a
  sale price), Loan notes and a Calculator.
- **Loan notes sits on top; each person arranges the rest (2026-12-02).** A
  card folds shut from its header and moves with its up / down arrows. Order
  and folded cards are the person's own, kept on the device
  (`bp_side_notes_cards`, `cardLayout` / `moveCard` in `src/lib/sideNotes.js`):
  never in the scenario, never sent to a follower. The loan officer's panel
  says once, above the cards, that the client sees them; only Loan notes
  carries a tag (ONLY YOU / CLIENT SEES THIS).
- **Calculator** is a three-column sheet (`src/lib/miniSheet.js`): a number, a
  label, or `=B1+B2` / `=sum(B1:B5)` / `=price*20%` worked out by
  `lib/noteCalc.js`, the same math as a Notes calc line. The typed cells save
  with the scenario under `sideNotes.sheet`, so the client sees them; someone
  who can only read gets the card once something is on it.
- The Income card's rows are `calc.incomeRows`, built by the same
  `incomeMonthlyOf` that sums qualifying income, so a row can never disagree
  with the total.
- **Area median income is FHFA's file, every county** (`src/data/countyAmi.js`,
  2026 figures in effect from 2026-06-13, read through `getCountyAmi(state,
  county)`). It is GENERATED by `scripts/gen-county-ami.mjs` from the median
  family income file FHFA gives Fannie and Freddie each spring (Freddie Mac
  posts it with its AMI bulletin): regenerate when the next year's file is out,
  never hand-edit or guess a county. A county split between two income areas
  has no figure, and the card says the limit depends on the address.
- **Loan notes is the Notes tab's page, not a second notes store.** The card
  reads `notesApi` (Ops storage, never `state_data`), its quick-add appends a
  text block to that page, and a borrower's panel has the card exactly when
  they have the tab ("Visible to client" on, something written). The loan
  officer's card says ONLY YOU until that switch is on.
- **Views, not copies.** Every figure is one the Blueprint already calculates;
  the math helpers are in `src/lib/sideNotes.js`. The only stored inputs are the
  scenario's `sideNotes` (seller's tax bill, ratified date, contingency days,
  lock date and days). Never give one of them a made-up default: the
  supplemental estimate stays blank until the seller's bill is typed in.
- The Costs tab's Escrow Calendar and the panel share `escrowSchedule`. It
  starts at the first-payment month and only counts what is escrowed. It still
  assumes December and April tax installments in every state.
- **Docked panels mount inside the app shell, under the top bar (2026-12-03).**
  The shell is its own stacking context (`position: relative; z-index: 1`), so
  a dock on `<body>` beat everything in it whatever the numbers said: Side
  Notes and the tax site covered the What's new card, the account menu and any
  in-app popover that reached them. Side Notes, the tax site and the Live PDF
  now portal into `#bp-dock-layer` (`dockEl`, `src/lib/layers.js`: `DOCK_Z`
  890 under `HEADER_Z` 900). A full-screen panel (a phone) still mounts on
  `<body>`. A new docked panel goes into the same layer, never onto `<body>`.
- **One dock at a time.** The Live PDF and the tax site sit on top of Side
  Notes; opening Side Notes closes both. Desktop opens it from the top bar's
  Side Notes pill, a phone from the More sheet (a top-bar button squeezed the
  scenario name). Not in the Ops side panel or the split-view pane.
- **Live follow** rides on presence like the tax site: `side_panel`,
  `side_card`, `side_off`. It opens, scrolls and closes on a follower's screen,
  which for a borrower means only while the loan officer is presenting. Only a
  person's own open and close are remembered (`bp_side_notes_open`), and a
  phone never reopens it on load. Borrowers read; the loan officer edits.
  Pointers and field outlines do not reach inside the panel yet.

## Qualifying sections on the Overview (2026-12-02)
- Order on a purchase (Chris 2026-12-02, after a mockup and an LLM council):
  Quick Start → Monthly Payment → **Pre-Qualified?** → Add to this Blueprint →
  Costs → Assets → Credit → Debts → REO → Income → **Debt-to-Income (DTI)** →
  **What Can I Qualify For?** → Tax Savings. The payment comes first, and the
  house is the next thing after it: under Costs it sat about seven phone
  screens down, and above the payment it pushed the payment off the first
  screen. A refinance keeps Pre-Qualified? after Costs, where it heads the
  Qualifying step. `QualifyContent` renders all three through its `part` prop
  (`pillars` / `dti` / `afford`); no `part` is the standalone Qualify tab,
  which stacks them. The sidebar's jump list (`OVERVIEW_SECTIONS`) must match.
- Monthly Payment's small "Qualification" pillar row is hidden on a purchase
  in the Overview (`hidePillarRow` on `CalculatorContent`): the section right
  under it and the top bar already show the pillars. The loan strip spans both
  columns there. A refinance and the standalone Calculator tab keep the row.
- **A pillar cleared off screen pulses in the top bar (2026-12-02).** When a
  pillar clears while the house is not on screen, its check in the top bar (the
  status pill on a phone, which reads "View house") pulses for 8 seconds and
  a tap goes straight to the house instead of opening the pillar list. The
  house holds the new stage until it is on screen, so the build plays on
  arrival (`PillarHouse` follows `built` only while in view). Nothing pulses
  while a file or scenario is loading in. Rules in `src/lib/pillarPulse.js`,
  state in `UnifiedHeader.jsx`, ring is `.bp-pillar-pulse` in `index.css`.
- Pre-Qualified? holds only the five pillars and the house they build
  (`src/components/PillarHouse.jsx`, CSS under `.bp-house` in `index.css`):
  each cleared pillar adds a stage (foundation, framing, walls, roof) and only
  a full set makes it a home. Nothing else goes in that section. The FICO
  slider that lived there is gone: the score is set in Quick Start and Credit.
- **Area Median Income is its own card in the DTI section (Chris 2026-12-02),
  a full-width band under the table and the ratios on desktop (Chris
  2026-12-06)**: the Debt to Income Summary and Qualifying Ratios sit side by
  side at one height, and the band runs under both. Stacked under the ratios
  it made the right side twice as tall as the table. The band is the bar: each
  line's dollar figure under its tick (80% HomeReady, 100%, 120%), the year's
  income on the top line, the two under / over answers side by side at the
  foot. Under 820px of section (`AMI_BAND_MIN`, measured) and on a phone it is
  the stacked card with its rows. It reads `calc.amiAnnual` /
  `calc.homeReadyLimit`; never put it back as a column of the summary table. The
  summary has no Total Annual row (Chris 2026-12-03): the year's income is
  small type on the Total Monthly Income line, and annual debts are not shown
  at all. Min, Max and both Delta lines carry their arithmetic in 10px gray
  type, right-aligned and leading into the figure ("$20,000 × 50% = $10,000",
  `math` in `QualifyContent.jsx`, Chris 2026-12-09; a phone puts it on a
  right-aligned line under the figure): keep it subtle, never bold or colored,
  never back beside the label.
- **Two income lines, two different things (2026-12-02).** 80% of the median is
  HomeReady: 3% down without being a first-time buyer. The first-time buyer
  line is 100% of the median, 120% in a high-cost county (loan limit above the
  baseline; Alaska, Hawaii, Guam and the Virgin Islands stay at 100%):
  `calc.fthbAmiPct` / `calc.fthbAmiLimit` / `calc.amiHighCost`. It is Fannie
  and Freddie's waiver of upfront pricing fees (FHFA, October 2022), not a 3%
  down rule: a first-time buyer has no income limit for 3% down. The app shows
  the line; it does not price the waiver.
- The Debts section's Household Interest Rate card folds down to its tab with
  the rate beside it (`bp_household_rate_open`, the person's own, kept on the device).
- **What Can I Qualify For? is rows, not two uneven columns (Chris
  2026-12-02)**, `QualifyFor` in `QualifyContent.jsx`: the headline band (max
  price, why it stops there, down / loan / payment / DTI, Apply to Calculator),
  then two cards of one height (What sets your max | Quick scenarios), then
  Pre-Qualified vs Pre-Approved with its two halves side by side. Columns go by
  the section's measured width (`lib/useWidth.js`, two across from 760px). A
  bar under each limit shows how much of it the max price uses; a full bar is a
  limit that binds. At the loan limit with cash to spare the solver sets
  `jumboDownShort`: the cap is the loan limit (Jumbo's 20% down is out of
  reach), never "the 5% minimum down".
- DTI is named for the test the loan qualifies on (DSCR, Asset Qualifier).
  What Can I Qualify For? is purchase only and carries pre-qualified vs
  pre-approved. The guided walk's "Qualify" step anchors on the DTI section.

## PricePoint in Blueprint: a line under the price (Chris 2026-12-02)
- The "Guess this home" card (`PricePointTeaser`, a for-sale home in the ZIP)
  is gone from the Overview, phone and desktop, after a council
  (`council/council-report-2026-12-02-pricepoint-banner.html`): it sat in the
  payment numbers on a phone, showed up in the loan officer's screen share, and
  put a competing listing in front of a realtor's client.
- In its place, `PricePointPriceCheck` is one quiet line under Purchase Price
  on a purchase: "Homes near $1.5M have been selling in Rockridge. Guess what
  they went for". It counts recent **sold** homes (same ZIP, ±20% of the price,
  12 months, the market's own city) from `/api/sold-comps`, the pool the Sold
  game plays, and shows only with 3 or more. Never a for-sale listing, and no
  count in the copy (the game loads more once open, so a number would disagree).
- Who sees it is `priceCheckOk` in MortgageBlueprint.jsx: borrowers and visitors
  only. Never the loan officer, never while a loan officer is presenting, never
  on a flyer Blueprint, never embedded. Closing it hides it for that ZIP for
  good (`bp_pp_pricecheck_off`, on the device).
- The tap opens PricePoint's Sold picker through `openApp("pricepoint", "free",
  { zip, price })` → PricePoint's `soldPreset`: the ZIP's market, its
  neighborhood checked, the Sold price range set to ±20%. Play is one tap.
- **Counted (2026-12-02):** shown (once per ZIP per page load), tap and
  dismiss go to `public.ui_events` (event `pp_price_check`) through
  `api/ui-event.js` / `src/lib/uiEvent.js`, with device, borrower or visitor,
  and the market. Counts only: no ZIP, IP or identity. Table is
  `migrations/028_ui_events.sql` (pasted by hand). New events must be added to
  the endpoint's allowlist.

## Add rows are quiet links (Chris 2026-12-02)
- Once a table has a row, adding another is a link row at the foot of the
  card ("+ Add account" / "+ Add debt" with a short hint, `AddLinkRow`), the
  same as Income's "+ Add employer" and "+ Other income". Never the
  full-width dashed bar. The empty table keeps its big button. The Fannie Mae
  3.4 import link (loan officers) sits on the right of that row.

## PricePoint in the split pane, and Add to Blueprint (Chris 2026-12-04)
- **The split-view pane is a desktop surface.** PricePoint in the right pane
  (`fill`) used to be the phone layout stretched wide: a cropped strip of
  photo and half a screen of nothing. It now decides by its own measured
  width (`availW`): from `PANE_DESKTOP_MIN` (600px) it gets the desktop
  views, the two-column card from `TWO_COL_MIN`, and the phone layout only
  when the pane is dragged narrower. In the pane the photo | map row takes
  all the spare height and shows the whole photo over a blurred copy
  (`contain`); the full window keeps its 4:3 cap. The whole card fits one
  screen beside Blueprint: never bring back a page scroll there.
- **Prediction locked** on desktop and in the pane is a full-height screen
  (the whole photo on top with the address on it; the call, list price, vs
  list and status; Challenge a Friend | Next Property). Phones keep the
  small card.
- **Add to Blueprint** (`renderAddToBlueprint` / `blueprintHome` in
  `PricePoint.jsx`, `addHomeFromPricePoint` in `MortgageBlueprint.jsx`): on a
  For Sale card and on the locked screen. It fills the open scenario with the
  price, address, ZIP (so the county), property type and the HOA dues **when
  the listing states them** (`hoaMonthly` from `api/propertydetails.js` /
  the Redfin rows; never a guess, and a different home never keeps the last
  one's dues). Insurance goes back to the estimate for that price and type.
  Full screen, Blueprint opens and a toast offers Undo. The tab bar's
  Blueprint button uses the same handler. It always fills the open scenario
  and never makes a new one (Chris 2026-12-04). "Multi Family" has no unit
  count, so the property type is left alone.
- **The tax bill is never pulled automatically (Chris 2026-12-04).** A home
  from PricePoint starts clean on taxes (the last home's rate, fixed charges
  and seller's bill never ride along) and the Tax line in Payment Breakdown
  shows a **Pull tax bill** pill, which pulses (`taxBillNudge`) until it is
  used. A lookup is spent only on a home someone really wants: the county
  sites and the listing data both have limits.
- **The PricePoint scenario: Blueprint follows the home in the pane (Chris
  2026-12-04).** With PricePoint in the split pane, the calculator becomes a
  scratch copy of the open scenario that follows the For Sale home on screen
  (`onHomeView` → `followPpHome`). The property side (price, address, type,
  HOA, insurance) is that home; the loan side (down payment **percent**,
  rate, income, debts) carries from home to home, so conventional ⇄ jumbo
  flips with the price on its own. A held loan amount (`loanLock`) lets go in
  the scratch copy. Purchases only, never read-only, never while the map
  itself is on screen.
  - **Nothing browsed is ever saved.** `ppBaseRef` holds the real scenario;
    while it is set `getState()` returns that base (so autosave, cloud save,
    live sync and scenario switches all write the real one) and `liveState()`
    is what is on screen. Any `loadState` ends the scratch copy, and the
    automatic scenario rename is off while it shows (the address on screen is
    not the saved one's). New code that saves must go through `getState()`.
  - The banner over the calculator (`ppFollowBannerEl`) names the home and
    carries **Keep this one** (`keepPpHome`: saves the home as its own
    scenario beside the original, named like any other scenario; local, cloud
    and borrower each have their own path) and **Stop following** (back to
    the open scenario as it was; the choice sticks, `bp_pp_follow`, and the
    banner then offers Follow homes). Closing the pane also puts it back. In
    the pane, PricePoint's Add to Blueprint reads Keep this one while
    following.
- **Map button by the Quick Start address (Chris 2026-12-04).** "It was on
  Main Street, I don't know the number." A blue Map pill beside the address
  (and the ZIP while still shopping) opens PricePoint's For Sale map of the
  ZIP's market in the right pane (`openHomeMap` → `mapPreset` in
  `PricePoint.jsx`; full screen on a phone). A pin opens the home, and the
  follow above brings it into the calculator. Only where PricePoint has homes
  (`isPricePointZip`); never on a refinance, a flyer Blueprint or embedded.
  It is the person's own tap, so it shows for loan officers too (unlike the
  price line under Purchase Price).
- **Request this city (Chris 2026-12-04).** Where PricePoint has no homes
  yet, the Map button's place holds a quiet "Request this city" pill. It
  opens an email line under the field (the person's own email is filled in
  when signed in) and says a new city usually opens in 24 to 48 hours.
  `POST /api/pp-city-request` stores it (`pp_city_requests`, migration 030:
  city, state, ZIP, email; one row per person per city), emails the alert
  address (`CITY_REQUEST_ALERT_EMAIL`, else Chris's Xpert inbox; reply-to
  is the person; both emails are the branded PricePoint card, never bare
  text: Chris 2026-12-05 "every email should be a branded email") and Ops lists it for admins (City Requests tab). The daily
  cron (`notifyOpenedCities` in `api/_cityRequests.js`, called from
  `cron-deliver`) emails each person once, the morning after their ZIP is
  inside a market, with the one-click unsubscribe (`pp-unsubscribe` marks the
  request). Until 030 is run the alert email is the only record.
- **Opening a city** = an entry in `LAUNCH_MARKETS` (`src/lib/ppMarkets.js`;
  only ZIPs whose postal city is the market's name, and no ZIP in two
  markets), a `pp_markets` row (a migration like 031; guesses, dailies and
  new players have foreign keys to it), the market in `pp-daily.js`
  `MARKETS`, `cityToMarketId` in `sold-comps.js`, the seed / pump / enrich
  lists in `cron-pool-seed.js` and `cron-resolve.js`, and `MARKET_COUNTY` /
  `STATE_TAX_RATE` in `PricePoint.jsx`. Austin, TX was the first (2026-12-04).
  Every provider search is "<city>, <state>" through `stateForCity`: the
  pipeline used to say CA everywhere, so never hard-code a state again.
- **Presenting follows the home too (Chris 2026-12-04).** The scratch copy is
  never saved, so it cannot reach a follower through the scenario. While the
  loan officer presents, it rides with where they are (`pp_follow`: the home,
  plus down payment, loan type, term and a typed rate). A follower's
  calculator shows the same home at the same figures under a banner
  ("<name> is showing you this home"), needs no pane of its own, and on a
  desktop opens the home in its own PricePoint pane (`showPreset`). While it
  is the presenter's (`ppRemoteRef`) the follower's own PricePoint cannot
  move it; it ends when the presenter stops following, keeps the home or
  stops presenting. Tested by simulation only: a real check needs two people.
- Local testing: `vite.local.config.js` in a clone should answer non-GET
  `/api/*` itself, or a test guess is written to the live board.

## Rate: follows the market, plus the loan officer's adjustment (2026-12-02)
- The rate follows today's published rate for the loan type and term until
  someone types one (`rateCustom`, saved per scenario). A product tile puts it
  back on the market; an "est." tile or 5/1 ARM is a custom rate. APR is a
  figure, never a field.
- **One adjustment per product on a Blueprint** (`rateAdjs`, keyed by loan
  type and term with `adjKey`, `src/lib/rateAdj.js`, after the council in
  `council/council-report-2026-12-02-rate-spread.html`): the loan officer adds
  or takes off up to 1.50% in 0.125 steps, with a reason, from "Adjust" in the
  Today's rates line. Switching products picks up that product's own
  adjustment, or none (Chris 2026-12-02: an investment-property add-on is
  conventional pricing, not FHA). A typed rate still wins. Never an
  account-wide grid of adjustments. FHA / VA / USDA offer no investment or
  second-home reason.
- **The borrower sees it only when there is one** (Chris 2026-12-02: no
  adjustment, no notice), in plain words under the rate: today's
  average, "<LO>'s adjustment · reason", their estimated rate, NMLS, "An
  estimate, not a rate lock". Never hide an adjustment inside the rate.
  Only signed-in loan officers set it (`canAdjustRate`), never on a flyer.

## Rate & Points: the shortlist, then the matrix (Chris 2026-12-15)
- **A client sees the shortlist, never the matrix** (`components/RateShortlist.jsx`, "Your rate options"): the starred rates side by side and one slider, how long will you keep this loan. The slider's track is colored by whichever rate costs least at each point, and that rate's card wears the glass. The PDF page is the same shortlist with a by-year table. The loan officer gets it on top ("Best-value rates") and the matrix under it. The lender's comp is on neither.
- **Stars are automatic until tapped** (`src/lib/rateShortlist.js`, pinned in its test to Chris's own three picks): a step from the rate above that breaks even inside 36 months is worth taking, and the last one in a run is starred. `rateLadder.stars` holds only the loan officer's own changes. A rate to skip can't be starred. **Nothing over 2.25 points is ever starred automatically** (Chris 2026-12-22, `AUTO_STAR_MAX_PTS`: a full lender sheet starred 5.625% at 6.138 points and 5.125% at 8.798); the loan officer can still star one by hand.
- **Best value and cheapest are two questions.** Which costs least depends only on the hold, after tax. A starred rate may never be the cheapest (par often isn't): its card says "Middle ground", never an invented window. The loan officer is told when an unstarred rate would cost less.
- **The matrix opens on rates up to 3 points of buydown (Chris 2026-12-22)**, since a pulled lender sheet carries every rate: "Show more rates (N)" at its foot brings the rest, "Show fewer rates" takes them away (`MATRIX_MAX_PTS` in `RateLadderContent.jsx`, `useSharedOpen("ratepts.more")`). A starred rate, par and the rate in use stay on the short list whatever they cost. Credits are never trimmed.
- **No divider bars in the matrix** (above par / below par: tried twice, "redundant and clunky"). Par is a tag and two blue lines, on a Highlight par switch. Key figures show by default; the tax and return columns are behind Columns. A phone gets stacked rows.
- **Hide on the lender pricing row (Chris 2026-12-16)** takes the whole row (sheet and comp) and the comp note in Down Payment Assistance off the screen for a screenshot or a screen share. It stays off on that device, every scenario and reload (`bp_lender_pricing_hidden`), until the small eye beside Highlight par, or where the note was, brings both back. One switch, `src/components/CompHide.jsx`: anything new that shows the comp reads `useCompHidden`. The eye never says comp or lender pricing: a client may be looking at it.

- **The lender's sheet is shared by the book's loan officers (Chris 2026-12-17: "i want Peter or any licensed LO to be able to update the rate sheet too").** `src/lib/useLenderSheet.js` reads and saves it on the file through Ops `_route=lender-sheet` (`api/_lenderSheetCore.js` there: roles admin / lo / team_lo, never an assistant, a processor or a support grant), comp included. Never on the scenario, which the client's link reads. Anyone refused, or a scenario that is not in the cloud, keeps it on the device as before. A sheet left on a device from before is not sent up by itself: "Share with the loan officers".
- **A sheet fills the matrix by itself** when the matrix is empty or estimated and the comp is settled (over 0, or lender paid), and a matrix showing the sheet follows its comp. Otherwise an orange line on top says it is not in yet. Real pricing already there is only ever replaced by a tap.
- **Comp is added to the price, or Lender paid** (`comp.paidBy`): lender paid comp is already in the sheet's prices, so it is recorded and nothing is added.
- While the row is hidden, a plain "Rate sheet" pill beside the eye still opens it (Chris could not find where to add a screenshot). Same rule: no word about comp on it.

## Locked rate sheet: the Rate card in contract (Chris 2026-12-15)
- **A lock holds the day's whole rate sheet, never one rate** (Chris: "You're not locking into just one rate. You're locking that rate sheet."). One "Lock this sheet" in Rate & Points, or "Lock the rate sheet" on the Rate card; never a Lock per row, never "6.625% is locked". The rate in use is the scenario's own `rate`.
- **The client can change the rate too**, and its points or credit move with it ("I want them to play around with it"). A tap is real (payment, cash to close, saved, in the Changes tab), never gated on the loan officer.
- Stored as `rateLock` (`src/lib/rateLock.js`, pinned in its test): a frozen copy of the sheet (rates and the borrower's points, never the comp), the loan type and term. A newer or edited sheet never changes a locked file: the client's shortlist and the PDF read the locked one (`shownLadder`) until the loan officer locks the new one. An estimated ladder can't be locked.
- **The dates come from Arive (Chris 2026-12-15):** Arive's lock date and lock expiration ride on the client's live loan (`live_loan.key_dates`, written by Ops after each live sync); the days are the difference (`ariveLockDates` in `src/lib/sideNotes.js`). A view, never copied over the scenario, so an extension in Arive shows by itself. Only for the same kind of loan (a purchase lock never reaches a refinance). With no lock in Arive, or after "Type them instead" (`sideNotes.lockOwn`), they are Side Notes' own `lockDate` / `lockDays`. Read `lockNotes` in `MortgageBlueprint.jsx`, never `sideNotes.lockDate`, and never store a copy on the lock.
- Arive stamps the first day at midnight and the last at 11:59pm in the lender's zone (Eastern or Pacific): Ops reads the first in Eastern and the last in Pacific (`lockDays` in `_liveLoanSnapshot.js`). In UTC the last day came out a day late.
- **The card** (`src/components/LockedRateCard.jsx`) replaces the rate box and today's tiles on every width, purchase and refinance: the lock, days left, a line from lock to last day to closing, "Using 6.625% · APR" in one fixed spot, then **the starred rates only** (plus the one in use when it isn't starred). Short of closing is an orange Note, expired is red and hides the options. Under 300px (a refinance with the live PDF docked) it is the compact layout.
- The "runs out before closing" alert has an X for the loan officer (Chris 2026-12-17). It clears for everyone on the file (`rateLock.shortOk`, one pair of dates); a new lock date or closing date brings it back. The orange pill and the hatched line stay, and the expired alert can't be cleared.
- A different loan type or term gets the ordinary card under a "Rate lock · different loan" note. All In One and a standalone HELOC have no lock.
- Rate and points always move through `rungFields`. A credit is stored in dollars, so `creditForLoan` moves it when the loan changes; one typed by hand is left alone.

## One rate sheet per down payment (Chris 2026-12-21)
- "Would the rate change if I put less down?" On Willard Sample's file a sheet priced at 20% down ($800,000) showed the client 7.125% with no points at 5% down, where it cost 1.553 points. Pricing is not a fixed offset: the product changes (no MI at 80% and under, MI above it, high balance past the conforming limit) and so do the LTV adjustments. **Each down payment needs its own priced sheet, and a sheet is never shown at a down payment it was not priced for.**
- **One engine, `src/lib/downPricing.js`** (pinned in its test to his four sheets, to the cent). `rateLadder.priced` is what the matrix was priced for ({ loan, ltv, down, cls }); `rateLadder.alts` holds the other down payments' sheets as borrower prices (rate + points, comp in, like the rungs). A sheet fits (`fitsPricing`) in the same LTV pricing band on the same side of the county's loan limits. `sheetNow` is the one answer to "which ladder is shown at today's loan": the matrix, another down payment's sheet, or none (`misfit`).
- **Where the lender's rows live:** the Ops lender sheet's `alts` (loan officers only, `cleanLenderSheet` in loan-pipeline). In Lender pricing a pasted sheet whose loan amount is not the main sheet's is kept as that down payment's sheet; one with no loan amount takes the "% down" box. The main sheet's comp goes on every one. The client price is always raw plus comp; raw is never on the scenario.
- **The guardrail:** the client's shortlist, the locked Rate card (`rateLockApi.options` / `misfit`) and the PDF read `effSheet` in `MortgageBlueprint.jsx`. With no sheet for the down payment they show a "Rates · down payment" Note and no options. The loan officer's matrix stays the main sheet, under a note saying which sheet the client sees. A ladder typed by hand has no `priced` and is never held back. Purchases only.
- **The rate in use follows the sheet** (`followSheet`, one effect, replaces the old credit-follows-loan effect): when the down payment moves the loan onto another sheet, points or credit go to that sheet's price for the rate, only when the figures on the scenario were the old sheet's (typed points are left alone).
- **"What if they put less down?"** (its table has equal columns and the lender's product name wraps under the loan, so every down payment shows without a sideways scroll; `components/DownCompare.jsx`, loan officers, conventional purchases, shown once two down payments are priced; **at the foot of Compare, above Save or Send, since 2026-12-22**: it left Rate & Points, which keeps one line linking to it. Its **why lines** are offered to the comparison email as a "Why the cost changes" chip, on unless switched off (Chris 2026-12-22) (`clientWhy` in `downPricing.js` → `onText` → `recap` on `CompareSend` / `RefiSendComposer`, drawn by `recapHtml` in `lib/refiEmail.js` as a panel under the board). Never the per-down-payment figures there: the board above already has them and Chris called the repeat redundant; and the band is said as "a higher pricing tier", never loan-to-value. The text box stays a text to copy. Chris likes the why lines and one rate across every down payment: keep both. It prices off the lender's sheets, never the published market rate, which has no points behind it): one rate across every priced down payment, dollars on each column's own loan, P&I, mortgage insurance, cash to close, the difference from the most down, a why line per column (`whyLine`) and a text for the client (`clientText`, no comp, no lender price). Mortgage insurance is the scenario's card, never its one-off typed rate. Cash to close is `cashAt` in `MortgageBlueprint.jsx`: this Blueprint's own, moved by the down payment, points or credit, prepaid interest and a percent origination fee; title and escrow fees are held.
- The 0.38% he saw at 95% is the Radian card, the default; UWM's card (`pmiSource: "uwm"`) gives his 0.10 / 0.15 / 0.19. Radian stays the default (Chris 2026-12-21: "Keep Radian"); UWM's card is a per-scenario pick.
- A rate lock holds the main sheet only; the other down payments' sheets ride on `rateLadder.alts`. The lock keeps its own `priced`.
- Not built: the client seeing the comparison, a pull from Arive (its API has no pricing), "same cost, different rate" beyond the Closest to no points row.

## Pricing tab: the file's pricing book (Chris 2026-12-21)
- "A pricing tab that's only available to the loan officers where we plug in the matrix ... as the down payments change and the scenarios change, it pulls in the pricing." A sidebar tab (`src/components/PricingTab.jsx`, key `pricing`, in `LO_ONLY_TABS`, shown with Changes: `canSeeChanges`) holding every lender sheet priced for one client, with one comp for the file. Never for a borrower, and a follower is never pulled onto it.
- **Stored through Ops, keyed by the client**: `usePricingBook(borrowerId)` (`lib/useLenderSheet.js`) reads and saves `_route=lender-sheet&borrower_id=` (loan-pipeline `cleanPricingBook`, the same loan-officer-only guard as a scenario's sheet). Each sheet keeps what it was priced for: `sheetLoan` and `f` { price, loanType, term, occ, prop, cls }. The kind of loan is the open scenario's when the sheet is added.
- **A scenario pulls** (`bookForScenario` in `lib/downPricing.js`, applied by one effect in `MortgageBlueprint.jsx`): the sheet that fits is the matrix (`rateLadder.rungs` / `priced`), the file's other sheets for the same kind of loan ride as `rateLadder.alts`, and `rateLadder.book` marks the ladder as pulled. Only borrower prices are written, and every rate on the sheet comes over (never trimmed around par, Chris 2026-12-21). The pull runs on a loan officer's device, so a scenario no loan officer has opened since a sheet was added has not pulled it yet.
- **Fit is now three things**: LTV pricing band, loan class, and the kind of loan (`priced.prog` = `progKey` of loan type, term, occupancy, property type). `pricingNow` carries `prog`; a ladder from before has none and is not held back on it. A condo, an investment property, a 15-year or FHA never shows a primary single-family 30-year conventional sheet. The loan type in the key is `calc.loanTypeName`, so a CalHFA loan is its own kind and never pulls a conventional sheet.
- **The tab's sheets win on every scenario of their kind of loan (Chris 2026-12-22: "It should be on all of the scenarios").** Superseded the first day's rule that a scenario's own rates were left alone. With a sheet on the tab for the scenario's kind of loan, the pull replaces rates typed by hand and a sheet the scenario kept itself; a **rate lock's frozen sheet becomes the pulled one** (`rateLock.sheet` / `priced`; the lock's dates are untouched), so the client's locked Rate card shows it; and **the rate in use takes its points or credit off the sheet that fits the loan** when that rate is on it. A scenario keeps its own rates only while the tab has no sheet for its kind, or while its switch is on Manual. **Rate sheet | Manual is a switch per scenario** (Chris 2026-12-22: "there should be option/button/toggle to pull from the rate sheet or manual pricing"; `rateLadder.manual`, `pricingSwitch` in `MortgageBlueprint.jsx`, drawn by `components/PricingSource.jsx` on the Rate & Points lender pricing line and on the Pricing tab's scenario note): Manual stops the pull and brings back the scenario's own lender pricing panel; Rate sheet pulls again. Offered only where the tab has a sheet for the kind of loan. Rate sheet when never picked. An edit to a pulled matrix is undone at the next pull: change the sheet on the tab. "Bring into Pricing" still moves a scenario's own sheets into the book.
- In Rate & Points a pulled ladder shows one line, "Lender pricing · pulled from this file's Pricing tab", in place of the lender pricing panel. The Hide switch (`CompHide`) blanks the whole tab except the statement reader.
- Sheets from different days in one group get an orange line.
- **A locked loan's sheet is read off the locked final price (Chris 2026-12-22).** The lender's page then prints locked base, locked final, today's base, today's final; the file prices off the lock, never today's column (`locked_final_price` in `api/pricing-read.js`, `rowsFromReading` / `parsePricingText` in `lib/lenderPricing.js`, which return `locked`). Columns are never mixed: once one row has a locked price, a row without one is dropped.
- **Each sheet keeps what it was read from (Chris 2026-12-22: "we should be able to see the screenshot its pulling from").** The screenshot (shrunk to a JPEG under about 650 KB, `imageToKeep`) or the pasted text is saved through Ops beside the book, one row per sheet (`lib/sheetShot.js`, `_route=lender-sheet&borrower_id=&shot=<sheet id>`, the same loan-officer guard), and the sheet carries `shot: "image" | "text"`. "View screenshot" / "View pasted text" on the sheet's row fetches it on demand and shows it beside the rates table from 980px of tab, above it when narrower. Never put the picture in the book itself: the book loads with every client. Ops removes a source once its sheet is gone. The whole frame is kept, so anything else in the screenshot is too. Sheets from before, and ones brought in from a scenario, have none.
- Not built: mortgage insurance read off the screenshot, editing a sheet's kind of loan after it is added, pushing a new sheet into scenarios that are not open.

## Escrow add-on on a rate sheet (Chris 2026-12-23)
- "There's also a 0.125 add-on for escrows ... if they want to include them, that hit goes away" (a NewRez Smart Edge file). A sheet on the Pricing tab can carry `escrow: { pts, basis }` (`escrowAdj` / `escrowShift` in `lib/lenderPricing.js`): the points the lender adds when the borrower pays tax and insurance themselves, and whether the sheet's own prices were quoted with the hit in (`waived`) or not (`escrowed`). Typed by the loan officer on the sheet's row ("No escrows adds"), never read off the sheet; 0 means no add-on. Ops keeps it in `cleanPricingBook`.
- **Escrowed means tax AND insurance in the payment** (`pricingEscrowed` in `MortgageBlueprint.jsx`, on `pricingNow.escrowed`); tax alone is still a waiver. `bookLadders(book, { escrowed })` prices each sheet for the scenario's answer, and the pull writes `rateLadder.escrow = { pts, escrowed }` (what every rung is priced for now; an alt carries its own `esc`).
- **The client's own switch works too.** With no pricing book on the device, `escrowReprice` moves every rung by the add-on when `rateLadder.escrow.escrowed` disagrees with the scenario (one effect beside the pull; a locked sheet moves with it; the rate in use follows through `followSheet`, so typed points are left alone). It must give the same figures as the pull (pinned in `downPricing.test.js`): change one, change both.
- **It is said where the rates are (Chris 2026-12-23, the same day):** `components/EscrowHit.jsx`, on top of the Rate card and inside the locked Rate card above the options (`extra`), only for a sheet with an add-on: a small "Tax and insurance in the payment" switch (both in, or both out; the same pick as the chips), and a red Note while either one is paid outside ("Escrows · 0.125 point hit", a label Chris likes: keep it; the dollars as a one-time closing cost, "both have to be in the payment to avoid it"). FHA / VA lock the switch on. Read-only files get the note without a working switch. **Anyone can clear the red note for themselves (Chris 2026-12-23: "anyone can clear the alert for themselves, not just the loan officer")**: its X or a swipe, kept on the device per scenario and add-on (`bp_escrow_hit_off`), never on the file, so one person clearing it never hides it from another. A different add-on brings it back. The switch row and its red "+0.125 pts" always stay.
- **It is a cost, never the rate (Chris 2026-12-23: "the eighth of a point hit ... is to the cost, not to rate").** Every wording says points paid at closing, a one-time cost, the rate unchanged: never "adds 0.125 points to every rate" or anything that reads as a higher rate.
- **Never hide it**: the line under the payment card's Tax / Insurance switches says what it costs ("This lender charges 0.125 points ($1,250) for that") or saves, and Rate & Points says whether the add-on is in the prices (`escrowAddOn`). Purchases only.

## Non-QM loan type: today's rate plus 0.75% (Chris 2026-12-09)
- A loan type after USDA, for the non-QM loan that still qualifies on income
  (bank statement and the like). DSCR and Asset Qualifier keep their own
  types and still ask for the lender's quote.
- **The rate follows today's published conventional rate for the term plus
  0.75%** (`RATE_SPREAD` in `src/lib/liveRates.js`; `liveRateFor` returns the
  rate with the spread in it, `publishedRateFor` the rate under it). A typed
  rate still wins, and the loan officer's adjustment goes on top.
- **Never hide the spread.** The Rate card status reads "Today's 7.35% +0.75%
  Non-QM", the 30yr (or 15yr) tile is the lit one with "you: 8.10%", a
  "Rate · Non-QM" note sits above the card, and a borrower's breakdown has
  a "Non-QM pricing" row.
- Qualifies on DTI (50%, the loan officer can change it), no monthly mortgage
  insurance, reserves with the Jumbo haircuts, 10% minimum down like Asset
  Qualifier. The down payment and DTI figures are placeholders Chris has not
  confirmed: ask before treating them as a lender's rule.

## CalHFA is a loan type, and the Rate card lists its options (Chris 2026-12-16)
- "CalHFA Conventional / FHA / VA" sit after USDA in the Loan Type menu, on a
  California primary purchase. `loanType` stays the first loan's own type
  (its mortgage insurance, limits and funding fee are that loan's);
  **`dpa.applied` is what makes it CalHFA**: `none` (the CalHFA loan with no
  help), `mh`, `acc`, `z2`, `z3`; null is an ordinary loan. Ask
  `calhfaOption()` / `calc.calhfaKey`, never `dpa.applied` alone (a refinance,
  another state or a Jumbo is not CalHFA), and show `calc.loanTypeName`,
  never `loanType`, where the product is named.
- **The rate follows CalHFA's posted rate for the option in use**, never the
  market average, until someone types one ("Use CalHFA's 7.125%" goes back).
  No loan officer adjustment and no rate-sheet lock on it. CalHFA's page
  unreadable, or N/A for that option: the card says so and the rate stays put.
- **The Rate card lists every option** (`components/CalhfaOptions.jsx`): rate,
  whole monthly payment and cash to close, in place of the market tiles, at
  every width. A tap makes it the loan. The figures are sized on this
  Blueprint's own loan and prepay interest at each option's own rate, so a
  row reads exactly what the top bar will after the tap: keep it that way.
- `pickCalhfa` / `leaveCalhfa` in `MortgageBlueprint.jsx` are the only ways in
  and out (the menu, the rows, Apply in the section). The down payment is
  kept unless it is under CalHFA's minimum: 3%, 5% on a high balance loan,
  3.5% FHA, 0% VA (`calhfaMinDown`). Term is 30 years.
- The FICO, Down and DTI pillars use CalHFA's own limits on it. Its high
  balance fee is not modeled; the card says so on those loans.

## Rate card: two panels on a desktop purchase (Chris 2026-12-02)
- **Superseded 2026-12-06 (Chris: "APR should be in line with your rate"):** the left panel is gone. `rateTwoPanel` is now one tinted row at every width: YOUR RATE and APR labels on one line, the 128px rate box with the APR figure level with it, the status / Adjust on the right (under them when the card is under 470px), then the tiles at their own height (no more `fill`: stretched tiles spilled out of the card on a wide screen). The notes below about the panel's contents still say what goes in the row.
- Picked from side-by-side mockups (`.claude/mockups/rate-card-options.html`).
  Left, a tinted panel (`T.subFoot`) the size of one rate tile column: YOUR
  RATE in a modest field (`Inp sm lg`, 19px). Keep it small: the bigger the
  rate box, the more it reads as something to haggle over (Chris). Under it,
  what it is made of (today's rate and the adjustment when one is on,
  APR as a figure) and, at the foot, Following today's rate / Adjust, Custom
  rate / Use today's, or for a borrower the loan officer's name, NMLS and "An
  estimate, not a rate lock". Right, today's rates as a 3 x 2 grid.
  The tiles fill the card's height (Chris 2026-12-05: the card is as tall as
  the payment card beside it and sat half empty); a tall tile stacks the name
  over a 23px rate. A tapped tile lifts, glows and gets a 1.5s ring of light,
  and the rate box flashes a ring as the digits roll: keep it that loud, the
  first quiet version went unnoticed.
- One function, `rateTwoPanel` in `CalculatorContent.jsx`. It goes by the
  card's measured width (`useWidth`): the rate panel is a fourth column
  (160 to 210px), a tile reads "30yr fixed ... 7.45%" on one line only when the
  grid has 480px, and under 560px of card the panels stack. Tile rates always
  show two decimals (`fmtRate`).
- The tiles stretch inside `.bp-rate-fillbox` (the size container, never
  shorter than two 48px rows), not the whole right panel: the panel is sized
  by its content so the Source line always sits under the tiles. With the
  panel as the size container, a short card (empty scenario, 1700px window)
  squeezed it and the Source line was drawn over the second row (fixed
  2026-12-06). The tall-tile query is on the box's height (160px).
- Refinances and phones keep the old Rate / APR row and chips.

## Run-through with Gina (Chris 2026-12-03)
- **Asset owners are names, never "Borrower" / "Co-Borrower".** The Owner
  menu lists the people on the loan by name (`src/lib/assetOwners.js`:
  Income-tab names, the client's own name for borrower 1 until one is typed),
  "Joint: John & Jane" and "A trust". Stored values stay `Borrower` /
  `Co-Borrower` / `Borrower N` / `Joint` / `Trust` so imports keep working.
  A trust takes `trustName`; people on the statement who are not on the loan
  go in `otherHolders` (a quiet "+ not on loan" link). Either one puts an
  orange Note under the Assets summary (access letter; asset-qualifier
  programs may count only the borrower's share; trust documents).
- **Debts name their owners too.** The Debts Owner menu uses the same people
  (`debtOwnerOptions`): "Joint: John & Jane", then each name. Stored values
  stay `Joint` / `Borrower 1` / `Borrower 2` (the Fannie 3.4 import writes
  them). Names come from the Team tab (client, then its Co-Borrower), the
  Income tab only fills a gap.
- **The Assets row is one line of even boxes (Chris 2026-12-03).** Bank,
  Owner, Type, Current Value and For Closing fill their columns
  (`ASSET_COLS`, shared by header, rows and totals) at one height; "+ not on
  loan" and "Use all" share the quiet line under the boxes, each under its
  own column, so neither pushes its box out of line. `TextInp` has the same
  42 / 50px minimum height as `Inp` and `Sel`.
- **Credit report says hard or soft pull** (`creditReport.pull`, kept by
  `cleanReport`): a two-way switch on the card and in its editor.
- **Averaged pay opens its years panel.** Picking Bonus (or any averaged pay)
  on a row with nothing entered opens the panel; until a year is typed the
  Amount cell reads "Enter years" and the method chip opens the panel too.
  Gina's bonus row in a client's file was saved with every year at
  $0: the only way in had been the small arrow.
- **Mortgage insurance removal rules** live in `src/lib/miRemoval.js` (one
  source). Refinancing at 20% equity leads the list with a MOST COMMON stamp
  (`common: true`; Chris 2026-12-03: it is how most people get rid of it): conventional (78% on its own, ask at 80%, new value after 2 / 5
  years at 75% / 80%, the midpoint), FHA (life of loan under 10% down, 11
  years at 10%+, refinance out, upfront MIP credit within 3 years, pre-June
  2013 loans) and USDA. Payment Breakdown's PMI row has a quiet "When it comes
  off" link (conventional adds the 80% / 78% dates); the Side Notes card lists
  the same rules.
- **The header name's Arive link** (`pickAriveUrl` in `src/api.js`) matches the
  client by Ops' client id, else by first + last name in any order; two files
  for one person open the one furthest along instead of no link at all. A
  failed lookup retries once.

## Pull the tax bill (Chris 2026-12-04)
- **No model, no agent.** "Pull the seller's tax bill" at the foot of the Tax
  breakdown (and beside the seller's taxes in Side Notes) calls
  `api/tax-bill.js` with the property address. A refinance says "the owner's".
- **County first:** 27 California counties publish every bill on one shared
  system (Megabyte, `*.mptsweb.com`) with a search by street address. The bill
  lists each line with its rate: rated lines add up to the tax rate, unrated
  lines are the fixed assessments. Hosts come only from
  `src/data/caTaxBillLookup.js`; five Megabyte counties have no address search
  (`NO_ADDRESS_SEARCH` in `src/lib/taxBill.js`).
- **Alameda and Contra Costa (2026-12-04)** run their own sites, so each has
  its own lookup in `api/tax-bill.js` (`OWN_SITE`, hosts fixed in the file):
  an address search, then the bill page, which totals the ad valorem rate and
  the fixed charges. Alameda needs a cookie and the site's own form token on
  each step, and its bill link is the search page (the bill only opens from
  there). Contra Costa's search takes a city code from its own list
  (`CC_CITIES`) and refuses a burst of searches for a few minutes (403): one
  lookup per address is fine, never loop over it. A refusal falls to the
  listing record. A condo building with no unit typed lists units, no totals.
- **The county is searched under every spelling of the address (Chris
  2026-12-08).** An address picker writes "524 North L Street", the county
  writes "524 N L ST", and Alameda's search matches from the start of its own
  spelling: the spelled-out one found nothing and an estimate was filled in
  as if it were the bill. Each lookup now tries the direction as typed,
  abbreviated, spelled out and left off (`alamedaTerms`, `situsTerms`;
  Contra Costa gets one second try). A street typed with no direction is read
  under all four before anything is chosen, and a typed direction never
  matches the opposite one. If the county still has nothing, it is asked once
  more under the listing record's own spelling of the address.
- **In a county whose bills can be read, a miss never fills an estimate.**
  The listing record then fills the yearly total only (`countyMiss` on the
  answer; `billToFields` leaves the rate and fixed assessments alone) and the
  result line says in orange that the county has no bill under the address as
  typed. Only a site that did not answer still falls to the estimate.
- **Listing record second** (everywhere else, or no county match): tax paid and
  assessed value from Zillow's tax history. The total is real; the fixed
  assessments are the total less assessed value × the city rate, always shown
  as an estimate, and left alone when that lands outside 0 to 50% of the bill.
- **What it fills** (`useTaxBill` in `src/lib/useTaxBill.js`): Fixed
  Assessments, the Base Rate (county bills only), and the seller's yearly taxes
  in Side Notes (a refinance fills Annual tax bill). It says in one line what
  it filled and from where, with View the bill and Undo. Typing still wins.
- **Never a wrong home:** two bills at one address, or a lone bill in another
  city, ask "which one?" before anything is filled. Nothing found fills nothing.
- **A bill in hand, third (2026-12-04):** "or add the bill (PDF or photo)"
  beside the link, or a file dropped on the block. `api/tax-bill-read.js`
  sends it once to Claude Haiku 5.5, asked only to copy what is printed into a
  fixed shape (`BILL_READING_SCHEMA`); `billFromReading` in `src/lib/taxBill.js`
  then keeps a figure only when the page backs it twice: the rate-based tax
  plus the fixed charges must equal the total (else only the total fills), and
  the rate must explain the tax on the taxable value (else the rate is left
  alone). A supplemental or unsecured bill is turned away. A bill for another
  house number asks "Use it anyway?" first. The result line says "Read by
  software: check it against the bill". The file is never stored and the
  owner's name is not read.
- The reader needs `ANTHROPIC_API_KEY` in Blueprint's Vercel settings. Without
  it `GET /api/tax-bill-read` answers `{ on: false }` and the link never shows.
  Cost is a fraction of a cent a bill; the route allows 4 a minute per person
  and stops at 300 a day per warm instance. Never give the model a tool or let
  it decide a figure: it transcribes, the code checks.
- **Each pull is kept on the Notes page (Chris 2026-12-04).** A loan
  officer's pull, from any of the three sources, leaves one text block on the
  open scenario's Notes page: the bill's year, address and parcel number, the
  figures (the fixed assessments as one subtotal, never line by line),
  the source and the date (`billNoteText` in `src/lib/taxBill.js`). Pulling
  the same bill again rewrites that block (matched by its first line); Undo
  takes it back unless the block has been edited since. Figures only: never
  store the file, which can carry the seller's name. Only someone who can
  write Notes gets a block, so a borrower's or visitor's pull leaves none.
  With "Visible to client" on, the client sees it like any other note.
- **Paid or not, per installment (Chris 2026-12-22).** Under the pull link (Tax breakdown and the Side Notes Property tax card) each installment has Paid | Not paid, shown once there is a bill (pulled, added, or the seller's taxes typed) or a mark. A tap on the mark that is on clears it. Stored on the scenario as `sideNotes.taxPaid` (`{ first, second }`, "paid" / "unpaid" / null), so a follower and the client see it; someone who can only read gets one line in Side Notes (`taxPaidText`). It moves no figure. **A pulled bill sets the marks itself (Chris 2026-12-23):** each county page states it per installment in its own words (the shared system's Paid Status, Alameda's "PAID NOV 3" / "PAY BY" before each amount, Contra Costa's Status), read by `paidWord` in `src/lib/taxBill.js` and sent as `paid: { first, second }`; a dropped bill's reader answers paid / unpaid / not_stated for each. Only what the page prints is read: anything else is null and leaves the mark alone, never a guess from the date. The listing record never sets one. The result line says what the bill showed, Undo puts the marks back, the Notes block carries the line, and a tap still changes a mark. The county answer is cached a day, so a payment made today can read as not paid until tomorrow.
- Marin, San Francisco, Los Angeles and San Diego block automated lookups. Do
  not work around a CAPTCHA: those counties are what the dropped bill is for.

## Monthly Payment card: Today / Over time (Chris 2026-12-04)
- Picked over six rounds of mockups (`.claude/mockups/monthly-payment-round*.html`).
  One component, `src/components/PaymentShow.jsx` (CSS under `.bp-pay` in
  `index.css`), in place of the ring and its legend in `CalculatorContent.jsx`.
  A switch in the corner; the pick is the person's own (`bp_pay_view`).
- **Today:** a 270° arc of beads drawn by a spark, the total as rolling
  digits, a chip per piece, the rate / product / APR under the total. Hover a
  bead or chip and the digits roll to that piece. It is the mockup scaled
  from its 560px width (`--k`): the arc, type and chips grow with the card
  so it never floats in white space (Chris 2026-12-04). Behind it, the
  graph-paper grid and a very faint tint (round 6 strength; the stronger
  corner glows were "too aggressive"). The switch's selected pill is white.
- **Chips fit one line when they can, two at most** (Chris 2026-12-04):
  the four that are always there (principal, interest, tax, insurance) share
  one row on any phone. A phone row holds one chip per 60px (`per` in
  `drawToday`): five across at 375 wide, six across at 430; six at 375 is
  3 + 3, because six across there is 47px a chip and unreadable. A crowded
  row gets the small type (`.tight`, under 80px a chip). Test 320, 375 and
  430 wide with 4, 5 and 6 pieces before changing chip sizes.
- **Over time:** blue = loan paid down, aqua = interest, mint / green =
  anything gained. Tax, insurance and HOA are a band each above the loan
  payment in the colors Today uses (orange, violet, slate; Chris 2026-12-04,
  after first asking for one quiet band). A marker to
  drag, Play (about 11 seconds, runs once on first open), and **Extra
  principal** up to $5,000 a month (typing a figure goes higher). Extra
  principal is a what-if on the card: never saved, never changes the payment
  or DTI. The math is `src/lib/payoffSim.js`.
- Over time is offered only for a plain amortizing first mortgage
  (`showTimeOk`: the level payment for the loan must be the payment shown). A
  HELOC, interest-only, Fix & Flip, All In One or a buydown year keeps Today only.
- Light look in light mode, night look in dark mode (`.bp-pay.dark`). Style both.
- Insurance is violet and HOA slate everywhere on the card and in Payment
  Breakdown (`INS_COLOR` / `HOA_COLOR`): green is kept for money saved.
- One animation loop, running only while the card is on screen;
  `prefers-reduced-motion` gets the finished frame.

## Insurance: the box is always monthly (Chris 2026-12-03)
- People usually have the annual premium off the quote. The Insurance row in
  Payment Breakdown has a small blue "Annual" link beside the label (blue like
  Tax's "How it's calculated"). Tapped, the link itself becomes a small box
  for the yearly premium with "/yr" and an × (option C of
  `.claude/mockups/insurance-annual-inline.html`), so the monthly column never
  moves. The premium is divided by 12 into the monthly box.
- Never show the annual figure in the monthly box, never make that box switch
  units, and never drop the annual entry onto a line under the row: a `/mo` ⇄
  `/yr` button and a drop-down line were both tried and pulled the same day.
- **What homes in the ZIP pay lives inside that chevron (Chris 2026-12-03).**
  On a California purchase, opening "Annual" also shows the ZIP's average
  (Department of Insurance, `src/data/caHomeInsurance.js`), Use, the CAL FIRE
  zone at the address and Insurance notes (`InsuranceAreaLine`). Never a
  permanent line under the row: closed, a Shop early / Hard to insure area
  shows only as a chip beside "Annual", and the chip opens it.

## Presenting: everything opened shows on the follower's screen (Chris 2026-12-03)
- Any chevron, "How it's calculated", "When it comes off", folded section or
  open row goes through `src/lib/sharedOpen.js`: `useSharedOpen(key)` (or
  `useSharedOpenMap(prefix, state)` for rows by id) instead of `useState`.
  What I open goes out as presence `ui_open` (the "here" broadcast); following
  someone in the same scenario, their choice wins for every key they touched.
  Peter could not see the PMI rules Chris opened while presenting because each
  disclosure was local state. New disclosures use the hook. Not shared on
  purpose: Side Notes card folds and the Debts household-rate fold (the
  person's own, kept on the device), modals and pickers, LO-only editors.

## Income rows: one engine (2026-12-02)
- What an income row counts for is decided once, in `src/lib/finance.js`
  (`incomeRowMonthly`, `incomeMethodOf`, `qualifyingIncomeMonthly`). The Income
  tab rows, the DTI total, Compare, the Side Notes card and the saved summary
  all read it. Never re-derive a row's monthly anywhere else: a second copy in
  `MortgageBlueprint.jsx` once counted a Salary row as $0 because the row still
  carried an averaging pick from an earlier pay type.
- Methods by pay type (Chris 2026-12-02, `incomeMethodsFor(payType,
  frequency)`): overtime is 1-yr + YTD or 2-yr + YTD only; a bonus paid once a
  year (frequency Annual) is a 1-yr or 2-yr average only, and a bonus paid more
  often than that is 1-yr + YTD or 2-yr + YTD only, so this year is always in
  the figure, and so are commission, stock vesting and tips; self-employment
  is 1-yr or 2-yr off tax returns; only "Other" gets all four. A saved pick the pay type no longer allows is read as its twin
  (same span of years), never rewritten on load. Declining income always goes
  off the most recent year (`incomeDecline`).
- **An annual bonus averages the most recent years it was paid (Chris
  2026-12-02).** Once this year's bonus is typed in (`lumpSumPaid`), it is the
  most recent year: 1-yr is this year, 2-yr is this year and last, and the year
  before that drops out (it is not part of the declining check either). Until
  then the averages stay on the two full years before. Which years a method
  uses is the engine's answer (`incomeYearsUsed` / `incomeRowYearsUsed`); the
  averaging panel reads it and never works the years out itself.
- **Year-to-date averages are dollars over months, never "years" (Chris
  2026-12-02).** 2-yr + YTD with a paystub through November 22 is (2024 + 2025
  + YTD dollars) ÷ 34.7 months; 1-yr + YTD is ÷ 22.7. Averaging the annualized
  pace with the full years as if it were a third year gives the partial year
  too much weight. `rawIncomeMethods` / `ytdAverageMonths` in `finance.js`; a
  once-a-year bonus counts as 12 months. The panel's math line shows the same
  division.
- **Stock vesting (RSU) asks three questions (Chris 2026-12-06):** how it
  vests (Time-based | Performance-based, `rsuVest`), the grant (One-time |
  Recurring, `rsuGrant`: on a time-based grant only a one-time one needs the
  3 years) and how many years the
  vesting schedule runs (1 / 2 / 3 / 4+, `rsuYearsLeft`), as pills at the top
  of the RSU row's averaging panel. Neither changes the figure; they put a
  Note under the pills (`rsuCheck` in `src/lib/rsuVesting.js`, Fannie Mae
  B3-3.3-07 as of 2026-10-07: a one-time time-based grant needs 3 years of
  scheduled vesting; performance-based wants 2 years of history) and ride on
  the employer row's "counted as" line. Jumbo investors set their own rules:
  the note says to check theirs and never states one as if it were theirs.
- **Most recent paystub date** (`ytdThru` on each row, one date per employer):
  year-to-date pay is annualized over January 1 to that date (`ytdMonthsOf`).
  With no date it falls back to the current month number. The same date is
  typed in two places, the employer's dates row and the top of every averaging
  panel; either one sets it on all of that employer's rows.
- **Averaging panel** (`VariableCalcPanel` in `IncomeContent.jsx`, Chris
  2026-12-02): year · amount · trend bar down the left, the allowed methods as
  a radio list with each one's monthly figure on the right, the qualifying
  figure and its one-line math under the list. On a phone the bar drops under
  its row. A declining file strikes the methods it overrides and adds a
  "<year> only" row; the reason is a shared `Note`.
- The Income section ends with the Total Monthly Income card and nothing after
  it. The Qualifying Income and Back-End DTI cards that sat under it repeated
  the Debt-to-Income section and are gone (Chris 2026-12-02): don't bring them
  back.
- **Employer rows show what the employer is made of (Chris 2026-12-02, picked
  from side-by-side mockups).** A closed row (`EmployerGroup`) reads: the name
  at 20px with Current / Previous and the tenure under it, then each kind of
  pay with its monthly figure and how it is counted (`countedAs`: paystub,
  2-yr + YTD, "declining · 2026 only" in orange), then the employer total and
  a chevron larger than the averaging rows' own. The layout goes by the
  section's measured width (`useWidth`), not the window: under 820px the row
  stacks, name and total first, the parts under them. "+ Add employer" is a
  quiet link row like "+ Other income", never the full-width dashed bar. The
  Total Monthly Income figure is 36px with a mix bar beside it (pay types at
  current employers, other income, rental income), drawn only when there is
  more than one piece; on the Plaid band the pieces are steps of white.

## Tax return calculators on Income (Chris 2027-01-01)
- "When you have 1120-S income, it should give you the 1120-S calculator, just like Schedule E does." Schedule C, 1065, 1120-S and 1120 are pay types that **open onto their own calculator by themselves** and stay open until someone folds them. One component, `src/components/BizIncome.jsx` (the `.bp-se` look); one engine, `src/lib/bizIncome.js`, pinned in its test to his sheet ($284,351 / $313,377, $23,696 a month). Stored on the income row as `biz`; which years count is the row's own `selection`.
- **`incomeRowMonthly` reads it**, so the row, DTI, Compare, Side Notes and the 3.4 file agree. "Does this row have a figure?" is `incomeRowHasValue`, never `amount > 0 || py1 > 0`. Yearly totals typed before the calculator still count until something is typed into it.
- 1065 / 1120-S: **Business income** (W-2 + K-1 + the return's adjustments × ownership) or **Distributions** (W-2 + what was paid out, no adjustments: the sheet's way). Only the adjustments are scaled by ownership. Business income past distributions in any year shown asks for the liquidity test (Schedule L, no inventory, 1 or more). An 1120's earnings count only at 100% ownership; a loss always counts.
- A blank second year is never averaged in as $0; declining always goes off the most recent year. A blank box is null, a typed 0 is 0. Loss lines take a minus or a bracket.
- **"In business 5 years or more?" (Yes | No | Not sure, `biz.five`)** is his Schedule C sheet's "More than 5 Years", on all four (Chris 2027-01-01). It moves no figure: it decides the note when one year is used (Fannie allows one return only at five years in business, 25% or more theirs throughout). An 1120's counted earnings always ask for the liquidity test. The ratio leaves inventory out, the stricter of Fannie's two.
- Rules are Fannie Mae's (B3-3.5-01, B3-3.6-03, B3-3.6-07, B3-3.7-01 to -03, read 2027-01-01). Every line was checked against the guide and a published summary of Form 1084; the form itself could not be opened (blocked), so never say it was read. Line numbers are the IRS 2025 forms'. **Each January** check the forms and add the year to `MILE_DEPRECIATION` from the IRS mileage notice.
- "Self-Employment" (what an Arive import says) asks which return it is on.

## Section-ending summary is one card (Chris 2026-12-03)
- REO, Debts and Assets each end on ONE card, the same shape as Income's
  Total Monthly Income: the headline total on the left (36px), its two
  breakdowns beside it (Equity | Cash Flow, Back-End DTI | Payoffs at Close,
  Cash to Close | Reserves) with hairlines between. One component,
  `src/components/SummaryCard.jsx`; never go back to a total card with two
  detail cards under it. Layout goes by the card's measured width: three
  across from 860px, the total over two panels from 520px, stacked under that.
  On the Plaid band every figure is a step of white (`T.sum*`).

## Section-ending cards: the glass plate (Chris 2026-12-06)
- "Give these bottom sections the pizzaz": the cards Assets, Debts, REO and
  Income end on, plus Household Interest Rate and When Is My First Payment?.
- **The summary card** (`SummaryCard.jsx`; CSS "Section summary" in
  `index.css`): the headline total stands on a glass plate on the left (the
  subsection tab's glass with the drawing grid over it, a mint dot, white
  42px figure, one sheen), the two breakdowns on the white card beside it.
  It has **no tab**: it is the section's closing line, not a subsection.
  Under Plaid the whole card is still the Plaid band and the plate is clear.
  The amber total is gone from these cards. A panel's meter carries a mark
  where the requirement falls: solid up to it, hatched past it (the surplus,
  or a ratio over its max). The status under it is a pill with a drawn check,
  never a typed one. The figure counts up and the meters fill once
  (`useShown`); pass `num` + `fmt` on the hero for the count.
- **Total Monthly Income** is the same frame (`SumFrame` + `SumHero`) with
  "Where it comes from" beside the plate: the mix bar, then each piece as a
  label over its amount and share.
- **Household Interest Rate** is a `TabCard`. Its tab is the fold: closed, the
  tab stands alone with the rate in the pill beside it (orange, "1 with no
  rate", when a debt is missing one). Open: the rate at 46px, one bar of the
  balances behind the blend (a debt with no rate is hatched orange), the
  table, and a shared `Note` for a missing rate.
- **When Is My First Payment?** is `src/components/FirstPayment.jsx`, a
  `TabCard` with the due date in its pill: one line from closing day (days of
  interest paid at closing) through the month with no payment to the first
  due date and the 15th. Stacked under 640px. It replaced an orange-edged
  card of four sentences; `days` is `calc.autoPrepaidDays`, nothing is worked
  out in the component. The closing date is a date box in the card (`onDate`,
  Chris 2026-12-07): the same date the Prepaid Interest row edits, so the
  timeline, the pill and the prepaid days follow it. Without `onDate` it is
  plain text.
- **Tax Savings subsections wear the glass tab** like every other section
  (the plain 22px `Sec` headings are gone there). The two return cards are
  tabs of their own ("Federal taxes · 2026", "<State> taxes · <year>") in
  place of the "Before vs After" heading.

## REO property panel: Total PITIA and how it counts (Chris 2026-12-07)
- An REO row opens onto two cards (`src/components/ReoProperty.jsx`, CSS
  "REO property panel" in `index.css`). **Monthly payment**: the mortgage
  payment, then Property tax and Insurance, each with its own switch (In
  payment / Paid separately), HOA dues (never part of a mortgage payment, so
  always added), one bar of the pieces and the **Total PITIA**. **How it
  counts in DTI**: Gross rent, × 75% counted, − Total PITIA, ending on the
  glass plate (Counts as debt / Adds to income).
- Stored per row as `payIncludesTax` / `payIncludesIns`. An older row has
  only `includesTI`, read as both (`reoPayIncludes`); never read `includesTI`
  directly. What gets added on top of the payment is `reoExtra`, and every
  figure of a row (PITIA, counted rent, DTI, cash flow, equity) is `reoRow`
  in `src/lib/reoDti.js`: the row, the totals, reserves, the after-sale card
  and the Compare estimate all read it. The rent factor is `RENT_FACTOR`.
- **Tax and insurance take a yearly figure (Chris 2026-12-07).** Paid
  separately, each has a Per month | Per year switch under its name
  (`reoTaxPer` / `reoInsPer`). Per year opens a small yearly box beside
  the switch (`reoTaxYr` / `reoInsYr`, kept as typed) and sets the month
  to a twelfth, to the cent. **Every box on the right of the card is
  monthly**, shown with cents only when there are cents (`round2`): never
  put the yearly figure in the right-hand box, and never show a raw
  1,333.3333. Typing the month sets the year from it. `reoTax` / `reoIns`
  are always the monthly amount.
- **The payment card picks its row layout by its own width (Chris
  2026-12-07).** It needs about 480px for name | switch | box on one line
  (`payNarrow` in `ReoContent.jsx`: under 980px of section when the two cards
  sit side by side, under 520px stacked). Narrower, and on a phone, a row is
  the name and the monthly box, then the In payment switch, then Monthly |
  Yearly with the yearly box on a line of their own. Never put the per month
  pick under the name there: the switch or the box covers it.
- **Taxes and insurance are in the payment only when there is a mortgage
  (Chris 2027-01-01).** With no loan on the property (nothing linked, no
  payment or balance typed) there are no In payment switches: both are typed.
  It is assumed only for a mortgage linked from Debts; a payment typed on the
  row starts as Paid separately. One rule, `reoPayIncludes(r, debts)`: always
  pass the debts, to `reoExtra` too. **Free and clear** (`freeClear`) is a
  switch on the mortgage line, offered only with nothing linked; it zeroes the
  typed payment and balance, and a loan added later outranks it
  (`reoRow().freeClear`, never the raw field). A blank tax or insurance that is
  paid separately says "add tax and insurance" in orange (`missing`).
- **Every property has a HELOC line (Chris 2027-01-01):** payment in the box,
  balance beside the name (`helocPayment` / `helocBalance`, read through
  `reoTypedHeloc`). `reoExtra` carries the payment, so never add it again. A
  HELOC linked from Debts takes its place. It is a loan, so typing one turns
  Free and clear off, but it never carries taxes or insurance (`noMortgage`).
- **A typed mortgage counts beside a linked HELOC.** `reoTypedMortgage` says
  what is typed (0 once a mortgage is linked); add it to the linked liens,
  never `r.payment` alone. Linking, unlinking or editing a lien updates the row
  through `reoMirrorLiens`, which never writes over a typed mortgage.
- The table's columns are Gross rent · Total PITIA · Counts in DTI. Rent is
  always typed gross; the 75% is shown, never typed. A primary or second home
  shows the full PITIA as debt and says rent is not counted.

## Schedule E income on an investment property (Chris 2026-12-15)
- His sheet's calculator, per property: a fold under the two cards of an opened
  REO row (`src/components/ReoSchedE.jsx`, CSS "Schedule E" in `index.css`).
  Two tax years side by side, then 1-year | 2-year average. One engine,
  `src/lib/schedE.js`, pinned in its test to his 2024 sheet (-$11,054, -$921 a
  month). Stored on the row as `schedE`.
- Fannie Mae B3-3.8-04, read 2026-12-15: net plus depreciation, interest, HOA,
  taxes, insurance (and a documented one-time expense), over the months, less
  the **full PITIA**. Fannie asks for the most recent return only, so 1-year is
  the default; the 2-year average is Chris's option. **Declining always goes
  off the most recent year.** A blank second year is never averaged in as $0
  (his sheet did, and halved the loss).
- Months are 12 unless "bought, first rented or down for repairs" is ticked on
  a year with under 360 fair rental days; then it is days ÷ 30.
- **`reoRentCounted` (`reoDti.js`) is the one answer to what a rental brings
  in**: Schedule E once a year is worked out, else 75% of rent; the switch in
  "How it counts in DTI" (`schedE.use`) goes back to 75%. Never write
  `rentalIncome * 0.75` again. A year with add-backs and no line 20, or more
  added back than deducted, does not count.
- Investment properties only: a departing home is not on Schedule E, and the
  subject property's row adds nothing to DTI. The 12 months of landlord
  experience behind positive income is a note, not enforced.

## Departing home on the REO tab (2026-12-02)
- **Rented, it nets rent like an investment property.** A Departing row with
  rent typed in counts 75% of the rent against its payment in DTI, and its
  linked liens leave the ordinary debt list. With no rent it still counts the
  full payment. One rule, `reoNetsRent` / `reoDti` in `src/lib/reoDti.js`, read
  by the live engine, the Compare estimate, the split-view pane and the REO row.
  `propUse` stays "Primary" for a departing home: never test it to decide rent.
- **Sold, it is the seller's primary residence.** Picking a property under
  "Planning to sell a property?" (or Seller Net's Link to REO Property) fills
  price, payoff, Primary Residence and Original Purchase Price from the row
  (`src/lib/sellFromReo.js`), and `updateReo` keeps the last two in step while
  the row is edited. A row with no purchase price never wipes a typed one.
- **Seller Net is one section, right after REO** on the Overview, shown as
  soon as a home is being sold (`hasSellProperty`: picked under REO's
  "Planning to sell a property?" or switched on with "Selling a home too?"),
  sale price or not. The REO card only picks the home; it never draws the
  sheet itself (it once did, so the sheet showed twice).

- **The sale's transfer tax city follows the linked property (Chris
  2026-12-07).** A home in San Jose never pays Oakland's (the old default).
  With a REO row linked, the city is the row's own (`sellTTCityFromReo` in
  `src/lib/sellFromReo.js`; "Not listed", county only, when the table has
  no such city) until someone picks one by hand (`sellTTCityPicked`, saved
  on the scenario; linking a property again hands it back to the row). A row
  with no city (an address typed without picking a suggestion) leaves the
  pick alone. `sellTTCity` in `MortgageBlueprint.jsx` is the one to read.
- **A sale that comes up short says so in red:** "Due at closing", the
  figure, and "You will have to bring $X to closing for this sale to close."
- **A REO row's address reads street, city, state** (`reoAddressLine`): in
  the row's box while nobody is typing in it (`displayValue` on the address
  input; the stored `address` stays the street), and wherever the property
  is named in Seller Net. The four boxes beside it are narrower to make room.

## Buy, sell, then pay down (Chris 2026-12-04)
- The old Workspace tab's Buy → Sell → Refi, on the real file (council:
  `council/council-report-2026-12-04-compare-workspace.html`; mockup, option B:
  `.claude/mockups/buy-sell-refi-in-compare.html`). Workspace itself stays
  until Chris has checked this against it on a real file; then hide the tab
  and delete its code.
- **Seller Net asks "When does it sell?"** (`components/SaleAfterCard.jsx`,
  purchases on an ordinary amortizing loan: `calc.saleAfterOk`). Before
  closing: the proceeds are an asset toward closing, as always. After
  closing: they go to the new loan, split with Use all / Hold back / Add
  extra, and they **stop counting as an asset** (`saleProceedsAsset` is 0), so
  the money is never spent twice.
- **One engine, `src/lib/afterSale.js`** (pinned in `afterSale.test.js`): the
  balance in the month of the sale, less what is applied, as a refinance
  (today's published rate until one is typed, costs rolled in, a new loan of
  the same length) and as a recast (same rate and payoff date; conventional
  and jumbo only, FHA / VA / USDA cannot be recast). A sale that covers the
  loan reads "Paid off". The live engine returns it as `calc.afterSale`;
  nothing else works these figures out.
- **Stored on the scenario as `saleAfter`** (`normalizeSaleAfter`): when,
  months after closing, mode, amount, typed rate, refinance costs, recast fee.
  Months, costs and the fee are blank until typed: a blank cost shows "Not
  entered", never $0, and no breakeven is claimed without it.
- **Compare opens with it** (`components/AfterSaleCompare.jsx`, mounted by
  `CompareContent` above the saved options): Buy → Sell → After as three
  cards, "The short version" (`afterSaleSentence`), then At closing |
  Refinance | Recast. It is a view of the open scenario; the split is changed
  in Seller Net. Under 560px one "after" column shows at a time with a switch.
- The old home's payment until it sells comes from the linked REO row
  (`oldHomePayment`); with no row linked the line is left out, never guessed.
  DTI is untouched: the old home's debts count until someone marks them paid.

## Fix & Flip loan type (Chris 2026-12-03, Phase 1)
- **A loan type next to DSCR**, purchase-investment only (picking it sets
  Investment, with no +1% bump. There is no market series, so the rate
  starts at a standard 10% (Chris 2026-12-03) until the lender's quote is
  typed in; leaving Fix & Flip puts the rate back on today's market). The math is one pure file,
  `src/lib/flip.js` (`flipSizing`, `flipInterest`, `flipCash`, `flipExit`,
  `flipPillar`), pinned in `flip.test.js` to Park Place's 45 Cerritos term
  sheet to the cent. Proposal and lender research:
  `.claude/mockups/fix-and-flip-proposal.html`.
- **Sizing:** the loan is the lowest of % of cost (purchase + rehab, 80%),
  % of ARV (70%, 65% in a court-foreclosure state) and % of the as-is value
  (the lower of price and as-is, 90%) + rehab. The rehab is held back for
  draws; the rest funds at closing. Down = price − that advance. In the
  engine `baseLoan` is the advance and `loan` adds the holdback (the FHA
  financed-fee pattern), so cash to close needs nothing new. An effect keeps
  `downPct` in step, and Down / Loan Amount are read-only once it sizes.
- **No made-up deal figures:** no rehab budget or ARV, no sizing. The limit
  percents, 6 months of interest, 10% contingency and 6% selling costs are
  common market terms, each editable on the card.
- **Payment** is interest-only on the whole loan from closing (Dutch
  interest), no MI, no escrow; APR reads the note rate. Term is in months
  (`flip.months`; `term` is left alone).
- **Qualifying:** `qualMethod === "flip"`, the Leverage pillar (`Lev` in the
  bar, LTC in the top bar) through `repayPillar`; FICO 660; reserves = months
  of interest + contingency. Income, What Can I Qualify For?, Tax Savings,
  Rate & Points, Equity and Rent vs Buy are hidden, and the jump list follows.
- **The workup** (`src/components/FlipWorkup.jsx`): the deal, the three limits
  as bars, closing vs draws, cash needed against assets on file, profit on a
  sale at the ARV. It is the Side Notes card `flip` (second, under Loan
  notes; Escrow, PMI, Income and AMI step aside) and, where there is no Side
  Notes (phones, the Ops panel), the Overview section in DTI's place. Stored
  on the scenario as `flip` (`normalizeFlip`). A borrower reads it.
- **Flip Deal tab (Chris 2026-12-04)**: Kim Silverman's intake form as a
  tab (`src/content/FlipDealContent.jsx`), in the sidebar under Overview
  only while the loan type is Fix & Flip on a purchase (it sends anyone on it
  back to Overview otherwise). Three steps: Scenario (lender, structure,
  borrower and experience with a track record, vesting and property, project
  description, broker comp, Email to lenders), Scope of Work (Phase 2, below)
  and Deal Analysis (summary, sale and holding assumptions, projected
  profit). Mockup:
  `.claude/mockups/flip-deal-tab.html`.
  - **The request vs the limits.** Down Payment (blank = max loan) and Rehab
    Funding % are what the investor asks for (`downReq`, `rehabFundPct`);
    the three limits check it ("Fits. $X of room" / "Over the max by $X",
    cut back to the max). The rehab the lender doesn't fund is the
    investor's, counted in assets needed and the profit.
  - **Interest reserves** (`irMonths`): held back from the loan, so the
    investor brings them at closing (`cashAdj` in cash to close) and the
    lender's reserve months drop by as many.
  - **Refinance** (`txn: "refi"`, the tab's switch on a Purchase scenario;
    a Blueprint refinance never offers Fix & Flip): the price field is the
    as-is value, the base loan is payoff + cash out (blank cash out = the
    most the limits allow), the as-is limit is `refiAsIsPct` (75%), and cash
    to close goes negative as cash back. Closing costs stay purchase-shaped.
  - **Shared fields, never copies**: price, rate, credit score, property
    type, address, COE (closing date) are the Blueprint's; broker points
    write Originator Comp (an effect keeps it at loan × points, loan
    officer's device only) and broker fees write Processing Fee.
  - Selling costs are agent 5% + seller closing 1.5% (`agentPct`,
    `closePct`; an old single `sellPct` carries over whole as agent fees).
    Hold period (`holdMonths`, blank = the term) and holding costs a month
    (`holdingMo`, blank) drive the profit, in the tab and the workup.
  - The email is `src/lib/flipEmail.js`: never the client's name; "[ ]"
    marks a blank figure.
  - **Sending it (Chris 2026-12-04)** is `FlipLenderSend`, the same window as
    emailing a client their Blueprint: To is the loan officer (editable), CC
    is `CcPicker`, BCC is the lenders they tick, message and subject are
    editable (they follow the scenario until typed in), preview through
    `EmailPreview`, sent from their Gmail / Outlook via Ops with the Ops
    signature (plain business email, `flipLenderEmailHtml`), or the mail app.
    The lender list is the loan officer's own on the device
    (`bp_flip_lenders`, `lib/flipContacts.js`): never ship lender reps'
    emails in the app. Loan officers only; a client never sees the email.
- **Flip Phase 2 (Chris 2026-12-04)**:
  - **Scope of Work** (`src/lib/flipScope.js`, the tab's step 2): line items
    by trade in Kiavi's build order (description, labor, materials), a
    contingency % on top (10%), Park Place's Exhibit B project summary
    (sq ft added, footprint, permits, third-party GC) and the property's
    condition. Once a line has a cost the scope IS the rehab budget
    (`normalizeFlip` sets `rehab`, `rehabFromSow`); the budget field becomes
    a link to the step. Checks as Notes: soft costs or contingency over 10%
    (Nextres' caps), half the job in one line or a vague "remodel" line of
    $10K+ (inspectors can't check a lump sum), no description, no plans line
    when adding sq ft, feasibility review at $150K.
  - **Draws** (`flipDraws`, `flipSchedule`): one per phase with work
    (`SOW_PHASES`; a line can be moved to another draw), general conditions
    and contingency spread by size, the lender's share only; with no lines,
    `drawCount` equal draws. Spread over `rehabMonths` (blank = 3 months
    before the sale). `drawFee` per inspection lands in the profit.
  - **Interest on** `interestOn`: "full" (whole loan from closing, the
    default and Park Place) or "drawn" (advance from closing, each draw from
    its month, `drawnInterest`). The payment shown stays the full-loan figure.
  - **Lender presets** (`src/lib/flipLenders.js`): LendSure (cheat sheet Dec
    2026: LTC 80/85/90 by projects and credit, re-applied when experience or
    credit moves the tier) and Park Place (45 Cerritos, Sept 2024, shown as
    stale). Picking one sets limits, term, reserves, draw fee, and Costs'
    points (`discountPts`) and lender fees (`underwritingFee`); never the
    rate (every sheet is a range). Each carries its sheet date. Nextres only
    quoted Ground-Up, so it is not a preset; its rules are the checks above.
  - **Condition** "Foundation only, or a vacant lot" and **stalled
    construction** put orange Notes on every step: that is ground-up, not a
    fix & flip (Nextres and BluFin on 299 Franconia).
- Phase 3 (hold → DSCR refinance, cross-collateral, rehab refinance, deal
  PDF) are in the proposal.

## Changes tab: the borrower change log, loan team only (Chris 2026-12-03)
- "Only, only, only loan officers" and their team. A sidebar tab
  (`src/components/ChangesTab.jsx`) listing every edit made through the
  client's share link across all their scenarios: who (verified sign-in
  email), when, and each field's value before and after, grouped by day and
  by sitting. Filters by scenario and person. Lines come from
  `src/lib/changeLog.js` (labels, $ / %, rows added / removed / edited in
  Assets, Debts, Income); switches the app flips itself are left off screen.
- Data: Ops `collab?resource=sync` writes `scenario_changes` on every
  borrower save; the tab reads `collab?resource=client-changes` (team roster
  + workspace). Ops drops the LO profile stamps (`companyName` etc.) and logs
  a team member editing through the link as `lo`, so it is borrower-side only.
- **Never for a borrower:** the tab exists only for `canSeeChanges` (signed-in
  LO, not borrower mode or Preview as client), a follower is never pulled onto
  it (`LO_ONLY_TABS`), the version-history hook is off for borrowers, and
  migration 029 removed the borrower read/insert policies on the table.

## Equity section charts (Chris 2026-12-03)
- The Equity section's left column is `src/components/EquityCharts.jsx`: the
  equity chart (home value over loan balance, the gap is the equity), "What
  that equity is made of" and "Where each year's payments go" (principal and
  interest bars, with the year principal passes interest). The math and
  shapes are pure, in `src/lib/equityChart.js`.
- **One year is in hand at a time.** Moving over either chart, dragging on a
  phone or tapping a Year 5 / 10 / payoff chip picks it, and the headline, the
  breakdown and both charts follow. Nothing picked shows the last year. The
  pick is the person's own for the visit: not saved, not sent to a follower.
- **Motion** comes from `src/lib/useTween.js`: the charts draw in the first
  time they are on screen (`useSeen`), figures count, and shapes glide when a
  number behind them changes. Reduced motion gets all of it still, and a tab
  that is not drawing frames gets the final value from a timer.
- The breakdown's first part is price less loan, so the three always add up
  to the total: "Down payment", or "Down payment, less financed fee" when an
  FHA / VA fee is financed, or "Equity at closing" on a refinance.
- 0% appreciation is 0% (it used to read as 3%).
- **Fill the cards (Chris 2026-12-03: not that much white space).** Payoff is
  a 36px month count with the span and payoff date under it ("25 yr 2 mo ·
  paid off Apr 2052"); With Extra Payments is two 28px figures side by side;
  the Appreciation stepper is 36px tall with a drawn minus and plus (typed
  glyphs sat off centre).
- `calc.yearlyData` lists the payoff year twice when extra payments end the
  loan mid-year; `equitySeries` folds it into one row per year, so a row's
  place in the list is its year.

## Current ARM: the adjustment view and its balance (Chris 2026-12-10)
- The "Current period / Next adjustment / ..." pill (`ArmViewToggle`, on the
  Refi Summary and in Setup's ARM block) is **saved with the scenario**
  (`refiArmView`). It used to be reset on every scenario switch, so the 2027
  scenario fell back to Current period.
- With an adjustment picked, a **Balance: At <date> | Today** switch
  (`refiArmBalToday`, saved with the scenario, At <date> by default). At <date>
  is the balance paid down to the adjustment, the months left then. Today is
  "if it adjusted today": the adjustment's worst-case rate on today's balance
  over today's months, the payment recast, and the next adjustment a period
  from now. One place in the engine (`armViewStep` in MortgageBlueprint.jsx,
  `balToday` on it); savings, the 3-Point Test and the PDF follow, and the
  PDF's ARM line says which balance it is.

## Refinance Review & send: the verdict and one send composer (Chris 2026-12-03)
- The Refi Summary opens on **the verdict** (`src/components/RefiVerdict.jsx`)
  on the brand band (`T.band`, navy on a colored background): what the
  refinance saves a month, today's rate struck through beside the new one, then
  breakeven, lifetime savings, cash back or cash to close, and the 3-Point Test
  count. A cash-out that raises the payment leads with the cash. Every figure
  is `calc.*`. It replaced a thin green strip, two PDF buttons and a sentence
  that repeated the strip: don't bring those back.
- **Sending is one composer, already open, right under the verdict**
  (`src/components/RefiSendComposer.jsx`), loan officers only: To, CC
  (`CcPicker`), subject and message on the left, the email exactly as it
  arrives on the right (`EmailPreview`, shared with the live-Blueprint send
  window), one Send button, then Download the PDF · Print · Use my mail app as
  quiet links. One column (preview on top) under 720px of measured width, which
  includes a desktop with the live PDF docked. It replaced a Share card (name,
  email, Email / PDF / Preview) plus a second Email / Print PDF row. Never add
  a second send or PDF button to this step.
- The email is `src/lib/refiEmail.js`: the same shell as the live-Blueprint
  email, the loan officer's words, a panel of headline figures
  (`refiEmailFigures`: savings, new rate, breakeven, cash) under the opening
  paragraph, the Refi Summary PDF attached, the Ops signature. Chips turn the
  figures panel and the closing costs page on and off; the closing costs chip
  also switches the docked live PDF (`refiSendFees`), so what is previewed is
  what is attached. Wording can be saved as the default on the device
  (`bp_refi_email_tpl`). Unlike the live-Blueprint email it carries numbers,
  because the PDF beside them is a snapshot of the same moment.
- **A Breakeven chip beside them (Chris 2026-12-09)** takes the breakeven out
  of the email's figures panel and the three lines under the PDF's payment
  table (Monthly Savings, Refi Cost, Months to Break Even: without the months
  the other two only repeat the table and Cash to Close), for a file where the savings and the rate make the case and the
  breakeven does not. One switch for both (`refiPdfBreakeven`, saved with the
  scenario like `refiPdfHousehold`, on unless switched off; the PDF prop is
  `hideBreakeven`). With it off the email's fourth box is Net cash in hand.
  **The closing box is `calc.refiEstCashOut` only: "Cash to close" when they
  bring money, "Cash back" when they get it at closing. Net cash in hand is
  `calc.refiNetCashInHand` (that plus the skipped payments and escrow refund),
  its own box after the dust settles. Never show the net figure under "Cash to
  close" or "Cash back"** (Chris 2026-12-10): the email and the verdict both
  did. The verdict on the loan officer's own screen and the Cost
  of Waiting table keep theirs.
- Borrowers and signed-out visitors get a small "Keep a copy" card there
  instead (Email it to me, Download the PDF).
- On Review & send the page's big "Share This Blueprint" button is a quiet
  link to the Share tab (`onReview` in `OverviewTab.jsx`).

## Send a test to me (Chris 2026-12-22)
- The send composer (`RefiSendComposer`: refinance summary, fees worksheet, comparison) has a quiet "Send a test to me" link beside Download the PDF. It sends the same email and PDF to the sender alone (`loInfo.loEmail`, i.e. `mailLo`, else the sign-in email) with "Test:" on the subject: no To, CC or BCC from the form, no `log` (so nothing is stamped on the client), and the composer stays open. It works with the To box empty.
- **The sender is blind-copied by default (Chris 2026-12-22):** a BCC row under CC holds the sender's address (`loInfo.loEmail`, else the sign-in email) as a ticked chip, "On by default", and a click leaves them off that one email (`bccOn`, never remembered). Never word it as "you always get a copy". A test send copies nobody.
- The composer is drawn only for `isSignedInLO` (never a borrower, guest or visitor) at all three mounts; they get Keep a copy.

## Links and videos in every email (Chris 2026-12-11)
- Chris 2026-12-11: "any times that we send emails, we should have the ability to link it", mainly to drop in a personal or explainer video. **Every window where a person writes or edits an email has a Link and a Video button. A new one gets them in the same piece of work.**
- `src/lib/emailLinks.js` is the pure half and is **the same file in Ops (`src/utils/emailLinks.js`) and Blueprint (`src/lib/emailLinks.js`)**: change one, copy it to the other (`emailLinks.test.js` is in both). `cleanUrl` decides what may be linked (https only; the HTML editors also take mailto, tel and a `{{merge field}}`), `videoCard` is the one drawing of a video.
- **The video card has no picture on purpose**: mail apps hide images, and a thumbnail would mean fetching from the video's host. Its colors are on `bgcolor`, the round button is a table of its own (a two-line title stretched it into an oval), and fonts are set on the `<a>` only, since Ops reads the first font on a block tag as the email's font. It is marked `data-rs-video="1"`.
- **Plain-text message boxes** write `[words](https://…)` and, on its own line, `[video: title](https://…)`. Each escaped line is drawn with `messageLineHtml`; a plain-text copy (mailto, Copy) goes through `unlinkify`; a saved default swaps the first name with `nameToToken`, which leaves web addresses alone.
- The buttons are `<MessageLinkTools>` (`src/components/MessageLinkTools.jsx`: the box's ref, value and setter), on Email the live Blueprint, the refinance send composer, the flip lender email, the fees worksheet email and the email after an Arive import. `src/lib/emailVideos.test.js` checks that each email draws both.

## Three sites in the right panel (Chris 2026-12-03)
- The docked panel that shows the property tax site (`TaxSitePanel.jsx`) shows
  three (four since 2026-12-07, see the transfer tax section below): **Property tax | Insurance | Loan limits | Transfer tax**, a switch in its header.
  Which one is showing is the panel's `view` (`hub` / `city` / `ins` /
  `limits`), so a follower's panel switches with the presenter's (`tax_view`).
  Outside California only Loan limits applies, and the switch gives way to a
  title.
- **On a phone it is full screen, so the close button is the only way out
  (Chris 2026-12-05).** The phone header is two rows: the title, "open in a
  new tab" and a 44px filled close button, then the switch on its own row,
  scrolling sideways. The header pads by `env(safe-area-inset-top)`: without
  it the X sat under the iPhone status bar on a home-screen install and could
  not be tapped. A phone never reopens the panel on load (`bp_tax_panel_open`
  is read only at 900px and up, like Side Notes), so a reload always lands on
  the Blueprint. Any new full-screen panel needs both.
- Open it with `openSite(site, path)`: the panel on blueprint.realstack.app, a
  new tab where the pages can't be framed (the phone app, localhost). Entry
  points: Tax's "All cities' rates", "Insurance map" in the Insurance Annual
  line and the Side Notes Insurance card, and **Loan limits** on the line
  under the Loan Amount box (the label row has no room for it).
- **Framed, the pages drop their own chrome** (`html.in-panel`, set by a
  one-line script in each page's head): no site header, no breadcrumbs, no
  "open in Mortgage Blueprint" button. From 700px of panel the map sits
  beside the calculator; narrower, it stacks under it.
- Each page opens on the scenario (`src/lib/seoPaths.js`): tax `?city=&price=
  &ex=`, insurance `?zip=`, loan limits `/loan-limits/<state>/?county=&price=
  &down=`. Price changes reload it after the typing stops.

## Transfer tax by city: a fourth site in the panel (Chris 2026-12-07)
- The "i" on the Costs tab's Transfer Tax: City and County lines keeps its
  math and gains a second button, "See every city's transfer tax"
  (`explainerMore` on `FeeRow`). It opens the docked panel on a fourth site,
  **Transfer tax** (`view` "transfer"), on the scenario's transfer tax city
  and price (`caTransferTaxPath`). California only. Picked over a pop-up (30
  cities with up to six price bands do not fit one) and over Side Notes (that
  panel is the scenario's own figures, not a reference table).
- The page is `/transfer-tax/california/`, public like the other three: the
  answer for one price and city, then every city's bands in one table with a
  live "City + county at <price>" column, the open city's rows tinted and the
  band the price lands in in bold. Built by `scripts/seo-data` (`ttcalc`
  block, `tt-calc.client.js`).
- **The map (Chris 2026-12-07: "I also wanna see the map view")** sits
  between the answer and the table: every county's outline, the 30 cities'
  own shapes shaded by their rate at the price typed (five steps, the legend
  under it), names where they fit, and a readout of the picked or hovered
  city. A tap picks the city, the same as the City menu. Four views as chips:
  Bay Area, Los Angeles area, Northern California, California (dots there);
  picking a city opens the tightest view that shows it. Drawn by
  `startMap` in `tt-calc.client.js` on the property tax map's classes
  (`.m-frame`, `.q0` to `.q4`); geometry is cut from `ca-map-geo.json`
  by `model.js` into `/seo/ca-transfer-tax-map.json`, so a new transfer tax
  city must be on that map (the build throws).
- **The map pans and zooms like the property tax map (Chris 2026-12-07):**
  drag, pinch, a wheel once the map has been clicked, and + / − buttons
  (bottom right: the readout has the top right, and top left would sit on
  Marin). A chip is a view to glide to; moving the map by hand lets go of the
  chip. A city picked off screen glides to the tightest chip that shows it.
  A city is its shape from 0.2px a map unit and a dot below (`DOTS_UNDER`).
  One shape and one dot per city are made once: never rebuild them on a move.
- **One table, `src/data/transferTax.js`.** The page reads
  `caTransferTaxMatrix()`, so a rate changed there changes the Costs tab and
  the page together; a test holds the page's math to `getTTForCity`. A new
  California city needs its county in `CA_TT_COUNTY` (the build throws
  without it). Long Beach and Pasadena are not in the title company's guide
  and show as Unconfirmed (`CA_TT_UNCONFIRMED`): never drop the mark until
  title confirms the rate.
- The page says who pays is set by the contract and local custom; it states a
  custom only for San Francisco (seller). No sourced county-by-county custom
  table exists in the repo: never write one from memory.

## Rent vs Buy charts (Chris 2026-12-03)
- The same treatment as Equity, in `src/components/RentVsBuyCharts.jsx`, on
  the same helpers (`lib/useTween.js`, `lib/equityChart.js`). Every figure is
  `rbCalc`'s (`lib/rentVsBuy.js`); the charts add no math of their own.
- **Wealth Comparison Over Time** is a chart: the buying and renting lines,
  green between them where buying is ahead and red where renting is, the
  break-even year marked. The Year 5 / 10 / 30 chips replace the old Snapshot
  Comparison card. **The Hidden Costs of Renting** is rent per month climbing
  against today's payment, with the year rent passes it, rent paid over the
  30 years and the home's value then. It says the payment is held flat in the
  estimate and that taxes and insurance can rise. The year table stays, as
  "Year by Year".
- One year in hand drives both charts, as in Equity. Monthly Cost Comparison
  is two bars (`RentBuyBars`).

## Quick start on an empty Blueprint (Chris 2026-12-04)
- A borrower who opens a shared Blueprint with no ZIP and no price gets a
  three-step start on the normal page: ZIP, price, down payment, then their
  monthly payment (council: `council/council-report-2026-12-04-first-entry.html`).
  The full 18-step Guided walk as a cold open read as a loan application; it
  is offered after the payment, by choice ("Keep going", which picks the walk
  up at the credit score step).
- **It is not Guided mode.** It runs on the guided ring and step bar
  (`quickOn` in `MortgageBlueprint.jsx`; rules in `src/lib/quickStart.js`) and
  never writes the saved Standard / Guided setting, which is per device and
  would follow the borrower into their other Blueprints. "Keep going" turns
  Guided on for that visit only and does not reset Purchase / Refinance.
- **Who gets it:** a client looking at the Blueprint their loan officer
  shared with them (`isBorrower`, however they got in) only. Never the loan officer,
  never in the Ops panel or split pane, never a flyer Blueprint, a refinance,
  a read-only Blueprint or while a loan officer is presenting. It steps aside
  without a word when the loan officer starts presenting or a number changes
  that the borrower did not type (no pointer, key or input event in the last
  six seconds). Left or finished, it stays away on that Blueprint on that
  device (`bp_quick_start_seen`). Not built yet: a refinance start, public
  visitors, and telling the loan officer a lead has started.
- The first step says who sent it ("Chris set this up for you. Three quick
  answers and you'll see your monthly payment."). The price step has "No price
  yet? Start with income", which closes it and goes to the Income section:
  What Can I Qualify For? is empty until income and savings are in (Chris
  2026-12-04), and reads "Add cash for closing" rather than "You qualify up to
  $0" when nothing is set aside.
- Counted in `ui_events` as `quick_start` (started, finished, skipped,
  no_price, explore, continued). `/?quick=1` on the dev server previews it
  without a share link.
- **No made-up numbers on a $0 house:** with no purchase price, Tax and
  Insurance in the payment legend and Payment Breakdown, and Closing Costs and
  Prepaid Expenses in Cash to Close, read "--" (`noPrice` in
  `CalculatorContent.jsx`, `empty` on `CashToCloseSummary`). They were starting
  assumptions and made an empty Blueprint look broken.

## NEW on add-on tabs (Chris 2026-12-04)
- A tab or Overview jump-list row that a person's own edit turns on (Flip
  Deal, Refi Summary, 3-Point Test, REO, Seller Net, Investor, Rent vs Buy,
  Prop 19, Rate & Points, VA Residual) wears a blue NEW pill until it is
  opened (or scrolled to), in the sidebar, the jump list, the phone's More
  and On-this-page sheets, and a dot on the bar's More. Rules in
  `src/lib/newTabs.js` (`ADDON_TABS`, `ADDON_SECTIONS`). Tabs that arrive
  from Ops or a wider window are not news, and nothing is new for 2s after a
  file, client or scenario changes. Session only, not saved.

## All In One loan type (Chris 2026-12-04, Phase 1)
- **A loan type after HELOC**, purchase or refinance: a first-lien, 30-year
  home equity line with a checking account built in. The name on screen is
  "All In One", never the lender's. The math is one pure file,
  `src/lib/aio.js` (`aioRate`, `aioRatePath`, `aioLimit`, `aioSimulate`,
  `aioCompLoan`, `aioCompare`), pinned in `aio.test.js`. The rules come from
  the lender's broker resource center and its comparison simulator, read
  2026-12-04; the header of `aio.js` lists them.
- **Rate = the 30-Day Average SOFR + a margin** (2.50 to 4.00, fixed for
  life), floor 3.75% (4.75% investment), lifetime cap the starting rate + 6.
  The index is `AIO_RULES.index` (3.93, read 2026-12-04) until one is typed
  on the tab: update it when the published figure moves; never guess it. An
  effect in `MortgageBlueprint.jsx` keeps the scenario's `rate` and `term`
  (30) in step, so the Rate card shows a read-only panel (`aioRatePanel` in
  `CalculatorContent.jsx`) instead of a field and today's rate tiles. Leaving
  All In One puts the rate back on the market.
- **Payment** is interest only on the loan at the starting rate (`pi`,
  `refiNewPi`), no monthly MI, APR reads the note rate.
- **Limits are the lender's wholesale rate sheet** (published 2025-12-01,
  from Chris's email, loaded 2026-12-04; `AIO_RULES`, `aioMaxLtv`,
  `aioUpfrontMi`): minimum score 700; a primary home to 80%, to 90% with a
  720 score; an investment property to 75%; lines to $3M, an exception past
  $2.5M. Above 80% there is one-time mortgage insurance (0.43% to 0.86% of
  the line by score and LTV): the tab shows it in a note, it is not added to
  Cash to Close. Refresh these when a newer sheet arrives.
- **Not sourced yet:** the qualifying payment for DTI and the reserve rule.
  The rate sheet says it is not the guidelines, and neither the emails nor
  the resource center have them (they are in the lender's broker portal).
  DTI still uses the interest-only payment. Ask Chris before changing it.
- **The All In One tab** (`src/content/AioContent.jsx`, tab key `aio`, there
  while the loan type is All In One) is the comparison simulator: the
  household (deposits, how often, spending, savings moved in, a one-time
  deposit and expense), the line (index, margin, where rates go) and the
  traditional loan beside it (today's 30-year fixed until a rate is typed).
  Stored on the scenario as `aio` (`normalizeAio`). **No made-up household
  figures:** nothing is simulated until deposits are typed in. Anyone who can
  edit the scenario types the household; only the loan officer sets the index
  and margin (`canPrice`).
- **The simulation is day by day:** deposits land on the balance on payday,
  spending is spread across the month, interest is the day's balance × rate ÷
  365, added up monthly and drafted from the line on the 21st. The limit
  holds 10 years, then steps down 1/240th a month; a balance over it has to
  be paid in (`forcedTotal`), which is the "household spends what it brings
  in" note.
- **The fair comparison stays on the page:** under the results, a note works
  out the same leftover paid toward the traditional loan instead
  (`aioCompare().same`). At a higher rate the All In One can cost more
  interest than that; its case is that the money stays available. Don't
  remove the note to make the product look better.
- Not built yet: Texas homestead terms, matching the lender's simulator to
  the dollar (theirs has its own pay-day conventions), the Refi Summary and
  PDFs wording for an interest-only line, a live index feed, more than one
  one-time deposit or expense.

## Overview motion (Chris 2026-12-05)
- Picked from side-by-side mockups (`.claude/mockups/overview-motion-options.html`).
  The shared pieces are in `src/components/Motion.jsx` (`useShown`, `useCount`,
  `CountUp`, `Roll`, `useDelta`, `DtiGauge`), CSS under "Overview motion" in
  `index.css`. **The rule for all of it: play once, the first time the thing is
  on screen, then sit still; after that only a real change moves.** Once per
  page load (`played` in Motion.jsx), so coming back to the Overview does not
  replay it. Reduced motion, print and a live presentation on either side
  (`html[data-bp-still]`, set in MortgageBlueprint.jsx) get the finished frame.
- **Today's rates (reworked 2026-12-06, Chris: "high end sexy pizzaz"):** a
  tapped tile presses in and springs up on a glow, two comets of light chase
  round its edge and a sheen crosses its face (`.bp-rate-sweep`). From the tap
  a ripple spreads, small stars fly off, and a comet arcs to the rate box
  (`src/lib/rateFx.js`: one fixed layer on `<body>`, never inside React's
  DOM, gone after 2.4s). The box holds its ring and rolling digits until the
  comet lands (`ratePick.wait`, `Roll`'s `wait`). Colors are `--fx-a/b/c` in
  `index.css`, one set per brand. Phone and refinance tiles get the tile
  effects and the comet when a rate field is on screen. The Get Today's Rates
  pill gets the ring, sheen and spring only: the page shifts under it when
  rates load, so nothing is drawn at the tap.
- **Top bar:** a figure that changes rolls to its new value (`Roll`). Payment,
  Cash to Close and DTI show a small arrow for two seconds, coral up and mint
  down; the others a gray one. No arrow while a file or scenario loads in
  (the pillar pulse's `SETTLE_MS`). `Stat` in `UnifiedHeader.jsx` keeps one
  identity through a ref so the digits are not remounted on every render:
  keep it that way.
- **Cash to Close Summary (purchase):** one bar builds piece by piece (down,
  closing costs, prepaids, payoffs), credits take a hatched bite off the end,
  each row has its piece's dot, and the total counts up. A refinance has no
  bar; its total still counts.
- **Debt-to-Income:** a half dial in Qualifying Ratios, needle to the ratio,
  the limit a mark on the dial (the scale follows the limit), the figure
  counting up under it. It replaced the 36px figure and its bar.
- **What Can I Qualify For?:** the price counts up, the limit bars fill, and
  the limit that sets the max is ringed twice (`.bp-bind`).
- **Income:** each kind of pay joins the mix bar in turn and the total counts
  up. The Area Median Income bar fills and a marker slides to where the
  household lands.
- **Sections:** a section's body fades up 14px the first time it is on screen
  (`.bp-rise` on `CollapsibleSection`).
- A hook that watches an element which may not be there on the first render
  (a card drawn only once there is income) must use `useShown`: it holds the
  element in state. `useSeen` in `lib/useTween.js` only looks once, at mount.

## Down Payment Optimizer (Chris 2026-12-06)
- "How much should I put down, against keeping the money working in the market?" An Overview section after Equity (`overview-downopt`, purchases on Conventional or Jumbo with one loan), picked from two rounds of mockups (`.claude/mockups/down-payment-optimizer-combined.html`: Chris wanted all three layouts open at once, not one of them). Turned on from Add to this Blueprint only: the link under the price card ("Is 20% the right amount to put down?") is gone (Chris 2026-12-07: it crowded the card, worst on a phone). Don't bring it back.
- **One engine, `src/lib/downPayment.js`** (pinned in `downPayment.test.js`); `components/DownPaymentOptimizer.jsx` only draws what `downOptView` returns. Two down payments on the same home: both paths start with the same cash (the larger down payment) and spend the same each month (the dearer payment), so the lower payment invests the difference. Never drop that rule: without it the comparison is rigged toward less down. The score is home equity plus investments after tax.
- **The headline is the break-even market return**, which needs no forecast. The dollar figures (who is ahead, the chart, the ladder's bars) wait until someone picks a market return: it has no default. The market return is a yearly figure that compounds (monthly growth is its twelfth root, so 8% a year is exactly 8% a year), and the page says "compounded" (Chris 2026-12-09). With no PMI and no tax the break-even is the loan's own rate compounded over the year (6.5% charged monthly is 6.70%), which is the test that pins the math.
- **Views, not copies:** each down payment gets this Blueprint's own PMI (chart overrides, then the rate card; the Blueprint's own row keeps the rate its payment shows), the Tax Savings engine year by year (`calc.taxSavingsFor`: SALT cap, standard deduction, the $750,000 interest limit), long-term gains tax on the investments at the end (`calc.gainTaxFor`), DTI and the county loan limits for the row tags. Appreciation is the scenario's own `appreciationRate`, the one Equity uses. No income on file: taxes are left out and a note says so.
- **Appreciation only moves the answer through PMI:** the home gains the same on both paths. PMI comes off at 78% of the price, or on a new value at 75% after two years and 80% after five (the rules in `miRemoval.js`).
- Stored on the scenario as `downOpt` (`normalizeDownOpt`): on, market return, timeframe, the down payment compared, and a rate typed for a row (that row only; the Blueprint's own row always uses the scenario's rate). A follower sees what the presenter set. Apply sets the down payment (and a typed rate) and lets go of a held loan amount.
- **The tax math is a fold (Chris 2026-12-09):** "Tax savings at each down payment", a `TabCard` under the ladder whose tab is the fold (`useSharedOpen("dpo.tax")`, so it opens on a follower's screen), with what the larger down payment gives up a year in its pill. Open: the year-one walk for the two down payments being compared (loan, interest, interest that counts, the SALT bucket, itemized against standard, federal and state saved) and every down payment's year-one and timeframe savings against the Blueprint's own. Each option's `tax` comes from `downOptView` (`taxDetailFor` is `computeTaxSavings` itself); nothing is worked out in the component. Not drawn with no income. "What the market has to earn" carries the year-one math of what the extra down payment earns and is held to the height of the chart beside it. The jump-list row reads "Down Payment Optimizer", never "Down Payment".
- **Load more (Chris 2026-12-09):** the ladder lists 5 / 10 / 15 / 20 / 25% and the Blueprint's own; a quiet "Load more" link row at its foot adds 30, 40 and 50% (`downOpt.more`, `DOWN_OPTIONS_MORE`), and "Show fewer" takes them away. One of them being compared stays on the sheet.
- Tapping a ladder row changes what the whole section compares with the Blueprint's own down payment. The assumptions note and "An illustration, not investment advice" stay on the page: Chris is a loan officer, not an investment adviser.
- **Selling investments for the down payment (Chris 2026-12-09):** the "Where the down payment comes from" card, Cash on hand | Selling investments. Selling asks what the holdings are worth today, what was paid (cost basis) and whether they were held over a year; both figures are blank until typed, and nothing is worked out without a cost basis or without income (the bracket decides the tax). `stockSale` solves how much has to be sold to net the down payment after the tax on the sale; the card shows the sale, the gain in it, federal (long-term rates, or ordinary income when held a year or less), the 3.8% net investment income tax, state, the total and the effective rate on the gain. The tax is `calc.saleTaxFor` (the same functions Seller Net uses). In the comparison both paths start with the same holdings: the larger down payment sells more, the smaller keeps the unsold shares at their old basis (`stockKept`) and pays that tax at the end of the timeframe, so the tax is put off, never skipped. With no gain in the holdings the answer is the cash answer (the test that pins it). Shares sold carry the average basis. Stored as `downOpt.stock`. It does not touch Assets or Cash to Close.
- **The sale shows its math, and the shares can be picked (Chris 2026-12-09):** every line of the stock sale carries its arithmetic in small gray type (the gain as a share of each dollar sold, federal at its average rate on the gain, the 3.8% on only the part of the gain over the income line, the state, the tax per dollar sold, and why that much is sold). `saleTaxFor` hands over `niitBase` / `niitOver` for it. "+ Picking which shares to sell?" opens two boxes, what the shares sold first are worth and what was paid for them (`downOpt.stock.pick`, specific identification): `stockSale`'s `first` sells them at their own basis, then the rest at what basis is left, and the card says what that saves against average cost. Picked shares that do not fit in the holding are ignored, with a note. A blue note says the sale covers the down payment only, gives the sale that would also cover closing costs and prepaids (`cashToClose`), and that the tax is not paid at closing. Closing costs stay out of the comparison: they are the same on both paths.
- Not built: FHA / VA against conventional, a reserves check per row, using the cash to pay off other debts, a refinance or recast later, bad years in the market.

## Origination fee and points: $ or % (Chris 2026-12-11, asked for by Kim)
- Both take dollars or a percent of the loan, in Settings > Default fees and
  on the Costs tab, with one switch (`src/components/UnitToggle.jsx`, also
  Seller Credit's). A percent follows the loan amount.
- On the scenario: `originatorPct` (null = the dollars in `originatorComp`)
  and `discountAmt` (null = the percent in `discountPts`). Setting one side
  clears the other, through the setters. Read `calc.originatorFee` and
  `calc.pointsCost`, never the raw fields; the math is `feeOnLoan` in
  `src/lib/feeDefaults.js`, on `calc.feeLoanBasis` (the new loan on a refi).
- In a default sheet the percent is `pcts[key]`. Discount Points is a
  built-in row there; a hand-added "Discount Points" fee reads as that row.
- **Every new scenario starts on the loan officer's sheet (2026-12-15):**
  "New scenario" through `applyFeeSheet`, a new client's first scenario and
  an Arive import through `sheetState` (same file), laid over the blank state
  before any prefill. The origination fee is an APR finance charge, like
  points (`aprFinanceCharges`, and Compare's estimate).
- `originatorComp` was never saved with the scenario before this date. A new
  fee field goes in `liveState`, `loadState`, the autosave deps and the calc
  deps, or it is lost on reload.

## Appraisal paid outside closing (Chris 2026-12-22)
- "That's the one fee that we typically pay for on a credit card." A small
  gray switch on the Appraisal Fee's own line on Costs (inline, never on a
  line under it: Chris 2026-12-23), "Paid outside closing"
  (`PaidOutsideSwitch` in `CostsContent.jsx`; green when on). Keep it
  discreet: never a full `ToggleRow`, and only the appraisal has one.
- Stored as `appraisalPaid`, off by default. **The fee stays in closing costs**
  (it is still a cost of the loan, so a refinance's breakeven and Compare stay
  honest) and comes back as a credit, like paid earnest money:
  `appraisalPaidCredit` in `src/lib/feeDefaults.js`, read by the live engine
  (`calc.appraisalCredit`, inside `totalCredits`) and Compare's estimate. The
  Credits card and the fees worksheet PDF list it.
- It travels with the contract's fees to every scenario (`SHARED_FEE_KEYS`).
  A settlement statement that collects the appraisal turns it off.

## A refinance's own payment, equity and savings (2026-12-23)
- **`calc.housingPayment` on a refinance is the NEW loan's**: its P&I, tax, insurance, MI, HOA and the payment on a second or third lien that stays (`refiLienPmtKept`; 0 when the second-lien question is No or the lien is paid off). The top bar, DTI, reserves and the payment card all read it. It was the purchase's until this date (a loan on the home's whole value), and the top bar called the difference "Second lien". Never label a leftover: name the row from the engine. A kept lien that is also a Debts row counts once (`keptLienOnDebts`, `refiLienPmtOnDebts`).
- **`calc.loan` / `calc.pi` / `calc.ltv` are the purchase's.** On a refinance read `refiNewLoanAmt` / `refiNewPi` / `refiNewLTV`; Equity and amortization read `amortLoan` and `amortDown`. `calc_summary` has its own refinance branch (`src/lib/calcSummary.js`, `isRefi: true`), given the engine's figures by `refiSummaryRef`. `calc.apr` and the temporary buydown are on the new loan too.
- **Nothing is compared to a payment nobody entered** (`src/lib/refiGap.js`, `calc.refiGap`): "payment" = no current payment, so savings, breakeven, tests 2 and 3 and every lifetime figure show "--" and ask for it; "interest" = the payment does not cover the interest on the balance, so only the figures that follow the old loan to its payoff are blank. A new screen that shows refinance savings goes through `knownOr` / `overTimeOr`.
- **No payment entered means no derived one either (2026-12-24):** interest worked out from the balance is never shown as the client's payment, nor set against the new loan row by row. `refiPaymentRows` is empty and the skipped payment is 0 until it is entered.
- **Equity after a refinance is `calc.refiNewEquity`** (home value less the new loan and any lien that stays; below zero shows with a minus). Never work it out from the old balance.
- **The old first mortgage counts once.** `subjectFirstRow` (`src/lib/subjectLiens.js`) says which Debts row is that loan: tagged `subjectLien: "first"`, linked to the subject home, or the one unlinked row named "Current Mortgage". Any other unlinked mortgage may be on another home and still counts. "Use the payoff" moves that row's balance with it (`subjectDebt` in the patch: that row only, never the whole `debts` list, so Undo keeps debts added since).
- **Tax or insurance moving in or out of the payment is never savings or a cost** (`src/lib/refiEscrow.js`, `calc.refiEscrowMoved`). A screen that shows Current less New as savings takes both totals from `refiMonthly` (next bullet), or it does not add up. The sentence about who pays them comes from `refiEscrowNote`, which follows both loans' switches.
- **The Refi Summary's monthly table (2026-12-26), screen and PDF, comes from `src/lib/refiPayTable.js`:** tax, insurance and HOA are on both sides whoever pays them, each row says so when it is outside the payment, HOA shows only with dues, and the total holds every row. Current less New is `calc.refiMonthlyTotalSavings`. A bill nobody entered shows "--" for today and the new loan's estimate stays out of both totals. Change a row there, never on one side only. `refiMonthly` is that total for every other place that prints one (fees worksheet PDF and its email, text summary, Savings pop-up, Compare), with `refiMonthlyLines` for the rows under it; `calc.refiNewTotalPmt` / `refiCurTotalPmt` are only what the lender collects and are never labeled a total.
- **Phone top bar on a refinance:** five figures do not fit beside a worded pill, so under 480px of bar (`barW`, measured) the pill is its count ("2/3"), Savings drops "/mo", the brand line shortens, and row one's buttons are 36px so the client's name keeps its room.

## Closed loans come with a refinance prebuilt (Chris 2026-12-24)
- Chris: "Every closed loan, I want a refi scenario prebuilt ... at a rate 0.5% better. Assume we don't have a mortgage statement."
- **One builder, `prebuiltRefiState` (`src/lib/prebuiltRefi.js`)**, for both `?ariveRefi=` and the batch. It returns a partial state: always lay it over `blankStateRef` and the refinance fee sheet. Always Rate/Term with no cash out, whatever the closed loan was. The old loan is the file's own amount, never one rebuilt from the down payment percent: the TOTAL for FHA / VA / USDA (the financed fee is in the note), the base otherwise; MI is estimated on the base.
- **A state built outside the app sets `rateCustom: true`.** The blank state says false, and then today's market rate replaces the one you set.
- Arive sends no tax, insurance, HOA or MI dollars, only whether they were escrowed. The prebuilt refinance takes them, and the escrow switches, from the client's "As closed" scenario (`closedHomeFigures`); an estimate is the fallback. The same figures are on both loans. California's $7,000 exemption and $1,500 assessments never go on a home elsewhere.
- With the original amount, rate, term and closing day known, the current P&I is known too (`refiGap` is ""): it is the contract, not a guess.
- **Batch:** `?prebuild=<guid>,<guid>` or sessionStorage `bp_prebuild_queue`, loan team only, on a freshly opened page. `src/lib/prebuildRunner.js` has the rules, `PrebuildPanel.jsx` the screen. Per file it finds or makes the client, then adds "As closed" and "Refi at 0.5% lower" only where that loan has none, both hidden from the client (`PREBUILT_VISIBILITY`). What exists is read, never written, except a rebuild (below). Results without names: `window.__bpPrebuild` and sessionStorage `bp_prebuild_results`.
- **A scenario belongs to a loan, never to a name:** the batch stamps the Arive file's id as `prebuiltFrom` on both rows and matches by it first; a row without one is this file's only when its own amount, rate and closing day agree (`loanRows`, `refiIsOf`, `closedIsOf`). An unmarked "As closed" whose amount was corrected from its statement still matches (`closedNear`: same rate, within 2%, never another home; the rate alone for a client's only loan, with `closedAmountDiffers`), and is then marked: that one key, no other. A client's second loan gets its own pair with the street in the name ("As closed · 123 Main St"; the funded month too on the same street). Results say `pair` and `loanIndex`, never an address.
- New clients are saved as `closed` (past client). An existing client's status is only reported (`clientStatus`). The sidebar's Lead / Pre-Appr chip is the live Arive row (`clientStage`), not this.
- The batch never opens a client: each state goes through the page's engine under `pdfSwapRef` (autosave off), starting from a blank page, and the row is created only once the numbers settle. **It never sends, shares, invites, changes a deal team or writes to Arive.** A name already in the book under another email stops that file; run it again as `guid:<client id>` or `guid:new`.
- **Opening a file is not answering it** (`followEscrow`, `src/lib/refiEscrow.js`): the new loan's escrow switches follow the current loan's only when a person changes those.
- **The upfront fee of ANY refinance is worked out in `src/lib/refiUpfront.js` and nowhere else**: IRRRL 0.5% (0 when exempt), other VA by use, FHA 1.75% less the old premium's refund (FHA to FHA, 36 months), USDA 1%. It is financed: the new loan amount is the WHOLE loan (a typed amount too, fee inside it), and LTV and MI use the base. A new cash-to-close table or PDF prints it with `refiFeeRows(calc)`. An IRRRL and an FHA streamline have no LTV limit (`refiMaxLtv` null); both have a seasoning date (`refiEligibleFrom`).
- **`refiPrebuilt` is the "nobody has priced this" mark**: numbers and true / false only (`normalizePrebuilt`), set only by the batch, turned off by a rate typed by hand. While it is on, the banner, the email draft and every PDF / export say it is an illustration (`illustrationLine`). A new export or email carries that line. The 3-Point Test then says "would" (`prebuiltVerdict`) and Cost of Waiting is empty.
- **`EDITED` (prebuiltRefi.js) is hashed into every saved mark.** A new answer a person can change belongs there or a rebuild could write over their work, but adding a key makes every refinance already saved read as changed: rebuild them all first, or version the signature.
- **MI steps (80 / 85 / 90 / 95 / 97):** on a prebuilt conventional refinance, payoff interest and fees never carry the loan past the step the old loan closed in (80% when it has no MI); the difference, up to 1.5% of the balance, is brought in cash (`holdTierOf` in `refiNewLoan`, `cappedAtLtv` in the summary).
- **Rebuild:** `&rebuild=1` or `guid:rebuild` writes over a refinance only when `machineMade` says nobody touched it, by what is in it, never by when it was saved (opening a scenario can save it). Keep it refusing when in doubt; it never writes "As closed" beyond the `prebuiltFrom` mark and, on a rebuild, its `loanPurpose` when it says primary, the file says second home or rental, and no person changed it (`closedPurposeOff`, `closedHandEdits`; `occupancyFixed` in the result). It may rename another loan's untouched refinance off the plain name.
- **A second "As closed" this tool made is an `orphan`:** reported, never deleted, unless `&prune=1` (with `rebuild=1`): then only a row `settleClosed` proves is an untouched, hidden copy with no statement, after its refinance was rebuilt from the one that stays.
- **A statement on "As closed" outranks the Arive file** for the old loan's amount and closing day (`statementOriginal`; `originalFrom` in the result), while the statement is in use.
- **The first payment is the 1st of the second month after closing, or of the next month** when the applied statement gave interest back (closing by the 15th) or charged none (closing on the 1st to 5th): `earlyFirstPayment` / `firstPaymentLag` (`src/lib/refiUpfront.js`), kept as `refiPrebuilt.firstPay`. The builder, the page's balance, the seasoning date and Compare all read `firstPaymentLag`; never write "second month" anywhere else. Results say `firstPayment` and `firstPaymentFrom`.
- **A refinance has an occupancy (`src/lib/occupancy.js`):** `Refi 2nd Home` and `Refi Investment` beside the two primary values; `refiPurpose` alone says rate and term or cash-out. The prebuilt one takes it from "As closed", then the file. A check on `loanPurpose` goes through that file, or a refinanced rental reads as a primary home. `refiMaxLtv` and UWM's MI card follow it. Ops sends a refinance's purpose with no occupancy in it: `withAriveLoan` reads `loan.occupancy`.
- **Cash brought in to hold an MI step is a note, never a row** (`refiHeld`, `held` on `refiCashTable`): the loan and payoff rows already hold it. A new cash-to-close table or PDF prints it under the payoff.
- **A refinance's insurance default is `defaultAnnualIns` too**, set in `withAriveLoan` (the page's auto estimate is purchases only). Saved rows on the old flat $1,500 keep it; a rebuilt refinance does not copy it.
- **A refinance's cash table is `refiCashTable(calc)`** (rows and total off `refiEstCashOut`), and its savings are `refiPiMiSavings` everywhere, the 3-Point Test included. Never add either up on a screen.
- An ARM is read from the product name (`armOf`) and only said out loud (`armLabel` in the current loan's fields); no caps or margin are ever filled in. A conventional loan over the county's limit is set to Jumbo up front (`scenarioLimits`, the page's own rule).
- The header and the step bar show cash due AT CLOSING (`refiEstCashOut`); skipped payments and the escrow refund are lines of their own.
- An Arive file whose detail is refused comes with `partial`, `missing` and `reason` only when asked for (`fetchAriveImport(id, { partial: true })`); without a rate nothing is built.
- `scripts/settlement/prebuiltMatrix.test.js` runs the whole batch on made-up files through the real engine on six dates; `PRINT=1 npx vitest run --reporter=verbose` on it prints the table. Add a file there with any new rule.
- Not modeled: FHA's cap on a streamline's new principal, HUD's own 210 days from closing (ours, from the first payment, is later), and the old escrow account's balance.

## Arive import: costs on the file, and "Use the fees from Arive" (Chris 2027-01-01)
- "I would like there to be a checkbox after you upload the 3.4 to say whether or not you want to import/override the fees." Arive's API has **no itemized fee sheet** (nor does its 3.4 export): only the figures Ops sends as `loan.costs` (loan-pipeline `api/helpers/_ariveCosts.js`, never the comp, blanks and zeros left out). Rules in `src/lib/ariveCosts.js`, drawn by `components/AriveCosts.jsx` on the 3.4 step and on My Pipeline's import.
- **Facts come over by themselves** (`ariveFacts`): tax, insurance, HOA, seller credit, the earnest money amount (never that it was paid). Tax and insurance only with a street address: on a TBD pre-approval they are a guess, and taking them would hold one tax rate while the client shops from city to city.
- **Fees never replace the loan officer's defaults unless the box is ticked**, and it always starts off: discount points (a percent of the loan) and the credit report fee (`ariveFees`), each shown beside theirs, only where they differ. Arive's broker fee was blank on all 24 files read, so it is not used: find out what it holds before adding it.
- Opened later from Debts or Assets, the 3.4 step asks for the client's Arive file again for the box. "Refi in Blueprint", the prebuilt batch and the automatic application import never take the fees; the first two take none of the costs.
- **Cash to close beside Arive's** (`ariveCashCheck`) is on a fresh purchase import only. Arive has already taken the earnest money off, so ours takes the same deposit off before they are compared.

## Settlement statement into Costs (Chris 2026-12-22)
- "Scans and reads a closing settlement statement and then inputs the fees into Blueprint ... updates the name of the fee and the cost", for files in contract. A strip on top of Costs ("Fees · in contract", `src/components/SettlementFees.jsx`): drop the PDF or a photo, or "Read a statement". Loan officers with a client or scenario open only (`canReadSettlement`): never a borrower, a flyer, a read-only file or the PricePoint scratch copy.
- **On Costs only in contract, on the Pricing tab always (Chris 2027-01-01: "not when you're just shopping and preapproved").** One rule, `src/lib/contractStage.js`: in contract = the client's loan in process (`live_loan`, same kind of loan, not funded yet) or the contract date typed in Side Notes. Fees already read from a statement, or a read under way, keep the strip on Costs; sharing that is on keeps only its switch. On Pricing (`where="pricing"`, `feesEl`) it fills the open scenario's fees and links to them. Hide (`CompHide`) blanks the rate sheets and leaves the reader, which shows no comp. Never put it back on a shopper's Costs.
- **A reader, not an agent** (the tax bill pattern): `api/settlement-read.js` sends the file once to Claude Haiku 5.5, asked only to copy the buyer's columns into a fixed shape (`SETTLEMENT_SCHEMA`; on a combined statement the buyer's pair only, never a person's name). `src/lib/settlement.js` does the rest and is pinned in its test to the fee lines of an ALTA buyer statement (`settlement.sample.js`; **its address is made up: never put a real client's address or name in a fixture**): the lines must add up to the statement's own subtotals, each line is mapped to a Blueprint fee row by `ALIASES` (`classifyLine`) or becomes its own row, and nothing changes until the review is applied. Never give the model a tool or let it decide a figure. The file is never stored. Needs `ANTHROPIC_API_KEY` (`GET` answers `{ on: false }` without it and the link never shows).
- **The review** lists each line, the row it goes to (a menu: any standard row, or its own row under A / B / C / E / H), the amount now and the statement's. Untick a line to leave it out. It says when the lines do not add up, when the statement is for another address or another loan amount, and which standard rows are taken off because the statement has none.
- **What it writes** (`planPatch`, applied by `applyFeePatch` in `MortgageBlueprint.jsx`): the fee rows, the statement's own name for a row (`feeLabels`, read with `feeLabel`; the Costs tab and the fees worksheet PDF both use it), rows of its own (`customFees`), rows taken off (`hiddenFees`), points (as a percent when the percent reproduces the dollars to the cent), and seller / lender / realtor credits and the HOA transfer fee when they are on the statement. `feesFrom` records which statement. On an estimate, prepaid interest, impounds and the insurance premium are not written: the review shows the statement's figure beside the Blueprint's, since those follow the closing date, rate, tax and insurance (a final statement is different, see the next point). **A tax proration is written (Chris 2026-12-22, the same day):** it is a line of its own in the review, a credit row under Credits to Buyer when it comes back to the buyer (a `customFees` row in "CR") and a row under H when the buyer owes the seller; never in the fee total, untick to leave it out, and a later read's proration replaces the earlier one's.
- **A FINAL statement is the truth; an estimate that adds up starts the same way since 2026-12-24 (Chris 2026-12-23: the Blueprint has to match the statement to the cent; "if anything didn't match, ask why").** Applying a final statement brings the price, loan and closing date to it and writes one `settled` object on the scenario: the statement's own totals for prepaid interest, premium, impounds net of the aggregate adjustment, a tax installment, transfer tax, commission, a financed VA / FHA / USDA fee, payoffs (debts, or the old loans on a refinance) and money received, plus the printed balance and a total per part (figures only, never a name). `calcBase` reads each in place of its own math and adds no HOA certificate or dues of its own. A final Closing Disclosure counts the same as a final statement (`isFinal`). `checksOut` decides where the review starts: a final document whose lines add up, or one that is not final whose lines come to its own printed balance with the lender's fees on it (it stays marked an estimate). Anything else, and a whole-dollar Loan Estimate, starts on **Keep mine**; the switch opts in. Never on Fix & Flip.
  - **It is one lock, held by the price, the loan, the closing date, the program, the rate, the VA fee answers and what is paid off at closing** (`settledOff`; the last four are noted by `stampSettled` when it is applied. Conventional turning Jumbo by itself is the same program; the term changes no locked figure, so it holds nothing). A new thing the locked figures depend on goes in `stampSettled`, `settledOff` and `settledTerms`. Applying it also stops the rate from following the market. Change one and every figure goes back to the Blueprint's math, and the strip says which one moved, with "Put the statement's back" and "Use my own figures" (clears it). A fee row can still be edited: the strip then names the difference and the section it sits in. "Matches escrow to the cent" shows only when the balance AND every part agree (`settledCheck`), so two errors that cancel are not a match.
  - **Money received counts like a deposit marked paid:** on a purchase `calc.cashToClose` is what is left to bring (the statement's balance, `calc.balanceDue`; negative = due to the borrower), so every screen agrees. `calc.cashNeeded` is before the money received (the same number with no lock): returns, Rent vs Buy, the Down Payment Optimizer and the closing cost percent read that one.
  - **A refinance (2026-12-23):** under a lock `cashToClose` = `balanceDue` = -`refiEstCashOut` = payoffs + costs + prepaids - credits - money received - the new loan (negative = cash to the borrower). With no lock a refinance's `cashToClose` is its costs only, as before: don't change that. `refiNetCredits` includes money received, so pass `totalCredits` to anything that sizes a loan. The printed payoffs are split by wording for the screens that list each loan (`payoffSplit` → `payoff2` / `payoff3` / `payoffDebts`, the first mortgage is the rest); the total never depends on the split. Applying it fills the current balance and a junior lien only when the scenario has none (`payoffFields`): a servicer's balance is not the payoff and runs the savings, so it is not written over quietly. **One too far off to be the same loan is offered in the review** (2026-12-23, `balanceOffer`: more than 3% of the payoff and more than $2,000 apart), Keep mine | Use the payoff, on by default when `checksOut`. With no balance on the scenario the payoff fills it and the review says so (`blank`).
  - **Escrow follows a final document (2026-12-23, `escrowOffer` / `escrowFields`):** no impound lines, or a disclosure that says there is no escrow account, takes tax and insurance out of the payment; impounds put them in. Its own Keep mine switch, undone with the rest. An item the document does not settle stays as it is, a sheet with no lender charges is silent rather than "none", and FHA / VA are left alone. The reader copies a disclosure's `escrow_account`, `tax_in_escrow`, `insurance_in_escrow` and the one monthly total `monthly_taxes_insurance` (readings from before have none of them). **That total is told in the review and never divided into tax and insurance.** New reader fields are words or required numbers where possible: the schema has a limit on nullable ones.
  - **A Closing Disclosure:** only the Borrower-Paid At Closing column counts; section totals are dropped, the loan amount is added from page 1, "Cash to Close" is the printed balance (it prints no column totals, so `dueOk` is its check) and the date is the disbursement date. **Final or not is worked out, never the reader's opinion (`disclosureEstimated`, 2026-12-26: the same one was read as final, then as an estimate):** a word stamped on it or in its title (`disclosure_marked`), else final when it was issued on or after closing day or its money has already moved, else null. One issued before closing says so in the review (`issuedEarly`). `kind: loan_estimate`, or whole dollars on every line, is always an estimate. Property tax by the month with no dates on it, or on any refinance, is a bill (`taxInstallment`), never a split with a seller.
  - A statement with no lender charges leaves interest, premium and impounds the Blueprint's own (null in `settled`), and says so.
  - **`settled` holds figures, a date and two enums only** (`loanType`, `vaUsage`; anything else becomes blank), because a realtor guest receives it: their cash to close has to match. Never put a name or a line's wording in it (pinned in `settlement.test.js`). It is left out of a scenario that never had one, and written as null once cleared.
  - `settled` belongs to one scenario: a duplicate or a new scenario never carries it (`withoutSettled`), never in `SHARED_FEE_KEYS`, and `withSharedFees` skips a scenario that holds one.
  - **No line is dropped.** One nobody can name is listed in the review and becomes a row or a credit. Tests for "N months at $X" and a tax installment come before premium and fee in `classifyLine`. The direction of the balance comes from the lines (charges less credits); the printed one is a check (`dueFlipped`, `dueOk`).
  - **`node scripts/settlement-compare.mjs <dir>` is the acceptance test**: it runs the app's own `calcBase`, `loadState` and effects (sliced out of `MortgageBlueprint.jsx` by `scripts/settlement/engine.mjs`) on real statements kept outside the repo, from matching terms and from deliberately wrong ones, saved and reopened. `scripts/settlement/compare.test.js` does the same on made-up ones. A renamed function the engine slices fails loudly: fix the slice there.
- **Lender fees (sections A and B): Keep mine | Use the statement's (Chris 2026-12-22, the same day).** Escrow's first fee sheet has only escrow's and title's own fees, and reading it was about to take off every Section A and B row on Willard Sample's file. The review has a switch (`lender` on `buildPlan`, `plan.keepLender`): **Keep mine** never takes a lender row, the points or the origination fee off or sets one to zero, though a lender line the statement does list, or a line filed under A or B in the review, is still written; **Use the statement's** makes A and B the statement's. It starts on Keep mine when the statement as read lists no lender fee (`plan.hasLender`, judged before any line is moved), else on Use the statement's. Sections C, E and H are always the statement's. `planPatch` merges with `current` when keeping (its A / B custom rows, hidden rows and names).
- **Two columns per line: Section, then Name in the Blueprint (Chris 2026-12-22).** The section (A, B, C, E, H) is read off the statement and can be changed; the name is a standard row of that section or "New row, named below" with a box for its name (`picks[id].name`). Never one combined "Goes to" menu again. Lines under a recording heading ("Deed", "Deed of Trust") add up into Recording Fees.
- Undo puts back every field that read wrote (the price, loan and date too, on a final statement). A loan officer's apply leaves one text block on the Notes page (`statementNoteText`: figures and fee names, never a name), rewritten by the next read, taken back by Undo.
- **This scenario | All scenarios** (`feesShared`, shown once the client has another purchase scenario; cloud clients only): All scenarios writes the contract's fees and names to every other purchase scenario's saved state (`copyFeesToAll`, `withSharedFees`, `SHARED_FEE_KEYS`), and later fee edits follow after 1.5s to the scenarios still switched on. **Never points or the lender credit** (they are each scenario's own pricing); an origination percent stays a percent. A scenario switched back to This scenario keeps its fees and stops following. A new scenario made while it is on starts on them. A note says when the lender's title insurance was priced for another loan amount.
- `customFees` and `hiddenFees` were not saved with a scenario before this date (a custom fee row was lost on reload). They, `feeLabels`, `feesFrom` and `feesShared` are in `liveState`, `loadState` and the autosave deps.
- **Opening a scenario never changes its saved title or escrow fee (2026-12-23).** The tiered refi schedule prices them when the loan or the state is changed (`tierSig`), or when a new refinance arrives without them (`sheetState` leaves them out). A fee typed by hand or read off a statement is not re-priced (`titleEscrowTouchedRef`).
- A refinance created from an import or Refi Hunter lists the loan it replaces under Debts (`withCurrentMortgage`), at creation only.
- The review's state lives in `MortgageBlueprint.jsx` (`settleRead`): Costs is drawn in two places and the Overview remounts it, which closed the review mid-read.
- `/?settle=1` on the dev server previews the strip and the review signed out, reading the test fixture (no file is sent anywhere). `/?settle=all` adds the This scenario | All scenarios switch and `/?settle=shop` is a client not in contract (no strip); a file whose name has "estimate" in it is read as an estimate.
- **Names (2026-12-23):** `cleanLabel` drops a bracket that holds an amount or was never closed, and the parts a fee is made of ("Deed: $41.00 Mortgage: $97.00", `withoutParts`, also on names already saved); `prorationLabel` gives "County taxes 11/24 to 1/1" and never cuts inside a number. Only a tax proration is worded as a tax (`prorationText`).
- **A refinance disclosure's payoffs have their own place in the answer (`payoff_lines`, `payoff_total`, 2026-12-26)**, merged into the lines and never counted twice. None read while the paper prints a total, or the lines are off and the scenario has a loan to pay off (`payoffMissed`): the review says the payoff was not read, and the figures start on Keep mine.
- **A second read never relabels a statement (`heldStatus`, 2026-12-26).** When the scenario already holds the same document (kind, date, loan, price and balance to the cent) as final or as an estimate, that status stays; the review says the read disagreed and has an Estimate | Final switch.
- **A long packet (2026-12-26):** the reader is told to read ONE copy of the closing, has 16,000 output tokens and 100 s (8,000 tokens take about 30 s), and an answer stopped at the limit is `cut_off`, never `unclear`. The log line's `stop=` says which.
- **An estimate in use says so everywhere** (`settled.estimated !== false`): "estimated closing", never "settled" (`statementDate`), ESCROW EST. tags, the Notes block and the fees worksheet PDF.
- **Monthly insurance and tax (2026-12-23):** when the impound lines print a monthly amount, or it divides to the cent (`statedMonthly`, never a guess), the review offers it, ticked when `checksOut`. Two policies' lines add up and each is told. With no impound line, a twelve-month premium (what was paid outside closing included, `statement.outside`) gives the annual figure; **with both, the premium wins (2026-12-26: it is the bill)** and is offered whenever it is more than a few cents a year off the scenario's. The one exception is a premium that does not print its twelve months and is over $3 a month off the impound line: it may be part of a bill, so the impound line's is used and both are shown. The review always says the yearly figure it will save. Flood, wind and hail, earthquake and association policies are never the homeowner's premium, even as the only policy (the review then says the homeowner's is not on it). `monthlyFields` writes it: insurance by the year, a refinance's tax by the year, a purchase's tax as the rate that comes to it with the fixed assessments kept. The cash to close does not read it.
- **Monthly HOA (2026-12-24, `src/lib/settlementHoa.js`):** a month's dues, a printed rate, or a split with its dates gives the month; two associations in one period add up; one-time charges never count. It fills a blank, never replaces another figure by itself, and with no period the review only says dues were seen (`hoaUnclear`).
- **Undo survives a reload in the same browser tab** (`src/lib/settleUndo.js`, sessionStorage), while that read's fees are still on the scenario. Never put the earlier figures in `state_data`: guests receive it.
- **Purchase / Refinance defaults run when a person switches the type** (`pickTransactionType` → `applyTypeDefaults`), never on load. They were effects on `isRefi` until 2026-12-23, and `isRefi` starts null, so opening any saved scenario wrote over its escrow, title and appraisal fees, and a refinance's closing date. Never bring back an effect on `isRefi` that writes a saved field.
- **An Arive import is the loan Arive has** (`withAriveLoan` in `src/lib/arivePrefill.js`): the note rate stays (`rateCustom`), the loan is exact to the dollar, the closing date is Arive's funded or closing date, a refinance's amount is the new loan (never the old one's balance).
- **What a line is (2026-12-24, from about 60 real statements; made-up copies of the layouts are in `settlement.test.js`):** decide from the heading AND the wording, never one statement's string.
  - "Proceeds Payable" / "Funds to Close" under Funds Transferred is the balance, not a line (`isBalanceRow`). Under New Loans one principal line is the loan; any other credit there is the lender's. The aggregate adjustment is always impounds.
  - A consumer debt or a bare creditor name among the charges is a payoff (`isDebt`): in cash to close, never a closing cost.
  - On a disclosure the printed letter wins: a tax in E is transfer tax, nothing in A to C is a property tax, and a standard row from another section becomes its own row where it is printed.
  - The reader marks each row's `side` and copies page 3's K and L into `summary_lines`. `sellerLine` flags a charge that looks like the seller's; only a click drops it.
- Not built: seller-side statements (turned away), the copy for local (signed-out) scenarios.

## Compare: the board on top, and one sort for the whole tab (Chris 2026-12-21)
- "Too many words, it needs to immediately have a scannability", and the options have to be rearranged (most down to least, lowest payment first, lowest cash to close first). A purchase Compare opens on **the board** (`src/components/CompareBoard.jsx`): one row per option, every saved option (not only four), a column per figure (price, down, rate, payment, cash to close, 5-yr cost), each figure over a bar on its column's own scale, the best in green and the rest with how far off they are. A column that reads the same for every option is left out (it is in the Same for all strip). Under 780px of its own width (a phone, the Ops panel) it is one card per option.
- **One sort, the whole tab** (`src/lib/compareSort.js`, pinned in its test): Sort chips and the column heads. The first tap goes the way people ask (most down first; lowest payment, cash, price, rate, cost first), a second tap flips it, Saved order puts it back. The board, the detail columns under it and the Full screen card all follow. The pick is the person's own on the device (`bp_compare_sort`; refinances have their own keys and `bp_compare_sort_refi`). The letter stays with the option, never with its place.
- With more than four options the tick at the start of a row picks the (up to four) options the detail under the board breaks down. The pick-four pills are gone.
- **Gone from the page on purpose:** the inline newsletter card (still Full screen), the "short version" paragraph (the green marks say it; the card keeps its one-line takeaway) and the always-open "Your numbers" panel, now "Line them up", folded until tapped or in use. Don't bring the paragraph back.
- An option's name on the board is the way in (no Open button beside it); it wraps to two lines, never one cut short.
- **Two navy bars only, and the breakdown is one sheet (Chris 2026-12-21, second pass).** "Compare" on top (Full screen / PDF / + Add option, and for a loan officer Show / Hide points) and "Save or Send" at the foot are the Overview's title blocks (`secBar` in `CompareContent.jsx`). Between them the breakdown is ONE card: the option names once in a navy strip (`.bp-cmp-head`; a name opens its option), then Monthly Payment, Cash to Close and First 5 Years as slim labelled rows in the left column (`secRow`, `T.subHead*`), each a fold (`compare.sec.*`, shared with a follower) that leaves only its total showing. Navy bars over each section were tried the same day and took a screen of room: don't bring them back, and never repeat the names per section. "Line them up" is a link in the Same-for-all strip while folded. Four options fit one tall screen: keep rows one line (no sub-labels, no intro sentence above the tab).
- **Option names read loan type and percent down** ("Conv. · 20% down"), on Compare, the PDF and the email: `shortNames` in `lib/comparePdf.js` (pinned in its test). The address and anything every name repeats are dropped; what a saved name says beyond that ("with buydown", another home's street) is kept; names that would collide stay whole. The saved scenario name itself is never changed, and is the tooltip.
- **Down payment, never loan to value, wherever a borrower reads it** (Chris: "LTV is how we look at it"): Compare, its PDF and the mortgage insurance note ("comes off at 22% equity").
- **Cash to Close reads Down payment, Closing costs, Points, Prepaids, Debts paid at closing, Credits (Chris 2026-12-22), never "Prepaids and credits" as one figure.** An option's `credits` and `payoffs` ride on its metrics (the live engine's `totalCredits` / `payoffAtClosing`; the estimate counts the same things: seller and realtor credits, earnest money once marked paid, the lender credit, credits added by hand, CalHFA help, debts paid at escrow). Prepaids are what is left of cash to close (`compareDetail`), so the rows always add up. An estimate that left out the paid earnest money read $30,000 high beside the open option: a credit added to the live engine goes in `calcQuickMetrics` too.
- **Points side by side:** a Points row in Cash to Close (`points` / `lenderCredit` on each option's metrics; `pointsText`), dollars and points, or a lender credit in green, shown only when some option has one. They are inside closing costs and never added again. The loan officer's Show / Hide points switch is on the device (`bp_compare_points`) and also decides the PDF's row; a client's own Compare shows the row.
- **Save or send the comparison (Chris 2026-12-21).** The tab ends on "Save or Send": one piece, `src/components/CompareSend.jsx`, also the Share tab's third pick, **Comparison PDF** (purchases with two or more options). A loan officer with Gmail or Outlook gets the send composer already open (`RefiSendComposer`, `docKind` "compare", wording in `lib/refiEmail.js`, default kept as `bp_compare_email_tpl`); everyone else gets Keep a copy (Download PDF, View). The document is `lib/ComparePdf.jsx`, one page, laid out like the refinance summary: loan officer and title, a rule, who it is for and the address, then what every option shares said once (property type, occupancy, price, loan type, term, rate: `compareShared`; a loan type or term that differs, Conv. against FHA, leaves the header and rides under each option's name on the board; in the breakdown only the payment totals say "/mo") beside a QR code to the client's live Blueprint (`qrcode-generator`; no share link, no code). Under that, every option at a glance with the lowest in green; its columns are Loan type, Down (the percent), Down payment (the dollars), Loan amount, Payment, Cash to close, 5-yr cost (Chris 2026-12-22: the percent was in the name and again beside the dollars, so it has its own column and the first column is the loan type alone) (a column every option shares is left to the header), then up to four broken down under one row of names. **It is one page whatever is in it (Chris 2026-12-22: a file with a points row ran one line onto page two):** the rows share the height the fixed parts leave (`pad` in `CompareDoc`), a board of ten or more also gets smaller type (`compact`), the estimate note rides on the line under the board, and `comparePdfDoc.test.jsx` counts pages at 4, 8 and 12 options with every row on. A new row or block there must keep that test green. It only draws `buildComparePdf` (`lib/comparePdf.js`; `compareDetail` and `BOARD_GET` live there too). On Compare it is what is on screen (the sort, the ticked four, anything "Line them up" holds); on Share it is the saved sort and the options as entered. The PDF names the book's loan officer; the email goes out as whoever is signed in.

- **The comparison email carries the board, not boxes (Chris 2026-12-22).** The four "lowest" boxes left one empty; in their place the email draws the at-a-glance board (`boardHtml` in `lib/refiEmail.js`, fed by `compareEmailFigures(...).board` in `lib/comparePdf.js`): per option its letter and loan type on one line ("Conventional", spelled out, plus anything more the short name says), then Down, Payment, Cash to close and 5-yr cost across; the Down column reads "15% Down" over its bar with the dollars under it, so the left edge reads loan type, percent down, dollars, each over a bar on its column's scale, the lowest in green, the rest with how far off. In the order Compare is sorted. Past four options it carries the four ticked on Compare (the ones the breakdown covers) with "N more options are on the attached PDF", and the lowest marks are among those four. Each column keeps a 14px gutter so one bar never reads as running into the next. **Tables and `bgcolor` only: never an image (mail apps hide them) and never a media query (Gmail drops them)**; the name sits above the figures so the same markup fits a phone. The "Headline figures" chip still turns it off, and the plain-text copy keeps the three "Lowest ..." lines. Under the board the email says the options are the ones saved in the client's Blueprint and carries the big "Open your Blueprint" button (`blueprintHtml`, the client's share link from `compareSend.link`, https only; no link, no line and no button).

## Automatic scenario names (Chris 2026-12-21)
- "Conv. - 20% - 4934 Stoneridge": the house number and street name only.
  Never Street, Court, Lane or any other kind of street, and no unit number.
  One rule, `streetLine` in `src/lib/scenarioName.js`. Older automatic names in
  an open client's list are brought up to date by themselves; a typed name is
  never touched.

## Panel UX rework (2026-10-31)
- **Share tab** = one question per audience. LO: Live Blueprint (link,
  Copy / Email / Text / Preview + People with access) vs PDF worksheet;
  edit locks + version history fold under "Edit permissions & history".
  Borrower/public: Get pre-approved, Keep a copy, People with access. No
  numbers recap there (header + their own tabs have them). The header's
  single LO **Share** pill opens this tab.
- **The loan officer's Share tab is a composer, already open (Chris
  2026-12-03).** Two picks across the top, Live Blueprint | the PDF (fees
  worksheet, or the savings summary on a refinance; `shareSend`), and under
  them the email for the pick: fields on the left, the email as it arrives on
  the right, one Send. Live is `SendBlueprintModal` drawn `inline` (Copy the
  link / Text it / Preview as them are quiet links under Send); the PDF is
  `RefiSendComposer` (`docKind` "refi" or "fees", wording in
  `lib/refiEmail.js`). No window opens from this tab. People with access and
  the folded permissions sit below. Without Gmail or Outlook it falls back to
  the plain buttons.
- **Two wordings in the live-Blueprint composer (Chris 2026-12-07):** a
  "Wording" switch, New client | Past client. Past client is the announcement
  for clients who were given a Google Sheets Blueprint (`pastClientMessage` /
  `pastClientSubject` in `lib/blueprintEmail.js`): the app is new, their
  numbers are in it, the sheet is still theirs to use. Each wording keeps its
  own saved default on the device (`bp_share_email_tpl`, `_past`). The pick is
  never remembered: the past-client email in front of a new lead would read
  badly. No loan numbers in it either. Every send from the composer passes
  `log.borrowerId` and `log.kind` (`invite` / `past_client`) so Ops can stamp
  the client and show it in the Leads tab's Invite column.
- **Third wording, Next steps (Chris 2026-12-07):** a condensed version of
  Chris's "next steps" email (`nextStepsMessage` in `lib/blueprintEmail.js`):
  what the Blueprint is, then 1. application + document portal, 2. the real
  numbers go in, 3. the call (60 / 90 minutes). It links the App Store listing
  and the loan officer's own application (`loInfo.applyUrl`, unlinked words
  when there is none). The message box is plain text; a link is written
  `[words](https://…)` and `linkify` / `unlinkify` draw it (https only). It
  logs as `invite`. No Gina, realtor or Calendly in the built-in text: every
  loan officer gets it.
- **Fourth wording, Pre-approved (Chris 2026-12-17):** the past-client
  announcement read like a closed loan (a move, a refinance, a friend who is
  buying). Pre-approved (`preApprovedMessage`, key `preapp`, between Past
  client and Next steps) is the same "your spreadsheet is now an app" news
  for someone pre-approved and house hunting: use it at an open house, type
  in any home's price, send the address, call before writing an offer. The
  sheet is still theirs, no loan numbers. Both this and Past client say it
  works on the web and as an iPhone app, with the App Store link. It
  logs as `past_client` (it is the same announcement), so the Leads tab's
  Invite column shows it. The switch wraps to a second line when four pills
  don't fit.
- **Pre-approved opens as "New Year, New Look" December 31 through January 31
  (Chris 2026-12-31)**, then goes back by itself (`isNewYearSeason`). It is
  the same "your Google Sheet is now an app" news, so never its own wording.
- **Short pieces under bold lines, and a line under the button (Chris
  2027-01-01: "not a big blurb of sentences").** Pre-approved, Past client
  and Next steps are a bold line then a sentence or two per point. `**words**` in the live-Blueprint message
  is bold (plain words in the mail-app copy). "Line under the button" is a box
  of its own (`closing`): "Happy New Year! Here's to a great 2027." in season
  on Pre-approved, blank otherwise; it comes with the wording like the
  subject, never from a saved default.
- **LO identity + email signature flow from Ops on every load** (marketing
  profile → roster → Signature Studio via `?_route=signatures`). Settings →
  Your profile shows them read-only with Edit in Ops; only the 1003 link,
  company NMLS and default fees (a purchase sheet and a refinance sheet, synced to the account through Ops `?_route=bp-fee-defaults`,
  `lib/feeDefaults.js`) are edited in Blueprint.
- Wide screens use columns (auto-fit grids / CSS columns) — Workspace picker,
  Deal Team, Share, Settings — so the Ops side panel doesn't scroll a narrow
  640px strip. `T.pillBg` is near-solid on colored backgrounds
  (`*_ON_COLOR` in MortgageBlueprint.jsx) so toggles stay readable.

## Access levels on People with access (Chris 2026-12-07)
- Each person added to a Blueprint has a level, picked when they are added
  and changed on their row (`ShareAccessCard.jsx`, words in
  `src/lib/guestLevels.js`): **Full access** (sees and edits everything, what
  every guest was before), **View only** (sees everything, changes nothing)
  and **Realtor** (the home and the loan on purchases: price, down, rate,
  payment, costs, cash to close, Seller Net, Equity, Compare; never income,
  assets, debts, credit, other properties, notes or the qualifying sections;
  changes nothing). The borrower, co-borrower and loan team are always full.
  One line under the picker says what the person will see, before anything is
  shared, and the invite email says it again.
- **Ops applies it, the page only chooses.** Ops cuts a realtor's data down
  before sending it (loan-pipeline `api/helpers/_guestView.js`) and refuses
  every write from anyone below full; migration 032 takes them out of row
  security, so they cannot read a scenario row with their own sign-in. Never
  hide a section here and call it private: the figure must not leave Ops.
- `borrowerMode.guestLevel` → `guest` in `MortgageBlueprint.jsx`
  (`guestFlags`). `guest.restricted` (view, realtor): read-only, no live
  row, so `refreshBorrowerScenarios` reloads the open scenario every 20
  seconds when its row was saved, and a scenario switch reads Ops, never the
  row. `guest.realtor`: the sections in `REALTOR_HIDDEN_SECTIONS` and tabs in
  `REALTOR_HIDDEN_TABS` are left off (`hideSection` on `OverviewTab`), the
  top bar has no pillars (`hideQual`), no Side Notes, no guest list. A new
  section or tab built on income, assets, debts or credit goes in those sets.
- A realtor's page holds the credit score only as its 20-point band and debts
  paid at closing as one unnamed row: enough for the payment and cash to
  close to match the borrower's, nothing more. Never show either on that page.
- Not built: a realtor's own scenarios, a borrower approving a realtor the
  loan officer added, per-client picks of what a realtor sees.
- `/?guest=realtor` on the dev server previews the realtor's sections and
  tabs without a share link. A real check needs a second sign-in.
- Needs `migrations/032_share_access_levels.sql` run by hand. Until then a
  View only or Realtor pick answers "not switched on yet".

## Whose book: assistants who work for two loan officers (Chris 2026-12-11)
- Gina works for Chris and Kim; either of her sign-ins opens both books without
  signing out. The pill beside Side Notes says whose book is open ("Kimberly's
  book") and switches it (`BookSwitcher.jsx`); a phone says it under the
  wordmark in place of the RealStack line and switches from the wordmark's menu
  or More. Only for someone who works in two or more books; a book held on
  support access (`manager`) is never offered.
- **One file, `src/lib/book.js`.** The pick is per tab, and every Ops call about
  clients sends it as `X-Tenant-Id` (`bookHeader()`; `authFetch` does it). A
  new raw `fetch` to Ops with `bp_token` must spread `bookHeader()`, or it
  reads the person's default book. Ops decides access (`tenant_members`, never a
  name) and the label is always Ops' answer.
- **Switching reloads the page**, after saving what is in hand. Never swap books
  in memory: an open client of one must not save into the other.
- **Device memory is per book** (`bookKey()`): last client, recents, pins,
  `bp_lo_info`. Chris's book keeps the plain keys. A new key that remembers a
  client or a loan officer goes through it.
- **An assistant or processor is never the loan officer on the numbers.** The
  book's owner is (name, NMLS, phone, application link), blanks included: in
  another book a missing figure stays missing, never Chris's. Their mailbox is
  their own, so emails are sent, copied and signed as them (`mailLo`): a new
  email composer takes `mailLo`, not `loanOfficer` / `loEmail`.
- `?client=` for a client in the other book switches to that book by itself.
- **Row security follows the book too** (migration 033, `my_tenant_ids()`): a
  team member reads scenarios, changes, versions and locks only in books that
  list their email in `tenant_members` (any role, `manager` included), and
  counts as full on a share link only for that book's clients. Never write a
  team policy as bare `is_team_member()` again: it opened every book to every team.
  One exception on purpose: the `guard_scenario_borrower_visibility` trigger
  (migration 023) keeps `is_team_member()`, since it only fires on a row the
  caller can already update and the Ops service-key path relies on it; do not
  "fix" it to `my_tenant_ids()`.

## Opening a client: name and numbers together (2026-12-17)
- Chris saw Willard Sample's name over a test client's 11 scenarios: his
  12-hour sign-in had run out, the scenarios were refused, and the name had
  already changed on the click. Nothing was lost; the page was wrong.
- `openClient` changes the name, the scenario list and the numbers in one step,
  after the new client's scenarios arrive. A failed load leaves the open client
  as they were and says so. A late answer is dropped (`openClientSeqRef`).
  Never set `activeBorrower` ahead of a fetch. Code that waits on the network
  checks `openClientIdRef` before it touches the page.
- `authFetch` renews a session that ran out (Supabase session → `lo-session`)
  and asks again, only for the address that was signed in, never after a sign-out.

## Saved or not, in words (Chris 2027-01-01)
- The green dot beside Share is gone ("what does this mean again?"): it meant saved on this device and stayed green when the cloud save failed. In its place one label, `components/SaveStatus.jsx`: **Saving…**, **✓ Saved** (quiet), **Saved on this device** with no cloud behind it, **Not saved · Try again** in coral. Never a dot, never a second word beside it.
- **A failed save stays until it goes through**, also after a move to another scenario or client: it is kept as a job in `lib/saveStatus.js` and tried again on a tap, when the connection is back and after the next good save. A scenario that was left gets only that save's edits put on its row as it is now, never over a newer change (`rowToWrite`). Any new code that writes a scenario's state on the way out goes through `saveOutgoing`.
- It is a store, not React state: a save starts and ends with every edit, and one `setState` in `MortgageBlueprint` redraws the whole page. Only the label listens.
- A phone shows nothing while all is well; trouble hangs under the bar as a pill. Someone who can only look gets no label. A rename or delete that was refused says "That didn't go through" for five seconds.

## Gotchas
- **Mortgage insurance is decided once, in `src/lib/miRate.js` (Chris 2026-12-17).** The live engine (purchase and refinance) and Compare's estimate of a scenario that isn't open (`calcQuickMetrics`) both read it: credit score, rate card, the loan officer's own bands, a typed rate, FHA and USDA schedules. Compare used a flat 0.5% and named savings that were not there. The same file holds the financed FHA / VA / USDA fees for an estimate. An estimate's payment must equal the opened scenario's, and 0% down is 0%, never 20%.
- **DTI decimals (Chris 2026-12-15, second pass)**: the Debt-to-Income section shows three ("37.681%": the Qualifying Ratios dial, HTI and DTI rows). Everywhere else shows two: the top bar on desktop and phone, its dropdown, the closed section bar, the pillar, the Debts summary, What Can I Qualify For?, the split pane. Max DTI keeps its own format. Phone top-bar cells size to their content (`flex: 1 1 auto` in `Stat`).
- **Cents are a setting, small and lifted (Chris 2026-12-15)**: Settings → Appearance → Show cents (`bp_show_cents`, the person's own on this device). Never picked: on for a signed-in loan officer, rounded for clients, guests and visitors. The flag lives in `src/components/Pennies.jsx` (`setShowCents`, set on every render like Privacy mode); `Pennies` / `centsText` / `centsHtml` round to the dollar when it is off. On, the cents are smaller type raised to the top of the digits (`.bp-cents`; pass `fmt={fmt2}` so Privacy mode still masks). It covers Payment Breakdown (rows, the P&I split, the Total Payment band, and the Insurance / HOA boxes, which read $300.00 in one size since a box cannot mix sizes) and Income. **The Monthly Payment card never shows cents** (Chris: keep that visual clean). The Cash To Close Summary on the Costs tab always shows cents, small and lifted (`cents` on `CashToCloseSummary`, fed `fmt2`), since every fee above it does; its copy in the Monthly Payment section stays rounded. The Costs fee rows and their subtotals lift their cents too (`liftCents` in Pennies.jsx, for a figure already formatted; a typing box keeps plain cents). **Cents style** (Settings → Appearance, loan officers, shown while cents are on): Lifted (default) or Standard, full size on the line. It is `html[data-cents]` (`bp_cents_style`, on the device) and one rule in `index.css` that reaches every `.bp-cents`: never style a cents span past that rule. Never write a second small-cents helper. **The tops of the cents sit on the tops of the dollars** (Chris 2026-12-15, option B of `.claude/mockups/cents-alignment.html`; the price-tag convention), at any pair of sizes: `.bp-cents` (the figure's size) rises by Inter's digit height, 0.739em, and its inner `.bp-cents-i` (the cents' size) drops by its own. Never hang the cents from `text-top`: that rode 2px above the dollars.
- **Supabase presence is the slow lane (2026-12-01).** Supabase closes the
  channel of any client that updates presence more than a few times in a few
  seconds ("Client presence rate limit exceeded" in the Realtime logs), and
  that person drops out of the live room: no avatar, no pointer. Scroll
  position went out through presence four times a second from 2026-11-30, so
  Chris and Gina could not see each other in the same file.
  `src/lib/presenceRoom.js` now writes presence on join and at most once per
  15s; where a person is (scenario, tab, field, scroll, tax panel) goes out as
  a `here` broadcast, and the room reopens if the server closes it. Anything
  new that changes often goes through `sync.setPresenceInfo` (which uses the
  broadcast) or its own broadcast event, never a direct `channel.track`.
- **`/assets/` must never fall through to the SPA rewrite** (2026-10-31).
  `/assets/(.*)` carries `immutable, max-age=1y`, so a chunk requested a
  moment before it reached the edge got `index.html` cached under its name
  for a year: "Failed to fetch dynamically imported module" on every load
  until the browser cache was cleared. The catch-all rewrite excludes
  `assets/` so a missing chunk is an honest 404, and there is no custom
  immutable header on `/assets/` any more: Vercel attaches custom headers to
  404s too, so a missed chunk would still stick for a year. Vercel's default
  (revalidate, 304) costs little; the service worker precaches assets anyway.
- `email-templates/*.html` are pasted into Supabase Auth settings by hand —
  editing the files does NOT deploy them; remind Christo to re-paste.
- **`migrations/*.sql` and `sql/*.sql` do NOT auto-apply** — they are pasted
  into the Supabase SQL Editor by hand, so a merged migration can sit unapplied
  for weeks while code silently degrades. Two live cases found 2026-07-19:
  `sql/2026-06-11-pp_city_cache.sql` (never run → /api/pricepoint has NO L2
  cache, every request re-fans-out ~16 RapidAPI calls) and migration 016
  (Daily sold-date pill renders nothing until applied). Write API code to
  tolerate the un-applied state (PGRST204 strip-and-retry, null-safe reads),
  and ALWAYS remind Christo to run the SQL in the same message that ships it.
- **External schedulers can hit the cron endpoints.** An orphaned
  cron-job.org job (left over from the May-2026 Hobby-plan cron cap) was
  calling `/api/cron-pool-seed` every 15 min with the CRON_SECRET; once the
  cron's internal fetch worked (2026-09-05) it burned the whole monthly
  RentCast quota in ~7 hours. `api/_budget.js` now throttles pool-seed to one
  run per 20h and gates every RentCast call (pause window → 6-day per-market
  gap → monthly budget). If RentCast quota ever spikes again, open the Vercel
  request log for `/api/cron-pool-seed` and read the User-Agent first.
- Light-mode contrast pass (Christo 2026-07-05): borders/separators/inputs
  are deliberately darker than 6% gray — keep it when touching LIGHT tokens.
- Markets/PricePoint render inside MortgageBlueprint's shell (one root,
  one background canvas). `Markets.jsx` receives `FONT` as a prop.

## Product maps: keep them current (Chris 2026-12-03)
Blueprint, PricePoint and Markets are described feature by feature in two maps that live in other repos: the internal one in `../loan-pipeline` (`PRODUCT-MAP.md` + `feature-maps/mortgage-blueprint/`, `pricepoint/`, `markets/`; admins read it on the Product Map tab in Ops) and the public one in `../realstack-web/src/featureMap.js` (the "What's inside" section on realstack.app).

When a change here adds, removes, renames or visibly changes a user-facing feature, do this as part of the same work:

1. **Internal map** (in the `loan-pipeline` repo, whichever repo the feature was built in): add or update `feature-maps/<product>/<feature>.md` (one paragraph, then `Sub-features`, `How to get to it (user POV)`, `Driving it`, `Gotchas`), its line in that product's `README.md` index, and for a new feature its entry in a group in `feature-maps/map.meta.json`. Then run `node scripts/build-product-map.mjs` and commit `feature-maps/map.json` with it (a test fails when it is stale). Touch `PRODUCT-MAP.md` when a product, surface, integration or data flow changes. A removed feature gets its file and entries removed.
2. **Public map** (`realstack-web/src/featureMap.js`): **not during a session** (Chris 2026-12-07). The end-of-day job adds the day's shipped, visitor-worthy features once a day; see the global `~/.claude/CLAUDE.md` for its rules.
3. **Say so.** The final message names which maps were updated, or says why a map needed no change.

Work that no user would notice (refactors, fixes that restore the described behavior, infra) needs no map change.

## Insurance figures: 2023 plus an assumed increase (Chris 2026-12-04)
- The Department of Insurance's ZIP averages stop at 2023, so every headline
  premium is the estimate for today: the reported average plus an assumed
  increase, 30% unless the person changes it (0 to 150, `src/lib/insUplift.js`,
  kept on the device as `bp_ins_uplift`). The small percent box sits in the
  Payment Breakdown line, the Side Notes Insurance card and the public map
  page (`scripts/seo-data/ins-map.client.js` reads the same key, so the docked
  panel and the Blueprint agree). "Use" puts the estimate in the Insurance box.
- Always show the reported 2023 average beside the estimate, and say the
  increase is an assumption. The map shading, the tables and "above the
  California average" stay on the reported figures. It is the person's own
  setting: never in the scenario, never sent to a follower.

## FEMA flood zone at the address (Chris 2026-12-11)
- `api/flood-zone.js` places the address (`api/_geocode.js`, shared with
  `fire-zone.js`) and asks FEMA's National Flood Hazard Layer; what a zone
  means is one file, `src/lib/floodZone.js`. It shows in the Insurance
  "Annual" line, the Side Notes Insurance card and as a chip on the closed
  Insurance row (`InsuranceRowChips`, which measures its own room: both
  chips, flood alone, then one word; never over the monthly box).
- **Two looks, on purpose:** the address lands on the street, so the lookup
  also asks what lies within 50 m. A beach house whose road is "minimal" reads
  "Next to zone VE" / "Check flood". Never answer from the point alone.
- The closed chip is only for zones where a lender is likely to require a
  policy. Flood insurance is a separate policy: no premium is estimated, and
  nothing is added to the payment. Never guess one.
- FEMA's server drops connections in bursts: the endpoint retries, is separate
  from the fire zone so it never holds it up, and a miss reads "FEMA didn't
  answer", never "minimal". Never send `distance=0`: FEMA ignores the point.

## Escrow: a switch on the Tax and Insurance chips (Chris 2026-12-05)
- The Tax + Ins / Tax only / P&I only pill is gone, and so is the separate
  "two pockets" escrow card that replaced it for a few hours (Chris: "kill the
  escrow card"). The Tax and Insurance chips of the payment card each carry a
  small switch, "in payment" / "I pay it" (`toggle` on a piece, `onToggle` on
  `PaymentShow`; `pickEscrow` in `CalculatorContent.jsx`). A phone shows the
  switch without its words. FHA and VA lock both on. Never bring back a
  separate escrow control or "P&I only" jargon.
- **The ring's big figure is the mortgage payment** whenever something is paid
  outside it (`head`; "+ $X you pay yourself / $Y all in" under it). This
  replaces the all-in headline of 2026-11-30. A piece paid outside springs out
  of the ring and thins, its chip goes dashed, and the line under the chips
  says what the person pays themselves by the year and that it still counts in
  DTI (`note`). Over time still runs on the all-in total.
- A purchase still has three states (both, tax only, neither): insurance is
  escrowed only along with tax, so the insurance switch follows tax out and
  brings tax back. A refinance has both flags free.
- The orange "Insurance not escrowed" note is gone except on Fix & Flip.
- **The dial fills a card held taller than it (Chris 2026-12-06):** when the
  right column is the longer one, `PaymentShow` (`fit`, desktop) grows `k`
  toward the height it is given, capped by the card's width and by keeping the
  chips on one row. It aims 8px short, so it never holds the row open and
  steps back down when the other column gets shorter.
- **A rate tile answers before the Blueprint redraws (2026-12-06):** `pickTile`
  sets the tile's own state at once and puts every scenario setter (and
  `markTouched`) in `React.startTransition`. Never add an urgent parent
  `setState` to that click: one redraw of `MortgageBlueprint` is the lag Chris
  felt. A product changed from Loan Type or Term gets the same ring on its
  tile. The payment card no longer flashes `field-updated`; its digits roll.
- **A narrow Rate card (under 560px) puts Your rate, APR and the status on one
  row** (the rate box is 128px), above the tiles. Never let the rate box span
  the card.
- **The payment card is short on purpose:** the ring tops out at `k` 0.95
  (was 1.4). The Rate card beside it stretches to the payment card's height,
  and a tall payment card left the rates half empty or with oversized tiles.
  The card's tint fills its full height (`.bp-pay` stretches, Today centers).

## VA funding fee: a row in the loan card (Chris 2026-12-06)
- The "VA Usage" dropdown (a bare full-width box between the cards) is gone.
  On a VA loan the loan card (Occupancy / Property Type / Loan Type / Term)
  grows a "VA funding fee" row: First use / Used before / Exempt as pills,
  each with the percent this down payment gets (`vaFundingFeeRate`), and on
  the right what it adds to the loan plus what the next down payment tier
  would do. Never quote a fixed percent in a label: the old ones said 2.15%
  at 10% down, where the fee is 1.25%. Stored values stay `First Use` /
  `Subsequent` / `Disabled`. On a phone the pills are three across, name over
  percent.

## VA eligibility and residual income (Chris 2026-12-06)
- Built from `.claude/mockups/va-entitlement-residual-SPEC.md` and its mockup
  (`va-entitlement-residual.html`). Rules read from va.gov on 2026-12-06: never
  swap in a remembered figure.
- **Entitlement is one engine, `src/lib/vaEntitlement.js`** (pinned in
  `vaEntitlement.test.js`). Full entitlement means no VA loan limit. With part
  in use: the most VA stands behind is 25% of the county's one-unit limit
  (`getCountyLimits(state, county, 1).highBalance`), less the entitlement
  charged; $0 down goes to 4x what is left; above that the lender wants 25% of
  the difference (`downNeeded`). A loan of $144,000 or less is `smallLoan` and
  gets no figure. With no COE figure the charged amount can be estimated as
  25% of the old loan, always shown as an estimate. No county or no charged
  figure means no number, only a note saying what to add.
- Stored on the scenario as `vaElig` (`normalizeVaElig`: status Full / Part
  in use, reason, charged, priorLoan, restoreOnSale, COE state, service). The
  live engine adds `calc.vaEnt`; `calc` is a thin memo over `calcBase` in
  MortgageBlueprint.jsx that adds the VA fields. With part in use the VA
  minimum down is the down the entitlement needs (`vaMinDownPct`), so the Down
  pillar and What Can I Qualify For? (`vaEntLeft` in `affordability.js`) both
  follow it. Picking Part in use moves the funding fee to Used before
  (`pickVaStatus`).
- **Where it shows:** a "VA entitlement" row in the loan card under the
  funding fee row (Full | Part in use and the answer in one line, "Work it
  out" opens the section), and the Overview section **VA Eligibility**
  (`src/content/VaEligibilityContent.jsx`): Entitlement, Why part is in use
  (with the what-if for an old home that sells, naming the Departing REO row)
  and Service check (`vaServiceCheck`: era minimums, active duty, Guard and
  Reserve 6 years, spouses and other than honorable go to "ask"; every answer
  ends with "The Certificate of Eligibility is what counts"). Open by default
  only with part in use. A refinance shows it only on a cash-out: an IRRRL
  cannot be told apart, and needs no entitlement check.
- **Residual income keeps its math in `src/lib/vaResidual.js`.** The section
  (`VaResidualContent.jsx`) is TabCards: Left over each month (the figure, one
  bar for gross income building piece by piece with a mark at what VA needs,
  the verdict Note), Household, Income and taxes, Home and debts, Ratio and
  notes. A blank living area is the `incomplete` verdict ("Needs square
  feet"): upkeep and utilities would be $0 and the leftover would read high.
  The scenario stores no square feet, so nothing is filled in for it.
- **On a VA loan the DTI pillar needs residual too** (`vaDtiPillar`): only a
  failing residual turns it red, with the reason "Residual income short $X";
  caution and incomplete leave it alone. The DTI section's dial carries a
  residual line with "See it".

## Tax Savings: the Current column, and a home owned today (Chris 2026-12-06)
- On a primary-home purchase the Write-Offs table reads Item · **Current** ·
  New home · Federal · State. Current is what they write off today: a renter
  has $0 property tax and $0 interest, so SALT is the state income tax alone.
  A line under the table says how far the write-offs move.
- **A home owned today is the before side.** The REO row marked Departing (or
  Primary, never "(Subj)") is the current home (`src/lib/currentHome.js`):
  property tax is the row's monthly Tax × 12, interest is each linked Mortgage
  / HELOC's balance × its rate from Debts. `computeTaxSavings` takes it as
  `current`, so the hero, the before / after cards, effective rates and the
  Adjusted Housing Expense all compare the home they have against the new one
  ("Current" / "New home" in place of "Renting" / "Owning"). Someone giving up
  a 3% loan sees the savings net of what they already write off.
- **Never a guess.** No tax typed on the row, or a lien with no rate, shows
  "--", counts as $0, and an orange note says what to add and that the savings
  read high until then.
- Against a current home the savings are not floored at $0: a smaller home
  reads as added tax. Against renting they still are.
- The state income tax in the SALT bucket is the same figure on both sides
  (the sheet's convention: the tax before any home write-offs).
- Purchase 2nd Home / Investment are not done. A refinance has its own
  version, below.

## Federal tax year and the SALT cap (Chris 2026-12-30)
- **`saltLimits(taxYear, married)` in `src/lib/finance.js` is the law** (26 USC 164(b)(7), read 2026-12-30): $40,400 and $505,000 in 2026, both up 1% a year ($40,804 and $510,050 in 2027) through 2029, 30 cents off per dollar over the line, never under $10,000; a flat $10,000 at every income from 2030. Halves for married filing separately. Never type a cap or an income line into a screen: read `calc.saltBase` / `saltPhaseoutStart` / `saltFloor` / `saltTaxYear`.
- **The tax year is the first payment's** (`taxYear` in `MortgageBlueprint.jsx`): it picks the SALT cap, brackets and standard deduction together (`fedTaxTable`), since the capped bucket is weighed against that year's standard deduction. The Down Payment Optimizer prices each year of ownership on its own cap.
- **Each November** add the next year to `FED_TAX_TABLES` from the IRS Rev. Proc. (2027 is 2026-35) and move `LATEST_FED_YEAR`; a later year uses the latest table. The same November: `LTCG_TABLES` (same Rev. Proc.) and `SS_WAGE_BASE` in `vaResidual.js` (SSA, October), one row per year in `FED_TAX_TABLES` or the lookup fails.
- **Which year a gain is taxed in (Chris 2026-12-31):** Seller Net uses the year the home sells (the closing year, or later when it sells after closing, `calc.sellTaxYear`); stock sold for the down payment uses the closing year; gains at the end of the Down Payment Optimizer's timeframe use the latest table. The VA residual estimate uses the first payment's year, like Tax Savings.
- **State income tax is 2026 for every state and DC (Chris 2026-12-31)**, `STATE_TAX`, each read from the state's own schedule, form or statute; what is not modeled is in the comment above each state. Read a state through `stateBrackets` / `stateStdDeduction` / `stateIncomeTaxOn`, never `st.s` or `st.std` directly. A flat state's deduction is taken off on both sides, so only the write-offs above it save. `dedAddback` (Colorado over $300,000), `stdPhase` (South Carolina, Wisconsin, Maine), `stdCut` (Minnesota). Refresh each January; Colorado's 2027 brackets are in court, and Hawaii, Indiana, Mississippi, Montana, North Carolina and Rhode Island have 2027 changes enacted.
- **What a home takes off STATE tax is one file, `src/lib/stateHome.js` (Chris 2026-12-31: "Check those states")**: a rule per state, each read from the state's own form or statute, and pinned in its test. Never assume a state gives the full property tax and interest: ten give nothing on the return, New Jersey, Indiana, Illinois and Connecticut a small property tax break, Utah and Wisconsin a credit, and the rest cap it, cut it by income or follow the federal choice (`match`: federal standard deduction means no state write-off). A credit comes off the tax, never the income: read `calc.stateTaxBefore` / `stateTaxAfter` and `stateDeductionAfter`, never `max(stateItemized, standard)`. `stateHomeNote` writes the one plain note under the Write-Offs table; an income-tested credit we don't count is named there (`also`). To confirm when the 2026 booklets are out: California's and Maine's income lines, Georgia's $10,000, Arkansas' loan limit.

## Tax Impact on a refinance: current loan vs new loan (Chris 2026-12-06)
- A refinance of a primary home has the Tax Savings section too, titled
  **Tax Impact**, in the Qualify step after DTI. It was purchase only from
  2026-07-24, when all it could do was compare owning against renting.
- It is a second run of `computeTaxSavings` (`calc.refiTax`, inputs from
  `src/lib/refiTax.js`), laid over `calc` inside `TaxContent` only. Nothing
  else on a refinance reads it, and the purchase-shaped tax figures in `calc`
  are untouched: never point other refinance surfaces at them.
- Current = the loan being paid off plus any second / third, at their rates,
  next 12 months of interest. New = the new loan. The property tax is the same
  on both sides (the annual bill when typed). A lien that stays is on both
  sides; a deferred lien has no interest.
- **Cash out and consumer debts paid off are not home debt**: none of that
  interest is counted, and an orange note says so with the amount. The app
  does not ask whether the cash goes into the home.
- A lower rate usually reads as **Year-1 Added Tax** (less interest to write
  off). That is the honest answer; the return cards say "more tax a year".
- No balance or rate on the current loan shows "--" and a note, never a guess.
- Left off a refinance on purpose: the write-off example, Adjusted Housing
  Expense (its payment, principal and appreciation are purchase figures) and
  the Schedule E card. The guided walk has no tax step on a refinance.

## Reserves required: the loan officer sets it from the AUS (Chris 2026-12-06)
- "It's going to depend on what DU says, or LP." The Reserves panel of the
  Assets summary has an **Edit** link for signed-in loan officers only
  (`setReserveReq` is null for borrowers, flyers and read-only). It opens a
  "Reserves required" card under the summary: **Months of payment** (months of
  this loan's payment, plus months for **each other financed home**, of that
  home's own payment: some Jumbo programs ask 6 each) or **A dollar amount**
  (the figure from the findings, tagged DU / LP / Lender). "Back to the
  default" returns to the program's months (Jumbo 12, DSCR 6, purchase 3,
  refinance 0).
- Stored on the scenario as `reserveReq` (`normalizeReserveReq`); one engine,
  `src/lib/reserves.js` (`otherFinancedHomes`, `reservesRequired`), pinned in
  `reserves.test.js`. The live engine returns `calc.reserveBasis`; the label
  comes from `reservesLabel`. Fix & Flip and Asset Qualifier keep their own
  reserve tests and get no Edit link (`calc.reservesEditable`).
- **Months are of the housing payment (PITIA), never the DTI total.** Before
  this the default multiplied the months by every monthly debt (car, cards).
- Other financed homes are the REO rows still carrying a lien after closing:
  a lien paid at escrow, a free-and-clear home and a home sold before closing
  do not count.
- The client sees the figure and "set by <LO> from DU", never the editor.

## Adjusted Housing Expense is a waterfall (Chris 2026-12-06)
- The full-size walkdown at the foot of Tax Savings is
  `src/components/NetCostShow.jsx` (mounted by `NetPaymentLadder` for
  `variant="full"`): every running total is a bar on one scale, the full
  payment, and each thing taken off is the hatched slice that leaves it.
  It ends on the brand band: True Net Cost of Owning, its share of the
  payment, and "Where the payment goes" as one split bar. The appreciation
  stepper lives in the Monthly Appreciation row. Same steps and figures as
  before; a step added to `NetPaymentLadder` goes in both. The compact rows
  under Payment Breakdown's Advanced are unchanged.
- The slices must share the running totals' bar column: the accent and indent
  sit on the label cell only, never on the row.
- **The estimate notice opens and closes Tax Savings** (`estimateNotice` in
  `TaxContent.jsx`): a shared `Note`, "Estimate · not tax advice", with
  "Confirm with your CPA" pulled out on the right. It was small orange type at
  the very bottom only. The assumptions (W2 income, no AMT, tax years) are a
  second, quiet note under the hero.

## Add to this Blueprint: order, and the first-home rule (Chris 2026-12-07)
- Two columns, each read top to bottom (a phone stacks left over right).
  Left is the buyer and what they own: Buying your first home, Own other
  properties, Selling a home too, California Prop 19. Right is the analysis
  to add: Compare renting vs buying, Down payment or keep it invested, Rate &
  Points Breakeven, Run the investor numbers. VA Residual Income sits at the
  foot of whichever column is shorter.
- **A first home excludes owning, selling and Prop 19, both ways.** Yes to
  first home answers No to the other three; Yes to any of those answers No
  to first home. A No changes nothing else. One rule, `src/lib/firstHome.js`,
  applied by `pickHomeAnswer` in `MortgageBlueprint.jsx`: every component
  gets the pick handlers in place of the raw setters, so "Do you own any
  properties?" in Debts, the REO tab's sell picker and an import that brings
  in REO rows follow it too. Loading a saved scenario does not run the rule.

## Download a Fannie Mae 3.4 file (Chris 2026-12-07)
- "Download this as a 3.4 file to import it into Arive", after working a
  client's numbers up in Blueprint first. Loan officers only
  (`openMismoExport`: signed in, never a borrower, never a flyer Blueprint).
  Two ways in: "Taking this file to Arive?" on the Share tab, and "Download a
  3.4 file" beside the import link at the foot of the Assets and Debts tables
  (`AddLinkRow` `onExport`). Both open `Mismo34ExportModal`, which lists what
  is in the file and what is not before anything is saved.
- **One builder, `src/lib/mismo34Export.js`** (pinned in
  `mismo34Export.test.js`), the mirror of `mismo34Import.js`: a file written
  here must read back through the importer as the same assets, debts and
  properties. It adds borrowers, employers and income, the subject property
  and the loan. A new field goes in both files.
- **Views, not copies:** income is each row's `incomeRowMonthly`, REO figures
  are `reoRow`'s, and the loan and payment figures are handed in from `calc`
  (`buildMismoExport` in `MortgageBlueprint.jsx`). The builder works nothing
  out. It reads `liveState()`, so the file is what is on screen.
- **Never a made-up value:** a blank field is left out of the file, never
  written as 0. The property's city only comes from a typed address (`city`
  is the tax city and defaults to Alameda).
- Blueprint holds no SSN, birth date, residence history, declarations or
  demographic answers, so the file has none (`MISSING`); account last-4s and
  credit scores are not written. The file is built in the browser and never
  uploaded.
- Jumbo goes over as Conventional; DSCR, Fix & Flip, Asset Qualifier, HELOC
  and All In One as "Other" with a note to set the program in Arive.
- **Checked against Arive on a real file (2026-12-07).** Arive
  took it with no SSN: loan, payment, income, employer, assets, debts and the
  three owned homes all landed, and Arive's own "Export MISMO 3.4" of that
  loan reads back the same containers. What Arive taught us, now in the
  builder: a lien's position goes in `LIABILITY_DETAIL/EXTENSION/MISMO/
  TERMS_OF_LOAN/LienPriorityType` (without it every mortgage payment on an
  owned home lands under "Subordinate Lien(s)"); a phone is its own
  CONTACT_POINT; no ROLE → LOAN relationship. Arive's real exports in
  `~/Downloads` (`<Last>-<First>-<loan number>.xml`) are the reference for
  the next field: read tag names, never print another client's values.
- **In Arive it is ⋯ → Import MISMO 3.4 → Import Borrower | Update Loan.**
  Import Borrower adds the file's people as new borrowers: on a loan that
  already had the client it made a second one, with the financials on the
  new copy (and no email, which Arive seems to keep to one borrower). Update
  Loan has not been tried. Arive drops rent on a home marked Pending Sale,
  and lumps an owned home's tax, insurance and HOA under "Other" (a 3.4 file
  has one field for them).
