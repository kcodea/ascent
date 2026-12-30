/**
 * The pictures a painted attack draws (2026-12-30). Painted art only, never redrawn: Oona's own cannon (cut from the King Oona
 * card), and two cells of the banana sheet Oona's card effect already plays. Each hero's portrait picture is copied from the
 * portrait on screen when an attack starts, so any hero and any skin works.
 *
 * Loading is started when an attack starts, during the damage formation; a picture that is not decoded yet is simply skipped.
 */
import type { PictureId } from './paintList';
import bananaUrl from './art/banana.webp?url';
import stakeUrl from './art/banana-stake.webp?url';
import cannonUrl from './art/oona-cannon.webp?url';
import cannonFiredUrl from './art/oona-cannon-fired.webp?url';

const URLS: Partial<Record<PictureId, string>> = { banana: bananaUrl, stake: stakeUrl, cannon: cannonUrl, cannonFired: cannonFiredUrl };
const FACE_PX = 320;

type Source = HTMLImageElement | HTMLCanvasElement;
const sources = new Map<PictureId, { src: Source; stamp: number }>();
let stamps = 0;

const put = (id: PictureId, src: Source): void => { sources.set(id, { src, stamp: ++stamps }); };

/** Start loading these (idempotent). */
export function warmPictures(ids: readonly PictureId[]): void {
  if (typeof document === 'undefined') return;
  for (const id of ids) {
    if (sources.has(id)) continue;
    const url = URLS[id];
    if (!url) { if (id === 'disc' || id === 'shade') { const d = disc(id === 'shade'); if (d) put(id, d); } continue; }
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    put(id, img);
  }
}

function canvas(px: number): { c: HTMLCanvasElement; g: CanvasRenderingContext2D } | null {
  try {
    const c = document.createElement('canvas');
    c.width = px; c.height = px;
    const g = c.getContext('2d');
    return g ? { c, g } : null;
  } catch { return null; }
}

/** A plain solid disc (the hole a portrait is seen through), or a soft one (its shadow; its half-strength edge is at 0.72 of the picture). */
function disc(soft: boolean): HTMLCanvasElement | null {
  const k = canvas(256);
  if (!k) return null;
  k.g.fillStyle = '#fff';
  if (soft) {
    const g = k.g.createRadialGradient(128, 128, 0, 128, 128, 128);
    for (const [at, al] of [[0.44, 1], [0.58, 0.88], [0.72, 0.5], [0.86, 0.12], [0.98, 0]] as const) g.addColorStop(at, `rgba(255,255,255,${al})`);
    k.g.fillStyle = g;
  }
  k.g.beginPath(); k.g.arc(128, 128, 126, 0, Math.PI * 2); k.g.fill();
  return k.c;
}

const faces: { me: string; foe: string } = { me: '', foe: '' };

/** Copy a portrait's own picture (the first loaded image in it). With none, a plain shaded disc stands in. */
export function takeFace(who: 'me' | 'foe', el: HTMLElement | null | undefined): void {
  if (typeof document === 'undefined') return;
  try {
    const img = el?.querySelector('img') ?? null;
    const ready = !!img && img.complete && img.naturalWidth > 0;
    const key = ready ? img.currentSrc || img.src : 'plain';
    if (faces[who] === key && sources.has(who)) return;
    const k = canvas(FACE_PX);
    if (!k) return;
    if (ready) {
      const side = Math.min(img.naturalWidth, img.naturalHeight);
      k.g.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, FACE_PX, FACE_PX);
    } else {
      const g = k.g.createRadialGradient(FACE_PX * 0.38, FACE_PX * 0.32, 8, FACE_PX / 2, FACE_PX / 2, FACE_PX * 0.55);
      g.addColorStop(0, '#d9d6ea'); g.addColorStop(1, '#4b4668');
      k.g.fillStyle = g; k.g.fillRect(0, 0, FACE_PX, FACE_PX);
    }
    faces[who] = key;
    put(who, k.c);
  } catch { /* a picture we may not copy: the attack plays without it */ }
}

/** Changes whenever the picture does. */
export const pictureStamp = (id: PictureId): number => sources.get(id)?.stamp ?? 0;

/** The decoded picture, or null while it is still loading. */
export function pictureSource(id: PictureId): Source | null {
  const s = sources.get(id)?.src;
  if (!s) return null;
  if ('naturalWidth' in s) return s.complete && s.naturalWidth > 0 ? s : null;
  return s;
}
