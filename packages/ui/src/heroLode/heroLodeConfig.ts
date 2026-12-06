/**
 * THE LODESTONE HERO ATTACK (an EPIC): its tuned values, its pure timeline and its pure camera.
 *
 * The owner approved the motion sketch (`LODE` in the attack sketch board, 2026-12-06). He called the first version the
 * weakest of the batch; this is the rebuilt one he approved: the two heroes become the poles of a magnet (the striker
 * blue, the struck hero red, a clean ring and a soft glow on each portrait), and about two thousand fine steel filings
 * across the board swing into the TRUE field lines in a wave from the striker to the target (the classic iron filings
 * on paper). The field is computed from the real portraits (`heroLodeField.ts`), so it works both ways on any screen.
 *
 * FOUR LOOKS (an Epic has one per shared tier; a knockout forces Tier 4):
 *  - TIER 1: the poles light up; a band of filings between the heroes swings into line; ONE pulse of force runs down
 *    the central field line into the target (the impact).
 *  - TIER 2: the whole board aligns; THREE pulses run down three field lines and land together (the impact).
 *  - TIER 3: the board aligns, then the filings near the heroes LIFT off and stream along the curved field lines into
 *    the target as streaks of light; steel needles bristle up round the struck portrait on the hit, then lie down.
 *  - TIER 4: the field charges until every filing trembles; then the POLARITY FLIPS: the poles swap colour, every
 *    filing swings round in a wave off the striker, and the whole board pours along the field into the target behind a
 *    shockwave. The impact throws a shock ring across the board and the needles bristle.
 *
 * THE BEATS (base ms before the playback speed): the shared damage formation (its end is this style's start); CHARGE
 * (the total sinks into the striker and the poles light); ALIGN (the wave of filings); PULSE (Tiers 1-2: each pulse
 * leaves the striker; FX and sound only); STREAM (Tier 3: the lift-off); TREMBLE, FLIP, POUR (Tier 4); THE IMPACT (the
 * consequence lands ONCE, here). No hit-stop anywhere. Reduced motion: no field, no shake, no zoom; the numbers fade
 * and the blow lands.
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

/** The four looks (one per shared tier). A config key is a level + a suffix: `t3StreamAt`. */
export const LODE_LEVELS = ['t1', 't2', 't3', 't4'] as const;
export type LodeLevel = (typeof LODE_LEVELS)[number];

/** The per-look dials. */
export const LODE_LEVEL_SUFFIXES = [
  'ImpactMs', 'AlignMs', 'Band', 'Pulses', 'PulseAt', 'PulseGap', 'StreamAt', 'Rivers', 'Needles', 'NeedleLen',
  'Glow', 'Shake', 'Zoom', 'Punch', 'SettleMs', 'Dim',
] as const;
export type LodeLevelSuffix = (typeof LODE_LEVEL_SUFFIXES)[number];
type LevelKey = `${LodeLevel}${LodeLevelSuffix}`;

interface GlobalConfig {
  tier2At: number; tier3At: number; tier4At: number;
  absorbMs: number;
  poleMs: number;
  alignAt: number;
  swingMs: number;
  maxFilings: number;
  density: number;
  filingLen: number;
  filingWidth: number;
  filingShade: number;
  chains: number;
  chainGap: number;
  bandFeather: number;
  pulseTail: number;
  pulseWidth: number;
  riverTail: number;
  riverWidth: number;
  streamSpread: number;
  liftReach: number;
  trembleAt: number;
  flipAt: number;
  flipSpread: number;
  flipSwing: number;
  pourAt: number;
  shockReach: number;
  fadeMs: number;
  flashAlpha: number;
  swellPx: number;
  leanPx: number;
  knockPx: number;
  squash: number;
  shakeMs: number;
  zoomOutMs: number;
  reducedFadeMs: number;
  colorFiling: string;
  colorPulse: string;
  colorNorth: string;
  colorSouth: string;
  colorShade: string;
  colorPlayer: string;
  colorFoe: string;
  sfxHumClip: string; sfxHumGain: number; sfxHumRate: number;
  sfxSweepClip: string; sfxSweepGain: number; sfxSweepRate: number;
  sfxFlipClip: string; sfxFlipGain: number; sfxFlipRate: number;
  sfxClangClip: string; sfxClangGain: number; sfxClangRate: number;
  sfxHitClip: string; sfxHitGain: number; sfxHitRate: number;
  sfxDuck: number;
  previewDamage: number;
  previewParts: number;
}
export type HeroLodeConfig = GlobalConfig & Record<LevelKey, number>;

