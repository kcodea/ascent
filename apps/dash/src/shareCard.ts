// The shareable insight card: the same card on the page (HTML) and as a PNG (drawn on a canvas, client side, no
// library and no external host, so it fits the page's CSP: every image is same-origin, the font is the page's Outfit).
// Owner 2026-11-28: "fun insights that are shareable, similar to time played". 1200 x 630, the size chat apps preview.
import { esc } from './format';
import type { Insight } from './fun';

/** Where a card's art lives: `fun:<token>` -> /art/fun/<token>.webp, `minion:<id>` -> the synced minion art. */
export type ArtUrl = (art: string | null) => string | null;

/** The card on the page. Its Save image and Copy buttons carry the insight's id (the page keeps the insights by id). */
export function cardHtml(ins: Insight, artUrl: ArtUrl, size: 'lg' | 'md' | 'sm' = 'md'): string {
  const url = artUrl(ins.art);
  const minion = ins.art?.startsWith('minion:');
  return `<article class="fx-card fx-${size}${minion ? ' is-minion' : ''}" data-share="${esc(ins.id)}">
    <div class="fx-art">${url ? `<img src="${esc(url)}" alt="" width="128" height="128" loading="lazy" decoding="async" />` : ''}</div>
    <div class="fx-body">
      <span class="fx-eyebrow">${esc(ins.eyebrow)}</span>
      <span class="fx-big">${esc(ins.big)}</span>
      <span class="fx-line">${esc(ins.line)}</span>
      ${ins.sub ? `<span class="fx-sub">${esc(ins.sub)}</span>` : ''}
    </div>
    <div class="fx-acts">
      <button type="button" class="fx-btn" data-act="save" aria-label="Save as image: ${esc(ins.line)}">Save image</button>
      <button type="button" class="fx-btn" data-act="copy" aria-label="Copy the text: ${esc(ins.line)}">Copy</button>
    </div>
  </article>`;
}

// ── The PNG ────────────────────────────────────────────────────────────────────────────────────────────────
const W = 1200;
const H = 630;
const NAVY = '#0d1a36';
const GOLD_HI = '#fff1b8';
const GOLD = '#f6cf5a';
const GOLD_DEEP = '#a8741a';
const TEXT = '#fff6ea';
const MUTED = '#aebddb';
const TITLE = '#ffd98a';
const FONT = "'Outfit', sans-serif";

function load(src: string | null): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => resolve(im);
    im.onerror = () => resolve(null);
    im.src = src;
  });
}

/** The cut-corner plate of the game's rail (the --ph-clip polygon). */
function cutPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, cut: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w - cut, y);
  ctx.lineTo(x + w, y + cut);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + cut, y + h);
  ctx.lineTo(x, y + h - cut);
  ctx.closePath();
}

