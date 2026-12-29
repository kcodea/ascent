# Defensive Ale: One Shield, Three Ways

Owner pick "E for defensive" (2026-12-27). Rule: R-FX-DEFENSIVE-ALE-01. Code: `packages/ui/src/aleShield/`.

- **The picture** is a pure function of time (`shieldDraw.ts`); the shield itself is a sign from the shared crystal module `aleSigns/`
  (Golden Ale's, R-FX-GOLDEN-ALE-01). This work added the `health` cell; `scripts/bake-ale-signs.mjs` bakes the picture.
- **Which minion belongs to which cast.** Records name a minion and a spell, never the cast. Your own cast splits the action's records
  by count and by repeats (`splitCasts`). Everywhere else gains arrive one minion at a time, sometimes cast by cast and sometimes minion by
  minion, so `flyShields` fills the first cast still in its froth that has room (three) and does not hold that minion yet.
- **The number steps, it does not roll.** `shieldNumber.ts` keeps what each minion still has coming, so two casts told separately at End of
  Turn go 8, 11, 14 instead of one jump at the end. In a fight `scheduleSteppedRoll` takes the length of a step.
- **Measured** (RTX 4090, dev build): three casts at once, nine shields, 2.8 ms a frame at the median and 3 ms at the 95th percentile, the
  same as an idle board. No long task.
