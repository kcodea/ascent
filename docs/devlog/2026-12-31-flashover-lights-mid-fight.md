# 2026-12-31: Flashover's fuse was missing in the fight it evolves in (R-FX-FLASHOVER-FUSE-03)

Casey: "flashover's animation doesnt work in combat?" It worked only for a Flashover that STARTED the fight as one.

- **Evolved mid-fight.** The replay's `cardIds` maps each uid to the card it entered the fight with. Flashover is only
  reached by evolving Smolder (Suulo), so in that fight its grants looked like Smolder's, `isFuseCast` said no, and the
  Dragon ribbon or, for a spell's Health (Growth), nothing at all was drawn. `fuseGiversOf(combat)` now collects every
  uid that is Flashover at some point, `ascend` events included. The old tests only used boards that began with Flashover.
- **Its own Health.** Flashover answering its own Health gain has `source === target`, so the log sorts it as a self-buff,
  which draws nothing. `groupBuffCasts` / `groupSelfBuffs` take the fight's givers and hand it to the fuse path instead,
  so it joins the same play (no spark, no flare) and the Attack waits for the ignite.

`cardIds` itself is unchanged: other lookups by card still see the starting form of a minion that evolves mid-fight.
Checked in the real game on a stepped clock with a hand-built fight.
