/**
 * LETTING A CANVAS'S GPU MEMORY GO WITHOUT A WHITE FRAME (R-START-FLASH-01, owner 2026-11-30: "im still getting the white
 * flashes in the start game animation").
 *
 * Every moment of the game start draws in its own WebGL 2 canvas and frees it at its end with `WEBGL_lose_context`
 * (docs/locations.md: "made early and freed at the end"). Forcing that loss in the same frame as the canvas leaves the page
 * made the browser present ONE WHOLE FRAME OF PURE WHITE (measured on a production bench build: mean brightness 255 on every
 * pixel, between frames of about 50 to 120), three times a game start: as the location reveal hands over to hero select, as
 * the hero's frame finishes opening onto the board, and as Good Luck ends. With the loss held back until the canvas has been
 * off the screen for a few frames, none of the three happen.
 *
 * So: take the canvas off the page FIRST (the caller does, synchronously), then call this. The memory still goes, a moment later.
 */

/** How long after its canvas leaves the page a context is lost (ms). 300 is what was measured clean; it frees memory a beat later. */
export const LOSE_AFTER_MS = 300;

/** Lose `gl`'s context once its canvas has been off the screen for a while (see above). Safe to call with nothing, twice, or on
 *  a context that is already lost. Never throws. */
export function loseContextSoon(gl: WebGLRenderingContext | WebGL2RenderingContext | null | undefined, ms: number = LOSE_AFTER_MS): void {
  if (!gl) return;
  let ext: WEBGL_lose_context | null = null;
  try { ext = gl.getExtension('WEBGL_lose_context'); } catch { return; }
  if (!ext) return;
  const lose = ext;
  setTimeout(() => {
    try { if (!gl.isContextLost()) lose.loseContext(); } catch { /* already gone */ }
  }, ms);
}
