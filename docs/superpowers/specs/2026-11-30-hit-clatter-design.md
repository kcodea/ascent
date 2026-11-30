# Hit clatter: attack and be-hit reactions that scale with damage

Status: approved by the owner 2026-11-30. Branch `feat/hit-clatter`.

Each point is marked **[owner]** (said by the owner), **[proposed]** (shown to the owner and not corrected), or
**[call]** (decided here by the author; the owner should check these).

## Intent

- **[owner]** Improve the "hit" and "be hit" animations, with multiple axes of rotation for a real "clattering" effect,
  taking the Quest animation as the reference.
- **[owner]** Effects increase as damage dealt increases. Large attacks increase reactions.
- **[owner]** Massive attacks make nearby units slightly clatter too, "almost like an aftershock".

Today's reactions do not scale with damage at all. `hitPower` (`choreo/channels/impact.ts`) is fed the attack event's
`swing`, which is the Flurry swing INDEX (0 or 1; `simulate.ts` emits `swing: s`), so every hit plays at power 0.9. Only the
attacker's Attack badge (500+) changes the effect. This must be fed the `dmg` amount instead.

## Goals

- Struck cards tumble on X, Y and Z, bounce, and ring out, like a solid object knocked on a table.
- A player can tell a small, large and massive hit apart with the sound off.
- Smooth at all times with both boards full (`docs/performance.md`).

## Non-goals

- No change to outcomes, event order, or when damage lands. The clatter is a tail the clock never waits on, except the
  death wait below.
- No change to the lunge (wind-up, strike, settle), or to the hero attack on a portrait.
- Cleave, Flurry, Execute and crit hit effects keep their authored look.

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
- **[call]** Damage is the `amount` on that card's `dmg` event, overkill included. The attack's `swing` is not used for
  the clatter. This is not always the printed float: an attacker's retaliation has none, and a Fel Spikes style spray
  prints a running total while each volley clatters at its own amount.
- **[proposed]** Strength climbs smoothly with damage. **[call]** `strength = min(1, log(1 + dmg) / log(1 + 5000))`:

  | damage | 5 | 12 | 50 | 150 | 500 | 2000 | 5000 |
  |---|---|---|---|---|---|---|---|
  | strength | 0.21 | 0.30 | 0.46 | 0.59 | 0.73 | 0.89 | 1 |

- **[owner]** Four tiers by damage: **small** up to 49, **medium** 50 to 149, **large** 150 to 499, **massive** 500 and up.
- **[call]** Tiers decide which extras play; tilt, bounce and ring-out still climb smoothly inside and across them, so 149
  and 150 do not look like two different animations.

  | tier | clatter | extras |
  |---|---|---|
  | small | short rattle | none |
  | medium | a firmer tumble, one clear bounce | a little more dust |
  | large | deep tumble, several bounces | heavier dust, small aftershock, death wait |
  | massive | full clatter | dust ring, big aftershock, board shake, thud, longest death wait |

- **[proposed]** A hit blocked by a Ward: a light rattle (**[call]** strength 0.15) and no aftershock. A hit with no
  `dmg` and no Ward event (an immune target, or zero damage) gives no clatter.
- **[call]** Every damage source clatters, not just melee: Cleave splash, ricochet, spells, Echo damage. Several hits on
  one card in one beat play once at the largest amount. Separate beats each play.
- **[owner]** Deaths may be delayed a bit so the effect rings out first. **[call]** The wait grows with strength: none below
  large, about 150 ms at 150 damage, 350 ms at 500 and up to 450 ms at 5,000 (1x, divided by combat speed). The card stays
  in its slot, clattering, then plays its unchanged death. The beat holds by the same amount, so an Echo, Rise, summon or
  the next swing never starts while the card is still ringing. Several deaths in one beat wait together for the longest.
  An Echo or Rise plays its own unchanged death after the wait. An attacker that dies keeps its existing pull-home wait and
  gets no extra one. Damage still lands at contact, and the fight's result and event order are unchanged. During a Skip
  the wait races with everything else. The clatter stays front-loaded (hardest tumble in the first ~120 ms).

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
- **[call]** The clatter replaces the `struck` card squash (`@keyframes struck`) on damage. A stripped keyword
  (`keywordLost`) shares that class and keeps today's squash. The HP flash on `.unit.struck`, the GSAP shove and spin on the `.unit` wrapper, and the attacker's rebound and settle all stay.
