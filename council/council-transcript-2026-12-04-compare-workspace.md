# Council transcript: Compare and Workspace, two tabs or one? (2026-12-04)

## Original question
Give me a full rundown of what you think of the compare and the workspace. Do those two things deserve two separate tabs? Should we combine them?

## Framed question
THE DECISION
Mortgage Blueprint is a web/phone app a mortgage loan officer (LO) uses with home buyers and refinancers. The LO builds a client's "Blueprint" (price, down payment, rate, costs, income, debts, assets, qualifying), saves several loan options ("scenarios") in it, presents it live on a screen share, and sends the borrower a link to the same Blueprint. Realtors also see it. The sidebar has two adjacent tabs that both promise "see more than one thing at once": COMPARE and WORKSPACE. The owner (a working loan officer who also builds the product, small team, one other LO using it daily) asks: do these deserve two separate tabs, should they be combined, or should one go?

COMPARE (tab on every device; one of only 4 slots in the phone bottom bar)
- Reads the saved scenarios of the open Blueprint and runs them through the app's full, tested calculation engine.
- One column per option (up to 4): a mini summary head (price, loan, payment ring), then a row-by-row breakdown with the best value in each row in green and the gap under the others.
- "The short version": a plain-English verdict on which option wins and the catch.
- "Line them up by": re-quotes options holding one or two numbers equal (same price, same net payment, same cash to close) so they compare fairly.
- Cost-over-time chart; refinance mode shows net savings crossing zero at breakeven.
- "Full screen" snapshot for presenting; "+ Add option" duplicates the current scenario.
- Borrowers on a share link see it; it is saved, synced, and part of live presenting.
- It is read-only: to change a number you leave for the Overview tab, edit, and come back.
- Rebuilt twice in the last 10 weeks (Sept and Oct 2026) and actively maintained. About 1,500 lines with tests.

WORKSPACE (desktop only; hidden on phones entirely)
- Opens on a picker of 7 layouts in 3 groups: Scenario Comparison (2-Up, 3-Up, 2-Up + Summary), Life Event Planning (Buy -> Sell -> Refi; Sell -> Buy), Refinance Analysis (Rate/Term refi; Cash-out refi: current loan | proposed | comparison).
- Each pane is a SEPARATE simplified mini-calculator (its own 570-line component with a reduced engine: P&I, tax, insurance, PMI, closing costs, DTI). It is not the real Blueprint.
- Panes open on generic defaults ($1,000,000 price, 20% down, 6.5%, Alameda CA), not the client's file. A "Load Scenario" dropdown can seed a pane from a saved scenario, but edits in a pane never write back to that scenario.
- Nothing in Workspace is saved. A reload loses it. It is not shared with the borrower, not in live presenting, not in the PDF.
- Only 4 loan types (Conventional, FHA, VA, Jumbo). The main app has since added USDA, DSCR, Asset Qualifier, HELOC, Fix & Flip, per-product rate adjustments, loan-amount lock, and more; none exist in the panes, so a pane can disagree with the real Blueprint for the same inputs.
- Its one unique idea: LINKED panes. Net sale proceeds (after tax) from a Seller Net pane flow into the down payment of a Purchase pane (Sell -> Buy) or into paying down the new loan (Buy -> Sell -> Refi), with "Use all / Add extra / Hold back" and a "debt-free" result when proceeds cover the loan.
- Built March 2026. No feature work since; only sitewide sweeps and small fixes. About 2,000 lines, no tests.

WHAT THE MAIN APP HAS GAINED SINCE WORKSPACE WAS BUILT
- Split view (desktop): a second FULL Blueprint opens beside the first, each editable, saved, on the real engine. This does what "2-Up" promised.
- Seller Net is now a section of the main Overview, tied to the client's actual departing home, and the net proceeds already count as an asset toward the new purchase.
- Refi Summary and 3-Point Test tabs compare the current loan to the new one on a refinance.
- Compare's "Line them up by" and plain-English verdict.
So the three Workspace groups each have a newer, real-engine counterpart elsewhere, except one thing: nowhere else shows a multi-step life event (buy first, then sell, then pay down or recast/refi) as one connected story on one screen.

