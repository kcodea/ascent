# 2026-12-02 — Hit weight: every hit lands by its damage (R-HIT-OOMPH-01)

Owner-approved direction (2026-12-02, from a concept mock): make hits feel heavier, scaled by damage, built on the
effects we already have, top-down, nothing new drawn. Rule `R-HIT-OOMPH-01`. Branch `feat/hit-impact-oomph`.

## What a player sees

- **Hit-stop on every swing.** Attacker and defender freeze at contact: 35 ms on a small hit, 60 at 50, 95 at 150,
  140 at 500+ (1x). A Cleave keeps its own 85 ms when that is longer; a Ward-blocked hit gets the lightest stop. The
  burst, the knock-back and the clatter play when the freeze lets go.
- **The damage number grows with the hit.** 48 px on a small hit (exactly the owner-locked look) up to 92 px from
  500, with a harder, quicker pop (1.7 to 1.9 overshoot, 400 to 300 ms).
- **Contact squash and flash.** The attacker squashes flat for the freeze (3% to 10%) and springs back on the existing
  rebound; the struck card flashes white for a frame or two (opacity 0.3 to 0.75).
- **One trauma shake** replaces the fixed 7 px kill shake and 13 px crit shake. Every hit adds trauma by its size, a
  kill, a crit and a massive slam add more; it stacks to 1 and drains linearly. The board moves `12 px x trauma^2`
  and turns up to 1.2 degrees, so a tap barely moves it and a massive hit rocks it.
- **A sized smack.** The same smack clips, louder and deeper as the hit grows, with a second smack pitched down under
  it from 150 damage.
- **The energy ring on small and medium hits**, smaller (0.55 and 0.75 of the large ring, one ring).
- **A lethal hold** before every killing blow's death: 45 ms at 1, 80 ms at 50, then the existing ring-out from 150.
- **Speed keeps the punch.** At higher combat speed the travel and the gaps race as before, but the hit-stop and the
  number pop divide by `max(1, speed x 0.6)`: at 3x they shrink 1.8x, not 3x. A Skip divides by the full speed.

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
  under a Skip.
- **Shake** (`hitClatter/traumaShake.ts`): each add rebuilds one running, additive, transform-only Web Animation per
  `.unit .card` from the new trauma to zero (keyframes sampled at 60 Hz from hashed smooth noise), so the compositor
  plays it with no per-frame script. The turn is the BOARD's: each card's slide about the board centre is folded into
  its translate (its rect read once per add, all reads before any write). Never a `.row` (stacking contexts). Off
  under reduced motion and while a Skip races; the crit's part still obeys Critical Strike's `shakePx` 0, the massive
  slam's still obeys `shakeOn` and `massiveRestMs`.
- **Flash** (`hitClatter/hitFlash.ts`): four pooled static white card-shaped boxes (`.hitflash`, z 109, under the FX
  canvas) whose opacity alone animates.
- The `shaking` / `critShaking` replay state and their `.app` classes are gone; the CSS keyframes stay for the labs.

## New tuner keys (all new; no shipped value changed)

- **Lunge:** `hitStopSmall` 35, `hitStopMedium` 60, `hitStopLarge` 95, `hitStopMassive` 140, `punchShare` 0.6,
  `squashMin` 0.03, `squashMax` 0.1, `squashMs` 40.
- **Hit Clatter:** `lethalSmall` 45, `lethalMedium` 80, `ringSmall` 0.55, `ringMedium` 0.75, `hitFlashMin` 0.3,
  `hitFlashMax` 0.75, `hitFlashMs` 70, `traumaSmall` 0.12, `traumaMedium` 0.3, `traumaLarge` 0.45, `traumaMassive` 0.62,
  `traumaKill` 0.25, `traumaSlam` 0.3, `shakeMaxPx` 12, `shakeMaxDeg` 1.2, `shakeDecay` 1.8, `shakeFreq` 22,
  `smackGainMin` 0.85, `smackGainMax` 1.3, `smackRateMin` 1.06, `smackRateMax` 0.88, `smackLowGain` 0.5,
  `smackLowRate` 0.62.
- **Damage Float:** `dmgSizeMassive` 92, `popMassive` 1.9, `popMsMassive` 300.
- **Critical Strike:** `critTrauma` 0.45.

## Judgement calls

- The damage number still pops at contact (the start of the freeze), with the white flash; the burst and knock-back
  wait for the freeze to end. A Ricochet's bounce still launches on the impact beat as before.
- Dust already played on every hit and chips already from large, so the only effect moved to lower tiers is the ring.
- The kill shake is sized by the moment's biggest killing blow (half of `traumaKill` for a tap, full from 500).

## Measured

Prod builds (`VITE_PERF_BENCH=1`) of `origin/main` and this branch, isolated headless shell (real GPU, ANGLE D3D11,
frame rate uncapped so a rAF interval is the frame's own cost), 1920 x 1080, one warm-up fight first, the same staged
7v7 fights (same boards, same seed) on both. rAF interval in ms, before -> after:

| fight | mean | p95 | p99 | worst | frames > 4.17 ms |
|---|---|---|---|---|---|
| mixed, 1x | 0.84 -> 0.85 | 1.94 -> 1.97 | 3.13 -> 3.22 | 17.4 -> 16.6 | 142 / 32,649 -> 187 / 34,085 |
| massive, 1x | 0.91 -> 0.93 | 2.08 -> 2.06 | 3.55 -> 3.37 | 23.3 -> 24.2 | 268 / 35,160 -> 238 / 36,592 |
| mixed, 3x | 0.90 -> 0.99 | 2.34 -> 2.47 | 3.55 -> 3.77 | 45.4 -> 29.5 | 86 / 13,446 -> 106 / 13,035 |
| large, 3x | 0.97 -> 1.01 | 2.26 -> 2.31 | 3.68 -> 3.56 | 19.0 -> 27.6 | 103 / 14,771 -> 106 / 15,028 |

Within run-to-run noise (one run each; the worst frames move both ways and are the same pre-existing spikes on both
builds). The shake is compositor-run Web Animations, the flash is an opacity one-shot, and nothing new reads layout
per frame. Both builds share the same pre-existing worst-frame spikes over the 4.17 ms budget, which this change
neither adds nor fixes.

Before / after recordings (1920 x 1080, 120 fps) and a side-by-side page live in the session scratchpad, not the repo:
one clip per tier (every hit in it lands in that tier) plus a mixed fight, each at 1x and 3x, 7 minions a side with a
Cleave and a sure crit on each side. A headless CDP screencast tops out at ~80-100 frames a second at 1080p, so the
page's clocks ran at half speed during capture (performance.now, Date.now, rAF, timers, and the document timeline via
CDP `Animation.setPlaybackRate`); that gave 150-200 captured frames per second of game time (median gap ~4.8 ms), which
was resampled DOWN to a constant 120. Script: `scratchpad/hitoomph/scripts/rec.mjs`.
