/**
 * The pictures King Oona's banana is drawn with, all baked from the approved painted banana and splat. `tumble` is that same banana wrapped
 * round a solid shape and turned end over end in 90 steps; `pulp` is the splat clearing off a card, 8 ms a step, with the Attack and Health
 * left clear. Decoded at boot; a desktop also uploads and keeps them, a phone sends them on first use and lets them go when idle.
 */
import { ImageSource, Rectangle, Texture, type Renderer } from 'pixi.js';
import { LITE_ART } from '../phoneArt';
import auraOval from './art/aura-oval.webp?url';
import auraShield from './art/aura-shield.webp?url';
import bits from './art/bits.webp?url';
import pulp from './art/pulp.webp?url';
import ringOval from './art/ring-oval.webp?url';
import ringShield from './art/ring-shield.webp?url';
import tumble from './art/tumble.webp?url';
import tumbleLite from './art/tumble-lite.webp?url';
import type { Pic } from './lobDraw';

const URLS = { tumble: LITE_ART ? tumbleLite : tumble, pulp, bits, auraOval, auraShield, ringOval, ringShield } as const;
type Sheet = keyof typeof URLS;
const UNDER: readonly Sheet[] = ['bits', 'auraOval', 'auraShield', 'ringOval', 'ringShield'], OVER: readonly Sheet[] = ['tumble', 'pulp', 'bits'];
type Art = Record<Pic, Texture[]>;
let sources: Record<Sheet, ImageSource> | null = null, art: Art | null = null, loading: Promise<void> | null = null;

/** Every picture, or null until they have all been decoded. */
export const lobArt = (): Art | null => art;

const cut = (s: ImageSource, x: number, y: number, w: number, h: number, cols: number, n: number): Texture[] =>
  Array.from({ length: n }, (_, i) => new Texture({ source: s, frame: new Rectangle(x + (i % cols) * w, y + Math.floor(i / cols) * h, w, h) }));

/** Decode them (idempotent). One that does not come leaves the def's older picture playing, and the next boot tries again. */
export function loadLobArt(): Promise<void> {
  return (loading ??= (async () => {
    try {
      const got = await Promise.all((Object.keys(URLS) as Sheet[]).map(async (k): Promise<[Sheet, ImageSource]> => {
        const img = new Image();
        img.decoding = 'async'; img.src = URLS[k];
        await img.decode();
        const mips = k === 'tumble' || k === 'bits'; // the two that are drawn much smaller than they are painted
        return [k, new ImageSource({ resource: img, scaleMode: 'linear', autoGenerateMipmaps: mips, ...(mips ? { mipmapFilter: 'linear' as const } : {}), autoGarbageCollect: LITE_ART })];
      }));
      const s = Object.fromEntries(got) as Record<Sheet, ImageSource>, c = s.tumble.width / 10;
      art = {
        tumble: cut(s.tumble, 0, 0, c, c, 10, 90), pulp: cut(s.pulp, 0, 0, 192, 192, 6, 24),
        aura: [new Texture({ source: s.auraOval }), new Texture({ source: s.auraShield })], ring: [new Texture({ source: s.ringOval }), new Texture({ source: s.ringShield })],
        puff: cut(s.bits, 0, 0, 160, 160, 4, 4), drop: cut(s.bits, 0, 168, 72, 48, 8, 16), splat: cut(s.bits, 700, 0, 256, 256, 1, 1),
        blob: cut(s.bits, 0, 280, 128, 128, 1, 1), glow: cut(s.bits, 140, 280, 128, 128, 1, 1), core: cut(s.bits, 280, 280, 128, 128, 1, 1), spark: cut(s.bits, 420, 280, 160, 32, 1, 1),
      };
      sources = s;
    } catch { loading = null; }
  })());
}

/** Send a canvas its pictures now, one task each, so the first banana does not pay for them inside a frame. Desktop only. */
export async function uploadLobArt(renderer: Renderer, slot: 'over' | 'under'): Promise<void> {
  if (LITE_ART) return;
  await loadLobArt();
  for (const k of slot === 'under' ? UNDER : OVER) {
    if (!sources) return;
    const src = sources[k];
    setTimeout(() => { try { (renderer as unknown as { texture?: { initSource?: (s: unknown) => void } }).texture?.initSource?.(src); } catch { /* a lost context: the first draw sends it */ } }, 0);
  }
}
