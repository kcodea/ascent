-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════
-- BENCHED RUNS: take recorded games out of the pool by hand, and bench the strong old-Conductor games
-- (owner 2026-12-10, R-POOL-BENCH-01)
-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════
--
-- Apply with `npm run db:apply -- supabase/migrations/2026-12-31-pool-bench-conductor.sql --yes`.
-- ORDER: AFTER 2026-12-13-unranked-own-pool.sql (it replaces that file's `pool_runs_upsert_from` and refuses to run
-- without it). AFTER THIS FILE, NEVER RE-APPLY 2026-12-13-unranked-own-pool.sql or 2026-11-23-strength-v2.sql on their
-- own: each puts back an upsert that makes a benched run eligible again on its next board upload or rebuild.
-- Idempotent: safe to re-run. No client release, no hub deploy, no Edge Function redeploy: the hub mirror drops a
-- benched run on its next sync (it leaves `pool_mirror_index`), installed copies on their next pool fetch.
--
-- WHY (owner 2026-12-10: "We made a pretty major change to Conductor a little while ago. We are seeing complaints
-- about facing older boards where he was much stronger before the change. Is it possible to remove any boards that
-- contain Conductor where the board strength is over 90?"): Conductor's Shout is a recruit-phase buff, so it is baked
-- into the stats of every recorded board. A board built before v0.2.25 (2026-12-05, "Improves for every Conductor
-- played", after 2026-12-02's +3/+3 -> +2/+2) keeps stats today's Conductor cannot reach, and the ship's re-score
-- (R-STRENGTH-RESCORE-01) only fights the stored board again: it cannot rebuild it.
--
-- WHAT:
--  1. `pool_runs.benched` (text, null = not benched): the reason a run was taken out by hand. A benched run is never
--     `eligible`, so everything that seats a table (`eligible and live`: both samplers, the hub mirror, the ops
--     digest, the strength ranking) drops it with no other change, and the window (`pool_live_refresh`) fills its
--     place with the next newest run. NOTHING IS DELETED: Career, match details, replays and saved games
--     (`pool_runs_boards` by id) still read it. The pool is WHOLE RUNS (R-LOBBY-08), so the WHOLE game is benched,
--     never one board of it.
--  2. `pool_runs_upsert_from` keeps a benched run ineligible when its boards are re-uploaded, re-scored or rebuilt.
--  3. `pool_bench_matches(card, before, over)`: the runs with at least one board that (a) was recorded before
--     `before`, (b) fields the card (`snapshot.minions[].cardId`, Gilded included) and (c) has a ROUND SCORE
--     (`boards.round_wins`, the number shown as Mid Game / Final Board Strength: fights won or tied out of 100,
--     current `rounds_ref_current()` only) strictly over `over`. Read-only: run it first to see what would go.
--     `pool_bench_card(card, before, over, reason)` benches them, re-marks the window and re-ranks strength.
--  4. The start: Conductor (`n2_conductor`), before 2026-12-05 15:58:23 UTC (the v0.2.25 release), over 90.
--
-- NOT CAUGHT: a board with no round score under the current round sets; a board whose Conductor was sold after it
-- buffed its neighbours; a board recorded after the release by a copy that had not updated yet.
--
-- TO SEE FIRST what the start would bench (read-only, before applying the rest):
--   select * from public.pool_bench_matches('n2_conductor', '2026-12-05 15:58:23+00', 90);   -- after sections 1 to 3
-- TO BENCH ANOTHER CARD after a later balance change:
--   select public.pool_bench_card('<card id>', '<release time>', 90, '<reason>');
--
-- ROLLBACK (every benched run can be seated again):
--   update public.pool_runs set benched = null where benched is not null;
--   select public.pool_runs_rebuild(); select public.pool_live_refresh();
--   select public.pool_strength_refresh(null, null, null); select public.pool_strength_hist_refresh();
--   (to drop the feature too: re-apply `pool_runs_upsert_from` from 2026-12-13-unranked-own-pool.sql, then
--   drop function public.pool_bench_card(text, timestamptz, int, text); drop function public.pool_bench_matches(text, timestamptz, int);
--   alter table public.pool_runs drop column benched;)
--
-- Locks: as the other pool migrations, both pool tables first (a pool migration once deadlocked against live reads).

do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'pool_runs' and column_name = 'pool_id')
     or to_regprocedure('public.pool_lane_of(jsonb)') is null then
    raise exception 'apply 2026-12-13-unranked-own-pool.sql before 2026-12-31-pool-bench-conductor.sql';
  end if;
  if to_regprocedure('public.rounds_ref_current()') is null then
    raise exception 'apply 2026-12-11-round-score-bands.sql before 2026-12-31-pool-bench-conductor.sql';
  end if;
end $$;

begin;
-- Keep the once-a-minute job out while this runs (it takes the same lock, and locks the two tables in this order).
select pg_advisory_xact_lock(hashtext('public.pool_refresh_dirty'));
lock table public.pool_runs in access exclusive mode;
lock table public.boards in access exclusive mode;

-- ── 1. The flag ────────────────────────────────────────────────────────────────────────────────────────────
alter table public.pool_runs add column if not exists benched text;   -- why it was taken out by hand; null = not benched

-- ── 2. The upsert (2026-12-13-unranked-own-pool.sql; the change: on a run that already exists,
--       `eligible = excluded.eligible and r.benched is null`. A new row has no bench.) ───────────────────────────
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
    max_gap = excluded.max_gap, tiers_ok = excluded.tiers_ok, eligible = excluded.eligible and r.benched is null, updated_at = now();

  delete from public.pool_runs r
  using (select distinct k.a as author, k.h as hero_id, k.s as seed from unnest(p_author, p_hero, p_seed) as k(a, h, s)) k
  where r.author = k.author and r.hero_id = k.hero_id and r.seed = k.seed
    and not exists (
      select 1 from public.boards x
      where coalesce(x.author, 'anon') = r.author and x.hero_id = r.hero_id and x.seed = r.seed
        and jsonb_typeof(x.snapshot -> 'minions') = 'array'
        and coalesce(x.origin, 'self') <> 'synthetic');
end $$;

-- ── 3. Find and bench ──────────────────────────────────────────────────────────────────────────────────────
-- The runs with a board recorded before `p_before` that fields `p_card` and scored strictly over `p_over` of 100.
-- `boards` = how many of the run's boards match, `best` = the highest matching round score. Every run is read, live
-- or not: a run outside the window today would come back into it when the benched ones leave.
create or replace function public.pool_bench_matches(p_card text, p_before timestamptz, p_over int)
returns table (run_id bigint, author text, hero_id text, seed bigint, live boolean, benched text, boards int, best int)
language sql stable set search_path = public as $$
  select r.id, r.author, r.hero_id, r.seed, r.live, r.benched, count(*)::int, max(x.round_wins)::int
  from public.boards x
  join public.pool_runs r on r.author = coalesce(x.author, 'anon') and r.hero_id = x.hero_id and r.seed = x.seed
  where x.created_at < p_before
    and x.round_ref = public.rounds_ref_current() and x.round_wins between 0 and 100 and x.round_wins > p_over
    and coalesce(x.origin, 'self') <> 'synthetic'
    and jsonb_typeof(x.snapshot -> 'minions') = 'array'
    and exists (select 1 from jsonb_array_elements(x.snapshot -> 'minions') m where m ->> 'cardId' = p_card)
  group by r.id, r.author, r.hero_id, r.seed, r.live, r.benched
  order by r.id
$$;

-- Bench them. Returns how many runs were newly benched. A run benched earlier keeps its first reason.
create or replace function public.pool_bench_card(p_card text, p_before timestamptz, p_over int, p_reason text)
returns int
language plpgsql security definer set search_path = public as $$
declare v int;
begin
  if coalesce(btrim(p_reason), '') = '' then raise exception 'pool_bench_card needs a reason'; end if;
  perform pg_advisory_xact_lock(hashtext('public.pool_refresh_dirty'));
  update public.pool_runs r set benched = p_reason, eligible = false, updated_at = now()
  from public.pool_bench_matches(p_card, p_before, p_over) m
  where r.id = m.run_id and r.benched is null;
  get diagnostics v = row_count;
  if v > 0 then
    perform public.pool_live_refresh();
    perform public.pool_strength_refresh(null, null, null);
    perform public.pool_strength_hist_refresh();
  end if;
  return v;
end $$;

revoke all on function public.pool_bench_matches(text, timestamptz, int) from public, anon, authenticated;
revoke all on function public.pool_bench_card(text, timestamptz, int, text) from public, anon, authenticated;

-- ── 4. Start: Conductor boards from before v0.2.25 (published 2026-12-05 15:58:23 UTC) that score over 90 ─────────
select public.pool_bench_card('n2_conductor', '2026-12-05 15:58:23+00', 90,
  'conductor-pre-0.2.25: a Conductor board over 90 recorded before "Improves for every Conductor played" (owner 2026-12-10)');

commit;

notify pgrst, 'reload schema';
