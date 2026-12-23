import { publicArt } from './phoneArt';
import { linePoints, bodyPoints, sprite, type Pt } from './plateFx';

/**
 * THE DRIFT COALESCE (R-PLAY-FREE-FALL-01): what the plate of a hand card does as its minion hangs and then falls.
 *
 * The plate thins to nothing just after the hang ends, a breath of its own lines and a soft halo swell off it, and a
 * fine blue dust lifts out of its lines and stays in the air as the minion drops away. A ring of the same light rides
 * ON the minion. Owner 2026-12-22: "Coalesce: drift" (one of the three looks on the "Card In, Card Out" page).
 *
 * The three lights are pictures baked from the plate art (`npm run glow:coalesce`), so everything here but the dust is
 * a compositor animation. The dust is one small 2D canvas: 190 dots, one draw each (the dissolve it replaces on a play
 * drew up to 640 a frame).
 */

const GLOW = { wire: publicArt(`frames/coalesce-wire.webp`), halo: publicArt(`frames/coalesce-halo.webp`), ring: publicArt(`frames/coalesce-ring.webp`) };
/** The baked pictures carry half the shape's width on every side. */
const COALESCE_PAD = 0.5;
export const DRIFT_SPECKS = 190;
/** The last speck is out by here, whatever the hang (ms). */
export const DRIFT_END_MS = 540;

const clamp = (u: number): number => (u < 0 ? 0 : u > 1 ? 1 : u);
const smoother = (v: number): number => { const u = clamp(v); return u * u * u * (u * (u * 6 - 15) + 10); };
const easeOut = (u: number, p: number): number => 1 - Math.pow(1 - clamp(u), p);
const mix = (a: number, b: number, u: number): number => a + (b - a) * u;
const seg = (t: number, a: number, b: number): number => clamp((t - a) / (b - a));
/** Up from `a` to `b`, down again by `c`. */
const swell = (t: number, a: number, b: number, c: number): number => (t < b ? smoother(seg(t, a, b)) : 1 - smoother(seg(t, b, c)));

/** Bake `at(t)` into linear keyframes from 0 to `end`. */
function track(el: HTMLElement, end: number, at: (t: number) => { opacity: number; scale: number }): Animation {
  const frames: Keyframe[] = [];
  for (let i = 0, steps = Math.ceil(end / 16); i <= steps; i++) {
    const p = at((end * i) / steps);
    frames.push({ opacity: p.opacity, transform: `scale(${p.scale.toFixed(4)})` });
  }
  return el.animate(frames, { duration: end, fill: 'both' });
}

function light(src: string, host: HTMLElement, b: DriftBox): HTMLElement {
  const pad = b.width * COALESCE_PAD, el = document.createElement('img');
  el.src = src; el.alt = ''; el.decoding = 'sync'; el.draggable = false;
  el.style.cssText = `position:absolute;max-width:none;left:${b.left - pad}px;top:${b.top - pad}px;width:${b.width + 2 * pad}px;height:${b.height + 2 * pad}px;opacity:0;pointer-events:none`;
  host.appendChild(el);
  return el;
}

let dot: HTMLCanvasElement | null = null;
/** One speck: a bright core in a soft body, both blues of the arcane family in one picture. */
function speckDot(): HTMLCanvasElement {
  if (dot) return dot;
  dot = document.createElement('canvas');
  dot.width = dot.height = 64;
  const g = dot.getContext('2d');
  if (g) {
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = 0.5; g.drawImage(sprite('#b3e2ff', 32), 0, 0, 64, 64);
    const r = 32 / 1.7;
    g.globalAlpha = 0.9; g.drawImage(sprite('#c7e9ff', 32), 32 - r, 32 - r, r * 2, r * 2);
  }
  return dot;
}

/** Layout px, in the coordinates of the element the light is appended to. */
export interface DriftBox { left: number; top: number; width: number; height: number }
interface Speck { at: number; ms: number; x: number; y: number; dx: number; dy: number; sway: number; r: number; a: number }

/** The specks of one plate, in canvas coordinates. Exported for the test. */
export function driftSpecks(b: DriftBox, gone: number, pts: readonly Pt[] | null, rnd: () => number = Math.random): Speck[] {
  const G = gone / 175, out: Speck[] = [], cx = b.left + b.width / 2, cy = b.top + b.height / 2;
  for (let i = 0; i < DRIFT_SPECKS; i++) {
    const p = pts && pts.length > 0 ? pts[(rnd() * pts.length) | 0]! : { u: rnd(), v: rnd() };
    const x = b.left + p.u * b.width, y = b.top + p.v * b.height, m = Math.hypot(x - cx, y - cy) || 1;
    out.push({
      at: 12 + ((1 - p.v) * 55 + rnd() * 45) * G, ms: mix(210, 350, rnd()), x, y,
      dx: ((x - cx) / m) * b.width * mix(0.08, 0.42, rnd()),
      dy: ((y - cy) / m) * b.width * mix(0.05, 0.28, rnd()) - b.width * mix(0.05, 0.3, rnd()),
      sway: (rnd() - 0.5) * b.width * 0.22, r: (b.width / 186) * mix(2.2, 7.4, Math.pow(rnd(), 1.5)), a: mix(0.55, 1.1, rnd()),
    });
  }
  return out;
}

