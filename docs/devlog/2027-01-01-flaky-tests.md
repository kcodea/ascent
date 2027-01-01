# 2027-01-01: tests that failed at random (R-CI-FLAKE-01)

Read every red CI run since 2026-12-25 (49 runs, re-run attempts included) and the timings of 40 green ones. Most red runs were real
mistakes caught on a branch. The random ones since 2026-12-29 were three tests:

- **`simWorker/handler.test.ts`, "a mid job..."** (the most frequent). 520 real fights against vitest's default 5 s limit; CI takes 4 to
  6 s. Already given 20 s in #3429.
- **`versus/versusBot.db.test.ts`**. The database rolled the hero offers, and about 1 run in 30 gave the "empty board" opponent Nexus,
  whose Core fights. Already pinned with `setseed` in #3449.
- **`guides/guidesReportsPanel.test.tsx`, "nothing about reports is kept..."**. Loading `store.ts` armed the settings sync's first look,
  which writes `ascent.settingsSync.v1` 2 s later, into whichever test was running. Fixed here: the triggers are not started in tests
  (`settingsSync.test.ts` installs them itself). Any test that checks storage was exposed.

The 5 s limit was the wider problem: several async tests that nobody had seen fail were already at 80 to 99% of it on CI
(`poolRollingWindow.db`, `compendiumSetPicker`, `phInfoPages`, `packs.db`). The default is now 60 s for tests and hooks, and the shorter
hand-set limits (15 and 20 s) are gone. A hung test still fails, just later. No `retry`: it would hide the next one of these.

A run on a deliberately overloaded machine found one more: tests that wait for a lazily loaded page by looking every 10 ms gave up after
300 looks (about 3 s), and `vi.waitFor` after 1 s. Those waits now go on for 30 s or more; they still end the moment the thing appears.

To look for the next one, compare test durations in green CI logs with their limits, and compare failures on `main` with the run after.
