/**
 * THE LIGHT ON THE THING ITSELF (R-FX-BOARD-LOOKS-01): a button or a card goes white hot, then cools through the effect's colour. It is
 * its own shape in flat light laid over it. A button is part of the page, so its light is two still pictures over it whose opacity alone
 * changes; a card's is one picture on the effects canvas, with its Attack and Health cut out so the numbers stay readable.
 */
import { Sprite, Texture } from 'pixi.js';
import { pixiFx } from '../pixiFx';
import { cardCentre, frameBox, paintCard } from '../shardStream/cardCut';
import { CARD_W, PIC_H, PIC_W, PIC_X, PIC_Y } from '../shardStream/shardDraw';
import { frameShape } from '../shopStir/frameShape';
import { frameSrc } from '../tribeBuff/frameShape';
import type { Light } from './moves';
import { type Colour, cssAt } from './moveMesh';

const WIDEST = 320;
const KEEP = 12;
const flats = new Map<string, HTMLCanvasElement>();

/** An image's own shape in one flat colour. Painted once per picture and colour. */
export function flatOf(img: HTMLImageElement, colour: string): HTMLCanvasElement | null {
  if (!img.complete || !(img.naturalWidth > 0)) return null;
  const key = `${img.currentSrc || img.src}|${colour}`, had = flats.get(key);
  if (had) return had;
  const c = document.createElement('canvas'), w = Math.min(WIDEST, img.naturalWidth);
  c.width = w; c.height = Math.max(1, Math.round((w * img.naturalHeight) / img.naturalWidth));
  const g = c.getContext('2d');
  if (!g) return null;
  g.drawImage(img, 0, 0, c.width, c.height);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = colour;
  g.fillRect(0, 0, c.width, c.height);
  flats.set(key, c);
  return c;
}

export interface LightOn { set(l: Light, x: number, y: number, k: number, a: number): void; end(): void }

/** Light over a picture on the page. `img` keeps its place; the light lies exactly over it. */
export function lightPicture(img: HTMLImageElement, colour: Colour): LightOn | null {
  const st = getComputedStyle(img), as = [['border-radius', st.borderRadius], ['transform', st.transform], ['transform-origin', st.transformOrigin]].map(([k, v]) => (v && v !== 'none' ? `${k}:${v};` : '')).join('');
  const layers = ['#ffffff', cssAt(colour, 0.62)].map((c) => {
    const flat = flatOf(img, c);
    if (!flat) return null;
    const copy = document.createElement('canvas');
    copy.width = flat.width; copy.height = flat.height;
    copy.getContext('2d')?.drawImage(flat, 0, 0);
    copy.setAttribute('aria-hidden', 'true');
    // Its place comes from the picture's own layout box, so nothing here is measured.
    copy.style.cssText = `position:absolute;left:${img.offsetLeft}px;top:${img.offsetTop}px;width:${img.offsetWidth}px;height:${img.offsetHeight}px;object-fit:contain;pointer-events:none;opacity:0;z-index:4;will-change:opacity;${as}`;
    return copy;
  });
  const [white, tint] = layers;
  if (!white || !tint || !img.parentElement) return null;
  img.parentElement.append(tint, white);
  return {
    set(l) {
      const hot = Math.max(0, Math.min(1, (l.heat - 0.55) / 0.45));
      white.style.opacity = (l.a * hot).toFixed(3);
      tint.style.opacity = (l.a * (1 - hot * 0.6)).toFixed(3);
    },
    end() { white.remove(); tint.remove(); },
  };
}

/** One light over every picture a thing is made of (an Ancient's half of the hero power is a second one). */
export function lightPictures(imgs: Iterable<HTMLImageElement>, colour: Colour): LightOn | null {
  const on = [...imgs].flatMap((img) => lightPicture(img, colour) ?? []);
  if (on.length < 2) return on[0] ?? null;
  return { set: (...a) => { for (const l of on) l.set(...a); }, end: () => { for (const l of on) l.end(); } };
}

const outlines = new Map<string, Texture>();
/** A card's outline in flat white, without its numbers. One per frame shape, kept. */
function outlineOf(card: Element): Texture | null {
  const key = `${frameSrc(card)}|${card.querySelectorAll('.badge.atk, .badge.hp').length}`, had = outlines.get(key);
  if (had) return had;
  const c = paintCard(card, true, undefined, frameShape(card)), g = c?.getContext('2d');
  if (!c || !g) return null;
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, c.width, c.height);
  const t = Texture.from(c, true);
  // Forget the oldest past the limit. It is not freed at once: a play may still be showing it.
  if (outlines.size >= KEEP) { const [k, old] = outlines.entries().next().value!; outlines.delete(k); setTimeout(() => old.destroy(true), 5000); }
  outlines.set(key, t);
  try { (pixiFx.renderer as unknown as { texture?: { initSource?: (s: unknown) => void } } | null)?.texture?.initSource?.(t.source); } catch { /* the first draw sends it */ }
  return t;
}
const num = (css: string): number => css.slice(4, -1).split(',').reduce((n, v) => n * 256 + Number(v), 0);

/** Light over a card, drawn into `box` (screen px). */
export function lightCard(card: Element, colour: Colour, add: (s: Sprite) => void): LightOn | null {
  const t = outlineOf(card);
  if (!t) return null;
  const s = new Sprite(t);
  s.anchor.set(0.5); s.visible = false;
  add(s);
  return {
    set(l, x, y, k, a) {
      s.visible = l.a * a > 0.004;
      if (!s.visible) return;
      s.position.set(x + PIC_X * k, y + PIC_Y * k);
      s.width = PIC_W * k; s.height = PIC_H * k;
      s.alpha = l.a * a; s.tint = num(cssAt(colour, l.heat));
    },
    end() { s.destroy(); },
  };
}

/** Where a card is and how big, next to the sketch's (its frame `CARD_W` wide). */
export function placeOf(card: Element): { x: number; y: number; k: number } | null {
  const f = frameBox(card);
  return f ? { ...cardCentre(f), k: f.w / CARD_W } : null;
}
