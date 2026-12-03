# LLM Council: where should the PricePoint banner go?

Date: 2026-12-02

## Original question

"Where do we think the best spot to put the PricePoint banner? Is that better to do that? Is there a better spot for it? Or is there a better way to present it?"

## Framed question

THE DECISION

Where should the PricePoint "Guess this home" card sit inside Mortgage Blueprint, and is a card in the page body even the right way to present it?

The owner's words: "Where do we think the best spot to put the PricePoint banner? Is that better to do that? Is there a better spot for it? Or is there a better way to present it?"

THE PRODUCTS

- Mortgage Blueprint (blueprint.realstack.app): a web + phone app built by Chris, a working mortgage loan officer (Xpert Home Lending, licensed in 8 western states). One long scrolling "Overview" page models a home loan. Users: (1) Chris walking a client through it on a call / screen share, top to bottom; (2) borrowers who open their own shared Blueprint, mostly on a phone, often alone; (3) anonymous visitors who type a price and ZIP to see a payment.
- PricePoint: a sister product in the same app shell. A home-price guessing game on real listings (guess sold prices or for-sale prices, earn XP / levels / badges, get notified when a home you guessed sells). Its job for the business: bring buyers back often, keep them engaged with the local market between mortgage steps, and build an audience/lead list. Only live in 4 Bay Area launch markets (San Francisco, Oakland, and two others), by ZIP.

THE CARD TODAY

A blue gradient strip (about 84px tall), white text: a 64px photo of a real for-sale home in the Blueprint's own ZIP, overline "PRICEPOINT · FOR SALE NEAR YOU", headline "Guess this home in <neighborhood>", beds/baths/sqft, a white "Guess" pill, and an x. Swipe or x hides it for the rest of the day (it comes back tomorrow). One home per ZIP per day. Price is never shown (that's the game). It only appears on a purchase (not refinance), only when the property ZIP is in a launch market, and it loads 1.5s after the page so it never competes with first paint. "Guess" opens PricePoint.

Where it sits:
- Desktop: a standalone strip between "Pre-Qualified?" (an animated house that builds as five qualifying pillars clear) and "Add to this Blueprint" (module toggles), near the top of the Overview after the Monthly Payment section. Order: Quick Start → Monthly Payment → Pre-Qualified? → [PricePoint card] → Add to this Blueprint → Costs → Assets → Credit → Debts → REO → Income → DTI → What Can I Qualify For? → Tax Savings.
- Phone: inside the Monthly Payment section, right after the loan figures strip and before the Payment Breakdown card. So on a phone it sits in the middle of the payment numbers, on roughly the first or second screen.

OTHER WAYS PRICEPOINT IS ALREADY REACHABLE
- Desktop: the sidebar's top-left corner has a three-way Blueprint / PricePoint / Markets switch, always visible.
- Phone: the bottom tab bar has a raised, featured PricePoint tab with a red dot until first visit.
- So the card is not the only door; it is the only one tied to the user's own ZIP and a specific home.

DESIGN RULES THAT APPLY
- Two brands (Blueprint / Plaid) via tokens; Plaid uses navy section banners and ink pills; blue fills on blue backgrounds disappear. No emojis. Pill buttons. Light mode default.
- "No pretend UI": don't show entry points to things that have no data.
- The Overview was just reordered (today) after a previous council so the payment is first and the qualifying house is right after it. Chris walks clients top to bottom on screen share, so anything in the body shows up in his client presentations too.

