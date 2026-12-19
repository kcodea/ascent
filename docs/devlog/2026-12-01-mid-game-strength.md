# 2026-12-01: Mid Game Strength and Final Board Strength replace Relevant and Run Strength on the game recap

Rules R-RESULTS-STRENGTH-MID-01 and R-RESULTS-STRENGTH-FINAL-01 (new); R-RESULTS-STRENGTH-WINDOW-01 retired. Owner, in
order:

1. "i want to change the logic. lets have a \"turn 8 strength\" and a \"Run Strength\" calc - lets remove relevant
   strength for now"
2. "Lets instead call it Mid game strength and have it equally weighed between turns 7 8 and 9"
3. "a run that does not reach round 9 should not get a mid game strength. it should show as greyed out instead."
4. "each round is simulated against 100 random boards of the same round. so round 7 against 100 round 7 boards, and
   so on. the strength will simply be how many wins or ties they get for each of the three rounds and averaged. so if
   it was like: turn 7 was 50/100, 8 was 90/100 and 9 was 100/100, then strength would be an 80", then "after this lets
   think through final board strength"
5. On the final board (asked: 100 random final boards from all games, or 100 boards from the round it ended on):
   "Same round instead", and "sample from within the 500 most recent snapshots, the same body of boards available to
   play against"
6. Asked which board an opponent's number scores: the board shown. Asked about rounds 16 and later: "Can we do
   whatever the baord was at 15? Against ither round fifteen". Asked whether it is a third number: "Replace Run
   Strength".

## Why

Players read Relevant Strength and Run Strength as the same kind of number and they were not. Both were built from
ranks among the pool's games; Relevant Strength depended on when the VIEWER'S game ended and was never ranked, so the
best game in the pool read 93. On the 250 live games of 2026-12-01, 110 showed the two numbers more than 10 points
apart, and the recap printed them beside a board they did not describe. A Discord thread ("this is a 71") started
from it. Both new numbers are counts of fights a named board won, and the tip shows what each was fought against.

## What shipped

- **The round sets** (`packages/sim/src/lobby/strengthReference.rounds.v1.json`, `set2-rounds-v1`, 2755 KB, its
  own lazy chunk): 100 boards for each of rounds 1 to 15. `npm run strength -- roundsets` draws them from the cached
  pool: the body is the newest 500 eligible games by id (the server's rolling window, once it is 500), and each round
  is a seeded uniform draw of 100 of the real boards with minions those games fielded that round, one per game. It
  then scores every game of the body and prints the spread of both numbers.
- **A round score** is the fights a board won or tied against its round's 100, once each (`roundWinsOf`).
- **Mid Game Strength** = the plain average of a seat's round scores on rounds 7, 8 and 9. A run that did not reach
  round 9 has none and shows greyed out (`midShort`).
- **Final Board Strength** = the round score of the board the recap shows for a seat, in the round it was fielded. A
  game that went past round 15 is scored by its round 15 board against round 15 boards.
- **Run Strength left the recap** (tiles, scoreboard rows, game page header). It is still stored on the record and
  still drives matchmaking and the Career / Recent Games list rows ("Game strength").
- **Scored in the background.** A second instance of the board strength scorer, pointed at the round sets
  (`roundScorer`, `packages/ui/src/boardStrength/index.ts`), in the sim worker (`ref: 'rounds'`). Queued: each of
  your boards as it is captured, the recorded opponents' round 7 to 9 boards at the game's first End Turn
  (`midGameSeatBoards`), and every seat's final board when the game ends (`finalBoardSeatBoards`; the scorer gained
  `enqueueAt` for one board against one later round). About 0.9 ms a fight in node. The run-end record waits at most
  4 seconds.
- **The record** stores `midStrength` + `midRounds` (or `midShort`) and `finalStrength` + `finalRound`. A stored
  Mid Game number is read back only with three rounds whose average it is; a final number only with its round.
- **Relevant Strength is removed**: `windowStrengthOf`, `strengthWindowWeights`, `MatchSeat.windowStrength` and
  `MatchDetails.strengthWindow` are gone; an older stored record's two fields are dropped by the parser.
- Matchmaking and the per-round strip are unchanged. The scoring probe gained two reference options used only by the
  round sets (`drawPoints`, and side alternation by reference board when each is fought once); every v2 score is
  byte-identical (the existing parity tests pass).

## Decisions made without a ruling (each can be overruled)

1. **"Random" is a fixed random draw, not new boards per fight.** The engine's one rule that cannot bend is that the
   simulation is deterministic: the same board must score the same on every device and in every record.
2. **No cap per player in the draw.** The owner asked for random boards. The 500 games are 25% one player's,
   and a round's 100 are 22 to 40% one player's (7 players in all).
3. **The body is the newest 500 games by id**, as the owner asked. The server's live window is still 250 until the
   500 migration (kcodea/ascent#2953) is applied; all 250 are inside the 500.
4. **One fight per board**, the scored board taking each side in turn.
5. **A board may meet itself**: a recorded board can be one of its round's 100.
6. **Every seat with a snapshot board gets a Final Board Strength**, generated seats included. Mid Game Strength
   stays with real recordings and your own boards.
7. **A board repeated past its recording's end** is scored in the round it was shown, as the table met it.
8. **Your own seat in Practice has no numbers**: Practice captures none of your boards.
9. **The run-end record and the "Calculating Score" lock wait for the final boards** (they cannot be fought earlier:
   which board a seat shows is only known when the game ends), capped at 4 seconds.
10. **Older records show neither number.** Their per-round numbers are ranks.
11. **Layout unchanged.** Mid Game Strength first and larger, Final Board Strength in Run Strength's slot.
12. **Player text says "rounds"**, the game's word, where the owner said "turns".
13. **The strip under a seat still shows board ranks** ("Game strength by round"). Whether to keep it is open.

## Measured (the newest 500 games, pool fetched 2026-12-01 21:59 UTC)

- Boards in the body per round: 426, 485, 483, 497, 500, 500, 500, 500, 481, 458, 414, 370, 293, 216 and 128 for rounds 1 to 15. Rounds 16, 17 and 18 have 43, 13 and 4, which is why a game past
  round 15 is read at round 15.
- **Mid Game Strength**: 481 games have a number, 19 did not reach round 9. Spread: min 3, p10 26, p25 39, median 56, p75 75, p90 86, max 100 (the median sits above 50 because a tie counts as a win).
- **Final Board Strength** of each game's own last board: min 0, p10 9, p25 21, median 45, p75 70, p90 87, max 100.
- By the round the game ended on (median): round 8: 13, round 9: 33, round 10: 28, round 11: 41, round 12: 30, round 13: 63, round 14: 56, round 15: 57, round 16 and later (read at round 15): 45.

| Game | Round 7 | Round 8 | Round 9 | Mid Game | Its own final board |
|---|---|---|---|---|---|
| 2nd place, 15 rounds, the 475/466 board | 98 | 99 | 74 | 90 | 34 (round 15) |
| The imp board, 16 rounds | 86 | 69 | 48 | 68 | 89 (round 15) |
| Gorun, recording ended round 10 | 53 | 40 | 29 | 41 | 43 (round 10) |

On a recap an opponent's Final Board Strength is for the board shown, which is its board in the round YOUR game ended
(or its knockout round), so it can differ from the last column.

## Not verified

- The recap was not looked at in a running game, and the background queue was not watched in a real session. The
  tests pin the numbers, the queueing, the worker protocol, the record, the labels and the tips.
- How long the run-end wait is in a real game was not measured (estimated under a second for a full table: 700 fights
  in the worker), nor the cost on a phone.
