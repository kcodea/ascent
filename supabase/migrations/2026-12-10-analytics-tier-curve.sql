-- ANALYTICS, the SHOP TIER CURVE (owner 2026-12-10, on the Balance tab): "a graph that shows average tier upgrades by
-- round in a line graph ... average, average for wins, top 4, and bottom 4".
--
-- A new, separate read (analytics.balance is untouched). Every lobby run in the filter, from run telemetry's
-- `tier_by_wave` (index = round, value = the shop tier the player held that round; index 0 is null). Per round: how many
-- runs were still playing and their average tier, for all runs, winners (1st), the top 4 and the bottom 4.
-- `tier_by_wave` was checked against the live upgrade log (`derived.upgrades`) on 2026-12-10: 9,558 of 9,558 points agree.
--
-- A run only counts in the rounds it played, so later rounds hold fewer runs (the counts ride along; the page ends a
-- line where its sample gets thin).
--
-- The filters are the Balance field's own (analytics.balance `field`): lobby runs (ladder, or a lobby hero offer),
-- ranked / unrated / all, the set (a row without a set stamp counts as set 1), placements 1 to 8, test users excluded.
--
-- Cost: one pass over run_telemetry in the range (indexed on created_at), one small array per row, unnested (about 14
-- elements a run). Output: one short row per round (about 25 at most).
--
-- Additive and idempotent. Service-role only, like every analytics RPC.
--   Apply: supabase db query --linked -f supabase/migrations/2026-12-10-analytics-tier-curve.sql
--   Roll back: drop function if exists public.analytics_tiers(date, date, text, text, text);
--              drop function if exists analytics.tiers(date, date, text, text, text);

create or replace function analytics.tiers(p_from date, p_to date, p_tz text, p_mode text, p_set text)
returns jsonb language plpgsql stable set search_path = public, pg_temp as $$
declare
  r   record;
  v_mode text := case when p_mode in ('ranked', 'unrated', 'all') then p_mode else 'ranked' end;
  v_set text := case when p_set ~ '^set[0-9]{1,3}$' then p_set else null end;
  v_out jsonb;
begin
  select * into r from analytics.range_of(p_from, p_to, p_tz);
  with
  ex as (select user_id from analytics.excluded_users()),
  runs as materialized (
    select t.id, t.placement, t.tier_by_wave as tw
    from public.run_telemetry t
    where t.created_at >= r.from_ts and t.created_at < r.to_ts and t.placement between 1 and 8
      and (t.source = 'ladder' or 'mode:lobby' = any (t.hero_offer))
      and (v_mode = 'all' or (v_mode = 'ranked') = not coalesce(t.unrated, false))
      and (v_set is null or coalesce(t.set_id, 'set1') = v_set)
      and (t.user_id is null or t.user_id not in (select user_id from ex))
      and jsonb_typeof(t.tier_by_wave) = 'array'
  ),
  pts as (
    select x.placement, (o.ord - 1)::int as round, (o.v #>> '{}')::numeric as tier
    from runs x cross join lateral jsonb_array_elements(x.tw) with ordinality as o(v, ord)
    where jsonb_typeof(o.v) = 'number' and o.ord - 1 between 1 and 40
  ),
  by_round as (
    select round,
      count(*) as n, round(avg(tier), 3) as avg,
      count(*) filter (where placement = 1) as n_win, round(avg(tier) filter (where placement = 1), 3) as avg_win,
      count(*) filter (where placement <= 4) as n_top, round(avg(tier) filter (where placement <= 4), 3) as avg_top,
      count(*) filter (where placement >= 5) as n_bot, round(avg(tier) filter (where placement >= 5), 3) as avg_bot
    from pts group by round
  )
  select jsonb_build_object(
    'tz', r.tz, 'from', r.first_day, 'to', r.last_day, 'mode', v_mode, 'set', v_set,
    'runs', (select count(*) from runs),
    'wins', (select count(*) from runs where placement = 1),
    'top4', (select count(*) from runs where placement <= 4),
    'bottom4', (select count(*) from runs where placement >= 5),
    -- compact rows: [round, runs, avgTier, winRuns, winAvg, top4Runs, top4Avg, bottom4Runs, bottom4Avg]
    'rounds', coalesce((select jsonb_agg(jsonb_build_array(b.round, b.n, b.avg, b.n_win, b.avg_win, b.n_top, b.avg_top, b.n_bot, b.avg_bot) order by b.round)
        from by_round b), '[]'::jsonb)
  ) into v_out;
  return v_out;
end $$;

revoke all on function analytics.tiers(date, date, text, text, text) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on function analytics.tiers(date, date, text, text, text) from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on function analytics.tiers(date, date, text, text, text) from authenticated'; end if;
end $$;

create or replace function public.analytics_tiers(p_from date default null, p_to date default null, p_tz text default 'UTC',
  p_mode text default 'ranked', p_set text default null)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$ select analytics.tiers(p_from, p_to, p_tz, p_mode, p_set) $$;

revoke all on function public.analytics_tiers(date, date, text, text, text) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on function public.analytics_tiers(date, date, text, text, text) from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on function public.analytics_tiers(date, date, text, text, text) from authenticated'; end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then execute 'grant execute on function public.analytics_tiers(date, date, text, text, text) to service_role'; end if;
end $$;
