-- 030_pp_city_requests.sql — "Request this city": one row per person who asked
-- for PricePoint's map of homes for sale to open in their city (the pill in
-- Blueprint's Quick Start, POST /api/pp-city-request). Read by Ops (admin
-- City Requests tab) and by the daily job that emails each person once their
-- ZIP is inside a PricePoint market (api/_cityRequests.js, from cron-deliver).
--
-- Paste into the SQL Editor of the Supabase project named "loan-pipeline"
-- (Blueprint's tables live there). Safe to re-run. Until it runs, a request
-- still emails the alert address, but nothing is stored, Ops shows no list
-- and nobody is emailed when the city opens.

create table if not exists public.pp_city_requests (
  id              uuid primary key default gen_random_uuid(),
  created_at      timestamptz not null default now(),
  market          text not null,   -- city + state slug, "austin-texas"
  city            text,
  state           text,
  zip             text,
  email           text not null,   -- lower case; who to tell when it opens
  audience        text,            -- lo | borrower | visitor
  notified_at     timestamptz,     -- the "your city is open" email went out
  unsubscribed_at timestamptz      -- they asked not to be emailed
);
create unique index if not exists pp_city_requests_market_email_idx on public.pp_city_requests (market, email);
create index if not exists pp_city_requests_pending_idx on public.pp_city_requests (created_at) where notified_at is null;
alter table public.pp_city_requests enable row level security;  -- no policies: service key only
grant select, insert, update, delete on public.pp_city_requests to service_role;
revoke all on public.pp_city_requests from anon, authenticated;

notify pgrst, 'reload schema';

-- Requests by city:
--   select city, state, count(*) as people, max(created_at) as latest,
--          count(*) filter (where notified_at is not null) as told
--   from public.pp_city_requests group by 1, 2 order by 3 desc;
