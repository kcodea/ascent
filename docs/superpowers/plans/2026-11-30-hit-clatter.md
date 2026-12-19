# Hit Clatter Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cards struck in combat tumble on three axes, harder with more damage, with aftershocks on large and massive hits.

**Architecture:** A pure pose function is sampled into keyframes and played as a paused, additive Web Animation on the inner `.card`, its playhead written from the FX clock (the `questFx.ts` pattern). A pure planner turns a replay moment into a list of clatters plus extras; `useCombatReplay.ts` plays that plan. Killing blows of 150+ stamp a death wait on the moment, which delays the death cues and lengthens that beat.

**Tech Stack:** TypeScript, React, GSAP (existing lunge only), PixiJS v8, Vitest (node environment, no jsdom: stub elements).

**Spec:** `docs/superpowers/specs/2026-11-30-hit-clatter-design.md`

## Global Constraints

- Work only in this worktree. Run `npm install` in it before trusting typecheck or tests. Never push to `main`.
- Tiers by the `dmg` event's `amount`: small up to 49, medium 50-149, large 150-499, massive 500+.
- `strength = min(1, log(1 + dmg) / log(1 + 5000))`; a Ward-blocked hit is 0.15 with no extras.
- Transform only. No inline styles on cards, no per-frame layout reads, no `Math.random`, no new hit-stop.
- Damage still lands at contact; event order and outcomes never change. The lunge and its tuned values do not change.
- Screen-space measurements go through `toStage` before becoming CSS lengths (`stage.ts`).
- All times are ms at 1x and divide by the live combat speed.
- Reduced motion (`prefersReducedMotion()` from `heroAttack/easing.ts`): today's squash, no clatter, aftershock or shake.
- All paths below are under `packages/ui/src/` unless stated. Run tests as `npx vitest run <path>`.

## Review Focus

1. A card hit while already ringing, or mid-lunge: motions add, nothing snaps, and the card rests exactly flat afterwards (Task 3).
2. Combat ended, seeked or unmounted mid-clatter, and the element replaced by React: no card left tilted (Task 3, Task 5).
3. A killing blow with an Echo, Rise or Fel Spikes spray: skull, spray and summons start after the wait, never before (Task 6).
4. Both cards die on one massive clash, or three die to a Cleave: one wait, one aftershock, dead cards excluded (Tasks 2 and 6).
5. Damage of 0, an immune target, a hit with no visible source, and a struck card at the row's end with one neighbour or none (Task 2).

---

### Task 1: Config, tiers and the pose

**Files:** Create `hitClatter/hitClatterConfig.ts`, `hitClatter/clatterPose.ts`. Test `hitClatter/clatterPose.test.ts`.

**Interfaces, produces:**
- `type HitTier = 'small' | 'medium' | 'large' | 'massive'`
- `hitTier(amount: number): HitTier`, `hitStrength(amount: number): number`, `deathWaitMs(amount: number): number`
- `hitPowerFor(amount: number): number`, `dustScale(tier: HitTier): number`
- `interface HitClatterConfig` (numbers only), `getHitClatterConfig()`, `setHitClatterValue(key, value)`, `resetHitClatterConfig()`, `HIT_CLATTER_DEFAULTS`, `HIT_CLATTER_RANGES`. Same shape as `consumeFxConfig.ts`, but a saved override is read in DEV only.
- `interface ClatterPose { x; y; rx; ry; rz; scale }` (numbers; px for a card `h` px tall, degrees)
- `interface ClatterInput { strength: number; dir: { x: number; y: number }; lever: { x: number; y: number }; seed: number }`: `dir` is the unit push away from the source in screen axes, `lever` is the contact point in -1..1 (0,0 = centre).
- `clatterLengthMs(strength: number): number`, `clatterPose(t: number, h: number, input: ClatterInput, out?: ClatterPose): ClatterPose`, `clatterSeed(uid: string, eventIndex: number): number`

**Default values:** `tiltMin 6`, `tiltMax 30`, `spinMin 2`, `spinMax 9` (deg, lerped by strength); `ringMin 280`, `ringMax 850` (ms); `perspective 600`; `freqX 7.1`, `freqY 5.3`, `freqZ 6.2` (Hz); `bounce 0.06` (peak scale lift); `blockedStrength 0.15`; `adjacentShare 0.25`; `waveShare 0.45`; `waveReach 5` (card widths); `waveDelayMs 45` (per card width); `waitLarge 150`, `waitMassive 350`, `waitMax 450`; `powerMax 2`; `dustMedium 1.25`, `dustLarge 1.6`, `dustMassive 2`; `thudGain 0.35`; `shakeOn 1`. `dustScale('small')` is 1. `hitPowerFor` lerps 0.9 to `powerMax` by strength.

