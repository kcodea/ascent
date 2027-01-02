# Pack Shop feel (R-PROG-PACK-48 to 52)

Mike asked for a sweep of the card pack shop ("visceral and tactile and really fun", and fast), then picked five of the
ideas on a playable page, with their numbers.

- **One clear "no" (48).** Glide 160 ms, shake 3 px, no text. The Aether count glows red, or the counter packs in the way
  hop 14 px. Same numbers as the in-game Shop's refusal (`refusedDrop.ts`).
- **Never miss a grab (49).** The scene had one drag slot, so a pack in flight blocked the next press. A new grab now hands
  the travelling pack to its own flight (`handOff`) and can also catch it again (`catchAgain`).
- **What comes next (50).** `sleeveCue.ts`: a second of waiting, then a 10 px dip and an arrow. No automatic finish.
- **A whole stack (51).** First built with the player opening each pack; Mike tried it and wanted it to play itself. Now
  one click plays everything (`StackOpener.tsx`, numbers in `stackRun.ts`, tuned by Mike on a playable page). One Pixi scene
  lives for the whole stack: building one per pack would cost a hitch each time. The five faces are plain DOM cards, not
  the scene's, so a great pull can keep its own clock while the rest stay quick. `STACK_SCENE_SPEED` is measured, not
  chosen: it makes the scene's own tear script fill the 1200 ms. One request per pack, as before.
- **The menu rests (52).** `data-pks-up` on `<html>` hides the menu's looping auras: 128 animations in the dev build.

Turned down by Mike: packs landing with weight, click anywhere to flip, the collection count ticking up.

Not measured: frame times on a real graphics card.
