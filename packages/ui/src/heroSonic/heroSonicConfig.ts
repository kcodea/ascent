/**
 * THE SOUND BARRIER HERO ATTACK (a RARE): its tuned values, its pure timeline, the pure wave geometry and the pure camera.
 *
 * Owner 2026-12-06 (picked from the approved motion sketch, `SOUND` in the attack sketch board): "the strike is visible
 * sound. Pressure rings travel to the target and the air ripples where they hit". The big look is a sonic boom: the hero
 * draws a breath, a cone of white vapour (a clean shock shell, not puffy clouds) bursts off the hero, the LIGHT lands
 * first and the thump hits a beat later.
 *
 * TWO VISUAL TIERS (a Rare has two, not four). The shared four map onto them here (`sonicLevel`): Tiers 1-2 play TIER 1,
 * Tiers 3-4 play TIER 2, so a knockout (which always forces the shared Tier 4) plays TIER 2.
 *  - TIER 1 (the sketch's tier II): the hero draws a short breath; two pressure rings (arc wavefronts) leave close
 *    together and cross the board. The first lands as a tick (the air ripples, the portrait wobbles); the second is THE
 *    impact.
 *  - TIER 2 (the sketch's tier IV): a deep breath; a sonic boom. A cone of white vapour bursts off the hero and one thick
 *    shock ring crosses the board. Its LIGHT lands first (a white flash, no sound yet); a beat later the THUMP lands
 *    (THE impact): rings of rippling air, a heavy shudder.
 *
 * THE BEATS (base ms before the playback speed): the shared damage formation (its end is this style's start); BREATH
 * (the total sinks into the hero, rings of air are drawn in, the hero swells); LAUNCH (each ring leaves with a whoomp,
 * the hero recoils); HIT (a ring before the last is a tick: FX and sound only); LIGHT (Tier 2: the flash, FX only);
 * THE IMPACT (the consequence lands ONCE, here). No hit-stop anywhere. Reduced motion: no rings, no shake, no zoom; the
 * numbers fade and the blow lands.
 *
 * Tuner convention (the Blast's): localStorage in DEV only, values clamped on write and on load; production always
 * plays DEFAULTS.
 */
import { configStore } from '../heroAttack/configStore';
import { clamp, type Pt } from '../heroAttack/easing';
import {
  HERO_ATTACK_TIER_THRESHOLDS, reducedAttackTimeline, attackTier, type AttackTierContext, type TierNum,
} from '../heroAttack/tiers';

export type { TierNum };

/** The two visual tiers of a Rare. */
export const SONIC_LEVELS = ['small', 'big'] as const;
export type SonicLevel = (typeof SONIC_LEVELS)[number];

/** The shared four tiers onto this Rare's two: shared Tiers 1-2 play Tier 1, Tiers 3-4 play Tier 2 (a knockout forces Tier 4, so it plays Tier 2). */
export function sonicLevel(tier: TierNum): SonicLevel { return tier >= 3 ? 'big' : 'small'; }

/** The per-level dials. A config key is `small` / `big` + one of these. */
export const SONIC_LEVEL_SUFFIXES = [
  'ReadyMs', 'FlightMs', 'Rings', 'GapMs', 'Thick', 'Span', 'Swell', 'Wobble', 'Ripples',
  'Shake', 'Zoom', 'Punch', 'SettleMs', 'Dim',
] as const;
export type SonicLevelSuffix = (typeof SONIC_LEVEL_SUFFIXES)[number];
type LevelKey = `${SonicLevel}${SonicLevelSuffix}`;

