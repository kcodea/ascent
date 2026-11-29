-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════
-- THE DEV DASHBOARD, ROUND THREE (2026-11-28, feat/dash-players-and-fun-stats): live players by name, a players table,
-- a per-player panel and the fun stats. Additive, idempotent, safe to re-run. APPLY AFTER 2026-11-27-analytics-dashboard.sql,
-- 2026-11-29-analytics-v2.sql and 2026-11-30-analytics-exclude-test-guests.sql (it reuses their `analytics` schema and
-- helpers: excluded_users, first_game_at, range_of, buckets, safe_tz). No Edge Function. Nothing in the game calls these.
-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════
--
-- Owner 2026-11-28: "Let me see the player names of players live and in game, show playtime by players etc and average
-- game length by players ... Give me fun insights that are shareable ... ales cast, minions consumed, biggest minion".
--
--   public.analytics_live(tz)                     WHO IS ON NOW, BY NAME: every account the friends hub saw in the last
--                                                 5 minutes (player_presence), with its handle (profiles.author +
--                                                 discriminator), status, presence mode and the game status the client
--                                                 beats (player_presence.game: mode, hero, round, phase, place, ...), plus
--                                                 who is watching (spectate_presence, last 3 minutes).
--   public.analytics_roster(from, to, tz)         THE PLAYERS TABLE: one row per account with a finished game in the
--                                                 range: games, play time, average game, best and average place, per mode,
--                                                 first game ever, last game in the range, last seen by the hub, rank now.
--   public.analytics_player(user, from, to, tz)   ONE PLAYER: totals, play time per bucket, modes, heroes, tribes, their
--                                                 fun stats, records (biggest minion, longest game) and recent games.
--   public.analytics_fun(from, to, tz)            THE FUN STATS: run totals the game already records for every settled
--                                                 game (progression_results.facts.metrics: Dwarven Ales cast, Rubies
--                                                 played, Shop minions Consumed, Shouts, ...) summed lobby-wide and per
--                                                 player, the best single game of each, and Career records (biggest final
--                                                 board minion, longest game, most rounds, top MVP damage, most play time).
--
-- Same contract as rounds one and two: one small aggregated jsonb each, SECURITY DEFINER with a pinned search_path,
-- EXECUTE for service_role ONLY. Test bots, Claudebots and nameless test guests are excluded through
-- analytics.excluded_users(). No email is ever read (auth.users is not touched), no message body, no free text beyond
-- the public handle.
--
-- PLAY TIME (what "game length" means here): the game's ACTIVE PLAY CLOCK (packages/ui/src/activePlayClock.ts): time the
-- tab was visible and focused with a game on screen, no single step over 60 s. Lobby games carry it in
-- `run_history.entry.activeMs` (since 2026-10-09), Practice in `practice_games.tp_active_ms`. Versus, Ranked Duos and the
-- tutorial record NO play clock, so they count as games but never as time. A clock over 4 hours is treated as a clock
-- error and left out of every time number (the longest real games are well under an hour).
--
-- FUN STATS SOURCE: `progression_results.facts` is the fact document every settled game sends (facts version 2+, since
-- 2026-09-28), and `facts.metrics` are the achievement observer's run counters (packages/sim/src/achievementMetrics.ts,
-- RUN_METRICS in packages/progression/src/achievements.ts). Ranked, Practice and Versus settle it; the tutorial is left
-- out (scripted). An unrated lobby settles no progression, so its games have no fun stats. Some counters are newer than
-- others (the tribe and mechanic batch arrived 2026-11-20), so each stat says from when the range has it.
--
-- COST: every read is a time-index range scan (run_history_created_at, progression_results_settled_at, practice_games
-- (created_at)) that keeps only scalars per row: the Career entry and the fact document are each opened once per row
-- (jsonb_to_record / one `->` into a lateral that is never flattened), so nothing wide is sorted or spilled. Measured with
-- apps/dash/scripts/bench-analytics.mts (see apps/dash/README.md). Each read sets work_mem 16 MB so All time sorts in
-- memory on the Free plan. No backfill, no rollup table.
--
-- ROLLBACK:
--   drop function if exists public.analytics_live(text);
--   drop function if exists public.analytics_roster(date, date, text);
--   drop function if exists public.analytics_player(uuid, date, date, text);
--   drop function if exists public.analytics_fun(date, date, text);
--   drop function if exists analytics.live(text); drop function if exists analytics.roster(date, date, text);
--   drop function if exists analytics.player(uuid, date, date, text); drop function if exists analytics.fun(date, date, text);
--   drop function if exists analytics.timed_games(timestamptz, timestamptz, uuid); drop function if exists analytics.career_rows(timestamptz, timestamptz, uuid);
--   drop function if exists analytics.fun_agg(timestamptz, timestamptz, uuid); drop function if exists analytics.fun_when(uuid, text, bigint, timestamptz, timestamptz);
--   drop function if exists analytics.safe_int(text); drop function if exists analytics.safe_ms(text); drop function if exists analytics.obj(jsonb);
--   drop function if exists analytics.season_now();

