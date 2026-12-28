# Champion's Ale: Rising Arrow

The owner picked concept E ("E for champions is amazing"). Rule: R-FX-CHAMPION-ALE-01. Code: `packages/ui/src/championAle/`.

- **The arrow** is one picture (`scripts/bake-champion-ale.mjs`) drawn by the Ales' shared crystal signs (`packages/ui/src/aleSigns/signMesh.ts`).
- **The lift** is worked out from every cast on the card at once (`cardScale`), so a cast that joins mid-lift never makes the card jump,
  and it always ends at exactly 1. It animates the independent `scale` property only, so drags, row slides and lunges keep their transforms.
- **The sketch's 8 px rise was dropped** for the same reason: `translate` belongs to the row slide.
- **The ring** spreads to about three quarters of the sketch's size, because cards stand closer together in the game.
- **Who casts it** never changes the look: hand and Equipment (`fireSpellCastFx`), a minion or a rune in the Shop (`fireOne`), End of Turn
  (`riseAtEnd`), and combat for both sides (`combatCast`). A cast with no place to come from has no stream: the arrow wells up under the card.
- **The old `champions-ale` def stays** as the look when the arrow can not be drawn. The cast sound never came from it, so it is unchanged.
