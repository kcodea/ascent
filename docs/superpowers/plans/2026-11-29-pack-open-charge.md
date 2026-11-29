# Pack opening charge-up Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every pack played onto the Pack Shop pedestal charges up (lift, growing tremble, swelling rarity glow, brighter stage, rising sound) for at least 800 ms. It holds at full strength until the purchase is confirmed, then flashes into the opener.

**Architecture:** A pure pose function in `shopMotion.ts` maps (progress, clock) to offsets, glow and stage energy. `shopScene.ts` applies it to the parked pack, behind a new `charge(on)` / `releaseCharge()` API. `PackShop.tsx` starts the charge on a pedestal drop and mounts the opener at whichever comes later: the charge's ready time or the confirmation.

**Tech Stack:** React, PixiJS v8, Vitest.

**Spec:** `docs/superpowers/specs/2026-11-29-pack-open-charge-design.md`

## Global Constraints

- `SHOP_PLAY_CHARGE_MS = 800`, exported from `PackShop.tsx` alongside `SHOP_PLAY_TRAVEL_MS` (420).
- No `Math.random`; the tremble is a deterministic sum of sines of the scene clock.
- Motion only in Pixi. No DOM looping animation.
- Reduced motion / no-scene / Open-button paths: no charge. Behaviour unchanged except for the confirmation wait.

## Review Focus

- A pack picked up off the pedestal mid-charge (a new pick-up unparks it): the charge must stop, and the opener must never mount. Pinned in Task 3.
- Refused mid-charge: no opener, the pack leaves the pedestal, the charge is cleared. Pinned in Task 3.
- A fast confirmation (before the minimum): the opener still waits for travel + charge. Pinned in Task 3.
- A slow confirmation (after the minimum): the opener mounts at once on the answer, with no second charge wait. Pinned in Task 3.
- Unmount mid-charge: no timer fires. Covered by the existing unmount test.

---

### Task 1: the charge pose (pure)

**Files:** Modify `shopMotion.ts`; test `shopMotion.test.ts`.

**Interfaces:**
- Produces: `chargePoseInto(out: ChargePose, p: number, t: number, h: number): ChargePose`, where
  `ChargePose = { dx: number; dy: number; rot: number; glow: number; energy: number }`. `p` is 0..1 progress (at 1 =
  holding), `t` is the scene clock in 60 Hz frames, `h` is the pack height in px. Plus `newChargePose()`.

- [ ] Tests:
  - p=0 gives all zeros except `glow` and `energy` at their floor (0);
  - |dx|, |dy| and |rot| never exceed the amplitude at that `p`, and that amplitude grows with `p` (sampled over t);
  - `dy` includes a lift that is ≤ 0 (upward) and grows with `p`;
  - `glow` and `energy` grow with `p` and are ≤ 1;
  - the output is deterministic for the same (p, t, h).
- [ ] Implement with named constants: `CHARGE_LIFT` (share of h), `CHARGE_SHAKE` (share of h at p=1), `CHARGE_ROT` (rad),
  `CHARGE_GLOW`, `CHARGE_ENERGY`. Use an eased p (`p*p`) for the tremble.

### Task 2: the scene charge

**Files:** Modify `shopScene.ts` (contract + `heldStep` + `stageStep` + unpark sites), `shopSounds.ts` (`charge` cue + interface); tests `shopSounds.test.ts` (cue exists) and the PackShop fake scene.

**Interfaces:**
- Produces on `ShopScene`: `charge(on: boolean): void` (on: the played pack charges from p=0 once it is parked; off:
  cleared). `releaseCharge(): void` (a one-shot flash: the glow jumps to full, then the scene's hide fades it).
- Produces `ShopSounds.charge(): void`.

- [ ] `charge(true)` sets `chargeOn` and resets progress. Progress advances only while the pack is parked:
  `p += dt * FRAME_MS / SHOP_PLAY_CHARGE_MS`, clamped to 1. The rising cue plays when progress starts.
- [ ] `heldStep`, when parked and charging: add the offsets to `P.x/P.y/P.rot`, and `setGlow(glow, GLOW_TINT[rarity])` on
  the held pack (enable glow on it with the shared glow texture).
- [ ] `stageStep` adds `energy` to `uEnergy`.
- [ ] Every place that sets `parkedId = null` also clears the charge (glow 0).
- [ ] `releaseCharge()` sets glow to 1 and stops the tremble.

### Task 3: PackShop wiring

**Files:** Modify `PackShop.tsx` (`play`, the answered path, the pick-up path, the header doc); test `PackShop.test.tsx`.

**Interfaces:**
- Consumes: `charge`, `releaseCharge` from Task 2.
- Produces: export `SHOP_PLAY_CHARGE_MS`.

- [ ] Tests (fake timers, fake scene records `charge:true|false` and `releaseCharge`):
  - an owned pack dropped on the pedestal records `charge:true` and does not open at `TRAVEL + CHARGE - 1`; it opens at
    `TRAVEL + CHARGE`, with `releaseCharge` before the opener;
  - a provisional pack confirmed at 100 ms opens at `TRAVEL + CHARGE` (measured from the drop);
  - a provisional pack confirmed at `TRAVEL + CHARGE + 2000` opens on that answer, with no extra wait;
  - refused mid-charge: `charge:false`, never opens;
  - a pick-up mid-charge: never opens.
- [ ] Implement:
  - `chargeReadyRef: number | null`. On the first pedestal play (provisional or owned), set it to
    `now + TRAVEL + CHARGE` and call `scene.charge(true)`.
  - The play timer waits `max(0, ready - now)`. `mountOpener` calls `releaseCharge()` and clears the ref.
  - Refusal and the pick-up path clear the ref and call `charge(false)`.
  - The existing travel tests move to `SHOP_PLAY_TRAVEL_MS + SHOP_PLAY_CHARGE_MS`.

### Task 4: rule + patch note + checks

- [ ] Add `R-PROG-PACK-16` to `packages/rules/src/registry/approved/foundation.ts`: every pedestal opening charges for at
  least the minimum and holds until confirmed. Evidence: owner-chat ("Every opening", "Charge-up"). Enforcement:
  `PackShop.test.tsx` + `shopMotion.test.ts`.
- [ ] Patch note "Pack Charge-Up".
- [ ] Run `npm run typecheck && npm run lint && npm test && npm run build:web` and `npm run docbot:report -- --check`.
