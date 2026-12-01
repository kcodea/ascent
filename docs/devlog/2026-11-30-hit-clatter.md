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

## The feel pass (rounds 2 to 6, same day)

Owner: "we want oomph and satisfying crunch. we want them to look almost like game pieces clattering and smashing with
intensity." Five rounds, each captured as real frames and scored by fresh critics with no history (an impact animator, a
veteran player, an audio and effects designer). Scores went 5, 6, 6.5 (feel) and 8 (readability); the last dial pass
after that was not re-scored. Stills cannot judge sound or snap, so the real verdict is the owner's at 1x.

What changed from the first version above (which the critics called timid, then floppy):

- **The motion is built from its landings** (`clatterLandings`). The blow throws the card back and tips it onto its far
  edge; it lands flat, rocks onto the other edge, lands again, each rock smaller and sooner than the last, like a coin
  coming to rest. The slap sounds play exactly on those landings, so what is heard is what is seen. The earlier
  sine-wobble dials (`freqX/Y/Z`, `chirp`, `decay`) are gone; `rockFirst`, `rockGap`, `rockQuicken`, `rockFade`,
  `throwTilt` and `skitter` replace them.
- **A solid piece.** Knock-back along the blow with a recoil past the slot, a smear along the blow for the first instant,
  almost no squash (a big squash read as rubber), and big hits move far harder than small ones (`curve`).
- **The spark burst is sized by the hit** (`hitPowerFor`: 0.3 on a tap up to 1.5 at 5,000), and the energy ring only
  plays from 150 damage. Before, a 20 and a 2,000 threw the same burst, which hid the card and made every size look alike.
- **Per size:** small ticks and slaps once; medium adds a toppling sound and dust as the card lands; large adds the
  aftershock, a short flash, stone chips, the board kicked along the blow, a thump and a crash; massive adds a ground
  slam under the card as it lands, the board shake, the heavy impact and a rumble.
- **Layered, staged sound** from clips already in the repo (`chess-knock`, `chess-set`, `chess-topple`, `chess-crash`,
  `chess-rumble`, `wrestle-thud`, `heavy-rock-impact`): the layers arrive one after another instead of all on the smack;
  slaps alternate two clips and climb in pitch; quiet slaps are rate-limited across the board, a loud one always sounds.
- **Massive rest** (`massiveRestMs`, 900): the shake, heavy impact and big ground slam play at most once in that long;
  in between a massive hit sounds like a large one. The aftershock always plays (the owner ruled no fade for
  back-to-back aftershocks; this rest covers only the shake and sounds, and the dial can be set to 0).
- **Death wait shortened** to 130 / 190 / 320 ms (the cleave kill had a dead hang).

Tools added: the **Clatter Lab** (`hitClatter/clatterLab.tsx`, DEV only: the Hit Clatter tuner's "Clatter Lab" button, or
`?clatterlab=1`), a practice board of 14 real units to hit; and `node scripts/clatter-capture.mjs`, which films each hit
size into contact sheets (`--perf` measures the clatter's cost, `--dials '{...}'` starts with given dials).

Perf (dev build, headless, real GPU, a massive hit every 350 ms rocking all 14 cards): the median frame is unchanged
(2.8 ms on a 360 Hz clock); main-thread work rises from about 290 to about 440 ms per second, nearly all style
recalculation for the animated cards. Each of the first three 8-second volleys had one long frame (56 to 100 ms) with no
script or style attributed; the fourth and fifth were clean (worst 11 to 17 ms, the same as with the clatter off), so it
is warm-up, not a steady cost. NOT verified: a production build in a real late-game fight (the perf gauntlet could not
reach the late rounds on this base or on the branch; "End Turn did not start the fight" at round 3 on both builds).

Not done, from the critics: a contact shadow under the card (needs a DOM node per slot), a pop on the health number,
moving the burst off the card centre (the owner's spec puts it there), and tiers relative to the target's health (the
owner's tiers are absolute).

## Owner corrections after the first hands-on

- **A swing is as big as the ATTACKER hits.** "if a 10 attack unit attacks into a 5000 attack unit, it should be a small
  hit, not a massive one." `planClatter` took the moment's size from the biggest damage number in the exchange, so the
  counter-blow could make a tap massive. With a swing named (`melee`), the size now comes only from what the attacker
  dealt; the attacker's own card reacts to the counter-blow by `counterShare` (0.4). Damage with no swing behind it (a
  spell, an Echo) is sized by itself as before.
- **Hover help in every tuner:** hovering a dial or a test button shows its hint in a line at the foot of the panel
  (`TunerPanel.tsx`, one delegated listener; the hints were screen-reader labels only).
- **"Stop rocking below"** (`rockMinMs`) cuts the very fast last rocks.
- **Pink / purple / blue hit effects are back on** ("i do want those pink blue and purple pixi effects to show on
  attacks ... they have sound effects tied to them that i want too"): the three `attackHitMilestone4/5/6` rows are bound
  again. Everything above that says they were unbound is superseded. On those hits (attacker showing 500 / 2,000 / 5,000
  Attack, no Execute / Cleave / Flurry / crit) the coloured def replaces the stock spark burst; the clatter and its
  layers play with it.
- **The dial defaults are the owner's first tuning pass**, with the attacker not reacting to the counter-blow
  (`counterShare` 0) and a small pop (`bounce` 0.22).

## Final review (one fix pass)

A fresh whole-branch review found nothing critical. Fixed: the board kick animated the two ROWS, and a transformed row is
its own stacking context for the kick's length, which would have let tree order decide attacker-over-defender on every
large hit (the combat z-order note in `styles.css`); the kick now moves every card instead. The replay now names the
swing whenever the moment resolves one, even if a slot could not be measured, so a counter-blow can never size a hit.
The patch note and the rule said the attacker rattles when hit back; with `counterShare` 0 it does not. Left as known
minors: a third hit on a card already ringing twice drops the oldest clatter mid-pose; the slam-down dust is not
rate-limited across a wide AoE; a Ward-blocked swing still throws the energy ring; the kill shake is skipped on a
massive hit even while the massive shake is resting; the hover-hint box can cover the panel's last row; the
`deathsPlayed` gate and the replay wiring are pinned by source checks, not behaviour tests. Still unmeasured: a
production build in a real late-game fight (the clatter writes each live card's playhead on the main thread every frame).
