/**
 * THE THREE TARGETING POINTERS (owner 2027-01-01: "I like all of these settings", "locking these in as the defaults"; Default and Ruby re-tuned by him later that evening).
 * These numbers are Michael's own, tuned on his page; do not round, tidy or re-tune them (R-AIM-POINTER-01).
 */
export type AimLook = 'spell' | 'hero' | 'ruby';

export interface LookSpec {
  /** Ramp from the deep shade to the white-hot edge. */ pal: readonly [string, string, string, string, string];
  /** `spear` swells toward the head, `ribbon` is widest before its middle. */ body: 'spear' | 'ribbon';
  /** `one`: the sheet runs into its own barbed head. `point`: it closes to a thin point inside a ring. */ tip: 'one' | 'point';
  /** How long the thin point is, as a share of the line. */ ptlen: number;
  /** The thickness of the ring around the point. */ ringw: number;
  /** The ring on a valid minion: fit to the card, seconds to arrive, turn speed, brightness. */
  markfit: number; markin: number; markspeed: number; markglow: number;
  /** The mist where the line forms: amount and spread. */ srcamt: number; srcsize: number;
  /** Head size against the line. */ head: number;
  /** Seconds to form. */ form: number;
  /** `shot`: a pulse races down it. `pack`: it squeezes thin, then snaps in. */ fire: 'shot' | 'pack';
  /** Seconds to reach the target, how much it speeds up, hit size, seconds the hit lasts. */
  ftime: number; fcurve: number; fsize: number; fafter: number;
  size: number; lift: number; pop: number; bow: number; whip: number;
  pulse: number; fill: number; edge: number; line: number; depth: number; etch: number; flow: number; glow: number; shadow: number;
}

export const LOOKS: Readonly<Record<AimLook, LookSpec>> = {
  spell: {
    pal: ['#02188a', '#0a63f5', '#27a6ff', '#8fdcff', '#f2fcff'], body: 'spear', tip: 'one', ptlen: 0.56, ringw: 1,
    markfit: 0.94, markin: 0.15, markspeed: 1, markglow: 2, srcamt: 1, srcsize: 0.4, head: 1.15, form: 0.25,
    fire: 'shot', ftime: 0.06, fcurve: 2, fsize: 0.3, fafter: 0.15, size: 0.6, lift: 0.46, pop: 0.55, bow: 0, whip: 0.1,
    pulse: 0.45, fill: 1, edge: 0.8, line: 0.8, depth: 0.3, etch: 0.1, flow: 1, glow: 0.8, shadow: 0.42,
  },
  hero: {
    pal: ['#7a3000', '#e57600', '#ffb01c', '#ffe08a', '#fffbe8'], body: 'ribbon', tip: 'one', ptlen: 0.08, ringw: 0.4,
    markfit: 0.92, markin: 0.15, markspeed: 1.6, markglow: 1.85, srcamt: 1.15, srcsize: 0.5, head: 0.95, form: 0.25,
    fire: 'shot', ftime: 0.1, fcurve: 1.4, fsize: 0.35, fafter: 0.25, size: 0.65, lift: 0.34, pop: 0.3, bow: 0, whip: 0.1,
    pulse: 0.05, fill: 0.9, edge: 0.45, line: 0.8, depth: 0.55, etch: 0, flow: 0.2, glow: 1.05, shadow: 0.24,
  },
  ruby: {
    pal: ['#5c000c', '#d80018', '#ff1f35', '#ff9a94', '#fff1ee'], body: 'spear', tip: 'point', ptlen: 0.2, ringw: 1.6,
    markfit: 0.94, markin: 0.15, markspeed: 0, markglow: 1.75, srcamt: 1.9, srcsize: 0.45, head: 0.95, form: 0.3,
    fire: 'pack', ftime: 0.1, fcurve: 1.9, fsize: 0.45, fafter: 0.3, size: 0.65, lift: 0.34, pop: 0.45, bow: 0.12, whip: 0,
    pulse: 0, fill: 1, edge: 0.5, line: 0.8, depth: 0.1, etch: 0.05, flow: 1.6, glow: 0.7, shadow: 0.4,
  },
};

/** The aim effect a hero power or Equipment asks for (the gold pointer). Not an authored def: without WebGL 2 the aim
 *  falls back to `spell-target`, as any unknown id does. */
export const HERO_AIM_DEF_ID = 'hero-target';
export const lookOf = (defId: string): AimLook => (defId === 'ruby-target' ? 'ruby' : defId === HERO_AIM_DEF_ID ? 'hero' : 'spell');
/** Distance to the eye: a smaller number pops further out of the screen. */
export const eyeOf = (v: LookSpec): number => 2600 + (640 - 2600) * v.pop;
