import type { FxParamSpecs, ParamsOf } from '../params';
import type { FxContext, FxInstance, FxPrimitive } from '../primitive';
import { registerPrimitive } from '../registry';
import { unitElement } from '../reactTargets';
import { ART_CARD_W, SKEWER_END_MS, SKEWER_IMPACT_MS, knockAt, recoilAt } from '../skewerDraw';
import { claimPop, releasePop } from './react';

/**
 * `knock`: the CARD's half of the fel skewer (R-FEL-SKEWER-01). Like `react` it draws nothing and moves the real card
 * with additive, transform-only animations on the effect's own clock; unlike `react` the push goes ALONG THE SHOT, which
 * only the fire knows (`setAim`).
 *   hit     the struck card is driven back, held while it is pinned, and springs home as the crystal breaks
 *   recoil  the thrower winds up and kicks toward the other side. A volley throws one shot per target, so only the
 *           first shot to claim the card moves it: the card kicks once, not once per target.
 */

export const KNOCK_KINDS = ['hit', 'recoil'] as const;
const FRAMES = 32;
const HIT_MS = SKEWER_END_MS - SKEWER_IMPACT_MS;
const RECOIL_MS = 400;

const SPECS = {
  kind: {
    kind: 'enum', label: 'Kind', group: 'Motion', options: KNOCK_KINDS, default: 'hit', essential: true,
    help: 'hit = the target is shoved along the shot and held. recoil = the source kicks as it throws.',
  },
  card: {
    kind: 'slider', label: 'Card width', group: 'Motion', min: 60, max: 300, step: 1, default: 150,
    help: 'The card\'s width in px; the shove is sized to it. Keep it equal to the Skewer layer\'s.',
  },
} satisfies FxParamSpecs;

type KnockParams = ParamsOf<typeof SPECS>;

/** Cards kicking right now. */
const recoiling = new Set<HTMLElement>();

/** PURE: the keyframes of one knock. Both ends are identity, since these compose with `add` (see `react.ts`). */
export function knockFrames(kind: (typeof KNOCK_KINDS)[number], dx: number, dy: number, scale: number): Keyframe[] {
  const out: Keyframe[] = [];
  const total = kind === 'hit' ? HIT_MS : RECOIL_MS;
  for (let i = 0; i <= FRAMES; i++) {
    const u = i / FRAMES;
    const settle = u < 0.85 ? 1 : (1 - u) / 0.15;
    let x = 0;
    let y = 0;
    let deg = 0;
    if (i > 0 && i < FRAMES) {
      if (kind === 'hit') ({ x, y, deg } = knockAt(u * total, dx, dy));
      else y = Math.sign(dy) * recoilAt(u * total);
    }
    out.push({ offset: u, transform: `translate(${(x * scale * settle).toFixed(2)}px, ${(y * scale * settle).toFixed(2)}px) rotate(${(deg * settle).toFixed(2)}deg)` });
  }
  return out;
}

class KnockInstance implements FxInstance<KnockParams> {
  private t = 0;
  private anim: Animation | null = null;
  private el: HTMLElement | null = null;
  private started = false;
  private readonly total: number;

  constructor(private readonly ctx: FxContext, private readonly params: KnockParams) {
    this.total = params.kind === 'hit' ? HIT_MS : RECOIL_MS;
  }

  setAim(sx: number, sy: number, tx: number, ty: number): void {
    if (this.started) return;
    this.started = true;
    const hit = this.params.kind === 'hit';
    const uid = hit ? this.ctx.uids?.target : this.ctx.uids?.source;
    const el = uid ? unitElement(uid) : null;
    const len = Math.hypot(tx - sx, ty - sy);
    if (!el || len < 1) return;
    const dy = (ty - sy) / len;
    if (!hit && (Math.abs(dy) < 0.2 || recoiling.has(el))) return; // a shot along its own row does not kick the thrower
    this.el = el;
    if (hit) claimPop(el); else recoiling.add(el);
    this.anim = el.animate(knockFrames(this.params.kind, (tx - sx) / len, dy, this.params.card / ART_CARD_W), { duration: this.total, fill: 'none', composite: 'add' });
    this.anim.pause(); // the effect owns the clock
    this.anim.currentTime = this.t;
  }

  update(dtMs: number): void {
    this.t += dtMs;
    if (!this.anim) return;
    if (this.t >= this.total) this.stop();
    else this.anim.currentTime = this.t;
  }

  private stop(): void {
    this.anim?.cancel();
    this.anim = null;
    if (!this.el) return;
    if (this.params.kind === 'hit') releasePop(this.el); else recoiling.delete(this.el);
    this.el = null;
  }

  setParams(): void { /* one short play: an edit shows on the next fire */ }
  isComplete(): boolean { return this.t >= this.total; }
  destroy(): void { this.stop(); }
}

export const knockPrimitive: FxPrimitive<typeof SPECS> = {
  id: 'knock',
  params: SPECS,
  spawn: (ctx, params) => new KnockInstance(ctx, params),
};

registerPrimitive(knockPrimitive as FxPrimitive);
