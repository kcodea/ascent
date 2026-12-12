/**
 * `lens`: a NON-DRAWING layer that puts a GLASS LENS on the page at the layer's anchor (owner 2026-12-10: "Yes,
 * build it", the workbench binding for `glassLens.ts`). The lens bends whatever is on the page behind it: the board,
 * cards, UI, and the main FX canvas when it sits over it.
 *
 * Like `screen.ts` it draws nothing in Pixi (its container stays empty) and reaches out to the DOM. Unlike `screen`
 * it is not fire-and-forget: the instance OWNS the lens element and drives it every frame on the effect's own
 * clock. So a lens follows a travelling anchor, races with a Skip, scrubs with the workbench timeline and is gone
 * the moment the layer is destroyed.
 *
 * TWO KINDS
 *  - ROUND (`ring` / `dome` / `edge`): one disc at the layer's head. It moves, grows and fades with `transform` and
 *    `opacity` only.
 *  - BAND follows one of two paths (Follow): this layer's own travel arc, or the path a sibling Beam publishes
 *    (`pathShare.ts`), arc and random roll included.
 *  - BAND (owner 2026-12-10, "i want to add this lens ripple effect to the edges of a tendril effect", then "Yes,
 *    build it"): the bend runs ALONG the fire's source-to-target arc, the same arc a `travel` layer with this
 *    layer's bow follows. Put it on a `travel` anchor beside a ribbon and it is revealed as the head crosses. It
 *    needs both ends staged (`setAim`); without them it does nothing. The reveal is a `mask` rewritten per frame:
 *    a paint property, sanctioned here only because a band is one short-lived element (CLAUDE.md's one-shot rule).
 *
 * What a lens can and cannot do is in `glassLens.ts`'s header. The three that matter to an author:
 *  - Chromium only. Elsewhere (and under reduced motion) the layer does nothing, so never make a lens the only sign
 *    that something happened.
 *  - At most `MAX_LIVE` lenses exist at once; one fired past that is dropped.
 *  - The LOOK (shape, bend, band, fringe, frost, size) is fixed for a play: it is a browser filter, built once.
 *    Only the motion (grow, fade, follow, reveal) animates.
 */
import { Point } from 'pixi.js';
import type { FxContext, FxInstance, FxPrimitive } from '../primitive';
import type { ParamsOf, FxParamSpecs } from '../params';
import { registerPrimitive } from '../registry';
import { pointOnTravel, TRAVEL_BOW } from '../anchors';
import { beamArcPoint } from '../beamGeometry';
import { readPath } from '../pathShare';
import { openLens, openPathLens, type BandProfile, type LensProfile } from '../../glassLens';
import { toStage, xToStage, yToStage } from '../../stage';

export const LENS_SHAPES = ['ring', 'dome', 'edge', 'band'] as const;
export const LENS_DEPTHS = ['overEffects', 'underEffects'] as const;
export const BAND_PROFILES = ['wake', 'tube'] as const;
export const BAND_REVEALS = ['withHead', 'whole'] as const;
export const BAND_FOLLOWS = ['travel', 'beam'] as const;
const BAND_SAMPLES = 24; // points along the arc: a quadratic this short needs no more
const BAND_SOFT = 28; // px the reveal's leading and trailing edges feather over

