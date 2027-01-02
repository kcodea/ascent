/**
 * HOW A BOARD GEM MOVES (R-GEM-TACTILE-01): the End Turn diamond and the Freeze diamond slide up out of their bronze socket
 * under the pointer, and a press drives them down past the rim until they hit the floor and knock.
 *
 * Michael tuned it on the "Gem button feel lab" page and locked these numbers on 2027-01-02. Pure: no DOM, no clock.
 * `z` is the gem's height in gem widths: 0 is level with the bronze, above 0 is out of the socket, below 0 is pushed in.
 */
export const GEM_FEEL = {
  /** How far out of the socket it slides under the pointer. */
  lift: 0.1,
  /** About how long that takes (ms), and how much it overshoots (0 to 1). */
  riseMs: 170, springy: 0.4,
  /** How deep a press goes, how long the push takes (ms), and the moment it resists first (ms). */
  depth: 0.12, sinkMs: 50, resistMs: 5,
  /** How hard the bronze jolts as the gem lands, and how much dust that shakes out. */
  jolt: 0.05, dust: 0.15,
  /** How far it stays sunk while it is dark (Shop frozen, a fight that cannot be touched). */
  staySunk: 0.08,
  /** Blue light in the gap, and how much the camera leans (1 = a raised gem moves up by its own height). */
  gapLight: 0.5, lean: 0.55,
} as const;
/** The numbers a tactile piece moves by. `z` and everything measured in lengths is a share of the piece's own size. */
export type Feel = { readonly [K in keyof typeof GEM_FEEL]: number };

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** The longest step the springs are solved in (s). */
const STEP = 0.002;
/** A press bottoms out for at least this long before it lets go (ms). */
const MIN_FLOOR_MS = 45;
/** The edges of a unit diamond, for the dust. */
const TIPS = [[0, -0.5], [0.5, 0], [0, 0.5], [-0.5, 0]] as const;

/**
 * What the gem is saying. A raised, lit gem can be pressed; a sunk, dark one is switched off or cannot be.
 *   shop   blue: End Turn, or Freeze          off    light out and sunk: the Shop is frozen (still pressable)
 *   fast   yellow: fast forward the fight     wait   grey and sunk: a press does nothing
 *   back   vivid blue: back to the Shop       ready  green: a Versus player is ready
 */
export type GemLook = 'shop' | 'off' | 'wait' | 'fast' | 'back' | 'ready';
export const sunkLook = (l: GemLook): boolean => l === 'off' || l === 'wait';

export interface Puff { x: number; y: number; /** 0 to 1 through its life. */ t: number; life: number; far: number; s: number; /** A mote of the gem's own light, not dust. */ lit?: boolean }
export type GemCue = 'hover' | 'hit' | 'up';

export class GemSpring {
  z = 0;
  /** The bronze's jolt. */
  k = 0;
  /** 0 to 1: the pointer's light, the landing flash, and how far the new look has faded in over the old one. */
  glow = 0; flash = 0; turn = 1;
  look: GemLook = 'shop'; was: GemLook = 'shop';
  dust: Puff[] = [];
  hover = false;
  /** Without motion (the system's "reduce motion"): the gem only changes its light. */
  still = false;
  protected v = 0;
  private kv = 0;
  private held = false;
  private stroke: { t: number; from: number; floor: number } | null = null; // floor: ms since it landed, or -1

  constructor(private readonly cue: (c: GemCue) => void, protected readonly random: () => number = Math.random, readonly feel: Feel = GEM_FEEL) {}

  /** Settle at once, with no movement (the first draw). */
  rest(): void { this.z = this.target(); this.v = 0; this.turn = 1; this.glow = this.glowTarget(); }
  /** Change what it says: the new picture fades over the old one, and the gem sinks or comes back up. */
  setLook(look: GemLook): void {
    if (look === this.look) return;
    const rising = sunkLook(this.look) && (look === 'fast' || look === 'back');
    this.was = this.look; this.look = look; this.turn = 0;
    if (rising) this.v += 1.1; // it pops up
  }
  setHover(on: boolean): void {
    if (this.hover === on) return;
    this.hover = on;
    if (on && !this.stroke) this.cue('hover');
  }
  /** The pointer goes down: the stroke starts, and the gem stays on the floor until `release`. */
  press(): void { this.held = true; this.stroke = { t: 0, from: this.z, floor: -1 }; }
  release(): void { this.held = false; }
  get pressing(): boolean { return !!this.stroke; }