/**
 * Play it. `plate` is the copy of the held card's plate (faded and swelled here), `over` the layer that travels with it,
 * `ride` the layer that moves as the minion does. `gone` is when the plate must be clear (ms after release).
 * Returns the stop (idempotent; removes nothing it did not create).
 */
export function playCoalesceDrift(o: { plate: HTMLElement | null; plateBox: DriftBox; over: HTMLElement; ride: HTMLElement; rideW: number; gone: number; speed?: number }): () => void {
  const { plateBox: b, gone } = o, G = gone / 175, made: HTMLElement[] = [], anims: Animation[] = [];
  if (o.plate) anims.push(track(o.plate, gone, (t) => ({ opacity: 1 - smoother(t / gone), scale: mix(1, 1.025, smoother(t / gone)) })));
  const wire = light(GLOW.wire, o.over, b), halo = light(GLOW.halo, o.over, b);
  // The minion's own oval, against its square card box.
  const ring = light(GLOW.ring, o.ride, { left: -o.rideW * 0.01, top: -o.rideW * 0.12, width: o.rideW * 1.02, height: o.rideW * 1.02 * 1.27 });
  made.push(wire, halo, ring);
  anims.push(
    track(wire, 240 * G, (t) => ({ opacity: 0.62 * swell(t, 0, 70 * G, 235 * G), scale: mix(1, 1.05, easeOut(t / (240 * G), 2)) })),
    track(halo, 300 * G, (t) => ({ opacity: 0.6 * swell(t, 0, 95 * G, 300 * G), scale: mix(0.98, 1.09, easeOut(t / (300 * G), 2)) })),
    track(ring, gone + 230, (t) => ({ opacity: 0.5 * swell(t, 20, 130 * G, gone + 230), scale: mix(1, 1.08, seg(t, 20, gone + 230)) })),
  );

  const speed = o.speed ?? 1; // the DEV tuner's slow motion
  if (speed !== 1) for (const a of anims) a.playbackRate = speed;
  const cv = document.createElement('canvas'), ox = b.left - b.width * 0.7, oy = b.top - b.height * 0.5;
  cv.width = Math.round(b.width * 2.4); cv.height = Math.round(b.height * 1.95);
  cv.style.cssText = `position:absolute;left:${ox}px;top:${oy}px;width:${cv.width}px;height:${cv.height}px;pointer-events:none`;
  o.over.appendChild(cv); made.push(cv);
  const g = cv.getContext('2d'), specks = driftSpecks({ ...b, left: b.left - ox, top: b.top - oy }, gone, linePoints() ?? bodyPoints()), img = speckDot();
  if (g) g.globalCompositeOperation = 'lighter';
  let raf = 0, t0 = 0;
  const draw = (now: number): void => {
    t0 ||= now;
    const t = (now - t0) * speed;
    if (g) {
      g.clearRect(0, 0, cv.width, cv.height);
      for (const s of specks) {
        const u = (t - s.at) / s.ms;
        if (u <= 0 || u >= 1) continue;
        const e = easeOut(u, 2.2), r = s.r * mix(1, 0.6, u);
        g.globalAlpha = Math.min(1, s.a * swell(u, 0, 0.3, 1));
        g.drawImage(img, s.x + s.dx * e + Math.sin(u * Math.PI) * s.sway - r, s.y + s.dy * e - r, r * 2, r * 2);
      }
    }
    raf = t < DRIFT_END_MS ? requestAnimationFrame(draw) : 0;
  };
  raf = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(raf);
    for (const a of anims) a.cancel();
    for (const el of made) el.remove();
  };
}

/** Decode the baked lights and build the speck ahead of the first play, on idle time (never on the boot path). */
const kept: HTMLImageElement[] = [];
export function warmCoalesceDrift(): void {
  if (kept.length > 0 || typeof Image === 'undefined') return;
  for (const src of Object.values(GLOW)) {
    const i = new Image();
    i.src = src;
    kept.push(i);
    void i.decode?.().catch(() => { /* a missing light only costs that light */ });
  }
  speckDot();
}
