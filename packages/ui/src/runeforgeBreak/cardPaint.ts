import type { Colour } from '../moveFx/moveMesh';
import { colourOf } from '../moveFx/runeColour';
import type { Face } from './scene';

/**
 * A LIVE RUNE CARD, PAINTED INTO A PICTURE. The forge's real `RuneCard`s stay in the page (they take the press, the hover, the focus
 * and the screen reader), unseen; the scene draws this copy of each one, which can glow white hot, tilt and turn to light. It is
 * read off the laid-out card (every word at its own place, in its own computed font and colour), so whatever the card says the
 * picture says too: live text, prices, "Not enough Gold", the duplication note, and the phone's own larger layout.
 */
const M: readonly [number, number] = [10, 46]; // room round the card for the coin that overhangs its top edge
const css = (e: Element, p?: string): CSSStyleDeclaration => getComputedStyle(e, p);
const px = (v: string): number => Number.parseFloat(v) || 0;
type C2 = CanvasRenderingContext2D;
const canvas = (w: number, h: number): [HTMLCanvasElement, C2] => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return [c, c.getContext('2d')!]; };

/** The scene's HDR light for each of the game's rune colours (moveFx/runeColour.ts). */
const LIGHT: Readonly<Partial<Record<Colour, string>>> = { fire: 'ff7a30', gold: 'ffc447', green: '5fe06a', teal: '35d8b8', blue: '4aa8ff', purple: 'b06aff', pink: 'ff5ab4', silver: 'cfd8e8' };
const lights = new Map<string, readonly number[]>();
/** The rune's own light, off its painting. */
function runeLight(id: string, img: ImageBitmap | null): readonly number[] {
  const seen = lights.get(id);
  if (seen) return seen;
  let c: Colour = 'gold';
  if (img) {
    const small = document.createElement('canvas');
    small.width = small.height = 24;
    const g = small.getContext('2d', { willReadFrequently: true })!; // reading a GPU canvas back stalls the page for 60 ms
    g.drawImage(img, 0, 0, 24, 24);
    c = colourOf(g.getImageData(0, 0, 24, 24).data);
  }
  const hex = LIGHT[c] ?? LIGHT.gold!, out = [0, 2, 4].map((k) => Math.pow(parseInt(hex.slice(k, k + 2), 16) / 255, 1.3) * 2.4);
  if (img) lights.set(id, out);
  return out;
}

/** Every word at the place the page put it. */
function words(g: C2, el: Element, ox: number, oy: number, k: number): void {
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), range = document.createRange();
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const t = n.textContent ?? '', st = css(n.parentElement!);
    if (!t.trim() || st.visibility === 'hidden') continue;
    g.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
    g.fillStyle = st.color; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    if ('letterSpacing' in g) (g as C2 & { letterSpacing: string }).letterSpacing = st.letterSpacing === 'normal' ? '0px' : st.letterSpacing;
    const asc = g.measureText('Hg').fontBoundingBoxAscent, up = st.textTransform === 'uppercase';
    const put = (a: number, b: number): void => {
      range.setStart(n!, a); range.setEnd(n!, b);
      const rs = range.getClientRects();
      if (rs.length > 1 && b - a > 1) { for (let i = a; i < b; i++) put(i, i + 1); return; } // a word broken over two lines
      const r = rs[0];
      if (r) g.fillText(up ? t.slice(a, b).toUpperCase() : t.slice(a, b), (r.left - ox) / k, (r.top - oy) / k + asc);
    };
    for (const m of t.matchAll(/\S+/g)) put(m.index, m.index + m[0].length);
  }
}

/** The card's painting, decoded and sized off the main thread. Undefined while the page is still loading it, null when it has none. */
export async function artOf(el: HTMLElement): Promise<ImageBitmap | null | undefined> {
  const img = el.querySelector<HTMLImageElement>('.rh-art');
  if (!img) return null;
  if (!(img.complete && img.naturalWidth)) return undefined;
  const n = Math.min(img.naturalWidth, img.naturalHeight), k = Math.min(1, 512 / n);
  return createImageBitmap(img, { resizeWidth: Math.round(img.naturalWidth * k), resizeHeight: Math.round(img.naturalHeight * k), resizeQuality: 'high' });
}
export interface Painted { face: Omit<Face, 'key' | 'art'>; card: HTMLCanvasElement; round: HTMLCanvasElement | null }
/**
 * Paint `el` (a laid-out `.runecard`). `unit` = scene units per CSS px of the card on screen, `res` = picture px per CSS px of the
 * card's own layout. `art` = its painting (`artOf`). Null when the card is not laid out.
 */
