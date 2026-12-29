# The Gold counter: a real coin, and a fountain of them on a sale

Mike picked "Fountain" from eight moving sketches, with his own dials, and then a plain gold coin (no star, no pips) for the counter itself.

- `goldFountain/fountainDraw.ts` is the picture (a pure function of time), `fountainFx.ts` plays it. The dials are in `FOUNTAIN`.
- A rising coin is behind the counter. The counter is page, the coins are canvas, and the canvas below the page is also under the End Turn gem and
  the players' rail. So the rising coins are on the usual canvas with the counter's circle cut out of them (one inverse mask).
- `goldFountain/coin.webp` is a baked sheet: half a turn of a 3D coin in 40 pictures. Plain sprites, one draw call a layer.
- The counter's jump moved out of Golden Ale's file into `aleSigns/counterJump.ts`, shared by both, so they never fight over one element. It also
  dropped the counter's own shift on a phone (where it hangs from its middle), which would have thrown it out of its socket on every sale: fixed.
- The painted counter is solid, so its backdrop blur is gone.
- The old `coin` def stays: the Versus room uses it, and it stands in under reduced motion.

The number is stamped in: transparent text over a dark clipped background, with two static text shadows (the lighter floor, then the bright lip).
A `drop-shadow` filter was tried for the lip and lost its offset under the counter's scale. The Versus room sale still plays the old `coin` def.
