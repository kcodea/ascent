# Consume: Shard Stream (2026-12-18)

Owner picked this from a sketch page ("lets do energy core", "i want the sound from the artifact exactly as is!", "Build it").
Rule: `R-FX-CONSUME-SHARDS-01`. Code: `packages/ui/src/shardStream/`.

## What it is

The eater gathers energy and lurches; the meal (a copy of the card, `.fodderghost`) shatters into 18 pieces at 220 ms; they
crumble into mist; the mist streams in and the number goes up at 710 ms. One `playShardStream(meals)` per moment, from
`playFodderEat` in `Recruit.tsx`, which the mid-Shop watchers and the End-of-Turn beats both call.

- `shardTiming.ts`: the clock, alone, so the beat planner and the Ruby cue read it without loading the renderer.
- `shardDraw.ts`: the pictures, pure functions of time, drawn on the fel-fire surface (`felFire/fireMesh.ts`, new `MIST` kind
  and `STARLIGHT` fuel).
- `cardCut.ts`: paints the real card from the images it already shows, and draws it in pieces (one draw call per card).
- `shardFx.ts`: pools, boot warm-up, start / stop.

The old taffy pull is gone with its tuner (`consumeFxConfig`, `ConsumeFxTuner`, `fx/consumeTransform`). The `consume-pull` def
stays in the library, unused.

## Found on the way

- **One clock.** The browser starts a card's own animation when its first picture is ready, a few frames late, so the light ran
  ahead of the card it sat on. Every move now gets an explicit `startTime` and the light reads the same `document.timeline`.
- **The eaten slots blinked empty for a frame.** The eat watchers were passive effects; they are layout effects now.
- **Copies sat 8 px low, or far too low after a minion was played.** The remembered position could be stale, and re-measuring
  read the empty held slot, which has no height. The copy is placed from the slot itself now.
- **End of Turn closed the row at the start of the bite.** The slot is held there too (`eotEating`).
- **A second Consume used to cancel the first.** Eats are a list now (`fodderAnim`), one key each.
- A texture source destroyed while a shader still binds it kills that shader's bind group: rebind first, then destroy.

## Timing that moved with it

Each End-of-Turn bite reserves its whole effect plus 200 ms (`CONSUME_BREATH_MS`), so a bite takes about 1.03 s (it was about
0.8 s). Shop Madness refills land at 620 ms after the bite. Dark Ruby's second gem lands on the hit.