export const HERO_LODE_COLOR_KEYS = ['colorFiling', 'colorPulse', 'colorNorth', 'colorSouth', 'colorShade', 'colorPlayer', 'colorFoe'] as const;
export const HERO_LODE_CLIP_KEYS = ['sfxHumClip', 'sfxSweepClip', 'sfxFlipClip', 'sfxClangClip', 'sfxHitClip'] as const;
export type HeroLodeStrKey = (typeof HERO_LODE_COLOR_KEYS)[number] | (typeof HERO_LODE_CLIP_KEYS)[number];
export type HeroLodeNumKey = Exclude<keyof HeroLodeConfig, HeroLodeStrKey>;

/** Tier 1, 2, 3, 4 per suffix (ms are after the charge starts, the end of the damage formation). */
const LEVEL_DEFAULTS: Record<LodeLevelSuffix, [number, number, number, number]> = {
  ImpactMs: [820, 1020, 1300, 2120],
  AlignMs: [320, 320, 320, 360],
  Band: [1.6, 0, 0, 0],
  Pulses: [1, 3, 0, 0],
  PulseAt: [500, 620, 0, 0],
  PulseGap: [80, 80, 80, 80],
  StreamAt: [0, 0, 720, 0],
  Rivers: [0, 0, 3, 3],
  Needles: [12, 16, 30, 36],
  NeedleLen: [0.5, 0.6, 1, 1.2],
  Glow: [1, 1, 1, 1.1],
  Shake: [4, 7, 10, 17],
  Zoom: [0.022, 0.03, 0.04, 0.055],
  Punch: [0.012, 0.018, 0.026, 0.04],
  SettleMs: [780, 880, 1200, 1180],
  Dim: [0.22, 0.28, 0.34, 0.42],
};

export const LODE_LEVEL_RANGES: Record<LodeLevelSuffix, [number, number, number]> = {
  ImpactMs: [400, 3500, 10],
  AlignMs: [0, 1200, 10],
  Band: [0, 6, 0.05],
  Pulses: [0, 5, 1],
  PulseAt: [0, 2500, 10],
  PulseGap: [0, 400, 5],
  StreamAt: [0, 3000, 10],
  Rivers: [0, 4, 1],
  Needles: [0, 48, 1],
  NeedleLen: [0, 2, 0.05],
  Glow: [0.2, 2, 0.05],
  Shake: [0, 30, 0.5],
  Zoom: [0, 0.1, 0.002],
  Punch: [0, 0.08, 0.001],
  SettleMs: [200, 2500, 10],
  Dim: [0, 0.7, 0.01],
};

const levelDefaults = Object.fromEntries(LODE_LEVELS.flatMap((l, i) => LODE_LEVEL_SUFFIXES.map((s) => [`${l}${s}`, LEVEL_DEFAULTS[s][i]]))) as Record<LevelKey, number>;

