---
name: ascent-lobby
description: Implement or review ASCENT's asynchronous eight-seat lobby — seats, pairing, scouting, placement, rating, snapshots, bots, persistence, replay capture and playback. Use for lobby, matchmaking, ladder or replay work. Not for ordinary card effects.
---

# ASCENT Lobby & Replay

The live `Play` route is an **asynchronous eight-seat elimination lobby**. Read `packages/sim/src/lobby/`
before changing anything. The retired 17-round course still has constants in `CONFIG` (`courseRounds`,
`defaultLine`, `calibrationRounds`) — they are read by tools and non-lobby modes. **Never infer current
behaviour from a legacy symbol.**

## Load-bearing invariants

- Seat 0 (`s0`) is the live player. Others are `snapshot`, `hybrid`, `bot`, or `authored` (the Tutorial's omen
  seats, and **Practice's Bots option** — see below).
- **Practice is a configurable sandbox** (`run.practiceConfig`, owner 2026-08-24; setup screen
  `partyHome/ModeOptions.tsx` → `createLobbyRun(..., 'practice', cfg)`). The knobs: `opponents` (`players` = recorded
  seats, `bots` = seven authored scaling-omen seats from `lobby/practiceBots.ts`), `botDifficulty`
  (a `BotLevel` 1–10 since 2026-09-02; the dials per level are the `BOT_LEVELS` table — 1/3/5 are the retired
  Easy/Medium/Hard, 3 is the raw authored table, 6+ swap 1–3 omen slots for real utility minions from
  `UTILITY_ROSTER`, gated by unlock level + the bot's current tier, at the SLOT's stats with Venom pinned to 1
  Attack. Old 'easy'/'medium'/'hard' strings in saves/drafts go through `normalizeBotDifficulty`),
  `health` (`unlimited` = the classic invulnerability + round-15 curtain, gated in the reducer; `normal` =
  real elimination — the reducer gates now read `practiceConfig?.health !== 'normal'`), `timeMult` (feeds
  `practiceTimer`), and `tribes` (the picked run tribes, empty = Normal; `practiceTribes.ts`: `createLobbyRun`
  passes them to `createRun` as the run's tribes, and `poolOf` narrows the pool to them plus neutral for a
  practice run with picks. Replaced the 2x-weight `tribeSurge` on 2026-09-27; old drafts drop it to Normal), and `rank` (the Opponent
  Rank, owner 2026-10-13, R-PRACTICE-RANK-01: `all` = no band; a medal = that medal's `STRENGTH_BANDS` entry through
  `practiceStrengthBand`, applied inside `createLobbyRun`, so the table is the one a rated lobby of that medal
  seats; read old values through `normalizePracticeRank`). Practice is **always unrated**
  regardless of these (rating/upload gates key on `mode === 'lobby'`). There is no standalone `bots` RunMode —
  bots live inside Practice. **DEV ONLY: `setId`** (the Set row, 2026-10-26, `practiceSetOf`): a Practice game on a
  set other than the live one pins that set and seats ONLY generated seats stamped with it (`setScopedBots` ->
  `LobbySeatState.setId`, threaded into `hybridSeat` / `botSeat` / `autoplayRun` and the recording cache key); the run
  keeps `practiceConfig.setId` only then (`isPracticeDevSetRun`), which skips the Practice row + XP. Player builds strip it.
  A generated seat with no `setId` plays `createRun`'s default (the live set), so pass the set on any new door that
  seats generated seats on a non-live set.
- `DEFAULT_LOBBY_RULES`: `seatCount: 8`, `startingResolve: 30`, `startingArmor: 15` (only for seats with no hero;
  a seat that plays a hero starts on its hero's Armor via `seatStartingArmor`, R-LOBBY-SEAT-ARMOR-01), `maxRounds: 60`. The
  round cap is a **stalemate backstop**, not a course length.
- **Resolve each paired encounter ONCE** and apply both `playerDamage` and `enemyDamage` from that single
  result. The RULES are symmetric (R-SYMMETRY-01, 2026-10-13: both sides read, grow, show and carry back the same
  things), but the tie-break for simultaneous things (`CombatConfig.firstSide`) and the RNG draw order follow the
  labels, so a naive re-run with sides swapped is a different fight; only a swap that also flips `firstSide` is
  the mirror. Never re-resolve: take both damages from the one result (`enemyCarry` for the enemy seat).
  The run-end **fight-ledger play-out** (`lobby/fightLedger.ts playOutRunLobby`, 2026-09-22) does not break
  this: it resolves only the rounds the table never reached (after the player's elimination), on a CLONE, in
  the store's run-end path — never in the reducer and never against `run.lobby`. A reducer-side play-out
  collided with the balance instrument's own play-out once (devlog 2026-09-22-hall-of-champions-table-wins);
  keep it out of the reducer.
- Armor absorbs before Resolve. A seat at zero total is eliminated and takes a placement.
- Placement drives Rating. A lobby never reaches phase `victory` — `advanceCombat` ends every lobby at
  `gameover`, so a lobby win is placement 1, not a victory phase.
- **Quitting a rated game costs Rating** (R-RANK-05; off 2026-10-02 to 2026-10-11, ON again):
  `ABANDON_PENALTY_ENABLED = true` in `ui/src/rank/ratedRun.ts`. `store.settleAbandonedRun` (title Clear, `pickHero` /
  `newRun` / `startTutorial` over the save, `adoptCloudRun` replacing a different run) settles an unfinished rated
  save at the lowest open place (`abandonPlacementOf` = seats still alive) through the rank queue, tagged
  `kind: 'abandon'`. Save & Quit + Continue is not an abandon. A new door that overwrites or clears the save slot
  must call `settleAbandonedRun(savedRun)` first.
- **The ranked entry** (owner 2026-10-11, R-RANK-06; `ui/src/rank/rankedEntry.ts`): the Play card opens a
  confirmation, and only its "Yes" calls `startLobby`, which commits `rankedEntry` (ranked run id + seed + hero
  offer, in the store and in `ascent.rankedentry`). `pickHero` spends it (the run takes the entry's `runId`);
  `abandonRankedEntry` (hero select's two-press Back, Settings' Abandon match) settles it as an 8th via
  `settleAbandonedEntry`; a closed game boots straight back into the same hero offer (`BOOT_ENTRY`), and a live
  entry is RESUMED by `startLobby`, never re-rolled. A new door that opens the ranked hero select must go through
  `startLobby`, and a new door OUT of it must choose: `abandonRankedEntry` (costs an 8th) or `openTitle` (keeps
  the entry owed).
  **Opponents first** (owner 2026-10-31, R-RANKED-OPPONENTS-FIRST-01): `startLobby` picks the TABLE before the offer
  (`createLobbyTable`, no hero reserved), deals the three from the heroes no seat holds (`rankedHeroOffer`; the re-roll
  pool too, `heroRerollPoolOf`), and stores the table on the entry (`RankedEntry.table`); `pickHero` seats the player in
  it (`createLobbyRun` `seatOpts.table` -> `seatPlayerAtTable`, `RunLobby.opponentsFirst`). The deal is prepared in idle
  time while the confirmation is open (`prepareRankedDeal`); a pool still loading waits on `rankedEntryPoolGate` over
  the shut gate. The game session pins the table's keys at "Yes" (`gameSession.ts pinEntryTable`). Never re-pick a
  stored table; an entry without one keeps the old order. Ranked Duos does the same in the Worker (`deal_by`,
  `dealOffers`). Practice is unchanged.
- Lobby state is serializable; runtime seat drivers are reconstructed from serializable metadata.
- Missing snapshot data degrades deterministically — fill the seat, never shrink the table.
- **A save carries its seats' boards** (R-LOBBY-SERVE-01, 2026-10-17): `lobbySeatRecordings` (each recorded seat's run,
  each generated seat's built recording) is written beside every lobby save (`ascent.save.seatruns`, the cloud copy's
  `seatRuns` + `seatHybrids`) and restored at boot BEFORE any driver is built (`restoreLobbySeatRecordings`). A seat
  served by a stand-in must be visible (`lobbyStandIns`, telemetry `standIns`); a new door that resumes a lobby must
  restore the recordings first.
- **The pool is a rolling window** (R-POOL-ROLLING-01, 2026-11-15): only the newest 500 eligible runs of a set
  (`pool_runs.live`, by id; the number is `pool_live_limit()`, 250 until `2026-12-09-pool-live-500.sql`) are drawn,
  mirrored to the hub and ranked for strength.
  It is all SQL (`2026-11-22-pool-rolling-window.sql`); a new function that seats a table must filter
  `eligible and live`. Nothing is deleted, and a saved game carries its own table. The hub mirror drops runs in
  chunks (`deleteInChunks`: a Durable Object deletes at most 128 keys per call).
- **A run can be benched by hand** (R-POOL-BENCH-01, 2026-12-10; `2026-12-31-pool-bench-conductor.sql`):
  `pool_runs.benched` holds the reason, and a benched run is never `eligible`, so every `eligible and live` reader drops
  it. Whole runs only, nothing deleted. `pool_bench_matches(card, before, over)` lists the runs with a board that fields
  a card, was recorded before a time and has a round score over a limit; `pool_bench_card(..., reason)` benches them (an
  owner applies it). A file that replaces `pool_runs_upsert_from` must keep `eligible = excluded.eligible and r.benched
  is null`, or a benched run returns on its next upload.
- **The shared pool is WHOLE RUNS** (R-LOBBY-08, 2026-09-29): fetched as a uniform random sample of eligible runs
  (`pool_runs_sample` RPC, one row per run with every board; `opponentPool/poolFetch.ts`), checked complete
  (`isWholeRun`), registered all-or-nothing (`registerOpponentRuns`), cached as whole runs (cache v2). Never add a
  path that fetches or caches boards per wave, per page or with any row limit that can cut a run. Since P1.5
  (2026-10-28, R-EGRESS-05) the sample is asked as KEYS (`pool_runs_sample_keys`: the same draw, ids + a per-run `rev`)
  and only runs the device lacks at that `rev` are downloaded (`pool_runs_boards`); the rest come from the per-run
  IndexedDB cache (`opponentPool/poolRunCache.ts`). The answer must stay byte-identical to `pool_runs_sample`'s: keep
  `pool_runs__pick` a verbatim copy of the sample's picking block (`poolRunsDelta.db.test.ts` compares the texts) and
  never serve a cached run whose `rev` differs. A recorded seat
  serves EXACTLY its round-N board: the round number is the truth (`boardAt`: a hole in an old recording is an EMPTY
  board in the previous round's state via `emptyRoundOf`, never its minions; a round before the recording begins is an
  EMPTY tier-1 board; never a later round's); a later board appears only past the run's end (repeatFinal).
  EVERY round is uploaded, empty boards included (2026-10-17): an empty board is a wave of its run in the SQL
  (`pool_runs`, `pool_runs_sample`), `isWholeRun`, `registerOpponentRuns` and `playerRunsFrom`, but `pickOpponent`
  (per-wave opponents), the god-board sample and the strength scorer skip it. Never re-add an empty-board filter on
  a run path.
  Seat selection caps one player at `MAX_SEATS_PER_PLAYER` (2) seats, `MAX_SEATS_PER_PLAYER_SHORT` (3) only when two each
  cannot fill the table (tried inside the band before it widens; R-LOBBY-16, 2026-11-16), and seats at most two runs
  per strength tier (90-100, 80-89; `STRENGTH_TIER_LIMITS`, R-LOBBY-17), all without weighting the shuffle. The player's
  OWN runs are seated like anyone else's under that same cap (owner 2026-09-30); nothing excludes them (the client
  sends `p_exclude_user: null`, and `excludeOwnerId` is gone).
- **Pool lanes** (R-UNRANKED-05, 2026-12-02; R-UNRANKED-06, 2026-12-03): `pool_runs.pool_id` is the lane a run RECORDS
  into, `main` (Ranked) or `unranked:<trialId>`; the rolling window is per (set, lane). A draw with no `p_pool` is the
  Ranked lane only; `p_pool = '*'` (`ALL_POOLS` / hub `ALL_LANES`) is every lane, which only an Unranked game asks for
  (it takes the rejection sampler like Ranked; a single trial lane is shuffled whole). Seat selection filters by queue
  (`seatQueuePriority`): Ranked/Practice never seat an Unranked run, an Unranked table is a free for all (every run,
  no priority). A new door that seats recorded runs must go through `seatRunLobby` (or apply `seatableByQueue`); an
  Unranked door fetches with `ensureTrialPool` (`unrankedPoolRequest`). A change to the draw changes
  `workers/versus/src/core/poolPick.ts` in the same PR.
- **The game session + the pool mirror** (R-SESSION-CF-01, R-POOL-MIRROR-01, 2026-10-31): with the hub switch on
  (`/session/config`), a lobby / Practice game is a SESSION game for life (`session/sessionRemote.ts` `sessionGame`, kept
  per game id). Its Durable Object on the stable hub (`workers/versus/src/session.ts`) is its live host (`/session/<game>/ws`,
  `live_host = 'session'`) AND holds its per-round cloud save, its pinned table (opponent keys + seat recordings) and its
  run-end outbox writes + rating, flushed to Supabase in one key-gated `session_cf_flush`. Every session call that fails is
  made the old way at once (no data loss). The pool sample's two reads come from the hub's mirror, which must stay
  byte-identical to `pool_runs_boards` and draw exactly as `pool_runs__pick` (`core/poolPick.ts`; a change to the SQL draw
  must change the port in the same PR: `workers/versus/test/sessionCf.db.test.ts` compares them). A new run-end write must
  go through the outbox (`submitRunWrite`) to ride the session. The end's save-row CLEAR is the exception: the session
  flushes it before answering (R-SESSION-CLEAR-01, 2026-11-02), because the title's reconcile runs right behind it and a
  lingering row was adopted as Continue of the ended game (a loop). The client also never adopts a run it ended
  (`noteRunEnded` / `endedRunKeys` in `cloudSave.ts`); a new door that ends or discards a run must call `cloudSave.endRun`.
- **Board strength + rank bands** (R-LOBBY-09, 2026-09-30): a board's raw strength is its seeded win rate against the
  frozen reference set (`lobby/boardStrength.ts`, `strengthReference.v1.json`), stored with the board; percentiles and
  a run's strength (`pool_runs.strength`: its board-percentile average RANKED among the runs, so bands hold their nominal share) are derived server-side. Since 2026-10-06 (R-LOBBY-13) each run
  also has EARLY (rounds 1-9) and LATE (10+) ratings (`pool_runs.strength_early` / `_late`, stamped on boards as
  `runStrengthEarly` / `runStrengthLate`), and a band carries an `earlyWeight`: the band filters `matchScoreOf` =
  w x EARLY + (1 - w) x LATE (EARLY alone without LATE; the weighted strength without either). "Game strength" stays the
  weighted number. Since 2026-10-09 (R-LOBBY-15) a band may also carry an `overallCap` on the WEIGHTED `strength`
  (Bronze 40, Silver 60, Gold 75; exactly the cap is in; `runUnderOverallCap`), a HARD cap: `widenBand` carries it and
  a capped band's last step is the cap alone `{ min: 0, max: 100, overallCap }`, never null. Since 2026-11-17
  (R-LOBBY-21) the three medal bands also carry `peakCap: 90` on a run's PEAK (`pool_runs.strength_peak`, its best real
  board percentile from round 4 on, `PEAK_FROM_ROUND`; `runUnderPeakCap`), hard in the same way (`p_peak_cap`, `peakCapsMissing`,
  `runStrengthPeak`); a run delivered WITHOUT a peak (a server, hub or cache from before the peak SQL) is let through.
  Ranked Duos' recorded duo TEAMS are never scored: they use `duoRunInStrengthBand` (unscored = inside, no peak). A RATED lobby passes
  `strengthBand` (Bronze 0-20 w1.0 c40, Silver 10-30 w0.8 c60, Gold 10-50 w0.6 c75, Platinum the overall cap 80 alone, Diamond the
  overall cap 90 alone (R-LOBBY-22, 2026-11-17), none for Ascendant) to both the pool fetch (`p_early_weight` / `p_strength_cap`, each dropped for the session when the RPC lacks
  it; the cap then holds in seat selection, since every row carries `strength`) and
  `createRunLobby` (`runInStrengthBand`); unscored runs are OUTSIDE every
  band since 2026-11-16 (R-LOBBY-20), and a band that cannot fill the table widens +10 per capped side before generated seats. With no band the
  selection is R-LOBBY-08's, seat for seat. **One session can hold samples for several bands** (2026-10-13: Practice
  can ask for another rank): the loader fetches the wanted band's sample (`matchBand`; `poolBandFor` in
  `ui/src/boardStrength` decides which band is wanted now) and names the runs fetched only for OTHER bands
  (`foreignRuns`), which every table passes as `LobbySeatOptions.excludeRuns`. Registration only ever adds; never
  remove runs from the pool to "clean" it (a saved game may be seated from them). A new door that builds a lobby
  must pass those exclusions (`ratedSeatOptions` / `seatExclusionsFor` in the store), or a Practice game set to
  Bronze makes the next rated lobby easier. Your own boards are scored in idle slices from capture
  (`ui/src/boardStrength/`), never on an interaction path; the run-end freeze reads them. Never read `runStrength`
  in combat. **A stored score goes stale when combat changes** (R-STRENGTH-RESCORE-01, 2026-12-01): `npm run ship:rescore` fights
  the live boards again after a release that touches a combat file and writes the moved scores, strength AND round
  (R-LOBBY-23), for an owner to apply, with the full `pool_strength_refresh` in the same transaction
  (`npm run strength -- rescore`). Never end a scores UPDATE with `pool_refresh_dirty()` alone: an UPDATE of
  `boards` queues nothing for it, so the games keep their old ratings. A new file that a test fight runs through belongs in `COMBAT_FILES`
  (`apps/desktop/ship/shipLib.mjs`), or its changes will not trigger the re-score.
