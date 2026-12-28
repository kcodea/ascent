# Avenge: Fist, then Frame

The owner picked concept M on the Avenge medallion page. Rule: R-FX-AVENGE-FIST-01. Code: `packages/ui/src/avengeFist/`.

- **It starts on the death, not on what the Avenge gives.** The payoff events come later, often do not name the copy that fired, and some Avenges
  (a Ward, a summon, Fodder) are never marked in the log at all. `avengePlan.ts` reads the log once per fight and counts as the card's tally does.
- **When the Avenge's result lands is unchanged.** At 1x a summon comes about 240 ms after the death and stats turn over at about 690, just after
  the flare at 600. No beat waits.
- **The fist** is the card's own medallion picture in one small shader (silver to gold, flash, shadow). While it moves, the card's own medallion is
  hidden, and comes back the moment the play ends or its minion leaves. The card's Attack and Health are cut out of it.
- **The tally** asks `tallyHold.ts` when to empty, so it follows the effect at any combat speed. Hero tallies keep their 380 ms.
- **Stood down for Avenge:** the shared medallion effect and the burst from the counter plate.
- **Cost** (production build, RTX 4090): the first play has one 14 ms frame; seven at once average 2.9 ms a frame against 2.8 idle, with a few single
  frames of 8 to 11 ms.
