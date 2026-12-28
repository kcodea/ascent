/**
 * A CARD FRAME'S SHAPE, decoded off the main thread (R-TRIBE-BUFF-01). The light on a card is cut to its outline (`paintCard`), and
 * the first copy of a frame picture (1240 x 1500) stalls the frame it happens in for about 16 ms while the browser decodes it. A small
 * bitmap made from the file itself decodes on another thread, and one is kept per frame picture. The same for a card's own picture,
 * where a ripple bends it (`CardLightMesh.setPicture`).
 */
const W = 390, H = 472, KEEP = 24;
const shapes = new Map<string, ImageBitmap | 'loading' | 'none'>();

export const frameSrc = (card: Element): string => card.querySelector<HTMLImageElement>('.cframe-img:not(.cshadow), .tframe-img:not(.cshadow)')?.currentSrc ?? '';

/** The shape of this card's frame: a bitmap, null when there is none to be had (copy the picture itself), or 'loading'. */
export const frameShape = (card: Element): ImageBitmap | null | 'loading' => decoded(frameSrc(card), W, H);
/** The card's own picture, as wide as the copy needs it. */
export function artPicture(card: Element): ImageBitmap | null | 'loading' {
  const img = card.querySelector<HTMLImageElement>('.artimg');
  return img?.naturalWidth ? decoded(img.currentSrc, W, Math.round((W * img.naturalHeight) / img.naturalWidth)) : null;
}
function decoded(src: string, w: number, h: number): ImageBitmap | null | 'loading' {
  if (!src || typeof createImageBitmap !== 'function' || typeof fetch !== 'function') return null;
  const had = shapes.get(src);
  if (had !== undefined) return had === 'none' ? null : had;
  shapes.set(src, 'loading');
  if (shapes.size > KEEP) for (const [k, v] of shapes) if (typeof v !== 'string') { v.close(); shapes.delete(k); break; }
  void fetch(src).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status))))).then((b) => createImageBitmap(b, { resizeWidth: w, resizeHeight: h }))
    .then((bm) => { shapes.set(src, bm); }, () => { shapes.set(src, 'none'); });
  return 'loading';
}
