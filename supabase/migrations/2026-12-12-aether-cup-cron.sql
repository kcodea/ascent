-- THE AETHER CUP's weekly payout job (R-CUP-04). APPLY AFTER 2026-12-12-aether-cup.sql, on the live project only (needs the
-- pg_cron extension: Supabase Dashboard > Database > Extensions > pg_cron). Idempotent.
--
-- Every hour at :05, `aether_cup_settle_due()` pays every Cup week that has closed and is not yet paid (normally the one
-- that closed at Monday 23:59, paid at 00:05). Hourly rather than weekly so the job never has to know the Cup's clock
-- zone or daylight saving, and a missed run (an outage, a deploy) heals itself an hour later. Cheap: when nothing is due
-- it is one indexed read of the unpaid weeks. Every standings read also calls it, so a week pays even with the job off;
-- a week can never pay twice (the week row lock + `settled_at`, the unique payout row, and the Aether ledger key).

create extension if not exists pg_cron;

do $$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'aether-cup-settle';
  perform cron.schedule('aether-cup-settle', '5 * * * *', 'select public.aether_cup_settle_due()');
end;
$$;
