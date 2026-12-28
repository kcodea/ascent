# Bloody Ale: "Raised High" (R-FX-BLOODY-ALE-01)

Owner approved concept P ("aewsome - lower the size of the sword by 10% and lets build it"). `packages/ui/src/bloodyAle/`:
`swordTiming.ts` (when, how high, which minions each cast reached), `swordDraw.ts` (the picture, a pure function of time), `swordFx.ts`
(the play), `swordNumber.ts` (the Attack, one step a cast, on the hit). The crystal sword is drawn by the Ales' shared
`aleSigns/signMesh.ts` (Golden Ale's, unchanged) from its own `sword.webp` (`scripts/bake-bloody-ale.mjs`).

What a later session would otherwise re-derive:

- **One play is one minion, however many casts are on it.** The card's lift is worked out from every cast at once, so a second cast never
  makes it jump and it always ends at scale 1. Only the independent `scale` property moves, so drag, slide and lunge are untouched.
- **The card is kept on the effect's clock.** A drop is a busy frame: the first tick counted it and the card's Web Animation did not, so
  the card slammed about 65 ms after its sword and light (measured at real speed; a slowed capture hid it). The first tick now counts
  only the time since the cast, and the animation's playhead is put back when it drifts more than 6 ms. Now within about 5 ms.
- **Side by side, cards rise 12%, not 20%.** The game's cards stand closer than the sketch's: at 20% each covered its neighbour's Health.
- **The plain `bloody-ale` def stays** as the look when the sword can not be drawn (reduced motion, a Skip, no canvas).

Cost, dev build at 360 fps: about 0.2 to 0.4 ms of script a frame, no long task, and nine casts at once keep every frame under 6 ms.
