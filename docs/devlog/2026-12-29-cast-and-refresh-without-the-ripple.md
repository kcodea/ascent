# The no-target cast and Refresh without the clear ripple

Mike (2026-12-29): "i dont like its warping ripple effect. same with the shop refresh animation". He picked from ten moving ideas and set the dials himself.

- **Cast (`spell-light`, `moveFx/spellLooks.ts`).** The card shrinks to 72% where it was let go, turns to light and is gone. It is a copy of the held card: `holdSpent`
  takes it at the release, before the drag's body class comes off, and `playSpent` starts the effect one frame later, so the drop handler forces no extra layout.
  Without a copy (a repeat of a multicast, a watched cast) the same light opens on the bare place. `runSpellCastFire` picks it in place of `spell-sparks` when nothing was
  aimed at; a spell aimed at a minion keeps `spell-sparks`.
- **Aimed spells (`spell-sparks`).** Now "C, Spark puff" from the same page ("lets make C the new target spell effect instead of the bubble effect"): size 155% (of half a card), strength 70%, speed 130%.
- **Choose One spells (`choiceCast.ts`).** They had no cast effect: the drop only opens the choice. Now the pick that takes the card out of the hand is the cast. With no target, a copy
  of the picked option turns to light (`holdChosen`; it is drawn in further, so it ends as small as Gold Pouch). With an aim, the minion gets the aimed effect. The buffs of a picked
  option keep their own effect on the minions, because the light is in the middle of the screen. Spectators get the same without the copy.
- **Refresh (`refresh`, `moveFx/looks.ts`).** First two lines of light round the rim (short trails read as "blinky"), then his new pick: "B, light wash at 145% speed", one bar of light across
  the face with motes off its far end that last longer and fly further than drawn. The hover glow now fades in after the cooldown: snapping back on was a second blink.
- **Lesson: a copied card starts its CSS animations again.** The hand card's lift (`.dragshrink`) replayed on the copy and it jumped 37% bigger. `copyHeld` stops it.
- **Lesson: a copied picture is not loaded yet.** Its flat light is painted from the original first (`flatOf` looks in its cache before it asks whether the picture has loaded).
- The clear ripple is still in End Turn, Smart Refresh, the Shop upgrade, the Gold fuse and a few others: he was told and has not asked to change those.
