/**
 * GLASS: the lens built INTO a layer (owner 2026-12-10, after the standalone `lens` layer could not keep up with a
 * Beam's randomised arc in the workbench loop: "i need this effect not built just as a standalone, but within the
 * primitives themselves").
 *
 * A layer that draws a line or a ring (Beam, Trail, Ring, Burst) spreads `GLASS_PARAM_SPECS` into its own settings
 * and drives one of the two classes below from the SAME numbers it draws with. So the bend sits on the layer's own
 * shape by construction: a Beam's glass is rebuilt on the cast that re-rolls its arc, a Ring's glass rides the
 * ring's own radius, and there is nothing to line up by hand.
 *
 * The glass itself is still the page-level lens in `glassLens.ts` (a `backdrop-filter` element over the board), so
 * everything in that header holds: Chromium only, a few at once, bends only what paints under it. With Refraction
 * at 0 (the default) nothing here creates anything.
 *
 *  - `GlassPath`  a band along a path. The layer says when its path changed (`moved`), hands over the points
 *                 (`build`, a few ms: once per cast, never per frame) and then each frame says how much of it is
 *                 uncovered and how bright (`show`).
 *  - `GlassRing`  a ring round a point. Built once per look; each frame the layer gives centre, scale and strength.
 */
import { Point } from 'pixi.js';
import type { FxContext } from './primitive';
import type { FxParamSpecs } from './params';
import { openLens, openPathLens, type BandProfile } from '../glassLens';
import { toStage, xToStage, yToStage } from '../stage';

export const GLASS_LOOKS = ['wake', 'tube'] as const;
export const GLASS_DEPTHS = ['overEffects', 'underEffects'] as const;
const SOFT = 28; // px the uncovered stretch feathers over at each end
const SAMPLES = 24;

const on = { param: 'glass', above: 0 } as const;

/** The shared glass knobs. Spread into a primitive's `SPECS`; every one is inert while Refraction is 0. */
export const GLASS_PARAM_SPECS = {
  glass: {
    kind: 'slider', label: 'Refraction', group: 'Glass', min: 0, max: 0.5, step: 0.005, default: 0,
    help: 'Bends the board and cards behind this layer, along its own shape, like glass. 0 = off. Around 0.05 is a heat shimmer; 0.2 is thick glass. Desktop app only, and only a few glass layers can show at once.',
  },
  glassWidth: {
    kind: 'slider', label: 'Glass width', group: 'Glass', enabledWhen: on, min: 0.5, max: 12, step: 0.1, default: 3,
    help: 'How wide the bend is, as a multiple of this layer\'s own width. Above 1 the ripple shows past its edges.',
  },
  glassLook: {
    kind: 'enum', label: 'Glass look', group: 'Glass', enabledWhen: on, options: GLASS_LOOKS, default: 'wake',
    help: 'Beam and Trail: wake = a ripple running beside the line; tube = a glass rod that pulls the picture toward it. Rings always ripple.',
  },
  glassFringe: {
    kind: 'slider', label: 'Colour fringe', group: 'Glass', enabledWhen: on, min: 0, max: 1, step: 0.01, default: 0,
    help: 'Bends red, green and blue by different amounts, for rainbow edges. Triples the glass\'s cost.',
  },
  glassFrost: {
    kind: 'slider', label: 'Frost', group: 'Glass', enabledWhen: on, min: 0, max: 12, step: 0.5, default: 0,
    help: 'A blur over the bent picture, in px. 0 = clear glass.',
  },
  glassDepth: {
    kind: 'enum', label: 'Glass sits', group: 'Glass', enabledWhen: on, options: GLASS_DEPTHS, default: 'underEffects',
    help: 'underEffects = below the effects canvas: the board and cards bend and this layer stays crisp on top. overEffects = above it, so the layer\'s own pixels bend too.',
  },
} satisfies FxParamSpecs;

/** Extra knobs for a layer with no outline of its own (Burst): its glass is a ripple that spreads from the pop. */
export const GLASS_PULSE_SPECS = {
  glassSize: {
    kind: 'slider', label: 'Ripple size', group: 'Glass', enabledWhen: on, min: 40, max: 1600, step: 2, default: 320, axis: 'scale',
    help: 'How wide the glass ripple grows, in px, each time this layer fires.',
  },
  glassMs: {
    kind: 'slider', label: 'Ripple length', group: 'Glass', enabledWhen: on, min: 60, max: 3000, step: 10, default: 450,
    help: 'How long the ripple takes to spread and fade, in ms.',
  },
} satisfies FxParamSpecs;

/** The glass knobs as a primitive reads them back out of its own params. */
export interface GlassParams {
  glass: number; glassWidth: number; glassLook: string; glassFringe: number; glassFrost: number; glassDepth: string;
}

/** Stacking order for a depth. The numbers sit either side of `.pixifx` (styles.css): 110 in a run, 501 while the
 *  workbench is open (its stage is at 500, so a lens has to clear that to bend the preview at all). */
