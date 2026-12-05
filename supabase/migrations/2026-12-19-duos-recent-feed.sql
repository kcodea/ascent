-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════
-- RANKED DUOS IN THE PUBLIC RECENT GAMES FEED (2026-12-03, feat/duos-recent-feed; R-DUOS-RECENT-FEED-01).
-- Owner 2026-12-03: "ranked duos should definitely be captured and shown as ranked solos are".
--
-- APPLY ORDER: after 2026-11-13-duos-match-history.sql (the table) and 2026-10-25-versus-test-bots.sql (the bot
-- registry and `versus_group_matches.dev_forced`). Idempotent (create or replace + re-grant). Additive: the table and its
-- RLS are unchanged. No Edge Function, no Worker deploy. A web build without the feed never calls it; a build with it falls
-- back to the player's own Duos games while this file is not applied.
-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════
--
-- `duos_match_history` stays readable only by the players who were in each game (RLS). This SECURITY DEFINER read is the
-- ONE public window onto it: the latest finished RANKED DUOS games (Versus Duos stays private: it is a friends' table, the
-- same way 1v1 Versus is shown nowhere), newest first, at most 200 a page.
--
-- WHAT IT RETURNS: exactly the columns the Duos list and card read (`asDuosGameRow`): match_id, mode, started_at,
-- completed_at, end_round, rank (the live team's rating change) and record (every team's name, placement and fate, each
-- member's name, hero, final board and, for a live player, their user id). That is the solo Ranked feed's parity: its rows
-- already show every player's handle, user id, hero, board, runes, placement and the rank it was played at, to any
-- session. NOT returned: `players`, `team_id`, `set_id`, `source`; no emails, nothing from auth.
--
-- WHO CAN READ IT: `authenticated` only, the solo feed's rule (2026-11-09-security-reads-need-session.sql moved
-- run_telemetry off bare `anon`). Every player has a session: the game signs in anonymously at boot, and an anonymous guest
-- is the `authenticated` role. The bare `anon` key (no session) is refused, as it is for run_telemetry.
--
-- WHAT IS LEFT OUT: test tables only. A match a host forced with the dev tuner (`versus_group_matches.dev_forced`), and a
-- game with a registered test bot (`versus_test_bots`) among its players. The solo feed has no other filter (a guest
-- without a handle, a Claudebot account still show there), so neither does this one.
--
-- Rollback:
--   drop function if exists public.duos_recent_feed(int, int);
--
-- Verify after applying (false, true, then rows):
--   select has_function_privilege('anon', 'public.duos_recent_feed(int, int)', 'execute');
--   select has_function_privilege('authenticated', 'public.duos_recent_feed(int, int)', 'execute');
--   select match_id, completed_at from public.duos_recent_feed(5, 0);

create index if not exists duos_match_history_mode_completed
  on public.duos_match_history (mode, completed_at desc);

create or replace function public.duos_recent_feed(p_limit int default 200, p_offset int default 0)
returns table (
  match_id      uuid,
  mode          text,
  started_at    timestamptz,
  completed_at  timestamptz,
  end_round     int,
  rank          jsonb,
  record        jsonb
)
language sql
stable
security definer
set search_path = public
as $$
  select h.match_id, h.mode, h.started_at, h.completed_at, h.end_round, h.rank, h.record
  from public.duos_match_history h
  where h.mode = 'ranked_duos'
    and not exists (select 1 from public.versus_group_matches g where g.id = h.match_id and g.dev_forced)
    and not exists (select 1 from public.versus_test_bots b where b.bot_user = any(h.players))
  order by h.completed_at desc, h.match_id
  limit greatest(1, least(coalesce(p_limit, 200), 200))
  offset greatest(0, least(coalesce(p_offset, 0), 10000));
$$;

revoke all on function public.duos_recent_feed(int, int) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on function public.duos_recent_feed(int, int) from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant execute on function public.duos_recent_feed(int, int) to authenticated';
  end if;
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.duos_recent_feed(int, int) to service_role';
  end if;
end $$;
