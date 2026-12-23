import { claimPop, releasePop } from './react';

/** One additive, transform-only animation on a real element, driven by an effect's own clock (so it slows and races with it). */
export class Nudge {
  private anim: Animation | null;
  constructor(private el: HTMLElement | null, frames: Keyframe[], private readonly ms: number, private readonly from: number, private readonly pop: boolean) {
    if (el && pop) claimPop(el);
    this.anim = el ? el.animate(frames, { duration: ms, fill: 'none', composite: 'add' }) : null;
    this.anim?.pause();
  }

  at(t: number): void {
    if (!this.anim) return;
    if (t - this.from >= this.ms) this.stop();
    else this.anim.currentTime = Math.max(0, t - this.from);
  }

  stop(): void {
    this.anim?.cancel();
    this.anim = null;
    if (this.el && this.pop) releasePop(this.el);
    this.el = null;
  }
}
