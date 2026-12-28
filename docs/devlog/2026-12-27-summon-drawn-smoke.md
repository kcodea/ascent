# Summoning: Drawn, then Smoke

The owner picked concept F of "Summoning, round 2". It replaces the pop and the landing dust. Rule: R-FX-SUMMON-DRAWN-01.
Code: `packages/ui/src/drawnSummon/`.

- **Who gets it**: any minion put on a board that has no arrival of its own. In a fight, every body a `summon` event drew
  (`useCombatReplay.ts`, a layout effect on `visibleFrame`, so summons folded into a swing and withheld ones are covered). In the Shop,
  every minion the rendered row gains (`Recruit.tsx`, a layout effect on `displayBoard`, so End of Turn and held arrivals are covered).
- **Left alone**: out of the hand, a Rise or Rebirth coming back, a Duos teammate's board, a Start of Turn arrival (arcane dust), a gild,
  Quest evolves, and the player's own play and rearranging (landing dust).
- **Fallback**: with reduced motion, a Skip or no canvas it takes nothing, and the old pop and dust play.
- **One layer** under the cards holds every minion arriving at once. The pale light over a card is cut to its frame with the numbers left
  out; that outline is painted once per frame picture and lent to each play (`CardLightMesh.lendCard`).
- **First use** is measured on a production build: a hidden card is held at 0.4% opacity, not 0 (at 0 the browser drew all of it on the frame it
  showed: 15 ms), and the four card lights a full row needs are built at boot. Fights with the effect on and off then have the same frame times.
- **The slot** opens in 200 ms instead of 340 so the row is still when the minion shows, unless a slot beside it is closing in the same beat.
- **Two types**: one line each, and one sheet of smoke each.
- **Every type at once** (`universalTribe`): a soft rainbow. It was pale gold, which the owner said looked the same as a Dragon. It is still one line
  and one ring: the shader picks the color by where on the oval a pixel is (`wheel` in `summonDraw.ts`), so a full row costs the same as one color.
- **The smoke ring** is shared with the Echo skull (`felFire/smokeRing.ts`).
