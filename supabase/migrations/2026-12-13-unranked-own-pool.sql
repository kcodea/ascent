-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════
-- RANKED SEATS ONLY RANKED RUNS; EVERY UNRANKED TRIAL HAS ITS OWN POOL (owner 2026-12-02: "ranked should never seat
-- unranked/trial boards ONLY ranked. yeah trials/unranked should prob get their own pool"; R-UNRANKED-05,
-- R-UNRANKED-02 and R-POOL-ROLLING-01 amended)
-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════
--
-- Apply with `npm run db:apply -- supabase/migrations/2026-12-13-unranked-own-pool.sql --yes`.
-- ORDER: AFTER 2026-12-11-round-score-bands.sql (it replaces that file's draw functions, same thirteen-argument
-- signatures, and refuses to run without them) and after 2026-12-09-pool-live-500.sql. Apply it AFTER
-- 2026-12-12-unranked-queue.sql too (no hard dependency: the lane is read from the board snapshot jsonb, which carries
-- `queue` / `trialId` with or without that file's columns). Independent of the Aether Cup files.
-- DEPLOY THE HUB FIRST (workers/versus, same PR: `core/poolPick.ts` reads an absent `p_pool` as 'main'). The hub
-- mirror holds every live run of every lane; a hub from before this PR reads an absent `p_pool` as "every lane" and
-- would serve trial runs to a Ranked draw from its mirror (the client still refuses to seat them, R-UNRANKED-05).
-- Idempotent: safe to re-run. No client release needed for Ranked: old installed copies send no `p_pool` and get
-- the Ranked lane only.
--
-- AFTER THIS FILE, NEVER RE-APPLY 2026-12-11-round-score-bands.sql, 2026-11-22-pool-rolling-window.sql or
-- 2026-11-23-strength-v2.sql on their own: each puts back a draw, a window or an upsert without the lanes. If one has
-- to be re-applied, re-apply THIS file straight after it.
--
-- WHAT:
--  1. THE LANE: `pool_runs.pool_id` (the hook 2026-09-30-board-strength.sql left for "a second pool later", 'main' for
--     every run until now). A run recorded in Unranked is `unranked:<trialId>` (`unranked` when its board names no
--     trial); every other run stays 'main' (= Ranked, and every run from before queues). `pool_runs_upsert_from` writes
--     it from the run's first board (`pool_lane_of`: `snapshot ->> 'queue'` / `'trialId'`); existing rows are
--     back-filled below. The TypeScript names are `RANKED_POOL_ID` / `trialPoolId` (packages/sim/src/lobby/unranked.ts).
--  2. THE WINDOW is per (set, lane): the newest `pool_live_limit()` (500) eligible runs of each set's Ranked lane, and
--     separately the newest 500 of each trial. A popular trial never pushes a Ranked run out of the window, and a
--     trial's runs stay live for a re-run of the same trial however many Ranked runs arrive.
--  3. THE DRAW: `pool_runs_sample` / `pool_runs__pick` (so `pool_runs_sample_keys`, the hub mirror and
--     `ops.pool_digest`) draw ONE lane: `r.pool_id = coalesce(p_pool, 'main')`. An absent `p_pool` (every client and
--     Worker today) is the Ranked lane, so Ranked, Practice and the Ranked Duos solo seats never see a trial run. A
--     trial lane is always drawn by the whole-shuffle branch (a few runs spread over the whole id span would starve
--     the rejection sampler); the Ranked draw is unchanged, run for run. The two picking blocks stay identical.
--  4. STRENGTH: the board population every percentile is ranked in (`pool_strength_entries`) is the RANKED lane only,
--     so a trial's bent rules (Summit: Tier 7, +10 Armor) never move a Ranked board's or run's number. A trial run gets
--     no percentile strength (strength / early / late / peak stay null); it keeps its Mid Game and Final Board
--     Strength (absolute round scores, R-LOBBY-23), which is what the medal bands judge it by. `run_strength_hist`
--     follows (it reads runs with a percentile average). `pool_live_unscored()` counts the Ranked lane only.
--
-- EGRESS: a Ranked player's pool download is unchanged (the same 150-run draw, now over Ranked runs only). An
-- Unranked player downloads one more sample, of the trial lane, when a trial starts (at most 150 runs; the per-run
-- cache keeps runs it already holds).
--
-- ROLLBACK (one lane again; trial runs are drawn with Ranked ones as before this file):
--   re-apply ONLY these function definitions: pool_runs_sample and pool_runs__pick from
--   2026-12-11-round-score-bands.sql (not the whole file), pool_live_refresh from 2026-11-22-pool-rolling-window.sql,
--   pool_runs_upsert_from, pool_strength_entries and pool_live_unscored from 2026-11-23-strength-v2.sql; then
--   update public.pool_runs set pool_id = 'main' where pool_id <> 'main';
--   select public.pool_live_refresh(); select public.pool_strength_refresh(null, null, null); select public.pool_strength_hist_refresh();
--   drop index if exists public.pool_runs_lane_live_idx; drop function if exists public.pool_lane_of(jsonb);
--   The hub port stays correct either way (every run is 'main' again).
--
-- Locks: as the other pool migrations, both pool tables first (a pool migration once deadlocked against live reads).

do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'pool_runs' and column_name = 'strength_final') then
    raise exception 'apply 2026-12-11-round-score-bands.sql before 2026-12-13-unranked-own-pool.sql';
  end if;
  if to_regprocedure('public.pool_live_limit()') is null or to_regprocedure('public.pool_live_refresh()') is null then
    raise exception 'apply 2026-11-22-pool-rolling-window.sql before 2026-12-13-unranked-own-pool.sql';
  end if;
  if to_regprocedure('public.pool_strength_entries()') is null then
    raise exception 'apply 2026-11-23-strength-v2.sql before 2026-12-13-unranked-own-pool.sql';
  end if;
