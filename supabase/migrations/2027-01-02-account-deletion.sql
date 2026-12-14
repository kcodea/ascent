-- ACCOUNT DELETION (R-ACCOUNT-DELETE-01, owner 2026-12-13: "Use recommendations" on the four choices below).
--
-- A player asks to delete their account from Settings. Nothing is erased for 14 days: signing in during that time
-- shows the pending deletion and offers Cancel. After 14 days a daily job erases the account.
--
-- THE OWNER'S FOUR CHOICES
--   1. Past boards STAY in the opponent pool, without the name: `boards.author` (and every other stored copy of the
--      display name that sits next to the player's id) becomes an alias, "Deleted player #a1b2c3".
--   2. Other players' match history keeps the games, under that alias.
--   3. A 14-day grace period; the player can cancel at any time before the purge.
--   4. Aether, skins, packs and progress go with the account, for good.
--
-- WHAT THE PURGE DOES, per due account, in one transaction:
--   a. rewrites the copied display name to the alias wherever a row also carries the player's id (the SCRUB MAP below,
--      plus the two jsonb shapes: `duo_runs.members` and `duos_match_history.record`). The `boards` triggers re-queue
--      the pool, so `pool_runs` follows by itself (2026-11-07-pool-refresh-off-upload.sql).
--   b. deletes the `auth.users` row. Every table with `on delete cascade` loses the player's rows (profile, save,
--      settings, progression, Aether, cosmetics, packs, friends, messages, guides, own match history); every
--      `on delete set null` table keeps its row with no player id.
--   c. logs one line in `maint.account_purge_log`: WHEN and HOW MANY rows, never who.
--
-- A map entry whose table or column does not exist on this database is SKIPPED and named in the log line, never an
-- error: the purge must not stop because a table was retired.
--
-- KNOWN GAPS (not erased by this file; each needs its own follow-up, see docs/design/2026-12-13-account-deletion.md):
--   - the player's own replay files in Storage (`replays/<user_id>/...`): SQL cannot delete Storage objects safely
--   - Cloudflare: the player's FriendHub Durable Object (`hub:<userId>`) keeps its small presence record
--   - text keys that embed the old name with no id beside them: `lobby_fights.run_a/run_b`, moderation log rows
--   - copies inside OTHER players' saved runs and replays (the boards they fought)
--
-- FUNCTIONS
--   public.request_account_deletion()  -> jsonb { status: 'pending', purgeAfter }   (any signed session, guests too)
--   public.cancel_account_deletion()   -> jsonb { status: 'none' }
--   public.account_deletion_status()   -> jsonb { status: 'pending' | 'none', purgeAfter? }
--   maint.account_purge_report()       -> dry run: how many are due, how many are waiting. Writes nothing.
--   maint.account_purge_run(p_limit)   -> erases up to p_limit due accounts (default 20). The daily job calls it.
--
-- APPLY ORDER / WHEN TO RUN: after 2026-12-30-account-settings.sql. Safe to re-run. NOT applied by the builder:
--   npm run db:apply -- supabase/migrations/2027-01-02-account-deletion.sql          (dry run)
--   npm run db:apply -- supabase/migrations/2027-01-02-account-deletion.sql --yes
-- ROLLBACK: unschedule 'account-purge', drop the five functions and `public.account_deletions`. Purged accounts do not
-- come back.

create schema if not exists maint;
revoke all on schema maint from public, anon, authenticated;

-- One row per account waiting to be erased. Cancel deletes the row; the purge deletes the user, and the row with it.
create table if not exists public.account_deletions (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  requested_at timestamptz not null default now(),
  purge_after  timestamptz not null
);
alter table public.account_deletions enable row level security;  -- no policy: clients go through the functions
revoke all on public.account_deletions from public, anon, authenticated;

create table if not exists maint.account_purge_log (
  id           bigserial primary key,
  purged_at    timestamptz not null default now(),
  requested_at timestamptz,
  scrubbed     int not null default 0,   -- rows whose copied name became the alias
  skipped      text[] not null default '{}'  -- scrub map entries this database does not have
);