export function lensZ(depth: string, workbench: boolean): number {
  if (workbench) return depth === 'underEffects' ? 500 : 502;
  return depth === 'underEffects' ? 105 : 190;
}

/**
 * The reveal mask for a band: a gradient ACROSS the chord from `s` to `t` that uncovers the box between `from` and
 * `to` (shares of the chord). A cut straight across the chord meets a bowed path where its own progress is, for
 * both the travel arc (a quadratic) and a Beam's arc (a sine bow): each moves evenly along the chord. All lengths
 * in the px of the element's own box. Pure.
 */
export function revealMask(
  box: { left: number; top: number; width: number; height: number },
  s: { x: number; y: number }, t: { x: number; y: number },
  from: number, to: number, soft: number,
): string {
  const dx = t.x - s.x, dy = t.y - s.y, span = Math.hypot(dx, dy);
  if (!(span > 1)) return '';
  const ux = dx / span, uy = dy / span;
  const angle = Math.atan2(ux, -uy); // CSS: 0 = up, clockwise
  const line = Math.abs(box.width * Math.sin(angle)) + Math.abs(box.height * Math.cos(angle));
  const cx = box.left + box.width / 2, cy = box.top + box.height / 2;
  const at = (p: number): number => line / 2 + (s.x + dx * p - cx) * ux + (s.y + dy * p - cy) * uy;
  const p1 = Math.min(1, Math.max(0, to));
  const head = at(p1) + soft * p1; // the feather clears the far end exactly when the head arrives
  const tail = from <= 0 ? -soft * 2 : at(Math.min(p1, from)) - soft;
  const a = Math.min(tail + soft, head - soft);
  return `linear-gradient(${(angle * 180 / Math.PI).toFixed(2)}deg, transparent ${tail.toFixed(1)}px, #000 ${a.toFixed(1)}px, #000 ${Math.max(a, head - soft).toFixed(1)}px, transparent ${Math.max(a, head).toFixed(1)}px)`;
}