interface GlobalConfig {
  tier2At: number; tier3At: number; tier4At: number;
  absorbMs: number;
  recoilPx: number;
  breathMotes: number;
  echoes: number;
  shade: number;
  coneLeadMs: number;
  coneMs: number;
  coneReach: number;
  coneSpread: number;
  coneStreaks: number;
  lagMs: number;
  flashAlpha: number;
  rippleMs: number;
  rippleReach: number;
  knockPx: number;
  squash: number;
  wobbleHz: number;
  wobbleMs: number;
  shakeMs: number;
  zoomOutMs: number;
  reducedFadeMs: number;
  colorWave: string;
  colorCore: string;
  colorShade: string;
  colorVapour: string;
  colorPlayer: string;
  colorFoe: string;
  sfxBreathClip: string; sfxBreathGain: number; sfxBreathRate: number;
  sfxWhoompClip: string; sfxWhoompGain: number; sfxWhoompRate: number;
  sfxBoomClip: string; sfxBoomGain: number; sfxBoomRate: number;
  sfxThumpClip: string; sfxThumpGain: number; sfxThumpRate: number;
  sfxSmackClip: string; sfxSmackGain: number; sfxSmackRate: number;
  sfxDuck: number;
  previewDamage: number;
  previewParts: number;
}
export type HeroSonicConfig = GlobalConfig & Record<LevelKey, number>;

export const HERO_SONIC_COLOR_KEYS = ['colorWave', 'colorCore', 'colorShade', 'colorVapour', 'colorPlayer', 'colorFoe'] as const;
export const HERO_SONIC_CLIP_KEYS = ['sfxBreathClip', 'sfxWhoompClip', 'sfxBoomClip', 'sfxThumpClip', 'sfxSmackClip'] as const;
export type HeroSonicStrKey = (typeof HERO_SONIC_COLOR_KEYS)[number] | (typeof HERO_SONIC_CLIP_KEYS)[number];
export type HeroSonicNumKey = Exclude<keyof HeroSonicConfig, HeroSonicStrKey>;

/** Tier 1, Tier 2 per suffix. */
const LEVEL_DEFAULTS: Record<SonicLevelSuffix, [number, number]> = {
  ReadyMs: [300, 480],
  FlightMs: [460, 520],
  Rings: [2, 1],
  GapMs: [120, 120],
  Thick: [1, 1.7],
  Span: [1.9, 2.6],
  Swell: [0.035, 0.07],
  Wobble: [0.07, 0.12],
  Ripples: [2, 3],
  Shake: [5, 14],
  Zoom: [0.025, 0.04],
  Punch: [0.012, 0.03],
  SettleMs: [380, 520],
  Dim: [0.1, 0.24],
};

export const SONIC_LEVEL_RANGES: Record<SonicLevelSuffix, [number, number, number]> = {
  ReadyMs: [120, 1200, 10],
  FlightMs: [150, 1400, 10],
  Rings: [1, 4, 1],
  GapMs: [40, 400, 5],
  Thick: [0.3, 3, 0.05],
  Span: [0.6, 5, 0.05],
  Swell: [0, 0.2, 0.005],
  Wobble: [0, 0.3, 0.005],
  Ripples: [0, 5, 1],
  Shake: [0, 30, 0.5],
  Zoom: [0, 0.1, 0.002],
  Punch: [0, 0.08, 0.001],
  SettleMs: [0, 1500, 10],
  Dim: [0, 0.6, 0.01],
};

const levelDefaults = Object.fromEntries(SONIC_LEVELS.flatMap((l, i) => SONIC_LEVEL_SUFFIXES.map((s) => [`${l}${s}`, LEVEL_DEFAULTS[s][i]]))) as Record<LevelKey, number>;

export const HERO_SONIC_DEFAULTS: HeroSonicConfig = {
  ...HERO_ATTACK_TIER_THRESHOLDS,
  absorbMs: 180,
  recoilPx: 10,
  breathMotes: 14,
  echoes: 3,
  shade: 0.3,
  coneLeadMs: 40,
  coneMs: 640,
  coneReach: 2.6,
  coneSpread: 0.62,
  coneStreaks: 9,
  lagMs: 300,
  flashAlpha: 0.75,
  rippleMs: 620,
  rippleReach: 1.5,
  knockPx: 10,
  squash: 0.05,
  wobbleHz: 9,
  wobbleMs: 520,
  shakeMs: 420,
  zoomOutMs: 380,
  reducedFadeMs: 260,
  colorWave: '#a9d8ff',
  colorCore: '#ffffff',
  colorShade: '#0a0518',
  colorVapour: '#e6f2ff',
  colorPlayer: '#cfe8ff',
  colorFoe: '#ffb08a',
  sfxBreathClip: 'fx/sonic-breath', sfxBreathGain: 0.55, sfxBreathRate: 1,
  sfxWhoompClip: 'fx/sonic-whoomp', sfxWhoompGain: 0.6, sfxWhoompRate: 1,
  sfxBoomClip: 'fx/sonic-boom', sfxBoomGain: 0.8, sfxBoomRate: 1,
  sfxThumpClip: 'fx/sonic-thump', sfxThumpGain: 0.85, sfxThumpRate: 1,
  sfxSmackClip: 'smack2', sfxSmackGain: 0.3, sfxSmackRate: 0.9,
  sfxDuck: 0.6,
  previewDamage: 12,
  previewParts: 4,
  ...levelDefaults,
};

