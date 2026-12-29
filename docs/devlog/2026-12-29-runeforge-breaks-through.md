# The Runeforge breaks through the board

Concept round 11 ("Breakthrough"), approved by the owner on 2026-12-28, in the game (R-RUNEFORGE-BREAK-01). Code: `packages/ui/src/runeforgeBreak/`.

- **One canvas over the live board.** `gl.ts` is a small WebGL 2 renderer (half-float, 4x MSAA, two blooms) whose last pass keeps alpha. It is solid only inside the
  board's rim (`edge.webp`), so everything outside is the real page, dimmed and lit by added light. `stage.ts` lines the scene up by reading where the board's own
  picture sits, so any window or phone zoom works with one set of scene coordinates.
- **The camera moves the page.** The knocks and the break are a transform on `<body>`, so the board and the hole in it can never part.
- **The rune cards are painted copies.** The real `RuneCard`s stay in the page at opacity 0 for the press, hover, focus and screen reader. `cardPaint.ts` reads every
  word's place off the laid-out card, so live text and prices are always what the card says.
- **The buy is not delayed.** It goes through on the press as before. The stage outlives the dialog, holds any offer the rune opens and the Shop timer until the
  minions are back, and leaves at once if the turn ends.
- **Lesson: never read back a GPU canvas.** One 32 px `getImageData` for a rune's colour cost 60 ms. A small `willReadFrequently` canvas costs 0.1 ms. Card pictures are
  decoded off the thread and painted and uploaded a step a frame.
- **Lesson: time a warm GPU.** The first draws after idle ran 5x slower and picked half the resolution. The check now takes the best of several.
- **Fallback.** Reduced motion, no WebGL 2, a lost context or a frame over 14 ms at the fewest rows: the plain forge and lock-in (`runeforgeEntrance/`) as before.
- **Lesson: a fading canvas hides what stands under it.** The scene paints its own table, so the minion rows blinked out whenever they were at rest under it (the first
  frames of the opening, the last 300 ms of a pick and a peek). They now stay above the canvas until it draws nothing. Record every frame and look for places that change
  and change back; a check of still moments missed this.
- **Re-roll.** The turn starts on the press, and the clock waits just short of edge on if a new face is still being painted. The old build waited face up, which read as a flash.

## The pick no longer jumps (2026-12-29)

Owner: "the runes seem to almost teleport after the selection for a frame or two". The frame after the press dropped the hover
size, lift, lean and float of the rune, and the move to the middle covered most of its way in two or three frames. The pick now
starts from the exact pose under the pointer (`takenPose`), glides to the middle over 320 scene ms, and the other runes keep
their float and dimness as they start to fall. The buy's long frame can no longer make the pick skip ahead (`paced`, 24 ms a
frame, caught up while the rune travels). Slam time and sounds are unchanged.
