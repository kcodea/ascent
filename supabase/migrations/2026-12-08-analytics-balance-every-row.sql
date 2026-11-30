-- ANALYTICS, the Balance tab lists EVERY hero, tribe and Ancient (owner 2026-11-30): "i cant see all heroes here and i want
-- to be able to sort by the different columns".
--
-- Re-creates analytics.balance (supabase/migrations/2026-11-29-analytics-v2.sql) with ONE change: the hero / tribe /
-- Ancient trends were cut to the 12 most played heroes and tribes and the 8 most played Ancients (the `tops` step,
-- `row_number() ... rk <= case kind when 'ancient' then 8 else 12 end`). That cap is gone: every hero, tribe and Ancient
-- with a game in the filter comes back, most played first (ties by id). Heroes with NO game in the range are added by the
-- page from the game's roster, dimmed. Cards and runes were never capped here and are unchanged; so is everything else.
--
-- Cost: the trends are one row per hero / tribe / Ancient (a few dozen), so the larger list adds a few kB to the JSON
-- and nothing to the scans (the per-bucket series was already computed for every item; only the output was cut).
--
-- Additive and idempotent. `create or replace` keeps the function's grants (none: only its owner calls it, through
-- public.analytics_balance, which is unchanged) but drops its settings, so work_mem is set again below.
--   Apply: supabase db query --linked -f supabase/migrations/2026-12-08-analytics-balance-every-row.sql
--   Roll back: re-run supabase/migrations/2026-11-29-analytics-v2.sql (idempotent; it re-creates the capped body).

create or replace function analytics.balance(p_from date, p_to date, p_tz text, p_mode text, p_set text)
returns jsonb language plpgsql stable set search_path = public, pg_temp as $$
declare
  r   record;
  v_trend text;
  v_mode text := case when p_mode in ('ranked', 'unrated', 'all') then p_mode else 'ranked' end;
  v_set text := case when p_set ~ '^set[0-9]{1,3}$' then p_set else null end;
  v_today_utc date := (now() at time zone 'UTC')::date;
  v_through date := (select through from analytics.balance_rollup_state where id);
  v_d0 date;
  v_d1 date;
  v_out jsonb;
