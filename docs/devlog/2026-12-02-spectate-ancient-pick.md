# 2026-12-02 — Spectating mid Ancient pick (R-SPECTATE-ANCIENT-01)

Owner: "bug - hopping into spectate during an ancient selection got caught here until the player picked an ancient".
The watch screen showed the board and the HUD but an empty Shop row and no choice, until the player picked.

**Root cause.** `AncientGate` starts the awakening only once the meter ring has settled (`useRingSettledSeq`, a
module-level counter that never resets for the page). After the page has seen any awakening, a NEWLY mounted gate with
an offer already open therefore starts in its FIRST effect pass (`go('omen')`, `body.ancgate` hides the Shop row, timers
queued). Dev StrictMode then runs the gate's unmount cleanup, which cleared those timers, and its effects again on the
same instance, whose `seqRef` still named the offer: the OPEN effect read the offer as handled and never restarted.
The gate sat in the omen (Shop row at opacity 0, no scrim, no choice) until the pick closed it. The choice's safety
net could not rescue it on a watch screen: it was keyed on the `offer` array, and every keyframe hands the spectator a
fresh copy of the run, so the ~10 s timer restarted before it fired. Reproduced in an isolated headless Chrome on the
dev server (watch a game mid-choice, leave, watch again, keyframes every 2 s): stuck in the omen for 65 s+.

A spectator was the natural victim (any earlier awakening on the page, their own game or a previous watch, settles the
ring), but the defect is in the gate. Note it needs the effects to re-run on the same instance (dev StrictMode); a prod
build mounts once.

**Fix** (`packages/ui/src/ancients/`):
- `AncientGate` unmount cleanup forgets the offer (`seqRef = 0`, `closingRef = false`), so a gate whose effects run again
  starts it over, and it clears the shared beat bus when the beat is its offer's (leaving a screen used to leave
  `settled`/seq 1 behind for the next screen, whose first offer is also seq 1, and that stale beat would also hold a
  Runeforge via `awakeningHoldsForge`).
- A WATCH SCREEN that first sees the run with the choice already open goes straight to the reveal (`awakeningEntry` in
  `ancientsFx.ts`, `isWatchScreenRun` = `runId` `spectate:*`), like every other open decision shown to the stands. A
  spectator watching when the meter fills still gets the whole awakening.
- `AncientOfferOverlay`'s safety net is armed per offer seq, not per array.

Test: `packages/ui/src/ancients/spectateAncientPick.test.tsx` (StrictMode mounts; fails on the old gate).
