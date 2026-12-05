-- 028_ui_events.sql — one row per counted moment on a small piece of UI
-- (POST /api/ui-event, src/lib/uiEvent.js). First user: the PricePoint line
-- under Purchase Price ("pp_price_check": shown / tap / dismiss), so we can
-- tell whether anyone uses it.
--
-- Paste into the SQL Editor of the Supabase project named "loan-pipeline"
-- (Blueprint's tables live there). Safe to re-run. Until it runs, events are
-- dropped silently and nothing else changes.
--
-- Counts only: no share token, no borrower id, no IP, no user agent, no ZIP.

create table if not exists public.ui_events (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  event      text not null,   -- pp_price_check
  action     text not null,   -- shown | tap | dismiss
  audience   text,            -- borrower (share link) | visitor (not signed in)
  device     text,            -- phone | desktop
  market     text             -- PricePoint launch market id
);
create index if not exists ui_events_event_created_idx on public.ui_events (event, created_at);
alter table public.ui_events enable row level security;  -- no policies: service key only

notify pgrst, 'reload schema';

-- Cities people asked PricePoint to open (the "Request this city" button):
--   select market as city, count(*) as requests, max(created_at) as latest
--   from public.ui_events
--   where event = 'pp_city_request'
--   group by 1 order by 2 desc;
--
-- How the price line does (last 30 days):
--   select action, device, count(*)
--   from public.ui_events
--   where event = 'pp_price_check' and created_at > now() - interval '30 days'
--   group by 1, 2 order by 1, 2;
