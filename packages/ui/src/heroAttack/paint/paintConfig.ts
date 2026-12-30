/**
 * A painted attack's dials and its plan (2026-12-30). The picture is authored (it is what the owner approved), so the dials are
 * few: the pace of each tier, the push in, and the sound. The tiers and their thresholds are the shared ones (`tiers.ts`).
 */
import { configStore, type ConfigStore } from '../configStore';
import { HERO_ATTACK_TIER_THRESHOLDS, attackTier } from '../tiers';
import { TIER_K } from './paintPieces';

export const PAINT_TIERS = ['t1', 't2', 't3', 't4'] as const;
export type PaintTierKey = (typeof PAINT_TIERS)[number];

export interface PaintConfig {
  previewDamage: number; previewParts: number;
  tier2At: number; tier3At: number; tier4At: number;
  absorbMs: number; leadMs: number; pushIn: number; reducedMs: number;
  sfxGain: number; sfxDuck: number;
  t1Pace: number; t2Pace: number; t3Pace: number; t4Pace: number;
  colorPlayer: string; colorFoe: string;
}

export const PAINT_DEFAULTS: PaintConfig = {
  previewDamage: 24, previewParts: 5, ...HERO_ATTACK_TIER_THRESHOLDS,
  absorbMs: 260, leadMs: 160, pushIn: 0.045, reducedMs: 420,
  sfxGain: 0.75, sfxDuck: 0.6,
  t1Pace: 1, t2Pace: 1, t3Pace: 1, t4Pace: 1,
  colorPlayer: '#ffd34d', colorFoe: '#ff5a4d',
};

export const PAINT_RANGES: Record<string, readonly [number, number, number]> = {
  previewDamage: [1, 60, 1], previewParts: [1, 8, 1], tier2At: [2, 30, 1], tier3At: [3, 40, 1], tier4At: [4, 60, 1],
  absorbMs: [0, 800, 10], leadMs: [0, 800, 10], pushIn: [0, 0.12, 0.005], reducedMs: [0, 1200, 20],
  sfxGain: [0, 2, 0.05], sfxDuck: [0, 1, 0.05],
  t1Pace: [0.5, 2, 0.05], t2Pace: [0.5, 2, 0.05], t3Pace: [0.5, 2, 0.05], t4Pace: [0.5, 2, 0.05],
};

export const paintConfigStore = (style: string): ConfigStore<PaintConfig> => configStore<PaintConfig>({
  key: `ascent.heroPaint.${style}.v1`, defaults: PAINT_DEFAULTS, ranges: PAINT_RANGES, colorKeys: ['colorPlayer', 'colorFoe'], clipKeys: [],
  previewKeys: ['previewDamage', 'previewParts'],
});

/** What the plan needs from an attack's own timing: when its blow lands, when it is over, and its two paces. */
export interface PaintTiming {
  /** The blow, on the attack's own clock. */
  hit: number;
  /** Real ms per ms of its own clock up to the blow (a small hit plays the same idea faster). */
  ts?: number;
  /** Its own ms per real ms after the blow. */
  tail?: number;
}
const TAIL = [1.45, 1.25, 1.1, 1] as const;

export interface PaintPlan {
  tier: 1 | 2 | 3 | 4;
  reduced: boolean;
  /** 0..1 across the tiers (the shared formation reads it), and no dim: the board stays as it is. */
  k: number; dim: 0;
  chargeAt: number; absorbEnd: number;
  /** The picture starts, the blow lands, the attack is over. */
  startAt: number; impactAt: number; endAt: number;
  /** Real ms -> the attack's own clock, and back. */
  hit: number; ts: number; tail: number;
}

export function paintPlan(i: { total: number; knockout?: boolean; reduced?: boolean; leadIn?: number }, timings: readonly PaintTiming[], after: number, c: PaintConfig = PAINT_DEFAULTS): PaintPlan {
  const tier = attackTier(i.total, i, c), reduced = i.reduced === true, chargeAt = i.leadIn ?? 0, q = timings[tier - 1]!;
  const ts = (q.ts ?? 1) / c[`t${tier}Pace`], tail = q.tail ?? TAIL[tier - 1]!;
  const startAt = chargeAt + (reduced ? 0 : c.leadMs), impactAt = startAt + (reduced ? c.reducedMs : q.hit * ts);
  return {
    tier, reduced, k: (tier - 1) / 3, dim: 0, chargeAt, absorbEnd: chargeAt + c.absorbMs, startAt, impactAt,
    endAt: impactAt + (reduced ? 900 : after / tail), hit: q.hit, ts, tail,
  };
}

/** Sequence time -> the attack's own clock. */
export const actTime = (p: PaintPlan, t: number): number => (t < p.impactAt ? (t - p.startAt) / p.ts : p.hit + (t - p.impactAt) * p.tail);
/** The attack's own clock -> sequence time. */
export const seqTime = (p: PaintPlan, a: number): number => (a < p.hit ? p.startAt + a * p.ts : p.impactAt + (a - p.hit) / p.tail);

export const tierBase = (tier: 1 | 2 | 3 | 4): { n: 1 | 2 | 3 | 4; k: number } => ({ n: tier, k: TIER_K[tier - 1]! });