export const HERO_LODE_DEFAULTS: HeroLodeConfig = {
  ...HERO_ATTACK_TIER_THRESHOLDS,
  absorbMs: 180,
  poleMs: 250,
  alignAt: 120,
  swingMs: 240,
  maxFilings: 2000,
  density: 1,
  filingLen: 1,
  filingWidth: 1,
  filingShade: 0.55,
  chains: 0.85,
  chainGap: 9,
  bandFeather: 0.75,
  pulseTail: 150,
  pulseWidth: 1,
  riverTail: 130,
  riverWidth: 0.8,
  streamSpread: 260,
  liftReach: 4,
  trembleAt: 600,
  flipAt: 1050,
  flipSpread: 350,
  flipSwing: 280,
  pourAt: 1480,
  shockReach: 9,
  fadeMs: 600,
  flashAlpha: 0.7,
  swellPx: 0.04,
  leanPx: 10,
  knockPx: 12,
  squash: 0.06,
  shakeMs: 420,
  zoomOutMs: 420,
  reducedFadeMs: 260,
  colorFiling: '#dfe8ff',
  colorPulse: '#cfe0ff',
  colorNorth: '#6fb0ff',
  colorSouth: '#ff6a5c',
  colorShade: '#060912',
  colorPlayer: '#cfe0ff',
  colorFoe: '#ffb08a',
  sfxHumClip: 'fx/lode-hum', sfxHumGain: 0.75, sfxHumRate: 1,
  sfxSweepClip: 'fx/lode-sweep', sfxSweepGain: 0.6, sfxSweepRate: 1,
  sfxFlipClip: 'fx/lode-flip', sfxFlipGain: 0.8, sfxFlipRate: 1,
  sfxClangClip: 'fx/lode-clang', sfxClangGain: 0.85, sfxClangRate: 1,
  sfxHitClip: 'fx/blue-impact-hit', sfxHitGain: 0.3, sfxHitRate: 1,
  sfxDuck: 0.6,
  previewDamage: 12,
  previewParts: 4,
  ...levelDefaults,
};

const GLOBAL_RANGES: Record<Exclude<keyof GlobalConfig, HeroLodeStrKey>, [number, number, number]> = {
  tier2At: [2, 40, 1], tier3At: [2, 60, 1], tier4At: [2, 80, 1],
  absorbMs: [60, 600, 10],
  poleMs: [60, 800, 10],
  alignAt: [0, 800, 10],
  swingMs: [60, 900, 10],
  maxFilings: [200, 2200, 50],
  density: [0.3, 2, 0.05],
  filingLen: [0.4, 2.5, 0.05],
  filingWidth: [0.4, 2.5, 0.05],
  filingShade: [0, 1, 0.01],
  chains: [0, 1, 0.01],
  chainGap: [2, 30, 0.5],
  bandFeather: [0.1, 3, 0.05],
  pulseTail: [20, 400, 5],
  pulseWidth: [0.3, 3, 0.05],
  riverTail: [20, 500, 5],
  riverWidth: [0.3, 3, 0.05],
  streamSpread: [0, 900, 10],
  liftReach: [0.5, 12, 0.1],
  trembleAt: [0, 3000, 10],
  flipAt: [0, 3000, 10],
  flipSpread: [60, 1200, 10],
  flipSwing: [60, 900, 10],
  pourAt: [0, 3000, 10],
  shockReach: [1, 20, 0.5],
  fadeMs: [100, 2000, 10],
  flashAlpha: [0, 1, 0.01],
  swellPx: [0, 0.2, 0.005],
  leanPx: [0, 60, 1],
  knockPx: [0, 60, 1],
  squash: [0, 0.3, 0.01],
  shakeMs: [0, 1200, 10],
  zoomOutMs: [60, 1500, 10],
  reducedFadeMs: [60, 1000, 10],
  sfxHumGain: [0, 2, 0.05], sfxHumRate: [0.5, 2.5, 0.01],
  sfxSweepGain: [0, 2, 0.05], sfxSweepRate: [0.5, 2.5, 0.01],
  sfxFlipGain: [0, 2, 0.05], sfxFlipRate: [0.5, 2.5, 0.01],
  sfxClangGain: [0, 2, 0.05], sfxClangRate: [0.5, 2.5, 0.01],
  sfxHitGain: [0, 2, 0.05], sfxHitRate: [0.5, 2.5, 0.01],
  sfxDuck: [0, 1, 0.05],
  previewDamage: [1, 60, 1],
  previewParts: [1, 8, 1],
};

