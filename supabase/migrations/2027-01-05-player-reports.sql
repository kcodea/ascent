-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- REPORT A PLAYER (owner 2026-12-14: "build the report a player feature"; R-PLAYER-REPORT-01). Until now a player
-- could report a MESSAGE (a DM, a lobby chat line) or a guide, never a player: an offensive name on a lobby tile, or
-- a cheater on the leaderboard, had no report at all. Both app stores expect one wherever another player is shown.
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════════
-- APPLY AFTER 2026-11-28-moderation.sql (the `moderation` schema and its queue) and 2026-10-28-friends.sql
-- (`friends__me`). ADDITIVE and idempotent (safe to re-run). Nothing changes for players until the game that calls
-- `player_report` ships; the dashboard's Moderation tab reads the new `players` list once this is applied.
--
-- WHAT IT ADDS
--  1. moderation.player_reports: who reported whom, one of four reasons (owner 2026-12-14: offensive name / abusive
--     chat or behaviour / cheating / something else), an optional note, where in the game the report was made, the
--     name the reporter SAW (a lobby opponent is a recorded board, so its name can be older than the profile's) and
--     the profile's name at that moment (read here, never taken from the client).
--     Both player columns reference auth.users ON DELETE CASCADE: erasing an account (R-ACCOUNT-DELETE-01..03)
--     removes every report it made and every report about it, with no change to the purge.
--  2. public.player_report(...): signed-in ACCOUNTS only (owner 2026-12-14: "Signed-in players only"; a guest gets
--     `guest`, as with message reports and blocks). Never yourself, the player must exist, one OPEN report per
--     reporter per player (a repeat answers `already`), at most 20 a day.
--  3. The dashboard: moderation_queue also returns `players` and `counts.players`; moderation_review_player_report
--     marks one reviewed and logs it. Reset name is the existing moderation_reset_name.
--  4. Retention: 180 days, like the other reports (its own nightly job).
--
-- ERRORS (raise exception '<code>'): not_signed_in, guest (both from friends__me), bad_reason, bad_note, self_report,
-- not_found, too_many. Dashboard: not_found, bad_actor.

create table if not exists moderation.player_reports (
  id            uuid primary key default gen_random_uuid(),
  reporter      uuid not null references auth.users (id) on delete cascade,
  reported      uuid not null references auth.users (id) on delete cascade,
  reason        text not null check (reason in ('name', 'behaviour', 'cheating', 'other')),
  note          text check (note is null or char_length(note) <= 300),
  source        text check (source is null or char_length(source) <= 24),
  seen_name     text check (seen_name is null or char_length(seen_name) <= 64),
  profile_name  text check (profile_name is null or char_length(profile_name) <= 80),
  status        text not null default 'open' check (status in ('open', 'reviewed')),
  created_at    timestamptz not null default now(),
  reviewed_at   timestamptz,
  reviewed_by   text,
  mod_note      text check (mod_note is null or char_length(mod_note) <= 500)
);
create unique index if not exists player_reports_open_one on moderation.player_reports (reporter, reported) where status = 'open';
create index if not exists player_reports_queue on moderation.player_reports (status, created_at desc);
create index if not exists player_reports_reported on moderation.player_reports (reported);
create index if not exists player_reports_reporter_day on moderation.player_reports (reporter, created_at desc);
alter table moderation.player_reports enable row level security;
revoke all on moderation.player_reports from public;

-- ── The player's call ────────────────────────────────────────────────────────────────────────────────────────
create or replace function public.player_report(
  p_user uuid, p_reason text, p_note text default null, p_source text default null, p_seen_name text default null
)
returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, moderation as $$
declare
  v_me     uuid := public.friends__me();
  v_note   text := nullif(btrim(regexp_replace(coalesce(p_note, ''), '[[:cntrl:]]+', ' ', 'g')), '');
  v_source text := nullif(left(regexp_replace(coalesce(p_source, ''), '[^a-z-]', '', 'g'), 24), '');
  v_seen   text := nullif(left(btrim(regexp_replace(coalesce(p_seen_name, ''), '[[:cntrl:]]+', ' ', 'g')), 64), '');
  v_name   text;
  v_id     uuid;
begin
  if p_reason is null or p_reason not in ('name', 'behaviour', 'cheating', 'other') then raise exception 'bad_reason'; end if;
  if char_length(coalesce(v_note, '')) > 300 then raise exception 'bad_note'; end if;
  if p_user is null then raise exception 'not_found'; end if;
  if p_user = v_me then raise exception 'self_report'; end if;
  if not exists (select 1 from auth.users u where u.id = p_user) then raise exception 'not_found'; end if;
  if exists (select 1 from moderation.player_reports where reporter = v_me and reported = p_user and status = 'open') then
    return jsonb_build_object('reported', true, 'already', true);
  end if;
  if (select count(*) from moderation.player_reports where reporter = v_me and created_at > now() - interval '1 day') >= 20 then
    raise exception 'too_many';
  end if;
  select left(p.author || coalesce('#' || p.discriminator, ''), 80) into v_name from public.profiles p where p.user_id = p_user;
  insert into moderation.player_reports (reporter, reported, reason, note, source, seen_name, profile_name)
  values (v_me, p_user, p_reason, v_note, v_source, v_seen, v_name)
  on conflict (reporter, reported) where status = 'open' do nothing
  returning id into v_id;
  return jsonb_build_object('reported', true, 'already', v_id is null);
end;
$$;

-- ── The dashboard ────────────────────────────────────────────────────────────────────────────────────────────
alter table moderation.log drop constraint if exists log_action_check;
alter table moderation.log add constraint log_action_check
  check (action in ('review_report', 'clear_flag', 'reset_name', 'review_player_report'));

create or replace function moderation.player_report_json(r moderation.player_reports)
returns jsonb
language sql stable security definer set search_path = pg_catalog, public, moderation as $$
  select jsonb_build_object(
    'id', r.id, 'createdAt', r.created_at, 'reason', r.reason, 'status', r.status, 'note', r.note, 'source', r.source,
    'seenName', r.seen_name, 'profileName', r.profile_name,
    'reviewedAt', r.reviewed_at, 'reviewedBy', r.reviewed_by, 'modNote', r.mod_note,
    'reporter', moderation.who(r.reporter), 'reported', moderation.who(r.reported),
    -- How many DIFFERENT players have reported this one (ever kept), and how many of those reports are still open.
    'reportedBy', (select count(distinct s.reporter) from moderation.player_reports s where s.reported = r.reported),
    'reportedOpen', (select count(*) from moderation.player_reports s where s.reported = r.reported and s.status = 'open'))
$$;

-- The 2026-11-28 queue plus `players` and `counts.players`. p_reports filters both kinds of report.
create or replace function public.moderation_queue(p_reports text default 'open', p_names text default 'open', p_limit int default 100)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, moderation
as $$
declare
  v_lim int := greatest(1, least(coalesce(p_limit, 100), 200));
  v_rep text := coalesce(p_reports, 'open');
  v_nam text := coalesce(p_names, 'open');
begin
  return jsonb_build_object(
    'counts', jsonb_build_object(
      'reports', (select count(*) from public.dm_reports where status = 'open'),
      'players', (select count(*) from moderation.player_reports where status = 'open'),
      'names', (select count(*) from moderation.name_flags where status = 'open')),
    'reports', coalesce((select jsonb_agg(moderation.report_json(x.row) order by x.at desc) from (
        select r as row, r.created_at as at from public.dm_reports r
        where case v_rep when 'open' then r.status = 'open' when 'reviewed' then r.status <> 'open' else true end
        order by r.created_at desc limit v_lim) x), '[]'::jsonb),
    'players', coalesce((select jsonb_agg(moderation.player_report_json(x.row) order by x.at desc) from (
        select r as row, r.created_at as at from moderation.player_reports r
        where case v_rep when 'open' then r.status = 'open' when 'reviewed' then r.status <> 'open' else true end
        order by r.created_at desc limit v_lim) x), '[]'::jsonb),
    'names', coalesce((select jsonb_agg(moderation.flag_json(x.row) order by x.at desc) from (
        select f as row, f.created_at as at from moderation.name_flags f
        where case v_nam when 'open' then f.status = 'open' when 'done' then f.status <> 'open' else true end
        order by f.created_at desc limit v_lim) x), '[]'::jsonb),
    'log', coalesce((select jsonb_agg(jsonb_build_object('id', l.id, 'at', l.at, 'actor', l.actor, 'action', l.action,
        'kind', l.kind, 'targetId', l.target_id, 'before', l.before, 'after', l.after, 'note', l.note) order by l.at desc, l.id desc)
      from (select * from moderation.log order by at desc, id desc limit 50) l), '[]'::jsonb));
end;
$$;

-- Logged as kind 'account' with the REPORTED player's id, so erasing that account clears the log row's id too
-- (maint.account__erase_reports, 2027-01-04).
create or replace function public.moderation_review_player_report(p_actor text, p_report uuid, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, moderation as $$
declare
  v_actor text := moderation.actor(p_actor);
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 500), '');
  r moderation.player_reports;
  v_before jsonb;
