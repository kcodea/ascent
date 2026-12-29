# Performance pass: effect links, generated opponents, speed checks

Kevin asked for a performance pass and code review of the whole game. The first three findings are fixed here.

**Effect links in the background.** The combat and Shop effects went from 33 different GPU programs at boot (v0.2.38) to 102.
Pixi links a program and asks for its status at once, so each one stopped the page, and about 97 of 234 links outlasted the
splash's 4 s cap. `fx/backgroundLink.ts` starts the link, polls `COMPLETION_STATUS_KHR` (which never blocks), and then lets Pixi
build its program data around the finished program. It does that by handing Pixi's shader system a stand-in for the GL context
during that one call, whose `createProgram` returns our program and whose compile and link calls do nothing. Everything goes
through `linkShader`, so the 47 effect files did not change. An effect that plays early still links on the spot.

Measured in Chrome on an RTX 4080 SUPER at 240 Hz, production builds, 2 runs each, the splash fade as the clock:

| | v0.2.38 | main before | with the fix |
|---|---|---|---|
| First launch | 17.6 s | 29.1 s | 19.8 s |
| Second launch (shaders cached) | 15.0 s | 17.8 s | 18.7 s |
| Page blocked on links, first launch | 1.7 s | 11.8 s | 1.1 s |
| Worst title frame, first launch | 17 ms | 167 ms | 8 ms |

The second launch got slower because a cached program is done almost at once, but the queue sent only 6 and then waited for its
next look. While links come back within two looks it now sends more at once (up to 24), and goes back to 6 at the first one that
really compiles, so a cold launch keeps the same load on the machine. That last step is not measured on a real card yet.

**Generated opponents in slices.** `autoplayRun` is now a loop over a generator (`autoplaySteps`), so one recording can be built
over many idle slices. A web worker was the first idea and is wrong here: a recording also fights the opponent pool, which
only the page holds, so a worker would have produced different boards.

**Speed checks.** `perf` and `perf:late` share one bot now (`perfBot.ts`). Both had been stuck, at the Runeforge and at the
Ancient awakening, and timed refused End Turns. A stuck bot now fails the check.
