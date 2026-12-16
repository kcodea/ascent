# Two tests that were red only on a local machine (2026-12-16)

Test-only change, no behaviour change.

- **`apps/dash/src/server/analytics.db.test.ts` failed 10 tests in the evening, US Eastern.** PGlite starts its session
  in the machine's time zone, Supabase runs in UTC. The tests ask for `current_date` (session zone) and tell the RPCs the
  zone is UTC, so once the UTC day had turned over (7 pm in winter, 8 pm in summer, until midnight) "today" was
  yesterday. CI runs in UTC and never saw it. Reproduced by running the file with the process clock moved to
  2026-12-16 04:31 UTC: the same 10 tests fail, and all pass at 14:00 UTC. The SQL is right: it converts with the zone
  it is given. `STUB` in `analyticsDb.ts` now sets the session to UTC, which covers every dash test built on it, and a
  test checks the zone, so dropping the line fails at any hour on a machine that is not in UTC.
- **`packages/tools/src/launcherArt.test.ts` failed in a checkout path with a space.** It gave sharp `URL.pathname`,
  which keeps `%20`. It now uses `fileURLToPath`.

A new PGlite test that uses `current_date` or a bare `::date` needs `set time zone 'UTC'` too.
