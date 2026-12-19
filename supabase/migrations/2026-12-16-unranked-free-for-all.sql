-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════
-- UNRANKED IS A FREE FOR ALL: AN UNRANKED GAME DRAWS FROM EVERY LANE (owner 2026-12-03: "for unranked, i think we want
-- it to basically be a free for all. no matter what the game mode/rules/rifts/location of unranked is, it'll just pull
-- snapshots from both unranked and ranked snapshots."; R-UNRANKED-06, R-UNRANKED-02 and R-UNRANKED-05 amended)
-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════
--
-- Apply with `npm run db:apply -- supabase/migrations/2026-12-16-unranked-free-for-all.sql --yes`.
-- ORDER: AFTER 2026-12-13-unranked-own-pool.sql (it replaces that file's two draw functions, same thirteen-argument
-- signatures, and refuses to run without it). Independent of every other file.
-- DEPLOY THE HUB FIRST (workers/versus, same PR: `core/poolPick.ts` reads `p_pool = '*'` as every lane). A hub from
-- before this PR answers a `'*'` draw from its mirror with NOTHING (no run's lane is '*'); the Unranked client then seats
-- the pool on hand (R-UNRANKED-02), so the order only matters for Unranked, which is still closed (`UNRANKED_OPEN`).
-- Before this file a `'*'` draw from the database is empty too, for the same reason. Ranked is untouched either way.
-- Idempotent: safe to re-run. No client release needed for Ranked: Ranked never sends `p_pool`.
--
-- AFTER THIS FILE, NEVER RE-APPLY 2026-12-13-unranked-own-pool.sql or 2026-12-11-round-score-bands.sql on their own:
-- each puts back a draw without the all-lanes value. If one has to be re-applied, re-apply THIS file straight after it.
--
-- WHAT (the draw only; recording, the window and strength are unchanged):
--  1. `p_pool = '*'` is EVERY LANE: the Ranked lane ('main') and every Unranked lane (`unranked:<trialId>`, `unranked`).
--     An Unranked game asks for it (`ALL_POOLS` in packages/sim/src/lobby/unranked.ts), whatever its trial, rules, rift
--     or Location. An absent `p_pool` is still the Ranked lane only (every Ranked, Practice and Ranked Duos draw, and
--     every older client and Worker), and a named lane is still that lane only.
--  2. THE SAMPLER: an all-lanes draw takes the REJECTION branch whenever the Ranked draw would. The id span (`lo` / `hi`)
--     has always been taken over every lane of the set, so for '*' every live run in the span matches the lane test:
--     the all-lanes draw is at least as dense as the Ranked one and cannot starve. Only a single Unranked lane (a few
--     runs scattered over the whole span) still needs the whole shuffle.
--  3. UNCHANGED: runs still RECORD into their own lane (`pool_runs_upsert_from`, `pool_lane_of`), so a Ranked draw never
--     returns an Unranked run. The window stays the newest 500 per (set, lane): the union of the windows is exactly what
--     '*' draws, so a busy trial still never pushes a Ranked run out. Strength stays ranked among Ranked runs only:
--     an Unranked run keeps no percentile strength and is judged under a band by its round scores, as before. The
--     Unranked fetch sends no band anyway (seat selection applies the player's band to what arrives).
--
-- EGRESS: unchanged per game. The Unranked fetch was one sample of the trial's lane (at most 150 runs); it is now one
-- sample of every lane (at most 150 runs; the per-run cache keeps runs it already holds, mostly the Ranked ones).
--
-- ROLLBACK (an Unranked game draws its own trial's lane again): re-apply ONLY the pool_runs_sample and pool_runs__pick
-- definitions from 2026-12-13-unranked-own-pool.sql (not the whole file). The hub port stays safe either way.

do $$ begin
  if to_regprocedure('public.pool_lane_of(jsonb)') is null then
    raise exception 'apply 2026-12-13-unranked-own-pool.sql before 2026-12-16-unranked-free-for-all.sql';
  end if;
end $$;

begin;

-- ── The draw: one lane, or every lane (2026-12-13-unranked-own-pool.sql; the change, twice in each:
--       `r.pool_id = coalesce(p_pool, 'main')` -> `(coalesce(p_pool, 'main') = '*' or r.pool_id = coalesce(p_pool, 'main'))`,
--       and only a SINGLE Unranked lane forces the whole-shuffle branch: `<> 'main'` -> `not in ('main', '*')`).
--       KEEP THE TWO PICKING BLOCKS IDENTICAL; the hub port (workers/versus/src/core/poolPick.ts) changes in the same PR.
--       Same signatures: `create or replace` keeps the grants. ──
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

  if span <= 4 * v_limit or coalesce(p_pool, 'main') not in ('main', '*') then
    -- A small pool, or ONE trial lane (R-UNRANKED-05: a few runs spread over the whole id span): every
    -- matching run, shuffled whole (bounded by the window, so this stays small).
    select coalesce(array_agg(t.id order by t.k), '{}') into picked from (
      select r.id, case when p_seed is null then random() else public.pool_hash01(p_seed || ':' || r.id) end as k
      from public.pool_runs r
      where r.id between lo and hi and r.eligible and r.live
        and (p_set is null or r.set_id = p_set) and (p_patch_prefix is null or r.patch_prefix = p_patch_prefix)
        and (p_exclude_user is null or r.user_id is distinct from p_exclude_user)
        and (coalesce(p_pool, 'main') = '*' or r.pool_id = coalesce(p_pool, 'main'))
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
        and (coalesce(p_pool, 'main') = '*' or r.pool_id = coalesce(p_pool, 'main'))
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

  if span <= 4 * v_limit or coalesce(p_pool, 'main') not in ('main', '*') then
    -- A small pool, or ONE trial lane (R-UNRANKED-05: a few runs spread over the whole id span): every
    -- matching run, shuffled whole (bounded by the window, so this stays small).
    select coalesce(array_agg(t.id order by t.k), '{}') into picked from (
      select r.id, case when p_seed is null then random() else public.pool_hash01(p_seed || ':' || r.id) end as k
      from public.pool_runs r
      where r.id between lo and hi and r.eligible and r.live
        and (p_set is null or r.set_id = p_set) and (p_patch_prefix is null or r.patch_prefix = p_patch_prefix)
        and (p_exclude_user is null or r.user_id is distinct from p_exclude_user)
        and (coalesce(p_pool, 'main') = '*' or r.pool_id = coalesce(p_pool, 'main'))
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
        and (coalesce(p_pool, 'main') = '*' or r.pool_id = coalesce(p_pool, 'main'))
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

commit;

notify pgrst, 'reload schema';