begin
  select * into r from moderation.player_reports where id = p_report for update;
  if not found then raise exception 'not_found'; end if;
  v_before := jsonb_build_object('status', r.status, 'reason', r.reason);
  update moderation.player_reports set status = 'reviewed', reviewed_at = now(), reviewed_by = v_actor, mod_note = coalesce(v_note, mod_note)
  where id = p_report returning * into r;
  insert into moderation.log (actor, action, kind, target_id, before, after, note)
  values (v_actor, 'review_player_report', 'account', r.reported::text, v_before, jsonb_build_object('status', r.status, 'reason', r.reason), v_note);
  return jsonb_build_object('ok', true, 'report', moderation.player_report_json(r));
end;
$$;

-- ── Retention ────────────────────────────────────────────────────────────────────────────────────────────────
create or replace function moderation.player_reports_prune()
returns int
language plpgsql security definer set search_path = pg_catalog, moderation as $$
declare v_n int;
begin
  delete from moderation.player_reports where created_at < now() - interval '180 days';
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;

-- ── Grants: the player's call to signed-in callers; everything else to the service role only ────────────────
revoke all on function moderation.player_report_json(moderation.player_reports), moderation.player_reports_prune() from public;
revoke all on function public.player_report(uuid, text, text, text, text), public.moderation_queue(text, text, int),
  public.moderation_review_player_report(text, uuid, text) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on moderation.player_reports from anon, authenticated, service_role';
    execute 'revoke all on function moderation.player_report_json(moderation.player_reports), moderation.player_reports_prune() from anon, authenticated, service_role';
    execute 'revoke all on function public.player_report(uuid, text, text, text, text), public.moderation_queue(text, text, int),
      public.moderation_review_player_report(text, uuid, text) from anon, authenticated';
    execute 'grant execute on function public.player_report(uuid, text, text, text, text) to authenticated';
    execute 'grant execute on function public.moderation_queue(text, text, int), public.moderation_review_player_report(text, uuid, text) to service_role';
  end if;
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'player-reports-prune';
    perform cron.schedule('player-reports-prune', '27 4 * * *', 'select moderation.player_reports_prune()');
  end if;
end;
$$;
