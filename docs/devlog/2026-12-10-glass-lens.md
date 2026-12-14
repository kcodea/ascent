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

## The band: a lens that runs along a path (same day)

Owner: "i want to add this lens ripple effect to the edges of a tendril effect", then "Yes, build it". The Glass
lens layer has a fourth shape, **band**: the bend runs along the fire's source-to-target arc.

- `bandMapPixels` / `openPathLens` in `glassLens.ts`: the map is drawn for ONE path (the element is the path's
  bounding box), so a band is built at fire time and never cached. Two looks: `wake` (a ripple beside the path)
  and `tube` (a glass rod).
- The layer rebuilds the arc with `pointOnTravel` from the two points `setAim` delivers plus the layer's own
  bow, which the player now hands every instance as `FxContext.travel`. So a band on a `travel` anchor lies on
  exactly the arc a ribbon with the same bow draws. No staged source and target = no band.
- Reveal: `withHead` uncovers the band as the head crosses (and a `segment` under 1 covers it again behind), by a
  gradient mask across the chord. A quadratic arc's distance along its chord equals its progress, so a straight
  cut is exact. The mask is rewritten per frame: a paint property, accepted for one short-lived element.
- Cost, real Chrome on an RTX 4090: building a band took about 5 ms of script when every pixel was tested
  against every segment, which showed as a 16 ms frame at the fire. Walking each segment over only its own
  pixels brought it to about 2 ms (map 256x143) and the slow frame went away. Four overlapping plays of
  `lens-wake` averaged 0.5 ms a frame against 0.25 ms idle.
- `defs/lens-wake.json` is a starter effect, bound to nothing.

NOT checked: a band next to a real tendril effect, inside the workbench UI, or over a live board. A band is not
scaled by its Size / Grow settings, and its bend strength follows Thickness.

## The band can follow a Beam (same day)

Owner: "whats the 'tendril layer' you mean stream? beam? do all of these have it?", then "Yes, build it". The
tribe buff tendrils are Trail layers (they ride the travel arc), but the Ancient tendrils are **Beam** layers, and
a Beam bends by its own Arc setting, rolled at random per cast in two of them. The band could not match that.

- `fx/pathShare.ts`: a Beam publishes the path it is drawing (ends, effective arc, reach) under the effect's root
  container, one record mutated per frame. The first Beam in an effect owns the slot until it is destroyed.
- `beamArcPoint` in `beamGeometry.ts` is the Beam's centreline (pinned to `writeBeamMesh` by a test).
- The band has a **Follow** setting: `travel` (as before) or `beam`. With `beam` it waits for the published path,
  lies on that arc, and its `withHead` reveal follows the Beam's own reach, so it uncovers with the Beam's ease.
- The Beam's animated waver is NOT followed (it moves every frame; the band's map is drawn once).

Checked in real Chrome on `ancient-tendril-death` (fixed arc 0.24) and `ancient-tendril-fortune` (random arc): the
band lay on the drawn beam both times, and the reveal's leading edge advanced 346 to 1148 px over the 1.2 s reach
and then held. Bolt (lightning) is still not followed.

## Glass built into the layers (same day)

Owner, after trying the standalone `lens` layer on a Beam with a randomised arc: "i need this effect not built just
as a standalone, but within the primitives themselves".

- `packages/ui/src/fx/glass.ts`: `GLASS_PARAM_SPECS` (a "Glass" group: Refraction, Glass width, Glass look, Colour
  fringe, Frost, Glass sits) plus two drivers, `GlassPath` (a band along a path) and `GlassRing` (a ring round a
  point). Refraction defaults to 0, where nothing is created.
- Beam, Trail (`ribbon`), Ring (`shockwave`) and Burst spread the specs and drive a driver from the numbers they
  draw with. Beam: its own ends and rolled arc, rebuilt whenever either changes (so each re-rolled cast gets its own
  glass, and each Beam in an effect has its own), uncovered with the beam's reach and faded with its brightness.
  Trail: the travel arc between the fire's staged ends, uncovered from the trail's tail to its head. Ring: ring 0's
  radius and fade by the shader's own steps. Burst: a ripple from each pop (`glassSize`, `glassMs`).
- `MAX_LIVE` 4 -> 8 so a fan of glass tendrils can show.
- Not followed: Beam waver, Trail wave / crackle / wander, rings after the first, Bolt.
- Measured in real Chrome (RTX 4090): no glass left after any effect ended; the frame that builds a glass ran
  6.5 to 9 ms for Beam / Trail / Burst and 25 ms once for Ring, against a 2.8 ms average.
