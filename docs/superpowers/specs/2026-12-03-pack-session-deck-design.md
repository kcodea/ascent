# Pack session deck: design (short)

**Intent (Mike, 2026-12-03):** make chaining pack openings seamless. Nothing should be locked behind "Return to shop".
"can we have the cards slide over into a deck on the side? with a thumbnail that says 'click to view all rewards from
this session' and then clicking on it opens a simple grid view of 5 columns. if they open enough packs, we should signal
that they can scroll to view more. in the center we can have a return to shop button". When do the cards go to the deck:
"Auto after a hold". Then the "Keep on Rippin'" prompt as the cards leave (below).

Builds on R-PROG-PACK-28 (the showcase over the shop, PR #3015).

## Approaches

- **(A, picked) The end screen hands off to a shop-owned deck.** The opener's cards fly to the deck's spot and the opener
  leaves. The deck and the grid live in PackShop and hold the session's results. The opener stays a one-pack theatre.
- (B) The opener stays mounted and owns the deck. It's rejected because the opener would outlive its pack and hold
  state across openings, which is a second lifecycle tangled into it.
- (C) The deck is drawn in the Pixi shop scene. It's rejected because the grid is plain DOM UI, so splitting it across
  two renderers buys nothing.

## Behaviour

- The showcase deals out over the shop as now. After the Aether has landed, it holds for **2.5 s**. Hovering a card
  pauses the hold, which restarts when the pointer leaves.
- Then the five cards slide right, one after another, and stack into the **session deck**. The end screen then leaves,
  and the shop is clear with the shelf back.
- **"Keep on Rippin'"** (Mike: "when the cards pull off to the side. i want 'Keep on Rippin'' to show up with a spring in
  big font. have it fade away once the player starts dragging a new pack"): as the cards slide off, the line springs in
  big, centred where the cards stood, in the game's display font with a one-shot overshoot scale (transform / opacity
  only). It stays until a pack is picked up off the counter, then fades. Opening the grid or leaving the shop also
  clears it. *(Builder's call: it doesn't show when the counter is empty, since there's nothing left to rip.)*
- **The deck** sits on the right edge, under the wallet. It shows a small fanned stack of the latest card faces, a count
  badge, and the label "Click to view all rewards from this session". It appears with the first pack opened and grows
  with each one.
- **Clicking the deck** opens a simple grid over the shop: five columns, newest pack first, each card in its pack's
  order. Duplicates show as their Aether, as on the end screen. Equip / Assign stay on each tile, since the end screen
  no longer lingers to show them.
- **More than fits:** the grid scrolls inside itself, and a bottom fade plus a "Scroll for more" cue show while there's
  more below. Per the no-full-screen-scroll rule, only the grid's list scrolls.
- **A centred "Return to shop" button** closes the grid. Esc and a click outside the grid close it too.
- "Session" means since the Pack Shop was opened. Leaving the shop empties the deck.
- The end screen's own "Return to shop" button goes. The opener no longer needs it in the shop, since the hold sends the
  cards to the deck. The Pack Lab and reduced motion keep today's end screen and button.
- Picking a pack up during the hold sends the cards to the deck at once.

## Left to the builder

Slide timing and easing (transform / opacity only, one-shot), the deck's exact art (reuse the face component at
thumbnail scale), the grid tile size, and the patch note and oracle rule.
