# The iPhone says heavy fights are not overloaded (2026-12-22)

Owner: "we need it to be 60 though." A PC slowed to a quarter speed ran the heavy test fight at 45 to 51 fps, and every
fix tried there (split effect starts, automatic effect quality, batched card measuring) left that number alone.

`?fightbench=1` (`fightBench.ts`) plays the same fight on the phone itself, one page load per setup. The owner's iPhone,
in Safari, on the phone test link:

| Setup | fps | lowest 2 s | late | worst |
|---|---|---|---|---|
| As it is | 57 | 42 | 3.3% | 565 ms |
| No effects | 57 | 36 | 3.6% | 777 ms |
| Softer effects | 59 | 57 | 2.2% | 79 ms |
| No blending | 59 | 58 | 2.8% | 72 ms |
| No glows | 59 | 57 | 1.8% | 69 ms |
| As it is, again | 59 | 58 | 2.3% | 52 ms |

About 4.5 ms of main-thread work a frame. Switching effects off buys nothing, so **automatic effect quality was dropped**
(it lives on the local branch `perf/phone-steady-60`). The long freezes are in the first two runs: a first visit was still
downloading about 2,900 images. Not covered: a long match (each run is a fresh page), sound, and the TestFlight app.

Lesson: a throttled PC compares two builds, it does not predict a phone. Ask the phone first.