- [ ] **Step 1: Write the failing tests**

```ts
it('tiers', () => {
  expect([0, 49, 50, 149, 150, 499, 500, 9999].map(hitTier))
    .toEqual(['small', 'small', 'medium', 'medium', 'large', 'large', 'massive', 'massive']);
});
it('strength climbs and caps', () => {
  expect(hitStrength(0)).toBe(0);
  expect(hitStrength(5)).toBeCloseTo(0.21, 2);
  expect(hitStrength(500)).toBeCloseTo(0.73, 2);
  expect(hitStrength(5000)).toBe(1);
  expect(hitStrength(99999)).toBe(1);
});
it('death wait', () => {
  expect([0, 149, 150, 500, 5000, 90000].map(deathWaitMs)).toEqual([0, 0, 150, 350, 450, 450]);
  expect(deathWaitMs(300)).toBeGreaterThan(150);
  expect(deathWaitMs(300)).toBeLessThan(350);
});
it('power', () => {
  expect(hitPowerFor(0)).toBeCloseTo(0.9, 5);
  expect(hitPowerFor(5000)).toBeCloseTo(2, 5);
});
const IN = { strength: 0.8, dir: { x: 0, y: -1 }, lever: { x: 0, y: 0 }, seed: 7 };
it('is exactly at rest at both ends', () => {
  for (const t of [0, clatterLengthMs(0.8), clatterLengthMs(0.8) + 50])
    expect(clatterPose(t, 200, IN)).toEqual({ x: 0, y: 0, rx: 0, ry: 0, rz: 0, scale: 1 });
});
it('moves on all three axes, hardest in the first 120 ms', () => {
  const peak = (from: number, to: number, k: 'rx' | 'ry' | 'rz') => {
    let m = 0; for (let t = from; t <= to; t += 4) m = Math.max(m, Math.abs(clatterPose(t, 200, IN)[k])); return m;
  };
  for (const k of ['rx', 'ry', 'rz'] as const) {
    expect(peak(1, 120, k)).toBeGreaterThan(1);
    expect(peak(1, 120, k)).toBeGreaterThan(peak(300, 900, k));
  }
});
it('is stronger and longer with damage, capped, and repeatable', () => {
  expect(clatterLengthMs(0.2)).toBeLessThan(clatterLengthMs(1));
  for (let t = 0; t < 900; t += 4) {
    const p = clatterPose(t, 200, { ...IN, strength: 1 });
    expect(Math.hypot(p.rx, p.ry)).toBeLessThanOrEqual(HIT_CLATTER_DEFAULTS.tiltMax * 1.2);
  }
  expect(clatterPose(60, 200, IN)).toEqual(clatterPose(60, 200, IN));
  expect(clatterPose(60, 200, { ...IN, seed: 8 })).not.toEqual(clatterPose(60, 200, IN));
});
it('tips away from the push', () => {
  const first = (dir: { x: number; y: number }) => clatterPose(25, 200, { ...IN, dir });
  expect(Math.sign(first({ x: 0, y: -1 }).rx)).toBe(-Math.sign(first({ x: 0, y: 1 }).rx));
  expect(Math.sign(first({ x: 1, y: 0 }).ry)).toBe(-Math.sign(first({ x: -1, y: 0 }).ry));
});
it('seed is a stable finite integer', () => {
  expect(clatterSeed('m1', 4)).toBe(clatterSeed('m1', 4));
  expect(Number.isInteger(clatterSeed('m1', 4))).toBe(true);
});
```

- [ ] **Step 2:** Run the test. Expected: FAIL, modules not found.
- [ ] **Step 3: Implement.** Each axis is `amp * exp(-k t) * sin(2 pi f t + small seeded phase)`, multiplied by a 0-to-1 ramp over the first 12 ms and a 1-to-0 ramp over the last 15% so both ends are exact zero. The main tilt axis follows `dir`; the cross axis gets 45% of it with a seeded sign; `lever` adds torque to `rz`. `scale` is `1 + bounce * strength * |sin| * decay`. Guard `t <= 0 || t >= length` by returning rest. Death wait interpolates on log damage between (150, waitLarge), (500, waitMassive) and (5000, waitMax), rounded to whole ms.
- [ ] **Step 4:** Run the test. Expected: PASS.
- [ ] **Step 5:** Commit `feat(ui): hit clatter tiers and pose`.

