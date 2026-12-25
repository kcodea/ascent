-- CAREER LOCATIONS (2026-12-24, R-SEASON-06). Career games never saved the set (season + location) they were played on.
-- Copies it from the same player's run_telemetry row of the same seed. Touches only rows that have none, only where the
-- telemetry agrees on one set. Changes nothing else in the entry. Safe to re-run.
-- Apply with `npm run db:apply -- <this file> --yes`.
begin;
with t as (
  select user_id, tp_seed::text as seed, min(set_id) as set_id
  from public.run_telemetry
  where set_id is not null and tp_seed is not null and user_id is not null
  group by 1, 2 having count(distinct set_id) = 1
)
update public.run_history h
set entry = jsonb_set(h.entry, '{board,setId}', to_jsonb(t.set_id))
from t
where t.user_id = h.user_id and t.seed = h.entry->>'seed'
  and jsonb_typeof(h.entry->'board') = 'object' and h.entry->'board'->>'setId' is null;
commit;
