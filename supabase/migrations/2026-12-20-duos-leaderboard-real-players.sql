-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════
-- THE DUOS LEADERBOARD SHOWS REAL PLAYERS, WITH THEIR CHOSEN PORTRAITS (2026-12-04, fix/duos-leaderboard-real-players;
-- R-DUOS-LEADERBOARD-REAL-01).
-- Owner 2026-12-04: "remove the claudebots and non-real players from this. they should also show the player portraits
-- not the heroes that were played, just like ranked does".
--
-- APPLY ORDER: after 2026-11-01-ranked-duos-party.sql (the function this replaces) and
-- 2026-11-30-analytics-exclude-test-guests.sql (`analytics.excluded_users()`, which it reads). Idempotent (create or
-- replace + the same grants). Same signature, same return shape, same ordering and paging. No Edge Function, no Worker.
-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════
--
-- WHAT CHANGES in `duos_leaderboard(p_limit, p_offset)`:
--   1. Each player card gains `avatar` (`profiles.avatar`, the chosen profile picture the Solo board shows). A web build
--      that predates this reads the extra key as nothing; this build falls back to the favourite hero when it is absent.
--   2. A team is listed only when BOTH players are real:
--      (a) both have a `profiles` row (a team with a deleted or never-profiled account showed as "Unnamed team");
--      (b) neither is in `analytics.excluded_users()`: the repo's one definition of "not a player", the dev dashboard's
--          filter. Today that is the registered Versus test bots (`versus_test_bots`), the agent test accounts (handle
--          `ilike 'claudebot%'`) and anonymous guests who never picked a handle.
--   The filter runs BEFORE the limit/offset, so a page is never short because of a hidden team.
--
-- NOT CHANGED: `duos_recent_feed` (2026-12-19, still an open PR) deliberately mirrors the SOLO Recent Games feed, which
-- keeps Claudebot accounts; it already drops forced dev matches and registered test bots.
--
-- Rollback: re-apply section 2 of 2026-11-01-ranked-duos-party.sql.
--
-- Verify after applying (no Claudebot or nameless team; every player card has the avatar key):
--   select t->>'name', p->>'name', p ? 'avatar' from jsonb_array_elements(public.duos_leaderboard(100, 0)) t,
--     jsonb_array_elements(t->'players') p;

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
    where k.season = 3 and k.revision > 0
      and not exists (select 1 from analytics.excluded_users() e where e.user_id in (t.user_lo, t.user_hi))
    order by k.division desc, k.points desc, t.id
    limit least(greatest(coalesce(p_limit, 50), 1), 100) offset greatest(coalesce(p_offset, 0), 0)
  ) q;
$$;

revoke all on function public.duos_leaderboard(int, int) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on function public.duos_leaderboard(int, int) from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'grant execute on function public.duos_leaderboard(int, int) to authenticated';
  end if;
end $$;
