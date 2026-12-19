# New Minion Frames With Separate Gems: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the 20 per-tribe oval frame images with frames built from Mike's layered art (ring + three gems per look, one shared inner-shadow layer), checked on a preview sheet before they reach the game.

**Architecture:** Layered source art and one JSON config live in the repo. A Node script (`npm run frames:build`) cleans the art, composes one image per look onto a shared canvas, and writes a shadow image, an outline mask, measured geometry and a preview sheet. The game picks the built image through one function; the stylesheet's oval geometry is re-derived from the measured numbers.

**Tech Stack:** Node + `sharp` (already a dependency, see `scripts/build-card-plate.mjs`), React (`packages/ui/src/Card.tsx`), CSS (`packages/ui/src/styles.css`), Vitest.

**Spec:** `docs/superpowers/specs/2026-11-30-minion-frames-gems-design.md`. Read it first; this plan argues from it.

## Global Constraints

- Worktree `.claude/worktrees/minion-frames`, branch `feat/minion-frames-gems`. Run `npm install` in the worktree before trusting any local check. Never push to `main`; open a PR, wait for the `verify` check, squash-merge.
- One frame image (ring + gems) per minion at run time, plus one shared static shadow layer. No looping animation, no per-frame layout reads.
- Taunt shields (`taunt-*.webp`), the tier plaque and stars, spell frames, and the attack / health / medallion cluster are not touched.
- Every `<img>` carries `decoding="sync"`. No bare `cursor`, no `title=`, no raw `vw`/`vh`.
- Desktop stays pixel-identical outside the oval frame itself.
- Two owner gates: Mike approves the preview sheet (end of Task 2) before any game wiring, and checks the result on real cards in his own tab (end of Task 4) before merge. Do not drive the game to verify the look.
- Same PR: a `packages/ui/src/patchNotes.ts` entry (prepended, plain English) and a new file in `docs/devlog/`.
- Before the PR: `npm run typecheck && npm run lint && npm test && npm run build:web`, all green, results reported.

## Review Focus

1. A minion gains a second tribe during play that no printed card has: it must show its first tribe's single-tribe frame, never a broken image. (Task 3 test.)
2. A card with no tribe set reaches the frame chooser: it must show the neutral frame. (Task 3 test.)
3. A new two-tribe card is added to content later without re-running the script: CI must fail with a message naming the missing pairing. (Task 1 test.)
4. The cleaning step eats real ring edge instead of only stray specks: the built ring must keep at least 99% of its solid pixels. (Task 2 script assertion.)
5. Phone builds use reduced copies of public art found by filename: the new folder must be picked up. (Task 5 test.)

---

## File Structure

| File | Responsibility |
|---|---|
| `assets-src/minion-frames/silver/ring.png`, `main-<colour>.png`, `side-<colour>.png` | Unmodified source layers, silver set |
| `assets-src/minion-frames/gilded/ring.png`, `main-<colour>.png`, `side-<colour>.png` | Unmodified source layers, gilded set |
| `assets-src/minion-frames/shadow.png` | Unmodified shadow layer |
| `packages/ui/src/minionFrame/minionFrames.json` | Config: canvas, gem colour per tribe, pairings, per-set gem nudges, shadow floor |
| `packages/ui/src/minionFrame/minionFrame.measured.json` | Written by the script: the geometry the stylesheet uses |
| `packages/ui/src/minionFrame/minionFrame.ts` | Chooses the built image for a card |
| `packages/ui/src/minionFrame/minionFrame.test.ts` | Chooser, coverage and geometry tests |
| `scripts/build-minion-frames.mjs` | The build script |
| `apps/web/public/frames/minion/` | Built output: `<set>-<tribe>.webp`, `<set>-<tribe>-<tribe2>.webp`, `shadow.webp`, `outline.webp` |

Colours: `gold green indigo orange periwinkle purple red smoky-quartz teal white`.

---

### Task 1: Source art and config

**Files:**
- Create: `assets-src/minion-frames/**` (43 files), `packages/ui/src/minionFrame/minionFrames.json`
- Test: `packages/ui/src/minionFrame/minionFrame.test.ts`

