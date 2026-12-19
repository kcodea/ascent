# 2026-12-10: shop tier by round on the dev dashboard's Balance tab

Owner ask: "a graph that shows average tier upgrades by round in a line graph on our balance tab of the dev dashboard.
I wanna see average, average for wins, top 4, and bottom 4".

- **Source.** `run_telemetry.tier_by_wave` (index = round, value = shop tier held). Checked against the live upgrade
  log (`derived.upgrades`) on the last 30 days: 9,558 of 9,558 points agree, so no game change was needed.
- **SQL.** `supabase/migrations/2026-12-10-analytics-tier-curve.sql`: `analytics.tiers` + `public.analytics_tiers`,
  service role only, on the Balance field's own filters (mode, set, range, test users out). One row per round with the
  run count and average tier for all runs, 1st place, top 4 and bottom 4.
- **Dashboard.** `/api/tiers` (same guard and filters as `/api/balance`), `apps/dash/src/tierCurve.ts`, and a
  "Shop tier by round" section above the Balance table. A failed read never holds the tab up.
- **Reading it.** A run counts only in the rounds it played, so later rounds are survivors only. A line ends at the
  first round with fewer than 5 runs still playing. Read "tier upgrades by round" as the average tier held each round
  (builder reading, not confirmed).
- **Not live until** the migration is applied and the dashboard is deployed (`npm run dash:deploy -- --owner-approved`).
