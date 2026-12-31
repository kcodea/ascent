# The rift countdown ("The failing seal")

The last seconds of a Shop turn are now a rift that the End Turn gem tries and fails to seal (R-RIFT-01). Mike picked it on a
concept page after about thirty rounds of notes and locked the numbers on 2026-12-30.

- **Where:** `packages/ui/src/rift/`. `riftTimeline.ts` is the whole story as a pure function of one clock (all of Mike's
  numbers are `LOOK`), `riftShaders.ts` and `riftDraw.ts` draw an instant, `riftStage.ts` owns the two canvases and the
  frame loop, `riftSound.ts` fires the sounds as the clock passes them, `RiftCountdown.tsx` decides when it is on the page.
- **Two canvases.** `under` lies behind every card and holds the seam plus the bent board; it redraws only what differs
  from the board art, so nothing else on the page can bend. `over` holds the beam and the light.
- **Built ahead.** Shaders compile in idle moments after the Shop first shows. A phone, a software renderer or a lost
  context keeps the crystal fuse. A machine that cannot hold 60 frames a second gets fewer pixels, never fewer frames.
- **Ready for the next step.** `riftMoment()` returns exactly what is on screen, so the move into the fight can open the
  live seam instead of cutting to a prepared one. That move is not built: the falling gate still follows.
- **Look at it without a graphics card:** a dev build with `?rift=soft`, then `__rift.pin({ t: 17 })` in the console.
- **Open:** `rift-beam-hit.mp3` comes from the Epidemic Sound library. Its licence for use in a game has to be confirmed,
  or the clip replaced, before a release.
