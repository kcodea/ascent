# Card frames, side gems and numbered tier shields: design

Status: design only. Nothing in the game has changed. Every picture referred to here is a throwaway mock-up.
Follows [kcodea/ascent#2949](https://github.com/kcodea/ascent/pull/2949) (the new layered minion ring and gems),
which is open and not merged. This ships as its own pull request after that one.

## What this is and why

Mike is redoing the three frames a card can wear on the board and in the shop: the minion oval, the spell arch and
the Taunt shield. It started as "new ways to visually show the minion's tier". His reasons for leaving today's steel
plaque with stars:

1. It hides the top gem, and he would rather remove the top gem than keep working around it.
2. It is the wrong colour now that the ring is polished silver.
3. It is not in theme with the rest of the board.

That grew into one consistent family: bare polished-metal frames (silver, or gold when Gilded), tribe gems on the two
sides only, one numbered shield badge for the tier, and an inner shadow traced from each frame's own opening.

## What Mike decided

These are his, as he gave them. Anything not in this list is in "Claude's calls" further down.

| Decision | His words |
|---|---|
| The top gem goes, on every minion frame | "im actually thinking we remove the top gem entirely" |
| Two-tribe minions wear a pair of gems on each side: first tribe above, second below, the two stones touching tip to tip with no overlap, and the lower gem's metal setting cut away where it would cover the upper stone | "yes row two is brilliant" |
| The tier is a numbered shield badge, not pips or stars. Silver-rimmed on silver frames, gold-rimmed on Gilded ones | "lets use these: here are gold for gilded too" |
| Badge size and position as mocked | "Yes, write it up" |
| On the Taunt frame the badge sits slightly lower than on the others | "can we nudge the tier numbers down slightly on the taunt frame?" |
| The tier badge is not shown on a minion that is on the board, in the shop phase or in combat | "these tier badges do not need to show when the unit is played on the board, for both shop and combat phase" |
| Spells get a new bare silver arch. A gold spell arch exists but nothing uses it | "Currently never. But it's good to have" |
| Taunt gets new bare silver and gold shields of the same shape | "i love the shape of taunt so would want to keep that identical"; "Happy with it for now" |
| The tier badge is hidden on every view of a board, live or not: scouting an opponent, saved teams, ladder entries, the Versus player card and replays included | answered 2026-12-01: "Hide it there too" |
| The 63 hand-framed cards are re-framed automatically so their art covers the oval, and Mike reviews them | answered 2026-12-01: "Auto-fix, I review" |
| Taunt wears the same tribe gems as the oval, on its two side blocks, at the same size as on the oval | "Tribe colored gems same ones from oval"; "Let's do minion size" |
| The inner shadow is traced from each frame's own inner edge as a black gradient toward the middle, at the darker setting, on all three frames | "Let's stay consistent. Let's use darker" |

Tried and dropped: a welded crown of pips along the top of each frame. It worked on the oval and the arch but never
sat well on the Taunt shield's steep point, and it was hard to count at board size. None of that art ships.

## The look

Reference picture: `tmp-frames-preview/crown/tier-shields-final.png` (all three frames, both metals, tiers 1 to 7).

**Minion oval.** The polished ring from #2949, with no top gem. One tribe: one gem on each side, centred on the ring's
band, half way down the ring. Two tribes: a pair on each side, first tribe above and second below.

**Spell arch.** A bare polished silver arch: straight sides, round top, flat bottom bar. No gems.

**Taunt shield.** A bare polished shield: a pointed top made of two concave slopes, a small block on each side, long
curved sides meeting in a point at the bottom. Tribe gems sit on the two side blocks, single or paired exactly as on
the oval.

**Tier badge.** A small heater shield with a navy face, a bevelled metal rim and the tier number 1 to 7 in Cinzel
Decorative (white on the silver badge, pale gold on the gold badge). It sits at the top centre of the frame,
straddling the top band: about a third above the frame, the tip dipping into the art.

**Inner shadow.** Black, darkest against the frame's inner edge and fading toward the middle, lighter at the top of
the opening than at the bottom. It is the same recipe on all three frames, so silver and gold match by construction.

## Goals, non-goals, anti-goals

Goals
- One tier marker that reads at board size and fits all three frame shapes with no special cases.
- The three frames look like one family, in silver and in gold.
- Both tribes of a two-tribe minion are visible, on the oval and on Taunt.
- Everything is built from source art by the existing `npm run frames:build`, repeatable, with the numbers the
  stylesheet uses written out by the build and pinned by tests (the pattern #2949 set up).

Non-goals
- No change to the atk / hp / tribe medallion cluster. It never moves for a frame (standing rule).
- No change to hand plates, card text, keywords, auras or FX beyond re-seating what is anchored to a frame.
- No new animation. The pulsing pink Tier 7 halo is dropped, not replaced (Claude's call, below).
- The Set 4 Whisper spell arch is not redrawn.
- No cosmetic frame system. Keep the per-metal structure so one can be added, as #2949 did.

Anti-goals (a build that does these has failed even if it "works")
- A frame or shadow that hitches the shop or combat. Every new layer is a static image: no filter, transition or
  looping animation on it (CLAUDE.md, "Performance is the north star").
- Desktop and touch drifting apart. Anything touch-only stays in `touchUi.css`.
- A missing image for a frame the game can ask for. Every look the code can name must exist on disk, checked by a
  test, as `minionFrame.test.ts` does today.

## Approaches considered

How to show the tier:

1. **Keep the plaque and stars, recoloured.** Cheapest. Still covers the top of the frame with a wide plate (0.765
   of a card width) and Mike already ruled it out of theme.
2. **A crown of pips welded to the top of the frame, one image per tier.** Explored at length. Reads as jewellery
   and suited the oval, but it needs separate art per frame shape, could not be made to sit on the Taunt point, and
   six versus seven pips is hard to tell apart at board size.
3. **A numbered shield badge (chosen).** One small image per tier and metal, the same on every frame. Reads at board
   size because it is a number. Mike picked this after seeing all three.

How to put it in the game:

- **A separate image layer per card (chosen).** 14 small images (7 tiers x 2 metals), reusing the existing
  `img.tierbadge` element and its per-frame seats. Replaces three layers (halo, plate, stars) with one.
- **Baked into the frame images.** No extra layer, but multiplies every frame look by seven (the oval alone is 54
  looks today) and the badge must be hidden on the board, which a baked image cannot do.

How to put gems on Taunt:

- **Pre-built image per look, like the oval (chosen).** One decode per card, the same build code and the same file
  naming as the oval, and the glow outline is cast from one alpha.
- **Gems as separate runtime layers.** Fewer files, but two more layers on every Taunt card and a second
  positioning system to keep in step with the build.

## How it works today (what the change touches)

All paths are from the worktree root, on branch `feat/minion-frames-gems`.

- `scripts/build-minion-frames.mjs` (`npm run frames:build`) reads `assets-src/minion-frames/<set>/ring.png`,
  `main-<colour>.png`, `side-<colour>.png` and `assets-src/minion-frames/shadow.png`, plus
  `packages/ui/src/minionFrame/minionFrames.json`. It writes `apps/web/public/frames/minion/<set>-<tribe>.webp`
  (ring + top gem + two side gems), `<set>-<tribe>-<tribe2>.webp` (top gem first tribe, side gems second),
  `shadow-<set>.webp`, `outline.webp`, and `minionFrame.measured.json`. Everything sits on one 1240 x 1500 canvas
  with the opening's centre on (620, 790).
- `packages/ui/src/minionFrame/minionFrame.ts` picks the oval's file from `tribe`, `tribe2` and `golden`. Only
  pairings in `minionFrames.json` `pairs` (the ones a card prints) have an image; any other pairing falls back to the
  first tribe alone.
- `packages/ui/src/Card.tsx`:
  - oval: `stdFrameSrc` (line ~1021), rendered at ~1348 with the inner-shadow span `.cinner`, a grounding-shadow
    copy, the glow, the frame image and a tint span;
  - spell: `SPELL_FRAME_SRC` = `frames/spell-frame-arch.webp` (705 x 862), `WHISPER_SPELL_FRAME_SRC` for Set 4,
    rendered at ~1382 with no inner shadow;
  - Taunt: `TRIBE_TAUNTS` / `tauntFrameSrcFor` (line ~185), one painted image per tribe and metal
    (`frames/taunt-<tribe>.webp`, `-gilded.webp`, 1086 x 1448), rendered at ~1298 with no inner shadow and an SVG
    fallback;
  - tier: lines ~1189 to 1215. A `span.tierbadge.tierglow` (tier 7 only), an `img.tierbadge.tierplate`
    (`frames/tierplate.webp` / `tierplate-gilded.webp`), an `img.tierbadge.tierstars` (`frames/tier-stars-N.webp`),
    and a text pill (`span.tierbadge`) when the stars 404. Shown on every card type.
- `packages/ui/src/styles.css`:
  - "AUTHORED FRAMES" (line ~5140): the oval's and the arch's geometry, each measured from its image. The oval's
    numbers come from `minionFrame.measured.json`; `.cinner` (line ~5387) paints `shadow-silver.webp` /
    `shadow-gilded.webp`.
  - `.card.compact.taunt` (line ~2667): `--heater`, a `clip-path` polygon traced from the old shield's opening, and
    the shield's size and seat (`1.527`, `0.758`, `1.086`), all measured from the old 1086 x 1448 art.
  - Spell art is masked with `frames/spell-art-window-arch.webp`.
  - Glow rims are masked with `frames/minion/outline.webp`, `frames/spell-frame-arch.webp` and
    `frames/taunt-shield.png`.
  - Tier seats: `.card.compact.stdframe .tierbadge` (~5397), `.spellframe .tierbadge` (~5434), `.taunt .tierbadge`
    (~2706), and the plate / stars / halo rules at ~3204 to 3330, driven by `--cpl-*` knobs from the dev Card Plate
    Editor.
- `packages/ui/src/heroAttack/badgeAnchors.ts`: the end-of-combat damage formation launches from, and pulses, each
  surviving minion's tier badge. It already falls back to the top centre of the card when there is no badge.
- `packages/ui/src/preloadPlan.ts` and several tests name these files (`artPlanCoverage.test.ts`,
  `preloadPlan.test.ts`, `phoneArt.test.ts`, `popIn.test.ts`, `tapInspect.test.ts`, `handOverBoardZ.test.ts`,
  `apps/web/publicArt.test.ts`, `apps/web/phoneArtPlugin.test.ts`, `packages/ui/src/phoneLayout.css`).
- `minionFrame.test.ts` pins the measured numbers, the shadow layer, the glow mask, and "the picture fills the
  opening, except a strip at the top that sits behind the tier plaque".

A "card width" below means `--ccw`, the compact card's width variable. On the oval's canvas one card width is 1003
px (`1240 / (1.6931 x 0.73)`). On the card today: the ring is 1.011 card widths wide, the old spell arch 1.023
(`1.239 x 0.83 x 701/705`), the old Taunt shield 1.049 (`1.527 x 0.72 x 1036/1086`).

## The supplied art

None of the new art is in git yet. `tmp-frames-preview/` is git-ignored, so the first build step copies these in.

| Art | Where it is now | Size | Notes |
|---|---|---|---|
| Silver and gold ring, side gems (10 colours each) | `assets-src/minion-frames/<set>/` | on #2949 | unchanged |
| Top gems `main-<colour>.png`, painted `shadow.png` | `assets-src/minion-frames/` | on #2949 | no longer used |
| Spell arch, silver | `tmp-frames-preview/crown/spell/spell-frame-silver.png` | 1024 x 1536, frame 908 x 1074 | transparent background |
| Spell arch, gold | `tmp-frames-preview/crown/spell/spell-frame-gold.png` | 1024 x 1536, frame 906 x 1073 | kept as source, not built into the game |
| Taunt shield, silver | `tmp-frames-preview/crown/taunt/taunt-frame-silver.png` | 1024 x 1536, frame 970 x 1285 | soft edge pixels carry a colour fringe |
| Taunt shield, gold | `tmp-frames-preview/crown/taunt/taunt-frame-gold.png` | 1024 x 1536, frame 972 x 1293 | same; differs from silver by a few pixels |
| Tier shields, silver 1 to 7 | `tmp-frames-preview/shields-cinzel2/ASCENT-Tier-N-Cinzel-Decorative.png` | 1278 x 1230, shield 1010 x 1138 at (133, 43) | identical outline in all 14 |
| Tier shields, gold 1 to 7 | `tmp-frames-preview/shields-cinzel2-gold/ASCENT-Gold-Tier-N-Cinzel-Decorative.png` | same | |

Originals of the shields are also in `C:\Users\micha\Downloads\ASCENT-Cinzel-Decorative-Tier-Shields-1-7 (1)\` and
`...\ASCENT-Gold-Cinzel-Decorative-Tier-Shields-1-7 (1)\`.

The gold frames are not pixel-identical to their silver twins (about 95 to 97% overlap), so the build measures each
metal on its own, as it already does for the two rings.

## Design

### 1. Source art in the repo

Move to one tree for all card frames (rename is the builder's call; the layout matters, not the folder name):

```
assets-src/card-frames/
  minion/<silver|gilded>/ring.png, side-<colour>.png
  spell/silver.png, gold.png
  taunt/silver.png, gilded.png
  tier/silver-1..7.png, gilded-1..7.png
```

`main-<colour>.png` and the painted `shadow.png` are deleted (they stay in git history).

### 2. The frame definition

`minionFrames.json` grows into the one description of all frames (rename is the builder's call). It keeps `canvas`,
`gemColour`, `pairs` and the per-set gem nudges. Changes:

- `mainGem` goes.
- `sideGem.at` becomes 0.5 (the ring's centre line; it is 0.47 today).
- New: the shadow recipe (section 5), the tier badge's size and per-frame seat (section 6), and the Taunt gem seat.

### 3. The build (`npm run frames:build`)

One script still builds everything, and fails loudly on missing or malformed art as it does today.

**Oval.** As today, minus the top gem. Looks per metal: one per tribe (10) and one per printed pairing (17 today).

**Side gems, one tribe.** The gem image is centred on the band (half way between the ring's outer and inner edge on
that row), at 0.5 of the ring's height, left and right.

**Side gems, two tribes.** On each side, two gem images stacked: first tribe above, second below, the pair centred
on the same point as a single gem would be. Their centres are one stone-height apart, so the two stones touch tip to
tip with no overlap. The lower gem is drawn over the upper one, except that any pixel of the lower gem that would
land on the upper gem's stone is skipped, so the upper stone shows whole.
- The stone's outline is taken once per metal from `side-green.png`: a pixel is stone when its alpha is above 128
  and its green is more than 1.18 x its red and more than 1.18 x its blue; each row is then filled between its first
  and last stone pixel. The stone is the same shape in every colour. In the silver set it is 149 px tall inside the
  265 x 262 gem image.
- Reference: `gemArt()` in `tmp-frames-preview/taunt-gems.mjs` (the exact rule), and
  `tmp-frames-preview/mock-dual-gems.mjs`.

**Spell arch.** Clean the silver source (drop stray specks, as `cleanRing` does), place it on its own shared canvas
with the opening centred, and write the frame, an art-window mask for the new opening (replacing
`spell-art-window-arch.webp`), and its inner shadow. The gold arch is not built.

**Taunt shield.** Clean each metal's source, then repaint its soft edge pixels to remove the colour fringe: every
pixel with alpha between 1 and 200 takes the average colour of the fully solid pixels (alpha above 240) within 4 px
of it, and is cleared if there are none (`defringe()` in `tmp-frames-preview/taunt-on-minion.mjs`). Then build one
image per look and metal, with the same looks and file naming as the oval (each tribe, each printed pairing), plus
an outline for the glow rim and the inner shadow per metal.
- Gems sit on the two side blocks: horizontally centred on the band at the block's row, vertically on the middle of
  the block (the block is the short run of rows where the frame is at its widest). Single or paired by the same code
  as the oval.
- Gems are the same size on the card as on the oval: the 265 px gem image is 0.264 of a card width.

**Tier badges.** Trim each of the 14 sources to the shield's box and write them at a size suited to 0.26 of a card
width on screen (output resolution and format follow what the build does for frames today).

**Measured numbers.** The build writes the numbers the stylesheet needs for all three frames (frame width and seat,
opening size and centre, and for Taunt the opening's outline for the portrait clip) into the measured JSON, and the
tests pin the stylesheet to them, as `minionFrame.test.ts` does for the oval today.

### 4. Fitting each frame on the card

Each new frame is fitted to the same outer width on the card as the frame it replaces, so the stat cluster and
everything else seated around the frame keeps its place: the arch at 1.023 card widths, the Taunt shield (side
blocks included) at 1.049. The oval is already fitted by #2949. The vertical seat follows the same idea as #2949's
`OLD_BOTTOM`: land the new frame's bottom on the old frame's bottom line. Expect a nudge pass with Mike; he tunes by
eye.

Known consequences:
- **Oval art.** With the plaque gone, a strip at the top of the opening (about 0.044 of a card width) is no longer
  covered. The portrait is a square 1.0988 card widths on a side and the opening is 1.1243 tall, so the art has to
  grow (zoom from about 1.176 to about 1.25 with today's boost) or be re-seated so it fills the opening top to
  bottom. The test that allows the uncovered strip is rewritten to require full cover (R-MINION-ART-FILL-01).
- **Hand-framed cards.** `packages/ui/src/cardArt.data.json` holds per-card framing for 63 cards (`x`, `y`, `zoom`)
  that overrides the family zoom. Many sit lower or smaller than the default, and the plaque hid the gap. Each entry
  is corrected by the smallest change that makes its art cover the opening it is shown in (grow the zoom, or reduce
  the shift, whichever moves the picture least), keeping Mike's framing as close as possible. The same entries feed
  the Taunt and spell windows, whose openings change shape, so they are checked against all three. A test requires
  every entry to cover its opening. Mike then reviews the changed cards and re-tunes any he dislikes; the pull
  request lists which entries changed and by how much.
- **Taunt portrait.** The new opening is wider (73% of the frame's width against 69%) and has a pointed top, so
  `--heater` is retraced from the new art and the art window's size and seat are re-measured.
- **Spell art.** The new arch's opening differs from the old one, so the art-window mask and the window constants
  are re-measured.

### 5. The inner shadow

One static image per frame and metal (oval silver, oval gilded, arch silver, Taunt silver, Taunt gilded), on the
frame's own canvas, above the art and below the frame, exactly where `.cinner` sits today. The spell and Taunt cards
gain the same layer. Never a filter, transition or animation on it.

Recipe (the "darker" setting Mike chose; reference `tmp-frames-preview/shape-shadow.mjs`, `traced(1.45, 1.6)`):

1. Find the opening: the transparent pixels reachable from the middle of the frame.
2. For every opening pixel, its distance from the frame (a two-pass 3-4 chamfer is close enough), in pixels.
3. Convert that distance to "ring pixels" so the shadow is the same depth on a card for every frame:
   `d = distance x (1014 / frame width in px) / 1.6`. (1014 is the silver ring's width on its canvas; 1.6 is the
   depth setting.)
4. Look up the darkness for `d` in the table below, for the top, side and bottom of the opening, and blend by height:
   from the top of the opening to half way down, top to side; from half way to the bottom, side to bottom.
5. Multiply by 1.45 (the strength setting), cap at 255. That is the pixel's alpha. The colour is pure black.
6. Under the frame's own metal the shadow stays at the full strength of `d = 1`, so no gap shows at the edge.
   Outside the frame altogether there is nothing.
7. Blur by 1.2 px.

Darkness (alpha, 0 to 255) by distance from the metal, in ring pixels. Measured once from Mike's painted oval shadow
inside the silver ring; that painting is retired, so these numbers are now the source. Interpolate between columns;
zero beyond 70.

| px | 1 | 2 | 4 | 6 | 8 | 10 | 13 | 16 | 20 | 25 | 30 | 35 | 40 | 50 | 60 | 70 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| top | 68 | 71 | 56 | 60 | 47 | 50 | 38 | 31 | 24 | 18 | 13 | 8 | 5 | 1 | 0 | 0 |
| side | 135 | 145 | 122 | 129 | 107 | 114 | 88 | 80 | 66 | 51 | 45 | 32 | 18 | 8 | 1 | 0 |
| bottom | 179 | 176 | 167 | 159 | 150 | 141 | 124 | 112 | 94 | 72 | 55 | 39 | 25 | 9 | 2 | 0 |

(The small zig-zags are measurement noise from the painting; the builder may smooth the table to a monotone curve.)

The uncommitted tweak in this worktree to the gilded painted shadow (`minionFrames.json` `sets.gilded.shadow` and
`apps/web/public/frames/minion/shadow-gilded.webp`) is dropped: the traced shadow replaces it.

### 6. The tier badge

- **Art.** `frames/tier/<silver|gilded>-N.webp`. Gilded cards wear the gold badge; everything else, spells
  included, the silver one.
- **Element.** One `img.tierbadge` per card, in place of the halo, plate and stars. The text pill stays as the
  fallback when the image fails to load, as today.
- **Size.** 0.26 of a card width wide (0.293 tall), the same on all three frames. It scales with the card. The
  phone layout's existing 1.25x enlargement of the tier plate (`phoneLayout.css`, line ~59) carries over to the badge.
- **Seat.** Centred left to right on the frame. Its vertical centre is on the middle of the frame's top band at the
  frame's centre line (for the Taunt shield, the band at the point). On Taunt it then sits 0.03 of a card width
  lower. With today's art that puts roughly 0.10 of a card width above the oval and the same amount into its art.
- **Stacking.** Above the frame, at the level today's plate and stars use.
- **Where it shows.** On a card shown on its own: the shop offers, the hand, Discover, the Compendium and inspect /
  hover previews. Never on a minion shown as part of a board: the player's own board during the shop phase, both
  boards during combat, and every other view of a board (scouting tooltips in `StatusBar`, `StoredTeam`,
  `LadderBits`, `VersusPlayerCard`, the replay ghost, and the boards on the end screen). Concretely, it does not show on `.row.warband` cards in
  `Recruit.tsx` or on combat units (`Unit.tsx`). A board minion being dragged is still a board minion: its drag copy
  (rendered outside the warband row, `Recruit.tsx` ~11014) shows no badge either, so hiding is decided per card, not
  by a rule on two containers alone.
- **Removed.** `tierplate.webp`, `tierplate-gilded.webp`, `tier-stars-1..7.webp`, the `.tierglow` halo and its
  animation, and the CSS for them.

### 7. Things that follow the tier badge

- **End-of-combat damage formation.** It launches from each surviving minion's tier badge and pulses it. With no
  badge on the board it uses its existing fallback, the top centre of the card, and nothing pulses. See Claude's
  calls.
- **Quest emblem.** `markRoom` in `packages/ui/src/questFx/questFx.ts` (line ~361) stands the quest emblem on a board
  card's tier plate. With no badge on the board it is anchored to the frame's top band at the centre line instead
  (from the measured numbers), so it stands where the badge would have been and does not jump to the generic
  fallback.
- **Dev Card Plate Editor.** Its plate / stars / halo knobs (`--cpl-plate-*`, `--cpl-glow-*`, the star seats) have
  nothing left to drive. Keep one seat-and-size knob set per frame family for the new badge and remove the rest.
  Mike keeps tuning there as he does today: the build's measured numbers give the badge its base seat (pinned by
  tests), and his nudges are baked into the editor's `DEFAULTS` in `cardPillsConfig.ts` on top of it. The existing
  tier defaults (`tierScale` 1.24, `otierY`, `stierY`, `ttierY`) were tuned for the stars and are reset for the new
  badge. The same applies to the frame-fit nudge pass in section 4.
- **Preload plan and art tests.** Every list that names a retired file is updated in the same change, and the new
  files are added to the lanes their predecessors were in.

## Claude's calls (not yet confirmed by Mike)

Each is a default he can overrule. They are listed so he can check them while reading.

1. One-tribe side gems move to the ring's exact centre line (0.5; today 0.47), so a pair and a single share a centre.
2. The pulsing pink Tier 7 halo is dropped. Tier 7 is told apart by its number alone.
3. The Taunt badge nudge is 0.03 of a card width (the middle row of `tmp-frames-preview/crown/taunt-nudge.png`).
4. The new arch and the new Taunt shield are fitted to the outer width of the frames they replace. The earlier
   mock-ups drew the spell arch about 17% too small; `tier-shields-final.png` is corrected.
5. The Set 4 Whisper spell arch keeps its current art and its current geometry. Because the new arch has a different
   opening, the stylesheet keeps the old spell numbers and the old `spell-art-window-arch.webp` mask for the Whisper
   look alone. It gets the silver tier badge seated on its own top band and no inner shadow.
6. The damage formation at the end of combat launches from the top of each frame with no badge shown, instead of
   bringing the badge back for that moment.
7. The gold spell arch stays in the source tree and is not built or shipped until something uses it.
8. The old per-tribe painted Taunt shields, `taunt-shield.png` and the SVG Taunt fallback are removed with the art
   they stood in for.
9. This is a second pull request, branched after #2949 merges.
10. A board minion's drag copy shows no badge.
11. The quest emblem on a board minion stands on the frame's top band, where the badge would have been.
12. Mike's badge and frame nudges stay in the dev Card Plate Editor's baked defaults; the old tier defaults are reset.
13. The phone layout's 1.25x tier enlargement carries over to the badge.

Still open from #2949, unchanged by this: whether a tribe gained in play should show on the side gems. Today a
gained second tribe only shows when a card prints that ordered pairing.

## Constraints

- `main` only changes through a pull request with a green `verify`; never `--admin`; merge only on Mike's word.
- Performance: no new filter, looping animation or per-frame layout read. The inner shadow and the badge are plain
  static images. Check the shop and a full combat in the production build, not `npm run dev`.
- Stage rules: no raw viewport units; sizes stay in `--ccw` terms.
- No `title=` tooltips; the badge is decorative (`alt=""`, `aria-hidden`), the tier is already in the card's label.
- Touch stays pixel-identical to desktop unless a rule lives in `touchUi.css`.
- This is a player-visible change: a `patchNotes.ts` entry and a `docs/devlog/` file go in the same pull request.
- The measured JSON and every built image are generated by `frames:build`. Never hand-edit them.

## Verification

- `npm run frames:build` runs clean from a fresh checkout and is repeatable (a second run changes nothing).
- Tests: every frame, shadow and badge file the code can name exists; the stylesheet's numbers equal the measured
  JSON for all three frames; the oval's art covers its opening top to bottom; a board minion renders no tier badge
  and a shop offer does; a two-tribe Taunt minion names its pair image.
- `npm run typecheck && npm run lint && npm test && npm run build:web`, all green.
- Mike's eye check on real cards, in the shop, the hand and combat, silver and Gilded, one-tribe and two-tribe,
  Taunt and not, plus a spell. He checks it himself; do not drive the game to do it for him.

## Left to the builder

- File and folder names, output resolution and format of the new images.
- Whether the Taunt portrait clip stays a `clip-path` polygon or becomes an image mask like the spell window.
- How the board hides the badge (not rendering it, or a rule on the board rows), as long as hidden badges cost
  nothing.
- The exact art zoom / seat that makes the oval's art cover its opening.
- Whether the shadow table is smoothed, and where it lives (the frame definition JSON is the obvious home).
- The order of work. A sensible split: the build and its tests first, then one frame at a time in the game (oval
  gems, tier badge, spell arch, Taunt), each leaving `main`-quality behaviour behind it.