begin
  select * into r from analytics.range_of(p_from, p_to, p_tz);
  v_trend := case when r.last_day - r.first_day + 1 > 120 then 'month' else 'week' end;
  v_d0 := (r.from_ts at time zone 'UTC')::date;
  v_d1 := ((r.to_ts - interval '1 microsecond') at time zone 'UTC')::date;
  with
  ex as (select user_id from analytics.excluded_users()),
  -- Career rows (heroes, tribes, Ancients): small scalars only, so the materialized rows stay small (a whole entry, or a
  -- final board, per row is what spilled to disk on long ranges)
  lob as (
    select h.id, date_trunc(v_trend, h.created_at at time zone r.tz) as b, h.placement, h.hero_id,
      nullif(h.entry->>'dominantTribe', '') as dom, h.entry #>> '{board,ancient,id}' as anc
    from public.run_history h
    where h.created_at >= r.from_ts and h.created_at < r.to_ts and h.mode = 'lobby' and h.placement is not null
      and (v_mode = 'all' or (v_mode = 'ranked') = not (h.entry ? 'unrated'))
      and (v_set is null or coalesce(h.entry #>> '{board,setId}', v_set) = v_set) -- a row without a set stamp is kept
      and h.user_id not in (select user_id from ex)
  ),
  bal as (
    select 'hero'::text as kind, l.hero_id as item, l.b, l.placement from lob l where l.hero_id is not null
    union all select 'tribe', l.dom, l.b, l.placement from lob l where l.dom is not null
    union all select 'ancient', l.anc, l.b, l.placement from lob l where l.anc is not null
  ),
  per_b as (
    select kind, item, b, count(*) as n, round(avg(placement), 2) as avg, round(avg(case when placement <= 4 then 1.0 else 0.0 end), 4) as top4
    from bal group by kind, item, b
  ),
  per_i as (
    select kind, item, count(*) as n, round(avg(placement), 2) as avg, round(avg(case when placement <= 4 then 1.0 else 0.0 end), 4) as top4
    from bal group by kind, item
  ),
  -- EVERY hero / tribe / Ancient with a game (was: the 12 / 12 / 8 most played; owner 2026-11-30 "i cant see all heroes")
  tops as (select * from per_i),
  -- final boards: one row per run per card on it (survival-biased by construction). The board is read straight from the
  -- row and de-duplicated inside each run, so nothing wide is sorted or hashed across runs.
  fin as (
    select x.item, l.placement, x.golden
    from lob l join public.run_history h on h.id = l.id
    cross join lateral (
      select m->>'cardId' as item, bool_or(coalesce((m->>'golden')::boolean, false)) as golden
      from jsonb_array_elements(case when jsonb_typeof(h.entry #> '{board,minions}') = 'array' then h.entry #> '{board,minions}' else '[]'::jsonb end) as m
      where m->>'cardId' is not null group by 1) x
  ),
  fin_i as (select item, count(*) as n, round(avg(placement), 2) as avg, count(*) filter (where golden) as golden from fin group by item),
  -- cards + runes: rolled-up whole UTC days, plus today read live. Only small numeric columns travel through the sorts and
  -- hashes (the player keys are read once, below, and only where they are needed), so long ranges stay in memory.
  rolled as (
    select d.day, d.kind, d.item, d.taken, d.n, d.sum_place, d.sumsq, d.top4, cardinality(d.players) as np
    from analytics.balance_daily d
    where d.day between v_d0 and least(v_d1, v_today_utc - 1, v_through)
      and (v_mode = 'all' or d.mode = v_mode) and (v_set is null or d.set_id = v_set)
  ),
  live_obs as materialized (
    select o.day, o.kind, o.item, o.taken, o.pk, o.placement
    from analytics.balance_obs(greatest(r.from_ts, v_today_utc::timestamp at time zone 'UTC'), r.to_ts) o -- today only (bounded)
    where (v_mode = 'all' or o.mode = v_mode) and (v_set is null or o.set_id = v_set)
  ),
  live as (
    select o.day, o.kind, o.item, o.taken, count(*)::int as n, sum(o.placement)::bigint as sum_place, sum(o.placement * o.placement)::bigint as sumsq,
      (count(*) filter (where o.placement <= 4))::int as top4, count(distinct o.pk)::int as np
    from live_obs o group by 1, 2, 3, 4
  ),
  days as (select * from rolled union all select * from live),
  -- per item and side: the sums, and the most distinct players any one day held (10 = the rollup's cap, so already '10+')
  side as (
    select kind, item, taken, sum(n) as n, sum(sum_place) as s, sum(sumsq) as q, sum(top4) as t4, max(np) as max_day_players
    from days group by kind, item, taken
  ),
  agg as (
    select kind, item,
      sum(n) filter (where taken) as t_n, sum(s) filter (where taken) as t_s, sum(q) filter (where taken) as t_q, sum(t4) filter (where taken) as t_4,
      sum(n) filter (where not taken) as p_n, sum(s) filter (where not taken) as p_s, sum(q) filter (where not taken) as p_q
    from side group by kind, item
  ),
  -- unique players: only the sides that never reached 10 in a day need the union of their keys (a popular card is '10+'
  -- outright), so the key unnest stays small however long the range
  few as (select kind, item, taken from side where max_day_players < 10),
  pl_small as (
    select k.kind, k.item, k.taken, count(distinct k.p) as players from (
      select d.kind, d.item, d.taken, unnest(d.players) as p
        from analytics.balance_daily d join few f on f.kind = d.kind and f.item = d.item and f.taken = d.taken
        where d.day between v_d0 and least(v_d1, v_today_utc - 1, v_through)
          and (v_mode = 'all' or d.mode = v_mode) and (v_set is null or d.set_id = v_set)
      union all
      select o.kind, o.item, o.taken, o.pk from live_obs o join few f on f.kind = o.kind and f.item = o.item and f.taken = o.taken
    ) k group by 1, 2, 3
  ),
  pl as (
    select x.kind, x.item,
      max(case when x.taken then case when x.max_day_players >= 10 then 10 else coalesce(ps.players, 0) end end) as t_players,
      max(case when not x.taken then case when x.max_day_players >= 10 then 10 else coalesce(ps.players, 0) end end) as p_players
    from side x left join pl_small ps on ps.kind = x.kind and ps.item = x.item and ps.taken = x.taken
    group by 1, 2
  ),
  ser as (
    select kind, item, date_trunc(v_trend, day::timestamp) as b, sum(n) as n, sum(sum_place)::numeric / sum(n) as avg
    from days where taken group by 1, 2, 3
  ),
  ser_j as (
    select kind, item, jsonb_agg(jsonb_build_array(to_char(b, 'YYYY-MM-DD'), n, round(avg, 2)) order by b) as s from ser group by 1, 2
  ),
  stats as (
    select a.kind, a.item, coalesce(a.t_n, 0) as t_n, coalesce(a.p_n, 0) as p_n,
      a.t_s::numeric / nullif(a.t_n, 0) as t_avg, (a.t_q - a.t_s::numeric * a.t_s / nullif(a.t_n, 0)) / nullif(a.t_n - 1, 0) as t_var,
      a.t_4::numeric / nullif(a.t_n, 0) as t_top4,
      a.p_s::numeric / nullif(a.p_n, 0) as p_avg, (a.p_q - a.p_s::numeric * a.p_s / nullif(a.p_n, 0)) / nullif(a.p_n - 1, 0) as p_var,
      coalesce(pl.t_players, 0) as t_players, coalesce(pl.p_players, 0) as p_players
    from agg a left join pl on pl.kind = a.kind and pl.item = a.item
  ),
  -- the field: every lobby run in the filter (telemetry), from the same observations' run-level view
  field as (
    select count(*) as n, avg(t.placement) as avg, var_samp(t.placement) as var, avg(case when t.placement <= 4 then 1.0 else 0.0 end) as top4
    from public.run_telemetry t
    where t.created_at >= r.from_ts and t.created_at < r.to_ts and t.placement between 1 and 8
      and (t.source = 'ladder' or 'mode:lobby' = any (t.hero_offer))
      and (v_mode = 'all' or (v_mode = 'ranked') = not coalesce(t.unrated, false))
      and (v_set is null or coalesce(t.set_id, 'set1') = v_set)
      and (t.user_id is null or t.user_id not in (select user_id from ex))
  )
  select jsonb_build_object(
    'tz', r.tz, 'from', r.first_day, 'to', r.last_day, 'trendBucket', v_trend, 'mode', v_mode, 'set', v_set,
    'games', (select count(*) from lob),
    'runs', (select n from field),
    'rolledThrough', v_through,
    'rolledFrom', (select min(day) from analytics.balance_daily),
    'field', (select jsonb_build_object('n', f.n, 'avg', round(f.avg, 3), 'var', round(f.var, 3), 'top4', round(f.top4, 4)) from field f),
    'trends', coalesce((select jsonb_object_agg(k.kind, k.items) from (
        select tp.kind, jsonb_agg(jsonb_build_object('id', tp.item, 'games', tp.n, 'avgPlacement', tp.avg, 'top4Rate', tp.top4,
            'series', (select jsonb_agg(jsonb_build_object('t', to_char(pb.b, 'YYYY-MM-DD'), 'games', pb.n, 'avgPlacement', pb.avg, 'top4Rate', pb.top4) order by pb.b)
              from per_b pb where pb.kind = tp.kind and pb.item = tp.item)) order by tp.n desc, tp.item) as items
        from tops tp group by tp.kind) k), '{}'::jsonb),
    -- compact rows: [id, seen, taken, takenPlayers, takenAvg, takenVar, takenTop4, passed, passedPlayers, passedAvg, passedVar,
    --                finalN, finalAvg, finalGolden, series [[bucket start, n, avg]] for items taken in 10+ runs]
    'items', coalesce((select jsonb_object_agg(z.kind, z.rows) from (
        select s.kind, jsonb_agg(jsonb_build_array(s.item, s.t_n + s.p_n, s.t_n, s.t_players, round(s.t_avg, 3), round(s.t_var, 3), round(s.t_top4, 4),
            s.p_n, s.p_players, round(s.p_avg, 3), round(s.p_var, 3),
            coalesce(fi.n, 0), fi.avg, coalesce(fi.golden, 0),
            case when s.t_n >= 10 then sj.s end) order by s.t_n desc, s.item) as rows
        from stats s left join fin_i fi on s.kind = 'card' and fi.item = s.item left join ser_j sj on sj.kind = s.kind and sj.item = s.item
        group by s.kind) z), '{}'::jsonb)
  ) into v_out;
  return v_out;
end $$;

alter function analytics.balance(date, date, text, text, text) set work_mem = '32MB'; -- the widest read (Career + rollup)

revoke all on function analytics.balance(date, date, text, text, text) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on function analytics.balance(date, date, text, text, text) from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on function analytics.balance(date, date, text, text, text) from authenticated'; end if;
end $$;
