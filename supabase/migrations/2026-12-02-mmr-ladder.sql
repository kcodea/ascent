-- THE MMR LADDER (owner 2026-11-28, R-RANK-MMR-01) — replaces the 2026-09-20 medal-gate ladder.
--
-- Owner: "There will no longer be promotion games, and instead we will have every rank be equivalent to 1000 MMR …
-- 4 divisions per rank so that they can cleanly happen at the 250 MMR mark … There is no padding or floor for any of
-- the ranks."
--
--   MMR = 250 × division + points. 6 medals × 4 divisions (I–IV) × 250 = 1000 MMR per medal; 24 divisions, 0 = Bronze I
--   … 23 = Ascendant IV (uncapped). The award is the placement table of the medal the game STARTED in. No promotion /
--   demotion games, no landing cushion, no lobby-strength bonus (the strength is still computed and recorded). The only
--   floor is 0 at Bronze I. Rules version 1 → 2, season stays 3 (standings are CONVERTED, not reset).
--
-- Ranked Duos is converted + re-ruled by its own file, 2026-12-02-mmr-ladder-duos.sql (so the Duos-only test chains
-- can load it without the solo tables).
--
-- Mirrors: packages/sim/src/rank.ts (RANK_RULES / DUOS_RANK_RULES), supabase/functions/_shared/lobbyRating.ts; parity
-- pinned by packages/ui/src/lobbyRatingParity.test.ts (reads THIS file) and the duos db test.
--
-- THE CONVERSION (owner 2026-11-28: "convert in place", history too): every v1 standing and every stored v1 result
-- maps to MMR = round(v1 scalar × 10 / 3), where the v1 scalar is 100 × division + points over 300 points per medal —
-- the same fraction of the way through the same medal (Gold II 50/100 = v1 750 → 2500 MMR). Deltas scale by the same
-- 10 / 3; gate flags are cleared (the v2 contract has none); promoted / demoted are re-derived as "the division
-- changed". Every converted row is stamped rules_version 2. Idempotent: only rules_version 1 rows are touched.
--
-- APPLY ORDER: run this BEFORE deploying the rules-version-2 Edge Function / Versus Worker / client (an old client
-- sending rulesVersion 1 is refused with `unsupported_rules` from this point; it updates and resubmits).

begin;

-- ── 0. The conversion helpers (pure; kept so the conversion is auditable and re-runnable) ───────────────────────────
create or replace function public.mmr_v1_to_v2(p_division int, p_points int)
returns int language sql immutable set search_path = pg_catalog, pg_temp as $$
  select round(((100 * coalesce(p_division, 0) + coalesce(p_points, 0)) * 10)::numeric / 3)::int
$$;

create or replace function public.mmr_division_of(p_mmr int)
returns int language sql immutable set search_path = pg_catalog, pg_temp as $$
  select least(23, greatest(0, p_mmr) / 250)
$$;

create or replace function public.mmr_points_of(p_mmr int)
returns int language sql immutable set search_path = pg_catalog, pg_temp as $$
  select greatest(0, p_mmr) - 250 * least(23, greatest(0, p_mmr) / 250)
$$;

create or replace function public.mmr_v1_delta(p_delta int)
returns int language sql immutable set search_path = pg_catalog, pg_temp as $$
  select (sign(coalesce(p_delta, 0)) * round((abs(coalesce(p_delta, 0)) * 10)::numeric / 3))::int
$$;

-- A stored v1 RankResult json (a run_history `entry.rank`) → its v2 form. Anything else is returned unchanged.
create or replace function public.mmr_v1_rank_json(j jsonb)
returns jsonb language plpgsql immutable set search_path = pg_catalog, pg_temp as $$
declare
  b int; a int; h int;