function cover(ctx: CanvasRenderingContext2D, im: HTMLImageElement, x: number, y: number, w: number, h: number): void {
  const k = Math.max(w / im.naturalWidth, h / im.naturalHeight);
  const sw = w / k, sh = h / k;
  ctx.drawImage(im, (im.naturalWidth - sw) / 2, (im.naturalHeight - sh) / 2, sw, sh, x, y, w, h);
}
function contain(ctx: CanvasRenderingContext2D, im: HTMLImageElement, x: number, y: number, w: number, h: number): void {
  const k = Math.min(w / im.naturalWidth, h / im.naturalHeight);
  const dw = im.naturalWidth * k, dh = im.naturalHeight * k;
  ctx.drawImage(im, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

/** Largest font size (<= max) at which `text` fits `width`. */
function fit(ctx: CanvasRenderingContext2D, text: string, weight: number, max: number, width: number): number {
  let size = max;
  for (; size > 24; size -= 4) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    if (ctx.measureText(text).width <= width) break;
  }
  return size;
}
/** Up to `lines` lines of `text` in `width` (the last one ends in an ellipsis when it does not fit). */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, lines: number): string[] {
  const words = text.split(/\s+/);
  const out: string[] = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width <= width || !cur) cur = next;
    else { out.push(cur); cur = w; }
  }
  if (cur) out.push(cur);
  if (out.length > lines) {
    const kept = out.slice(0, lines);
    let last = kept[lines - 1]!;
    while (last && ctx.measureText(`${last}...`).width > width) last = last.slice(0, -1);
    kept[lines - 1] = `${last.trimEnd()}...`;
    return kept;
  }
  return out;
}
const spaced = (ctx: CanvasRenderingContext2D, em: number, size: number): void => {
  if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${(em * size).toFixed(1)}px`;
};

/** Draw the card. `chrome` = the page's own art (backdrop, the ASCENT mark). */
export async function drawCard(ins: Insight, artUrl: ArtUrl, chrome: { backdrop?: string; mark?: string }): Promise<HTMLCanvasElement> {
  try {
    await Promise.all([document.fonts.load(`900 120px ${FONT}`), document.fonts.load(`800 28px ${FONT}`), document.fonts.load(`600 36px ${FONT}`)]);
  } catch { /* the fallback face still draws */ }
  const [art, bd, mark] = await Promise.all([load(artUrl(ins.art)), load(chrome.backdrop ?? null), load(chrome.mark ?? null)]);
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  if (!ctx) return cv;

  // the menus' backdrop under the navy veil
  ctx.fillStyle = '#0a1730';
  ctx.fillRect(0, 0, W, H);
  if (bd) { ctx.globalAlpha = 0.55; cover(ctx, bd, 0, 0, W, H); ctx.globalAlpha = 1; }
  const veil = ctx.createLinearGradient(0, 0, W, 0);
  veil.addColorStop(0, 'rgba(6, 12, 28, 0.78)');
  veil.addColorStop(0.45, 'rgba(6, 12, 28, 0.9)');
  veil.addColorStop(1, 'rgba(6, 12, 28, 0.94)');
  ctx.fillStyle = veil;
  ctx.fillRect(0, 0, W, H);

  // the plate: navy, cut corners, a gold edge
  const pad = 28;
  cutPath(ctx, pad, pad, W - pad * 2, H - pad * 2, 40);
  const plate = ctx.createLinearGradient(0, pad, 0, H - pad);
  plate.addColorStop(0, 'rgba(30, 50, 96, 0.72)');
  plate.addColorStop(1, 'rgba(10, 20, 44, 0.86)');
  ctx.fillStyle = plate;
  ctx.fill();
  const edge = ctx.createLinearGradient(0, pad, 0, H - pad);
  edge.addColorStop(0, GOLD_HI);
  edge.addColorStop(0.45, GOLD);
  edge.addColorStop(1, GOLD_DEEP);
  ctx.strokeStyle = edge;
  ctx.lineWidth = 4;
  ctx.stroke();

  // the art: a minion's card art in a gilded square, or a gold token on a soft glow
  const ax = 86, ay = 150, as = 300;
  const minion = ins.art?.startsWith('minion:');
  if (art) {
    if (minion) {
      ctx.save();
      cutPath(ctx, ax, ay, as, as, 24);
      ctx.clip();
      cover(ctx, art, ax, ay, as, as);
      ctx.restore();
      cutPath(ctx, ax, ay, as, as, 24);
      ctx.strokeStyle = edge;
      ctx.lineWidth = 5;
      ctx.stroke();
    } else {
      const glow = ctx.createRadialGradient(ax + as / 2, ay + as / 2, 10, ax + as / 2, ay + as / 2, as * 0.62);
      glow.addColorStop(0, 'rgba(246, 207, 90, 0.28)');
      glow.addColorStop(1, 'rgba(246, 207, 90, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(ax - 40, ay - 40, as + 80, as + 80);
      contain(ctx, art, ax + 14, ay + 14, as - 28, as - 28);
    }
  }

  // the words
  const tx = art ? 450 : 96;
  const tw = W - tx - 90;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = TITLE;
  ctx.font = `800 24px ${FONT}`;
  spaced(ctx, 0.18, 24);
  ctx.fillText(wrap(ctx, (ins.png ?? ins.eyebrow).toUpperCase(), tw, 1)[0] ?? '', tx, 168);
  spaced(ctx, 0, 0);

  const bigSize = fit(ctx, ins.big, 900, 150, tw);
  ctx.font = `900 ${bigSize}px ${FONT}`;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 3;
  ctx.fillStyle = '#ffffff';
  const bigY = 168 + 24 + bigSize * 0.9;
  ctx.fillText(ins.big, tx, bigY);
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1;

  ctx.font = `700 40px ${FONT}`;
  ctx.fillStyle = TEXT;
  let y = bigY + 58;
  for (const l of wrap(ctx, ins.line, tw, 2)) { ctx.fillText(l, tx, y); y += 48; }
  if (ins.sub) {
    ctx.font = `500 28px ${FONT}`;
    ctx.fillStyle = MUTED;
    for (const l of wrap(ctx, ins.sub, tw, 2)) { ctx.fillText(l, tx, y + 4); y += 36; }
  }
  ctx.shadowColor = 'transparent';

  // the brand: the ASCENT mark and name, bottom right inside the plate
  ctx.font = `900 30px ${FONT}`;
  spaced(ctx, 0.2, 30);
  const brand = 'ASCENT';
  const bw = ctx.measureText(brand).width;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(brand, W - pad - 48 - bw, H - pad - 34);
  spaced(ctx, 0, 0);
  if (mark) ctx.drawImage(mark, W - pad - 48 - bw - 60, H - pad - 76, 50, 50);
  return cv;
}

export function canvasBlob(cv: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => cv.toBlob((b) => resolve(b), 'image/png'));
}

/** Save the card as a PNG (a same-origin blob link, clicked: the browser's own download). */
export async function saveCard(ins: Insight, artUrl: ArtUrl, chrome: { backdrop?: string; mark?: string }): Promise<boolean> {
  const blob = await canvasBlob(await drawCard(ins, artUrl, chrome));
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${ins.file}.png`;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
  return true;
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
