-- THE LEADERBOARD'S "PLAYED" IS THIS SEASON'S RANKED GAMES (owner 2026-12-15: "The games played should only count games
-- played this season in the leaderboard view"; R-RANK-SEASON-02).
--
-- `profiles.games_played` is a lifetime count the client writes, so after the Season 0 reset the board showed a
-- Bronze I player with hundreds of games. Every settled Ranked game is already a row of `public.rank_results`,
-- stamped with its season, and that table is not readable by players. This function answers, for the players a
-- board lists, how many of those rows the LIVE season holds (`public.rank_season()`).
--
-- Read-only, a count and nothing else, at most 200 ids a call. Idempotent: safe to run again.
create or replace function public.rank_season_games(p_users uuid[])
returns table (user_id uuid, games int)
language sql
stable
security definer
set search_path = public
as $$
  select r.user_id, count(*)::int
  from public.rank_results r
  where r.season = public.rank_season()
    and r.user_id = any (p_users[1:200])
  group by r.user_id
$$;
revoke all on function public.rank_season_games(uuid[]) from public;
grant execute on function public.rank_season_games(uuid[]) to anon, authenticated, service_role;