CONSTRAINTS AND TASTE
- The owner's standing rules: one engine per calculation (duplicate math has caused real wrong-number bugs twice); "views, not copies"; no pretend UI; never show a made-up default as if it were the client's number; phones matter (borrowers mostly open the link on a phone).
- There is no usage data on either tab.
- The sidebar already has up to ~18 tabs depending on the client. Every tab is something a borrower or a new LO has to understand.
- Options on the table: (A) keep both tabs as is; (B) merge into one "Compare" tab with modes; (C) retire Workspace, keep Compare, and rebuild only the linked buy/sell story on the real engine somewhere (as a Compare mode, an Overview section, or a scenario type); (D) retire Workspace outright; (E) invest in Workspace and make its panes real.

WHAT IS AT STAKE
Wrong numbers in front of a client are the worst outcome for a loan officer. A second calculator that drifts from the first is a standing risk. But the buy-before-you-sell conversation is one of the most valuable an LO has with a move-up buyer, and Workspace is the only place that tells it.

## Advisor responses
Anonymization used in peer review: A = Executor, B = Outsider, C = Contrarian, D = Expansionist, E = First Principles Thinker.

**Response A:**
I back C, done in two steps, with the retirement first and the rebuild second.

Workspace is 2,000 untested lines on a second engine that already disagrees with the real one on five loan types. That is a wrong number waiting for a screen share. Option E means porting USDA, DSCR, Asset Qualifier, HELOC, Fix & Flip, rate adjustments and loan lock into a 570-line mini-calculator, then adding save, sync, share and phone layouts. That is weeks of work to recreate split view. Option B bolts a drifting engine onto the tab you just rebuilt twice. Option A costs nothing Monday and costs you a client later.

Monday morning:

1. Pull the Workspace tab from the sidebar (half a day). Do not delete the file yet. Hide the entry point, remove it from the jump list, update the internal product map. 2-Up and 3-Up already exist as split view and Compare; the refi layouts already exist as Refi Summary and 3-Point Test. Nobody loses anything real, because nothing in Workspace was ever saved.

2. Ask Gina one question before building anything: "When did you last open Workspace with a client?" There is no usage data, so this five-minute text is your only data.

3. Build the linked story as an Overview section, not a Compare mode or a new scenario type (3 to 5 days). Seller Net already sits on the Overview, tied to the real departing home, with proceeds already counted as an asset. What is missing is small: a "buy first, then sell" timeline card showing payment before the sale, proceeds applied (use all / add extra / hold back), and the payment after recast or paydown. That is one pure lib file with tests, reading existing calc outputs. It is a view, not a copy, and it works on phones and share links for free.

4. Delete the Workspace code once step 3 ships.

Total: about one week. The retirement ships day one regardless of whether step 3 ever happens.

**Response B:**
I back C, with the buy/sell story built as a scenario type inside the real Blueprint.

Read as a stranger, "Compare" is the only one of the two names that says what it does. "Workspace" tells me nothing. I would guess it is where my files live, or my home screen. Then I click it and get asked to choose among seven layouts in three groups before I see a single number. A first-time user has no idea whether "2-Up + Summary" or "Rate/Term refi" is what they want. That picker is a quiz about the builder's mental model.

Then the real problem: the panes open on $1,000,000, 20% down, 6.5%, Alameda. As a buyer on a screen share, I assume every number on my loan officer's screen is mine. If I see a million-dollar price and I am shopping at $650k, I either panic or stop trusting the tool. And if a pane shows a payment $40 off from the one on the Overview, I do not think "reduced engine". I think "which one is the lie?"

It also vanishes on reload, never reaches my phone, and is not in the link I was sent. So the most valuable conversation, "can I buy before I sell?", is the one thing I cannot reopen at home with my spouse. That is backwards.

Two tabs that both promise "see several things at once" forces a new loan officer to learn the difference. There should not be one to learn.

So: kill the Workspace tab and its name. Keep Compare. Rebuild the buy, sell, pay-down story on the real engine, using my actual departing home, saved and visible on my phone. Label it in my words: "Buy before you sell", not "Life Event Planning".

Not B: "modes" inside Compare just moves the quiz. Not E: it means a second calculator kept in step forever.

**Response C:**
I back D now, with C's rebuild held until someone proves they want it.

Workspace breaks every standing rule at once. It is a second engine with no tests, it opens on a made-up $1,000,000 Alameda file, and it saves nothing. It is missing five loan types and the rate adjustments, so a pane can show a different payment than the client's real Blueprint on the same screen share. That is the worst outcome named in the brief, and it is live today. Every week it stays is exposure, so A is out.

B is the trap that looks tidy. Merging puts a drifting calculator under the trusted Compare name, on a tab borrowers see.

