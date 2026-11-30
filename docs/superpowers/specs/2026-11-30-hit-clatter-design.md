# Hit clatter: attack and be-hit reactions that scale with damage

Status: awaiting owner approval. Branch `feat/hit-clatter`.

Each point is marked **[owner]** (said by the owner), **[proposed]** (shown to the owner and not corrected), or
**[call]** (decided here by the author; the owner should check these).

## Intent

- **[owner]** Improve the "hit" and "be hit" animations, with multiple axes of rotation for a real "clattering" effect,
  taking the Quest animation as the reference.
- **[owner]** Effects increase as damage dealt increases. Large attacks increase reactions.
- **[owner]** Massive attacks make nearby units slightly clatter too, "almost like an aftershock".

Today's reactions are nearly flat and stop growing at 12 damage (`hitPower` in `choreo/channels/impact.ts`), so a
5,000 hit moves a card no more than a 12 does.

## Goals

- Struck cards tumble on X, Y and Z, bounce, and ring out, like a solid object knocked on a table.
- A player can tell a small, large and massive hit apart with the sound off.
- Smooth at all times with both boards full (`docs/performance.md`).

## Non-goals

- No change to outcomes, event order, when damage lands, or the beat clock. The clatter is a tail the clock never waits on.
- No change to the lunge (wind-up, strike, settle), or to the hero attack on a portrait.
- Cleave, Flurry, Execute, crit and milestone hit effects keep their authored look.

## Anti-goals

- **No new hit-stop or freeze.** The owner removed freezes from hero attacks: "it looks like lag" (R-PROG-ATTACK-10).
  That rule covers hero attacks; applying it here is **[proposed]**. Cleave's existing hit-stop stays.
- Not unreadable: stats and floating damage numbers stay legible at 1x.
- Not a constant rattle: ordinary hits stay short.

## Approaches considered

1. **One motion formula per hit. Chosen by the owner.** A pure function of time, sampled to keyframes, as the Quest
   evolve does. Directional, layers on the lunge, and the aftershock reuses it. Costs more tuning up front.
2. Hand-made clips per size. Quick and exact, but ignores direction and looks canned.
3. Live physics. Overlaps best, but runs per frame on up to 14 cards: most stutter risk, hardest to tune.

## Design

### Who reacts, and how hard

- **[proposed]** Each card reacts to the damage **it** takes. Retaliation rattles the attacker.
- **[call]** Damage is the `amount` on that card's `dmg` event (what the player sees float), overkill included. The
  attack's `swing` is not used for the clatter.
- **[proposed]** Strength climbs smoothly with damage. **[call]** `strength = min(1, log(1 + dmg) / log(1 + 5000))`:

  | damage | 5 | 12 | 50 | 150 | 500 | 2000 | 5000 |
  |---|---|---|---|---|---|---|---|
  | strength | 0.21 | 0.30 | 0.46 | 0.59 | 0.73 | 0.89 | 1 |

- **[proposed]** Large starts at 150 and massive at 500, so early fights never produce an aftershock.
- **[proposed]** A hit blocked by a Ward: a light rattle (**[call]** strength 0.15) and no aftershock. A hit with no
  `dmg` and no Ward event (an immune target, or zero damage) gives no clatter.
- **[call]** Every damage source clatters, not just melee: Cleave splash, ricochet, spells, Echo damage. Several hits on
  one card in one beat play once at the largest amount. Separate beats each play.
- **[call]** A killing blow clatters until the card's own death animation removes it. Death timing is unchanged.

### The motion

- **[call]** Pure function `(t, strength, direction, seed) -> { x, y, rx, ry, rz, scale }`, the identity at `t = 0` and
  at its end. Damped oscillation, with a different frequency per axis so it never reads as one clean wobble, plus
  shrinking "bounces" as the card slaps back down.
- Starting values, all tunable **[call]**: peak X/Y tilt 6 to 30 degrees, Z 2 to 9 degrees, ring-out 280 to 850 ms at 1x,
  perspective 600 px. Durations divide by the live combat speed.
- **Direction.** The card tips away from the blow. The defender is always struck at its dead centre (owner spec
  2026-07-21), so its tilt comes from the blow's **direction**; the attacker's comes from its leading corner. Hits with
  no visible source use straight down.
- **[call]** Seeded variation from unit uid + event index, so a rewatch matches. No `Math.random`.
- **[call]** The clatter replaces only the `struck` card squash (`@keyframes struck`). The HP flash on `.unit.struck`,
  the GSAP shove and spin on the `.unit` wrapper, and the attacker's rebound and settle all stay.
- It plays on the inner `.card` as an additive Web Animation with no inline styles, as `questFx.ts` does. GSAP owns the
  `.unit` wrapper. It must add to whatever CSS animation the card is running (death, buff, summon), never replace it.
- **[call]** A new clatter on a card still ringing adds on top; at most two per card, the oldest dropped.

### Timing

Starts on the existing contact/impact moment for melee, and when the number lands for everything else. A parked attack
(Echohorn) starts its clatter when its strike finally lands.

### Aftershock

- **[owner]** Massive hits make nearby units slightly clatter.
- **[proposed]** Both rows, fading with distance; motion only, with no numbers or hit flash on bystanders.
- **[call]** Reach about three card widths. Nearest card gets about 35% of the source's strength, falling to 0 at the
  edge. Delay grows with distance (about 45 ms per card width) so a wave travels outward. Cards tip away from the source.
- **[call]** One aftershock per beat, from the strongest massive hit. Cards hit in that beat and dying cards do not also
  get it. It fires even if the target dies. Never re-triggers itself.
- Card positions are read once, together, before any animation is written.

### Effects that grow with damage

- **[call]** The default spark burst, dust and pulse grow by damage past today's cap of 12, with a ceiling so they never
  hide the board: up to 1.6x today's maximum size at 5,000. The burst follows damage to the **defender**; below 12 it
  looks as it does today. A Ward-blocked hit keeps today's burst.
- **[call]** Large: a heavier dust billow. Massive: plus one low dust ring along the aftershock, a short board shake and a
  low thud layered under the hit. Reuse existing defs, shake keyframes and clips; author no new art.
- **[call]** Authored keyword, crit and milestone effects keep their size. They still get the clatter, aftershock, shake
  and thud. Shakes never stack: the stronger wins (crit, then massive, then kill).

### Safety

- Skip, End Combat, a seek and unmount cancel every clatter. Cancelling restores the card exactly.
- Reduced motion: no clatter, aftershock or shake.
- Transform only. No layout reads per frame, no React state per hit, capped at one batch per beat.
- Ward and Reborn domes and damage floats are anchored to the unit, not the card; check they do not drift visibly.

### Tuning

A dev panel "Hit Clatter" using the shared draggable frame, with every number above and buttons for small, large and
massive hits. The owner tunes feel by eye at 1x.

## Verification

Unit tests for the formula (identity at both ends, stronger with damage, deterministic), thresholds, aftershock falloff,
one aftershock per beat, Ward handling, cancel-restores and unchanged beat timing. Then a frame-time profile on the
production build of a full 7v7 with repeated massive hits, compared with `main`.

Ship with an oracle rule, a patch note and a devlog entry.

## Left to the builder

File layout, keyframe sampling, caching, exact hook points in the replay, and which existing def or clip serves the dust
ring and thud.
