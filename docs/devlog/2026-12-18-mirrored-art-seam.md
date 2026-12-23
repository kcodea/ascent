# 2026-12-18: the hairline across minion art (R-MINION-ART-FILL-01)

Owner, with a screenshot of the final board: "i see these lines often now in different areas of the game".

Since 2026-12-09 a minion's picture is continued by eight reflected copies of itself. The copies overlapped the picture
by 0.22% (oval) or 0.3% (Taunt) of the window: under half a pixel on a small board. Chrome rounds each picture to whole
pixels, so the overlap vanished and the window's background showed through as a line.

- The overlap is now `--artlap: 3px`, in pixels. 2px still leaked at a half-size window; 3px was clean at every size.
- The Taunt picture was cropped to the window while its side copies start at the edge of the full square, so one drawn
  smaller or nudged sideways had a bare strip at the side. It is now laid out as the whole square.

How it was measured: real `Card`s at 24 sizes, every picture swapped for one flat colour over a magenta window, so any
other pixel is a gap. Zoom and nudge varied per card; stage scale 0.36 to 1, density 1 to 3. Ovals: 13 to 24 of 24 leaked
before, none after.