const GLOBAL_RANGES: Record<Exclude<keyof GlobalConfig, HeroSonicStrKey>, [number, number, number]> = {
  tier2At: [2, 40, 1], tier3At: [2, 60, 1], tier4At: [2, 80, 1],
  absorbMs: [60, 600, 10],
  recoilPx: [0, 40, 1],
  breathMotes: [0, 24, 1],
  echoes: [0, 3, 1],
  shade: [0, 1, 0.01],
  coneLeadMs: [0, 200, 5],
  coneMs: [200, 1500, 10],
  coneReach: [1, 6, 0.05],
  coneSpread: [0.2, 1.2, 0.01],
  coneStreaks: [0, 16, 1],
  lagMs: [0, 800, 10],
  flashAlpha: [0, 1, 0.01],
  rippleMs: [150, 1500, 10],
  rippleReach: [0.5, 4, 0.05],
  knockPx: [0, 60, 1],
  squash: [0, 0.3, 0.01],
  wobbleHz: [2, 20, 0.5],
  wobbleMs: [100, 1500, 10],
  shakeMs: [0, 1200, 10],
  zoomOutMs: [60, 1500, 10],
  reducedFadeMs: [60, 1000, 10],
  sfxBreathGain: [0, 2, 0.05], sfxBreathRate: [0.5, 2.5, 0.01],
  sfxWhoompGain: [0, 2, 0.05], sfxWhoompRate: [0.5, 2.5, 0.01],
  sfxBoomGain: [0, 2, 0.05], sfxBoomRate: [0.5, 2.5, 0.01],
  sfxThumpGain: [0, 2, 0.05], sfxThumpRate: [0.5, 2.5, 0.01],
  sfxSmackGain: [0, 2, 0.05], sfxSmackRate: [0.5, 2.5, 0.01],
  sfxDuck: [0, 1, 0.05],
  previewDamage: [1, 60, 1],
  previewParts: [1, 8, 1],
};

/** [min, max, step] per numeric key. Values outside are clamped on write AND on load. */
export const HERO_SONIC_RANGES: Record<HeroSonicNumKey, [number, number, number]> = {
  ...GLOBAL_RANGES,
  ...(Object.fromEntries(SONIC_LEVELS.flatMap((l) => SONIC_LEVEL_SUFFIXES.map((s) => [`${l}${s}`, SONIC_LEVEL_RANGES[s]]))) as Record<LevelKey, [number, number, number]>),
};

/** The hard ceilings a plan never exceeds, whatever the sliders say. */
export const SONIC_CAPS = { rings: 4, ripples: 5, shakePx: 30, zoom: 0.1 } as const;

const store = configStore<HeroSonicConfig>({
  key: 'ascent.herosonic.v1', defaults: HERO_SONIC_DEFAULTS, ranges: HERO_SONIC_RANGES,
  colorKeys: HERO_SONIC_COLOR_KEYS, clipKeys: HERO_SONIC_CLIP_KEYS, previewKeys: ['previewDamage', 'previewParts'],
});
/** The store itself (the tuner reads and writes through it). */
export const heroSonicStore = store;
export const getHeroSonicConfig = store.get;
export const clampHeroSonicValue = store.clamp;
export const sanitizeHeroSonicConfig = store.sanitize;
export const setHeroSonicValue = store.set;
export const resetHeroSonicConfig = store.reset;
export const heroSonicConfigJson = store.json;
/** The tuners' preview speed hook (Recruit + the Collection read one per style). Always 1: the Rare tuners have none. */
export function heroSonicPreviewSpeed(): number { return 1; }

