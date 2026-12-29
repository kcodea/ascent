# Performance pass: effect links, generated opponents, speed checks

Kevin asked for a performance pass and code review of the whole game. The first three findings are fixed here.

**Effect links in the background.** The combat and Shop effects went from 33 different GPU programs at boot (v0.2.38) to 102.
Pixi links a program and asks for its status at once, so each one stopped the page, and about 97 of 234 links outlasted the
splash's 4 s cap. `fx/backgroundLink.ts` starts the link, polls `COMPLETION_STATUS_KHR` (which never blocks), and then lets Pixi
build its program data around the finished program. It does that by handing Pixi's shader system a stand-in for the GL context
during that one call, whose `createProgram` returns our program and whose compile and link calls do nothing. Everything goes
through `linkShader`, so the 47 effect files did not change. An effect that plays early still links on the spot.

What is not known: the cloud test browser draws in software and does not have `KHR_parallel_shader_compile`. With the extension
imitated there, time spent waiting on links went from 2.75 s to about 1.3 s, and what is left is Pixi's filters, which are warmed
by drawing them. The gain on a real graphics card still has to be measured.

**Generated opponents in slices.** `autoplayRun` is now a loop over a generator (`autoplaySteps`), so one recording can be built
over many idle slices. A web worker was the first idea and is wrong here: a recording also fights the opponent pool, which
only the page holds, so a worker would have produced different boards.

**Speed checks.** `perf` and `perf:late` share one bot now (`perfBot.ts`). Both had been stuck, at the Runeforge and at the
Ancient awakening, and timed refused End Turns. A stuck bot now fails the check.
