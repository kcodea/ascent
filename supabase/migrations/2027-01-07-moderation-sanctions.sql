-- MUTE AND SUSPEND (owner 2026-12-15: "build the ban and mute tools"; R-MOD-SANCTION-01).
--
-- Until now a moderator could mark a report reviewed and reset a name, nothing else. This adds the two sanctions
-- the terms of service already reserve, both from the moderation dashboard (service role only, every one logged):
--
--   MUTE     the player can still play. They cannot send lobby chat, direct messages or write guides.
--   SUSPEND  the account cannot sign in at all (owner 2026-12-15: "Cannot sign in at all"). Rank, items and history
--            are kept and come back when it ends; recorded warbands stay in the opponent pool.
--
-- Lengths (owner 2026-12-15: "1 day, 7 days, 30 days, permanent"), any of them lifted early from the dashboard.
--
-- HOW IT IS ENFORCED, without a database read per message:
--   * `auth.users.banned_until` is Supabase Auth's own ban: sign-in, code verification and session renewal are all
--     refused while it is in the future. A session already open keeps working until its access token expires (an
--     hour at most).
--   * `auth.users.raw_app_meta_data.muted_until` rides inside every access token the player is issued, so the
--     Versus Worker (lobby chat) and the guide-write function read the mute from the token they already verify.
--     A new mute reaches an open lobby chat when the token next renews (an hour at most).
--   * Direct messages are refused here, at the insert, the moment the mute is written.
-- `moderation.sanction_sync` is the ONE writer of both auth fields; it derives them from the sanctions table, so a
-- lift, an expiry and a second sanction can never leave them out of step.
--
-- WHAT THE PLAYER IS TOLD (owner 2026-12-15: "That it happened, until when, and how to appeal"): never the
-- moderator's note. A muted player's own token carries the date. A suspended player has no session, so
-- `suspension_notice` answers the date to whoever holds that account's refresh token, and to nobody else.
--
-- Depends on 2026-11-28-moderation.sql and 2027-01-05-player-reports.sql. Safe to re-run.

-- ── 1. The sanctions ────────────────────────────────────────────────────────────────────────────────────────
create table if not exists moderation.sanctions (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users(id) on delete cascade,
  kind       text not null check (kind in ('mute', 'suspend')),
  until      timestamptz,                    -- null = permanent
  note       text,
  actor      text not null,
  created_at timestamptz not null default now(),
  lifted_at  timestamptz,
  lifted_by  text
);
create index if not exists moderation_sanctions_active on moderation.sanctions (user_id, kind) where lifted_at is null;
alter table moderation.sanctions enable row level security;
revoke all on table moderation.sanctions from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on table moderation.sanctions from anon, authenticated';
  end if;
end
$$;

-- The log learns the four new actions.
alter table moderation.log drop constraint if exists log_action_check;
alter table moderation.log add constraint log_action_check
  check (action in ('review_report', 'clear_flag', 'reset_name', 'review_player_report', 'mute', 'suspend', 'unmute', 'unsuspend'));

-- ── 2. What is in force ─────────────────────────────────────────────────────────────────────────────────────
-- When the player's active sanction of a kind ends: null = none, 'infinity' = permanent.
create or replace function moderation.sanction_until(p_user uuid, p_kind text)
returns timestamptz
language sql stable security definer set search_path = pg_catalog, moderation as $$
  select case when count(*) = 0 then null when bool_or(s.until is null) then 'infinity'::timestamptz else max(s.until) end
  from moderation.sanctions s
  where s.user_id = p_user and s.kind = p_kind and s.lifted_at is null and (s.until is null or s.until > now())
$$;

create or replace function moderation.is_muted(p_user uuid)
returns boolean
language sql stable security definer set search_path = pg_catalog, moderation as $$
  select moderation.sanction_until(p_user, 'mute') is not null
$$;

-- A date the game and Supabase Auth can both carry: a permanent sanction is written as the year 2999.
create or replace function moderation.sanction_stamp(p_until timestamptz)
returns timestamptz
language sql immutable set search_path = pg_catalog as $$
  select case when p_until is null then null when p_until = 'infinity'::timestamptz then timestamptz '2999-01-01 00:00:00+00' else p_until end
$$;

