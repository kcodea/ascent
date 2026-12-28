# Spell and Ruby effects, batch 4 of the effects overhaul

The 11 approved effects for spells and Rubies (R-FX-SPELL-LOOKS-01), on the shared player from batch 1. They live in
`packages/ui/src/moveFx/spellLooks.ts` and `spellMoves.ts`.

- **Where a cast comes from.** Runebind's thread and the bounces need a start. `playDef` now takes an `origin` (the caster, or
  where a spell from hand was let go), and an aimed spell plays on its minion, so it follows the card.
- **Numbers wait for the landing.** `SPELL_HIT` holds when Great Pot and Runebind reach their minion. The Shop, End of Turn and
  combat all read it to hold back the new Attack and Health.
- **Lasso.** The card used to leave the Shop 200 ms after the beam. It now leaves at the tug (`LASSO_HIT`, 760 ms), and the whip
  sound moved to when the rope snaps tight. Several Lassos still start 300 ms apart, so five take about 2.3 s.
- **What stays behind the card.** Ribbons and hits draw in front. The rings did too at first and crossed Attack and Health, so
  they are behind, as approved.
- An effect whose card leaves the page now fades over 220 ms. It used to cut off, which showed on every Lasso.
