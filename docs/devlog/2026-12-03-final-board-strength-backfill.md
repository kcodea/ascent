# Final Board Strength backfilled for pre-0.2.23 games (2026-12-03)

Owner ask: "backfill the final board strength for those old games". Ranked match records saved before v0.2.23
(`run_history.entry.match`, 817 games) had no `finalStrength` / `finalRound` on their seats, because the client only
started scoring it in v0.2.23, so the recap hover showed nothing for them.

`packages/tools/src/strength/finalBoardBackfill.ts` reads each seat's fielded board from `boards` by its `runKey`
(your own seat: the board of exactly that round; an opponent: its latest board at or before that round, carried in as
the client's `queueFinalBoards` does), scores it against the committed round sets (`set2-rounds-v1`) and writes
`supabase/backfill/2026-12-03-final-board-strength.sql`. The UPDATE only fills a seat that has no score, so a re-run
never overwrites one.

- `validate` mode re-scored the 12 games that already carried it: 96 of 96 seats equal to what the client stored.
- Scored 6,526 of 6,529 seats (3 have no recorded board). Applied to production, ledger row 123; every match record
  now has it.
- Not backfilled: Mid Game Strength (the round 7 to 9 boards are in `boards`, so the same tool could do it).