E means porting nine months of engine work into panes, or replacing the panes with the real Blueprint. Split view already did that.

C is the popular answer, and its flaw is the "rebuild" half. Nobody knows the linked story is used: there is no usage data, no feature work since March, and nothing saved or shared from it. "Most valuable conversation" is an assumption, not evidence. The rebuild is also harder than it sounds:

- Scenarios are alternatives, not a sequence. Buy, then sell, then recast is a timeline with bridge financing, double carrying costs and departing-home rent rules. That is a new data model, not a Compare mode.
- Compare is not safe ground. It has been rebuilt twice in ten weeks; bolting a third concept on invites rebuild three.
- Phones. A multi-pane story has to work on the device borrowers actually open.

Compare has its own problem: it holds one of four phone slots with no usage data, and it is read-only, so every "what if" bounces the user out to Overview.

So: delete Workspace this week. Before building anything, check whether Seller Net proceeds flowing into assets already tells 80% of the move-up story. Build the rest only when a real client file demands it.

**Response D:**
I back C, built bigger than it is framed: the linked buy/sell story should become a scenario type on the real engine, not a Compare mode tucked in a corner.

Workspace is being judged as a stale tab. The undervalued asset inside it is the only thing in the product that sells a second transaction. Every other screen helps one loan close. The linked story sets up a purchase, a listing, and a recast or refinance, with the same borrower and the realtor who gets the listing. That makes it the realtor-facing hook as well as the borrower one.

Today that story is desktop-only, unsaved, unshared, and missing from the PDF and live presenting. The most valuable conversation an LO has with a move-up buyer disappears on reload and never reaches the phone, where borrowers actually open the link. That is where the upside sits.

Rebuilt as a scenario type ("Buy first, then sell"), it inherits everything the app has gained since March for free:
- Saved, synced, on the share link, in live follow and the PDF.
- Every loan type and rate adjustment, not four.
- The Seller Net section already tied to the client's actual departing home, with proceeds already counting as an asset.
- The departing-home rent rule, so "keep it and rent it" can sit beside "sell it" as a third path.
- Compare's verdict and "Line them up by", which would then answer the real question: sell first, buy first, or keep and rent.

That last point is the adjacent win. A multi-step scenario in Compare turns a feature comparison into a life-decision comparison, which no competing calculator does well.

Further out: a flyer that opens the move-up story for a listing, and a realtor-shareable "what your sale unlocks" view.

Retire the tab and the mini-calculators. Keep the "Use all / Add extra / Hold back" and "debt-free" ideas; they are the best copy in it.

**Response E:**
I back C, but the question is framed wrong.

"Two tabs, one tab, or merge?" is a question about navigation. The actual problem is that the product contains two calculators, and only one of them is true. Workspace is not a second way to see the client's file; it is a different, weaker app wearing the same brand: its own engine, generic $1,000,000 defaults, 4 of 9+ loan types, nothing saved, nothing shared, no phone. It breaks every standing rule at once: one engine, views not copies, no pretend UI, no made-up defaults. By the owner's own rules it is already retired. It just hasn't been deleted.

So strip it to first principles. What jobs exist?

1. Which option is better? Compare does this, on the real engine, on phones, shared.
2. Work two files side by side. Split view does this.
3. How does one transaction fund the next? Only Workspace tells this story, and tells it with fake numbers.

Job 3 is the only real asset, and it is not a comparison at all. Compare answers "A or B." Buy-then-sell is "A, then B, then C": a sequence in which one scenario's output becomes the next one's input. That is why B is wrong: merging a sequence into a tab built for alternatives buries it under a mode switch. And E is rebuilding a second app to save a layout picker.

The linked story is already half-built in the real app: Seller Net sits on the Overview, tied to the actual departing home, with proceeds counted as an asset. What is missing is only the timeline: before the sale (two payments, bridge), after the sale (proceeds applied: pay down, recast or refi, "debt-free"). Build that as a view of the real scenario, readable on a phone.

Delete Workspace now, not when the replacement ships. A wrong number in front of a client costs more than a missing feature.

