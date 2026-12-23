-- SEASON 1 (owner 2026-12-22: "we're going to wipe cascades snapshots and mmr with this release as well"; Ranked Duos too: "yes").
--
-- The ladder season moves 4 -> 5. `public.rank_season()` is the one place the database keeps it (2027-01-06-season-0.sql), so
-- this one line is the whole change: every function that settles or reads a rank asks it. Players read the name "Season 1",
-- which lives in the client (RANK_SEASON_NAME, packages/sim/src/rank.ts).
--
-- It touches no standing. `select public.archive_rank_season(4);` keeps a copy of every Season 0 standing and then zeroes the
-- solo rows; it runs ONCE at go-live, by hand (docs/rank-season-runbook.md, 6g). Idempotent: safe to run again.
create or replace function public.rank_season()
returns int
language sql
immutable
as $$ select 5 $$;
revoke all on function public.rank_season() from public;
grant execute on function public.rank_season() to anon, authenticated, service_role;
