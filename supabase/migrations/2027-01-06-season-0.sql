-- SEASON 0, PRE ALPHA (owner 2026-12-14): the ladder resets when Cascades goes live.
-- "we're going to reset mmr with cascades going live, as well. and we'll name this Season 0 - Pre Alpha"
--
-- What this file does:
--   1. `public.rank_season()` is now the ONE place the database keeps the live ladder season. It returns 4. (The
--      number is the internal counter: 1 = course ratings, 2 = the numeric lobby ladder, 3 = medals and the MMR
--      ladder. Players see the NAME, "Season 0 - Pre Alpha", which lives in the client.) The next season is a
--      one-line change here plus RANK_SEASON in packages/sim/src/rank.ts and supabase/functions/_shared/lobbyRating.ts.
--   2. The six functions that carried a literal `3` now read `rank_season()`. Nothing else in them changed; each is
--      the newest definition in the repo, verbatim (seasonZero.db.test.ts compares them line for line).
--        settle_rank, settle_duos_rank     a profile or team from another season starts fresh at Bronze I, 0 MMR,
--                                          and a request that names another season is refused (unsupported_season),
--                                          so a build from before the reset cannot move anybody's Season 0 rank.
--        duos_leaderboard, duos_teams_of,
--        live_dir_meta, versus_cf_ranked   a team's rank is read for the live season only.
--   3. `public.rank_season_archive` keeps every standing a season ended on, and
--      `public.archive_rank_season(p_season)` fills it and zeroes the solo rows. It runs ONCE at go-live, by hand
--      (docs/rank-season-runbook.md, "Season 0"). Nothing in this file calls it.
--
-- Order at go-live: this file, then the submit-rating + versus-resolve functions and the Versus worker, then
-- `select public.archive_rank_season(3);`. Idempotent: every statement can be run again.

create or replace function public.rank_season()
returns int
language sql
immutable
as $$ select 4 $$;
revoke all on function public.rank_season() from public;
grant execute on function public.rank_season() to anon, authenticated, service_role;

