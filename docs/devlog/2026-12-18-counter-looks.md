# Counter looks: hit marks, parchment plate, diamonds (2026-12-18)

Owner picks after four mockup rounds (`mockups/counter-concepts*.html` in the `spell-again` worktree):

- **Pummel = hit marks.** Red rim, five slanted slashes that fill from the bottom, then the damage left.
- **Quest = the parchment plate.** Round 1's option. Rounds 2 to 4 of Quest ideas (rings, bars, stars, checks, a
  pennant, a filling mark) were all rejected: "just go back to the parchment option I think, that's simple".
- **Everything else = diamonds.** The turn countdown's diamonds, five at most. They shipped with the number left beside
  them; the owner cut it the same day ("should not have the number, only the diamond nodes").

## How

- `StepProgress` gained `pummel` (set where `damageMeterOf` matches). `quest` already existed.
- `StepCounters.tsx` holds the three components. `Card.tsx` routes a plain count (no pips, tally, Gold plate or
  `label`) to one of them. A counter with a `label` keeps its text; today the only `label` is the per Gold repeat, which
  is already the Gold plate.
- In combat the seat is keyed on the value so `.ephemeral` replays its fade in on each tick. In the Shop the key is
  stable so the fill slides.
- A cyclic count that reads N of N at rest shows the reset (the Gold plate's rule), with a one-shot flash on the tick
  that fills it.
- The Quest done flare is the same plate drawn full inside `.stepcounter.questdone`.

## Not done

Not seen in the game: the machine was busy with another build, so no bench build or headless run. Sizes come from the
mockups, which used the same `.cplate` and `em` scale.
