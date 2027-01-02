/**
 * HOW A GLASS PIECE MOVES (R-GLASS-TACTILE-01): Refresh is one thick puck of purple glass, a hero power is its art under a glass dome.
 * Both slide out of their bronze socket under the pointer and sink in on a press, like the gems (`gemSpring.ts`), and they are the
 * same piece as their art: glass and art rise and sink together.
 *
 * Michael tuned each one on the "Glass button feel lab" page and locked these numbers on 2027-01-02. Pure: no DOM, no clock.
 */
import { type Feel, type GemCue, GemSpring } from './gemSpring';

export type GlassKind = 'refresh' | 'hero';
export interface GlassLook {
  /** How strong the light lying on the glass is, and how much it follows the pointer. */
  shine: number; follow: number;
  /** How much the art slides under the glass as the piece moves. */
  deep: number;
  /** How strong the light standing round it is when it wants a press. */
  glow: number;
  /** Degrees the Refresh arrows turn on a press. */
  turnBy: number;
}
export const GLASS_FEEL: Record<GlassKind, Feel & GlassLook> = {
  refresh: { lift: 0.06, riseMs: 140, springy: 0.8, depth: 0.07, sinkMs: 50, resistMs: 5, jolt: 0.05, dust: 0, staySunk: 0.08, gapLight: 0.5, lean: 0.55, shine: 1.05, follow: 1, deep: 0.35, glow: 1.05, turnBy: 360 },
  hero: { lift: 0.07, riseMs: 170, springy: 0.4, depth: 0.04, sinkMs: 50, resistMs: 5, jolt: 0.04, dust: 0.05, staySunk: 0, gapLight: 0, lean: 0.7, shine: 0.45, follow: 0.2, deep: 0.35, glow: 0.9, turnBy: 0 },
};
/** Pitch of each one's press and release. */
export const GLASS_PITCH: Record<GlassKind, number> = { refresh: 1.1, hero: 0.7 };

export class GlassSpring extends GemSpring {
  readonly glass: GlassLook;
  /** 0 to 1: how far its art is turned down (it can't be paid for, or it is used). */
  dull = 0; dullTo = 0;
  /** Where the pointer is on it, -1 to 1 each way, and where the light on the glass has followed it to. */
  px = 0; py = 0; sx = 0; sy = 0;
  /** The Refresh arrows, in degrees. */
  spin = 0;
  /** No light of its own while it cannot be pressed yet (the Refresh cooldown, R-REFRESH-COOLDOWN-02). */
  quiet = false;
  private spinTo = 0;
  private spinV = 0;
  private latched = false;

  constructor(kind: GlassKind, cue: (c: GemCue) => void, random: () => number = Math.random) {
    super(cue, random, GLASS_FEEL[kind]);
    this.glass = GLASS_FEEL[kind];
  }
  override rest(): void { super.rest(); this.dull = this.dullTo; this.spin = this.spinTo = this.spinTo % 360; this.spinV = 0; }
  /** One press's worth of turn. */
  turnArrows(): void { if (!this.still) this.spinTo += this.glass.turnBy; }
  /** Aiming: it stays pushed in until the aim is over, whatever the pointer does. */
  latch(on: boolean): void {
    if (on === this.latched) return;
    this.latched = on;
    if (!on) super.release();
    else if (!this.pressing) super.press();
  }
  override press(): void { if (!this.latched) super.press(); }
  override release(): void { if (!this.latched) super.release(); }
  protected override glowTarget(): number { return this.quiet ? 0 : super.glowTarget(); }

  override advance(dt: number): boolean {
    let live = false;
    const q = this.hover ? this.glass.follow : 0;
    const ease = (now: number, to: number, sp: number): number => {
      const v = now + (to - now) * Math.min(1, dt * sp);
      if (Math.abs(to - v) <= 0.003) return to;
      live = true;
      return v;
    };
    this.dull = ease(this.dull, this.dullTo, 10);
    this.sx = ease(this.sx, this.px * q, 12);
    this.sy = ease(this.sy, this.py * q, 12);
    if (this.spin !== this.spinTo) {
      for (let left = dt; left > 1e-6; left -= 0.004) {
        const h = Math.min(0.004, left);
        this.spinV += ((this.spinTo - this.spin) * 170 - this.spinV * 17) * h;
        this.spin += this.spinV * h;
      }
      if (Math.abs(this.spinTo - this.spin) < 0.05 && Math.abs(this.spinV) < 0.5) { this.spin = this.spinTo = this.spinTo % 360; this.spinV = 0; } else live = true;
    }
    const spin = this.spin, to = this.spinTo, v = this.spinV, dull = this.dull;
    const moving = super.advance(dt); // (coming to rest settles everything: not what is still on its way)
    this.spin = spin; this.spinTo = to; this.spinV = v; this.dull = dull;
    return moving || live;
  }
  /** Dust from round the whole rim: `x`, `y` are the way out, 1 long. */
  protected override puffs(): void {
    const n = Math.round(this.feel.dust * 30);
    for (let i = 0; i < n; i++) {
      const a = ((i + this.random()) / n) * Math.PI * 2;
      this.dust.push({ x: Math.cos(a), y: Math.sin(a), t: 0, life: 0.45 + this.random() * 0.4, far: 0.1 + this.random() * 0.2, s: 0.07 + this.random() * 0.09 });
    }
  }
}
