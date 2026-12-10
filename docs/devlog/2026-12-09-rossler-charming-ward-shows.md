# 2026-12-09: Rossler's Charming Ward now shows (R-FX-WARD-GAIN-THEN-BREAK-01)

**Report** (player, Discord): "The ward given by Rossler's ability when a unit is being attack isn't visually showing (it
is working though)."

**Cause.** Charming logs `shieldUp` on the swing's target as the swing winds up, then at once the `shield` that spends
that Ward on the same hit. Both are result events, so `compileMoments` / `buildBeats` collapsed them into one beat. A
beat commits one frame, and that frame already had the Ward gone. The engine was right; only the grouping hid it.

**Fix (presentation only).**
- `wardGainSplitEnd` (choreo/hitReactions.ts): a result run that opens with `shieldUp` ends after that block when one of
  the warded bodies loses the Ward later in the same run. Used by both `compileMoments` and `buildBeats`.
- `wardGainAheadOf` (windupWaves.ts): the attacker parks at the top of its wind-up through the Ward beat, like it does
  for a wave volley, and strikes on its own damage beat.

A Ward that survives the swing folds as before. Same shape covers any future "Ward when attacked" effect.

**Not verified in a live fight.** Proven on the moment compiler with a real simulated Charming fight and unit tests; I
did not watch it play in the browser. Worth one look in game for the pacing of the parked swing.
