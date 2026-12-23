/**
 * THE OUTLINE OF A CARD'S FRAME, ready before it is needed (R-SHOP-STIR-01).
 *
 * A struck card flashes as one flat light, so only the frame's outline matters. Its picture is a different large image for each
 * tribe, and the first copy of each cost about 25 ms in the middle of a play. Every tribe's frame has the same outline, so one small
 * copy per shape (the oval, the Taunt shield), made at boot, stands in for them all.
 */
import { minionFrameFile, tauntFrameFile } from '../minionFrame/minionFrame';
import { publicArt } from '../phoneArt';

const WIDTH = 400;
const shapes = new Map<'oval' | 'taunt', HTMLCanvasElement>();

/** The ready outline for this card's frame, or null to use the card's own picture (Gilded, Classic, or not warmed yet). */
export function frameShape(card: Element): CanvasImageSource | null {
  const frame = card.querySelector<HTMLImageElement>('.cframe-img:not(.cshadow), .tframe-img:not(.cshadow)');
  if (!frame || /gilded|classic/.test(frame.currentSrc || frame.src)) return null;
  return shapes.get(frame.classList.contains('tframe-img') ? 'taunt' : 'oval') ?? null;
}

export function warmFrameShapes(): void {
  for (const [name, file] of [['oval', minionFrameFile('neutral', undefined, false, 'ring')], ['taunt', tauntFrameFile('neutral', undefined, false)]] as const) {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas'), g = (c.width = WIDTH, c.height = Math.round((WIDTH * img.naturalHeight) / img.naturalWidth), c.getContext('2d', { willReadFrequently: true }));
      if (!g) return;
      g.drawImage(img, 0, 0, c.width, c.height);
      g.getImageData(0, 0, 1, 1); // draw it now, not at its first use
      shapes.set(name, c);
    };
    img.src = publicArt(file);
  }
}
