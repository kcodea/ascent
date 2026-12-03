# New minion frames with separate gems: design

Date: 2026-11-30. Owner: Mike. Status: awaiting owner approval.

## What this is and why

The oval frame every non-Taunt minion wears is being replaced. Today each tribe has one flat painted image with its
gems painted in (a stone-coloured oval, gems at the top and both sides, a plaque band under the top gem). Mike has
painted a new look in separate layers: a plain polished ring, gems in their own metal settings, and a soft shadow
that sits between the ring and the portrait. He wants those layers used to build the new frames, and he wants the
same route to work later for custom frames sold or dropped as cosmetics.

Success: every non-Taunt minion shows the new ring, its tribe's gems and the shadow, the board is exactly as fast as
today, and adding a future frame is "new art plus a script run".

## The look

```
            ◆               main gem (big, concave star setting), centred on the top of the ring
      [  ★ ★ ★  ]           today's tier plaque and stars, unchanged, in today's spot
     (            )
   ◆ (  portrait  ) ◆       side gems (smaller plain diamonds), one on each side of the ring
     (            )
      (          )          a soft dark shadow runs round the inside edge, over the portrait, under the ring
```

Paint order, bottom to top: portrait, shadow, ring, gems, then the tier plaque and badges as today. Mike's reference picture (silver ring, purple gems, a
spiked-ball minion) is the target. A throwaway assembly of the real files reproduced it with every piece at its
drawn size, so nothing needs scaling relative to the ring.

- Normal minions: the silver ring with gems in silver settings.
- Gilded (tripled) minions: the gold ring with gems in gold settings.
- Taunt minions: unchanged. They keep today's shield frames (`taunt-*.webp`) exactly as they are. (Owner decision.)
- Tier stars and their plaque: unchanged art, unchanged position. (Owner decision.)
- Attack, health and the mechanic medallion never move (standing rule). The frame is fitted around them.

### Gem colour per tribe

Ten gem colours were supplied and there are ten tribes. Each tribe takes the colour closest to its gem today.
Proposed by Claude and shown to Mike, who raised no objection:

| Tribe | Gem | Tribe | Gem |
|---|---|---|---|
| beast | green | neutral | smoky-quartz |
| dragon | white | kobold | red |
| mech | indigo | dwarf | gold |
| undead | teal | celestial | periwinkle |
| demon | purple | spirit | orange |

### Special cases (Claude's calls, stated to Mike, not yet confirmed)

- Two-tribe minions (`tribe2`, 24 printed cards): the main gem is the first tribe's colour, both side gems are the
  second tribe's colour. Today such a minion shows only its first tribe.
- "All tribes" minions: no special rule. The frame follows the minion's own tribe exactly as today. Printed
  all-tribes cards are neutral, so they show the neutral gem; a minion made all-tribes during play (Anomaly Reactor,
  Drakko, Rune of Unity) keeps its own tribe's gems.
- The supplied "empty setting" piece is not used.
- The shadow image carries a faint film across its whole centre (alpha 15 of 255, light grey). It is removed so only
  the dark edge darkens the portrait.

## Goals, non-goals, anti-goals

Goals
- Replace the 20 per-tribe oval images (`oval-<tribe>.webp`, `oval-<tribe>-gilded.webp`) with the new look.
- Keep one frame image (ring plus gems) per minion at run time, as today. The shadow is one shared image for every
  minion, drawn as a single static layer (see "The shadow is its own layer").
- Keep the layered art as the source of truth, with a repeatable script that builds everything from it.
- Leave a clean path to future cosmetic frames.

Non-goals
- No new Taunt shield, no new tier plaque, no change to spell frames.
- No cosmetic category, crate drop or equip screen for frames in this project. Only the build route is made ready.
- No gem animation (glow, pulse) in this project.

Anti-goals (these make it a failure even if it "works")
- Any added per-card cost on the board or in the shop. Performance is the north star.
- Moving the attack / health / medallion cluster.
- Desktop or touch layouts changing anywhere other than the frame itself.