### Task 2: The planner

**Files:** Create `hitClatter/clatterPlan.ts`. Test `hitClatter/clatterPlan.test.ts`.

**Interfaces, consumes:** Task 1. **Produces:**
- `interface SlotRect { uid: string; side: 'player' | 'enemy'; index: number; cx: number; cy: number; w: number }` (screen px)
- `interface ClatterHit { uid: string; delayMs: number; input: ClatterInput }`
- `interface ClatterPlan { hits: ClatterHit[]; aftershock: ClatterHit[]; tier: HitTier | null; centre: { x: number; y: number } | null }` (`tier`/`centre` of the strongest damage hit)
- `planClatter(events: readonly CombatEvent[], start: number, end: number, slots: readonly SlotRect[], melee?: { attacker: string; lever: { x: number; y: number } }): ClatterPlan`
- `hitDamageOf(events: readonly CombatEvent[], attackIndex: number): number`: the first `dmg` after an `attack` from its attacker onto its defender, stopping at that attacker's next `attack`; 0 when none.

**Rules:** one hit per uid per moment, at its largest amount; `amount <= 0` is ignored; `shield` and `wardDowngrade` give `blockedStrength` unless that uid also took damage. `dir` points from the source's slot to the target's; with no source slot it is `{ x: 0, y: 1 }`. Only the attacker in `melee` gets `lever`. A uid not in `slots` is skipped. Aftershock: strongest hit only; large gives same-side `index ± 1` at `adjacentShare`; massive gives every card in both rows within `waveReach * w` at `waveShare * (1 - dist / reach)`; delay `waveDelayMs * dist / w`; excluded: cards in `hits` and uids with a `death` in the moment. Excluded neighbours are not replaced.

- [ ] **Step 1: Write failing tests**, one per rule, with these names and values (slots: 5 a side, `w` 100, 110 apart, rows 250 apart):
  - `retaliation clatters the attacker at its own damage` (dmg 600 to defender, 40 to attacker: strengths `hitStrength(600)` and `hitStrength(40)`)
  - `largest amount wins when a card is hit twice` (20 then 80: `hitStrength(80)`)
  - `zero damage and unknown uids do nothing` (`hits` is `[]`, `tier` is null)
  - `a ward gives 0.15 and no aftershock`
  - `no source pushes straight down`
  - `medium sends no aftershock` (149: `[]`)
  - `large reaches only the two neighbours` (150 on index 2: uids of 1 and 3, strength `hitStrength(150) * 0.25`)
  - `large at the row end reaches one` and `large on a lone card reaches none`
  - `massive reaches both rows and fades` (500 on index 2: includes the facing row; a farther card has lower strength and a larger delay)
  - `cards hit or dying in the moment are excluded, even two dying at once`
  - `one aftershock per moment, from the strongest` (Cleave 600/550/500 gives one wave centred on the 600 card)
  - `a killed target still sends its aftershock`
  - `hitDamageOf` returns 600, and 0 for a Ward-blocked or immune swing, and never reads a later swing of a Flurry.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement as pure functions with no DOM.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit `feat(ui): hit clatter planner`.

### Task 3: The player

**Files:** Create `hitClatter/clatterPlayer.ts`. Test `hitClatter/clatterPlayer.test.ts`.

**Interfaces, consumes:** Task 1; `pixiFx.addUpdater`, `onCombatHardStop`, `combatHeld`, `evolveCardElement`, `prefersReducedMotion`, `toStage`. **Produces:**
- `playClatter(unit: Element | null, h: number, input: ClatterInput, opts: { delayMs?: number; speed: () => number }): void` (`h` in stage px)
- `cancelClatters(): void`, `clattersLive(): number`
- `clatterKeyframes(h: number, input: ClatterInput): Keyframe[]`

- [ ] **Step 1: Write failing tests** with a fake element whose `animate` returns `{ pause, cancel, currentTime }` spies and a mocked `pixiFx.addUpdater` the test steps by hand:
  - `plays paused, composite add, fill none, on the inner .card, and sets no inline style`
  - `playhead follows the clock times live speed` (16 ms at speed 2 after no delay: `currentTime` 32)
  - `waits its delay` (delay 45: no `animate` call until 45 ms of scene time)
  - `cancels and unsubscribes at its end` (`clattersLive()` 0)
  - `a second clatter adds; a third drops the oldest` (two live, first `cancel` called)
  - `hard stop and cancelClatters cancel everything, including delayed ones`
  - `a disconnected element is dropped without throwing`
  - `null unit, missing animate, reduced motion and combatHeld all do nothing`
  - `keyframes start and end at rest`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Sample at 1000/60 ms. Transform string: `perspective(Npx) translate(x, y) rotateX() rotateY() rotate() scale()`, every keyframe in that order. One shared updater for all clatters, removed when none are live. The PixiJS Skip rate already scales `dtMs`, so check `pixiFx.getTimeScale()` is not applied twice: multiply by `speed() / getTimeScale()` when it is above 1.
