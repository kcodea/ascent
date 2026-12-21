/**
 * A CARD FRAME'S SHAPE, decoded off the main thread (R-TRIBE-BUFF-01). The light on a card is cut to its outline (`paintCard`), and
 * the first copy of a frame picture (1240 x 1500) stalls the frame it happens in for about 16 ms while the browser decodes it. A small
 * bitmap made from the file itself decodes on another thread, and one is kept per frame picture.
 */
const W = 390, H = 472, KEEP = 24;
const shapes = new Map<string, ImageBitmap | 'loading' | 'none'>();

const frameSrc = (card: Element): string => card.querySelector<HTMLImageElement>('.cframe-img:not(.cshadow), .tframe-img:not(.cshadow)')?.currentSrc ?? '';

/** The shape of this card's frame: a bitmap, null when there is none to be had (copy the picture itself), or 'loading'. */
export function frameShape(card: Element): ImageBitmap | null | 'loading' {
  const src = frameSrc(card);
  if (!src || typeof createImageBitmap !== 'function' || typeof fetch !== 'function') return null;
  const had = shapes.get(src);
  if (had !== undefined) return had === 'none' ? null : had;
  shapes.set(src, 'loading');
  if (shapes.size > KEEP) for (const [k, v] of shapes) if (typeof v !== 'string') { v.close(); shapes.delete(k); break; }
  void fetch(src).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status))))).then((b) => createImageBitmap(b, { resizeWidth: W, resizeHeight: H }))
    .then((bm) => { shapes.set(src, bm); }, () => { shapes.set(src, 'none'); });
  return 'loading';
}
