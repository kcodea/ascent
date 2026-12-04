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

## Verification

`packages/sim/src/shopDestroyCue.test.ts` (Graverobber, a Fel Spikes spray, Devour stamp one cue per destroyed uid; a
sale, a triple and Second Draft stamp none) and `packages/ui/src/fx/shopDestroyFx.test.ts` (plan variants, keyframes,
ghost placement / identity stripping / dedupe / cleanup). Captured live in an isolated headless shell on a dilated
clock (1x and 0.25x GIFs).