/** One level's dials, read out of the config. */
export function sonicLevelDials(level: SonicLevel, c: HeroSonicConfig = store.get()): Record<SonicLevelSuffix, number> {
  return Object.fromEntries(SONIC_LEVEL_SUFFIXES.map((s) => [s, c[`${level}${s}`]])) as Record<SonicLevelSuffix, number>;
}

// ─── the pure plan ─────────────────────────────────────────────────────────────────────────────────────────────

/** The reference distance flight times are tuned at (a 1080p board, corner to corner). */
export const SONIC_REF_DISTANCE = 1600;

/** The flight for a distance: the level's time, scaled gently by the distance (a sandbox box stays readable). */
export function sonicFlightMs(distance: number, levelMs: number): number {
  const d = Number.isFinite(distance) && distance > 0 ? distance : SONIC_REF_DISTANCE;
  return Math.round(levelMs * clamp(Math.sqrt(d / SONIC_REF_DISTANCE), 0.62, 1.15));
}

export interface SonicPlanInput extends AttackTierContext {
  /** When the style's own attack starts: the end of the shared damage formation. */
  leadIn?: number;
  total: number;
  distance: number;
  reduced?: boolean;
}

export interface SonicPlan {
  reduced: boolean;
  /** The SHARED tier (1..4), from `attackTier` (a knockout is 4). */
  tier: TierNum;
  /** This Rare's visual tier. */
  level: SonicLevel;
  /** 0..1 across the shared tiers (the damage formation's pop reads it). */
  k: number;
  total: number;
  /** The breath starts (the end of the formation). */
  chargeAt: number;
  absorbEnd: number;
  /** Each ring leaves the hero. */
  launches: number[];
  /** Each ring reaches the struck hero (its light, for Tier 2). */
  arrivals: number[];
  /** The rings that land BEFORE the impact (ticks: FX and sound only). */
  hits: number[];
  /** Tier 2: the vapour cone bursts off the hero (null at Tier 1). */
  coneAt: number | null;
  /** Tier 2: the light lands (the flash; the thump follows `lagMs` later). Null at Tier 1. */
  lightAt: number | null;
  impactAt: number;
  endAt: number;
  flightMs: number;
  thick: number;
  span: number;
  swell: number;
  wobble: number;
  ripples: number;
  shakePx: number;
  zoom: number;
  punch: number;
  dim: number;
}

/** The whole Sound Barrier, in base ms. Pure and deterministic. */
export function sonicPlan(input: SonicPlanInput, c: HeroSonicConfig = store.get()): SonicPlan {
  const total = Math.max(0, Math.round(input.total));
  const tier = attackTier(total, input, c); // a knockout always plays the shared Tier 4 (heroAttack/tiers.ts)
  const level = sonicLevel(tier);
  const L = sonicLevelDials(level, c);
  const k = (tier - 1) / 3;
  if (input.reduced) {
    const r = reducedAttackTimeline(input.leadIn ?? 0, c.reducedFadeMs);
    const at = r.impactAt;
    return {
      reduced: true, tier, level, k, total, chargeAt: at, absorbEnd: at, launches: [], arrivals: [at], hits: [], coneAt: null, lightAt: null,
      impactAt: at, endAt: r.endAt, flightMs: 0, thick: 0, span: 0, swell: 0, wobble: 0, ripples: 0, shakePx: 0, zoom: 0, punch: 0, dim: 0,
    };
  }
  const chargeAt = Math.max(0, input.leadIn ?? 0);
  const absorbEnd = chargeAt + c.absorbMs;
  const first = chargeAt + Math.max(L.ReadyMs, c.absorbMs);
  const flightMs = sonicFlightMs(input.distance, L.FlightMs);
  const big = level === 'big';
  // Tier 2 is ONE shock ring (the boom); Tier 1 the level's rings, close together.
  const n = big ? 1 : clamp(Math.round(L.Rings), 1, SONIC_CAPS.rings);
  const launches = Array.from({ length: n }, (_, i) => first + i * Math.round(L.GapMs));
  const arrivals = launches.map((at) => at + flightMs);
  const coneAt = big ? Math.max(chargeAt, first - c.coneLeadMs) : null;
  const lightAt = big ? arrivals[0]! : null;
  // THE light lands first, the thump a beat later (Tier 2); Tier 1's impact is the last ring.
  const impactAt = big ? lightAt! + Math.round(c.lagMs) : arrivals[n - 1]!;
  const hits = big ? [] : arrivals.slice(0, -1);
  const endAt = impactAt + Math.max(c.zoomOutMs * 0.8, 300) + L.SettleMs;
  return {
    reduced: false, tier, level, k, total, chargeAt, absorbEnd, launches, arrivals, hits, coneAt, lightAt, impactAt, endAt, flightMs,
    thick: L.Thick, span: L.Span, swell: L.Swell, wobble: L.Wobble, ripples: Math.round(clamp(L.Ripples, 0, SONIC_CAPS.ripples)),
    shakePx: clamp(L.Shake, 0, SONIC_CAPS.shakePx), zoom: clamp(L.Zoom, 0, SONIC_CAPS.zoom), punch: L.Punch, dim: L.Dim,
  };
}

