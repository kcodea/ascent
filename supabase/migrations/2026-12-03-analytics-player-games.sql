-- ANALYTICS, the player panel (owner 2026-11-29): "when I click a player I want to see a graph of their games with placements
-- over whatever duration I have selected, and their average placement for that timeframe as well, and net mmr gain/loss".
--
-- Re-creates analytics.player (supabase/migrations/2026-12-01-analytics-players-fun.sql) with two more keys:
--   games  every 8-seat game in the range (Ranked, Unrated lobby, Practice), oldest first: { at, mode, placement }. At most the
--          400 most recent, so a long range stays a small document.
--   mmr    { games, net }: settled solo Ranked games in the range and the sum of their MMR change.
-- The average place was already there (totals.avgPlace, 8-seat games). Nothing else changes.
--
-- Additive and idempotent. `create or replace` keeps the function's grants (none: only its owner calls it, through
-- public.analytics_player) but drops its settings, so work_mem is set again below.
--   Apply: supabase db query --linked -f supabase/migrations/2026-12-03-analytics-player-games.sql
--   Roll back: re-run supabase/migrations/2026-12-01-analytics-players-fun.sql (it re-creates the older body).

create or replace function analytics.player(p_user uuid, p_from date, p_to date, p_tz text)
returns jsonb language plpgsql stable set search_path = public, pg_temp as $$
declare
  r   record;
  v_season int := analytics.season_now();
  v_out jsonb;
