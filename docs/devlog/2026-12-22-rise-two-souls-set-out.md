# 2026-12-22: Rise is given by two souls (R-FX-RISE-SOULS-01)

The owner picked "Two Souls Set Out" for every way a minion is given Rise ("A for all 3 rise"), and "Two swishes" for its sound ("swish is good").

## What shipped

Two small souls leave the giver, weave across the open lane beside the row, run round the minion's rim and stop exactly where the two souls of its
standing look are, while that look comes up under them. It replaces `rise-beam`, its red and blue copies, the wraith as it left and the breath and
bell as it landed. Travel stays 380 ms and the gap between several stays as it was, so no beat got longer.

`launchRise` in `fx/riseGivenLaunch.ts` is the one way there: minions, spells, runes, hero powers, the Shop, End of Turn and combat. Which
minions send souls is now `givesRise`, not a binding per card, so the `riseGiven` binding kind and its picker row are gone.

## The non-obvious parts

- **Nothing can read where an animated image is in its loop.** `kwfx/riseClock.ts` works it out. Measured in Chromium: one clock per image however
  many elements show it, started at its first paint, still counting after 12 s with none showing in one run, and started over after 8 s in others.
  Up to 3 s it always carried on. So the clock keeps when each color was last on screen. A wrong guess costs a soft crossfade.
- **The timers do not depend on the picture.** The look is released on time with reduced motion, in a Skip and with no renderer.
- **The fade is on the card's class** (`riseborn`), not in `RiseAura`: that component is part of the baked look's signature.
- **The numbers stay readable** because the rim layer's program has two holes that follow the Attack and Health badges (`Fuel.holes`).
- **Phone sound memory.** The old beam's clips were held for the whole session outside the phone cache. With the beam gone, the ones other effects
  still use count inside it, which went 0.2 MB over its spare. Two menu clips had tails no cue ever reaches (the title swish stops at 1.1 s, the portal
  spell at 1.95 s); their files now end at 1.3 s and 2.1 s. The cache size did not change.
- **Last Stand still sends nothing.** It promises Rise for the next fight, so the minion has no Rise in the Shop for souls to bring.
