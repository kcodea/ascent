# 2026-12-21: Season 1, second planner pass (runes and Symphony)

Everything the owner committed to Live on the planner after the first Season 1 build: 19 changed runes, 8 new runes, Symphony,
and new texts for Apples and Bulwark. Still developers only. Full list: [`docs/season-1.md`](../season-1.md).

## What to know

- **A changed rule rides the shipped flag.** A Season 1 rune whose rule changed keeps the base rune's `combatFlag` and adds
  `season1: true`. Combat asks `s1Rune(side, flag)`, the Shop asks `s1RuneHeld(state, flag)`, so Cascades never takes the new path.
- **Exact-id helpers missed the forks.** `procRuneId`, `runeStacksOf` and `runeTally` compared ids exactly, so a forked rune
  lost its badge pulse, its second copy and its counter. They now fall back to the base id (R-S6-FORK-RUNE-01).
- **"Improves" with no number** means by the same amount again (owner ruling, Symphony).
- **High King** only gives its Brill now. The old extra effect is gone in Season 1 because the planner text dropped it.