-- The grace period. One place, so the client's copy (packages/ui/src/accountDeletion.ts) has one thing to match.
create or replace function public.account_deletion_grace() returns interval
language sql immutable as $$ select interval '14 days' $$;

create or replace function public.request_account_deletion() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  due timestamptz;
begin
  if uid is null then return jsonb_build_object('status', 'refused'); end if;
  -- A second request never moves the date: the clock runs from the first one.
  insert into public.account_deletions (user_id, purge_after)
  values (uid, now() + public.account_deletion_grace())
  on conflict (user_id) do nothing;
  select purge_after into due from public.account_deletions where user_id = uid;
  return jsonb_build_object('status', 'pending', 'purgeAfter', due);
end;
$$;

create or replace function public.cancel_account_deletion() returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then return jsonb_build_object('status', 'refused'); end if;
  delete from public.account_deletions where user_id = uid;
  return jsonb_build_object('status', 'none');
end;
$$;

create or replace function public.account_deletion_status() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  due timestamptz;
begin
  if uid is null then return jsonb_build_object('status', 'none'); end if;
  select purge_after into due from public.account_deletions where user_id = uid;
  if due is null then return jsonb_build_object('status', 'none'); end if;
  return jsonb_build_object('status', 'pending', 'purgeAfter', due);
end;
$$;

revoke all on function public.request_account_deletion() from public, anon;
revoke all on function public.cancel_account_deletion() from public, anon;
revoke all on function public.account_deletion_status() from public, anon;
grant execute on function public.request_account_deletion() to authenticated;
grant execute on function public.cancel_account_deletion() to authenticated;
grant execute on function public.account_deletion_status() to authenticated;

-- THE SCRUB MAP: a table, the column holding the player's id, the column holding a COPY of their display name.
-- `pool_runs` is absent on purpose: it is rebuilt from `boards` (its key contains the name).
create or replace function maint.account__scrub_map() returns table (tbl text, id_col text, name_col text)
language sql immutable as $$
  values
    ('public.boards',                    'user_id',  'author'),
    ('public.runs',                      'user_id',  'author'),
    ('public.run_telemetry',             'user_id',  'author'),
    ('public.practice_games',            'user_id',  'author'),
    ('public.versus_members',            'user_id',  'display_name'),
    ('public.versus_matches',            'p1_user',  'p1_name'),
    ('public.versus_matches',            'p2_user',  'p2_name'),
    ('public.versus_group_seats',        'user_id',  'name'),
    ('public.versus_ranked_duos_served', 'owner_id', 'name')
$$;

-- Walk a jsonb value; every object whose "userId" is this player gets its "name" replaced. Everything else is
-- returned unchanged (`duo_runs.members`, `duos_match_history.record`).
create or replace function maint.account__scrub_json(j jsonb, uid text, alias text) returns jsonb
language plpgsql immutable as $$
declare
  k text;
  v jsonb;
  o jsonb;
begin
  if j is null then return null; end if;
  if jsonb_typeof(j) = 'array' then
    return coalesce((select jsonb_agg(maint.account__scrub_json(e, uid, alias) order by ord)
                     from jsonb_array_elements(j) with ordinality as t(e, ord)), '[]'::jsonb);
  end if;
  if jsonb_typeof(j) = 'object' then
    o := '{}'::jsonb;
    for k, v in select * from jsonb_each(j) loop
      o := o || jsonb_build_object(k, maint.account__scrub_json(v, uid, alias));
    end loop;
    if o ->> 'userId' = uid and o ? 'name' then o := o || jsonb_build_object('name', alias); end if;
    return o;
  end if;
  return j;
end;
$$;

-- True when `tbl` (schema.table) has every column in `cols`.
create or replace function maint.account__has(tbl text, cols text[]) returns boolean
language sql stable as $$
  select to_regclass(tbl) is not null and not exists (
    select 1 from unnest(cols) c
    where not exists (select 1 from pg_attribute a
                      where a.attrelid = to_regclass(tbl) and a.attname = c and a.attnum > 0 and not a.attisdropped))