-- settle_rank: 2026-12-25-mmr-table-retune.sql verbatim, the season read from rank_season() (1 place).
create or replace function public.settle_rank(
  p_user uuid, p_run_id text, p_placement int, p_season int, p_rules_version int, p_seed bigint default null,
  p_seat_keys text[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  -- THE RULES (mirror of RANK_RULES / _shared/lobbyRating.ts — change all three together)
  c_season          constant int := public.rank_season();
  c_rules           constant int := 2;
  c_cap             constant int := 250;
  c_top             constant int := 23;
  c_per_medal       constant int := 4;
  -- [medal][placement]: Bronze, Silver, Gold, Platinum, Diamond, Ascendant × 1st … 8th
  c_awards          constant int[] := array[
    [100, 50, 25, 15, -9, -24, -42, -60],
    [90, 45, 23, 14, -11, -28, -49, -70],
    [80, 40, 20, 12, -12, -32, -56, -80],
    [70, 35, 18, 11, -14, -36, -63, -90],
    [60, 30, 15, 9, -15, -40, -70, -100],
    [50, 25, 13, 3, -24, -56, -90, -110]];
  c_rate_max        constant int := 20;
  c_rate_window     constant interval := interval '10 minutes';
  -- LOBBY STRENGTH (mirror of packages/sim/src/lobbyStrength.ts) — recorded on the result, never awarded (2026-11-28)
  c_prior_wins      constant int := 10;
  c_prior_fights    constant int := 20;
  c_bot_rate        constant float8 := 0.25;
  c_tier_even       constant int := 35;
  c_tier_hard       constant int := 55;
  c_tier_brutal     constant int := 70;

  prof       public.profiles%rowtype;
  prev       public.rank_results%rowtype;
  v_base     int;
  v_mmr      int;
  d0 int; p0 int; d1 int; p1 int; hd int; hp int;
  v_applied  int;
  v_capped   int;
  v_recent   int;
  v_strength int := null;
  v_tier     text := null;
begin
  -- 1. validate
  if p_placement is null or p_placement < 1 or p_placement > 8 then raise exception 'bad_placement'; end if;
  if p_run_id is null or length(p_run_id) < 1 or length(p_run_id) > 128 then raise exception 'bad_run_id'; end if;
  if p_season is distinct from c_season then raise exception 'unsupported_season'; end if;
  if p_rules_version is distinct from c_rules then raise exception 'unsupported_rules'; end if;

  -- 2. ensure the row exists, then LOCK it (every entry point takes this lock first)
  insert into public.profiles (user_id, rating) values (p_user, 0) on conflict (user_id) do nothing;
  select * into prof from public.profiles where user_id = p_user for update;

  -- 3. ledger check UNDER the lock: a duplicate returns the ORIGINAL result + today's profile, awards nothing
  select * into prev from public.rank_results where user_id = p_user and run_id = p_run_id;
  if found then
    return jsonb_build_object('status', 'deduped', 'result', public.rank_result_json(prev), 'profile', public.rank_profile_json(prof));
  end if;

  -- 4. rate limit — a raise rolls the transaction back, so a refused request leaves no ledger row
  select count(*) into v_recent from public.rank_results
    where user_id = p_user and created_at >= now() - c_rate_window;
  if v_recent >= c_rate_max then raise exception 'rate_limited'; end if;

  -- 5. LOBBY STRENGTH from the fight ledger, the field GOING IN (this lobby's own fights excluded). Recorded only.
  if p_seat_keys is not null and cardinality(p_seat_keys) > 0 then
    select round((100 * avg(
             case when k like 'bot:%' then c_bot_rate
                  else (least(coalesce(r.fights, 0), greatest(0, coalesce(r.wins, 0))) + c_prior_wins)::float8
                       / (greatest(0, coalesce(r.fights, 0)) + c_prior_fights)
             end))::numeric)::int
      into v_strength
      from unnest(p_seat_keys) as k
      left join lateral (
        select count(*)::int as fights,
               coalesce(sum(case when (x.run_a = k and x.outcome = 'a') or (x.run_b = k and x.outcome = 'b') then 1 else 0 end), 0)::int as wins
          from public.lobby_fights x
         where (x.run_a = k or x.run_b = k)
           and (p_seed is null or x.lobby_seed <> p_seed)
      ) r on true;
    v_strength := least(100, greatest(0, v_strength));
    v_tier := case when v_strength >= c_tier_brutal then 'Brutal'
                   when v_strength >= c_tier_hard then 'Hard'
                   when v_strength >= c_tier_even then 'Even'
                   else 'Easy' end;
  end if;

  -- 6. resolve from the LOCKED profile. A profile from another season (or never ranked) starts fresh.
  if prof.rank_season is distinct from c_season then
    d0 := 0; p0 := 0; hd := 0; hp := 0;
  else
    d0 := prof.rank_division; p0 := prof.rank_points;
    hd := prof.rank_highest_division; hp := prof.rank_highest_points;
  end if;

  v_base := c_awards[least(d0 / c_per_medal, 5) + 1][p_placement];   -- the table of the medal the game STARTED in
  v_mmr := greatest(0, c_cap * d0 + p0 + v_base);                    -- the only floor: 0 at Bronze I
  d1 := least(c_top, v_mmr / c_cap);                                 -- no gates, no padding: the line moves the division
  p1 := v_mmr - c_cap * d1;                                          -- Ascendant IV absorbs everything above its line

  v_applied := (c_cap * d1 + p1) - (c_cap * d0 + p0);
  v_capped := greatest(0, abs(v_base) - abs(v_applied));
  if d1 > hd or (d1 = hd and p1 > hp) then hd := d1; hp := p1; end if;

  -- 7. write profile + revision + the immutable result in this same transaction
  update public.profiles set
    rank_season = c_season, rank_rules_version = c_rules,
    rank_division = d1, rank_points = p1, rank_demotion_ready = false,
    rank_highest_division = hd, rank_highest_points = hp,
    rank_revision = prof.rank_revision + 1,
    rating = c_cap * d1 + p1,
    updated_at = now()
  where user_id = p_user;

  insert into public.rank_results (
    user_id, run_id, seed, season, rules_version, placement,
    revision_before, revision_after,
    division_before, points_before, demotion_ready_before, division_after, points_after, demotion_ready_after,
    highest_division_after, highest_points_after,
    base_delta, applied_delta, capped_points,
    was_promotion_game, promotion_kind, required_finish, promotion_unlocked, promoted,
    was_demotion_game, demotion_unlocked, demoted,
    lobby_strength, strength_bonus
  ) values (
    p_user, p_run_id, p_seed, c_season, c_rules, p_placement,
    prof.rank_revision, prof.rank_revision + 1,
    d0, p0, false, d1, p1, false,
    hd, hp,
    v_base, v_applied, v_capped,
    false, null, null, false, d1 > d0,
    false, false, d1 < d0,
    v_strength, 0
  ) returning * into prev;

  -- 8. best-effort: stamp the confirmed result onto the matching career row (a miss is harmless, the ledger is the
  --    truth). The lobby strength is stamped too, but only when the client's own stamp is missing.
  if p_seed is not null then
    update public.run_history
      set entry = entry || jsonb_build_object(
        'rank', public.rank_result_json(prev),
        'ratingBefore', c_cap * d0 + p0, 'ratingAfter', c_cap * d1 + p1, 'ratingDelta', v_applied
      ) || case when v_strength is not null and not (entry ? 'lobbyStrength')
                then jsonb_build_object('lobbyStrength', jsonb_build_object('value', v_strength, 'tier', v_tier, 'inputs', '[]'::jsonb))
                else '{}'::jsonb end
      where user_id = p_user and mode = 'lobby' and placement = p_placement and entry->>'seed' = p_seed::text
        and not (entry ? 'rank');
  end if;

  select * into prof from public.profiles where user_id = p_user;
  return jsonb_build_object('status', 'ok', 'result', public.rank_result_json(prev), 'profile', public.rank_profile_json(prof));
end;
$$;

-- settle_duos_rank: 2026-12-25-mmr-table-retune.sql verbatim, the season read from rank_season() (1 place).
create or replace function public.settle_duos_rank(p_team uuid, p_match uuid, p_placement int)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c_season          constant int := public.rank_season();
  c_rules           constant int := 2;
  c_cap             constant int := 250;
  c_top             constant int := 23;
  c_per_medal       constant int := 4;
  -- [medal][placement]: Bronze … Ascendant × 1st … 4th
  c_awards          constant int[] := array[
    [75, 20, -17, -51],
    [68, 19, -20, -60],
    [60, 16, -22, -68],
    [53, 15, -25, -77],
    [45, 12, -28, -85],
    [38, 8, -40, -100]];
  rk   public.duos_team_ranks%rowtype;
  prev public.duos_rank_results%rowtype;
  v_base int; v_mmr int;
  d0 int; p0 int; d1 int; p1 int; hd int; hp int;
  v_applied int; v_capped int;
begin
  if p_placement is null or p_placement < 1 or p_placement > 4 then raise exception 'bad_placement'; end if;
  insert into public.duos_team_ranks (team_id) values (p_team) on conflict (team_id) do nothing;
  select * into rk from public.duos_team_ranks where team_id = p_team for update;
  select * into prev from public.duos_rank_results where team_id = p_team and match_id = p_match;
  if found then return jsonb_build_object('status', 'deduped', 'result', public.duos_rank_result_json(prev)); end if;

  if rk.season is distinct from c_season then
    d0 := 0; p0 := 0; hd := 0; hp := 0;
  else
    d0 := rk.division; p0 := rk.points; hd := rk.highest_division; hp := rk.highest_points;
  end if;
  v_base := c_awards[least(d0 / c_per_medal, 5) + 1][p_placement];
  v_mmr := greatest(0, c_cap * d0 + p0 + v_base);
  d1 := least(c_top, v_mmr / c_cap);
  p1 := v_mmr - c_cap * d1;

  v_applied := (c_cap * d1 + p1) - (c_cap * d0 + p0);
  v_capped := greatest(0, abs(v_base) - abs(v_applied));
  if d1 > hd or (d1 = hd and p1 > hp) then hd := d1; hp := p1; end if;

  update public.duos_team_ranks set season = c_season, rules_version = c_rules, division = d1, points = p1,
    demotion_ready = false, highest_division = hd, highest_points = hp, revision = rk.revision + 1, updated_at = now()
    where team_id = p_team;
  insert into public.duos_rank_results (
    team_id, match_id, season, rules_version, placement, revision_before, revision_after,
    division_before, points_before, demotion_ready_before, division_after, points_after, demotion_ready_after,
    highest_division_after, highest_points_after, base_delta, applied_delta, capped_points,
    was_promotion_game, promotion_kind, required_finish, promotion_unlocked, promoted,
    was_demotion_game, demotion_unlocked, demoted
  ) values (
    p_team, p_match, c_season, c_rules, p_placement, rk.revision, rk.revision + 1,
    d0, p0, false, d1, p1, false, hd, hp, v_base, v_applied, v_capped,
    false, null, null, false, d1 > d0,
    false, false, d1 < d0
  ) returning * into prev;
  return jsonb_build_object('status', 'ok', 'result', public.duos_rank_result_json(prev));
end;
$$;

-- duos_leaderboard: 2026-12-20-duos-leaderboard-real-players.sql verbatim, the season read from rank_season() (1 place).
create or replace function public.duos_leaderboard(p_limit int default 50, p_offset int default 0)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(j order by (j->>'division')::int desc, (j->>'points')::int desc, j->>'teamId'), '[]'::jsonb) from (
    select jsonb_build_object(
      'teamId', t.id, 'name', t.name, 'division', k.division, 'points', k.points, 'demotionReady', k.demotion_ready,
      'games', (select count(*) from public.duos_rank_results x where x.team_id = t.id and x.season = k.season),
      'players', jsonb_build_array(
        jsonb_build_object('userId', lo.user_id, 'name', lo.author, 'discriminator', lo.discriminator, 'hero', lo.favorite_hero, 'avatar', lo.avatar),
        jsonb_build_object('userId', hi.user_id, 'name', hi.author, 'discriminator', hi.discriminator, 'hero', hi.favorite_hero, 'avatar', hi.avatar))
    ) as j
    from public.duos_team_ranks k
    join public.duos_teams t on t.id = k.team_id
    join public.profiles lo on lo.user_id = t.user_lo
    join public.profiles hi on hi.user_id = t.user_hi
    where k.season = public.rank_season() and k.revision > 0
      and not exists (select 1 from analytics.excluded_users() e where e.user_id in (t.user_lo, t.user_hi))
    order by k.division desc, k.points desc, t.id
    limit least(greatest(coalesce(p_limit, 50), 1), 100) offset greatest(coalesce(p_offset, 0), 0)
  ) q;
$$;

-- duos_teams_of: 2026-11-01-ranked-duos-party.sql verbatim, the season read from rank_season() (2 places).
create or replace function public.duos_teams_of(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'teamId', t.id, 'name', t.name,
      'partner', (select jsonb_build_object('userId', p.user_id, 'name', p.author, 'discriminator', p.discriminator, 'hero', p.favorite_hero)
         from public.profiles p where p.user_id = case when t.user_lo = p_user then t.user_hi else t.user_lo end),
      'division', coalesce(k.division, 0), 'points', coalesce(k.points, 0),
      'games', (select count(*) from public.duos_rank_results x where x.team_id = t.id and x.season = public.rank_season()))
    order by coalesce(k.division, 0) desc, coalesce(k.points, 0) desc), '[]'::jsonb)
  from public.duos_teams t
  left join public.duos_team_ranks k on k.team_id = t.id and k.season = public.rank_season()
  where p_user in (t.user_lo, t.user_hi)
    and exists (select 1 from public.duos_rank_results x where x.team_id = t.id);
