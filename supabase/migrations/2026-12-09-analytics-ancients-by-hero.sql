-- ANALYTICS, Ancient selections PER HERO (owner 2026-12-01, on the Balance tab's Ancients view): "i need to see the
-- ancient selections per hero as well. this data is good but i need the deeper analysis".
--
-- A new, separate read (the big analytics.balance is untouched): every lobby run in the filter that reached the
-- Ancient awakening, from run telemetry. Per hero (the hero whose pairing the Ancient was, else the run's hero) and per
-- Ancient: how often it was OFFERED (the three ids of the awakening offer, recorded in `derived.ancientOffer` since
-- 2026-11-19, R-TELEMETRY-ANCIENT-01), how often it was TAKEN when offered, and the runs that PICKED it (a pick is also
-- read from rows that predate the offer record): runs, distinct players, average place, Top 4 rate. Plus per hero the
-- same over every run with a pick, so the page can read an Ancient against that hero's own average.
--
-- The filters are the Balance field's own (analytics.balance `field`): lobby runs (ladder, or a lobby hero offer),
-- ranked / unrated / all, the set (a row without a set stamp counts as set 1), placements 1 to 8, test users excluded.
--
-- Cost: one pass over run_telemetry in the range (indexed on created_at), a few small columns per row, and a lateral
-- unnest of the three offered ids. Output: a few hundred short rows at most (heroes x 6 Ancients).
--
-- Additive and idempotent. Service-role only, like every analytics RPC.
--   Apply: supabase db query --linked -f supabase/migrations/2026-12-09-analytics-ancients-by-hero.sql
--   Roll back: drop function if exists public.analytics_ancients(date, date, text, text, text);
--              drop function if exists analytics.ancients(date, date, text, text, text);

create or replace function analytics.ancients(p_from date, p_to date, p_tz text, p_mode text, p_set text)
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
    select t.user_id, coalesce(nullif(t.derived #>> '{ancient,heroId}', ''), t.hero_id) as hero, t.placement,
      nullif(t.derived #>> '{ancient,id}', '') as pick,
      case when jsonb_typeof(t.derived -> 'ancientOffer') = 'array' then t.derived -> 'ancientOffer' end as offer
    from public.run_telemetry t
    where t.created_at >= r.from_ts and t.created_at < r.to_ts and t.placement between 1 and 8
      and (t.source = 'ladder' or 'mode:lobby' = any (t.hero_offer))
      and (v_mode = 'all' or (v_mode = 'ranked') = not coalesce(t.unrated, false))
      and (v_set is null or coalesce(t.set_id, 'set1') = v_set)
      and (t.user_id is null or t.user_id not in (select user_id from ex))
      and (nullif(t.derived #>> '{ancient,id}', '') is not null or jsonb_typeof(t.derived -> 'ancientOffer') = 'array')
  ),
  offers as (
    select x.hero, o.anc, x.pick = o.anc as took
    from runs x cross join lateral (select distinct e as anc from jsonb_array_elements_text(x.offer) as e) o
    where x.offer is not null
  ),
  offered as (select hero, anc, count(*) as offered, count(*) filter (where took) as took from offers group by 1, 2),
  picks as (
    select hero, pick as anc, count(*) as n, count(distinct user_id) as players, round(avg(placement), 3) as avg,
      round(avg(case when placement <= 4 then 1.0 else 0.0 end), 4) as top4
    from runs where pick is not null group by 1, 2
  ),
  heroes as (
    select hero, count(*) as n, count(distinct user_id) as players, count(*) filter (where offer is not null) as offers,
      count(*) filter (where pick is not null) as picked,
      round(avg(placement) filter (where pick is not null), 3) as avg,
      round(avg(case when placement <= 4 then 1.0 else 0.0 end) filter (where pick is not null), 4) as top4
    from runs group by 1
  ),
  pairs as (
    select coalesce(p.hero, o.hero) as hero, coalesce(p.anc, o.anc) as anc, coalesce(o.offered, 0) as offered,
      coalesce(o.took, 0) as took, coalesce(p.n, 0) as n, coalesce(p.players, 0) as players, p.avg, p.top4
    from picks p full join offered o on o.hero = p.hero and o.anc = p.anc
  )
  select jsonb_build_object(
    'tz', r.tz, 'from', r.first_day, 'to', r.last_day, 'mode', v_mode, 'set', v_set,
    'runs', (select count(*) from runs),
    'withOffer', (select count(*) from runs where offer is not null),
    'withPick', (select count(*) from runs where pick is not null),
    -- per hero: runs that reached the awakening, players, the average place and Top 4 over its runs with a pick
    'heroes', coalesce((select jsonb_agg(jsonb_build_object('id', h.hero, 'runs', h.n, 'offers', h.offers, 'players', h.players,
        'picked', h.picked, 'avg', h.avg, 'top4', h.top4) order by h.n desc, h.hero) from heroes h where h.hero is not null), '[]'::jsonb),
    -- compact rows: [hero, ancient, offered, takenWhenOffered, pickedRuns, pickedPlayers, pickedAvg, pickedTop4]
    'pairs', coalesce((select jsonb_agg(jsonb_build_array(x.hero, x.anc, x.offered, x.took, x.n, x.players, x.avg, x.top4) order by x.hero, x.anc)
        from pairs x where x.hero is not null and x.anc is not null), '[]'::jsonb)
  ) into v_out;
  return v_out;
end $$;

revoke all on function analytics.ancients(date, date, text, text, text) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on function analytics.ancients(date, date, text, text, text) from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on function analytics.ancients(date, date, text, text, text) from authenticated'; end if;
end $$;

create or replace function public.analytics_ancients(p_from date default null, p_to date default null, p_tz text default 'UTC',
  p_mode text default 'ranked', p_set text default null)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$ select analytics.ancients(p_from, p_to, p_tz, p_mode, p_set) $$;

revoke all on function public.analytics_ancients(date, date, text, text, text) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on function public.analytics_ancients(date, date, text, text, text) from anon'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then execute 'revoke all on function public.analytics_ancients(date, date, text, text, text) from authenticated'; end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then execute 'grant execute on function public.analytics_ancients(date, date, text, text, text) to service_role'; end if;
end $$;