## Approaches considered

1. Pre-built pictures (chosen by Mike). A build script stacks ring and three gems into one finished image per look
   (the shadow was first planned as part of that image and was moved out, see "The shadow is its own layer"). The game draws one frame image per minion exactly as today. Costs: a position nudge means re-running
   the script, and gems cannot animate on their own.
2. Live layers. The game stacks shadow, ring and three gems on every card. Any tribe pairing is free and gems could
   animate later, but it is five images per minion instead of one on the busiest part of the screen.
3. Mix. Ring and shadow pre-built, three gems live per minion. Halfway on both.

Mike picked 1 and asked whether it still allows custom cosmetic frames later. It does: it is the same shape as the
card plate pipeline (`scripts/build-card-plate.mjs`, `npm run plates:build`), where layered art is built into one
image per plate and a cosmetic chooses which one a card wears. Because the layers stay in the repo, moving to 3 later
for animated gems remains possible.

## How it works today (what the change touches)

- `packages/ui/src/Card.tsx`: `TRIBE_OVALS` maps each tribe to `oval-<tribe>.webp` / `-gilded.webp`;
  `stdFrameSrcFor(tribe, golden)` picks the file; `STD_FRAME_SRC` (`frames/standard-oval-v2.png`) is the fallback.
  The frame `<img>` is rendered three times per card: the frame itself, a blurred black copy as the ground shadow
  (`.cshadow`), and it is also the source for the hover glow. A card with a tribe frame gets the `.tribeframe` class,
  which switches off the silver tone filter and the brown colour overlay.
- `packages/ui/src/styles.css`, the "AUTHORED FRAMES" block (about line 5007 on): all oval geometry. The constants
  there (`1.481`, `0.737`, `1.126`, the `1.285` window height/width, aspect `1059 / 1427`) were measured from the old
  1059x1427 image, and the hover-glow rim and colour-overlay layers are masked with `standard-oval-v2.png`.
  The live knobs `--sh`, `--fill`, `--dy`, `--frameY`, `--tier`, `--artY`, `--artZoom` sit on `.card.compact.stdframe`.
- `packages/ui/src/preloadPlan.ts`: a filename pattern preloads `frames/oval-*` (non-gilded) and names
  `frames/standard-oval-v2.png`; `TRIBE_FILE` reads the tribe out of `oval-<tribe>`.
- `packages/ui/src/phoneArt.ts`, `apps/web/phoneArtPlugin.ts`, `apps/web/publicArt.ts`, `popIn.ts` and their tests
  refer to public frame files by name (smaller phone copies, coverage of referenced art).
- `packages/ui/src/FrameTuner.tsx`: the dev tuner for the frame knobs above.
- The old oval's constants (`1.481`, `1.3475`, `1059 / 1427`) are also used outside the "AUTHORED FRAMES" block:
  the Ward glass box (`styles.css` about line 2155), `rebirthCrown.ts`, and geometry tests (`tripleHintOval`,
  `minionArtFill`, `tauntFreezeFit`, `immuneShield`). Found by the design review; confirm each before changing.

## The supplied art

Rings (1080x1456, transparent):
- `C:\Users\micha\Desktop\Reference Art\Silver Minion Frame.png`: ring spans x 24-1039, y 95-1389; opening x 100-955,
  y 184-1305 (856x1122).
- `C:\Users\micha\Desktop\Reference Art\Gilded Minion Frame.png`: ring spans x 26-1035, y 89-1390; opening x 108-950,
  y 177-1302 (843x1126).
- The two rings differ by a few pixels, so each is measured on its own.
- Both rings are alpha 250-254 rather than fully solid, and both carry faint stray pixels (alpha 1-128): the silver has
  a smudge inside the opening at the upper left and a few specks at the top right; the gold has specks scattered
  inside and outside the ring.

Shadow (872x1137): `C:\Users\micha\Desktop\Reference Art\Shadow.png`. A dark oval edge (alpha about 225 at the rim)
fading to the faint centre film described above. Slightly larger than the opening, so its outer edge tucks under the
ring. Seated centred on the opening, at drawn size.

