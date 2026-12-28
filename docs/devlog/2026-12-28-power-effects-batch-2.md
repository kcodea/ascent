# Hero power and Equipment effects, batch 2 of the effects overhaul

The five `power` effects Mike approved (R-FX-POWER-LOOKS-01), on batch 1's player (`packages/ui/src/moveFx/`).

- `powerLooks.ts`, `powerMoves.ts` and `powerPlays.ts` are this batch's own files. Two new moves follow the Equipment slot's square shape.
- **All of it draws in front**: the status bar covers the canvas under the cards, so nothing drawn there would show.
- **The names on the effects page were not where the game played them.** `equipment-spark` ("Equipment used") only played when an Equipment
  was gained, and a press on the slot played the hero power's effect. It plays for both now.
- **Used up** is a glow plus a CSS fade to grey. The sketch showed the picture coming back in the same loop. In the game that is the
  next turn, so the returning gold light is its own effect (`equipment-back`), played once the curtain is off the Shop.
- An Equipment with its own effect (`useFxId`, batch 7) no longer also gets the plain burst on its target.