## Peer reviews
### Review 1 (skeptic)
1. Strongest: C. The only response that treats "most valuable conversation" as unproven, and the only one that names why the rebuild is hard: scenarios are alternatives, not a sequence, so buy-then-sell-then-recast needs a new data model plus bridge financing and double carrying costs. A is the best execution plan, but its "3 to 5 days" and "nobody loses anything" are assertions.
2. Biggest blind spot: D. It stacks a scenario type, a keep-and-rent path, flyers and a realtor view onto zero usage evidence, and claims the rebuild inherits everything "for free".
3. All missed: the rebuild is a new wrong-number surface. Bridge terms, recast eligibility and fees, sale price, sale timing and capital-gains tax are all guesses, and "debt-free" on a saved share link reads as a promise. Qualifying: buy-before-sell means carrying both payments in DTI, which is the real gate. Compare's own unproven phone slot. Cheap instrumentation before deleting (the app already has an event counter).

### Review 2 (first principles)
1. Strongest: E. The problem is two calculators, not two tabs. It sorts the work into three jobs and shows the linked story is a sequence, not a comparison, which rules out option B on principle. A is the best execution plan, but "3 to 5 days" is optimistic.
2. Biggest blind spot: D. A roadmap, not a decision; never says when the drifting calculator comes down.
3. All missed: Compare is read-only and bounces every "what if" to the Overview, yet holds one of four phone slots. Buy-first is a qualifying question: the borrower must carry both payments, or count 75% of rent, and bridge or HELOC money funds the down payment before any proceeds exist. Workspace's proceeds-into-down-payment flow describes selling first. A cheap test: tell the story with two saved scenarios ("before sale" and "after sale") in Compare.

### Review 3 (upside)
1. Strongest: D. The only one that treats the linked story as a growth asset: the one screen that sets up a second transaction, a realtor hook, and a "sell first / buy first / keep and rent" comparison. A should supply the sequencing.
2. Biggest blind spot: C. Workspace's version is desktop-only, unsaved, unshared and on fake defaults, so its non-use proves nothing about the story. C's data-model warning is right, though, and D underestimates it.
3. All missed: Compare's own gap; inline editing there may be worth more than the rebuild. The interim period carries real math (bridge loan, two payments, the departing home's payment in DTI until it sells). Recast is a new calculation that must live in the single engine. Measure it with the existing ui_events counter. The product maps need updating.

### Review 4 (outsider)
1. Strongest: B. The only one in the buyer's chair. A $1,000,000 default on my loan officer's screen reads as my number; a $40 mismatch reads as "which one is the lie?" It also fixes the names ("Buy before you sell").
2. Biggest blind spot: D, a bigger build on zero evidence. C has the opposite gap: delete and wait, with no answer for the move-up buyer meanwhile.
3. All missed: what the borrower should see versus what the LO needs; a buy-first timeline shows two payments at once, frightening without framing. "Buy first" depends on when and for how much the old home sells; nobody asked how to show that honestly. Compare stays read-only. Nobody proposed watching one real client conversation before building.

### Review 5 (builder)
1. Strongest: A. The only plan with sequence and sizes; retirement does not wait on the rebuild, and hanging the story off the existing Seller Net section is the smallest real-engine path that reaches phones and share links.
2. Biggest blind spot: D. "For free" is wrong: a scenario type is a new data model touching save, sync, PDF, Compare and live follow: weeks, not days.
3. All missed: the bridge period has no engine (two payments, DTI with both, recast vs refi are new calculations). Seller Net proceeds already count as an asset, so a paydown view risks double-counting them. No instrumentation: log Workspace opens before deleting. The product maps need the Workspace entry removed.

## Chairman's synthesis
Full text in council-report-2026-12-04-compare-workspace.html. In short:
- Agree (5 of 5): do not combine, do not keep both. Retire Workspace, keep Compare. The problem is two calculators, not two tabs. Only the linked move-up story is worth keeping, renamed "Buy before you sell".
- Clash: rebuild now vs wait for proof; Overview section vs scenario type; hide vs delete; count opens first or not.
- Blind spots: buying first is a qualifying question (both payments in DTI); the rebuild is a new place for guessed numbers; proceeds already count as an asset (double counting); Compare is read-only; a two-scenario "Before the sale / After the sale" test is free today.
- Recommendation: hide the Workspace tab now; try the two-scenario test; build "Buy before you sell" as an Overview section after Seller Net on the real engine; delete the Workspace code after; separately let Compare edit price, down and rate in place.
- First step: ask Gina when she last used Workspace with a client, and hide the tab.
- Seen in the app 2026-12-04: Workspace open on an $800K Blueprint showed $800K / $7,256 in the top bar and $1,000,000 / $3,399 in the pane.
