# 2026-12-19: Flashover's Fuse (R-FX-FLASHOVER-FUSE-01)

Owner approved concept B "Fuse" on the Flashover concept page (artifact `KW3yX1cXWG7WPzYWrR1B87`), with one ruling: a
Gilded Flashover or two Flashovers burn ONE fuse carrying the full Attack, not two shares. So the concept's "second
share burns the long way round, over the top" is gone. That already matches the engine: `simulate.ts` gives a Dragon
that gained Health one Attack grant, from the first Flashover, with `health × rate`.

## What shipped

Flashover's frame flares (its rim lit, a gold ring out of the card, a small swell of the card) and it flicks a spark at
the Dragon's Health number. A red ring pops out of the Health number, and a fuse burns along the bottom of the card,
red at the Health end turning gold toward the Attack, spitting sparks. At the Attack number it ignites: a gold flash,
a gold ring and a burst of sparks, plus a soft pool of light under the card. Timings (1x): spark 60 to 230 ms, fuse
230 to 450 ms, ignite at 450 ms, gone by 880 ms. Sounds: `fx/fireworks-ignite` at 60, `fx/fireworks-fuse` at 230,
`fx/crit-shing` and `AttackPillAdd` at 450, played whole; a second burst inside 120 ms is silent.

- `flashoverFuse/fuseDraw.ts`: the picture, a pure function of time, in card units (190 wide), on the fel fire's
  instanced surface with its own `FUSE_FUEL` ramp (heat .5 Health red, .76 Attack gold, 1 white hot), so the red to gold
  of the fuse is one number and the whole effect is two draw calls per play.
- `flashoverFuse/fuseFx.ts`: the pooled play (soulEdge's pattern). Everything asked for in one task is one play, so
  Matriarch lighting six Dragons is one flare on Flashover, six fuses and one set of sounds. A Dragon asked for again
  while its fuse burns rides that fuse. Skip (above 8x) draws nothing. `clearFuses` is wired to the combat reset and
  the hard stop, and it cancels the fuse's number timers too.
- `flashoverFuse/fuseShare.ts`: which gains are the fuse.

## The non-obvious part: the Shop never says "Flashover"

In combat the grant is its own `buff` event (source = the first Flashover, Attack only), so `isFuseCast` picks it out.
Note it also carries the `spellId` of whatever spell gave the Health (Growth, Dragonflame), because `castingSpellId` is
set for the whole cast. The fuse ignores the spell id on purpose: before this, a Growth's Flashover Attack drew nothing
(Growth's seeds replace the tendril) and the Attack just appeared.

In the Shop every gain is captured as a board DIFF around its outer source (`captureBuffFx`), so Flashover's Attack is
folded into the record of the Health gain that set it off (Lantern Light on a Dragon: one record, +8/+4). There is no
Flashover record at all. `shopFuseShare` reads the share back out exactly the way `flashoverShopGain` gives it
(`healthToAttackRate` over the board, `isTribe`, capped at the record's Attack). It is called at every Shop place a gain
is presented: the per-action replay (`replayBuffFxEvents` `fireOne`, also the legacy End of Turn path), the
authoritative End of Turn `statGain` and `castFanOutGain`, and the Start of Turn `gain` cue.

## Numbers: Health first, Attack at the ignite

One hold carries a unit's whole withheld change, revealed by one fraction, so a hold cannot let the Health land while
the Attack waits. Two ways around it:

- Combat: the target's roll is moved to the ignite (`perTarget`), and at 230 ms (the spark hits the Health)
  `showAllButAttack` swaps the hold for an Attack-only one. The roll at 450 rolls that. A target whose gains already step
  one by one (an authored buff def) takes the ignite as one more step instead.
- Shop: the per-action hold pass places an Attack-only `cue` hold landing at the ignite when nothing else times that
  number (no destroy beat, grin, breath, seeds); `askFuse` moves it to the real ignite when the fuse is lit (a later
  wave lights later). At End and Start of Turn the Attack-only hold is placed when the fuse lights (Thane's
  `clangHeld` flushSync keeps End of Turn from dipping for a frame). If something else already holds the number, the
  fuse is picture only and the number keeps that effect's timing.
- A Dragon that buffed ITSELF in the same fight moment (Sparkscale's Growth on itself) also rolls its number from the
  self-buff path, which would show the fuse's Attack early. The fuse claims the number until its ignite
  (`claimFuseNumber`), and `scheduleRoll` leaves a claimed number alone (`fuseOwnsRoll`) until then.

## Sounds are the card's, not every game's

The three `fx/` clips first went into `CODE_FX_CLIPS`, which a phone decodes ahead of EVERY fight. That pushed the
phone working-set budget (`phoneAudioQuality.test.ts`) over by about 200 KB (the clips are about 410 KB decoded). They
are only ever needed while Flashover can act, so `codeClips.ts` now has card-scoped code clips: `CARD_FX_DIRS` maps a
top folder (`flashoverFuse/`) to its cards (Suulo and Flashover, since Suulo evolves mid-fight) and `CARD_FX_CLIPS`
lists the clips named there. `clipIndex.forCard` adds them to that card's clips, the scan test checks them, and the
working-set test counts those cards too. The mix table lives in `flashoverFuse/fuseSound.ts` for that reason.

## Not done

- No perf capture and no filmed clips yet (the PC loses power under heavy local load). CI runs the full gate.
- Not checked live in the browser.
- The Shop beat clocks (`compileTimeline`) are not lengthened for the fuse: the outer source owns the beat, and the
  fuse plays past it while the number waits on its own hold.
