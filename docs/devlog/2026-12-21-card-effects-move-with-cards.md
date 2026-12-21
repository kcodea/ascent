# 2026-12-21: Card effects move with their cards (R-FX-CARD-FOLLOW-01)

Owner, after playing the build with the tribe buffs: "i noticed that the new dwarf tribe effect doesnt move with the card. this is a must
on all of these effects".

## Why it happened

The tribe buffs, the Shop mist, its pop-up in a fight and Overflow each read their cards' places once, at the start, and drew there. The
earlier effects followed the slide of the row (`slotFollow.ts`) but not a lunge, a knock-back or a drag.

## What shipped

- `cardFollow.ts`: `CardFollow.of(el)` measures a card once, then `update()` says where it is this frame: place, lean and size. It reads the
  transforms on the card's own chain, the slide of the row and, in the Shop, the card in the player's hand. No layout read after the first.
- `cardMoves.ts`: `moveCard` and the row slide note the animations they start. An effect that moves its own card says so (`follow.own(...)`),
  or it would chase itself.
- `cardCarry.ts`: pure. `carry` takes a point with its card, `span` keeps an end on each of two, `along` runs past a row of them. The fire
  mesh has the same (`buf.on(card)`, `buf.along(row)`, `buf.free()`), so a drawing says what the next strokes belong to and is otherwise
  unchanged. With every card in its slot nothing is touched: 1.4 million drawn pieces compared with main before this change, none different.
- `slotFollow.ts` now reads a slot's timing live. The fight's speed ramp retimes a slide already running, and it was up to 11 px off.

Brakka's cut was left as it is: it is his attack, it moves his card itself, and it places its picture by that.

## Three things that were not obvious

- `getComputedStyle().transform` forces a layout. `computedStyleMap()` does not, for `transform` and `translate`.
- In Chrome a rotate and a scale also have `x`, `y`, `z`: test with `instanceof CSSTranslate`, or a lean is read as a shift.
- A `perspective()` matrix claims to be flat, and multiplying a flat matrix by it throws. The buff pop has one.

## Cost and proof

Nine cards followed: 0.07 ms a frame. Checked against the browser's own answer on every frame of a real fight (within 3 px, over moves of up
to 495 px) and of a hover, a reorder and a drag in the Shop (within 1 px).
