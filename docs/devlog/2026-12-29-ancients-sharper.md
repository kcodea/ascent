# The Calling of the Ancients, drawn at the screen's own size

Mike asked for higher-resolution Ancients. Two things were soft, and the bigger one was not the art.

- **The canvas stopped at 1920 x 1200 pixels** and was stretched to fit, so upscaled art alone looked no sharper on 1440p or 4K. It now draws every device
  pixel up to 4K (`awakening/sharpness.ts`). A slow machine still steps down, with two more steps so that a weak 4K machine lands about where it did before.
- **All 18 paintings are upscaled** (back 1654 x 2480, figure 1536 x 2304, front 1600 wide): exactly what a 4K screen shows. `sheetScale` shrinks them
  while loading, to two thirds on 1440p and half on 1080p, so graphics memory is lower than before at 1080p, a little higher at 1440p, and about three times at 4K.
- **The shader's blur levels** (`textureLod`) were tuned on 1024-wide figures and 900-wide fronts. They now shift with the sheet's size, so the light looks the same.
- **How the art was made:** Higgsfield's upscaler returns no transparency and smooths brush marks away. So it got colour only (clear areas filled with
  neighbouring colour), then the old transparency went back on, and 55% of the old picture's own detail was added back. All of it brought Bonds' stair-stepped edges back.
