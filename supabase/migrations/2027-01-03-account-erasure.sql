-- ════════════════════════════════════════════════════════════════════════════
-- ACCOUNT ERASURE, THE OUTSIDE PARTS (R-ACCOUNT-DELETE-02, owner 2026-12-14: "Erase them").
-- Follows 2027-01-02-account-deletion.sql (apply that first). Idempotent.
-- ════════════════════════════════════════════════════════════════════════════
--
-- The purge in 2027-01-02 erases what Postgres holds. Two things live outside it:
--   1. the player's replay FILES in Storage (`replays/<user_id>/...`): each holds their name, and its path their id;
--   2. the player's record on the Cloudflare friends hub (`hub:<userId>`).
-- SQL must not delete Storage objects (the file would be orphaned), and cannot reach Cloudflare. So:
--
--   a. the purge now also CLEARS THE REPLAY from the player's kept game rows (`run_telemetry`, `practice_games`): the
--      inline replay, the object pointer, the head, and the "has a replay" fact. The row, its result and its final
--      board stay; the game can no longer be watched. Snapshots (`boards`) are untouched: they stay in the pool
--      under the alias, as before.
--   b. the purge puts the account's id on `maint.account_erasure_queue`. This is the ONLY place the id survives the
--      purge, and only until the outside parts are gone.
--   c. the friends hub Worker (which already writes here with its own key-gated secret, never the service role)
--      drains the queue on its cron: it asks `account_erase_cf_due`, removes the files through the Storage API,
--      clears the hub record, and reports with `account_erase_cf_done`. The row leaves the queue only when Storage
--      holds nothing more under that folder.
--   d. Storage lets ANY caller read and delete objects in a QUEUED folder, and nothing else. That is safe: a queued
--      folder belongs to an account that no longer exists and whose files are owed deletion; deleting one early
--      does only what the purge promised. It lets the Worker use the publishable key, like every other write it makes.
--
-- Check on it: `select * from maint.account_erasure_report();`

create table if not exists maint.account_erasure_queue (
  user_id    uuid primary key,
  queued_at  timestamptz not null default now(),
  tries      int not null default 0,
  last_try   timestamptz,
  last_error text
);
revoke all on maint.account_erasure_queue from public, anon, authenticated;

-- ── a. The replay leaves the kept game rows ─────────────────────────────────────────────────────────────────────
create or replace function maint.account__erase_replays(p_user uuid) returns int
language plpgsql security definer set search_path = public as $$
declare
  n     int;
  total int := 0;
  sets  text;
begin
  if maint.account__has('public.run_telemetry', array['user_id', 'replay']) then
    sets := 'replay = null';
    if maint.account__has('public.run_telemetry', array['replay_path']) then sets := sets || ', replay_path = null'; end if;
    if maint.account__has('public.run_telemetry', array['replay_head']) then sets := sets || ', replay_head = null'; end if;
    if maint.account__has('public.run_telemetry', array['tp_v2_version']) then sets := sets || ', tp_v2_version = null'; end if;
    execute format('update public.run_telemetry set %s where user_id = $1', sets) using p_user;
    get diagnostics n = row_count;
    total := total + n;
  end if;
  if maint.account__has('public.practice_games', array['user_id', 'replay']) then
    sets := 'replay = null';
    if maint.account__has('public.practice_games', array['tp_v2_version']) then sets := sets || ', tp_v2_version = null'; end if;
    execute format('update public.practice_games set %s where user_id = $1', sets) using p_user;
    get diagnostics n = row_count;
    total := total + n;
  end if;
  return total;
end;
$$;
revoke all on function maint.account__erase_replays(uuid) from public, anon, authenticated;

-- ── b. The purge: as 2027-01-02, plus the replay clear and the queue row. Also fixes that file's two bare
--      `skipped || '...'` appends (an untyped literal is read as an array: the purge failed where duo_runs was missing) ─────────────────────────────────────────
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
    skipped := skipped || 'public.duo_runs.members'::text;
  end if;

  if maint.account__has('public.duos_match_history', array['players', 'record']) then
    update public.duos_match_history set record = maint.account__scrub_json(record, p_user::text, alias)
    where players @> array[p_user];
    get diagnostics n = row_count;
    total := total + n;
  else
    skipped := skipped || 'public.duos_match_history.record'::text;
  end if;

  -- R-ACCOUNT-DELETE-02: before the id is cut loose from the rows.
  total := total + maint.account__erase_replays(p_user);
  insert into maint.account_erasure_queue (user_id) values (p_user) on conflict (user_id) do nothing;

  delete from auth.users where id = p_user;

  insert into maint.account_purge_log (requested_at, scrubbed, skipped) values (p_requested, total, skipped);
  return total;
end;
$$;
revoke all on function maint.account__purge_one(uuid, timestamptz) from public, anon, authenticated;

