# 2026-12-06: Inkstroke, a Rare hero attack

Style id `ink`, a **Rare**. Built from the approved motion sketch (`INK` and its CONCEPTS entry in the attack-FX
sketch file). Dev-only for now: the shared wiring (`heroAttackStyle.ts`, `codeClips.ts`, `Recruit.tsx`) belongs to
the lead and was not touched on this branch.

## The idea

Calligraphy brushstrokes of black ink slash the target, with violet light bleeding round the ink. Tapered brush
trails with dry-brush bristle edges and flung ink drops. On the big look the ink floods the portrait black, one WHITE
stroke cuts through it, and the soaked ink shatters away.

## The looks (Rare rule: two looks)

`inkLook(tier) = tier >= 3 ? 'flood' : 'cross'`, the same mapping `heroCoin` uses. A knockout always plays Look 2.

- **Look 1 (shared tiers 1-2): the cross.** Ink drops spiral into a bead at the striker (a violet halo and a
  contracting thin ring under them). The bead streaks to the target on a bowed path with an ink trail and a violet
  trail. Two brushstrokes are drawn across the portrait in an X, each revealed from the press to the dry tail. Drops
  fly off each stroke end. The blow lands on the second stroke.
- **Look 2 (shared tiers 3-4, knockouts): the flood.** The same two strokes, then ink blooms seep in, first along the
  strokes and then between them, each with violet light under it. The soak darkens beneath the blooms (the disc sits
  on a lower layer, so the lobed edges and tendrils stay on top). The soaked portrait trembles. One white stroke cuts
  through it. The blow lands on the shatter: irregular glassy ink slivers fly away from the cut line, ink smoke puffs,
  a toned-down white and violet flash, and two rings.

The struck portrait gets a small nudge per stroke, a tremble in the flood, then knockback and squash on the impact.
Both directions mirror: stroke angles are set relative to the blow direction.

## Code layout (`packages/ui/src/heroInk/`)

- `heroInkConfig.ts`: dials (per look and global), ranges, caps, the store (`ascent.heroink.v1`), the plan
  (`inkPlan`), the cue list (`inkCues`), stroke geometry (`inkStrokes`, `strokePoint`), the bead path and the camera.
- `heroInkTextures.ts`: every texture is painted on a canvas once and cached. Brush strokes (two ink seeds, one
  white, one blurred glow profile) with 72 bristles that each run dry at their own point, specks, ink drops, two
  bloom shapes with tendrils, the soak disc, smoke, four jagged sliver shapes and a thin ring.
- `heroInkScene.ts`: `HeroInkScene extends FxPool`. Six strip meshes (24 points each) for the two ink strokes, their
  violet bleeds and the white cut. The stroke reveal rewrites vertex and UV buffers in place. Everything else is
  pooled sprites (cap 260).
- `heroInk.ts`: `playHeroInk`, the runner on the shared `Sequence` (lands once), `StageCamera`, `PortraitMover` and
  `AttackVoices`. Every exit restores the DOM and destroys the scene.
- `heroInk.test.ts`: 24 tests (look mapping, tuner, plan, geometry and mirroring, lands once, both directions within
  the cap, knockout, finish and cancel, reduced motion, pool drain and destroy).
- `packages/ui/src/HeroInkTuner.tsx`: the Rare tuner (Look 1 and Look 2 groups, eight sound groups, colours).

## Sounds

New clips (ElevenLabs sound effects, trimmed and levelled, mono 44.1 kHz 128 kb/s):

| clip | length | use |
| --- | --- | --- |
| `fx/ink-brush` | 0.52 s | each brushstroke (the second a step higher) |
| `fx/ink-splat` | 0.37 s | a stroke landing; Look 1's impact |
| `fx/ink-flood` | 0.89 s | Look 2's flood; reversed as the gather riser |
| `fx/ink-shatter` | 0.78 s | Look 2's shatter (the blow) |

Reused: `fx/whoosh-03` (bead), `fx/reaping-slash` (white cut), `fx/blue-impact-hit` (impact punch).

## What I looked at

Headless capture rig (manual clock, 1920 x 1080), contact sheets of both looks in both directions at 3 and 40
damage. First pass fixes: a visible gather, a shatter that read as a white flash only, a soak that sat over the blooms.

Second pass, after the lead's review (Look 1 close, Look 2 below the bar):
- Strokes read as uniform tubes with round caps. Now a calligraphy pressure profile: a sharp entry, a press, a swell
  at a third, a long taper into dry bristle streaks, ragged edges. Half as wide (`INK_BASE_WIDTH` 0.55 to 0.3). While
  a brush moves its leading edge narrows, so the reveal never shows a square end.
- The flood was a solid black disc. Now translucent violet-black lobes of uneven density creep in from the strokes
  and the rim, with dark veins and faint sheen; the portrait shows through until the last fifth of the flood, then
  it is black for about 180 ms before the cut.
- The cut was a flat white tube with a square head. Now a needle of light (its own texture, `brushCut`): a hot white
  core inside a violet bloom, additive, a needle-sharp entry and a long taper, drawn in 80 ms.
- The slivers were flat dark polygons. Now thin jagged shards with a violet rim light, stretched along their flight,
  fewer (11) and faster, plus fine ink droplets and a wisp of smoke.
- The big soft white ring is gone. The impact is a tight violet-white rim ring and a crown of ink drops thrown off
  the rim. Look 1's ring is tighter and violet too.

## What I measured

Unit tests only. The sprite count stays within its cap at 3, 8, 12 and 40 damage in both directions. No frame-time
profile was taken (the capture rig runs a manual clock in a headless shell, which is not representative).

## Not done

- Frame-time profile in a real browser against the 240 fps bar.
- The struck portrait sits near a screen corner, so long strokes run off screen there (shared geometry).
- The big `-N` sits on top of the shatter for its first frames.
- At full soak (about 180 ms) the portrait is a dark disc; the bloom lobes show at its edge.
- Shared wiring: add `ink` to `ATTACK_FX_CLIPS` and regenerate the `codeClips` snapshot.
