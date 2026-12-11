# Unranked games record no boards for now (2026-12-11)

Owner: "stop recording unranked boards for now". Rule: R-UNRANKED-08. Branch `fix/unranked-no-board-recording`.

Unranked opened today as Ranked's own game (R-UNRANKED-07). Its boards were tagged Unranked, filed in their own pool lane,
and then never seated by anyone: Ranked never seats an Unranked run, and the Unranked game seats only Ranked runs. They
only cost space on the Free database.

- `UNRANKED_RECORDS_BOARDS = false` and `recordsBoards(run)` in `sim/lobby/unranked.ts`.
- `store.ts` run end: when not recording, nothing goes to the local board library and `uploadBoards` is never called. A
  late scoring pass is still let finish and then forgotten, so the scorer holds nothing.
- Unchanged: the Career row, telemetry, the Aether Cup, and every other mode's recording.
- Boards that Unranked games uploaded between the two merges today (if any) stay where they are, in `unranked:standard`.

To record again (a trial that seats Unranked runs): flip the switch.
