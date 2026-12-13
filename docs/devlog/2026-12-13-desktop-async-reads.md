# 2026-12-13 — The desktop app no longer waits on the disk for a file; a frozen window reports itself

Follows `2026-12-12-desktop-quit-not-crash.md`. The player who reported "lagging and crashing" sent a Task Manager graph:
a 500 GB hard disk (Toshiba DT01ACA050), holding Windows and the game, at 100% active time. Rule
**R-DESKTOP-ASYNC-READ-01** (foundation). Branch `perf/desktop-async-reads`. Step 2 of the plan the owner approved; the
later steps (one archive for the game files, updates without a full unpack) are not built.

## What the data said

In 30 days the fleet sent zero `renderer-gone` / out-of-memory / GPU-process reports from the exe, and one
`renderer-hang`. So "crashing" on that machine is most likely the WINDOW freezing and the player closing it. The `app://`
handler read every file with `readFileSync` on the main process, which owns the window and routes input: on a pegged
hard disk each of a few thousand reads holds it for tens or hundreds of milliseconds. A frozen main process could not
report itself. This reading comes from the code and the graph; it was not reproduced on a hard disk.

## The change

- `apps/desktop/appProtocol.cjs` (new, out of `main.cjs`): `createAppHandler` reads with `fs.promises.readFile`. Same
  bytes, same content types, same `Content-Length`, the SAME cache headers (the 2026-09-04 fix: without them the exe
  hitched worse as the game went on). No `existsSync`: a failed read is the 404, which now also covers a folder.
- `apps/desktop/crashReports.cjs createStallMeter`: a 500 ms timer in the main process measures how late it ran. The
  first time a launch reaches 2 s, 5 s, 15 s or 60 s it records one `main-stall` report (`ms`, and the counts of stalls
  over 250 ms and 1 s so far). A gap of 5 minutes or more, the tick after suspend / resume, and anything after
  `before-quit` are ignored. The timer is unref'd and never runs in the page.
- `errorReport.ts`: `main-stall` is a desktop kind; the row carries `detail.stallMs`.

## Measured

`readbench` over the 2,631 art files (171 MB), 8 requests at a time, warm cache, an SSD:

| handler | main thread held inside the handler | wall |
|---|---|---|
| synchronous (before) | 588 to 615 ms | 604 to 631 ms |
| asynchronous (after) | 29 to 31 ms | 207 to 241 ms |

That is the best case for the old handler. On a cold hard disk its hold is the whole seek time. Not measured: a hard
disk, the packaged exe, frame times in the page.

## What it does not do

The disk does the same amount of work: art takes as long to arrive on a hard disk. That is the one-archive step.

## After the exe ships

`main-stall` rows per exe version (`docs/ops/crash-reports.md`). They count in the crash alerts, so a first-seen-kind
alert after the release is expected, not a new problem.
