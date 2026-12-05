-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════
-- THE AETHER CUP: a weekly standings race over every Ranked and Unranked lobby game, paid in Aether (2026-12-02)
-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════
--
-- Apply with `npm run db:apply -- supabase/migrations/2026-12-12-aether-cup.sql --yes`, AFTER 2026-10-18-aether.sql
-- (aether_apply + the ledger), 2026-12-02-mmr-ladder.sql (rank_results) and 2026-10-29-ranked-duos.sql (the Duos
-- tables; the Duos trigger is skipped when they are absent). Then apply 2026-12-12-aether-cup-cron.sql (pg_cron, the
-- weekly payout). Idempotent and additive: no existing function is replaced, so it cannot collide with a concurrent
-- settle_progression / settle_rank change. No Edge Function deploy is needed (the client reads one RPC).
--
-- OWNER (2026-12-02): weekly; counts every Ranked AND Unranked lobby game, solo and Duos (not Versus, Gauntlet, Learn);
-- 1st = 3, 2nd-4th = 1, 5th-8th = 0 (a 1st is 3, not 3 + 1); Duos keep the placement each player receives from the
-- lobby; the week starts Tuesday 10:00 and runs until Monday 23:59; one game qualifies you; ties on points tie UP
-- (1, 2, 2, 4) with no other tiebreak; everyone who plays wins, by percentile band: top 1%, 10%, 25%, 50%, 100%;
-- placeholder prizes in ONE server config; paid automatically at week end through the Aether ledger, never twice.
-- Rules R-CUP-01..05 (packages/rules/src/registry/approved/progression.ts). Mirror: packages/progression/src/aetherCup.ts.
--
-- HOW A GAME ENTERS (the server is the only writer; no client ever sends points):
--  - RANKED SOLO: a trigger on `rank_results`. A row there IS the placement the ladder accepted (settle_rank).
--  - RANKED DUOS: a trigger on `duos_rank_results`: both players of the team score the team's placement.
--  - UNRANKED: a trigger on `run_history` (section 7b). An Unranked lobby game never reaches `rank_results` (it moves no
--    rank), so its finished Career row (`queue = 'unranked'`, `mode = 'lobby'`, its placement) is what enters it, keyed on
--    the row's `upload_key` (the run's seed|finish time, unique per account) so a retried upload never scores twice.
--    The same trust as Ranked: the client reports the placement. `rank_results` rows carrying a `queue` column are
--    still filed by that column.
--  A trigger never fails the settlement that fired it: any Cup error is logged as a warning and the rated game lands.
--  The game counts for the week LIVE AT SETTLE TIME (the server's own clock). A game settled in the gap between Monday's
--  close and Tuesday 10:00 counts for no week.
--
-- HOW A WEEK PAYS: `aether_cup_settle_due()` pays every closed, unpaid week. Two callers: the pg_cron job (hourly at :05,
-- 2026-12-12-aether-cup-cron.sql) and, as a fallback, every standings read. A week pays ONCE: the week row is locked
-- and stamped `settled_at` in the same transaction, each payout is a unique (week, user) row, and `aether_apply`'s
-- (user, 'aether_cup', 'cup:<week>') key refuses a second credit even if everything else were replayed.

-- ── 1. The config: ONE row the owner edits (prizes, points, the clock) ──────────────────────────────────────
-- Mirrors DEFAULT_AETHER_CUP. The prizes were set by the owner on 2026-12-03 (15000 / 7500 / 4000 / 2500 / 500; 2026-12-18-aether-cup-prizes-raise.sql). A retune is an UPDATE of this row; the
-- payout reads it when the week closes (and stamps the copy it used on the week row).
create table if not exists public.aether_cup_config (
  id         int primary key default 1 check (id = 1),
  config     jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.aether_cup_config enable row level security;
drop policy if exists "read aether_cup_config" on public.aether_cup_config;
create policy "read aether_cup_config" on public.aether_cup_config for select using (true);
revoke insert, update, delete on public.aether_cup_config from anon, authenticated;
insert into public.aether_cup_config (id, config) values (1, jsonb_build_object(
  'version', 1,
  'enabled', true,
  'zone', 'America/New_York',
  'startDow', 2,
  'startHour', 10,
  'opensAt', '2026-12-03T10:00:00-05:00',
  'points', jsonb_build_array(3, 1, 1, 1, 0, 0, 0, 0),
  'duosPoints', jsonb_build_array(3, 1, 1, 1),
  'bands', jsonb_build_array(
    jsonb_build_object('id', 'top1', 'topPercent', 1, 'aether', 15000),
    jsonb_build_object('id', 'top10', 'topPercent', 10, 'aether', 7500),
    jsonb_build_object('id', 'top25', 'topPercent', 25, 'aether', 4000),
    jsonb_build_object('id', 'top50', 'topPercent', 50, 'aether', 2500),
    jsonb_build_object('id', 'all', 'topPercent', 100, 'aether', 500))
)) on conflict (id) do nothing;

-- ── 2. The tables ────────────────────────────────────────────────────────────────────────────────────────────
-- A week exists once its first game is recorded. `ends_at` is frozen then, so a later clock retune never moves a
-- running week's close. `settled_at` is the payout stamp.
create table if not exists public.aether_cup_weeks (
  week_id    date primary key,
  starts_at  timestamptz not null,
  ends_at    timestamptz not null,
  settled_at timestamptz,
  players    int,
  config     jsonb
);
create index if not exists aether_cup_weeks_unsettled on public.aether_cup_weeks (ends_at) where settled_at is null;

-- One row per (player, game): the dedupe. `game_key` = '<queue>:<format>:<game id>'.
create table if not exists public.aether_cup_games (
  user_id    uuid not null references auth.users(id) on delete cascade,
  game_key   text not null check (char_length(game_key) between 1 and 200),
  week_id    date not null references public.aether_cup_weeks(week_id),
  queue      text not null check (queue in ('ranked', 'unranked')),
  format     text not null check (format in ('solo', 'duos')),
  placement  int  not null check (placement between 1 and 8),
  points     int  not null check (points >= 0),
  created_at timestamptz not null default now(),
  primary key (user_id, game_key)
);
create index if not exists aether_cup_games_week on public.aether_cup_games (week_id, user_id);

-- The standings: one row per (week, player).
create table if not exists public.aether_cup_entries (
  week_id    date not null references public.aether_cup_weeks(week_id),
  user_id    uuid not null references auth.users(id) on delete cascade,
  points     int  not null default 0 check (points >= 0),
  games      int  not null default 0 check (games >= 0),
  first_at   timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (week_id, user_id)
);
create index if not exists aether_cup_entries_board on public.aether_cup_entries (week_id, points desc);

-- What each player was paid for a closed week: unique per (week, player), the second payout guard.
create table if not exists public.aether_cup_payouts (
  week_id    date not null references public.aether_cup_weeks(week_id),
  user_id    uuid not null references auth.users(id) on delete cascade,
  rank       int  not null,
  points     int  not null,
  games      int  not null,
  players    int  not null,
  band_id    text,
  aether     int  not null check (aether >= 0),
  paid_at    timestamptz not null default now(),
  primary key (week_id, user_id)
);
create index if not exists aether_cup_payouts_user on public.aether_cup_payouts (user_id, week_id desc);

-- Reads go through `aether_cup_standings` (it joins names); the tables themselves: the standings are public, your own
-- games and payouts are yours. No API role writes any of them.
alter table public.aether_cup_weeks enable row level security;
alter table public.aether_cup_games enable row level security;
alter table public.aether_cup_entries enable row level security;
alter table public.aether_cup_payouts enable row level security;
drop policy if exists "read aether_cup_weeks" on public.aether_cup_weeks;
create policy "read aether_cup_weeks" on public.aether_cup_weeks for select using (true);
drop policy if exists "read aether_cup_entries" on public.aether_cup_entries;
create policy "read aether_cup_entries" on public.aether_cup_entries for select using (true);
drop policy if exists "read own aether_cup_games" on public.aether_cup_games;
create policy "read own aether_cup_games" on public.aether_cup_games for select to authenticated using (auth.uid() = user_id);
drop policy if exists "read own aether_cup_payouts" on public.aether_cup_payouts;
create policy "read own aether_cup_payouts" on public.aether_cup_payouts for select to authenticated using (auth.uid() = user_id);
revoke insert, update, delete on public.aether_cup_weeks, public.aether_cup_games, public.aether_cup_entries, public.aether_cup_payouts from anon, authenticated;

-- ── 3. The Aether ledger learns the reason 'aether_cup' ─────────────────────────────────────────────────────
-- ADDITIVE ON PURPOSE: it reads the reasons the live constraint already allows and adds this one, so it cannot drop a
-- reason a later (or concurrent) migration added. Any migration that rewrites this constraint with a fixed list must
-- keep 'aether_cup' in it.
do $$
declare
  v_def  text;
  v_vals text[];
begin
  select pg_get_constraintdef(c.oid) into v_def from pg_constraint c
    where c.conname = 'aether_ledger_reason_check' and c.conrelid = 'public.aether_ledger'::regclass;
  if v_def is null then return; end if;
  select array_agg(m[1] order by ord) into v_vals from regexp_matches(v_def, '''([a-z_]+)''', 'g') with ordinality as t(m, ord);
  if 'aether_cup' = any(v_vals) then return; end if;
  v_vals := v_vals || 'aether_cup'::text;
  alter table public.aether_ledger drop constraint aether_ledger_reason_check;
  -- Written as `reason in ('a', 'b', ...)`, the same shape as every earlier copy, so the next additive reader parses it too.
  execute format('alter table public.aether_ledger add constraint aether_ledger_reason_check check (reason in (%s))',
    (select string_agg(quote_literal(x), ', ' order by o) from unnest(v_vals) with ordinality as u(x, o)));
end;
$$;

-- ── 4. The week at an instant (mirror of cupWeekAt) ─────────────────────────────────────────────────────────
-- The week that starts at the latest `startDow` `startHour`:00 local at or before the instant, and ends at the local
-- midnight 7 days after its start DAY (so Tuesday 10:00 runs until Monday 23:59). `live` is false in the gap.
create or replace function public.aether_cup_week_at(p_at timestamptz, p_cfg jsonb default null)
returns table (week_id date, starts_at timestamptz, ends_at timestamptz, next_starts_at timestamptz, live boolean)
language plpgsql
stable
set search_path = public
as $$
declare
  cfg jsonb := coalesce(p_cfg, (select c.config from public.aether_cup_config c where c.id = 1));
  z   text := coalesce(cfg->>'zone', 'UTC');
  sd  int  := coalesce((cfg->>'startDow')::int, 2);
  sh  int  := coalesce((cfg->>'startHour')::int, 10);
  w   timestamp;
  s   timestamp;
  e   timestamp;
  o   timestamp := case when cfg->>'opensAt' is null then null else (cfg->>'opensAt')::timestamptz at time zone z end;
begin
  -- THE LAUNCH (`opensAt`, owner 2026-12-02: "start the cup officially tomorrow morning at 10:00 am eastern"): before it
  -- there is no live Cup; the first week starts AT it and closes with its regular week (a short first week).
  w := greatest(p_at at time zone z, coalesce(o, '-infinity'::timestamp));
  s := date_trunc('day', w) - make_interval(days => ((extract(isodow from w)::int - sd + 7) % 7)) + make_interval(hours => sh);
  if s > w then s := s - interval '7 days'; end if;
  e := date_trunc('day', s) + interval '7 days';
  if o is not null and s < o then s := o; end if;
  if o is not null and (p_at at time zone z) < o then
    return query select s::date, s at time zone z, e at time zone z, o at time zone z, false;
    return;
  end if;
  return query select s::date, s at time zone z, e at time zone z, (e + make_interval(hours => sh)) at time zone z, w < e;
end;
$$;

-- ── 5. The band a rank lands in (mirror of bandOfRank): narrowest first, cutoff ceil(n x pct / 100), at least 1 ──
create or replace function public.aether_cup_band_of(p_rank int, p_players int, p_cfg jsonb)
returns jsonb
language plpgsql
immutable
set search_path = public
as $$
declare
  b jsonb;
begin
  if p_rank is null or p_rank < 1 or p_players is null or p_players < 1 then return null; end if;
  for b in select x from jsonb_array_elements(coalesce(p_cfg->'bands', '[]'::jsonb)) as x loop
    if p_rank <= greatest(1, ceil((p_players * (b->>'topPercent')::numeric) / 100))::int then return b; end if;
  end loop;
  return null;
end;
$$;

-- ── 6. aether_cup_record: THE one entry point a settled game uses (service role / definer chain only) ───────
-- Validates, files the game in the week live at `p_at` (default now), dedupes on (user, queue:format:game id), adds the
-- points. Returns {status: 'ok' | 'deduped' | 'between_weeks' | 'closed' | 'off', weekId?, points?, total?}. It never
-- waits on the payout: a week being paid right now reads as 'closed' and the game is not filed.
create or replace function public.aether_cup_record(
  p_user uuid, p_queue text, p_format text, p_game_id text, p_placement int, p_at timestamptz default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  cfg    jsonb;
  v_at   timestamptz := coalesce(p_at, now());
  wk     record;
  v_key  text;
  v_pts  int;
  v_rows int;
  v_set  timestamptz;
  v_seen boolean;
  v_tot  int;
begin
  if p_user is null then raise exception 'bad_user'; end if;
  if p_queue is null or p_queue not in ('ranked', 'unranked') then raise exception 'bad_queue'; end if;
  if p_format is null or p_format not in ('solo', 'duos') then raise exception 'bad_format'; end if;
  if p_game_id is null or char_length(p_game_id) < 1 or char_length(p_game_id) > 160 then raise exception 'bad_game_id'; end if;
  if p_placement is null or p_placement < 1 or p_placement > (case when p_format = 'duos' then 4 else 8 end) then raise exception 'bad_placement'; end if;

  select c.config into cfg from public.aether_cup_config c where c.id = 1;
  if cfg is null or coalesce((cfg->>'enabled')::boolean, true) = false then return jsonb_build_object('status', 'off'); end if;

  select * into wk from public.aether_cup_week_at(v_at, cfg);
  if not wk.live then return jsonb_build_object('status', 'between_weeks', 'weekId', wk.week_id); end if;

  -- The week row (frozen close), then a NON-WAITING share lock on it: the payout holds it FOR UPDATE, and a settlement
  -- that fired this (holding its own profile lock) must never wait on the payout (which updates profiles).
  insert into public.aether_cup_weeks (week_id, starts_at, ends_at) values (wk.week_id, wk.starts_at, wk.ends_at)
    on conflict (week_id) do nothing;
  select w.settled_at, true into v_set, v_seen from public.aether_cup_weeks w where w.week_id = wk.week_id for share skip locked;
  if v_seen is null or v_set is not null then return jsonb_build_object('status', 'closed', 'weekId', wk.week_id); end if;

  v_key := p_queue || ':' || p_format || ':' || p_game_id;
  v_pts := greatest(0, coalesce((cfg -> (case when p_format = 'duos' then 'duosPoints' else 'points' end) ->> (p_placement - 1))::int, 0));
  insert into public.aether_cup_games (user_id, game_key, week_id, queue, format, placement, points, created_at)
    values (p_user, v_key, wk.week_id, p_queue, p_format, p_placement, v_pts, v_at)
    on conflict (user_id, game_key) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    select e.points into v_tot from public.aether_cup_entries e join public.aether_cup_games g on g.week_id = e.week_id and g.user_id = e.user_id
      where g.user_id = p_user and g.game_key = v_key;
    return jsonb_build_object('status', 'deduped', 'weekId', wk.week_id, 'total', v_tot);
  end if;

  insert into public.aether_cup_entries as e (week_id, user_id, points, games, first_at, updated_at)
    values (wk.week_id, p_user, v_pts, 1, v_at, now())
    on conflict (week_id, user_id) do update set points = e.points + excluded.points, games = e.games + 1, updated_at = now()
    returning e.points into v_tot;
  return jsonb_build_object('status', 'ok', 'weekId', wk.week_id, 'points', v_pts, 'total', v_tot);
end;
$$;
revoke all on function public.aether_cup_record(uuid, text, text, text, int, timestamptz) from public, anon, authenticated;
grant execute on function public.aether_cup_record(uuid, text, text, text, int, timestamptz) to service_role;

-- ── 7. The triggers: Ranked Solo and Ranked Duos enter on their own accepted result rows ────────────────────
-- A Cup failure is a WARNING, never the settlement's failure (the subtransaction rolls back only the Cup's writes).
create or replace function public.aether_cup_on_rank_result()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_queue text := coalesce(nullif(to_jsonb(new)->>'queue', ''), 'ranked');
begin
  begin
    perform public.aether_cup_record(new.user_id, v_queue, 'solo', new.run_id, new.placement, new.created_at);
  exception when others then
    raise warning 'aether_cup_record (rank_results %, %) failed: %', new.user_id, new.run_id, sqlerrm;
  end;
  return null;
end;
$$;
revoke all on function public.aether_cup_on_rank_result() from public, anon, authenticated;
drop trigger if exists aether_cup_rank_result on public.rank_results;
create trigger aether_cup_rank_result after insert on public.rank_results
  for each row execute function public.aether_cup_on_rank_result();

create or replace function public.aether_cup_on_duos_result()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lo uuid;
  v_hi uuid;
begin
  begin
    select t.user_lo, t.user_hi into v_lo, v_hi from public.duos_teams t where t.id = new.team_id;
    if v_lo is not null then perform public.aether_cup_record(v_lo, 'ranked', 'duos', new.match_id::text, new.placement, new.created_at); end if;
    if v_hi is not null then perform public.aether_cup_record(v_hi, 'ranked', 'duos', new.match_id::text, new.placement, new.created_at); end if;
  exception when others then
    raise warning 'aether_cup_record (duos_rank_results %, %) failed: %', new.team_id, new.match_id, sqlerrm;
  end;
  return null;
end;
$$;
revoke all on function public.aether_cup_on_duos_result() from public, anon, authenticated;
do $$
begin
  if to_regclass('public.duos_rank_results') is not null and to_regclass('public.duos_teams') is not null then
    execute 'drop trigger if exists aether_cup_duos_result on public.duos_rank_results';
    execute 'create trigger aether_cup_duos_result after insert on public.duos_rank_results for each row execute function public.aether_cup_on_duos_result()';
  end if;
end;
$$;

-- ── 7b. Unranked lobby games enter on their Career row (run_history) ─────────────────────────────────────────
-- Read through to_jsonb(new) so this file needs no column from 2026-12-12-unranked-queue.sql to exist at create time.
create or replace function public.aether_cup_on_unranked_history()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  j jsonb := to_jsonb(new);
  v_queue text := coalesce(nullif(j->>'queue', ''), nullif(j->'entry'->>'queue', ''));
  v_place int;
  v_game text;
begin
  if v_queue is distinct from 'unranked' or coalesce(j->>'mode', j->'entry'->>'mode') is distinct from 'lobby' then return null; end if;
  begin
    v_place := coalesce(nullif(j->>'placement', '')::int, nullif(j->'entry'->>'placement', '')::int);
    v_game := coalesce(nullif(j->>'upload_key', ''), nullif(j->'entry'->>'seed', '') || '|' || coalesce(j->'entry'->>'at', ''), j->>'id');
    if v_place is null or v_game is null then return null; end if;
    perform public.aether_cup_record(new.user_id, 'unranked', 'solo', v_game, v_place, coalesce((j->>'created_at')::timestamptz, now()));
  exception when others then
    raise warning 'aether_cup_record (run_history %, unranked) failed: %', new.user_id, sqlerrm;
  end;
  return null;
end;
$$;
revoke all on function public.aether_cup_on_unranked_history() from public, anon, authenticated;
drop trigger if exists aether_cup_unranked_history on public.run_history;
create trigger aether_cup_unranked_history after insert on public.run_history
  for each row execute function public.aether_cup_on_unranked_history();

-- ── 8. aether_cup_settle: pay one closed week, once ──────────────────────────────────────────────────────────
-- Locks the week row, refuses a live or already-paid week, ranks the field (rank() = ties tie up), and for each player
-- writes the payout row and credits the band's prize through aether_apply under that player's progression lock (the
-- lock every Aether writer takes), then bumps the progression revision so the client adopts the new balance.
create or replace function public.aether_cup_settle(p_week date)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  wk     public.aether_cup_weeks%rowtype;
  cfg    jsonb;
  n      int;
  r      record;
  b      jsonb;
  v_amt  int;
  v_rows int;
  v_paid int := 0;
  v_sum  bigint := 0;
begin
  select * into wk from public.aether_cup_weeks where week_id = p_week for update;
  if not found then return jsonb_build_object('status', 'no_week'); end if;
  if wk.settled_at is not null then return jsonb_build_object('status', 'already_settled', 'weekId', p_week); end if;
  if wk.ends_at > now() then return jsonb_build_object('status', 'live', 'weekId', p_week); end if;

  select c.config into cfg from public.aether_cup_config c where c.id = 1;
  select count(*) into n from public.aether_cup_entries where week_id = p_week;

  for r in
    select e.user_id, e.points, e.games, rank() over (order by e.points desc)::int as rk
      from public.aether_cup_entries e where e.week_id = p_week order by rk, e.user_id
  loop
    b := public.aether_cup_band_of(r.rk, n, cfg);
    v_amt := greatest(0, coalesce((b->>'aether')::int, 0));
    insert into public.aether_cup_payouts (week_id, user_id, rank, points, games, players, band_id, aether)
      values (p_week, r.user_id, r.rk, r.points, r.games, n, b->>'id', v_amt)
      on conflict (week_id, user_id) do nothing;
    get diagnostics v_rows = row_count;
    if v_rows > 0 and v_amt > 0 then
      perform pg_advisory_xact_lock(hashtextextended('progression:' || r.user_id::text, 0));
      perform public.aether_apply(r.user_id, v_amt, 'aether_cup', 'cup:' || p_week::text);
      update public.profiles set progression_revision = progression_revision + 1, updated_at = now() where user_id = r.user_id;
      v_paid := v_paid + 1;
      v_sum := v_sum + v_amt;
    end if;
  end loop;

  update public.aether_cup_weeks set settled_at = now(), players = n, config = cfg where week_id = p_week;
  return jsonb_build_object('status', 'ok', 'weekId', p_week, 'players', n, 'paid', v_paid, 'aether', v_sum);
end;
$$;
revoke all on function public.aether_cup_settle(date) from public, anon, authenticated;
grant execute on function public.aether_cup_settle(date) to service_role;

-- Pay every closed, unpaid week. One caller at a time (a second returns 0 at once); each week is its own subtransaction,
-- so one bad week never blocks the others. Called by the cron job and by every standings read.
create or replace function public.aether_cup_settle_due()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  w   date;
  n   int := 0;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('aether_cup_settle', 0)) then return 0; end if;
  for w in select week_id from public.aether_cup_weeks where settled_at is null and ends_at <= now() order by week_id loop
    begin
      perform public.aether_cup_settle(w);
      n := n + 1;
    exception when others then
      raise warning 'aether_cup_settle(%) failed: %', w, sqlerrm;
    end;
  end loop;
  return n;
end;
$$;
revoke all on function public.aether_cup_settle_due() from public, anon, authenticated;
grant execute on function public.aether_cup_settle_due() to service_role;

-- ── 9. aether_cup_standings: the one read (Leaderboards + the Ranked tab panel) ──────────────────────────────
-- `p_week` null = the current week (the running one, or in the gap the one that just closed). Settles any due week first
-- (the payout's fallback; a failure there never fails the read). Returns the week, the bands with their cutoff ranks
-- and prizes, the top `p_limit` rows (names joined from profiles), the caller's own standing, and the caller's latest
-- paid week. Readable signed out (no `me`).
create or replace function public.aether_cup_standings(p_week date default null, p_limit int default 100)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  cfg     jsonb;
  cur     record;
  v_week  date;
  wk      public.aether_cup_weeks%rowtype;
  n       int;
  v_me    uuid := auth.uid();
  v_lim   int := least(200, greatest(1, coalesce(p_limit, 100)));
  v_rows  jsonb;
  v_bands jsonb;
  v_mine  jsonb := null;
  v_last  jsonb := null;
  e       public.aether_cup_entries%rowtype;
  v_rank  int;
  v_wk    jsonb;
begin
  begin
    perform public.aether_cup_settle_due();
  exception when others then
    raise warning 'aether_cup_settle_due from a read failed: %', sqlerrm;
  end;

  select c.config into cfg from public.aether_cup_config c where c.id = 1;
  select * into cur from public.aether_cup_week_at(now(), cfg);
  v_week := coalesce(p_week, cur.week_id);
  select * into wk from public.aether_cup_weeks where week_id = v_week;
  -- A paid week shows the config it was paid with; a running one, today's.
  if wk.config is not null then cfg := wk.config; end if;

  if v_week = cur.week_id then
    v_wk := jsonb_build_object('weekId', cur.week_id, 'startsAt', cur.starts_at, 'endsAt', coalesce(wk.ends_at, cur.ends_at),
      'nextStartsAt', cur.next_starts_at, 'live', cur.live and coalesce(wk.ends_at, cur.ends_at) > now());
  else
    select jsonb_build_object('weekId', x.week_id, 'startsAt', x.starts_at, 'endsAt', coalesce(wk.ends_at, x.ends_at),
      'nextStartsAt', x.next_starts_at, 'live', false) into v_wk
      from public.aether_cup_week_at((v_week::timestamp + make_interval(hours => coalesce((cfg->>'startHour')::int, 10))) at time zone coalesce(cfg->>'zone', 'UTC'), cfg) x;
  end if;

  select count(*) into n from public.aether_cup_entries where week_id = v_week;

  select coalesce(jsonb_agg(jsonb_build_object('id', b->>'id', 'topPercent', (b->>'topPercent')::numeric, 'aether', (b->>'aether')::int,
           'cutoff', greatest(1, ceil((greatest(n, 1) * (b->>'topPercent')::numeric) / 100))::int) order by o), '[]'::jsonb)
    into v_bands from jsonb_array_elements(coalesce(cfg->'bands', '[]'::jsonb)) with ordinality as t(b, o);

  select coalesce(jsonb_agg(jsonb_build_object(
           'rank', x.rk, 'userId', x.user_id, 'points', x.points, 'games', x.games,
           'author', to_jsonb(p)->>'author', 'discriminator', to_jsonb(p)->>'discriminator', 'avatar', to_jsonb(p)->>'avatar',
           'favoriteHero', to_jsonb(p)->>'favorite_hero', 'titleId', to_jsonb(p)->>'equipped_title_id',
           'bandId', public.aether_cup_band_of(x.rk, n, cfg)->>'id') order by x.rk, x.first_at, x.user_id), '[]'::jsonb)
    into v_rows
    from (select en.*, rank() over (order by en.points desc)::int as rk from public.aether_cup_entries en where en.week_id = v_week
            order by en.points desc, en.first_at, en.user_id limit v_lim) x
    left join public.profiles p on p.user_id = x.user_id;

  if v_me is not null then
    select * into e from public.aether_cup_entries where week_id = v_week and user_id = v_me;
    if found then
      select 1 + count(*) into v_rank from public.aether_cup_entries where week_id = v_week and points > e.points;
      v_mine := jsonb_build_object('rank', v_rank, 'points', e.points, 'games', e.games, 'bandId', public.aether_cup_band_of(v_rank, n, cfg)->>'id');
    end if;
    select jsonb_build_object('weekId', po.week_id, 'rank', po.rank, 'points', po.points, 'players', po.players, 'bandId', po.band_id, 'aether', po.aether)
      into v_last from public.aether_cup_payouts po where po.user_id = v_me order by po.week_id desc limit 1;
  end if;

  return jsonb_build_object('week', v_wk, 'settled', wk.settled_at is not null, 'players', n, 'bands', v_bands,
    'rows', v_rows, 'me', v_mine, 'lastWeek', v_last);
end;
$$;
revoke all on function public.aether_cup_standings(date, int) from public;
grant execute on function public.aether_cup_standings(date, int) to anon, authenticated, service_role;

-- PostgREST caches the schema: reload it so the new table and functions are reachable at once.
notify pgrst, 'reload schema';
