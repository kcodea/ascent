# 2026-12-12 — A desktop quit is no longer counted as a crash; bug reports carry lag numbers

A player (Discord, relayed by the owner) said the game "has been lagging and crashing a lot" and asked how to send
diagnostic logs. Looking them up showed two holes. Rules **R-CRASH-QUIT-01** and **R-LAG-LOG-01** (foundation). Branch
`fix/desktop-quit-not-crash`.

## What the data looked like

- The player: 24 desktop `crash-session` rows in 30 days, one to three a day, across every build from 0.2.18 to 0.2.31,
  and NO `renderer-gone` from the shell beside any of them. One `renderer-hang`.
- The fleet: 117 desktop `crash-session` rows from 17 players in 7 days, about one per player per day.
- Every row on a given build ends on the same repeating step ("art stream", "gate revealOut"), so the last step is only
  the last thing logged, not where anything died.

A real renderer crash writes a shell report with a reason. None existed. So each row was either a normal quit or the
whole app dying, and nothing could tell which.

## Why a quit could look like a crash

The page's only sign of a normal close was a localStorage write on `pagehide` (`errorReport.ts installSentinel`).
Nothing promises that write reaches the disk before the process is gone when the app quits. **This was not reproduced
locally** (no Electron in the checkout); the fix does not depend on it being the cause.

## The fix

The main process knows for certain how a launch ended, so it says so:

- `apps/desktop/crashReports.cjs trackExit`: `<userData>/last-exit.json` is written `clean: false` when a launch starts
  and `clean: true` (synchronously) at `will-quit` / `quit`, and at the game window's `session-end` (Windows shutting
  down or logging off kills the app without `will-quit`). Not at `before-quit`, where a quit can still be cancelled.
- The next launch reads the previous record before overwriting it and hands it to the first page load, once
  (`ascentDesktop.takeLastExit`). A page reloaded inside the same launch gets null.
- `errorReport.ts applyShellExit`: a crashed session inside a launch the shell saw quit is dropped. One from a launch
  the shell saw die is sent with `detail.shellExit: 'unclean'`. No word from the shell changes nothing (an older exe).
- Pairing with the shell's `renderer-gone` happens first, and a shell report is never dropped.
- `main.cjs`: a second instance (no lock) installs no crash recording, so it cannot overwrite the first's record.

Needs a new exe. A new web bundle on an old shell behaves as before.

## Lag

`packages/ui/src/lagLog.ts`: one `long-animation-frame` PerformanceObserver, installed in `main.tsx`. No rAF loop, no
timer, nothing stored, nothing sent by itself: the browser calls it only for a frame of 50 ms or more. It keeps counts,
per-step totals and the newest 24 slow frames with their longest script. `buildClientContext` puts the snapshot in the
bug report's `client.perf` (the Edge Function stores `client` as it comes; no server change).

Not seen by it: a steady low frame rate made of frames under 50 ms.

## After the exe ships

Count `crash-session` rows with and without `shellExit` per exe version (`docs/ops/crash-reports.md`). If rows marked
`unclean` stay near one per player per day, the app really is dying on close and that is the next thing to chase.