-- ── c. The hub Worker's two calls (key-gated, publishable key; the pattern of dm_cf_* and session_cf_*) ───────────
create or replace function maint.account__key_ok(p_key text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  ok boolean := false;
begin
  if p_key is null or to_regclass('public.versus_cf_writer_keys') is null then return false; end if;
  execute 'select exists (select 1 from public.versus_cf_writer_keys where key_hash = encode(sha256(convert_to($1, ''UTF8'')), ''hex''))'
    into ok using p_key;
  return ok;
end;
$$;
revoke all on function maint.account__key_ok(text) from public, anon, authenticated;

-- The object names Storage still holds under one account's folder (none where this database has no Storage).
create or replace function maint.account__replay_files(p_user uuid, p_limit int) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare
  out text[] := '{}';
begin
  if to_regclass('storage.objects') is null then return out; end if;
  execute 'select coalesce(array_agg(name), ''{}'') from (select name from storage.objects
             where bucket_id = ''replays'' and name like $1 order by name limit $2) t'
    into out using p_user::text || '/%', greatest(1, least(coalesce(p_limit, 1000), 1000));
  return out;
end;
$$;
revoke all on function maint.account__replay_files(uuid, int) from public, anon, authenticated;

-- Up to p_limit queued accounts, least recently tried first: [{ userId, files: [object names, at most 1000] }].
create or replace function public.account_erase_cf_due(p_key text, p_limit int default 5) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r   record;
  out jsonb := '[]'::jsonb;
begin
  if not maint.account__key_ok(p_key) then raise exception 'forbidden' using errcode = '42501'; end if;
  for r in select user_id from maint.account_erasure_queue
           order by last_try nulls first, queued_at limit greatest(1, least(coalesce(p_limit, 5), 20)) loop
    out := out || jsonb_build_object('userId', r.user_id, 'files', to_jsonb(maint.account__replay_files(r.user_id, 1000)));
  end loop;
  return out;
end;
$$;
revoke all on function public.account_erase_cf_due(text, int) from public;
grant execute on function public.account_erase_cf_due(text, int) to anon, authenticated;

-- The Worker's report for one account. `p_error` null = both outside parts went through. The row leaves the queue
-- only then AND only when Storage holds nothing more under the folder; otherwise it is tried again next time.
create or replace function public.account_erase_cf_done(p_key text, p_user uuid, p_error text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  left_n int;
begin
  if not maint.account__key_ok(p_key) then raise exception 'forbidden' using errcode = '42501'; end if;
  left_n := coalesce(array_length(maint.account__replay_files(p_user, 1000), 1), 0);
  if p_error is null and left_n = 0 then
    delete from maint.account_erasure_queue where user_id = p_user;
    return jsonb_build_object('done', true, 'left', 0);
  end if;
  update maint.account_erasure_queue
     set tries = tries + 1, last_try = now(), last_error = left(coalesce(p_error, 'files left: ' || left_n), 300)
   where user_id = p_user;
  return jsonb_build_object('done', false, 'left', left_n);
end;
$$;
revoke all on function public.account_erase_cf_done(text, uuid, text) from public;
grant execute on function public.account_erase_cf_done(text, uuid, text) to anon, authenticated;

-- ── d. Storage: a queued folder's objects may be read and deleted by any caller ──────────────────────────────────
create or replace function public.account_erasure_folder_due(p_folder text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from maint.account_erasure_queue where user_id::text = p_folder)
$$;
revoke all on function public.account_erasure_folder_due(text) from public;
grant execute on function public.account_erasure_folder_due(text) to anon, authenticated;

do $$
begin
  if to_regclass('storage.objects') is null then return; end if;
  execute 'drop policy if exists "replays: read a deleted account''s files" on storage.objects';
  execute 'create policy "replays: read a deleted account''s files" on storage.objects for select to anon, authenticated
             using (bucket_id = ''replays'' and public.account_erasure_folder_due((storage.foldername(name))[1]))';
  execute 'drop policy if exists "replays: delete a deleted account''s files" on storage.objects';
  execute 'create policy "replays: delete a deleted account''s files" on storage.objects for delete to anon, authenticated
             using (bucket_id = ''replays'' and public.account_erasure_folder_due((storage.foldername(name))[1]))';
end $$;

-- ── The owner's view ────────────────────────────────────────────────────────────────────────────────────────────
create or replace function maint.account_erasure_report() returns table (waiting bigint, oldest timestamptz, most_tries int, last_error text)
language sql stable security definer set search_path = public as $$
  select count(*), min(queued_at), max(tries),
         (select q.last_error from maint.account_erasure_queue q where q.last_error is not null order by q.last_try desc limit 1)
  from maint.account_erasure_queue
$$;
revoke all on function maint.account_erasure_report() from public, anon, authenticated;
