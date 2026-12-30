# Locations: how a place is made

A **location** is where a game is played. A location IS a set (`SetDef.location`): Set 1 is the Scrapyard, Set 2 The Outskirts, Set 3 The Underbelly, Set 4 the Rune Barriers (R-LOCATION-11; only Set 2 is live). Set 5 is Cascades, whose place is provisional (below).
Nothing in the engine knows about it. This is the playbook for adding one, and the rules the two we have taught us. History and
measurements are in the devlog (`docs/devlog/2026-11-24-*`); the rules are `R-LOCATION-01..08`, `R-COMPENDIUM-QUICK-01` and
`R-GOODLUCK-STAR-01` in `packages/rules/src/registry/approved/foundation.ts`.

## The sequence, and the file that owns each part

| Moment | What happens | Where (`packages/ui/src/`) |
|---|---|---|
| Gate shut | everything below is built, one small step a frame | `prepareReveal`, `warmAtmosphere`, `warmRipple` |
| Crystal breaks | its heart sweeps ahead like a comet, pieces of the place pour off it, it lands, a wave welds the place | `locationReveal/revealTimeline.ts` (time), `revealGl.ts` + `revealShaders.ts` (picture), `revealSound.ts` |
| The name | letters rise, the announcer speaks, a parchment drops for each tribe | `revealPlayer.ts`, `locationReveal.css` |
| Into hero select | a wave from the landing point washes it in | `heroArrive.ts` |
| Hero select | the same painting, blurred and alive (mist, sway, water, flicker, motes, lean) | `placeGl.ts` (`Place`), `atmosphereGl.ts`, `LocationGround.tsx` |
| Parchments | hang down the right side; each opens the quick Compendium on its tribe | `LocationPosters.tsx`, `quickBook/` |
| Select Hero | one ripple out from the button; behind it the hero is there in their frame | `heroRipple.ts`, `hero-select/heroRippleTiming.ts` |
| The hero speaks | the frame charges; the run is built as they finish | `hero-select/heroLine.ts`, `launchCharge.ts` |
| Into the game | the frame opens past the screen onto the board; motes drift down | `heroRipple.ts` (`open`), `HeroLaunchCurtain.tsx` |
| Good Luck | a comet off the hero lights the words, dust streams into the End Turn crystal, the clock starts | `goodLuck/luckStar.ts`, `GoodLuckIntro.tsx` |

Live modes go through one seam (`versus/versusStore.ts` `driveGates`, pure part `versusReveal.ts`). The server holds the pick clock
for it (`versusHeroSelectMs`), so **a Worker deploy is part of shipping a change to its length**.

## Season 1's places (live with Season 1)

