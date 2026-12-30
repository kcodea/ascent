# 2026-12-30: King Oona's banana becomes the High Lob

Casey asked to clean up King Oona's banana ("the entire essence fully in tact", current sounds kept) and to see it as a concept first.
From three flights the pick was **High Lob**, with the banana "turning over itself instead of rolling flat". Rule: R-OONA-BANANA-01.

**The approved page is the game's drawing.** `oonaLob/lobDraw.ts` is that page's own motion, number for number, as a pure function of time in
board units. `lobFx.ts` puts it on pooled sprites: one scene shared by every banana, one layer per kind of picture, so two Oonas and three
Beasts cost more sprites but no more layers.

Things worth knowing:

- **The banana is not redrawn.** Two of the approved painting's views are wrapped round a solid shape and turned in 90 baked steps
  (`art/tumble.webp`), so every step is the same painted skin. Eight moments of the turn are laid over each other per frame.
- **The `oona-banana` def stays.** `playDef` hands the picture to `oonaLob`, but the def still owns the three sounds and the 700 ms the
  number waits for (`projectileImpactMs`). Its old layers play only if the new pictures did not load.
- **The canvas cannot add light to the board.** It is transparent and lies over the page, so an "add" layer over bare table is only laid over
  it. The rim rings are painted paler and stronger than on the concept page to look the same.
- **The numbers are DOM and the splat is over them**, so the splat sheet (`art/pulp.webp`) has the Attack and Health cut out of it.
- Not carried over: Oona's small lean just before the shot. The game's moment starts with the shot, and waiting for a lean would move the
  sounds and the number.
