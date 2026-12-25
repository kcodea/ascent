-- STRENGTH SCORES FOR THE THREE SEASON 1 LOCATIONS (owner 2026-12-23: "score boards within their location as soon as
-- possible, maybe by 20 boards"; R-SEASON-05, R-STRENGTH-SET-01).
--
-- WHAT: the two functions that name each set's reference versions now also name Cascades (set7), The Sunken Archive (set8)
-- and The Emberforge (set9). Nothing else changes, and no row is touched.
-- SAFE EARLY: no board carries these versions until a location's scores are written, so its games stay unscored until then.
-- ORDER: after 2027-01-09-strength-per-set.sql, before any location's scores. Idempotent.
-- ROLLBACK: the two functions from 2027-01-09-strength-per-set.sql.

begin;

create or replace function public.strength_ref_current(p_set text) returns text
language sql immutable as $$ select case p_set when 'set2' then public.strength_ref_current() when 'set5' then 'set5-v1'
  when 'set7' then 'set7-v1' when 'set8' then 'set8-v1' when 'set9' then 'set9-v1' end $$;
create or replace function public.rounds_ref_current(p_set text) returns text
language sql immutable as $$ select case p_set when 'set2' then public.rounds_ref_current() when 'set5' then 'set5-rounds-v1'
  when 'set7' then 'set7-rounds-v1' when 'set8' then 'set8-rounds-v1' when 'set9' then 'set9-rounds-v1' end $$;
grant execute on function public.strength_ref_current(text), public.rounds_ref_current(text) to anon, authenticated, service_role;

commit;