-- ── 1. Small helpers ───────────────────────────────────────────────────────────────────────────────────────
-- These three run once per row (or per minion on a board), so they must be INLINED by the planner: plain SQL, immutable,
-- no SET clause (a SET clause turns every call into a real function call, which the bench measured at several seconds on
-- an All time read). Their search_path cannot matter because every operator, cast and function in them is written with
-- its pg_catalog schema.
-- A client-written count as a number, or null when it is not a plain non-negative integer (never an error: one odd row
-- must not take the page down). Nine digits at most (every run counter's cap is 100 million or less).
create or replace function analytics.safe_int(p text)
returns bigint language sql immutable as $$
  select case when p operator(pg_catalog.~) '^[0-9]{1,9}$' then pg_catalog.int8(p) end
$$;

-- A play clock in ms, or null when missing, not a number, zero, or over 4 hours (a clock error, not a game).
create or replace function analytics.safe_ms(p text)
returns bigint language sql immutable as $$
  select case when p operator(pg_catalog.~) '^[0-9]{1,10}(\.[0-9]+)?$'
    and pg_catalog.numeric(p) operator(pg_catalog.>) 0 and pg_catalog.numeric(p) operator(pg_catalog.<=) 14400000
    then pg_catalog.int8(pg_catalog.round(pg_catalog.numeric(p))) end
$$;

-- A json object, or {} (jsonb_to_record refuses anything else).
create or replace function analytics.obj(p jsonb)
returns jsonb language sql immutable as $$
  select case when pg_catalog.jsonb_typeof(p) operator(pg_catalog.=) 'object' then p else pg_catalog.jsonb('{}') end
$$;

-- The current ranked season (the newest one with a result).
create or replace function analytics.season_now()
returns int language sql stable set search_path = public, pg_temp as $$
  select max(season) from public.rank_results
$$;

-- ── 2. Every finished game with its play clock (one row per account per game) ─────────────────────────────────
-- analytics.player_games' rows plus `active_ms` (null = no clock: Versus, Ranked Duos, the tutorial, older games) and the
-- Career's final-board top tribe. `p_user` (optional) narrows every branch to one account.
create or replace function analytics.timed_games(p_from timestamptz, p_to timestamptz, p_user uuid default null)
returns table (mode text, game_key text, user_id uuid, at timestamptz, hero_id text, placement int, seats int, active_ms bigint, tribe text)
language sql stable set search_path = public, pg_temp as $$
  select x.* from (
    select case when h.mode = 'lobby' then case when e.unrated is not null then 'unrated_lobby' else 'ranked' end else 'other' end,
           'rh:' || h.id, h.user_id, h.created_at, h.hero_id, h.placement, 8,
           analytics.safe_ms(e."activeMs"), nullif(e."dominantTribe", '')
      from public.run_history h
      cross join lateral jsonb_to_record(analytics.obj(h.entry)) as e ("activeMs" text, unrated text, "dominantTribe" text)
      where h.created_at >= p_from and h.created_at < p_to and (p_user is null or h.user_id = p_user)
    union all
    select 'practice', 'pg:' || p.id, p.user_id, p.created_at, p.hero_id, p.placement, 8, analytics.safe_ms(p.tp_active_ms), null
      from public.practice_games p
      where p.created_at >= p_from and p.created_at < p_to and (p_user is null or p.user_id = p_user)
    union all
    select 'versus_duel', 'vm:' || m.id, s.uid, m.completed_at, s.hero,
           case when m.winner_seat is null then null when m.winner_seat = s.seat then 1 else 2 end, 2, null::bigint, null
      from public.versus_matches m
      cross join lateral (values ('p1', m.p1_user, m.p1_hero), ('p2', m.p2_user, m.p2_hero)) as s (seat, uid, hero)
      where m.phase = 'complete' and m.completed_at >= p_from and m.completed_at < p_to and (p_user is null or s.uid = p_user)
    union all
    select case coalesce(g.options->>'mode', '') when 'duos' then 'versus_duos' when 'ranked_duos' then 'ranked_duos' else 'versus_group' end,
           'vg:' || g.id, s.user_id, g.completed_at, s.hero, s.placement,
           case when coalesce(g.options->>'mode', '') in ('duos', 'ranked_duos') then 4 else g.seat_count end, null::bigint, null
      from public.versus_group_matches g
      join public.versus_group_seats s on s.match_id = g.id
      where g.phase = 'complete' and not coalesce(g.dev_forced, false) and g.completed_at >= p_from and g.completed_at < p_to
        and (p_user is null or s.user_id = p_user)
    union all
    select 'tutorial', 'tut:' || r.user_id || ':' || r.run_id, r.user_id, r.settled_at, null, r.placement, 8, null::bigint, null
      from public.progression_results r
      where r.mode = 'tutorial' and r.settled_at >= p_from and r.settled_at < p_to and (p_user is null or r.user_id = p_user)
  ) as x (mode, game_key, user_id, at, hero_id, placement, seats, active_ms, tribe)
  where x.user_id is not null and not exists (select 1 from analytics.excluded_users() e where e.user_id = x.user_id)
$$;

-- ── 3. The fun stats, per account ──────────────────────────────────────────────────────────────────────────
-- The run counters the page shows (names in apps/dash/src/fun.ts, which must stay in step with this list). `sum` = added
-- up over games (a game's best is "most in one game"); `max` = already a per-game best ("most in one turn"), so only the
-- record and each player's best mean anything.
--
-- One row per account per counter: the total, the best single game and the first game in the range that carried it (an
-- account that never recorded a counter has no row for it). Shaped for the Free plan's small memory and disk:
--   - each fact document is opened ONCE per game (`facts -> 'metrics'` in a lateral that OFFSET 0 keeps from being
--     flattened, then one jsonb_to_record into plain columns), so no row carries the document further;
--   - the games are aggregated ONE ROW PER ACCOUNT (a column per counter), never one row per game per counter: an
--     unpivot-first version multiplied the rows by the counters and its sort spilled ~1 GB of temp at 15k games (bench);
--   - the account x counter rows are made only after that (a few thousand accounts x 32 counters);
--   - test accounts are dropped from those per-account rows, so no join or sort ever sees a game's fact document.
create or replace function analytics.fun_agg(p_from timestamptz, p_to timestamptz, p_user uuid default null)
returns table (user_id uuid, key text, agg text, total bigint, best bigint, since timestamptz)
language sql stable set search_path = public, pg_temp as $$
  with g as (
    select p.user_id, p.settled_at as at,
    analytics.safe_int(m."alesCast") as v1, analytics.safe_int(m."rubyPlays") as v2, analytics.safe_int(m."consumes") as v3, analytics.safe_int(m."shouts") as v4,
    analytics.safe_int(m."spellsCast") as v5, analytics.safe_int(m."gildsMade") as v6, analytics.safe_int(m."goldSpent") as v7, analytics.safe_int(m."refreshes") as v8,
    analytics.safe_int(m."sells") as v9, analytics.safe_int(m."enemyKills") as v10, analytics.safe_int(m."knockouts") as v11, analytics.safe_int(m."heroDamageDealt") as v12,
    analytics.safe_int(m."echoTriggers") as v13, analytics.safe_int(m."rallies") as v14, analytics.safe_int(m."impSummons") as v15, analytics.safe_int(m."beastSummons") as v16,
    analytics.safe_int(m."discovers") as v17, analytics.safe_int(m."heroPowerUses") as v18, analytics.safe_int(m."flawlessWins") as v19, analytics.safe_int(m."basicRunesForged") as v20,
    analytics.safe_int(m."epicRunesForged") as v21, analytics.safe_int(m."goldSpentTurnMax") as v22, analytics.safe_int(m."alesTurnMax") as v23, analytics.safe_int(m."rubyPlaysTurnMax") as v24,
    analytics.safe_int(m."shoutsTurnMax") as v25, analytics.safe_int(m."spellsTurnMax") as v26, analytics.safe_int(m."hitDamageMax") as v27, analytics.safe_int(m."boardStatsCombatMax") as v28,
    analytics.safe_int(m."consumedStatsMax") as v29, analytics.safe_int(m."combatWinStreakMax") as v30, analytics.safe_int(m."heroDamageCombatMax") as v31, analytics.safe_int(m."enemyKillsCombatMax") as v32
    from public.progression_results p
    cross join lateral (select p.facts -> 'metrics' as m offset 0) x
    cross join lateral jsonb_to_record(analytics.obj(x.m)) as m (
      "alesCast" text, "rubyPlays" text, "consumes" text, "shouts" text, "spellsCast" text, "gildsMade" text,
      "goldSpent" text, "refreshes" text, "sells" text, "enemyKills" text, "knockouts" text, "heroDamageDealt" text,
      "echoTriggers" text, "rallies" text, "impSummons" text, "beastSummons" text, "discovers" text, "heroPowerUses" text,
      "flawlessWins" text, "basicRunesForged" text, "epicRunesForged" text, "goldSpentTurnMax" text, "alesTurnMax" text, "rubyPlaysTurnMax" text,
      "shoutsTurnMax" text, "spellsTurnMax" text, "hitDamageMax" text, "boardStatsCombatMax" text, "consumedStatsMax" text, "combatWinStreakMax" text,
      "heroDamageCombatMax" text, "enemyKillsCombatMax" text)
    where p.settled_at >= p_from and p.settled_at < p_to and p.mode <> 'tutorial' and coalesce(p.facts_version, 0) >= 2
      and (p_user is null or p.user_id = p_user)
      and jsonb_typeof(x.m) = 'object'
  ),
  a as (
    select g.user_id,
    sum(g.v1)::bigint as s1, max(g.v1) as b1, min(g.at) filter (where g.v1 is not null) as f1,
    sum(g.v2)::bigint as s2, max(g.v2) as b2, min(g.at) filter (where g.v2 is not null) as f2,
    sum(g.v3)::bigint as s3, max(g.v3) as b3, min(g.at) filter (where g.v3 is not null) as f3,
    sum(g.v4)::bigint as s4, max(g.v4) as b4, min(g.at) filter (where g.v4 is not null) as f4,
    sum(g.v5)::bigint as s5, max(g.v5) as b5, min(g.at) filter (where g.v5 is not null) as f5,
    sum(g.v6)::bigint as s6, max(g.v6) as b6, min(g.at) filter (where g.v6 is not null) as f6,
    sum(g.v7)::bigint as s7, max(g.v7) as b7, min(g.at) filter (where g.v7 is not null) as f7,
    sum(g.v8)::bigint as s8, max(g.v8) as b8, min(g.at) filter (where g.v8 is not null) as f8,
    sum(g.v9)::bigint as s9, max(g.v9) as b9, min(g.at) filter (where g.v9 is not null) as f9,
    sum(g.v10)::bigint as s10, max(g.v10) as b10, min(g.at) filter (where g.v10 is not null) as f10,
    sum(g.v11)::bigint as s11, max(g.v11) as b11, min(g.at) filter (where g.v11 is not null) as f11,
    sum(g.v12)::bigint as s12, max(g.v12) as b12, min(g.at) filter (where g.v12 is not null) as f12,
    sum(g.v13)::bigint as s13, max(g.v13) as b13, min(g.at) filter (where g.v13 is not null) as f13,
    sum(g.v14)::bigint as s14, max(g.v14) as b14, min(g.at) filter (where g.v14 is not null) as f14,
    sum(g.v15)::bigint as s15, max(g.v15) as b15, min(g.at) filter (where g.v15 is not null) as f15,
    sum(g.v16)::bigint as s16, max(g.v16) as b16, min(g.at) filter (where g.v16 is not null) as f16,
    sum(g.v17)::bigint as s17, max(g.v17) as b17, min(g.at) filter (where g.v17 is not null) as f17,
    sum(g.v18)::bigint as s18, max(g.v18) as b18, min(g.at) filter (where g.v18 is not null) as f18,
    sum(g.v19)::bigint as s19, max(g.v19) as b19, min(g.at) filter (where g.v19 is not null) as f19,
    sum(g.v20)::bigint as s20, max(g.v20) as b20, min(g.at) filter (where g.v20 is not null) as f20,
    sum(g.v21)::bigint as s21, max(g.v21) as b21, min(g.at) filter (where g.v21 is not null) as f21,
    sum(g.v22)::bigint as s22, max(g.v22) as b22, min(g.at) filter (where g.v22 is not null) as f22,
    sum(g.v23)::bigint as s23, max(g.v23) as b23, min(g.at) filter (where g.v23 is not null) as f23,
    sum(g.v24)::bigint as s24, max(g.v24) as b24, min(g.at) filter (where g.v24 is not null) as f24,
    sum(g.v25)::bigint as s25, max(g.v25) as b25, min(g.at) filter (where g.v25 is not null) as f25,
    sum(g.v26)::bigint as s26, max(g.v26) as b26, min(g.at) filter (where g.v26 is not null) as f26,
    sum(g.v27)::bigint as s27, max(g.v27) as b27, min(g.at) filter (where g.v27 is not null) as f27,
    sum(g.v28)::bigint as s28, max(g.v28) as b28, min(g.at) filter (where g.v28 is not null) as f28,
    sum(g.v29)::bigint as s29, max(g.v29) as b29, min(g.at) filter (where g.v29 is not null) as f29,
    sum(g.v30)::bigint as s30, max(g.v30) as b30, min(g.at) filter (where g.v30 is not null) as f30,
    sum(g.v31)::bigint as s31, max(g.v31) as b31, min(g.at) filter (where g.v31 is not null) as f31,
    sum(g.v32)::bigint as s32, max(g.v32) as b32, min(g.at) filter (where g.v32 is not null) as f32
    from g group by g.user_id
  )
  select a.user_id, u.key, u.agg, u.total, u.best, u.since
  from a cross join lateral (values
    ('alesCast', 'sum', a.s1, a.b1, a.f1),
    ('rubyPlays', 'sum', a.s2, a.b2, a.f2),
    ('consumes', 'sum', a.s3, a.b3, a.f3),
    ('shouts', 'sum', a.s4, a.b4, a.f4),
    ('spellsCast', 'sum', a.s5, a.b5, a.f5),
    ('gildsMade', 'sum', a.s6, a.b6, a.f6),
    ('goldSpent', 'sum', a.s7, a.b7, a.f7),
    ('refreshes', 'sum', a.s8, a.b8, a.f8),
    ('sells', 'sum', a.s9, a.b9, a.f9),
    ('enemyKills', 'sum', a.s10, a.b10, a.f10),
    ('knockouts', 'sum', a.s11, a.b11, a.f11),
    ('heroDamageDealt', 'sum', a.s12, a.b12, a.f12),
    ('echoTriggers', 'sum', a.s13, a.b13, a.f13),
    ('rallies', 'sum', a.s14, a.b14, a.f14),
    ('impSummons', 'sum', a.s15, a.b15, a.f15),
    ('beastSummons', 'sum', a.s16, a.b16, a.f16),
    ('discovers', 'sum', a.s17, a.b17, a.f17),
    ('heroPowerUses', 'sum', a.s18, a.b18, a.f18),
    ('flawlessWins', 'sum', a.s19, a.b19, a.f19),
    ('basicRunesForged', 'sum', a.s20, a.b20, a.f20),
    ('epicRunesForged', 'sum', a.s21, a.b21, a.f21),
    ('goldSpentTurnMax', 'max', a.s22, a.b22, a.f22),
    ('alesTurnMax', 'max', a.s23, a.b23, a.f23),
    ('rubyPlaysTurnMax', 'max', a.s24, a.b24, a.f24),
    ('shoutsTurnMax', 'max', a.s25, a.b25, a.f25),
    ('spellsTurnMax', 'max', a.s26, a.b26, a.f26),
    ('hitDamageMax', 'max', a.s27, a.b27, a.f27),
    ('boardStatsCombatMax', 'max', a.s28, a.b28, a.f28),
    ('consumedStatsMax', 'max', a.s29, a.b29, a.f29),
    ('combatWinStreakMax', 'max', a.s30, a.b30, a.f30),
    ('heroDamageCombatMax', 'max', a.s31, a.b31, a.f31),
    ('enemyKillsCombatMax', 'max', a.s32, a.b32, a.f32)
  ) as u (key, agg, total, best, since)
  where u.since is not null and not exists (select 1 from analytics.excluded_users() e where e.user_id = a.user_id)
$$;

-- The first game in [from, to) where `p_user` reached `p_value` on counter `p_key` (the record's date): one probe of the
-- account's own games (progression_results_user_time), so it is cheap however long the range.
create or replace function analytics.fun_when(p_user uuid, p_key text, p_value bigint, p_from timestamptz, p_to timestamptz)
returns timestamptz language sql stable set search_path = public, pg_temp as $$
  select p.settled_at from public.progression_results p
  where p.user_id = p_user and p.settled_at >= p_from and p.settled_at < p_to and p.mode <> 'tutorial' and coalesce(p.facts_version, 0) >= 2
    and analytics.safe_int(p.facts -> 'metrics' ->> p_key) = p_value
  order by p.settled_at limit 1
$$;

-- Career + Practice rows reduced to scalars: the play clock, the round reached, the final board's biggest minion (by
-- Attack + Health), the run's MVP and its PEAK minion (the biggest on the board at any point in the Shop; the client
-- stamps `entry.peak` from 2026-11-28, so older rows have none). The entry is opened once per row (jsonb_to_record).
create or replace function analytics.career_rows(p_from timestamptz, p_to timestamptz, p_user uuid default null)
returns table (user_id uuid, at timestamptz, mode text, hero_id text, ms bigint, wave bigint,
  big_card text, big_atk bigint, big_hp bigint, big_golden boolean,
  mvp_name text, mvp_damage bigint, peak_card text, peak_atk bigint, peak_hp bigint, peak_golden boolean, peak_wave bigint)
language sql stable set search_path = public, pg_temp as $$
  select c.* from (
    select h.user_id, h.created_at, case when e.unrated is not null then 'unrated_lobby' else 'ranked' end, h.hero_id,
           analytics.safe_ms(e."activeMs"), analytics.safe_int(e.wave),
           b.card, b.atk, b.hp, b.golden,
           left(e.mvp ->> 'name', 60), analytics.safe_int(e.mvp ->> 'damage'),
           left(e.peak ->> 'cardId', 80), analytics.safe_int(e.peak ->> 'attack'), analytics.safe_int(e.peak ->> 'health'),
           coalesce(e.peak ->> 'golden', '') = 'true', analytics.safe_int(e.peak ->> 'wave')
      from public.run_history h
      cross join lateral jsonb_to_record(analytics.obj(h.entry)) as e ("activeMs" text, unrated text, wave text, board jsonb, mvp jsonb, peak jsonb)
      left join lateral (
        select left(m ->> 'cardId', 80) as card, analytics.safe_int(m ->> 'attack') as atk, analytics.safe_int(m ->> 'health') as hp,
               coalesce(m ->> 'golden', '') = 'true' as golden
        from jsonb_array_elements(case when jsonb_typeof(e.board -> 'minions') = 'array' then e.board -> 'minions' else '[]'::jsonb end) as m
        where m ->> 'cardId' is not null
        order by coalesce(analytics.safe_int(m ->> 'attack'), 0) + coalesce(analytics.safe_int(m ->> 'health'), 0) desc
        limit 1) b on true
      where h.created_at >= p_from and h.created_at < p_to and h.mode = 'lobby' and (p_user is null or h.user_id = p_user)
    union all
    select p.user_id, p.created_at, 'practice', p.hero_id, analytics.safe_ms(p.tp_active_ms), p.wave::bigint,
           b.card, b.atk, b.hp, b.golden, null, null, null, null, null, false, null
      from public.practice_games p
      left join lateral (
        select left(m ->> 'cardId', 80) as card, analytics.safe_int(m ->> 'attack') as atk, analytics.safe_int(m ->> 'health') as hp,
               coalesce(m ->> 'golden', '') = 'true' as golden
        from jsonb_array_elements(case when jsonb_typeof(p.final_board -> 'minions') = 'array' then p.final_board -> 'minions' else '[]'::jsonb end) as m
        where m ->> 'cardId' is not null
        order by coalesce(analytics.safe_int(m ->> 'attack'), 0) + coalesce(analytics.safe_int(m ->> 'health'), 0) desc
        limit 1) b on true
      where p.created_at >= p_from and p.created_at < p_to and p.user_id is not null and (p_user is null or p.user_id = p_user)
  ) as c (user_id, at, mode, hero_id, ms, wave, big_card, big_atk, big_hp, big_golden, mvp_name, mvp_damage, peak_card, peak_atk, peak_hp, peak_golden, peak_wave)
  where not exists (select 1 from analytics.excluded_users() e where e.user_id = c.user_id)
$$;

-- ── 4. LIVE NOW, BY NAME ───────────────────────────────────────────────────────────────────────────────────────
create or replace function analytics.live(p_tz text)
returns jsonb language plpgsql stable set search_path = public, pg_temp as $$
declare
  v_season int := analytics.season_now();
  v_out jsonb;
begin
  with ex as (select user_id from analytics.excluded_users()),
  on_now as (
    select p.user_id, p.status, p.mode, p.game, p.updated_at
    from public.player_presence p
    where p.status <> 'offline' and p.updated_at > now() - interval '5 minutes' and p.user_id not in (select user_id from ex)
  ),
  watch as (
    select s.user_id, max(s.at) as at from public.spectate_presence s
    where s.at > now() - interval '3 minutes' and s.user_id not in (select user_id from ex) group by 1
  )
  select jsonb_build_object(
    'tz', analytics.safe_tz(p_tz), 'at', now(),
    'counts', jsonb_build_object('online', (select count(*) from on_now), 'inGame', (select count(*) from on_now where status = 'in_game'),
      'watching', (select count(*) from watch)),
    'players', coalesce((select jsonb_agg(x.o order by x.k1, x.k2) from (
        select (o.status = 'in_game') is not true as k1, lower(coalesce(pf.author, 'zzz')) as k2,
          jsonb_build_object('id', o.user_id, 'name', pf.author, 'tag', pf.discriminator, 'status', o.status, 'mode', o.mode,
            'game', case when jsonb_typeof(o.game) = 'object' then o.game end, 'seen', o.updated_at,
            'watching', exists (select 1 from watch w where w.user_id = o.user_id),
            'level', pf.account_level, 'division', case when v_season is not null and pf.rank_season = v_season then pf.rank_division end) as o
        from on_now o left join public.profiles pf on pf.user_id = o.user_id
        order by 1, 2 limit 300) x), '[]'::jsonb),
    'watchers', coalesce((select jsonb_agg(jsonb_build_object('id', w.user_id, 'name', pf.author, 'tag', pf.discriminator, 'at', w.at) order by w.at desc)
      from (select * from watch order by at desc limit 100) w left join public.profiles pf on pf.user_id = w.user_id), '[]'::jsonb)
  ) into v_out;
  return v_out;
end $$;

-- ── 5. THE PLAYERS TABLE ───────────────────────────────────────────────────────────────────────────────────────
-- The 300 accounts with the most finished games in the range (about 150 kB at most). Per mode: [games, timed games, active ms, best place,
-- placement sum, placed games] so the page can filter by mode without another read. The overall average place is over
-- the 8-seat modes only (a 1v1 "2nd" is not a lobby 2nd).
create or replace function analytics.roster(p_from date, p_to date, p_tz text)
returns jsonb language plpgsql stable set search_path = public, pg_temp as $$
declare
  r   record;
  v_season int := analytics.season_now();
  v_out jsonb;
begin
  select * into r from analytics.range_of(p_from, p_to, p_tz);
  with
  g as (select * from analytics.timed_games(r.from_ts, r.to_ts)),
  per_mode as (
    select g.user_id, g.mode, count(*) as games, count(g.active_ms) as timed, coalesce(sum(g.active_ms), 0) as ms, min(g.placement) as best,
      coalesce(sum(g.placement) filter (where g.seats = 8), 0) as psum, count(g.placement) filter (where g.seats = 8) as pn, max(g.at) as last_at
    from g group by 1, 2
  ),
  per_user as (
    select pm.user_id, sum(pm.games) as games, sum(pm.timed) as timed, sum(pm.ms) as ms,
      min(pm.best) filter (where pm.mode in ('ranked', 'unrated_lobby', 'practice')) as best8,
      sum(pm.psum) as psum, sum(pm.pn) as pn, max(pm.last_at) as last_at,
      jsonb_object_agg(pm.mode, jsonb_build_array(pm.games, pm.timed, pm.ms, pm.best, pm.psum, pm.pn)) as modes
    from per_mode pm group by 1 order by 2 desc, 4 desc limit 300
  ),
  firsts as (select f.user_id, f.first_at from analytics.first_game_at() f where f.user_id in (select user_id from per_user))
  select jsonb_build_object(
    'tz', r.tz, 'from', r.first_day, 'to', r.last_day,
    'totals', jsonb_build_object('players', (select count(distinct user_id) from g), 'games', (select count(*) from g),
      'timedGames', (select count(active_ms) from g), 'activeMs', (select coalesce(sum(active_ms), 0) from g)),
    'players', coalesce((select jsonb_agg(jsonb_build_object(
        'id', u.user_id, 'name', pf.author, 'tag', pf.discriminator, 'games', u.games, 'timed', u.timed, 'ms', u.ms,
        'best', u.best8, 'avgPlace', case when u.pn > 0 then round(u.psum::numeric / u.pn, 2) end,
        'firstAt', f.first_at, 'lastGameAt', u.last_at, 'lastSeenAt', pp.updated_at,
        'online', pp.status is not null and pp.status <> 'offline' and pp.updated_at > now() - interval '5 minutes',
        'division', case when v_season is not null and pf.rank_season = v_season then pf.rank_division end, 'level', pf.account_level,
        'modes', u.modes) order by u.games desc, u.ms desc)
      from per_user u
      left join public.profiles pf on pf.user_id = u.user_id
      left join firsts f on f.user_id = u.user_id
      left join public.player_presence pp on pp.user_id = u.user_id), '[]'::jsonb)
  ) into v_out;
  return v_out;
end $$;

-- ── 6. ONE PLAYER ──────────────────────────────────────────────────────────────────────────────────────────────
create or replace function analytics.player(p_user uuid, p_from date, p_to date, p_tz text)
returns jsonb language plpgsql stable set search_path = public, pg_temp as $$
declare
  r   record;
  v_season int := analytics.season_now();
  v_out jsonb;
begin
  if p_user is null or exists (select 1 from analytics.excluded_users() e where e.user_id = p_user) then
    return jsonb_build_object('found', false);
  end if;
  select * into r from analytics.range_of(p_from, p_to, p_tz);
  with
  g as (select * from analytics.timed_games(r.from_ts, r.to_ts, p_user)),
  car as (select * from analytics.career_rows(r.from_ts, r.to_ts, p_user)),
  fun as (select f.*, analytics.fun_when(p_user, f.key, f.best, r.from_ts, r.to_ts) as best_at
          from analytics.fun_agg(r.from_ts, r.to_ts, p_user) f where coalesce(f.best, 0) > 0)
  select jsonb_build_object(
    'found', true, 'tz', r.tz, 'from', r.first_day, 'to', r.last_day, 'bucket', r.bucket,
    'id', p_user, 'name', pf.author, 'tag', pf.discriminator, 'level', pf.account_level,
    'division', case when v_season is not null and pf.rank_season = v_season then pf.rank_division end,
    -- the first finished game ever, any mode (scalar columns only, so no entry is opened)
    'firstAt', least(
      (select min(h.created_at) from public.run_history h where h.user_id = p_user),
      (select min(p.created_at) from public.practice_games p where p.user_id = p_user),
      (select min(m.completed_at) from public.versus_matches m where m.phase = 'complete' and (m.p1_user = p_user or m.p2_user = p_user)),
      (select min(g.completed_at) from public.versus_group_matches g join public.versus_group_seats s on s.match_id = g.id
        where s.user_id = p_user and g.phase = 'complete' and not coalesce(g.dev_forced, false)),
      (select min(t.settled_at) from public.progression_results t where t.user_id = p_user and t.mode = 'tutorial')),
    'presence', (select jsonb_build_object('status', case when pp.status <> 'offline' and pp.updated_at > now() - interval '5 minutes' then pp.status else 'offline' end,
        'mode', pp.mode, 'seen', pp.updated_at, 'game', case when jsonb_typeof(pp.game) = 'object' and pp.updated_at > now() - interval '5 minutes' then pp.game end)
      from public.player_presence pp where pp.user_id = p_user),
    'totals', (select jsonb_build_object('games', count(*), 'timed', count(active_ms), 'ms', coalesce(sum(active_ms), 0),
        'best', min(placement) filter (where seats = 8), 'avgPlace', round(avg(placement) filter (where seats = 8), 2),
        'firsts', count(*) filter (where placement = 1 and seats = 8), 'top4', count(*) filter (where placement <= 4 and seats = 8),
        'lastAt', max(at)) from g),
    'series', coalesce((select jsonb_agg(jsonb_build_object('t', to_char(s.b, 'YYYY-MM-DD"T"HH24:MI'), 'games', coalesce(x.n, 0), 'ms', coalesce(x.ms, 0)) order by s.b)
      from analytics.buckets(r.first_day, r.last_day, r.today, r.tz, r.bucket) s
      left join (select date_trunc(r.bucket, g.at at time zone r.tz) as b, count(*) as n, sum(g.active_ms) as ms from g group by 1) x on x.b = s.b), '[]'::jsonb),
    'modes', coalesce((select jsonb_agg(jsonb_build_object('mode', m.mode, 'games', m.n, 'timed', m.timed, 'ms', m.ms, 'best', m.best, 'avgPlace', m.avg) order by m.n desc)
      from (select mode, count(*) as n, count(active_ms) as timed, coalesce(sum(active_ms), 0) as ms, min(placement) as best, round(avg(placement), 2) as avg
            from g group by mode) m), '[]'::jsonb),
    'heroes', coalesce((select jsonb_agg(jsonb_build_object('heroId', h.hero_id, 'games', h.n, 'avgPlace', h.avg, 'firsts', h.f) order by h.n desc, h.hero_id)
      from (select hero_id, count(*) as n, round(avg(placement) filter (where seats = 8), 2) as avg, count(*) filter (where placement = 1 and seats = 8) as f
            from g where hero_id is not null group by hero_id order by 2 desc, 1 limit 6) h), '[]'::jsonb),
    'tribes', coalesce((select jsonb_agg(jsonb_build_object('tribe', t.tribe, 'games', t.n, 'avgPlace', t.avg) order by t.n desc, t.tribe)
      from (select tribe, count(*) as n, round(avg(placement), 2) as avg from g where tribe is not null group by tribe order by 2 desc, 1 limit 5) t), '[]'::jsonb),
    'fun', coalesce((select jsonb_object_agg(f.key, jsonb_build_object('agg', f.agg, 'total', f.total, 'best', f.best,
        'since', f.since, 'bestAt', f.best_at)) from fun f), '{}'::jsonb),
    'records', jsonb_build_object(
      'biggest', (select jsonb_build_object('cardId', c.big_card, 'attack', c.big_atk, 'health', c.big_hp, 'golden', c.big_golden, 'at', c.at, 'heroId', c.hero_id, 'mode', c.mode)
        from car c where c.big_card is not null order by coalesce(c.big_atk, 0) + coalesce(c.big_hp, 0) desc, c.at limit 1),
      'peak', (select jsonb_build_object('cardId', c.peak_card, 'attack', c.peak_atk, 'health', c.peak_hp, 'golden', c.peak_golden, 'wave', c.peak_wave, 'at', c.at, 'heroId', c.hero_id)
        from car c where c.peak_card is not null order by coalesce(c.peak_atk, 0) + coalesce(c.peak_hp, 0) desc, c.at limit 1),
      'longest', (select jsonb_build_object('ms', c.ms, 'at', c.at, 'heroId', c.hero_id, 'mode', c.mode) from car c where c.ms is not null order by c.ms desc, c.at limit 1),
      'rounds', (select jsonb_build_object('wave', c.wave, 'at', c.at, 'heroId', c.hero_id, 'mode', c.mode) from car c where c.wave is not null order by c.wave desc, c.at limit 1),
      'mvp', (select jsonb_build_object('name', c.mvp_name, 'damage', c.mvp_damage, 'at', c.at, 'heroId', c.hero_id) from car c where c.mvp_damage is not null order by c.mvp_damage desc, c.at limit 1)),
    'recent', coalesce((select jsonb_agg(jsonb_build_object('at', x.at, 'mode', x.mode, 'heroId', x.hero_id, 'placement', x.placement, 'seats', x.seats, 'ms', x.active_ms) order by x.at desc)
      from (select * from g order by at desc limit 12) x), '[]'::jsonb)
  ) into v_out
  from (select 1) one left join public.profiles pf on pf.user_id = p_user;
  return v_out;
end $$;

-- ── 7. THE FUN STATS ───────────────────────────────────────────────────────────────────────────────────────────
create or replace function analytics.fun(p_from date, p_to date, p_tz text)
returns jsonb language plpgsql stable set search_path = public, pg_temp as $$
declare
  r   record;
  v_out jsonb;
begin
  select * into r from analytics.range_of(p_from, p_to, p_tz);
  with
  -- per account per counter: the sum, the best game and the first game in the range that carried it. Input is streamed
  -- (one row per game per counter) into a hash of accounts x counters, small; only plain numbers are aggregated, so it
  -- stays in memory.
  pu as (select * from analytics.fun_agg(r.from_ts, r.to_ts)),
  rk as (
    select pu.*, row_number() over (partition by pu.key order by case when pu.agg = 'max' then pu.best else pu.total end desc nulls last, pu.user_id) as rt,
      row_number() over (partition by pu.key order by pu.best desc nulls last, pu.since, pu.user_id) as rb
    from pu
  ),
  -- the record's game: one index probe per counter into the holder's own games (progression_results_user_time)
  rec as (
    select rk.key, rk.user_id, rk.best, analytics.fun_when(rk.user_id, rk.key, rk.best, r.from_ts, r.to_ts) as at
    from rk where rk.rb = 1 and coalesce(rk.best, 0) > 0
  ),
  stats as (
    select rk.key, jsonb_build_object(
        'agg', max(rk.agg), 'total', coalesce(sum(rk.total), 0), 'players', count(*) filter (where coalesce(rk.total, 0) > 0),
        'since', min(rk.since),
        'top', coalesce(jsonb_agg(jsonb_build_object('id', rk.user_id, 'name', pf.author, 'tag', pf.discriminator, 'total', rk.total,
            'best', rk.best) order by rk.rt) filter (where rk.rt <= 5 and coalesce(rk.best, 0) > 0), '[]'::jsonb),
        'best', (select jsonb_build_object('id', rc.user_id, 'name', bp.author, 'tag', bp.discriminator, 'value', rc.best, 'at', rc.at)
          from rec rc left join public.profiles bp on bp.user_id = rc.user_id where rc.key = rk.key)) as o
    from rk left join public.profiles pf on pf.user_id = rk.user_id and rk.rt <= 5
    group by rk.key
  ),
  -- Career + Practice records: scalars only, so the materialized rows stay small.
  car as materialized (select * from analytics.career_rows(r.from_ts, r.to_ts)),
  who as (select pf.user_id, pf.author, pf.discriminator from public.profiles pf where pf.user_id in (select user_id from car))
  select jsonb_build_object(
    'tz', r.tz, 'from', r.first_day, 'to', r.last_day,
    'stats', coalesce((select jsonb_object_agg(s.key, s.o) from stats s), '{}'::jsonb),
    'games', (select count(*) from car),
    'timedGames', (select count(ms) from car),
    'activeMs', (select coalesce(sum(ms), 0) from car),
    'players', (select count(distinct user_id) from car),
    'records', jsonb_build_object(
      'biggest', coalesce((select jsonb_agg(jsonb_build_object('id', c.user_id, 'name', w.author, 'tag', w.discriminator, 'cardId', c.big_card,
          'attack', c.big_atk, 'health', c.big_hp, 'golden', c.big_golden, 'at', c.at, 'heroId', c.hero_id, 'mode', c.mode) order by c.k desc, c.at)
        from (select car.*, coalesce(big_atk, 0) + coalesce(big_hp, 0) as k from car where big_card is not null order by k desc, at limit 5) c
        left join who w on w.user_id = c.user_id), '[]'::jsonb),
      'peak', coalesce((select jsonb_agg(jsonb_build_object('id', c.user_id, 'name', w.author, 'tag', w.discriminator, 'cardId', c.peak_card,
          'attack', c.peak_atk, 'health', c.peak_hp, 'golden', c.peak_golden, 'wave', c.peak_wave, 'at', c.at, 'heroId', c.hero_id) order by c.k desc, c.at)
        from (select car.*, coalesce(peak_atk, 0) + coalesce(peak_hp, 0) as k from car where peak_card is not null order by k desc, at limit 5) c
        left join who w on w.user_id = c.user_id), '[]'::jsonb),
      'peakGames', (select count(*) from car where peak_card is not null),
      'longest', coalesce((select jsonb_agg(jsonb_build_object('id', c.user_id, 'name', w.author, 'tag', w.discriminator, 'ms', c.ms, 'at', c.at,
          'heroId', c.hero_id, 'mode', c.mode) order by c.ms desc, c.at)
        from (select * from car where ms is not null order by ms desc, at limit 5) c left join who w on w.user_id = c.user_id), '[]'::jsonb),
      'rounds', coalesce((select jsonb_agg(jsonb_build_object('id', c.user_id, 'name', w.author, 'tag', w.discriminator, 'wave', c.wave, 'at', c.at,
          'heroId', c.hero_id, 'mode', c.mode) order by c.wave desc, c.at)
        from (select * from car where wave is not null order by wave desc, at limit 3) c left join who w on w.user_id = c.user_id), '[]'::jsonb),
      'mvp', coalesce((select jsonb_agg(jsonb_build_object('id', c.user_id, 'name', w.author, 'tag', w.discriminator, 'card', c.mvp_name,
          'damage', c.mvp_damage, 'at', c.at, 'heroId', c.hero_id) order by c.mvp_damage desc, c.at)
        from (select * from car where mvp_damage is not null order by mvp_damage desc, at limit 3) c left join who w on w.user_id = c.user_id), '[]'::jsonb),
      'playtime', coalesce((select jsonb_agg(jsonb_build_object('id', p.user_id, 'name', w.author, 'tag', w.discriminator, 'ms', p.ms, 'games', p.n) order by p.ms desc)
        from (select user_id, sum(ms) as ms, count(ms) as n from car where ms is not null group by 1 order by 2 desc limit 5) p
        left join who w on w.user_id = p.user_id), '[]'::jsonb))
  ) into v_out;
  return v_out;
end $$;

-- MEMORY, NOT DISK (the Free plan's session work_mem is 2 MB): each read sets its own, like rounds one and two.
alter function analytics.roster(date, date, text) set work_mem = '16MB';
alter function analytics.player(uuid, date, date, text) set work_mem = '16MB';
alter function analytics.fun(date, date, text) set work_mem = '16MB';

-- Nothing in the private schema is callable by anyone but its owner (the wrappers below run as the owner).
do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'analytics' loop
    execute format('revoke all on function %s from public', f);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on function %s from anon', f); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke all on function %s from authenticated', f); end if;
  end loop;
end $$;

-- ── 8. The four entry points (service role only) ────────────────────────────────────────────────────────────────
create or replace function public.analytics_live(p_tz text default 'UTC')
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$ select analytics.live(p_tz) $$;
create or replace function public.analytics_roster(p_from date default null, p_to date default null, p_tz text default 'UTC')
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$ select analytics.roster(p_from, p_to, p_tz) $$;
create or replace function public.analytics_player(p_user uuid, p_from date default null, p_to date default null, p_tz text default 'UTC')
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$ select analytics.player(p_user, p_from, p_to, p_tz) $$;
create or replace function public.analytics_fun(p_from date default null, p_to date default null, p_tz text default 'UTC')
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$ select analytics.fun(p_from, p_to, p_tz) $$;

do $$
declare fn text;
begin
  foreach fn in array array['public.analytics_live(text)', 'public.analytics_roster(date, date, text)',
      'public.analytics_player(uuid, date, date, text)', 'public.analytics_fun(date, date, text)'] loop
    execute format('revoke all on function %s from public', fn);
    if exists (select 1 from pg_roles where rolname = 'anon') then execute format('revoke all on function %s from anon', fn); end if;
    if exists (select 1 from pg_roles where rolname = 'authenticated') then execute format('revoke all on function %s from authenticated', fn); end if;
    if exists (select 1 from pg_roles where rolname = 'service_role') then execute format('grant execute on function %s to service_role', fn); end if;
  end loop;
end $$;
