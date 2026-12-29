# Rune, quest and Ancient effects, batch 5 of the effects overhaul

The 12 approved effects for runes, quests, Ancients and the Discover (R-FX-RUNE-LOOKS-01), on batch 1's player.

- **New in the player** (`packages/ui/src/moveFx/`), for the batches after this: a look can name where its giver stands
  (`from`), how long after the last target the next one starts (`stagger`), and that it plays over a dialog (`above`). A call
  can give the colour (`colour`) and a wait (`wait`), through `playDef` too. A look's giver is followed as it moves.
- **Colours**: a rune's is read off its own picture once (`runeColour.ts`); an Ancient's is a short list there.
- **Shared trigger and trail code that changed**: `runeTriggerFx.ts`, `ancientProcFx.ts`, `buffFxRender.ts`
  (`playRuneBuffTrail` takes the rune, new `playRuneBuffUnit`), `fx/spellCastFx.ts`, `fx/runeCastFlourish.ts`, `Recruit.tsx`,
  `useCombatReplay.ts`. A number now waits for the new landing: 350 ms for a rune's trail, 190 ms for a tendril. The tribes'
  ribbons keep their 210 ms.
- **Two effects nobody had ever seen**: a quest completing and a quest's reward going off were bound since the start, but the
  fight can only play a bound effect on a minion. The quest's node plays them now (`questNodeFx.ts`).
- **Over a dialog**: the offer of Ancients lies over the board's effect canvases, so all but the flash was hidden behind it at
  first. Anything on a dialog needs `above`.
- **Removed**: the `discover-arrive` def and the Discover's dust dials, the cards' flight and tilt, and the player's badge
  bounce (the effect moves the badge itself).
- The saved defs of these ids now only supply their sounds.
