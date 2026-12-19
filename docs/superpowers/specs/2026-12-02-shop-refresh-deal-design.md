# Shop refresh "deal" animation (design, short)

Owner: Mike, 2026-12-02. Status: approved approach A; this doc awaits approval.

## Intent
Pressing Refresh should feel like a fresh hand being dealt, not a hard swap. Today the old offers vanish and every
new offer plays the same 0.15s `cardpop` (fade + 8px rise) at once.

## What the player sees
1. The current offers fade out **very fast** (opacity only).
2. Overlapping that fade, the new offers **fade in and plop down** onto their slots one at a time, **right to left**
   (rightmost slot first), like dominoes.
3. Each card makes a **very subtle sound** as it lands.

## Goals / non-goals / anti-goals
- Goal: a tunable, snappy deal on every roll that replaces the shop (the Refresh button, free Refreshes, and any
  other `roll`).
- Non-goal: the Start-of-Turn shop (owner 2026-12-02: that roll happens before the player arrives at the shop, so
  a deal there is unnecessary), Shop Madness refills, single-offer swaps, Discover. Those keep their current
  animations. The deal fires ONLY for a roll made while the player is in the shop.
- Anti-goal: anything that makes rolling feel slower or stutters. Performance is the north star.

## Approaches (picked: A)
- **A. CSS keyframes + outgoing copies (PICKED).** Static, non-interactive copies of the old cards fade out at their
  last positions. New cards mount with a `deal` keyframe and a per-slot `animation-delay`. A timer per card fires
  the tick. Compositor-only, and it extends the existing `cardpop` pattern.
- B. A GSAP timeline driving everything. Cleanest timing control, but adds JS tweens on cards that already carry
  Flip, drag and React work, so it risks stutter under rapid input.
- C. A Pixi overlay for the outgoing cards. Overkill: snapshotting DOM cards is costly and fragile.

## Decided
- **Interrupt = instant finish** (owner 2026-12-02). A new Refresh, a buy, or a drag picked up from the shop snaps
  the running deal to done: the copies are removed, the delays cleared, pending ticks cancelled, and every card is at
  rest and takeable. Mike may switch this to "play it out" later, so it is ONE config flag (`interrupt:
  'finish' | 'playOut'`), with only `finish` implemented now (the code must be shaped so `playOut` is a small add).
- Order: right to left by on-screen slot.

## Builder's calls (Claude's, for Mike to correct)
- **Plop = translateY only, never scale.** The `cardpop` comment in styles.css records that scaling a card drags
  its art sideways. So the drop is: start ~18px above and invisible, fall to slightly past rest (~3px), settle back
  to rest. Frosted-glass plates get an opacity-free twin (as `cardpop-glass` does).
- **Starting timings:** fade-out 90ms, per-card stagger 45ms, per-card drop 220ms, so a full 7-card deal settles
  in ~0.5s. All are dials.
- **Sound (owner 2026-12-02):** Mike's own "soft thud" clip, shipped as `packages/ui/src/audio/shopdeal.mp3`
  (sample key `shopdeal`), on its own mixer category `shopdeal` so its level is tunable on the mixing desk. Each
  landing **very subtly changes semitones** (a random whole-semitone shift within ±`pitchSemis`, default 1) and
  **very subtly changes level** (gain × 1 ± `volJitter`, default 0.12). Claude's reading: "noise levels" = loudness.
  One thud per landing; the thuds are cancelled on instant finish.
- **DEV tuner** (Layout Lab convention, like `refreshConfig.ts`): fade-out ms, stagger ms, drop ms, drop height,
  overshoot, tick volume, and an on/off. Production renders the baked DEFAULTS, and the styles.css var fallbacks
  mirror them.
- The roll's existing `roll` sound and the button's click FX stay as they are.
- A Patch Notes entry ships in the same PR (in-game UI change).

## Left to the builder
How the outgoing copies are captured (the last-rendered shop cards' rects + markup, ideally from the cache the row
already keeps), how a roll is detected in the UI (a full shop uid replacement on a `roll` action, not Start of Turn),
and the test that pins it (a deal plays right to left, and an interrupt leaves no copies or pending ticks).
