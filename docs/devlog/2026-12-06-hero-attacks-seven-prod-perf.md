# 2026-12-06 — Seven hero attacks: prod-build frame times

The seven new attacks (Fold, Horizon, Ink, Lode, Pong, Prism, Sonic) measured on a **production bench build**
(`VITE_PERF_BENCH=1`), the first prod numbers for any of them (earlier passes were dev-server only; Ink and Pong
had none).

**Method.** New bench handle `__bench.heroAttack(style, side, damage, parts)` (perfBench.ts) plays a style between
the Shop portraits exactly like its tuner (`playAttackDemo` + the preview runner, `heroAttackPreviewRunner`).
Headless Chromium, ANGLE d3d11, 1920 x 1080, vsync and frame cap off, sound off, a Practice first Shop. Tier 4
(40 damage, 7 parts), 5 plays per side with the first dropped, both sides, two rounds, against the shipped Soccer
control in the same page. Frame times in ms; the 240 fps bar is 4.17 ms.

| style | median | p95 | p99 | frames > 4.17 ms | worst |
| --- | --- | --- | --- | --- | --- |
| soccer (control) | 1.0 | 1.4 to 1.6 | 1.7 to 2.2 | 0.31 to 0.34% | 10 to 16 |
| fold | 0.9 to 1.0 | 1.5 | 1.9 to 2.1 | 0.29 to 0.32% | 11 to 33 |
| horizon | 0.9 to 1.0 | 1.7 to 1.9 | 2.0 to 2.7 | 0.33 to 0.36% | 17 to 64 |
| ink | 0.9 to 1.0 | 1.5 | 1.9 to 2.1 | 0.31 to 0.40% | 11 to 14 |
| lode | 1.1 to 1.2 | 2.3 to 2.4 | 2.9 to 3.0 | 0.40 to 0.47% | 11 to 16 |
| pong | 1.0 | 1.4 to 1.5 | 1.8 to 2.1 | 0.29 to 0.30% | 12 to 15 |
| prism | 0.9 to 1.0 | 1.6 | 2.0 to 2.3 | 0.36 to 0.39% | 11 to 16 |
| sonic | 0.9 to 1.0 | 1.5 | 1.9 to 2.3 | 0.35 to 0.39% | 10 to 58 |

All sit with the control, well under the bar. Lode is the heaviest (p95 2.3 vs 1.5) and still has wide headroom.
Single worst frames: Horizon (as you) 44 to 64 ms, Sonic 58 ms once, Fold (as you) 32 to 33 ms; the over-bar
frame COUNTS match the control, so these are one-off hitches, not sustained cost. Not chased in this PR; worth a
trace if they show on real hardware.

Also in this PR after merging main: Pong lint (`prefer-const`) and a missing-word-texture guard, and the phone audio
cache 50 to 51 MB (owner choice) because Fold's clips put the worst attack pair 0.15 MB over the 10% spare.