$$;

-- live_dir_meta: 2026-12-02-mmr-ladder-duos.sql verbatim, the season read from rank_season() (1 place).
create or replace function public.live_dir_meta(p_key text, p_users uuid[], p_teams uuid[])
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if p_key is null or not exists (select 1 from public.versus_cf_writer_keys
      where key_hash = encode(extensions.digest(p_key, 'sha256'), 'hex')) then
    raise exception 'not_authorized';
  end if;
  if coalesce(array_length(p_users, 1), 0) > 50 or coalesce(array_length(p_teams, 1), 0) > 50 then raise exception 'too_many'; end if;
  return jsonb_build_object(
    'users', coalesce((select jsonb_object_agg(p.user_id::text, jsonb_build_object(
        'division', coalesce(p.rank_division, 0), 'points', coalesce(p.rank_points, 0), 'rating', coalesce(p.rating, 0)))
      from public.profiles p where p.user_id = any(coalesce(p_users, '{}'::uuid[]))), '{}'::jsonb),
    'teams', coalesce((select jsonb_object_agg(t.id::text, jsonb_build_object(
        'name', t.name, 'division', coalesce(k.division, 0), 'points', coalesce(k.points, 0),
        'rating', 250 * coalesce(k.division, 0) + coalesce(k.points, 0)))
      from public.duos_teams t left join public.duos_team_ranks k on k.team_id = t.id and k.season = public.rank_season()
      where t.id = any(coalesce(p_teams, '{}'::uuid[]))), '{}'::jsonb)
  );
