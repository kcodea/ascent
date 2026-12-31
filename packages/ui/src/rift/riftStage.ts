import { LITE_ART } from '../phoneArt';
import { onStageChange, pageScale, rectToStage, stageScale } from '../stage';
import { turnClock } from '../turnClock';
import { drawOver, drawUnder } from './riftDraw';
import { RiftEngine } from './riftEngine';
import { RIFT_GEM, RIFT_VIEW } from './riftShaders';
import { RiftSound, warmRiftSound } from './riftSound';
import { momentAt, riftTime, rushAt, smooth, clamp, T_START, T_ZERO, type Moment } from './riftTimeline';

/**
 * THE RIFT'S STAGE: two canvases, built once ahead of the first countdown and kept for the run. A phone never builds them
 * and a browser without a real graphics card reports `failed`: both keep the crystal fuse (R-RIFT-01).
 */
type State = 'cold' | 'building' | 'ready' | 'failed';
let state: State = 'cold', job = 0;
let pair: { under: RiftEngine; over: RiftEngine } | null = null;
let boardKey = '';
const listeners = new Set<() => void>();
const set = (s: State): void => { state = s; for (const l of listeners) l(); };
export const riftReady = (): boolean => state === 'ready';
export const onRiftState = (l: () => void): (() => void) => { listeners.add(l); return () => { listeners.delete(l); }; };

const idle = (): Promise<void> => new Promise((r) => { if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(() => r(), { timeout: 400 }); else window.setTimeout(r, 40); });
/** Dev / bench only: draw on a software renderer too, so the rift can be looked at on a machine with no graphics card. */
const software = (): boolean => (import.meta.env?.DEV || import.meta.env?.VITE_PERF_BENCH === '1') && new URLSearchParams(window.location.search).get('rift') === 'soft';

/** Build it, a piece per idle moment. Safe to call again. */
export async function warmRift(): Promise<void> {
  if (state !== 'cold') return;
  if (LITE_ART || typeof WebGL2RenderingContext === 'undefined') { set('failed'); return; }
  const me = ++job;
  set('building');
  try {
    const make = (kind: 'under' | 'over', cls: string): RiftEngine => {
      const cv = document.createElement('canvas');
      cv.className = cls; cv.setAttribute('aria-hidden', 'true');
      const e = new RiftEngine(cv, kind, software());
      cv.addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); if (pair?.[kind] === e || me === job) { dropRift(); set('failed'); } });
      return e;
    };
    const under = make('under', 'rift-under'); await idle();
    const over = make('over', 'rift-over'); await idle();
    warmRiftSound();
    while (!under.ready() || !over.ready()) { await new Promise((r) => window.setTimeout(r, 40)); if (me !== job) { under.dispose(); over.dispose(); return; } }
    // Thumbnails of each part, unseen: the driver finishes its shaders now, not at 0:21.
    under.size(160, 82); over.size(160, 82);
    for (const t of [-0.6, 5, 16.2, 20.6]) { await idle(); if (me !== job) { under.dispose(); over.dispose(); return; } drawUnder(under, momentAt(t)); drawOver(over, momentAt(t)); }
    pair = { under, over };
    set('ready');
  } catch (err) {
    if (me === job) { set('failed'); if (import.meta.env?.DEV) console.warn('[rift] keeping the crystal fuse:', err); }
  }
}
/** Give everything back (the run is over). It can be built again. */
export function dropRift(): void {
  job++;
  live?.stop();
  const p = pair; pair = null; boardKey = '';
  if (p) for (const e of [p.under, p.over]) { e.cv.remove(); e.dispose(); }
  if (state !== 'failed') state = 'cold';
}

/** Where the rift lies on the stage: anchored to the End Turn gem, which the board's centre line runs into. */
interface Place { x: number; y: number; k: number }
function place(): Place | null {
  const gem = document.querySelector('.etbwrap .etb-gembox');
  if (!gem) return null;
  const r = rectToStage(gem.getBoundingClientRect()), k = r.width / (RIFT_GEM.w * 2);
  return k > 0.05 ? { k, x: r.left + r.width / 2 - RIFT_GEM.x * k, y: r.top + r.height / 2 - RIFT_GEM.y * k } : null;
}
/** An image's size, without decoding it. */
const sized = (url: string): Promise<HTMLImageElement> => new Promise((res, rej) => { const img = new Image(); img.onload = () => res(img); img.onerror = rej; img.src = url; });
/** The file itself: from a file the browser decodes, cuts and resizes on another thread. From an <img> it did all of that
 *  on the page's own thread, a visible hitch the moment the rift appeared (R-RIFT-01, measured 2026-12-31). */