/** [min, max, step] per numeric key. Values outside are clamped on write AND on load. */
export const HERO_LODE_RANGES: Record<HeroLodeNumKey, [number, number, number]> = {
  ...GLOBAL_RANGES,
  ...(Object.fromEntries(LODE_LEVELS.flatMap((l) => LODE_LEVEL_SUFFIXES.map((s) => [`${l}${s}`, LODE_LEVEL_RANGES[s]]))) as Record<LevelKey, [number, number, number]>),
};

/** The hard ceilings a plan never exceeds, whatever the sliders say. */
export const LODE_CAPS = { pulses: 5, rivers: 4, needles: 48, shakePx: 30, zoom: 0.1 } as const;

const store = configStore<HeroLodeConfig>({
  key: 'ascent.herolode.v2', defaults: HERO_LODE_DEFAULTS, ranges: HERO_LODE_RANGES,
  colorKeys: HERO_LODE_COLOR_KEYS, clipKeys: HERO_LODE_CLIP_KEYS, previewKeys: ['previewDamage', 'previewParts'],
});
/** The store itself (the tuner reads and writes through it). */
export const heroLodeStore = store;
export const getHeroLodeConfig = store.get;
export const clampHeroLodeValue = store.clamp;
export const sanitizeHeroLodeConfig = store.sanitize;
export const setHeroLodeValue = store.set;
export const resetHeroLodeConfig = store.reset;
export const heroLodeConfigJson = store.json;
/** The tuners' preview speed hook (Recruit + the Collection read one per style). Always 1: this tuner has none. */
export function heroLodePreviewSpeed(): number { return 1; }

/** The look a shared tier plays (an Epic has all four). */
export function lodeLevel(tier: TierNum): LodeLevel { return LODE_LEVELS[tier - 1]!; }

/** One look's dials, read out of the config. */
export function lodeLevelDials(level: LodeLevel, c: HeroLodeConfig = store.get()): Record<LodeLevelSuffix, number> {
  return Object.fromEntries(LODE_LEVEL_SUFFIXES.map((s) => [s, c[`${level}${s}`]])) as Record<LodeLevelSuffix, number>;
}

// ─── the pure plan ─────────────────────────────────────────────────────────────────────────────────────────────

export interface LodePlanInput extends AttackTierContext {
  /** When the style's own attack starts: the end of the shared damage formation. */
  leadIn?: number;
  total: number;
  distance: number;
  reduced?: boolean;
}

export interface LodePlan {
  reduced: boolean;
  /** The shared tier (1..4) and the look it plays. */
  tier: TierNum;
  level: LodeLevel;
  /** 0..1 across the shared tiers (the damage formation's pop reads it). */
  k: number;
  total: number;
  /** The poles light and the total sinks into the striker. */
  chargeAt: number;
  absorbEnd: number;
  /** The wave of filings starts off the striker, and how long it takes to cross the poles' distance. */
  alignAt: number;
  alignMs: number;
  /** Tier 1: the band of filings that aligns, in struck radii either side of the line between the poles (0 = the whole board). */
  band: number;
  /** Each pulse of force leaves the striker (they all land on the impact). */
  pulses: number[];
  /** Tier 3: the filings lift off and stream (null otherwise). */
  streamAt: number | null;
  /** Tier 4: the field starts to tremble, the polarity flips, the board pours (null otherwise). */
  trembleAt: number | null;
  flipAt: number | null;
  pourAt: number | null;
  /** Streaks of light per field line while the board streams or pours. */
  rivers: number;
  needles: number;
  needleLen: number;
  glow: number;
  impactAt: number;
  endAt: number;
  shakePx: number;
  zoom: number;
  punch: number;
  dim: number;
}