**Interfaces:**
- Produces: `minionFrames.json` with this shape, read by the script (Task 2) and the chooser (Task 3):

```json
{
  "canvas": { "w": 1240, "h": 1500, "cx": 620, "cy": 790 },
  "gemColour": { "beast": "green", "dragon": "white", "mech": "indigo", "undead": "teal", "demon": "purple",
                 "neutral": "smoky-quartz", "kobold": "red", "dwarf": "gold", "celestial": "periwinkle", "spirit": "orange" },
  "pairs": [["beast", "dragon"]],
  "sets": {
    "silver": { "mainGem": { "dx": 0, "dy": 0, "scale": 1 }, "sideGem": { "dx": 0, "dy": 0, "scale": 1, "at": 0.47 } },
    "gilded": { "mainGem": { "dx": 0, "dy": 0, "scale": 1 }, "sideGem": { "dx": 0, "dy": 0, "scale": 1, "at": 0.47 } }
  },
  "shadow": { "floor": 15 }
}
```

`canvas.cx/cy` is where the centre of every ring's opening lands. `pairs` is ordered `[tribe, tribe2]`. `dx/dy` are canvas pixels; `at` is the side gems' height as a fraction of the ring's own height.

- [ ] **Step 1: Copy the source art, renamed, unmodified.** From Mike's machine (paths in the spec, "The supplied art"):
  - `Silver Minion Frame.png` -> `silver/ring.png`; `Gilded Minion Frame.png` -> `gilded/ring.png`; `Shadow.png` -> `shadow.png`.
  - `ASCENT-Silver-Side-Gems/side-gem-<colour>-silver.png` -> `silver/main-<colour>.png`.
  - `ASCENT-Side-Gem-Diamond-Colors/sidegemdiamond-<colour>.png` -> `silver/side-<colour>.png`.
  - `ASCENT-Gold-Frame-Side-Gems/main-gem-<colour>-gold-frame.png` -> `gilded/main-<colour>.png`.
  - `ASCENT-Gold-Frame-Side-Gems/sidegemdiamond-<colour>-gold-frame.png` -> `gilded/side-<colour>.png`.
  - Do not copy the two "empty setting" files.

- [ ] **Step 2: Write the failing tests** in `minionFrame.test.ts`:

```ts
describe('minion frame config', () => {
  it('gives every tribe a gem colour that has source art in both sets', () => {
    // for each Tribe in TRIBE_LABEL's keys: cfg.gemColour[tribe] is defined, and
    // assets-src/minion-frames/<set>/main-<colour>.png and side-<colour>.png exist for set in ['silver','gilded']
  });
  it('lists every printed two-tribe pairing', () => {
    // for each def in CARD_INDEX (from @game/content) with def.tribe2:
    //   expect(cfg.pairs).toContainEqual([def.tribe, def.tribe2]),
    //   with message `add ["${def.tribe}","${def.tribe2}"] to minionFrames.json pairs and run npm run frames:build`
  });
  it('lists no pairing twice and none that no card prints', () => { /* set equality with the derived list */ });
});
```

