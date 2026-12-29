/**
 * A PICTURE DRAWN AGAIN BETWEEN THE LIGHT BEHIND IT AND THE LIGHT IN FRONT (R-FX-HAND-LOOKS-01). A full screen such as the post-game rank
 * hides the table's canvas, so everything is drawn on the one above it, which would put a glow meant for behind a medal on its face. The
 * medal is drawn there too, exactly over itself, wearing whatever the page's own script gives it (a swap, a fade), and the effect's light.
 */
import { Sprite, Texture } from 'pixi.js';
import { flatOf } from './lights';
import { type Colour, cssNumber } from './moveMesh';
import type { Light, Pose } from './moves';

interface Face { holder: HTMLElement; pic: Sprite; lit: Sprite | null; own: Texture; flat: Texture | null; x: number; y: number; w: number; px: number }
export interface Faces { /** False once the page has taken them away. */ set(p: Pose, l: Light, k: number, colour: Colour): boolean; end(): void }

/** What a script has written on an element itself (GSAP does): read off its own style, so nothing is laid out. */
function worn(el: HTMLElement): { x: number; y: number; s: number; a: number } {
  const t = el.style.transform, m = t && t !== 'none' ? new DOMMatrixReadOnly(t) : null, a = el.style.opacity;
  return { x: m?.e ?? 0, y: m?.f ?? 0, s: m ? Math.hypot(m.a, m.b) : 1, a: a === '' ? NaN : Number(a) };
}

/** Every `find` in `box` that holds a picture, in the order the page paints them. Called once, before the effect moves anything. */
export function facesIn(box: Element, find: string, add: (s: Sprite) => void): Faces {
  const faces: Face[] = [];
  for (const holder of box.querySelectorAll<HTMLElement>(find)) {
    const img = holder.querySelector('img');
    if (!img?.complete || !(img.naturalWidth > 0)) continue;
    const r = img.getBoundingClientRect(), o = worn(holder), px = r.width / o.s / (img.offsetWidth || r.width);
    const own = Texture.from(img, true), white = flatOf(img, '#ffffff'), flat = white ? Texture.from(white, true) : null;
    const sprite = (t: Texture): Sprite => { const s = new Sprite(t); s.anchor.set(0.5); add(s); return s; };
    faces.push({ holder, pic: sprite(own), lit: flat ? sprite(flat) : null, own, flat, x: r.left + r.width / 2 - o.x * px, y: r.top + r.height / 2 - o.y * px, w: r.width / o.s, px });
  }
  return {
    set(p, l, k, colour) {
      for (const f of faces) {
        if (!f.holder.isConnected) return false;
        const o = worn(f.holder), w = f.w * o.s * p.s, h = (w * f.own.height) / f.own.width;
        const a = (Number.isNaN(o.a) ? (f === faces[0] ? 1 : 0) : o.a) * p.a;
        for (const s of f.lit ? [f.pic, f.lit] : [f.pic]) {
          s.position.set(f.x + o.x * f.px + p.x * k, f.y + o.y * f.px + p.y * k);
          s.rotation = p.r; s.width = w; s.height = h;
        }
        f.pic.alpha = a;
        if (f.lit) { f.lit.alpha = l.a * a; f.lit.tint = cssNumber(colour, l.heat); }
      }
      return true;
    },
    end() { for (const f of faces) { f.pic.destroy(); f.lit?.destroy(); f.own.destroy(true); f.flat?.destroy(true); } },
  };
}
