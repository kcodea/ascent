import type { FxParamSpecs, ParamsOf } from '../params';
import type { FxContext, FxInstance, FxPrimitive } from '../primitive';
import { registerPrimitive } from '../registry';
import { takeLockInShot, writeLockIn, type LockInShot } from '../lockInDraw';
import { LOCK_IN_END_MS, liftFor } from '../lockInPose';
import { twoHalves, type HalfMesh } from './landHo';

/**
 * `lockIn`: the light round a stat medallion that reached a milestone (R-MILESTONE-LOCKIN-01): the streaks behind its
 * flying parts, the burst behind it as they lock on, and the rings and shards of the slap.
 *
 * The medallion is not drawn here: it is the real badge, flown by `milestoneCoin.ts`, which hands this layer what it
 * is flying (stat, tier, lift) as it starts the play. Started from anywhere else (the workbench), the sliders stand in.
 *
 * It is drawn with Land Ho's shapes and material, so it adds no shader and no warm-up of its own.
 */
const SPECS = {
  tier: {
    kind: 'slider', label: 'Milestone', group: 'Shape', min: 2, max: 6, step: 1, default: 3, essential: true,
    help: 'Which milestone, for a preview: 2 silver, 3 gold, 4 pink, 5 blue, 6 crystal. In the game the medallion decides.',
  },
  health: {
    kind: 'toggle', label: 'Health medallion', group: 'Shape', default: false,
    help: 'Preview the Health medallion instead of Attack. In the game the medallion decides.',
  },
} satisfies FxParamSpecs;

type LockInParams = ParamsOf<typeof SPECS>;

const preview = (p: LockInParams): LockInShot => ({ t: 0, x: 0, y: 0, k: 1, tier: p.tier, stat: p.health ? 'health' : 'attack', ...liftFor(1, false) });

class LockInInstance implements FxInstance<LockInParams> {
  private placed = false;
  private gone = false;
  private shot: LockInShot;
  private readonly flown: boolean;
  private readonly table: HalfMesh;
  private readonly light: HalfMesh;
  private readonly release: () => void;

  constructor(ctx: FxContext, params: LockInParams) {
    const shot = takeLockInShot();
    this.flown = shot !== null;
    this.shot = shot ?? preview(params);
    ({ table: this.table, light: this.light, release: this.release } = twoHalves(ctx));
  }

  setHead(x: number, y: number): void {
    this.shot.x = x;
    this.shot.y = y;
    this.placed = true;
  }

  update(dtMs: number): void {
    if (!this.flown) this.shot.t += dtMs; // in the game the medallion moves the clock
    if (!this.placed) return;
    this.table.draw((q) => writeLockIn(q, 'under', this.shot.t, this.shot));
    this.light.draw((q) => writeLockIn(q, 'over', this.shot.t, this.shot));
  }

  setParams(next: LockInParams): void {
    if (!this.flown) this.shot = { ...preview(next), t: this.shot.t, x: this.shot.x, y: this.shot.y };
  }

  isComplete(): boolean { return this.shot.t >= LOCK_IN_END_MS; }

  destroy(): void {
    if (this.gone) return;
    this.gone = true;
    this.release();
  }
}

export const lockInPrimitive: FxPrimitive<typeof SPECS> = {
  id: 'lockIn',
  params: SPECS,
  spawn: (ctx, params) => new LockInInstance(ctx, params),
};

registerPrimitive(lockInPrimitive as FxPrimitive);