  protected target(): number {
    if (this.still) return 0;
    const on = sunkLook(this.look), sit = on ? -this.feel.staySunk : 0;
    return this.hover ? sit + this.feel.lift * (on ? 0.6 : 1) : sit;
  }
  protected glowTarget(): number { return this.look === 'wait' ? 0 : this.hover ? 1 : this.look === 'off' ? 0.35 : 0; }

  /** Move on by `dt` seconds. False once everything has come to rest. */
  advance(dt: number): boolean {
    const n = Math.max(1, Math.ceil(dt / STEP));
    for (let i = 0; i < n; i++) this.step(dt / n);
    const moving = !!this.stroke || this.dust.length > 0 || this.flash > 0
      || Math.abs(this.v) > 1e-3 || Math.abs(this.target() - this.z) > 2e-4
      || Math.abs(this.kv) > 1e-3 || Math.abs(this.k) > 1e-4
      || 1 - this.turn > 0.01 || Math.abs(this.glowTarget() - this.glow) > 0.01;
    if (!moving) { this.rest(); this.k = 0; this.kv = 0; }
    return moving;
  }

  protected step(dt: number): void {
    const F = this.feel, s = this.stroke;
    if (s) {
      s.t += dt * 1000;
      const floor = this.still ? this.z : -F.depth, give = mix(s.from, floor, 0.16);
      if (s.floor < 0) {
        if (s.t < F.resistMs) this.z = mix(s.from, give, Math.sin((s.t / F.resistMs) * (Math.PI / 2)));
        else {
          const u = clamp((s.t - F.resistMs) / F.sinkMs, 0, 1);
          this.z = mix(give, floor, u * u * (1.6 - 0.6 * u));
          if (u >= 1) this.land(s);
        }
      } else {
        // Bottomed out: one tiny rebound off the floor, then it holds as long as the finger does.
        s.floor += dt * 1000;
        const b = Math.min(1, s.floor / 110);
        if (!this.still) this.z = -F.depth + F.depth * 0.13 * Math.sin(b * Math.PI) * (1 - b * 0.4);
        if (!this.held && s.floor > MIN_FLOOR_MS) { this.stroke = null; this.v = 0; this.cue('up'); }
      }
    } else {
      const w = 4.6 / (F.riseMs / 1000), damp = mix(1, 0.28, F.springy);
      this.v += ((this.target() - this.z) * w * w - 2 * damp * w * this.v) * dt;
      this.z += this.v * dt;
    }
    this.kv += (-this.k * 2600 - this.kv * 42) * dt;
    this.k += this.kv * dt;
    this.glow += (this.glowTarget() - this.glow) * Math.min(1, dt * 14);
    this.turn += (1 - this.turn) * Math.min(1, dt * 11);
    this.flash = Math.max(0, this.flash - dt / 0.42);
    if (this.dust.length) { for (const p of this.dust) p.t += dt / p.life; this.dust = this.dust.filter((p) => p.t < 1); }
  }

  private land(s: { floor: number }): void {
    s.floor = 0;
    this.flash = 1;
    this.cue('hit');
    if (this.still) return;
    this.z = -this.feel.depth;
    this.kv += this.feel.jolt * 62;
    this.puffs();
  }
  /** What the landing shakes out of the rim. */
  protected puffs(): void {
    for (let i = 0; i < Math.round(this.feel.dust * 26); i++) {
      const A = TIPS[i % 4]!, B = TIPS[(i + 1) % 4]!, u = this.random();
      this.dust.push({ x: mix(A[0], B[0], u), y: mix(A[1], B[1], u), t: 0, life: 0.45 + this.random() * 0.4, far: 0.18 + this.random() * 0.3, s: 0.09 + this.random() * 0.13 });
    }
    // Going back to the Shop, the light in the gem scatters off its rim. (A Skip has sparks of its own: `skip-sparks`.)
    if (this.look === 'back') for (let i = 0; i < 18; i++) {
      const a = ((i + this.random()) / 18) * Math.PI * 2, q = 0.5 / (Math.abs(Math.cos(a)) + Math.abs(Math.sin(a)));
      this.dust.push({ x: Math.cos(a) * q, y: Math.sin(a) * q, t: 0, life: 0.5 + this.random() * 0.45, far: 0.3 + this.random() * 0.3, s: 0.05 + this.random() * 0.05, lit: true });
    }
  }
}
