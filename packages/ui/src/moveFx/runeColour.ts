/** THE COLOUR OF A RUNE'S OR AN ANCIENT'S EFFECT (R-FX-RUNE-LOOKS-01): a rune's comes from its own picture, an Ancient's is set here. */
import type { AncientId } from '@game/sim';
import { runeArt } from '../art';
import type { Colour } from './moveMesh';

export const ANCIENT_COLOUR: Readonly<Record<AncientId, Colour>> = { death: 'teal', fortune: 'gold', war: 'blood', genesis: 'green', time: 'silver', bonds: 'pink' };

const HUES: readonly [Colour, number][] = [['fire', 14], ['gold', 40], ['green', 104], ['teal', 172], ['blue', 212], ['purple', 275], ['pink', 318], ['fire', 374]];
const SIDE = 24;

/** The colour a picture's middle mostly is. `px`: RGBA, `side` by `side`. Its brightest, purest parts count most, and the gold and brown
 *  of the carved stone every rune is cut from counts less; a picture with hardly any colour is silver. */
export function colourOf(px: ArrayLike<number>, side = SIDE): Colour {
  const sum = new Map<Colour, number>();
  let all = 0, n = 0;
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    if (Math.hypot(x - (side - 1) / 2, y - (side - 1) / 2) > 0.37 * side) continue; // the frame round it
    const i = (y * side + x) * 4, r = px[i]!, g = px[i + 1]!, b = px[i + 2]!, hi = Math.max(r, g, b), c = hi - Math.min(r, g, b);
    n++;
    if (c < 24) continue;
    let h = 60 * (hi === r ? ((g - b) / c + 6) % 6 : hi === g ? (b - r) / c + 2 : (r - g) / c + 4);
    const w = (c / hi) * (c / 255) * (h > 12 && h < 58 ? 0.55 : 1);
    if (h < 4) h += 360;
    let best = HUES[0]!;
    for (const q of HUES) if (Math.abs(q[1] - h) < Math.abs(best[1] - h)) best = q;
    sum.set(best[0], (sum.get(best[0]) ?? 0) + w);
    all += w;
  }
  if (n === 0 || all / n < 0.03) return 'silver';
  return [...sum].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
}

const known = new Map<string, Colour>(), asked = new Set<string>();
/** Read a rune's colour off its picture, once, ahead of its first effect. */
export function warmRuneColour(id: string): void {
  if (asked.has(id) || typeof Image === 'undefined') return;
  asked.add(id);
  const src = runeArt(id);
  if (!src) return;
  const img = new Image();
  img.onload = () => {
    try {
      const c = document.createElement('canvas');
      c.width = c.height = SIDE;
      const g = c.getContext('2d', { willReadFrequently: true });
      if (!g) return;
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, 0, 0, SIDE, SIDE);
      known.set(id, colourOf(g.getImageData(0, 0, SIDE, SIDE).data));
    } catch { /* a picture the browser will not let us read keeps gold */ }
  };
  img.src = src;
}
/** The rune's colour. Gold, the runes' own old colour, for none, or until its picture has been read. */
export function runeColour(id: string | null | undefined): Colour {
  if (!id) return 'gold';
  warmRuneColour(id);
  return known.get(id) ?? 'gold';
}
