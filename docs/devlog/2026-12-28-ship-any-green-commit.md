# 2026-12-28: Pictures merge any time, ship any green commit, and the re-score is its own job

Rule R-SHIP-COMMIT-01; R-CI-LAUNCHER-PICTURES-01 and R-STRENGTH-RESCORE-01 amended. Last of the three ship speedups (after
`2026-12-28-faster-ci.md` and `2026-12-28-ship-while-tests-run.md`).

- **Launcher pictures.** A picture commit on `main` skipped the tests only if the commit before was already green; merged a minute early,
  it ran everything again. Its `verify` now waits for that commit's `verify` and copies the result.
- **`--green` / `--commit <id>`.** A red or still running tip no longer blocks a release of what is ready. Only commits on `main` since the last
  release tag qualify, so a ship can never take back something players already have. Ship lists what is left out.
- **`npm run ship:rescore`.** The ship used to end with up to half an hour of re-scoring. It now leaves a note
  (`.claude/ship-rescore.json`) and is done. The job has its own worktree, so the next ship can run beside it. A release that changes no
  combat carries an unfinished one forward, or those boards would keep old scores.
- **Private settings from a second worktree.** `.env` is untracked, so a ship run from another worktree did not see the standing key or the
  database key. Both fall back to the primary checkout's `.env` (`scripts/lib/devEnv.mjs`).