Gems, ten colours each (gold, green, indigo, orange, periwinkle, purple, red, smoky-quartz, teal, white):
- Gold settings, `C:\Users\micha\Downloads\ASCENT-Gold-Frame-Side-Gems\`: `main-gem-<colour>-gold-frame.png`
  (296x328) and `sidegemdiamond-<colour>-gold-frame.png` (265x262), plus `main-gem-empty-setting-gold-frame.png`.
- Silver settings: `C:\Users\micha\Downloads\ASCENT-Silver-Side-Gems\side-gem-<colour>-silver.png` (296x328; despite
  the name this is the big main gem) and
  `C:\Users\micha\Downloads\ASCENT-Side-Gem-Diamond-Colors\sidegemdiamond-<colour>.png` (265x262). Claude found these
  two folders itself; Mike pointed only at the gold folder. Confirm they are the intended silver gems.

Placement that reproduced the reference (in the ring image's own pixels, gem centre):
- Main gem: centred on the ring band at the top (about x 531, y 133-140).
- Side gems: centred on the ring band at each side (about x 62-67 and x 992-997), at about y 700, which is 47% of
  the way down the ring.
- The gems overhang the ring image: about 70px past the left and right edges and about 30px past the top. The built
  image therefore needs a canvas larger than 1080x1456.

## Design

### 1. Source art in the repo

Copy the supplied layers into a tracked source folder so either developer can rebuild (the Downloads and Desktop paths
exist only on Mike's machine). Keep the original files unmodified; the script does the cleaning.

### 2. A frame definition

One small data file describes a frame "set": its id, its ring image, its shadow image, where its main and side gem
art lives per colour, and the gem positions. The first two sets are `silver` and `gilded`. A future cosmetic frame is
another entry with its own art. Gem positions live here so a nudge is a number change plus a rebuild.

### 3. The build script (`npm run frames:build`)

For each set, and for each look that set needs, the script:

1. Cleans the ring: drops faint stray pixels that are not part of the ring, and makes the ring fully solid.
2. Cleans the shadow: removes the centre film so the middle is fully clear.
3. Places every set on one shared canvas so that the centre of the opening lands on the same point in every output.
   That lets silver and gilded (and future frames with the same opening) share one set of numbers in the stylesheet.
4. Stacks ring, main gem and two side gems, and writes one image. The shadow is not part of it.
5. Writes the cleaned shadow once, on the same shared canvas, as its own image.
6. Prints the measurements the stylesheet needs (canvas aspect, opening size and centre as fractions of the canvas).
7. Writes a preview sheet (owner decision: "preview sheet only", no dev-menu editor). One picture showing every
   frame the run built: all ten tribes, every two-tribe pairing, silver and gilded, each with the shadow and a real
   portrait behind it, once at full size and once at actual card size on a dark board-like background, each labelled
   with its tribe(s) and metal. It is a review aid only: written outside `apps/web/public`, never shipped, never
   committed. Mike reviews it, asks for nudges in words, the number changes and the script re-runs. Building is
   repeatable and takes about a second, so no look is ever locked in.

Looks built per set:
- one per tribe (10);
- one per two-tribe pairing that exists in the card data, main gem first tribe, side gems second tribe. The review
  counted 17 ordered pairings, so about 34 images across the two metals on top of the 20 single-tribe ones.

Output goes to `apps/web/public/frames/`, in the same format and at the same pixel density as today's oval files (do
not ship larger than today). The script is deterministic: running it twice gives identical files.

### 4. The game

- `Card.tsx` picks the built image from (metal, first tribe, second tribe if any). All-tribes minions use neutral.
- If a two-tribe pairing has no built image (for example a pairing created during play that no printed card has), the
  card falls back to the single-tribe image of its first tribe. A missing file must never leave a minion frameless;
  the existing "404 drops the class and falls back" behaviour stays.
- The stylesheet's oval geometry is re-derived from the script's printed measurements. The opening is taller than
  today's (no plaque band inside the ring), so the portrait window grows upward; the tier plaque keeps its present
  position and now overlaps the top of the portrait.
- On-card size: the new ring's outer width matches today's oval's outer width, so warband and shop spacing do not
  change. The side gems overhang slightly beyond that, as the old side gems did. Mike does the final by-eye seating
  with the existing frame knobs and tuner. (Claude's call.)
- The new frames are painted in their final colours, so the silver tone filter and the brown colour overlay stay off
  for them, as they are for today's tribe ovals.
- Ground shadow, hover glow and the rim mask keep working as they do now, because the built image is still just the
  frame's outline (ring plus gems).
- Preload and phone-copy lists are updated to the new file names; the old `oval-<tribe>` files are removed once
  nothing refers to them. Taunt files are untouched.

### 5. The shadow is its own layer

The shadow cannot be baked into the frame image. Several states cast a coloured glow from the frame image's own
outline (a gilded minion's permanent gold glow at `styles.css` about line 5578, and the Rise, Rebirth, Ward, armed
and targeted states). A shadow baked into that image would make every one of those glows show through it as a
coloured haze over the edge of the portrait, permanently on every gilded minion.

So the shadow is one shared image, drawn once per minion as a static layer placed with the frame's geometry, above
the portrait and below the frame. It never animates. This is one more static layer per minion than today, which is a
change from "nothing extra per card": measure it with `npm run perf` and a DevTools check on the production build
before shipping, and if it costs anything visible, stop and report back to Mike rather than shipping it.

### 6. Seating the ring, the plaque and the portrait

- Start with the new ring's bottom rim where today's sits, so the stat cluster's relationship to the frame is
  unchanged. The stat cluster itself never moves.
- The main gem is tall and its lower point hangs into the opening, close to where the tier plaque sits. The plaque
  keeps today's position and, as today, paints above the frame, so where the two overlap the plaque covers the gem's
  lower tip (on the old frame the gem's tip met the plaque's top edge). Mike settles the final seating by eye with
  the existing knobs. If he wants the gem fully clear of the plaque, that is a new decision for him, not a builder
  call.
- Keep every portrait framed as it is today. The portrait window already overfills the opening (`--fill`), so it
  should only grow where the new, slightly taller opening would otherwise show a gap. If the window's box changes,
  convert the per-card art offsets in `cardArt.data.json` by arithmetic so each portrait stays put; Mike re-tunes
  by eye any that look off.

### 7. Ready for cosmetics, not built

Nothing in this project adds a cosmetic. What makes it ready: frames are data (the definition file), the image a card
wears is chosen through one function, and a frame whose opening matches this oval drops in with no stylesheet work. A
future frame with a different outline needs its own measurements, which the script already prints.

## Constraints

- One frame image per minion at run time. No extra looping animation, no per-frame layout reads.
- No bare `cursor`, no `title=`, no viewport units; nothing here should need them.
- Desktop stays pixel-identical outside the frame itself; touch needs no special handling.
- This is a player-visible UI change: add a `patchNotes.ts` entry and a devlog file in the same PR.
- Work in the `feat/minion-frames-gems` worktree; run typecheck, lint, test and `build:web` before the PR.

## Verification

- Mike approves the preview sheet before the built images are wired into the game.
- A test that every printed tribe, and every printed two-tribe pairing, has a built image for both metals.
- The existing art-coverage, preload and phone-art tests pass with the new names.
- Mike checks the look in his own tab: a warband of mixed tribes, a gilded minion, a two-tribe minion, a Taunt
  minion beside them, the hover glow, and a dragged card's shadow. Claude does not drive the game to verify.

## Left to the builder

- Where the source layers live in the repo, and the definition file's exact shape and location.
- Output file naming and the canvas size.
- How the two-tribe pairings are read from the card data.
- Whether one outline mask serves both metals or each gets its own.
- Whether `standard-oval-v2.png` is kept as the last-resort fallback or replaced by the silver neutral image.
- The exact cleaning thresholds, checked by eye against the built images.