-- What the dashboard and the player see: null (none), or { until, permanent }.
create or replace function moderation.sanction_json(p_user uuid, p_kind text)
returns jsonb
language sql stable security definer set search_path = pg_catalog, moderation as $$
  select case when u.v is null then null
    else jsonb_build_object('permanent', u.v = 'infinity'::timestamptz,
      'until', case when u.v = 'infinity'::timestamptz then null else to_char(u.v at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') end) end
  from (select moderation.sanction_until(p_user, p_kind) as v) u
$$;

-- The ONE writer of the two auth fields.
create or replace function moderation.sanction_sync(p_user uuid)
returns void
language plpgsql security definer set search_path = pg_catalog, moderation as $$
declare
  v_mute timestamptz := moderation.sanction_stamp(moderation.sanction_until(p_user, 'mute'));
  v_ban  timestamptz := moderation.sanction_stamp(moderation.sanction_until(p_user, 'suspend'));
begin
  update auth.users u set
    banned_until = v_ban,
    raw_app_meta_data = case
      when v_mute is null then coalesce(u.raw_app_meta_data, '{}'::jsonb) - 'muted_until'
      else coalesce(u.raw_app_meta_data, '{}'::jsonb)
        || jsonb_build_object('muted_until', to_char(v_mute at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')) end
  where u.id = p_user;
end;
$$;

-- Every player card the dashboard shows now carries what is in force (additive: older readers ignore the keys).
create or replace function moderation.who(p_user uuid)
returns jsonb
language sql
stable
security definer
set search_path = pg_catalog, public, moderation
as $$
  select case when p_user is null then null
    else jsonb_build_object('id', p_user, 'name', (select p.author from public.profiles p where p.user_id = p_user),
      'tag', (select p.discriminator from public.profiles p where p.user_id = p_user),
      'muted', moderation.sanction_json(p_user, 'mute'), 'suspended', moderation.sanction_json(p_user, 'suspend')) end
$$;

-- Search results carry it too. The 2026-11-28 function, unchanged but for the two keys on each account.
create or replace function public.moderation_search(p_q text)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, public, moderation
as $$
declare
  v_q text := left(btrim(coalesce(p_q, '')), 64);
  v_like text;
  v_name text;
  v_tag text;
  v_id uuid;
begin
  if v_q = '' then return jsonb_build_object('q', v_q, 'accounts', '[]'::jsonb, 'teams', '[]'::jsonb); end if;
  v_like := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  if v_q ~ '^.+#[0-9]{4}$' then
    v_name := substring(v_q from '^(.+)#[0-9]{4}$');
    v_tag := substring(v_q from '#([0-9]{4})$');
  end if;
  if v_q ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then v_id := v_q::uuid; end if;
  return jsonb_build_object(
    'q', v_q,
    'accounts', coalesce((select jsonb_agg(jsonb_build_object('id', p.user_id, 'name', p.author, 'tag', p.discriminator,
        'muted', moderation.sanction_json(p.user_id, 'mute'), 'suspended', moderation.sanction_json(p.user_id, 'suspend'),
        'verdict', moderation.name_verdict(p.author),
        'openFlag', exists (select 1 from moderation.name_flags f where f.kind = 'account' and f.target_id = p.user_id::text and f.status = 'open'))
        order by lower(p.author), p.discriminator)
      from (select * from public.profiles p
        where p.author is not null and (
          (v_id is not null and p.user_id = v_id)
          or (v_tag is not null and lower(p.author) = lower(v_name) and p.discriminator = v_tag)
          or (v_tag is null and v_id is null and p.author ilike v_like))
        order by lower(p.author), p.discriminator limit 25) p), '[]'::jsonb),
    'teams', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name,
        'members', jsonb_build_array(moderation.who(t.user_lo), moderation.who(t.user_hi)),
        'verdict', moderation.name_verdict(t.name),
        'openFlag', exists (select 1 from moderation.name_flags f where f.kind = 'team' and f.target_id = t.id::text and f.status = 'open'))
        order by lower(t.name))
      from (select * from public.duos_teams t
        where t.name is not null and ((v_id is not null and t.id = v_id) or (v_id is null and t.name ilike v_like))
        order by lower(t.name) limit 25) t), '[]'::jsonb));
end;
$$;

-- ── 3. The dashboard's two actions (service role only; each one logged) ─────────────────────────────────────
-- A new sanction of a kind replaces the one in force (so "7 days" after "30 days" is 7 days, not both).
create or replace function public.moderation_sanction(p_actor text, p_user uuid, p_kind text, p_days int default null, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, moderation as $$
declare
  v_actor text := moderation.actor(p_actor);
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 500), '');
  v_before jsonb;
  v_until timestamptz;