- [ ] **Step 4:** Run. Expected: PASS. Add a test for that Skip rate: base speed 1, time scale 10, speed getter 10, `dtMs` 160: playhead 160.
- [ ] **Step 5:** Commit `feat(ui): hit clatter player`.

### Task 4: Impact effects follow damage; coloured hits retired

**Files:** Modify `choreo/engine.ts` (`AttackCueCtx` gains `hitDamage?: number`; power becomes `hitPowerFor(ctx.hitDamage ?? 0)`), `choreo/channels/impact.ts` (remove `hitPower`; add `damage = 0` as `playContactImpact`'s last parameter; dust intensity is multiplied by `dustScale(hitTier(damage))`), `useCombatReplay.ts` (pass `hitDamageOf(events, cur.start)`), `choreo/bindings.json` (delete `attackHitMilestone4/5/6`), `choreo/bindings.test.ts:481-483`. Test `choreo/channels/impact.test.ts`, `choreo/engine.test.ts`.

Keep the three defs, the resolver and its type, so rebinding restores them.

- [ ] **Step 1: Failing tests:** replace the `hitPower` suite. `the engine passes damage, not the Flurry swing index` (`swing: 1`, `hitDamage: 5000` calls `playDef('strike-impact', …)` with `scale` 2). `a blocked hit plays at 0.9`. `dust grows by tier` (49, 50, 150, 500 multiply the existing intensity by 1, 1.25, 1.6, 2). `no milestone def is bound by default` (tier 6 fires `strike-impact`).
- [ ] **Step 2:** Run both. Expected: FAIL.
- [ ] **Step 3:** Implement. If `playDef` clamps `intensity` below the product, record the clamp in the devlog rather than raising it.
- [ ] **Step 4:** Run `npx vitest run packages/ui/src/choreo packages/ui/src/fx`. Expected: PASS, including `sharedFxReverb` and `directCalls`.
- [ ] **Step 5:** Commit `feat(ui): hit effects scale with real damage; coloured milestone hits unbound`.

### Task 5: Play clatters in the replay

**Files:** Create `hitClatter/playMoment.ts`. Modify `useCombatReplay.ts`, `styles.css:5916`, `Game.tsx` (warm the thud clip beside `warmQuestFx`). Test `hitClatter/playMoment.test.ts`, `animFor` cases in the existing replay tests.

**Interfaces, produces:** `playMomentClatter(plan: ClatterPlan, o: { findEl: (uid: string) => Element | null; slotH: number; speed: () => number; baseDelayMs: number; extras: boolean; onShake: () => void }): void`

- `baseDelayMs` is the impact cue's positive offset, plus Cleave's `hitStopMs` when the swing cleaved, so every card including the attacker starts at the impact.
- `extras` is false while a Skip has not landed (`turbo && !turbo.landed`): then no aftershock, ring, shake or thud.
- Massive extras: `pixiFx.impactPulse(centre.x, centre.y, 2)`, `onShake` (wired to `setCritShake`, the punchier existing shake), and `playFxSound('fx/heavy-rock-impact', { gain: thudGain, bus: 'combat' })`.
- Call it once per moment beside `runMomentCues`, from slot rects read once there, for every moment holding a `dmg`, `shield` or `wardDowngrade`. The attacker's `lever` comes from the attack that led into the moment (sign of dx, and forward edge by dy, as `contactGeometry` picks it).
- Call `cancelClatters()` in `resetTo` and in the replay's unmount cleanup next to `killLiveLunges()`.
- `animFor('keywordLost')` returns `'struck stripped'`; the venom guard becomes `cls.startsWith('struck')`. CSS: `.unit.struck .card` keeps its squash only inside `@media (prefers-reduced-motion: reduce)`, plus `.unit.stripped .card` always. Update the nearby reduced-motion comment.

- [ ] **Step 1: Failing tests:** `plays every hit, then the aftershock with its delays added to baseDelayMs`; `massive fires ring, shake and thud once`; `large fires an aftershock but no ring, shake or thud`; `extras false plays hits only`; `a missing element is skipped`; `animFor keywordLost keeps the flinch class`; a source check that `resetTo` and unmount call `cancelClatters`.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npx vitest run packages/ui/src/hitClatter packages/ui/src/choreo packages/ui/src/choreographer` and `npm run beats:audit`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(ui): struck cards clatter, large and massive hits send aftershocks`.

### Task 6: Deaths wait for the ring-out

**Files:** Modify `choreo/compile.ts` (`Moment.deathWaitMs?: number`), `choreo/clock.ts`, `choreo/score.ts`, `choreo/channels/sfx.ts`, `useCombatReplay.ts`. Test `choreo/deathWait.test.ts`.

**Interfaces, produces:** `momentDeathWait(events, start, end): number` in `choreo/clock.ts` and `deathWaitHoldMs(shown: Moment | undefined, speed: number): number`.

- Stamp: the largest `deathWaitMs(amount)` among `dmg` events whose target also dies in the moment; never on `attackExchange`. An impact attacker that dies is excluded: its pull-home already waits.
- The scheduler adds `deathWaitHoldMs(shown, speed)` after the `echoHold` / `lead` branches (so a Fel Spikes hold, which replaces the base, still gets it). It also joins the `finalHoldMs` wait and the `buildAuthoredTimeline` callback so a Skip's estimate stays right.
- For a waiting moment, delay by the wait (÷ speed): the `dying` class on the waiting bodies (they wear `struck` until then), the `auraBurst` cue, the skull / `death-dissolve` / launches loop, the Rise spirit burst, the death and Rise sounds, the death voiceline and the kill shake (dropped when the hit was massive: it already shook). Damage floats are not delayed.
- Deaths with no qualifying damage in the same moment wait with the rest. An existing Echo, Rise or returning CSS delay counts from the moment the `dying` class is applied, except `returning`, which is unchanged.
- The delayed work rides timers cleared with the beat, in `resetTo` and on a hard stop.

- [ ] **Step 1: Failing tests:** `no stamp below 150`; `one wait for three deaths, the longest`; `attackExchange and a dying impact attacker are never stamped`; `hold grows by exactly the wait, at 1x and 2x`; `a spray's hold grows by the wait`; `the authored timeline includes it`; `death sound, aura burst and shake fire after the wait`; `damage float does not move`; `every beat without a stamp holds exactly as before` (compile a fixture with only small kills and compare all holds).
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npx vitest run packages/ui/src` and `npm run beats:audit`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(ui): big kills ring out before the death plays`.

### Task 7: Tuner

**Files:** Create `HitClatterTuner.tsx`. Modify `DevMenu.tsx` (beside `consumefx`; key `hitclatter`, label `Hit Clatter`). Test: extend the existing tuner spec test.

- [ ] **Step 1:** Failing test: every `HIT_CLATTER_DEFAULTS` key has a control with its range, in `TunerSpec` form.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement through `TunerPanel` with actions `▶ Small (20)`, `▶ Medium (100)`, `▶ Large (300)`, `▶ Massive (2000)`. Each plans a synthetic hit on the middle card of the board on screen and plays it through `playMomentClatter`, the same path as a real hit.
- [ ] **Step 4:** Run. Expected: PASS. Open the panel once and press each button.
- [ ] **Step 5:** Commit `feat(ui): Hit Clatter tuner`.

### Task 8: Profile, rules, docs, full gate

- [ ] **Step 1: Profile** the production build (`npm run build:web`) with a driven full 7v7 where every swing is massive, against `main`. Record median, p95 and worst frame for both. Any worse worst-frame blocks the PR: reduce waveReach or keyframe count until it passes.
- [ ] **Step 2: Look** at captured frames of each tier, a 30 degree tilt with a Ward dome and a Reborn dome, stat legibility, and a Cleave. Report anything that looks wrong; do not retune authored FX.
- [ ] **Step 3: Docs:** append rule `R-HIT-CLATTER-01` to `packages/rules/src/registry/approved/combat.ts` (owner quotes from 2026-11-30: tiers, aftershock sizes, Cleave same, death delay; enforcement `scenario` with the Task 1, 2, 5 and 6 tests); `docs/devlog/2026-11-30-hit-clatter.md`, including that `swing` is the Flurry index; prepend `patchNotes.ts`.
- [ ] **Step 4: Gate:** `npm run typecheck && npm run lint && npm test && npm run build:web`, then `npx vitest run packages/rules` and `npm run docbot:report -- --check`. Expected: all pass.
- [ ] **Step 5:** Commit and push. Owner plays it at 1x before any PR is merged.
