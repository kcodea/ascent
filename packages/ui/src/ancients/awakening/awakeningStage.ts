import type { AncientId } from '@game/sim';
import { ancientPanelLayers } from '../../art';
import { crumbTick } from '../../crashLog';
import { LITE_ART } from '../../phoneArt';
import { Engine, type Rgb } from './engine';
import { NAME_ART, NAME_HALF, type NameWord } from './names';
import { AWAKEN_TIMES, CAST, castOrder, drawAwakening, type ShowInput, type ShowPick, type SheetSet } from './show';
import { warmScore } from './awakeningSound';

/**
 * THE AWAKENING'S STAGE: one canvas, built ahead of the moment and given back after it.
 * Building is spread over idle moments (one picture or one word at a time), because the whole set is 18 sheets and six
 * shaders: done at once it is a visible hitch. A phone never builds it (R-ANCIENT-PHONE-MEMORY-01), and a browser without
 * WebGL 2 reports `failed`, so the gate plays its older panels.
 */
type State = 'cold' | 'building' | 'ready' | 'failed';
interface Built { e: Engine; sheets: Record<AncientId, SheetSet>; names: Record<AncientId, NameWord> }

let state: State = 'cold';
let built: Built | null = null;
let engine: Engine | null = null;
let job = 0;
let live: { input: Omit<ShowInput, 'x' | 'y' | 'k'>; hp: { x: number; y: number; w: number }; t0: number; pick: { slot: number; at: number; fadeMs: number } | null; raf: number; ids: readonly AncientId[]; focus: number | null; onLost: () => void } | null = null;
/** The hero power's width on the 1080-tall screen this was tuned on. */
const TUNED_HP = 132;

const idle = (): Promise<void> => new Promise((r) => { if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(() => r(), { timeout: 250 }); else window.setTimeout(r, 30); });

export const awakeningState = (): State => state;

/** Build it, a piece per idle moment. Safe to call again; resolves true once it can play. */
export async function warmAwakening(): Promise<boolean> {
  if (state !== 'cold') return state === 'ready';
  if (LITE_ART) return false;
  const me = ++job;
  try {
    const cv = document.createElement('canvas');
    cv.className = 'anc-awaken-cv';
    const e = engine = new Engine(cv);
    state = 'building';
    cv.addEventListener('webglcontextlost', (ev) => {
      ev.preventDefault();
      if (engine !== e) return; // our own dispose
      crumbTick('ancient canvas lost');
      const l = live;
      stopAwakening(); drop(); state = 'failed';
      l?.onLost();
    });
    warmScore();
    const gone = (): boolean => me !== job;
    void document.fonts?.load?.('700 78px "Cinzel Decorative"', 'Choose an Ancient'); // the title and the words, laid over the canvas
    const sheets = {} as Record<AncientId, SheetSet>, names = {} as Record<AncientId, NameWord>;
    const load = async (url: string): Promise<WebGLTexture> => {
      const img = new Image();
      img.src = url;
      await img.decode();
      const bmp = await createImageBitmap(img, { premultiplyAlpha: 'premultiply' }); // decoded and premultiplied off the main thread
      await idle();
      if (gone()) { bmp.close(); throw new Error('dropped'); }
      const t = e.tex(bmp, false);
      bmp.close();
      return t;
    };
    await idle();
    if (gone()) return false;
    for (const { id } of CAST) {
      const l = ancientPanelLayers(id);
      if (!l?.front) throw new Error(`no layered portrait for ${id}`);
      sheets[id] = { back: await load(l.back), figure: await load(l.figure), front: await load(l.front) };
      await idle();
      if (gone()) return false;
      names[id] = { t: await load(NAME_ART[id]), ...NAME_HALF };
    }
    while (!e.ready()) { await new Promise((r) => window.setTimeout(r, 40)); if (gone()) return false; }
    built = { e, sheets, names };
    // A thumbnail of each part, unseen: the driver finishes its shaders and takes the pictures now, not on the burst.
    e.size(160, 90);
    const input: ShowInput = { sheets, names, offer: [0, 1, 2], x: 348, y: 712, k: 1, main: [1, 0.7, 0.2], light: [1, 0.9, 0.7] };
    for (const t of [1000, AWAKEN_TIMES.burst + 300, AWAKEN_TIMES.stand, AWAKEN_TIMES.pick + 700, AWAKEN_TIMES.done]) { await idle(); if (gone()) return false; drawAwakening(e, input, t); }
    state = 'ready';
    return true;
  } catch (err) {
    if (me === job) { drop(); state = 'failed'; if (import.meta.env?.DEV) console.warn('[ancients] the awakening canvas is off:', err); }
    return false;
  }
}

