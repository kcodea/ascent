-- MMR TABLE RETUNE (owner ruling 2026-12-05, R-RANK-MMR-01 amended).
-- 2nd and 3rd now pay 0.5x and 0.25x of the 1st award at every medal (was 0.7x / 0.4x), and Ascendant's 4th-7th are
-- +3 / -24 / -56 / -90 (was +8 / -17 / -44 / -77). Ranked Duos follows: each team place is still the mean of the two solo
-- places it spans, rounded half away from zero. Only the two award arrays change; the rest of both functions is
-- 2026-12-02-mmr-ladder.sql / -duos.sql verbatim. Rules version stays 2 (same ladder, new numbers), so no client is
-- refused and a result queued on a device settles on the new table. Mirrors RANK_RULES / DUOS_RANK_RULES in
-- packages/sim/src/rank.ts and RANK_PLACEMENT_AWARDS_BY_MEDAL in supabase/functions/_shared/lobbyRating.ts;
-- mmrLadder.db.test.ts checks they agree. Additive: two functions replaced, no data touched.

-- ── 4. settle_rank on the MMR ladder ────────────────────────────────────────────────────────────────────────────────
-- Order: validate → lock → ledger dedupe → rate limit → lobby strength (RECORDED, never awarded) → resolve → write
-- profile + revision + the immutable result → stamp the career row → return.
--   resolve: medal = least(d0 / c_per_medal, 5); award = c_awards[medal + 1][placement]; mmr1 = max(0, c_cap × d0 + p0
--   + award); d1 = least(c_top, mmr1 / c_cap); p1 = mmr1 − c_cap × d1. promoted / demoted = the division changed.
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
  c_season          constant int := 3;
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

revoke all on function public.settle_rank(uuid, text, int, int, int, bigint, text[]) from public, anon, authenticated;
grant execute on function public.settle_rank(uuid, text, int, int, int, bigint, text[]) to service_role;

-- ── 2. settle_duos_rank on the MMR ladder (mirror of DUOS_RANK_RULES: the solo table averaged in pairs) ─────────────
create or replace function public.settle_duos_rank(p_team uuid, p_match uuid, p_placement int)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  c_season          constant int := 3;      -- the live season (settle_rank's c_season); resets with it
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

revoke all on function public.settle_duos_rank(uuid, uuid, int) from public, anon, authenticated;
grant execute on function public.settle_duos_rank(uuid, uuid, int) to service_role;