WHAT'S AT STAKE
Too prominent: it pulls a borrower out of a serious financial page into a game at the moment they're reading their payment, looks like an ad in the middle of a loan officer's presentation, and adds noise. Too hidden: PricePoint gets no discovery from the place buyers spend the most time, and the ZIP-specific hook (a real home near the one they're modeling) goes unused.

Options to consider (not exhaustive): keep as is; move it lower (e.g. after What Can I Qualify For?, or at the end of the page); move it into the Side Notes panel; make it a small line in the top bar or sidebar; show it only to borrowers/visitors and never while the LO is presenting; show it only after a trigger (e.g. once pre-qualified, or once they've set a price "see how homes like this are priced"); change the framing from a game ad to a market-research tool ("Homes like this one near you: guess, then see what they sold for"); or remove it.


## Advisor responses

### The Contrarian

The fatal flaw isn't where the card sits. It's who it shows a home to. A good share of Blueprints are made for a buyer who came from a realtor. Some open from a realtor's listing flyer, and some are a client Chris is walking through a specific house. The card puts a different for-sale home in that same ZIP in front of that buyer, under Chris's name. To the realtor, that looks like the lender showing their client other listings. Realtors are Chris's lead source. One agent who notices it on a screen share costs more than PricePoint will ever bring in from this card. Moving it lower on the page doesn't fix that. Only the rules about who sees it can.

Second, the phone placement has a mechanical problem. The card loads 1.5 seconds late into the middle of the payment numbers. The person is reading their payment and the page jumps under their thumb.

Third, reach: only purchase, only 4 Bay Area markets, only until dismissed for the day. Chris is licensed in 8 states, so most users never see it. Then it comes back every morning: a daily chore to dismiss in front of clients, and nagging for a borrower.

Fourth, "guess, then see what it sold for" invites "am I overpaying?" anxiety mid-transaction that Chris then has to manage.

Fifth, there are already two always-visible PricePoint doors. Nobody has shown the card adds discovery beyond them. Is there any click data at all?

My call: take it out of the Overview body. If it stays anywhere: never while Chris is presenting; never on a Blueprint tied to a flyer or realtor; never to a client in contract; dismissed stays gone; measure clicks for 30 days before it earns a better spot.

### The First Principles Thinker

"Where does the banner go?" is the wrong question. Start with what the card is for, and for whom. PricePoint has three possible jobs: acquisition, retention, lead capture. A borrower in their own shared Blueprint is already Chris's lead, so the card captures nothing. Retention already has better channels: the tab with its red dot, the sidebar switch, sold-home push notifications. Only anonymous visitors are an acquisition case. So the card is aimed mostly at people PricePoint already reached, placed where they're trying to understand a serious number. That's an ad wherever it sits.

What does a buyer modeling a payment need that PricePoint can answer? Calibration: "Is my price realistic for this ZIP? What do homes like this sell for?" That belongs to one field: Purchase Price.

Remove the card from the page body. Replace it with a quiet line under Purchase Price, shown only once a price is typed and the ZIP is in a launch market: "See what 3 homes near you at this price sold for. Guess first." The game becomes the way in to market data.

Rules: never while the LO is presenting or being followed. Show once per ZIP, not every day. And size it to reach: 4 Bay Area markets vs 8 licensed states means one contextual line, not a banner.

### The Expansionist

Everyone will argue about where the strip goes. That's the small question. The bigger one: you built a guessing game on real listings, and you're showing it as an ad when it could be the strongest feature of the Blueprint itself.

Reframe it as "Price check." The borrower is modeling a $1.2M home in 94610. Put a "Homes like this near you" module in the Monthly Payment section, beside the price input. It shows three real listings in their ZIP at roughly their price. Each one says "guess, then see what it sold for." Once they've guessed, the Blueprint can tell them something nobody else can: "You've guessed 6 homes in Oakland. You run 8% low. Homes here are going over asking." That's market calibration, and it's what a buyer most needs before writing an offer. It isn't a game ad any more. It's research, and it belongs on a loan officer's screen share. Chris can run it live: "Before we lock your price, guess these three." The client is engaged, Chris looks like the agent's agent, and the game becomes part of his presentation instead of something that interrupts it.

Then make it pay you back twice:
- It's a buyer signal. Every guess tells you which ZIPs, which price bands, and how serious this buyer is. Send that to Ops as lead intel: "Client guessed 14 homes in Rockridge this week, all near $1.4M." That's a call script.
- Sold-home alerts tie into the payment. When a home they guessed sells, the alert says "it sold for $1.31M. Here's your payment at that price," and links straight back into their Blueprint. That loop brings them back to the mortgage, not just to the game.
- It works with no listings. Outside the 4 launch markets, use the house in the Blueprint itself. "Guess what your own target home will sell for" works anywhere and gives you a reason to expand markets on demand.

Don't hide this lower down the page. Move it next to the price and give it a purpose.

### The Outsider

I'm a first-time buyer. I typed in $900K and I'm looking at a payment that scares me. A blue strip shows a house photo and says "Guess this home." First thought: an ad. Second: "guess what?" Nothing tells me what I'm guessing, why, or what I get. I've never heard of PricePoint. I swipe it away and learn that strips on this page are clutter.

A game in the middle of my mortgage numbers makes the page feel less serious, maybe less trustworthy. Is this lender gamifying my loan?

What I want once I have a payment is "is $900K normal for this neighborhood?" Reframe as an answer: "Homes like yours near [ZIP]: test your eye, then see what they really sold for." Put it after What Can I Qualify For?, where I've finished the hard part. Show the payoff before the game.

Kill it during the LO's screen share. "Comes back tomorrow" after I closed it feels pushy; close it twice, it stays closed. On a phone, inside the payment section is the worst spot: the screen where I'm most anxious.

### The Executor

Monday morning, the lowest-effort answer that beats the current setup: move it on the phone, gate it on who is watching, change nothing else yet.

1. Get it out of the payment numbers on the phone. Render the phone copy where the desktop copy is: after Pre-Qualified?, before Add to this Blueprint. About 20 minutes plus a build.
2. Hide it while the loan officer is presenting. Never render for the LO's own view, or for a follower while he is presenting. Kills the "ad in my presentation" problem with no redesign. Half a day.
3. Don't build triggers, the market-research reframe, or the Side Notes move yet. Nothing measures this card today. Log three events: card shown, Guess tapped, dismissed, tagged with role and phone/desktop. An hour.
4. Two weeks later, read the numbers. If borrowers tap Guess at a real rate, keep it and test "see what homes like this sold for" copy (a text change). If they don't, delete the card; the sidebar switch and phone tab handle discovery.

Skip the debate about the perfect spot. Without event data it's opinion.

## Peer reviews

Mapping: A = Expansionist, B = Contrarian, C = Executor, D = First Principles, E = Outsider.

**Review 1** — Strongest: D (purpose first, then a shippable line under Purchase Price). Blind spot: A (realtor conflict, mid-deal anxiety, lead intel with no consent). All missed: the buyer's own target home; PricePoint hides the price on a page where it's typed; no fallback when the ZIP has no listing; both brands.

**Review 2** — Strongest: B (realtor/flyer conflict no placement fixes; 1.5s late-load jump; asks for click data). Blind spot: A ("guess your own target home" is pretend UI). All missed: compliance (steering / informal valuation); Plaid on-color rules; hiding during presenting needs the rate-limited presence signal; daily rotation leaks the modeled ZIP.

**Review 3** — Strongest: D, but adopt B's realtor rule. Blind spot: A. All missed: listing-data display terms and broker attribution; the blue strip breaks Plaid; what the card shows when the home goes pending that day.

**Review 4** — Strongest: D; C most practical but defers the decision. Blind spot: A (breaks "say what is shared before it is shared"). All missed: a for-sale guess pays off weeks later, so "calibration" needs SOLD homes; how a phone user gets back to the same scroll spot after tapping Guess.

**Review 5** — Strongest: B; C best Monday plan. Blind spot: A (drifts into pricing advice; assumes sold data the for-sale game lacks). All missed: compliance (steering/RESPA); paid-API cost; a non-body option (ZIP field links to PricePoint at that ZIP); the phone card sits above the fold on the payment that today's reorder put first.


## Chairman's verdict

## Where the Council Agrees

- **The phone spot is the worst one.** On a phone the card sits inside Monthly Payment, between the loan strip and the Payment Breakdown, and it loads 1.5 seconds late, so the page jumps while someone reads their payment. Four of five advisors named it; none defended it.
- **It must never show while you are presenting.** Not on your own screen, and not on a follower's screen during live follow. A game card in your screen share looks like an ad and makes a borrower wonder what else on the page is selling.
- **"Guess this home" reads as an ad.** The real hook is calibration: "Is my price normal for this neighborhood?" The game should be how you get to that answer, not the pitch itself.
- **Closing it should keep it closed.** Coming back every morning is nagging inside a loan file.
- **It isn't the only way in.** The sidebar switch and the raised phone tab already lead to PricePoint, and nothing measures whether the card adds anything.

## Where the Council Clashes

- **Bigger vs. smaller.** The Expansionist wants it larger: "Homes like this near you" beside Purchase Price, played live on your calls, with each guess sent to Ops as lead intel. The Contrarian and First Principles want it out of the page body, or down to one quiet line. Both agree it belongs to the price. They disagree on whether it should be a feature or a footnote.
- **Decide now or measure first.** The Executor says move the phone copy, gate it, log three events, and decide in two weeks. First Principles says the purpose is already clear enough to redesign now.

## Blind Spots the Council Caught

- **The realtor conflict.** This is the Contrarian's point, and three of five reviewers ranked it the strongest. The card shows a *different for-sale listing* in the same ZIP, under your name, to a buyer a realtor may have sent you or who scanned a flyer. To that agent, it looks like the lender shopping their client. Moving the card doesn't fix that; only changing what it shows does.
- **The payoff on a for-sale home is weeks away.** "Guess, then see what it sold for" promises an answer the app can't give in the moment. Only a home that has *already sold* gives the answer right away.
- **Compliance.** Showing listings and price feedback ("homes here go over asking") to a client who is in contract edges toward steering and informal valuation advice. Sending guesses to Ops without telling people breaks your rule to say what is shared before you share it.
- **Brand.** The flat blue gradient strip ignores the Plaid look and the on-color rules, and blue on blue disappears.

## The Recommendation

**Take the card out of the Overview body, on both phone and desktop. Replace it with one quiet line under Purchase Price that uses homes that have *sold*, not homes for sale.**

- **When it shows:** on a purchase, once a price is typed, and only when the ZIP is a launch market.
- **What it says:** something like *"What did homes like this sell for near you? Guess 3 recent sales."* Tapping it opens PricePoint's Sold game at that ZIP and price band.
- **No extra request:** `/api/pricepoint` already returns `soldListings` in the same response the teaser uses today.
- **Why sold homes:** the answer comes right away, so "calibration" is real. A sale that has closed isn't a competing listing, so the realtor conflict mostly goes away. It answers the question the buyer is asking at that moment.
- **Rules:**
  - Never in your own view or during live follow.
  - Never on a flyer or listing Blueprint.
  - Once dismissed, gone for that ZIP.
  - Styled through tokens in both looks (a plain text link, not a filled strip).
  - Log shown, tapped and dismissed, with the person's role.
- **What to drop:** the Expansionist's lead-intel feed to Ops, unless people are told up front.

## The One Thing to Do First

**Delete the two current renders of `PricePointTeaser` (`OverviewTab.jsx:372` and `CalculatorContent.jsx:1390`) today.** It's a two-line change. It removes the screen-share risk, the realtor risk and the phone layout jump at once, and PricePoint loses almost nothing, because the sidebar switch and the phone tab are still there. Then build the sold-homes line under Purchase Price as the replacement.

