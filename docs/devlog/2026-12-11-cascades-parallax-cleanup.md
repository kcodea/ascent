# Cascades parallax cleanup: the hillside behind the fallen slab (2026-12-11)

Owner: "the cascades parallax effect is a 6/10, please review it and clean it up". Rule: R-LOCATION-15 (new). Branch
`fix/cascades-parallax-cleanup`. Cascades is developer-only, so there is no patch note.

## What was wrong

Reviewed on an offline copy of the reveal's layer maths at five real camera positions, then on the real renderer.

- **The one that showed.** The fallen rune slab (piece 3) slides up to 150 px across the near hillside (piece 2) and stays offset for the
  whole rest. Behind it the hillside was pale cloud colour, and its outline followed the slab's own top edge, so a pale patch the slab's
  shape stood beside the slab from the landing to the end. Two causes: the hill polygon was traced round the slab, and the mirror fill
  (`reach` 44) ran out into `pushpull`'s flat average of everything near.
- **Why the proofs missed it.** `move-*-a` was drawn at pan -0.16; the reveal lands at -0.285 and starts at -0.46.

## What changed

- `layers.py` `cascades_specs`: the hill line goes straight on behind the slab; piece 2 has `reach=210, pull=.12`; a `clone` zone behind the
  slab takes open dune from up the slope.
- `layers.py` shared: `mirror(..., pull)`, the `clone` spec key, and `move-*-a` now drawn at the landing's camera.
- `lean` (new spec key, the Cascades only): colour more than 10 px outside a piece is flattened, so the longer fill does not grow the file
  (layer2 would have gone from 352 KB to 471 KB; it is 352 KB).
- Rebuilt `cascades/layer0..3.webp` and `data.webp`. At rest the layers still put the painting back together (mean 0.0008, 0.28% of pixels
  off by more than .08, as before).

## Looked at and left alone

- The mirrored strip at the frame's foot and right edge in the first third of a second after the landing: the shared camera and the
  layers' `MIRRORED_REPEAT`, the same in every location, mostly under the shards.
- The far aqueducts the owner's background redrew: they read as one ruin at the rest position.
- The bridge, the bluff's fade into cloud, the left arch, the corner rocks: clean at all five positions.

## Not checked

The owner has not seen it. No frame times were measured (art only: same sizes, same shader). 16:9 was looked at on the real renderer,
21:9 on the offline copy.