begin
  if p_user is null or exists (select 1 from analytics.excluded_users() e where e.user_id = p_user) then
    return jsonb_build_object('found', false);
  end if;
  select * into r from analytics.range_of(p_from, p_to, p_tz);
  with
  g as (select * from analytics.timed_games(r.from_ts, r.to_ts, p_user)),
  car as (select * from analytics.career_rows(r.from_ts, r.to_ts, p_user)),
  fun as (select f.*, analytics.fun_when(p_user, f.key, f.best, r.from_ts, r.to_ts) as best_at
          from analytics.fun_agg(r.from_ts, r.to_ts, p_user) f where coalesce(f.best, 0) > 0)
  select jsonb_build_object(
    'found', true, 'tz', r.tz, 'from', r.first_day, 'to', r.last_day, 'bucket', r.bucket,
    'id', p_user, 'name', pf.author, 'tag', pf.discriminator, 'level', pf.account_level,
    'division', case when v_season is not null and pf.rank_season = v_season then pf.rank_division end,
    -- the first finished game ever, any mode (scalar columns only, so no entry is opened)
    'firstAt', least(
      (select min(h.created_at) from public.run_history h where h.user_id = p_user),
      (select min(p.created_at) from public.practice_games p where p.user_id = p_user),
      (select min(m.completed_at) from public.versus_matches m where m.phase = 'complete' and (m.p1_user = p_user or m.p2_user = p_user)),
      (select min(g.completed_at) from public.versus_group_matches g join public.versus_group_seats s on s.match_id = g.id
        where s.user_id = p_user and g.phase = 'complete' and not coalesce(g.dev_forced, false)),
      (select min(t.settled_at) from public.progression_results t where t.user_id = p_user and t.mode = 'tutorial')),
    'presence', (select jsonb_build_object('status', case when pp.status <> 'offline' and pp.updated_at > now() - interval '5 minutes' then pp.status else 'offline' end,
        'mode', pp.mode, 'seen', pp.updated_at, 'game', case when jsonb_typeof(pp.game) = 'object' and pp.updated_at > now() - interval '5 minutes' then pp.game end)
      from public.player_presence pp where pp.user_id = p_user),
    'totals', (select jsonb_build_object('games', count(*), 'timed', count(active_ms), 'ms', coalesce(sum(active_ms), 0),
        'best', min(placement) filter (where seats = 8), 'avgPlace', round(avg(placement) filter (where seats = 8), 2),
        'firsts', count(*) filter (where placement = 1 and seats = 8), 'top4', count(*) filter (where placement <= 4 and seats = 8),
        'lastAt', max(at)) from g),
    'series', coalesce((select jsonb_agg(jsonb_build_object('t', to_char(s.b, 'YYYY-MM-DD"T"HH24:MI'), 'games', coalesce(x.n, 0), 'ms', coalesce(x.ms, 0)) order by s.b)
      from analytics.buckets(r.first_day, r.last_day, r.today, r.tz, r.bucket) s
      left join (select date_trunc(r.bucket, g.at at time zone r.tz) as b, count(*) as n, sum(g.active_ms) as ms from g group by 1) x on x.b = s.b), '[]'::jsonb),
    'modes', coalesce((select jsonb_agg(jsonb_build_object('mode', m.mode, 'games', m.n, 'timed', m.timed, 'ms', m.ms, 'best', m.best, 'avgPlace', m.avg) order by m.n desc)
      from (select mode, count(*) as n, count(active_ms) as timed, coalesce(sum(active_ms), 0) as ms, min(placement) as best, round(avg(placement), 2) as avg
            from g group by mode) m), '[]'::jsonb),
    'heroes', coalesce((select jsonb_agg(jsonb_build_object('heroId', h.hero_id, 'games', h.n, 'avgPlace', h.avg, 'firsts', h.f) order by h.n desc, h.hero_id)
      from (select hero_id, count(*) as n, round(avg(placement) filter (where seats = 8), 2) as avg, count(*) filter (where placement = 1 and seats = 8) as f
            from g where hero_id is not null group by hero_id order by 2 desc, 1 limit 6) h), '[]'::jsonb),
    'tribes', coalesce((select jsonb_agg(jsonb_build_object('tribe', t.tribe, 'games', t.n, 'avgPlace', t.avg) order by t.n desc, t.tribe)
      from (select tribe, count(*) as n, round(avg(placement), 2) as avg from g where tribe is not null group by tribe order by 2 desc, 1 limit 5) t), '[]'::jsonb),
    'fun', coalesce((select jsonb_object_agg(f.key, jsonb_build_object('agg', f.agg, 'total', f.total, 'best', f.best,
        'since', f.since, 'bestAt', f.best_at)) from fun f), '{}'::jsonb),
    'records', jsonb_build_object(
      'biggest', (select jsonb_build_object('cardId', c.big_card, 'attack', c.big_atk, 'health', c.big_hp, 'golden', c.big_golden, 'at', c.at, 'heroId', c.hero_id, 'mode', c.mode)
        from car c where c.big_card is not null order by coalesce(c.big_atk, 0) + coalesce(c.big_hp, 0) desc, c.at limit 1),
      'peak', (select jsonb_build_object('cardId', c.peak_card, 'attack', c.peak_atk, 'health', c.peak_hp, 'golden', c.peak_golden, 'wave', c.peak_wave, 'at', c.at, 'heroId', c.hero_id)
        from car c where c.peak_card is not null order by coalesce(c.peak_atk, 0) + coalesce(c.peak_hp, 0) desc, c.at limit 1),
      'longest', (select jsonb_build_object('ms', c.ms, 'at', c.at, 'heroId', c.hero_id, 'mode', c.mode) from car c where c.ms is not null order by c.ms desc, c.at limit 1),
      'rounds', (select jsonb_build_object('wave', c.wave, 'at', c.at, 'heroId', c.hero_id, 'mode', c.mode) from car c where c.wave is not null order by c.wave desc, c.at limit 1),
      'mvp', (select jsonb_build_object('name', c.mvp_name, 'damage', c.mvp_damage, 'at', c.at, 'heroId', c.hero_id) from car c where c.mvp_damage is not null order by c.mvp_damage desc, c.at limit 1)),
    -- THE PLACEMENT CHART (2026-11-29): every 8-seat game in the range, oldest first, capped at the 400 most recent.
    'games', coalesce((select jsonb_agg(jsonb_build_object('at', x.at, 'mode', x.mode, 'placement', x.placement) order by x.at)
      from (select * from g where seats = 8 and placement is not null order by at desc limit 400) x), '[]'::jsonb),
    -- NET MMR in the range: the sum of what each settled Ranked game moved (rank_results.applied_delta). Solo Ranked only.
    'mmr', (select jsonb_build_object('games', count(*), 'net', coalesce(sum(rr.applied_delta), 0))
      from public.rank_results rr where rr.user_id = p_user and rr.created_at >= r.from_ts and rr.created_at < r.to_ts),
    'recent', coalesce((select jsonb_agg(jsonb_build_object('at', x.at, 'mode', x.mode, 'heroId', x.hero_id, 'placement', x.placement, 'seats', x.seats, 'ms', x.active_ms) order by x.at desc)
      from (select * from g order by at desc limit 12) x), '[]'::jsonb)
  ) into v_out
  from (select 1) one left join public.profiles pf on pf.user_id = p_user;
  return v_out;
end $$;

alter function analytics.player(uuid, date, date, text) set work_mem = '16MB';
revoke all on function analytics.player(uuid, date, date, text) from public;
