# Sell signal, and one sell line (2026-12-30)

Mike: "lets great an effect that signals the unit will be sold upon being released. lets have it fade on and off. lets also increase the height a dragged minion can be when reordering the board, just a little bit".

- The preview and the release did not agree on where selling starts. The Shop's box overlaps the top of the row by about 106 px at 1080p; the preview tested the boxes in page order (Shop first), the release asked
  the page what is on top (the row). So the row stopped reacting about 60 px above rest, and a release up to 168 px still reordered. `boardDropZone` now answers both from one line, the row's top edge. The release point did not move.
- Drag Feel "Reorder height" (`sellLift`, 0) moves that line. The Layout Lab's "Sell edge" (`sellZoneY`, -136) is gone: it sat inside the Shop's own box, so it only changed the height of the tint.
- `DRAG_DEFAULTS_VERSION` stays 15 on purpose: a new key does not make an older save wrong, so nobody loses their local tuning.
- The signal is a copy of the hover glow (`.sellsig`), on the held card only: a white hot edge and a gold glow, behind the frame. The wrapper fades, the glow pulses; both are opacity. A first look lay in front of the frame and washed
  the metal gold; Mike wanted only the edge. Its numbers are the `--sg-*` variables, the same ones the "Sell glow tuner" page writes.
