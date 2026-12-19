# 2026-12-06: Fold, a hero attack (intended Ancient)

Branch `feat/hero-attack-fold`, built on the dev-only scaffold (`9733c89ca`). The folder started as a copy of Fourth
Wall; every file was rewritten and nothing of it is left.

## The idea

The striker pinches the space over the struck hero and folds it like paper. Owner ruling ("Fold as light"): the board
is DOM and is never captured or warped. The folding is done with glowing panes of light that turn in real 3D
(foreshortened through edge-on, in perspective, with a lit free edge and a back face of a different tone). Where a pane
lifts away, the space goes dark and stars show through. Everything else is fine glowing crease lines, additive light
and soft motes. The board never moves; only the struck portrait gets a transform reaction, restored on every exit.

## The four looks

- **I, crease snap.** A crease of light runs across the target. A pane lifts off it, folds over the portrait, hangs a
  beat and slams flat. The blow lands on the slam.
- **II, the cross.** Two creases cross over the target. Two panes fold in turn; the first slam is a tick (no damage),
  the second is the blow, where the creases meet.
- **III, crumple.** The space round the target crumples inward over a dark starry hole: facets of light (lit along one
  fold, faint faces) swirl in and hold. Then it springs back and a starburst of tapered crease lines flares out, each
  line on its own alpha, a bead of light running out along it. The blow lands on the burst.
- **IV, origami (the showpiece).** The whole view becomes a faint sheet of light. Four folds (x, y, x, y) halve it
  toward the target, each flap turning over in perspective, the space it leaves going dark with stars. The packet
  crushes to a hot point (a contracting ring), then snaps open in four quick unfolds. The blow lands on the snap open,
  and a glowing crease grid (the quarters of the sheet) lights in a wave from the target and fades.

## Code

- `heroFold/heroFoldConfig.ts`: tuner config, the plan (cues per tier), the geometry (creases, panes, facets, burst,
  sheet steps, grid, seeded stars) and `paneProject`, the 3D fold projection.
- `heroFold/heroFoldTextures.ts`: ten small textures painted once per session (no image files).
- `heroFold/heroFoldScene.ts`: the Pixi scene on `FxPool`. Persistent pieces are built during the damage formation and
  only moved by `render(t)`, a pure function of the attack clock. Panes are small `MeshSimple` grids written in place.
  No Graphics, no filters, no paint-property animation.
- `heroFold/heroFold.ts`: the runner (sounds, cues, portrait reactions, teardown).
- `HeroFoldTuner.tsx`: the rare tuner panel.

## Sounds

No new clips. The machine had no mp3-capable decoder to check lengths, so Fold reuses twelve existing `fx/` clips
(pinch, crease shimmer, card flip, whoosh, whip snap, ground impact, reveal impact, crinkle, stars implode, pulse boom,
quest shimmer, cinematic swoosh). **Shared change needed:** `audio/codeClips.ts` still lists the glass clips under
`fold` and must list these twelve instead (and its snapshot regenerated).

## What I looked at

Headless captures at 1920x1080 for all four tiers in both directions, and at 844x390 for I and IV. Fixed from the
frames: panes were milky and opaque (fill cut, rim kept); the void was too faint (deeper, bigger stars, more of them);
the crumple facets read as beige paper tiles (now shards of light over a stacked dark hole); the starburst was too
thin; the snap open washed the whole view white (now a short faint sheet flash); the crush was a plain white ball
(now a small hot glow and a contracting ring); the first unfold's flap ignored the crush scale.

## Not done

- No new sound design; the reused clips are a placeholder pass.
- The shared tests (stage camera, damage formation, knockout tier, tuner buttons) were not run for Fold under the
  machine-load rule.
