/**
 * `lens`: a NON-DRAWING layer that puts a GLASS LENS on the page at the layer's anchor (owner 2026-12-10: "Yes,
 * build it", the workbench binding for `glassLens.ts`). The lens bends whatever is on the page behind it: the board,
 * cards, UI, and the main FX canvas when it sits over it.
 *
 * Like `screen.ts` it draws nothing in Pixi (its container stays empty) and reaches out to the DOM. Unlike `screen`
 * it is not fire-and-forget: the instance OWNS the lens element and moves it every frame with `transform` and
 * `opacity` only, on the effect's own clock. So a lens follows a travelling anchor, races with a Skip, scrubs with
 * the workbench timeline and is gone the moment the layer is destroyed.
 *
 * What a lens can and cannot do is in `glassLens.ts`'s header. The three that matter to an author:
 *  - Chromium only. Elsewhere (and under reduced motion) the layer does nothing, so never make a lens the only sign
 *    that something happened.
 *  - At most `MAX_LIVE` lenses exist at once; one fired past that is dropped.
 *  - The LOOK (shape, bend, band, fringe, frost, size) is fixed for a play: it is a browser filter, built once.
 *    Only the motion (grow, fade, follow) animates.
 */
import { Point } from 'pixi.js';
import type { FxContext, FxInstance, FxPrimitive } from '../primitive';
import type { ParamsOf, FxParamSpecs } from '../params';
import { registerPrimitive } from '../registry';
import { openLens, type LensProfile } from '../../glassLens';
import { toStage, xToStage, yToStage } from '../../stage';

export const LENS_SHAPES = ['ring', 'dome', 'edge'] as const;
export const LENS_DEPTHS = ['overEffects', 'underEffects'] as const;

const SPECS = {
  shape: {
    kind: 'enum', label: 'Shape', group: 'Lens', options: LENS_SHAPES, default: 'ring', essential: true,
    help: 'ring = a ripple: one band that pushes the picture apart. dome = a magnifying bead: the whole disc pulls inward. edge = a slab of glass: only the rim bends.',
  },
  size: {
    kind: 'slider', label: 'Size', group: 'Lens', min: 40, max: 1600, step: 2, default: 260, axis: 'scale', essential: true,
    help: 'The lens\'s diameter at full scale, in px. Fixed for a play; Grow from / Grow to animate it.',
  },
  refraction: {
    kind: 'slider', label: 'Refraction', group: 'Lens', min: 0, max: 0.5, step: 0.005, default: 0.12, essential: true,
    help: 'How hard the picture behind bends, as a share of the lens\'s size. Around 0.05 is a heat shimmer; 0.2 is thick glass.',
  },
  reach: {
    kind: 'slider', label: 'Band width', group: 'Lens', min: 0.05, max: 1, step: 0.01, default: 0.3,
    help: 'ring: how wide the ripple band is. edge: how far in from the rim the bend starts. Share of the radius. No effect on dome.',
  },
  radius: {
    kind: 'slider', label: 'Band position', group: 'Lens', min: 0.2, max: 0.95, step: 0.01, default: 0.8,
    help: 'ring only: where the band sits between the centre (0) and the rim (1).',
  },
  curve: {
    kind: 'slider', label: 'Depth curve', group: 'Lens', min: 0.5, max: 4, step: 0.05, default: 1.6,
    help: 'How the bend builds. 1 = evenly; higher = gentle inside, piled up toward the rim.',
  },
  dispersion: {
    kind: 'slider', label: 'Colour fringe', group: 'Lens', min: 0, max: 1, step: 0.01, default: 0,
    help: 'Bends red, green and blue by different amounts, for rainbow edges. Triples the lens\'s cost; leave at 0 unless the fringe is the point.',
  },
  frost: {
    kind: 'slider', label: 'Frost', group: 'Lens', min: 0, max: 12, step: 0.5, default: 0,
    help: 'A blur over the bent picture, in px. 0 = clear glass.',
  },
  lifeMs: {
    kind: 'slider', label: 'Life', group: 'Motion', min: 60, max: 3000, step: 10, default: 500, essential: true,
    help: 'How long the lens lasts, in ms. It grows and fades across this window, then is removed.',
  },
  scaleFrom: {
    kind: 'slider', label: 'Grow from', group: 'Motion', min: 0, max: 2, step: 0.01, default: 0.2,
    help: 'Scale at the start of its life (1 = the Size above). A ripple starts small.',
  },
  scaleTo: {
    kind: 'slider', label: 'Grow to', group: 'Motion', min: 0, max: 3, step: 0.01, default: 1,
    help: 'Scale at the end of its life.',
  },
  fadeIn: {
    kind: 'slider', label: 'Fade in', group: 'Motion', min: 0, max: 0.9, step: 0.01, default: 0.1,
    help: 'Share of the life spent fading in. 0 = it pops in.',
  },
  fadeOut: {
    kind: 'slider', label: 'Fade out', group: 'Motion', min: 0, max: 0.9, step: 0.01, default: 0.4,
    help: 'Share of the life spent fading out at the end.',
  },
  depth: {
    kind: 'enum', label: 'Sits', group: 'Motion', options: LENS_DEPTHS, default: 'overEffects',
    help: 'overEffects = above the main effects canvas, so it also bends this effect\'s own particles. underEffects = below it: only the board and cards bend, particles stay crisp.',
  },
} satisfies FxParamSpecs;

type LensParams = ParamsOf<typeof SPECS>;

/** Scale of the lens at life-progress `t` (0..1). Pure. */
export function lensScaleAt(t: number, from: number, to: number): number {
  const u = Math.min(1, Math.max(0, t));
  return from + (to - from) * u;
}

