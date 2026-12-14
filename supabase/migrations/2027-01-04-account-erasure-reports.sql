-- ════════════════════════════════════════════════════════════════════════════
-- ACCOUNT ERASURE, REPORTS AND DIAGNOSTICS (R-ACCOUNT-DELETE-03, owner 2026-12-14: "Fix them").
-- Follows 2027-01-02-account-deletion.sql and 2027-01-03-account-erasure.sql (apply those first). Idempotent.
-- ════════════════════════════════════════════════════════════════════════════
--
-- Found while drafting the privacy policy: several tables hold a player's id with NO foreign key to auth.users, so
-- deleting the account left the id (and sometimes the name) behind, and crash reports were kept for ever.
--
--   AT ERASURE (maint.account__erase_reports, called by the purge):
--     public.client_crash_reports   user_id -> null (the report stays, tied to nobody)
--     public.bug_reports            the identity inside report.client is removed: accountUserId, playerName,
--                                   userAgent, locale, sessionId (user_id itself is already set null by its FK)
--     public.dm_reports             rows where the deleted player was the SENDER are deleted (their own reports
--                                   already cascade)
--     moderation.lobby_chat_reports rows where they were the reporter or the reported are deleted
--     moderation.name_flags         their flags are deleted
--     moderation.name_resets        their account's reset names are deleted
--     moderation.log                account rows about them keep the action and time, lose the id and the names
--     ops.events                    their client write-failure rows are deleted
--   A table or column this database does not have is skipped.
--
--   EXPIRY (maint.diagnostics_prune, daily 04:53 UTC):
--     public.client_crash_reports   older than 180 days (crash, error and phone performance reports)
--     ops.events                    client write-failure rows older than 90 days
--   At most p_limit rows per table per run, so a backlog drains over days and never holds a long lock.
--
-- NOT changed: bug reports have no expiry (they are the bug board's work queue); message reports already expire at
-- 180 days. A report another player filed keeps up to 12 lines of chat context, which can include a deleted
-- player's name until that report expires.

create or replace function maint.account__erase_reports(p_user uuid) returns int
language plpgsql security definer set search_path = public as $$
declare
  n     int;
  total int := 0;
  uid   text := p_user::text;
begin
  if maint.account__has('public.client_crash_reports', array['user_id']) then
    update public.client_crash_reports set user_id = null where user_id = p_user;
    get diagnostics n = row_count; total := total + n;
  end if;

  if maint.account__has('public.bug_reports', array['user_id', 'report']) then
    update public.bug_reports
       set report = report #- '{client,accountUserId}' #- '{client,playerName}' #- '{client,userAgent}'
                           #- '{client,locale}' #- '{client,sessionId}'
     where user_id = p_user or report -> 'client' ->> 'accountUserId' = uid;
    get diagnostics n = row_count; total := total + n;
  end if;

  if maint.account__has('public.dm_reports', array['sender']) then
    delete from public.dm_reports where sender = p_user;
    get diagnostics n = row_count; total := total + n;
  end if;

  if maint.account__has('moderation.lobby_chat_reports', array['reporter', 'reported']) then
    execute 'delete from moderation.lobby_chat_reports where reporter = $1 or reported = $1' using p_user;
    get diagnostics n = row_count; total := total + n;
  end if;

  if maint.account__has('moderation.name_flags', array['owner_user', 'kind', 'target_id']) then
    execute 'delete from moderation.name_flags where owner_user = $1 or (kind = ''account'' and target_id = $2)' using p_user, uid;
    get diagnostics n = row_count; total := total + n;
  end if;

  if maint.account__has('moderation.name_resets', array['kind', 'target_id']) then
    execute 'delete from moderation.name_resets where kind = ''account'' and target_id = $1' using uid;
    get diagnostics n = row_count; total := total + n;
  end if;

  if maint.account__has('moderation.log', array['kind', 'target_id', 'before', 'after']) then
    execute 'update moderation.log set target_id = null, before = null, after = null where kind = ''account'' and target_id = $1' using uid;
    get diagnostics n = row_count; total := total + n;
  end if;

  if maint.account__has('ops.events', array['source', 'detail']) then
    execute 'delete from ops.events where source = ''client'' and detail ->> ''user'' = $1' using uid;
    get diagnostics n = row_count; total := total + n;
  end if;

  return total;
end;
$$;
revoke all on function maint.account__erase_reports(uuid) from public, anon, authenticated;

-- The purge: exactly 2027-01-03's, plus the reports step.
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

  -- R-ACCOUNT-DELETE-02 / -03: before the id is cut loose from the rows.
  total := total + maint.account__erase_replays(p_user);
  total := total + maint.account__erase_reports(p_user);
  insert into maint.account_erasure_queue (user_id) values (p_user) on conflict (user_id) do nothing;

  delete from auth.users where id = p_user;

  insert into maint.account_purge_log (requested_at, scrubbed, skipped) values (p_requested, total, skipped);
  return total;
end;
$$;
revoke all on function maint.account__purge_one(uuid, timestamptz) from public, anon, authenticated;

-- ── Expiry ──────────────────────────────────────────────────────────────────────────────────────────────────────
create or replace function maint.diagnostics_prune(p_limit int default 5000) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  lim     int := greatest(1, least(coalesce(p_limit, 5000), 50000));
  crashes int := 0;
  events  int := 0;
begin
  if maint.account__has('public.client_crash_reports', array['id', 'created_at']) then
    delete from public.client_crash_reports where id in (
      select id from public.client_crash_reports where created_at < now() - interval '180 days' order by created_at limit lim);
    get diagnostics crashes = row_count;
  end if;
  if maint.account__has('ops.events', array['id', 'at', 'source', 'kind']) then
    execute 'delete from ops.events where id in (select id from ops.events
               where source = ''client'' and kind = ''write_failure'' and at < now() - interval ''90 days'' order by at limit $1)' using lim;
    get diagnostics events = row_count;
  end if;
  return jsonb_build_object('crashReports', crashes, 'writeFailures', events);
end;
$$;
revoke all on function maint.diagnostics_prune(int) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'diagnostics-prune';
    perform cron.schedule('diagnostics-prune', '53 4 * * *', 'select maint.diagnostics_prune()');
  end if;
end;
$$;
