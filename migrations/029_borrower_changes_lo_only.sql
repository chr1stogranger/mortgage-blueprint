-- 029: the borrower change log is for the loan team only (Chris 2026-12-03).
--
-- scenario_changes records every edit a borrower makes through a share link
-- (Blueprint's "Changes" tab reads it through Ops collab?resource=client-changes).
-- Until now a signed-in borrower could read it straight from Supabase too
-- (changes_select: own account scenarios + shared borrowers) and insert rows of
-- their own (changes_insert), which would let them read or forge the audit
-- trail. Borrower saves go through Ops with the service key, so nothing on the
-- borrower side needs either policy.
--
-- After this: SELECT only through team_changes_select (an active, confirmed
-- team member); no INSERT/UPDATE/DELETE for any signed-in client. Realtime
-- follows RLS, so a borrower's subscription to the table gets nothing.

drop policy if exists changes_select on public.scenario_changes;
drop policy if exists changes_insert on public.scenario_changes;
