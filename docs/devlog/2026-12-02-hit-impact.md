# 2026-12-02 — Hit weight: every hit lands by its damage (R-HIT-OOMPH-01)

Owner-approved direction (2026-12-02, from a concept mock): make hits feel heavier, scaled by damage, built on the
effects we already have, top-down, nothing new drawn. Rule `R-HIT-OOMPH-01`. Branch `feat/hit-impact-oomph`.

**Gentle pass (same day).** The owner scored the first pass 7.4/10: *"The hit stop seems a bit long and the dmg numbers
get too large for sure. I just want to GENTLY improve the impact animation and effects to add a bit more oomph."*
Only the NEW keys' defaults moved (roughly halved or toned down), plus two fixes: crowded damage numbers are fitted so
they never overlap, and the contact flash is an oval inset into the card instead of a rectangle. The numbers below are
the gentle pass.

## What a player sees

- **Hit-stop on every swing.** Attacker and defender freeze at contact: 18 ms on a small hit, 30 at 50, 45 at 150,
  65 at 500+ (1x). A Cleave keeps its own 85 ms when that is longer; a Ward-blocked hit gets the lightest stop. The
  burst, the knock-back and the clatter play when the freeze lets go.
- **The damage number grows a little with the hit.** 48 px on a small hit (exactly the owner-locked look) up to 60 px
  from 500 (+25%), with a slightly firmer pop (1.7 to 1.8 overshoot, 400 to 340 ms).
- **Numbers never overlap.** When several damage numbers land in one beat on one row (a Cleave, a spray), each is
  fitted to the distance to its nearest neighbour, at rest and at the top of its pop (`markCrowding` in
  `choreo/channels/float.ts`, `fitDmgFont` in `floatConfig.ts`; the digit width, 0.667 em of Outfit 900, was measured
  in the built game). A lone number is never shrunk.
- **Contact squash and flash.** The attacker squashes 1.5% to 4.5% for the freeze and springs back on the existing
  rebound; the struck card's portrait flashes faintly white (opacity 0.12 to 0.32, 50 ms), as an oval inset into the card.
- **One trauma shake** replaces the fixed 7 px kill shake and 13 px crit shake. Every hit adds trauma by its size, a
  kill, a crit and a massive slam add more; it stacks to 1 and drains linearly. The board moves `8 px x trauma^2` and
  turns up to 0.35 degrees, so small hits do not move it at all and a massive hit gives it a short, calm nudge.
- **A sized smack.** The same smack clips, a little louder and deeper as the hit grows, with a soft second smack
  pitched down under it from 150 damage.
- **The energy ring on medium hits**, smaller (0.5 of the large ring, one ring). Small hits throw none (as before).
- **A lethal hold** before every killing blow's death: 25 ms at 1, 45 ms at 50, then the existing ring-out from 150.
- **Speed keeps the punch.** At higher combat speed the travel and the gaps race as before, but the hit-stop and the
  number pop divide by `max(1, speed x 0.6)`: at 3x they shrink 1.8x, not 3x. A Skip divides by the full speed.

## What read as sloppy in the first pass (watched frame by frame at quarter speed)

- The shake moved all fourteen cards on nearly every hit, and its 1.2 degree board turn slid the outer cards up to
  ~17 px, so a row read as cards jittering independently rather than a table being struck.
- The white flash was a rounded rectangle over an OVAL card portrait: for a frame it lit the frame's corners and read as
  a white box, and at 0.75 it washed the art out.
- The squash (up to 10%) on an already tilted attacker read as a wobble rather than a press.
- A ring on every small hit added noise to the most common hit in the game.
- The numbers: up to 92 px, and a Cleave's three 1100s merged into "11C1100100".
- The hit-stop at 95 to 140 ms read as a hitch rather than weight.

## How it is built

- `hitClatter/hitWeight.ts` is THE curve: `alongTiers(amount, [small, medium, large, massive])` puts each value on its
  Hit Clatter threshold (1, 50, 150, 500) and blends on a log scale between them, flat past 500 (the same shape as
  `hitPowerFor`). `hitWeight` is that curve from 0 to 1. Everything new reads it: `swingHitStopMs`, the float vars,
  the squash, the flash, the trauma, the smack. `punchDivisor` is the speed rule.
- **Lockstep.** The replay computes the swing's freeze ONCE when it builds the lunge (`swingStopRef`: 1x figure through
  the punch divisor) and hands the same number to the lunge (`hitStopMs` + `punchDiv`: the empty-tween freeze is
  stretched by `speed / punchDiv` inside the `timeScale(speed)` timeline), the impact beat's hold (`impactHoldMs`), the
  clatter's start (`baseDelayMs`), the deaths (`deathWaitHoldMs`) and the cue runner (`hitStopRealMs`). Pure callers
  (the authored timeline, the final hold) read `Moment.hitStopMs`, stamped in `compile.ts` from the impact's damage.
  `hitWeight.test.ts` steps the built timeline and checks contact to impact equals the replay's hold at 1x, 3x and
  under a Skip, and that a Cleave's three 1100s fit side by side at rest and at the pop's peak.