- **Strength v2** (2026-11-16, R-LOBBY-18 / -19 / -20, R-ENDSCREEN-SCORE-01; rules in `lobby/strengthV2.ts`, SQL in
  `2026-11-23-strength-v2.sql`): reference `set2-v2` (40 x 4 fights, rounds 1-15; `createStrengthProbe(board, ref,
  atRound)` scores a board at any round). Every LIVE run is ranked once per round with the board it fields: its own
  (empty = raw 0) or its final board CARRIED (`boards.strength_carried` on the final board's row, `{ ref, rounds }`).
  EARLY = rounds 1-9, LATE = 10-15, real and carried; Game strength = REAL rounds only. A run is scored only when
  COMPLETE (`runCompleteV2`); an UNSCORED run is outside every band (`runInStrengthBand`, the SQL draw and the hub's
  `pickRuns` together: change all three or none). A run that ended before round 7 is never SEATED
  (`seatablePlayerRuns` / `runCanBeSeated`; `playerRunsFrom` and `playerRunByKey` still find it, so a save or a
  replay never loses a seat). The database must rate a pool exactly as `rateRunsV2` does
  (`lobby/strengthV2.db.test.ts`). At run end a lobby game that reached round 7 is scored in full BEFORE it uploads
  (`shouldScoreRunEnd`, `scorer.enqueueCarried` + `rush`, store `runScoring`): the end screen locks Continue behind
  "Calculating Score" for at most `STRENGTH_RUN_END_WAIT_MS` (5 s); a game not done by then keeps scoring and uploads
  its BOARDS when it is (`STRENGTH_LATE_UPLOAD_WAIT_MS`), the rest of the run-end record goes out at the limit. A test fixture that must be seated needs 7 rounds,
  and a fixture seated inside a band needs `runStrength`.
- A generated (hybrid) seat is seated only if its RECORDING fields a board (`hybridSeat.canFieldBoard` checks a
  one-board `autoplayRun` prefix, not just the live bot). `autoplayRun` must answer every blocking modal a hero
  can raise (quest, Runeforge, `powerOffer`, Discover, chooseOne, target) or that hero records nothing — the
  Mimic bug (R-LOBBY-05). A player paired with a boardless seat fights the latest ghost, logged as a ghost fight.
- Do not synchronously rebuild seven runs inside a render or click handler. Warm expensive seats off the
  interaction path.
- Scouting reveals only recorded/intended information, never hidden future decisions.

## Replay: state replay, not action replay

Replays are **recorded frames**, not a re-simulation. Playback is a **pure renderer** — no `reduce()`, no
`simulate()`. This is deliberate: action replay was built and killed because re-deriving a run from
`{seed, actions}` diverges (a recorded 1st-place win replayed as a 4th-place death), and because it re-runs
against *today's* code, so any content change silently breaks every old replay.

- A shop frame is a projection of run state; a combat frame IS a recorded `lastCombat`.
- Deep-clone every captured frame — the reducer shares `lastCombat` by reference and combat mutates boards in
  place.
- Explicitly-undefined keys must travel as REMOVALS in a delta frame; `JSON.stringify` drops `undefined`, and
  a cleared field that survives serialization as "unchanged" is a real shipped bug class.
- Pacing is literal 1:1 — recorded deltas play verbatim. Speed changes resume the REMAINDER of the current
  step, never restart it.
- Frames carry a summon's committed board index; a projection that appends instead renders arrivals in the
  wrong slot and then snaps.
- Frames are persisted **per round to IndexedDB**, never to `ascent.save` (localStorage is synchronous and far
  too small). A chunk keyed `[runId, wave]` is written when the round closes and REPLACES its predecessor, so
  a mid-round flush converges instead of duplicating. Capture is best-effort: a storage failure downgrades the
  recording to `partial` and the run plays on. On resume, the restored rounds are spliced in front and the new
  session's frames are shifted along the cumulative clock — real time away must never become a replay pause.
- `partial` means "does not begin at round 1", not "was resumed". A partial recording must state its recorded
  RANGE up front; a rail that silently starts at R7 reads as filtering, not as missing capture.
- Three OPTIONAL side channels ride the recording (version stays 2; older recordings simply lack them): the
  `inspectTrail`, the `cursorTrail` (`[tMs, x, y]` viewport fractions, ≤20 Hz, capped at 6,000 per run) and a
  combat frame's stamped `odds` (`stampReplayOdds` after the deferred probe — absent at `faceOmen` time). The
  viewer backfills a missing Win % from the recorded rosters in idle time and marks it `~`.
- **The spectator stream** (`ReplayV2.stream`, R-REPLAY-STREAM-01, 2026-10-22; version still 2): the replay records the
  SAME cursor messages the live spectator sender broadcasts. One builder, `ui/versus/cursorSource.ts`, makes them;
  `spectateTap.ts` (the live sender) and `replay/streamRecorder.ts` (the recorder) both subscribe, so they cannot drift.
  Never add a second builder or a recorder-only field: change the message in `cursorSource.ts` and both get it. Storage is
  `sim/replayStream.ts`: one segment per round, delta-coded integers packed as zigzag varints in a base64 string (a JSON
  number array would cost several bytes per integer in jsonb), held card / aim only on change, overlay + Skip as events.
  Recorded for ranked lobby and Practice shops only (never combat, sandbox, tutorial, gauntlet or versus), on the frames
  clock (`replayClockAt`), in the per-round draft chunks (`chunk.stream`), shifted on a resume (`prependStream`).
- **Stream playback** (R-REPLAY-PLAYBACK-01): a replay WITH a stream plays the hand through the watch screen's own
  pipeline: `replay/replayStreamPlayer.ts` feeds the recorded messages into `spectate.ts`'s cursor feed (`ingestCursor`)
  on the replay clock (`setCursorFeedClock(replayClockMs)`), a fixed lead ahead, and `SpectatorCursor` draws it (mounted
  in `Game.tsx` while `replaySession.hasStream`). Drag frames land at their recorded tMs with NO ghost flight, through the
  watch screen's drop (`presentHeldDrop`); overlays and Skip go through `useReplayStream` into Recruit. Every seek calls
  `seekStream(t)` (clear the feed, rebuild from the last message at or before t). A replay WITHOUT a stream keeps the old
  path (cursor trail sprite + drag ghost). A new spectator feature must be added to the shared feed, never to the replay
  only, or the two drift again. Since PR 3 the uploaded replay leaves out `cursorTrail` when it has a stream.
- Playback fires the live `actionSfx` per APPLIED shop frame (never on a seek) and lifts a ghost's source card
  through the live `dragStore.drag` slice flagged `ghost` — never a parallel "held" state.

- **The viewer** (R-REPLAY-THEATER-01, R-REPLAY-SCRUB-01, R-REPLAY-TOOLS-01, 2027-01-02): `replay/ReplayTheater.tsx`, the spectate
  frame, over ONE timeline (`replay/replayTimeline.ts`: recorded Shop gaps, and each fight's own beats). Move the replay only with
  `seekReplayTo(ms)` and read it with `replayPlayheadMs()`; never by frame index. A fight is driven through `replay/fightSeek.ts`.
  Anything new that plays on its own clock in Recruit must stop while the replay is paused.

Spec: `docs/replay-v2-handoff.md`.

## Compatibility

- **Skins ride the recorded payloads (2026-09-28).** `RunState.cosmetics` (recorded at run start),
  `BoardSnapshot.cosmetics` (scoped to that board) and `LobbySeatState.cosmetics` (copied from the player run at
  lobby creation) are display-only and optional: absent = default art. Render them only through
  `packages/ui/src/skins/` (it applies liveness, the target check and the opponent toggle); never read them in
  combat or matchmaking.

- **Mid Game Strength and Final Board Strength (R-RESULTS-STRENGTH-MID-01, -FINAL-01, 2026-12-01)** are counts of
  fights, not ranks. A board fights the 100 FIXED boards of its round's set once (`strengthReference.rounds.v1.json`,
  rounds 1-15, drawn from the newest 500 games by `npm run strength -- roundsets`) and scores its wins plus ties
  (`roundWinsOf`). Mid Game = the average of a seat's rounds 7, 8 and 9 (`midGameStrengthOf`; none, shown greyed out via
  `midShort`, for a run that did not reach round 9). Final Board = the score of the board the recap SHOWS for the seat
  in the round it was fielded, or its round 15 board past round 15 (`finalBoardRoundOf`, `finalBoardSeatBoards`). The
  app scores them in the background (`roundScorer`, the sim worker's `ref: 'rounds'`); the record stores
  `midStrength` + `midRounds` and `finalStrength` + `finalRound`. Run Strength is stored but NOT shown on the recap.
  Never score a repeated final board as a Mid Game round, never read a RECAP number in matchmaking (matchmaking reads
  the pool's own per-game numbers, next bullet), and never draw new boards per fight (the same board must always score
  the same). Relevant Strength is gone.

- **The medals match on the two round scores (R-LOBBY-23, 2026-12-01).** Each recorded game carries
  `pool_runs.strength_mid` / `strength_final` (rows: `strength_mid` / `strength_final`; boards: `runStrengthMid` /
  `runStrengthFinal`; `PlayerRun.mid` / `.final`), derived on the server from each board's uploaded round score
  (`boards.round_wins` / `round_ref`, `pool_round_scores()`; TS twin `runRoundScoresOf`). A band carries `midCap` /
  `finalCap` (Bronze 40/40, Silver 55/55, Gold 70/70, Platinum 80/85, Diamond 90/95, Ascendant no band). A run WITH a
  `final` is judged by those two caps ALONE (`runInStrengthBand` -> `runUnderRoundCaps`; no `mid` = final alone); a run
  WITHOUT one keeps the earlier limits (min/max + early weight, overall cap, peak cap), which is what keeps every
  client / hub / database version mix working. The caps never widen (`widenBand` carries them). The same rule lives in
  four places that must change together: `strengthBands.ts`, the `case` in BOTH picking blocks of
  `2026-12-11-round-score-bands.sql`, the hub port `workers/versus/src/core/poolPick.ts`, and the pool fetch's
  arguments (`p_mid_cap` / `p_final_cap`, dropped for the session via `roundCapsMissing` on a server without them).
  `roundScoreBands.db.test.ts` holds SQL = TS for every medal; `sessionCf.db.test.ts` holds hub = SQL. Your own
  boards upload their round score with the game (`ownRoundWinsOf` -> `BoardUpload.roundScore`); `npm run strength --
  roundscores` writes the backfill / re-score an OWNER applies. R-LOBBY-17's tier limit still reads Run Strength.

- **Match details (2026-09-28)** are a RECORD, not a derivation: `buildMatchDetails` (lobby/matchDetails.ts) reads each
  seat's board through the lobby's own `prepare(round) ?? finalBoard()` ONCE at run end (store `matchDetailsOf`, in
  the deferred run-end blocks, before the fight ledger's play-out) and it is stored in `run_history.entry.match` /
  `practice_games.replay.match`. Readers go through `parseMatchDetails` (null for old records) and never touch a
  driver. It also carries each board's owned runes and each real run's ledger key (the Hall of Champions crown).
  A change to how a seat fields its board must keep that call the one the settle uses.

Changes must consider saved lobbies, replays, telemetry, Career/Recent Games, the End Screen, tutorial
authored seats, bot ladders, and remote snapshot availability.

Test determinism, odd survivor counts, rematches, mutual lethal, missing recordings, restoration, placement
ties, player elimination, and winner completion. Run focused lobby tests plus `npm run lobby`,
`npm run lobby:snapshots`, and `npm run replay`.
