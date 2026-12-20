# 2026-12-19: Drakko's Second Beat (R-DRAKKO-BEAT-01)

Owner, on the concept page: "let's make that the aura follows the unit ... Let's also have the aura that comes out of Draco be on top
of his unit art and not below it", then "build drakko's".

## What shipped

Each time a Drakko makes a Shout go off again: two heartbeats on his card with a rose aura, a thin red ring that closes on the minion
and travels with it, then the Shout again in its own effect, 330 ms in.

- `drakkoBeat/beatDraw.ts`, `beatTiming.ts`: the picture and its times, a pure function of `t` in card units.
- `drakkoBeat/auraMesh.ts`: his aura over his own art, cut so it stays under the stat badges.
- `drakkoBeat/beatFx.ts`: the pooled play. `Tracked` measures a card once, then reads where it is from what moves it.
- `choreo/drakkoBeatShop.ts`: the Shop's plan, one repeat after another. `sotBeats.ts` and `compileTimeline.ts`: Start and End of Turn.
- `choreo/channels/drakkoRepeat.ts`: which combat beats are his, and when his heart starts.
- `sfx.drakkoBeat`: one drum twice, the second louder and lower.

## The non-obvious parts

- **The engine names the Drakko.** Drakko multiplies, so in a run of fires only some are his (a rune may multiply too).
  `drakkoOfFire` in core says which; `shout` / `sc` events carry `drakko`, the Shop gets `RunState.shoutAgainFx`. The UI never guesses.
- **Combat got no longer.** The beat plays during the hold that already stood before the next fire (`drakkoBeatLead`). On a fast fight the
  hold shrinks, so the beat speeds up to fit.
- **The effects overlap, they never queue** (owner, testing him with Warhorn Captain: "We can't have them waiting for each other in order, and
  instead we need them to be able to pair with each other to happen more at the same time"). His heart beats 70 ms after the fire before goes off
  (`BEAT_AFTER_MS`, was 180 after it had landed), so a repeat goes off 400 ms after it, close to the 450 a fight always left. A repeat's numbers
  still never land before the ones of the fire before. Measured at 1x with a Captain: a fight 0.88 s from the first Shout to the next swing (1.44
  when his beat waited for the horn, 0.81 before either effect), the Shop about 1.0 s in all (was 1.47). **Do not make his beat wait for the
  Captain's horn** when both are on `main`.
- **The Discover menu never closes for his beat** (R-DISCOVER-STAYS-01; owner: "We want that discover menu to stay up. It shouldn't blink out and
  then blink again"). A Discover Shout he repeats queues a second offer. It used to wait 330 ms for his heart with the menu gone; now the cards
  change at once and his heart beats behind the open menu.
- **The Shop commits every fire at once**, so a repeat's gains are held off the shown numbers and its new cards out of their rows until
  its beat pays (the Start of Turn holds, reused). Long runs share three seconds (`BEATS_MAX_MS`).
- **At End of Turn a repeat is its own nested trigger, sourced on the minion whose Shout it is**, with the Drakko named on the
  `shoutAgain` consequence. Sourcing it on Drakko made every gain burst out of him.
- **A Shop row slide is a Web Animation, not GSAP**, so `rowSlide.ts` now says how far a card still is from its slot (`slideLeft`).

## Not covered

- The sound's level was set by measurement: Mike found the new effects "a bit loud", so both hits came down by a quarter, from -23.6 dB to
  about -26, inside the -20 to -27 of the game's other special effects.
- In the Shop, Gold, Rubies and Shop offer numbers from a repeat still show at once.
- Humphry has no lunge in the game today. The ring follows combat strikes and row slides; a future leap moved by GSAP is followed as is.

**Drakko and Sylus in one action.** A Shout can set off an Echo (Crypt Broker) and an Echo can set off Shouts (Dawnclaw), so one action can
hold both kinds of repeat. The sim credits a gain or an arrival to the innermost repeat only, whichever kind it is (`recordShoutAgain`,
`fireEchoAgain`), so the UI never holds a number twice. In the Shop Sylus's plan is made first: a Shout his repeat sets off leaves with it,
and Drakko's beat for that Shout comes after.