- [ ] **Step 3: Run** `npx vitest run packages/ui/src/minionFrame` . Expected: FAIL (config file missing).
- [ ] **Step 4: Write `minionFrames.json`** with the values above and `pairs` filled from the card data (the spec's review counted 17; the test is the authority).
- [ ] **Step 5: Run the tests.** Expected: PASS.
- [ ] **Step 6: Commit** `feat(ui): minion frame source layers and config`.

---

### Task 2: The build script and the preview sheet

**Files:**
- Create: `scripts/build-minion-frames.mjs`
- Modify: `package.json` (add `"frames:build": "node scripts/build-minion-frames.mjs"`), `.gitignore` (add `/tmp-frames-preview/`)
- Creates on run: `apps/web/public/frames/minion/*`, `packages/ui/src/minionFrame/minionFrame.measured.json`, `tmp-frames-preview/minion-frames.png`
- Test: `packages/ui/src/minionFrame/minionFrame.test.ts`

**Interfaces:**
- Consumes: `minionFrames.json` (Task 1).
- Produces: files named `frames/minion/<set>-<tribe>.webp` and `frames/minion/<set>-<tribe>-<tribe2>.webp` (`set` is `silver` or `gilded`), `frames/minion/shadow.webp`, `frames/minion/outline.webp`, all `canvas.w` x `canvas.h`; and `minionFrame.measured.json`:

```json
{ "aspect": "1240 / 1500", "frameW": 0, "frameLeft": 0, "frameTop": 0, "artRatio": 0, "artCy": 0 }
```

- [ ] **Step 1: Write the failing test:**

```ts
it('has a built image for every look, both metals', () => {
  // for set in ['silver','gilded']: existsSync(public/frames/minion/<set>-<tribe>.webp) for all ten tribes,
  // and <set>-<a>-<b>.webp for every cfg.pairs entry; plus shadow.webp and outline.webp
});
```

- [ ] **Step 2: Run it.** Expected: FAIL (no files).

- [ ] **Step 3: Implement the script.** Per set, in this order:

  1. **Clean the ring.** Solid = alpha > 128. Keep only the largest connected solid component; grow it by 2px; set alpha to 0 everywhere outside the grown area; set alpha >= 250 to 255. Assert the kept component holds at least 99% of the solid pixels, else exit non-zero naming the set.
  2. **Measure the cleaned ring:** outer bounding box, and the opening (the largest fully-clear region not touching the image border): its bounding box and centre.
  3. **Place** the ring on a transparent `canvas.w` x `canvas.h` canvas so the opening's centre lands on (`canvas.cx`, `canvas.cy`), rounded to whole pixels.
  4. **Gem positions** (canvas pixels, gem image centred on the point, scaled by `scale`):
     - main gem: x = ring bbox centre x + `mainGem.dx`; y = midpoint of the ring's outer top and the opening's top + `mainGem.dy`.
     - side gems: y = ring bbox top + `sideGem.at` x ring bbox height + `sideGem.dy`; left x = midpoint of the ring's outer left edge and the opening's left edge on that row - `sideGem.dx`; right x mirrored with + `sideGem.dx`.
     - If any gem would fall outside the canvas, exit non-zero.
  5. **Compose** ring, then main gem, then both side gems. Write `<set>-<tribe>.webp` for each tribe (all three gems that tribe's colour) and `<set>-<a>-<b>.webp` for each pair (main gem `a`'s colour, side gems `b`'s). WebP `quality: 90, alphaQuality: 100`, the same as the plate script.

  Once, not per set:

  6. **Shadow:** alpha' = round(max(0, a - floor) x maxA / (maxA - floor)), where `maxA` is the image's largest alpha, so the centre clears and the rim keeps its strength. Place it centred on (`canvas.cx`, `canvas.cy`) at drawn size. Write `shadow.webp`.
  7. **Outline:** the alpha of `silver-neutral` as a white image. Write `outline.webp`.
  8. **Measured geometry** from the silver set, with W = `canvas.w`, `yb` = the ring's bottom edge on the canvas, `openW`/`openH` = the opening's size, and `ringW40` = the ring's outer width on the row 40% down the ring:
     - `OLD40` = the same 40%-down outer width measured on today's `apps/web/public/frames/oval-neutral.webp`, divided by 1059.
     - `frameW` = 1.481 x `OLD40` x W / `ringW40` (the new ring is as wide on the card as today's).
     - `frameLeft` = `frameW` x `canvas.cx` / W.
     - `frameTop` = (`yb` / W) x `frameW` - 0.8800 (the bottom rim lands where today's does: 0.8389 from today's constants plus today's `--frameY` 0.03 at `--sh` 0.73).
     - `artRatio` = `openH` / `openW`.
     - `artCy` = 0.8800 - ((`yb` - `canvas.cy`) / W) x `frameW`.
     Round to 4 decimals and write `minionFrame.measured.json`; also print them.
  9. **Preview sheet** to `tmp-frames-preview/minion-frames.png`: a dark (`#1e1e1e`) sheet with one cell per built image, silver rows then gilded rows, single tribes then pairs. Each cell shows `apps/web/public/fx/preview-art.webp` clipped to the opening, the shadow, then the frame, at 360px wide, with a 110px-wide copy beside it (about real card size), and a text label `<set> <tribe>[ / <tribe2>]`.

- [ ] **Step 4: Run** `npm run frames:build`, then the test. Expected: PASS.
- [ ] **Step 5: Check it is repeatable.** Run `npm run frames:build` again; `git status --short apps/web/public/frames/minion packages/ui/src/minionFrame` must show no change from the first run.
- [ ] **Step 6: Look at the sheet yourself** (Read `tmp-frames-preview/minion-frames.png`): no specks, no smudge in the silver opening, gems centred on the band, nothing clipped at the canvas edge. Fix thresholds or positions and re-run until clean.
- [ ] **Step 7: Commit** `feat(ui): build script and built images for the new minion frames`.
- [ ] **Step 8: OWNER GATE.** Send Mike the preview sheet. Apply any nudges he asks for by changing `minionFrames.json` and re-running; commit. Do not start Task 3 until he approves the sheet.

---

### Task 3: Choose the built image in the game

**Files:**
- Create: `packages/ui/src/minionFrame/minionFrame.ts`
- Modify: `packages/ui/src/Card.tsx` (the `TRIBE_OVALS` / `stdFrameSrcFor` / `hasTribeOval` block near line 228, the frame choice near line 1046, the `useStdFrame` block near line 1374)
- Test: `packages/ui/src/minionFrame/minionFrame.test.ts`

**Interfaces:**
- Consumes: `minionFrames.json` `pairs`.
- Produces:
  - `minionFrameFile(tribe: Tribe | undefined, tribe2: Tribe | undefined, golden: boolean): string` returning a public-relative path. Build it with the template `` `frames/minion/${set}-${name}.webp` `` so `apps/web/publicArt.ts` detects the whole folder.
  - `MINION_SHADOW_FILE = 'frames/minion/shadow.webp'`.

- [ ] **Step 1: Write the failing tests:**

```ts
describe('minionFrameFile', () => {
  it('silver for a normal minion', () => expect(minionFrameFile('beast', undefined, false)).toBe('frames/minion/silver-beast.webp'));
  it('gilded for a golden minion', () => expect(minionFrameFile('beast', undefined, true)).toBe('frames/minion/gilded-beast.webp'));
  it('a printed pairing uses its pair image', () => {
    const [a, b] = cfg.pairs[0];
    expect(minionFrameFile(a, b, false)).toBe(`frames/minion/silver-${a}-${b}.webp`);
  });
  it('an unbuilt pairing falls back to the first tribe', () => {
    // pick (a, b) with a !== b not in cfg.pairs
    expect(minionFrameFile(a, b, true)).toBe(`frames/minion/gilded-${a}.webp`);
  });
  it('same tribe twice is a single-tribe frame', () => expect(minionFrameFile('mech', 'mech', false)).toBe('frames/minion/silver-mech.webp'));
  it('no tribe is neutral', () => expect(minionFrameFile(undefined, undefined, false)).toBe('frames/minion/silver-neutral.webp'));
});
```

- [ ] **Step 2: Run.** Expected: FAIL (module missing).
- [ ] **Step 3: Implement `minionFrame.ts`.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Wire `Card.tsx`.**
  - Remove `TRIBE_OVALS`, `stdFrameSrcFor`, `hasTribeOval`. Every place that called `stdFrameSrcFor(card.tribe, !!card.golden)` now uses `publicArt(minionFrameFile(card.tribe, card.tribe2, !!card.golden))`.
  - The frame follows `card.tribe` / `card.tribe2` only. Do not read `universalTribe` for the frame.
  - Wherever `hasTribeOval(...)` decided the `tribeframe` class for a non-Taunt minion, the answer is now always true. Taunt's own `hasTribeTaunt` logic is unchanged.
  - Keep the existing `onError` fallback (a failed load drops the `stdframe` class).
  - Inside the `useStdFrame` block, before the frame `<img>`, add the shadow layer: `<span className="cinner" aria-hidden="true" />`. It must not carry the `cframe` class (frame glows and tone filters key on `.cframe`).
- [ ] **Step 6: Run** `npm run typecheck:web` and `npx vitest run packages/ui`. Expected: typecheck clean; note any geometry or preload tests now failing, they are Task 4 and 5.
- [ ] **Step 7: Commit** `feat(ui): minions wear the built frame for their tribes`.

---

### Task 4: Stylesheet geometry, shadow layer, portrait window

**Files:**
- Modify: `packages/ui/src/styles.css` ("AUTHORED FRAMES" block from about line 5007; the Ward glass box near line 2155), `packages/ui/src/rebirthCrown.ts`, `packages/ui/src/cardArt.data.json`
- Test: `packages/ui/src/minionFrame/minionFrame.test.ts`, plus the existing geometry tests `tripleHintOval`, `minionArtFill`, `tauntFreezeFit`, `immuneShield`

**Interfaces:**
- Consumes: `minionFrame.measured.json` (`aspect`, `frameW`, `frameLeft`, `frameTop`, `artRatio`, `artCy`).

- [ ] **Step 1: Write the failing test** that pins the stylesheet to the art:

```ts
it('the stylesheet uses the measured frame geometry', () => {
  // read styles.css; in the `.card.compact.stdframe .cframe-img` rule:
  //   width multiplier === measured.frameW, left multiplier === measured.frameLeft, top multiplier === measured.frameTop
  // in the `.card.compact.stdframe .art` rule: height multiplier === measured.artRatio
  // `.card.compact.stdframe .cglow` and `.cinner` use the same three multipliers and aspect-ratio measured.aspect
  // (compare as numbers to 4 decimals)
});
```

- [ ] **Step 2: Run.** Expected: FAIL (old constants).
- [ ] **Step 3: Re-derive the oval rules** on `.card.compact.stdframe`:
  - `.cframe-img`, `.cglow`, `.cframe-tint`: `width: calc(var(--ccw) * <frameW> * var(--sh))`, `aspect-ratio: <aspect>`, `left: calc(var(--ccw) * (0.5 - <frameLeft> * var(--sh)))`, `top: calc(var(--ccw) * (0.5 - <frameTop> * var(--sh) + var(--dy) + var(--frameY)))`.
  - Set the default `--frameY: 0` (today's 0.03 is folded into `frameTop`). Leave `--sh`, `--fill`, `--dy`, `--tier`, `--artZoom` at today's values.
  - `.cglow-rim` and `.cframe-tint` masks: `url('/frames/minion/outline.webp?mask')`.
  - Drop the `--frame-tone` silver filter and the `--fovl` brown overlay defaults for `.stdframe` (every oval is now painted in its final colour); keep them for Taunt exactly as they are.
- [ ] **Step 4: Add the shadow layer rule.** `.card.compact.stdframe .cinner`: `position: absolute; pointer-events: none;` the same width / aspect / left / top as `.cframe-img`; `background: url('/frames/minion/shadow.webp') center / 100% 100% no-repeat;` a z-index above `.art` (1) and below the frame (3), checked against whatever else sits at 2. No filter, no transition, no animation.
- [ ] **Step 5: Recentre the portrait window** (`.card.compact.stdframe .art`): height multiplier `<artRatio>` in place of 1.285, and top `calc(var(--ccw) * (0.5 - <artRatio / 2> * var(--sh) * var(--fill) + <artCy> * var(--sh) + var(--dy)))`. Then set the default `--artY` so a portrait with no per-card entry sits at the same place on the card as before the change (same distance from the stat cluster), and scale each `y` in `cardArt.data.json` by 1.285 / `artRatio` so per-card nudges keep their pixel size. State both numbers in the commit message.
- [ ] **Step 6: Update the dependents** of the old oval constants so they follow the new geometry: the Ward glass box rule, `rebirthCrown.ts`, and the four geometry tests. Change a test's expected numbers only where it encoded the old frame image; do not weaken what it checks.
- [ ] **Step 7: Run** `npx vitest run packages/ui`. Expected: PASS except the preload / phone tests of Task 5.
- [ ] **Step 8: Measure.** `npm run perf`, and on `npm run build:web` output a DevTools performance capture of a full shop + warband with drag. Compare against `origin/main`. If the shadow layer costs anything visible, stop and report to Mike; do not ship it.
- [ ] **Step 9: Commit** `feat(ui): oval geometry, inner shadow layer and portrait window for the new frames`.
- [ ] **Step 10: OWNER GATE.** Serve the branch for Mike in a Terminal tab from this worktree and ask him to check: a mixed-tribe warband, a gilded minion, a two-tribe minion, a Taunt minion beside them, the hover glow, a dragged card's shadow, and the tier plaque against the main gem's tip. Apply seating nudges with the existing knobs; if the built images need a nudge, change `minionFrames.json`, re-run, re-commit.

---

### Task 5: Preload, phone copies, clean-up, notes

**Files:**
- Modify: `packages/ui/src/preloadPlan.ts`, and the tests that name old files: `preloadPlan.test.ts`, `artPlanCoverage.test.ts`, `phoneArt.test.ts`, `tapInspect.test.ts`, `popIn.test.ts`, `apps/web/publicArt.test.ts`, `apps/web/phoneArtPlugin.test.ts`
- Modify: `packages/ui/src/patchNotes.ts`; Create: `docs/devlog/2026-12-01-minion-frames-gems.md`
- Delete: `apps/web/public/frames/oval-<tribe>.webp` and `oval-<tribe>-gilded.webp` (20 files)

- [ ] **Step 1: Update the expectations first** so they fail for the right reason:
  - `preloadPlan.test.ts`: the shop lane holds `frames/minion/silver-beast.webp` and `frames/minion/shadow.webp`; a tribe not in the run (`silver-mech`) is not in the chrome lane; `frames/minion/gilded-beast.webp` and pair images load in the later lane.
  - `artPlanCoverage.test.ts`: the phone-copy rule matches `/m1/frames/minion/silver-beast.webp`.
  - `apps/web/publicArt.test.ts`: the must-have list names `frames/minion/silver-beast.webp`, `frames/minion/gilded-beast-dragon.webp` (or another built pair), `frames/minion/shadow.webp`, `frames/minion/outline.webp`.
  - The other listed tests only use an oval filename as sample data; switch the sample to `frames/minion/silver-beast.webp`.
- [ ] **Step 2: Run** `npx vitest run packages/ui apps/web`. Expected: FAIL in `preloadPlan` and the coverage tests.
- [ ] **Step 3: Update `preloadPlan.ts`:** the shop-lane pattern takes `frames/minion/silver-<tribe>.webp` (single-tribe only) and `frames/minion/shadow.webp` in place of `oval-(?!.*gilded)`; `TRIBE_FILE` also reads the tribe from `frames/minion/(silver|gilded)-<tribe>`; the hand-written list entry `frames/standard-oval-v2.png` becomes `frames/minion/outline.webp` if that file is no longer referenced anywhere.
- [ ] **Step 4: Delete the 20 old oval files.** Delete `standard-oval-v2.png` too only if `grep -rn "standard-oval" packages apps --include=*.ts --include=*.tsx --include=*.css` finds nothing outside tests; otherwise leave it and say so in the PR.
- [ ] **Step 5: Run** the same vitest command. Expected: PASS.
- [ ] **Step 6: Notes.** Prepend a `patchNotes.ts` entry in plain English (new minion frames: a polished silver ring, gold when tripled, with gems in the tribe's colour; two-tribe minions show both colours). Write the devlog file: what changed, how to rebuild (`npm run frames:build`), how to add a frame set, the two owner decisions (Taunt keeps the old shield, plaque unchanged), and that the shadow is its own layer and why.
- [ ] **Step 7: Full gates.** `npm run typecheck && npm run lint && npm test && npm run build:web`. Expected: all green. Then `git diff --stat origin/main` and read it.
- [ ] **Step 8: Commit, push, PR.** `git push -u origin feat/minion-frames-gems`, `gh pr create`, wait for `verify`, and report the PR link and the gate results. Do not arm auto-merge: merge (squash) only on Mike's go, since he approves the look first.
