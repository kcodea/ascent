# The replay screen, rebuilt in the spectate frame (2027-01-02)

Owner: "massively improve the replay ui so that it fits better with the spectate ui etc. scrubbing and the round selectors
etc feel really really bad right now". Rules: R-REPLAY-THEATER-01, R-REPLAY-SCRUB-01, R-REPLAY-TOOLS-01.

## Why scrubbing felt bad

Four causes, all in how the old bar read the player:

1. A round's span ended at the fight frame's START, so the bar read full for the whole fight and no spot in a fight existed.
2. A seek always landed on a frame boundary and zeroed the step's progress: dropping the handle mid-think snapped it back.
3. `useCombatReplay` was never told about the replay's pause, so a paused fight played on.
4. Every step of a drag remounted the Recruit tree, and the floating bar and table covered the hand and the Tier button.

## What is there now

- `replay/replayTimeline.ts` (pure): one line for the whole game. A Shop frame owns its recorded gap; a fight owns its entrance,
  its beats (`replayBeats` + `holdMs`, the arena's own) and the time the recorded player looked at the result.
- `replayPlayer.ts`: `replayPlayheadMs()` and `seekReplayTo(ms)` work on that line. A seek inside the frame on screen does not
  bump `replaySeekEpoch`, so it costs no remount. `beginReplayScrub` / `endReplayScrub` hold and hush the game for a drag.
- `replay/fightSeek.ts`: the one seam between the player and the arena. Recruit lends `seekTo` / `skip` and reports the beat.
- `replay/ReplayTheater.tsx`: the screen, on `liveTheater.css`'s frame (`theaterFrame`, `setStageTheater`).

## Worth knowing

- While a drag crosses frames the game redraws when the hand rests (70 ms) or every 450 ms; the handle and the preview follow at
  once. Inside one fight it follows at 90 ms.
- The recorded player's own Skip still plays back when the replay plays INTO a fight, never on a fight the viewer opens.
- Idle gaps are still literal (owner 2026-08-19). Skip waits is opt-in.
- Gone: `RoundRail`, `ReplayOverlay`, `railPlacement`, the Replay Rail dev tuner, `.replaybar*` / `.roundrail*`.
- A canvas drawn in window px must wear `pixi-screen`, or the smaller game of the spectate / replay frame scales and moves it. The
  Runeforge scene did not (it sat up and to the right, in spectating too); `stageTripwire.test.ts` now checks raw WebGL canvases.
