# 2026-11-30 — Hit clatter: struck cards tumble by the damage they take

Owner ask: improve the "hit" and "be hit" animations with several axes of rotation, "a real clattering effect", growing
with damage; large hits react harder, massive hits send an aftershock through nearby units. Rule `R-HIT-CLATTER-01`.
Spec `docs/superpowers/specs/2026-11-30-hit-clatter-design.md`, plan `docs/superpowers/plans/2026-11-30-hit-clatter.md`.

## What a player sees

- A card that takes damage tips away from the blow on two axes, twists, bounces and rings out. How hard and how long
  climbs smoothly with the damage that card took (log curve, full at 5,000). Retaliation rattles the attacker too.
- Four sizes by damage: small up to 49, medium 50 to 149, large 150 to 499, massive 500 and up. Large rattles its two
  neighbours. Massive sends a wave through both rows (about five card widths, later and weaker with distance), plus a
  dust ring, the board shake and a low thud.
- A kill of 150+ damage rings out before the death plays: about 150 ms at 150, 350 ms at 500, 450 ms at 5,000 (1x). The
  beat holds by the same amount, so nothing that follows the death starts early.
- A hit a Ward absorbs gives a light rattle. Cleave clatters exactly like any other hit.
- The hit's sparks and dust now grow with the damage dealt.
- The pink / purple / blue hit effects (attacker at 500 / 2,000 / 5,000 Attack) are unbound for now. The defs, the
  three binding slots and the resolver stay, so rebinding the rows in `choreo/bindings.json` restores them.

## What was wrong before

`hitPower(moment.primary.swing)` in `choreo/engine.ts` was fed the attack event's `swing`, which is the FLURRY SWING
INDEX (0 or 1; `simulate.ts` emits `swing: s`), not damage. So every unit hit played at power 0.9 (1.0 on a Flurry's
second swing) whatever it dealt. The effects now read the `dmg` the swing landed on its defender (`hitDamageOf`).
`hitPower` itself stays for the hero duel, which passes real damage.

## How it is built (`packages/ui/src/hitClatter/`)

- `clatterPose.ts`: one pure function of time, exactly at rest at both ends, seeded from the unit and its event so a
  rewatch matches. No `Math.random`.
- `clatterPlan.ts`: one moment's events plus the slots on screen, turned into who clatters and the aftershock. Pure.
- `clatterPlayer.ts`: plays it on the unit's inner `.card` (GSAP owns the `.unit` wrapper) as a paused, additive,
  transform-only Web Animation whose playhead the FX clock writes, the way `questFx.ts` moves a card. No inline style,
  so cancelling is the restore. At most two per card. Cancelled on a seek / reset, on unmount and on a hard stop.
- `playMoment.ts`: the replay's one call per moment, beside `runMomentCues`. Slots are read once, before any write.
- `choreo/deathWait.ts`: `compileMoments` stamps `Moment.deathWaitMs`; the scheduler, the final hold and the authored
  (Skip) timeline add it; the `dying` class, the aura burst, the skull / dissolve / Echo launches, the death sounds and
  voiceline, the dying card's On Death effect and every volley the beat's hold times (a Ricochet's bounce, Fel Spikes,
  a rune's spikes) start after it. Damage numbers do not wait, and neither does another card's reaction (an Avenge).
- `HitClatterTuner.tsx` (dev menu, "Hit Clatter"): every dial, and a test button per size.

Things worth knowing:

- `pixiFx.addUpdater` hands over time ALREADY multiplied by the Skip race (`timeScale`), and the live combat speed
  includes that race too, so the player divides one of them out. Counting both made a clatter run 100x during a Skip.
- During a Skip that has not landed, only the struck cards move: no aftershock, ring, shake or thud.
- `keywordLost` used to share the `struck` squash. It now wears `struck stripped` and keeps the squash; a damage hit
  wears plain `struck`, whose squash only plays under `prefers-reduced-motion` (where the clatter does not).
- A massive kill drops the plain kill shake: the hit already shook the board.
- `playDef` clamps nothing on the dust `intensity` product here (highest is 1.2 x 2 = 2.4 on 22 particles).

## Verified

Unit tests per piece (pose, plan, player, moment, death wait, tuner, the engine and impact channel), the full UI suite,
`beats:audit`, and a perf gauntlet run of the late-game combat scene against the branch's merge-base (numbers in the
PR). Not yet verified: the feel. The starting dials are the author's, and the owner tunes them by eye at 1x.

## Follow-ups

- Owner pass on the dials (tilt, ring-out, aftershock reach, death wait) in the Hit Clatter tuner.
- Decide whether the pink / purple / blue hit effects come back, and on what (damage dealt rather than Attack shown).