end $$;

begin;
-- Keep the once-a-minute job out while this runs (it takes the same lock, and locks the two tables in this order).
select pg_advisory_xact_lock(hashtext('public.pool_refresh_dirty'));
lock table public.pool_runs in access exclusive mode;
lock table public.boards in access exclusive mode;

-- ── 1. The lane of a run, from its boards ─────────────────────────────────────────────────────────────────
-- The lane a board names: 'main', or `unranked:<trialId>` for a board recorded in Unranked. ONE definition, read by the
-- upsert and the back-fill below.
create or replace function public.pool_lane_of(p_snapshot jsonb) returns text
language sql immutable as $$
  select case when p_snapshot ->> 'queue' = 'unranked'
              then 'unranked' || coalesce(':' || nullif(p_snapshot ->> 'trialId', ''), '')
              else 'main' end
$$;
revoke all on function public.pool_lane_of(jsonb) from public, anon, authenticated;

-- 2026-11-23-strength-v2.sql; the change: `pool_id` = the lane of the run's FIRST board (a run is played in one queue,
-- so every board names the same lane), inserted and updated with the rest.
create or replace function public.pool_runs_upsert_from(p_author text[], p_hero text[], p_seed bigint[]) returns void
language plpgsql set search_path = public as $$
begin
  with keys as (
    select distinct k.a as author, k.h as hero_id, k.s as seed
    from unnest(p_author, p_hero, p_seed) as k(a, h, s)
    where k.s is not null and k.h is not null
  ),
  b as (
    select k.author, k.hero_id, k.seed, x.wave, x.user_id, x.patch, x.created_at, x.snapshot
    from keys k
    join public.boards x on coalesce(x.author, 'anon') = k.author and x.hero_id = k.hero_id and x.seed = k.seed
    where jsonb_typeof(x.snapshot -> 'minions') = 'array'
      and coalesce(x.origin, 'self') <> 'synthetic'
  ),
  w as (select distinct author, hero_id, seed, wave from b),
  shape as (
    select author, hero_id, seed, count(*)::int as wave_count, min(wave) as first_wave, max(wave) as last_wave,
           coalesce(max(wave - prev - 1), 0)::int as max_gap
    from (select w.*, lag(wave) over (partition by author, hero_id, seed order by wave) as prev from w) t
    group by author, hero_id, seed
  ),
  agg as (
    select author, hero_id, seed, count(*)::int as boards,
           (array_agg(user_id order by created_at) filter (where user_id is not null))[1] as user_id,
           (array_agg(coalesce(snapshot ->> 'setId', 'set1') order by created_at))[1] as set_id,
           (array_agg(public.pool_lane_of(snapshot) order by created_at))[1] as pool_id,
           (array_agg(split_part(patch, '+', 1) || '+' order by created_at desc))[1] as patch_prefix,
           bool_and(case when jsonb_typeof(snapshot -> 'tier') = 'number'
                         then (snapshot ->> 'tier')::numeric <= public.pool_max_plausible_tier(wave) else true end) as tiers_ok,
           bool_or(jsonb_array_length(snapshot -> 'minions') > 0) as has_minions
    from b group by author, hero_id, seed
  )
  insert into public.pool_runs as r (author, hero_id, seed, user_id, set_id, pool_id, patch_prefix, boards, wave_count, first_wave,
                                      last_wave, max_gap, tiers_ok, eligible, updated_at)
  select a.author, a.hero_id, a.seed, a.user_id, a.set_id, a.pool_id, a.patch_prefix, a.boards, s.wave_count, s.first_wave,
         s.last_wave, s.max_gap, a.tiers_ok, public.pool_run_eligible(s.wave_count, s.first_wave, s.max_gap, a.tiers_ok, s.last_wave) and a.has_minions, now()
  from agg a join shape s using (author, hero_id, seed)
  on conflict (author, hero_id, seed) do update set
    user_id = excluded.user_id, set_id = excluded.set_id, pool_id = excluded.pool_id, patch_prefix = excluded.patch_prefix, boards = excluded.boards,
    wave_count = excluded.wave_count, first_wave = excluded.first_wave, last_wave = excluded.last_wave,
    max_gap = excluded.max_gap, tiers_ok = excluded.tiers_ok, eligible = excluded.eligible, updated_at = now();

  delete from public.pool_runs r
  using (select distinct k.a as author, k.h as hero_id, k.s as seed from unnest(p_author, p_hero, p_seed) as k(a, h, s)) k
  where r.author = k.author and r.hero_id = k.hero_id and r.seed = k.seed
    and not exists (
      select 1 from public.boards x
      where coalesce(x.author, 'anon') = r.author and x.hero_id = r.hero_id and x.seed = r.seed
        and jsonb_typeof(x.snapshot -> 'minions') = 'array'
        and coalesce(x.origin, 'self') <> 'synthetic');
