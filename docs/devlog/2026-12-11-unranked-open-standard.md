# Unranked is open: the standard game (2026-12-11)

Owner: "okay let's put unranked in - for now, make unranked run the exact same ranked rules/snapshots at the player's
current rank settings for opponents". Rule: R-UNRANKED-07 (new). Branch `feat/unranked-open-standard`.

## What changed

- `UNRANKED_OPEN = true` (`sim/lobby/unranked.ts`). The tab unlocks, START works, the Aether Cup tip reads the switch.
- A new first entry in `UNRANKED_TRIALS`: `standard` (`STANDARD_UNRANKED_ID`), with `rankedTable: true`, no `setId` and
  no `rift`. The Summit Trial stays in the list with `enabled: false`.
- `rankedTable` means three things: `createLobbyRun` passes no rift (the run gets what a Ranked run gets),
  `seatQueuePriority` applies the Ranked rule (an Unranked-recorded run is never seated), and `ensureTrialPool` fetches
  nothing (the table is seated from the Ranked pool already on hand). `UnrankedTrial.setId` is now optional; absent is the
  live set, read at creation and pinned on the run as always.
- The store path is unchanged: `startLobby` already seats a trial with `ratedSeatOptions(profile)`, the player's medal band.
- Tested: the same seed and hero give the same set, rift, Armor and table, seat for seat, as a Ranked game; the run is
  still `queue: 'unranked'`, `lobby.unrated = 'unranked'`.

## What is still different from Ranked (flag to owner)

- The table is picked at the hero pick, not at Play (no OPPONENTS FIRST table), as every Unranked game was built.
- Boards record as `queue: 'unranked'`, `trialId: 'standard'`, so on the server they go to the lane `unranked:standard`
  and never feed the Ranked pool (R-UNRANKED-05, owner 2026-12-02). No Unranked game seats them either, today.
- No Account XP, Ranked XP or rank achievements (every unrated gate applies).
- The Aether Cup counts Unranked games, as designed on 2026-12-02; the tip now says so.

## Server

Nothing to apply. `2026-12-12-unranked-queue.sql` and `2026-12-13-unranked-own-pool.sql` are on live (ledger checked
2026-12-11). `2026-12-16-unranked-free-for-all.sql` is not, and the standard game does not need it (it never asks for
another lane).

## To bring a Location Trial back

Set the trial's `enabled: true` and the standard entry's to false (the tab offers the first enabled entry), and apply
`2026-12-16-unranked-free-for-all.sql` first.
