# One Ward that gathers out of light and goes with its minion

- Michael: "the ward deploy animation looks weird when buying and selling quickly". He then tuned a build on a concept page; those numbers are in `wardSnapDraw.ts`.
- **The cause**: the dragged copy of a card did not know its Ward was still forming, so it wore a finished one while the forming one went on over the empty spot.
  `Card` now takes `copyOf`, and the held copy waits like the card it copies.
- **One look for every Ward** (R-FX-WARD-SNAP-01). The calm one for a self-given Ward (`ward-gain-rim`) is gone; only its quieter sound is left (R-FX-WARD-OWN-01).
- **It follows the card** (R-FX-WARD-HELD-01) through `CardFollow` with `worn`. A held card is drawn over the usual canvas, so the Ward moves to the `above` canvas while it is held.
- **Trap**: each Pixi canvas has its own copy of a vertex buffer. A mesh that changes canvas must upload the whole buffer, or the new canvas shows old quads.
- **Trap for filming**: `CardFollow` keys its frame on `document.timeline.currentTime`. A tool that freezes that clock makes every follower stand still.
- Filmed in the game from Lastlight, Runes of Vanguard and Bastion, Warding Call, Warden, Foamguard and Orin. Speed on a real graphics card is not measured.
- **The break** is Michael's own build of a second page ("Blown to mist"): the glass swells white hot, melts in torn patches over 220 ms, and mist and motes are blown away from the hit
  for up to a second. The old plates and their picture are gone. The glass follows its card home from the lunge (`hold` in `primitives/wardSnap.ts`);
  each piece it lets go of stays where the glass was when it came off (`leftAt`).