end $$;

-- The back-fill: every run already in the table whose first board was recorded in Unranked. Only boards that name
-- Unranked are read (a run with none stays 'main'). A run is played in one queue, so its first Unranked board is its first.
update public.pool_runs r set pool_id = x.lane, updated_at = now()
from (
  select distinct on (coalesce(b.author, 'anon'), b.hero_id, b.seed)
         coalesce(b.author, 'anon') as author, b.hero_id, b.seed, public.pool_lane_of(b.snapshot) as lane
  from public.boards b
  where b.snapshot ->> 'queue' = 'unranked' and coalesce(b.origin, 'self') <> 'synthetic'
  order by coalesce(b.author, 'anon'), b.hero_id, b.seed, b.created_at
) x
where r.author = x.author and r.hero_id = x.hero_id and r.seed = x.seed and r.pool_id is distinct from x.lane;

create index if not exists pool_runs_lane_live_idx on public.pool_runs (set_id, pool_id, id) where eligible and live;

-- ── 2. The window, per (set, lane) (2026-11-22-pool-rolling-window.sql; the change: `partition by r.set_id, r.pool_id`) ──
create or replace function public.pool_live_refresh() returns int
language plpgsql security definer set search_path = public as $$
declare v int;
begin
  with newest as (
    select t.id from (
      select r.id, row_number() over (partition by r.set_id, r.pool_id order by r.id desc) as rn
      from public.pool_runs r where r.eligible) t
    where t.rn <= public.pool_live_limit()
  )
  update public.pool_runs r set live = x.live
  from (select p.id, (n.id is not null) as live from public.pool_runs p left join newest n on n.id = p.id) x
  where r.id = x.id and r.live is distinct from x.live;
  get diagnostics v = row_count;
  return v;
end $$;
revoke all on function public.pool_live_refresh() from public, anon, authenticated;

