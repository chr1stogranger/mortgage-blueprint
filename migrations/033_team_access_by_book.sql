-- 033: The loan team reads only the books it works in (Chris 2026-12-15).
--
-- Paste into the Supabase SQL Editor (project "loan-pipeline"). Idempotent.
-- Dry-run on production 2026-12-15 inside a rolled-back transaction: Kim's
-- login went from 104 scenarios to her own 2; Gina (both logins), Chris
-- (owner + manager) and a borrower read exactly what they did before; Kim's
-- email no longer counts on a Chris client's share link. 13 version rows of
-- deleted clients drop out of reach; nothing in the app opens them.
--
-- Before this, the team rules on scenarios, scenario_changes,
-- scenario_versions and field_lock_events were `is_team_member()`: anyone
-- active on any team could read every book's rows with their own sign-in
-- (Kim's login read all of Chris's scenarios). share_email_allowed() and
-- share_email_level() likewise gave any team member full access to any
-- client's share link.
--
-- Now a team member reaches a row only when their sign-in email is an
-- active tenant_members row of the row's book (every role, `manager`
-- included, so support access keeps working). An assistant in two books
-- (Gina) keeps both. Borrower, co-borrower and guest-list access are
-- unchanged. Ops reads with the service key and is not affected.
--
-- Rollback is at the foot of the file.

-- ── 1. The books the signed-in person works in ────────────────────────────
CREATE OR REPLACE FUNCTION public.my_tenant_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT DISTINCT tm.tenant_id
    FROM auth.users u
    JOIN tenant_members tm ON lower(tm.email) = lower(u.email)
   WHERE u.id = auth.uid()
     AND u.email_confirmed_at IS NOT NULL
     AND tm.active;
$function$;

-- Clients in those books (scenario_versions has no tenant_id of its own, and
-- a subquery on borrowers inside a policy would be filtered by borrowers' RLS).
CREATE OR REPLACE FUNCTION public.my_tenant_borrower_ids()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT b.id FROM borrowers b
   WHERE b.tenant_id IN (SELECT public.my_tenant_ids());
$function$;

REVOKE ALL ON FUNCTION public.my_tenant_ids() FROM public, anon;
REVOKE ALL ON FUNCTION public.my_tenant_borrower_ids() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.my_tenant_ids() TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.my_tenant_borrower_ids() TO authenticated, service_role;

-- ── 2. Team rules, scoped to the book ──────────────────────────────────────
DROP POLICY IF EXISTS team_scenarios_select ON public.scenarios;
CREATE POLICY team_scenarios_select ON public.scenarios
  FOR SELECT TO authenticated
  USING (tenant_id IN (SELECT public.my_tenant_ids()));

DROP POLICY IF EXISTS team_changes_select ON public.scenario_changes;
CREATE POLICY team_changes_select ON public.scenario_changes
  FOR SELECT TO authenticated
  USING (tenant_id IN (SELECT public.my_tenant_ids()));

DROP POLICY IF EXISTS team_locks_select ON public.field_lock_events;
CREATE POLICY team_locks_select ON public.field_lock_events
  FOR SELECT TO authenticated
  USING (tenant_id IN (SELECT public.my_tenant_ids()));

DROP POLICY IF EXISTS scenario_versions_select ON public.scenario_versions;
CREATE POLICY scenario_versions_select ON public.scenario_versions
  FOR SELECT TO authenticated
  USING (borrower_id IN (SELECT public.my_tenant_borrower_ids())
      OR scenario_id IN (SELECT s.id FROM public.scenarios s));

-- ── 3. Share links: a team member counts only in their own books ──────────
CREATE OR REPLACE FUNCTION public.share_email_allowed(p_borrower uuid, p_email text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT coalesce(trim(p_email), '') <> '' AND (
       EXISTS (SELECT 1 FROM tenant_members tm
                 JOIN borrowers b ON b.tenant_id = tm.tenant_id
                WHERE b.id = p_borrower AND tm.active
                  AND lower(tm.email) = lower(trim(p_email)))
    OR EXISTS (SELECT 1 FROM borrowers b
                WHERE b.id = p_borrower
                  AND (lower(b.email) = lower(trim(p_email))
                    OR lower(b.coborrower_email) = lower(trim(p_email))))
    OR EXISTS (SELECT 1 FROM share_access_emails s
                WHERE s.borrower_id = p_borrower AND s.email = lower(trim(p_email)))
  );
$function$;

CREATE OR REPLACE FUNCTION public.share_email_level(p_borrower uuid, p_email text)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  SELECT CASE
    WHEN coalesce(trim(p_email), '') = '' THEN NULL
    WHEN EXISTS (SELECT 1 FROM tenant_members tm
                   JOIN borrowers b ON b.tenant_id = tm.tenant_id
                  WHERE b.id = p_borrower AND tm.active
                    AND lower(tm.email) = lower(trim(p_email))) THEN 'full'
    WHEN EXISTS (SELECT 1 FROM borrowers b
                  WHERE b.id = p_borrower
                    AND (lower(b.email) = lower(trim(p_email))
                      OR lower(b.coborrower_email) = lower(trim(p_email)))) THEN 'full'
    ELSE (SELECT s.access_level FROM share_access_emails s
           WHERE s.borrower_id = p_borrower AND s.email = lower(trim(p_email)))
  END;
$function$;

-- ── Rollback (restores the pre-033 rules, gap included) ───────────────────
-- DROP POLICY IF EXISTS team_scenarios_select ON public.scenarios;
-- CREATE POLICY team_scenarios_select ON public.scenarios FOR SELECT TO authenticated USING (is_team_member());
-- DROP POLICY IF EXISTS team_changes_select ON public.scenario_changes;
-- CREATE POLICY team_changes_select ON public.scenario_changes FOR SELECT TO authenticated USING (is_team_member());
-- DROP POLICY IF EXISTS team_locks_select ON public.field_lock_events;
-- CREATE POLICY team_locks_select ON public.field_lock_events FOR SELECT TO authenticated USING (is_team_member());
-- DROP POLICY IF EXISTS scenario_versions_select ON public.scenario_versions;
-- CREATE POLICY scenario_versions_select ON public.scenario_versions FOR SELECT TO authenticated
--   USING (is_team_member() OR scenario_id IN (SELECT s.id FROM scenarios s));
-- In share_email_allowed / share_email_level put back the team clause:
--   EXISTS (SELECT 1 FROM team_members tm WHERE tm.active AND lower(tm.email) = lower(trim(p_email)))
