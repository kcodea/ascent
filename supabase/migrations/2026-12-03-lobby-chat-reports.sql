-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════
-- LOBBY CHAT REPORTS (owner 2026-12-03: "talk with the community, talk with players if they opt in" with moderation from
-- day one; feat/live-room-social; R-LOBBY-CHAT-REPORT-01). A player or spectator can Report a lobby chat message (a
-- live game's chat, a Versus room's chat). Lobby chat lives only in the game's Durable Object (never in Supabase), so
-- the report carries the message and the few around it AS THE REPORTER SAW THEM: stored with `verified = false`, so the
-- moderation queue shows them as the reporter's copy, not the server's. (A later Worker change can re-send the object's
-- own copy through a key-gated writer and set `verified`; see the PR body.)
-- ══════════════════════════════════════════════════════════════════════════════════════════════════════════
-- APPLY AFTER 2026-11-28-moderation.sql (the `moderation` schema). ADDITIVE and idempotent (safe to re-run).
--
-- WHAT IT ADDS
--  1. moderation.lobby_chat_reports: reporter, the reported account, the game, the message id / body / time, the
--     context (up to 12 messages, each capped), the reason, status bookkeeping like dm_reports.
--  2. public.lobby_chat_report(...): signed-in callers only (not anon), one report per reporter per message, at most 30
--     reports per reporter per day, every text capped, never a report of yourself.
--  3. Retention: reports older than 180 days are pruned by the existing dm-prune job's schedule (its own job here).
--
-- ERRORS (raise exception '<code>'): not_signed_in, bad_reason, bad_target, self_report, too_many.

create table if not exists moderation.lobby_chat_reports (
  id          bigint generated always as identity primary key,
  reporter    uuid not null,
  reported    uuid not null,
  game_key    text not null check (char_length(game_key) <= 120),
  message_id  text not null check (char_length(message_id) <= 64),
  body        text not null check (char_length(body) <= 2000),
  sent_at     timestamptz,
  context     jsonb not null default '[]'::jsonb,
  reason      text not null default 'other' check (reason in ('abuse', 'spam', 'cheating', 'other')),
  verified    boolean not null default false,
  created_at  timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by text,
  note        text,
  unique (reporter, message_id)
);
create index if not exists lobby_chat_reports_open on moderation.lobby_chat_reports (created_at desc) where reviewed_at is null;
create index if not exists lobby_chat_reports_reporter_day on moderation.lobby_chat_reports (reporter, created_at desc);
revoke all on moderation.lobby_chat_reports from public;

create or replace function public.lobby_chat_report(
  p_game text, p_message text, p_reported uuid, p_body text, p_sent_at timestamptz default null,
  p_context jsonb default '[]'::jsonb, p_reason text default 'other'
)
returns jsonb
language plpgsql security definer set search_path = public, moderation as $$
declare
  v_me uuid := auth.uid();
  v_reason text := coalesce(p_reason, 'other');
  v_ctx jsonb := '[]'::jsonb;
  v_item jsonb;
begin
  if v_me is null or coalesce((auth.jwt() ->> 'is_anonymous')::boolean, false) then raise exception 'not_signed_in'; end if;
  if v_reason not in ('abuse', 'spam', 'cheating', 'other') then raise exception 'bad_reason'; end if;
  if p_reported is null or p_game is null or p_message is null or p_body is null
     or char_length(p_game) > 120 or char_length(p_message) > 64 or char_length(p_body) > 2000 then raise exception 'bad_target'; end if;
  if p_reported = v_me then raise exception 'self_report'; end if;
  if (select count(*) from moderation.lobby_chat_reports where reporter = v_me and created_at > now() - interval '1 day') >= 30 then
    raise exception 'too_many';
  end if;
  -- The context: at most 12 messages, each { from, name, body, at } with every text capped.
  if jsonb_typeof(p_context) = 'array' then
    for v_item in select value from jsonb_array_elements(p_context) limit 12 loop
      if jsonb_typeof(v_item) = 'object' then
        v_ctx := v_ctx || jsonb_build_array(jsonb_build_object(
          'from', left(coalesce(v_item ->> 'from', ''), 64), 'name', left(coalesce(v_item ->> 'name', ''), 40),
          'body', left(coalesce(v_item ->> 'body', ''), 2000), 'at', left(coalesce(v_item ->> 'at', ''), 32)));
      end if;
    end loop;
  end if;
  insert into moderation.lobby_chat_reports (reporter, reported, game_key, message_id, body, sent_at, context, reason)
  values (v_me, p_reported, p_game, p_message, p_body, p_sent_at, v_ctx, v_reason)
  on conflict (reporter, message_id) do nothing;
  return jsonb_build_object('reported', true);
end;
$$;
revoke all on function public.lobby_chat_report(text, text, uuid, text, timestamptz, jsonb, text) from public, anon;
grant execute on function public.lobby_chat_report(text, text, uuid, text, timestamptz, jsonb, text) to authenticated;

create or replace function moderation.lobby_chat_reports_prune()
returns int
language plpgsql security definer set search_path = moderation as $$
declare v_n int;
begin
  delete from moderation.lobby_chat_reports where created_at < now() - interval '180 days';
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function moderation.lobby_chat_reports_prune() from public;

do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'lobby-chat-reports-prune';
    perform cron.schedule('lobby-chat-reports-prune', '23 4 * * *', 'select moderation.lobby_chat_reports_prune()');
  end if;
end;
$$;
