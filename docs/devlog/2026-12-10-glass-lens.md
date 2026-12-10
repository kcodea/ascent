# The glass lens: bend the page behind an element (2026-12-10)

Owner, after seeing the ring's glass refraction: "what would be the cost of putting that glass refraction effect on
the simple glass card back and acually had it render in real time?", "Yes, build it", then "looks amazing! we will
want to use this effect elsehwere for certain things like spell effects, and more" and "Build the lens".

## What exists

- `packages/ui/src/glassLens.ts`: the reusable piece.
  - `lensFilter(spec)` returns a `backdrop-filter` value (`url(#…)`) for a look; put it on any element.
  - `spawnLens(opts)` makes a short-lived lens at a place on screen (screen pixels in, converted with the stage
    helpers), scales and fades it with transform and opacity, and removes it.
  - Shapes: `edge` (a slab of glass; the rim is an oval or the traced outline of a `mask` image), `dome` (a
    magnifying bead), `ring` (a ripple band).
- `packages/ui/src/glassPlate.ts`: the Simple Glass card plate, the lens's first user. DEV only and off by default.
- Glass Edge dev tuner: a "Simple Glass plate (spike)" switch with sliders, and a "Test lens" group that fires a
  Ripple, a Bead or a Glass disc at the middle of the window.

**Nothing a player sees has changed.** No effect calls the lens yet and the plate switch is dev-only.

## How it works

A `backdrop-filter` that names an SVG filter. The filter is one `feDisplacementMap` reading a small map image
(128 px on its short side, built on a canvas, cached by look) through `feImage`, sized in fractions of the element
so one filter fits any size. Colour fringes are three passes, one per channel.

## Limits that decide how to use it

- **Chromium only.** Safari and Firefox ignore an SVG filter in `backdrop-filter`. `lensSupported()` is false there,
  `lensFilter` returns '' and `spawnLens` returns null. Anything using a lens must read without it.
- **A lens bends only what paints under it.** Default `z` is 190 (over the board and cards in a run). The home
  screen's content sits higher, so a lens there needs a higher `z`; the tuner's test lens uses 9000. The first
  in-game check showed nothing for exactly this reason.
- **Backdrop roots.** An ancestor with a `filter`, `opacity` below 1, a `mask` or a `backdrop-filter` cuts a lens
  off from the board. The card cases are already handled for the frosted plate (styles.css `.plate-frosted`).
- **It cannot be bound from the FX workbench yet.** The FX engine is Pixi and sees only its own canvas; the lens is
  a DOM element. A binding (an FX def that says "spawn a lens here for this long") is the next step.

## Measured (RTX 4090, real Chrome, frame limiter off, elements moved from script every frame)

| Case | Frame time |
|---|---|
| 10 card-sized lenses, frost only (today's plate) | 0.23 ms |
| 10 card-sized lenses, bend + frost | 1.35 ms |
| 10 card-sized lenses, bend with colour fringe + frost | 4.0 ms |
| 40 card-sized lenses, bend + frost | 8.6 ms |
| 1 lens, 215 px to 1400 px, with or without fringe | in the noise (about 0.25 ms, same as no lens) |

So the cost followed the NUMBER of lenses, not their size, on this card. An earlier guess that it scales with area
was wrong by this measure. `MAX_LIVE = 4` caps short-lived lenses.

**What this does not show.** The timer is main-thread frame time, so it only sees GPU work once the pipeline backs
up; a single lens may cost more on the GPU than it appears. A lens animated by `spawnLens` runs on the compositor,
where this timer cannot see it at all. No weak GPU was measured, and that is where this would hurt first.

## The `lens` layer in the FX engine (same day)

Owner: "Yes, build it" (the workbench binding). `packages/ui/src/fx/primitives/lens.ts` is a new layer type,
`lens`, modelled on `screen`: it draws nothing in Pixi and puts a glass lens on the page at the layer's anchor.
It appears in the workbench's layer picker as **Glass lens** with the usual inspector (shape, size, refraction,
band, fringe, frost, life, grow from / to, fades, sits over or under the effects canvas).

- The instance owns the element (`openLens` in `glassLens.ts`) and moves it each frame with transform and
  opacity on the effect's clock, so it follows a travelling anchor, races with Skip and scrubs with the timeline.
- The LOOK is fixed for one play (it is a browser filter, built once). Only grow, fade and position animate.
- The canvas's place on screen is read once per play, never per frame.
- Stacking: 190 over / 105 under the main effects canvas in a run; 502 / 500 while the workbench is open.
- `defs/lens-ripple.json` is a starter effect, bound to nothing.

Checked in real Chrome: fired through `playDef`, the lens sat exactly on the anchor, grew 143 to 355 px, faded
and was removed at the end of its life. NOT checked: the layer inside the workbench UI itself, a lens over a
live board in combat, the under-effects depth in the workbench (500 ties the workbench's own layer).
