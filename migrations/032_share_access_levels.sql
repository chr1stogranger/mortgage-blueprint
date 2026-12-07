-- 032: Access levels on a Blueprint's guest list (Chris 2026-12-07).
--
-- Paste into the Supabase SQL Editor (project "loan-pipeline"). Idempotent.
-- Run AFTER 021. Ops tolerates this being un-applied: until it runs everyone
-- on a list is `full` (the old behavior) and adding someone as a realtor or
-- view-only is refused with "not switched on yet", never quietly made full.
--
-- Each added email gets a level:
--   full     sees and edits everything (every guest before this migration)
--   view     sees everything, changes nothing
--   realtor  sees the home and the loan, never income, assets, debts, credit
--            or other properties, and changes nothing
-- The borrower's own email, the co-borrower email and the loan team are
-- always full. What each level receives is decided in Ops
-- (api/helpers/_guestView.js).
--
-- The part that makes it private: a guest below `full` is taken out of the
-- row-security rule, so they cannot read or write a scenario row (or get it
-- over realtime) with their own sign-in at all. Everything they see comes
-- through the Ops API, which strips it first.

-- ── 1. The level on each guest row ─────────────────────────────────────────
ALTER TABLE public.share_access_emails
  ADD COLUMN IF NOT EXISTS access_level text NOT NULL DEFAULT 'full';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'share_access_emails_level_check') THEN
    ALTER TABLE public.share_access_emails
      ADD CONSTRAINT share_access_emails_level_check
      CHECK (access_level IN ('full', 'view', 'realtor'));
  END IF;
END $$;

-- ── 2. One rule for the API: this email's level on this Blueprint ──────────
-- NULL = not on the list. Team, borrower and co-borrower are full whatever a
-- guest row says.
CREATE OR REPLACE FUNCTION public.share_email_level(p_borrower uuid, p_email text)
RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN coalesce(trim(p_email), '') = '' THEN NULL
    WHEN EXISTS (SELECT 1 FROM team_members tm
                  WHERE tm.active AND lower(tm.email) = lower(trim(p_email))) THEN 'full'
    WHEN EXISTS (SELECT 1 FROM borrowers b
                  WHERE b.id = p_borrower
                    AND (lower(b.email) = lower(trim(p_email))
                      OR lower(b.coborrower_email) = lower(trim(p_email)))) THEN 'full'
    ELSE (SELECT s.access_level FROM share_access_emails s
           WHERE s.borrower_id = p_borrower AND s.email = lower(trim(p_email)))
  END;
$$;
-- Not callable by clients (would let anyone probe who's on a file).
REVOKE ALL ON FUNCTION public.share_email_level(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.share_email_level(uuid, text) TO service_role;

-- ── 3. Row security: only full guests reach the rows themselves ────────────
-- shared_scenarios_select / shared_scenarios_update, the lock events and
-- realtime all go through this one function (my_live_shared_borrower_ids and
-- my_editable_shared_borrower_ids call it). Same body as 021 with the level
-- test added.
CREATE OR REPLACE FUNCTION public.my_allowed_share_borrower_ids()
RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = public
AS $$
  WITH me AS (
    SELECT lower(u.email) AS e FROM auth.users u
     WHERE u.id = auth.uid() AND u.email_confirmed_at IS NOT NULL
  )
  SELECT b.id
    FROM borrowers b, me
   WHERE b.share_token IS NOT NULL
     AND (b.share_expires_at IS NULL OR b.share_expires_at > now())
     AND (lower(b.email) = me.e
       OR lower(b.coborrower_email) = me.e
       OR EXISTS (SELECT 1 FROM share_access_emails s
                   WHERE s.borrower_id = b.id AND s.email = me.e
                     AND s.access_level = 'full'));
$$;
REVOKE ALL ON FUNCTION public.my_allowed_share_borrower_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.my_allowed_share_borrower_ids() TO authenticated;
