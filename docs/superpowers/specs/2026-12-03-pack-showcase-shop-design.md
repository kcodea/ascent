# Pack showcase over the shop — design (short)

**Intent (Mike, 2026-12-03):** "i want players to be able to continue pulling up other packs to open instead of having to
press the 'return to shop button'" and "can we have the dark background fade back to the shop once the final card is
revealed and the final showcase starts, with the counter rising into view, holding the players purchased packs?"
Approved as written below ("Yes, build it").

**Approaches considered:** (A, picked) the shop itself comes back behind the showcase and the next pack is picked up from
the real counter; (B) an "Open another <pack>" button per type; (C) tap anywhere opens the next pack. B and C keep a
button or take the choice away; A matches how a pack is already played.

## Behaviour

- When the opener's showcase (the summary) starts in the Pack Shop, its dark scrim fades out and the shop room (backdrop,
  light) fades back in behind the cards. The counter rises into view holding the player's packs. The bars come back, so
  the duplicates' Aether lands in the wallet.
- The shelf stays away while the cards show (they stand where it would be). Only the counter can be picked from.
- The Equip / Assign emote buttons and the Aether tally stay under the cards.
- Picking a pack up off the counter clears the showcase: the cards fade out and the shelf comes back; from there it is the
  normal shop (drop on the pedestal to charge and open, or put it back).
- "Return to shop" stays (smaller): it fades the cards out and the shelf back in.
- An empty counter rises empty; "Return to shop" is the way back.
- Reduced motion and the no-Pixi fallback keep today's end screen.

## Shape

- `PackOpener` gains `onShowcase()` (fired once when the summary starts) and, with it, a see-through end screen: no scrim,
  and only its own buttons and cards take the pointer.
- The shop scene gains a showcase state: room and counter up, shelf and placards away, only the counter takes input.
- `PackShop` wires them: on `onShowcase` it shows the scene in that state; a counter pick-up closes the opener.

## Left to the builder

Fade timings (reuse the shop's handoff and entrance), the exact click-through rules, and how the cards fade on a pick-up.