begin
  if p_kind is null or p_kind not in ('mute', 'suspend') then raise exception 'bad_kind'; end if;
  if p_days is not null and p_days not in (1, 7, 30) then raise exception 'bad_length'; end if;
  if p_user is null or not exists (select 1 from auth.users where id = p_user) then raise exception 'not_found'; end if;
  v_before := moderation.sanction_json(p_user, p_kind);
  v_until := case when p_days is null then null else now() + make_interval(days => p_days) end;
  update moderation.sanctions set lifted_at = now(), lifted_by = v_actor
  where user_id = p_user and kind = p_kind and lifted_at is null;
  insert into moderation.sanctions (user_id, kind, until, note, actor) values (p_user, p_kind, v_until, v_note, v_actor);
  perform moderation.sanction_sync(p_user);
  insert into moderation.log (actor, action, kind, target_id, before, after, note)
  values (v_actor, p_kind, 'account', p_user::text, v_before, moderation.sanction_json(p_user, p_kind), v_note);
  return jsonb_build_object('ok', true, 'who', moderation.who(p_user));
end;
$$;

create or replace function public.moderation_lift(p_actor text, p_user uuid, p_kind text, p_note text default null)
returns jsonb
language plpgsql security definer set search_path = pg_catalog, public, moderation as $$
declare
  v_actor text := moderation.actor(p_actor);
  v_note text := nullif(left(btrim(coalesce(p_note, '')), 500), '');
  v_before jsonb;
begin
  if p_kind is null or p_kind not in ('mute', 'suspend') then raise exception 'bad_kind'; end if;
  v_before := moderation.sanction_json(p_user, p_kind);
  if v_before is null then raise exception 'not_found'; end if;
  update moderation.sanctions set lifted_at = now(), lifted_by = v_actor
  where user_id = p_user and kind = p_kind and lifted_at is null;
  perform moderation.sanction_sync(p_user);
  insert into moderation.log (actor, action, kind, target_id, before, after, note)
  values (v_actor, case p_kind when 'mute' then 'unmute' else 'unsuspend' end, 'account', p_user::text, v_before, null, v_note);
  return jsonb_build_object('ok', true, 'who', moderation.who(p_user));
end;
$$;

-- ── 4. Direct messages: a muted sender is refused at the insert ─────────────────────────────────────────────
create or replace function moderation.dm_mute_guard()
returns trigger
language plpgsql security definer set search_path = pg_catalog, moderation as $$
begin
  if moderation.is_muted(new.sender) then raise exception 'muted'; end if;
  return new;
end;
$$;
do $$
begin
  if to_regclass('public.direct_messages') is not null then
    execute 'drop trigger if exists dm_mute_guard on public.direct_messages';
    execute 'create trigger dm_mute_guard before insert on public.direct_messages for each row execute function moderation.dm_mute_guard()';
  end if;
end
$$;

-- ── 5. What a suspended player is told ──────────────────────────────────────────────────────────────────────
-- A suspended account has no session, so it cannot ask "until when?" as itself. Whoever holds one of that
-- account's refresh tokens (the device it was signed in on) may ask; the answer is the date and nothing else.
create or replace function public.suspension_notice(p_token text)
returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, moderation as $$
declare
  v_user uuid;
  v jsonb;
begin
  if p_token is null or char_length(p_token) < 8 or char_length(p_token) > 512 or to_regclass('auth.refresh_tokens') is null then
    return jsonb_build_object('suspended', false);
  end if;
  begin
    execute 'select user_id::uuid from auth.refresh_tokens where token = $1 limit 1' into v_user using p_token;
  exception when others then
    v_user := null;
  end;
  if v_user is null then return jsonb_build_object('suspended', false); end if;
  v := moderation.sanction_json(v_user, 'suspend');
  if v is null then return jsonb_build_object('suspended', false); end if;
  return jsonb_build_object('suspended', true) || v;
end;
$$;

-- ── 6. Grants ───────────────────────────────────────────────────────────────────────────────────────────────
revoke all on function moderation.sanction_until(uuid, text), moderation.is_muted(uuid), moderation.sanction_stamp(timestamptz),
  moderation.sanction_json(uuid, text), moderation.sanction_sync(uuid), moderation.who(uuid), moderation.dm_mute_guard() from public;
revoke all on function public.moderation_sanction(text, uuid, text, int, text), public.moderation_lift(text, uuid, text, text),
  public.suspension_notice(text), public.moderation_search(text) from public;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on all functions in schema moderation from anon, authenticated, service_role';
    execute 'revoke all on function public.moderation_sanction(text, uuid, text, int, text), public.moderation_lift(text, uuid, text, text), public.moderation_search(text) from anon, authenticated';
    execute 'grant execute on function public.moderation_sanction(text, uuid, text, int, text), public.moderation_lift(text, uuid, text, text), public.moderation_search(text) to service_role';
    execute 'grant execute on function public.suspension_notice(text) to anon, authenticated';
  end if;
end
$$;