Season 1 is played at three places, each its own set (`SEASON_PLACES` in `locations.ts`): Cascades (`set7`, the same place as
Season 0's `set5`), The Sunken Archive (`set8`) and The Emberforge (`set9`). The two new ones are cut the Cascades' way: rigid
pieces on three depths, the owner's own background behind them. The Emberforge's ground is a `floor` and The Sunken Archive's is a `lake` (both below).

| Place | Its own idea | Parchments | Sounds |
|---|---|---|---|
| The Sunken Archive | `ink`: the ribbons rising from the books weave, and gold runs up them | The Outskirts', Undead from The Underbelly | ride, ambience and announcer line, approved 2026-12-22 |
| The Emberforge | `forge`: every fire swells, and the swell runs out from the anvil; lava for water | The Outskirts', Undead from The Underbelly | ride, ambience and announcer line, approved 2026-12-22 |

Cascades still has no ride or ambience of its own.

**A lake from edge to edge (`LocationDef.lake`, R-LOCATION-17).** A flat backdrop at depth 0 suits cloud and sky. Where things STAND in the ground, the ground needs their depth or every foot slides:
The Sunken Archive was refused for it ("it looks TERRIBLE", 2026-12-29). `lake` makes the ground read the depth map (`lakebed()` in `layers.py`: linear down the water, constant across each upright
thing, easing only over cliffs) and is itself the middle piece's depth. A foot in water fades out over its own strip of water. `watermap.py` marks what covers the lake (`covered`; run it AFTER `layers.py`).

**A floor that comes toward you (`LocationDef.floor`, R-LOCATION-17).** The same, without the lake's look: The Emberforge's road and lava (`forgebed()`). Terys Gate has no pieces, so its depth map alone gives it
parallax (`courtyard()`): the gate, its wings and its stairs are one thing that never bends, and the court comes toward you from their foot. The Underbelly's is `grotto()`. **To redraw only a depth map** over the
shipped layers, no painting needed: `python3 scripts/locations/layers.py <place> <scratch folder> depth`. Then give every light the depth of what it is painted on.

## A location that is not finished (Cascades)

A set can be given its name (`SetDef.location`) before its place is finished. **In a player build it fails soft, and it never borrows
another place's art**: `locationOfSet(setId)` answers `null`, and every reader takes the null (the Cascades' parchments, shared with
The Outskirts on the owner's word, are part of its place, so a player build shows none of them either):

| Moment | With a place | With a name only (Cascades in a player build) |
|---|---|---|
| The gate | the crystal breaks and travels to the place | the gate closes and opens as it did before locations: no travel, no name, no announcer line |
| Hero select | the painting, alive, behind the heroes | the plain hero-select backdrop |
| Parchments | one a tribe, down the right side | none |
| Quick Compendium | opens from a parchment, on its tribe | no parchment to open it from; the full Compendium is unchanged |
| In the game | nothing differs | nothing differs |

**Cascades is LIVE in every build since 2026-12-15 (R-LOCATION-16; owner: "fix the cascades parallax - it isnt working, and i want it
to work").** It was PROVISIONAL from 2026-11-29, and stayed so when the set went live on 2026-12-14: the shipped game (v0.2.32) took the
null and showed no travel, no parallax and no parchments for the live location. The `provisional` mark is off `CASCADES`
(`locationReveal/locations.ts`; still its own const beside `LOCATIONS`), so `locationOfSet('set5')` answers it in a player build. The
table above now describes only a def that carries `provisional: true`; none does today. What it has, and what it still waits for:

- **Has:** the pieces (`cascades_specs` in `layers.py`: rigid, the Rune Barriers' way), every cut proofed on magenta, the water map,
  the lights (each overlaid on the painting and corrected), the hovering islands, the wind, and its own idea (below). The three maps and
  the prompt are with the owner (`Locations/TheCascades/parallax/`, `Locations/background-prompts.md`).
- **Its pieces.** 1: the aqueduct bridge from where it leaves the mountain, the ruin on it, the sand ramp, the rune bluff it lands on. It
  is a plane receding from that joint (`row: { depth: -0.011, slope: 0.2 }`, so depth 0 at x = 0.615 and left of it, clamped), which is
  why nothing tears where bridge meets mountain; its lights carry the plane's depth at their own x. 2: the near hillside whole, and the
  right arch on its ledge. 3: the corner plants and the fallen slab. Everything else is the ground.
- **Has the owner's background** (2026-11-29, `TheCascades/TheCascades4kparallax.jpg`, copied to `parallax/TheCascadesBG.jpg`, which is
  what `layers.py c` reads; registered onto the painting with `align`: mean drift 1.5 px, most 11). The repaint also CHANGED things that
  were not cut (both far aqueducts redrawn elsewhere, the lower cliffs repainted, the bridge's first pier gone). That is harmless at rest,
  because the ground is the painting wherever no piece covers it and the background only shows where a piece has moved away; but what a
  piece uncovers is the repaint's version, so a few pixels of a differently placed aqueduct can show beside the left pillar and inside
  the right arch at the far end of a lean. `clean` zones give the ground to the background where a drip or vine left pale strands.
- **Has The Outskirts' parchments** (2026-11-30, owner: "it's the same tribes as the outskirts, use the same parchments"): the same
  five tribes in the same order, and the same files, by reference (`LocationDef.parchments: 'outskirts'`; every reader of a `poster-*` or
  `sheet-*` goes through `posterArt`), so no bytes are copied. With parchments its reveal is a full one: the name "Cascades" rises (the
  set's `location`, as every place's name is), the announcer says **"The Great Cascades!"** (`vo-cascades.mp3`, measured -14.9 LUFS,
  `mix.line` 0.93), and the parchments drop. The name stays the place's own name and the line dresses it, as the Rune Barriers' does
  ("Rune Barriers" shown, "The great Rune Barriers." said). Two other takes of the line are kept outside the build for the owner to swap
  (`.local/cascades-location/announcer-takes/` in the main checkout, with their trims). Not heard by the owner yet.
- **Waits for** its travel and ambience sounds (`ride-cascades`, `ambience-cascades`). Until they exist those two cues fetch nothing and
  stay silent (`loadRevealSound` lets a missing clip go): the travel is heard by the shared clips alone, and hero select has no place
  sound. It shipped without them on the owner's word (2026-12-15); they are still owed.
- **Behind the fallen slab (cleaned up 2026-12-11, R-LOCATION-15; owner: "a 6/10, please review it and clean it up").** The slab (piece 3)
  slides up to 150 px across the hillside (piece 2) and stays offset for the whole rest, so what it hides of the hillside is on screen. It
  was a pale patch the slab's shape: the hill's outline had been traced round the slab's top edge, and the mirror fill ran out after 44 px
  into a flat average. Now the hill line goes straight on behind the slab, the hillside's fill reaches 210 px in its own light (`reach`,
  `pull`), and behind the slab itself it is open dune moved over from up the slope (`clone`, new in `layers.py`). The owner's background has
  no hillside at all, so this part is continued from the painting, not painted: a version of the painting with only the slab and the corner
  rocks removed would be the better source if the owner ever makes one.
- **Refused, and why.** The lowest front terrace (the cliff with the falls, centre left, under the bridge's level) is not a piece: its
  river runs unbroken from the terrace above and into the bridge's first pier, so a cut there has no edge that is not water or mist, and
  the falls would shear at the lip. The far aqueducts (left, and behind the right arch) and the bridge's first pier with the sand
  spilling down it stay in the ground: they are the mountain's.
- **`faded`** (new in `layers.py`, the Cascades only): where a `mist` fades a piece out, the piece keeps the painting's own colour
  under the fade. Without it a wide fade gave the piece the mirror fill there, which showed at rest (`lost-c.png`).
- **Known.** Piece 1's piers and the bluff's faces fade into the cloud rather than end at an edge (there is none in the painting): with
  the stand-in background the fade reads soft; judge it again on the owner's. Vines and sand drips in an opening are colour `key`
  zones (`drip`): the darker ones travel with their arch, the palest strands stay in the ground. The dark plants in the bottom left
  corner are a `key` (`violet`).

**A sky that turns (`LocationDef.vortex`, the Cascades' own idea).** The vortex over the citadel goes round its eye for ever. The mask
is data.webp's blue (free in a place with no `energy`), drawn in `cascades()` as the open sky around the eye and feathered inwards, so
neither the spire, the ring arch nor an island is ever inside it. `turned()` in `revealShaders.ts` (shared with hero select's blurred
ground in `placeGl.ts`) samples the picture twice, each copy carried a little way along the turn and taken back while the other shows:
the picture is never wound up, and at any moment it is close to its rest. The mask reaches in to the bright inner band of the swirl and
stops short of the spire's tip, the ring arch and the halo.

**Rune light (`LocationDef.runes`, its second idea).** The carved runes are the only cyan in a violet painting, so `runelit()` in
`revealShaders.ts` finds them by their own colour in whichever piece is being drawn: the light stays inside the carving and travels at its
piece's depth with no mask to trace. As the crystal lands a wave of it runs out from the landing point down the terraces (about 0.6 of
a painting's height a second); afterwards a slow band goes the same way for ever. The pools and the palest water answer a little too.
Hero select's blurred ground has no rune light (the blur leaves no colour to find); its lights flicker as everywhere.

**Showing it.** A developer build: Practice's dev-only Locations row, Cascades. A BENCH build (`VITE_PERF_BENCH=1`, never a player's)
shows it too, so its frames are measured on a production bundle: `showsProvisional()` and the store's `devPracticeSet` both allow it,
and `window.__bench.locationReveal()` starts Practice through its gate. A player build takes the null.

**Measuring it (2026-11-29, bench build, headless Chrome, RTX 4080 SUPER).** Measure with the frame rate CAPPED by vsync. Uncapped
(`--disable-frame-rate-limit --disable-gpu-vsync`) hero select draws about 4,000 frames a second and stalls for 20 to 140 ms a few
times a second, in every location: a CPU profile of those seconds has no script in it (the time is in `(program)` and in `uniform*`
calls waiting on the GPU process), so it is the command buffer backing up, not the page. Capped at the panel's 240 Hz, the Cascades'
reveal and hero select hold 4.2 ms frames at 16:9 and 21:9 (p99 4.3 ms in hero select; one or two frames over 16.7 ms in twelve
seconds, the same as the Outskirts).

Pinned by `locationReveal.test.ts` ("CASCADES (Set 5) is PROVISIONAL", "the Cascades ships the layers it was cut into").

## Adding a location

**From the owner** (never redraw, tone or fill in art: flag what is off):

1. The painting, 21:9 (ours are 6336 x 2688), full detail. `C:/Game Assets/Ascent Art/Locations/<Place>/<Place>4k.jpg`.
2. The same painting with every near piece REMOVED (`...4kBG.jpg`), same size and registration. This is the one input that makes
   the parallax clean; without it, what is behind a piece has to be invented and it shows.
   The owner makes it in ChatGPT from maps we cut: trace the pieces first (`crop.py`), then `layers.py <id> <dir> maps` and hand over
   `parallax/0-full-painting.png`, `1-background-blurry.png` and `2-background-holes-magenta.png` with a prompt (`Locations/background-prompts.md`;
   its shape is in the skill's `method.md`). What comes back
   may have drifted a few pixels: `make(..., align=True)` moves it onto the painting (the Scrapyard needed it, the Barriers did not).
3. One square picture a tribe (600 x 600), for the parchments.
4. The name, the announcer's line, and the mood of its magic (two colours).

The method and the bar, step by step: [`.claude/skills/ascent-locations/method.md`](../.claude/skills/ascent-locations/method.md).

**Then, in order** (scripts in `scripts/locations/`, run from the repo root; they need Python with numpy, scipy and Pillow):

1. `packages/content/src/sets.ts`: `location: '<Name>'` on the set.
2. `locationReveal/locations.ts`: a `LocationDef`. `vp` = where the crystal lands (everything radiates from it: pick the painting's own
   vanishing point or brightest focus). `focus` = what a 16:9 window is centred on. `deep` / `second` = the travel's dark and its second hue;
   `cool` / `warm` = the hues all blue and gold light is turned to (leave them out for ice blue and gold). `lights` = every lantern,
   crystal and fall in the painting, each `[x, y, size, depth, r, g, b]`: the wave wakes them one by one, so trace them all.
   `posters` = the order the parchments hang in. The sequence takes its colours from here (except Good Luck, which is
   the crystal's blue everywhere): no other file should name a location.
3. `layers.py <id>`: add a function for the place (outlines as polygons read off zoomed crops, depths, wind, sky) and run it. It writes
   `layer0..3`, `flat`, `blur`, `data` into `apps/web/public/locations/<id>/`. Look at every `move-*` proof it writes: no rims, no
   smears, nothing sliding at its feet. Specks of a lattice (chains, scaffolds) left in the sky: give their zone to `clean`, where the owner's
   background is the ground whole. A tint where the two meet: lower `tone`.
4. `watermap.py`: trace every fall by its two edges and every flat surface with what stands in it cut out. Check the proof.
5. Posters: `poster-<tribe>.webp` (600 x 600, quality 86). Then `sheets.mjs` bakes `sheet-<tribe>.webp` from the reveal's own shader at
   rest (needs the dev server).
6. Sound: `sound.mjs`. Per location: `ride-<id>`, `ambience-<id>`, `vo-<id>` (the Announcer voice, slower than the game's 0.89). The rest is
   shared. Set the two levels in `mix` (clips come back at very different loudness:
   measure them with `loudness.mjs` against the others). The ElevenLabs key is Mike's, in `.env.secrets`, read at run time: never print or commit it, report the credits used.
7. Tests: `locationReveal.test.ts` checks every location's files, lights and posters; add the new one's expectations.
8. Rules, patch note, devlog in the same PR.

**Check it:** 16:9 and 21:9; both a fresh and a warm browser profile; Practice, Ranked, Versus, Ranked Duos; light version on a phone;
reduced motion; `phone-budgets` in CI (300 MB, 6 GL contexts, 80 MB decoded audio, 140 MB images); frames on a production bench build.

## The look (what was approved, and what was refused)

- **One language.** Water and light: a wave that bends the picture, ribbons of the place's magic, fine dust, thin flares, cut Cinzel lettering. A new
  moment is made from these before anything new is invented.
- **Energy, not metal or stickers.** Good Luck is white at its heart, the crystal's blue at its edge in every location, a tight glow and no stroke.
- **Nothing bounces, squashes, tilts or lunges.** "Cutesy" was refused for Good Luck; parchments leaning out were refused for the
  Compendium. What is chosen is LIT; what is not sits back.
- **Nothing freezes.** "Stop and go" was refused: time may lean for an instant on a hit and never stops.
- **One wash.** The wave is the arrival and the pick. A third use was "too much of the wash ripple"; the next moment gets its own idea.
- **The hero is just there.** No flying to a seat. No Start button: they speak and the game goes.
- **No boxes over a place.** A panel is the place itself gone dark, dissolving into the game at its edge, lettering on it, one line of light.
- **Small movement only at rest.** Hero select's lean is at most about 8 px.

## How it is built (copy these)

- **Draw from the time.** Every picture is `draw(t)`: a dropped frame is skipped, never drifted, and any moment can be screenshotted.
- **Timeline in one pure file**, read by the picture, the words and the sound.
- **One WebGL 2 canvas a moment**, made early and freed at the end: the canvas leaves the page first, then `loseContextSoon` (`glRelease.ts`) loses its context a moment later (lost in the same frame, the browser showed a whole white frame, R-START-FLASH-01). Compile through `beginProgram` / `compiled` /
  `finishProgram` (the driver compiles off the page), decode pictures off thread, and draw everything once unseen: otherwise the
  first frame seen pays for it.
- **Particles live in the vertex shader**, placed from `gl_VertexID` and the time. No arrays to update a frame.
- **To bend the DOM, draw its twin.** A DOM cannot be refracted: `heroRipple` draws the finished composition layer for layer, and the DOM
  takes over underneath when the wave is done.
- **Fall back at one gate**: `canRun()` (`rippleSupport.ts`). Phones, reduced motion and no WebGL 2 get the still picture, the light reveal, the
  plain fade. The game must be whole without any canvas.
- **Colour magic** through `mg()` in `revealShaders.ts` or `LocationDef`'s colours, never literals.

**Traps that cost us a day:**

- Building the run blocks the page for about half a second. Whatever must move through it is a WAAPI transform / opacity animation on a layer
  painted BEFORE, ONE animation a property (two on one property run on the page's thread and freeze with it).
- `--ch`, `--cw`, `--ccw`, `--u`, `--u-base`, `--hand-glide` are registered `@property` names. Reusing one gives a number nobody set.
- A sound must never be able to stop a launch: every cue is in a try / catch, and an `AudioBuffer` cannot be set twice.
- A match can end under the reveal: `playVersusEndGate` cancels the entry gate first.
- Imperative layers go into `stageHost()`, never `document.body` (`stageTripwire.test.ts`); measure in screen px, convert only when writing CSS.
- Anything with its own `visibility: visible` survives a hidden parent: fade the container too.
- `<img decoding="sync">` on everything player-facing (`imgDecodingSync.test.ts`).
- A fresh browser profile compiles Skia and GL pipelines for the first time: measure both a first and a second run before calling something a hitch.
- The dev server's watcher can die and go on serving old files: check that it serves the new source before judging a screenshot.

**Cuts are found, not drawn** (owner 2026-11-25: "Be very precise with our movement cuts"): with `snap` on, an outline is only a guide (a band of 5 to 9
px); the edge is a graph cut on the painting's own colours near it, then matted in 2 px. Lattices are colour `key` zones; `open` zones let the light
through where an outline was drawn solid. Check EVERY piece alone on flat magenta, zoomed (`proof.py`), before showing it. A piece cut from the ground must take
everything that stands on it (a post left behind is seen twice).

**Rigid or bending ground** (owner 2026-11-25, the Rune Barriers: "warping and not really all that exciting"): a depth map that bends the ground
shears anything upright standing on it. Ground that is mist, sky and far hills may bend; a place of big upright things is cut into RIGID pieces
instead (`LocationDef.row`: the first piece may be one receding plane, depth linear in x). Moving magic is never the water map: give it its own
effect (`energy`, a mask in data.webp's blue). Things in the sky hover through `floats`.

## Where a new effect goes

Reusable drawing (the place, programs, textures) in `placeGl.ts`; a moment of its own in its own file with its own timeline and its own
`LuckStar` / `HeroRipple` shaped class: `make` (or warm) / `ok` / `play` / `destroy`, safe to destroy at any time, leaving nothing behind.
