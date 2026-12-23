/**
 * THEIR BUNDLE OF DYNAMITE: Mike's own picture of it (owner 2026-12-20: "i created a new dynamite image to use instead of the one you
 * cut out"), cropped to the bundle and shrunk to 400 px, with the spark he painted at the fuse taken out because the effect draws a
 * live, burning one there (`giftDraw.ts` `fuse`). The sticks, bands and rope are his, untouched. Here: the picture, its soft shadow
 * on the table, and its white hot copy. Three plain sprites; the shadow and the white copy are painted once from the picture. Where
 * it is at one moment is decided in `giftDraw.ts`; this file only draws it.
 */
import { Container, ImageSource, Sprite, Texture, type Renderer } from 'pixi.js';
import { DYN_ANCHOR, type Dynamite } from './giftDraw';
import dynamiteUrl from './dynamite.webp';

interface Art { body: Texture; shade: Texture; white: Texture; /** How much wider and higher the shadow's picture is. */ padW: number; padH: number }
let art: Art | null = null;
let loading: Promise<Art | null> | null = null;

const PAD = 26, SHADE_W = 220;
function paint(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): Texture {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  if (g) draw(g);
  return Texture.from(c, true);
}
export function loadDynamite(): Promise<Art | null> {
  loading ??= (async () => {
    const img = new Image();
    img.decoding = 'async';
    img.src = dynamiteUrl;
    try { await img.decode(); } catch { loading = null; return null; } // try again on the next play
    const w = SHADE_W, h = Math.round((SHADE_W * img.naturalHeight) / img.naturalWidth), far = 4000;
    const body = new Texture({ source: new ImageSource({ resource: img, autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear', autoGarbageCollect: false }) });
    // The picture itself is drawn off the canvas: only the soft shadow it throws lands on it (no canvas filter: Safari has none).
    const shade = paint(w + PAD * 2, h + PAD * 2, (g) => { g.shadowColor = '#1a0a06'; g.shadowBlur = 16; g.shadowOffsetX = far; g.drawImage(img, PAD - far, PAD, w, h); });
    const white = paint(w, h, (g) => { g.drawImage(img, 0, 0, w, h); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fffdf0'; g.fillRect(0, 0, w, h); });
    art = { body, shade, white, padW: (w + PAD * 2) / w, padH: (h + PAD * 2) / h };
    return art;
  })();
  return loading;
}
/** Send them to the GPU now, so the first throw does not pay for that. */
export function uploadDynamite(renderer: Renderer): void {
  void loadDynamite().then((a) => {
    const system = (renderer as unknown as { texture?: { initSource?: (x: unknown) => void } }).texture;
    try { for (const t of a ? [a.body, a.shade, a.white] : []) system?.initSource?.(t.source); } catch { /* a lost context: the first draw uploads them */ }
  });
}

export class DynamiteSprite {
  readonly box = new Container();
  private readonly shade = new Sprite();
  private readonly body = new Sprite();
  private readonly white = new Sprite();
  constructor() {
    for (const s of [this.body, this.white]) s.anchor.set(DYN_ANCHOR.x, DYN_ANCHOR.y); // turn and land on the bundle's middle
    for (const s of [this.shade, this.body, this.white]) this.box.addChild(s);
    this.box.visible = false;
  }
  draw(d: Dynamite | null): void {
    this.box.visible = d !== null && art !== null;
    if (!d || !art) return;
    if (this.body.texture !== art.body) {
      this.body.texture = art.body; this.shade.texture = art.shade; this.white.texture = art.white;
      this.shade.anchor.set((DYN_ANCHOR.x + (art.padW - 1) / 2) / art.padW, (DYN_ANCHOR.y + (art.padH - 1) / 2) / art.padH); // the same point, in the padded shadow
    }
    const up = 1 + 0.04 * d.lift;
    this.shade.position.set(d.x + 3 + 46 * d.lift, d.y + 5 + 62 * d.lift);
    this.shade.setSize(d.w * up * art.padW, d.h * up * art.padH);
    this.shade.alpha = Math.max(0, 0.5 - 0.2 * d.lift);
    for (const s of [this.body, this.white]) { s.position.set(d.x, d.y); s.setSize(d.w, d.h); }
    this.white.alpha = d.flash;
    this.white.visible = d.flash > 0.004;
    for (const s of [this.shade, this.body, this.white]) s.rotation = d.rot;
  }
  clear(): void { this.box.visible = false; }
  destroy(): void { this.box.destroy({ children: true }); }
}
