-- 031_pp_market_austin.sql — Austin, TX joins PricePoint (Chris 2026-12-04, the
-- first city opened from a "Request this city"). Daily challenges, guesses,
-- predictions and new players all point at pp_markets, so this row must exist
-- before anyone plays Austin: without it those writes fail.
--
-- Paste into the SQL Editor of the Supabase project named "loan-pipeline".
-- Safe to re-run.

INSERT INTO pp_markets (id, name, state, zips, neighborhoods, sort_order) VALUES
('austin', 'Austin', 'TX',
  ARRAY['78701','78702','78703','78704','78705','78717','78721','78722','78723','78724','78725','78726','78727','78728','78729','78730','78731','78732','78735','78736','78739','78741','78742','78744','78745','78747','78748','78749','78750','78751','78752','78753','78754','78756','78757','78758','78759'],
  '[{"name":"Downtown","zips":["78701"]},{"name":"East Austin","zips":["78702"]},{"name":"Tarrytown","zips":["78703"]},{"name":"Zilker / South Congress","zips":["78704"]},{"name":"West Campus","zips":["78705"]},{"name":"Hyde Park","zips":["78751"]},{"name":"Rosedale","zips":["78756"]},{"name":"Allandale / Crestview","zips":["78757"]},{"name":"Mueller","zips":["78723"]},{"name":"Cherrywood","zips":["78722"]},{"name":"South Austin","zips":["78745"]},{"name":"Circle C","zips":["78739"]},{"name":"Northwest Hills","zips":["78731"]},{"name":"Great Hills","zips":["78759"]},{"name":"Avery Ranch","zips":["78717"]},{"name":"Steiner Ranch","zips":["78732"]}]'::JSONB,
  15
)
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, state = EXCLUDED.state, zips = EXCLUDED.zips, neighborhoods = EXCLUDED.neighborhoods;