-- ── 3. The draw: one lane (2026-12-11-round-score-bands.sql; the change, twice in each: `(p_pool is null or
--       r.pool_id = p_pool)` -> `r.pool_id = coalesce(p_pool, 'main')`, and a trial lane always takes the whole-shuffle
--       branch). KEEP THE TWO PICKING BLOCKS IDENTICAL; the hub port (workers/versus/src/core/poolPick.ts) changes in
--       the same PR. Same signatures: `create or replace` keeps the grants. ──
create or replace function public.pool_runs_sample(
  p_limit int default 150,
  p_set text default null,
  p_patch_prefix text default null,
  p_exclude_user uuid default null,
  p_seed text default null,
  p_strength_min numeric default null,
  p_strength_max numeric default null,
  p_pool text default null,
  p_early_weight numeric default null,
  p_strength_cap numeric default null,
  p_peak_cap numeric default null,
  p_mid_cap numeric default null,
  p_final_cap numeric default null
) returns table (run_key text, author text, user_id uuid, wave_count int, strength numeric, strength_early numeric, strength_late numeric, strength_peak numeric, strength_mid numeric, strength_final numeric, boards jsonb)
language plpgsql volatile set search_path = public set work_mem = '16MB' as $$
#variable_conflict use_column
declare
  v_limit int := least(greatest(coalesce(p_limit, 150), 0), 300);
  lo bigint; hi bigint; span bigint;
  picked bigint[] := '{}';
  cand bigint; tries int := 0; u double precision;
begin
  select min(r.id), max(r.id) into lo, hi from public.pool_runs r
  where r.eligible and r.live and (p_set is null or r.set_id = p_set) and (p_patch_prefix is null or r.patch_prefix = p_patch_prefix);
  if lo is null or v_limit = 0 then return; end if;
  span := hi - lo + 1;

  if span <= 4 * v_limit or coalesce(p_pool, 'main') <> 'main' then
    -- A small pool, or a trial lane (UNRANKED, R-UNRANKED-05: a few runs spread over the whole id span): every
    -- matching run, shuffled whole (bounded by the window, so this stays small).
    select coalesce(array_agg(t.id order by t.k), '{}') into picked from (
      select r.id, case when p_seed is null then random() else public.pool_hash01(p_seed || ':' || r.id) end as k
      from public.pool_runs r
      where r.id between lo and hi and r.eligible and r.live
        and (p_set is null or r.set_id = p_set) and (p_patch_prefix is null or r.patch_prefix = p_patch_prefix)
        and (p_exclude_user is null or r.user_id is distinct from p_exclude_user)
        and r.pool_id = coalesce(p_pool, 'main')
        and case when (p_mid_cap is not null or p_final_cap is not null) and r.strength_final is not null
          then (p_final_cap is null or r.strength_final <= p_final_cap)
           and (p_mid_cap is null or r.strength_mid is null or r.strength_mid <= p_mid_cap)
          else ((p_strength_min is null and p_strength_max is null and p_strength_cap is null and p_peak_cap is null) or r.strength is not null)
           and (p_strength_cap is null or r.strength <= p_strength_cap)
           and (p_peak_cap is null or r.strength_peak <= p_peak_cap)
           and (public.pool_match_score(r.strength, r.strength_early, r.strength_late, p_early_weight) is null
                or ((p_strength_min is null or public.pool_match_score(r.strength, r.strength_early, r.strength_late, p_early_weight) >= p_strength_min)
                and (p_strength_max is null or public.pool_match_score(r.strength, r.strength_early, r.strength_late, p_early_weight) <= p_strength_max)))
          end
      order by 2 limit v_limit) t;
  else
    -- Rejection sampling over the dense id range: exactly uniform over the matching runs, O(log n) per draw.
    -- A narrow band rejects more draws; the cap (64 per requested run) bounds the time either way.
    while coalesce(array_length(picked, 1), 0) < v_limit and tries < v_limit * 64 loop
      tries := tries + 1;
      u := case when p_seed is null then random() else public.pool_hash01(p_seed || ':' || tries) end;
      cand := lo + least(floor(u * span)::bigint, span - 1);
      continue when cand = any(picked);
      perform 1 from public.pool_runs r
      where r.id = cand and r.eligible and r.live
        and (p_set is null or r.set_id = p_set) and (p_patch_prefix is null or r.patch_prefix = p_patch_prefix)
        and (p_exclude_user is null or r.user_id is distinct from p_exclude_user)
        and r.pool_id = coalesce(p_pool, 'main')
        and case when (p_mid_cap is not null or p_final_cap is not null) and r.strength_final is not null
          then (p_final_cap is null or r.strength_final <= p_final_cap)
           and (p_mid_cap is null or r.strength_mid is null or r.strength_mid <= p_mid_cap)
          else ((p_strength_min is null and p_strength_max is null and p_strength_cap is null and p_peak_cap is null) or r.strength is not null)
           and (p_strength_cap is null or r.strength <= p_strength_cap)
           and (p_peak_cap is null or r.strength_peak <= p_peak_cap)
           and (public.pool_match_score(r.strength, r.strength_early, r.strength_late, p_early_weight) is null
                or ((p_strength_min is null or public.pool_match_score(r.strength, r.strength_early, r.strength_late, p_early_weight) >= p_strength_min)
                and (p_strength_max is null or public.pool_match_score(r.strength, r.strength_early, r.strength_late, p_early_weight) <= p_strength_max)))
          end;
      if found then picked := picked || cand; end if;
    end loop;
  end if;

  return query
  select r.author || '|' || r.hero_id || '|' || r.seed::text, r.author, r.user_id, r.wave_count, r.strength,
         r.strength_early, r.strength_late, r.strength_peak, r.strength_mid, r.strength_final,
         (select coalesce(jsonb_agg(public.pool_board__json(x) order by x.wave, x.created_at, x.id), '[]'::jsonb) from public.boards x
          where coalesce(x.author, 'anon') = r.author and x.hero_id = r.hero_id and x.seed = r.seed
            and jsonb_typeof(x.snapshot -> 'minions') = 'array'
            and coalesce(x.origin, 'self') <> 'synthetic')
  from unnest(picked) with ordinality as p(id, ord)
  join public.pool_runs r on r.id = p.id
  order by p.ord;
