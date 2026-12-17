# Mirror Sheen throws its own Ward (2026-12-17)

Rune of Mirror Sheen no longer throws a fel spike. The Ward breaks into glass that floats in front of its minion, its
energy charges the rune, and a tendril out of the rune's slot carries the glass into the enemy. Owner: "m6 long is
perfect" (the longest of three charges, with the glass in front). Rule: `R-MIRROR-TENDRIL-FX-01`.

## Where things are

- `fx/wardClock.ts`: every number of the timing. Burst 540 ms after the break, hit 770.
- `fx/wardGlassDraw.ts`: the drawing, as pure arithmetic. `fx/primitives/wardGlass.ts`: one mesh, one shader, pooled.
- `choreo/channels/wardFlights.ts`: plans one tendril per hit, and launches it on the beat the Ward breaks.
- `choreo/mirrorOrder.ts`: groups one blow's breaks, pulses and hits.

## What a later session would trip over

- **The log nests the rune inside the blow.** A Cleave logs break, pulse, hit, break, pulse, hit. In that order the second
  Ward could only break after the first tendril landed, and a spray (one moment) printed the rune's hits before any tendril
  flew. `mirrorOrder.ts` reorders the replay's copy. A `dmg` carries the target's Health after it, so a hit that moves has
  its Health worked out again. The test folds 160 random fights both ways and compares the ends.
- **It runs before `deferClashBuffs`**, which moves a wave's pulses to its tail. After it, a hit has no pulse in front and
  glues onto the beat that broke its Ward.
- **The beat clock waits on the effect's own clock**, not on a guess. A Skip races the FX clock itself, so the effect is
  launched at combat speed divided by that race, or it would run twice as fast as the fight.
- **A minion can lose its Ward in the middle of its own swing.** The glass starts where the Ward was and goes home with it.
- Wall time from the break to the hit is in the PR.

## Open

The hot rune (`HOT_RUNE_MS`: for a second after a burst the next Ward skips the charge and lands in 320 ms) is our
addition. The owner knows of it but has not approved it. 0 turns it off. There is no designed sound yet.
