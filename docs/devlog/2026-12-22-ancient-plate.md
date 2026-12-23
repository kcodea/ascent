# 2026-12-22: The Ancient plate (R-ANCIENT-PLATE-01)

Owner, on the round 1 rings: "The ancient rings are all bad, try again and also remove the ancients 1/16 pill and design it better somehow
in that area, maybe built into the board frame or something". On the round 2 concepts: "I like the ancient plate the most. Build that".

## What shipped

A bronze plate cast into the table frame under the bottom rail, beside the hero power, replaces the ring round the hero power and the
"Ancients 7/16" pill. Gold runs in behind the count. The states: empty, a Refresh's point, a fight's points (after the gate, as before), one
short (the socket's rim warms), full (the rim lights, then the offer rises), and after the pick (the Ancient's colour pours in on the frame
the hero power cracks, and the window names it). Hover, focus or a tap opens the Ancients panel, which now starts with the exact count and
"A Refresh gives 1. A fight gives 2."; after the pick it shows that Ancient alone. The awakening, the pick and the sounds are unchanged.

- `packages/ui/src/ancients/AncientPlate.tsx` + `ancientPlate.css` + `plateArt.ts`; pictures in `art/ancients/plate/` (about 70 KB in all).
- `AncientMeter.tsx` keeps only the split hero-power face. The ring's tuner dials are gone.

## The non-obvious parts

- **It is placed by the board picture, not by the button** (the `HandMeter` way), because on a phone the button sits a few px off the
  painted socket. It is drawn inside `.statusbar`, so it hides with the hero cluster and sits under the units and the hand.
- **The window is a hole in the plate's own picture.** The liquid is one strip that slides behind it, so there is no mask, no filter and no
  repaint. The light on the bronze is a second strip sliding in step.
- **The colours are the game's own** (`ANCIENTS[id].color`), so the plate matches the names and glows elsewhere. The concept page had
  Death green and Genesis teal; in the game Death is teal and Genesis is green.
- **The numbers come from the run** (`cost`, `refresh`, `combat`), including the rule line. Nothing assumes 16.
- **`markRingSettled` is still the gate** the offer waits on, called at the same moment as before.
- **A big hand lies over the middle of the plate.** From eight cards the count steps into the gap the cards leave
  (its own seat for 8, 9 and 10, and a smaller one for 8 on a phone, where the count was cut to "7/1"). Nine or ten cards on a phone still
  cover it.
- **The hand's empty strip used to swallow the pointer.** It is far wider than a small hand and sits at z25, so hovering or tapping the plate
  opened nothing while keyboard focus worked. The strip now lets the pointer through (the Shop and board rows already did), and stays live
  during a card drag so a release still resolves the hand.
- **Escape on the open panel closes the panel only.** It used to reach the game and open Settings too.

- **The hero power's tooltip ends in the same bar** until the pick (R-ANCIENT-PLATE-02, owner the same day). It is still, and it also covers
  the phone's nine and ten card hands, where the plate is hidden.

- **Rossler's paged hover card is gone** (R-HERO-ROSSLER-TIP-01, owner the same day). He had it only before his turn 4 pick; he now has the
  standard tooltip all game.

## Measured (dev server, headless Chromium, 1920x1080, frame cap off)

| | before | after |
|---|---|---|
| Shop idle | 1249 to 1371 fps, average 0.73 to 0.80 ms | 1309 to 1384 fps, average 0.72 to 0.76 ms |
| one fill | 991 to 1054 fps, average 0.95 to 1.01 ms, 1 or 2 frames over 4.17 ms | 1229 to 1300 fps, average 0.77 to 0.81 ms, 1 or 2 frames over 4.17 ms |
