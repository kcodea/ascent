# Pack session deck: implementation plan

> Executed natively in the session that wrote it (Mike: "Yes, build it").

**Goal:** after the showcase holds, the cards slide into a session deck, "Keep on Rippin'" springs in, and the deck
opens a 5-column grid of everything pulled since the shop was opened.

**Spec:** `docs/superpowers/specs/2026-12-03-pack-session-deck-design.md`

## Global constraints
- Transform / opacity only, one-shot (no looping paint animations). No `title=`, no bare `cursor: pointer`.
- Portal into `stageHost()`; no `vw`/`vh`. Desktop only (touch layer untouched).
- Pack Lab and reduced motion keep today's end screen.

## Review focus
1. Pick-up during the hold: the cards stow at once (no 2.5 s wait), and the opener still closes.
2. Hover pauses the hold, and leaving restarts it.
3. A pack with no duplicates: the hold starts after the deal (there's no Aether to wait for).
4. Esc with the grid open closes the grid, not the shop.
5. The first pack: the deck is measurable before it is shown, so the cards have somewhere to fly.

## Task 1: opener stows the cards (`PackOpener.tsx`, `packFaces.tsx`, `packOpening.css`)
- `PackShowcase` gains `deckAt(): {x,y}|null` (screen px) and `stowing(): void`.
- `settled` state: set at the last Aether arrival, or after the deal when there are no duplicates. With `over && settled`
  and not hovering, `STOW_HOLD_MS = 2500` (slow-mo scaled) starts the stow. `leave` stows at once.
- Stow: `stowing()` is called, then each face gets `stow={{x,y,delay}}` (deck minus face centre, stage px, rightmost
  first, `STOW_STAGGER_MS = 70`). `close()` runs after the last face lands (`STOW_MS = 520`).
- In showcase the Equip buttons and the Done button are gone. Faces take the pointer, for the hover pause.
- Tests: hold → `stowing` once and close after the stow; hover pauses; `leave` stows at once; no Done in showcase.

## Task 2: shop deck, rip line, grid (`PackShop.tsx`, new `SessionDeck.tsx`, `packShop.css`)
- `session` state (newest first), committed from the opened result in `openerLeaving`.
- `SessionDeck`: the deck button at the bottom right, always mounted (hidden while empty) so `deckAt` can measure it.
  The grid lives in a portal with its own Return to shop button, closed by Esc, backdrop click or the button. Equip
  buttons sit on new cards, and a "Scroll for more" cue shows while the list has more below.
- The rip line shows on `stowing()` when the counter has packs, and clears on pick-up, grid open or shop close.
- Tests: the deck appears after a showcase close with the count; clicking opens the grid with tiles; Esc closes the grid
  only; the rip line shows on stowing and clears on pick-up.

## Task 3: rule R-PROG-PACK-29, patch note, then the full checks.
