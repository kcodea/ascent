# 2026-12-01: Mid Game Strength replaces Relevant Strength on the game recap

Rule R-RESULTS-STRENGTH-MID-01 (new); R-RESULTS-STRENGTH-WINDOW-01 retired. Owner: "i want to change the logic. lets
have a \"turn 8 strength\" and a \"Run Strength\" calc - lets remove relevant strength for now", then "Lets instead call
it Mid game strength and have it equally weighed between turns 7 8 and 9".

## Why

Players read Relevant Strength and Run Strength as the same kind of number and they were not. Relevant Strength was a
weighted average of round ranks over the rounds the viewer shared with a seat; it depended on when the VIEWER'S game
ended, and it was never ranked, so the best game in the pool read 93. Measured on the 250 live games on 2026-12-01,
110 showed the two numbers more than 10 points apart. A Discord thread ("this is a 71") started from it.

## What shipped

- **Mid Game Strength** = the plain average of a seat's board percentile on rounds 7, 8 and 9
  (`midGameStrengthOf`, `MID_GAME_ROUNDS` in `packages/sim/src/lobby/boardStrength.ts`). Stored on the match record
  as `MatchSeat.midStrength`.
- It describes the game the seat played, not the rounds you saw. Your seat reads your own rounds; a recorded opponent
  reads its recording's boards on rounds 7 to 9 (`opponentMidStrength` in `matchDetails.ts`), even when it was knocked
  out of YOUR lobby in round 5. Two people who met the same recorded game now see the same number for it.
- Real rounds only: past a recording's end the lobby repeats the final board, and that board is left out. Run Strength
  counts real rounds only too.
- **Relevant Strength is removed**: `windowStrengthOf`, `strengthWindowWeights`, `MatchSeat.windowStrength` and
  `MatchDetails.strengthWindow` are gone. An older stored record's two fields are dropped by the parser.
- Run Strength, the per-round strip and matchmaking are unchanged. The strip is labelled "Game strength by round" on
  every record again.

## Decisions made without a ruling (each can be overruled)

1. **Not ranked among games.** The owner's words are an equal weighting of three rounds, and that is what it is. It is
   therefore still an average of ranks: on the live pool it sits within 9 points of its own rank (88 of 250 games more
   than 5 away; the top tenth starts at 85, the median is 50). Ranking it needs the spread of every live game's mid
   game average on the client, which means a database migration. Not done.
2. **A game that ended on round 7 or 8** averages the mid game rounds it played. In the live pool 244 of 250 games
   have all three rounds and 6 have two.
3. **Older records.** Your own seat gets the number from its stored rounds (the same calculation). An opponent seat on
   an older record shows Run Strength only: its stored rounds stop where you last saw it and can hold a repeated final
   board, so the number would not mean the same thing.
4. **Layout unchanged.** Mid Game Strength took Relevant Strength's place: first and larger, Run Strength second.
5. **Player text says "rounds"**, the game's word, where the owner said "turns".

## What the three reported games read (re-scored pool, 2026-12-01)

| Game | Rounds 7, 8, 9 | Mid Game | Run |
|---|---|---|---|
| 2nd place, 15 rounds, the 475/466 board | 99, 95, 79 | 91 | 91 |
| The imp board, 16 rounds | 83, 64, 37 | 61 | 90 |
| Gorun, recording ended round 10 | 40, 34, 22 | 32 | 37 |

Across the 250 live games, Mid Game Strength and Run Strength differ by more than 10 points in 130 and by more than 20
in 55. That is expected: they now measure different things on purpose (three mid rounds against the whole game).

## Not verified

- The recap was not looked at in a running game. The tests pin the numbers, labels, order and tips.
- These numbers come from the whole-pool re-score, which has not been applied to the live database yet; until it is,
  the stored scores (and so both numbers) are the pre-patch ones for some games.