end;
$$;

-- versus_cf_ranked: 2026-11-07-versus-cf-ranked.sql verbatim, the season read from rank_season() (1 place).
create or replace function public.versus_cf_ranked(p_key text, p_kind text, p_args jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_team uuid;
  v_out jsonb;
begin
  if p_key is null or not exists (select 1 from public.versus_cf_writer_keys
      where key_hash = encode(extensions.digest(p_key, 'sha256'), 'hex')) then
    raise exception 'not_authorized';
  end if;
  if p_kind = 'team' then
    v_team := public.duos__ensure_team((p_args->>'a')::uuid, (p_args->>'b')::uuid);
    return jsonb_build_object('teamId', v_team,
      'name', (select d.name from public.duos_teams d where d.id = v_team),
      'division', coalesce((select r.division from public.duos_team_ranks r where r.team_id = v_team and r.season = public.rank_season()), 0));
  elsif p_kind = 'solo_sample' then
    select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) into v_out from public.pool_runs_sample(
      p_limit => (p_args->>'p_limit')::int, p_set => p_args->>'p_set', p_seed => p_args->>'p_seed',
      p_strength_cap => (p_args->>'p_strength_cap')::numeric) x;
    return v_out;
  elsif p_kind = 'duo_sample' then
    with rows as (select * from public.duo_runs_sample((p_args->>'p_limit')::int, p_args->>'p_set', p_args->>'p_seed'))
    select jsonb_build_object(
      'rows', coalesce((select jsonb_agg(to_jsonb(r)) from rows r), '[]'::jsonb),
      'names', coalesce((select jsonb_object_agg(r.id, d.name) from rows r join public.duo_runs dr on dr.id = r.id
        join public.duos_teams d on d.id = dr.team_id where d.name is not null), '{}'::jsonb)) into v_out;
    return v_out;
  end if;
  raise exception 'bad_kind';
