# Hydraskus: Deep Breaths (2026-12-21)

Mike picked **G, Deep Breaths** for Hydraskus on the concept page ("G deep breaths"). Rule: `R-FX-HYDRA-BREATH-01`.

## What shipped

- `packages/ui/src/hydraBreath/`: the clock (`breathTiming.ts`), the picture drawn with the tribe-buff mesh pen
  (`breathPaint.ts`: the sketch's `AURA` layer, a halo, a wave and motes per bite), the pooled Pixi stage on the `under`
  canvas that follows his card and swells/dips it with a Web Animation (`breathFx.ts`), and the End of Turn planning
  (`eotFeast.ts`).
- **End of Turn:** `planFeasts(timeline)` groups the runs of Hydraskus beats into one feast per Hydraskus, with each bite's
  start (the beat's first `fodderEaten`). `withDeepBreaths` wraps the timeline player like Chronos's `withDrawingInTime`, so
  the play starts on the End of Turn clock (and a late seek starts it part-way). The same path plays recorded replays.
- **The eaters show only Consume.** Each bite's `statsChanged` named Hydraskus as the giver, so the Demon tribe effect played
  on every eater. `feastEaters(timeline)` names the Demons fed on each of his beats, and `statGain` in
  `playEndOfTurnAuthoritative` treats their gain like a self gain (no buff effect; the number still waits for the Shard
  Stream's hit, `holdFodderGains`).
- **Mid-Shop** (Dusk's power, Roomworks): the sim now stamps `shopEaten[].feast = <Hydraskus uid>` on his meals (display
  only). The `shopEaten` watcher breathes once with the bites, and the per-action buff wave drops exactly those meals
  (`feastMealOf`, matched by eater + gain, because the capture names **Roomworks** as the giver of Hydraskus's own meal, which
  played the Dragon look on him).
- **Combat:** none. `endOfTurnDemonsConsumeShop` is in `SHOP_ONLY_END_OF_TURN`, so it does nothing in a fight.

## Filmed (headless Chrome, scene builder, `.perf-gauntlet/hydra.mjs`, untracked)

End of Turn with 4 Demons, a full row of 7 with 7 Shop offers, a Shop that ran dry (3 offers for 4 Demons), Gilded, and
mid-Shop Roomworks plain and Gilded. Each showed one breath play and no tribe-buff play; numbers rose when each Shard Stream
landed; the aura let go a few hundred ms after the last number. Screencast frame gaps stayed under ~42 ms (not a real fps
measurement).

## Not covered

- A real-GPU fps check at 240 Hz.
- The replay viewer was not filmed (it runs the same `playEndOfTurnAuthoritative` path).
- The stock End of Turn source pulse still plays on Hydraskus each bite, as it does for every End of Turn source.
