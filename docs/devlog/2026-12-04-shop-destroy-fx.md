# Shop destroy FX: a friendly minion destroyed in the Shop now dies on screen (2026-12-04)

Owner: "make a destroy animation for things that destroy a friendly minion in shop phase. it needs to be clean, simple,
but be obvious that it destroyed the unit. right now they kinda just go away."
Rule: R-SHOP-DESTROY-FX-01 (`packages/rules/src/registry/approved/combat.ts`). Branch `feat/shop-destroy-fx`.

## Why they "just went away"

Every Shop death already reached the UI as a `shopDeathFx` `death` cue (`stampShopFx`), read by `RowFlip`'s cue layout
effect in `Recruit.tsx`. That effect runs in the commit where the body has ALREADY left the DOM, and anchored the
authored `death-dissolve` with `anchorsForUnits(null, uid)`, a live DOM lookup that found nothing and returned null. So
the smoke never played for a plain Shop death, and the card was absent from the next frame. Only an Echo body showed
anything (its skull, which reads the cached centre). Three death paths also stamped no cue at all: a Shop spray
(`shopSprayExceptTribe`, Fel Spikes / Gasket), the Shop `damageAll`, and a devour on arrival (`orbitDevourArriver`).
The Devour spell stamped none either.

## What changed

- **One chokepoint for the cue** (`sim/recruit.ts`): `fireOnFriendDeath`, which every Shop death path already calls
  exactly once (a sale never does), now stamps the `death` cue unless the path already did (`destroyMinionInShop` /
  `settlePendingDeath` stamp first, with the Rise flag). `spellDevour` stamps its own (it is not a Shop death in the sim,
  and stays that way). Presentation only: nothing in the sim reads `shopDeathFx` back.
- **The ghost** (`ui/fx/shopDestroyFx.ts`): `RowFlip`'s last-centre refresh now also caches every board card's node and
  offset box (same pass, no extra layout read). The cue effect clones the departed node into a ghost at its old slot,
  before paint, and plays combat's death on it as ONE Web Animation: the `struck` dip (140 ms, the Shop's anticipation,
  since there is no killing blow), then `dyingpop` (320 ms: flash, swell, shrink, grey, fade). A plain death gets the
  `death-dissolve` smoke, now anchored on the cached rect; an Echo body pops under its skull with no smoke; a Rising body
  fades in place. Rapid input skips the dip; reduced motion is a 220 ms fade. Ghosts are removed on finish and all at
  once when the Shop unmounts. Deduped per uid.
- The survivors close the gap with the existing commit slide after the owner-tuned `shiftDelayMs` hold, unchanged.

## Judgement calls

- Combat FADES an Echo body under its skull. The Shop pops it instead: watching the capture, the fade under the skull
  read as the card just going away again, which is the complaint. Easy to flip in `planShopDestroys`.
- End of Turn destroys are unchanged: their body stays on screen until the turn commits (the projection does not hide
  it), and the existing `cardDestroyed` beat handler plays on the live card.

## Follow-up: its own beat and a sound

Owner review of PR #3028: "the destroy effect is good but it overlaps with summons etc, where it probably needs a quick
beat and little sound effect for it".

- **One number** (`ui/choreographer/destroyBeat.ts`): `DESTROY_BEAT = { beatMs: 360, staggerMs: 110 }`. 360 ms is the
  140 ms struck dip plus 220 ms of the 320 ms pop, so the card has visibly died before anything else moves.
  `destroyWindowMs(n)` = `(n - 1) x 110 + 360`.
- **Compiled timeline** (End of Turn, Beat Lab): `placeConsequences` delivers a beat's board `cardDestroyed`
  consequences first (staggered), then shifts every other consequence, the beat's completion and recovery by the window
  (times the pace scale; silent beats reserve nothing). `placeChildren` starts nested reactions (an Echo fired by the
  destroy) after the window, so the next root waits too. A Shop-zone eat is not a board destroy and reserves nothing.
- **Shop per-action presentation** (no compiled timeline there): the cue effect starts a module beat clock
  (`startShopDestroyBeat`), and the action's other watchers read `shopDestroyBeatRemainingMs()`. Arrival dust and the
  summon sound wait through `shopFxLater`. The summoned card's mount pop is held with a `--pop-delay` CSS var on the
  board row (`.card.popin.popdelay`). The buff wave waits through `replayBuffFxEvents`' new `leadMs`, and the numbers it
  carries are withheld for the same time (`holdStat`, `origin: 'cue'`). Rapid input reserves nothing; reduced motion
  reserves the 220 ms fade. A skip or unmount clears the clock, so the final screen is the same either way.
- **Sound**: combat's own death sound, `sfx.death()` (the `death` sample with its synth fallback, on the sfx channel,
  so volume and mute apply). Once per popping ghost, as that ghost starts, so two destroys ring 110 ms apart. A Rising
  body fades silently, since it comes straight back. No new audio.
- Not held: a card added to hand (for example Graverobber's spell). The hand does not overlap the board slot, and
  holding it would delay the player's next input. Easy to add to the arrival watcher if the owner wants it.

## Verification

`packages/sim/src/shopDestroyCue.test.ts` (Graverobber, a Fel Spikes spray, Devour stamp one cue per destroyed uid; a
sale, a triple and Second Draft stamp none) and `packages/ui/src/fx/shopDestroyFx.test.ts` (plan variants, keyframes,
ghost placement / identity stripping / dedupe / cleanup). Captured live in an isolated headless shell on a dilated
clock (1x and 0.25x GIFs). The beat: `packages/ui/src/choreographer/destroyBeat.test.ts` (a summon after a destroy lands
`beatMs` later and the timeline grows by exactly that; two destroys stagger; a nested Echo and the next root shift; an
eaten offer reserves nothing) and the Shop half in `shopDestroyFx.test.ts` (window sizes, the clock and its clear, a
staggered ghost ringing its sound once, late).
