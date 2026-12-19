# Unranked queue and the first Location Trial (2026-12-02)

Owner (part 2 of the new mode structure): Unranked hosts fun / limited-time modes and Location Trials and never affects
MMR or rank; open matchmaking that PRIORITIZES snapshots recorded in Unranked, Ranked as the fallback, the same seat rules
otherwise; the first trial is The Outskirts (`set2`) with the Tier 7 rift; record each game's `queue` wherever results and
snapshots are persisted, for the weekly Aether Cup (part 3). Rules: R-UNRANKED-01..04.

What was built (on top of part 1, `feat/modes-unranked-learn`):

- `sim/lobby/unranked.ts`: `UNRANKED_TRIALS` (one entry, `outskirts-summit`), `currentTrial`, `trialById`,
  `lobbyQueueOf`, `unrankedSeatPriority`, `preferBy`. "The Tier 7 rift" is **Summit** (the only rift with Tier 7); it also
  gives +10 Armor, which is now given to every seat (`LobbyRules.seatBonusArmor`) so the sides stay equal.
- `createRun(..., opts.rift)` pins a named rift; `createLobbyRun(..., runOpts.trialId)` pins the trial's set, rift, `queue`
  and `trialId`, stamps `lobby.unrated = 'unranked'` and seats with `preferUnranked`. A trial never takes a ranked
  OPPONENTS FIRST table, and never mints a ranked `runId`.
- Unrated reuse: `lobbyIsUnrated` is true for `'unranked'`, so the rank request, abandon penalty, rank pin, Gold clock
  medal, Ranked XP and achievement gates all skip an Unranked game with no new code. `lobbyIsUnranked` tells the two
  unrated kinds apart where it matters (end screen reason, `rankSubmissionError`, Career `unrated` tag).
- Seat preference: a stable partition of the seeded shuffle (same trial, other Unranked, Ranked); with no Unranked runs
  the table is identical to Ranked's, seat for seat (tested).
- Queue stamps: `snapshotBoard` adds `queue: 'unranked'` + `trialId` to Unranked boards (in the snapshot jsonb, so the
  pool carries it to every client with no server change); run end sends `queue` on boards, Career and telemetry rows;
  `telemetrySourceOf` answers `unranked`, so the Balance Report (ladder rows only) ignores trial games.
- UI: `startUnranked` (store) + `startUnrankedThroughGate` (the gate and the location reveal, as Practice); the hero
  pick goes through the launch curtain's pool gate (`pendingMode` stays `lobby`; `pendingTrial` names the trial and
  `startLobby` clears it). `UnrankedPanel` (ModeOptions.tsx) shows the location's own painting, the rift on the kit's gold
  chip, the trial name and its rule rows; motion is one-shot transform / opacity only.
- Migration (NOT applied): `supabase/migrations/2026-12-12-unranked-queue.sql` adds `queue` to `boards`, `run_history`,
  `run_telemetry`. The client is safe before it (the outbox drops a missing column; the jsonb keeps the queue).

Open points left for the owner: Unranked games earn no Account XP; Ranked lobbies still seat Unranked (Tier 7, +10 Armor)
runs; generated seats in a trial record without the rift; the server's pool draw does not prefer Unranked runs (the
preference reorders the 150-run sample the client holds).