begin
  if j is null or jsonb_typeof(j) <> 'object' or coalesce((j->>'rulesVersion')::int, 1) <> 1 then return j; end if;
  b := public.mmr_v1_to_v2((j#>>'{before,divisionIndex}')::int, (j#>>'{before,points}')::int);
  a := public.mmr_v1_to_v2((j#>>'{after,divisionIndex}')::int, (j#>>'{after,points}')::int);
  h := public.mmr_v1_to_v2((j#>>'{highestAfter,divisionIndex}')::int, (j#>>'{highestAfter,points}')::int);
  return j || jsonb_build_object(
    'rulesVersion', 2,
    'before', jsonb_build_object('divisionIndex', public.mmr_division_of(b), 'points', public.mmr_points_of(b), 'demotionReady', false),
    'after', jsonb_build_object('divisionIndex', public.mmr_division_of(a), 'points', public.mmr_points_of(a), 'demotionReady', false),
    'highestAfter', jsonb_build_object('divisionIndex', public.mmr_division_of(h), 'points', public.mmr_points_of(h)),
    'baseDelta', public.mmr_v1_delta((j->>'baseDelta')::int),
    'appliedDelta', a - b,
    'cappedPoints', abs(public.mmr_v1_delta((j->>'cappedPoints')::int)),
    'strengthBonus', abs(public.mmr_v1_delta(coalesce((j->>'strengthBonus')::int, 0))),
    'wasPromotionGame', false, 'promotionKind', null, 'requiredFinish', null, 'promotionUnlocked', false,
    'wasDemotionGame', false, 'demotionUnlocked', false,
    'promoted', public.mmr_division_of(a) > public.mmr_division_of(b),
    'demoted', public.mmr_division_of(a) < public.mmr_division_of(b));
end;
$$;

-- ── 1. profiles: constraints for 24 divisions × 250, then convert ───────────────────────────────────────────────────
alter table public.profiles drop constraint if exists profiles_rank_division_range;
alter table public.profiles drop constraint if exists profiles_rank_points_range;
alter table public.profiles drop constraint if exists profiles_rank_highest_range;

update public.profiles p set
  rank_division = public.mmr_division_of(public.mmr_v1_to_v2(p.rank_division, p.rank_points)),
  rank_points = public.mmr_points_of(public.mmr_v1_to_v2(p.rank_division, p.rank_points)),
  rank_highest_division = public.mmr_division_of(public.mmr_v1_to_v2(p.rank_highest_division, p.rank_highest_points)),
  rank_highest_points = public.mmr_points_of(public.mmr_v1_to_v2(p.rank_highest_division, p.rank_highest_points)),
  rank_demotion_ready = false,
  rank_rules_version = 2,
  rank_revision = p.rank_revision + 1,               -- a hand-edit to a rank MUST bump the revision (the client adopts by it)
  rating = public.mmr_v1_to_v2(p.rank_division, p.rank_points)
where p.rank_season = 3 and p.rank_rules_version = 1;

alter table public.profiles alter column rank_rules_version set default 2;
alter table public.profiles add constraint profiles_rank_division_range
  check (rank_division between 0 and 23);
alter table public.profiles add constraint profiles_rank_points_range
  check (rank_points >= 0 and (rank_division = 23 or rank_points <= 249));
alter table public.profiles add constraint profiles_rank_highest_range
  check (rank_highest_division between 0 and 23 and rank_highest_points >= 0
         and (rank_highest_division = 23 or rank_highest_points <= 249));
-- (profiles_rank_demotion_ready_where stays: the MMR ladder never arms the flag, so it is trivially satisfied.)

-- ── 2. rank_results: convert the stored v1 history ──────────────────────────────────────────────────────────────────
update public.rank_results r set
  division_before = public.mmr_division_of(public.mmr_v1_to_v2(r.division_before, r.points_before)),
  points_before = public.mmr_points_of(public.mmr_v1_to_v2(r.division_before, r.points_before)),
  division_after = public.mmr_division_of(public.mmr_v1_to_v2(r.division_after, r.points_after)),
  points_after = public.mmr_points_of(public.mmr_v1_to_v2(r.division_after, r.points_after)),
  highest_division_after = public.mmr_division_of(public.mmr_v1_to_v2(r.highest_division_after, r.highest_points_after)),
  highest_points_after = public.mmr_points_of(public.mmr_v1_to_v2(r.highest_division_after, r.highest_points_after)),
  base_delta = public.mmr_v1_delta(r.base_delta),
  applied_delta = public.mmr_v1_to_v2(r.division_after, r.points_after) - public.mmr_v1_to_v2(r.division_before, r.points_before),
  capped_points = abs(public.mmr_v1_delta(r.capped_points)),
  strength_bonus = abs(public.mmr_v1_delta(coalesce(r.strength_bonus, 0))),
  demotion_ready_before = false, demotion_ready_after = false,
  was_promotion_game = false, promotion_kind = null, required_finish = null, promotion_unlocked = false,
  was_demotion_game = false, demotion_unlocked = false,
  promoted = public.mmr_division_of(public.mmr_v1_to_v2(r.division_after, r.points_after)) > public.mmr_division_of(public.mmr_v1_to_v2(r.division_before, r.points_before)),
  demoted = public.mmr_division_of(public.mmr_v1_to_v2(r.division_after, r.points_after)) < public.mmr_division_of(public.mmr_v1_to_v2(r.division_before, r.points_before)),
  rules_version = 2
where r.rules_version = 1;

-- ── 3. run_history: the career rows carry the stamped result + the reporting scalars ───────────────────────────────
update public.run_history h set
  entry = h.entry
    || jsonb_build_object('rank', public.mmr_v1_rank_json(h.entry->'rank'))
    || jsonb_build_object(
         'ratingBefore', public.mmr_v1_to_v2((h.entry#>>'{rank,before,divisionIndex}')::int, (h.entry#>>'{rank,before,points}')::int),
         'ratingAfter', public.mmr_v1_to_v2((h.entry#>>'{rank,after,divisionIndex}')::int, (h.entry#>>'{rank,after,points}')::int),
         'ratingDelta', public.mmr_v1_to_v2((h.entry#>>'{rank,after,divisionIndex}')::int, (h.entry#>>'{rank,after,points}')::int)
                      - public.mmr_v1_to_v2((h.entry#>>'{rank,before,divisionIndex}')::int, (h.entry#>>'{rank,before,points}')::int))
where h.entry ? 'rank' and jsonb_typeof(h.entry->'rank') = 'object'
  and coalesce((h.entry#>>'{rank,rulesVersion}')::int, 1) = 1
  and h.entry #> '{rank,before,divisionIndex}' is not null and h.entry #> '{rank,after,divisionIndex}' is not null;

-- (lobby_live_games is not converted: its rows are transient and are rewritten from profiles on the next write.)

commit;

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
    [100, 70, 40, 15, -9, -24, -42, -60],
    [90, 63, 36, 14, -11, -28, -49, -70],
    [80, 56, 32, 12, -12, -32, -56, -80],
    [70, 49, 28, 11, -14, -36, -63, -90],
    [60, 42, 24, 9, -15, -40, -70, -100],
    [50, 35, 20, 8, -17, -44, -77, -110]];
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

-- ── 5. Analytics: the medal of a division ──────────────────────────────────────────────────────────────────────────
-- Medal of a division index (0 = Bronze I .. 23 = Ascendant IV; packages/sim/src/rank.ts).
create or replace function analytics.medal_of(p_division int)
returns text language sql immutable set search_path = pg_catalog, pg_temp as $$
  select case when p_division is null or p_division < 0 then null
    else (array['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond', 'Ascendant'])[least(p_division / 4, 5) + 1] end
$$;