end $$;

create or replace function public.pool_runs__pick(
  p_limit int,
  p_set text,
  p_patch_prefix text,
  p_exclude_user uuid,
  p_seed text,
  p_strength_min numeric,
  p_strength_max numeric,
  p_pool text,
  p_early_weight numeric,
  p_strength_cap numeric,
  p_peak_cap numeric,
  p_mid_cap numeric,
  p_final_cap numeric
) returns bigint[]
language plpgsql volatile set search_path = public as $$
#variable_conflict use_column
declare
  v_limit int := least(greatest(coalesce(p_limit, 150), 0), 300);
  lo bigint; hi bigint; span bigint;
  picked bigint[] := '{}';
  cand bigint; tries int := 0; u double precision;
begin
  select min(r.id), max(r.id) into lo, hi from public.pool_runs r
  where r.eligible and r.live and (p_set is null or r.set_id = p_set) and (p_patch_prefix is null or r.patch_prefix = p_patch_prefix);
  if lo is null or v_limit = 0 then return '{}'; end if;
  span := hi - lo + 1;

  if span <= 4 * v_limit or coalesce(p_pool, 'main') <> 'main' then
    -- A small pool, or a trial lane (UNRANKED, R-UNRANKED-05: a few runs spread over the whole id span): every
    -- matching run, shuffled whole (bounded by the window, so this stays small).
    select coalesce(array_agg(t.id order by t.k), '{}') into picked from (
      select r.id, case when p_seed is null then random() else public.pool_hash01(p_seed || ':' || r.id) end as k
      from public.pool_runs r
      where r.id between lo and hi and r.eligible and r.live
        and (p_set is null or r.set_id = p_set) and (p_patch_prefix is null or r.patch_prefix = p_patch_prefix)
        and (p_exclude_user is null or r.user_id is distinct from p_exclude_user)
        and r.pool_id = coalesce(p_pool, 'main')
        and case when (p_mid_cap is not null or p_final_cap is not null) and r.strength_final is not null
          then (p_final_cap is null or r.strength_final <= p_final_cap)
           and (p_mid_cap is null or r.strength_mid is null or r.strength_mid <= p_mid_cap)
          else ((p_strength_min is null and p_strength_max is null and p_strength_cap is null and p_peak_cap is null) or r.strength is not null)
           and (p_strength_cap is null or r.strength <= p_strength_cap)
           and (p_peak_cap is null or r.strength_peak <= p_peak_cap)
           and (public.pool_match_score(r.strength, r.strength_early, r.strength_late, p_early_weight) is null
                or ((p_strength_min is null or public.pool_match_score(r.strength, r.strength_early, r.strength_late, p_early_weight) >= p_strength_min)
                and (p_strength_max is null or public.pool_match_score(r.strength, r.strength_early, r.strength_late, p_early_weight) <= p_strength_max)))
          end
      order by 2 limit v_limit) t;
  else
    -- Rejection sampling over the dense id range: exactly uniform over the matching runs, O(log n) per draw.
    -- A narrow band rejects more draws; the cap (64 per requested run) bounds the time either way.
    while coalesce(array_length(picked, 1), 0) < v_limit and tries < v_limit * 64 loop
      tries := tries + 1;
      u := case when p_seed is null then random() else public.pool_hash01(p_seed || ':' || tries) end;
      cand := lo + least(floor(u * span)::bigint, span - 1);
      continue when cand = any(picked);
      perform 1 from public.pool_runs r
      where r.id = cand and r.eligible and r.live
        and (p_set is null or r.set_id = p_set) and (p_patch_prefix is null or r.patch_prefix = p_patch_prefix)
        and (p_exclude_user is null or r.user_id is distinct from p_exclude_user)
        and r.pool_id = coalesce(p_pool, 'main')
        and case when (p_mid_cap is not null or p_final_cap is not null) and r.strength_final is not null
          then (p_final_cap is null or r.strength_final <= p_final_cap)
           and (p_mid_cap is null or r.strength_mid is null or r.strength_mid <= p_mid_cap)
          else ((p_strength_min is null and p_strength_max is null and p_strength_cap is null and p_peak_cap is null) or r.strength is not null)
           and (p_strength_cap is null or r.strength <= p_strength_cap)
           and (p_peak_cap is null or r.strength_peak <= p_peak_cap)
           and (public.pool_match_score(r.strength, r.strength_early, r.strength_late, p_early_weight) is null
                or ((p_strength_min is null or public.pool_match_score(r.strength, r.strength_early, r.strength_late, p_early_weight) >= p_strength_min)
                and (p_strength_max is null or public.pool_match_score(r.strength, r.strength_early, r.strength_late, p_early_weight) <= p_strength_max)))
          end;
      if found then picked := picked || cand; end if;
    end loop;
  end if;
  return picked;
