-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════
-- THE ROLLING POOL IS 500 RUNS (owner 2026-12-01: "i also want to increase the pool to 500 snapshots now from 250";
-- R-POOL-ROLLING-01 amended)
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════
--
-- Apply with `npm run db:apply -- supabase/migrations/2026-12-09-pool-live-500.sql --yes`, AFTER
-- 2026-11-25-strength-peak-from-round-4.sql (it calls the refresh that file defines).
--
-- A new lobby was seated from the newest 250 eligible recorded runs of its card set
-- (2026-11-22-pool-rolling-window.sql). It is now the newest 500. Measured 2026-12-01 on the live window: 7 accounts,
-- one of them holding 116 of the 250 runs, and every 1 to 100 strength number is a rank among those runs.
--
-- The ONLY change is the number `pool_live_limit()` returns. Everything that seats a table or ranks a run reads the
-- window through `pool_runs.live` (the draw, `pool_runs__pick`, the strength ranking and its histograms, the hub
-- mirror's index, `ops.pool_digest`), so no other function, signature, grant or client changes. This is the procedure
-- the window file names under "To change the number". Idempotent: safe to re-run.
--
-- WHAT FOLLOWS FROM IT:
--  - About 250 older runs come back into the window. Their boards were scored when they were uploaded, some under
--    older balance, and a stored score is never recomputed. RE-SCORE THE POOL RIGHT AFTER THIS FILE:
--    `npm run strength -- fetch && npm run strength -- backfill`, apply
--    `packages/tools/.cache/strength-backfill-v2.sql`, then `select public.pool_refresh_dirty();`.
--  - A run that is not completely scored under the current reference stays unscored (R-LOBBY-20): it counts in no
--    ranking and is seated only where there is no band. `select public.pool_live_unscored();` should read 0 after the
--    re-score.
--  - The hub mirror follows on its next sync (it adds the runs that entered `pool_mirror_index`), and each game client
--    on its next pool fetch. A client still asks for 150 runs per draw (the draw caps itself at 300), now out of 500.
--
-- ROLLBACK: replace `pool_live_limit()` with `select 250`, then the three `select`s below.

begin;

do $$ begin
  if to_regprocedure('public.pool_live_refresh()') is null or to_regprocedure('public.pool_live_limit()') is null then
    raise exception 'apply 2026-11-22-pool-rolling-window.sql before 2026-12-09-pool-live-500.sql';
  end if;
  if to_regprocedure('public.pool_strength_refresh(text[], text[], bigint[])') is null or to_regprocedure('public.pool_strength_hist_refresh()') is null then
    raise exception 'apply the pool strength migrations before 2026-12-09-pool-live-500.sql: the strength refresh functions are missing';
  end if;
end $$;

-- Keep the once-a-minute job out while this runs (it takes the same lock, and locks the two tables in the other order).
select pg_advisory_xact_lock(hashtext('public.pool_refresh_dirty'));
lock table public.pool_runs in access exclusive mode;
lock table public.boards in access exclusive mode;

-- THE number: how many of a set's newest eligible runs a new lobby may be seated from.
create or replace function public.pool_live_limit() returns int
language sql stable as $$ select 500 $$;
revoke all on function public.pool_live_limit() from public, anon, authenticated;

-- Start: re-mark the window, re-rate the live runs among themselves, rebuild the histograms.
select public.pool_live_refresh();
select public.pool_strength_refresh(null, null, null);
select public.pool_strength_hist_refresh();

commit;