- It plays on the inner `.card` as a paused, additive Web Animation with no inline styles, its playhead written from the
  FX clock at the live combat speed, as `questFx.ts` does (so a Skip's ramp and a pause carry it along). GSAP owns the
  `.unit` wrapper. It must add to whatever CSS animation the card is running (death, buff, summon), never replace it.
- **[call]** A new clatter on a card still ringing adds on top; at most two per card, the oldest dropped.

### Timing

Starts on the existing impact moment for melee, and when the number lands for everything else. **[owner]** Cleave
clatters just the same as a non-Cleave hit: every struck card and the attacker start at the impact, with no special wait.
Its authored hit-stop and held pose are otherwise unchanged; the attacker clatters through the hold. A parked attack (Echohorn) starts its clatter when its strike finally lands.

### Aftershock

- **[owner]** Large and massive hits both send an aftershock, of different sizes. Large affects only the two units adjacent
  to the struck one. Massive is much larger.
- **[call]** Large: the left and right neighbours in the same row, at about 25% of the source's strength (an end card has one).
- **[call]** Massive: every card in both rows within about five card widths. The nearest gets about 45% of the source's
  strength, falling to 0 at the edge.
- **[proposed]** Motion only: no numbers or hit flash on bystanders. **[call]** Delay grows with distance (about 45 ms per
  card width), so a wave travels outward. Cards tip away from the source.
- **[call]** One aftershock per beat, from its strongest large or massive hit. Cards hit in that beat and dying cards do not
  also get it. It fires even if the target dies, and never re-triggers itself.
- **[call]** The dust ring, board shake and thud stay massive only.
- Card positions are read once, together, before any animation is written.

### Effects that grow with damage

- **[call]** The default spark burst, dust and pulse follow damage to the **defender**: today's power (0.9) on the smallest
  hits, climbing with strength to 2.0 at 5,000 (the ceiling `hitPower` was written for). A Ward-blocked hit keeps 0.9.
- **[call]** Large: a heavier dust billow. Massive: plus one low dust ring along the aftershock, a short board shake and a
  low thud layered under the hit. Reuse existing defs, shake keyframes and clips; author no new art.
- **[call]** Authored keyword and crit effects keep their size. They still get the clatter, aftershock, shake
  and thud. Shakes never stack: the stronger wins (crit, then massive, then kill).

### Safety

- End Combat, a seek and unmount cancel every clatter (new hooks: nothing existing cancels a Web Animation on `.card`).
  Cancelling restores the card exactly.
- **[call]** Skip is a fast-forward: clatters race with it, but no aftershock, shake or thud plays until the deciding hit,
  which gets everything.
- **[call]** Reduced motion: keep today's squash (combat feedback is information; see the note in `styles.css`), with no
  clatter or aftershock.
- Transform only. No layout reads per frame, no React state per hit, capped at one batch per beat.
- Ward and Reborn domes and the stat badges are children of `.card`, so they tumble with it. Pixi break effects stay flat
  on screen. Check that this looks right and that numbers stay readable at peak tilt.

### Tuning

A dev panel "Hit Clatter" using the shared draggable frame, with every number above and buttons for small, large and
massive hits. The owner tunes feel by eye at 1x.

## Decided from the owner's "B"

Two questions were asked and answered with one "B". **[call]** It is read as the first question:

1. **Back-to-back massive hits: every large or massive hit sends its full aftershock.** No fade, cooldown or higher bar (one per beat
   still applies). The worst case to profile is therefore an aftershock on every swing of a full 7v7.
2. **Milestone (pink / purple / blue) hit effects: retired for now (owner-approved 2026-11-30).** They play on a melee
   hit, on the attacker's shown Attack badge at contact (500 / 2,000 / 5,000), not on damage dealt, and only when Execute,
   Cleave, Flurry or crit does not outrank them. Retiring = unbinding the three `attackHitMilestone4/5/6` rows, keeping the
   defs, so the default burst (which scales) plays at every size. The coloured damage-number burst is separate and stays.

## Verification

Unit tests for the formula (identity at both ends, stronger with damage, deterministic), the death wait and its beat hold, thresholds, aftershock falloff,
one aftershock per beat, Ward handling, cancel-restores and unchanged beat timing on every beat without a death wait. Then a frame-time profile on the
production build of a full 7v7 with repeated massive hits, compared with `main`.

Ship with an oracle rule, a patch note and a devlog entry.

## Left to the builder

File layout, keyframe sampling, caching, exact hook points in the replay, and which existing def or clip serves the dust
ring and thud.
