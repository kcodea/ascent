-- BOARD STRENGTH PER LOCATION (owner 2026-12-17: "fix cascades scoring, only score cascades boards against cascades
-- boards"; R-STRENGTH-SET-01).
--
-- WHY: a recorded board is scored by fighting a frozen group of real boards, and the only group was The Outskirts'
-- (Set 2). A Cascades (Set 5) board was never scored, so no Cascades game had a strength and none fitted a medal.
-- WHAT: the reference versions are now named PER SET. `strength_ref_current(set)` and `rounds_ref_current(set)` are new;
-- the five functions that asked for "the" current version ask for the one of the row's own set. Nothing else in them
-- changed. The ranking was already per set (`pool_runs.set_id`), so a Cascades game ranks only among Cascades games.
-- A set with no reference has no version, and its boards stay unscored. Set 2 reads exactly what it did.
-- ORDER: this file first, then the scores (supabase/backfill/2026-12-17-cascades-scores.sql). Old game clients are
-- unaffected. Idempotent: safe to run again.
-- ROLLBACK: re-apply the five functions from 2026-12-13-unranked-own-pool.sql (pool_strength_entries),
-- 2026-12-11-round-score-bands.sql (pool_round_scores), 2026-11-23-strength-v2.sql (pool_strength_hist_refresh),
-- 2026-11-26-pool-board-scores.sql (pool_board__json) and 2026-12-31-pool-bench-conductor.sql (pool_bench_matches).

begin;

create or replace function public.strength_ref_current(p_set text) returns text
language sql immutable as $$ select case p_set when 'set2' then public.strength_ref_current() when 'set5' then 'set5-v1' end $$;
create or replace function public.rounds_ref_current(p_set text) returns text
language sql immutable as $$ select case p_set when 'set2' then public.rounds_ref_current() when 'set5' then 'set5-rounds-v1' end $$;
grant execute on function public.strength_ref_current(text), public.rounds_ref_current(text) to anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION public.pool_strength_entries()
 RETURNS TABLE(run_id bigint, set_id text, round integer, carried boolean, bucket integer, member boolean, raw numeric)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  with cur as (select public.strength_ref_last_round() as lr),
  -- One board per run per round: the first uploaded, the order the sample serves them in.
  rb as (
    select distinct on (r.id, x.wave) r.id as run_id, r.set_id, x.wave::int as wave,
           jsonb_array_length(x.snapshot -> 'minions') as minions, x.strength_raw, x.strength_ref, x.strength_carried
    from public.pool_runs r
    join public.boards x on coalesce(x.author, 'anon') = r.author and x.hero_id = r.hero_id and x.seed = r.seed
    where r.eligible and r.live and r.pool_id = 'main'
      and jsonb_typeof(x.snapshot -> 'minions') = 'array'
      and coalesce(x.origin, 'self') <> 'synthetic'
    order by r.id, x.wave, x.created_at, x.id
  ),
  fin as (
    select distinct on (b.run_id) b.run_id, b.set_id, b.wave as last_wave, b.strength_carried
    from rb b order by b.run_id, b.wave desc
  ),
  -- COMPLETE runs only.
  ok as (
    select f.run_id, f.set_id, f.last_wave, f.strength_carried
    from fin f cross join cur
    where not exists (select 1 from rb b where b.run_id = f.run_id and b.minions > 0
                        and (b.strength_raw is null or b.strength_ref is distinct from public.strength_ref_current(f.set_id)))
      and (f.last_wave >= cur.lr
           or (f.strength_carried ->> 'ref' = public.strength_ref_current(f.set_id)
               and jsonb_typeof(f.strength_carried -> 'rounds') = 'object'
               and not exists (select 1 from generate_series(f.last_wave + 1, cur.lr) g
                               where jsonb_typeof(f.strength_carried -> 'rounds' -> g::text) is distinct from 'number')))
  )
  select b.run_id, b.set_id, b.wave, false, least(b.wave, cur.lr), b.wave <= cur.lr,
         case when b.minions > 0 then b.strength_raw else 0::numeric end
  from rb b join ok o on o.run_id = b.run_id cross join cur
  union all
  select o.run_id, o.set_id, g, true, g, true, (o.strength_carried -> 'rounds' ->> g::text)::numeric
  from ok o cross join cur cross join lateral generate_series(o.last_wave + 1, cur.lr) g
$function$;

CREATE OR REPLACE FUNCTION public.pool_round_scores()
 RETURNS TABLE(run_id bigint, mid integer, final integer)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  with cur as (select public.rounds_ref_last_round() as lr),
  -- One board per run per round: the first uploaded, the order the sample serves them in. `w` = its round score: 0
  -- for an empty board, null when it is not scored against the current sets.
  rb as (
    select distinct on (r.id, x.wave) r.id as run_id, x.wave::int as wave,
           case when jsonb_array_length(x.snapshot -> 'minions') = 0 then 0
                when x.round_ref = public.rounds_ref_current(r.set_id) and x.round_wins between 0 and 100 then x.round_wins::int end as w
    from public.pool_runs r
    join public.boards x on coalesce(x.author, 'anon') = r.author and x.hero_id = r.hero_id and x.seed = r.seed
    where r.eligible and r.live
      and jsonb_typeof(x.snapshot -> 'minions') = 'array'
      and coalesce(x.origin, 'self') <> 'synthetic'
    order by r.id, x.wave, x.created_at, x.id
  ),
  -- The round the final board is read in: the last round, or the last round that has a set.
  shape as (select b.run_id, least(max(b.wave), (select lr from cur)) as final_round from rb b group by b.run_id),
  s as (
    select sh.run_id,
           max(b.w) filter (where b.wave = sh.final_round) as final,
           count(*) filter (where b.wave = sh.final_round) as final_boards,
           count(*) filter (where b.wave in (7, 8, 9)) as mid_boards,
           sum(b.w) filter (where b.wave in (7, 8, 9)) as mid_sum,
           count(*) filter (where (b.wave in (7, 8, 9) or b.wave = sh.final_round) and b.w is null) as unscored
    from shape sh join rb b on b.run_id = sh.run_id
    group by sh.run_id
  )
  -- The average of three whole numbers, half up: floor(sum / 3 + 1/2) = (2 * sum + 3) / 6 in whole-number division.
  select s.run_id, case when s.mid_boards = 3 then ((2 * s.mid_sum + 3) / 6)::int end, s.final
  from s where s.unscored = 0 and s.final_boards = 1
$function$;

CREATE OR REPLACE FUNCTION public.pool_strength_hist_refresh()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  delete from public.board_strength_hist;
  insert into public.board_strength_hist (strength_ref, strength_wave, strength_raw, n)
  select public.strength_ref_current(e.set_id), e.bucket::smallint, e.raw, count(*)
  from public.pool_strength_entries() e
  where e.member and e.raw is not null and public.strength_ref_current(e.set_id) is not null
  group by 1, 2, 3;
  delete from public.run_strength_hist;
  insert into public.run_strength_hist (set_id, strength_avg, n)
  select r.set_id, r.strength_avg, count(*) from public.pool_runs r
  where r.live and r.set_id is not null and r.strength_avg is not null
  group by 1, 2;
end $function$;

CREATE OR REPLACE FUNCTION public.pool_board__json(x boards)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select x.snapshot || jsonb_strip_nulls(jsonb_build_object(
    'poolScore', case when x.strength_raw is not null and x.strength_ref = public.strength_ref_current(x.snapshot ->> 'setId')
                      then jsonb_build_object('ref', x.strength_ref, 'raw', x.strength_raw, 'wave', x.strength_wave) end,
    'poolCarried', case when x.strength_carried ->> 'ref' = public.strength_ref_current(x.snapshot ->> 'setId')
                             and jsonb_typeof(x.strength_carried -> 'rounds') = 'object'
                        then jsonb_build_object('ref', x.strength_carried ->> 'ref', 'rounds', x.strength_carried -> 'rounds') end))
$function$;

CREATE OR REPLACE FUNCTION public.pool_bench_matches(p_card text, p_before timestamp with time zone, p_over integer)
 RETURNS TABLE(run_id bigint, author text, hero_id text, seed bigint, live boolean, benched text, boards integer, best integer)
 LANGUAGE sql
 STABLE
 SET search_path TO 'public'
AS $function$
  select r.id, r.author, r.hero_id, r.seed, r.live, r.benched, count(*)::int, max(x.round_wins)::int
  from public.boards x
  join public.pool_runs r on r.author = coalesce(x.author, 'anon') and r.hero_id = x.hero_id and r.seed = x.seed
  where x.created_at < p_before
    and x.round_ref = public.rounds_ref_current(r.set_id) and x.round_wins between 0 and 100 and x.round_wins > p_over
    and coalesce(x.origin, 'self') <> 'synthetic'
    and jsonb_typeof(x.snapshot -> 'minions') = 'array'
    and exists (select 1 from jsonb_array_elements(x.snapshot -> 'minions') m where m ->> 'cardId' = p_card)
  group by r.id, r.author, r.hero_id, r.seed, r.live, r.benched
  order by r.id
$function$;

commit;
