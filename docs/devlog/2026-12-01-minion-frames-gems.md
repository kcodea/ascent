# 2026-12-01 — New minion frames built from layers (ring + gems + inner shadow)

Mike painted a new minion frame in layers: a plain polished ring (silver, and gold for Gilded), gems in their own
metal settings (a large "main" gem and a smaller side diamond, ten colours each), and a soft inner shadow. The 20
per-tribe oval images (`oval-<tribe>.webp`, `oval-<tribe>-gilded.webp`) and `standard-oval(-v2).png` are gone.
Design and plan: `docs/superpowers/specs/2026-11-30-minion-frames-gems-design.md`,
`docs/superpowers/plans/2026-12-01-minion-frames-gems.md`.

## What a minion wears now

- **One pre-built image per look**: ring + three gems, in `apps/web/public/frames/minion/`:
  `<silver|gilded>-<tribe>.webp`, and `<silver|gilded>-<tribe>-<tribe2>.webp` for each printed two-tribe pairing
  (top gem = first tribe, side gems = second). `minionFrame/minionFrame.ts` picks the file; a pairing with no built
  image falls back to the first tribe's frame. The frame follows `tribe` / `tribe2` only, never "all tribes".
- **The inner shadow is its own layer** (`.cinner`, one image per metal: `shadow-silver.webp`, `shadow-gilded.webp`),
  above the portrait and below the ring. It is NOT baked into the frame image: every frame glow (Gilded, Rise,
  Rebirth, Ward, armed, targeted) is a drop-shadow cast from the frame image's alpha, so a baked shadow would glow.
- **Taunt keeps the old shield** and **the tier plaque is unchanged** (owner decisions). The plaque now overlaps the
  lower half of the main gem. Owner ruling 2026-12-01, shown both options on real cards: "Keep it covering the gem".

## How to rebuild or change it

```
npm run frames:build
```

- Source layers: `assets-src/minion-frames/` (unmodified; the script does the cleaning).
- Settings: `packages/ui/src/minionFrame/minionFrames.json`: gem colour per tribe, the pairings, and per-set nudges
  (`mainGem` / `sideGem` `dx dy scale`, `sideGem.at` = how far down the ring, `shadow` `dx dy scaleX scaleY`).
- The script cleans stray pixels off the rings, clears the faint film from the middle of the shadow, places every
  set on one 1240x1500 canvas with the opening's centre on the same point, and writes the frames, the two shadows,
  `outline.webp` (the glow-rim / tint mask), `minionFrame.measured.json` and a review sheet at
  `tmp-frames-preview/minion-frames.png` (git-ignored; the owner approves it before changes ship).
- **A new two-tribe card**: `minionFrame.test.ts` fails with the pairing to add to `pairs`; add it and re-run.
- **A new frame set** (a future cosmetic): add its layers under `assets-src/minion-frames/<set>/` and an entry under
  `sets`. A set whose opening matches this oval needs no stylesheet change.

## Fitting on the card

`styles.css` "AUTHORED FRAMES" takes its three frame-box numbers from `minionFrame.measured.json`, and
`minionFrame.test.ts` pins them, so a rebuilt frame with a different shape fails CI until the stylesheet follows.
The new ring is fitted to the OLD oval's width with its bottom rim on the old rim's line, so `--sh`, `--dy`,
`--frameY`, the tier seat and the stat cluster are untouched, and the existing portrait window already covers the
new opening (a test pins that too). The Ward shell, Immune shield, frozen-shop ice ring and Rebirth fire are sized to
the old oval's footprint, which the new frame matches; they were left as they are.

## Not done / follow-ups

- The cosmetic side (a frame category, drops, an equip screen) is a later project; only the build route is ready.
- Render cost of the extra shadow layer was not profiled in DevTools in this session (it is one static,
  unfiltered element per oval minion).
- The frozen-shop ice ring and the Rebirth fire were painted / tuned for the old, slightly taller oval.