function drop(): void {
  job++;
  const e = engine;
  engine = null; built = null;
  e?.dispose();
}
/** Give everything back (it holds about 150 MB of graphics memory). It can be built again for the next awakening. */
export function dropAwakening(): void {
  stopAwakening();
  drop();
  if (state !== 'failed') state = 'cold';
}

/** Detail steps: a machine that cannot keep up draws fewer pixels, never fewer frames. */
const SCALES = [1, 0.8, 0.62, 0.5] as const;
const MAX_PIXELS = 1920 * 1200;
let detail = 0;

export interface PlayOptions { host: HTMLElement; offer: readonly AncientId[]; hp: { x: number; y: number; w: number }; main: Rgb; light: Rgb; from?: number; onLost: () => void }

/** Start the clock. `host` holds the canvas; `hp` is the hero power's centre and width in SCREEN px. */
export function playAwakening(o: PlayOptions): void {
  if (!built) return;
  stopAwakening();
  const { e, sheets, names } = built, cv = e.cv, ids = castOrder(o.offer);
  o.host.appendChild(cv);
  const me = live = { input: { sheets, names, offer: ids.map((id) => CAST.findIndex((m) => m.id === id)), main: o.main, light: o.light }, hp: o.hp, t0: performance.now() - (o.from ?? 0), pick: null as { slot: number; at: number; fadeMs: number } | null, raf: 0, ids, focus: null as number | null, onLost: o.onLost }, ease = ids.map(() => 0);
  let box = { left: 0, top: 0, width: 0, height: 0 };
  const fit = (): void => {
    const r = cv.getBoundingClientRect();
    if (r.width < 2) return;
    box = r;
    const px = r.width * r.height * window.devicePixelRatio ** 2, k = window.devicePixelRatio * Math.min(1, Math.sqrt(MAX_PIXELS / px)) * SCALES[detail]!;
    e.size(Math.max(2, Math.round(r.width * k)), Math.max(2, Math.round(r.height * k)));
  };
  fit();
  const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null;
  watch?.observe(cv);
  let last = 0, slow = 0;
  const frame = (): void => {
    if (live !== me) { watch?.disconnect(); return; }
    me.raf = requestAnimationFrame(frame);
    const now = performance.now(), t = now - me.t0, gap = now - last;
    if (box.width < 2 || document.body.classList.contains('ancpeek')) { last = now; return; } // peeked away: nothing to draw
    // The open choice only breathes: 60 a second is plenty, and the wait for a pick can be long.
    if (gap < (t > AWAKEN_TIMES.done + 400 && !me.pick ? 15 : 6)) return;
    if (last && gap < 400) { slow = Math.max(0, slow + (gap > 24 ? 1 : -0.5)); if (slow > 7 && detail < SCALES.length - 1) { detail++; slow = 0; fit(); } }
    ease.forEach((v, i) => { ease[i] = v + ((i === me.focus ? 1 : 0) - v) * (1 - Math.exp(-Math.min(gap, 100) / FOCUS_MS)); });
    last = now;
    const x = 960 + ((me.hp.x - box.left) / box.width - 0.5) * 2 * e.hw, y = (me.hp.y - box.top) / box.height * 1080, k = me.hp.w / box.height * 1080 / TUNED_HP;
    const pick: ShowPick | null = me.pick && { slot: me.pick.slot, ms: now - me.pick.at, fadeMs: me.pick.fadeMs };
    drawAwakening(e, { ...me.input, focus: ease, x, y, k: Math.min(1.4, Math.max(0.6, k)) }, t, pick);
  };
  frame();
}

/** How quickly the light follows the pointer. */
const FOCUS_MS = 90;
/** The pointer (or keyboard) is on this Ancient, or on none: its backlight comes up and the others darken. */
export function focusInAwakening(id: AncientId | null): void { if (live && !live.pick) live.focus = id && live.ids.indexOf(id); }
/** The player chose this Ancient: it floods with light and the world fades back to the Shop. */
export function pickInAwakening(id: AncientId, fadeMs: number): void { if (live && !live.pick) { const slot = live.focus = live.ids.indexOf(id); live.pick = { slot, at: performance.now(), fadeMs }; } }

export function stopAwakening(): void {
  if (!live) return;
  cancelAnimationFrame(live.raf);
  live = null;
  engine?.cv.remove();
}

if (import.meta.env?.DEV && typeof window !== 'undefined') (window as unknown as { __awakening?: unknown }).__awakening = { state: awakeningState, warm: warmAwakening };
