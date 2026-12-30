# Every other location's parallax reviewed

Mike (2026-12-29), after the Sunken Archive's lake: "Can you do the same review and fix on the other zones". Each place was drawn with the real shaders at the landing, the slide and the rest.

- **The Emberforge** had the Archive's fault: road and lava flat at depth 0 with the crucible (0.25) and pillar sliding over them. New `LocationDef.floor`: the ground bends by the depth map (`forgebed()`), without `lake`'s water look.
- **The Underbelly** bent like rubber: its map changed depth half way up the tower, the dock legs and the right bridge. `grotto()` gives each upright thing one depth from its foot.
- **Cascades**: the fallen slab was a near piece (0.25) lying on a middle piece (0.13). `settle()` lays it into the hillside after the cut, so the slope behind it is still whole (R-LOCATION-15).
- **The Scrapyard**: only the crates by the path leaned.
- **Terys Gate** had empty pieces and a flat map, so no parallax. The gate must not move as a cutout (owner, 2026-11: a cutout that size "read as cardboard"), so it has a depth map only (`courtyard()`), kept under 0.12.
- **No change**: The Outskirts, the Rune Barriers.
- **Lights** now carry the depth of what they are painted on. Several were off by up to 0.17 (Terys Gate's all sat at 0.1), so glows drifted off their lamps.
- **`layers.py <place> <scratch> depth`** redraws a depth map over the shipped layers: the original paintings were not on the computer used.
- **Left alone:** a thin dark strip behind The Underbelly's house at the landing; it is in the background painting itself. **Not checked:** frame rate on a real graphics card (The Emberforge's ground costs three more texture reads a pixel, as The Outskirts' does).