end;
$$;

-- ── The archive ────────────────────────────────────────────────────────────────────────────────────────────
-- One row per player ('solo', subject = user id) or Ranked Duos team ('duos', subject = team id) per season: the
-- standing that season ended on. Written only by archive_rank_season; no client role can read or write it.
create table if not exists public.rank_season_archive (
  kind              text not null check (kind in ('solo', 'duos')),
  season            int  not null,
  subject_id        uuid not null,
  rules_version     int  not null,
  division          int  not null,
  points            int  not null,
  highest_division  int  not null,
  highest_points    int  not null,
  rating            int,
  revision          int  not null,
  archived_at       timestamptz not null default now(),
  primary key (kind, season, subject_id)
);
alter table public.rank_season_archive enable row level security;
revoke all on public.rank_season_archive from public, anon, authenticated;

-- Close a season: copy every standing of `p_season` into the archive, then zero the solo rows that were copied.
--   * Only a season that is OVER can be closed (p_season < rank_season()), so this can never wipe the live ladder.
--   * A solo row keeps `rank_season = p_season` after it is zeroed. That stamp is what "has not played this season
--     yet" means: settle_rank starts such a profile fresh and stamps the live season on its first game, and the
--     Leaderboard lists only profiles stamped with the live season.
--   * `rank_revision + 1` makes every client adopt the zeroed row over its saved copy (a client ignores a server
--     profile whose revision is older than its own).
--   * A Ranked Duos row is copied and left as it is: every reader asks for the live season, and settle_duos_rank
--     starts a team from another season fresh.
--   * Run twice, the second run changes nothing: a row already in the archive is neither copied nor bumped again.
create or replace function public.archive_rank_season(p_season int)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_solo int := 0;
  v_duos int := 0;
begin
  if p_season is null or p_season >= public.rank_season() then raise exception 'season_not_over'; end if;

  with copied as (
    insert into public.rank_season_archive (kind, season, subject_id, rules_version, division, points,
                                            highest_division, highest_points, rating, revision)
    select 'solo', p.rank_season, p.user_id, p.rank_rules_version, p.rank_division, p.rank_points,
           p.rank_highest_division, p.rank_highest_points, p.rating, p.rank_revision
      from public.profiles p
     where p.rank_season = p_season
    on conflict (kind, season, subject_id) do nothing
    returning subject_id
  ), zeroed as (
    update public.profiles p set
      rank_division = 0, rank_points = 0, rank_demotion_ready = false,
      rank_highest_division = 0, rank_highest_points = 0,
      rank_revision = p.rank_revision + 1, rating = 0, updated_at = now()
     where p.user_id in (select subject_id from copied)
    returning 1
  )
  select count(*) into v_solo from zeroed;

  with copied as (
    insert into public.rank_season_archive (kind, season, subject_id, rules_version, division, points,
                                            highest_division, highest_points, rating, revision)
    select 'duos', k.season, k.team_id, k.rules_version, k.division, k.points,
           k.highest_division, k.highest_points, null, k.revision
      from public.duos_team_ranks k
     where k.season = p_season
    on conflict (kind, season, subject_id) do nothing
    returning 1
  )
  select count(*) into v_duos from copied;

  return jsonb_build_object('season', p_season, 'solo', v_solo, 'duos', v_duos);
end;
$$;
revoke all on function public.archive_rank_season(int) from public, anon, authenticated;
grant execute on function public.archive_rank_season(int) to service_role;
