# Dawnclaw's Wrapped in Sound (R-DAWNCLAW-WRAP-01)

Mike picked "Wrapped in Sound" with the "Rune blast" sound for Dawnclaw, and ruled that both neighbours' Shouts go off together
("the effect needs to happen at the same time for both. Both sides need to happen."). That overrides the Dawnclaw half of
R-SHRIEKER-BEATS-01 (Ryme, Shrieker, Moira and Mykel stay one at a time).

## How it is built

- **Fights.** `choreo/dawnclawCalls.ts` runs inside `replayOrder`. It finds each Dawnclaw from the log alone (a summon of
  `b2_dawnclaw`, a Shout source stamped with it that nothing triggers, or the first Shout after `runeDawnclaw`), pairs the k-th
  left fire with the k-th right fire, and moves the right one's head up next to the left one. `compileMoments` and `buildBeats`
  then absorb the joined Shout into the same moment. Ryme shares the factory and is never paired. A pair is only moved when
  every swapped event commutes (no shared uid, except pure narration); otherwise the run keeps the engine order, one call per
  fire. Counter events keep their original values in order. The board fold equals the engine at every raw prefix (test).
- **The clock.** `dawnclawWrap/wrapFight.ts` `wrapHold` gives a call its wait: after a death in the shown beat, the skull burst
  (450 ms, +340 when it died swinging) then 320 ms to the hit; a Gilded second call 160 ms after the first moment (480 between
  call starts); alive, the usual wait + 320. The fallen Dawnclaw's slot is held (`holdslot`, ghostHolds) until its last call.
- **The picture.** `wrapDraw.ts` (pure, sketch formulas) and `wrapFx.ts` (pooled `FireStage` + three `CutCard`s: the spirit and
  two neighbour lights). `CutCard.drawGlow` is new: the card's own picture lit turquoise and see-through. Nothing above speed 8.
- **Shop and End of Turn.** `shoutChain.ts` `dawnclawCallsOf` pairs `shoutLinkFx` links; `planShoutChain` gives both links of a
  call one time (a destroyed Dawnclaw waits `ECHO_BURST_MS`), buffs at +320. `compileTimeline` `placeChildren` does the same for
  the beat batch. `Recruit.tsx` plays one `playWrapCall` per call in place of the beast tendril, and holds the numbers to the hit.
- **Sound.** `dc-runerush` / `dc-runehit` (new mp3s) + `sonic-whoomp`, gains 1.2x the concept's (about -26 dB as played), a
  card clip of `b2_dawnclaw` so phones fetch them with the card.