/** The whole Lodestone, in base ms. Pure and deterministic. */
export function lodePlan(input: LodePlanInput, c: HeroLodeConfig = store.get()): LodePlan {
  const total = Math.max(0, Math.round(input.total));
  const tier = attackTier(total, input, c); // a knockout always plays the shared Tier 4 (heroAttack/tiers.ts)
  const level = lodeLevel(tier);
  const L = lodeLevelDials(level, c);
  const k = (tier - 1) / 3;
  if (input.reduced) {
    const r = reducedAttackTimeline(input.leadIn ?? 0, c.reducedFadeMs);
    const at = r.impactAt;
    return {
      reduced: true, tier, level, k, total, chargeAt: at, absorbEnd: at, alignAt: at, alignMs: 0, band: 0, pulses: [],
      streamAt: null, trembleAt: null, flipAt: null, pourAt: null, rivers: 0, needles: 0, needleLen: 0, glow: 0,
      impactAt: at, endAt: r.endAt, shakePx: 0, zoom: 0, punch: 0, dim: 0,
    };
  }
  const chargeAt = Math.max(0, input.leadIn ?? 0);
  const impactAt = chargeAt + Math.max(L.ImpactMs, c.absorbMs + 120);
  const before = (ms: number): number => Math.min(impactAt - 60, chargeAt + ms);
  const nP = clamp(Math.round(L.Pulses), 0, LODE_CAPS.pulses);
  const pulses = Array.from({ length: nP }, (_, i) => before(L.PulseAt + i * L.PulseGap));
  const big = tier === 4;
  const streamAt = !big && L.StreamAt > 0 ? before(L.StreamAt) : null;
  const trembleAt = big ? before(c.trembleAt) : null;
  const flipAt = big ? Math.max(trembleAt!, before(c.flipAt)) : null;
  const pourAt = big ? Math.max(flipAt!, before(c.pourAt)) : null;
  const flowing = streamAt !== null || pourAt !== null;
  return {
    reduced: false, tier, level, k, total, chargeAt, absorbEnd: chargeAt + c.absorbMs,
    alignAt: chargeAt + c.alignAt, alignMs: L.AlignMs, band: L.Band, pulses, streamAt, trembleAt, flipAt, pourAt,
    rivers: flowing ? clamp(Math.round(L.Rivers), 0, LODE_CAPS.rivers) : 0,
    needles: clamp(Math.round(L.Needles), 0, LODE_CAPS.needles), needleLen: L.NeedleLen, glow: L.Glow,
    impactAt, endAt: impactAt + L.SettleMs,
    shakePx: clamp(L.Shake, 0, LODE_CAPS.shakePx), zoom: clamp(L.Zoom, 0, LODE_CAPS.zoom), punch: L.Punch, dim: L.Dim,
  };
}

export type LodeCueKind = 'charge' | 'align' | 'pulse' | 'stream' | 'tremble' | 'flip' | 'pour' | 'impact' | 'end';
export interface LodeCue { at: number; kind: LodeCueKind; i: number }

/** Every beat the runner fires, in time order (on a tie, the earlier kind first; the impact before the end). */
export function lodeCues(p: LodePlan): LodeCue[] {
  const out: LodeCue[] = [];
  if (!p.reduced) {
    out.push({ at: p.chargeAt, kind: 'charge', i: 0 });
    out.push({ at: p.alignAt, kind: 'align', i: 0 });
    p.pulses.forEach((at, i) => out.push({ at, kind: 'pulse', i }));
    if (p.streamAt !== null) out.push({ at: p.streamAt, kind: 'stream', i: 0 });
    if (p.trembleAt !== null) out.push({ at: p.trembleAt, kind: 'tremble', i: 0 });
    if (p.flipAt !== null) out.push({ at: p.flipAt, kind: 'flip', i: 0 });
    if (p.pourAt !== null) out.push({ at: p.pourAt, kind: 'pour', i: 0 });
  }
  out.push({ at: p.impactAt, kind: 'impact', i: 0 });
  out.push({ at: p.endAt, kind: 'end', i: 0 });
  const order: Record<LodeCueKind, number> = { charge: 0, align: 1, pulse: 2, stream: 3, tremble: 4, flip: 5, pour: 6, impact: 7, end: 8 };
  return out.sort((a, b) => a.at - b.at || order[a.kind] - order[b.kind]);
}