export type SonicCueKind = 'charge' | 'cone' | 'launch' | 'hit' | 'light' | 'impact' | 'end';
export interface SonicCue { at: number; kind: SonicCueKind; i: number }

/** Every beat the runner fires, in time order (a tick or the light precedes the impact on a tie). */
export function sonicCues(p: SonicPlan): SonicCue[] {
  const out: SonicCue[] = [];
  if (!p.reduced) {
    out.push({ at: p.chargeAt, kind: 'charge', i: 0 });
    if (p.coneAt !== null) out.push({ at: p.coneAt, kind: 'cone', i: 0 });
    p.launches.forEach((at, i) => out.push({ at, kind: 'launch', i }));
    p.hits.forEach((at, i) => out.push({ at, kind: 'hit', i }));
    if (p.lightAt !== null) out.push({ at: p.lightAt, kind: 'light', i: 0 });
  }
  out.push({ at: p.impactAt, kind: 'impact', i: 0 });
  out.push({ at: p.endAt, kind: 'end', i: 0 });
  const order: Record<SonicCueKind, number> = { charge: 0, cone: 1, launch: 2, hit: 3, light: 4, impact: 5, end: 6 };
  return out.sort((a, b) => a.at - b.at || order[a.kind] - order[b.kind]);
}

// ─── the wave geometry (pure) ──────────────────────────────────────────────────────────────────────────────────

/** A ring's progress over its flight: it snaps off the hero and keeps nearly its speed (sound does not slow). */
export const waveEase = (u: number): number => { const t = Math.min(1, Math.max(0, Number.isFinite(u) ? u : 0)); return 0.8 * t + 0.2 * (1 - (1 - t) * (1 - t)); };

export interface WaveFront {
  /** The ring's radius about the striker's centre. */
  r: number;
  /** Half the arc's angle (radians) about the heading. */
  half: number;
  /** 0..1: the ring fading as it passes through the struck hero. */
  alpha: number;
}

/**
 * Where a ring is `t` ms after it left: its radius (from just off the striker's rim to the struck hero's centre on the
 * arrival, then a little beyond as it fades), and its angular half-width. The arc's half LENGTH grows from about the
 * striker's radius to `span` struck radii at the arrival, so the front widens as it travels like a real wavefront but
 * stays focused on the target on any board size. Pure.
 */
