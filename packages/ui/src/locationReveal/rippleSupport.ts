import { PHONE_GPU } from '../phoneDiag';

/** May this machine draw the living ground and the ripple? (Reduced motion and no WebGL 2: no.) Phones do too (owner
 *  2026-12-16: "all of the transitions should be the new ones too"), in the lighter build below. */
export const canRun = (): boolean => typeof window !== 'undefined' && typeof createImageBitmap === 'function'
  && typeof WebGL2RenderingContext !== 'undefined'
  && !(typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

/**
 * THE PHONE BUILD (R-LOCATION-02/04/05): the same scenes, drawn at a phone's size. A phone browser has far less picture
 * memory than a desktop (an iPhone closed the game over it, R-TOUCH-PLAY-MEMORY-01), so the buffers have fewer rows and every
 * picture is shrunk as it loads, ONE at a time: the reveal costs about 75 MB on the GPU instead of about 400, and all of it
 * goes back when the scene ends.
 */
export const PHONE_SCENE = PHONE_GPU;
/** The most rows the ripple's canvas and its copy of the place take on a phone. */
export const PHONE_RIPPLE_ROWS = 720;
export const PHONE_PLACE_ROWS = 480;
/** Pure: how wide a scene picture is kept on a phone, by name. */
export function phonePictureWidth(name: string): number {
  return /layer\d/.test(name) ? 1536 : /flat/.test(name) ? 1280 : /poster/.test(name) ? 400 : 1024;
}
/** A fetched picture as a bitmap, shrunk on a phone. */
export async function sceneBitmap(blob: Blob, name: string, options: ImageBitmapOptions): Promise<ImageBitmap> {
  const full = await createImageBitmap(blob, options);
  const w = phonePictureWidth(name);
  if (!PHONE_SCENE || full.width <= w) return full;
  try {
    const small = await createImageBitmap(full, { ...options, resizeWidth: w, resizeHeight: Math.max(1, Math.round((full.height * w) / full.width)), resizeQuality: 'medium' });
    full.close();
    return small;
  } catch { return full; } // a browser without the resize options keeps the full picture
}