/** When the flow (Tier 3's stream or Tier 4's pour) starts; null when this look has none. */
export function flowAt(p: LodePlan): number | null { return p.pourAt ?? p.streamAt; }

// ─── the camera (pure) ─────────────────────────────────────────────────────────────────────────────────────────

const springAt = (ms: number, hz: number, tau: number): number => (ms < 0 ? 0 : Math.exp(-ms / tau) * Math.cos(2 * Math.PI * hz * (ms / 1000)));
const sine = (u: number): number => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, u)));

/**
 * The camera at sequence time `t`: a slow push in as the field builds, a small kick on each pulse leaving the striker,
 * Tier 4's rumble while the field charges and a jolt on the flip, and on the impact a punch and a shake along the blow
 * (a damped sine, not a random shake), settling back. Deterministic. Pure.
 */
export function lodeCameraAt(p: LodePlan, c: HeroLodeConfig, t: number, dir: Pt = { x: 1, y: 0 }): { zoom: number; x: number; y: number } {
  if (p.reduced) return { zoom: 1, x: 0, y: 0 };
  let z = 0;
  if (t >= p.chargeAt && t < p.impactAt) z += p.zoom * sine((t - p.chargeAt) / Math.max(1, p.impactAt - p.chargeAt));
  else if (t >= p.impactAt) z += (p.zoom + p.punch) * Math.exp(-(t - p.impactAt) / Math.max(1, c.zoomOutMs / 4));
  let x = 0, y = 0;
  const kick = (at: number, amp: number, tau: number, hz: number): void => {
    const s = springAt(t - at, hz, tau);
    x += dir.x * amp * s; y += dir.y * amp * s;
  };
  for (const at of p.pulses) kick(at, -p.shakePx * 0.12, 45, 14);
  if (p.trembleAt !== null && p.flipAt !== null && t >= p.trembleAt && t < p.flipAt + 120) {
    // The field charging: a fine rumble that grows until the flip (fixed frequencies, so it replays exactly).
    const u = Math.min(1, (t - p.trembleAt) / Math.max(1, p.flipAt - p.trembleAt));
    const a = p.shakePx * 0.12 * u * u * (t < p.flipAt ? 1 : 1 - (t - p.flipAt) / 120);
    x += a * Math.sin(t * 0.21); y += a * Math.sin(t * 0.27 + 1.3);
  }
  if (p.flipAt !== null) { kick(p.flipAt, -p.shakePx * 0.3, 60, 12); z += p.punch * 0.4 * Math.max(0, springAt(t - p.flipAt, 3, 90)); }
  if (p.pourAt !== null) kick(p.pourAt, p.shakePx * 0.12, 50, 14);
  kick(p.impactAt, p.shakePx, Math.max(1, c.shakeMs / 4), 14);
  return { zoom: 1 + Math.max(0, z), x, y };
}

/**
 * Where the camera anchors: the striker while its pole lights, gliding toward the struck hero as the force travels
 * (the pulses, the stream or the pour), and the struck hero from a little before the impact.
 */
export function lodeCameraFocus(p: LodePlan, t: number, a: Pt, d: Pt): Pt {
  const from = flowAt(p) ?? p.pulses[0] ?? p.alignAt;
  const land = Math.max(from + 1, p.impactAt - 80);
  if (t <= from) return a;
  if (t >= land) return d;
  const e = sine((t - from) / (land - from));
  return { x: a.x + (d.x - a.x) * e, y: a.y + (d.y - a.y) * e };
}