$$;

-- Erase ONE account: scrub the copied names, delete the user, log. Returns the scrubbed row count.
create or replace function maint.account__purge_one(p_user uuid, p_requested timestamptz) returns int
language plpgsql security definer set search_path = public as $$
declare
  alias   text;
  m       record;
  n       int;
  total   int := 0;
  skipped text[] := '{}';
begin
  -- A fresh alias per account, not derived from the id, so it cannot be traced back.
  alias := 'Deleted player #' || substr(md5(gen_random_uuid()::text), 1, 6);

  for m in select * from maint.account__scrub_map() loop
    if maint.account__has(m.tbl, array[m.id_col, m.name_col]) then
      execute format('update %s set %I = $1 where %I = $2', m.tbl, m.name_col, m.id_col) using alias, p_user;
      get diagnostics n = row_count;
      total := total + n;
    else
      skipped := skipped || (m.tbl || '.' || m.name_col);
    end if;
  end loop;

  if maint.account__has('public.duo_runs', array['members']) then
    update public.duo_runs set members = maint.account__scrub_json(members, p_user::text, alias)
    where members @> jsonb_build_array(jsonb_build_object('userId', p_user::text));
    get diagnostics n = row_count;
    total := total + n;
  else
    skipped := skipped || 'public.duo_runs.members';
  end if;

  if maint.account__has('public.duos_match_history', array['players', 'record']) then
    update public.duos_match_history set record = maint.account__scrub_json(record, p_user::text, alias)
    where players @> array[p_user];
    get diagnostics n = row_count;
    total := total + n;
  else
    skipped := skipped || 'public.duos_match_history.record';
  end if;

  delete from auth.users where id = p_user;

  insert into maint.account_purge_log (requested_at, scrubbed, skipped) values (p_requested, total, skipped);
  return total;
end;
$$;

create or replace function maint.account_purge_report() returns table (due bigint, waiting bigint, next_due timestamptz)
language sql stable security definer set search_path = public as $$
  select count(*) filter (where purge_after <= now()),
         count(*) filter (where purge_after > now()),
         min(purge_after) filter (where purge_after > now())
  from public.account_deletions
$$;

-- Erase up to `p_limit` due accounts. One account failing is logged to the server log and does not stop the rest.
create or replace function maint.account_purge_run(p_limit int default 20) returns int
language plpgsql security definer set search_path = public as $$
declare
  r    record;
  done int := 0;
begin
  if not pg_try_advisory_xact_lock(hashtext('maint.account_purge_run')) then return 0; end if;
  for r in
    select d.user_id, d.requested_at from public.account_deletions d
    where d.purge_after <= now()
    order by d.purge_after
    limit greatest(1, least(coalesce(p_limit, 20), 200))
  loop
    begin
      perform maint.account__purge_one(r.user_id, r.requested_at);
      done := done + 1;
    exception when others then
      raise warning 'account purge failed for one account: % (%)', sqlerrm, sqlstate;
    end;
  end loop;
  return done;
end;
$$;

revoke all on function maint.account__scrub_map() from public, anon, authenticated;
revoke all on function maint.account__scrub_json(jsonb, text, text) from public, anon, authenticated;
revoke all on function maint.account__has(text, text[]) from public, anon, authenticated;
revoke all on function maint.account__purge_one(uuid, timestamptz) from public, anon, authenticated;
revoke all on function maint.account_purge_report() from public, anon, authenticated;
revoke all on function maint.account_purge_run(int) from public, anon, authenticated;
revoke all on maint.account_purge_log from public, anon, authenticated;

-- Daily, 04:41 UTC (clear of the other maintenance jobs at 03:37, 03:47, 04:17, 04:23).
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'account-purge';
    perform cron.schedule('account-purge', '41 4 * * *', 'select maint.account_purge_run()');
  end if;
end;
$$;
