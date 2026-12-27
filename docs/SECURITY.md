# Mortgage Blueprint: security and threat model

What we protect, from whom, and what is deliberately fine. Distilled on 2026-12-24 from rules already in `CLAUDE.md`, the migrations and Ops' `docs/SECURITY.md`. **Draft for Chris to review**: it records the rules in force, not a new audit. Blueprint is mostly a client of Ops: Ops holds the data and applies access, so the two files are read together.

## What we protect, most important first

1. **A borrower's file.** Income, assets, debts, credit score, other properties, notes, statements, the change log.
2. **One book from another**, and one client from another inside a book.
3. **What a guest level hides.** A realtor sees the home and the loan, never the borrower's finances.
4. **The loan officer's side.** Comp, the lender's raw pricing, LO-only notes and tabs.
5. **Identity.** Who is signed in; whose name an email goes out under.
6. **PricePoint and Markets players.** Emails, and that Markets is play money for adults.

## Who might get it wrong or try

- **A guest** with a legitimate sign-in trying to read rows their level does not allow, straight from Supabase.
- **A borrower** opening a share link meant for someone else, or an old `?share=` link.
- **Anyone with the public bundle and the anon key.** Everything in `src/` and `public/` is public.
- **Someone looking over a shoulder**: a client on a screen share or beside the loan officer.
- **A device with several accounts** signing in as the wrong one silently.
- **An outside scheduler or bot** hitting cron and public endpoints with a valid or guessed secret.
- **A document we read** (a tax bill, a settlement statement, a rate sheet) carrying a stranger's name or text aimed at a model.
- **Us**: a new field saved to `state_data` that a guest should not receive; a team policy written too wide; a fixture with a real client in it.

## Boundaries and the rule at each

**Ops decides access; the page only chooses.**
- Ops cuts a realtor's data down before sending it and refuses writes from anyone below full. Row security removes restricted guests from scenario rows entirely.
- **Never hide a section here and call it private.** If a figure must not be seen, it must not leave Ops. A new section or tab built on income, assets, debts or credit goes in `REALTOR_HIDDEN_SECTIONS` / `REALTOR_HIDDEN_TABS` and its keys in Ops' `PRIVATE_KEYS`.
- A realtor's page holds the credit score only as its 20-point band and debts paid at closing as one unnamed total.

**`state_data` is received by guests.**
- Anything saved with a scenario can reach a realtor guest. Figures and enums only where a guest needs them (`settled`); never a name, a line's wording or the earlier figures for Undo (those live in session storage).
- The lender's raw sheet and comp are stored through Ops on the file, loan officers only, never on the scenario. Only borrower prices are written to a scenario.

**Books.**
- Every Ops call about clients carries the book (`bookHeader()` / `authFetch`). Switching books reloads the page: never swap in memory, or an open client of one could save into the other.
- Device memory is per book (`bookKey()`).
- Row security follows `my_tenant_ids()`. Never write a team policy as bare `is_team_member()` (one documented exception: the visibility trigger from migration 023).

**Saving.**
- Everything that saves goes through `getState()`, so a scratch copy (a PricePoint home being browsed) is never written over the real scenario.
- Opening a scenario never changes a saved field. No effect that writes on load.
- A late network answer is dropped; a failed load leaves the open client untouched.

**Sign-in.**
- Google sign-in always asks which account. A silent sign-back-in is only for the address that was signed in; a credential Google picked on its own for another address is dropped.
- A renewed session is only for the same address, never after a sign-out.
- Supabase's Azure provider has no Tenant URL (any tenant); Ops accepts a work account's email only when Microsoft vouches for it.

**Loan officer only.**
- The Changes tab, Pricing tab, lender pricing, the settlement reader, the 3.4 export and the send composers are for a signed-in loan officer, never borrower mode, a flyer or Preview as client, and a follower is never pulled onto them.
- An assistant is never the loan officer on the numbers, and sends as themselves (`mailLo`).
- The hide switch never uses the words comp or lender pricing: a client may be looking.

**Documents and models.**
- A model transcribes into a fixed schema and has no tools; code checks the totals and decides. The three reader routes (`pricing-read`, `tax-bill-read`, `settlement-read`) take no sign-in today: the only limits are a per-minute count per IP per warm instance and a daily count per warm instance, both reset on a cold start. The intended fix is a Supabase bearer check on all three (the `api/notifications.js` pattern), once `SUPABASE_URL` / `SUPABASE_SERVICE_KEY` are confirmed on Blueprint's Vercel.
- The file is never stored; the owner's or buyer's name is not read; notes written from a document carry figures only.
- **Fixtures never contain a real client's name or address.**

**Outside lookups.**
- Hosts for county sites are fixed in the code, never built from input. One lookup per address; never loop over a site that refuses bursts; never work around a CAPTCHA.
- The 3.4 file is built in the browser and never uploaded; it has no SSN or birth date because Blueprint holds none.

**Public and cron endpoints.**
- Cron endpoints check the secret **and** are throttled and budgeted, because a valid secret in an outside scheduler once spent a month's quota in hours.
- Event counting takes an allowlisted event name and stores counts only: no ZIP, IP or identity.
- Every PricePoint email carries one-click unsubscribe, NMLS and the postal address.

**Consent.**
- A flyer visitor is told before saving that their name and email go to the flyer's loan officer. Someone who only looks is counted as a scan with a random id and nothing else.
- Users are 18+. Markets says play money wherever a balance shows.

## Deliberately fine (do not "fix" these)

- The Supabase anon key and URL in the bundle, and Google or Microsoft client ids: public by design.
- The calculator working signed out, with numbers kept on the device.
- A full guest (a co-borrower the loan officer added) seeing and editing everything: that is what Full means.
- The client seeing loan notes once "Visible to client" is on, and a tax-bill note like any other.
- Live follow sending what a presenter opens to a follower's screen: that is the feature. LO-only editors are excluded.
- `/assets/` returning an honest 404 with no immutable header.
- A missed lookup failing toward "not found" (never toward an estimate dressed as a bill).

## Before shipping a change, ask

1. Did I add a field to `state_data`? Could a realtor guest receive something private in it?
2. Is anything hidden only in the page that should have been withheld by Ops?
3. Does every new call to Ops carry the book, and every save go through `getState()`?
4. Could this show on a client's screen during a share or a follow when it is the loan officer's alone?
5. Does a fixture, a note, a log or a prompt now hold a real person's name, address or document?
6. Is there a new public or cron endpoint? Is it throttled, and does it cost money per call?
7. Did I ship SQL? It is not applied until pasted: say so.