export function paintCard(el: HTMLElement, id: string, unit: number, res: number, can: boolean, art: ImageBitmap | null): Painted | null {
  const box = el.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
  if (!w || !h || !box.width) return null;
  const k = box.width / w, st = css(el), hero = el.querySelector<HTMLElement>('.runecard-hero'), aw = hero?.offsetWidth ?? w, ah = hero?.offsetHeight ?? w;
  const mid = st.getPropertyValue('--ui-plate-mid').trim() || '#21173a', bot = st.getPropertyValue('--ui-plate-bot').trim() || '#170f29';
  const [c, g] = canvas((w + 2 * M[0]) * res, (h + 2 * M[1]) * res);
  g.scale(res, res); g.translate(M[0], M[1]);
  const plate = (): void => { g.beginPath(); g.roundRect(0, 0, w, h, 18); };
  g.save(); plate(); g.clip();
  // the body: solid down to the art's end, then a gentle fall
  g.fillStyle = mid; g.fillRect(0, 0, w, h);
  { const a = g.createLinearGradient(0, ah, 0, h); a.addColorStop(0, 'rgba(0,0,0,0)'); a.addColorStop(1, bot); g.fillStyle = a; g.fillRect(0, ah, w, h - ah); }
  if (el.classList.contains('runecard-epic')) { g.fillStyle = 'rgba(106,58,168,0.12)'; g.fillRect(0, 0, w, h); }
  if (art) {
    const x0 = (w - aw) / 2, iw = art.width, ih = art.height;
    const cover = (q: C2, x: number, y: number, dw: number, dh: number): void => { const s = Math.max(dw / iw, dh / ih), sw = dw / s, sh = dh / s; q.drawImage(art, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, dw, dh); };
    const faded = (stops: readonly (readonly [number, number])[], draw: (q: C2) => void): void => {
      const [f, q] = canvas(aw * res, ah * res);
      q.imageSmoothingQuality = 'high'; draw(q);
      q.globalCompositeOperation = 'destination-in';
      const a = q.createLinearGradient(0, 0, 0, f.height);
      for (const [at, al] of stops) a.addColorStop(at, `rgba(0,0,0,${al})`);
      q.fillStyle = a; q.fillRect(0, 0, f.width, f.height); g.drawImage(f, x0, 0, aw, ah);
    };
    const F = (px(st.getPropertyValue('--rfl-fade-start')) || 84) / 100, at = (v: number): number => F + (1 - F) * v;
    // the soft copy behind the dissolve: the art shrunk to a few px and drawn back up
    faded([[F - 0.08, 0], [at(0.2), 0.6], [at(0.47), 0.64], [at(0.8), 0.28], [1, 0]], (q) => { const [s, b] = canvas(14, 14); cover(b, 0, 0, 14, 14); q.imageSmoothingEnabled = true; q.drawImage(s, 0, 0, aw * res, ah * res); });
    faded([[0, 1], [F, 1], [at(0.27), 0.78], [at(0.53), 0.45], [at(0.8), 0.16], [1, 0]], (q) => cover(q, 0, 0, aw * res, ah * res));
    const wash = g.createLinearGradient(0, 0, 0, ah);
    g.globalAlpha = 1;
    for (const [p, al] of [[F - 0.3, 0], [F - 0.08, 0.3], [at(0.4), 0.7], [1, 1]] as const) wash.addColorStop(p, `rgba(33,23,58,${al})`);
    g.fillStyle = wash; g.fillRect(0, 0, w, ah);
  }
  g.restore();
  // the one thin gold rim, and the faint ring inside it
  { const a = g.createLinearGradient(0, 0, 0, h); for (const [p, col] of [[0, '#ffe9b0'], [0.30, '#c8953f'], [0.56, '#7a571f'], [0.80, '#c8953f'], [1, '#e8c27a']] as const) a.addColorStop(p, col); g.lineWidth = 1.9; g.strokeStyle = a; g.beginPath(); g.roundRect(0.95, 0.95, w - 1.9, h - 1.9, 17); g.stroke(); }
  g.lineWidth = 1; g.strokeStyle = 'rgba(255,228,170,0.12)'; g.beginPath(); g.roundRect(2.6, 2.6, w - 5.2, h - 5.2, 15); g.stroke();
  // the divider in the rune's accent
  const div = el.querySelector<HTMLElement>('.runecard-divider');
  if (div) {
    const r = div.getBoundingClientRect(), x = (r.left - box.left) / k, y = (r.top - box.top) / k + r.height / k / 2, dw = r.width / k;
    const accent = css(div, '::before').backgroundImage.match(/(?:rgb|color|oklab)\([^()]*\)/g)?.[1] ?? '#e8c27a';
    g.save(); g.globalAlpha = 0.9;
    const a = g.createLinearGradient(x, 0, x + dw, 0); a.addColorStop(0, 'rgba(0,0,0,0)'); a.addColorStop(0.3, accent); a.addColorStop(0.7, accent); a.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = a; g.fillRect(x, y - 0.5, dw, 1); g.restore();
    g.save(); g.translate(x + dw / 2, y); g.rotate(Math.PI / 4); g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(-5, -5, 10, 10); g.fillStyle = '#d9a94f'; g.fillRect(-3, -3, 6, 6); g.restore();
  }
  const shaded = (sel: string, blur: number, dy: number): void => {
    const e = el.querySelector(sel);
    if (!e) return;
    g.save(); g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = blur * res; g.shadowOffsetY = dy * res; words(g, e, box.left, box.top, k); g.restore();
  };
  shaded('.runecard-name', 6, 2); shaded('.runecard-txt', 1, 1);
  const note = el.querySelector<HTMLElement>('.runecard-nostack');
  if (note) {
    const r = note.getBoundingClientRect();
    g.fillStyle = 'rgba(0,0,0,0.4)'; g.strokeStyle = 'rgba(255,255,255,0.22)'; g.lineWidth = 1; g.beginPath(); g.roundRect((r.left - box.left) / k, (r.top - box.top) / k, r.width / k, r.height / k, 99); g.fill(); g.stroke();
    words(g, note, box.left, box.top, k);
  }
  // the coin on its top edge
  const coin = el.querySelector<HTMLElement>('.runecard-cost');
  let at: Face['coin'] = [0, 0, 0];
  if (coin) {
    const r = coin.getBoundingClientRect(), x = (r.left - box.left + r.width / 2) / k, y = (r.top - box.top + r.height / 2) / k, R = r.width / k / 2, off = coin.classList.contains('discounted');
    at = [x / w, y / h, R / w];
    const a = g.createRadialGradient(x - R * 0.24, y - R * 0.4, 0, x - R * 0.24, y - R * 0.4, R * 1.5);
    for (const [p, col] of (off ? [[0, '#8fe3a4'], [0.58, '#3ea45c'], [1, '#1f6b38']] : [[0, '#ffe293'], [0.58, '#eab63f'], [1, '#b9821f']]) as [number, string][]) a.addColorStop(p, col);
    g.save(); g.shadowColor = 'rgba(0,0,0,0.5)'; g.shadowBlur = 7 * res; g.shadowOffsetY = 3 * res; g.fillStyle = off ? '#112233' : '#7a571f'; g.beginPath(); g.arc(x, y, R, 0, 7); g.fill(); g.restore();
    g.fillStyle = a; g.beginPath(); g.arc(x, y, R - 2.6, 0, 7); g.fill();
    const num = coin.querySelector('.costn') ?? coin, ns = css(num);
    g.font = `900 ${(R * 2 * 0.5).toFixed(1)}px ${ns.fontFamily}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = ns.color; g.fillText(num.textContent ?? '', x, y + R * 0.05);
  }
  if (!can) { g.save(); g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(14,9,26,0.5)'; g.fillRect(-M[0], -M[1], w + 2 * M[0], h + 2 * M[1]); g.restore(); }
  const lock = el.querySelector('.runecard-lock');
  if (lock) words(g, lock, box.left, box.top, k);
  let round: HTMLCanvasElement | null = null;
  if (art) { const [q, z] = canvas(160, 160); z.imageSmoothingQuality = 'high'; const s = 160 * 1.39; z.drawImage(art, 80 - s / 2, 80 - s / 2, s, s); round = q; }
  return { face: { rgb: runeLight(id, art), w: box.width * unit, h: box.height * unit, rcy: Math.min(0.5, ah / 2 / h), mg: [M[0] / w, M[1] / h], coin: at, can }, card: c, round };
}
