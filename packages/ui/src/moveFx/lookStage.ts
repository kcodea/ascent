/**
 * WHAT A LOOK IS DRAWN ON (R-PERF-FX-MIST-01): the fire surface's two layers, and a mist layer behind each.
 *
 * Mist is big, soft and many pictures deep: Freeze lays it over the whole board several times, and at full size that alone took ten times as
 * long as the old effect. So every picture of mist goes to a layer of its own, which is drawn small (`MIST_SCALE` of each side, so a ninth
 * of the pixels) and laid over the board once, smoothed. What has an edge (shards, sparks, lines, numbers' light) stays full size.
 */
import { AlphaFilter, Rectangle, type Renderer } from 'pixi.js';
import { type FireBuf, FireLayer } from '../felFire/fireMesh';
import { FireStage } from '../felFire/fireStage';
import { isMist, MIST_FUEL, MOVE_FUEL } from './moveMesh';

/** How big the mist is drawn, next to the page. */
export const MIST_SCALE = 1 / 3;
/** The most pictures of mist one layer holds. A Freeze has 48. */
export const MIST_MAX = 400;

/** A layer of mist, drawn small. */
class MistLayer extends FireLayer {
  private readonly area = new Rectangle();
  private readonly small = new AlphaFilter({ alpha: 1, resolution: MIST_SCALE, antialias: 'off' });
  constructor() {
    super(MIST_FUEL, MIST_MAX);
    this.mesh.filters = [this.small];
    this.mesh.filterArea = this.area;
  }
  /** It covers the page as it is now. */
  cover(): void { this.area.width = window.innerWidth; this.area.height = window.innerHeight; }
  /** How big it is drawn (the perf bench compares sizes). */
  set scale(v: number) { this.small.resolution = v; }
  override destroy(): void { super.destroy(); this.small.destroy(); }
}

export class LookStage extends FireStage {
  private readonly mists = [new MistLayer(), new MistLayer()] as const;
  constructor() {
    super(MOVE_FUEL);
    const [over, under] = this.mists;
    this.overBox.addChildAt(over.mesh, 0);
    this.underBox.addChildAt(under.mesh, 0);
    sendMist(this.over.buf, over.buf);
    sendMist(this.under.buf, under.buf);
  }
  override mount(scale: number, above = false, behind = true): void {
    for (const m of this.mists) m.cover();
    super.mount(scale, above, behind);
  }
  /** Start a frame from empty. */
  begin(): void { this.over.buf.reset(); this.under.buf.reset(); for (const m of this.mists) m.buf.reset(); }
  /** Send the frame. */
  commit(): void { this.over.commit(); this.under.commit(); for (const m of this.mists) m.commit(); }
  /** Compile what one canvas draws, off the play path. */
  link(renderer: Renderer, slot: 'over' | 'under'): void { this[slot].link(renderer); this.mists[slot === 'over' ? 0 : 1].link(renderer); }
  set mistScale(v: number) { for (const m of this.mists) m.scale = v; }
  override unmount(): void { super.unmount(); for (const m of this.mists) m.clear(); }
  override destroy(): void { for (const m of this.mists) m.destroy(); super.destroy(); }
}

/** From here on the mist drawn into `buf` lands in `mist`. */
export function sendMist(buf: FireBuf, mist: FireBuf): void { buf.aside = { takes: isMist, to: mist }; }
