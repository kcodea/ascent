# 2026-12-23: a minion played from the hand free falls onto the board

Mike asked for "a moment where we have an animation of that minion frame drop and free fall onto the board", tuned it in
a playable page, then by feel in the game, and signed off on the numbers in `freeFallMotion.ts` (`FREE_FALL`). Rule: R-PLAY-FREE-FALL-01.

- **`freeFallMotion.ts`** is the motion as a pure function of time: hang, throw, slot pull, brake, side lift, tilt, fall,
  press. **`freeFall.ts`** bakes it into Web Animations on the real board card, its shadow and its light, and owns the
  landing clock. **`coalesceDrift.ts`** is the new Coalesce (the "Drift" look). Its three lights are baked pictures
  (`npm run glow:coalesce`), so only the dust draws per frame.
- **The play counts at release, its presentation at touchdown.** Sounds and dust queue on `onTouchdown(uid)`. Everything
  the play sets off reads `fallLeadMs()`, mostly through `shopDestroyBeatRemainingMs()`, which every buff wave, stat hold
  and arrival already waited on. Something new that a play can set off must wait on one of the two.
- **Every path ends in a landing.** A card merged away in the same action, a cancelled animation or a missed commit lands
  at once or on a backstop timer, so a sound or a Discover can't be lost.
- **Layers:** `.app` is not a stacking context, so the warband row itself is lifted to z114 while something falls. Under
  that, the falling card slid behind the Shop row, the Gold and the seat rail.
- **Rapid input** (R-PERF-APM-01): no hang, no Coalesce, a 120 ms drop. **Reduced motion** keeps the old slide and
  plate dissolve.
- **Tuning:** Dev Tools > Free Fall (`FreeFallTuner.tsx`) has every value live, plus slow motion and a replay of the last drop.
  Only a DEV build reads tuned values.
- **The minion commit line is lower** (`playCommitLine` 2.6 to 1.48, owner-tuned), so a minion plays after less drag up.