end $$;

-- ── 4. Strength: the Ranked lane is the population (2026-11-23-strength-v2.sql; the change: `and r.pool_id = 'main'`
--       in `rb`). A trial run has no entries, so no percentile strength; its round scores are untouched. ─────────────
create or replace function public.pool_strength_entries()
returns table (run_id bigint, set_id text, round int, carried boolean, bucket int, member boolean, raw numeric)
language sql stable set search_path = public as $$
  with cur as (select public.strength_ref_current() as v, public.strength_ref_last_round() as lr),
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
                        and (b.strength_raw is null or b.strength_ref is distinct from cur.v))
      and (f.last_wave >= cur.lr
           or (f.strength_carried ->> 'ref' = cur.v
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
$$;

-- 2026-11-23-strength-v2.sql; the change: the Ranked lane only (a trial run is unscored by design).
create or replace function public.pool_live_unscored() returns int
language sql stable set search_path = public as $$
  select count(*)::int from public.pool_runs r where r.eligible and r.live and r.pool_id = 'main' and r.strength is null
$$;

revoke all on function public.pool_strength_entries() from public, anon, authenticated;
revoke all on function public.pool_live_unscored() from public, anon, authenticated;

-- ── 5. Start: re-mark the window per lane, re-rate, rebuild the histograms ────────────────────────────────────
select public.pool_live_refresh();
select public.pool_strength_refresh(null, null, null);
select public.pool_strength_hist_refresh();

commit;

notify pgrst, 'reload schema';
