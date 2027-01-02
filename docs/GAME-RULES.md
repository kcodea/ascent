# ASCENT — Game Rules (canonical)

The current player-facing rules of the game, verified against the code. Every claim cites its
source file. Anything not confirmable from code is marked **(unverified — confirm)**.

ASCENT is a deterministic, **asynchronous auto-battler**: shop for minions, build a 7-slot board, and fight
auto-resolved combats inside an **eight-seat elimination lobby**. You are not racing a fixed course — you are
outlasting seven other seats, and your **final placement** is the result that moves your ladder **rank** (a
medal + division — see *Ranked ladder* below).

> **RETIRED — do not describe as current.** The **17-round course** and the **Line / Oath** success contract
> are no longer the game. Their constants (`CONFIG.courseRounds: 17`, `defaultLine`, `calibrationRounds`,
> `maxWave`) and helpers (`metLine`, `lineResult`) still exist in code, and are still read by balance tools,
> older saved runs, and the non-lobby modes — but the live `Play` route is the lobby, which has no course
> clock and no Line verdict. **Your W–L record counts every round** — `calibrationRounds` is 0 since
> 2026-09-20 (the old "first two rounds don't count" made a 15-round game read 9–4). Legacy sections of this
> document were rewritten on 2026-08-20; the historical
> detail lives in [`devlog.md`](devlog.md).

> **Player-facing vocabulary:** the UI displays some systems under themed names while the code keeps the
> internal terms — **Resolve** is the seat's health pool, **Embers** are Gold. **Rating is displayed as
> "Rating"** (owner 2026-08-04; the earlier *Renown* rename is reverted). A lobby run's Career row reads as
> its score, finish position, Victory/Defeat and the Rating change, with no Line verdict.
>
> **Retired terms (owner 2026-10-14, R-TERM-01):** *"remove oath everywhere, and any mention of climb. this is
> not the terminology or story we are using."* **Oath** (the old display name for the Line) and **climb** (the
> run as "a climb", "climber") never appear in player-facing text. Describe the game in its own terms: an
> eight-seat elimination lobby, placement, Rating, Resolve. The guard is
> `packages/ui/src/retiredTerms.test.ts`. A few content names still carry the words pending an owner rename
> (Oathshield Orin, Twin Sun Oath, Crest of the Climb) and are allow-listed there.

---

## The lobby — eight seats, elimination

- A run is **one seat in an eight-seat lobby** (`DEFAULT_LOBBY_RULES.seatCount: 8`). **Seat 0 (`s0`) is the
  live player**; the other seven are independently developed runs.
- A non-player seat is a **snapshot** (a recorded player run), a **hybrid**, a **bot**, or — in the tutorial
  only — an **authored** seat. Player snapshots fill every seat the pool can cover; bots take what is left,
  so an empty pool degrades to a fully generated table rather than a smaller one. **Which** snapshot runs sit
  at the table is a seeded uniform shuffle of the newest 500 eligible runs in the lobby's set (owner 2026-09-13;
  the 500 window: R-POOL-ROLLING-01, below): every
  run is equally likely, the same lobby seed always seats the same table (restore / replay), and nothing
  weights the draw inside that window — no recency weighting, no win-rate weighting (that exists only on the pre-lobby pool pick). A RATED
  lobby draws only from the runs inside the player's **strength band** (below, R-LOBBY-09); inside the band the
  draw is the same uniform shuffle. **One player holds at most 2 seats, 3 when the table is short** (owner 2026-11-16, R-LOBBY-16: "you should also only be
  able to face 2 of each players snapshots. that includes 2 of yourself", then "go up to 3 if not enough snapshots
  exist"; it was 4 from 2026-09-29): a run whose player already holds 2 is passed over for the next in the shuffle,
  which leaves every other run equally likely; only when two each cannot fill the table does a player get a third
  seat, tried inside the same band before the band widens; when the pool still lacks enough players, generated seats
  fill the rest. **A table holds at most two runs of strength 90-100 and two of strength 80-89** (owner 2026-11-16,
  R-LOBBY-17), a hard limit that binds from Platinum up (the lower medals' caps already keep those runs out); no rank
  leans toward stronger runs: Platinum and Diamond only carry a cap (80 and 90, R-LOBBY-22), Ascendant none. **Your own
  runs sit at your table like anyone else's, under the same cap of 4** (owner 2026-09-30: *"this is a problem - you should face your own boards too. you should also be able to occupy up to 4 of your own snapshots. please fix this"*;
  until then your own runs were left out). A player is their account (`boards.user_id`), else their display name.
  **All eight heroes are unique per lobby, the player's included** (owner 2026-09-13, reaffirmed for every mode 2026-10-31,
  R-VERSUS-UNIQUE-HEROES-01): a run on a hero already seated — or on the player's hero — is passed over for the next run
  in the shuffle (then the band widens step by step, then generated seats on fresh heroes), and generated seats never
  repeat a hero either. **Ranked picks the table FIRST** (owner 2026-10-31, R-RANKED-OPPONENTS-FIRST-01, see the ranked
  entry below): the seven seats are chosen at Play with no hero reserved, and the player's three are then dealt from the
  heroes no seat holds. Practice still deals an unconstrained offer and chooses the seats around the pick. Measured
  2026-10-31 on the live pool (433 runs, 51 heroes): about half of all lobbies pass over one same-hero run, and the rule
  never forced an extra widening or a generated seat.
- **An eligible run covers the rounds it will be asked for** (2026-09-29, R-LOBBY-07): at least 4 recorded
  waves, the first at wave 1 or 2, never more than one wave missing in a row, and no board above a plausible
  shop tier for its wave (the all-in tavern-up curve + 2). Such a run is skipped. A generated seat's recording
  buys the first rune it can afford at each Runeforge, as a real player does.
- **Only the newest 500 runs of a card set are seated** (owner 2026-11-15, R-POOL-ROLLING-01: *"its tough facing strong
  boards that are now weakened due to balancing changes"*, *"lets do newest 250 runs"*; raised on 2026-12-01: *"i also
  want to increase the pool to 500 snapshots now from 250"*). The game is rebalanced often and
  a recorded run keeps the boards it was built with, so a new lobby (rated, Practice against players, and the solo runs
  that fill Ranked Duos seats) draws only from the 500 most recently started eligible runs of its set. Each new run
  pushes the oldest one out; a set with fewer than 500 serves all of them. The window is per POOL (R-UNRANKED-05):
  the Ranked pool of a set and each Location Trial's own pool keep their own newest 500, so trial runs never take a
  Ranked place. An older run is never deleted (Career,
  match details and replays keep it, and a game already seated with it keeps its table); it is only no longer drawn
  for a new game. A game client that is already running keeps the runs it loaded until it is restarted. The 1 to 100 run strength and the rank bands are ranked among those 500 runs. The recorded duo TEAMS of
  Ranked Duos are a separate pool and are not windowed. The number is one function in the database
  (`pool_live_limit()`); 500 is live once the owner applies `supabase/migrations/2026-12-09-pool-live-500.sql`, and the
  pool is re-scored right after it (`npm run strength -- backfill`), because a board's stored score is never
  recomputed and the runs that re-enter the window were scored under older balance.
- **The pool is made of WHOLE RUNS, drawn at random** (owner 2026-09-29, R-LOBBY-08: "isnt it just replaying
  snapshots from the player's game?", "make sure this is firmly fixed and will be scalable and a non issue moving
  forward", "i want them random from all snapshots in the pool"). The client receives a uniform random sample of
  the newest 500 eligible runs of its set (150 runs; every run in that window equally likely), each run with
  ALL of its boards, or not at all: the server picks runs (`pool_runs_sample`), a run that arrives incomplete is
  refused whole, and the local cache stores whole runs. A device keeps the runs it already downloaded and fetches
  only the drawn runs it lacks, by run and content revision; what it serves is byte-identical to the server's answer
  (R-EGRESS-05, owner 2026-10-28: *"yes, cache them"*). **A recorded seat's board for round N is that run's own
  wave-N board.** Every round is uploaded, an EMPTY board included (owner 2026-10-17: *"empty boards are never
  uploaded is a problem. this has to be fixed"*); an empty round is part of its run, never a per-wave opponent, and
  a run with nothing on board in any round takes no seat. **The round number is the truth** (owner 2026-10-17:
  *"ANY empty board should never skip. our ROUND # is our truth in serving snapshots"*): a player who sold off the
  whole board on round 3 fields nothing on round 3. Recordings from before then skipped empty boards, so a round
  they lack WAS empty: a hole inside the recording serves an empty board in the previous recorded round's state
  (tier, runes, quests), never that round's minions, and a round BEFORE the recording begins serves an empty board
  at tier 1 (a recorded Disco Dan, whose turn 1 is a pure Setlist, fields nothing in round 1, as in his real game;
  until 2026-10-17 he brought his round-2 board, at Shop tier 2). A later
  board never appears, except past the run's end, where the stale-final-board rule applies (the run keeps its
  final board, with its own Armor). Until 2026-09-29 the pool was pulled as the newest boards per wave, which cut
  older runs down to their late waves and served a wave-10 board on round 5.
- **Board strength and matchmaking bands** (owner 2026-09-30, R-LOBBY-09: *"can we build an algorithm for board
  strength to get as good of an idea of how strong a snapshot's run is, and assign it a 1-100 value?"*, *"serve for
  example 0-30 for bronze, 10-40 in silver, 20-65 in gold, and then uncap plat?"*, *"72 would basically mean like...
  a 72/100 aka 72nd percentile"*).
  - A board's **raw strength** is its win rate (win 1, draw 0.5) against a frozen, versioned **reference set** of
    ~30 real boards of its wave (`strengthReference.v1.json`, version `set2-v1`, generated once from the live pool,
    weakest to strongest), two seeded fights per reference board, the scored board once on each side, both sides
    fought with the full combat side a recorded seat fights with (runes, auras, spell power). Waves past the last
    reference wave (15) are scored against it. Deterministic; stored with the board
    (`boards.strength_raw` / `strength_ref` / `strength_wave`) when its game is uploaded.
    **A release that changes combat re-scores the live recorded boards** (owner 2026-12-01, R-STRENGTH-RESCORE-01:
    *"how do we fix these discrepancies? this is bad for us"*, *"build the re-score into ship ascent"*). Until then a
    stored score was never recomputed, so after a balance change a recorded game kept the strength it had under the old
    rules while its boards fought under the new ones: measured 2026-12-01, a Gorun recording rated 64 with the Blade
    Mastery it was recorded under and 37 with the one released that day. Now a job of its own after each
    Ship Ascent (`npm run ship:rescore`) fights every live recorded board again with the shipped rules whenever a combat file differs from the
    previous release, and writes the scores that moved to `supabase/backfill/rescore-v<version>.sql`. That covers both
    scores a board holds: its strength score (Run Strength) and its **round score** (R-LOBBY-23, the Mid Game and Final
    Board Strength the medal limits read). An owner applies that file (`npm run db:apply`); in the same transaction
    every recorded game is rated again, so the run strengths, medal limits and caps follow at once. A release that
    changes no combat file (nor the round sets) re-scores nothing. Numbers already frozen in match history keep the value they were frozen with.
  - **Each Location scores against its own boards** (owner 2026-12-17, R-STRENGTH-SET-01: *"only score cascades boards
    against cascades boards, though."*). The Outskirts and Cascades each have a frozen strength reference and frozen
    round sets (`STRENGTH_SETS` in `boardStrength.ts`: `set2-v2` / `set2-rounds-v1`, `set5-v1` / `set5-rounds-v1`), and a
    board is never fought against, or ranked with, the other Location's. The Cascades files were drawn on 2026-12-17
    from the 74 games recorded by then; a round with too few different boards repeats them with new dice and the
    sides swapped, so every score is still out of 160 and out of 100 fights. Redraw them (with a new version name) once
    Cascades has more games. A Location with no files of its own leaves its boards unscored.
  - Its **percentile** (1-100) is its place among every scored board at the same reference wave: the share it is
    stronger than, ties counted half, rounded. Derived, so it follows the pool as it grows; never stored on a board.
  - A **run's strength** is a **percentile among runs** (owner-approved 2026-09-30, R-LOBBY-12): the **round-weighted**
    average of its boards' percentiles (`pool_runs.strength_avg`; owner 2026-09-30: *"rounds 1-5 matter much less
    than 6-9 which matter less than 10+"*): rounds 1-5 share **20%** of the weight, rounds 6-9 **35%**, rounds 10+
    **45%**, split evenly over the run's boards inside each group (a duplicate board for a round counts twice). A
    group the run never reached drops out and the rest renormalise (a run that ended in round 8: 20/55 and 35/55).
    Rounded half up to 1..100, then ranked against every other run's average in the set by the same rule
    (`pool_runs.strength`). 72 = stronger than 72% of runs, and each band holds about its nominal share of the pool.
    Averages refresh on every upload for the uploaded runs and for every run at most every 10 minutes; ranks are
    recomputed on every refresh. **From 2026-10-03 to 2026-10-06** the run's strength was its final board's percentile
    instead (#1928); the owner reverted it on 2026-10-06 (*"matchmaking algorithm -> backtrack to the weighted
    version"*) after a live-pool audit showed it barely tracked how strong a run's boards were in rounds 3-7. Numbers
    frozen in match history keep the value they were frozen with.
  - **Mid Game Strength and Final Board Strength** (owner 2026-12-01, R-RESULTS-STRENGTH-MID-01,
    R-RESULTS-STRENGTH-FINAL-01: *"each round is simulated against 100 random boards of the same round. so round 7
    against 100 round 7 boards, and so on. the strength will simply be how many wins or ties they get for each of the
    three rounds and averaged. so if it was like: turn 7 was 50/100, 8 was 90/100 and 9 was 100/100, then strength would
    be an 80"*). A game's recap shows TWO named numbers per seat, and both are **counts of fights, not ranks**: nothing
    is compared with the pool's other games, and 0 is a real score.
    - **The round sets** (`packages/sim/src/lobby/strengthReference.rounds.v1.json`, version `set2-rounds-v1`): for
      each of rounds 1 to 15, 100 boards drawn at random, seeded, from the real boards of that round in the **500 most
      recent recorded games** (owner: *"sample from within the 500 most recent snapshots, the same body of boards
      available to play against"*), one per game, with no weighting and no cap per player.
      `npm run strength -- roundsets` draws them. **Random but fixed**, because the same board must score the same on
      every device; draw them again (and bump the version) when the pool has moved on. A board fights each of its
      round's 100 once, taking each side in turn, and its **round score** is the fights it **won or tied**
      (`roundWinsOf`).
    - **Mid Game Strength** (`MatchSeat.midStrength`, with its three round scores in `midRounds`): the plain average
      of the seat's round scores on rounds **7, 8 and 9** (`midGameStrengthOf`), rounded half up. It describes the game
      the seat played: your seat reads your own boards, and a recorded opponent reads the boards its recording fielded
      on those rounds, whatever round you last saw it. **A run that did not reach round 9 has none** and shows the
      number greyed out with no value (`MatchSeat.midShort`; owner: *"a run that does not reach round 9 should not get
      a mid game strength. it should show as greyed out instead"*): never an average of one or two rounds, and a final
      board repeated past a recording's end is never scored. Generated and bot seats have none. Shown first and
      larger; hovering it shows the three round scores.
    - **Final Board Strength** (`MatchSeat.finalStrength`, with `finalRound`): the round score of the board the recap
      **shows** for that seat, in the round it was fielded (owner: *"Same round instead"*). **A game that went past
      round 15** is scored by the board the seat fielded in **round 15**, against the round 15 set (owner: *"Can we do
      whatever the baord was at 15? Against ither round fifteen"*; later rounds have too few boards to draw 100 from),
      and the tip says so. Every seat that fielded a board from a snapshot gets one. Shown second and smaller; the tip
      names the round. **It took Run Strength's place on the recap** (owner: *"Replace Run Strength"*): the recap shows
      no Run Strength. Run Strength (`MatchSeat.strength`, still stored) keeps driving matchmaking and still shows on
      the Career and Recent Games lists as "Game strength".
    - Format: `Mid Game Strength 80 · Final Board Strength 63`, on the lobby tiles (hover), the scoreboard rows and
      the game page header. A seat without one of the two shows the other alone. Clicking any seat shows its strip,
      "Game strength by round" (board ranks, a different measure from the round scores).
    - The fights run in the background (the sim worker): each of your boards as it is captured, the recorded
      opponents' round 7 to 9 boards from the game's first End Turn, and every seat's final board when the game ends
      (which board a seat shows is not known before). The run-end record waits at most 4 seconds for them, and a seat
      still unfinished then has no number. Neither number is stored on the server and **matchmaking reads neither.**
    - **Relevant Strength** (2026-11-20 to 2026-12-01, R-RESULTS-STRENGTH-WINDOW-01) was removed on 2026-12-01 (owner:
      *"lets remove relevant strength for now"*): no screen shows it, no new record stores it, and an older record's
      `windowStrength` / `strengthWindow` are dropped when it is read. A record from before 2026-12-01 shows neither
      new number.
  - **Early and late ratings** (owner 2026-10-06, R-LOBBY-13: *"perhaps we have multiple ratings like the weighted
    system / and we lean into those different ratings depending on the rank / ... early is 1-9 / late is 10+"*). Each
    run also has an **EARLY** rating (the plain mean of its board percentiles in rounds **1-9**) and a **LATE** rating
    (rounds **10+**), each rounded half up and then ranked among the set's runs by the same rule as its strength
    (`pool_runs.strength_early` / `strength_late`, averages in `strength_early_avg` / `strength_late_avg`). A run with
    no scored board at round 10+ has no LATE rating. These two are for **matchmaking only**: the "Game strength" players
    see stays the weighted number above.
  - **The medals match on Mid Game Strength and Final Board Strength** (owner 2026-12-01, R-LOBBY-23: *"And then we
    will use these two scores to redo matchmaking ranks bronze through ascendant"*, then *"use this draft"*). Every
    recorded game carries the two numbers the recap shows, as counts of fights out of 100 against 100 random boards of
    the same round: its **Mid Game Strength** (the average of its round 7, 8 and 9 boards) and its **Final Board
    Strength** (its last board, or its round 15 board when it went past round 15). Each medal caps both:

    | Medal | Mid Game Strength at most | Final Board Strength at most |
    |---|---|---|
    | Bronze | 40 | 40 |
    | Silver | 55 | 55 |
    | Gold | 70 | 70 |
    | Platinum | 80 | 85 |
    | Diamond | 90 | 95 |
    | Ascendant | no limit | no limit |

    - A recorded game **with a Final Board Strength is seated by these two numbers alone**: at or under both caps it
      can sit at that medal's table (exactly the cap is in), over either it never does. Nothing else about its
      strength is read, so the older ratings below no longer decide it.
    - There is **no floor**: every medal can meet the weakest games.
    - A game that **ended before round 9** has no Mid Game Strength and is judged on its Final Board Strength alone.
    - The caps are **hard**: they never widen, and seats the capped games cannot fill go to generated seats.
    - A recorded game with **no Final Board Strength** (uploaded by a version from before the round scores, or not yet
      re-scored) is judged by the **earlier limits** in the next bullet, exactly as before. So a client, hub or
      database from before this change never leaves a game unjudged or empties a table.
    - The limit of **two games at Run Strength 80-89 and two at 90+ per table** (R-LOBBY-17) is unchanged and still
      reads Run Strength.
    - The numbers are stored per board (`boards.round_wins` / `round_ref`, uploaded with the game) and per game
      (`pool_runs.strength_mid` / `strength_final`, `pool_round_scores()`; `runRoundScoresOf` is the same rule in
      TypeScript). **Not live until an owner applies** `supabase/migrations/2026-12-11-round-score-bands.sql` with its
      backfill: `npm run strength -- fetch`, then `npm run strength -- roundscores`, which writes the one file to
      apply and prints what each medal can seat. Apply it before the client ships (its uploads name the new columns).
      A stored round score is not recomputed on its own: after a balance change or new round sets, run
      `roundscores` again and apply its top-up file.
  - **The earlier limits by medal** (since R-LOBBY-23 these judge only a recorded game that has no Final Board
    Strength; every division of a medal shares them; owner 2026-10-06: *"for bronze we should have a near 100%
    focus on making sure that the early board strength stat is 0-20 or w/e / then silver is like 10-30 with an 80%
    weight / etc / then gold is 10-50 with 60% weight"*, then *"Blend, then band"* and *"Open from Platinum"*). A
    run's **score** for a medal is **weight x EARLY + (1 - weight) x LATE** (EARLY alone when it has no LATE), and the
    band filters that score:

    | Medal | Early weight | Band | Overall cap (R-LOBBY-15) | Peak cap (R-LOBBY-21) |
    |---|---|---|---|---|
    | Bronze | 100% | 0-20 | 40 | 90 |
    | Silver | 80% | 10-30 | 60 | 90 |
    | Gold | 60% | 10-50 | 75 | 90 |
    | Platinum | - | none | 80 | none |
    | Diamond | - | none | 90 | none |
    | Ascendant | - | none (anything goes) | none | none |

    **Platinum and Diamond caps** (owner 2026-11-17: *"i want to make some differentiation between plat diamond and
    ascendant. can we cap game strength boards in plat to 80, and diamond boards to 90? then ascendant is fully
    open?"*; R-LOBBY-22). A run whose Game strength is over 80 is never seated at a Platinum table, over 90 never at a
    Diamond table; exactly the cap is in. These two medals have no floor, no early / late weighting and no peak cap,
    and the cap never widens: seats it leaves open go to generated seats. Ascendant draws from the whole pool.

    **Peak cap** (owner 2026-11-16, asked which peak caps Bronze, Silver and Gold get: *"90 for all"*; R-LOBBY-21).
    A run's **peak** is the highest percentile among its real boards from round 4 on (owner 2026-11-17: *"best board
    should not include win rates for boards on rounds 1, 2, or 3"*; a carried round never counts; live on the database
    once `supabase/migrations/2026-11-25-strength-peak-from-round-4.sql` is applied, from round 3 until then). A run whose peak is **above 90** is never seated at a Bronze, Silver or
    Gold table, however ordinary the rest of that game was: a run at 90 can sit there, a run at 91 cannot. The cap is
    **hard** like the overall cap: widening never relaxes it. Practice set to one of those ranks carries it, and so do
    solo runs at a Ranked Duos table (recorded duo teams are never scored and have no peak). Until the owner runs
    `supabase/migrations/2026-11-24-strength-peak-cap.sql` no run has a peak and the cap is not applied.

    **Overall caps** (owner 2026-10-09, R-LOBBY-15: *"we want to add overall board strength caps on TOP of the existing
    early rating strength matching. if a boards overall strength is over 40, it should n ever be in bronze. if a boards
    overall stength is over 60 it should never be in silver. if a boards overall strength is over 75 it should never be
    in gold. from there, theres no additional cap"*). On top of the band, a run's **weighted strength** (the "Game
    strength" number, `pool_runs.strength`, not the early / late score) must be **at or under** its medal's cap: a run
    at 40 can sit in a Bronze lobby, a run at 41 cannot. A run must pass both. The cap is **hard**: widening (below)
    never relaxes it, so a band that still cannot fill the table after widening fills the rest with generated seats. A
    run with no weighted strength yet stays eligible. (Until 2026-11-16: see STRENGTH V2 just below.)
  - **STRENGTH V2** (owner design 2026-11-16, R-LOBBY-18, -19, -20; `docs/superpowers/specs/2026-11-16-strength-v2-design.md`).
    It changes how the numbers above are measured, not the band table:
    - The reference set is `strengthReference.v2.json` (version `set2-v2`): **40 boards per round, four fights each**
      (160 fights per board), rounds 1 to 15, at most 10 of a round's 40 from one player, with 12 of them from the
      top fifth so the strongest boards are told apart.
    - **Every recent run is ranked once per round with the board it would really field** (R-LOBBY-18): its own board
      of that round (an empty board counts as 0), or, when its recording ended earlier, its **final board carried
      forward** and scored against that round. Only the live runs (the rolling pool) count. A round past 15 is
      ranked against round 15's boards.
    - **EARLY** is the mean of rounds 1-9 and **LATE** the mean of rounds 10-15, over real and carried rounds, so every
      scored run has both. **Game strength**, the number players see, still uses the run's REAL rounds only: being
      knocked out early never lowers it.
    - **A run that ended before round 7 is never an opponent** (R-LOBBY-19; owner: *"we should never have any
      snapshots of boards that are below 7 rounds"*, *"exclude them"*). It stays in its player's Career and replays.
    - **A run is scored only when it is complete** (R-LOBBY-20): every board with minions scored with the current
      reference, and its final board scored for every round up to 15. Anything less is **unscored**, and **an unscored
      run is never seated at a Bronze, Silver or Gold table** (it used to be inside every band). It can still be met
      where there is no band (Ascendant, Practice on All Ranks); Platinum and Diamond are bands since R-LOBBY-22.
    - **"Calculating Score"** (R-ENDSCREEN-SCORE-01; owner: *"can we have the continue button greyed out and unavailable
      to click while the games are being scored?"*, *"players should know why this is happening. preferably with a
      timer bar as well"*): when a lobby game that reached round 7 ends, Continue is greyed out under the text
      "Calculating Score" and a bar that fills with the real progress, until the game's scores are done. It unlocks
      after 5 seconds at the latest. A game not finished by then (a slow device) keeps scoring behind the unlocked
      screen and its boards upload when it is done (owner 2026-11-16, asked whether such a game should finish scoring:
      *"Yes, finish scoring"*), so it is scored like any other.
    - Live once the owner applies the ONE generated file `packages/tools/.cache/strength-v2-apply.sql`
      (`npm run strength -- backfill` writes it: `supabase/migrations/2026-11-23-strength-v2.sql` with every board's
      new score inside the same transaction; the migration is never applied alone). Until a player's game updates, it shows no Game strength and the games it
      uploads are unscored.

    Before 2026-10-06 the bands filtered the weighted strength directly: Bronze 0-30, Silver 10-40, Gold 20-65,
    Platinum uncapped, Diamond 10-100, Ascendant 20-100 (owner 2026-09-30: *"maybe plat should be 50 and then diamond
    is like 55 average and ascendant is 60 average?"*), retuned from 2026-10-03 to 2026-10-06 for the final-board scale
    to Gold 15-65, Platinum 15-100, Diamond 25-100, Ascendant 35-100. A rated lobby's recorded seats come only from runs
    inside the band (the server samples inside it, and seat selection filters to it), still whole runs, still at most
    2 seats per player, 3 when the table is short (R-LOBBY-16; your own runs included, under the same cap). A run with **no score is outside every
    band** since 2026-11-16 (R-LOBBY-20; it counted as inside before). When the band cannot fill the table it **widens by 10 on each capped side**, one step at a time (each step
    logged to the pool telemetry), until it is uncapped (for Bronze, Silver and Gold: until only the overall cap and
    the peak cap are left). Only then do generated seats fill the rest. The tutorial has no
    band; Practice has none unless its setup picks an **Opponent Rank** (below, R-PRACTICE-RANK-01). Until the owner runs `supabase/migrations/2026-10-06-early-late-strength.sql` the pool has no
    early / late ratings, and the same bands filter the weighted strength instead. Until the owner runs
    `supabase/migrations/2026-10-09-strength-overall-caps.sql` the server does not apply the overall cap; the game then
    applies it itself when it picks the seats (every run arrives with its weighted strength), so the rule holds either way.
  - Your own boards are scored in the background while you play (idle time only; the last board during its combat)
    and upload with their scores. The pool's strength table is read whole, every page (R-NET-01). When the game ends,
    each round's board percentile and the run's strength (its round-weighted average ranked against the pool's run
    averages) are **frozen** into the game's record: the Career and Recent Games
    rows print **"Game strength N"** (the run's strength; renamed from "Board strength" for display, owner 2026-09-30, with a hover tip that says later rounds count more), and Match details shows your per-round board percentiles
    and each opponent seat's run strength. A game that was not scored (the
    pool's strength data unavailable, or older games) shows nothing.
- **A saved game keeps its opponents** (owner 2026-10-17, R-LOBBY-SERVE-01: *"we need the game serving integrity to be
  literally perfect"*). Every lobby save stores each recorded seat's whole run and each generated seat's recording
  beside the save, and a Continue restores them before any seat is built. So a resumed game serves every seat exactly
  the boards it was serving, whatever the new session's pool sample holds and whatever code the client now runs. A
  recorded seat that still cannot be resolved (a save from before this) is served by a generated stand-in, and that is
  counted in the run telemetry (`standIns`), never silent. A served board also mints its combat Rubies at its owner's
  own strength, Spellstone's spell power included (R-SNAPSHOT-RUBY-01).
- **A lobby that seats player runs waits for the opponent pool** (owner 2026-09-28, R-LOBBY-06). A rated lobby
  or Practice against players is not built until the shared pool has loaded: instantly when it already has,
  otherwise behind a cancellable "Finding opponents..." wait while it retries. Only a genuine failure (offline)
  falls back, and never silently: the player chooses Retry, Play anyway (generated seats, **unrated**, see
  below) or Back to menu. The last good pool for the live set (whole runs) is cached locally and is used when
  the network cannot supply a sample.
- The lobby is **asynchronous**: opponents are recordings and generated runs, never live opponents. It never
  requires two players online at once.
- Each round, surviving seats are **paired**. **One authoritative `simulate()` resolves each encounter and
  supplies BOTH sides' damage** — combat is not symmetric, so a fight must never be re-run with the sides
  swapped to get the "other" result.
- **Armor absorbs damage before Resolve**. Every seat starts on `startingResolve: 30`; a seat that plays a hero
  (recorded, generated, bot, the player) starts on THAT hero's own Armor, the same as a live player of the hero
  (owner 2026-10-17: *"use the hero's own armor instead of 15"*, R-LOBBY-SEAT-ARMOR-01). Seats that play no hero
  (Practice bots, tutorial and Gauntlet rivals) keep the flat `startingArmor: 15` (unchanged when every hero got +10 Armor
  on 2026-12-01, R-HERO-ARMOR-10-01). A seat whose total
  reaches 0 is eliminated and receives a placement.
- **Ties go UP** (owner 2026-12-02, R-LOBBY-TIE-UP-01, every mode): seats knocked out in the same round share the BEST
  place their tie covers, the place right below everyone still in. Two out with six still in are both 7th and nobody is
  8th; two out from five are both 4th (top 4). Before 2026-12-02 a tie took the worst place it covered.
- The lobby ends when **one seat remains**. `maxRounds: 60` is a **deterministic stalemate backstop**, not a
  course length or a player-facing target.
- **The fight ledger** (owner 2026-09-22): at the end of every real lobby (never practice, the tutorial or a
  sandbox) the client records **every fight the table resolved** — one row per fought, non-ghost pairing, both
  sides named by run key (`author|heroId|seed`; a generated seat is `bot:<kind>:<heroId>`). If the player was
  knocked out before the table finished, the remaining rounds are **played out deterministically on a copy** of
  the lobby (same seed, same drivers, never the reducer's own lobby) and recorded as unobserved fights. Ghost
  fights, sit-outs and bot-versus-bot fights are not rows. The server aggregates the ledger per run
  (`run_fight_records`: fights, W–L–D, lobbies, win rate, a Wilson 95% lower bound).
- **The Hall of Champions** answers *"what board has been the best against everything else"* (owner
  2026-09-22): the **top 10 runs by the Wilson lower bound of their win rate with at least 10 fights**, from
  every recorded run (not only lobby winners). A row shows the run's W–L–D across everything, its win rate, the
  lobbies it fought in, its own game's record (e.g. 12–3, from its career row — that count includes the player's
  ghost fights, which the ledger does not), its last fight and the rank its player held.
- **Placement is the result.** A lobby finish resolves a placement-based rank change (the medal ladder
  below); 1st is the win. (A lobby never reaches the `victory` phase — `advanceCombat` ends every lobby at
  `gameover` whether you won or lost, because a lobby has no course clock to complete.)
- A run **pins its set at creation** and reads it forever after, so an in-progress or replayed run is
  unaffected by a later global set change.

Source: `packages/sim/src/lobby/boardStrength.ts` + `strengthBands.ts` (board strength, bands),
`supabase/migrations/2026-09-30-board-strength.sql` + `2026-09-30-weighted-strength.sql` (restored by `2026-10-06-weighted-strength-again.sql`), `packages/sim/src/lobby/lobby.ts` (`DEFAULT_LOBBY_RULES`, damage application),
`packages/sim/src/lobby/runLobby.ts`, `packages/sim/src/lobby/seats.ts`,
`packages/sim/src/lobby/snapshotSeats.ts`, `packages/sim/src/lobby/fightLedger.ts`, `packages/sim/src/rank.ts`,
`packages/sim/src/lobbyStrength.ts`, the `run_fight_records` view (`supabase/migrations/2026-09-22-fight-ledger.sql`).

---

## Unranked: Location Trials (owner 2026-12-02; R-UNRANKED-01..06)

The **Unranked** tab (Play's second tab) hosts fun and limited-time modes and **Location Trials**. Nothing played there
moves rank, MMR or Rating.

> **OPEN since 2026-12-11 as the STANDARD GAME** (owner: "okay let's put unranked in - for now, make unranked run the exact
> same ranked rules/snapshots at the player's current rank settings for opponents"; R-UNRANKED-07). What the tab starts
> today is a Ranked game with no rank at stake: the live location, no trial rift, the player's own medal band, and only
> Ranked-recorded opponents from the Ranked pool. Nothing moves rank, and its boards record as Unranked, so they never
> reach a Ranked table (R-UNRANKED-05). The Location Trial rules below are built and switched off (the Summit Trial is
> `enabled: false`); `UNRANKED_OPEN` (`packages/sim/src/lobby/unranked.ts`) is still the one switch that closes the tab.

- **A Location Trial** is an ordinary eight-seat lobby played at one location (a card set) with an optional rift. The
  trials are data (`packages/sim/src/lobby/unranked.ts`, `UNRANKED_TRIALS`); the tab offers the first enabled one
  (`currentTrial`), and its START opens a three-hero pick at that location through the gate, as Practice does. The trial,
  its set and its rift are **pinned on the run** (`RunState.queue = 'unranked'`, `trialId`, `setId`, `rift`), so turning a
  trial off never changes a game in progress or a replay.
- **The first trial: Summit Trial**, The Outskirts (`set2`) under the **Summit** rift: the shop goes up to Tier 7 and every
  hero starts with +10 Armor. Summit is the only rift that opens Tier 7.
- **Every seat gets the rift's Armor** (R-UNRANKED-03): the opponents start with their hero's Armor + 10, exactly as the
  player does (`LobbyRules.seatBonusArmor`, read in `seatStartingArmor`).
- **Never rated** (R-UNRANKED-01): the lobby is stamped `unrated: 'unranked'`, so every unrated gate applies (no rank
  request, no abandon penalty, no rank pin at start, no Ranked XP or Ranked achievements). The end screen reads
  "Unrated · Unranked". A ranked entry still owed is untouched: an Unranked pick is never the ranked hero select.
- **Matchmaking: a free for all** (R-UNRANKED-02, R-UNRANKED-06; owner 2026-12-03: "for unranked, i think we want it to
  basically be a free for all. no matter what the game mode/rules/rifts/location of unranked is, it'll just pull
  snapshots from both unranked and ranked snapshots."). The same seat filling as Ranked (the player's medal band and its
  widening, two seats per player, the strength tier limits, unique heroes, generated seats last), over EVERY recorded run
  alike: Ranked runs, the same trial's, another trial's and Unranked runs with no trial. No pool is preferred; the seeded
  shuffle alone orders them (`seatQueuePriority`). An Unranked game draws them from EVERY pool lane of the trial's set
  (`p_pool = '*'`, `ALL_POOLS`), fetched when the trial's hero picker opens (`ensureTrialPool`, one attempt of at most 8 s,
  awaited under the launch curtain, no band sent); with nothing back it seats the Ranked pool on hand, then generated
  seats. Unranked runs carry no percentile strength, so a medal band judges them by Mid Game and Final Board Strength
  (R-LOBBY-23). `supabase/migrations/2026-12-16-unranked-free-for-all.sql` (after `2026-12-13-unranked-own-pool.sql`;
  hub first).
- **Ranked never seats an Unranked run; every trial records into its own pool** (R-UNRANKED-05, owner 2026-12-02: "ranked
  should never seat unranked/trial boards ONLY ranked"). Every Ranked table, Practice game and Ranked Duos solo seat drops
  runs recorded in Unranked (client side, deterministic). On the server each trial RECORDS into its own pool LANE
  (`pool_runs.pool_id` = `unranked:<trialId>`, Ranked and older runs `main`) with its own rolling window of 500
  (R-POOL-ROLLING-01); a draw that names no lane (`p_pool`) draws the Ranked lane, so no client asks for or downloads a
  trial run for Ranked. Only an Unranked game asks for every lane (`'*'`). Strength percentiles (run and board) are ranked
  among Ranked runs only. `supabase/migrations/2026-12-13-unranked-own-pool.sql` (after
  `2026-12-11-round-score-bands.sql`; hub first).
- **The queue is recorded** (R-UNRANKED-04) under the name `queue` ('ranked' | 'unranked') on every board of a lobby game
  (the Unranked board's snapshot also carries `queue` + `trialId`), the Career row and the telemetry row. An Unranked game's
  telemetry `source` is `unranked`, never `ladder`, so the Balance Report never reads a trial as the real game. Both queues
  feed the weekly Aether Cup. Columns: `supabase/migrations/2026-12-12-unranked-queue.sql`.
- **Not yet:** Unranked games earn no Account XP (the XP path rides an accepted rank result).

---

## Practice: God Mode and Sandbox Mode (owner design 2026-10-08)

The Practice screen offers two modes side by side in two equal halves, **Sandbox Mode** on the left and **God
Mode** on the right, each with a **Select** button and a short description, then **Start** (R-GODMODE-08).
**Sandbox Mode** is the Practice game that already existed (its options are described under *Unverified / confirm*
below) and is selected every time the Practice screen opens; its options (heroes, health, time, opponent rank,
tribes) are greyed out and can't be changed while God Mode is selected. The **location** can be picked in both modes, and
they share one pick (R-SEASON-03).

**Opponent Rank** (owner 2026-10-13, R-PRACTICE-RANK-01: *"add an option to select what rank the snapshots they face
are in ... exactly what is already in place with what snapshots a bronze vs silver vs gold player can face"*, then
*"add buttons that says All Ranks, Bronze, Silver, Gold, Platinum"*). A Sandbox Mode row with five choices, **All
Ranks** by default. Set to a medal, the game's recorded seats are drawn **exactly as a rated lobby of that medal draws
them**: that medal's own band (R-LOBBY-13), its overall cap (R-LOBBY-15), the same widening and the same 4-seats-per-
player cap. The numbers are read from the ranked band table, never copied, so a retune of ranked retunes Practice.
**All Ranks** has no band: every recorded run is a candidate. **Platinum** carries its ranked overall cap of 80
(R-LOBBY-22). Since R-LOBBY-23 each medal's Mid Game and Final Board caps come with it too: a Practice game set to
Bronze seats a recorded game with a Final Board Strength only when both numbers are 40 or under. The choice changes only who is seated; a Practice game is unrated whatever it is set to, and God Mode
ignores it.

- The opponent pool is sampled per band, so a Practice launch fetches the picked rank's sample: it starts when the
  hero picker opens, and the launch waits for it behind the usual "Finding opponents..." wait (one attempt, at most
  10 seconds). If it does not arrive, the game is seated from the pool on hand, filtered and widened the same way.
- **A table is never seated from runs fetched only for another rank** (rated and Practice alike): the pool keeps
  them (a saved game may be seated from them), but seat selection passes them over once this rank's own sample has
  arrived. So a Practice game set to Bronze cannot leave Bronze's runs in a later rated lobby.
- Before 2026-10-13 Practice had no band, but it drew from the pool sampled for the player's own medal, so a Bronze,
  Silver or Gold player's Practice in effect met mostly their own band. All Ranks now fetches and draws every rank.

### God Mode

A learning playground: all the Gold, no clock, and any card or rune on demand.

- **Fixed setup.** God Mode ignores the Sandbox options and always plays with every hero, Unlimited health, every
  tribe and no timer; the player's Sandbox settings are left as they were (R-GODMODE-08). The location is the one
  pick it has: any live one (R-SEASON-03).
- **Gold and clock.** It starts with 999 Gold. Everything costs Gold as normal, but whenever the Gold drops below
  900 it tops back up to 999. The shop never has a clock: no timer, no Gold Fuse (R-GODMODE-03).
- **The God Mode panel** shows only in the shop, never during a fight (R-GODMODE-06). It can be dragged by its
  **GOD MODE** header and collapsed. From the top:
  - **Tier Filter:** chips for Tiers 1 to 7. **Tribe Filter:** a chip per tribe plus **Neutral** (R-GODMODE-07).
  - Then **Add to Shop**, the list buttons: **Minions**, **Spells**, and **Runes** / **Epic runes** side by side. Each button opens
    its searchable list in a side window beside the panel, one window at a time; pressing the same button again,
    the window's ✕ or Esc closes it. Hovering a row shows the card or rune.
  - Clicking a minion or spell puts it in your shop (any tier, even past the shop's normal slots); clicking a rune
    or Epic rune gives it to you free, with a "Gained …" confirmation. A card put in the shop this way is an ordinary
    shop card: normal price, Freeze keeps it, a roll replaces it, it counts toward triples. A rune taken a second
    time works exactly like buying a second copy; a rune that can't stack is marked owned (R-GODMODE-02).
  - While a Discover, Runeforge, quest or Ancients choice is open, the panel is greyed out and says to finish that
    choice first (R-GODMODE-02).
- **Filters.** Several chips can be on at once in each filter; no chip on means no filter. Spells follow the Tier
  Filter and ignore the Tribe Filter. Both filters combine with a list's search text (R-GODMODE-07).
- **Choosing the opponent.** End Turn asks *"What round should your opponent board be on?"* with buttons 1 to 15.
  Clicking one starts the fight at once against a random real player's board from that round, from the same card set
  (and from the current game version once the online board finder is switched on; until then it can be a board
  from an earlier version). If none is found, the prompt says so and no fight starts; it never fights an empty board. Closing
  the prompt stays in the shop (R-GODMODE-04).
- **It never ends on its own.** No last round and no lobby finish (the other seats can't be knocked out); with
  Unlimited health, the game ends when the player leaves (R-GODMODE-05).
- **What's hidden.** The lobby rail never shows in God Mode, and the "ROUND X" label at the top of a fight is hidden
  too (you choose each fight's round yourself) (R-GODMODE-06).
- **Nothing is kept.** No save or Continue, no XP, no chest, no Practice upload, no replay. The player's real saved
  game is untouched and is still offered as Continue afterwards (R-GODMODE-01).

Source: `packages/sim/src/godMode.ts`, `packages/sim/src/reducer.ts` (`godPrint`, `godGrantRune`),
`packages/ui/src/godMode/` (panel, round prompt, board finder), `packages/ui/src/partyHome/ModeOptions.tsx`,
`supabase/migrations/2026-10-08-god-board-sample.sql` (`god_board_sample`; until it is deployed, boards come from
the set downloaded at startup).

---

## Gauntlet

Single-player stages, each a 10-round duel against one hand-built opponent whose board grows every round
(R-GAUNTLET-01, R-GAUNTLET-02, R-GAUNTLET-03, R-GAUNTLET-05, R-GAUNTLET-06).

- **Win a stage** by still standing after round 10's combat, even if you lose or tie that round.
- **Lose** the moment your Resolve (after Armor) hits 0. The opponent never takes damage and can't be knocked out.
- **Loss cap:** at most 5 per lost round on rounds 1–3, 10 on 4–6, 15 on 7–8, no cap on 9–10. Ties cost nothing.
- **The shop is the normal game's** (economy, tiers, tribes, a random shop every attempt), with any hero at their
  normal Resolve and Armor. You can't see the opponent's next board before combat.
- **Shop timer:** no clock until you spend 30 Gold in a round, then 60 seconds (R-GAUNTLET-04). Every lobby and
  Practice run the Gold Fuse at 10 Gold (less in a ranked game started at Gold or higher), then the round's normal
  turn length (see the Ranked ladder, R-TIMER-FUSE-01 / R-TIMER-FUSE-02).
- **Opponent runes:** one from round 6, a second from round 9 (both active from then on). Only their combat effects act.
- **Opponent run buffs:** a stage can give the opponent the run-wide values a real run builds up (Ruby strength, spell
  power, auras, counters like Grim's Deathrattles). A value set on a round lasts for every later round until changed,
  and the opponent's cards use it in combat just as yours use your own.
- **Stages:** 1 Demons · 2 Kobolds · 3 Dragons · 4 Dwarves · 5 Beasts; 6–10 are unique stages still to come.
  Clearing a stage unlocks the next.
- **Progress is saved to your account** when you're signed in, so it follows you to any device.
- **The first clear of each stage earns a chest** (signed in only). You can replay a cleared stage any time, but
  clearing it again never earns another chest.
  (Once Aether is on, the first clear pays **1,000 Aether** instead of a chest, R-PROG-AETHER-01.)
- **Not signed in (or playing as a guest)?** You can still play: your progress is saved on this device only, your
  clears don't earn chests, and the stage select tells you so. Signing in later starts your account's own
  progress and doesn't grant chests for stages you cleared before signing in.

Source: `packages/sim/src/lobby/gauntlet.ts`, `packages/sim/src/lobby/gauntlet.test.ts`; account progress:
`packages/ui/src/gauntlet/gauntletProgress.ts`, `supabase/migrations/2026-09-29-gauntlet-progress.sql`.

---

## Match details — the lobby when your game ended (owner ask 2026-09-28, R-MATCH-01)

- After a lobby game (Ranked or Practice; never the tutorial or a sandbox), the end screen offers **Match details**
  once the placement has shown: all eight seats with hero, name, placement, the round each went out (or Winner,
  or **Still in**) and health. It opens on the seat that knocked you out, else the best other seat.
- **The moment is YOUR end**: your knockout round, or the final round when you won (or when Practice's curtain
  fell). A seat still standing then shows the board it fielded that round; a seat that went out earlier shows the
  board it went out with (the same board the lobby raises as its ghost). Seats still standing when you went out
  have no placement yet: they read **Top N** (N = your placement minus one) and are ordered by health. The lobby
  is not played on for this.
- The boards are **recorded, never recomputed**: built once at run end from the lobby's own
  `prepare(round) ?? finalBoard()` call, before the fight ledger's play-out, then stored. Skins render only
  through the opponent toggle (your own seat wears your recorded skins).
- The selected seat's **runes** at that moment (owned rune ids off its board snapshot) show under its board, and a
  seat whose run is currently on the **Hall of Champions** wears a gold crown (one cached read of the Hall's own
  query per panel open; offline = no crown). Board cards are always the compact tile here (the hover reveal shows
  the full card) and the panel reserves its scrollbar gutter, so it never shifts.
- **Board strength** (R-LOBBY-09): each seat whose run was scored shows "Game strength N" (hover tip: what it means) (its run's strength when
  the game ended), and your own seat also shows each round's board strength. Unscored seats show nothing.
- The record is saved with the match (`run_history.entry.match` for Ranked, `practice_games.replay.match` for
  Practice; both existing JSON columns) so the Career's match history shows it again under each match's **Lobby**
  button. Older matches say the details were not recorded.
- **Buffs on inspect** (R-MATCH-BUFFS-01, owner 2026-10-31): each stored card keeps its buff breakdown, so
  right-click Inspect shows the same **Buffs** list as in a run. Rows are ordered biggest first (total stat swing);
  past five, the four biggest stay and the rest fold into one **"N more"** row with their combined stats. Over the
  record's 24 KB budget, other seats' breakdowns go first, then card text, then yours. Records saved before this
  show no list.

Source: `packages/sim/src/lobby/matchDetails.ts`, `packages/ui/src/store.ts` (`matchDetailsOf`),
`packages/ui/src/matchDetails/`.

---

## Ranked ladder — the MMR ladder (Season 1; owner rules 2026-09-20, the MMR ladder 2026-11-28)

**The live season is "Season 1"** (owner 2026-12-22; R-RANK-SEASON-01). It starts with the release of its three locations:
every player and every Ranked Duos team begins at Bronze I, 0 MMR, with a fresh career best. The name shows above the
Leaderboard title and under the MMR on the Career page. Old standings are archived, never deleted; match history,
career totals and the MMR chart are kept. The Leaderboard lists a player once they finish a Ranked game this season. A
game finished on a build from before the reset is refused and moves no rank. (Internally the season counter is 5; 4 was "Season 0 - Pre Alpha":
`RANK_SEASON` in `packages/sim/src/rank.ts`, `rank_season()` in SQL. Players only ever read the name.)

The visible ladder is a **medal + division**, not a number. Only a finished **rated lobby** (the `Play`
route) moves it; Practice, the tutorial and sandbox runs never do.

- **Offline = unrated** (owner 2026-09-28, verbatim: *"offline = unrated"*; R-LOBBY-06). A lobby whose seven
  opponent seats are ALL generated (no recorded player run at the table: "Play anyway" after the opponent pool
  could not be reached, or any other path to an all-bot table) is **unrated**: no MMR, no division change, and no Ranked XP or Ranked achievements (streaks included). It is marked at creation
  from the seat kinds (`lobbyIsUnrated`), the end screen reads **"Unrated · No opponents reached"**, and the
  client submits no rank request. The server enforces it too: `submit-rating` refuses to settle a request whose
  seat keys are all generated (`bot:…`, `allSeatsGenerated`). A lobby with at least one real run is rated as usual.
- **Every lobby plays on the Gold Fuse** (owner 2026-10-07, verbatim: *"every rank will have the gold fuse
  implemented. it will kick off the timer when 10 gold is spent. this is for all ranks, so we can remove the silver note
  when promoted. i want to clarify that the round timer should follow the existing round by round time increase, not
  the 60/90 secnd timer that is part of the current gold fuse timer for bronze."*; follow-ups *"Yes, early rounds
  untimed"*, *"All lobbies, Gauntlet unchanged"*; R-TIMER-FUSE-01). In every lobby (ranked at every medal, and
  unrated tables) and in **Practice**, each Shop turn opens with **no clock**; a bar fills with the Gold spent that
  turn, and at **10 Gold** a countdown starts at **that round's normal turn length**: the standard round-by-round
  schedule (21, 22, 26, 30, 34, 44, 48, 52, 56, 60, 64, 80, 84, 88 s for rounds 1-14, then 92 s), times Practice's
  1x-4x choice. It never restarts within the turn, and at 0 the Shop locks exactly like any timeout (R-TIMER-LOCK-01).
  The fuse is there from round 1 (owner clarification 2026-10-07: *"i want to clarify that the gold fuse will still
  show and operate during rounds 1-7"*): rounds 1-7 usually never reach 10 Gold (3 Gold on turn 1, +1 a turn), so they
  often have no clock, but they show the 0/10 bar and light at that round's length the moment 10 Gold is spent (round 3:
  26 s); no round falls back to an always-running clock.
  Practice on **Unlimited** has no clock and no fuse. The **Gauntlet** keeps its own 30 Gold / 60 second fuse
  (R-GAUNTLET-04), the tutorial stays untimed and the sandbox keeps its own clock. The player's rank never changes the
  countdown's length, and no rank-up screen mentions the clock. This replaced the 2026-10-06 **Bronze-only** fuse (20
  Gold, then 60 s / 90 s from turn 9, R-TIMER-BRONZE-01) and its **Bronze → Silver "Shop Timer Adjusted" notice**
  (R-TIMER-BRONZE-02), both retired, so a game saved under the Bronze rules resumes under the new fuse.
  - **The threshold by medal** (owner 2026-11-01, verbatim: *"Bronze = 10 gold, Silver = 10 gold, Gold = 7 gold,
    Platinum = 5 gold, Diamond = 5 gold, Ascendant = 3 gold"*; R-TIMER-FUSE-02, amending the flat 10 of 2026-10-07 for
    ranked games). A ranked lobby's fuse lights at the Gold of the medal **pinned when the game started**
    (`RunState.medalAtStart`, stamped once by `pinMedalAtStart`, also read for telemetry, R-TELEMETRY-RANK-01): Bronze
    10, Silver 10, Gold 7, Platinum 5, Diamond 5, Ascendant 3, and the bar reads 0/7, 0/5 or 0/3 to match. A promotion
    or demotion during the game, Save & Quit, a cloud resume and a replay all keep the starting threshold. A game with
    no pinned medal (an unrated table, Practice, a run from before the pin) keeps 10. The countdown's length is the
    same round schedule at every medal. Ranked Duos and Versus run on the live server's clock, not the Gold Fuse.
  - **The break** (owner 2026-11-01: *"add an animation for when the gold fuse breaks and the timer starts"*). The
    moment the threshold is met, the full bar snaps in two (a gold ring and sparks at the break, the halves kick apart
    and fade) and the clock digits punch in, about 0.8 s in all. It plays only on a crossing seen live: a turn restored
    with its clock already running does not replay it. Presentation only; the clock starts at the same instant.
  Source: `packages/ui/src/goldClock.ts`
  (`goldClockOf`, `fuseGoldOf`, `FUSE_GOLD_BY_MEDAL`), `packages/ui/src/goldFuseBreak.ts` and `packages/ui/src/turnClock.ts` (`standardTurnSeconds`, the one schedule the plain clock and the
  fuse share).
- **Play asks first, and from "Yes" on you owe a result** (owner 2026-10-11, R-RANK-06). Pressing the Play card
  opens a confirmation: *"This is a ranked lobby, abandoning the match after this point will lose you MMR. Would you
  like to proceed?"* with **Yes, let's go.** and **No, go back.** No returns to the mode picker. Yes commits a ranked
  entry and opens hero select. Going back to the menu from that hero select (the Back button or Settings, each a
  second press that names the cost) settles the entry as an **8th place** with its normal award, as if the game had
  been played and lost first. Closing the game on hero select is neither a penalty nor a reroll: the next launch
  reopens hero select on the **same heroes**. Backing out costs nothing when the game could not have been rated
  (offline, so the lobby would be all-generated). Source: `packages/ui/src/rank/rankedEntry.ts`.
- **Ranked needs the newest version** (owner 2026-12-15, R-RANKED-LATEST-01). When a newer release is out, START is
  disabled on Ranked and Ranked Duos and says which version to update to. A game already under way finishes and is
  rated as usual; every other mode stays open. The game checks for a release by itself every few minutes.
- **The opponents are chosen before your heroes** (owner 2026-10-31, R-RANKED-OPPONENTS-FIRST-01: *"i want the players in
  ranked modes to get their options technically after the opponents are chosen, so it forces more variety in hero
  selection"*). "Yes" picks the seven seats first, by the usual rules (your medal's band and its widening, the 4-seat
  owner cap, the seeded shuffle, generated seats for the rest), with every hero open to them (`createLobbyTable`). Your
  three heroes, and the one re-roll, are then drawn only from the heroes none of the seven plays (and your run's tribes
  allow). The table is stored on the ranked entry, so the hero you pick sits at exactly that table, and closing the game
  on hero select reopens the same heroes at the same table. The table is usually dealt in idle time while the
  confirmation is on screen, so "Yes" only commits it; a pool still loading at "Yes" shows "Finding opponents..." over
  the shut gate (Cancel = back to the menu, nothing owed). With the game session on, the session pins the table's
  opponent keys at that moment. **Fallback (flagged):** if the free heroes number fewer than three, the offer is topped
  up with held ones; picking one of those re-picks the table the old way (seats skip your hero), so every hero stays
  unique. It never happens with today's roster (1000 simulated entries: 0 top-ups). An entry made before this rule (no
  table) keeps the old order, and a saved game never re-picks its table. Practice is unchanged. "Casual" is not a door
  of its own: it is a lobby from this same Play that ended up unrated (offline, every seat generated), so it gets the
  same order.
  Measured (1000 entries, a 400-run pool skewed toward a few heroes): before, 30% of offers showed a hero already at
  the table; after, none. The pool's most-seated hero went from 64 offers to 13, the rest of the roster picked up the
  slack. Picking the table costs about 30 ms with a full pool (p90 43 ms), now paid before hero select instead of at the
  hero pick.
- **Leaving a rated game early costs Rating** (owner 2026-09-29, R-RANK-05; off from 2026-10-02 to 2026-10-11, on
  again with the confirmation above). Giving up an unfinished rated game (**Clear** on the title, starting any new
  game over it, or a cloud copy of another run adopted over it) settles it as a finish in the **lowest place still
  open**: 8th with nobody out, 7th with one seat out, with that place's normal award. Only the Rating moves: no
  Career row, no XP. The title tips name the placement before you commit. **Save & Quit** + Continue is not an
  abandon: the game settles once, at its real end. The switch is `ABANDON_PENALTY_ENABLED`
  (`packages/ui/src/rank/ratedRun.ts`). The settlement is made by the client from the local save, so the server has
  no abandon path of its own.
- **What Continue resumes** (owner 2026-09-30, R-PERSIST-01). A game is saved only once a hero is picked and it has
  started; backing out of the title, the Practice setup screen or the hero picker saves nothing. Only a lobby game
  (Play, Sandbox Mode Practice, the tutorial; never a God Mode game) is ever saved or resumed. A saved run in the retired 17-round course format is
  dropped at load (not a quit, no settlement) and no Continue is offered; no menu starts a course run any more.
- **Continue on any device** (owner 2026-09-30, verbatim: *"if a player is playing on one device and they save/quit,
  can we allow that to be picked up from another device they are signed in on?"*; R-PERSIST-CLOUD-01..03). A
  signed-in (non-guest) player's saved game is also stored on their account (`saved_runs`, one per account): at the
  start of each shop phase, on Save & Quit and on tab hide, always AFTER the local save (offline play is unchanged;
  the upload retries). At the title a newer account copy becomes the Continue and resumes exactly that run, lobby,
  pinned opponents and the recordings behind its real-player seats included (a mid-combat quit resumes like a local
  one). **One device at a time**: Continue claims the game (a revision-checked write); a device still holding an
  older copy has its next save refused and is stopped with "Your game moved" (load the newer copy, or Main menu).
  A game that ends (or is Cleared) clears the account copy too, so Continue disappears everywhere and a stale local
  copy of it elsewhere is dropped. Replacing a different saved game with the account's newer one settles the
  replaced rated game like any abandonment (the rank server settles a run once). Guests stay local-only. Replay
  frames stay on the device that recorded them, so a game moved between devices has a partial recording.

- **Settings follow the account** (owner 2026-12-08, R-SETTINGS-SYNC-01, on a player's report: *"my settings don't
  save between computers"*). A signed-in (non-guest) player's settings are stored on their account (`account_settings`,
  one row per account) as well as on the device: sound levels and mutes, the Game, Cosmetics and Social tabs and the
  Spectating switches. Each setting remembers when it was last changed; when two computers disagree the most recent
  change wins, setting by setting, and a computer still on a default never overwrites the account. The Video tab, key
  bindings and the per-person mute lists stay with each computer. Guests' settings stay on the device.
- **Deleting an account** (owner 2026-12-13, R-ACCOUNT-DELETE-01). Settings > Account > Delete account, for guests too.
  The player types their name (the word DELETE with no name) to confirm. Nothing is erased for 14 days: the row then
  shows the date and **Keep my account**. After 14 days the account and everything on it is erased for good. Boards
  already played stay in the opponent pool and in other players' match history as "Deleted player #a1b2c3". Replays of
  the player's own games are erased and can no longer be watched (R-ACCOUNT-DELETE-02, owner 2026-12-14). Known gaps
  are listed in [`docs/design/2026-12-13-account-deletion.md`](design/2026-12-13-account-deletion.md).
- **The MMR ladder** (owner 2026-11-28, R-RANK-MMR-01, verbatim: *"There will no longer be promotion games, and
  instead we will have every rank be equivalent to 1000 MMR."*). A ranked player has ONE number, their **MMR**.
  **Six medals — Bronze, Silver, Gold, Platinum, Diamond, Ascendant — of 1000 MMR each** (Bronze 0–1000, Silver
  1000–2000, Gold 2000–3000, Platinum 3000–4000, Diamond 4000–5000, Ascendant 5000 and up), each split into **four
  divisions, I → II → III → IV, one every 250 MMR** (24 divisions, `Bronze I` lowest, `Ascendant IV` highest and
  open-ended). The division is always just the MMR over 250 (`positionFromMmr`); the stored division index runs 0–23
  and the points within a division 0–249 (uncapped at Ascendant IV).
- **The award depends on the medal you are in** when the game starts (`RANK_RULES.placementAwardsByMedal`). The
  owner set 1st and 8th. Since the 2026-12-05 retune (owner: *"2nd and 3rd place shouldn't be as rewarding as first
  place"*) 2nd / 3rd / 4th pay 0.5 / 0.25 / 0.15 of the 1st award and 5th / 6th / 7th cost 0.15 / 0.4 / 0.7 of the 8th,
  rounded half away from zero, except **Ascendant's 4th to 7th, which the owner set by hand**: +3 / −24 / −56 / −90.

  | Medal | 1st | 2nd | 3rd | 4th | 5th | 6th | 7th | 8th |
  |---|---|---|---|---|---|---|---|---|
  | Bronze | +100 | +50 | +25 | +15 | −9 | −24 | −42 | −60 |
  | Silver | +90 | +45 | +23 | +14 | −11 | −28 | −49 | −70 |
  | Gold | +80 | +40 | +20 | +12 | −12 | −32 | −56 | −80 |
  | Platinum | +70 | +35 | +18 | +11 | −14 | −36 | −63 | −90 |
  | Diamond | +60 | +30 | +15 | +9 | −15 | −40 | −70 | −100 |
  | Ascendant | +50 | +25 | +13 | +3 | −24 | −56 | −90 | −110 |

  No round-wins modifier, and **no lobby-strength bonus** (removed by the owner 2026-11-28: *"Remove it"*; the
  2026-09-22 top-4 bonus, R-RANK-04, is retired).
- **No promotion games, no demotion games, no padding** (owner 2026-11-28: *"There is no padding or floor for any of
  the ranks. So if you become diamond and you lose your next game, you may drop back down into platinum"*). Crossing
  a 250 line promotes or demotes at once, in either direction: Platinum IV 240 (MMR 3990) → 1st (+70) → Diamond I 60
  (4060) → 8th (Diamond's −100) → Platinum IV 210 (3960). There is no landing cushion and no stored gate state (the
  retired R-RANK-01 / R-RANK-02). **MMR never goes below 0**: Bronze I 20 → 8th → Bronze I 0. A game moves at most
  one division (no award reaches 250).
- **Lobby strength** (0–100, `packages/sim/src/lobbyStrength.ts`): the average win rate of the seven opponent
  runs, as a percentage, where each run's rate is smoothed as `(wins + 10) / (fights + 20)` over its record in
  the fight ledger (an unserved run counts as 50) and a generated seat (a bot) counts as 25. It is the field GOING IN:
  the fights of the lobby being stamped are excluded on both copies. Tiers (`STRENGTH_TIERS`, stored with the stamp
  but not printed): Easy below 35, Even 35–54, Hard 55–69, Brutal 70 and up. It is still computed and recorded (the
  server stamps it on the result with `strength_bonus` 0) but **no longer moves MMR**. Shown as a percentage on the
  Career match rows and Recent Games rows only, and **currently HIDDEN** (`SHOW_LOBBY_STRENGTH` in
  `packages/ui/src/lobbyStrengthDisplay.ts`, owner 2026-09-30).
- **Career best** never decreases. **Leaderboards sort by MMR** (`profile.rating` = the MMR, which under this ladder
  is the same order as division-then-points).
- **The server is the authority.** A finished rated lobby submits `{ run id, placement, season, rules version }`
  and the `settle_rank` transaction (lock → dedupe → resolve → commit) returns the immutable result the post-game
  screen animates plus the account's current rank; the client only mirrors it. A result that cannot be sent
  (offline) is kept and retried; it never resolves locally. The MMR ladder is **rules version 2**: the server refuses
  a version-1 submission (`unsupported_rules`), so an old client is told to update.
- **The switch to the MMR ladder converted everything in place** (owner 2026-11-28: *"Convert in place"*, *"Convert
  history too"*; R-RANK-MMR-02). Every profile, Ranked Duos team, rank result and run-history rank stamp moved to the
  same fraction of the same medal: MMR = round((100 × old division index + old points) × 10 / 3), so Gold II 50
  became MMR 2500 (Gold III 0). Old gate flags were cleared. Season 3 had started everyone at Bronze I 0, and so did
  Season 0 - Pre Alpha.

Source: `packages/sim/src/rank.ts` (`RANK_RULES`, `resolveRank`, `settleRank`, `positionFromMmr`,
`convertV1Position`), `supabase/functions/_shared/lobbyRating.ts`, `supabase/migrations/2026-12-02-mmr-ladder.sql`
(`settle_rank`, the conversion), `packages/ui/src/rank/` (submission states + the durable pending queue).

---

## Account Level — permanent XP (owner decisions 2026-09-27; R-PROG-XP-01, R-PROG-CURVE-01, R-PROG-TITLE-01, R-PROG-CRATE-01, R-PROG-CRATE-02, R-PROG-CRATE-03, R-PROG-CATALOG-01, R-PROG-AETHER-01..04)

Account Level is a **permanent, earn-only** number that grows with every completed game. It never resets and
never touches the ranked ladder (Ranked answers "how am I doing right now"; Account Level answers "how much have
I played"). Live only once the owner has run the migration, deployed `submit-progression` and set the
progression **epoch**; nothing finished before the epoch counts (no backfill).

- **Match XP.** Ranked: **100** for a completed game, **+60** Top 4, **+90** for 1st, **+25** comeback (so a 1st
  is 250, a Top 4 160; the placement bonuses were 40 / 60 until owner 2026-10-03, "+50% bonuses").
  Practice: **60%** of the equivalent Ranked XP, summed then rounded (60 / 96 / 150 / 165); a Practice game with
  no meaningful placement (Unlimited Health, played to the curtain) earns a flat **60**. The first completion of
  the current **Learn Ascent** course: **250**, once per account. Scene Builder, sandboxes and quit games: 0.
  No caps, no diminishing returns, no repeat penalties.
- **Versus XP (owner 2026-10-24, "versus modes should grant account xp. just make it 50% of a 'normal' game for now";
  R-PROG-VERSUS-XP-01).** Every finished Versus match, 1v1 and Group, pays **half** the Ranked XP of the lobby result
  holding the same share of the table: the winner counts as 1st; any other place p of n players as ceil(p x 8 / n) of
  8. So a 1v1 pays **125** to the winner and **50** to the loser; a Group of 4 pays 125 / 80 / 50 / 50 (2nd of 4 is a
  Top 4); a Group of 3 pays 125 / 50 / 50; a match nobody won (abandoned) pays 50. Never a comeback bonus. A Group
  player knocked out early is paid at once. A player must have fought at least one round. (Was 100, +60 for the
  winner, from 2026-10-14.) Aether for Versus is unchanged (see below).
- **Spectator XP (owner 2026-10-24, "watching a player's game rewards 50% of the xp at the end of the match";
  R-PROG-SPECTATE-XP-01).** Watching a game to its end pays **50** (half a game's completion XP), whatever the watched
  player's result: a live ranked game (Live Games) or a Versus match (1v1 or Group). Once per game per spectator. It
  counts only when the server's own watch record (beats from the open watch screen) shows the spectator watching at
  the end and for at least half the game (5 minutes is always enough); time counts on one game at a time, so two watch
  screens at once earn nothing. Never for your own game or a match you played a seat in. No achievements, no rank.
  A watched live ranked game also pays Aether (see "Earning" under Aether below); a watched Versus match pays none.
- **Comeback.** A loss adds to a streak, a draw neither adds nor clears it, a win after 4+ consecutive losses
  earns the bonus. Once per run.
- **Curve.** 250 XP per level from Level 1 to 11, 400 per level to Level 26, 500 per level after, uncapped.
  Lifetime XP is stored; the level is derived from it (versioned), so one game can cross several levels.
- **Level title.** The title **Alpha Tester**, unlocked by **every** account at Level 2 (a level milestone, never
  in a chest) and equipped when no title is equipped. Shown in the Collection's New rewards pop-up and on the
  Career (public).
- **Level chests (2026-09-28; REPLACED once Aether is on, see "Aether and the Pack Shop" below, R-PROG-AETHER-04).** **Every level grants one sealed chest**; an account's first settled game
  (enrollment) also grants the Level 1 **Welcome Chest**. So an account at Level L has earned L chests. Earn only:
  no keys, currency, purchases or rerolls. Accounts enrolled before chests shipped received their Welcome Chest
  plus one chest per level already reached (a one-time backfill).
- **Gifts (owner 2026-11-13, R-PROG-GIFT-01).** An item the owner hands an account directly is announced once, on the
  menus, the next time that account loads the game: a pop-up naming the item, its rarity and what it is for, with View in
  Collection and Got it. Closing it any way marks the item seen on the account, so it never returns on any device.
- **New rewards wait in the Collection (owner 2026-09-28, R-PROG-NEWREWARDS-01).** The end screen shows only the
  placement, the XP gained, the level bar and the level-up moment, plus one line when anything new was earned. The
  achievements, first-time titles and chests a game awarded are queued per account (localStorage, survives a reload,
  never shown twice) and shown ONCE as a **New rewards** pop-up the next time the Collection opens (achievements with
  their XP and a "See all in Career" link, titles, chests with Open / Open all); any way out of it marks them seen.
  While rewards wait, every Collection entry point (the title plaque, the side menu, the Career's Account Level card)
  wears an orange **NEW** pill.
- **Opening.** Optional and never forced (Continue is always available): from the New rewards pop-up or any time
  from the **Collection** (its own screen since 2026-09-28: the title's Collection plaque, the menu
  sidebar, or the Account Level card on your Career; Open one chest, or Open all). The reward is chosen **when the chest is opened**, on the
  server, from the items the player does not own yet. **The rarities (2026-10-02, R-PROG-RARITY-01)** are Common,
  Rare, Epic, Legendary and **Ancient**, rarest last: Ancient ranks above Legendary everywhere (sorting, colour, label,
  filter, roll). **Secret (2026-10-27, R-PROG-SECRET-01)** ranks above Ancient and is red, but no chest rolls it: a
  Secret item comes only from an achievement, and the Collection hides it entirely until you own it. The first is the
  Plushie Plate, the reward for the **Plushie Collector** achievement (Career, Achievements, Collection): own every
  Plushie Beast skin (24 today; the target grows when one is added, and a completion is never taken back). No XP. **Secret titles (2026-11-20, owner: "50 new SECRET titles ... tied to hidden achievements, so unlocking them grants xp too", then "add 5 more titles per tribe", then the v2 pass with new names, higher bars and a Spell trio):** 91 hidden achievements (48, then 5 per tribe theme, then Spell Slinger, Hocus Pocus and Yazzus Himself) in their own **Secrets** category (blurred "Hidden" tiles, no progress bar, until earned), each paying 250 to 800 XP and granting its own Secret-rarity title (`SECRET_ACHIEVEMENTS` / `SECRET_TITLE_NAMES`, ids `secret.<key>` and `title_secret_<key>`). Each reads one RUN metric; "Finish 1st" ones are Ranked only, Top 4 / final 2 ones count any eligible game. The new title is announced in the New rewards pop-up like every title. **Ascenteerianologist** (owner 2026-11-20, "add a title for 100 wins") is the visible title reward of Warlord (`career.firsts.100`, 1st in 100 Ranked games): Ancient look, never in a crate. **Fixed rarity odds (2026-09-29, R-PROG-CRATE-03; re-set 2026-10-02 when Ancient joined):** one
  server draw first rolls a rarity at **Common 35% / Rare 31% / Epic 22% / Legendary 9% / Ancient 3%** (was
  50 / 30 / 15 / 5), then picks an unowned item
  of that rarity, **every item of the rarity equally likely** (owner 2026-09-29: "yeah equal chance"; category weights
  stay in the catalog but the roll no longer reads them). The odds never move as items are added, and the Collection's chest
  bay prints them. A rolled rarity with nothing left falls to the **nearest** rarity that has something, ties toward
  the more common one (Epic empty goes to Rare before Legendary; Ancient empty goes to Legendary). Opened chests
  record roll version 4 (3 before Ancient). Moving an item to another rarity never takes it from a player who owns it
  (ownership is per item id). **Never a
  duplicate.** With nothing left to give, the chest stays **sealed** (`pool_exhausted`) until new items arrive;
  it is never converted into anything. A new title is worn at once only when none is worn.
- **The opening (presentation, 2026-09-28).** A full-screen opening that starts on the click while the server
  answers (anticipation), then plays the answer's rarity: a charge, a burst and the reward rising out of the light.
  It escalates with rarity (Common quick, Rare blue, Epic purple and longer, Legendary gold with god rays and a
  sting, Ancient the biggest of all in cyan to magenta, "Prismatic Aurora"). Ancient used to have its own "Time stops" moment (the chest froze and the scene drained to grey); the owner switched it off on 2026-10-19, so an Ancient opening flows straight from the charge into the burst. A click or a key skips to the reward; reduced motion is a short fade; a failed answer says "Could not open
  the chest. Try again." Presentation only (oracle R-PROG-COLLECTION-01). The chest is the owner's treasure chest in
  two layers (body + lid): the lid rattles, light leaks from the seam and the keyhole, the lid blasts off at the burst
  and the open body stays on the pedestal while the reward rises above it (oracle R-PROG-COLLECTION-03).
- **Announcers (2026-10-11, R-PROG-ANNOUNCER-01).** An announcer is an account-wide cosmetic from chests. There are
  three, all Legendary: **Lemon**, **Underdweller** and **Little Inu**. Wearing one swaps the VOICE that calls your games and nothing else: the same moments speak, as
  often, with the same lines. Nothing equipped is the default announcer. Only the wearer hears it (opponents and replays
  never do). If a voice lacks a line, the default voice says it. The Collection's Announcers tab plays a sample of any
  voice, owned or not.
- **Emotes (2026-10-13, reworked 2026-10-15, nine more 2026-10-18, eight slots + Comms 2026-10-22, twenty-four more 2026-12-07; R-PROG-EMOTE-01, R-PROG-EMOTE-02, R-EMOTE-01).** An emote is a painted speech bubble your
  hero says in a game. Right-click YOUR hero portrait (shop or combat) for your emote menu; pick one and it pops up
  beside your portrait. **8 seconds between emotes** (20 before 2026-10-22), shown on the menu; no per-turn cap; no muting yet.
  **Zen Brian and the five Comms emotes are everyone's** (STARTER emotes, guests included, never in a chest; owner
  2026-10-22: "give all players the 5 comms emotes for free, but others im going to continue to add will go into the
  skins lootboxes"): **Hi**, **Good Choice**, **Too Nasty**, **It's Beasts**, **Lemon Approved**, each flagged free on
  its own row. **Every other emote comes from chests**, and so does any emote added later unless it is flagged free
  (owner 2026-10-15; nine more 2026-10-18; twenty-four more 2026-12-07, which the Emote Pack draws too): Rare **Nervous Jensen**, **Depressed Hank**, **Nervous Voss**, **Tara Sad**,
  **Chronos Mad**, **Rascal Broke**, **Skeleton Wave**, **Pup Pup**, **Sleepy Armadiyo**, **Confused Beetle**, **Hungry Beggy**, **Thumbs Up Beev**, **Knocked Out**, **Grumpy Humphry**, **Facepalm Gary**, **Hurry Up**, **Side Eye Raven**, **Begging Wolvie**; Epic **Flirty Midas**, **Happy Urchin**, **Sly Oona**,
  **Dead Elder**, **Gambler**, **Sexy Darah**, **Angry Deathswarmer**, **Laughing Heckler**, **Shocked Flutter**, **Lovestruck Date**, **Thinking Billy**, **Crybaby Gastrid**, **Big Hug**, **Scared Todd**, **Evil Plan Frank**, **Chipper Feast**; Legendary **Rich Pimm**, **Baby Rubies**,
  **Mad Tormentor**, **Dan the Man**, **Iggy**, **Dunked On**, **Rock On Rachel**, **Cheers**, **Drumroll Drakko**, **Party Crasher**, at the normal chest odds (rarity first, then an equal share). The menu **always shows eight slots** (four
  before 2026-10-22), two rows of four: the emotes you placed, then your defaults (slots 1 to 4 as the four-slot menu
  showed them: Zen Brian, then owned emotes in catalog order; then the Comms emotes; then the rest of your owned
  emotes; a new emote is usable at once), and every slot
  left over is a visibly EMPTY slot (a dashed frame reading "Empty", not clickable; hovering it says "Empty slot. Find
  more emotes in chests."). A fresh account sees Zen Brian, the five Comms emotes and two empty slots. The chest reveal shows a won emote's
  bubble. **Angry Mushy**, once a starter, was RETIRED on 2026-10-15: gone from the Collection, the menu and chests,
  and an old recording of it plays nothing. **Sad Wrangler**, once a Rare chest emote, was RETIRED the same way later
  that day: a player who already owns it keeps it on the account, but it is never shown, placed, dropped or played. The
  Collection shows the same eight slots on an emote's page; its Emotes
  tab puts an emote in menu slot 1 to 8 (the one already there swaps places). **In the snapshot lobby** each emote you
  use is recorded on that round's board with its time into the phase (since the shop turn started, or since the combat
  started), and whenever that recorded run is served to another player, the emote plays at the same time into THEIR
  shop turn / combat beside that seat's rail portrait (in combat the rail is away, so only the foe you fight can be
  seen emoting, beside its combat portrait). Bots, generated and authored seats never emote; a recording served past its
  end does not repeat its last round's emotes. Display only: an emote never touches combat, matchmaking or the RNG.
- **The catalog (2026-09-28).** Data in `packages/progression/src/cosmetics.ts`, which OWNS the database copy: the
  `progression-inventory` Edge Function syncs it on its first request per cold start (`sync_cosmetic_catalog`;
  R-PROG-SKINS-05), so a new or retired cosmetic is a code change plus one deploy, never SQL. Shaped
  for every cosmetic category (announcer, hero skin, minion skin, title, hero attack, board, music, portrait frame, emote, card plate). Switched on:
  **titles** (15 chest titles: 7 Common, 5 Rare, 2 Epic, 1 Legendary) and, since the skins shipped the same day,
  **hero skins** and **minion skins** (all from chests) and **hero attacks** (Arcane Barrage, Tectonic Slam, Arcana, Phantom Blades, Enraged Strike, Venom Volley, Frost Nova, Consecration, then Inferno, Grave Call, the Stampede, Oona's Banana Cannon and Hemorrhage, all Legendary; then the first Epics, Card Shark and Storm Call; then the Rares Pocket Change, Come Back Around, Bubble Trouble and Shadow Step). The other
  categories are feature-flagged off until their art exists. Chest odds are the fixed rarity odds above, then an equal
  share inside the rarity: on the 2026-09-29 catalog each Common is 6.25% (50 / 8), each Rare 1.76% (30 / 17, since the four Rare hero attacks joined), each Epic
  1.25% (15 / 12, since Card Shark and Storm Call joined) and each Legendary 0.31% (5 / 16, since Inferno, Grave Call, the Stampede, Oona's Banana Cannon and Hemorrhage joined). A fresh account's first chest is about 45% a skin or hero attack.
- **Skins (2026-09-28; oracle R-PROG-SKINS-01, R-PROG-SKINS-04).** A hero skin replaces one hero's portrait; a
  minion skin replaces one card's art, by stable id. Equipped per target from the Collection's Heroes / Minions
  tabs through the server (`equip_cosmetic`: owned, made for that hero or card, live); **"Use default art"** is
  always selectable. It shows wherever that target appears for the player wearing it: hero select, the seat list,
  your portrait (also the combat hero), the NOW FACING portrait, the end screen, the Career
  (favourite hero, match history) and every card of that id in the shop, hand, board, combat, Discover, the end
  screen board, Career boards and the Minion Book. **Gilded** copies wear the skin under the normal Gilded frame
  (no separate unlock). **Tokens** are their own ids and stay unskinned. Looks only: balance, targeting and
  hitboxes never change. **Recorded per run:** the loadout is captured when a run starts (`run.cosmetics`;
  equipping mid-run changes the next run), every captured board carries it scoped to its hero and cards, and a
  lobby seat built from a recorded run copies its owner's (`LobbySeatState.cosmetics`). So opponents, replays and
  history show the skins worn in **that** run, never anyone's current loadout; any payload from before skins is
  default art.
  **Collection previews (2026-09-30; oracle R-PROG-COLLECTION-04):** a hero skin previews in the in-game portrait
  ring; hovering a minion skin you OWN floats the real in-game card wearing it; "Use default art" switches the
  preview to the default art at once and keeps that skin selected, with Equip to put it back on.
- **The damage formation (2026-09-28; oracle R-PROG-ATTACK-08).** Before EVERY hero attack (Classic and every cosmetic,
  one shared implementation), the blow builds on screen from the engine's own numbers: each surviving minion of the
  striking side pulses its tier badge left to right as its tier number pops up; the numbers flow toward the middle and
  merge into one minion number; the striking hero's tier number appears at the hero and the minion number joins it; the
  full blow slams in; only when the round cap cut it, a slash hits it, it counts down to the cap and a "Damage capped"
  stamp slams on; then the attack carries the final number. **Classic** (the free default, R-PROG-ATTACK-09) then plays the
  original swing (a minion's wind-up and strike at the old tempo) with a small knockback, a subtle
  camera and the same big `-N`; the old green attack pill and red damage-taken number are gone. The numbers come from the fight's result
  (`damageBreakdown` / `enemyDamageBreakdown` with each survivor's uid, `playerDamageUncapped` / `enemyDamage`, and the
  run loop's `damageCap` stamp); an older result shows what it knows (no breakdown: just the blow; no cap stamp: no cap
  beat). No hero attack ever freezes (R-PROG-ATTACK-10): no hit-stop on any impact, the slam or the cap slash; weight comes
  from the flash, squash and knockback, shake, particles and sound. Tuned in the dev hub's Damage Formation tuner; production plays the baked defaults.
- **Hero attacks (2026-09-28; oracle R-PROG-ATTACK-01..21).** How your hero lands the post-combat blow. **Classic**
  (the lunge) is everyone's default; **Blast** is the first cosmetic, `attack_blast` ("Arcane Barrage", Legendary,
  from chests; animation and tier thresholds owner-approved): after the damage formation, the hero charges, the view pushes in, and bolts (a single
  beam on the biggest hits) carry the blow, escalating by damage tier (I 1-5, II 6-11, III 12-19, IV 20+). **Quake** is the
  second, `attack_quake` ("Tectonic Slam", Legendary, from chests; R-PROG-ATTACK-05): the same damage formation, then the hero
  stomps. Tiers I-III hurl boulders (one, two, three hot ones) that burst a crown of stone spikes out round the struck hero;
  only Tier IV is an earthquake: a quick fracture races to the target and the ground erupts (a light burst, a shock ring, a
  spray of magma, a pillar, follow-up explosions). Same tiers as Blast. **Arcana** is the third, `attack_arcana` ("Arcana",
  **Ancient** since 2026-10-02 (was Legendary), from chests; R-PROG-ATTACK-06): the same damage formation, then magic ribbons are lobbed on high arcs from the hero (I one;
  II two on different heights and sides; III a barrage of five that lands in rhythm, the blow landing once on the last; IV the
  ribbons swirl into a vortex over the struck hero, converge and explode outward, the blow landing on the explosion).
  **Phantom Blades** is the fourth, `attack_blades` ("Phantom Blades", a placeholder name; Legendary, from chests;
  R-PROG-ATTACK-07): the same damage formation, then spectral swords are summoned round the hero, swing round to aim, lock still,
  and are loosed in straight thrusts that stick in the struck hero (I one; II a pair that crosses in an X; III a fan of five
  that hammers in, the blow landing once on the last; IV six blades as ticks, then a greatsword hangs over the hero, locks on
  and impales the target, the blow landing on the greatsword); every stuck blade then shatters (looks only).
  **Enraged Strike** is the fifth, `attack_enraged` ("Enraged Strike", a placeholder name; Legendary, from chests;
  R-PROG-ATTACK-11): Classic's own swing, enraged. After the same damage formation the hero coils deeper while a rage aura
  burns round the portrait (live particle fire since 2026-09-29, R-PROG-ATTACK-16) and bursts in a roar, dashes in leaving afterimages and a scorch, and stops at the struck hero's
  rim so every hit reads on contact: a white flash, rings, claw rips and glowing rim cracks. Every hit is a full cycle: a hard
  recoil off the foe, a coil, a dash back in and its own impact, each harder than the last (I one hit; II a double; III a
  combo of three with a finisher, the blow landing once on the finisher; IV a rampage of five slams that speed up, then the
  hero rears way back and brings an overhead haymaker down on the foe with a flaming crescent, a rage shockwave, molten
  cracks and an ember storm, the blow landing on the haymaker). **Venom Volley** is the sixth, `attack_poison`
  (Legendary, from chests; R-PROG-ATTACK-12; "Bad Blood" since 2026-12-30): after the same damage formation the hero looses
  one dart, glowing veins spread from the wound over the struck hero's portrait, beat like a heart and burst (I a small
  sting; II halfway and one beat; III the whole face and two beats; IV the veins lash out across the table on every beat;
  the blow lands once, on the burst). **Frost Nova** is the seventh, `attack_frost` ("Frost Nova", a placeholder name; Legendary, from chests;
  R-PROG-ATTACK-13): after the same damage formation, faceted icicles crystallise round the hero's portrait and fire at the
  struck hero, shattering into shards while frost creeps over its edge (I one; II two; III a volley of five, the blow
  landing once on the last; IV four icicles, then a frost nova rolls across the screen from the attacker to the target,
  encases the struck hero in ice and shatters it, the blow landing on the shatter). The ice holds still; the clock never
  stops. **Consecration** is the eighth, `attack_holy` ("Consecration", a placeholder name; Legendary, from chests;
  R-PROG-ATTACK-14; **Ancient** since 2026-10-02): a gold and white holy attack, drawn flat (no perspective rings or tilted ground). After the same
  damage formation the hero invokes (a halo ring, a sunburst, a beam of light rising off it), then: I a golden rune sigil
  flashes onto the struck hero and a pillar of light drops onto it; II a double smite; III a rain of six light spears
  plants glowing seeds round the struck hero, then the pillar drops and the seeds erupt with it (the blow landing once,
  on the last smite); IV six holy swords fly in one after another from different directions, faster and faster, and
  plant round the centre of the board, the centre implodes, and a flat consecrated blast races across the board to the
  struck hero, tearing radiant cracks, and holy flames erupt round it (the blow landing on the eruption). **Inferno** is the
  ninth, `attack_fire` ("Inferno", a placeholder name; Legendary, from chests; R-PROG-ATTACK-15): every flame in it is live
  particle fire (hundreds of small flame puffs and licking tongues that rise, sway and cool from white-hot to red, with
  smoke and embers), never a flame picture. After the same damage formation fire catches round the hero's rim and
  fireballs ignite round the portrait and are hurled with comet tails of flame: I one; II two (the struck hero's rim
  briefly alight); III a volley of five bigger fireballs, the struck hero catching more with every hit, then flaring up
  and burning (the blow landing once, on the last); IV three fireballs, then the hero hurls a column of fire into the sky,
  the struck hero is marked (the ground under it heating, heat rings closing in, flames licking up round it) and a meteor
  streaks down onto it and detonates: a white-hot flash, shockwaves, a fire nova racing outward, a fireball rolling up into
  a mushroom of smoke, burning debris flung out on arcs, a pillar of fire engulfing the struck hero and a scorch (the blow
  landing on the detonation). **Grave Call** is
  the tenth, `attack_undead` (Legendary, from chests; R-PROG-ATTACK-17; "Soul Rip" since 2026-12-30): after the same damage
  formation teal tendrils hook the struck hero's soul, drag a ghost of their own portrait out across the table and let it
  snap back into them (the blow landing on the snap back). The bigger the hit, the more tendrils and the further it is
  dragged, to the middle of the table at IV. **The
  Stampede** is the eleventh, `attack_beast` ("Stampede", a placeholder name; Legendary, from chests; R-PROG-ATTACK-18): a
  beast chomp rush in feral green and amber. After the same damage formation the hero crouches and growls, then spirit
  wolves (heads of feral energy with streaming manes and gleaming fangs) leap from it at the struck hero, and as each
  lands a pair of spectral jaws SNAPS SHUT over the portrait, leaving bite marks: I one wolf; II two, staggered; III a
  pack of five streaming across and kicking up dust (every chomp before the last a tick, the blow landing once on the
  last); IV six chomps round the face, then a colossal beast's jaws rise far above and below the struck hero, creep in and
  SLAM shut over the whole portrait (the blow landing on the slam), and the beast roars (shockwave rings and speed lines,
  FX only). **Banana
  Cannon** is the twelfth, `attack_banana` ("Oona's Banana Cannon"; Legendary, from chests; R-PROG-ATTACK-19; "Full Auto,
  Jammed In" since 2026-12-30): after the same damage formation Oona's own painted cannon swings out in front of the hero and
  fires a burst of bananas (I none; II two; III five; IV ten), the last and biggest one sticks out of the struck hero's
  face, and the striking portrait charges in and hammers it deeper (I once; II twice; III three times; IV four times, the
  last wound up from across the table) until it bursts in golden juice (no blood; the blow landing on the last slam). **Hemorrhage** is
  the thirteenth, `attack_bleed` ("Hemorrhage", a placeholder name; Legendary, from chests; R-PROG-ATTACK-21): a stylised
  crimson slashing attack, drawn flat. After the same damage formation the hero draws back and swings: each slash
  looses a crimson crescent that turns to its cut and runs through the struck hero's face, a white seam drawing behind it,
  blood spraying along the blade, and the line opening into a gash (I one diagonal gash; II a cross of two; III four
  fast slashes and a three-claw rake, the wounds bleeding and dripping, the blow landing once on the last cut; IV three
  claw rakes, the wounds throb with a heartbeat while the striker winds a huge crescent, then the screen-splitting
  mega-slash zips through the target EIGHT times, each in from the far side of the screen on its own line,
  accelerating into a blur (each zip a tick) and flinging blood that piles up across the whole screen, a beat of held
  tension, and a huge bloody explosion that paints the screen in blood and fades out, the blow landing on the
  explosion; the claw rakes before it sweep wide lines too). **Nothing But Net** is the fourteenth,
  `attack_basketball` ("Nothing But Net", a placeholder name; Legendary, from chests; R-PROG-ATTACK-33): the striking
  PORTRAIT plays basketball, drawn flat, with a hoop (backboard, rim, net) appearing on the struck hero. A referee's
  whistle opens every tier. I the jumper: a dribble where it stands, a small jump, a high arcing shot with backspin that
  swishes through the net (the blow lands on the swish). II the fadeaway: it dribbles out to mid court with one of three
  dribble moves rolled per fight (a behind-the-back wrap, a crossover, a spin move), pushes off
  backwards and to the side with more room, releases at the top of the fade, swish (a small crowd "ooh"), and slides
  home. III the pull-up three: it scoots from its slot to one of three spots rolled per fight (straight up court, the
  left wing or the right corner; down court for a foe striking from the top), a pass flies in from off the edge of the
  screen the spot faces and it catches it, pump fakes, dribbles back and pulls up for a long high three in a moment of
  slow motion that eases back as the ball flies, and it swishes (a bigger swish, rings, confetti and the crowd's "ooh"),
  then slides home. The roll comes from the run seed and the round, so a replay rolls the same. IV the self
  alley-oop: from its slot it drills a pull-up three (swish), rotates up court to the rolled spot, takes a pass and drills
  another (swish; both are ticks, no damage, the crowd building), rotates back to its slot, then fires a hard chest pass
  that bangs the backboard (the board wobbles; the struck hero does not react) and rebounds out to half court, where the
  ball arrives first; the striker crouches deep, charging up, and LAUNCHES (a shock ring of dust, speed lines, a building
  aura), catches the ball in the air at half court in deep slow motion, and flies in one fluid, accelerating slam through
  the rim onto the struck hero: an explosion (a fireball, shockwave rings, debris and sparks, the backboard's glass, the
  whole board shaking, the crowd roaring). The blow lands on the slam. Sneaker squeaks on every push-off and stop, dribbles, the swish, the
  rim and the slam are heard. The hoop is ONE assembly (the backboard behind the rim, the rim on its lower centre, the
  net hanging from it) and it always hangs on the struck hero's portrait, in both directions. Every point it visits
  stays on screen and every shot and slam lands on the struck hero's centre; its portrait is restored exactly after (on the end, a skip or leaving the fight). The slow motion is a smooth
  ramp of the whole attack's clock, never a freeze. **Charge the Mound** (2026-11-02; `attack_baseball`, a placeholder
  name; Legendary, from chests; R-PROG-ATTACK-36) flips the roles: the STRUCK hero's portrait is the pitcher and the
  striker's portrait is the batter, a bat at its side. A glove pop opens every tier and the pitcher winds up and throws.
  I up the middle: CRACK, a line drive straight back that bonks the pitcher (the blow lands on the bonk). II the hot
  shot, one of three hits rolled per fight: a screaming liner that spins the pitcher round, a one-hop grounder that
  skips in the dirt and hops into it, or a foul tip that loops wide round the field and smacks it from behind. III the
  moonshot: slow motion on the contact, a bat flip, the ball rockets off the top of the screen and twinkles, the
  pitcher shuffles in a panic as a shadow grows under it and a slide whistle falls, then the ball comes down from the
  sky and craters it: HOME RUN (the blow lands on the crater). IV charge the mound: the pitcher beans the batter (slow
  motion, a bonk and dizzy stars on the striker, no damage), the batter slams its bat down, fumes, and charges the mound
  to the ballpark organ's "Charge!"; a cartoon dust-cloud brawl (kept on screen, the pitcher dragged into it, the benches
  clearing in from both edges, both portraits shaking and popping out, a fast flurry of comic POW / BAM / SMACK hits),
  then one haymaker sends the pitcher flying: YER OUT! (the blow lands on the haymaker). The bean and every brawl hit are
  ticks. Both portraits are restored exactly after. **Soul Stitch** (2026-10-02; `attack_soul_stitch`; **Ancient**, from
  chests; R-PROG-ATTACK-34) is the first hero attack built at the Ancient rarity, for the Ancient of Bonds: crystal
  needles on violet soul thread STITCH the struck hero to the striker (the thread is drawn along each needle's own flight,
  hangs between the two portraits once it pierces, twangs, goes taut on the pull and snaps). I: one needle pierces the
  face, the thread hangs taut, a tug (the striker leans back, the target is yanked toward it, a bead of light runs down
  the thread), then the needle bursts into shards and the thread snaps (the blow). II: three needles cross-stitch an X
  into the face (two sew the diagonals, the third pins the crossing), the striker yanks and the threads snap through the
  face (the blow). III, Pinned: five crystal pins stab into the rim at the points of a star, one after another, each on
  a thread back to the striker; the striker leans back on all five and the portrait stretches toward it; then all five
  pins rip out at once (five snaps, splinters at each pin) and the portrait snaps back through a squash (the blow, with a
  shockwave and a crystal spray). IV, Bound Together (every knockout): six needles lace the two portraits together; the
  striker yanks and the struck portrait is DRAGGED halfway across the board into a gold heart-knot that ties shut round
  it (three gold pulses, a violet crystal clasp, the portrait crushed small); the striker strikes down the laces, every
  lace snaps and the knot bursts (the blow: a gold and violet nova, shockwaves, light streaks, soul ribbons and crystal
  rain, with a short slow-motion dip that eases back, never a freeze) as the portrait is flung home. Every piercing is a
  tick; the blow lands once. Both portraits are restored exactly, transform and z-order, on the end, a skip or leaving
  the fight. **Timebreak** (2026-10-02; `attack_bullet_time`; **Ancient**, from chests; R-PROG-ATTACK-35), for the
  Ancient of Time: CUTTING THROUGH TIME, cast as magic. Crystal lances of golden light, each with a spinning time rune,
  slice in toward the struck hero, each opening a shimmering rift in the air behind it, and as they reach it time drops into dramatic SLOW MOTION: they keep crawling forward,
  afterimages peeling off them, a rune circle ringing the target turns with its runes orbiting, a gold ripple sweeps the screen, and
  the view pushes in. Then time snaps back to full speed (a white flash, a cyan and magenta burst, a shake) and they
  land. Every shape centres on the struck hero; the colours stay full. I: one lance, then the hit. II: three from round
  the target, hitting together. III: a volley in a spiral round it, a finger snap, and a rapid run of hits (the blow on
  the last). IV: dozens of lances in a dome of rings round the target while a big rune circle counts 3, 2, 1 in glowing runes; the dome
  collapses into one massive gold and violet impact on a slow-motion dip. Its Knockout variant adds a ring of cyan and
  magenta lances, a prismatic collapse, a bigger shake, a deeper dip and the KO sting. Every hit before the last is a
  tick; the blow lands once. **Golazo** (2026-11-02; `attack_soccer`, a placeholder name; Legendary, from chests;
  R-PROG-ATTACK-37): the striking PORTRAIT plays football into a GOAL (posts, crossbar and net) drawn on the struck
  hero, and every blow ends with the ball bulging the net (it bursts out and springs back). A referee's whistle opens
  every tier. I the volley: keepy-uppies where it stands, a higher flick, a hop and a volley into the goal. II the corner
  kick: it jogs out to a corner flag on the struck hero's goal line, sets the ball and strikes one of three corners
  rolled per fight: the Olimpico (an inswinger that bends all the way in), an outswinger it sprints in to meet with a
  leaping header, or a short corner rolled off the edge of the screen, the one-two back and a first-time curler. III the
  breakaway: it dribbles up the pitch past defenders (dark tokens that lunge the wrong way and fall away) with one of
  three skills rolled per fight (stepovers, a nutmeg straight through the defender, or a rainbow flick over its head),
  then a slow-motion last touch and a placed finish. IV the bicycle kick: keepy-uppies, a flick sky high, a sprint to
  the spot the ball's shadow marks, a crouch, a leap and a backward flip; upside down at the top, in deep slow motion,
  the bicycle kick, and a thunderbolt with a fire trail rockets into the goal (the net bursts, the frame rings, an
  explosion, confetti, GOLAZO! and the crowd's roar), then a knee slide and home. The blow lands once, when the ball
  hits the net; nothing before it touches the target. The roll comes from the run seed and the round, so a replay rolls
  the same; every point stays on screen and the portrait is restored exactly after. **The batch of eight** (built
  2026-11-12, from chests since 2026-11-13; R-PROG-ATTACK-38 to 45; the names are working names): three EPICS,
  `attack_chess` ("Checkmate": one piece per tier, a pawn, a knight, a rook or a queen, moves by its own rules on a faint board beside the
  struck hero and takes the portrait; the queen ends on CHECKMATE), `attack_fireworks` ("Grand Finale": fireworks
  launched from light, the top look a held beat of quiet and one enormous shell blooming over the struck hero) and
  `attack_glass` ("Fourth Wall", moved down from Ancient by the owner: the SCREEN is a pane of glass the blow chips,
  webs, breaks and finally shatters; it has a coded Knockout variant but, as an Epic, a knockout plays its plain top
  look); two LEGENDARIES, `attack_wrestle` ("Top Rope": "Slingshot" since 2026-12-30, the struck hero is
  whipped across the table into a glowing rope, flung back and clotheslined, further the bigger the hit) and `attack_combo` ("Flawless": an
  arcade fighting game combo whose counter ends on the blow's real damage, the top look a super with input glyphs and
  K.O.); and three ANCIENTS, `attack_warhost` ("Warhost", the Ancient of War: an army of tiny soldiers, from one eager
  spearman to the whole host; its Knockout variant keeps soldiers cheering round the banner with a prismatic shock and
  a short dip), `attack_reaping` ("The Reaping", the Ancient of Death: the scythe cuts colour, the struck portrait and
  then the whole screen drain to grey) and `attack_stars` ("Written in the Stars": constellations drawn star by star
  that come alive and strike). Each lands the blow once and puts every portrait back exactly. **Void** (2026-11-11;
  `attack_void`; Legendary, from chests; R-PROG-ATTACK-46): dark orbs, each a near-black disc with a bright rim, a swirl of
  light spinning into it and sparks that circle and fall in, are thrown nearly flat from the striking hero: I one, II
  two, III five. IV the black hole: the orbs orbit the struck hero, a black hole opens there and grows, light is dragged
  in from far out, the striking portrait leans toward it and the struck portrait is crushed toward its centre; it
  collapses to a point that flares white and blasts outward. The blow lands once (on I to III when the last orb hits, on
  IV at the collapse), and both portraits are restored exactly after. **The seven of 2026-12-06** (built dev-only in #3069, crate cosmetics since 2026-12-06; R-PROG-ATTACK-47 to 53): `attack_ink` ("Inkstroke", Rare: calligraphy brushstrokes of black ink slash the struck hero, violet light bleeding round the ink), `attack_sonic` ("Sound Barrier", Rare: visible sound, pressure rings from the hero and, at the top, a sonic boom whose light lands before its thump), `attack_prism` ("Prismatic", Epic: a crystal of light splits a white beam into coloured beams that meet on the struck hero), `attack_lode` ("Lodestone", Epic: the two heroes become the poles of a magnet and steel filings swing into its field lines), `attack_pong` ("Ping Pong", Legendary: the hero plays table tennis against the struck hero and every tier ends with the ball in its face), `attack_horizon` ("Event Horizon", Legendary: a tiny black hole opens over the struck hero and bends light) and `attack_fold` ("Fold", Ancient: space over the struck hero folds like paper, drawn as panes of light). Each lands the blow once and restores every portrait. **Card Shark** and
  **Storm Call** (2026-09-29; R-PROG-ATTACK-26, R-PROG-ATTACK-27) are the first EPIC hero attacks: one idea each, shorter
  than the Legendaries, and THREE looks instead of four (they read the same shared tier and map it: I small, II and III
  medium, IV big; a knockout plays big). `attack_cards` ("Card Shark", a placeholder name; Epic, from chests): the hero
  deals playing cards with a snap. Small, one Ace of spades flicked spinning into the struck hero, sticking edge first
  with a flash; medium, three Aces thrown thunk thunk thunk (the blow on the third); big, a royal flush dealt face down
  into a hand fanned out in front of the hero, flipped one by one (10, J, Q, K, A), turned gold, then all five fired
  together to burst into card confetti on the struck hero (the blow on the burst). `attack_storm` ("Storm Call", a
  placeholder name; Epic, from chests): lightning whose jagged shape is redrawn every few frames. Small, a crackling bolt
  arcs from the hero into the struck hero with a zap; medium, a forked bolt whose two branches strike one after the other
  (the blow on the second) and leave the portrait jittering with static; big, the hero calls a storm cloud over the
  struck hero that rumbles and drops one thick strike (a flash across the screen, a ring of sparks, static crawling over
  the portrait).
  **The Rares** (2026-09-29; R-PROG-ATTACK-28 to 32) are shorter and calmer, with only TWO
  visual tiers: the shared I-II play Small and III-IV play Big (so a knockout plays Big). `attack_coin` ("Pocket Change"):
  a gleaming gold coin flicked spinning pings the struck hero with a bright sparkle and caroms off; Big ricochets it off
  the face twice more and bursts it into a small shower of coins. `attack_boomerang` ("Come Back Around"): a carved
  wooden boomerang with a teal trail whirls out, thwacks the struck hero and curves home to be caught; Big throws two on
  crossing paths, a double thwack, both caught. `attack_bubble` ("Bubble Trouble"): an iridescent bubble drifts over,
  swells round the struck hero's face and pops into droplets and tiny bubbles; Big streams little bubbles first, then pops
  a big one with a splash ring. `attack_backstab` ("Shadow Step"): the striking PORTRAIT fades into smoke, steps out
  behind the struck hero and stabs back toward its own side, then smokes home and settles; Big lunges first, then stabs
  from the side, then from behind (kept on screen, always striking the target; its portrait restored exactly after).
  Each lands the blow once, on its last hit. All twenty anchor on the round portrait art at rest
  (R-PROG-ATTACK-04). Equipped
  account-wide in the Collection's Attack Animations tab ("Use Classic" takes it off). The STRIKER's attack plays:
  yours when you win, the opponent's (from their recorded snapshot) when they win. Recorded per run like skins;
  unknown or retired ids play Classic. Presentation only: the same blow, landed once on the impact beat.
- **Portrait frames (2026-10-01; oracle R-PROG-FRAME-01..04).** A cosmetic ring that replaces the default ring
  around a player's hero portrait. 65 frames, all from chests at the rarity of the folder their master sits in
  (`Skins/Portraits/<Common|Rare|Epic|Legendary|Ancient>/`; the folder IS the rarity, except that a rarity Mike set in batch 4
  wins over the folder, owner 2026-10-02): Common Honey, Ale, Ruby, Steel, Wood, Dark Scale, Burnished, Sterling,
  Gilded, Seaglass; Rare Glass Shard, Paragon, Vine, Magic, Simple Ring, Void, Shard, Prism, Color Doodle, Neon Ring; Epic Aura, Amethyst,
  Frost, Pearlescent, Crimson, Nimbus, Wedding, Multichrome Energy, Blue Energy, Crackling Ruby, Topaz, Jade, Cherry
  Blossom, Cream, Crystal, Disco, Econ, Snare, Cosmic Glass, Blossom, Neonpunk, Solar Flare, 8 Bit Cyber, 8 Bit Electric, 8 Bit Jade Energy, 8 Bit Pearl, 8 Bit Ruby, 8 Bit Water, Winter Wreath; Legendary Gilt Scale, Dark Cloud, Venom, Fire, Reaper, Water, Stained
  Glass, Wind, Chromatic Scale; Ancient (2026-10-02) Bonds, Death, Fortune, Genesis, Time, War, Reflective. A rarity
  change only moves chest odds: an owned frame stays owned. A frame's name is just its name, with
  no "Frame" or "Portrait" on it (owner 2026-10-01); the names avoid the ranked medal words so a chest frame never reads
  as a Ranked reward.
  Account-wide (any hero): equipped in the Collection's Portrait Frames tab ("Use default frame" takes it off; an
  owned frame previews around your avatar, an unowned one never does). Your portrait wears it on every surface (in a
  run, the frame recorded on that run, like a skin). Recorded per run, so opponents see it on your seat (combat
  portrait, Now Facing, lobby rail, Match details, the Hall, Career rows) while their **Show opponent
  cosmetics** is on. No frame, an unknown or a retired one paints today's default ring. Presentation only.
- **The standard and gilded plates (2026-10-15; oracle R-PROG-PLATE-02).** Every card without a plate cosmetic wears
  ONE standard plate, whatever its tribe (the tribe name prints along its bottom edge), with a text darkening shaped to
  it. Every GILDED card wears the painted gold gilded plate, with no text darkening and no colour filter, whatever plate
  its owner wears. A Whisper keeps its own plate.
- **Card plates (2026-10-14; oracle R-PROG-PLATE-01..05).** A cosmetic plate that replaces the standard plate behind
  a player's cards (the carved body a card shows in your hand, the Inspect view, Discover and the Compendium). Sixty-two (rarities as of 2026-10-19),
  all from chests. **Ancient:** Mooncloud, Simple Black, Simple White, Simple Glass, Frozen Aurora, Nano, The Howl.
  **Legendary:** Blossom, Spirit Carving, Mystic Obsidian, Battletorn, Ethereal, Round Magic, Verdant Magic, Emerald,
  Gilt Etched, Astral Relic, Blood Omen, Celestial, Verdant, Volcanic, Armored Knight, Bordered Land, Elegant, Hivemind,
  Ironwood, Solar, Static, Twisted Ether, Soulwitch, Spades, Vintage Oak. **Epic:** Moonstone, Galaxy, Crackling
  Gemstone, Topaz, Dark Arcane, Stonevines, Chrome, Iridescent, Porcelain, Smooth Iridescent, Honey, Goop, Runic, Carved
  Aetherstone, White Magic. **Rare:** Aquarium Rocks, Amethyst, Bamboo, Beach, Magma, Hand Drawn, Blue Hand Drawn, Green
  Hand Drawn, Smooth Aqua, Smooth Blue, Smooth Red, Standard Black, Standard Blue, Standard Pink, Standard Teal. New
  plates come from the owner's Card Backplates folder and are
  Legendary unless the owner says otherwise. Most are LAYERED: an interior (Brown by default; Dark, Dark Brown, Grey, Magma,
  Water, Simple Black, Mystic, Round Magic, Silver Magic and Wartorn too), then the text darkening, then the frame on top, so a frame's effects are never darkened. Account-wide: equipped in the Collection's Card Plates tab ("Use standard
  plate" takes it off; hovering an owned plate floats a card wearing it). A worn plate replaces EVERY standard plate,
  whatever the card's tribe (the tribe name still prints along the bottom), and brings its own rules-text darkening
  (its own shape, opacity, blend and seat), or none. **Gilded cards never change**: they always wear the gilded plate.
  A Whisper keeps its own plate. Recorded per run like the portrait frame, so the players you meet see
  it on your cards while their **Show opponent cosmetics** is on. No plate, an unknown or a retired one shows the
  standard plates. Presentation only.
- **Show opponent cosmetics (Settings, on by default; was "Show opponent skins"; R-PROG-SKINS-02).** Off, every
  OPPONENT's skins render as default art (lobby, combat, the scouted board, replays, another player's Career) and an
  opponent who strikes you plays the Classic attack. Your own always show. Display only; stored locally like the
  other settings.
- **The reward kill switch (R-PROG-SKINS-03).** Any reward can be removed from the game two ways. Permanently:
  `active: false` on the item (or `enabled: false` on its category) in `cosmetics.ts`, then deploy. Right now: the
  owner's one-line emergency switch, `admin_off = true` on the item or category (lines in the header of
  `supabase/migrations/2026-09-28-progression-skins.sql`), which the code sync never touches, so no deploy undoes it.
  Effective state: item `active AND NOT admin_off`, category `enabled AND NOT admin_off`. A retired item leaves the
  chest pool, cannot be equipped, drops out of every loadout, is **hidden** from the Collection (owned or not; the
  counts move with it) and renders as default art everywhere, including old boards and replays that name it. The
  client reads the server's switches on boot. Ownership and loadout rows are never deleted: restoring puts the item
  back exactly as it was. An unknown id never crashes anything.
- **Titles.** The Collection lists the titles you own and lets you equip one (or none); the server checks
  ownership. The equipped title and the owned titles are public (Career); chests are private.
- **Where titles show (2026-09-28, R-PROG-TITLE-02).** The equipped title is recorded with each run (the run's
  cosmetic snapshot, like skins), so history can show the title a player wore in THAT run. Titles show only on
  out-of-game review surfaces, in their rarity colour: the Leaderboard rows (the player's equipped title), the Hall of
  Champions rows (the title recorded with that run), Match details and the Career. They never show during a live run
  or a replay's gameplay view (owner review: "it looks bad in game"). Another player's title follows **Show opponent
  cosmetics**. An unknown or retired title shows nothing; bots and generated seats have none.
- **The Collection layout (2026-09-28).** An album: category tabs (Heroes, Minions and Titles live, the rest locked as coming soon; it opens on Titles),
  Show (All / Owned / Missing) and Rarity filters with counts, and every item of the category, owned or not
  (missing ones dimmed, rarity still shown; the equipped one ribboned). Selecting an item shows it large with how
  it is found, a preview under your name, and Equip / Take off. The chest bay (count, Open, Open all) stays in
  view on every tab. Oracle R-PROG-COLLECTION-02.
- **NEW in the Collection (2026-10-11).** NEW marks an item you own and have not looked at yet. What you have looked
  at is saved on your account, so it is the same on every device: loading the game somewhere new never marks the
  collection you already own. Opening a tab shows its badges for that visit; they clear when you leave the tab, and
  selecting an item clears its badge at once. A tab you have not opened keeps its count. **Mark all as seen**, in
  the header while anything is NEW, clears every badge on every tab at once. The item you are wearing never wears
  NEW. Oracle R-PROG-COLLECTION-05.
- **Achievements (batch 1, 2026-09-28).** XP rewards only (owner: "let's just get the normal xp related
  achievements in for now though"). 248 achievements: Career 17, Ranked 28, Heroes 132 (Debut, Contender, Victory,
  Mastery for each of the 33 playable heroes), Economy and Build 15, Mechanics 7, Runes 5, Set 2 44 (by tribe, plus
  cross-tribe and rune feats); 30,825 XP in all. Definitions are code (`packages/progression/src/achievements.ts`),
  pushed into `achievement_catalog` by `submit-progression` on each cold start; the owner's emergency switch is
  `admin_off` on a catalog row. **Evaluation is part of the settlement**: `settle_progression` checks every live
  achievement against the game it settles, in the same transaction as the match XP; a completion is written once per
  account and its XP lands on the same ledger row (so it levels the account and earns chests). Each achievement reads
  one metric: a SERVER metric (the game, placement, accepted comeback, the rank result, the Career-best division,
  streaks, distinct heroes, completions so far) or a RUN metric the run observer counted (facts V2 `metrics`,
  `packages/sim/src/achievementMetrics.ts`; ordinary trust, stored with the ledger row). `max` achievements keep the
  best game; `sum` ones add up across games. Which games count (assumed defaults, the owner can flip them):
  **any** = Ranked, or Practice with Normal Health AND a turn timer; **ranked** = Ranked only (every "Finish 1st" feat,
  hero Victory / Mastery); **tutorial** = the Learn Ascent graduation ("Ready to Ascend"; the step achievements were
  cut); **account** = every settlement (rank reached, distinct heroes, "Complete N achievements"). Rank achievements
  read the Career best, so the first game after launch pays every rank already reached; they use the ascending UI
  numerals ("Silver 1" is the first Silver). Set 2 feats count only in Set 2 runs and read "Legacy" once Set 2 rotates
  out. **Nothing counts before the achievements epoch** (`progression_config.achievements_epoch`, off until the owner
  sets it); a game recorded before it still earns match XP. Titles, hidden achievements (the framework and the blurred
  "Hidden" tile exist; none ship), prestige (replay-verified) feats and the 3 Career showcase slots come later. The
  Career's **Achievements** tab (after Practice) shows every achievement with its reward, completions publicly with
  their date, and progress bars on your own page only. Oracle R-ACH-01..03.
- **Hero titles (2026-09-29, R-ACH-04, R-PROG-TITLE-04).** Every playable hero has a title (Warden "Warded", Gambler
  "Gambling Addict", Albus "Albus Student", ...; the list is `HERO_TITLE_NAMES` in `packages/progression/src/cosmetics.ts`).
  The Heroes category gains a fifth tier, **Titled** (3 Ranked 1sts with the hero, 150 XP), which grants the title;
  **Mastery** (10 Ranked 1sts, 250 XP; 400 since 2026-10-03) now grants its **master** version: the same name as a **golden plate with
  embroidered text**. Victory (1 Ranked 1st) stays XP only; Practice never counts. The master upgrades the title in
  place: it replaces a worn base title the moment it is earned, and the Collection shows one entry per hero title (the
  master once owned). Hero titles are achievement rewards, granted inside `settle_progression` with the completion,
  and never drop from a chest. The Heroes category is now 165 achievements; the registry 281 and 35,775 XP.
- **Achievements 150 (2026-10-03, R-ACH-05).** Owner: "add 150 more achievements", themes Tribes & cards, Heroes
  deeper, Combat feats, Long-term grind, and "some of the larger longer term ones should easily be 500+ xp". The
  registry is now **446 achievements, 105,950 XP** (the 150 add 61,375; XP only; the owner-approved re-tune of the
  batch 1 long-term tiers adds 7,000: Veteran 300, Mainstay 300, Conqueror 500, Back from the Brink 250, Many Faces
  250, Master of Many 600, Completionist 200, Gem Hoarder 200, every hero Mastery 400. XP is recorded on the
  completion when it is paid, so an achievement already completed keeps what it paid). Set 2 gains 38 tribe feats (a
  Ranked 1st with 7 of a tribe, lifetime tribe totals on Top 4 and 1st boards, lifetime Rubies / Ales / spells /
  consumes). Heroes gains a sixth tier per hero, **Devoted** (25 games, 200 XP), and an **All heroes** group (hero
  power uses, more distinct heroes played and won with). Two new categories: **Combat** (36: flawless wins, wins with
  1 minion left, win streaks, knockouts, damage to opponents, enemy kills, finishing well after falling to 5 or less
  Health, an unbeaten Ranked 1st) and **Milestones** (34: games, Ranked games, Top 4s, 1sts, lifetime Gold, Gilds,
  runes, promotions, achievements completed, Ascendant and Brutal wins, streaks). XP rises with difficulty: 25 to
  100 for one-game feats, up to 1,500 for the biggest milestones. A **knockout** is an opponent who fell in the round
  your own fight hit them. The new counters are run metrics (ordinary trust). No SQL: `submit-progression` syncs the
  catalog on its next cold start.
- **Tribes and mechanics (2026-11-20).** Owner: "come up with another 100 achievements to add as well across tribes
  and mechanics". 100 visible achievements, XP only (100 to 600, 33,000 XP). A new **Tribes** category (50: 6 or 7 for
  each of Dwarf, Demon, Spirit, Dragon, Beast, Undead, Kobold, Celestial) that is NOT set-scoped: a tribe's feats count
  in whichever set it is played, so the Spirit and Undead ones (Set 3) and the Celestial ones (Set 4) wait for their set.
  50 mechanic feats join Mechanics, Economy and Build, Runes, Heroes, Combat and Career (a "final 2 in Ranked" ladder).
  Lifetime ones add up across games; the rest keep the best turn, combat or game. A **Start of Combat kill** is an
  enemy destroyed before the first attack of the fight.
- **Guests.** An anonymous session is a real account id and the email upgrade keeps it, so guests earn XP from
  their first game. Reaching Level 2 as a guest shows a gentle "Save your progress" prompt (never a gate). With
  no session at all, a game earns nothing.
- **The server is the authority.** The client sends the run id and mode (plus the practice row id or the course
  pin, and the comeback fact), never an XP number. `settle_progression` reads the placement from the accepted
  rank result / the player's own practice row / a unique tutorial claim / the Versus match row and the player's
  seat / the spectator's own watch record (`spectate_sessions`), and a duplicate returns the original result. The client queues the request durably and retries; a failure reads "Progress pending".

### Aether and the Pack Shop (owner rulings 2026-10-18 to 2026-10-20 and 2026-11-27; R-PROG-AETHER-01, R-PROG-AETHER-04, R-PROG-AETHER-05, R-PROG-PACK-01 to R-PROG-PACK-12)

**Aether** is a currency you earn by playing and spend in the **Pack Shop**. It is **never bought with real money**.
Apart from the one-time launch gifts below, an account starts with 0. It arrives behind a switch the owner flips
(`aether_enabled`): until then chests work exactly as above. **The Pack Shop** arrives behind a second switch
(`packs_enabled`); with it on, the Shop sells card packs and the Chest Shop is gone (R-PROG-PACK-01). Until it is
flipped, see "Before the Pack Shop" at the end of this section.

- **Earning (R-PROG-AETHER-01).**
  - **Ranked:** **250 Aether** for every accepted, placed game, win or lose, plus a bonus for how you finished:
    1st **700**, 2nd **400**, 3rd 225, 4th 175, 5th 125, 6th 75, 7th 50, 8th 0. No valid placement pays 0.
  - **Versus:** **125** for a completed match, **+225** for the winner (an abandoned match with no winner pays 125).
  - **Practice and Tutorial:** 0. There is no comeback bonus.
  - **Watching (owner 2026-12-01, R-PROG-SPECTATE-AETHER-01):** watching a **live Ranked game** to its end pays **100**,
    **+100** when the player you watched finishes **1st**. Same conditions as the watch XP (there at the end, at least
    half the game or 5 minutes, never your own game), once per game. Watching a Versus match (1v1, Group or Duos) pays
    no Aether. No daily cap.
  - **Gauntlet:** the first clear of each stage pays **1,000**, once per stage. Stages you cleared before Aether launched
    pay nothing.
- **Guests (R-PROG-PACK-10)** earn Aether, see their balance and browse the Pack Shop like anyone, but **never buy,
  open or claim a pack**: each of those asks them to sign in instead, and the server refuses a guest's purchase, opening
  or claim and changes nothing.
- **The packs (R-PROG-PACK-01).** Every pack holds **5 cards**. There is no Focus: a Category or style pack is how you
  aim at one kind of cosmetic.

  | Pack | Cards 1-4 | Card 5 (guaranteed) | Price |
  |---|---|---|---|
  | Common | Standard odds | Standard odds | 100 |
  | Rare | Standard odds | Rare or better | 175 |
  | Epic | Standard odds | Epic or better | 300 |
  | Legendary | Standard odds | Legendary or better | 500 |
  | Ancient | Standard odds | Ancient | 850 |
  | Category (one per cosmetic category) | Standard odds | From that category | 200 (Card Plate 350, Attack Animation 800) |
  | Style (Scribble, Plushie, 8 Bit, ...) | Standard odds | From that style | 200 |

  A Category or style pack whose cosmetics you already own in full is **greyed out with a notice but still buyable**;
  its fifth card is then a duplicate from that theme. A pack is never sold unless it can be opened: a style pack with
  nothing in it yet is not on the shelf, nor is a Rarity pack while nothing at or above its rarity can roll (every Ancient
  item switched off hides the Ancient pack), and an offer that stops being openable mid-window is refused, uncharged. The price
  you see is the price you pay: if it changed since your screen loaded, the purchase is refused, uncharged, and you see
  the new price. A double-click or a retry is charged once, and a pack opens once (R-PROG-PACK-11).
- **What is inside (R-PROG-PACK-02).** The server rolls all five cards when you open the pack. Each card first rolls a
  rarity at the **Standard odds** (Common 55 / Rare 35 / Epic 7.5 / Legendary 2 / Ancient 0.5, R-PROG-PACK-16; odds go
  to a tenth of a percent) over the whole catalog; card 5 of a Category or style pack rolls its rarity at the Standard
  odds too. Card 5 of a Rarity pack rolls the pack's **own card-5 odds** where it has them (R-PROG-PACK-27): the Epic
  pack **Epic 85 / Legendary 12 / Ancient 3**, the Legendary pack **Legendary 93 / Ancient 7**. A Rarity pack without
  its own keeps only its rarity and above of the Standard odds, scaled to total 100% (a Rare pack's card 5: Rare 77.8,
  Epic 16.7, Legendary 4.4, Ancient 1.1). Once the rarity is drawn, every item of it is equally likely (R-PROG-PACK-17), with one cap: where minion
  skins are more than **45%** of a rarity's items, the card is a minion skin 45% of the time and anything else 55%, evenly
  inside each group (R-PROG-PACK-22; a server setting). A Category or style pack's card 5 has no cap. A rarity with nothing left falls to the nearest rarity that has something, never below a Rarity pack's own
  rarity. No pack ever gives a Secret item.
- **What is in a pack (R-PROG-PACK-24).** The eye over a hovered pack's top-left corner, or a quick right-click (a long press on touch)
  on it or on a sealed pack on your counter, shows everything the pack's last card can be: yours lit, the rest greyed out,
  with how many you own. A Rarity pack shows only its own rarity and says when the last card can also be higher; a Category
  or style pack shows everything in its theme, by rarity. Secret and switched-off items never show. Holding the right
  button still slides the shelf. Looking never buys or opens anything.
- **A pack's hover card (R-PROG-PACK-25)** shows its name, what it guarantees, a Rarity pack's odds and a themed pack's count.
  The pack itself shows its price, sale and stock.
- **Odds on the tag (R-PROG-PACK-12).** A Rarity pack's tag shows its odds, a line for cards 1-4 and a line for card 5
  (one line for all five on a Common pack): the same numbers the server rolls. Category and style packs show none.
- **Duplicates (R-PROG-PACK-03).** Unlike a chest, a pack **can** give a cosmetic you already own (from before, or from
  an earlier card of the same pack). A duplicate pays Aether by **its own rarity**, whatever pack it came from: Common
  **20**, Rare **35**, Epic **60**, Legendary **100**, Ancient **170** (20% of that rarity's pack price), paid once.
- **Holographic minion skins (R-PROG-PACK-35).** A duplicate **minion skin** in a pack has a **1 in 100** chance to
  come as that skin's **holographic version** instead of paying its Aether. Each skin's version is found **once** per
  account; after that the skin is an ordinary duplicate again. Packs only. A found version is a **Holographic** switch
  on that skin in the Collection. For now only its owner sees it.
- **The counter (R-PROG-PACK-04).** Your sealed packs sit on the counter by type, oldest first: at most **5 types**
  and **8 of each**. A purchase that would not fit is refused and costs nothing; open a pack to make room. A pack you
  are given (Welcome, Level, the purchase reward) is never refused: it waits beside the counter until there is room.
- **The shop window (R-PROG-PACK-05, R-PROG-PACK-06).** The shop turns over every 6 hours, at **12am, 6am, 12pm and
  6pm Eastern** (daylight saving included). Each window has **one free Rare pack** for every player (take it once per
  window; it needs counter room like any pack) and **four Featured deals**: four different packs (never the Rare pack),
  each **20% to 60% off** in 5% steps, priced to the nearest 5 Aether and never below 5, with **2 to 5 in stock for
  each player** (one player buying a deal out leaves everyone else's stock alone).
- **The purchase reward (R-PROG-PACK-07).** Every **15 paid packs** (Featured deals included) earn **one free Epic
  pack**. The free Rare and the reward itself do not count. Rewards stack: the shop's gauge glows while one is ready,
  and each click claims one.
- **Welcome and level packs (R-PROG-PACK-08, R-PROG-AETHER-04).** A new account's first settled game gives **nine
  Welcome packs** (5 Common, 2 Rare, 1 Epic, 1 Legendary) in place of the Welcome Chest. **Every 5th level** (5, 10,
  15, ...) gives a **free Legendary pack**, in place of the Epic milestone chest, but only for levels reached **after
  the Pack Shop launched**: nothing is backdated (an account at Level 37 at the launch gets its first at Level 40). No
  more milestone chests are made.
- **The launch gifts.** When the Pack Shop launches, **every account that exists at that moment receives 3,000 Aether,
  once**; accounts made later never get it and start with their nine Welcome packs instead (R-PROG-PACK-09). The first
  time the game opens with packs on, an **"Introducing the Pack Shop"** note shows once per account on each device.
  This is separate from the **1,000 Aether** every account received once when Aether launched (R-PROG-AETHER-05).
- **Chests you already hold (R-PROG-CRATE-02).** Sealed chests are **frozen** with packs on: they stay in your
  Collection, sealed and counted, and cannot be opened; they will be exchanged later. Chests you opened, and what they
  gave, are untouched.
- **Before the Pack Shop.** While `packs_enabled` is off, Aether is spent in the older **Chest Shop**: five chests with
  a rarity floor (Standard 100, Rare 200, Epic 400, Legendary 600, Ancient 900), an optional paid category focus, no
  duplicates, and a free Epic milestone chest every 10th level. Those rules (R-PROG-AETHER-02, R-PROG-AETHER-03,
  R-PROG-AETHER-06) are **retired once packs are on**.

Source: `supabase/migrations/2026-10-18-aether.sql` (`aether_config`, `aether_apply`, `settle_progression`,
`record_gauntlet_clear`, `aether_rollout`), `supabase/migrations/2026-10-19-aether-launch-grant.sql` (the 1,000 gift),
`supabase/migrations/2026-12-01-packs.sql` (`pack_config`, `buy_pack`, `open_pack`, `claim_pack_reward`, `pack_rollout`),
`packages/progression/src/packEconomy.ts`, `packages/progression/src/packRoll.ts`, `packages/progression/src/packShop.ts`,
`packages/ui/src/progression/packShop/`.

### The Aether Cup: a weekly race paid in Aether (owner decisions 2026-12-02; R-CUP-01 to R-CUP-07)

- **The launch (R-CUP-07).** The Cup opens **Thursday 2026-12-03 at 10:00 Eastern**. Nothing counts before then. The
  first week runs Thursday 10:00 to Monday 23:59 (a short week); every week after is the regular Tuesday to Monday.
- **What counts (R-CUP-01).** Every **Ranked and Unranked lobby game**, Solo and Duos. Versus, Gauntlet, Learn and
  Practice never count. A lobby **1st is 3 points**, **2nd to 4th is 1**, **5th to 8th is 0** (a 1st is 3, not 3 + 1).
  A Duos game scores the placement each player receives from the lobby (the team's 1st to 4th): 1st 3, 2nd to 4th 1.
  The server files each game from the placement it already accepted (the ranked result row, the Ranked Duos result row,
  or the Unranked queue's accepted placement); a client never sends points, and a game counts once.
- **The week (R-CUP-02).** **Tuesday 10:00 to Monday 23:59, Eastern** (America/New_York, the zone the pack shop
  refreshes on; daylight saving included). A game counts for the week that is live **when the server settles it**.
  Between Monday's close and Tuesday 10:00 there is no live Cup, and a game settled then counts for no week.
- **Standings (R-CUP-03).** One game qualifies you, even at 0 points. Ranked by points; **ties share the higher rank**
  (1, 2, 2, 4), nothing else breaks a tie.
- **Prizes (R-CUP-04).** Everyone who played wins, by percentile band: **top 1%, top 10%, top 25%, top 50%, everyone**.
  A band holds the ranks up to ceil(players x percent / 100), at least 1, and at least one rank past the band above it,
  so a small field fills every band in order and none is ever empty (R-CUP-BANDS-CASCADE-01). Placeholder prizes: **1,000 / 500 / 250 / 150 /
  50 Aether**, all in one server config row (`aether_cup_config`). Paid **automatically** when the week closes, through
  the Aether ledger (reason `aether_cup`): an hourly server job pays every closed, unpaid week, and every standings read
  does the same as a fallback. A week never pays twice.
- **Where you see it (R-CUP-05, R-CUP-06).** The Play page's **Ranked** tab shows the Cup strip under the mode tabs:
  one quiet line: the name, your rank with your band and prize, the time left, a Standings link. The **Leaderboard** has two sections:
  **Ranked** (Solo and Duos) and **Aether Cup**: a banner (dates, time left, your points, rank and band; the scoring rule
  behind one info mark) over one full-width standings list in the Recent Games row style: each player's chosen portrait
  fades across the row, the name is large with their title under it, and a thin side bracket spans each prize band with
  its name and prize on the band's first row.

Source: `supabase/migrations/2026-12-12-aether-cup.sql` (the config, `aether_cup_record`, the triggers, `aether_cup_settle`,
`aether_cup_standings`), `supabase/migrations/2026-12-12-aether-cup-cron.sql`, `packages/progression/src/aetherCup.ts`,
`packages/ui/src/aetherCup/`.

Source: `packages/progression/src/rules.ts` (curve, XP, level titles, chests per level),
`packages/progression/src/cosmetics.ts` (catalog, weights, the roll), `packages/sim/src/runDerive.ts`
(`progressionFactsOf`), `supabase/migrations/2026-09-27-account-progression.sql` and
`supabase/migrations/2026-09-28-progression-crates.sql` (`settle_progression`, `open_crate`, `equip_title`),
`supabase/migrations/2026-09-28-progression-skins.sql` (the skins, `equip_cosmetic`, the kill switch), `packages/ui/src/skins/`,
`supabase/functions/submit-progression`, `supabase/functions/progression-inventory`, `packages/ui/src/progression/`.

---

## Versus (real-time 1v1, owner rulings 2026-10-13; R-VERSUS-HEALTH-01, R-VERSUS-HEARTS-01, R-VERSUS-RANK-01, R-VERSUS-TIMEOUT-01, R-VERSUS-PAUSE-01, R-VERSUS-POOL-01, R-VERSUS-LOBBY-UI-01, R-VERSUS-PLAYER-CARD-01)

> Built on `feat/versus-phase0` (public since 2026-10-14). **Where it runs (R-VERSUS-CF-ONLY-01, owner 2026-10-29):**
> every Versus mode (1v1, Group, Versus Duos, Ranked Duos) is hosted on the Versus Worker (Cloudflare Durable Objects),
> and only there. The rules below were first built as Supabase SQL + the `versus-resolve` Edge Function; the Worker
> plays them unchanged and writes every result into the same Supabase tables, which is where history, records and
> ratings are read. A Worker that cannot be reached shows "Connection problem. Try again."; no mode ever falls back to
> Supabase. Runbook: [`versus-cf-cutover.md`](versus-cf-cutover.md).

- **Rooms are continuous.** A player creates a room and takes Player 1; another joins as Player 2 (atomically);
  anyone may join the stands (up to 20 spectators, always on, the host cannot turn it off). While a room is Open,
  members swap freely between an empty player seat and the stands. A room outlives its matches: when a match ends
  everyone is back in the same room. There is no separate rematch room.
- **Player cards** (owner 2026-10-16, R-VERSUS-PLAYER-CARD-01). Each seated player shows in the room as a real game
  card in their equipped Card Plate: their profile picture as the art (else their favourite hero, else the default
  hero), their name on the name line, their equipped title as the card text, their total Versus **wins** as the
  Attack and total Versus **losses** as the Health, counting only matches where BOTH seats are real accounts (a
  profile and a non-anonymous sign-in); an abandoned match counts as neither, and an unknown record prints "-". The numbers re-read when a
  match ends and the players are back in the room. "Show opponent cosmetics" off shows the other player's card on the
  standard plate (and their favourite hero without its skin); their picture, title and record always show. HOST is
  on the host's pill under the card. Counts come from `versus_records` (supabase/migrations/2026-10-16-versus-records.sql).
  Spectators are the same cards, small, fanned like a hand along the bottom; hovering one lifts it to full size
  (R-VERSUS-STANDS-01). An open seat is the card dimmed, with Join.
- **Changing seats by drag** (owner 2026-10-17, R-VERSUS-DRAG-SEAT-01). While the room is Open you can drag your OWN
  card (nobody else's) like a shop card: from the spectator hand onto an empty player seat to take it, and from your
  seat UP into the shop's sell zone (or down onto the hand) to go back to the stands. A taken seat refuses the card
  (the deny buzz, it springs back). The buttons do the same: **Join** on an empty seat, **Spectate** under the room.
  Both go through the same seat request; the move shows at once and goes back with a short message if the server
  refuses (someone took the seat first). Every client sees a member's card move between the hand and the seats.
  Moving to the stands keeps the host the host. The spectator hand rests low, like the in-game hand. Hovering a card
  in it pops that card up once and keeps it up while the hand is on it or on the popped card (it never flickers), so
  the popped card can be grabbed (R-VERSUS-HAND-HOVER-01).
- **Open rooms on the menus** (owner 2026-10-17, R-VERSUS-OPEN-ROOMS-01). While a room is Open that the player could
  join (a member seen in the last 2 minutes, the player's version, not the player's own room), the home's
  Versus tab and Play in the top bar of every menu page say "N open".
  Nothing shows at 0 or offline. One count call (`versus_open_rooms`, supabase/migrations/2026-10-17-versus-open-rooms.sql)
  every 45 s, shared with the Live Games count, only while a menu is on screen.
- **The lobby screens, 1:1** (owner 2026-10-14). A match is played on the ordinary lobby UI: the shop, the rail,
  the combat scene (opponent portrait, name, skin, board, hero attack, round label, Fight Recap), scouting, End Turn,
  the clock, the Esc menu, emotes, the announcer and the music. The only differences: two seats with the same
  opponent every round; the rail holds just the two of you (two docked slices, R-RAIL-DOCKED-ALLMODES-01; the separate
  opponent's hero block was retired 2026-10-31), the opponent's slice showing what they are doing; server timers with no Gold Fuse; the room; no rank; no Pre-emptive
  Assault. The announcer skips the lines about the 8-seat table, placement and rank (its Health, Armor and damage lines
  speak, as in a lobby game).
- **Start.** Only the host presses Start, and only with both seats filled. The room seals (no player-seat changes)
  and each player gets the ranked entry gate: the doors close and the crystal forms. Pressing the crystal is that
  player's "ready"; it holds until both are in, then shatters onto Hero Select. If the 30 second window runs out the
  doors open quietly and the room returns to Open.
- **Hero Select, 20 seconds.** The ordinary Hero Select screen with the shop's clock and no Back button. Each player
  gets three heroes, hidden from the others. **Every hero in a game is unique** (owner 2026-10-31,
  R-VERSUS-UNIQUE-HEROES-01: "build unique heroes per lobby rule"; 1v1, Group, Duos and the Ranked Duos party alike): the
  room deals every seat's three when the match is created, so no hero is ever offered to two players. Each seat keeps its
  own seeded order of the heroes its run's tribes allow; slot by slot the seats take turns (the first seat rotating each
  slot), each taking the next hero nobody was dealt. A pick of a hero another player holds is refused (`hero_taken`), a
  re-roll never lands on a hero another player was dealt, and a clock pick never takes a held hero. The pick locks the moment a
  hero is chosen and stays hidden until both are in. One re-roll per player per match, drawn by the server and
  hidden from the opponent (R-HERO-REROLL-01, see "Hero select: one re-roll"). No pick in time: a random one of the three, and the screen
  plays the ordinary ceremony for it. Once both heroes are locked, a finished ceremony starts the game on its own
  after a beat.
- **Game start, 1:1 with a lobby game.** The full ceremony, the launch, then the Good Luck intro. Round 1's clock
  starts when both players' intros have played out (or 45 seconds after the heroes lock, so a stuck client cannot
  stall it). There is no countdown anywhere.
- **Rounds.** Both players shop at the same time on the normal round-by-round timer made longer for Versus (no Gold
  Fuse; owner 2026-10-30: "let's do a 15% increase in versus/group and a 30% increase for duos", R-VERSUS-TURN-TIME-01):
  `standardTurnSeconds` x1.15 in Versus 1v1 and Group, x1.30 in Versus Duos and Ranked Duos, rounded to whole seconds,
  then +25 s on rounds 6 and 9 (R-VERSUS-TURN-TIME-02), then the whole round x1.20 rounded half up (owner 2026-11-28:
  "add 20% more time to versus game mode rounds across the board", R-VERSUS-TURN-TIME-03). `versusTurnSeconds`; 1v1 /
  Group rounds 1-15: 29, 30, 36, 42, 47, 91, 66, 72, 107, 83, 89, 110, 116, 121, 127; Duos / Ranked Duos: 32, 35, 41,
  47, 53, 98, 74, 82, 118, 94, 100, 125, 131, 137, 144. Hero Select, the combat view, pause and reconnect graces and the
  Ranked Duos overtime are not stretched. Counted down from one server deadline that nothing pauses locally. **End Turn is a ready signal, not a lock**
  (owner 2026-10-26: "it's a ready signal, not a 'i cant do anything anymore'"; R-VERSUS-READY-01, every Versus mode):
  the gem shows pressed with "Players ready 1/2" (then 2/2), and while the clock is above 0:00 you can still buy, sell,
  roll, play, tier up, re-order, freeze and inspect, and you stay ready. Every change after End Turn is sent again as
  your board, so the board that fights is your board when the round actually closes. Press the gem again above 0:00
  to take the signal back (a double click is one press). The round closes at once when both are ready, and only then
  is the shop held while the fight comes. A player who readies early never shortens the other's turn. While a player
  waits between rounds (back from the fight early, or past the Good Luck intro first) their board stays as it is and
  takes no input. After End Turn the clock keeps counting but goes quiet (no ticks, the 20 s glyph fades). (Until
  2026-10-26 End Turn locked the board for good and held the shop.) At zero the turn is locked for the player;
  any open decision gets a random legal pick seeded by match, round and seat. **The 0:00 lock** (owner 2026-10-16,
  R-VERSUS-CLOCK-LOCK-01, in the lobby too): the clock face and the lock read one time-left value, shown as
  ceil(ms / 1000) and locked only at ms <= 0, so the clock reads 0:01 for the whole last second and every Shop
  action and hero power goes through until it reads 0:00 (R-TIMER-LOCK-01 then refuses them). Versus measures
  that value on the synced clock plus its own uncertainty, so a client never locks before the server's deadline;
  the server accepts a locked side for 250 ms past its deadline, so a lock sent at 0:00 still counts as the
  player's own, and closes the round only after that grace. An action finished before 0:00 counts; a drag still
  in the air at 0:00 that would buy, play or sell is refused and the card goes back (arranging still lands).
  Pre-emptive Assault (every
  attack-first card) is not in Versus.
- **One fight per round.** The server resolves the two locked boards once (Player 1 takes the first position on odd
  rounds, Player 2 on even ones) and both players watch that fight from their own side. The next shop opens the
  moment both are back from the fight (or after 90 seconds), and its clock starts then, for both.
- **Health and Armor, as in a lobby game** (owner 2026-10-26: "I want to move the normal lobby mode health/damage system to
  versus so the experience is the same"; R-VERSUS-HEALTH-01). Each player starts on their hero's own Health and Armor
  (Summit adds +10 Armor, R-VERSUS-SUMMIT-01). The loser of a fight takes the lobby's damage: the winner's tavern tier plus
  each surviving minion's tier, read off the one authoritative fight, capped by the lobby's round cap (5 on rounds 1-3, 10
  on 4-7, 15 on 8-11, none from round 12 in every Versus mode since 2026-12-01, R-LOSS-CAP-LIFT-01; the Max dmg beside the
  Round plate). Armor absorbs first. A draw costs
  nobody. 0 Health loses the match. Your Health box drops when the fight settles, the opponent's when you leave the fight.
  The server owns the numbers (each seat's pools after every round); a locked turn reports the run's pools so Mend's "Set
  your Armor to 5" counts (never more Armor than a card sets, never Health). That raise reaches the server's stored pool the
  moment the shop sends the board (a candidate, a lock or a re-lock; R-VERSUS-LIVE-ARMOR-01, owner 2026-10-27: "i casted
  mend to get armor but it didn't show to the other players"), so every rail shows it during the shop, and in Duos it is
  the teammate's Armor too. Every other seat shows the server's pools going into the round until you leave the fight, and a
  seat is shown out only together with the round that put it out (never a knockout on the Health before it). An empty
  board is an ordinary fight: it loses to any minion, and two empty boards draw (R-VERSUS-EMPTY-01). *(Hearts, 7 each with one struck per lost
  round, were the rule from 2026-10-13 to 2026-10-26; an older match keeps its recorded hearts.)*
- **Disconnects.** A player counts as gone after 14 seconds with no heartbeat (two missed 4 s beats plus margin,
  R-VERSUS-LEASE-01); that pauses the match for up to 30 seconds (deadlines stop, and move later by the pause).
  After 30 seconds the opponent may unpause: the absent player's last locked board then fights for them every
  round, and three such rounds in a row forfeit. Coming back ends it: the returning player's first heartbeat starts the
  server's 3-2-1 and play resumes, in Hero Select or the shop, with nobody pressing anything (R-VERSUS-AUTO-RESUME-01).
  The pause panel shows over Hero Select too, and once the 30 seconds are over the other players may also unpause for a
  player who is back (R-VERSUS-RELIABLE-04). A client coming back from the background sends its heartbeat before
  anything else, so it never pauses the match on itself (R-VERSUS-RELIABLE-03). Leaving the room mid-match concedes.
- **A fight that cannot settle** (R-VERSUS-RESOLVE-TIMEOUT-01, every Versus mode). Only the call that closed the round asks
  the server to resolve it (R-VERSUS-CLOSE-ONCE-01; the other clients ask only after a few seconds, R-VERSUS-RELIABLE-02);
  every 10 seconds still unresolved, every client asks again. After 90
  seconds (pauses not counted), or as soon as the server reports the match's content is not the deployed one, the match
  ends **void**: no winner, nobody charged, Ranked Duos unrated (the match stats read "No result"). A match everybody has
  left for 10 minutes ends abandoned on its own (R-VERSUS-SWEEP-01).
- **Concede** is in the Esc menu (two taps), from Hero Select or the match. A concede (either player) closes the end gate
  at once for both, wherever they are, mid-fight included, and opens it on the room. The other player wins.
- **The end.** When the match is decided, the last fight plays out; its End Combat gem (or, with nothing left to
  watch, the moment it ends) closes the end gate, which opens on the room. **The end always reaches every player**
  (R-RANKED-DUOS-END-01, live reports 2026-11-02): a seated Duos player never becomes a spectator of their own finished
  match (the teammate's last frames stay cached, never opening the watch screen over their game); while a finished match is still on a player's game screen the client drives
  the end again every tick (the teammate view is left, the deciding fight lands and plays); a shop still on screen 15 s
  after the end with nothing animating (60 s at most during an End of Turn) closes the end gate on its own. A fight on
  screen is never cut. On a finished match the Esc menu's leave reads **Leave match** and goes back to the room. The room then has **Previous match
  stats**: the round-by-round result pips, and both boards as they entered each fight with each player's Health and
  Armor after it.
- **Unranked.** No rank, rating, MMR, abandon penalty, opponent-pool upload or ranked save slot, ever. XP (half a
  normal game, see Account Level: R-PROG-VERSUS-XP-01) and achievements are earned (R-VERSUS-RANK-01).
- **Spectators watch Hero Select too** (owner 2026-10-26: "hero select should be spectatable"; R-SPECTATE-HEROSELECT-01).
  From the moment a player reaches Hero Select, a spectator sees that player's Hero Select live on the real screen, read
  only: their three heroes (hover still shows each power), their re-roll (the buttons while it is unused; the swap when
  they spend it), their pick and its ceremony, and the Hero Select clock. Then the screen flows into their shop. The
  player switcher works there as in the shop (1v1, Group and Duos). Nothing the spectator does picks or re-rolls. An
  opponent never sees another player's options: only the stands (and a Duos teammate, below) draw them, and an offer is
  never stored where other members can read it (a spectator joining mid Hero Select asks the player for it).
- **Spectators** watch live (Phase 2). From the shop onwards a spectator sees ONE player's full game screen at a time,
  the real shop and combat screens from that player's side (shop, hand, board, Gold, tier, hero and power, runes,
  quests, Equipment, open choices, the clock, Health and Armor, every fight and its recap), and switches players instantly from
  the bar at the top left (click a player, or press 1 / 2); in a fight it picks whose side the fight is shown from. It
  is view only: no action, no aim and no emote goes through, but a right-click inspect of what is on screen works.
  Joining mid-match lands on the current moment; Leave (or the Esc menu) returns to the room, and Watch goes back. The
  room shows how many are watching (of 20). A spectator never changes the players' timing: with no one watching a
  player's client publishes nothing at all.
- **Spectators get the full game** (owner 2026-10-15; R-SPECTATE-AV-01, -02, -03). The watch screen plays every
  effect, animation and sound the player's screen plays, through the same hooks: card pick-ups (the grab shrink and
  the wind trail), plays, spell casts at their targets, sales (the Gold float and coins), repositions, aim lines,
  button presses, the End of Turn beats in step with the player, every fight beat, and the End Combat exit curtain.
  It plays the game's music. Only the announcer stays silent for spectators (its lines speak to "you"), along with
  input-only cues such as hover sounds. An action the game refused (no Gold, a full board) makes no sound for the
  stands (R-SPECTATE-AV-04).
- **Spectators are in sync with the player's hand** (owner 2026-10-15; R-SPECTATE-CURSOR-01, -HOVER-01, -DRAGGAP-01,
  -AIM-01, -JOIN-01). The player's cursor points at the same button or card on any spectator screen size or aspect;
  the hover previews the player opens (cards, minions, runes, quests, the hero power, the game's tips) open for the
  spectator too; the board opens the same gap while the player drags a minion over it; a targeting arrow follows the
  player's aim and ends on their target, and the spectator's own mouse never moves it. Joining or coming back in the
  middle of a fight starts it from the player's current moment, never from its first beat. The cursor and its hover
  previews carry on through combat (owner 2026-10-22; R-SPECTATE-COMBATCURSOR-01): pointing at a minion in the fight
  points at it for the spectator, and its preview opens.
- **Spectators see the player's emotes** (owner 2026-10-22; R-SPECTATE-EMOTE-02). In shop and combat, the watched
  player's emote pops from their portrait on the spectator's screen at once, as it does on theirs. Versus spectators
  see both players' emotes (the other player's beside the opponent). Replays recorded from 2026-10-22 show the
  player's emotes and the emotes of the seats they faced at the moment they popped, and the cursor through combat
  (R-REPLAY-EMOTE-01); older replays play as before.
- **The watched hand plays back smoothly, and drops land as they happen** (owner 2026-10-20; R-SPECTATE-SMOOTH-01).
  The player's hand is drawn at an even pace a short, self-adjusting moment behind them (about a tenth to a fifth of a
  second, by how steady the connection is), so it never stalls and jumps. What the hand does (picking a card up, the
  gap the board opens for it, a targeting arrow, a hover preview) happens as the drawn hand gets there. When the player
  lets a card go, it stays where they let go until the action lands, then slides into place once (a bought card slides
  into the hand; a minion played from the hand free falls, R-PLAY-FREE-FALL-01); a card they put back springs home to its slot.
- **The spectator rail** (owner 2026-11-06; R-SPECTATE-RAIL-01, replacing the look of R-SPECTATE-HUD-03). Everyone in the game
  sees the spectators top left as slices cut like the lobby rail: small tabs showing their art, up to eight, then a +N chip.
  A tab slides out to full width with the name while that spectator types, talks or emotes, or while hovered. Only the tab
  takes the pointer, so an open slice never blocks the board. Its tooltip opens under the row.
- **Chat bubbles** (owner 2026-11-06; R-CHAT-BUBBLE-01). While someone types in a game chat, a white bubble with three dots shows
  beside their rail slice or hero portrait; when they send, their words replace it for a few seconds. Chat mute, chat off and the
  swear filter all apply, a team tab shows only to that team, and you never see your own dots.
- **The player sees who is watching** (owner 2026-10-15; R-SPECTATE-WATCHERS-01). Top left of their own screen, in
  shop and combat: each spectator's portrait in their frame, their name (or "Spectator") and "Spectating", up to
  three, then "+N" (hover it for the names). It stays while they watch and goes when they leave. The same applies to
  a ranked game watched from Live Games.
- **Spectators can emote** (owner 2026-10-16; R-SPECTATE-EMOTE-01). A spectator opens their own emotes from their
  plate at the top left of the watch screen: their equipped emotes, the same 8 s cooldown. The player sees the emote
  pop from that spectator's plate in their "Spectating" list; other spectators of the game see it too. A player can
  right-click a spectator to mute them, or turn "Spectator emotes" off in the Esc menu (on by default).
- **The spectator's screen** (owner 2026-10-16; R-SPECTATE-HUD-01, R-SPECTATE-LOCAL-01). Top left: the spectator
  themselves ("Spectating"), the other spectators, Leave. Bottom right: who is being watched (Versus: the two players
  to switch between; a live game: the player's name and rank). The spectator can use their own lobby rail (flip to
  Guides, read their guides, pin a seat card) and open the fight Summary with the player's own odds. None of it
  reaches the player.
- **The end, for a spectator** (owner 2026-10-24; R-SPECTATE-END-01). When the watched game ends for its player, the
  game's end gate shuts over the watch screen and opens on the menu with the result: the watched player's place in the
  end screen's numeral and "<name> finished the game.", plus the Account XP panel for watching it (when it earned).
  Continue closes it. A live ranked game opens on the Play menu (when the player is out or wins); a Versus match plays
  its last fight out first, then opens on the room (the Versus view of the Play menu) the spectator is still in.

### Versus room options and Versus Group (3-4 players) (owner 2026-10-24; R-VERSUS-OPTIONS-01, R-VERSUS-OPTIONS-02, R-VERSUS-GROUP-01..06)

> Server: `supabase/migrations/2026-10-24-versus-group.sql` + the `versus-resolve` `finalize_group` action (#2280,
> live). Client: phase 2 (`feat/versus-group-ui`). The readings below were approved by the owner on 2026-10-24.

- **Room options.** A room has ONE options object on the server, kept on the ROOM (it outlives its matches): the
  **mode** (1v1, or Group for 3-4 players) and up to one **modifier**, an existing rift (Freedom: the first minion
  bought each turn is free; Summit: +10 Armor to every hero, as in the lobby, and the shop reaches Tier 7; R-VERSUS-SUMMIT-01).
  Defaults are today's Versus (1v1, no modifier). Only the host changes them, only while the room is Open (between games),
  and the server refuses anything off its list. Each change bumps a counter so the room can say the options changed. The
  round timer is not an option yet; the object is versioned so it can be added later with today's value as its default.
- **Each match pins its copy.** A new match (1v1 or group) copies the room's options when it starts. A game in progress
  never changes, and a modifier is pinned onto every player's run at creation exactly as a Rift run pins its rift, so
  a restored or replayed run keeps it. Versus is unrated whatever the options.
- **Switching modes.** Group opens seats 3 and 4. Switching back to 1v1 with more than two seated moves the extras to
  the stands: the lowest seats keep theirs, and a player in seat 3 or 4 first fills an empty seat 1 or 2.
- **Group start.** The host starts with 3 or 4 seated; every seated player presses their gate gem within 30 seconds.
  Hero Select, the intro, the server shop clock (with its 250 ms grace), End Turn as a ready signal, the timeout policy and the
  90 second combat cap all work as in 1v1, over every player still in.
- **Round robin.** Each round pairs the players still in so everyone meets everyone before any repeat. 4 in: the three
  pairings of four in turn (two fights a round). 3 in: one fight, and the odd player faces a **Copy** of another
  player's board as locked for that round, rotating so that over three rounds every pair fights once, every player faces
  the Copy once and every player is copied once (never a copy of yourself). 2 in: they face each other. When the players
  still in change, the cycle restarts on them and avoids a rematch of the round just played when it can. The pairing is
  derived from public data (the seats and when each went out), so every client and the server agree on it before the
  round is fought.
- **Health and Armor** (R-VERSUS-HEALTH-01), as in 1v1: each player on their hero's own pools, the loser of a fight takes
  the lobby's capped damage, Armor first, a draw costs nobody. A Copy never takes damage (damage to a Copy never hurts the
  copied player), but a Copy's win damages the facing player. Players at 0 Health after a round are out together and
  share the best place their tie covers (the lobby's rule, R-LOBBY-TIE-UP-01: two out at once from four are both 3rd). The last one standing is 1st and
  the room goes back to Open.
- **Leaving and conceding** puts that player out at once, placed below everyone still in; the match goes on while two
  or more remain. A player who goes out during a round still fights that round as a **ghost** of their last locked
  board: the pairing never changes under the others, the ghost never takes damage, and its win still damages its
  opponent. If every player still in would go out in one round, the one who entered it with the most Health + Armor (then
  by seat) survives.
- **Disconnects** as 1v1, over the players still in: a pause, the 30 second grace, then any other player still in may
  unpause and the absent seat plays on auto (the newest board the room holds for the round, else its last locked board,
  R-VERSUS-AUTO-NEWEST-BOARD-01); three auto rounds in a row is out; coming back
  clears auto. One unpause puts on auto every absent player whose own 30 seconds are over (two who dropped together
  never cost two pauses), and a player who dropped later is paused on with only the rest of THEIR 30 seconds
  (R-VERSUS-GROUP-UNPAUSE-01). A player who is out never pauses or holds up the match.
- **Back from the fight.** The next shop opens when every player still in is back; when all but one are, the last has
  5 seconds (90 seconds at most from the commit).
- **In the room** (R-VERSUS-OPTIONS-02, R-VERSUS-GROUP-05). A chip under the room's name says what it plays ("1v1",
  "3-4 players · Summit"); it and the Room options button open a centered window over the darkened room (closed by its
  X, a press on the dark scrim, or Esc): a Mode section and a Modifier section, each option a card with its name and
  one plain line, the picked one lit. The host edits it while the room is Open; everyone else sees it greyed ("Only the
  host can change these."). A change shows every other member "Room options changed: ..." for a few seconds. The room browser shows each
  room's mode and as many seat sockets as it has. A 3-4 player room shows four seats, two each side of the VS mark,
  and Start game appears for the host once three are seated.
- **In the game** (R-VERSUS-GROUP-03). The 1v1 opponent block is replaced by the ordinary ranked lobby rail: one row
  per player (you included) on their Health and Armor with the round's Max dmg above it, your opponent this round marked, the players out below with
  their placement and hover/pin scouting; Guides open from the bottom-right Guides square. While the round has a copy fight a last row reads
  "Copy of <name>" (who is copied changes each round); when you face it, the fight names "Copy of <name>" and shows
  the copied board. The End Turn / End Combat pill counts every player still in ("Players ready 3/4"; "Everyone else
  is ready" when you are the last back). A pause names whoever disconnected. An emote shows on its sender's row.
- **Going out** (owner 2026-10-24: "when a player loses/is knocked out in this mode they go into a spectator seat so
  they can watch the rest of the game", R-VERSUS-GROUP-06). The server moves you to the room's stands at once (past a
  full stand). You watch your last fight; its End Combat (or a concede, at once) closes the end gate, which opens on the
  watch screen of the same match with your placement shown for a few seconds. Leave goes to the room, Watch comes back.
  When the match ends you are in the open room's stands for the next game. Leaving the room mid-match is also out.
- **Spectators** (R-VERSUS-GROUP-04) pick a player at the bottom right (keys 1 to 4), grouped by this round's fights,
  each plate saying who that player fights; players out are dimmed. Watching shows that player's screen and fight;
  switching within the same fight continues from the same moment, switching to the other fight joins it where it is.
  Joining a running match, or pressing the room's Watch, always opens on a player still in it: never on a player
  already out or a seat no one sat in (the first player still in, in seat order; R-VERSUS-GROUP-WATCH-01).
- **XP** (R-VERSUS-GROUP-08, R-PROG-VERSUS-XP-01). A group player settles under the match the moment their own result
  is final (knocked out, or the match over): four players earn 125 / 80 / 50 / 50, three 125 / 50 / 50. A spectator
  who watched to the end earns 50 (R-PROG-SPECTATE-XP-01); a player watching their own match does not. A full group
  room reads every card's record (24 ids). The room cards' records still count 1v1 matches only.
- **Previous match stats** (R-VERSUS-GROUP-07). Your place (Victory, 2nd, 3rd, 4th), the whole table with places, heroes,
  Health and Armor, then your rounds; each round names who you fought (a player, or "Copy of <name>").

### Versus Duos (2v2 tag-team) (owner 2026-10-25; R-DUOS-01, R-DUOS-TAGTEAM-01, R-DUOS-PASS-01)

> Engine + server: `feat/versus-duos` phase 1 (`supabase/migrations/2026-10-25-versus-duos.sql` + the `versus-resolve`
> `finalize_duos` action, applied/deployed by the lead). The room, the in-game UI (the teammate's live board, the
> board hand-off in combat, the pass drag and its animation) are phase 2. Design: `docs/design/2026-10-25-versus-duos.md`.

- **The mode.** A Versus room option beside 1v1 and 3-4 players: exactly 4 players in two teams, unrated. Seats 1 and 2
  (left of the VS mark) are one team, seats 3 and 4 (right) the other; you pick your team by taking a seat. Start needs
  all four. Gold, shops, heroes and runs are each player's own. Freedom and Summit work as in any Versus room.
- **One tag-team fight a round.** Team against team, in ONE combat: each team's first board fights; when a board is
  wiped, that team's second board steps in against whatever survived on the other side, and the fight goes on until a
  team has no board left. The board that steps in fights with its own run (auras, spell power, tallies, runes, quests,
  hero); its Start of Combat, next-combat spells and Start-of-Combat runes fire as it steps in; the attack turn carries
  on and it starts from its left-most minion. Both boards falling together is a draw. An empty board hands straight
  over to the teammate. Each player's run keeps only what its own board did in the fight (Engraved gains, tallies,
  hand grants, Gold, ...). Combat stays 1:1 symmetric.
  **How the hand-off plays** (R-DUOS-HANDOFF-BEAT-01, 2026-11-10): a fallen board gets a low hit and a soft shadow over
  its row; the reserve then flies in from its team's edge, each body landing in dust and the last on a slam in the team
  colour with a board shake and the tag-in sound. The entrance runs at the fight's live speed (2x, the auto-ramp, a
  Skip), and nothing follows it until its last body has landed. No ownership marker, plate or name is added.
- **The fly-in** (owner 2026-11-02, R-DUOS-FLYIN-01: "the team flies in and fills the 7 slots from left to right. if
  there's no room, there's no fly in. flying in after combat does NOT trigger start of combats or anything, but it DOES
  deal more dmg to opponents as the filled in slots tally up for damage"). When a team WINS with its first board, the
  teammate's board, which never fought, flies in after the last kill: its minions, left to right, fill the empty slots
  after the survivors, up to 7 (a full board flies nothing in). They trigger nothing (no Start of Combat, no summon
  triggers, no auras) but count for damage like survivors. If the first board fell and the teammate's board stepped in
  and won, nothing flies in (both boards fought). A draw flies nothing in. On screen they play the step-in's fly-in, and
  the damage formation (shown for Duos fights) counts each one from its slot. Ranked Duos fights work the same way.
- **Who fights first** (R-DUOS-ORDER-01, owner 2026-11-05, replacing the 2026-10-25 per-round 50/50: "make it alternate
  instead of a 50/50", "whoever is on top in the rail fights first"). For each team, a seeded coin picks round 1, then the
  two players take turns every round; nobody can change it. It is known when the shop opens. The rail shows it: the top
  row of each team fights first, and the two rows swap as the turn passes. It comes from the match seed and the team
  (`duosAlternatingFirst`), so every client, the server's resolver and a replay land the same pick. A recorded Ranked
  Duos team keeps the order it recorded. An empty first board still hands straight over to the teammate.
- **One shared Health pool and placement** (owner 2026-10-26: "The duo gets 30 hp plus the sum of both armors";
  R-DUOS-HEALTH-01). Each team plays on ONE pool: 30 Health plus both heroes' Armor (Summit: +10 Armor per hero). The
  losing team takes the lobby's damage, capped by the lobby's round cap, Armor first: the tavern tier of the winning
  side's board that ENDED the fight (the one still standing; the teammate's if it stepped in) plus its survivors' tiers,
  plus the tiers of the teammate minions that flew in (below). A draw costs nobody. A team at 0 Health is out together. *(7 team hearts, 2 for a stomp, until 2026-10-26.)* Placement is by TEAM (owner: "In duos you only
  place 1 and 2 in a 2v2"): the winning team is 1st (both players), the losing team 2nd (both). XP: 125 for each winner,
  50 for each loser. Teams are kept as their own record (id, pool, placement), so a future 4-team Duos places teams
  1st to 4th the same way.
- **Passing.** During the shop a player may drag a minion or a spell from their **hand** onto their teammate's
  portrait to give it to them, for 1 Gold. **Hand only** (owner 2026-10-25: "you aren't supposed to be able to pass a
  card off your board, only from hand"): a board minion dragged over the portrait gets no pass glow and drops like any
  board drag, and the run and the server refuse a board pass. It arrives in the teammate's hand with everything it
  carried (stats, keywords, enchantments, Gilded). **It can be passed straight back** (owner 2026-10-25: "you should be
  able to pass cards back to your teammate"), and a card can be passed again later the same turn: every pass costs its
  own 1 Gold. The server caps passes at 10 per player per round (an anti-spam limit). Passing stays open after your End
  Turn (it is a ready signal, below) and closes when the clock runs out. **A pass to a full hand never fails** (owner
  2026-11-16, R-DUOS-PASS-WAITS-01: "A passed minion when a teammates hand is full should actually not fail, and should
  enter the teammates hand when they have space"; this replaces 2026-10-25's "Pass is refused if hand is full"). The
  pass completes for you at once: you pay its Gold and every effect of passing resolves once. The card waits on your
  teammate's side and joins their hand the moment they have room (they play, sell or pass a card, or the turn turns
  over), first in, first out, behind any card already waiting. Their portrait reads "Hand full: N cards waiting"; yours
  says "Their hand is full. It waits for room." A waiting card is theirs: it survives a reload and later rounds and is
  never sent back, even if they leave; it ends with the game. Arriving is "a card added to your hand" like any other. Runes, Equipment, quests and the Starform cannot be passed. **A Golden minion CAN be passed from
  hand** (owner 2026-10-31, R-DUOS-PASS-GOLDEN-MANUAL-01: "gilded minions can be passed from hand but not targeted by
  spells that pass"; this revises the 2026-10-30 no-Golden rule): it costs 1 Gold like any card and arrives Golden.
- **Your teammate's triple** (owner 2026-11-02, R-DUOS-MATE-TRIPLE-01: "when a teammate has a pair, and the minion shows
  up in your shop. we need something that shows you can give that to your teammate for a triple"). On your own screen, a
  non-Golden Shop offer or hand card your teammate is one copy short of Gilding (two non-Golden copies on their board and
  hand; one under their own Gild-at-2 rules) wears the triple hint in teal (ring, glow, rising arrows), live from their
  frames. An offer that completes your own triple too shows only your gold hint. Not shown while you watch them.
- **Leaving, conceding, disconnects.** Leaving or conceding puts the whole team out. A disconnect pauses as in Group
  (30 s, then the absent player's board plays on auto: the newest one the room holds for the round, else the last one
  they locked); three auto rounds in a row put the team out. A card pass still waiting on a teammate who goes on auto
  comes back to its sender with its Gold (R-DUOS-PASS-EXPIRE-01). A
  teammate who is away cannot be passed to: their portrait reads "Away" and a drop is refused ("Your teammate is away").
  A pass that comes back to you (the clock, the round cap, your teammate away) says so on the portrait, and whatever the
  pass gave you comes off again (Priestess x Bonds' +10/+10 too), so a refused pass is never a free repeat. A reload keeps every pass
  exactly once: the restored run lines its passes up with the server by card (and the pass it last arrived through)
  and round, then replays the round's passes both ways in the order the server recorded them, so a card passed back
  and forth (A to B to A) lands once per pass and every pass is paid once. An effect pass replays too
  (R-DUOS-PASS-RESTORE-EFFECT-01): the minion leaves your board or Shop again, so it never exists on both teammates, and
  your lock and snapshot for that turn do not hold it. Passaria pays its 2 Gold again. A reload still drops the rest of the
  turn's unlocked actions, so a Handout you cast comes back to your hand with its Gold.
- **Duos-only cards** (owner 2026-10-30; R-DUOS-CARDS-01..05, R-DUOS-EFFECT-PASS-QUEUE-01). Some minions and Shop Spells exist only in Duos runs
  (Versus Duos and Ranked Duos). They join a run's pool when their tribe is one of the set's tribes (neutrals and spells
  always), then the run's tribe roll narrows them like any card. **Only the manual pass costs Gold** (the drag, 1 Gold;
  Brian's Pal frees the first each turn; Priestess's Passaria has its own 2 Gold price, below): a pass made by a card or spell (Handout, CueBee's Pass, Matchmaker) is free,
  never takes a Golden minion (unless its effect says so: a pass spell that TARGETS, Handout or CueBee's Pass, can never
  target a Golden minion, on the board or in the Shop; it gets no target glow and a drop on it snaps the spell back), and is **never refused for a full hand** (owner 2026-10-30: "if
  your teammate's hand is full, they get the card once there is space in their hand"): it waits on their run and lands,
  in order, as soon as an action of theirs makes room (their portrait shows "Hand full: N cards waiting"); a Shop minion
  passed that way has left the Shop for good. It counts as a pass for "when you pass" / "when your team passes" cards on
  both teammates' boards. A **team effect** ("give your team +1 max Gold", "give your teammate a Gold Pouch") lands on
  your run at once and on your teammate's run through their own game, which makes any random pick with its own board,
  pool and seed; a card gift their full hand cannot take yet waits for room (see below), never lost. A disconnected teammate gets it when they return; a teammate
  who left or is out gets nothing. An effect from combat (an Echo) is sent **in real time** (R-DUOS-RUNES-02): the fight
  marks the moment (`teamSend`), the sender's client sends it when its replay reaches that beat and the card lands in the
  teammate's hand mid-fight; settle only sends what never went out (a disconnect mid-fight), never twice. "Your teammate's
  most common type" is the run tribe with the most minions on their board; a tie is a seeded 50/50. A sender's card that names it
  (Matchmaker) reads the teammate's board as the sender's game last saw it (the recorded `noteMateTribes`, fed from the
  teammate's live frame while such a card is held). **Disco** gives the teammate the Discover options you did not take;
  **Matchmaker** passes its Discover pick; **CueBee** is a neutral Whisper granter whose Whisper, Pass, aims at a Shop
  minion or one of yours. A card a teammate GIVES you (a gift: Disco's options, Antsy, Toot Toot, Tribe Bundle, a Gold
  Pouch, a rune's gift) waits for room like an effect pass, never lost.
- **Duos-only heroes** (owner 2026-11-04; R-DUOS-PRIESTESS-01). `HeroDef.duosOnly`: only a team mode's deal (Versus Duos
  and Ranked Duos) offers them, re-rolls included. They are out of solo, Group, Practice, generated rival seats and the
  Mimic / Void / Power Shifter power Discovers, and the Compendium's Heroes tab shows them under its Duos toggle.
  **Priestess** (14 Armor) wields **Passaria**: 2 Gold, once per turn, pass a non-Gilded minion in the Shop or on your
  board. It is an effect pass in every way but the price: it follows the rules above (never Golden, never refused for a
  full hand, counts as a pass, counts toward the 10 per round), and Brian's Pal and Playing Catch do not discount it. The 2
  Gold is the whole price: no 1 Gold drag fee, and a Shop minion charges no buy cost. While its aim is armed no hand card can
  be picked up, so the aim never ends as a drag pass. A press with no legal target, no teammate or too little Gold spends nothing. If the room refuses the pass (the teammate
  is away or out, the clock, the cap), the minion, the 2 Gold and that turn's charge all come back. Wishbone never passes
  a second minion.
  **Magician** (8 Armor; owner 2026-11-10, R-DUOS-MAGICIAN-01; three buys since 2026-11-12) wields the passive **Magic
  Hat**: "After you buy 3 cards, your teammate gets a copy of a random one. Twice per turn." Every card bought from the
  Shop counts one and goes into the hat (a minion, a spell from the slot or the row, a re-bought displaced minion; a
  Starform counts but puts no card in); a Discover, a gift, a pass, a token or a conjured copy does not. The count
  carries across turns and stops at 3. The third buy fires the hat at once: the teammate gets a copy of ONE of the cards
  in it, picked at random with equal chance (owner: "The hat can send spells too, it's whatever 3 cards were 'put in his
  hat'"; a seeded pick, so a replay picks the same card), and the count goes back to 0. The copy is the card as it was
  bought (its Shop stats and buffs, Golden only if the bought card was): the Magician keeps all three cards, and
  playing, selling, buffing or tripling them afterwards does not change or cancel the copy. Three buys that make a
  triple still send the plain card. After 2 copies in a turn, buys still go into the hat up to 3 and then stop; a hat
  that is full this way fires on the first buy of the next turn, from the cards it already holds, and that buy starts
  the next hat (an open owner call: it could instead fire as the turn opens). A hat full of Starforms holds no card and
  waits for the next card bought. The copy travels on the pass channel as an effect pass: free for both players,
  never refused for a full hand (it waits for room), counted toward the 10 card passes per round, and dropped if the
  room refuses it (the teammate is away or out, the clock): the Magician keeps the cards they bought either way. It is
  not a pass: no "when you pass" or "when your team passes" card hears it, on either board. The copy's face rises out
  of the Magic Hat power, so both the player and anyone watching can see which card was picked, and the pass stream
  flies from the hat into the teammate portrait; it arrives in the teammate's hand like a pass. The Magician says one
  of five lines as the hat fires, and the teammate hears the same line. The power shows its count above it ("2/3") and
  wears the ready glow while the next buy would send the copy (Shop only). A reload counts the copies the server
  already holds against the turn's two and empties the hat. Wishbone is never offered for it, and it is out of the Mimic / Void / Power Shifter
  pools like every Duos-only hero. A recorded team that includes a Magician plays from its recorded boards, so no copy
  is sent or owed there.
  **Cindy** (10 Armor; owner 2026-11-14, R-DUOS-CINDY-01) wields **Golden Gratitude**: "The next minion your teammate
  buys gives you a Gilded copy of it. Once per game." It costs 0 and is pressed once per GAME. The press ARMS it on her
  teammate's run (a team effect on the pass channel); with no teammate the press is refused and nothing is spent. It
  waits, across turns, for the teammate's next MINION buy: any minion bought out of their Shop counts, whatever put it
  there (a normal roll, a rune reward such as the Golden Monkey, a Discover into the Shop, Contraband, a re-bought
  Swapped minion). A spell (slot or row) does not count and does not spend it, and neither does a Starform (no minion
  leaves the Shop). That buy sends Cindy a GILDED copy of the minion's plain card (double base stats; the bought card's
  buffs and Shop stats do not ride along; a Gilded minion bought gives the same Gilded card), once. The teammate keeps
  their minion. The copy travels as an effect pass like a Magic Hat copy: free, never refused for a full hand (it waits
  for room), dropped if the room refuses it, and not a pass for any pass watcher. Cindy's power reads "waiting" until it
  lands, then "spent" and names the card. A buy that completes the teammate's triple still sends the copy. While it is
  armed the teammate's screen shows a gold glow on Cindy's portrait, and Cindy says her line on both screens as she
  arms it. A reload replays her arm and the teammate's copy from the server's rows, so it never arms or pays twice. Out
  of the Mimic / Void / Power Shifter pools (every Duos-only hero is). A recorded team that includes a Cindy plays from
  its recorded boards, so nothing is armed or owed there.
  **Ancients are NOT on in Versus Duos or Ranked Duos** (owner 2026-11-10: "we arent turning ancients on just yet, but
  build it out"; R-ANCDUOS-01). Priestess and Magician have all six Ancient pairings written and tested (R-ANCPRIESTESS-01..06,
  R-ANCMAGICIAN-01..06), and so does Cindy (R-ANCCINDY-01..06), reachable only on a DEV server or a bench bundle. No
  player build, room option or setting turns them on. What each does, and what is still needed to switch them on, is in
  `docs/devlog/2026-11-10-ancients-duos-heroes.md` and `docs/devlog/2026-11-14-ancients-cindy.md`. Cindy's: Death,
  "When 15 friendly minions die" gives the teammate a Goldcrafter (every friendly death in every phase, never a consume or
  a sale; not an Avenge, so the count carries across the Shop and every fight like Braum's, R-ANCIENT-CARRYOVER-01); Fortune,
  every 40 Gold spent gives Golden Gratitude its use back (banked while it waits on the buy); War, Start of Combat the
  left-most minion is Gilded for the fight (an Engraved one stays Gilded); Genesis, the teammate's bought minion is
  Gilded too; Time, once, next turn, a Goldcrafter for her and one for her teammate; Bonds, the two copies are
  **Linked**: a stat gain on either is gained by the other with the same permanence (a Shop or kept gain crosses
  between the runs at the next action boundary; a combat-only gain reaches the twin only while it is the waiting
  tag-team reserve), and the link ends when either copy leaves its run.
- **Duos-only runes** (owner 2026-10-30; R-DUOS-RUNES-01..03). `RuneDef.duos`: only a Duos run's Runeforge (and a granted
  random rune) offers them. Basic: **Spell Theory** (2: passing a spell gets you a copy, once per turn), **Gold Gifts** (1:
  Equip Gold Gifter (1), the (1) is its Gold cost: your teammate gets 3 Gold), **Teammate Synergy** (2: each Gild gives your
  teammate a Triple Reward, 3 per game), **Passable** (1: a Handout now and every Start of Turn), **Playing Catch** (2: the
  team's first 3 MANUAL passes each round are free, shared by both teammates; Brian's Pal's free pass is spent first, so one
  pass never uses both). Epic: **Shoutful Bounty** (4: every 2 Shouts, a random Shop Spell up to the teammate's tier, never
  an Ale, three per turn), **Echoing Results** (3: every 3 Echoes, a random minion up to their tier, two per turn); both are
  ONE counter across the Shop and combat, at the cap the meter keeps counting but parks one short of a trip.
  **Salesman of the Year** (3: the first 2 minions you sell each turn are sold, Gold paid, AND passed to your teammate,
  **Golden included**, owner 2026-10-30: "golden minions DO get passed in this case"; an untargeted effect pass that
  carries a Golden minion). **Megamimed** (4: a **Megamimic**, a T6 1/1 token; at every Start of Combat it becomes an exact combat-only copy
  of the highest Health minion on the teammate's locked board, ties seeded, never another Megamimic; no teammate board =
  it fights as itself).
- **Your teammate's hero choices** (owner 2026-10-26: "in duos, the teammate's hero options should be visible as well";
  R-DUOS-HEROSELECT-01). On Hero Select your teammate's portrait sits bottom right, as in game (their picked hero once they
  have one, else their profile picture). Click it to see their Hero Select live over yours, read
  only (their three heroes, their re-roll, their pick), in the team-colour frame, with the same quick cross-fade as the
  teammate view in the shop. Your own portrait then takes that spot: click it (or Esc, or let go of Tab) to come back to
  your own choices, exactly as you left them. Your clock and your pick keep running underneath, and the view closes when
  your game starts. (Suggesting a hero to your teammate is a later step.)
- **End Turn is a ready signal** (owner 2026-10-26: "hitting end turn shouldn't restrict anything, it should just signal
  that you are ready to move on, but you should be able to move things around on your board/view your teammate's board
  etc still"; R-VERSUS-READY-01, the same in every Versus mode). Pressing End Turn marks you ready ("Players ready N/M" on
  the gem, which stays pressed) and holds nothing: while the clock is above 0:00 you can still buy, sell, roll, play,
  tier up, pass, re-order, freeze, inspect and watch your teammate, and you stay ready. The board that fights is your
  board when the round actually closes (every change after End Turn is sent again as your board). Press the gem again
  above 0:00 to take the signal back. The 0:00 rules are unchanged: from 0:00 no shopping (re-order, freeze and the
  teammate view stay open) and the signal stands. A double click is one press. The round closes when everyone is ready
  (or by the mode's clock rule), and only then is the shop held while the fight comes.
- **The gem is a Ready toggle in every live game** (owner 2026-10-27; R-VERSUS-READY-02: Versus 1v1, Group, Duos and
  Ranked Duos; the solo lobby is unchanged). Not ready, it reads "Ready up". Ready above 0:00, it stays lit under a
  green glow, green itself, with "Ready N/M. Press again to cancel". From 0:00 the signal stands ("Players ready N/M"; Ranked Duos names
  the teammate: "Waiting for Lemon", "Lemon is ready"). The spent gem, grey and sunk in its socket, means the round has closed and the fight
  is coming. **The End of Turn starts at the close** (R-VERSUS-EARLY-EOT-01): your End of Turn effects play while the
  server settles the round, and the fight opens as soon as it is in.
- **Spectating a Duos match.** The fight picker lists the players by team ("Team 1", "Team 2"), and a watched player's
  screen shows the hand-off from their side: the opponent slot follows the boards, and the teammate tags in beside the
  watched player's hero.
- **On screen** (phase 2; R-DUOS-01, R-DUOS-VIEW-01, R-DUOS-SLOTS-01, R-DUOS-PASS-01). The room's options panel has 2v2; the two seat
  pairs carry "Team 1" / "Team 2". In game the rail keeps each team's two rows together (you and your teammate are always
  side by side, never split by Health); the Health and Armor are the team's. Inside each team the top row fights first this round (R-DUOS-ORDER-01). **Cards sent to hand in a fight** show only in the hand of the player whose board earned them, on both sides (R-DUOS-HAND-OWN-01). **The hand-off:** when a board falls, the next board's minions fly in from their team's edge of the screen one
  after another. The opponent portrait becomes whoever is fighting now, the new face fading in. **Your own hero slot never
  changes** (owner 2026-10-26: "the player frame doesn't need to swap to the teammate's when they come in to attack. we
  can fade out their frame from the bottom right, and fade it in eclipsing the player hero in the bottom left";
  R-DUOS-SLOTS-02): while your teammate's board fights on your side, their bottom-right portrait fades out and fades in
  over your own hero, a little up and to the right (a tag-team pair), and goes back when your own board steps in or the
  fight ends. No "steps in" plate (owner 2026-10-26). **Your teammate's portrait** sits bottom right at the lobby rail's foot
  (owner 2026-10-31, R-DUOS-DOCK-FOOT-01: "larger and better positioned so that it's easier to see and access. you don't
  need to have teammate name or anything on the portrait"): the largest disc, up to 80% of your own hero, that fits the
  room right of a full hand, under the rail's last tile and the Gold coin and left of the Compendium / Settings pair, its
  bottom on that pair's baseline. Their portrait frame, no "Teammate" cap and no name pill (only "Back to your board"
  while you watch them, and "Away"), and NO Health box (R-DUOS-VIEW-05: the team's pool shows once, under your hero). **Passing:** drag a
  hand card onto it: it glows teal when the pass is allowed and shows a red ring with the reason when not; a refused
  drop springs back. On release the card dissolves where it was into arcane dust and a teal stream rises off it and curls
  into their portrait, which flashes and pops; one of your coins follows it in from your Gold. On their screen a stream
  leaves YOUR portrait (bottom right for them), arcs over to their hand and the card coalesces in its slot. No card
  flips. **Watching your teammate:** click their portrait (their rail row works too, or hold
  Tab to peek) to see their whole screen live (shop, hand, board, Gold, cursor, drags). The swap is a quick, clean
  cross-fade both ways: the screen you leave stays still on top for a moment while the other one is built under it, then
  fades out over it (no panel, no sweep); while you watch, their hero is in the hero slot, a strong team-colour
  frame rims the screen (under the hero plates, the Health boxes, the portraits and a popped hand card, which always
  draw at full colour: R-DUOS-VIEW-04), your shop controls are greyed, and the bottom-right portrait is YOURS (click or tap anywhere on it to go back; Esc and
  letting go of Tab work too). There is no "Watching" plate or "Back to your board" button up top (owner 2026-10-25: the
  view change and colour make it obvious). You stay on their screen until your turn is over (owner 2026-10-25): you
  come back on your own when the round's fight starts (so you watch the fight from your own side) or the match pauses,
  never at a clock mark. If your clock runs out while you watch, your turn locks at 0:00 as usual (your own board, as
  you left it) and you come back when the fight starts.

## Ranked Duos (owner design 2026-10-26; R-RANKED-DUOS-*)

> Design: `docs/design/2026-10-26-ranked-duos.md`. Server: `2026-10-29-ranked-duos.sql` through
> `2026-11-01-ranked-duos-party.sql` (+ the `ranked-duos-sweep` pg_cron job, `2026-11-01-ranked-duos-sweep-cron.sql`)
> and `2026-11-02-ranked-duos-party-split.sql` (the list by area, options never cross the line).

- **Getting in** (phase 3, R-RANKED-DUOS-PARTY-01; owner 2026-10-26: "a toggle above 'play' that says solo/duo. if
  duo is selected it then puts you into a room specific for duo's where you can invite a friend"; moved the same day,
  R-RANKED-DUOS-MODECARD-01: "move the solo/duo toggle so that it is here, not at the main menu. put it in the bottom
  left corner below/eclipsing the play art"). A **Solo | Duo** switch sits on the mode screen's Ranked card, at its
  bottom-left corner, eclipsing the card's bottom edge; remembered per viewer. The menu sidebar and the main menu have
  no switch: their Play opens the mode screen. Solo + the card's PLAY is the usual flow. Duo + PLAY asks the ranked
  confirmation, then puts you in YOUR PARTY: a two-seat room playing Ranked Duos with
  you in the first seat (back into it if you are already in one).
- **The table is chosen before your heroes** (owner 2026-10-31, R-RANKED-OPPONENTS-FIRST-01). When the game starts the
  room seats the three recorded teams first (team rating, then the table, with no live hero to avoid), and only then
  deals both teammates' three heroes, never one the six opponents play and never one the other teammate was offered.
  The entry gate's crystal holds until the heroes are dealt; the 20 second Hero Select clock starts then. If the table
  is not seated within 12 seconds the heroes are dealt the old way and the table is seated after Hero Select, around
  the two picks (a table that arrives after that deal is dropped). Either way all eight heroes are unique.
- **The party is its own place** (R-RANKED-DUOS-SPLIT-01; owner 2026-10-27: "lobby/versus modes need to stay separate
  from ranked modes ... the duo ranked lobby should just have an invite player option and then start game and a back
  button to get back to the play screen"; "make the team naming more obvious in lobby"). The party screen shows the
  TEAM's name big on its header ("Your team", the name, or "Name1 & Name2" until named; "Invite a teammate" while
  alone), with Rename team for either teammate between games, and only **Invite player** (a friend invite, kind
  `duos_party`, accounts only), **Start game** (the host, once both seats are filled; the room's own entry gate and Hero
  Select follow) and **Back**. Back leaves the party and shows the mode screen; before the game starts the party is
  only a waiting room, so leaving it never costs rating (no match exists, so nothing is placed or settled; a running
  game is never conceded from Back). A Ranked Duos party never shows in the Versus room list, is never a Versus room
  option, and the server refuses to turn a Versus room into a party or a party into a Versus room. Opening Versus
  while holding an open party leaves the party; Duo + Play while holding an open Versus room leaves that room. A party
  invite accepted while waiting alone in my own open party swaps parties. The open parties list ("Open duo parties")
  and the host's **friends only** switch are no longer on screen; the server keeps both (a friends-only party is
  listed, counted and joinable only for the host's friends and its members, and never shown on Live Games). The party
  uses the live rules.
- **After a game** (owner 2026-11-02, R-RANKED-DUOS-POSTGAME-01: "add a post game screen just like ranked solo's that
  shows your team's ranked progress/xp etc same flow as solos"; "the continue then returns you to your duos party")
  each teammate gets the solo ranked end screen over the party, in the solo order: the team's place out of 4, the
  team's medal bar and points change (with the promotion / demotion moment), then the player's own Account XP (Aether
  and the new-rewards line included). The team's name and both teammates' portraits and names head it. An unrated
  table reads "Unrated" and still shows the XP. Match details opens the match stats (they never open over the
  results). **Continue** closes it onto the party, which stays together for the next game. XP settles once per player
  (`versus:<match>`); a request that reaches the server before the Worker's result has landed is retried for 3
  minutes instead of dropped.
- **Boards.** The Leaderboard has Solo | Duos tabs; Duos lists the top teams (team name, both players, medal, games).
  A player's Career shows their Ranked Duos teams (each with its partner, medal and games).
- **Live Games.** A live team is one row (`duos:<room>`, published by its first seat): the team name, the first seat's
  hero and the team's medal. Watch joins the party's stands and watches the two live teammates.

- **The mode.** A ranked lobby for two players playing live together: 4 teams of 2. Your team is the two of you; the
  other three teams are recorded runs. It follows the lobby rules (pairing, ghost fights, damage formula, round loss cap
  lifted once 2 or fewer teams are alive, R-LOSS-CAP-LIFT-01,
  placement), with tag-team fights as in Versus Duos (the fly-in included, R-DUOS-FLYIN-01) and passing as in Versus Duos (1 Gold, hand only, a full hand
  waits for room: R-DUOS-PASS-WAITS-01). Attack-first cards are allowed. Duo runs never feed the solo pool.
- **Team pool.** 30 Health plus both heroes' Armor; Armor absorbs first. A team at 0 is out together; placement is 1st
  to 4th per team.
- **No Gold Fuse; the clock never stops.** Every shop runs the standard round clock from the shop opening. No pause.
- **End Turn** (owner: "the game will still halt/not progress into combat, and back to shop, until both players hit
  their end turn/combat gem"). End Turn is a ready signal, not a lock, exactly as in Versus (R-VERSUS-READY-01): you
  keep playing after it, the board that fights is your board when the round closes, and pressing the gem again above
  0:00 takes it back. The round goes when BOTH teammates are ready, at once, whatever the clock says. Past 0:00 it waits
  for both: there is no countdown after the first End Turn (owner 2026-10-27: "in duos, don't do the 5s timer when a
  player readies at 0 seconds. make it so both players must ready up to progress it"; R-RANKED-DUOS-GATE-02; until then
  the first End Turn at 0:00 started a 5 s window). A teammate who disconnects (12 s with no connection:
  R-RANKED-DUOS-AWAY-GRACE-01, a shorter drop is not an absence and the round waits for them) or left counts
  as ready. From 0:00 you cannot shop (buy, sell, roll, play, tier up, hero power),
  but you can re-order and freeze your board and view your teammate's board (owner: "same as the normal mode when you
  have no time left"). If neither ends within 30 seconds of 0:00 the round goes anyway (an idle safeguard). That
  safeguard's seconds count down on the End Turn gem's pill (the clock face itself stays at 0:00), ticking aloud for
  the last five (2026-11-10, a builder's call under "make the beats much stronger for duos"; not yet ruled on by the
  owner).
- **Disconnects and leaving.** A teammate who drops (away after 12 s) or leaves has a board fight for them on auto: the
  newest board the room holds for that round (what they had bought so far this turn), else the last board they locked
  (R-VERSUS-AUTO-NEWEST-BOARD-01). A card passed to them that they never took goes back to its sender with its Gold
  (R-DUOS-PASS-EXPIRE-01). The player who dropped sees "Reconnecting", then "Connection lost" (R-VERSUS-LINK-STATUS-01).
  The team is never put out for missed rounds. If both have left, the team is out at once in the lowest open place.
  **Conceding** (the Esc menu) is leaving for good (R-RANKED-DUOS-CONCEDE-01): your board plays on auto for your
  teammate, the server takes nothing more from your seat, and you watch the rest from the stands. A reload never puts
  you back in that game as a player, and nothing of it follows you into another screen (the Scene Builder included).
- **Opponents.** Recorded duo runs first, each served exactly as it played on that round number (both boards and its
  own fight order). Until there are enough, two solo runs from two DIFFERENT players are paired as a team (same
  round-by-round serving, ranked strength rules, a seeded 50/50 fight order). The team's own medal sets the strength
  band. Generated seats fill only what nothing else can, and a game with one is unrated (they have no board yet).
- **Rounds** follow the lobby: the teams still in are paired (no repeat within 3 rounds unless nothing else is left; at
  three teams the bye fights the most recently fallen team's boards from the round it fell), each pairing is one
  tag-team fight, the loser's pool takes the lobby damage (capped by the lobby round cap, Armor first), teams out in
  the same round share the best place their tie covers (R-LOBBY-TIE-UP-01), and round 60 places the rest by Health + Armor.
- **Watching** (owner 2026-10-26: "no you dont watch other opponents in the lobby mode either, same experience as single
  player lobby. a spectator in this mode only watches the 2 live players, not the snapshot boards"). Players see what a
  solo lobby shows: their own fight, other pairings only as results on the rail. A spectator can watch only the two
  live teammates, switching between them, never a recorded team's boards or fights. (Versus Duos is unchanged:
  spectators watch any live player.)
- **Team rating and team names** (owner: "me and lemon have a different duos rating than me and ionlime"). The Duos
  rating (MMR), medal and leaderboard entry belong to the PAIR. Since 2026-11-28 the team climbs the same MMR ladder as
  solo (1000 a medal, 250 a division, no promotion or demotion games; owner: *"Duos too, same brackets"*), and the
  award by team place depends on the team's medal. Each team place is the mean of the two solo places it spans,
  rounded away from zero (owner 2026-12-05: Duos follows the solo retune): 1st / 2nd / 3rd / 4th = Bronze
  +75 / +20 / −17 / −51, Silver +68 / +19 / −20 / −60, Gold +60 / +16 / −22 / −68, Platinum +53 / +15 / −25 / −77,
  Diamond +45 / +12 / −28 / −85, Ascendant +38 / +8 / −40 / −100 (`DUOS_RANK_RULES`, `settle_duos_rank`). The team's own medal sets its opponents' strength band. A pair can name its team (2 to 16
  letters, digits and spaces, the handle word filter, not unique; either teammate renames it between games from the
  party's Team name button, accounts only; default "Name1 & Name2"). XP stays per player. The Leaderboard's Duos tab
  lists teams. Resets with the season.

## Live games: watching ranked lobby games (owner-approved 2026-10-15; R-LIVE-01, R-LIVE-02, R-LIVE-03)

- **Listed from Hero Select** (owner 2026-10-26, R-SPECTATE-HEROSELECT-01; needs
  `supabase/migrations/2026-10-26-lobby-live-hero-select.sql`). A ranked game is listed the moment its player reaches the
  ranked Hero Select (the list says "Hero Select" and "Picking a hero"); watching it then shows their Hero Select live, read
  only (their three heroes, their re-roll, their pick and its ceremony), and flows into their game when they press Start
  Game. Backing out of that Hero Select delists it.
- **What is listed.** Every RANKED lobby game in progress (a rated table: not Practice, the tutorial, Gauntlet, a
  sandbox, God Mode, a replay or an all-generated table). Always on for now; a "hide my game" setting is a future seam
  (one gate on the player's side). No delay: watchers see the game as it happens.
- **The broadcast hub** (owner 2026-12-03, approved mockup "Concept 5 · Auto-Director"; R-LIVE-ROOM-LIST-01). Live Games
  leads with ONE **featured game** on a big banner, then **Hot right now**, then **Every live game · N** as a compact grid
  (the first eight, See all N for the rest). The featured game is the hottest by one fixed order (R-LIVE-ROOM-FEATURED-01):
  a **Final Two** first, then **fewest players left**, then **highest round**, then **highest rank** (medal and division,
  rank points, rating), then **most watchers**, ties by game id. It stays featured at least **30 s** unless it ends or a
  Final Two appears. **Auto-Director** on the banner watches it and turns on "Auto-follow the hottest game". Hot right now
  shows up to four **moments** read from two listings of the same game (R-LIVE-ROOM-EVENTS-01): a **knockout** (fewer
  players left), a **final two**, a **triple** (the optional `triples` tally in the listing's status rose), the **most
  watched** game, a **fight** (the phase turned to combat). Moments last 90 s; a game seen for the first time raises none.
  Every live surface reads ONE shared listing poll (every 10 s while shown); only the watched game ever streams
  (R-LIVE-ROOM-POLL-01).
- **The theater** (owner 2026-12-03, approved mockup "Concept 1 · Theater Rail"; R-SPECTATE-THEATER-01, -LIVERAIL-01, -SWITCH-01).
  Watching a live lobby game on a desktop or tablet, the game shrinks a little about its top-left corner and the
  **Live Games rail** fills the right: who you watch (portrait, name, rank, mode, watchers) with **Prev / Next** (Q / E by
  default, rebindable) and **Leave**, then **HOTTEST / FRIENDS / RANKED / DUOS** tabs with a tile per game (round and
  phase, Health and Armor, tier, place, watchers, a WATCHING / Final 2 / Knockout / Triple / Fight tag). Hover a tile for
  its peek card; click it, its WATCH THIS GAME, or its number (1 to 9) to switch. Under the game, **Around the arena**
  shows the newest moments elsewhere with Watch, plus **Jump to Final 2s** and **Auto-follow the hottest game**.
  **Tab** hides the rail (remembered on this device) and the game is full size. A phone keeps the plain watch screen.
  Every switch uses the one watch path behind a short veil, and the reward for watching to the end counts per game: a
  game you leave pays nothing, and the new game's watch time starts at the switch.
- **Spectating settings and pop-ups** (owner 2026-12-03; R-SPECTATE-PREFS-01, -POPUPS-01, -WATCHNEXT-01). Settings >
  Social > **Spectating**: Show other games' event pop-ups (on) with a switch per moment (Final Two, Knockout, Triple on;
  Big fight off), **Jump to Final 2s** (off) and **Auto-follow the hottest game** (off). While watching, an allowed moment
  in another game pops up as one small card with Watch over the game's top-right corner: one at a time, 6 s each, at
  most one every 8 s, only the newest waiting. When the watched game ends, the end notice offers **Watch next** (the
  featured game, else the hottest; never the ended or a full game); with Auto-follow on it goes there after 8 s.
- **Talking with players and spectators** (owner 2026-12-03; R-LOBBY-CHAT-OPTIN-01, -LINKS-01, -REPORT-01). A player sees
  spectators' messages only with **Let spectators message me during games** on (Settings > Social, OFF by default): off,
  a live lobby game's chat is hidden from its player, and a seated Versus player sees the other players but not the
  stands. Watchers read whether the player is listening. **No links** in lobby chat. **Report** (beside Mute) sends the
  message and the six before it to moderation and mutes the sender on your screen.
- **Mute and suspend** (R-MOD-SANCTION-01): a moderator can mute or suspend an account for 1 day, 7 days, 30 days or
  permanently, and lift it early. A suspended account cannot sign in until it ends; rank, items and history are kept.
  A muted player can still play but cannot send lobby chat or direct messages or publish a guide. The player is told
  that it happened, until when, and the support address; never the moderator's note.
- **Report a player** (R-PLAYER-REPORT-01): a signed-in player can report another player from their Career page, the
  friend menu, a party card, a Versus room seat or a lobby opponent's pinned card. One of four reasons (offensive name,
  abusive behaviour, cheating, something else) and an optional note. One open report per player, 20 a day, never
  yourself; a guest is asked to sign in. Bots and generated opponents cannot be reported. Kept 180 days.
- **Block any player** (R-PLAYER-BLOCK-01): a signed-in player can block another player from their Career page, a party
  card, a Versus room seat, a lobby opponent's pinned card, the friend menu, or right after reporting them. No messages,
  invites or friend requests either way, any friendship ends, and the blocker stops seeing their lobby chat in every
  game. They are not told. Undo it under Friends > Blocked. Their recorded warbands can still appear as opponents.
- **Terms and privacy** (R-LEGAL-NOTICE-01): once per device, on the main menu, a player is asked to agree to the Terms of
  Service and Privacy Policy, with a link to each. Never over a game. Both are also linked under Settings > Account.
- **The list.** Main menu > Live Games. Best rank first (medal and division, then rank points, then rating), 30 a page
  with Previous / Next. Each row shows the player's portrait in their frame and skin, name, hero, rank crest and label,
  rating, how many are watching, and Watch, and between them the game at a glance at the Friends list's granularity
  (R-LIVE-STATUS-01, the same status shape and formatters): the mode, the step ("Round 6 · Fighting Cat", "Picking a
  hero", "Finished 3rd") and, for a lobby game, its place among those left, Health + Armor and tier. A Versus or Ranked
  Duos row shows the step and the players (the server writes those rows and holds no per-player status). A game drops off the list when it ends, is abandoned, or
  its player has been silent for about a minute.
- **Watching** uses the Versus spectator screen: the player's real lobby shop and combat screens from their side
  (board, hand, shop, Gold, tier, hero and power, runes, quests, Equipment, the lobby rail and placements, Health,
  every fight), their action animations and live cursor. View only: nothing goes through, but right-click inspect
  works. Joining mid-game lands on the current moment. Leave (or the Esc menu) returns to the list. When the game ends
  the player's placement shows for a few seconds, then the list.
- **At most 20 watchers** per game. You cannot watch your own game.
- **Never affects the player.** With no one watching the player's client sends its listing up the game's socket on a
  round or phase change (and every 15 s) and nothing else. While watched it publishes off the render path (idle time,
  coalesced). Spectating never touches the run, its timing, uploads, rating or placement.
- **The list is on Cloudflare too** (R-LIVE-DIR-01, 2026-10-30): every version's games register in one directory on the
  friends hub, which the list, the menu glow and a friend's Watch read. Friends-only Versus rooms show only to the host
  and the host's friends, as before.
- **Cloudflare is the only live host** (owner 2026-10-30: "Remove fallback for spectating. I want us to make cloudflare
  work as our source for live information and action like spectating"; R-LIVE-CF-ONLY-01). Every lobby and Practice
  game publishes to its own object on the Versus Worker, and every Watch (Live Games, a friend's Watch, a spectate
  invite) joins it there. If the Worker does not answer, the game is simply not watchable for now: the player's client
  tries again in the background (after 5, 10, 20, 40 s, then every minute) and nothing is sent anywhere else. A game
  listed by an older build on the retired Supabase path says "That game is on an older version. It cannot be watched."

## Live pings and mentors (owner 2026-10-29; R-PING-01..05)

- **Pings.** In any game a player may ping a shop card, a board minion or a hand card with **check, X, question, pass
  or sell**, and a shop button (Tavern Up, Refresh, Freeze, the hero power, End Turn) with **check, X or question**:
  **hold right-click** for 170 ms, or press and hold on a phone (owner 2026-10-31, R-PING-09). The menu is a fan (owner
  pick 2026-10-29): Check, X, Question in an arc above the target; on a card, Pass (left) and Sell (right) below it. A
  **quick right-click** is the target's own right-click everywhere: on a card it inspects (a phone keeps
  tap-to-inspect), on a spot like the portrait or a rail row it does that spot's own thing. Holding right-click on a
  target that carries your own ping clears it (R-PING-07). Outside a game, in a replay, or for a spectator who is not a
  mentor, nothing arms the hold and right-click works as it always has. A ping pops on its target (spark + sound), then
  settles. It fades out on its own **5 s** after it lands (timed on each screen from its arrival there), unless it is
  cleared sooner: a left- or right-click on it, or moving its card (drag, sell, play), clears it
  on every screen that shows it. It also goes when its target leaves the screen (the shop closes for the fight). At most 3 pings per 2 s per sender.
- **Who sees what.** A player's own pings: the player, every spectator, and (Duos / Ranked Duos) the teammate. Duos
  teammates ping each other's cards from the teammate view. **Opponents never see a ping.**
- **Mentors.** A watched player may click one spectator's plate (top left) to make them **Mentor** for this game, and
  click again to demote. The mentor may ping that player's targets; **only that player** sees mentor pings. Every screen
  shows who is mentoring. A plain spectator cannot ping.
- **Enforcement.** The rule is one shared module (`workers/versus/src/pings.ts`): the Versus Cloudflare room and the
  lobby / Practice Cloudflare live object route each ping (and each clear) to its audience only and drop the rest; over
  a Supabase broadcast channel the receiver re-checks the same rule.

## Lobby chat (owner 2026-10-30; R-LOBBY-CHAT-01)

- **Who.** Every game on Cloudflare has ONE chat for everyone in it: a Versus room's seated players and its stands; a
  live lobby / Practice game's player and everyone watching. It sits on the left edge, collapsible to a small
  "Lobby chat" button with an unread count. A lone player nobody watches sees no panel.
- **Live only.** The game's Durable Object keeps the last 100 messages for the game's life (a late joiner gets them);
  nothing is written to Supabase. A Versus room keeps one chat through every match in it.
- **Limits.** Signed-in members only post (guests read). 1 message a second per sender, bursts of 5. 500 characters,
  cleaned like direct messages. The name and role (player / spectator) are the server's.
- **Reader controls.** Mute a sender (that game, your screen only). The bad word filter covers it. Settings has a
  **Lobby chat** switch (on by default) that hides it entirely.
- **Never the game's cost.** Chat relays are separate, small `bc` events; the backlog write never holds a game frame. A
  client only shows the chat once the object answers its backlog request (`lobby_chat_sync`), so an older Worker or a
  Supabase-hosted game shows nothing.
- **Same quality of life as direct messages (R-LOBBY-CHAT-02).** The DM chat's own row, composer and window frame
  (`packages/ui/src/chat/`): the emote picker and inline emotes; Reply with a quote (stamped by the object from its own
  backlog, never the payload) that jumps to the original; move by the header, resize from the grips, its own remembered
  place on this device; pinned by default (unpinned, a press outside folds it to its button). Unread counts unless the
  panel is open AND the page is seen (coming back, a press, typing or sending clears it). A reconnect asks the backlog
  again with `since` (the newest message held) and merges by id. Phones keep the compact fixed panel. No Report (no
  server record).
- **Only in a game (owner 2026-11-01; R-LOBBY-CHAT-CLOSE-01).** The panel and its button show only while a game is on
  screen (shop, fight, Hero Select, the watch screen). Never on the title, the menus or a Versus room between matches,
  even while the room's socket stays open. A Versus match's chat goes as its end gate shuts; a lobby / Practice game's
  when its socket closes at the end.
- **Team chat (owner 2026-11-01; R-LOBBY-CHAT-TEAM-01).** In Versus Duos (p1+p2 vs p3+p4) and Ranked Duos (the party's
  p1+p2) a seated player's panel has two tabs, **Lobby** (everyone) and **Team** (the two teammates), each with its own
  unread count (the collapsed button adds them). Same socket and events with `channel: 'team'`; the room's Durable
  Object picks the team from the sender's seat and sends a team message only to that team's seated members. Spectators
  (mentors included) never see or post team chat. The lobby backlog answer says `team: true` to a teammate, and the
  client opens the tab only after that, so an older Worker is never sent a team message. A team chat belongs to the
  current match (a new match starts it empty). Same limits, mute, filter, replies and catch-up as the lobby chat.

## Friends (owner 2026-10-26; R-FRIENDS-01, R-FRIENDS-02, R-FRIENDS-03, R-FRIENDS-04, R-FRIENDS-05)

The owner (2026-10-26): yes to a friends list that shows online players, to simplify invites (Versus rooms now, the
Ranked Duos party).

- **Accounts only.** Friends need a saved account (email). A guest (anonymous) sees "Save your account to add friends"
  and the existing Save account panel; a guest can never be added.
- **Adding.** By handle (`Name#1234`: the name is everything before the last `#`, case-insensitive; the tag exact), or
  Add friend on another player's Career page (where a Leaderboard row, a Recent Games row and a match's players lead;
  the Leaderboard rows themselves stay button-free per the owner's 2026-10-16 ruling), or from the Versus room's
  Invite friends panel ("In this room"). A request is accepted or declined by the other player, or cancelled by the
  sender. If both ask, the second request accepts the first. Either friend may remove the friendship. No friending
  yourself, no duplicates. Limits: 200 friends, 50 requests waiting, 20 requests an hour.
- **Blocking.** Block ends any friendship or request between the two players and cancels their open invites; while it
  stands neither can request or invite the other (block wins). The blocked player is never told. Unblock lifts it.
- **The Friends dock** (owner 2026-10-29, R-FRIENDS-DOCK-02 / -05; moved back BOTTOM LEFT 2026-10-31, R-CORNER-SPLIT-01:
  "put the friends list back in the bottom left, have the bottom right only show the compendium and settings"; there is
  no Friends page or sidebar plaque). ONE Friends button in the BOTTOM-LEFT corner on every screen (title, every menu
  page, hero select, every game mode, watching, replays), the same instance throughout, so open / closed, the tab and an
  open chat survive a screen change. The bottom-right corner holds only the Compendium and the Settings gear (no Rules
  square: Rules is the Compendium's own tab). Friends is square 0 of a bottom-left row (DEV builds add the dev tuner and
  the minimized Scene Builder to its right), placed per screen by measuring what is there: on a side-menu page and in the
  in-game menu just above the sidebar's Settings plaque; on the title just above the footer links; in a game in the
  corner left of your hero and Health plaque, at the gear's size on its baseline (the dev squares stack up the edge
  there); elsewhere the corner itself. It
  carries friends online (green) and unread messages + requests waiting (red). The button EXPANDS INTO the friends
  list: one panel grows up and to the right out of it, the button staying put as the left end of the panel's title bar
  (along its foot: the button, Friends, the online count, your handle), now a collapse chevron; pressing it again sinks the panel
  back into the button. The panel has tabs: **Friends** (your own handle to share, Add by handle, then every friend: online first, then in a game,
  then offline with last seen), **Requests** (incoming Accept / Decline / Block, sent Cancel, with a count) and
  **Blocked** (Unblock; shown while someone is blocked). A friend in a game shows its mode (Ranked, Casual, Practice,
  Tutorial, Gauntlet, Versus 1v1 / Group / Duos, Ranked Duos) and Watch when it is watchable: a ranked lobby game
  through Live Games, a Versus match from their room's stands. A guest's button opens "Sign in to add friends." The
  row's place is measured so nothing on the left (the side menu's plaques, the footer links, the hero portrait, a full
  hand) is ever covered. On a desktop the panel is wide
  (about 520) so a friend's whole game line shows (round and step, place, Health, Tier, who they fight); touch screens
  keep the compact one.
- **Presence.** Online = on a menu (including a Versus room between matches); In a game = playing; Offline = nothing
  heard for 5 minutes (or the game was closed). Only you and your friends can read your presence. It travels over the
  friends hub (R-FRIENDS-HUB-LIVE-01): a change reaches your connected friends at once, and the hub keeps the stored row
  current itself (the invite check reads it).
- **What a friend is doing** (owner 2026-10-29, R-FRIENDS-ACTIVITY-01). Online, the row names the screen: Main menu,
  Choosing a mode, Tutorial, Browsing Career / the Leaderboard / the Hall of Champions / Recent Games / Live Games,
  Collection, Compendium, Patch Notes, Settings, Friends, Hero Select (with its mode), Setting up Practice, Looking for a
  Versus room / a Duo party, In a Versus room (its mode, "3 of 4 players", Waiting or Starting), In a Duo party with
  the partner, Watching a player or a Versus match, Watching a replay (their own, a friend's by name, a stranger's
  unnamed). In a game: the round and the step (Picking a hero, Shopping, Ending turn, Fighting and who, or "a recorded
  board"; Knocked out, Nth and watching the fight in Versus; Won the game or Finished Nth on the end screen), with the
  hero, place, Health + Armor and tier. The row stays two short lines; the rest (players, teammate, every number) is in
  its hover / tap. Everything is derived from screens already on the player's device: no extra network call.
- **"Show friends what I'm doing"** (Settings > Friends, on by default, saved on the device). Off: friends see only
  Online, or In a game with its mode (no screen, no game detail, no Watch in the dock).
- **Invites.** From a Versus room (Invite friends) or the Friends dock while you are in an open room: only to a friend
  who is Online (not in a game). The invitee gets a corner notice with Accept / Decline on any menu (never over a game);
  it lasts 2 minutes. Accept opens Versus and joins the room (a seat is then one drag away). A newer invite to the same
  friend replaces the older one. 30 invites an hour. The Ranked Duos party uses the same invite (kind `duos_party`): Accept opens the party and takes its free seat.
- **The dock's motion and safety** (owner 2026-10-29, R-FRIENDS-DOCK-01 / -05). The panel scales out of the button's
  corner and back into it (one short transform + opacity, instant with reduced motion);
  pressing a friend opens the CHAT WINDOW (below) and the list collapses. A press anywhere outside the list, or Escape,
  closes it; that press is caught and never reaches the board or a menu button.
- **The chat window** (owner 2026-10-29, R-DM-CHAT-01). A large window (in the middle of the screen until you move it) with one TAB per
  conversation across its top: every friend you opened this session (in that order), then every friend with unread
  messages. A tab shows the portrait, name, unread count and its own close (closing a tab with unread messages reads
  them; closing the last tab closes the window). Under the tabs: the friend's header (portrait, status, their game
  line, Watch / Invite), the messages and the composer (Enter or Send). It closes with its close button, Escape (never
  the Esc menu) or a press outside it (caught, never reaching the board); its tabs stay for the session. Over a menu it
  dims the page; in a game it barely dims, and the game keeps running underneath. A new-message toast opens it on that
  friend. Pressing Watch closes it and goes to their game. Escape with the friend menu
  open closes only the menu. The list is read only while the dock is open (60 s, nothing while hidden).
- **Messages in a game** (owner 2026-12-03, R-DM-INGAME-01). In a game a new message pops up as the game's own speech
  bubble at the top of the screen (the sender's portrait, name, "+N new"), clear of the board; a press opens the chat.
  Settings > Social: **Show direct messages in game** (on) and **Do not disturb** (off). **Mute** in a friend's chat stops
  their pop-ups on this device; their messages still arrive and count.
- **Moving, resizing and pinning the chat** (owner 2026-10-29, R-DM-CHAT-02). Drag the tab strip or the conversation's
  header to move the window (a press that barely moves is still a click); drag any edge or corner to resize it (420 x
  320 at least, 1600 x 1200 at most, never bigger than the screen; an outline shows the new size and the window takes
  it on release). It always stays wholly on screen and is put back inside when the screen shrinks. The **pin** (beside
  the close) keeps it up while you play: no dimming, Escape and presses outside it go to the game (the Esc menu opens
  as usual), the game takes every press outside its rect, Watch takes it along, and it stays through the shop, combat
  and every screen change until you close it. Pinned, it sits under the Friends button, the list and the new-message
  toast so they stay reachable. Unpinned is the overlay above. The place, the size and the pin are remembered on this
  device. A phone keeps the full-screen chat: no move, no resize, no pin.
- **Invite to watch** (owner 2026-12-03, R-FRIENDS-INVITE-WATCH-01). While you play a watchable game, every friend who
  is on (and not already in it) shows a gold **Invite to watch** on their Friends row and in your chat with them; while
  you watch a game it reads **Invite to spectate** and invites them to the game you are watching. Not for a friends-only
  party. It is the Invite to spectate invite below, so the same rules hold (one pending per friend, rate limited).
- **The friend menu** (owner 2026-10-29, R-FRIENDS-MENU-01 / -02). Right-click (or a long press) on a friend in the
  dock: **Spectate** (their game, when watchable; disabled while you play your own),
  **Invite to lobby** / **Invite to Duos** (an Online friend: your open Versus room / Duo party, or a NEW one made for
  you first through the normal create flow, then the invite; disabled "Finish your game first" while you are in a
  game, "Your party is full" for a full party), **Invite to spectate** (while you play a watchable game). Only the
  entries that make sense show. Invite to spectate is invite kind `spectate`, target `live:<game>` (a lobby / Practice
  game on Live Games), `versus:<room>` or `duos:<room>` (a Cloudflare room as `cf:<id>`, signed by the room like room
  invites); `friends_invite` checks the game is mine and running. Accept drops the friend straight into watching.
- **Cost (egress; R-FRIENDS-HUB-LIVE-01, 2026-10-30).** Nothing periodic. A status change goes to the friends hub once
  the screen has settled for 1.5 s (rapid hops send once, a flip straight back sends nothing; at most every 5 s); only
  the coarse activity sends: Health, Armor, tier and place ride along, and a lobby End Turn never sends one of its own.
  Requests and invites arrive live: the sender's game tells your hub, and your game reads your inbox once. The inbox is
  also read when you sign in and when the hub reconnects; the friends list is read while a friends surface is open,
  every 60 s, never while hidden. The hub writes the stored presence row (a change, else every 2.5 minutes while a game
  is open, Offline at the close). A typical 35-minute session measured 1 Supabase call (46 before, the 60 s beat).
  No Realtime subscription.

## Health & economy

- **Health** is the hero's life total. All heroes start with **30 Health**, plus per-hero **Armor**
  (8–19 today) that sits on top and takes loss damage first (no regen). Health 0 = run over.
  *(Called "Resolve" until 2026-08-17. The rename is DISPLAY-ONLY — the state field, its types and the
  saved-run format are still `resolve` / `maxResolve` / `startingResolve`, so code and saves read one name
  and players read the other.)*
- **Loss damage** is capped per round, the cap widening as the run escalates: **5** (rounds 1–3),
  **10** (4–7), **15** (8–11), **20** (12–14), then **uncapped from round 15 on** (owner ask 2026-10-02;
  it was 20 through round 15 before). The lobby applies the same cap (`roundLossCap`, which falls back to
  `lossDamageCap` when a mode sets no table of its own) — so a lobby that runs long is uncapped for every
  round from 15 on, not just a "finale". The lobby rail prints the cap above its top edge, next to the round.
- **The cap lifts early, per mode** (owner 2026-12-01, R-LOSS-CAP-LIFT-01: *"uncap damage in top 4 now. for duos, it is
  uncapped at top 2 teams. for versus modes, uncap at round 12 for now."*). On top of the table above, a round is uncapped:
  in a **solo lobby** (ranked, unrated, Practice, tutorial tables) once **4 or fewer seats are alive** going into it (the
  top 4); in **Ranked Duos** once **2 or fewer teams** are alive; in the **Versus modes** (1v1, group, Versus Duos) from
  **round 12**. The Gauntlet keeps its own table. One function decides it for the sim, the Versus resolvers and the HUD
  (`packages/sim/src/lossCap.ts`: `CAP_LIFT`, `capLifted`, read through `roundLossCap` / `versusRoundCap`).
- **The lobby rail, docked** (owner 2026-10-31, R-RAIL-DOCKED-01): in a lobby game the rail is a stack of slices against the
  board's right side. A round slice tied into the Refresh button shows the round and the max damage; below it, one slice
  per seat (all the same height, in standing order) runs down to the Gold coin's foot. The Refresh button, the End Turn
  gem and the Gold coin cut clean shapes out of the slices beside them. Each slice is filled with the hero art (owner pick
  2026-10-31, "Full art": no name on the slice; the hover card names the player) and a Health bar (red Health, a steel-blue Armor chunk, out of the seat's max Health). Your slice is
  edged in gold; your next opponent's is red, glowing, with a white VS badge. A knocked-out seat keeps its slice, greyed
  with a skull, so the stack never moves. Hovering a slice opens a compact scout card (name, Health and Armor, shop tier,
  Gilded made, top tribe, runes, last three fights). Where the rail cannot dock (a board without its HUD) it is the
  Gem rail.
  **Every mode** (owner 2026-10-31: "move all modes to this rail type. 1v1, even 3 and 4 player group games";
  R-RAIL-DOCKED-ALLMODES-01): Versus 1v1 (two slices), Group (3-4), Versus Duos and Ranked Duos dock too. A Duos table is
  laid out in teams: each pair side by side with a wider gap between teams, a plate round each pair (a gold bracket for
  yours, red for the next foe's), the team's shared Health bar once on the pair's last slice, the teammate's slice in pale
  gold (a click opens their board; passing stays a drag onto the teammate portrait), and in Ranked Duos each team's name in
  the gap above it. Each other Versus player's state shows on their slice as a small pill: Locked in (the shop), Ready
  (after the fight), Away, Disconnected. The Versus hover card adds the hero's name. Slices never grow past the max slice
  height, so a 1v1 or a small group is a short stack under the round slice. The rail sits under the board's HUD, so their tooltips draw over it, and only the
  slices take the pointer (R-RAIL-DOCKED-CLICKTHROUGH-01). Presentation only.
- **Tribe flags** (owner ask 2026-12-30, R-TRIBE-FLAGS-01): one small banner for each tribe of the game hangs in the top right
  corner, above Refresh and the round. Hover names the tribe, a press opens the quick Compendium on it. They leave in combat with
  the player list. Not in the Tutorial or on phones. Presentation only.
- **Shop keys** (owner ask 2026-12-16, R-SHOP-KEYS-01): **R** refreshes the Shop and **T** upgrades it, both rebindable in
  Settings. A key press is a press of that button: same cost and cooldown, and nothing when the button cannot be clicked.
- **Guides** (owner ask 2026-10-09; moved 2026-10-31, R-GUIDES-CORNER-01: "the guides button likely needs a new home
  entirely, like in the bottom right and have it expand upwards"): a **Guides** square in the bottom-right cluster
  (stacked just above the Settings gear, beside the Compendium), or the **G** key (rebindable, R-GUIDES-KEY-01; not while
  typing), opens the Guides overlay, and a second press, **G**, Escape, its X or a press outside closes it; the rail itself
  always shows the table (no Guides tab on it any more). Since 2026-11-27 the overlay wears the quick Compendium's look
  (R-GUIDES-QUICKLOOK-01: the game dims, the place opens dark along the right, "Guides" in light with its count, the line,
  the X; it fades away on close). The list scrolls inside with the
  game's scrollbar. Every Versus mode, a 1v1 included, uses the same corner (R-RAIL-DOCKED-ALLMODES-01). The panel holds short
  BUILD GUIDES (data in `packages/ui/src/guides/guides.ts`, one per build line). Only guides for the run's
  pinned set and for tribes in this lobby show; neutral guides always show. The guides hang down the right edge as the
  overlay's tabs (art, name, tribes; Team Ascent's, then Your guides, then Bookmarked); the page beside them is the picked
  guide in full: tagline, write-up with hoverable card names, then its **Core** and **Enablers** as the Compendium's own
  card cells. The first guide is open at once, the pick is kept for the game, Up and Down walk them; there is no Simple /
  Detailed view any more (R-GUIDES-QUICKLOOK-01). Gone in combat (the button goes quiet, the overlay is not drawn), back after it,
  absent in the Tutorial, the Gauntlet (no rail) and God Mode (no rail). Presentation only; no game effect.
- **Gold** ("Embers"): start with **3**, **+1 per wave**, capped at **10**
  (`startEmbers: 3`, `embersPerWave: 1`, `embersCap: 10`).
- **Shop**: minion cost **3**, sell value **1**, refresh (reroll) cost **1**
  (`minionCost`, `sellValue`, `refreshCost`).
- **Board** holds **7** minions; **hand** holds **10** (`boardMax: 7`, `handMax: 10`).
  The hand can go past 10 only at the moment a rune is acquired: while the Runeforge is open it holds **20**
  (`handMaxRuneTurn`), and the cards granted as part of acquiring a rune (the Runeforge pick, or a rune granted by a
  reward, and that rune's own on-acquire reward) may over-cap it so the pickup reward is never lost. Every later rune
  grant, the same turn or any other (End of Turn drips, triggers, combat), respects the 10-card cap
  (R-HAND-RUNE-TURN-01, owner 2026-10-20, narrowed 2026-10-21: *"whole turn shouldnt count, only the moment when rune
  is selected/rewards granted"*). Quest reward cards always over-cap. Cards already over the cap are kept; the cap only
  limits adding.
- **Tiers** run **1–6** (`maxTier: 6`). Tavern-up costs: T2 **5**, T3 **7**, T4 **8**, T5 **11**,
  T6 **10**, and the cost drops by **1** each wave you don't upgrade, down to a floor of 0
  (`upgradeCost`, `upgradeDiscountPerWave`, `upgradeCostFloor`).
- **Enemy curve**: enemy board width grows **+1 every 6 waves**; stats scale by
  `1 + wave × 0.16` (`curve.extraCountPerWaves: 6`, `curve.statScalePerWave: 0.16`).

Source: `packages/sim/src/config.ts`, `packages/sim/src/heroes.ts` (`resolve`/`armor`),
`packages/sim/src/reducer.ts` (`lossDamageCap`).

---

## The loop — shop → board → combat

Each round: shop the tavern (buy/sell/reroll/tier-up), arrange your board and hand, then **Face the
Omen** to fight the served opponent. Combat is a **pure, deterministic simulation** (`simulate`) that
returns an event log; the UI only replays it and never computes outcomes. Shop phase effects
(Shouts/Battlecries, buff-on-summon, Consume) bake into stats *before* combat; the simulator runs
combat-time effects (Start of Combat, Echoes/Deathrattles, on-kill, etc.) and emits log events.

**Both sides of a fight follow the same rules, 1:1** (owner ruling 2026-10-13, R-SYMMETRY-01: *"it's imperative that
both sides are equal in what's captured, represented, buffed etc. they should be 1:1 exact"*). Whatever works for your
board works identically for the opponent's: live spell power, auras (the Undead Aura from the first frame), tallies,
per-card stacks, Pack Mentality growth, Blood Trail, quests completing mid-fight, Echo Warden, Herald's
Echo multipliers, bonds, cards gained or buffed in hand (logged for that side), rune and hero triggers, and every
carry-back. Fighting A against B or B against A is the same fight with the sides swapped. The only thing that is not
symmetric is a deterministic tie-break for things that happen to both sides at once (whose Start of Combat resolves
first, a board-wide spray's order, which side's random hand grants draw from the fight's main seed): `firstSide`, the
player by default. A recorded opponent board carries everything its owner's fight read (all its combat mods, its
hero's included, its run-card ids, its first spell of the turn, Spellhide, its pending combat quests). Pre-emptive
Assault is a per-side engine option; recorded boards still never carry it (R-PREEMPTIVE-PLAYER-01).

**A Shout triggered again** (Resonance, Myra, Echoing Roar or an End-of-Turn replay in the Shop; Dawnclaw / Ryme,
a Rally re-fire or an Ancient of Time in combat) resolves the moment it fires, in either phase (R-REALTIME-03). Its
board stats in combat are combat gains that end with the fight (R-REALTIME-04); a Consume it causes waits for the
Shop (R-REALTIME-05). A targeted Shout has no aim when re-fired, so it picks a **random legal target** (never
itself), seeded, like Baby Gastrid and Appetite Agent: Gravetwin a friendly Echo minion, Auric Runemaster a
non-Gilded friendly (a combat Gild lasts that fight), Graverobber any other friendly. No legal target: nothing
happens (R-TARGET-06, owner 2026-09-26).

**Aiming from the hand (owner 2026-11-03; R-TARGET-CANCEL-01, R-TIMER-AIM-01).** A card that needs a target (a Shout, a
Choose One branch, Common Ground's second pick) is not played until the target is picked: it stays in hand, and a minion
only shows in the slot it was dropped on. A click or tap off target, a right-click or Esc sends it back with nothing
played, no counter or trigger moved and no random draw spent. The Shop clock keeps running during an aim (a Discover and
the other overlay decisions still hold it); at 0:00 the aim closes like a cancel.

**The Shard Weaver's Core can never be copied** (owner 2027-01-02, R-CORE-NOCOPY-01), awakened or not, in the Shop or in a fight, by either
side. Aimed copies refuse it, random or highest picks take the next minion, and Rise, Rebirth, Reclaim and Crucible still return the one Core.

**The shop draws from a shared, finite pool, weighted by copies left** (owner ruling 2026-09-10). Every
minion of the run's tribes starts with a fixed number of copies per tier; buying takes one, selling or
discarding returns one. Each roll picks a card with probability proportional to the copies it has left, so
a card down to its last copy is rarer in proportion, and the odds shift gradually as the pool drains rather
than falling off a cliff at zero.

### Equipment (owner rulings 2026-08-28 + 2026-09-11)

**Equipment** is a Shop-phase ability granted by an *Equip* minion (Alchemist Frank → Bloodpot, Titan
Sculptor → Titan Hammer, …) and owned by the **player**, shown in a second slot beside the hero power.
Playing the minion grants it at once, and so does a Swap that puts it on the board (Darah's Swap, Displacement;
owner 2026-11-30, R-EQUIP-SWAP-01: only the Equip fires, never the Shout); selling (or swapping it back out) the minion does **not** revoke it for the rest of the turn; at
every Start of Turn the collection is rebuilt from the surviving board, so keeping it means keeping an Equip
minion alive. Duplicates collapse into one entry; a single Gilded source upgrades the entry for everyone, and every copy adds a
charge (below) and plays the equip effect (owner 2026-12-30, R-FX-EQUIP-COPY-01).

**Rune-owned Equipment (owner batch 2026-10-07).** A rune can grant Equipment too (Dragon's Egg →
Dragon's Egg, Wise Armory → Spell Generator). It arrives the moment the rune is bought, with its own
charge ready, and is held **for the rest of the run**: every Start-of-Turn rebuild re-grants it after the board's
Equipment, with no body behind it. Everything else is unchanged (one own charge a turn, the shared pool, cost
reductions, Amplified). A rune is never gilded, so it is always the plain version; a second copy of the rune
collapses into the one entry. Engine: `RunState.runeEquipment` + `sim/equipment.ts` (`grantRuneEquipment`,
`syncRuneEquipment`), `GrantedEquipment.sourceKind: 'rune'` (R-RUNE-EQUIP-01).

**What an Equipment aims at (Cascades, 2026-11-29).** `EquipmentDefinition.targetMode` is one of three:
`none` (fires on the press), `friendly` (arm, then pick a minion on your board) and `shop` (arm, then pick a
**minion in the Shop row**, never a spell or a Ruby offer: Fine Dining's Napkin). A `friendly` Equipment may also
name a `targetTribe` (Jargus's Soul Jar takes a friendly **Demon** only). An illegal or missing pick is no
activation at all: no Gold, no charge. The reducer enforces it and the aim lights up exactly the legal picks
(`equipmentAimLegal`, `sim/cascadesDemonsDragons.ts`). A fire with nothing aimed (the second trigger of an
Amplified use once the meal is gone, a Dismantling or Counterrotation re-fire) picks a random legal target.

**Charges (2026-09-11):**
- **Every Equipment has its OWN charge, once per turn.** Holding Bloodpot and Titan Hammer, you may activate
  each once per turn. Own charges reset at Start of Turn; nothing carries across turns.
- **Every copy adds a charge (owner 2026-12-15, R-EQUIP-COPIES-01).** Playing an Equip minion whose Equipment you
  already hold adds 1 own charge to it at once: two Alchemist Franks = 2 Bloodpot charges, and a Gilded Frank played
  after them = 3, all Gilded. Selling a copy takes nothing back this turn. At Start of Turn the Equipment has 1 charge
  per copy on your board, so a lone Gilded Frank gives 1. The **Leash** can't pick a minion that granted it, so a
  replayed Houndmaster never pays for itself. Engine: `GrantedEquipment.grants`, `equipmentCapacityOf`.
- **Bonus charges are ONE shared pool.** Jumpstart Jules's Start of Turn grant (gilded = 2; archived 2026-10-22, so
  only old saves still hold it) and any future source add to it; two grants = a pool of 2. Per-turn only — it expires at End of Turn / the next rebuild.
- **The number shown on an Equipment = its own remaining charge + the shared pool.** With one bonus every
  Equipment reads **2**, in **green** (modified above baseline); plain when the pool is 0 (1, or 0 once its
  own charge is spent).
- **The pool is spent FIRST.** With a pool of 1, activating Equipment A spends the pool: every Equipment drops
  from green 2 to plain 1, and A can still be activated once more on its own charge. Only when the pool is 0
  does an activation spend that Equipment's own charge (it then reads 0 and its button disables; the others
  still read 1).
- **More own charges (Cascades, 2026-11-29).** An Equipment's own charges per turn = 1 + 1 per **Tool Belt**
  rune held + **Grand Architect**'s aura while it is on your board (+1, Gilded +2; several Architects do not
  stack). Read live: an Architect played mid-turn adds its charge at once, one that leaves takes its unused charge
  with it. The shared pool and Overcharge's free first activation sit on top, unchanged. One rule:
  `equipmentOwnCapacity`.
- **Cost (one rule, `equipmentCostOf`).** Flat reductions add: base, minus Grand Architect's aura (1, Gilded 2),
  minus **Tune-Up**'s discount on that Equipment's next use, minus Efficient Tooling (2 per copy, first activation
  each turn). Then the "costs 0" rules override (Quick Release, Overcharge's free first activation, Empty Hands,
  the Last Tool). Never below 0. **Tune-Up** gives the selected Equipment all its own charges back.
- Swapping the selected Equipment is **free** (no Gold, no charge). Activation is **atomic** (validate, pay,
  spend, resolve in one action — a cancel costs nothing by construction). Gold cost, temporary cost
  reductions, extra-trigger repeats and Choose One on an Equipment are unaffected by charges.
- **Clock-window Equipment** (Thymepiece, owner rework 2026-10-21: *"Cards sell for +1 Gold for the next 8
  seconds"*; gilded 16 seconds, Amplified doubles either; R-EQUIP-THYME-SELL-01. It replaced the 2026-09-12
  "all cards cost 1 less Gold" discount, which is gone) runs on the **turn clock**, not wall time: the activation
  records the clock's reading, the window is 8 clock-seconds in every mode (Practice's multiplier only stretches
  the real seconds), and it pauses with the clock (Discover / Choose One / hero select; an aim does not hold the clock, R-TIMER-AIM-01). Every card sold
  while it is open (board or hand, and every effect that sells a minion) pays **+1 Gold on top of every other sell
  value**, read at the moment of the sale (`sellValueOf`). The amount never stacks: a re-use only keeps the later
  close. The slot counts it down ("Sell +1 Gold · 6s"), and it ends on its own expiry action, at combat entry, or
  at the turn flip. A Continue whose saved clock is already past the window resumes without it, and an old save
  holding a discount window loads with it dropped; the engine never reads a clock (`RunState.sellBonusWindow`).
- **Amplified is SHELVED (owner 2026-12-10: "drop the amplified effect for now").** Everything that grants it is
  archived: the runes Amplification, Grand Workshop and Empty Hands, and the minions Calibration Master and
  Amplification Agnus. No set offers a way to Amplify. The machinery described below stays in the engine, so a saved
  run that already owns one of them keeps working.
- **Amplified** (owner design 2026-09-16, Set 3 batch 2): a per-Equipment STATE. The rune prints *"Equipment you
  do not use becomes Amplified."* (owner wording 2026-09-18); the glossary pill / Compendium define the state:
  *"An Amplified Equipment will trigger its effect twice for no additional gold."* An Amplified Equipment's next
  activation runs **twice** — the whole activation, extra triggers
  included, so `(1 + extra) × 2` — and the stack is **consumed** by it. One stack per Equipment, never more.
  Written by **Amplification** (Basic 4: at End of Turn every held Equipment you did not activate this
  turn — through the pool or its own charge — gains a stack) and **Grand Workshop** (Epic 6: every
  held Equipment now, and again every Start of Turn). The stack **survives the Start-of-Turn rebuild** for every
  Equipment still held (it is the one piece of Equipment state meant to carry) and is pruned for one whose
  sources all left. Presentation: the Equipment's **charge number turns BLUE** while Amplified (over the pool's
  green), the tooltip says so, and the tally carries `data-fx="equipment-amplified"` as a tooling mark. The
  slot's cue is the owner-approved **"Charged" look** (2026-11-01, replacing the 2026-09-22 `amplified-slot` Pixi
  loop): a soft blue halo breathing round the slot, a thin second ring breathing out of phase, a glint running
  along the frame and a few blue motes drifting up (CSS, opacity / transform only, never over the art). It shows
  only while the SELECTED Equipment will Amplify AND has a charge to spend, in the shop phase, with nothing
  covering the slot (a board-covering overlay, the Compendium, the Inspect view, the bug reporter and the ladder
  pages all hide it) — zero charges means no glow ("if an equipment has 0 charges it should not show the
  animation"), so using the Equipment ends it. When the Amplified activation fires, two soft blue rings leave the
  slot, one per trigger (`amplified-release`). Gold is not a term: a charged Amplified Equipment the player
  cannot afford right now still glows while its button is disabled (open owner question, 2026-09-22).
  Engine: `PlayerEquipmentState.amplified` + `sim/equipment.ts` (`amplifyEquipment` / `amplifyUnactivated` /
  `amplifyAllHeld` / `consumeAmplified`), pinned in `set3RunesTrancheC.test.ts`.

### The Starform — the Celestials' shop token (owner design 2026-09-12; rules v2 2026-09-13)

> **Set 4 since 2026-10-14.** The Celestials, the Starform, their two spells (Star Crash, Black Hole) and their runes
> were authored for Set 3 and MOVED to Set 4 by the owner ("move celestials to set 4 along with their runes etc.
> remove them from set 3"); Set 3 offers none of it. Ids are unchanged (`ce3_*`). The Celestial + Set 3 tribe hybrid
> runes (Soul Script, Star Tap, Gem Star, Festival Circuit) are parked, offered in no set, pending an owner call.
> References below to "Set 3" describe where a rule was first made.

The **Starform** is a **1/1 Celestial token that lives IN THE SHOP** as an ordinary shop offer (normal unit
frame, no rules text — **its printed stats are the counter**). Celestial cards create it, grow it and cash it
in; the shop never rolls it. Engine: `packages/sim/src/starform.ts`; every rule below is pinned in
`starform.test.ts`.

1. **Created into the right-most Shop slot.** With no slot open it **Consumes the right-most Shop minion**
   (that offer leaves; the Starform gains its current buy stats) and takes its slot — a real Shop consume,
   with every latch and watcher a Demon's consume touches (Bottomless Banquet, Open Market, `onConsume`,
   the consume meter). A spell / Ruby in the right-most slot is skipped leftward; a full row with no minion
   at all still gets the token (appended — the one case the row overflows by one, until the next roll).
2. **Only one at a time.** A second create is a no-op (cards that say "give it +2/+2 instead" handle that
   themselves).
3. **It persists through refreshes at the RIGHT-MOST slot** (owner 2026-09-14) — the player may drag it
   anywhere in the row during a turn, but every rebuild (a roll, a Muster, a spell shop, a restock) puts it
   back at the far right, past any spell offers (kept Layaway offers still pull left) — and across turns and
   combat, and under Freeze, until it is consumed, collapsed or destroyed. It takes a slot: a tier's row is one
   draw shorter while it is out. **Creating into a full row is silent on screen**: the eaten right-most
   minion simply leaves and the token takes its slot in place — no pull, no row shift — while the owner's
   `starform-create` cue plays on the token (it plays on every creation, open slot or not). Mechanically the
   meal is still a real Shop consume.
4. **Refresh-time slot buffs land on it ONCE.** Market Tormentor's right-most enchant, Embers'
   doubling, the Display Case's left-most enchant and Veinstorm's per-refresh Ruby stamp each land on a
   Starform the first refresh it sits in the slot and **never again** on later refreshes (they are gated,
   not redirected to the next minion). Right-most buffs from a *play* (a Shout, a hero power) apply as
   normal.
5. **It has a PRICE, and buying it feeds it to your LEFT-MOST Celestial** (owner rules A + B, 2026-09-13).
   It spawns at **6 Gold**; **every refresh — paid or free — knocks 1 off** (floor 0); the reduction
   **survives the turn boundary** (a 3-Gold Starform is 3 Gold next turn); a **new** token (Zenith's
   re-creation included) starts at 6 again. Every regular discount applies exactly as to a minion (Cadence,
   Trade-In, the Friends-and-Family Gift, the free first buy), and the coin always
   shows the charged price. **Buying it = your left-most board Celestial CONSUMES it** for its full stats
   (base 1/1 included) — it leaves through the consume path, so Zenith re-creates and Twin Star hears the
   gain. **With no Celestial on board the Gold is still spent and the token is simply lost** (consumed into
   nothing; Zenith still re-creates). The buy counts as a minion bought (on-buy watchers, buy tallies,
   quest / rune / hero-power counters) but puts nothing in hand and returns nothing to the pool. The old
   0-Gold "dismiss" buy is gone. It is never gilded, never tripled, never held / laid away, never displaced,
   never stolen to hand, never replaced by a Discover. For **everything else it is a regular Shop minion**:
   random-shop picks, Demon consumes (a Demon *can* eat it), "this shop" buffs, hero powers and spells aimed
   at a shop minion.
6. **Every shop buff bakes onto the token.** Direct buffs, permanent shop buffs ("minions in the Shop get
   +X/+X"), *this-turn* shop buffs and consumes all fold into its printed stats as they happen — so a
   refresh that clears a this-turn buff for every other offer leaves the Starform's total intact. It is the
   one offer that keeps them.
7. **Consume = 100% of its stats to one Celestial; Collapse = 50% to 3 UNIQUE random friendly Celestials
   plus the extras** (owner rule D, 2026-09-13; 3 hits since 2026-09-18, was 2), halves rounded **up**, the base 1/1 **included** in what
   transfers. The extras (Fuse Aldrin's passive: +2 per Herald, +4 gilded; plus the run-wide
   `collapseExtraTargets` counter, 0 today and reserved for future cards) are drawn **with replacement** —
   an extra may land on a Celestial that already took a hit, so with two Celestials one can take 3 and the
   other 1. One Celestial: 1 original + every extra on it. None: the token still collapses and the stats go
   nowhere. With no Starform both do nothing. **Under Soul Script** (owner 2026-09-16) your **Undead are
   Collapse receivers beside your Celestials** — originals, extras and the Supernova's "all your Celestials" alike —
   and any Undead whose text Consumes may eat the token (the shared Shop-consume chokepoint takes any eater).
8. Two board-wide watcher moments: **"whenever your Starform gains stats"** (the gain's amount rides along)
   and **"when your Starform leaves the Shop"** (consumed — the buy, a Demon, or a card — or collapsed,
   with its full stats). The Star Destroyer's exit (below) fires **neither**.
9. **STAR DESTROYER** (owner rule C, 2026-09-13): while a Starform exists the player holds the
   `star_destroyer` Equipment — **a standard Equipment in every respect** (the rail, the selector, its own
   once-per-turn charge, the shared bonus pool; gilding does not apply) whose **source is the Starform offer**
   rather than a board minion. It is granted when a token is created, leaves the rail the moment the token is
   gone (any exit), and comes back with the next token. **Using it (0 Gold) is the silent exit**: the token
   leaves the Shop and nothing else happens — no consume, no collapse, no watcher, no gain, not a buy, no
   pull animation, no Zenith re-creation.

**The Starform roster's card-level readings** (owner spec 2026-09-12; `packages/content/src/cards/set4/celestials.ts`,
pinned in `packages/sim/src/set3CelestialRoster.test.ts`):

- **"This shop" +X/+X** (Rocket Power, The Great Attractor's Shout, the Stellar Lens) buffs the **offers standing
  in the row right now** — the owner's "this shop" vocabulary (2026-07-25), not the per-turn channel. The Starform
  keeps it through the next refresh; every other offer loses it. (Wishing Star is a plain adjacent +3/+4 Shout
  since 2026-09-14.)
- **The Great Attractor** (2026-09-14; +3/+2 since the owner balance 2026-10-07) gives **this shop +3/+2** and THEN its Starform eats the **highest current
  buy Health** offer — so the meal carries the buff. **Black Hole** (was Accretion; no Star Crash any more) eats
  **3 random** Shop minions, one real consume each, fewer if the row is short. Ties for "highest" go to the
  **right-most**. With no Starform neither consumes.
- **Rocket Power** (was Shooting Star; no Flurry) counts Shop spells cast this turn (`spellsThisTurn` — a multiplied
  cast counts each time) and is the REPEAT form (R-REPEAT-01): the base **+3/+3** lands once, then once more per
  spell, each tick its own instance on every offer's ledger; the card prints how many times it lands right now,
  *"(×3)"*. **Zenith** counts a spell of **any** kind, Rubies included (the Gravestar Seer ruling).
- **Stardust Peddler** (2026-09-18, 2/5): **every 5 Gold spent** (a per-instance Gold meter while it stands — the
  Coinfire / Billings shape; the remainder carries, a big spend can cross it twice; the step counter shows
  N/5) it **creates** a Starform if you have none, else the token gains **+3/+3** (gilded +6/+6).
- **The Stellar Lens** (2026-09-14) **creates** a Starform if you have none, then gives **this shop +5/+5** (gilded
  +10/+10; +7/+7 and +14/+14 until the owner balance 2026-10-07) — the fresh token is one of the offers that takes it.
- **Star Seed** gives an existing token **+4/+4** (gilded +8/+8).
- **Solburn** (rules v2) **Collapses** the token: 3 unique random friendly Celestials each gain the rounded-up
  half (the Devotee itself is eligible; gilded → each hit gains the full stats); a token with no Celestial at all
  still collapses and the stats go nowhere; no token → nothing happens. Its old Consume is now the token's **buy**.
  **Fuse Aldrin** is a **passive**: while it stands, every Collapse hits **2 additional** random friendly Celestials
  (4 gilded; two Heralds → 4), drawn with replacement. Its text prints the static "2" (owner: "table for now").
- **Lodestar** gives a friendly Celestial its **MAX stats**: current Attack + undamaged max Health (a 10/10 damaged
  to 10/5 then buffed +5/+5 hands over 15/15). Both phases.
- **Twinning** (was Twin Star; Tier 5) mirrors every gain path (a buff, a shop buff, the token's consumes, a Star Crash aimed at the token,
  a slot enchant landing on a roll) — and, when it is the left-most Celestial, receives the token's buy itself.
  **Zenith** rebuilds the token after a **consume or collapse** (the buy, a Demon eating it, a Devotee's Collapse,
  Herald-assisted or not) — never after the Star Destroyer's silent exit — with half its stats rounded up, at the
  fresh 6-Gold price; a full row eats its right-most minion as any create does.
- **Constellation Prime** — "Star Crashes you cast from hand cast an additional time" (from hand only, R-MULT-06) means the **PRIMARY** +5/+7 lands one extra
  time on the chosen Celestial per Prime (two per gilded Prime); the secondary random-friendly half fires **once per
  cast**. A Comet / Nimbus-multiplied cast re-lands the primary on every repeat. Applies to a Star Crash aimed at the
  Starform too.
- **Star Crash may be aimed at the Starform** (a friendly Celestial): the token gains +5/+7 (Twin Star hears it) and
  the secondary half still lands on a random friendly minion on the **board**. Only the tribe's own Celestial-aimed
  spell reaches the token — a plain `friendly` spell keeps its board-only aim (rule 5 stays whole).
- **Roundabout** (Tier 5, 7/5; owner 2026-10-07): **End of Turn: give minions in the shop +6/+7 permanently** (gilded
  +12/+14), the permanent Staff-of-Guel channel (`buffShopPermanent`), so a held Starform banks it too. It no longer
  creates a token. (2026-09-18 to 2026-10-07 it was "End of Turn: create a Starform and give it +10/+10"; before
  that it created at Start of Turn and had the token eat the whole row at End of Turn.)
- **Crash Course** (2026-09-18): the **first Star Crash you cast on it each turn casts an additional time** on it —
  Mirrorwing's shape (a FULL re-cast, scaled by the cast multiplier) gated to the named spell; gilded 2 additional.
  (Until 2026-09-18 it spread the cast to 2 other Celestials instead.)
- **Sugarnova** (2026-09-18, 4/2): **Shout: give your next Shop spell +4/+4** (gilded +8/+8). The bonus is a run
  field: it **survives End Turn → combat → the next shop** if unspent, every Shop spell offer / hand spell prints
  it live in place, and exactly the next Shop-spell cast consumes it (Gifts and Rubies neither read nor spend it).
- **Maestro Lux** (owner 2026-09-24): **Pummel (12): Get a random Celestial. (Once per combat.)** (gilded: 2). The
  pick is the shared combat random-minion grant (the run's pool, at or below the shop tier; All-types cards count),
  flown to hand in the replay and landed at settle. The Starform is a token and is never picked.

The **combat event vocabulary** is a union of **22 distinct event types** in
`packages/core/src/types.ts` (`CombatEvent`): `sc, attack, dmg, shield, shieldUp, poison, reborn,
death, reveal, keyword, keywordLost, venomLost, summon, ascend, buff, improve, rally, maxGold,
toHand, hpGrant, spellProgress, questTrigger`.

---

## Quests — ⚠️ ARCHIVED (owner ruling 2026-08-28)

> **The quest system is OFF. Nothing below happens in the game today.**
>
> Owner ruling, 2026-08-28: *"we have more or less retired quests for now. we can archive that system fully,
> it can be more or less turned off and away from our code for now as we are centering on runes for the
> foreseeable future."*
>
> `QUESTS_ARCHIVED` (`packages/sim/src/config.ts`) short-circuits `questOfferPlan` to `null` before any rule
> below is reached. That function is the ONLY producer of a quest offer — both mint sites (`createRun` for the
> turn-1 hero quest, the turn advance in `reducer.ts` for everything else) go through it — so in every mode,
> on every seed, for every hero: no offer is generated, the quest overlay never opens, `buyQuest` has nothing
> to take, `activeQuests` stays empty and no objective ever advances.
>
> **This is an ARCHIVE, not a deletion.** `QUEST_DEFS` / `QUEST_INDEX`, the objective machinery, the reward
> engine (`applyQuestReward`) and the quest UI are all intact and every quest id still resolves — the
> `ARCHIVED_CARDS` / `ARCHIVED_RUNES` contract. A run or replay recorded before the archive still loads, still
> ticks its quest and still pays it out (`questArchiveSaves.test.ts`). The reward engine in particular MUST
> stay live: every **rune** in the game pays out through it.
>
> **Note the older `CONFIG.questsEnabled` flag is NOT this switch and never could have been** — it gates only
> the universal turn-5/11 offers, and the quest-native heroes were deliberately checked above it. Setting it
> back to `true` no longer reopens anything (`systemToggles.test.ts`).
>
> Fi and Coran, whose whole powers were hero quests, are `wip` — withheld from Play, from Practice and from
> every hero-power Discover pool — pending redesign. Their defs stay in `HEROES` so saves and replays resolve.

The rules the system will have again when it is un-archived, unchanged below:

- Quest turns are **waves 5 and 11** (`questOfferPlan`: `s.wave === 5` / `=== 11`), gated by the
  master switch `CONFIG.questsEnabled`.
- Each quest turn offers **4 quests**: **1 neutral** slot + **3 distinct-tribe** slots, drawn from
  that turn's **tier bucket** (`generateQuestOffer`). Wave 5 draws the "early" bucket (Lesser + most
  Greater quests); wave 11 draws the "late" bucket (Capstones + two promoted Greater neutrals).
- The two main quest turns **guarantee your dominant board tribe** appears in a tribe slot (with a
  chance at a second, once a tribe has ≥2 quests in the bucket).
- Hero exception (stands **on top of** the normal turns and survives `questsEnabled = false`): **Fi** and
  **Coran** open the run on a **turn-1 two-option pick** from their own private **hero quest** lists (reworked
  2026-08-21 — the old turn-4 Errand / turn-10 Pathfinder bonus offers are retired). Every hero quest shares
  one objective: **travel N steps**, where playing a minion, casting a spell or upgrading the Shop is one
  step. Fi's five pay early (12–26 steps); Coran's five pay late and large (28–46). The two three-variant
  families (Opening Act / Resonant Path — a Shout, Echo and Rally spelling each) never offer two variants at
  once, and hero quests never appear in the universal turn-5/11 offers.

Source: `packages/sim/src/quests.ts`; the archive switch, `packages/sim/src/config.ts`.

---

## Henchmen — ⚠️ ARCHIVED (owner ruling 2026-08-28)

A **henchman** was a hero-bound minion, never sold in the Shop, recruitable once per run at a price that fell
every round (win −3, loss −2, floored at 0). Owner triage, 2026-08-28: *"henchmen are not in the game and are
extremely WIP / being removed for now."*

`HENCHMEN_ARCHIVED` gates `henchmanOffer` (`packages/sim/src/state.ts`), the single producer of an offer. With
it null, `buyHenchman` refuses and the StatusBar's henchman chip — which renders only on a non-null offer —
never appears. As with quests this is an archive: the `HENCHMEN` registry, the `HeroDef.henchman` link and the
cost-decay state all stay live and resolvable, so un-archiving restores a correctly-priced offer rather than a
broken one.

Only one henchman was ever authored (a placeholder on Warden), and because Warden is the first and fully
playable hero, that placeholder was reachable in real games until this ruling.

---

## Ancients: one release switch, ON since 2026-11-17 (owner 2026-11-16/17; R-ANCIENTS-RELEASE-01..04)

> Owner, 2026-11-16: "Ancients will go live everywhere, so build the flip to turn them on/off as needed. When on,
> they're live everywhere." Then, the same day: "Ship the ancient switch off. I'll tell you when to turn it on."
> **The switch is ON (owner 2026-11-17: "okay turn on ancients"): every new player run in Sets 2 and 3 has Ancients**, except the tutorial and heroes without pairings (archived). Versus protocol 5 carries it.
> Everything below describes what turning it on does.

- **The loop.** A run with Ancients carries a meter that FILLS: +1 per Shop Refresh (paid or free), +2 per combat
  fought (as the next Shop opens); it awakens at 16 (`ANCIENT_METER_DEFAULTS`). The meter is the bronze plate on
  the board frame beside the hero power, in the Shop and in fights, until an Ancient is picked (R-ANCIENT-PLATE-01). At full, the Shop pauses behind an
  offer of three of the six Ancients (a seeded draw off the run seed + wave, never the run cursor). The pick locks in
  for the run; its effect is the PAIRING for the hero whose power sits in slot 0 (`ANCIENT_PAIRINGS`).
- **The awakening leads the Runeforge** (R-ANCIENT-ORDER-01, owner 2026-11-19). When a fight's points fill the meter
  and the next Shop opens a Runeforge, the Ancient reveal and pick come first and the rune select opens after
  (`ancientLeadsRuneforge`). A quest offer, a hero-power pick or a Discover still goes before the awakening.
- **THE SWITCH** is `ANCIENTS_LIVE` in `packages/sim/src/ancientsRelease.ts`. It ships `false`. Setting it to `true`
  turns Ancients on for every NEW run; the same PR must bump `VERSUS_CF_PROTOCOL` 4 to 5 (a tripwire test fails CI
  otherwise) and the Versus Worker must be deployed for that build.
- **Pinned at creation** (the card-sets rule): the switch is read only when a run is created
  (`releaseAncients`, from `createLobbyRun`, `createVersusRun`, `createGauntletRun` and the generated-seat runs in
  `autoplayRun` / `botSeat`), and the run carries `ancientsEnabled` + its meter. A flip never changes an in-flight,
  saved, restored or replayed run: `deserialize` merges a save over a plain `createRun`, which never reads the switch.
- **When ON, it is live in:** ranked and casual lobby games, Practice (God Mode included), Gauntlet, Versus 1v1 and
  Group, Versus Duos and Ranked Duos, and every generated / bot seat that plays a run (hybrid seats' recordings, live bot seats, the Versus test
  bot), so the table plays the same game. Recorded player seats carry whatever their run had. Practice's authored
  omen bots and Gauntlet's authored foe play no run, so they have no Ancient.
- **Never in:** the Tutorial (its scripted course has no step for the offer, which refuses End Turn); a set without
  Ancients (only Sets 2 and 3 have them, `ancientsSetSupported`); a hero without all six pairings written
  (`heroHasAncientPairings`): only `wip`-archived heroes today. A Scene Builder run on one gets no meter. The Scene Builder ignores the switch and keeps its own toggle.
- **An unpaired hero is ARCHIVED while the switch is on** (owner 2026-11-17, R-ANCIENTS-UNPAIRED-ARCHIVED-01: *"when
  ancients go live, any hero that does not have ancients CANNOT be offered ... should join the archived heroes list
  until re-added. (guardian + runesmith)"*). `isArchivedHero` reads true for a hero without all six pairings
  (`heroArchivedByAncients`), so it follows every archived-hero rule (R-HERO-01, below): no hero select in any mode
  (Play, Ranked, Practice, Gauntlet, Versus 1v1 / Group / Duos / Ranked Duos), no generated / bot seat or Practice bot
  portrait, no synthesized pool board, no Mimic / Void / Power Shifter Discover, hidden from the Compendium Heroes tab;
  the Scene Builder still lists it in its archived block. **A recorded seat of such a hero is still served** (as for
  every archived hero: stored references resolve, the board is played as recorded). There is no list: writing all six
  pairings re-adds the hero. The gate ignores the card set. With the switch off it does nothing.
- **Bots answer the awakening** (R-ANCIENTS-RELEASE-02): `autoplayRun`'s modal ladder, the greedy bot and the
  production bot (`pickAncient` is a mandatory, revealing decision) and the Versus timeout / test bot all pick. The
  recorder and the greedy bot take the offer's first option, which is itself a seeded draw.
- **The foe's Ancient is visible** (R-ANCIENTS-RELEASE-03): a captured board carries `BoardSnapshot.ancient` (id, the
  pairing's hero, the wave). The foe's hero-power tip in combat and the rail's scout card print the Ancient's name and
  its pairing text under the base power. An older board with no field shows the base power only.
- **Recorded** (R-ANCIENTS-RELEASE-04): match details (`MatchSeat.ancient`, every seat) and run telemetry
  (`RunTelemetry.ancients` / `.ancient`, also inside `derived`) carry the pick, so the Balance Report can split by
  Ancient. Both are additive jsonb; no SQL.
- **Versus Worker:** turning Ancients on is a fight-rules change with no content change, so the flip bumps
  `VERSUS_CF_PROTOCOL` to 5 (R-VERSUS-WORKER-RULES-01): a v4 client (no meter) can never share a room with a v5 one.
  `packages/ui/src/versus/ancientsReleaseProtocol.test.ts` enforces it. While off, the protocol stays 4 (4 since R-DUOS-PASS-WAITS-01).

### The six heroes of 2026-12-29 and their Ancients

> Owner, 2026-12-29: "bake these then build the heroes that have 6/6". Card texts below; the exact cases are in the rules named beside each hero.

**Fibbsy** (R-ANCFIBBSY-01..06)
- Death: Avenge (3): get 2 Rubies.
- Fortune: Ruby Wealth costs 0 Gold.
- War: Every 3 attacks by your minions, cast a Ruby on the attacker. It is permanent.
- Genesis: Ruby Wealth gets you 1 Special Ruby and 1 Ruby instead of 2 Rubies.
- Time: End of Turn: cast a Ruby on each of your minions.
- Bonds: Rubies you cast on a minion also cast on a minion next to it.

**Tiff** (R-ANCTIFF-01..06)
- Death: Avenge (4): get a random Dragon.
- Fortune: Dragon Tamer starts at 2 Gold instead of 5.
- War: Start of Combat: give your Dragons +3/+3 for each Dragon you have played this game.
- Genesis: Dragon Tamer also gets you a plain copy of a Dragon you did not pick. It is locked for 1 turn.
- Time: Dragon Tamer becomes passive. Start of Turn: Discover a Dragon from your Shop tier.
- Bonds: When you play a Dragon, give your other Dragons +2/+2.

**Runesmith** (R-ANCRUNESMITH-01..06)
- Death: Start of Combat: trigger your left-most Echo. With 3 runes, trigger it twice.
- Fortune: End of Turn: gain 1 Gold next turn for each rune you own.
- War: Start of Combat: give your minions +4/+4 for each rune you own.
- Genesis: When you get your third rune, Discover a Gilded minion.
- Time: Start of Turn: get a random Shop spell for each rune you own.
- Bonds: When you play a minion, give your other minions of its type +1/+1 for each rune you own.

**Guardian** (R-ANCGUARDIAN-01..06)
- Death: Avenge (3): give a random friendly minion Ward.
- Fortune: Each turn, buy 1 minion for 1 Gold for each rune you own.
- War: Start of Combat: give your left-most minion Taunt and +10/+10 for each rune you own.
- Genesis: Discover a Tier 7 minion. It unlocks when you buy an Epic rune.
- Time: Start of Turn: gain 2 free Refreshes for each rune you own.
- Bonds: End of Turn: give a minion of each type +3/+3 for each rune you own.

**Harlan** (R-ANCHARLAN-01..06)
- Death: Avenge (5): Buyout costs 1 Gold less.
- Fortune: Buyout starts at 8 Gold instead of 11.
- War: When you use Buyout, give your minions +2/+2 for each card you take.
- Genesis: Buyout also gets you a plain copy of the highest tier minion it takes.
- Time: End of Turn: take the highest tier minion in the Shop for free.
- Bonds: After a Buyout, the new Shop is filled with your most common type.

**Odelle** (R-ANCODELLE-01..06)
- Death: If the minion you play in the middle has an Echo, trigger it.
- Fortune: Each Exhibition also gives you 1 Gold. Up to 3 each turn.
- War: The minion you play in the middle also gains Ward.
- Genesis: Your first Exhibition each turn also gets you a random minion of a type you do not control.
- Time: End of Turn: trigger Exhibition for each minion that sits between two others of three different types.
- Bonds: Exhibition hits all your minions.

## Heroes: Tobin Tallow and Pip (owner 2026-12-25, R-HERO-TOBIN-01, R-ANCTOBIN-01)

**Tobin** (21 Armor) starts the game with **Pip** in hand: a 1/1 neutral minion that is in no pool and can be sold. Pip has
the **Quest** keyword, but each copy rolls its goal and its reward at random. A complete Quest is replaced at the next Start
of Turn by a different goal and a different reward; an open one keeps its count. Gilded doubles the reward, not the goal.

**Tagalong** (1 Gold, once per turn) gives Pip a new Quest, counted from 0, on your board or in your hand. It is refused, at
no cost, with no Pip or when Pip's Quest is complete. Mimic, Void and Power Shifter cannot find it.

His **Ancients** are Quests of the hero's own, counted from the pick: Death (buy 9 cards), Fortune (cast 6 Shop spells, in
the Shop or in combat), War (attack 10 times), Genesis (play 12 minions), Time (buy 5 minions, repeats), Bonds (play a
minion of 5 different types).

## Heroes: Rossler, a turn-4 Choose One (owner 2026-12-03, R-HERO-ROSSLER-01..04, R-ANCROSSLER-01..06)

**Rossler** (22 Armor, raised from 16 on 2026-12-07) wields **The Light** (renamed 2026-12-03 from "Handsome, Intelligent and Charming"), a passive. Turns 1 to 3 it does
nothing and counts down. At the Start of turn 4 a **Choose One** offers two of three faces, drawn with the run's seeded RNG,
and the pick is kept for the rest of the game (it rides the hero-power Discover, so it is modal like Mimic's pick):

- **Handsome**: Avenge (3), fully heal every damaged friendly minion, at most twice per combat (a Rune of Fury repeat spends
  a charge too). Combat only. Each fire is one beat with its own restoration effect on every healed ally.
- **Intelligent**: End of Turn, a copy of the last Shop spell cast this turn (never a Ruby, Gift or Clue). Repeated by every
  End-of-Turn multiplier.
- **Charming**: Start of Combat, two friendly minions without Ward gain Ward (fewer if fewer are open). Combat Prowess
  replays it in the Shop.

His power is out of Mimic, Void and Power Shifter. The power wears his default art until the pick, then the picked face's
art everywhere (foes, scouting, spectating and replays read it off the board snapshot). His Ancients: Death (an enemy death
gives its Attack to a random friendly minion, twice per combat), Fortune (the first minion bought each turn also gives a
Shop spell of its Tier), War (Start of Combat, the left-most minion is Immune while attacking for its first two attacks),
Genesis (End of Turn, an exact copy of the highest Health Shop minion), Time (End of Turn effects trigger once more, ADDED
to Chronos: 2 + 1 = 3) and Bonds (Start of Combat, destroy the lowest Health minion and give its stats to two others; a
lone minion is spared).

## Heroes: archived (owner ruling 2026-09-24, R-HERO-01)

> *"Archive these heroes. (remove them from all modes but keep them in the game. they should only show in scene
> builder)"*

An **archived** hero (`HeroDef.wip`, tested by `isArchivedHero`) is offered nowhere a new run gets a hero: not
the Play picker, not Practice, not a generated rival seat or a Practice bot portrait, not a synthesized pool
board, not the Compendium Heroes tab, and not the Mimic / Void / Power Shifter power Discovers. Its def stays in
`HEROES`, so every stored reference (saved runs, replays, a real player's recorded snapshot seat, baked pool
boards, Career history, leaderboards) still resolves its name, portrait and power. The **Scene Builder** lists
every hero, archived ones marked "(archived)".

Archived today: Fi, Coran (2026-08-28), Void (2026-09-16), and what is left of the 2026-09-24 batch: Aevor,
Devourer, Jensen, Sable, Yirin. (Djinni, Chronos, Chaos and the
tutorial-only Aster carry the same flag.) Re-enabled since: Runesmith and Guardian (2026-10-01), Rayse
(2026-10-02), Pete, Foreman Flint, Emissary, Underdweller, Membrance and Gorun (2026-10-15: *"re-enable gorun,
foreman flint, underdweller, pete, and membrance"*, *"re-enable emissary as well"*), Cindara (2026-12-05, with
her six Ancients: R-ANC-CINDARA-01), and Fibbsy, Harlan, Odelle and Tiff (2026-12-29, with six Ancients each; Runesmith
and Guardian got theirs the same day, which brings them back while Ancients are on).

**Heroes tied to a type** (`HeroDef.tribes`, R-HERO-TRIBE-01, owner 2026-12-29: *"tribe specific heroes and can only be
offered in locations with those tribes active"*): Foreman Flint needs Dwarves, Tiff needs Dragons, Fibbsy needs Kobolds.

## Hero select: one re-roll (owner 2026-10-15, R-HERO-REROLL-01)

> *"add a feature to the hero select that allows a player to re-roll a single hero option once to get a new one in its
> place"*

- **One re-roll per hero select, any slot.** Every offered hero wears a small re-roll button (the Runeforge re-roll's
  plate, round, with the refresh glyph). Pressing one swaps THAT hero for a new one: the old portrait dissolves, the
  new one coalesces in. Then every re-roll button is gone.
- **The new hero comes from the same pool the offer did**, never one already on offer and never the one just
  re-rolled away. Ranked: `playableHeroes` for the run's tribes (the tribe gate holds: no Foreman Flint without
  Dwarves).
- **Seeded, recorded.** The draw is the pending run seed plus `"hero-reroll"` (and the slot), never `Math.random`
  (`packages/sim/src/heroReroll.ts`). The run records it as `RunState.heroReroll` `{ slot, from, to }`, and the v2 replay
  header carries it. Telemetry's `heroOffer` is the FINAL three (what the player picked from).
- **Ranked entry:** the entry stores the re-rolled heroes and the spent re-roll, so closing the game on hero select
  reopens the same (re-rolled) heroes with no re-roll left.
- **Versus:** the server draws (`versus_reroll_hero`, `supabase/migrations/2026-10-15-versus-hero-reroll.sql`): one
  slot, once per player per match, before the pick and the 20 s deadline (the clock keeps running), from the match seed
  over the client's eligible list. It lives in the seat's private row, so the opponent never sees it. A timeout
  auto-pick picks from the current three. A server that refuses (or lacks the RPC: `not_deployed`) hides the
  buttons for that match.
- **Practice and Gauntlet** show their whole pool (or Practice Beginner's three starters, which ARE its pool), so there
  is nothing new to draw and no button. **The Tutorial** has no hero select (its hero is authored).

## Runes (the Runeforge)

**Rune names are bare** (owner ruling 2026-10-22, R-RUNE-NAME-01): a rune shows just its name, with no
"Rune of" / "Rune of the" prefix (Borrowed Flame, War Council, Anvil, Unity), on every surface. Rune ids are
unchanged. The three Menagerie twins share one name; they live in different sets, so no run sees two.

Runes are run-long permanent buffs bought at a **Runeforge** (never in the regular shop / Discover /
quest pool). Every hero visits the forge; some visit it more. Current rules (rewritten 2026-09-23 from the
code — `advanceCombat`, `openNextStartOfTurnModal`, `runeforgePool`, `drawRuneOffer` in
`packages/sim/src/reducer.ts`):

**A visit.** The forge opens at the START of a turn, behind any quest offer and hero-power pick and ahead of
any queued Discover (`openNextStartOfTurnModal`: power pick → Epic forge(s) → Basic forge → Discovers). It
offers **4 runes** (`RUNEFORGE_OFFER`; the tutorial's scripted forges offer 3), you buy **ONE** for its Gold
cost, and the forge closes. The player cannot skip or leave it (R-RUNE-34, owner 2026-09-29); the engine's
`skipRuneforge` action exists only for bots, fixtures and replays. There are two forges with two pools: the **Basic forge** stocks `RUNES`,
the **Epic forge** stocks `EPIC_RUNES` — pool membership is array membership, `epic: true` is only the
card's kicker.

**The schedule** (`CONFIG.runeforgeEnabled`, the set-2 default):
- **Every hero**: a Basic forge on **turn 6** and an Epic forge on **turn 9**.
- **Runesmith** (Forgemaster): an extra Basic forge on **turn 5**, one turn ahead of the universal one.
  No Ancient adds a Runeforge visit (R-ANCRUNESMITH-07, owner 2026-12-29).
- **Guardian** (Runeguard): an extra Epic forge on **turn 8**, booked at run creation (`epicForgeWave`).
- **The hero's forge rune belongs to the power** (owner ruling 2026-10-26, R-HERO-GRANT-RELEASE-01): the rune
  bought at Runesmith's / Guardian's own forge sits in the hero-power slot. If a NEW power later replaces the
  hero's (Power Shifter, a Mimic / Void pick), that rune leaves the slot and **stops working** (Shop, End of Turn
  and combat); what it already delivered stays. Runes bought at any other forge, including another copy of the
  same rune, are unaffected, and a forge visited after the swap is an ordinary forge. Same release for Fi /
  Coran's hero quest, which leaves the slot and keeps running as an ordinary quest.
- **Epic Forge** (Basic 2): books an extra Epic forge for **turn 8** (next turn, if 8 has
  passed). A Guardian holding it gets **TWO Epic forges on turn 8**, opened one after the other — the second
  opens the moment the first is bought or skipped, before the turn's Basic forge or Discovers (owner
  2026-09-22: "can we just book 2 runeforges here"). Bookings are COUNTED (`epicForgeCount`,
  `pendingEpicRuneforge` is a count), so two forges booked for one turn are both opened, never dropped and
  never slid to a later turn.
- **Ornate Clock** (Basic 1): pays **2 Gold on resolve** and MOVES the turn-9 Epic forge to
  **next turn** (`epicForgeClaimed` stands the turn-9 visit down). Bought late it still opens next turn.
- A quest reward can also schedule a forge (The Runeforge: a Basic forge next turn with +4 Gold; The Epic
  Runeforge: an Epic forge next turn) — those quests are archived, but the reward path still resolves.
- A forge armed MID-turn (a rune bought, a quest completed) is `deferred` to the next turn's start; it never
  pops on the turn it was earned.

**What a forge can offer** (`runeforgePool`, in order): the forge's pool (Basic / Epic) → a rune that
`requiresDoublePower` only for a hero whose power can double (Empowerment) → the run's PINNED
set (`sets` absent = every set; a scoped rune only where its mechanics exist) → the **tribe gate**: a rune
with a `tribes` list is offered only when **any one** of those tribes is among the run's rolled tribes →
owned runes whose duplicate would only pay the sweetener (or, for the ruled-unique Ornate Clock, nothing)
are never re-offered; stacking runes stay offerable (see *Duplicates* below). Every eligible rune is
weighted **equally**: no rarity tiers, no pity timer.

**"Fits the board" is TRIBE ONLY (owner 2026-12-10: "I wanna remove the mechanic matching piece. It should just have the
tribe based matching").** A rune fits when it is a rune of at least one tribe the player is "in": 2 or more of that tribe
on the board at a Basic forge, 3 or more at an Epic forge. A rune's tribes are its tribe gate plus any tribe word in its
text. The mechanic words (Rally, Echo, Shout, Avenge, Consume, Ruby, Ale, spells, Gold, summon) no longer count, on
the rune or on the board, so a rune of no tribe never fits. A board with no tribe at the threshold gets no guaranteed
slot. Every offered rune that does not fit rolls the pivot discount. The mechanic paragraphs below describe the rule
before this date.

**Second tribe (owner 2026-12-10).** A player in 2 or more tribes rolls **30%** for each of those tribes the offer holds
no rune of. A hit replaces one slot that matches none of the player's tribes with a random rune of that tribe. A slot
that already matches is never replaced. (`SECOND_TRIBE_CHANCE`.)

**"Fits the board", the thresholds** (owner 2026-09-22: "for basic, it should be at least 2 of a tribe type, and for epic
it should be at least 3 of a tribe type. make sure all types count as 1 of everything"). A rune's synergy
tags come from its printed text (`packages/content/src/runeSynergy.ts`: the tribes it names plus the named
mechanics — Rally, Echo, Shout, Avenge, Consume, Ruby, Ale, spells, Gold, summon) PLUS its tribe gate
(`tribes`, via `runeFitTags` in the reducer), so a gated rune that never prints the tribe word (Baal,
Chimerus, Whelps) is still that tribe's rune (2026-10-08). The board's tags come from
its cards (`boardSynergyTags`):
- A **tribe** tag needs at least **2** minions of that tribe on the board at a **Basic** forge and at
  least **3** at an **Epic** forge (`BASIC_FORGE_TRIBE_FIT` / `EPIC_FORGE_TRIBE_FIT`). Only the **7 board
  slots** count — the hand is uncommitted and the forge opens at the start of a turn, when the board is what
  just fought. An **All-types** minion (`universalTribe`, or the per-instance `allTribes` flag) counts as
  **one of every tribe**; a **dual-tribe** minion counts once for each of its tribes (via the shared
  `isTribe` helper).
- A **mechanic** tag is a PRESENCE tag: one card carrying the mechanic is enough (the owner's threshold
  rule speaks of "a tribe type"; a mechanic threshold would be a separate ruling).
- Set 3's Spirit / Celestial / Starform / Reveler words are NOT yet in the keyword list — deferred until
  Set 3 is live (roadmap).

**The guarantee and the pivot discount** (`drawRuneOffer`, owner ask 2026-07-31): if an offer's 4 draws
contain nothing that follows the board but a following rune exists in the pool, one seeded slot is swapped
for one that does. **Tribe first** (owner 2026-10-08: "he should have at least 1 rune that is tribe aligned
here"): when the board holds a tribe at the threshold, the guaranteed slot must be a rune of one of those
tribes; a rune that only shares a mechanic tag (a Demon rune that says "summon") no longer satisfies it. A
board with no tribe at the threshold keeps the mechanic guarantee. Every offered rune that does NOT follow the board rolls a **40%** chance of a **pivot
discount**: **1–2 Gold** at a Basic forge, **2–4 Gold** at an Epic forge — a nudge toward changing
direction, never a tax on staying the course. A rune that fits the board never carries one.

**The hero discount** (owner 2026-08-17; the every-forge reach confirmed 2026-09-22): **Runesmith** and
**Guardian** have EVERY forge they visit discounted on every slot (same spans as the pivot), whichever route
opened it — their own power's forge, the universal turn-6 / turn-9 visits, a rune-booked forge. A slot that
already earned a pivot discount keeps it (the pivot can be larger).

**Re-roll**: ONE, **free**, **per game** (`runeforgeRerollUsed`, shared between the Basic and Epic forges).
It redraws the offer preferring runes not among the 4 just shown, falling back to them only when the pool is
too small; the pivot / hero discounts are re-rolled with it. (The tutorial's scripted forge re-roll serves the
same authored runes — known, ruled fine.)

**Determinism**: every offer is drawn from `mixSeed(seed, wave, TAG.QUEST, route)` — the run seed and the
turn, salted per route (Runesmith's forge, the re-roll, the Epic forge, a scheduled Basic forge), and a
SECOND Epic forge on the same turn adds its index — so a replay reproduces every offer, every discount and
both turn-8 forges.

Each rune's effect reuses the quest `QuestReward` application engine — it just takes effect with no
objective. Duplication copies the FIRST Epic rune forged after it and is spent on that buy.

**Set scoping (`sets`) is MECHANICAL COMPATIBILITY, not set of origin.** A rune with no `sets` is offered in
every set; a scoped rune is offered only where its mechanics exist. Since the **Set 3 rune roster handoff
(2026-09-14)** set 3 draws **115 Basic / 97 Epic** from carryovers: the 85 + 64 unscoped baseline plus 63
carryovers (30 Basic + 33 Epic) from sets 1/2 — the Ruby, Ale, Dwarf, Kobold, Undead and Shop-consume packages —
each of which KEPT its original scope (set 1 = 105/90 and set 2 = 135/126 are unchanged). (98 Epic at the
handoff; Frontline Glory was dropped from set 3 by the owner on 2026-09-16 and is a set-1 rune again.) Attachment, Mech, Fodder and
absent-tribe packages stay off set 3. (Night Market and Baal were once deliberate off-tribe
bridges; both left set 3 in the 2026-09-24 cut below.) The rolled-tribe gate still applies on top:
a "your Dwarves" rune reaches a set-3 run only when Dwarf rolled.

**The Set 3 rune cut (owner 2026-09-24).** 54 runes were cut from set 3 ONLY — each keeps every other set it was in
(an unscoped rune became `sets: ['set1', 'set2']`), stays in `RUNES` / `EPIC_RUNES` and resolves through
`RUNE_INDEX`, so saves and replays that own one keep working. Two lists: 20 runes the owner named (Kobold, Dwarf,
Undead, Spirit and Aftershocks), and all 34 runes whose `tribes` gate names only tribes set 3 does not field
(Dragon, Beast, Demon/Imp, Mech). Grave Orbit and Full Hand were set-3-only, so they are
now `sets: []` — and the owner then ARCHIVED both the same day ("remove them"; `ARCHIVED_RUNES`, still resolvable
by id). Set 3's static pool is now **120 Basic / 107 Epic** (both counts
include the set-3 originals). Full list: `docs/devlog/2026-09-24-set3-rune-cuts.md`; pinned by
`packages/sim/src/set3RuneCuts.test.ts`.

**The Set 3 rune list (owner 2026-09-25) supersedes the counts above.** The owner's list IS Set 3's Runeforge:
**163 runes, 84 Basic / 79 Epic**. Every rune
it names is in set 3; every other rune left set 3 only, keeping its other sets (an unscoped rune became
`sets: ['set1', 'set2']`), never archived. Three set-3-only runes the list does not name (Charted Skies, the Festival
Circuit, the Open Constellation) are now `sets: []`, offered in no set, pending an owner ruling. Full tables:
`docs/devlog/2026-09-25-set3-rune-list.md`; the exact ids are pinned by `packages/sim/src/set3RuneList.test.ts`.

**The list's grouping IS each rune's tribe and rarity (owner 2026-09-25, R-RUNE-22).** A rune listed under a tribe
carries that tribe gate (offered only when the tribe is in the run, in every set), a rune listed under Neutral carries
none, and a rune listed Basic / Epic lives in that pool. This overrides the "text names a tribe" derivation where they
differ: **Seller's Market** is Dwarf, **Spearline** Undead, and **Dream Mirror**, **Open Hand**, **Waking Reserve** and
**Waking Dreams** Spirit, though none names its tribe; **Lazarus** is Neutral, though it grants an Undead body; **Soul
Script** keeps both Undead and Celestial (parked, offered in no set, since the 2026-10-14 Celestial swap). **Engraving Gems** moved Epic → Basic (cost 2, unchanged), taking set 3 to
84 Basic / 79 Epic. Every Set 3 rune's tribe and rarity is pinned against the list in `set3RuneList.test.ts`; the
exceptions to the text rule are listed in `tribeGate.test.ts`.

**Set 3 rune batch 3 (owner 2026-09-25)** adds 11 Set-3-only runes to that list (**174 runes, 91 Basic / 83 Epic**):
Kobold Basics Gemmed Decisions, Echoing Kobolds, the Red Storm, Rubywire, Choices and Combatative Rubies; the Undead
Basic Body Counting; Kobold Epics Storming Veins, Sold Choices, Aggressive Golems and Ruptured Rubies. Rules worth
knowing: Echoing Kobolds and Aggressive Golems are aura-style GRAFTS (every Kobold / Gemheart Golem now and later, combat
summons included; a Gilded Kobold still gets one Ruby); Rubywire's "Shop Spell" is R-SHOPSPELL-01's (Ales, Tower Shields and Clues count; Rubies /
Gifts / tokens do not) in every phase; Choices is a per-turn Choose-Both charge (the Prismatic Pick mechanism); Sold
Choices repeats the branch recorded at play (`chosenOption`, or both via `chosenBoth`) and does nothing for a body that
never chose; Combatative Rubies (every 3rd friendly attack) and Body Counting (every 6th friendly death since 2026-09-27, Shop deaths
included, sales not) are RUNNING meters carried across fights; Storming Veins adds 2 casts from hand only (R-MULT-06);
Ruptured Rubies hops every combat Ruby twice (stats only), the Shop unaffected. Oracle R-RUNE-23..33; details in
`docs/devlog/2026-09-25-set3-runes-batch3.md`.

**Set 3 rune design pass, tranche 0 (owner 2026-09-27)** supersedes the count above: **169 runes, 87 Basic / 82 Epic**.
- *Cut from Set 3 only (10):* Rubywire, Living Magic, Recurrence, the Astral Draft, Refrain, the Hunting Bell, Sylus,
  the Pair, Quick Release, Grave Refreshment. Each keeps its other sets and is never archived; the three that were
  Set-3-only (Rubywire, the Astral Draft, Quick Release) are now `sets: []`. The Golden Splinter and the Deep Feast stay.
- *Restored to Set 3 (5):* the Open Constellation, the Festival Circuit (the first **hybrid**: gated Spirit + Celestial),
  the Five Banners, the Strange Caravan, the Wishbone.
- *Re-tagged (5):* Living Treasure is Kobold; Rising Echoes, the Crowded Crypt and Overflow are Undead; Dreamed Graves
  is Spirit. A tribe gate applies in every set, so Overflow and Rising Echoes are no longer offered in Set 2 (it fields
  no Undead).
- *Repriced:* Spearline 7 -> 6, Bartering 6 -> 4, the Spirit Crown 6 -> 4, Eventide 4 -> 3, the First Round 4 -> 5, the
  Long Shift 2 -> 3; Body Counting now pays every **6th** friendly death (was 8th). Costs are global, so Bartering, the
  First Round and the Long Shift change in Set 2 too.
- *Renamed / reworded:* Grand Procession is now **Second Showing** (id unchanged); the War
  Drum reads "The first Shout you trigger each turn triggers 2 more times." (behaviour unchanged).

Oracle R-SET3RUNE-01..05; details in `docs/devlog/2026-09-27-set3-runes-t0.md`; ids pinned in `set3RuneList.test.ts`.

**Design pass tranche 1: Undead (owner 2026-09-27)** adds 8 Set-3-only Undead runes (**177 runes, 92 Basic / 85
Epic**). Basic: the Lantern Keeper (a Lantern of Souls now and every 2 turns), the Wake (a friendly Undead Echo
trigger gives the Undead Aura +1 Attack), the Second Wind (a risen minion gains +2/+2 permanently), the Soul Toll
(Avenge (4): the Undead Aura +1 Attack; built instead of the Unquiet), the Gravedigger (a friendly Shop destroy gives
your Undead +2/+2). Epic: the Soul Furnace, the Restless (a risen minion triggers its Echo), the Open Grave (the
first friendly Shop destroy each turn gains Rise first). Rules worth knowing:
- *"Give your Undead Aura +N Attack"* raises the Lantern channel: permanent from any phase (R-AURA-02), felt live by
  the living Undead mid-fight.
- *The Soul Furnace's* Health is **ceil(Aura Attack / 2)** per copy, where the Aura Attack is the whole Undead Aura (the
  Lantern channel plus the buy channel). It is kept inside the run's Undead Aura Health, so every fold shows it, and
  it rises the moment the Aura's Attack rises (mid-fight too; that rise is re-derived by the run, never carried back).
- *Rise runes* fire after the minion Rise watchers, Second Wind first; the Restless' Echo is a real Echo trigger
  (multipliers apply, the Wake counts it). The Open Grave skips a body that already has Rise.
Oracle R-SET3RUNE-06..13; details in `docs/devlog/2026-09-27-set3-runes-t1.md`.

**Design pass tranche 2: Celestial (owner 2026-09-27)** adds 8 Set-3-only Celestial runes (**185 runes, 97 Basic / 88
Epic**); there is no Event Horizon, and its Epic slot went to the owner's pick the same day, the **Meteor Storm** (every
Star Crash you cast is cast again on a different friendly Celestial; the extra cast never repeats itself; named Storm
because Meteor Shower is an existing rune). Basic: the Heralding Star (a friendly
Celestial Shout gives your Starform +3/+3), Stellar Echoes (your Celestials have "Echo: give your Starform +2/+2"),
Scattered Light (buying your Starform Collapses it instead), Gravity (each minion your Starform consumes gives your
Celestials +2/+2), the Afterglow (your Starform leaving the Shop gets a Star Crash). Epic: the Starsong (a friendly
Celestial Shout gives your Celestials +2/+2), the Guiding Star (a friendly Celestial Echo casts a Star Crash on a random
friendly Celestial). Rules worth knowing:
- *Starform growth earned in combat* is banked per source and lands on the Starform when the Shop opens (the Starform
  is a Shop token; `playerStarformGain`), after any Shop-only Shout that creates one. No Starform = nothing.
- *Star Crash now resolves in combat* (it used to fizzle): the aimed Celestial and a random living friendly minion
  each take +5/+7 plus spell power plus Falling Embers' bonus.
- *Gravity* counts only the Starform's own consumes, on the board.
Oracle R-SET3RUNE-14..22; details in `docs/devlog/2026-09-27-set3-runes-t2.md`.

**Design pass tranche 3: Spirit + Dwarf (owner 2026-09-27)** adds 7 Set-3-only runes (**192 runes, 102 Basic / 90
Epic**). Spirit Basic: Call and Answer (a friendly Spirit Shout or Rally gives the left-most minion in your hand
+2/+2), the Encore (the first Reveler you sell each turn also pays the left-most minion in your hand), the Overture (a
Crescendo now and every 2 turns), the **Kindred Hand** (the owner's pick replacing the Beckoning: a Spirit played gives
the left-most minion in your hand +1/+1 per Spirit you control; the badge shows the next payout). Dwarf: the Whetstone
(Basic: a Dwarf played gives your other Dwarves +1 Attack), the Anvil (Epic: a friendly Dwarf's Attack gain also gives
that much Health; a Health gain never re-fires it), the Satchel (Epic: a card added to your hand gives your Dwarves
+1/+1; in combat the living Dwarves for that fight, and the card's arrival at settle pays the board as Gangplank's does).
"The left-most minion in your hand" skips spells. Oracle R-SET3RUNE-23..29; details in
`docs/devlog/2026-09-27-set3-runes-t3.md`.

**Design pass tranche 4: hybrids (owner 2026-09-27)** adds 8 Set-3-only runes, each gated to its two tribes (**200
runes, 107 Basic / 93 Epic**; with the restored Festival Circuit and Soul Script, 10 hybrids, one per tribe pair).
Basic: Minted Gems (Kobold + Dwarf: every 8 Gold spent gets a Special Ruby), the Gem Crypt (Kobold + Undead: a friendly
minion that Rises comes back with the Ruby stats it had), the Pallbearer (Undead + Spirit: a friendly Undead death gives
the left-most minion in your hand +2/+2), the Star Tap (Dwarf + Celestial: a Dwarven Ale cast gives your Starform
+3/+3), **Closing Time** (Dwarf + Spirit, the owner's "Last Call", renamed because Set 2's Last Call owns that
name: selling a Reveler gets a Dwarven Ale). Epic: the **Grim Toast** (Dwarf + Undead: your non-Undead Dwarves get the
whole live Undead Aura, Attack and Health, through the same Aura fold; an Undead Dwarf is never paid twice), the Gem Star
(Kobold + Celestial: the first 4 Rubies cast each turn, Shop through that turn's combat, also give your Starform their
stats), the **Keepsake Gem** (Kobold + Spirit, the owner's stronger version: every Ruby cast also lands its stats on the
left-most minion in your hand, as a plain grant that no Ruby trigger hears, so it cannot loop). Oracle
R-SET3RUNE-30..37; details in `docs/devlog/2026-09-27-set3-runes-t4.md`.

**Design pass tranche 5: Menagerie + neutral (owner 2026-09-27)** adds 3 Set-3-only runes (**203 runes, 109 Basic / 94
Epic**): the Set 3 **Menagerie** (Basic 5: a random Kobold, Dwarf, Undead, Spirit and Celestial), the **Heavy Hand**
(Neutral Basic 2: damage your minions deal counts double toward Pummel; the per-combat caps still bind) and **Unity**
(Epic 6: while you control all 5 minion types, your minions count as every type). Unity reads only NATURAL types
(printed tribes, All-types cards), so it cannot hold itself up: lose the last minion of a type and the grant ends at
once, in the Shop and mid-fight. It covers board minions, not the hand. A Unity body counts as Undead, so it takes the
whole Undead Aura as a fold (never baked). Combat tribe checks now also honour a per-instance "every type" mark
(`universalTribe` on the body), which is also what an Anomaly Reactor "All" body always meant. Oracle R-SET3RUNE-38..40;
details in `docs/devlog/2026-09-27-set3-runes-t5.md`.

**Set 3-original runes (batch 2, 2026-09-16).** Set 3 now also has runes of its own — `sets: ['set3']` alone,
no origin scope — starting with tranche A's 24 Spirit / Celestial / Undead runes (11 Basic + 13 Epic, taking the
set-3 static pool to **126 Basic / 111 Epic**), plus the rune-exclusive **Handy Flame** token. The two combat-side
runes of that sheet shipped in tranche D: **Open Hand** (Epic 5 — when you summon a minion from your
hand, another random friendly minion gains its current stats; every landed hand-summon, both phases) and **Waking
Reserve** (Epic 6 — Start of Combat: a copy of your highest-stat hand minion when the board has room;
the hand card is NOT marked, so a Spirit may still summon it later that fight; it IS a hand-summon for Dreamed
Graves / the Open Hand). Both shipped untribed (the text names no tribe) and are Spirit-gated since the owner's
Set 3 rune list (2026-09-25). The tribe
faucets (Basic/Epic Spirits, Celestials, Undead) are capped at the shop tier by the engine, like the
Dwarf/Kobold ones. See `docs/devlog/2026-09-16-set3-runes-tranche-a.md` and `…-tranche-d.md` for the rulings and
interpretations. **Traveling Festival**'s "+2/+2 more" is applied ONCE per Reveler trigger (owner
2026-09-16: *"the 2/2 is 1 time"*) — a second copy pays its Reveler drip again but never raises the extra.

**Set 3-original runes (batch 2, 2026-09-16).** On top of the carryovers, set 3 now draws its OWN runes, scoped
`sets: ['set3']` alone: tranche B ships 8 Basic + 11 Epic Starform / Equipment / Undead runes (see
`docs/devlog/2026-09-16-set3-runes-tranche-b.md` for where each fires). Two engine facts they rest on: a
**grafted Echo** (`grantedEffects` — Contract Rewrite, Rebirth, Last Tool) fires on a SHOP
death exactly as it does in combat; and a Starform rune is gated on Celestials (the token IS Celestial content),
the way an Imp rune is gated on Demons.

**Set forks.** A card a rune grants BY ID resolves to the pinned set's fork when one exists
(`SET_FORKS` in `packages/content/src/sets.ts`). The map is EMPTY today: its one entry, the set-3 Yazzus fork,
went when the owner ruled there is **one Yazzus** (2026-09-16) — `yazzus` (Tier 7, 4/8, "Targeted spells you
cast from hand cast an additional time": Shop spells, Rubies, Tower Shields and Clues alike) is the same card in every set that
carries him, and the retired `n3_yazzus` id still resolves to it for saved runs and replays (`LEGACY_CARD_IDS`).
The Open Market's "first Shop consume each turn" hears the Starform's consumes (they ride the one Shop-consume
chokepoint) — Open Market was archived 2026-09-23 (Balance 9/23), so only a run that already holds
it still does.

**Duplicates always do something** (owner rulings 2026-08-27, decisions `q-runedup-*`). Rune ownership is
COUNTED (`RunState.runeStacks`; combat boolean flags use `flagCopies`), and a second copy stacks per family:
recurring effects fire once per copy; meter runes keep ONE meter but pay double at each trip; repeat runes
add +1 repetition per copy; one-shots simply grant again (banked to next turn when immediate value is
impossible); engine runes double their output where a sensible doubling exists. A duplicate that genuinely
cannot stack pays the universal sweetener — Gold equal to half the rune's printed cost rounded up, plus a
free refresh — and the Runeforge stops OFFERING owned runes whose duplicate would only pay that sweetener
(Duplication still reaches them deliberately). Ornate Clock is ruled unique: a duplicate
does nothing. Classification lives in `packages/sim/src/runeDup.ts`.

**Twilight repeats RUNE Start-of-Combat effects too** (owner ruling 2026-09-21; it used to repeat only
your minions' Start-of-Combat effects, so Underdog + Twilight paid ×2 while two Underdog copies paid ×4). Every
rune whose printed text begins "Start of Combat:" fires one extra time per Twilight copy held, in the same
order as the first pass, after the whole first pass (minions and runes) for that side. Each extra pass reads the
board as the first pass left it: Underdog re-picks the two lowest-Attack minions (so it may choose a different
pair), Forthcoming / First Claws strike again with the living front / end Beasts, Rebirth and Rising Graves
skip bodies that already carry the keyword, and the Crucible destroys the NEXT three (all of them return
together). On a board of six or fewer the Crucible's second pass empties the board, so everything returns at
once at Start of Combat and the return is spent (no later comeback); seven bodies leave one survivor and the
six return when it dies. Rune copies still multiply WITHIN a pass. **Sylus is IN**: the ability it grants
is printed on the Sylus as "Start of Combat: double this minion's Health", so Twilight doubles it again (×4
Health) — a review call of 2026-09-21 pending the owner's confirmation. Runes whose text merely mentions Start
of Combat (Warden, Dawnclaw) and quest / hero Start-of-Combat grants fire once.

**Shop vs combat under Twilight (a stated rule, not a comment).** Combat Prowess replays your Start-of-
Combat effects at End of Turn in the shop. Its MINION replays fold Twilight (one extra fire per Twilight copy,
the shared `socTwilightExtraFires`); its RUNE replays do NOT: each rune Start-of-Combat block replays once per
Prowess copy × Chronos repeat, Twilight or not. So Prowess + Twilight + Underdog is ×2 per turn in the shop and
×4 in combat. The shop replays are permanent and compound every turn, so folding Twilight there is an explicit
owner balance decision, not a silent mirror (open; see `docs/devlog/2026-09-21-twilight-rune-soc.md`).

**Combat Prowess and the Ancients (owner ruling 2026-11-27, "All of them").** A picked Ancient's Start of Combat
replays at End of Turn like any other, as a permanent Shop effect: the stat grants stay, Ward / Flurry / Rally stay,
the gild is a real gild, the Shouts really fire, and a summoned copy is a real card (to hand when the board is full).
Each is one beat named for the hero power. Two have no Shop meaning and do not replay: Magician × War (it needs the
teammate's board) and the unused `socEnemyCopy` primitive. Source: `ancientSocShopReplays` in
`packages/sim/src/ancients.ts`.

Source: `packages/sim/src/heroes.ts` (`runeforge`, `epicRuneforge`),
`packages/content/src/runes.ts`, `packages/sim/src/runeDup.ts`.

---

## Matchmaking

**In the lobby (the live route), your opponent each round is the SEAT you are paired with** — not a board
drawn from the pool. Pairing is deterministic and avoids unnecessary immediate rematches; the encounter is
resolved once and both seats take their damage from that single result.

**Odd table → a ghost fight.** With an odd number alive, one seat (only from the bottom three by Resolve+Armor)
holds the bye and fights a **ghost**: the most recently eliminated seat's board from the round it died. The ghost
takes nothing. **A ghost is never a rematch** (owner 2026-09-19, the Hearthstone rule): the bye holder never faces
the ghost of the seat it fought last round or the seat it eliminated — the next most recent ghost stands in, and
when the only ghost on offer would be a rematch, the bye goes to another eligible seat.

**A paired seat with no board** (R-LOBBY-05, 2026-09-28). Seat selection only seats a generated seat whose
recording fields a board, so this should not happen; if it does (an older save), the pairing is a sit-out for
both seats, like any boardless pairing. The player then fights the most recent ghost instead, logged as a ghost
fight (`bye: s0`, `standInFor` = the paired seat) so the log and "who knocked you out" name the board fought.
Before anyone has fallen there is no ghost and the round is a sit-out for the player too.

The pool-based `pickOpponent` path below still exists and still serves the **non-lobby** modes and tooling. It
is NOT what a lobby run faces, which is why injecting served boards into a lobby replay changes nothing:

1. **Wave-first** — a board at the same development stage; widen to the closest wave if none match.
2. **Recent-opponent exclusion**, unless that would leave nothing to serve.
3. **Source priority** — shared remote pool → local player/friend boards → committed synthetic floor.
4. **Uniformly random within the chosen tier**; empty pool falls back to the procedural threat board.

Source: `packages/sim/src/lobby/runLobby.ts` (pairing), `packages/sim/src/opponents.ts` (pool path).

---

## Displayed terminology (rename table)

Player-facing text renames the underlying keyword vocabulary (display-only; internal ids and card
data are unchanged) via `packages/ui/src/terms.ts`:

| Internal / classic | Displayed |
| --- | --- |
| Battlecry | **Shout** |
| Deathrattle | **Echo** |
| Divine Shield | **Ward** |
| Windfury | **Flurry** |
| Venomous | **Execute** (owner 2026-09-24: the same mechanic, renamed; Raven and Tort grant it) |
| Reborn | **Rise** |
| Magnetize | **Attach** |
| Magnetic | **Attachment** |
| Golden | **Gilded** |
| Line (the old per-run win target) | *nothing*: retired, never displayed (it was shown as "Oath" until 2026-10-14) |

**Kept as-is** (no rename): Taunt, Avenge, Choose One, Start of Combat, End of Turn, Rally, Cleave,
Consume, Discover, Overflow (a keyword since 2026-09-19 — see the Rise ordering section), Pummel (a keyword
since 2026-09-21 — see "Pummel (X)" below), Sell (a keyword since 2026-09-23 — see "Sell" below).

Source: `packages/ui/src/terms.ts`.

### "A minion of each type" is a random one (owner 2026-12-16, R-ONE-PER-TRIBE-RANDOM-01)

Every effect that gives something to "a minion of each type" picks a **random** minion of each type, in both phases
(Standard Bearer, Paragon, Fatecarver, Great Pot, Five Banners, United Front and the rest). It is never the left-most one,
and each trigger picks again. An **All-types** minion always gets its own buff on top.

### All types counts as every tribe, everywhere (owner rules 2026-08-26 and 2026-10-21, R-ALL-TYPES-EVERYWHERE-01)

*"all types need to trigger all types of interactions"* (2026-08-26), extended on 2026-10-21 to the tribe pools.

An **All-types** minion (printed All types, such as Paragon or Standard Bearer, or marked All by the Anomaly Reactor)
counts as **every tribe and never as neutral**, in both phases:

- **Pools.** In any pool of cards of a tribe (a random grant, a summon, an offer, a Discover, a Shop refill such as
  Sigil of Kinship, the Basic and Epic tribe rune drips), an All-types card belongs to every tribe's pool. The pool
  keeps its seeded order; the All-types cards just pass the filter.
- **Counts and checks.** A count or check of a tribe (Hoardflame's Dragons played, Spellhide's Beast,
  Company Rate's Dwarf price, Ancestral Roar's dying Dragon, Candlelight Toll and Gemstorm's Kobolds, the Mech shield
  runes) sees an All-types minion as that tribe.
- **Not changed:** sites that count *distinct* types (the most common type, how many types you control, Centerline's
  two different end types, Wishbone's archived type). There an All-types body is handled case by case.

Code: `defIsTribe` / `isTribe` / `isTribeNatural` / `offerIsTribe` (`packages/sim/src/recruit.ts`), `defIsTribe` /
`bodyIsTribe` (`packages/core/src/combat/tribe.ts`), `isTribeOf` (`simulate.ts`). The Doc Bot tribe ratchet
(`packages/sim/src/docbot/tribeRatchet.ts`) fails CI on a new raw `.tribe ===` comparison.

### "A card is added to your hand" — every source, every phase (owner rule 2026-08-29)

*"cards added to hand is an effect in recruit + shop and should trigger effects that track them in all
places."*

A card **arriving in your hand** is an event in its own right, and every effect that watches for it
(Gangplank, Kegheart Dwarf, the Heavy Payroll) fires **wherever the card arrives from**:

- **Any source counts.** Buying a minion or a Shop spell, taking a Discover pick, a triple's golden, an Ale,
  a minted Ruby, a conjure, a rune or hero grant, restoring a displaced minion — all of them. There is no
  privileged "grant path": a card is a card.
- **Any phase counts.** Including **mid-combat**. A combat effect that grants a card to hand (a Deathrattle
  copy, a minted Ruby) fires these reactors **during the fight**, so the payout can affect the fight that
  earned it — not only afterwards when the card settles into the next shop.

**Either side** (R-SYMMETRY-01, 2026-10-13): a card reaching the opponent's hand mid-fight fires the opponent's own
watchers too, and is logged for that side. The event is scoped to the side whose hand received the card. (It used
to be player-only, on the grounds that a served board has no hand; a recorded board carries its owner's hand and a
live opponent has one.)

**How it is enforced.** Each phase supplies its own dispatcher — the shop diffs the hand by uid in `reduce`
(so a new `hand.push` site cannot forget to fire it), combat emits from `ctx.grantToHand` / `ctx.grantRubies` /
`ctx.grantRandomRubies` (the only ways a card reaches a hand mid-fight). Both run the *same* effect bodies, in
`ARENA_EFFECTS`, so the two phases cannot drift apart.

**A minion added mid-fight can be summoned from hand in that same fight** (owner ruling 2026-10-23,
R-HAND-GRANT-SUMMON-01: *"a minion added to hand CAN be summoned that same fight."*). The moment a MINION reaches
a hand mid-fight it joins that side's combat hand, after the cards the fight started with, with the stats it would
have as a hand card right then: printed stats plus every run-wide buff a new copy gets (its per-card run buff, the
Undead / Beast / Attachment buy auras; Gilded, or an exact copy, when the grant says so). Owner, same day: *"a new card
would get its printed stats plus any potential aura/run-wide buffs. like an undead card granted to hand mid fight
would still inherit undead aura buffs etc."* Any card summoned from hand (granted or held from the start) also takes
the auras a board body takes, the Undead Aura above all, the same as it shows in the Shop; baked buffs are never added
twice. The card arrives after the fight with the stats the fight showed, plus any hand buff it took. Every summon-from-hand effect (the Spirits' copy
summons, the Waking Reserve, Dreamed Graves / Open Hand hearing the summon) can then pick it under the
usual rules: a copy greys it for the fight and the card still arrives after combat; hand buffs grow it and stay on
it. It is a candidate only while it would really fit the hand after combat: the hand cap counts every held card,
the fight's Rubies land first, then the granted cards in the order they arrived. Spells are never candidates.
Both sides, identically (a recorded board carries its owner's free hand slots as `handRoom`; an older capture
without it assumes 10 minus the minions and spells it lists).

### The opponent's hand, face down (owner ask 2026-10-23, R-OPP-HAND-01)

In every fight (your own, a spectator's view, Versus, replays) the opponent's hand shows **face down** to the left of
their runes: one card per card they hold, each drawn as their equipped **card plate** (the standard plate when they
have none, for bots, or with opponent cosmetics off), with no art, name, text or stats. It reveals the **count** only.

- It starts from the hand their recorded board carried into the fight (its minions, then its spells; an older
  recording without a hand shows none).
- A card the opponent gains mid-fight joins it **the moment it arrives**, as yours do (R-HAND-01).
- A minion they summon from hand comes out of **that** card with the shared summon-from-hand effect: the face-down
  card swells toward their board and a card-shaped light travels into the slot (R-HANDSUMMON-FX-01, rebuilt 2026-11-30);
  a copy summon greys the card once it is spent, exactly as yours does.

Presentation only: nothing here changes the fight.

---

### Random picks reach Tier 7 only from a Tier 7 Shop (owner rulings 2026-10-21, R-RANDOM-TIER7-01, R-RANDOM-POOL-01)

*"cant be getting t7s in combat either"*

A random minion pick (summon, get, grant or Discover a random minion, including the "tier above your Shop" Discovers)
never gives a **Tier 7** minion, in the Shop or in combat, unless that player's Shop actually stands at Tier 7. Tier-7
*access* (Open Road, Summit Passage, the Summit rift) still opens the Tier 7 upgrade, but with a Tier 6 Shop it does not
open Tier 7 to random picks. **Foundry** (a random Dragon every 5 minions sold) is capped at your Shop tier,
like every other "get a random X". Effects whose text names Tier 7 keep it: Deep, Beyond the Summit, Pete,
Strange Revision, and the printed "up to Tier 7" cards (Skybound Ascendant, Golden Monkey).

Code: one rule for both phases, `combatTierCeiling(shopTier)` in `packages/core/src/randomPool.ts`; the Shop's
`randomTierCeiling(state)` (`packages/sim/src/cardPool.ts`) calls it with the Shop tier.

### A triple uses the BOARD copies first (owner rule 2026-09-25, R-GILD-03)

*"the minions on board should be used first and foremeost for triples"*

- When a Gild combines copies (3, or 2 under Twin Gilding / Midas), the **board** copies go in first, left-most
  first; only the copies still missing come from the **hand**, newest first. Any surplus copy stays where it was.
- Two copies on the board + an effect that gives two copies to hand: both board copies and one new copy combine,
  the golden goes to hand as usual, and the other new copy stays in hand as a plain copy.
- The stats follow R-GILD-STATS-01 below (every copy's changes summed), and the golden still lands (hand; the board when the hand is full). Every route (buy, Discover, play/summon, hero powers,
  copy grants, the shop-open check for End-of-Turn and combat carry-back copies) goes through the one
  consumption point, `pullCopies` in `packages/sim/src/reducer.ts`.

### A Gilded minion's stats: base Gilded stats + EVERY copy's changes (owner ruling 2026-12-01, R-GILD-STATS-01)

**Two exceptions** (owner 2026-12-24). **The Undead Aura counts once** (R-GILD-AURA-ONCE-01), whichever card raised it: a 2 Attack
minion under a +10 Aura triples into 4 + 10 = 14. **Spear Warden** (R-SPEARWARDEN-GILD-01): a Gilded one always has exactly double its
death bonus, +8/+4 per Spear Warden that died this game, whether two or three copies went in, in the Shop, in combat and
after it Rises. Its other buffs still add up as below.

*"It needs to follow battlegrounds logic"* (asked what three 200/200 copies triple into; it was 400/400).

- The Gilded minion gets its **base Gilded stats** (double the printed base) **plus the stat changes of ALL the copies**
  that combined, added together. Attack and Health are handled separately. A stat whose net change is **negative is
  ignored**: a Gilded minion never has less than its base Gilded stats.
- Three 200/200 copies of a 3/3: 6/6 + 3 x 197 = **597/597**. Three plain 3/3s: 6/6. A -2/-2 copy, a +7/+7 copy and a
  plain copy: 6/6 + 5/5. Three 3/3s shrunk to 1/1: 6/6. Two copies (Gild at 2): the same rule over both.
- A copy's change is measured against the card's **printed** base, so creation auras a copy was minted with (Beast, Imp,
  Attachment) count as its buffs; the Undead Aura does not (above). Keywords from every copy carry over (temporary keywords and the Magnetic rule unchanged).
- The buff breakdown lists every copy's buffs. When the floor applies, a "Gilded minimum" row records the top-up so
  the breakdown still adds up to the stats.
- **Rubies and carried bonuses** (owner add-on 2026-12-01: *"make sure rubies and that style 'carrying' buff also comes
  over"*). A Ruby is stats plus a Ruby row (and its keyword), so every copy's Rubies come over with the stats. The other
  carried fields come from ALL copies through `gildCarriedMerge`: banks and tallies sum (`impBank`, `attachments`, the
  welds, `eotBonus`, `rallySpreadAtk`, `sellBonus` under Starpath Vendor's cap, `chefGranted`), sets union
  (`addedTribes`, `tempGrants`), flags OR (`allTribes`, `bloodlust`, `bloodlustRally`, `partingCry`), a banked
  next-combat keyword (`pendingCombatKeywords`) moves to the Gilded uid, grafted effects keep each graft every copy
  shares once plus every graft a copy earned, and Gravetwin's pending `copiedEcho` concatenates. Deliberately not
  carried: per-turn latches, hand locks, spell-only fields, `sellOverride` (a malus), `closedCasket` / `resummon`
  (destroy marks), `echoStripped`.
- Code: `goldenStatsFromCopies` + `gildCarriedMerge` in `packages/sim/src/reducer.ts`, called by `combineIntoGolden`
  (every triple route).
- Improving TEXT values (Kennelmaster and family) follow the same logic through their accrual: R-GILD-SUM-02 below.

### A Gilded improver is its Gilded value + EVERY copy's growth (owner ruling 2026-12-01, R-GILD-SUM-02)

Asked "Text-scaling cards like Kennelmaster would need the same decision: sum all three copies' growth instead of the
best two (rule R-GILD-SUM-01). Say if you want it.", the owner answered *"yes"*. Supersedes R-GILD-SUM-01 (2026-10-25,
*"it should be at the sum of the 2 highest buff values. so if you had a +16 and a +10 and gilded it, it should be at
+26."*), whose two-copy example still holds.

- A card whose value improves gilds into its **printed Gilded value plus the growth every copy earned**, summed: three
  Kennelmasters at +16, +10 and +4 make +2 + 15 + 9 + 3 = **+29**; a +16 with two fresh copies makes +17; three
  fresh copies the printed Gilded +2. Earned growth is never doubled. Each later improvement adds the **Gilded step**.
- Covers every accruing card: Kennelmaster, Thunderous, Groveweaver, Broodwright, Vicious, Beardsley, Trophy Stalker,
  Alchemist Brisbane, Pack Leader, Den Mother, Hunter, Rouge Rogue, Sunscale, Karthus, Crypt Drake, Thundeer, Muster
  General, Flowing Monk (its flat top-up) and Sergey (its Health grant).
- Code: `gildedAccrualMerge` (`packages/sim/src/recruit.ts`), called by `combineIntoGolden`. A card that reads
  `(base + accrual) x golden` stores HALF the summed accrual, so the x2 read pays each copy once; a face-value accrual
  (`FACE_VALUE_ACCRUAL_EFFECTS`: Karthus, Crypt Drake, Thundeer, Muster General) stores the plain sum. An in-place gild
  halves `GOLD_SCALED_ACCRUAL_CARDS` the same way. Saved runs and replays keep whatever accrual was stored when they gilded.
- Not covered: values that are a LEVEL read off a progress meter (Spirit Pup / Archmagus Guel spell progress, Rosey,
  Aspect, Leeds) keep the furthest copy's meter (R-GILD-PROGRESS-01).

---

### A minion played from the hand free falls onto the board (owner 2026-12-23, off until 2026-12-29, R-PLAY-FREE-FALL-01)

Let a minion go and its card drifts away while the minion hangs in the air (0.055 s), keeping a little of the speed of the hand toward its slot,
then it falls into its slot (0.048 s). The play counts at once. Its landing sound and dust come when it lands. What it sets off (Shout,
buffs, summons, destroys and Discover) shows 0.055 s after you let go, it can be hovered and picked up again (to sell it, say) from 0.04 s, and it lands at 0.103 s; the three are tuned apart. Picking it up before its on-play effect has shown sets that effect off at once, and its landing dust, its Shout's burst and whatever leaves it for another minion stay on the spot where it came down (R-FX-PICKED-UP-01). Dragged out of the row to be sold, it leaves its slot empty and the others hold their places until the sale has gone through (R-SELL-HOLD-01). One line, the top of your row, divides reordering from selling: held below it the row makes room, let go above it the minion sells (R-SELL-LINE-01). While letting go would sell it, a white hot edge with a gold glow lights around its frame (R-SELL-SIGNAL-01). What it set off still plays to its end after the sale, from where it stood (R-FX-SOLD-PLAYS-ON-01). Other cards can be played
while it falls, and every drop is the same full one however quickly they come (a shorter one for quick plays is switched off for now). Reduced motion slides it into place instead.

### A spell leaves your hand before it resolves (player report 2026-12-15, R-SPELL-FREES-SLOT-01)

A spell cast from hand is removed from the hand first, then its effect runs. A spell cast as the last card of a full hand
therefore has room for the card it gives (Mirror Image's copy, Reinforcing Ale's minion). It applies to Shop spells
(aimed or untargeted), Gifts and Reward spells. A refused cast changes nothing: the spell stays in hand. Before this
the spell left after its effect, and the given card was lost at 10 cards.

### "A card buffed in hand keeps the buff" — permanent, every phase (owner rule 2026-09-09, R-HAND-02)

*"cards buffed in hand are always permanent. so if something buffs a card in hand during combat, that card in
hand retains the buff. the buff also needs to show in real time like all of our other effects do."*

A stat buff that lands on a card **in your hand** is **permanent**, whichever phase granted it:

- **In the shop** it is an ordinary recruit buff (a Ruby-strength rise growing the Rubies you hold, a
  rune's "your Dwarves +2/+2" reaching the Dwarves in hand).
- **In combat** a hand card an effect buffs keeps the buff into the next shop and for the rest of the run —
  there is no "for this combat" scope on a hand card, because a hand card is never in the fight.
- **It shows as it happens.** The replay grows the hand card on the beat the buff fires, the same way a
  board buff moves stats on the body as it lands; settle then makes it the card's own.

**How it is enforced.** Combat reaches the hand through one verb (`ctx.buffHand`), which logs a `handBuff`
event and carries `playerHandBuffs` back for settle to apply with `addBuff`. Both phases share the arena body
(`buffHandTribe`), so a hand-buffing effect cannot be permanent in one phase and temporary in the other.
Pinned by `handBuffInCombat.test.ts` and the replay helper's test.

---

### "When a friendly minion Rises" — both phases, permanent in the shop (owner rule 2026-09-09, R-RISE-03)

*"if minions rise in shop, that would trigger rising tide and that buff would be permanent since it's in
recruit. this will be a common trigger/effect in set 3."*

A **Rise** — a body with the keyword returning after it dies — is an event its watchers (Revenant, Rising Tide)
hear **wherever it happens**:

- **In combat**, when the body returns to the line. A watcher's board grant is a normal combat gain; a hand
  grant is permanent (R-HAND-02).
- **In the shop**, when a destroyed body returns (Cage Breaker, the Deathfibrillator, any destroy — R-RISE-02).
  Everything a watcher grants there is **permanent**: the stats and any keyword (Revenant's Ward). Every shop destroy
  path counts, the immediate one (Ancient of Death's Aegis, Pulse x Death) and the two-step one alike, and each Rise
  is heard **exactly once** (R-RISE-SHOP-01, fixed 2026-09-26).
- **Friendly only.** An enemy body Rising is not your Rise; your watchers stay quiet.

**How it is enforced.** One trigger, `onRise`, from the single Rise site of each phase (`bus.emit` in
`simulate.ts`, `fireOnRise` called from inside the shop's `riseReturn`, which every shop Rise shares), with the
risen body in the payload. Pinned in `set3Undead.test.ts` for both phases and for the enemy case, and in
`shopRiseWatchers.test.ts` for every shop destroy path.

### Engraved keeps combat stats AND combat keywords (owner rulings 2026-10-10 and 2026-10-21, R-BUFF-PHASE-01, R-ENGRAVE-02, R-ENGRAVE-03)

An **Engraved** minion keeps what it gains in combat, win or lose, alive or dead. Since 2026-10-21 that is its
stats **and its keywords**: *"if a minion is engraved and gains ward, they gain that ward permanently, so they would
carry it back from combat."*

- **Which keywords**: Taunt, Ward, Resilient Ward, Execute, Flurry, Rise, Rebirth, Cleave, Ricochet, Immune, Stealth,
  Critical Strike, Charge and Decoy. Engraved itself is not kept (a one-fight Engrave, such as Taurus's, stays one fight), nor are the
  trigger labels (Rally, Slaughter, Start of Combat, Consume, Fodder, Magnetic), whose effect never comes home.
- **Gained in combat** means applied during the fight: Start of Combat, on attack, on kill, an aura or rune firing in
  combat. A keyword the body already had when the fight opened is not a gain, so it is never added twice. That
  includes the **next-combat-only** spells (Field Maneuvers, Last Stand, Executioner's Edge, Marked Target) and every
  other Shop-granted one-combat keyword (a Maw of the Pit Ward, a Lord of the Risen Rise, a Whisper's keyword): they
  were cast in the Shop phase and expire as usual. A future spell that grants a keyword AT Start of Combat would count.
- **Engraved is not a buff type** (owner 2026-11-03, R-ENGRAVE-05): *"'Engraved' isn't a buff type, it just makes buffs
  and enchantments gained in combat permanent."* Each kept stat gain goes home as itself, under the source the Shop
  would name: a combat Growth is "+20/+20 Growth", a minion's buff is that minion's, a rune's is the rune's. Nothing is
  recorded as an "Engraved" buff any more (old saves keep their old rows). A gain that is both Engraved and "permanent"
  is kept once.
- **A kept Ruby stays a Ruby** (owner 2026-11-02, R-RUBY-ENGRAVED-01): *"the buffs that are rubies should be counted as ruby
  buffs."* A Ruby that lands on an Engraved minion goes home as that minion's Rubies, so every "this minion's Rubies"
  card counts it. It counts what actually landed (a golden Taurus's doubled Ruby is all Ruby), any Engrave counts
  (the keyword, Taurus, or a living Transcendant beside a Dragon), and a permanent Ruby there is kept once. Other
  Engraved gains stay labelled Engraved.
- **Gained, then lost** in the same fight (a Ward that breaks) still carries back (owner: "1. Yes carries back").
  Losing a keyword it already had changes nothing on the Shop card ("2. Correct").
- **A one-fight keyword lost, then regained** in combat carries back (owner 2026-10-21: *"yea if it re-gained in a
  'legit' way it should carry back"*). The keyword is tracked through the fight: a body that opened with a temporary
  keyword (a Maw Ward, a Lord of the Risen Rise, a next-combat spell keyword, a Whisper keyword), lost it, and then got
  it again from a combat-time effect (Foamguard's own regain included) keeps it for good. The temporary starting copy
  itself never counts: never lost, or lost and never regained, it expires as usual. A **permanent** keyword lost and
  regained changes nothing (the card already keeps it), and it is never added twice.
- **Only the primary body**: the one that started the fight from your board. A **Rise** brings back a fresh
  combat-only copy (R-RISE-06), so nothing it gains comes home; neither does anything a summoned copy gains. A
  **Rebirth** is the same body (it returns in full, with every counter), so its gains still count, exactly as for stats.
- The kept keyword is on the Shop card (its keyword pill) from then on ("3. Yes"), the fight recap shows it as
  "+Ward", and a Gild keeps it ("4. Yes"). The opponent's side follows the same rule (lobby snapshots, Versus).
- **The fight Summary** (the gem on the combat board, R-SUMMARY-PANEL-01): one small panel with the result, the damage and the
  chance to win, draw and lose, always in the same place, and under them every lasting gain the fight left you. A gain for the next
  Shop only is blue.

### "When you have space" waits for a real slot (owner bug 2026-10-21, R-SPACE-PENDING-01)

*"a 'when you have space' mechanic should fire whenever the player truly has a slot for the minion to summon."*

- A summon whose text says **when you have room / space** (or "as soon as you have room", "when there is room") is a
  **pending summon**. If the board has a free slot at Start of Combat it lands then. If the board is full it waits,
  and lands the first time a slot truly frees up later in that fight: right after the attack whose deaths opened it,
  before the next attacker swings, with its own beat.
- **A Rise or Rebirth return is not room.** The body comes straight back into its slot, so the summon keeps waiting.
- **One queue per fight, first queued first landed.** Several waiting summons land in the order they were queued (the
  Reclaimer's bodies, then Brackus x War's copy, then Warden, Mirror March and the Waking Reserve, one
  entry per rune copy held). Each takes its own slot; a second one waits for a second slot.
- **It reads the board when it lands.** Mirror March copies your left-most minion as it stands at that moment (placed
  to its right); the Waking Reserve copies the best minion in your hand at that moment.
- **Lifetime: that fight only.** A summon that never gets room is dropped at the end of combat. None of the current
  texts carry over to the next fight or into the Shop.
- Both sides follow it (R-SYMMETRY-01). An effect that checks for room at a single moment is not pending: no room
  then, no summon. That covers Soren x Ancient of Fortune's Shop Reclaim ("resummon a copy right away, if there is room") (owner: "if no room
  then it is lost") and The Burning Legion's Imp copy, made as the Imp attacks. An ordinary summon onto a full board is still lost (and pays Overflow where a card says so).
- Covered today: Warden, Mirror March, Waking Reserve, Soren's Reclaim (and its
  Ancient forms), Brackus x Ancient of War. Brood, Living Echoes and the Decoy (Training Dummy)
  spell were already real-time and are unchanged.

### A combat Rise is a fresh copy, for that fight only (owner ruling 2026-10-12, R-RISE-06)

*"rise rises a 'fresh copy' of something, but that is a combat only thing. the recruit phase would still have the
original copy with all its stacks."*

- **In combat** the risen body is the printed card (R-RISE-01): its per-instance stacks (an Improve count such as
  Kennelmaster's or Flo Rida's, Sergey's Echo grant, an End-of-Turn or sell accrual, its Avenge progress) restart, and
  its combat card text prints the reset value.
- **Back in the Shop** the board card is still the original copy. It keeps what the original body had when it died:
  its pre-fight stacks plus anything it earned in that fight before dying. What the risen copy earns or resets after
  the Rise never reaches the board card, on every per-instance carry-back (Improve counts, Sergey's grant, spell
  tallies, Tara's ascend tally, permanent and Engraved stat gains, a copied Echo).
- **Two exceptions:** Second Wind's +2/+2 "permanently" is about the Rise itself and still reaches the
  board card (R-SET3RUNE-08); and a Pummel tally is lifetime and kept through a Rise (R-PUMMEL-01), so the risen
  body's hits still count toward it.
- **Rebirth is not a fresh copy** (it returns the full body with every counter), so it carries back as before.
- **Enforced** by `riseCarry` in `simulate.ts` (the original's carry-back values, frozen at its first Rise and read by
  `carryBacksFor` for both sides) and pinned in `riseKeepsBoardStacks1012.test.ts`.

### "Attacks immediately" cuts the line (owner rule 2026-09-26, R-ORD-05)

*"a "attacks immediately" mechanic cuts the line. this doesn't interrupt a flurry attack, but it does interrupt
other attack orderings if something is summoned to attack immediately."* Every source (Living Echoes'
Sunmane, Kurse's Gemheart Golem, Violet Whelp / Tamer's Whelps, Spear Warden, Charging Soldier, Trooper):

- The minion **lands, then strikes at once**, after the event that summoned it has settled (a death cascade, an
  Avenge, a "while you have space" fill) and **before the next normal attacker is chosen**.
- It **also interrupts a Flurry** (owner reversal, same day: *"a minion summoned that attacks immediately SHOULD
  interrupt a flurry"*): a summon queued by the first swing lands and strikes between the two swings, never inside
  the second swing's lunge. The Flurry minion then takes its second swing if it is still alive. (Summons queued by a swing's own wind-up, e.g. Echohorn's Rally firing an Echo, still strike before that swing
  lands: the 2026-09-01 wind-up ruling.)
- **Several at once** each land and strike in summon order.
- The strike **does not use or move the normal attack pointer**; the body then joins the rotation (appended at
  the right) and takes its regular turn as well.

### A friend-death watcher is not an Echo (owner report 2026-11-20, R-ECHO-WATCHER-01)

An Echo fires when its OWN minion dies. A minion that reacts to ANOTHER friendly minion dying (Ashen Heir, Echo
Mimic) is a watcher, not an Echo, in every phase: "trigger your Echo" effects (Echohorn, Hawkus, Spots, Herald,
Bone Throne, ...) skip it and take the next real Echo, its own death is not an Echo trigger, and Echo copying or
stripping ignores it. A body with both (an Echo Mimic that gained an Echo) fires only the Echo when triggered. Any
own-death effect is an Echo, not only `deathrattle*` ids. One predicate decides: `isEchoEffect` in
`packages/core/src/effects/echo.ts`.

### Echo summons in a Rising attacker's slot attack first (owner ruling 2026-10-23, R-ORD-RISE-ECHO-01)

*"in the dawnclaw case, yeah the dawnclaw would attack next, then the bullseye etc."* A minion with **Rise** or
**Rebirth** that dies on its **own** swing and comes back used to be next to attack again, even when its Echo had
put minions in its slot. Now, for **both sides**:

1. the minions its **Echo summoned into its slot** attack next, left to right (as they would without Rise);
2. **then the returned body** (it sits to their right);
3. then the rest of the board, carrying on to its right.

With no Echo summon in the slot nothing changes: the returned body is next. A summon that dies before its turn is
skipped as usual; an "attacks immediately" summon still cuts the line first (R-ORD-05) and then takes this turn too.
Enforced by the rewind in the attack loop of `simulate.ts` (to whatever stood left of the attacker before its swing),
pinned in `core/src/combat/riseEchoOrder.test.ts`.

### Echo first, THEN the Rise attempts — every Rise/Echo interaction, both phases (owner ruling 2026-09-18)

*"When I used Deathfibrillator on a minion with 7 bodies on board, it gives the minion Rise and kills it, but
then that minion rises BEFORE its Echo triggers. This is wrong. The Echo should trigger from the death of the
minion, THEN the minion attempts to rise. This is true for ALL Rise/Echo interactions."*

A minion with **Rise** (or **Rebirth**) that dies resolves in this order, in **combat and in the shop** alike:

1. the minion **dies** — it leaves its slot (a real death: Avenge, tallies, on-death watchers, kill credit);
2. its **Echo fires** (and every on-death watcher, in the existing order) — an Echo that summons lands its
   bodies **in the freed slot**, where the minion died;
3. **THEN** the minion **attempts** to return — to the right of what its Echo summoned. If the board is full
   by then (the Echo's summons took the room), the return **finds no room**: it counts as an **overflow**
   (Squatimus / Flowing Monk / Crowded Crypt pay off) and the body stays dead. Its Rise is spent.

   **Overflow** is a printed keyword (owner 2026-09-19): every card or rune that reacts to a summon finding no
   room reads "**Overflow:** …", and the glossary defines it as *"When a minion is summoned, but does not have
   space on your board."* It fires in the shop and in combat alike (the `summonOverflow` trigger).

4. **THEN** a hand card that answers the death (Griff) summons itself, to the right of the returned body
   (R-GRIFF-01, owner 2026-11-30). Other on-death watchers (step 2) still resolve before the return.

So on a full board a **Warden Rodrick** dies, his Spear Warden takes his slot, and Rodrick does not come back.
A Rise minion whose Echo summons nothing (Sergeant) still rises on a full board — the slot its death freed is
still free. This **reverses the 2026-09-09 ruling** under which a rising body held its slot through its Echo
(so the Echo's summon overflowed and the body returned) — that read as "the minion rose before its Echo".

**How it is enforced.** Combat: `killOrReborn` in `simulate.ts` holds no slot reservation (the `occupied` room
check is the living count); the Echo's summons place first, then the return is gated on `living < 7`. Shop:
`settlePendingDeath` / `destroyMinionInShop` in `recruit.ts` mark EVERY dying body `vacatingUid` (the summon
path discounts it), then `riseReturn` / `rebirthReturn` gate on the board cap. Pinned in
`core/src/combat/simulate.test.ts`, `core/src/combat/rebirth.test.ts`, `sim/src/set3Undead.test.ts` and
`sim/src/shopDestroy.test.ts`. Rule **R-RISE-05** in the registry records the supersession.

### Rebirth — a NEW keyword, distinct from Rise (owner ruling 2026-09-16)

**Rebirth** (`RB`): when the minion dies it returns **once with its FULL current body** — stats (Health refilled
to its max), granted buffs, keywords, effects and every per-instance counter. *"A Warded 50/50 dies and comes
back a Warded 50/50."* **Rise**, by contrast, returns the **printed** body at 1 Health. Not the Rise → Rebirth
rename (that stays reserved); a second keyword beside it. Granted by **Rebirth** (Basic 3, changed: Start
of Combat — a random friendly minion gains Rebirth) and **Dreamed Graves** (Epic 4: the first minion
summoned from your hand each combat gains Rebirth).

**Rebirth acts like Rise** (owner 2026-09-16: *"it acts like rise, so copy that"*). Its combat rules are
Rise's rules, step for step, with ONE intended difference — nothing is rebuilt from the printed card (`killOrReborn`
in `simulate.ts`, mirrored by `rebirthReturn` in the shop; pinned in `core/src/combat/rebirth.test.ts`, including
a Rise-vs-Rebirth parity fixture whose flow of deaths, returns and Avenge payouts must be identical):

- **The Echo fires on the Rebirth death** exactly as on a Rise death: die → Echo → the body returns to the
  RIGHT of what its Echo summoned. The death is a **real death** (Avenge, the death tallies, on-death watchers,
  kill credit) and is flagged like a Rise death for the replay (`death { rise: true }`).
- **A Ward the body carried at any point this combat is restored** on the return (in practice a Warded body
  has lost its Ward by the time it dies — the owner's example wants it back). Taunt, Flurry and every other
  keyword come back with the body. Rebirth itself is **spent**; nothing re-arms it unless something re-grants
  it.
- **Its Avenge progress restarts** on the return, as a Rise's does (*"1/3 should reset to 0/3"*) and as any
  body placed mid-combat: the deaths tally is side-level state, not part of the body it keeps.
- **Its per-combat limits start fresh** on the return, as a Rise's do (owner 2026-10-21, R-RETURN-RESET-01): every
  once-per-combat or N-per-combat limit that belongs to the body (Pummel caps, Evolving Abomination,
  Whaloo, Immune Iggy / Bounty Bot's immune swings, Gryphon, Yeti, Foamguard) is available again, then spent until the
  next removal and return. Side-wide budgets and per-turn limits do not reset.
- **A body that dies to retaliation on its own swing and returns is next to attack again** — the Rise rewind
  in the attack rotation applies to a Rebirth return too. If its Echo summoned into its slot, those summons go
  first (see "Echo summons in a Rising attacker's slot attack first" below).
- **NOT a Rise:** the Rise watchers (Revenant, Rising Tide — `onRise`) stay quiet, and Deathtouched
  Apple (a Rise re-arm) does not touch it — those two are Rise's own.
- **It IS a summon in full** (the owner's Rise ruling 2026-08-12): the summon-entry suite runs on the return.
- **A full board at the return = an overflow**; the body stays dead (the Rise rule). The body holds NO slot
  while it is dead: its Echo fires first and takes the freed room, and only then is the return attempted (see
  "Echo first, then the Rise" above).
- **A body holding BOTH keywords: Rebirth resolves first.** Rise has no precedence rule of its own (it is one
  keyword), so the stronger return goes first and the buffs are not thrown away; its Rise stays armed, so its
  NEXT death Rises the printed body.
- **In the shop** (a destroy, Cage Breaker, the Deathfibrillator) the same body returns — buffs, keywords
  (Rebirth spent), counters — with a fresh uid for the departure diff; Rise's `onRise` payout does not fire.
- **Snapshot fidelity:** a Rebirth granted mid-combat is a plain `keyword` event, folded into the SoC board like
  any keyword grant.
- **Presentation:** the return uses the Rise beat (`reborn { rebirth: true }`) with its own white fire. A living Rebirth card holds the
  ember it comes back from at the foot of its frame, in the same white (R-REBIRTH-FX-01, owner 2026-12-31).

---

### Ricochet — half the swing's damage to 2 random other enemy minions (owner keyword 2026-11-30, R-RICOCHET-01)

The owner asked for a keyword where *"half of this minion's damage is also dealt to 2 random enemy minions"*, given to
Pit Lord instead of Cleave, and named it Ricochet the same day (the rule's evidence keeps the full quotes). Glossary: **"When this attacks, half its damage is also dealt to 2 random other enemy
minions."** Badge code `RC`.

- **Trigger:** when this minion ATTACKS (each swing, so Flurry splashes twice). Not when it is attacked. Combat only.
- **Amount:** half the damage the swing deals its target (Attack, doubled by a Critical Strike), rounded UP, so a
  1-Attack swing still splashes 1. Read from the swing, not from what the target's Ward let through.
- **Targets:** 2 DISTINCT random enemy minions still standing, never the swing's target, never the hero, drawn from
  the fight's seeded stream (only when a Ricochet body swings, so no other fight changes). One other enemy: it alone.
  None: nothing.
- **Each hit is ordinary damage dealt by the attacker:** a Ward pops and blocks it, Immune ignores it, Execute rides
  it exactly as it rides Cleave's splash, the struck minions do not hit back, on-damaged and Demon-damage reactions
  fire, and a kill is the attacker's kill (Slaughter, Pummel).
- **Order:** part of the swing's simultaneous clash, like Cleave. Its hits land in phase 1 (after the main hit and the
  retaliation, so they read as a consequence of the hit) and its deaths in phase 2 with the clash's others, where
  Cleave's sit: splash victims, then the target, then the attacker.
- **With Cleave** (no card has both today): both apply. A neighbour Cleave already felled is not standing and is not
  picked; a neighbour Cleave hit and left standing can be, and takes both. A body hit by both dies once and is killed
  once.
- **Who has it:** Pit Lord (Cascades, Sparky's evolve), instead of Cleave. It is in no keyword grant pool, Discover,
  rune or hero power.
- **Presentation:** its own beat right after the impact (`ricochetFx/`, `choreo/channels/ricochetHits.ts`): the hit
  kicks a burst off the target and two stone fragments glance off it and carom on high arcs to the two minions, in
  the attacker's tribe light; each number pops as its fragment lands (about 0.28 s after the hit at 1x).

---

### Charge — takes half damage from the hit back while attacking (owner keyword 2026-12-19, R-CHARGE-01)

The owner's design: *"this minion takes 50% damage while attacking."* Glossary: **"Takes 50% damage while
attacking."** Badge code `CH`. Not the old `charge: true` summon param on Kurse and friends, which means "attacks
immediately" and is unchanged.

- **What is halved:** only the hit back from the minion it attacks, during its OWN swing (each swing, so Flurry halves
  both). Rounded DOWN: a 1 Attack hit back deals 0 (the owner's concept: a 3/1 into a 1 Attack defender takes 0).
- **Not halved:** a hit it takes when it is attacked, and any effect or spell damage.
- **Ward:** a Ward on the Charge minion still takes the halved hit and pops. A hit back halved to 0 is no hit at all,
  so the Ward stays up (the 0 damage rule).
- **Execute:** a defender's Execute rides the halved hit as usual, so any halved hit of 1 or more still destroys. A hit
  halved to 0 deals nothing, so it destroys nothing and the Execute is not spent.
- **Immune / immune while attacking:** they take no hit back at all, so Charge changes nothing.
- **Cleave / Ricochet:** the minions caught in a splash never hit back anyway; the target's hit back is halved.
- **Gilded:** the same keyword. Nothing doubles.
- **Who has it:** no live card yet (first planned card: Charlie, on the Location Builder board). Both sides alike.
- **Presentation:** the normal lunge. Near the end of the wind-up the card squashes and a gold cone flares on its
  leading edge; at contact the hit back meets the cone, half sparks off to the sides and the halved number lands
  (`chargeDecoy/`, the "Flare" concept the owner picked 2026-12-19).

### Decoy — the next attack hits it first (owner keyword 2026-12-19, R-DECOY-01)

The owner's design: *"When this minion is summoned, the attacker hits this first. if it kills it, it then attacks its
first target, too."* Glossary: **"When summoned, the next attacker hits this first. If it kills it, it then attacks
its first target too."** Badge code `DY`.

- **When it arms:** when it is SUMMONED in combat (a token, a hand summon, a Reclaim, a Rise or Rebirth return: a Rise
  is a summon, owner 2026-08-12). A Decoy on the board when the fight opens was not summoned, so it never arms.
- **What it takes:** the NEXT enemy attack aimed at its side, whatever it was aimed at, a Taunt included (the Decoy's
  rule is the explicit one). One attack, then it is spent. A swing that was already aimed at the Decoy spends it too.
- **Several Decoys:** first summoned, first to step in; each takes one attack. A Stealthed Decoy cannot be attacked, so
  it keeps its place and the next one steps in. A dead Decoy is dropped.
- **If the Decoy dies** from that hit (a Rise that undoes the death still counts, the Porkbelly rule) and the attacker
  still stands, the attacker makes a SEPARATE attack at the target it first aimed at, if that target is still on the
  board and attackable. That follow-up is a whole attack (its own wind-up, Rally and triggers), one swing even for
  Flurry, and never redirected by another Decoy. A Flurry attacker's second swing goes on after it.
- **If the Decoy survives**, the attack ends.
- **Never redirected:** an aimed swing (Porkbelly's vanguard golem, a forced strike) and the follow-up itself.
- **Cleave / Ricochet:** the redirected main target is the Decoy, so the splash is around the Decoy.
- **Who has it:** no live card yet (first planned card: Isaac's Imp, on the Location Builder board). Both sides alike.
- **Presentation:** the attacker winds up at its first target; the Decoy's outline warms once and fades while the
  wind-up turns onto it; the normal lunge hits the Decoy. If the Decoy died, the attacker settles home, then makes its
  new attack (its own wind-up and lunge) at the first target (`chargeDecoy/`, the "Warm Outline" concept the owner
  picked 2026-12-19). The log marks the redirected swing `attack.decoyFrom` and the new attack `attack.followUp`.

---

### Pummel (X) — the damage-dealt threshold trigger (owner keyword 2026-09-21)

**Pummel (X): Triggers each time this minion has dealt another X damage. The damage count carries over
between combats.** It is the printed form of the damage-dealt meter (`DAMAGE_METER_MARKERS` in
`packages/core/src/types.ts`; the `noteDamageDealt` site in `simulate.ts`): every landed hit the body deals —
attack, retaliation, incidental — counts toward X; a hit that never lands (Immune, a popped Ward, 0 damage)
does not. Overkill counts in full. THE ONE RULE (owner 2026-09-21, later the same day as the keyword: *"it is
resetting to 0/X after combat. It needs to carry over from turn to turn and combat to shop etc."*):

- The damage tally is **lifetime per instance**. It is seeded into every combat from the run card, carried
  back whole at settle, snapshotted with a served board (so a served copy pays out from its real total), kept
  by a Rise / Rebirth body (the same combat instance), and merged as the higher of the copies on a triple. It
  never resets.
- A payout happens **each time the tally crosses a multiple of X** (35 → 40 pays; 47 → 52 does not).
- But **at most the card's per-combat cap** (`maxPerCombat`, default 1 = "(Once per combat.)"; Han Gover prints
  "(Max 5 per combat.)", owner 2026-09-24). The payout count lives on the combat body, fresh every fight and
  fresh again after a Rise or Rebirth return (R-RETURN-RESET-01, owner 2026-10-21). Within the cap every multiple crossed pays, including several crossed by one hit; past
  the cap the crossings are **spent, not banked** (under a cap of 1, a 120 hit from 0 pays once and the next
  payout waits for 160). Gilded doubles the payout, never the fire count.
- The readout on every surface (shop, board, hand, combat) is progress toward the **next** payout: `total mod
  X`. Han Gover at 47 damage reads **7/40** in the shop and in combat; a crossing lands on 0/40; nothing clamps
  at X/X, so after this fight's payout the combat badge keeps showing live progress toward the multiple that
  pays next combat. The combat badge holds through the end-of-combat sequence.

Bodies today:

- **Han Gover** (T4 Dwarf/Undead): *"Pummel (40): Get a Dwarven Ale. (Max 5 per combat.)"* (gilded: 2 Dwarven
  Ales per payout). Up to 5 payouts a fight, never a 6th (owner 2026-09-24; was once per combat). The 2026-09-19
  "(Max 2 per hit)" cap stays retired; the 2026-09-21 per-combat reset that briefly shipped with the keyword was
  reversed the same day.
- **Maestro Lux** (T4 Celestial): *"Pummel (12): Get a random Celestial. (Once per combat.)"* (gilded: 2).
- **Impossible Todd** (T6 Demon, owner 2026-10-10): *"Pummel (20): Summon an Imp. (Once per combat.)"* (gilded: 2 Imps).
  The first Pummel that SUMMONS: the Imp lands beside Todd on the hit that crossed, through the ordinary combat summon
  (board cap, Imp Aura, summon grants). R-PUMMEL-SUMMON-01.
- **Goldvein** (T1 Kobold): *"Pummel (6): Gain 3 Gold next turn. (Once per combat)"* (gilded: 6 Gold). Its
  tally carries over now too (it reset each combat from 2026-09-19 until the carry-over ruling).

The fire is a combat event (`pummelTrigger`, one per payout, emitted after the `dmg` that crossed
the multiple and before the payout's own events), which the replay presents with the owner-authored
`pummel-trigger` FX on the body's medallion (see `docs/combat-events.md`).

### Cascades (Set 5): the live location (built 2026-11-29; live with the Cascades release, owner 2026-12-14)

The Quest minions, the new Equip minions and their Equipment, the five new Shop spells and eight new runes described
below were built as an expansion of The Outskirts and moved to a location of their own the same day (owner: "fix it so
the outskirts remains as is and this is for a location called cascades"). **None of them is in The Outskirts.** Set 2
keeps the roster and the rune pool it had.

- **Cascades is Set 5, the live set.** Every new Ranked, Unranked, Versus, Ranked Duos and Practice game is played there.
  The Outskirts (Set 2) is switched off: a game already under way there finishes there (a run keeps the set it was
  created on), the tutorials and the Summit Trial still name it, and a developer plays it from Practice's dev-only
  Locations row (bots only, nothing is saved).
- **Its tables fill from The Outskirts while it has few games of its own** (R-LOBBY-FALLBACK-01): a Cascades table
  takes recorded Cascades games first, by rank and then by closest, and Bronze games from The Outskirts after them.
- **Its boards are scored only against Cascades boards** (R-STRENGTH-SET-01), so its games have a strength and fit medals.
- **Its roster**: The Outskirts' minions and spells, less sixteen minions (Beev, Packstrider, Beardsley, Cinderchef,
  Embermouth, Riverdrake, Roar Collector, Portsmith, Tunnel Charger, Big Brain Billy, Sharpshooter, Striker, Aleus,
  Kringle, Leech since 2026-12-11, and Appetite Agent since 2026-12-15, when Soul Defiler, the Curator, came back in) and two spells (Pre-emptive Assault, and Picnic since 2026-12-11),
  plus fifteen from The Underbelly's list (Picky Dragon, Queen Morro, Matriarch, Vellum, Keg Runner, Pourman, Champion
  Inu, Valyou, Dwarf King Brill, Tankerchief, Porkbelly, Livewire, Cavern Fiend, Titan Sculptor, and Beer Gut Bud, who
  took Foamguard's place on 2026-12-11), plus the new cards. 193 buyable minions (32 Kobolds, 32 Dragons, 32 Beasts,
  32 Demons, 32 Dwarves, 35 Neutrals, a dual-type minion counted in both), 71 Shop spells, 17 Quest minions, 17 Equip
  minions. Dwarf King,
  Brill is buyable there; in The Outskirts it still comes only from Rune of the High King.
- **Its rules are The Outskirts' rules** (the same five tribes, run-level quests, Ancients). Its rune pool is The
  Outskirts', without the Zoo, with Efficient Tooling and Overcharge (Empty Hands was archived 2026-12-10 with the
  Amplified state) and without Sharpened Mugs (2026-12-10: Cascades already has Sharpened), and with the seven runes
  built for it (Sharpened, Pawn Ticket, Sleight of Hand, Loose Change, Roost, Tool Belt, Bounty Board). Griff's Nest is
  offered in The Outskirts too since 2026-12-10.
- **Its place is not finished**, so a player build has no reveal for it: the gate opens straight onto hero select, with
  no announcer line and no parchments (`docs/locations.md`). The painting, the parchments and the line exist and show
  in a developer build; the travel and ambience sounds do not exist yet.
- **Changed for every set, not only Cascades** (owner: "the changes for minions in the cascades and outskirts should take
  the changes made here"): Vicious, Tort, Derenor, Pickles, Scrapper, Cave Cutter, Dawnclaw, Cavern Fiend, Matriarch,
  Pourman, Valyou, Grim and Runic Beetle are one card each wherever they appear, and Rune of the High King also makes
  your Brills trigger every 8 Gold spent wherever it is offered.
- The Quest keyword, the Equipment aim, charge and cost rules, and the Gild guard are engine rules: they hold in every
  set, and today only Cascades has cards that use the new ones.

### Season 1's three locations (built 2026-12-22; R-SEASON-01..06)

- Season 1 is played at **Cascades** (no Undead), **The Sunken Archive** (no Dwarves) and **The Emberforge** (no Beasts). They
  share the season's cards. Each game has all five of its location's tribes, and nothing of the missing one is offered.
- **Play rolls the location**, one in three, before hero select. The roll is saved on the game. **Practice lets you choose.** A
  Versus room rolls once, when it is opened.
- **Opponents:** the location's own recorded games, then the newest games from the season's other two locations whose boards
  use only its tribes, then generated ones. Older games are never used, so at launch every opponent is generated.
- **Strength** is measured and ranked inside one location only. A location with no reference yet leaves its games unscored.
- **Career** can be read by season and by location.

### Season 1 (Set 6): the cards its locations share (built 2026-12-21)

`set6` is the card list the three locations share; it is never played by itself. How it is built and what is left are in
[`season-1.md`](season-1.md). The rules it adds:

- **Changed cards are copies.** A card Season 1 changes is its own card (`s6_<base id>`), so the Cascades and Outskirts
  versions keep their numbers and text. The copy keeps everything the game does for its base card: effects, sounds,
  voice lines, runes that name it, art and framing (R-S6-FORK-BASE-01). A rune, quest or spell that hands out a changed
  card hands out the Season 1 copy in a Season 1 game.
- **Six tribes** (Beast, Demon, Dragon, Dwarf, Kobold, Undead); each game draws five. Otherwise it follows The Outskirts' rules.
- **Undead runes** come from The Underbelly: 29 of them, all but the Spirit ones (R-S6-UNDEAD-RUNES-01).
- **Changed runes are copies too** (`s6_<base id>`), offered instead of the shipped rune. They share its badge, counter and
  stacking (R-S6-FORK-RUNE-01). What each one does now: R-S6-RUNE-RULES-01. The new runes: R-S6-NEW-RUNES-01, R-S6-NEW-RUNES-02.
- **Rune reward minions** (R-S6-REWARD-MINIONS-01). Everything, Elder Shrieker, Wick, N-Gin 1 and Recycler come only from their
  own rune, or rarely from a helpful Refresh. **Wick** is a copy of the minion to its left before the fight begins, for that
  fight only, and with nothing to its left it fights as itself. **Disperse** gives the aimed minion Everything's current stats
  and Everything keeps its own. **Shriek** triggers every End of Turn effect you have, runes included, and cannot be used
  when you have none.
- **Engrave (spell)** Engraves a minion for the next fight only: what it gains in that fight stays (R-S6-ENGRAVE-SPELL-01).
- **Golden Handshake grows for the whole game.** Each Gild pays +3/+2 more than the last, in the Shop and in combat, and a
  combat Gild's improvement comes home.
- **Symphony** grows by its own +2/+2 for every Symphony played, after its own Shout has paid (R-S6-SYMPHONY-01).
- **Subject 1 gains stats only from its neighbours** (R-S6-SUBJECT1-01). A gain aimed at it does nothing. When a minion
  beside it gains stats, it gains the same (double if Gilded). Two or more side by side pass a gain along, each taking any
  one gain once. In combat the gains last for that fight; an Engraved Subject 1 keeps its combat stats, as any minion does.
- **Season 1 Grim** counts every Grim that has died this game, in the Shop and in combat, and prints the live number. A
  dying Grim does not count itself.
- **Suulomades** adds a cast to a targeted spell, Ruby, or aimed Whisper or Gift cast from hand on a Dragon.
- **Danny** repeats each cast of a Ruby on him once (Gilded: twice). With Resonance, a Ruby from hand casts 4 times on him.
- **Hot Hands** counts every cast of a Ruby from your hand, not every Ruby card. Extra casts carry over to the next 4 (R-HOT-HANDS-01).
- **A Ruby from hand that also casts on another minion** (Fibbsy with the Ancient of Bonds, Redirection, Distillation) casts there
  as many times as the Ruby casts, and Hot Hands counts those casts too (R-RUBY-ALSO-CASTS-01).
- **Isaac and Two-Tusk** summon their Decoy the moment an attack is aimed at them, so the Decoy takes that same attack.
- **Black Ice** has Taunt only while it has Ward. **Shelly Shields** throws back the first hit it takes each combat.
- **Grand Architect** makes your Equipment free while it is on your board.

### Quest (minion keyword) (owner design 2026-11-25; rulings confirmed 2026-11-29)

**Not the run-level quests.** The archived quest system below (`QUEST_DEFS`, `activeQuests`), the hero quests and
the `journey` counter are untouched. This is a keyword on a MINION: one goal, counted on that copy, and one reward
per completion; the Quest resets at the next Start of Turn and can complete again. In code everything is named `minionQuest*` (`CardDef.quest`, `packages/sim/src/minionQuest.ts`, the
`tickMinionQuests` function in `simulate.ts`) so the two are never confused.

**Quest minions and Evolve minions are two different things (owner 2026-12-18/19; R-EVOLVE-NOT-QUEST-01).** Both
share the engine below (`CardDef.quest`, one counter, one tally), split by the reward (`isQuestMinion` /
`isEvolveMinion` in `@game/core`):

- A **Quest minion** (every `quest` card whose reward is not `evolve`) prints `Quest: <goal>. Reward: <reward>.`. After it
  completes, the Quest **resets at the start of the next turn**: the count goes back to 0 and it can complete again
  (R-MINIONQUEST-RESET-01). A Quest that completes in the Shop stays complete for the rest of that turn; one that a
  fight or End of Turn fills is paid at the next Start of Turn and resets on that same Start of Turn. Progress made
  after completing and before the reset is **lost** (R-MINIONQUEST-OVERFLOW-01): a completed Quest counts nothing, and
  an overshoot past the goal is dropped. The eleven: Pack Mother, Hibernator, Small Print, Moshmellows, Piggy, Pluck,
  Rookie, Time Capsule, Triple Seeker, White Belt Walter, Gilligan.
- An **Evolve minion** (reward `evolve`) prints `When <goal>, Evolve into X.` (a keyword it has, such as Taunt, stays in
  front). It is **not a Quest for anything**: Questie never Discovers it. Bounty Board pays its 3 Gold
  because it names Evolves: "When you complete a Quest or a minion Evolves" (owner 2026-12-27, R-BOUNTY-EVOLVE-01). It
  never resets (it is its new form). The eight: Silverback, Sparky, Earphones, Suulo, Young Thane, Vault Guard,
  Little Batty, Pocket Watch.

The rules below apply to both unless they say Quest only.

**A Quest minion tracks one behaviour toward a count and pays its Reward each time it completes. The live count is the Quest
tally under the card, not the text.** Printed form: `Quest: play 6 Beasts. Reward: get Griff.` The text carries no
`(4/6)` counter on any surface (owner, Claude Code session, 2026-11-30: "quest minions dont need to show the x/y in the body since they will have a tracker at the bottom"). The text still names the rolled type
of a "minions of its type" Quest, and once paid everything from `Quest:` on reads `Quest: complete.`

Owner rulings (2026-11-25, and the coordinator's working assumptions confirmed by the owner 2026-11-29):

- **Repeatable payout (since 2026-12-19; it was one-time).** A Quest pays once per completion, then resets at the next
  Start of Turn as above. Its progress shows on the tally under the card (see "The tally" below), not in the text.
- **Progress is per board instance.** It starts at 0 when the minion enters your board, counts only while the
  minion is on your board (never in hand, never in the Shop), and persists across turns and fights. A copy of the
  card is another instance and starts its own Quest at 0.
- **A minion never counts its own arrival.** It starts counting once the action that put it on the board has
  finished, so its own play, its own Shout and the buffs it received on the way in do not count.
- **Death stops tracking for that fight.** A Quest minion that dies in combat stops counting combat tasks for the
  rest of the fight. What it counted before dying is kept and comes home. A Risen or Rebirth body does not track,
  and neither does a copy or a summoned body.
- **Both sides are the same.** An enemy Quest minion counts, completes and evolves in combat exactly like yours
  (a recorded or bot seat's Shop-side rewards have no bot logic; its board snapshot carries its counter).
- **"Spend N Gold"** counts Gold spent while the minion is on your board, through the one Gold-spend chokepoint
  (`spendGold`), at the counted amount every other spend meter reads.
- **When the reward lands.** An **evolve** happens the moment the Quest completes, in the Shop, at End of Turn or
  mid-fight (on the combat body, and it carries back to the board card). Every other reward (a Discover, max Gold,
  a card, a Shop buff, a Triple Reward) is given the moment the Quest completes in the Shop, and at the **start of
  the next Shop** when it completes at End of Turn or in a fight, as that minion's own Start of Turn beat.
- **An Evolve earned mid-Flurry happens between the two attacks** (owner 2026-12-31, R-EVOLVE-FLURRY-01: "evolve should
  happen mid-flurry attack and effects should take hold then as well, not after a flurry's double attack"). The second
  attack is made with the new form, its keywords, Rally and effects active. Any minion whose count the first attack filled
  evolves there. A Flurry gained by evolving starts with the next attack.
- **Evolve keeps the body.** Current stats, buffs, Gilded and keywords stay; only the card changes (the new form's
  printed keywords are added). It is the same swap as Tara's ascend, and both now run through one function
  (`evolveBoardCard` in the run, the ascension queue in combat). A "becomes" reward (the minion gains a new text
  or effect) is an evolve into a form with the same name and art.
- **Gilded and triples.** Three Quest copies combine into a Gilded one whose progress is the highest of the
  copies still unfinished (owner 2026-12-25): one complete copy and one that is 1 away make a Gilded one that is 1 away.
  Only if all three had completed is the Gilded one complete until it resets at the next Start of Turn. The goal count does
  not change. A Gilded Quest minion doubles its reward's numbers: twice the Discovers, twice the max Gold, twice
  the Shop buff, two Triple Rewards. **A card reward is the exception (owner 2026-11-29): a Gilded Quest minion
  gives ONE Gilded copy of the card, not two plain copies.** A summon reward doubles like the
  others (owner 2026-12-23): a Gilded Chelsea Grin summons 6 plain Skeletons, not 3 Gilded ones.

Goal kinds (`CardDef.quest.goal`, each counted at the one place the event already happens):

| kind | counts | where |
|---|---|---|
| `play` | minions you play from hand (`tribe` narrows it; `ownType` = the type this copy rolled when it showed up: on its Shop card, where it is printed before you buy, else on reaching your hand or board; re-rolled each time its Quest resets) | Shop |
| `summonCombat` | minions summoned on your side in combat (`tribe` narrows it; a Rise return is a summon) | combat |
| `rally` | Rally triggers on your side, every fire | Shop and combat |
| `consume` | minions you Consume (Fodder and Shop minions) | Shop |
| `damageDealt` | damage THIS minion deals (overkill counts, a hit that does not land does not) | combat |
| `shout` | Shout triggers on your side, every fire | Shop, End of Turn and combat |
| `spellCombat` | spells your side casts in combat | combat |
| `goldSpent` | Gold you spend | Shop |
| `buffed` | stat gains landing on THIS minion, one per gain (a Gild is not a gain) | Shop and combat |
| `rubies` | Rubies you get, per Ruby that lands in hand (a Ruby won in a fight counts the moment it flies to your hand, mid-fight, and is not counted again when the fight settles; R-MINIONQUEST-RUBIES-01) | Shop, End of Turn and combat |
| `sell` | minions you Sell (`tribe` narrows it) | Shop |
| `turns` | turns this minion starts on your board | Start of Turn |

Reward kinds (`CardDef.quest.reward`): `card` (get a named card), `discover` (a minion Discover at an exact tier
and optional tribe; no tier = your Shop tier), `evolve` (become a named form), `shopBuff` (minions in the Shop get
+A/+H for good, the same channel as "give minions in the Shop"), `maxGold` (above the cap), `tripleReward` (the
reward a triple gives).

Details as built:

- An **`ownType`** Quest ("play 5 minions of its type", Triple Seeker) rolls its type from the run's tribes, on the
  run's seeded cursor, **when the copy shows up** (owner, session of 2026-11-29 and 2026-11-30: "Has a random type every time it shows up"): on its
  Shop offer, where the type is printed before you buy, else the moment it reaches your hand or board another way
  (`syncMinionQuestTypes`). Each copy rolls its own. **It re-rolls each time its Quest resets** (owner 2026-12-19,
  R-MINIONQUEST-REROLL-01): a plain random pick from the same pool on the same cursor, so the same type can come up
  twice in a row; an open Quest never re-rolls. The printed text names the current type. The roll does not change the
  minion's own tribe.
- A Quest that End of Turn fills evolves before the fight is prepared, so the new form fights.
- The counter is written back from a fight whether the fight was won or lost.
- In a fight the counter tick and the completion are logged (`minionQuestProgress`, `minionQuestComplete`). In the
  raw log both are silent riders: they never add or split a beat. In the Shop a completion stamps
  `RunState.minionQuestFx`.
- **The tally** (owner, session of 2026-11-29 and 2026-11-30: "quest minions need their tallies below them like avenge and other counters"). A
  Quest minion on the board wears its count under the card as current / goal, the same step counter Avenge and the
  other meters use (`stepProgress`). It ticks live in a fight. A copy that does not track (in hand, in the Shop, a
  summoned or Risen body, a body that died) wears none, and a paid Quest wears none. **The tally is the only place
  the count shows** (owner 2026-11-30): the card text prints no `(n/N)`. This is the owner's explicit exception to
  the CLAUDE.md "card text shows the current value" rule: for a Quest, the tally is the current-value display.
  **It moves the moment it counts** (owner 2026-12-03: "That is our standard is real time updating"; R-MINIONQUEST-TALLY-02):
  in the Shop on the action, in a fight on each counted event, and at End of Turn on the beat of the trigger that
  counted it (every count is logged into the End of Turn batch as a `minionQuest:<uid>` counter). A Quest End of Turn
  fills reads full on that beat; its evolve plays after the last End of Turn beat, before the fight. The end screen's
  final board wears the tally too.
- **Quest complete and evolve are authored moments** (owner, session of 2026-11-29 and 2026-11-30: "we need a quest complete animation, and we
  need an evolve animation"). Quest complete: an exclamation point pops in, standing on the card's top rim (its dot on
  the rim, the stem above the card, sized to the room above it so it never covers the minion's face, the row above or
  the board's frame), holds a beat, and bursts into sparks and dust (the whole beat is 1 s). Evolve, on the card itself: it shakes, lifts, flips to edge-on, flips back as the new card with sparks and a
  ring going out, and lands (about 1.2 s). The card is its old form, with its old keywords, until the swap at
  edge-on; the stats change with the face. The keywords the new form ADDS (Vault Lord's Resilient Ward, Kong's Flurry, Cleave,
  Rally and the rest) appear only when the new minion lands (owner, Claude Code session, 2026-11-30: "dont grant it
  the ward etc until the new minion plops down"), in the Shop, at End of Turn and in a fight on either side. The
  engine grants them when it always has; only the drawing waits, and a skip shows everything at once. The first look (a gold streak and a light column) was rejected by the owner
  on 2026-11-30 and rebuilt to his description. The evolve is its OWN combat beat, held for its full length, after the
  Quest complete beat; an evolve earned at End of Turn plays on the Shop board before the fight starts.
  In a fight the replay order lifts a copy of the completion to the next clean boundary as its own beat
  (`choreo/questBeats.ts`): right before that minion's `ascend` when the reward is an evolve, else before the next
  swing. A minion that dies as it completes keeps the silent rider. One table of times (`questFxConfig.ts`
  `QUEST_FX`) drives the combat clock and the Shop sequence. Tara's ascension is untouched.
- **The Quest goes off first, then its reward** (owner, Claude Code session, 2026-11-30: "For quest rewards, I want
  the quest animation to go off first fully, then a discover or whatever would happen after"). The engine pays the
  reward where it always has; the screen holds it until the Quest complete beat has ended (its arrival, hold, burst and
  settle, 1 s), and nothing of the burst is left on screen when the reward appears. In the Shop: a Discover opens after
  it, a granted card (a Card reward, a Triple Reward) enters the hand after it (or the board, when a full hand sent it
  there), the Shop offers' numbers and the Shop-wide aura of a Shop buff land after it, and the Gold pill's next-turn
  figure moves after it (`questFx/questRewardHold.ts`). At the start of the next Shop, a Quest paid on its Start of Turn
  beat plays first and the beat's payoff lands after it (`planSotBeats`' Quest lead). In a fight only an evolve pays,
  and the evolve beat waits for the whole Quest complete beat. Presentation only: a skip lands everything at once and
  reaches the same state.
  Reduced motion: the exclamation point fades in and out where it stands, and the evolve dissolves through a soft
  veil of light (no shake, lift or flip).
- **The light wears the minion's tribe colour** (owner, Claude Code session, 2026-11-30: "can you also make the
  animation assets colored based on their tribe?"). Glows, bloom, sparks, rings, rim light, the charge and reveal light
  and (subtly) the dust take the game's own tribe colour (`--t-<tribe>`), lifted into a bright light so dark hues still
  read on the board (`questFx/questPalette.ts`). The exclamation point's gold metal, its sheen and its shards stay gold.
  Neutral and All-types keep the gold; a dual-tribe minion uses its first tribe. An evolve charges in the old form's
  colour and reveals in the new form's.
- **They stay with the minion and always finish** (owner, Claude Code session, 2026-11-30: "make sure in combat and in
  recruit that it stays with the minion and completes cleanly"). The picture follows its minion when the row moves (a
  buy, sell, play, drag, summon or death); if the minion leaves (sold, consumed, died, picked up by a drag) the picture
  fades out at once, the card is never left lifted, and an evolve's new form still arrives. Several Quests at once each
  play fully on their own minion, and each reward waits for its own Quest. Rapid input never shortens them. A sound a
  Quest started always plays to its end; the same sound from several Quests at the same instant is softened, at most three.
- Once a Quest has paid, the card's Quest line reads "Quest: complete." until it resets (an evolved minion prints its
  new form's own text instead).

The cards are Cascades' eleven Quest minions and eight Evolve minions (2026-12-19).
Not built: Consume and Sell and the other Shop goals have no combat half (those events only happen in the Shop), and a Duos reserve board that tags in
mid-fight does not track.

### The Cascades Beasts: rules as built (owner design 2026-11-29)

Ten Beasts of Cascades (Set 5, not live), the two cards they hand out (Griff, Kong), four Equipment and the Epic rune Griff's Nest
(`SET5_BEASTS`, `content/equipment.ts`, `core/src/effects/cascadesBeasts.ts`). The rules they added:

- **"Played this game" is a run tally.** War Colt's Rally (*give the minion to the right +1/+2 for every Beast you
  played this game*) reads the run's count of Beasts played from hand (`RunState.tribeUnionPlays`, the Vaultkeeper
  tally). It counts from the start of the game whether or not a War Colt is owned, and War Colt's own play counts.
  The count is frozen for a fight (nothing is played in combat) and rides the combat side and a board snapshot, so an
  opponent's War Colt pays its own run's count. The card prints the current grant.
- **"After a friendly Beast attacks" waits for the swing.** Bloodmoon's grant lands once the attack that
  raised it has resolved (damage, deaths and their cascades), as its own step, so the attacking Beast swings at its
  old Attack. Each swing of a Flurry settles its own. A dead Alpha pays nothing; a Beast that died attacking still
  attacked. It buffs the Beasts alive at that moment (no rest-of-combat aura). In the Shop a Beast's Rally firing
  counts as its attack, and the buff is permanent like any Shop buff.
- **A Gilded Griff is summoned with double stats** (owner 2026-12-15): the copy lands at twice the hand card's Attack
  and Health. The hand card itself is not changed. **Rookie's Quest is 6 Rubies** (2026-12-15; was 10).
  Season 1's Rookie needs 6 too (2026-12-24; was 4), and its reward Discovers a Kobold from Tier 2 or 3 (2026-12-24; was Tier 3 only).
- **A copied card is still in your hand** (R-HAND-COPIED-01, 2026-12-15). After Griff (or any copy summon) is summoned,
  the hand card still takes hand buffs (War Colt) for the rest of the fight. The board copy does not.
- **Griff summons itself from your hand.** While Griff is in your hand, a friendly Beast dying in combat summons a
  copy of it beside the fallen body: the Spirit hand-summon (current hand stats, keywords and Gilding; the card stays
  in hand; a real Beast summon that every "when you summon a Beast" effect hears). Once per combat per card; with
  **Griff's Nest**, twice. Any **different** Beast's death counts, a Rise or Rebirth death included; a dying Griff (a
  copy from the hand, or one played to the board) never summons a Griff (owner 2026-12-11, R-GRIFF-DIFFERENT-01). Griff resolves **after** the dying
  minion's own Echo **and** its own return (owner 2026-11-30: *"griff is summoning ahead of rise which is wrong, the
  rise should resolve first"*): the risen or reborn body comes back first and Griff lands immediately to its right; a
  Beast that dies for good has Griff land beside where it fell. A full board (the return included) spends nothing:
  the card waits for the next Beast death. In combat the summon is its own beat (R-HANDSUMMON-BEAT-01), and the hand
  card greys only once it has no summons left this fight. A locked hand card never leaves the
  hand, and a Griff played to the board is a plain 3/3. It is combat-only: a Beast destroyed in the Shop does not
  summon it. Both sides work the same way.
- **Cluck's gain is permanent in both phases.** A Beast played or summoned in the Shop, or summoned in a fight,
  grows it; the combat gain carries back to the board card.
- **A tribe-gated Equipment aim.** Treat Bag and Leash name "a friendly Beast"
  (`EquipmentDefinition.targetTribe`). An aim at any other minion is refused before Gold or a charge is spent, and
  the picker does not light it. All-types minions and added types count.
- **An Equipment may always be aimed at the minion that granted it, when that minion is a viable target**
  (R-EQUIP-AIM-03, owner 2026-12-15). It is judged like any other minion: Fetch may Treat Bag itself. The
  exceptions are the Leash (R-EQUIP-COPIES-01) and Everything's Disperse (R-EQUIP-DISPERSE-01), which never take a minion that granted them. Umbra is a Beast, so its Culling Knife (a non-Beast) still cannot aim at it. Only a random second
  pick skips the granter.
- **The Culling Knife destroys a non-Beast and a random Beast takes its stats** (owner balance 2026-12-15; from
  2026-12-10 the granting Umbra took them). You pick one friendly minion that is NOT a Beast (`targetNotTribe`; an
  All-types minion or one with Beast added is a Beast, so it is refused). One random friendly Beast takes its current
  Attack and Health, doubled when Gilded: one seeded pick per use (`randomSecond` + `randomSecondTribe`), never the
  picked minion and never the Umbra that granted the Knife (R-TARGET-03). With no other Beast on the board the Knife
  cannot be used and nothing is paid. The stats land first, then the destroy is a real Shop death: its Echo fires,
  death watchers hear it and a Rise or Rebirth body returns. (The two-pick aim, `secondTarget`, stays as a general
  capability; no Equipment uses it.)
- **A card an End of Turn effect adds to your hand fires "card added to hand" reactions in that step**
  (R-GAIN-CARD-EOT-01, 2026-12-15). Steward of Spells' copy fires Gangplank right then, so the buff is in that fight.
- **A Quest's Discover can read "the tier above you"** (`aboveShopTier`, Time Capsule, owner 2026-12-15): your Shop
  tier plus one when the Quest pays, capped at the run's top tier (6, or 7 with Tier 7 access).
- **"Survive a turn" means it did not die in that turn's combat** (R-MINIONQUEST-SURVIVE-01, owner 2026-12-15). A Time
  Capsule that died, Rise and Rebirth included, counts nothing at that Start of Turn and tries again next turn. Since
  2026-12-19 Time Capsule needs **2** such turns ("Quest: survive 2 turns"), and with the reset it pays every 2 turns
  it survives.
- **Griff is not Engraved** (owner 2026-12-10; it was from 2026-12-04, R-GRIFF-ENGRAVED-01). It keeps nothing it gains
  in a fight, on the board or as a hand copy. An Engraved copy summoned from the hand (the keyword granted) still
  carries its kept gains home to the hand card.
- **The Outskirts balance pass, 2026-12-10 (owner; R-BALANCE-1210-01, R-RUNES-1210-01).** Petah: each spell you cast
  gives 3 other random Beasts +2/+2, and the grant improves by +2/+2 for every 3 spells it has seen (a Ruby pays the
  buff but does not count; the buff is paid before the cast is counted). Aleus +4/+4. Demon Horse +4/+4. Coinfire
  +3/+1. Kegheart Dwarf +6/+3. Ruinous Lord +2/+2. Ancient Wanderer +2/+2. Knocked 2/1. Broodfire: Shout, your OTHER
  Dragons +3/+3 (+2/+2 since 2026-12-15). Roarcollector: Rally, get a Help Wanted (Shop and combat). Muckslinger Discovers a Shout minion.
  Muster General: a 4/4 Trooper, Troopers improve by +4/+4. Stonehorn Archivist Tier 3, 3/4. Skybound Ascendant is
  Skybounder, Tier 3, 2/6. Tauntbreaker 8/2, Flurry, Ward, Rally only (no Pummel). Lazarus is All types. Armor: Robin
  12, Tradesman 16, Foreman Flint 18, Drakko 19, Darah 21, Nadja 21, Braum 22, Hunch 25. New Basic runes: Earthquaking
  (8 since 2026-12-24, was 3), Walk the Plank (3), Orchestra (2), Good Boy (4). New Epic runes: Mama Drake (3, Shop only), Sharpened Mugs (3),
  Symphony (4). Delayed Duplication and Ascension (3 Gold) are Basic. The trigger-twice runes fire one extra time and
  do not stack. Good Boy gives Health equal to the Attack given.
- **Cascades balance, 2026-12-10 (owner).** Queen Morro: "Your Shop spells cast an additional time" (see the Set 3
  Dragons section). Jargus's Soul Jar costs 4. Feast Master gives +3/+3 (Gilded +6/+6). Backdraft is a Tier 3
  3/4: "When a friendly Demon dies, deal 3 damage to a random enemy" (Gilded: 2 different enemies; another Demon,
  never its own death; combat only). Piggy's Quest is "Sell 6 minions". Pocket Change is a Tier 4 spell. Mirror Image
  cannot multi-cast (`singleCast`). Pack Mother's reward is a Discover of Beasts from Tier 5 or 6, whatever the Shop
  tier. Beastmaster's Call of the Wild costs 2 and Discovers a Beast at or below the Shop tier.
- **Cascades balance, 2026-12-11 (owner; R-BALANCE-1211-01).**
  - *Beasts.* Cluck is a 1/1. Pack Mother's Quest is 12 Beasts. Hibernator's is 7. Leash costs 1 (2026-12-15; was 3). Silverback's is 8
    Rallies. Bloodmoon gives +5/+6. **War Colt**: "Rally: give a Beast in your hand +2/+2 permanently for every
    Beast you played this turn." One random Beast in your hand takes the whole amount; in a fight "this turn" is the
    turn the fight ends, and the gain is kept.
  - *Demons.* Small Print's reward is a Discover of Demons from Tier 3 or 4. Sparky's Quest is to play 10 Demons (2026-12-15; it was 250 damage). Moshmellows
    is Tier 4, 5/5. Fine Dining is Tier 2, 2/1. **Napkin** is aimed at a friendly Demon (Fine Dining included), who
    Consumes one random Shop minion; with no minion in the Shop it cannot be used. Leech is not in Cascades.
  - *Dragons.* Sparkscale's Rally casts Growth. Earphones's Quest is 4 Shouts. Keeper Crumb's Equipment is **Textbook
    (1, was 2 until 2026-12-15)**: Discover a Shop spell at or below your Shop tier.
  - *Dwarves.* Piggy's reward is +1 max Gold. Pluck's Quest is 35 Gold. Foamguard left; Beer Gut Bud joined.
  - *Kobolds.* **Little Batty** (Tier 5, 4/9) takes Gem Bastion's place: "Quest: cast 12 Rubies on this. Reward:
    Evolve into Bastion." Every Ruby cast on it counts, from any source, in the Shop and in a fight; each Ruby of a
    multi-cast counts; a bounce is not a cast. **Bastion** (the renamed Gem Bastion, reached only by that Quest):
    "Taunt. When a Ruby is cast on this, give it Ward."
  - *Neutrals and spells.* **Stopwatch** (Pocket Watch's reward): "End of Turn: get a random minion of your most
    common type" (End of Turn since 2026-12-15; Start of Turn before), at or below your Shop tier; a tie between types is a random pick among them. Tune-Up only refreshes
    your Equipment's charge. Picnic is not in Cascades.
- **Changed in every set, 2026-12-11 (owner).** **Orivax**: your Shouts trigger 1 additional time (Gilded 2).
  **Recaller** is an Equip minion: "Equip Recollection (1): get a copy of the last Shop spell you cast this turn.
  (Except Tune-Up)". **Vellum**'s Royal Edict: improve your Shop spells by +2/+2, and your next Shop spell this turn
  casts twice (Gilded: 3 times); a Ruby or a Whisper cast first does not use it up. **Queen Morro**: see the Set 3
  Dragons section. Pourman is Tier 2 again. **Runic Beetle**'s second option is "Flurry and +3 Attack" again (Gilded
  +6), as before 2026-11-29; no card grafts a summon Echo now, and the engine rule for a grafted Echo stays
  (R-BALANCE-1211-02).
- **Treat Bag repeats.** One +4/+3, then one more for every Beast played this turn, each its own gain. Fetch's own
  play counts on the turn it is played. The card and the Equipment slot both print the live repeat count.
- **Third balance list of 2026-12-15** (R-BALANCE-1215-03). Fine Dining Tier 1. Small Print Tier 2, Consume 3.
  Beastmaster Tier 5. Moshmellows Tier 3. White Belt Walter Tier 6. Fatecarver +7/+7. Broodfire +2/+2. Grim Tier 4,
  +6/+5. **Derenor**: "When you play 5 minions, get a random Beast." Only minions you play count (not spells or
  Rubies), buying no longer counts, and Derenor's own play does not count for it.
- **White Belt Walter** (Tier 6 Neutral, 7/7; owner 2026-12-15, Tier 5 until the third list that day). Quest: play 5 minions, of any type. Reward: Discover
  a spell, then Discover a minion from your Shop tier. Gilded: two of each.
- **Gilligan** (Tier 6 Neutral, 10/9; owner 2026-12-15). Quest: activate an Equipment (one activation). Reward: get a
  Tune-Up (Gilded: 2). It pays once. Until the third list of 2026-12-15 the Reward was +5/+5 to your board, improving.
- **Again!** is **archived** (owner 2026-12-19: a Quest now resets by itself). It is in no pool and no rune grants it;
  it still resolves by id, so an old save or replay that holds one can cast it as below. Until then: (Tier 3 spell, 1 Gold; owner 2026-12-15) resets a Quest minion that has granted its Reward: its count
  goes back to 0 and the Quest can pay again. It can be cast on any friendly minion so it can always be spent: on a minion
  with no Quest the spell is used (it counts as a spell cast) and does nothing. A Quest still in progress refuses the
  cast and the spell stays in hand. A Gilded Quest minion is a legal aim. Stats, keywords and Gilding do not change.
- **Questie** (Basic rune, 2 Gold since 2026-12-19, was 3; Cascades; owner 2026-12-15). "Discover a Quest minion." On
  purchase: Discover a Quest minion (up to your Shop tier), never an Evolve minion. The Again! half is gone (2026-12-19);
  a run that bought Questie before keeps the Again! cadence it already had.
- **War Thane** (Young Thane's evolved form) is Flurry with "Rally: gain +4/+4 permanently" (owner 2026-12-15; it was
  Flurry and Ward with no effect). Gilded: +8/+8. The gain is kept after the fight.
- **Leash needs hand room.** With a full hand the activation is refused. The Beast returns whole (buffs, keywords)
  and gains +3/+3 as a hand card. **Leash never takes a Gilded minion** (owner 2026-12-15): a Gilded Beast is not a
  legal aim, so the picker does not light it and nothing is paid.
- **Kong's Rally** gives every living friendly Beast +8/+8, Kong too (owner 2026-12-23; was the right-most Beast only).
- **Vault Lord** has Taunt and Resilient Ward. When it is attacked, both minions next to it gain the attacker's Attack for
  this combat (R-VAULT-LORD-01).

### Sell — the self-sold trigger (owner keyword 2026-09-23)

The "**Sell:**" lead is the printed form of the `onSell` trigger — an effect that
fires when THIS minion is sold from your board (a shop action; it has no combat meaning). Every minion with
an `onSell` effect reads "**Sell:** …" (owner ask 2026-09-23: *"any card that operates on a 'When you sell
this' should now say 'Sell: xyz' with sell being a highlighted keyword. no mechanical change"*): Hoard Whelp,
Salvatore McKlusky, Riverback, Beggy, Cheap Date, Traveling Salesman, and the three Revelers. The hover
pill and the Compendium row carry the definition above; the word is coloured in card text.

Since #2203 every printed sell verb is the capitalised keyword (**Sell**, **Sells**, **Selling**, R-TEXT-SELL-CAPS-01),
including the price sense ("Cards **Sell** for +1 Gold", owner 2026-10-21: KEEP). The pill now follows suit (owner
2026-10-21): it raises on EVERY capitalised Sell mention, the "Sell:" lead and also a card that reacts to selling
**another** minion ("When you **Sell** a minion": Arcane Behemoth, Shift Broker, the Set 3 Sell Dwarves), a spell that
Sells, a price line. Its one-line definition covers both meanings: *Return a minion to the Shop for Gold. "Sell:"
effects trigger when this minion is sold.* Lower-case "sell" / "sold" never raise it. Text only, no effect changed.

**Sold meters count with the integer counter, not prose** (owner 2026-10-21: *"i dont think we use text for this,
just integers"*). Mariet, Valyou and Leeds show their progress toward the next payout or improve as the N/4
counter under the card, like Avenge and every every-N card; their printed sentence stays authored. Leeds still prints
its CURRENT grant in place of +2/+2 once it has improved (the live-text rule).

**Counters are plain integers, never words** (owner 2026-10-22: *"change rosey to our typical x/3 setup. we dont want
to show 'refreshes' etc in our counter text"*, R-KOBOLD-1022-06). Every meter under a card reads N/M and counts UP
(1/3, 2/3, 3/3 when it pays, then 1/3), as Avenge does. The Refresh meters (Rosey, Hellrider, Indy) used to read
"1 Refresh" and the End-of-Turn "every N turns" cadences (Frontdrake, Money Maker and the rest) "2 Turns"; both are now N/M. The rune
meters dropped their words the same way: Rune of Unity reads 3/5 (was "3/5 types"), and the turn cadences (Rune of the
Deep, Happy Birthday, Merry Christmas, the cadenced grants) read 1/2 (was "1/2 turns"). Value readouts that are not a
meter (a rune's "+3 Health", "N left", a hero power's "2t") are unchanged.

**Frack Attack's counter ticks in combat** (owner 2026-10-22: *"frack attack's counter isnt working in combat, please
fix that"*, R-KOBOLD-1022-07). Its N/3 under the card climbs on every friendly swing during the fight, lands on 3/3 on the
swing whose Ruby repeat follows (the repeat plays on its own beat), and starts over at 0/3 on a Rise / Rebirth return.

### Swaps and buying (owner 2026-12-03, R-SWAP-BUY-01)

A minion a Swap brings onto your board (Darah's Swap, the Displacement spell) is not bought: no on-buy trigger fires
for it (no Transcription copy, no first-buy effect, no buy counter or buy quest), and it costs only the Swap. The
minion the Swap sends into the Shop can be bought back, and that buy is a full, normal buy: every on-buy trigger fires
exactly as for any Shop minion (Transcription's copy, the first-buy effects, the board's "when you buy a minion"
watchers, every buy counter and quest, the triple check). It comes back whole, with its own stats and buffs plus
what it gained in the Shop, so the buy-time stat bonuses are not added again.

Its price starts from the buy-back price (the normal minion price, or 2 with Darah and the Ancient of Fortune). Then
every discount RULE you hold applies, if the minion meets it right then: a rune, Ancient, hero power or quest reward
that makes Shop minions cheaper, in general or by a condition (your first minion each turn, every Nth minion, a type,
a tier, Shout minions, an armed Cadence or Trade-In). A one-time discount is used up by it, as by any buy. A rule that
sets a price only counts if it is lower. Discounts that were put on a particular Shop card when it appeared (a set
price on that card, an Enchanted mark, an End of Quarter cut) never apply to it. The Shop shows its real price.

### Darah can Swap a Gilded minion (owner 2026-12-18, R-SWAP-GILDED-01)

Darah's Swap may take a Gilded minion. It goes to the Shop whole, still Gilded. It already paid its Triple Reward when
it was played, so if you buy it back and play it again it gives no Triple Reward; its card says so in the Shop and in
hand. The Displacement spell still can't target a Gilded minion.

### A named-spell caster prints the spell, not its value (owner rule 2026-09-09, R-TEXT-01)

A minion whose effect **casts a named spell** — Watcher, Wick Mortis, Anubis — reads "cast
**Lantern of Souls**." and stops. The spell is the minion's associated card, previewed on hover with its live,
spell-power-aware value, the way a Ruby is previewed from the Kobolds that cast it. The caster never restates
the number.

### "Give X. Repeat for every C" is the base plus one tick per C (owner rule 2026-09-22, R-REPEAT-01)

Two wordings, two resolutions:

- **LUMP** — *"give a minion +x/+y, +a/+b for every C you played"* and *"+x/+y for each C"*: **one** buff
  instance whose magnitude is computed from the count. One tick, one beat, one ribbon per target. Baby Gastrid
  (*"+2 Health per Gold spent"*) is this. (Striker was too, until 2026-09-24.)
- **REPEAT** — *"give a minion +x/+y. Repeat for every C played this turn"*: the **base** buff lands once, then
  once more per C, `1 + count` ticks in all, and **every tick is its own instance** — its own stat delta, its own
  buff signal, its own beat — so the buffs visibly land one after another and the End of Turn runs longer when
  a card repeats many times. A random target is re-rolled per tick (seeded, replay-faithful); a fixed target is
  hit every tick; "when a Dwarf gains Attack" watchers react once per tick; a turn with zero C still pays the base
  once. Gilding doubles the per-tick grant, never the tick count; Chronos repeats the whole tick sequence and
  counts one End-of-Turn trigger per repeat, not one per tick. The live text keeps the per-tick grant as printed
  and adds how many times it lands right now: *"Repeat for every card you played this turn (×4)"*.

**Mother Moss** (*"give a random Spirit +3/+4. Repeat for every Spirit played this turn"*) and **Kringle**
(*"give your left and right-most Dwarves +1/+2. Repeat for every card you played this turn"*) are the REPEAT
form. Kringle moved to it on 2026-09-22 (it was the LUMP form, `n ×` the rate); its total is now `(n + 1) ×`.
**Striker** (*"give adjacent minions +1 Attack. Repeat for every card played this turn"*) moved to it on 2026-09-24
(R-REPEAT-03): its neighbours take +1 Attack `1 + cards played` times, one tick each, even on a turn with nothing played.
Squirl Scout's Battlecry and Dragonflame's shop cast are REPEAT in the sim and draw one ribbon per repeat.
Rocket Power (*"give this shop +3/+3. Repeat for every Shop spell you cast this turn"*) resolves as `1 + spells`
ticks on the shop row (one ledger instance per tick; the total is unchanged) and its text prints the tick count;
the row itself still re-renders once, because the Shop has no per-offer buff cue.
Open (owner forks, unchanged): a per-offer, per-tick cue on the shop row; Mother Moss keeps itself in its random
pool; Squirl Scout (*"Repeat for every Beast you own"*) fires once per Beast owned with itself as one of them, so
the Scout is the base tick rather than `1 +` Beasts; combat-phase repeats still collapse into one buff wave.

### "When you cast a Shop spell" (Goldilox) hears every Shop spell, from anywhere (owner rule 2026-09-24, R-SHOPSPELL-01)

A **Shop spell** is a spell from the set's Shop-spell pool, Dwarven Ales included, plus the card-minted **Tower
Shield** and **Clue** (R-HANDSPELL-SHOPBUFF-01, owner 2026-12-03: they are never sold or Discovered, but take every Shop
spell buff and count as Shop spell casts). Rubies, Gifts, and reward or token spells are not Shop spells. **Goldilox** (*"When you cast a Shop spell, gain +3/+2. Gains 2x
while in hand."*) grows on every Shop spell cast by any source (your hand, a rune, an Equipment, a minion, an End of
Turn cast) in every phase: +3/+2 on the board, +6/+4 in the hand, doubled when gilded. A spell cast in combat grows it
too, and those stats are permanent: a board Goldilox keeps them after the fight, and a hand Goldilox takes them as a
hand buff (R-HAND-02), shown live during the replay. Only your own casts count.

### Spellstone counts only the Rubies you cast from hand (owner ruling 2026-12-01, R-SPELLSTONE-01)

**Spellstone** (*"Rubies you cast from hand count as Shop spells. Your Rubies gain your Shop spell bonuses."*) makes
a Ruby a Shop spell only when you cast it from your hand. Here "you cast" is the player: a Ruby one of your minions or
runes casts (Blazer's Rally, Mountainbond's payout, Assembler's End of Turn, Attacking Gems) never counts as a Shop
spell, in the Shop, at End of Turn or in combat. Nothing is cast from hand in combat, so no combat Ruby is a Shop
spell. A hand-cast Ruby that repeats counts once per cast. The second sentence covers every Ruby, whoever casts it.
Other cards keep the any-caster meaning of "you cast" (Goldilox above, Rosey).

### Embers doubles the final Health of a refresh (owner report 2026-10-18, R-EMBERS-LATE-01)

**Embers** (*"When you refresh, double the Health of the right-most minion in the Shop."*) resolves
LAST. The refresh picks its right-most minion, and the doubling waits until everything else that move did has
landed: Veinstorm Rubies, slot enchants, run-wide and this-turn Shop buffs, tribe buy-auras, a Shop spell's cast
watchers (Infernal Ink after a Sigil of Kinship), Start of Turn effects after the turn-start roll, and Pete's
contraband. So the minion ends at 2 x (base + buffs). If the picked minion was swapped out in its slot first (Pete),
the minion now right-most takes the doubling. A buff that lands on a LATER move (casting a spell after the refresh)
is not doubled: the rune doubles at the refresh, it is not a standing multiplier.

### Cast multipliers work only on spells cast from hand (owner rule 2026-09-24, R-MULT-06)

Every effect that makes a spell cast more times applies only to a spell **you cast from hand**: Yazzus, Living
Grimoire, Orivax, Nimbus, Comet (Cometius), Constellation Prime, Spell Thesis, Ancient Runes, the
Bottomless Cellar, The Endless Verse, and the Shared Pour, Bottomless Cask, Hoardflame and Dragon Breath runes. A
spell cast by a minion (a Mage-Pup, an End-of-Turn caster), a rune (Recurrence, a rune threshold) or an
Equipment (Pourman's Keg) casts once, and it never uses up a one-shot multiplier: the Grimoire charge,
Orivax's first spell, the Spell Thesis freebie, a Nimbus or Comet charge and Shared Pour's first Ale all wait for your
next spell from hand. A re-cast of the spell you are casting from hand (Mirrorwing, Yirin's Reflector, Runefire,
Crash Course, Shared Reflection) is that same cast happening again and keeps its multiplier. A minion's or
rune's cast is still a spell cast for every tally and for first/last-spell memory (R-MINIONCAST-01). Rubies were
already multiplied only from hand (Resonance, Prismcaster); that is unchanged.

### Edward Keg-hands multiplies an Ale's numbers, not its casts (owner rework 2026-11-14, R-EDWARD-01)

Edward Keg-hands: *"Your Dwarven Ales cast from hand have double effect."* (Gilded: triple.) A Dwarven Ale you cast
from hand is cast **once**, with its numbers doubled: Golden Ale gives 4 Gold, Champion's Ale +10/+10, Defensive and
Bloody Ale give 3 random minions +6 Health / +6 Attack (still 3 minions; base Ales lowered by 1 on 2026-11-14 to
compensate: Champion's +5/+5, Defensive +3 Health, Bloody +3 Attack), Reinforcing Ale gets 2 minions. Spell power
is part of the number, so it doubles too. Only the best Edward counts: any Edward on board is x2, any Gilded Edward
x3, and more copies add nothing. Because the Ale is cast once, every Ale-cast and spell-cast watcher (Drunk
Shopkeeper, Sequencing, Spell Appetite, spell counters) sees one cast. Edward is not a cast multiplier, but each cast
another multiplier adds to a hand Ale (Ancient Runes, Spell Thesis, the Bottomless Cask, Shared Pour, Last Call) is
multiplied by Edward. An Ale cast by a rune, a minion, an Equipment, End of Turn or in combat resolves at its printed
strength. An Ale in hand prints its multiplied numbers while an Edward is on the board; one in the Shop or a Discover
prints its base numbers.

### An Aura-affecting spell is permanent from any phase (owner rule 2026-09-09, R-AURA-02)

Lantern of Souls raises the **Undead Aura** for the rest of the run whether it is cast in the shop or in
combat (a Rally, an Avenge, an Echo). Combat casts carry the gain back at settle. There is no combat-only Aura.

### Next-combat spells work for either side, and cast at Start of Combat (owner rulings 2026-10-07, R-NEXTCOMBAT-01..03, R-LOBBY-14)

A spell cast in the Shop **for the next fight** (as of the 2026-10-07 owner batch, Fleeting Vigor, Open the Gates, Marked
Target, Solid Ground, Containment Rune, Stolen Initiative, Parting Cry and Closed Casket are ARCHIVED: out of every pool,
the machinery stays for replays and held copies) (Weaken, Fleeting Vigor, Field Maneuvers, Last Stand, Executioner's
Edge, Open the Gates, Marked Target, Rallying Offensive, Decoy Sigil, Summoning Bulwark, Solid Ground, Containment
Rune, Stolen Initiative, Bloodlust, Parting Cry, Closed Casket) travels with the board snapshot and resolves for
**whichever side holds it** (*"these should carry over"*; *"rallying offensive and marked target should work for
opponents"*). Marked Target gives the holder's **foe's** right-most minion Taunt. **Pre-emptive Assault** is the one
exception: a **player-only carry** (owner 2026-10-07: *"pre-emptive assault is a player only carry. dont let enemies
cast this"*, R-PREEMPTIVE-PLAYER-01). It is never captured on a snapshot, so no recorded opponent ever casts or applies it. (Since R-SYMMETRY-01 the
engine itself treats strike-first as a per-side option, so this is a capture policy, not an engine asymmetry.)

- **Spent on its own round only** (*"this is probably okay as long as they are spent on the turn the player played
  them"*): a snapshot's banks apply only in the fight for the round it was captured at (`snap.wave`). A recorded seat
  serving its final board past its own end, a seat whose recording skipped a round, and a ghost all fight without
  them. A fight never spends them on the shared snapshot. On the player's run they stay armed through the fight and
  are spent at settle.
- **Seat-vs-seat fights use full sides** (*"is a significant issue that needs to be fixed"*): opponent-vs-opponent and
  opponent-bye-vs-ghost fights build each side through the same builder as the player's opponent, so runes, quests,
  scalers and banked spells apply there too.
- **The cast beat**: each one shows the spell card at Start of Combat (the same preview a rune's cast uses), then its
  effect lands. The player's casts show on the player's side; an opponent's on the right side of the screen, mirrored.

### There is no Beast Aura: "Give all Friendly and summoned Beasts" works in both phases (owner rules 2026-09-28, R-AURA-03)

Beasts do **not** work like the Undead Aura; there is no hidden run-wide Beast channel. Every Beast grant reads
*"Give all Friendly and summoned Beasts +X/+Y"* (wording 2026-09-29; it was "Give all your Beasts") and uses the
normal "your Beasts" meaning, in both phases:

- **In the Shop / at End of Turn**, every Beast in your **warband** (the board; not your hand, the same as every
  other Shop "your Beasts" grant) gains it **permanently**, like any Shop buff. A Grim destroyed or triggered in the
  Shop buffs the warband.
- **In combat**, every friendly Beast in the fight gains it, including Beasts summoned later that fight, and it does
  **not** carry back after the fight, unless a mechanic keeps combat stats (an **Engraved** Beast keeps it).

The cards:

- **Kennelmaster** left this family on 2026-11-14 (R-KENNEL-01): it is now a 1/5 that reads *When you summon a Beast, give it
  +1 Attack. Avenge (3): Improve this by +1 Attack.* A Beast played or summoned in the Shop keeps the buff; a Beast summoned
  mid-fight (a Rise or Rebirth return included) gets it for that fight only. Each Avenge raises the grant at once, and that improvement is permanent on that
  Kennelmaster (its `summonBonus`, carried back). Gilded is +2 improving +2. It never buffs itself.
- **Grim** (Tier 4 since 2026-12-15): *Echo: Give all Friendly and summoned Beasts +6/+5. Improves with Spell Power.*
  (gilded +12/+10; +8/+8 and Tier 5 before 2026-12-15). Since
  2026-11-29 the grant is (the printed stat + the side's Spell Power) per stat when the Echo fires, and Gilded doubles that total; an
  enemy Grim reads the enemy side's Spell Power. The card prints the live number. The 2026-09-24 per-game Echo tally is gone.
- **Armadiyo**, **Trophy Stalker**, **Beastial Swarm** (a Shop Beast death also pays it; its Avenge level
  persists), **Pack Mentality** (a Start of Combat grant whose level improves and persists) and **The Old Hunt**
  follow the same pattern.

The old run-wide Beast channel (`beastBuyAtk` / `beastBuyHp`) is no longer fed. It is still read, so an older
in-flight run or recorded snapshot keeps what it banked.

---

### Aura — the run-wide scope noun (owner ruling 2026-08-28)

A grant that reaches a whole tribe/class **wherever its members sit** — the board, your hand, the Shop, and
copies you acquire later — prints as an **Aura**: *"give your **Undead Aura** +5 Attack"*, *"improve your **Imp
Aura** by +2/+2"*. The shape is `your <Tribe-singular> Aura`. (Beasts have no Aura since 2026-09-28: see R-AURA-03 above.)

This replaced the older scope tails **"wherever they are"** and **"everywhere"**, which no longer appear in
any printed text. It is a **vocabulary change only** — an Aura grant is the same run-wide grant it always
was, with the same numbers, targets and timing; no engine identifier, effect id, or FX path moved. The rule
and its machine-checkable predicate live in the language guide as **LG-SCOPE-01**
(`packages/rules/src/languageGuide.ts`), and a grow-loudly test fails if new text reintroduces a retired tail.

Unrelated and **reserved**: the owner's own **Rise / Reborn → Rebirth** rename is still in flight and was not
touched here (LG-KEYWORD-02).

### Ruby types (owner Ruby batch 2026-09-24; R-RUBY-02, R-RUBY-03, R-RAND-02)

There are **six Ruby types**. Every one grants its printed stats plus the run's Ruby improvements; five carry a
rider that fires only when the Ruby's **target is a Kobold** (dual-tribe and All-types bodies count):

| Ruby | Grant | Kobold rider |
| --- | --- | --- |
| Ruby | +1/+1 | none |
| Warding Ruby | +1/+2 | give it Ward |
| Golden Ruby | +1/+1 | gain 2 Gold |
| Splintered Ruby | +1/+1 | the Ruby bounces once to a random other friendly minion |
| Ripple Ruby | +1/+1 | it casts again on the same minion (a real cast, never a third) |
| Dark Ruby | +1/+1 | it consumes the Shop minion with the highest Health (ties: leftmost; the Starform counts) and gains its stats as Rubies; no Shop minion, no consume |

- **"A Special Ruby"** (the word for a random Ruby since 2026-11-25) is any of the five that are not plain, at equal odds, each drawn
  separately (Ruby Shipment, Kobe, Gem Sage, Resonance, Investment). "Get N Rubies" is plain Rubies.
- A rider resolves **once per cast** on the direct target; a cast multiplier repeats the whole cast (under
  Resonance a Ripple lands four times). A **hop** (a bounce, Redirection / Distillation) carries the
  stats and the Ward only.
- **Gem Sage** pays a Special Ruby for every Ruby that reaches your hand; a Sage's own Rubies never re-trigger a
  Sage. A Ruby won in combat reaches the hand at settle, so the Sage pays there.
- The special Rubies are only ever cast from the hand in the Shop today; no combat effect casts one.

### Whisper: a spell a card grants, temporary in hand and in what it gives (Set 3 since 2026-10-14; owner 2026-10-13; R-WHISPER-01, R-WHISPER-02)

> The Whisper Dragons (Quill, formerly Galas; Tolan, Tamby, Whisp) and their Whispers were authored for Set 4 and MOVED to **Set 3**
> on 2026-10-14 (owner: "move our current set 4 dragons to set 3"); Dragon is now a Set 3 tribe. Ids are unchanged
> (`d4_*`, `w4_*`). Set 3 is **disabled**: these play only in the Scene Builder until the owner flips it on.

A **Whisper** is a spell a card **grants**. The minion's text prints what it does after "**Whisper:**" (Quill: "Give
a friendly minion +1/+1. Improves every 4 spells cast this game.", its Whisper is **Tome**; Tolan: "Give a friendly
minion +2/+2. Improve this.", its Whisper is **Runebind**), and its hover preview shows the Whisper card itself.

- **Granted on play, and again every turn.** Playing the granter from hand puts a copy in your hand at once. At every
  Start of Turn while the granter is still on your board you get a fresh copy (each granter its own copy and its
  own Start-of-Turn beat). A Gilded granter's copy is worth double ("double the value and the improve").
- **Fades if unused.** A Whisper you did not cast vanishes at End of Turn and counts as nothing.
- **A spell cast, never a Shop spell.** Casting one counts as a spell cast for every tally and watcher (like a Ruby,
  a Clue or a Gift) and a Yazzus repeat is a real second cast. It is never a Shop spell: never offered, never in a
  pool, and never copied by the spell-copy effects. It aims at a friendly minion.
- **Its stats are temporary** unless a card says otherwise: kept for the rest of the turn and through that turn's
  combat, removed at the start of your next turn. **Engraved does not keep them** (it keeps stats gained in combat).
  Hum and Lasting Words keep a cast for good; every Whisper stat a body keeps is recorded on it
  (Bequeathed Secrets reads that record).
- **Live values.** Tome grants +1/+1 plus +1/+1 for every 4 spells cast this game, counted retroactively (60 spells
  by turn 10 makes it +16/+16). Runebind grants +2/+2 and then improves EVERY Runebind for the rest of the run by
  +2/+2 (each cast, each repeat; a later Tolan's Runebind starts at the improved value). The Whisper in hand, its
  granter's text and the hover preview all print the current value.
- **Whisper reactors.** Tamby: "When you cast a Whisper on this, get a copy of it. (Once per turn)" (Gilded: 2
  copies). Whisp: "When you cast a Whisper on a Dragon, also cast it on this." (Gilded: twice). Whisp's cast is a
  full cast of the same Whisper (it counts, and Runebind improves again); the echo casts never echo again. Whisp was
  archived 2026-10-23 (no longer in Set 3; only old saves, snapshots and replays still hold it).
- **Whisper tiers** (owner 2026-10-16, R-WHISPER-TIER-01). Every Whisper has the tier of the Whisper minion that owns
  it (derived from data: Tome 1, Seed 1, Runebind 2, Bait 2, Clutch 4, Ripple 5, Well of Dragons 5, Warding Call 5;
  the lowest if several minions own one, Tier 1 if none does). A Whisper minion granting its **own** Whisper is never
  gated: a Tier 5 Dragon on a Tier 4 board still grants it. **Tamby's copy is exempt too** (owner 2026-10-16: it copies
  a Whisper cast on it even above your tier). **Every other way of getting a Whisper** (Jar of Secrets, Woozy's
  Avenge, and any spell, Equipment, Echo, Shout, rune or hero) only gives Whispers of tier <= your
  current shop tier, in every phase. A random roll draws (seeded) from those Whispers whose owning minion is in the
  run's set. Spells and Equipment give a Whisper no tier of their own.

### Set 3 Dragon Epic runes for Whispers (owner 2026-10-21; R-RUNE-LASTING-WORDS-01, R-RUNE-TWIN-TONGUES-01, R-RUNE-OPENED-VAULT-01, R-RUNE-BEQUEATHED-SECRETS-01)

All four act in the Shop, where Whispers are cast from hand. "Cast from hand" means the player's own cast of a Whisper
card, and each Yazzus or Opened Vault repeat of it; a copy cast by a rune or a minion (Twin Tongues, Whisp, Tamby) or
a combat cast (Whaloo) is not from hand.

- **Lasting Words**: "The first Whisper you cast from hand on each Dragon each turn is permanent." Hum's keep,
  per Dragon: stats, the Whisper's keyword and Seed stacks all stay. Each Dragon re-arms at the turn flip; a repeat is a
  second cast and is not kept. The first cast spends the latch even if it had nothing to keep (Ripple).
- **Twin Tongues**: "Whispers cast from hand also cast on another friendly Dragon." Each targeted cast from
  hand is cast again on one random other friendly Dragon it may land on (seeded), once per copy of the rune. A full
  cast (counted, Tamby / Whisp / Runebind see it). No other Dragon, or an untargeted Whisper: no copy.
- **Opened Vault**: "Get a Shush. After you activate Jar of Secrets, your next Whisper cast from hand casts
  twice." Each Jar activation arms one charge (one at most), which waits across turns. The next Whisper cast from hand
  resolves once more on the same target, on top of Yazzus. A refused cast keeps the charge.
- **Bequeathed Secrets**: "The first Dragon you sell each turn gives its Whisper stat bonuses to your left-most
  Dragon permanently." The Whisper stats it carries now (this turn's temporary ones plus every one it kept) go to the
  left-most remaining Dragon as a permanent buff. The first Dragon sale spends the turn's charge even with nothing to
  give. The received stats are a rune buff, not Whisper stats.

### Set 3 Dragons: Whaloo, Falx, Queen Morro, Shush (owner 2026-10-14; R-WHISPER-03..07, R-SPELL-MORRO-01)

- **Whaloo** (T6 9/10): "When a Dragon attacks, cast **Runebind** on it. (3 times per combat)". Every friendly Dragon
  swing (Whaloo's own too) casts a real Runebind on the attacker, at most 3 triggers per Whaloo per fight; the cap counts
  down live on the card. The stats are combat-only; Runebind's improve is permanent and real time (the next cast this
  fight reads it, settle keeps it). Each cast counts as a spell cast. Whisp is cast on too when it lands on a Dragon; a
  Tamby target hands a copy to hand (once per fight). Gilded: a Gilded Runebind (double value and improve).
- **Falx** (T5 6/5): "**Whisper:** Trigger a friendly minion's **Shout**." Its Whisper, **Ripple**, re-fires the target's
  Shout through the shared Shout-replay path. A target with no Shout refuses the cast and Ripple stays in hand (the
  Resonance rule). A Gilded Falx's Ripple triggers the Shout twice.
- **Queen Morro** (T5 7/8): "Your Shop spells cast an additional time in combat." (Gilded: 2.) Owner 2026-12-11.
  While she lives, every Shop spell your side casts in a fight casts once more per Morro (two for a Gilded one), added
  like every other "additional time" source, each a real counted cast. Shop spells only (a spell of your Shop pool, an
  Ale, a card-minted Shop spell): never a Ruby, a Whisper or a Gift. Nothing in the Shop. History: 2026-10-14 every
  spell in combat, Rubies included; 2026-12-10 Shop spells cast from hand in the Shop.
- **Shush** (T4 5/4): "**Equip Jar of Secrets (2):** Get **3** random **Whispers**." "(2)" is the Gold cost (the Equip
  convention). The draws come from the Whispers of your tier and below (Whisper tiers, above) and follow every Whisper
  rule. A Gilded Shush's Jar gets 3 Gilded Whispers.
- **Gilded Whispers:** a Whisper from a Gilded source doubles its effect (and Runebind's improve) on every surface.
- **Buffs panel:** a Whisper's grant is its own row under the Whisper's name (name, count and amount; no expiry note, owner 2026-10-15).
- **Runebind's effect** (the owner's FX def `runebind`) plays on the target of every Runebind cast, from every source, in
  both phases.

### Set 3 Dragon batch 2 (owner 2026-10-15; R-DRAGON-GATHERER-01, R-DRAGON-GRAVUS-01, R-WHISPER-08..11, R-SPELL-MATRIARCH-01, R-IMMUNE-IGGY-01)

Gravestar Seer is archived. Chorus Drake, Flutterbutter and Transcendant (Set 2 Dragons) are also in Set 3, as the same
cards. New Dragons:

- **Gatherer** (T4 5/4): "**Rally:** Get a random **Dragon**." From the run's set pool, up to your tier, in both phases
  (a combat swing hands it over mid-fight). Gilded: 2. Archived 2026-10-23 (no longer in Set 3; old saves still resolve it).
- **Gravus** (T6 10/3 Taunt since 2026-10-23, Dragon and Undead): "**Taunt.** **Echo:** Give this minion's **Attack** to **2** friendly minions." Its
  Attack at death, to 2 different other friendlies. A combat buff in combat; permanent from a Shop Echo. Gilded: twice.
- **Well Watcher** (T5 8/8): "**Whisper:** **Discover** a **Dragon**." Its Whisper, **Well of Dragons**, needs no
  target. A Gilded Well Watcher's Well opens two Discovers.
- **Matriarch** (T6 4/12): "When you cast a spell, give your minions **+4 Health**." (+3 until 2026-11-29) Every spell: Shop spells, Gifts,
  Whispers, Rubies, in the Shop (permanent) and in combat (a combat buff). Gilded: +8.
- **Woozy** (T3 5/3): "**Avenge (3):** Get **2** random **Whispers**." Drawn from the Whispers of your tier and below. Gained in combat, they
  arrive in the next Shop's hand and follow every Whisper rule there (they fade at that turn's End of Turn if unused).
  Gilded: 2 Gilded Whispers.
- **Immune Iggy** (T5 7/2): "Immune while attacking. **(Twice per combat)**" Its first 2 swings each combat take no
  retaliation; the combat card counts down. Gilded: 4.
- **Hum** (T2 2/5): "The first **Whisper** cast on this each turn is permanent." Everything that cast gave it stays
  (stats, and a Seed's Echo as a permanent stack). Per turn (owner 2026-10-15); one switch (`HUM_PER_TURN`) makes it
  per game. Shop casts only: a Whaloo Runebind on Hum in combat stays combat-only. Gilded: the first 2.
- **Gardener** (T1 1/1): "**Whisper:** Give a minion "**Echo:** Summon a 3/3 Drake Pup with **Taunt**."" Its Whisper,
  **Seed**, grants the Echo until your next turn (a gilded Seed grants it twice). On Hum the Echo is permanent and
  stacks every turn with no cap (owner: "10+ stacks ... awesome overflow synergy"). Every stack is its own Echo: Echo
  multipliers repeat each, Pups past the 7th overflow (Overflow cards pay per Pup), a risen body keeps them for its
  second death, triples add the copies' stacks, and served boards keep them. The card prints "(xN)" and the buffs panel
  lists the stacks.

Owner additions the same day (R-WHISPER-12..14):

- **Bait Brood** (T2 2/4): "**Whisper:** Give a minion **+3/+5** and **Taunt**." Its Whisper, **Bait**: the stats and
  the Taunt last until your next turn (a Taunt the minion had of its own stays); a Hum keeps both. Gilded: +6/+10 and
  Taunt.
- **Hatcher** (T4 5/4): "**Whisper:** Get a random **Tier 1** **Dragon**. Improves every turn." Its Whisper (name
  pending, "Clutch" for now) gets a Dragon of exactly that tier from the run's pool. Tier 1 on play, one tier higher each
  Start of Turn it spends on the board (not in hand), up to Tier 6. Gilded: get 2.
- **Shelly** (formerly Whispwarder; T4 7/5 since 2026-10-27): "**Whisper:** Give a minion **Ward**." Its Whisper, **Warding Call**: Ward until your next
  turn; a Hum keeps it. Gilded: Resilient Ward instead.

### Set 3 Dragon runes, Basic (owner 2026-10-21; R-DRAGON-RUNES-BASIC-01)

Eleven Basic Runeforge runes, Set 3 only, offered only when Dragons are in the run (All-types counts as a Dragon). Each
copy held pays its own share. Buffs are permanent in the Shop and last the fight in combat.

| Rune | Text | How it resolves |
| --- | --- | --- |
| Runic Primer | Get 2 Runebinds. Repeat each turn. | 2 Runebinds when you take it (over the hand cap only at that moment) and at every Start of Turn. A rune source, so nothing below Shop Tier 2 (Runebind's tier). |
| Loose Tongues | Whenever you play a Dragon, get a random Whisper. | A Dragon played from hand (the Shop's play); the Whisper is from your tier and below. |
| Clear Voices | After you cast 3 different Whispers from hand in a turn, gain 2 Gold. Once per turn. | Counts distinct Whisper names; repeats of the same Whisper count once. |
| Spell-Fed Scales | Whenever you cast a Shop Spell, give a Dragon +6/+7 | Any caster, both phases (R-SHOPSPELL-01). A random friendly Dragon. |
| Borrowed Flame | Whenever you cast a Whisper on a Dragon, give it +1/+1 and improve this. | Every cast that lands on a friendly Dragon (hand, Whisp, Whaloo in combat). The value improves by 1 per trigger, permanently and in real time; the text prints the current value. |
| Spell Tempering | After you cast 4 Whispers, permanently improve your Shop Spells by +1/+1. | A running meter over every Whisper cast (both phases); every 4th raises spell power. The badge counts x/4. |
| Open Treasury | Get a copy of the first Shop Spell you buy each turn. | Either buy path (the spell slot or a spell in the row). |
| Deep Breaths | The first 2 Dragon attacks each combat cast Growth. | Per side, per fight; each swing counts. |
| Defiant Wings | Start of Combat: Give 2 Dragons +3/+6 and Ward. | 2 different random friendly Dragons. Twilight repeats it; Combat Prowess replays it in the Shop. |
| Final Utterance | Avenge (4): Get a random Whisper and a Shop Spell | Combat only (Avenge). Fury doubles it. |
| Ember Inheritance | After your first Dragon with Echo dies each combat, give its Attack to your left-most Dragon. | The first friendly Dragon carrying an Echo to die; its Attack at death goes to the left-most living friendly Dragon. |

### Set 3 Dragon runes, Epic A (owner 2026-10-21; R-DRAGONRUNE-A-01..06)

Seven Epic runes, Set 3 only, offered when Dragon is one of the run's tribes.

- **War Council** (5): Start of Combat, cast Runebind on 3 different random living Dragons (all of them if fewer). Each
  is a real combat Whisper cast (counted, Morro-repeated, Whisp-echoed, its improve permanent), so each lands at the
  live value. Twilight repeats it. Per copy: another 3.
- **Growing Inferno** (5): every friendly Dragon swing casts Growth (the rune casts; a Gilded Dragon does not double it).
  Combat buffs, no cap.
- **Secret Exchange** (4) and **Wyrm's Hoard** (4): count CARDS cast from hand (a Yazzus repeat is the same card; a
  rune, minion, Equipment or Whisp cast is not from hand). Every 3 Whispers: Discover a Shop spell. Every 3 Shop spells
  (never a Whisper, Gift or Ruby): your Shop spells +1/+1 for the run. The count banks across turns.
- **Runebound Brood** (4): a Drake Pup you summon, in combat or the Shop, casts Runebind on itself. In the Shop its
  stats follow the Whisper rule (until your next turn).
- **Unbroken Scales** (5): the first 2 times your Dragons lose Ward in a fight (2 for the whole side, not per Dragon; a
  return does not refill it), that Dragon gets +10/+10 and Ward. It plays as break, buff, Ward back. Two copies: still 2
  fires, +20/+20 each.
- **Runic Transposition** (4): a Whisper that gives a Dragon Health also gives it that much Attack, on top of its own
  Attack (+2/+3 becomes +5/+3), part of the Whisper's own grant (temporary with it; a Hum keeps it).

### Set 3 Kobold runes (owner 2026-10-22; R-KOBOLD-RUNES-1022-01..04)

Five runes, Set 3 only, offered when Kobold is one of the run's tribes. Each copy held pays its own share.

- **Refreshing Rubies** (Basic, 2): "When you Refresh 4 times, get a Special Ruby." Counts every Refresh you press, a free
  one included (the Rosey / Indy meter); the new turn's Shop and rune, hero or spell refreshes do not count. A running
  meter: it carries across turns and repeats. The rune shows a plain N/4 counter.
- **Ruby Sales** (Basic, 1): "When you Sell 3 minions, get a Special Ruby." Every minion you Sell counts (board or hand,
  a spell that Sells included). A running meter with a plain N/3 counter.
- Both pay one Special Ruby (R-RUBY-SPECIAL-01). They respect the hand cap: a full hand gets nothing.
- **Goleming** (Basic, 2): "Avenge (5): summon a Gemheart Golem and cast 6 Rubies on it." Combat only (Avenge); Fury
  repeats it. A plain summon: on a full board the Golem is lost, and its Rubies with it. The Golem casts 6 plain Rubies
  on itself (real casts: your Ruby strength, Rosey and Rosey's Garden all count them). The Golem lasts the fight.
- **Red Start** (Epic, 3): "Start of Combat: cast a permanent Ruby on your Kobolds." One Ruby on each living friendly
  Kobold (All-types counts). A **permanent Ruby** keeps its stats after the fight: they carry back to the Shop board
  (the Combatative Rubies rule). Twilight repeats it. No Shop replay.
- **Rosey's Garden** (Epic, 3): "When you cast a Ruby, give a random minion +4/+5 permanently." Once per Ruby cast
  (two Rubies is two), in the Shop and in combat, to a random friendly minion. Permanent in combat too (it carries back).
  Bounces and Double Trouble's self-Rubies are not casts. The +4/+5 is a plain buff, so it never triggers a Ruby effect:
  Rosey and the Garden cannot loop.

### Set 3 Dwarf runes (owner 2026-10-23; R-DWARF-RUNES-1023-01..02)

Two runes, Set 3 only, offered when Dwarf is one of the run's tribes.

- **Last Call** (Basic, 2): "After you Sell 3 minions, your next Dwarven Ale casts twice." Every minion you Sell counts
  (the Ruby Sales meter). Every 3rd sale arms a charge; the next Dwarven Ale you cast from hand spends it and casts one
  more time (one more per copy held). An Ale in hand shows the x2 while armed. Only a hand cast spends it; a non-Ale
  spell never does; the charge waits across turns. At most one charge waits at a time. A running meter with a plain N/3
  counter. Its id is `rune_last_call_set3`: the archived Set 2 Avenge rune `rune_last_call` keeps the old id.
- **Return Customers** (Epic, 3): "The first 2 Dwarves you Sell each turn return a plain copy to your hand." Each of
  the turn's first 2 Dwarf sales (All-types counts; other sales do not use a slot) returns a fresh copy: not gilded, at
  its printed stats. One copy per rune copy held. A full hand gets nothing (the sale still uses its slot). Resets each
  turn; the rune shows a plain N/2 counter counting up.

### Set 3 Undead new-concept runes (owner review 2026-11-23; R-SET3-UNDEAD-1123-01..09)

Nine runes, Set 3 only, offered when Undead is one of the run's tribes. Each copy held pays its own share.

- **Shallow Graves** (Basic, 3): "The first Undead you buy each turn gains Rise." Buying only (Shop). A non-Undead buy,
  or an Undead that already has Rise, does not use the charge. The rune shows 1/1 while ready and 0/1 once spent.
- **Grave Tithe** (Basic, 2): "After 3 friendly minions Rise in a combat, gain 2 Gold next turn. (Once per combat.)"
  Combat only: the 3rd friendly Rise of a fight banks the Gold; more Rises pay nothing more.
- **Dead Weight** (Basic, 3): "Overflow: give your Undead Aura +2 Attack." Every friendly Overflow, in the Shop and in
  combat (the Lantern channel: permanent from either phase).
- **Rank and File** (Basic, 2): "Footmen and Spear Wardens you summon have Taunt." Every friendly Footman and Spear
  Warden has Taunt: board, hand, later arrivals, combat summons, and a Rise or Rebirth return.
- **Bone Pile** (Basic, 3): "Start of Combat: summon a Skeleton for every 2 Undead you control." Your living Undead
  are counted once when it fires (rounded down by 2). Plain summons: a full board overflows them. Twilight repeats it;
  the Shop's Start of Combat replays (Combat Prowess) summon real Skeletons.
- **Second Burial** (Epic, 4): "When a friendly minion that already Rose dies, summon a Skeleton with its Attack." The
  death it Rose from does not count. In combat "already Rose" means this fight; in the Shop, a body that came back by
  a Shop Rise. The Skeleton's Attack is raised to the minion's Attack (Auras on top).
- **Night Watch, Season 1** (Basic, 2): "Start of Combat: give all friendly Spear Wardens Rise." Moved from Epic
  2026-12-24. The Set 3 version below stays Epic.
- **Night Watch** (Epic, 3): "Start of Combat: summon a Spear Warden. It gets double its bonus." The Warden's death-count
  bonus counts twice: at its summon, and for every Spear Warden death that fight. Twilight repeats it; the Shop replays
  summon a real Warden with the doubled bonus.
- **Requiem** (Epic, 4): "Whenever your Undead Aura improves, give your Undead +1/+1 permanently. (5 times per turn.)"
  Any Aura rise (Attack or Health, any source, any phase) gives your board Undead +1/+1 permanently. The cap is **5 per
  turn, the Shop and that turn's combat together**; the rune shows what is left (5/5 down to 0/5). The cap is a
  builder call awaiting the owner. Its own grant never raises the Aura, so it cannot loop.
- **Undying Legion** (Epic, 4): "Avenge (5): get a random Undead minion and summon it from hand." Combat only
  (Avenge); Fury repeats it. The random Undead comes from your pool at or below your tier; then a copy is summoned from
  your hand the Spirit way (the card stays in hand). A full hand or full board: you keep the card, nothing is summoned.

### Set 4 Beasts: self-damage that never kills (owner 2026-10-13, R-WOUND-01)

The Set 4 Beasts hurt your own Beasts, in the Shop and in combat alike. **That self-damage never kills a Beast**:
each hit lands together with the Health the same effect grants, so a 1-Health Beast takes the hit (its
damage-taken triggers fire) and ends net neutral.

| Card | Text | Gilded |
| --- | --- | --- |
| Hawg (T1 1/2) | Shout: Deal 1 damage to this and give your Beasts +1 Health. | the whole effect twice |
| Apua (T2 3/3) | When your Beasts take damage, this gains +1/+1 permanently. | +2/+2 |
| Eatah (T3 4/5) | Taunt. Rise. Echo: Deal 1 damage to your Beasts and give them +1 Health. | the whole Echo twice |
| Alan (T5 5/6) | When a friendly Beast takes damage, give another friendly Beast +1/+2 permanently. | +2/+4 |

- **Damage-taken triggers fire in both phases**, for a landed hit from any source: an attack, a splash, Eatah's Echo,
  a Blaster or Fel Spikes Echo fired in the Shop. A Ward absorbs a combat hit (no trigger; the Health still lands).
- **"Permanently" means permanently.** Apua's and Alan's combat gains carry back to the run. A Beast killed by a real
  lethal hit is not saved by its own Apua gain.
- Alan never picks itself (R-TARGET-03), so its text reads "another friendly Beast".
- Each repeat (a Gilded Hawg or Eatah) is its own tick and its own wave, so the hits read one after another.
- **Beat order** (owner 2026-10-13): every hit lands first on its own beat (each Health visibly drops), then the
  damage-taken reactions one tick per fire, then each +Health one tick each. Never merged into one beat, in combat
  and in the Shop.

---

## Unverified / confirm

- **Starting Health divergence:** all heroes are 30 Health *today*, but the code comment notes it
  "will diverge per hero over time" — **(unverified — confirm)** whether any hero already differs.
- **Practice mode** is a lobby that "can't be lost" (unlimited health, longer
  per-turn clock) per the config comment — the exact per-turn clock difference is
  **(unverified — confirm)** against the recruit timer.
- **Practice Tribes** (2026-09-27, R-PRACTICE-SURGE-01): the Practice setup's multi-select "Tribes" row picks
  the run's active tribes outright (Normal = the usual seeded roll). With tribes picked, the run's pool is
  narrowed to those tribes plus neutral (a dual type counts when either tribe is picked; tokens stay), so the
  shop, Discovers, spells and random grants, and the hero, rune and quest tribe gates, all follow them.
