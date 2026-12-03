-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════
-- THE LOBBY QUEUE: Ranked or Unranked (owner 2026-12-02, R-UNRANKED-04)
-- ═══════════════════════════════════════════════════════════════════════════════════════════════════════════
--
-- Apply with `npm run db:apply -- supabase/migrations/2026-12-12-unranked-queue.sql --yes`. No order dependency.
-- Idempotent: safe to re-run. NOT applied by the PR that adds it (feat/unranked-queue); the owner applies it.
--
-- The Unranked tab (R-UNRANKED-01) plays lobby games that never move rank. Both queues count toward the weekly Aether
-- Cup, which must tell them apart, so every record a lobby game leaves names its queue under one name, `queue`:
--   boards.queue          on every board of a lobby game (the Unranked board's snapshot jsonb also carries `queue` and
--                         `trialId`, which is what the pool and seat selection read: no pool function changes here)
--   run_history.queue     the Career row (the `entry` jsonb also carries `queue` and `trialId`)
--   run_telemetry.queue   the telemetry row (`derived` also carries `queue` and `trialId`; its `source` is 'unranked')
-- NULL = a row from before this file, or a row that is not a lobby game (Practice, Gauntlet, the tutorial). A reader
-- that wants "Ranked" reads `coalesce(queue, 'ranked')` on lobby rows (`mode = 'lobby'` / `source = 'ladder'`).
--
-- THE CLIENT IS SAFE EITHER WAY: it names the column only when it knows the queue, and the durable outbox drops a
-- column the server says is missing (R-NET-OUTBOX-01), so a client that ships before this file keeps writing (the
-- queue then lives only in the jsonb). The game session flush (`session_cf_flush`) inserts the columns the
-- `authenticated` role may insert; these tables grant insert at table level, so the new columns are covered.
--
-- Ranked Duos results are written by the Versus Worker (`versus_group_matches`), which is always Ranked.
--
-- ROLLBACK: `alter table public.<t> drop column if exists queue;` for the three tables, and the two indexes.

begin;

alter table public.boards add column if not exists queue text;
alter table public.run_history add column if not exists queue text;
alter table public.run_telemetry add column if not exists queue text;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'boards_queue_check') then
    alter table public.boards add constraint boards_queue_check check (queue is null or queue in ('ranked', 'unranked'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'run_history_queue_check') then
    alter table public.run_history add constraint run_history_queue_check check (queue is null or queue in ('ranked', 'unranked'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'run_telemetry_queue_check') then
    alter table public.run_telemetry add constraint run_telemetry_queue_check check (queue is null or queue in ('ranked', 'unranked'));
  end if;
end $$;

-- The weekly Aether Cup reads a week of finished lobby games by queue.
create index if not exists run_history_queue_created_idx on public.run_history (queue, created_at) where queue is not null;
create index if not exists run_telemetry_queue_idx on public.run_telemetry (queue) where queue is not null;

commit;
