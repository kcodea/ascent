# 2026-12-09 — Thin minion rings, glass finish, mirrored art edges

**What changed (UI only).** The oval minion frame is now a thin ring (`assets-src/card-frames/minion/<metal>/ring.png`,
built by `npm run frames:build`). Inside the ring a baked overlay (`shadow-<metal>.webp`, drawn by `.cinner`) paints a
soft edge shadow and two hard glints with a faint glow, from the recipe in `minionFrames.json` `minionGlass`. The
painter moved to `packages/ui/src/minionFrame/glassPaint.js` so the build and the browser share it.

**Art is drawn at zoom 1, boost 1.** Family `--artZoom` 1.21 -> 1 and `--artBoost` 1.16 -> 1 (owner). A square picture
no longer reaches the top and bottom of the taller opening, so every oval and Taunt minion draws EIGHT reflected copies
of its own picture behind it (`.artmirror` in styles.css, same URL, no new files). `R-MINION-ART-FILL-01` is relaxed to
"picture plus reflections fill the opening" (`coversMirrored` in cardArtCover.ts). All 94 Card Art entries were
re-tuned by the owner the same day.

**Dev tools.** Dev Menu -> Glass Edge: live sliders for light angle, highlight and shadow strength, shadow reach. They
repaint in the browser; the look must be baked (`frames:build`) to ship. Card Frames gained an "Art fill boost" slider.

**Switched off, still in the tree.** `GLASS_EDGE_ON = false` in glassEdge.ts: an SVG filter that bends and
colour-fringes a copy of the art near the ring (owner: "for now i want to keep the glass effects off").

**Traps found.**
- The Card Art tuner keeps a FULL copy of every entry in localStorage and it beats the file; "Save to file" writes that
  copy back. After a bulk edit of `cardArt.data.json` by script, bump `KEY` in cardArtConfig.ts (now `.v3`) or the next
  save silently undoes it.
- `scripts/fix-card-art-cover.mjs` still applies the old strict cover and would enlarge the new framings if run.
- A hot reload of glassEdge.ts left two `#glass-edge` filters in the page and the cards kept the stale one; `paint()`
  now removes earlier copies.

**Not measured.** Eight extra `<img>` layers per minion (static, same decoded bitmap). No full-board profile on the
production build was taken; do that if shop or combat frame times move.
