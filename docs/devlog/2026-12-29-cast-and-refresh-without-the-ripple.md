# The no-target cast and Refresh without the clear ripple

Mike (2026-12-29): "i dont like its warping ripple effect. same with the shop refresh animation". He picked from ten moving ideas and set the dials himself.

- **Cast (`spell-light`, `moveFx/spellLooks.ts`).** The card shrinks to 72% where it was let go, turns to light and is gone. It is a copy of the held card: `holdSpent`
  takes it at the release, before the drag's body class comes off, and `playSpent` starts the effect one frame later, so the drop handler forces no extra layout.
  Without a copy (a repeat of a multicast, a watched cast) the same light opens on the bare place. `runSpellCastFire` picks it in place of `spell-sparks` when nothing was
  aimed at; a spell aimed at a minion keeps `spell-sparks`.
- **Refresh (`refresh`, `moveFx/looks.ts`).** Two lines of light run round the rim (`pillMoves.ts` follows its long rounded shape), then the rim glows and lets go of dust.
- **Lesson: a copied card starts its CSS animations again.** The hand card's lift (`.dragshrink`) replayed on the copy and it jumped 37% bigger. `copyHeld` stops it.
- **Lesson: a copied picture is not loaded yet.** Its flat light is painted from the original first (`flatOf` looks in its cache before it asks whether the picture has loaded).
- The clear ripple is still in End Turn, Smart Refresh, the Shop upgrade, the Gold fuse and a few others: he was told and has not asked to change those.