export function waveAt(t: number, flightMs: number, dist: number, aRadius: number, radius: number, span: number): WaveFront {
  const r0 = Math.min(dist * 0.5, aRadius * 1.02);
  const F = Math.max(1, flightMs);
  const u = t / F;
  let r: number;
  let alpha = 1;
  if (u <= 1) r = r0 + (dist - r0) * waveEase(u);
  else {
    // Past the arrival it runs on at its arrival speed for a short while, fading out through the portrait.
    const v = ((dist - r0) * 0.8) / F;
    const over = t - F;
    r = dist + v * over;
    alpha = Math.max(0, 1 - over / 140);
  }
  if (u < 0.08) alpha *= Math.max(0, u / 0.08);
  const lenHalf = aRadius * 1.1 + (radius * span - aRadius * 1.1) * Math.min(1, Math.max(0, (r - r0) / Math.max(1, dist - r0)));
  const half = Math.min(1.1, lenHalf / Math.max(1, r));
  return { r, half, alpha };
}

// ─── the camera (pure) ─────────────────────────────────────────────────────────────────────────────────────────

const springAt = (ms: number, hz: number, tau: number): number => (ms < 0 ? 0 : Math.exp(-ms / tau) * Math.cos(2 * Math.PI * hz * (ms / 1000)));
const sine = (u: number): number => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, u)));

/**
 * The camera at sequence time `t`: a push in through the breath, a kick BACK off the striker on each launch (Tier 2:
 * harder, on the cone), a small shove along the blow on each tick ring and the light, and on the impact a punch and a
 * SHUDDER along the blow (a pressure wave, a damped sine, not a random shake), settling back. Deterministic. Pure.
 */
export function sonicCameraAt(p: SonicPlan, c: HeroSonicConfig, t: number, dir: Pt = { x: 1, y: 0 }): { zoom: number; x: number; y: number } {
  if (p.reduced) return { zoom: 1, x: 0, y: 0 };
  const first = p.launches[0] ?? p.impactAt;
  let z = 0;
  if (t >= p.chargeAt && t < p.impactAt) z += p.zoom * sine((t - p.chargeAt) / Math.max(1, first - p.chargeAt));
  else if (t >= p.impactAt) z += (p.zoom + p.punch) * Math.exp(-(t - p.impactAt) / Math.max(1, c.zoomOutMs / 4));
  if (p.lightAt !== null && t >= p.lightAt && t < p.impactAt) z += p.punch * 0.35 * Math.exp(-(t - p.lightAt) / 60);
  let x = 0, y = 0;
  const kick = (at: number, amp: number, tau: number, hz: number): void => {
    const s = springAt(t - at, hz, tau);
    x += dir.x * amp * s; y += dir.y * amp * s;
  };
  for (const at of p.launches) kick(at, -p.shakePx * (p.coneAt !== null ? 0.3 : 0.15), 50, 12);
  p.hits.forEach((at) => kick(at, p.shakePx * 0.35, 50, 16));
  if (p.lightAt !== null) kick(p.lightAt, p.shakePx * 0.12, 30, 20);
  kick(p.impactAt, p.shakePx, Math.max(1, c.shakeMs / 4), 14);
  return { zoom: 1 + Math.max(0, z), x, y };
}

/** Where the camera anchors: the striker through the breath, riding the wave, the struck hero from its arrival. */
export function sonicCameraFocus(p: SonicPlan, t: number, a: Pt, d: Pt): Pt {
  const first = p.launches[0] ?? p.impactAt;
  const land = p.arrivals[0] ?? p.impactAt;
  if (t <= first) return a;
  if (t >= land) return d;
  const e = sine((t - first) / Math.max(1, land - first));
  return { x: a.x + (d.x - a.x) * e, y: a.y + (d.y - a.y) * e };
}

/**
 * The struck portrait's JELLY WOBBLE `ms` after a ring lands (the sketch's rippling face, done with a transform): a skew
 * and a squash that ring at `hz` and die away over `durMs`. Returns the skew (radians) and the squash (a fraction).
 */
export function wobbleAt(ms: number, amp: number, hz: number, durMs: number): { skew: number; squash: number } {
  if (ms < 0 || ms > durMs || amp <= 0) return { skew: 0, squash: 0 };
  const env = Math.pow(1 - ms / durMs, 2);
  const ph = 2 * Math.PI * hz * (ms / 1000);
  return { skew: amp * env * Math.sin(ph), squash: amp * 0.6 * env * Math.sin(ph + Math.PI / 2) };
}