const blobOf = async (url: string): Promise<Blob> => { const r = await fetch(url); if (!r.ok) throw new Error(`${r.status}`); return r.blob(); };
/** The board's own art, cut to the rift's view, so the ripples have something to bend. */
async function patch(e: RiftEngine, at: Place, w: number, h: number): Promise<void> {
  const bg = document.querySelector('.boardbg:not(.boardbg--combat)');
  if (!bg) return;
  const cs = getComputedStyle(bg, '::after'), url = [...cs.backgroundImage.matchAll(/url\(["']?([^"')]+)["']?\)/g)].at(-1)?.[1], size = parseFloat(cs.backgroundSize.split(',').at(-1) ?? '');
  if (!url || !(size > 0)) return;
  const box = rectToStage(bg.getBoundingClientRect()), pos = (cs.backgroundPosition.split(/,(?![^(]*\))/).at(-1) ?? '').trim();
  const key = [url, size, pos, at.x, at.y, at.k, w, h].join('|');
  if (key === boardKey) return;
  boardKey = key;
  try {
    const img = await sized(url);
    const art = size / img.naturalWidth, high = img.naturalHeight * art, [px, py] = positions(pos, box.width - size, box.height - high);
    const left = box.left + px, top = box.top + py, bx = (at.x + RIFT_VIEW.x * at.k - left) / art, by = (at.y + RIFT_VIEW.y * at.k - top) / art;
    const bmp = await createImageBitmap(await blobOf(url), Math.round(bx), Math.round(by), Math.round((RIFT_VIEW.w * at.k) / art), Math.round((RIFT_VIEW.h * at.k) / art), { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' });
    if (boardKey === key && pair?.under === e) e.setBoard(bmp);
    bmp.close();
  } catch { if (boardKey === key) { boardKey = ''; if (pair?.under === e) e.setBoard(null); } }
}
/** `50% calc(50% + 3.75px)` -> px, given the room left over on each axis (exported for its test). */
export function positions(pos: string, roomX: number, roomY: number): [number, number] {
  const parts = pos.match(/calc\([^)]*\)|\S+/g) ?? [], one = (s: string | undefined, room: number): number => {
    let v = 0; for (const m of (s ?? '0px').matchAll(/([+-]?)\s*(\d*\.?\d+)(%|px)/g)) v += (m[1] === '-' ? -1 : 1) * Number(m[2]) * (m[3] === '%' ? room / 100 : 1);
    return v;
  };
  return [one(parts[0], roomX), one(parts[1], roomY)];
}

/** Pixels per world unit, and the lighter steps a machine that cannot keep up falls back to (never fewer frames first). */
const SHARP = 1.34, STEPS = [1, 0.75, 0.55, 0.4];
let detail = 0;

interface Fit { at: Place; w: number; h: number; W: number; H: number }
/** Measure where the rift goes, and size both canvases for it (free when nothing changed). */
function fitRift(p: { under: RiftEngine; over: RiftEngine }): Fit | null {
  const at = place();
  if (!at) return null;
  const w = RIFT_VIEW.w * at.k, h = RIFT_VIEW.h * at.k, px = Math.min(SHARP * RIFT_VIEW.w, w * stageScale() * Math.min(window.devicePixelRatio || 1, 2) * pageScale()) * STEPS[detail]!, W = Math.max(2, Math.round(px)), H = Math.max(2, Math.round((px * h) / w));
  p.under.size(W, H); p.over.size(W, H);
  void patch(p.under, at, W, H);
  return { at, w, h, W, H };
}
/** Once the Shop is on screen: size the canvases and cut the board art in a quiet moment, long before 0:21. */
export async function prepareRift(): Promise<void> {
  await idle();
  if (pair && !live) fitRift(pair);
}

export interface RiftInput {
  /** The clock is held (a choice, the Esc menu, a pause): the beam rests and the seam waits. */
  held: boolean;
  /** End Turn was pressed: the rift opens now, whatever the clock says. */
  ended: boolean;
  /** How long this turn's clock started with (s). */
  turnLength: number;
}
interface Live { input: RiftInput; stop(): void }
let live: Live | null = null;
let last: Moment | null = null;
/** Dev / bench only (`__rift.pin`): show this moment whatever the clock says, for a still picture. */
let pin: { t: number; rush?: { from: number; tau: number }; hold?: number } | null = null;
/** What the rift is showing right now: the move into the fight starts from exactly this. Null when it is away. */
export const riftMoment = (): Moment | null => last;

/** Put the rift on the page and run it from the turn clock. Returns its handle, or null when it cannot. */
export function playRift(host: { under: HTMLElement; over: HTMLElement }, input: RiftInput): Live | null {
  if (!pair) return null;
  live?.stop();
  const { under, over } = pair, sound = new RiftSound();
  host.under.appendChild(under.cv); host.over.appendChild(over.cv);
  let raf = 0, lastAt = 0, slow = 0, at: Place | null = null;
  const fit = (): void => {
    const f = fitRift(pair ?? { under, over });
    at = f?.at ?? null;
    if (!f || !at) return;
    const { w, h } = f, parent = host.under.offsetParent?.getBoundingClientRect(), o = parent ? rectToStage(parent) : { left: 0, top: 0 }, x = at.x + RIFT_VIEW.x * at.k, y = at.y + RIFT_VIEW.y * at.k;
    Object.assign(under.cv.style, { left: `${x - o.left}px`, top: `${y - o.top}px`, width: `${w}px`, height: `${h}px` });
    Object.assign(over.cv.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
  };
  fit();
  const off = onStageChange(fit);
  window.addEventListener('resize', fit);

  const left0 = turnClock.get() - turnClock.secondProgress(performance.now());
  // A light onto a dead clock (a menu closed after 0:00) shows the rift already open and waiting: no burst, no sound.
  let zeroAt = left0 <= 0 ? performance.now() - 3000 : 0, hold = me0(input), drift = 0, rush: { from: number; at: number; opened: boolean } | null = null, prev = left0 <= 0 ? T_ZERO + 3 : riftTime(left0, input.turnLength) - 1e-3;
  const frame = (): void => {
    if (live !== me) return;
    raf = requestAnimationFrame(frame);
    const now = performance.now(), gap = now - lastAt;
    if (gap < 5) return; // a 240 Hz screen draws every other frame; everything slower draws them all
    if (lastAt && gap < 300) { slow = Math.max(0, slow + (gap > 22 ? 1 : -0.5)); if (slow > 14 && detail < STEPS.length - 1) { detail++; slow = 0; fit(); } }
    const dt = lastAt ? Math.min(0.1, gap / 1000) : 0;
    lastAt = now;
    if (!at) { fit(); return; }
    const secs = turnClock.get(), left = Math.max(0, secs - turnClock.secondProgress(now)), inp = me.input;
    if (secs > 0) zeroAt = 0; else if (!zeroAt) zeroAt = now;
    const t = zeroAt ? T_ZERO + (now - zeroAt) / 1000 : riftTime(left, inp.turnLength);
    if (inp.ended && !rush && !zeroAt) { rush = { from: Math.max(t, T_START), at: now, opened: false }; sound.hush(); sound.rushTear(); }
    else if (!inp.ended && rush) { rush = null; prev = t; } // the press was taken back: the clock has it again
    const rest = inp.held && !rush && !zeroAt;
    hold = clamp(hold + (rest ? dt : -dt) / 0.2);
    drift += dt * smooth(hold);
    if (rush) {
      const tau = (now - rush.at) / 1000;
      if (!rush.opened && tau >= rushAt(rush.from, tau).tot) { rush.opened = true; sound.rushOpen(); }
      last = momentAt(rush.from, { from: rush.from, tau }, 0, drift);
    } else {
      if (rest) sound.hush(); else sound.pass(prev, t);
      prev = t;
      last = momentAt(t, null, smooth(hold), drift);
      sound.beam(!rest && last.cut.on > 0.5);
    }
    if (pin) last = momentAt(pin.t, pin.rush ?? null, pin.hold ?? 0, drift);
    if (last.t >= T_START) { drawUnder(under, last); drawOver(over, last); } else { under.clear(); over.clear(); }
  };
  const me: Live = live = {
    input,
    stop() {
      if (live === me) { live = null; last = null; }
      cancelAnimationFrame(raf); sound.hush(200); off(); window.removeEventListener('resize', fit);
      if (under.cv.parentElement === host.under) { under.cv.remove(); over.cv.remove(); }
    },
  };
  frame();
  return me;
}
const me0 = (i: RiftInput): number => (i.held ? 1 : 0);

if (typeof window !== 'undefined' && (import.meta.env?.DEV || import.meta.env?.VITE_PERF_BENCH === '1')) (window as unknown as { __rift?: unknown }).__rift = { state: () => state, moment: riftMoment, detail: () => detail, warm: warmRift, pin: (p: typeof pin) => { pin = p; } };
