/**
 * HOW SHARP THE AWAKENING IS DRAWN (R-ANCIENT-SHARP-01). The canvas has as many pixels as the screen shows, and the
 * painted sheets come in at the size that screen needs. It used to stop at 1920 x 1200 pixels and stretch, which read as
 * blurry Ancients on every larger screen, whatever the art.
 */

/** Detail steps: a machine that cannot keep up draws fewer pixels, never fewer frames. The last ones bring a 4K screen
 *  down to the size the weakest machines were given before. */
export const STEPS = [1, 0.8, 0.62, 0.5, 0.38, 0.28] as const;
/** A 4K screen. Nothing larger is drawn pixel for pixel. */
const MAX_PIXELS = 3840 * 2160;
/** The screen height the sheets are painted for, in device pixels. */
const SHEET_SCREEN = 2160;

/** Canvas pixels per CSS pixel, for a canvas of `w` x `h` CSS px on detail step `step`. */
export const canvasScale = (w: number, h: number, dpr: number, step: number): number =>
  dpr * Math.min(1, Math.sqrt(MAX_PIXELS / (w * h * dpr * dpr))) * (STEPS[step] ?? STEPS[STEPS.length - 1]!);

/** How much of a sheet's own size to keep on a screen `tall` device px high: no bigger than it is shown, never under half. */
export const sheetScale = (tall: number): number => Math.min(1, Math.max(0.5, tall / SHEET_SCREEN));