const SPECS = {
  shape: {
    kind: 'enum', label: 'Shape', group: 'Lens', options: LENS_SHAPES, default: 'ring', essential: true,
    help: 'ring = a ripple: one band that pushes the picture apart. dome = a magnifying bead: the whole disc pulls inward. edge = a slab of glass: only the rim bends. band = the bend runs along the path from source to target (use a Travel anchor), for tendrils and beams.',
  },
  size: {
    kind: 'slider', label: 'Size', group: 'Lens', enabledWhen: { param: 'shape', not: 'band' }, min: 40, max: 1600, step: 2, default: 260, axis: 'scale', essential: true,
    help: 'Round shapes: the lens\'s diameter at full scale, in px. Fixed for a play; Grow from / Grow to animate it. No effect on band.',
  },
  refraction: {
    kind: 'slider', label: 'Refraction', group: 'Lens', min: 0, max: 0.5, step: 0.005, default: 0.12, essential: true,
    help: 'How hard the picture behind bends, as a share of the lens\'s size (band: of its thickness). Around 0.05 is a heat shimmer; 0.2 is thick glass.',
  },
  reach: {
    kind: 'slider', label: 'Ring width', group: 'Lens', enabledWhen: { param: 'shape', not: 'band' }, min: 0.05, max: 1, step: 0.01, default: 0.3,
    help: 'ring: how wide the ripple is. edge: how far in from the rim the bend starts. Share of the radius. No effect on dome. For the band shape, use Thickness instead.',
  },
  radius: {
    kind: 'slider', label: 'Ring position', group: 'Lens', enabledWhen: { param: 'shape', is: 'ring' }, min: 0.2, max: 0.95, step: 0.01, default: 0.8,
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
  thickness: {
    kind: 'slider', label: 'Thickness', group: 'Band', enabledWhen: { param: 'shape', is: 'band' }, min: 10, max: 400, step: 1, default: 80, axis: 'scale',
    help: 'band only: how wide the bend is across the path, in px. Set it a little wider than the tendril so the ripple shows at its edges.',
  },
  follow: {
    kind: 'enum', label: 'Follow', group: 'Band', enabledWhen: { param: 'shape', is: 'band' }, options: BAND_FOLLOWS, default: 'travel',
    help: 'band only: which path the bend lies on. travel = this layer\'s own travel arc (matches a Trail with the same bow; use a Travel anchor). beam = the path the first Beam layer in this effect is drawing, including its Arc and any random roll; it is revealed as that beam reaches out.',
  },
  bandProfile: {
    kind: 'enum', label: 'Band look', group: 'Band', enabledWhen: { param: 'shape', is: 'band' }, options: BAND_PROFILES, default: 'wake',
    help: 'band only. wake = a ripple running beside the path: the picture pushes out near it and in further off. tube = a glass rod: the picture pulls toward the path, hardest at the band\'s edge.',
  },
  taper: {
    kind: 'slider', label: 'End taper', group: 'Band', enabledWhen: { param: 'shape', is: 'band' }, min: 0, max: 0.5, step: 0.01, default: 0.15,
    help: 'band only: the share of the path, at each end, over which the bend eases to nothing.',
  },
  reveal: {
    kind: 'enum', label: 'Reveal', group: 'Band', enabledWhen: { param: 'shape', is: 'band' }, options: BAND_REVEALS, default: 'withHead',
    help: 'band only. withHead = the bend is uncovered as the layer\'s head travels the path (needs a Travel anchor). whole = the full length shows at once.',
  },
  segment: {
    kind: 'slider', label: 'Segment', group: 'Band', enabledWhen: { param: 'shape', is: 'band' }, min: 0.05, max: 1, step: 0.01, default: 1,
    help: 'band only, with Reveal = withHead: how much of the path stays bent behind the head. 1 = everything it has crossed; 0.3 = a short stretch that travels with it.',
  },
  lifeMs: {
    kind: 'slider', label: 'Life', group: 'Motion', min: 60, max: 3000, step: 10, default: 500, essential: true,
    help: 'How long the lens lasts, in ms. It grows and fades across this window, then is removed.',
  },
  scaleFrom: {
    kind: 'slider', label: 'Grow from', group: 'Motion', enabledWhen: { param: 'shape', not: 'band' }, min: 0, max: 2, step: 0.01, default: 0.2,
    help: 'Scale at the start of its life (1 = the Size above). A ripple starts small. No effect on band.',
  },
  scaleTo: {
    kind: 'slider', label: 'Grow to', group: 'Motion', enabledWhen: { param: 'shape', not: 'band' }, min: 0, max: 3, step: 0.01, default: 1,
    help: 'Scale at the end of its life. No effect on band.',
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

/**
 * The reveal mask for a band: a gradient ACROSS the chord from source to target that uncovers the box up to the
 * head and (with a `segment` under 1) covers it again behind. A quadratic arc's distance along its chord is exactly
 * its own progress, so a straight cut across the chord meets the curve where the head is. All lengths in the px of
 * the element's own box. Pure.
 */
export function bandRevealMask(
  box: { left: number; top: number; width: number; height: number },
  s: { x: number; y: number }, t: { x: number; y: number },
  progress: number, segment: number, soft: number,
): string {
  const dx = t.x - s.x, dy = t.y - s.y, span = Math.hypot(dx, dy);
  if (!(span > 1)) return '';
  const ux = dx / span, uy = dy / span;
  const angle = Math.atan2(ux, -uy); // CSS: 0 = up, clockwise
  const line = Math.abs(box.width * Math.sin(angle)) + Math.abs(box.height * Math.cos(angle));
  const cx = box.left + box.width / 2, cy = box.top + box.height / 2;
  const at = (p: number): number => line / 2 + (s.x + dx * p - cx) * ux + (s.y + dy * p - cy) * uy;
  const p = Math.min(1, Math.max(0, progress));
  const head = at(p) + soft * p; // the feather clears the far end exactly when the head arrives
  const tail = segment >= 1 ? -soft * 2 : at(p - segment) - soft;
  const a = Math.min(tail + soft, head - soft);
  return `linear-gradient(${(angle * 180 / Math.PI).toFixed(2)}deg, transparent ${tail.toFixed(1)}px, #000 ${a.toFixed(1)}px, #000 ${Math.max(a, head - soft).toFixed(1)}px, transparent ${Math.max(a, head).toFixed(1)}px)`;
}

/** The params that make the FILTER (and the element's size): changing one means a new lens element. */
const lookKey = (p: LensParams): string =>
  [p.shape, p.size, p.refraction, p.reach, p.radius, p.curve, p.dispersion, p.frost, p.depth, p.thickness, p.bandProfile, p.taper, p.follow].join('|');

// A filter built in place needs an id of its own while it lives. Two cases take one from this small pool: a
// continuous workbench preview (re-tuned constantly: a filter cached per VALUE would pile up one per slider step),
// and every band (its map is drawn for one path, so there is nothing to cache).
const freeSlots: number[] = [0, 1, 2, 3, 4, 5, 6, 7];

interface Held { el: HTMLElement; close: () => void }

class LensInstance implements FxInstance<LensParams> {
  private params: LensParams;
  private readonly ctx: FxContext;
  private readonly oneShot: boolean;
  private elapsed = 0;
  private lens: Held | null = null;
  private tried = false;
  private key = '';
  private slot: number | null = null;
  private headX = 0;
  private headY = 0;
  private aim: { sx: number; sy: number; tx: number; ty: number } | null = null;
  // the canvas's place on screen, read ONCE (a per-frame layout read is a defect: CLAUDE.md)
  private left = 0;
  private top = 0;
  private ratio = 1;
  private measured = false;
  private sizePx = 0;
  // a band's box and chord ends, in the element's own (stage) px, and the last mask written
  private box: { left: number; top: number; width: number; height: number } | null = null;
  private from = { x: 0, y: 0 };
  private to = { x: 0, y: 0 };
  private mask = '';
  private readonly a = new Point();
  private readonly b = new Point();

  constructor(ctx: FxContext, params: LensParams) {
    this.ctx = ctx;
    this.params = params;
    this.oneShot = ctx.oneShot === true;
  }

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

  /** A point in the effect's own space, on SCREEN. */
  private screen(x: number, y: number): { x: number; y: number } {
    this.ctx.container.toGlobal({ x, y }, this.a);
    return { x: this.left + this.a.x * this.ratio, y: this.top + this.a.y * this.ratio };
  }

  /** One unit of the effect's own space, in screen px (a scaled stage shrinks the whole effect). */
  private unit(): number {
    this.ctx.container.toGlobal({ x: 0, y: 0 }, this.a);
    this.ctx.container.toGlobal({ x: 1, y: 0 }, this.b);
    return (Math.abs(this.b.x - this.a.x) || 1) * this.ratio;
  }

  private open(): void {
    const p = this.params;
    // a band waits for its path: both staged ends, or (Follow = beam) the path a sibling Beam publishes
    if (p.shape === 'band' && (p.follow === 'beam' ? !readPath(this.ctx.effectRoot) : !this.aim)) return;
    this.tried = true;
    this.key = lookKey(p);
    if (typeof document === 'undefined') return;
    this.measure();
    const z = lensZ(p.depth, !!document.querySelector('.fxwb-stage-mount'));
    if (p.shape === 'band') { this.openBand(z); return; }
    this.sizePx = p.size * this.unit();
    if (!this.oneShot && this.slot === null) this.slot = freeSlots.pop() ?? null;
    this.lens = openLens({
      profile: p.shape as LensProfile,
      refraction: p.refraction, reach: p.reach, radius: p.radius, curve: p.curve, dispersion: p.dispersion,
      blur: p.frost, width: this.sizePx, z,
      ...(this.slot !== null ? { id: `fx-lens-preview-${this.slot}` } : {}),
    });
    if (this.lens) this.lens.el.style.opacity = '0';
  }

  private openBand(z: number): void {
    const p = this.params;
    if (this.slot === null) this.slot = freeSlots.pop() ?? null;
    if (this.slot === null) return;
    const points: { x: number; y: number }[] = [];
    const beam = p.follow === 'beam' ? readPath(this.ctx.effectRoot) : undefined;
    if (beam) {
      for (let i = 0; i <= BAND_SAMPLES; i++) {
        const q = beamArcPoint(beam.sx, beam.sy, beam.tx, beam.ty, beam.arc, i / BAND_SAMPLES);
        points.push(this.screen(q.x, q.y));
      }
    } else {
      const aim = this.aim!;
      const tr = this.ctx.travel ?? { bow: TRAVEL_BOW, up: false, minArc: 0 };
      const s = { x: aim.sx, y: aim.sy }, t = { x: aim.tx, y: aim.ty };
      for (let i = 0; i <= BAND_SAMPLES; i++) {
        const q = pointOnTravel(s, t, i / BAND_SAMPLES, tr.bow, tr.up, tr.minArc);
        points.push(this.screen(q.x, q.y));
      }
    }
    const made = openPathLens({
      points, thickness: p.thickness * this.unit(), refraction: p.refraction, profile: p.bandProfile as BandProfile,
      curve: p.curve, taper: p.taper, dispersion: p.dispersion, blur: p.frost, z, id: `fx-lens-preview-${this.slot}`,
    });
    if (!made) return;
    made.el.style.opacity = '0';
    this.lens = made;
    this.box = { left: xToStage(made.left), top: yToStage(made.top), width: toStage(made.width), height: toStage(made.height) };
    this.from = { x: xToStage(points[0]!.x), y: yToStage(points[0]!.y) };
    this.to = { x: xToStage(points[BAND_SAMPLES]!.x), y: yToStage(points[BAND_SAMPLES]!.y) };
    this.mask = '';
  }

  private close(): void {
    this.lens?.close();
    this.lens = null;
    this.box = null;
  }

  update(dtMs: number): void {
    this.elapsed += dtMs;
    const p = this.params;
    const t = this.elapsed / Math.max(1, p.lifeMs);
    if (t >= 1) { if (this.lens) this.close(); return; }
    if (!this.tried) this.open();
    const lens = this.lens;
    if (!lens) return;
    lens.el.style.opacity = lensOpacityAt(t, p.fadeIn, p.fadeOut).toFixed(3);
    if (this.box) {
      if (p.reveal !== 'withHead') return;
      let prog = 1;
      if (p.follow === 'beam') {
        prog = readPath(this.ctx.effectRoot)?.reach ?? 1; // the beam's own reach: its ease, its timing
      } else if (this.aim) {
        // how far the head is along the chord: for a travel layer that IS its progress along the arc
        const aim = this.aim, dx = aim.tx - aim.sx, dy = aim.ty - aim.sy, span2 = dx * dx + dy * dy;
        prog = span2 > 1e-6 ? ((this.headX - aim.sx) * dx + (this.headY - aim.sy) * dy) / span2 : 1;
      } else return;
      const mask = bandRevealMask(this.box, this.from, this.to, prog, p.segment, toStage(BAND_SOFT));
      if (mask !== this.mask) {
        this.mask = mask;
        lens.el.style.setProperty('-webkit-mask-image', mask);
        lens.el.style.setProperty('mask-image', mask);
      }
      return;
    }
    const at = this.screen(this.headX, this.headY);
    const half = toStage(this.sizePx) / 2;
    const s = lensScaleAt(t, p.scaleFrom, p.scaleTo);
    lens.el.style.transform = `translate3d(${(xToStage(at.x) - half).toFixed(2)}px,${(yToStage(at.y) - half).toFixed(2)}px,0) scale(${s.toFixed(4)})`;
  }

  setHead(x: number, y: number): void { this.headX = x; this.headY = y; }

  setAim(sx: number, sy: number, tx: number, ty: number): void {
    if (this.aim) return; // the path is fixed for a play: the first staged pair is the one the map was drawn for
    this.aim = { sx, sy, tx, ty };
  }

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
