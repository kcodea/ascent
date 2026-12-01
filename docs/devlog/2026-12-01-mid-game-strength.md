# 2026-12-01: Mid Game Strength replaces Relevant Strength on the game recap

Rule R-RESULTS-STRENGTH-MID-01 (new); R-RESULTS-STRENGTH-WINDOW-01 retired. Owner, in order:

1. "i want to change the logic. lets have a \"turn 8 strength\" and a \"Run Strength\" calc - lets remove relevant
   strength for now"
2. "Lets instead call it Mid game strength and have it equally weighed between turns 7 8 and 9"
3. "a run that does not reach round 9 should not get a mid game strength. it should show as greyed out instead."
4. "each round is simulated against 100 random boards of the same round. so round 7 against 100 round 7 boards, and
   so on. the strength will simply be how many wins or ties they get for each of the three rounds and averaged. so if
   it was like: turn 7 was 50/100, 8 was 90/100 and 9 was 100/100, then strength would be an 80"

## Why

Players read Relevant Strength and Run Strength as the same kind of number and they were not. Relevant Strength was a
weighted average of round ranks over the rounds the viewer shared with a seat: it depended on when the VIEWER'S game
ended, and it was never ranked, so the best game in the pool read 93. On the 250 live games of 2026-12-01, 110 showed
the two numbers more than 10 points apart. A Discord thread ("this is a 71") started from it.

## What shipped

- **Mid Game Strength.** Each of a seat's boards on rounds 7, 8 and 9 fights 100 boards of the same round once. A
  round's score is the fights it won or tied (0 to 100). The number is the plain average of the three round scores.
  A count of fights, not a rank: it does not move when the pool does, and it can be checked by eye (the hover tip
  shows the three round scores).
- **The 100 boards are random but fixed** (`packages/sim/src/lobby/strengthReference.mid.v1.json`, `set2-mid-v1`,
  634 KB, its own lazy chunk). `npm run strength -- midref` draws them from the cached live pool: for each round, a
  seeded uniform draw of 100 of the real boards with minions that the live recorded games fielded that round, one
  per game. It then scores every live game against the new set and prints the spread.
- **Scored in the background.** A second instance of the board strength scorer, pointed at the Mid Game set
  (`midGameScorer`, `packages/ui/src/boardStrength/index.ts`), in the sim worker (`ref: 'mid'`). Your boards are
  queued as each is captured; the recorded opponents' round 7 to 9 boards at the game's first End Turn
  (`midGameSeatBoards`). 300 fights a seat, 2,400 a table, about 0.9 ms a fight in node. The run-end record waits at
  most 4 seconds for a straggler.
- **The record** stores `MatchSeat.midStrength`, `midRounds` (the three round scores) and `midShort`. A stored number
  is read back only with three rounds whose average it is.
- **A run that did not reach round 9** has no number and shows greyed out (`midShort`). Your seat: your game ended
  before round 9. A recorded opponent: its recording ended before round 9.
- **Relevant Strength is removed**: `windowStrengthOf`, `strengthWindowWeights`, `MatchSeat.windowStrength` and
  `MatchDetails.strengthWindow` are gone; an older stored record's two fields are dropped by the parser.
- Run Strength, the per-round strip and matchmaking are unchanged. The scoring probe gained two reference options
  used only by the Mid Game set (`drawPoints`, and side alternation by reference board when each is fought once);
  every v2 score is byte-identical (the existing parity tests pass).

## Decisions made without a ruling (each can be overruled)

1. **"Random" is a fixed random draw, not new boards per fight.** The engine's one rule that cannot bend is that the
   simulation is deterministic: the same board must score the same on every device and in every record. New random
   boards per game would also make two players see different numbers for the same recorded game.
2. **No cap per player in the draw.** The owner asked for random boards. The live pool of 2026-12-01 is 46% one
   player's games, and so is the set (46% at each of the three rounds, 7 players in all).
3. **One fight per board**, the scored board taking each side in turn, so the first-attack edge evens out over the 100.
4. **A board may meet itself.** A recorded opponent's board can be one of the 100 (40% of the live boards are).
5. **Older records show Run Strength only.** Their per-round numbers are ranks, a different measure.
6. **Layout unchanged.** Mid Game Strength took Relevant Strength's place: first and larger.
7. **Player text says "rounds"**, the game's word, where the owner said "turns".
8. **The strip under a seat still shows board ranks** ("Game strength by round"), so a round can read one number in
   the strip and another in the tip. They are different measures; whether to keep the strip is open.

## Measured (the 250 live games of 2026-12-01, the cached pool)

- 244 games have a number; 6 did not reach round 9.
- Spread: min 4, p10 23, p25 37, median 55, p75 74, p90 86, max 99. The median sits above 50 because a tie counts as
  a win.
- Per round: median 53, 56 and 56. Boards at 100 of 100: 2, 1 and 3. At 0: 1, 0 and 1.

| Game | Round 7 | Round 8 | Round 9 | Mid Game |
|---|---|---|---|---|
| 2nd place, 15 rounds, the 475/466 board | 98 | 96 | 82 | 92 |
| The imp board, 16 rounds | 84 | 69 | 44 | 66 |
| Gorun, recording ended round 10 | 59 | 33 | 25 | 39 |

## Not verified

- The recap was not looked at in a running game, and the background queue was not watched in a real session. The
  tests pin the numbers, the queueing, the worker protocol, the record, the labels and the tips.
- The cost of the extra fights on a phone was not measured. They run in the worker, off the main thread.
