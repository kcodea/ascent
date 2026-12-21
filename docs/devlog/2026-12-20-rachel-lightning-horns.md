# 2026-12-20: Rad Rachel's Lightning Horns (R-RACHEL-HORNS-01)

Owner, on the private concept page: "For Rad Rachel, I really like the lightning horns option", in the Softer Rings version ("the two
rings that burst out from each unit are slightly subdued and maybe slightly blurred just a little bit, but we still have that light,
bright, white, hot energy feel"), with the "Electric, softer" sound ("this effect will be triggering multiple times each combat? So I
want to make sure that the sound isn't too grating over time").

## What shipped

Rachel's gift ("When a Demon deals damage, give your minions +2/+1") no longer throws a Demon ribbon to each minion. Two horns of
lightning curl up from behind her card, their tips strike her neighbours, and the lightning jumps minion to minion (47 ms a step) to
both ends of the row. Each minion struck flashes white hot, two soft rings leave its card, and its number goes up on that strike.

- `rachelHorns/hornsPlan.ts`: which buffs in a fight's log are hers (Ruinous Lord shares her effect key, so the card decides), grouped
  per landed hit, and how far each minion is from the nearest Rachel that fired.
- `rachelHorns/hornsDraw.ts`: the picture, a pure function of `t` in concept units, drawn under the cards with the fel-fire mesh.
- `rachelHorns/hornsFx.ts`: the pooled play (`stormRow` for a row, `askStorm` for one Shop gift), card flashes, the punch and the shake.
- `rachelHorns/hornsMix.ts` + `sfx.rachelHorns`: the sound, and how a pile of triggers is softened. `audio/fx/rr-zap.mp3` is the
  concept page's own zap, encoded as it sounds there.
- Hooks: `useCombatReplay.ts` (`stormRachels`, in both `fireBuffChain` and `playSkulls`, beside Grim's `breakSkulls`),
  `buffFxRender.ts` (a Shop gift), `Recruit.tsx` (End of Turn), `Game.tsx` (warm-up), `audio/codeClips.ts` (her clips load with her card).

## The non-obvious parts

- **It plays on the reaction ticks the replay already has** (R-DEMON-DMG-BEATS-01/02). Nothing new is waited for: the run starts 75 ms
  before the tick so her strike lands where the tick's number used to, and each other number lands with its own strike through
  `scheduleSteppedRoll`. Two seeded Demon fights took 20.4 s and 16.6 s with it and without it (dev build, three runs each).
- **One run per hit, per side.** Two Rachels on one hit share it (each minion is struck by the nearer one, numbers combined); a new
  trigger while her horns are still up (420 ms) is a lighter run without horns and plays only a quieter zap. Past two full runs at
  once the rest are drawn lighter too, so a Gasket Rally burst stays inside the picture budget.
- **The horns are 72% of the concept's height.** The game's rows sit closer than the concept's, and at full height the horn tips, their
  brightest moment, went under the other row's cards (seen on the filmed frames).
- **The Shop has no ticks.** Each gain arrives as its own record, so the first one starts a run down your row and the rest join it; a
  gain for a minion that run already gave to means she went off again: a new run.
- **Frames.** On the seeded fights the frames over 8.3 ms dropped from 192 to 295 per fight with the stock ribbons to 72 to 161 with
  the storm (dev build, headless Chrome on the GPU): it is lighter than what it replaces.
- **The sound** is the page's level: about -33 LUFS integrated, about 3 dB under Drakko's heartbeat and well under Grim's mask, because
  it fires many times a fight. A copy within 60 ms of another is dropped and at most three are heard in 700 ms, each softer.

## Verified

`rachelHorns/rachelHorns.test.ts` (14 tests). Filmed in the real game in headless Chrome: Rachel in the middle, at the end, on the
enemy side, a Gasket burst and a full row of seven (`.perf-gauntlet/storm/film.mjs`, not committed). The sound could not be heard here.
