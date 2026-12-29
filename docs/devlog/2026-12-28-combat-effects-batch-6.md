# The fight's and the minions' effects (effects overhaul, batch 6)

The 20 approved effects of the groups `combat` and `card` are in `moveFx/combatLooks.ts` and `combatMoves.ts` (R-FX-COMBAT-LOOKS-01). Built on batch 5.

What a later change would otherwise find out again:

- **A keyword lost was never seen in a real fight.** A Tauntbreaker's strip is absorbed into its own swing, and the binding at `keywordLost` was only read off the event that leads a moment. The `keywordFx` channel (`choreo/channels/keywordFired.ts`) reads every event. A keyword with a travel of its own (Ward, Rise, Execute, Flurry, Critical Strike, Taunt) is left to that travel.
- **A look can sit on a part of a card** (`part`): the medallion's offset is measured against where the card is THIS frame, because a swinging card is nowhere near its slot.
- **A look can hold** (`rest` and the caller's `until`): the immune dome waits at `rest` until the attacker is home, 8 seconds at most.
- **The card's own animation could run late.** It started some frames after the effect's clock, so a Rebirth showed a blob of light before the body. It is set to the clock once, on the fourth frame.
- **The Starform that is pulled in is already gone** when the effect plays, so `goneToken.ts` stands a copy of it in its place.
- Gone: the blue-and-gold immune shield (`.immshield`), the Rebirth pillar and flash, and `immune-shield-dissipate`. The blue fire that burns a dying Rebirth body away stays: it was not on the page.
- The Shout and the medallion trigger are given 1.4 times the page's reach, because a medallion is smaller in the game than on the page.