- **Shake** (`hitClatter/traumaShake.ts`): each add rebuilds one running, additive, transform-only Web Animation per
  `.unit .card` from the new trauma to zero (keyframes sampled at 60 Hz from hashed smooth noise), so the compositor
  plays it with no per-frame script. A shake under 0.6 px at its peak plays nothing. The turn is the BOARD's: each
  card's slide about the board centre is folded into its translate (its rect read once per add, all reads before any
  write). Never a `.row` (stacking contexts). Off under reduced motion and while a Skip races; the crit's part still
  obeys Critical Strike's `shakePx` 0, the massive slam's still obeys `shakeOn` and `massiveRestMs`.
- **Flash** (`hitClatter/hitFlash.ts`): four pooled static white ellipses (`.hitflash`, z 109, under the FX canvas),
  inset 12% / 10% into the card box, whose opacity alone animates.
- The `shaking` / `critShaking` replay state and their `.app` classes are gone; the CSS keyframes stay for the labs.

## New tuner keys (all new; no shipped value changed) — gentle-pass defaults

- **Lunge:** `hitStopSmall` 18, `hitStopMedium` 30, `hitStopLarge` 45, `hitStopMassive` 65, `punchShare` 0.6,
  `squashMin` 0.015, `squashMax` 0.045, `squashMs` 30.
- **Hit Clatter:** `lethalSmall` 25, `lethalMedium` 45, `ringSmall` 0, `ringMedium` 0.5, `hitFlashMin` 0.12,
  `hitFlashMax` 0.32, `hitFlashMs` 50, `traumaSmall` 0.07, `traumaMedium` 0.18, `traumaLarge` 0.27, `traumaMassive` 0.37,
  `traumaKill` 0.15, `traumaSlam` 0.18, `shakeMaxPx` 8, `shakeMaxDeg` 0.35, `shakeDecay` 2.2, `shakeFreq` 16,
  `smackGainMin` 0.9, `smackGainMax` 1.15, `smackRateMin` 1.04, `smackRateMax` 0.92, `smackLowGain` 0.35,
  `smackLowRate` 0.62.
- **Damage Float:** `dmgSizeMassive` 60, `popMassive` 1.8, `popMsMassive` 340.
- **Critical Strike:** `critTrauma` 0.27.

## Judgement calls

- The damage number still pops at contact (the start of the freeze), with the flash; the burst and knock-back wait for
  the freeze to end. A Ricochet's bounce still launches on the impact beat as before.
- Dust already played on every hit and chips already from large, so the only effect moved to lower tiers is the ring
  (now medium only).
- With the calmer shake, a small kill no longer shakes the board at all (the old fixed kill shake moved it 7 px on
  every kill). The kill shake is sized by the moment's biggest killing blow.

## Measured (gentle pass)

Prod builds (`VITE_PERF_BENCH=1`) of `origin/main` and this branch, isolated headless shell (real GPU, ANGLE D3D11,
frame rate uncapped so a rAF interval is the frame's own cost), 1920 x 1080, one warm-up fight first, the same staged
7v7 fights (same boards, same seed) on both. rAF interval in ms, before -> after:

| fight | mean | p95 | p99 | worst | frames > 4.17 ms |
|---|---|---|---|---|---|
| mixed, 1x | 0.85 -> 0.86 | 1.98 -> 2.06 | 3.35 -> 3.32 | 22.3 -> 22.2 | 155 / 31,988 -> 183 / 32,851 |
| massive, 1x | 0.93 -> 0.94 | 2.09 -> 2.11 | 3.51 -> 3.44 | 19.8 -> 26.5 | 241 / 34,260 -> 231 / 35,083 |
| mixed, 3x | 0.90 -> 0.95 | 2.35 -> 2.35 | 3.76 -> 4.04 | 27.3 -> 46.5 | 103 / 13,463 -> 121 / 13,344 |
| large, 3x | 0.97 -> 1.05 | 2.45 -> 2.61 | 3.98 -> 4.28 | 18.6 -> 20.4 | 127 / 14,834 -> 153 / 14,017 |

One run each; the first pass's run moved the same worst frames the other way (45.4 -> 29.5 on mixed 3x), so the
worst column is single-spike noise present on both builds. The means and p95s sit within ~0.1 ms. The shake is
compositor-run Web Animations, the flash is an opacity one-shot, and nothing new reads layout per frame. The pre-existing
worst-frame spikes over the 4.17 ms budget are on both builds and are not this change's.

Before / after recordings (1920 x 1080, 120 fps), phone stacks and a side-by-side page live in the session scratchpad,
not the repo: one clip per tier (every hit in it lands in that tier) plus a mixed fight, each at 1x and 3x, 7 minions a
side with a Cleave and a sure crit on each side. A headless CDP screencast tops out at ~80-100 frames a second at 1080p,
so the page's clocks ran at half speed during capture (performance.now, Date.now, rAF, timers, and the document
timeline via CDP `Animation.setPlaybackRate`); that gave 150-200 captured frames per second of game time (median gap
~4.8 ms), which was resampled DOWN to a constant 120. Script: `scratchpad/hitoomph/scripts/rec.mjs`.