// A filter built in place needs an id of its own while it lives; glass takes one from this small pool.
const freeSlots: number[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

/** Where an effect's own space lands on screen. The canvas is measured ONCE (never per frame: CLAUDE.md). */
class Projector {
  private left = 0;
  private top = 0;
  private ratio = 1;
  private measured = false;
  private readonly a = new Point();
  private readonly b = new Point();
  constructor(private readonly ctx: FxContext) {}

  private measure(): void {
    if (this.measured) return;
    this.measured = true;
    const canvas = this.ctx.renderer?.canvas as unknown as HTMLCanvasElement | undefined;
    if (canvas && typeof canvas.getBoundingClientRect === 'function') {
      const r = canvas.getBoundingClientRect();
      const w = this.ctx.renderer.screen?.width ?? 0;
      this.left = r.left; this.top = r.top;
      this.ratio = w > 0 && r.width > 0 ? r.width / w : 1;
    }
  }

  screen(x: number, y: number): { x: number; y: number } {
    this.measure();
    this.ctx.container.toGlobal({ x, y }, this.a);
    return { x: this.left + this.a.x * this.ratio, y: this.top + this.a.y * this.ratio };
  }

  /** One unit of the effect's own space, in screen px (a scaled stage shrinks the whole effect). */
  unit(): number {
    this.measure();
    this.ctx.container.toGlobal({ x: 0, y: 0 }, this.a);
    this.ctx.container.toGlobal({ x: 1, y: 0 }, this.b);
    return (Math.abs(this.b.x - this.a.x) || 1) * this.ratio;
  }
}

const workbenchOpen = (): boolean => typeof document !== 'undefined' && !!document.querySelector('.fxwb-stage-mount');
const lookOf = (p: GlassParams, extra: number): string => [p.glass, p.glassWidth, p.glassLook, p.glassFringe, p.glassFrost, p.glassDepth, extra].join('|');

/** A band of glass along a layer's own path. See the module header for the three calls. */
export class GlassPath {
  private readonly proj: Projector;
  private lens: { el: HTMLElement; close: () => void } | null = null;
  private slot: number | null = null;
  private box: { left: number; top: number; width: number; height: number } | null = null;
  private from = { x: 0, y: 0 };
  private to = { x: 0, y: 0 };
  private mask = '';
  private look = '';
  private readonly sig = [NaN, NaN, NaN, NaN, NaN];

  constructor(ctx: FxContext) { this.proj = new Projector(ctx); }

  /**
   * Has the path (or the look) changed since the last `build`? `a..d` are its ends and `e` its bend; the ends are
   * compared to half a pixel so a resting layer never rebuilds. Allocation-free.
   */
  moved(p: GlassParams, widthPx: number, a: number, b: number, c: number, d: number, e = 0): boolean {
    if (!(p.glass > 0)) { if (this.lens) this.close(); this.look = ''; return false; }
    const look = lookOf(p, Math.round(widthPx));
    const s = this.sig;
    // `e` is a bend (a share of the length, not px): it gets a finer tolerance than the four coordinates
    const same = look === this.look && Math.abs(a - s[0]!) <= 0.5 && Math.abs(b - s[1]!) <= 0.5 && Math.abs(c - s[2]!) <= 0.5 && Math.abs(d - s[3]!) <= 0.5 && Math.abs(e - s[4]!) <= 0.001;
    if (same) return false;
    this.look = look; s[0] = a; s[1] = b; s[2] = c; s[3] = d; s[4] = e;
    return true;
  }

  /** Draw the glass for this path. `sample(u)` is the path in the effect's own space, u from 0 to 1. */
  build(p: GlassParams, widthPx: number, sample: (u: number) => { x: number; y: number }): void {
    this.close();
    if (typeof document === 'undefined' || !(p.glass > 0)) return;
    if (this.slot === null) this.slot = freeSlots.pop() ?? null;
    if (this.slot === null) return;
    const points: { x: number; y: number }[] = [];
    for (let i = 0; i <= SAMPLES; i++) { const q = sample(i / SAMPLES); points.push(this.proj.screen(q.x, q.y)); }
    const made = openPathLens({
      points, thickness: Math.max(6, widthPx * p.glassWidth * this.proj.unit()), refraction: p.glass,
      profile: p.glassLook as BandProfile, dispersion: p.glassFringe, blur: p.glassFrost,
      z: lensZ(p.glassDepth, workbenchOpen()), id: `fx-glass-${this.slot}`,
    });
    if (!made) return;
    made.el.style.opacity = '0';
    this.lens = made;
    this.box = { left: xToStage(made.left), top: yToStage(made.top), width: toStage(made.width), height: toStage(made.height) };
    this.from = { x: xToStage(points[0]!.x), y: yToStage(points[0]!.y) };
    this.to = { x: xToStage(points[SAMPLES]!.x), y: yToStage(points[SAMPLES]!.y) };
    this.mask = '';
  }

  /** Per frame: uncover the path between `from` and `to` (shares of its length) at strength `alpha` (0..1). */
  show(from: number, to: number, alpha: number): void {
    const lens = this.lens;
    if (!lens || !this.box) return;
    lens.el.style.opacity = Math.max(0, Math.min(1, alpha)).toFixed(3);
    const mask = from <= 0 && to >= 1 ? 'none' : revealMask(this.box, this.from, this.to, from, to, toStage(SOFT));
    if (mask !== this.mask) {
      this.mask = mask;
      lens.el.style.setProperty('-webkit-mask-image', mask);
      lens.el.style.setProperty('mask-image', mask);
    }
  }

  private close(): void { this.lens?.close(); this.lens = null; this.box = null; }

  destroy(): void {
    this.close();
    if (this.slot !== null) { freeSlots.push(this.slot); this.slot = null; }
  }
}

/** A ring of glass round a point, riding a layer's own ring. */
export class GlassRing {
  private readonly proj: Projector;
  private lens: { el: HTMLElement; close: () => void } | null = null;
  private slot: number | null = null;
  private look = '';
  private sizePx = 0;

  constructor(ctx: FxContext) { this.proj = new Projector(ctx); }

  /**
   * Per frame. `radius` is the ring's FULL radius in the effect's own px and `band` its thickness as a share of
   * that radius (both fixed for a look); `scale` is how far out the ring is now (0..1), `alpha` its strength.
   */
  frame(p: GlassParams, cx: number, cy: number, radius: number, band: number, scale: number, alpha: number): void {
    if (!(p.glass > 0) || typeof document === 'undefined') { if (this.lens) this.close(); this.look = ''; return; }
    const look = lookOf(p, Math.round(radius * 2) + band);
    if (look !== this.look) {
      this.look = look;
      this.close();
      if (this.slot === null) this.slot = freeSlots.pop() ?? null;
      if (this.slot === null) return;
      // the lens is a disc a little bigger than the ring, with the ripple placed where the ring's band is
      const reach = Math.max(0.05, Math.min(0.9, band * p.glassWidth));
      const margin = 1 + reach / 2 + 0.05;
      this.sizePx = radius * 2 * margin * this.proj.unit();
      this.lens = openLens({
        profile: 'ring', refraction: p.glass, reach: reach / margin, radius: 1 / margin, dispersion: p.glassFringe,
        blur: p.glassFrost, width: this.sizePx, z: lensZ(p.glassDepth, workbenchOpen()), id: `fx-glass-${this.slot}`,
      });
      if (this.lens) this.lens.el.style.opacity = '0';
    }
    const lens = this.lens;
    if (!lens) return;
    const a = Math.max(0, Math.min(1, alpha));
    lens.el.style.opacity = a.toFixed(3);
    if (a <= 0.003) return;
    const at = this.proj.screen(cx, cy);
    const half = toStage(this.sizePx) / 2;
    lens.el.style.transform = `translate3d(${(xToStage(at.x) - half).toFixed(2)}px,${(yToStage(at.y) - half).toFixed(2)}px,0) scale(${Math.max(0.001, scale).toFixed(4)})`;
  }

  private close(): void { this.lens?.close(); this.lens = null; }

  destroy(): void {
    this.close();
    if (this.slot !== null) { freeSlots.push(this.slot); this.slot = null; }
  }
}
