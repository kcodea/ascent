# The Runeforge: clean cuts, sharp runes, a quick peek, a soft background

Owner report with screenshots, on the breaking Runeforge (R-RUNEFORGE-BREAK-01). Code: `packages/ui/src/runeforgeBreak/`.

- **Sliced price.** The hovered card's edge light was worked out from the distance to the card's edge, so it lit the half of the coin
  that lies on the card and not the half above it. The shader now knows the coin (`Face.coin`) and leaves it alone.
- **Pills over the clock.** They stood at fixed places in the scene. They are now measured off the clock's bar, each held by its inner end,
  so a longer label ("Back to the runes") grows outward.
- **Rim.** The notch in `edge.webp` was 4 scene units right of the Freeze gem (same offset at every window size), so a strip of table showed on one
  side and the light bit into the gem on the other. The picture was moved, not redrawn. The Tier up price hangs over the hole and fades out.
- **Blur, the real cause.** The scene drops to fewer rows when a heavy frame takes over 3.2 ms (the report's screenshot matches about 1080 rows on a
  1380 row window) and the browser stretched the canvas. The canvas now always has the screen's own pixels (up to 2160 rows). The
  scene still draws at its own rows, and the last pass adds back only the fine detail of each card (what it looks like at full size
  less what it looks like through a scene pixel, `FD`), so light and shade are untouched and it costs one quad a rune. Cards are also
  read four times a pixel, so words hold still as a card leans.
- **Peek.** 1350 to 480 ms and 1590 to 560 ms. Same approved clips, faded out as the board stops.
- **Background.** A full-screen `backdrop-filter` is ruled out (docs/performance.md, and the Discover note in styles.css). The scenery
  gets a second copy, blurred on a plain child of a layer that only fades, so the blur is painted once. The hand is a small one-off filter;
  phones dim it instead.