/** Opacity of the lens at life-progress `t`: up over `fadeIn`, held, down over `fadeOut`; 0 outside its life. Pure. */
export function lensOpacityAt(t: number, fadeIn: number, fadeOut: number): number {
  if (!(t >= 0) || t >= 1) return 0;
  const up = fadeIn > 0 ? Math.min(1, t / fadeIn) : 1;
  const down = fadeOut > 0 ? Math.min(1, (1 - t) / fadeOut) : 1;
  return Math.min(up, down);
}

/** Stacking order for a depth. The numbers sit either side of `.pixifx` (styles.css): 110 in a run, 501 while the
 *  workbench is open (its stage is at 500, so a lens has to clear that to bend the preview at all). */
export function lensZ(depth: string, workbench: boolean): number {
  if (workbench) return depth === 'underEffects' ? 500 : 502;
  return depth === 'underEffects' ? 105 : 190;
}

/** The params that make the FILTER (and the element's size): changing one means a new lens element. */
const lookKey = (p: LensParams): string =>
  [p.shape, p.size, p.refraction, p.reach, p.radius, p.curve, p.dispersion, p.frost, p.depth].join('|');

// A continuous workbench preview re-tunes a lens constantly; a filter cached per VALUE would pile up one per
// slider step. So a preview instance takes one of a few fixed filter ids and rebuilds it in place instead.
const freeSlots: number[] = [0, 1, 2, 3, 4, 5, 6, 7];

class LensInstance implements FxInstance<LensParams> {
  private params: LensParams;
  private readonly ctx: FxContext;
  private readonly oneShot: boolean;
  private elapsed = 0;
  private lens: { el: HTMLElement; close: () => void } | null = null;
  private tried = false;
  private key = '';
  private slot: number | null = null;
  private headX = 0;
  private headY = 0;
  // the canvas's place on screen, read ONCE (a per-frame layout read is a defect: CLAUDE.md)
  private left = 0;
  private top = 0;
  private ratio = 1;
  private sizePx = 0;
  private readonly a = new Point();
  private readonly b = new Point();

  constructor(ctx: FxContext, params: LensParams) {
    this.ctx = ctx;
    this.params = params;
    this.oneShot = ctx.oneShot === true;
  }

  private open(): void {
    this.tried = true;
    this.key = lookKey(this.params);
    if (typeof document === 'undefined') return;
    const canvas = this.ctx.renderer?.canvas as unknown as HTMLCanvasElement | undefined;
    if (canvas && typeof canvas.getBoundingClientRect === 'function') {
      const r = canvas.getBoundingClientRect();
      const w = this.ctx.renderer.screen?.width ?? 0;
      this.left = r.left; this.top = r.top;
      this.ratio = w > 0 && r.width > 0 ? r.width / w : 1;
    }
    const p = this.params;
    // the effect's own scale (a scaled stage shrinks the whole effect): one container unit in canvas px
    this.ctx.container.toGlobal({ x: 0, y: 0 }, this.a);
    this.ctx.container.toGlobal({ x: 1, y: 0 }, this.b);
    const unit = Math.abs(this.b.x - this.a.x) || 1;
    this.sizePx = p.size * unit * this.ratio;
    if (!this.oneShot && this.slot === null) this.slot = freeSlots.pop() ?? null;
    this.lens = openLens({
      profile: p.shape as LensProfile,
      refraction: p.refraction, reach: p.reach, radius: p.radius, curve: p.curve, dispersion: p.dispersion,
      blur: p.frost,
      width: this.sizePx,
      z: lensZ(p.depth, !!document.querySelector('.fxwb-stage-mount')),
      ...(this.slot !== null ? { id: `fx-lens-preview-${this.slot}` } : {}),
    });
    if (this.lens) this.lens.el.style.opacity = '0';
  }

  private close(): void {
    this.lens?.close();
    this.lens = null;
  }

  update(dtMs: number): void {
    this.elapsed += dtMs;
    const p = this.params;
    const t = this.elapsed / Math.max(1, p.lifeMs);
    if (t >= 1) { if (this.lens) this.close(); return; }
    if (!this.tried) this.open();
    const lens = this.lens;
    if (!lens) return;
    this.ctx.container.toGlobal({ x: this.headX, y: this.headY }, this.a);
    const half = toStage(this.sizePx) / 2;
    const x = xToStage(this.left + this.a.x * this.ratio) - half;
    const y = yToStage(this.top + this.a.y * this.ratio) - half;
    const s = lensScaleAt(t, p.scaleFrom, p.scaleTo);
    lens.el.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) scale(${s.toFixed(4)})`;
    lens.el.style.opacity = lensOpacityAt(t, p.fadeIn, p.fadeOut).toFixed(3);
  }

  setHead(x: number, y: number): void { this.headX = x; this.headY = y; }

  setParams(next: LensParams): void {
    const changed = lookKey(next) !== this.key;
    this.params = next;
    if (changed && this.tried) { this.close(); this.tried = false; } // reopened with the new look on the next tick
  }

  isComplete(): boolean {
    return this.oneShot && this.elapsed >= this.params.lifeMs;
  }

  destroy(): void {
    this.close();
    if (this.slot !== null) { freeSlots.push(this.slot); this.slot = null; }
  }
}

export const lensPrimitive: FxPrimitive<typeof SPECS> = {
  id: 'lens',
  params: SPECS,
  spawn: (ctx, params) => new LensInstance(ctx, params),
};

registerPrimitive(lensPrimitive as FxPrimitive);
