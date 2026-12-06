/**
 * THE PRISM HERO ATTACK (an Epic, four looks): its tuned values, its pure timeline, the pure beam geometry and the pure
 * camera.
 *
 * The idea is DISPERSION: white light in, a spectrum out, the spectrum recombined. A crystal made of light forms
 * between the two heroes; the striker fires a white beam into it; the crystal splits it into coloured beams that meet
 * on the struck portrait. It is about beams and refraction (no glass shards, no ribbons, no drawn gem).
 *
 * THE BEATS (base ms before the playback speed):
 *  1. THE DAMAGE FORMATION (shared by every style, `../heroAttack/damageFormation.ts`). Its end is this style's start.
 *  2. CHARGE. The total dives into the striker, who gathers white light; a crystal of light forms out of converging
 *     glints between the two heroes; the view pushes in on the striker.
 *  3. FIRE. A white beam (a thin chromatic fringe on either side) shoots from the striker into the crystal.
 *  4. SPLIT. The crystal flares and splits it: coloured beams leave it one after another and land on the struck hero.
 *     Each landing is a tick (a glint and a rising note). The consequence lands ONCE, on the impact beat.
 *  The looks:
 *   - Tier 1: one crystal, three colours (red, green, blue) that converge on the portrait.
 *   - Tier 2: two crystals either side of the line, three colours each, the two fans criss-crossing at the portrait.
 *   - Tier 3: one crystal, the six colours SWEEP across the target like stage lights, then LOCK on (the lock is the
 *     impact).
 *   - Tier 4: six colours land, then FOLD back into one blinding white lance (the colours pinch in and line its
 *     edges); on the impact rainbow rings fade off the portrait.
 *
 * TIERS are the shared thresholds (Tier 1: 1-5, Tier 2: 6-11, Tier 3: 12-19, Tier 4: 20+). Reduced motion: no beams,
 * crystal, shake or zoom; the numbers fade and the blow lands.
 *
 * Tuner convention (the Blast's): localStorage in DEV only, values clamped on write and on load; production always
 * plays DEFAULTS. The preview speed is how you are LOOKING and is never saved.
 */
import { clamp, easeInOutSine, easeOutCubic, hexToNum, type Pt } from '../heroAttack/easing';
import {
  HERO_ATTACK_TIER_THRESHOLDS, TIERS, reducedAttackTimeline, type TierNum, attackTier, type AttackTierContext, isKnockoutVariant,
} from '../heroAttack/tiers';
import { KO_DIP, KO_SHAKE, type KoDip } from '../heroAttack/knockout';

export { TIERS, hexToNum, type TierNum };

/** The spectrum, red to violet. Beams take their colours from here (fixed: the look IS these colours). */
export const PRISM_SPECTRUM: readonly number[] = [0xff4d6d, 0xff9a3d, 0xffe14d, 0x4dff9a, 0x4dc3ff, 0xa96dff];
/** Which spectrum colours each tier's beams take, in beam order. */
const TIER_COLORS: Record<TierNum, number[]> = { 1: [0, 3, 4], 2: [0, 1, 2, 3, 4, 5], 3: [0, 1, 2, 3, 4, 5], 4: [0, 1, 2, 3, 4, 5] };

/** The per-tier dials. A config key is `t1..t4` + one of these. */
export const PRISM_TIER_SUFFIXES = [
  'ChargeMs', 'Crystals', 'Beams', 'BeamMs', 'SplitMs', 'ColorStaggerMs', 'HoldMs', 'SweepMs', 'FoldMs', 'BeamWidth', 'Spread',
  'Shake', 'Zoom', 'Punch', 'Sparks', 'Burst', 'SettleMs', 'Dim',
] as const;
export type PrismTierSuffix = (typeof PRISM_TIER_SUFFIXES)[number];
type TierKey = `t${TierNum}${PrismTierSuffix}`;

interface GlobalConfig {
  // Tiers (the shared thresholds; DEV-tunable only)
  tier2At: number; tier3At: number; tier4At: number;
  // Charge
  absorbMs: number;
  heroSwell: number;
  recoilPx: number;
  // The crystal
  /** The crystal's height, in portrait radii. */
  crystalSize: number;
  /** Where the crystal sits on the line from the striker (0 = at the striker, 1 = at the target). */
  crystalAlong: number;
  /** Tier 2: how far the two crystals sit off the line, as a fraction of the distance. */
  crystalOffset: number;
  /** Turns a second the crystal spins. */
  crystalSpin: number;
  // The beams
  /** The soft halo round a beam, as a multiple of its width. */
  beamGlow: number;
  /** The white-hot core of a beam, as a fraction of its width. */
  beamCore: number;
  /** The red and blue fringe either side of the white beam (opacity; 0 = none). */
  fringe: number;
  /** Bright points of light running down each beam (0 = none). */
  photons: number;
  /** The coloured pool of light where each beam lands (opacity). */
  poolAlpha: number;
  /** How long the beams take to fade after the impact. */
  beamFadeMs: number;
  // Tier 3: the stage lights
  /** How far the lights sweep, in portrait radii. */
  sweepReach: number;
  /** The lights snapping onto the target before the impact. */
  lockMs: number;
  // Tier 4: the lance
  /** The lance's width (px at stage scale 1). */
  lanceWidth: number;
  /** How far the struck portrait trembles under the lance (px at full). */
  tremblePx: number;
  /** The rainbow rings: how far they travel, in portrait radii. */
  ringReach: number;
  flashAlpha: number;
  // Camera and portraits
  knockPx: number;
  squash: number;
  shakeMs: number;
  zoomOutMs: number;
  reducedFadeMs: number;
  // Colours
  colorCore: string;
  colorAccent: string;
  colorPlayer: string;
  colorFoe: string;
  // Sound: a clip, a gain and a pitch per cue ('' = silent)
  sfxFormClip: string; sfxFormGain: number; sfxFormRate: number;
  sfxChargeClip: string; sfxChargeGain: number; sfxChargeRate: number;
  sfxBeamClip: string; sfxBeamGain: number; sfxBeamRate: number;
  sfxSplitClip: string; sfxSplitGain: number; sfxSplitRate: number;
  sfxArriveClip: string; sfxArriveGain: number; sfxArriveRate: number;
  sfxSweepClip: string; sfxSweepGain: number; sfxSweepRate: number;
  sfxLanceClip: string; sfxLanceGain: number; sfxLanceRate: number;
  sfxImpactClip: string; sfxImpactGain: number; sfxImpactRate: number;
  sfxChimeClip: string; sfxChimeGain: number; sfxChimeRate: number;
  sfxThumpClip: string; sfxThumpGain: number; sfxThumpRate: number;
  sfxBigClip: string; sfxBigGain: number; sfxBigRate: number;
  sfxRiseGain: number; sfxRiseLowHz: number; sfxRiseHighHz: number;
  sfxImpactLenMs: number;
  sfxTailMix: number;
  sfxDuck: number;
  // Preview only (the tuner's Play buttons). Never read by a real fight, and left out of Copy JSON.
  previewDamage: number;
  previewParts: number;
}
export type HeroPrismConfig = GlobalConfig & Record<TierKey, number>;

export const HERO_PRISM_COLOR_KEYS = ['colorCore', 'colorAccent', 'colorPlayer', 'colorFoe'] as const;
export const HERO_PRISM_CLIP_KEYS = [
  'sfxFormClip', 'sfxChargeClip', 'sfxBeamClip', 'sfxSplitClip', 'sfxArriveClip', 'sfxSweepClip', 'sfxLanceClip',
  'sfxImpactClip', 'sfxChimeClip', 'sfxThumpClip', 'sfxBigClip',
] as const;
type ColorKey = (typeof HERO_PRISM_COLOR_KEYS)[number];
type ClipKey = (typeof HERO_PRISM_CLIP_KEYS)[number];
export type HeroPrismStrKey = ColorKey | ClipKey;
export type HeroPrismNumKey = Exclude<keyof HeroPrismConfig, HeroPrismStrKey>;

/** Tier 1 .. 4 per suffix: the escalation ladder. */
const TIER_DEFAULTS: Record<PrismTierSuffix, [number, number, number, number]> = {
  ChargeMs: [300, 340, 340, 380],
  Crystals: [1, 2, 1, 1],
  Beams: [3, 6, 6, 6],
  BeamMs: [150, 160, 160, 170],
  SplitMs: [170, 180, 190, 200],
  ColorStaggerMs: [32, 28, 24, 24],
  HoldMs: [70, 80, 0, 240],
  SweepMs: [0, 0, 520, 0],
  FoldMs: [0, 0, 0, 260],
  BeamWidth: [6, 5.5, 6, 6.5],
  Spread: [0.26, 0.5, 0.3, 0.24],
  Shake: [5, 7, 10, 18],
  Zoom: [0.02, 0.03, 0.045, 0.07],
  Punch: [0.02, 0.028, 0.038, 0.06],
  Sparks: [16, 22, 30, 54],
  Burst: [1, 1.15, 1.35, 2],
  SettleMs: [220, 280, 320, 320],
  Dim: [0, 0.18, 0.3, 0.48],
};

export const PRISM_TIER_RANGES: Record<PrismTierSuffix, [number, number, number]> = {
  ChargeMs: [60, 1500, 10],
  Crystals: [1, 2, 1],
  Beams: [1, 6, 1],
  BeamMs: [40, 800, 10],
  SplitMs: [40, 800, 10],
  ColorStaggerMs: [0, 120, 2],
  HoldMs: [0, 1000, 10],
  SweepMs: [0, 2000, 10],
  FoldMs: [0, 1000, 10],
  BeamWidth: [1, 20, 0.5],
  Spread: [0, 1.5, 0.01],
  Shake: [0, 40, 0.5],
  Zoom: [0, 0.14, 0.002],
  Punch: [0, 0.1, 0.001],
  Sparks: [0, 80, 1],
  Burst: [0.3, 3, 0.05],
  SettleMs: [0, 1600, 10],
  Dim: [0, 0.8, 0.01],
};

const tierDefaults = Object.fromEntries(TIERS.flatMap((t) => PRISM_TIER_SUFFIXES.map((s) => [`t${t}${s}`, TIER_DEFAULTS[s][t - 1]]))) as Record<TierKey, number>;

export const HERO_PRISM_DEFAULTS: HeroPrismConfig = {
  // The shared, owner-approved thresholds (6 / 12 / 20): the same blow steps Prism up exactly where it steps Blast up.
  ...HERO_ATTACK_TIER_THRESHOLDS,
  absorbMs: 190,
  heroSwell: 0.07,
  recoilPx: 8,
  crystalSize: 1.4,
  crystalAlong: 0.46,
  crystalOffset: 0.1,
  crystalSpin: 0.55,
  beamGlow: 4.2,
  beamCore: 0.38,
  fringe: 0.55,
  photons: 2,
  poolAlpha: 0.42,
  beamFadeMs: 300,
  sweepReach: 1.25,
  lockMs: 190,
  lanceWidth: 22,
  tremblePx: 3,
  ringReach: 1.9,
  flashAlpha: 0.8,
  knockPx: 16,
  squash: 0.09,
  shakeMs: 340,
  zoomOutMs: 360,
  reducedFadeMs: 260,
  colorCore: '#ffffff',
  colorAccent: '#cdeeff',
  colorPlayer: '#8fd4ff',
  colorFoe: '#ff8fb1',
  sfxFormClip: 'fx/prism-form', sfxFormGain: 0.55, sfxFormRate: 1,
  sfxChargeClip: 'fx/oona-powerup', sfxChargeGain: 0.3, sfxChargeRate: 1.1,
  sfxBeamClip: 'fx/prism-beam', sfxBeamGain: 0.6, sfxBeamRate: 1,
  sfxSplitClip: 'prismaticpick', sfxSplitGain: 0.4, sfxSplitRate: 1,
  sfxArriveClip: 'prismaticpick', sfxArriveGain: 0.2, sfxArriveRate: 1.2,
  sfxSweepClip: 'equipmentsheen', sfxSweepGain: 0.35, sfxSweepRate: 0.9,
  sfxLanceClip: 'fx/prism-lance', sfxLanceGain: 0.75, sfxLanceRate: 1,
  sfxImpactClip: 'fx/blue-impact-hit', sfxImpactGain: 0.7, sfxImpactRate: 1,
  sfxChimeClip: 'prismaticpick', sfxChimeGain: 0.3, sfxChimeRate: 0.9,
  sfxThumpClip: 'smack2', sfxThumpGain: 0.5, sfxThumpRate: 0.75,
  sfxBigClip: 'crit', sfxBigGain: 0.35, sfxBigRate: 1.15,
  sfxRiseGain: 0.26, sfxRiseLowHz: 220, sfxRiseHighHz: 1400,
  sfxImpactLenMs: 1100,
  sfxTailMix: 0.16,
  sfxDuck: 0.5,
  previewDamage: 12,
  previewParts: 4,
  ...tierDefaults,
};

const GLOBAL_RANGES: Record<Exclude<keyof GlobalConfig, HeroPrismStrKey>, [number, number, number]> = {
  tier2At: [2, 40, 1], tier3At: [2, 60, 1], tier4At: [2, 80, 1],
  absorbMs: [60, 600, 10],
  heroSwell: [0, 0.3, 0.01],
  recoilPx: [0, 60, 1],
  crystalSize: [0.3, 2.5, 0.05],
  crystalAlong: [0.2, 0.8, 0.01],
  crystalOffset: [0, 0.3, 0.005],
  crystalSpin: [0, 3, 0.05],
  beamGlow: [1, 8, 0.1],
  beamCore: [0.1, 1, 0.01],
  fringe: [0, 1, 0.01],
  photons: [0, 4, 1],
  poolAlpha: [0, 1, 0.01],
  beamFadeMs: [60, 1200, 10],
  sweepReach: [0, 3, 0.05],
  lockMs: [40, 800, 10],
  lanceWidth: [4, 60, 1],
  tremblePx: [0, 12, 0.5],
  ringReach: [0.5, 5, 0.05],
  flashAlpha: [0, 1, 0.01],
  knockPx: [0, 60, 1],
  squash: [0, 0.3, 0.01],
  shakeMs: [0, 1200, 10],
  zoomOutMs: [60, 1500, 10],
  reducedFadeMs: [60, 1000, 10],
  sfxFormGain: [0, 2, 0.05], sfxFormRate: [0.5, 2, 0.01],
  sfxChargeGain: [0, 2, 0.05], sfxChargeRate: [0.5, 2, 0.01],
  sfxBeamGain: [0, 2, 0.05], sfxBeamRate: [0.5, 2, 0.01],
  sfxSplitGain: [0, 2, 0.05], sfxSplitRate: [0.5, 2, 0.01],
  sfxArriveGain: [0, 2, 0.05], sfxArriveRate: [0.5, 2, 0.01],
  sfxSweepGain: [0, 2, 0.05], sfxSweepRate: [0.5, 2, 0.01],
  sfxLanceGain: [0, 2, 0.05], sfxLanceRate: [0.5, 2, 0.01],
  sfxImpactGain: [0, 2, 0.05], sfxImpactRate: [0.5, 2, 0.01],
  sfxChimeGain: [0, 2, 0.05], sfxChimeRate: [0.5, 2, 0.01],
  sfxThumpGain: [0, 2, 0.05], sfxThumpRate: [0.5, 2, 0.01],
  sfxBigGain: [0, 2, 0.05], sfxBigRate: [0.5, 2, 0.01],
  sfxRiseGain: [0, 2, 0.05], sfxRiseLowHz: [60, 1500, 5], sfxRiseHighHz: [200, 4000, 10],
  sfxImpactLenMs: [150, 3500, 10],
  sfxTailMix: [0, 0.6, 0.01],
  sfxDuck: [0, 1, 0.05],
  previewDamage: [1, 60, 1],
  previewParts: [1, 8, 1],
};

/** [min, max, step] per numeric key. Values outside are clamped on write AND on load. */
export const HERO_PRISM_RANGES: Record<HeroPrismNumKey, [number, number, number]> = {
  ...GLOBAL_RANGES,
  ...(Object.fromEntries(TIERS.flatMap((t) => PRISM_TIER_SUFFIXES.map((s) => [`t${t}${s}`, PRISM_TIER_RANGES[s]]))) as Record<TierKey, [number, number, number]>),
};

/** The hard ceilings a plan can never exceed, whatever the sliders say (so a 40 stays clean, not cluttered). */
export const PRISM_CAPS = { crystals: 2, beams: 6, sparks: 80, shakePx: 40, zoom: 0.14 } as const;

const HEX = /^#[0-9a-f]{6}$/i;
const isColorKey = (k: string): k is ColorKey => (HERO_PRISM_COLOR_KEYS as readonly string[]).includes(k);
const isClipKey = (k: string): k is ClipKey => (HERO_PRISM_CLIP_KEYS as readonly string[]).includes(k);

/** One value, made safe: numbers clamped into range (junk = the default), colours #rrggbb, clips a short string. */
export function clampHeroPrismValue<K extends keyof HeroPrismConfig>(key: K, value: unknown): HeroPrismConfig[K] | undefined {
  if (!Object.prototype.hasOwnProperty.call(HERO_PRISM_DEFAULTS, key)) return undefined;
  const def = HERO_PRISM_DEFAULTS[key];
  if (isColorKey(key)) {
    if (typeof value !== 'string') return def;
    const v = value.trim();
    return (HEX.test(v) ? v.toLowerCase() : def) as HeroPrismConfig[K];
  }
  if (isClipKey(key)) return (typeof value === 'string' ? value.trim().slice(0, 160) : def) as HeroPrismConfig[K];
  const n = typeof value === 'number' ? value : Number(value);
  if (typeof value === 'boolean' || value === null || value === '' || !Number.isFinite(n)) return def;
  const [min, max] = HERO_PRISM_RANGES[key as HeroPrismNumKey];
  return Math.min(max, Math.max(min, n)) as HeroPrismConfig[K];
}

/** A whole saved object, sanitised key by key over the defaults (junk and unknown keys dropped). */
export function sanitizeHeroPrismConfig(saved: unknown): HeroPrismConfig {
  const out: HeroPrismConfig = { ...HERO_PRISM_DEFAULTS };
  if (!saved || typeof saved !== 'object') return out;
  for (const [k, v] of Object.entries(saved as Record<string, unknown>)) {
    const safe = clampHeroPrismValue(k as keyof HeroPrismConfig, v);
    if (safe !== undefined) (out as unknown as Record<string, unknown>)[k] = safe;
  }
  return out;
}

const KEY = 'ascent.heroprism.v2';

let cfg: HeroPrismConfig = (() => {
  if (!import.meta.env.DEV || typeof localStorage === 'undefined') return { ...HERO_PRISM_DEFAULTS };
  try { return sanitizeHeroPrismConfig(JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { return { ...HERO_PRISM_DEFAULTS }; }
})();

export function getHeroPrismConfig(): HeroPrismConfig { return cfg; }

export function setHeroPrismValue(key: keyof HeroPrismConfig, value: number | string): void {
  const safe = clampHeroPrismValue(key, value);
  if (safe === undefined) return;
  cfg = { ...cfg, [key]: safe };
  if (!import.meta.env.DEV) return;
  try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch { /* ignore */ }
}

export function resetHeroPrismConfig(): void {
  cfg = { ...HERO_PRISM_DEFAULTS };
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}

/** The tuned values as JSON for pasting back into DEFAULTS (the preview-only keys left out). */
export function heroPrismConfigJson(c: HeroPrismConfig = cfg): string {
  const ship: Partial<HeroPrismConfig> = { ...c };
  delete ship.previewDamage;
  delete ship.previewParts;
  return JSON.stringify(ship, null, 2);
}

// ─── the preview speed (DEV only, never saved) ─────────────────────────────────────────────────────────────────

export const HERO_PRISM_SPEEDS = [1, 0.5, 0.25] as const;
export type HeroPrismSpeed = (typeof HERO_PRISM_SPEEDS)[number];
let speed: HeroPrismSpeed = 1;
/** The tuner's slow motion. Always 1 in production. */
export function heroPrismPreviewSpeed(): HeroPrismSpeed { return import.meta.env.DEV ? speed : 1; }
export function setHeroPrismPreviewSpeed(s: HeroPrismSpeed): void { speed = s; }

// ─── the pure plan ─────────────────────────────────────────────────────────────────────────────────────────────

/** One tier's dials, read out of the config. */
export function prismTierDials(tier: TierNum, c: HeroPrismConfig = cfg): Record<PrismTierSuffix, number> {
  return Object.fromEntries(PRISM_TIER_SUFFIXES.map((s) => [s, c[`t${tier}${s}`]])) as Record<PrismTierSuffix, number>;
}

/** The reference distance the beam times are tuned at (a 1080p board, corner to corner). */
export const PRISM_REF_DISTANCE = 1600;

/** A beam's travel time for a distance: the tier's time, scaled gently by the distance (a sandbox box stays readable). */
export function prismTravelMs(distance: number, tierMs: number): number {
  const d = Number.isFinite(distance) && distance > 0 ? distance : PRISM_REF_DISTANCE;
  return Math.round(tierMs * clamp(Math.sqrt(d / PRISM_REF_DISTANCE), 0.62, 1.15));
}

export interface PrismCrystalPlan {
  /** The white beam leaves the striker for this crystal. */
  fireAt: number;
  /** The white beam reaches it and it splits the light. */
  splitAt: number;
  /** Which side of the line it sits (0 = on the line; Tier 2: +1 / -1). */
  side: number;
}

export interface PrismBeamPlan {
  /** The crystal it leaves. */
  crystal: number;
  /** Its colour (0xRRGGBB, from `PRISM_SPECTRUM`). */
  color: number;
  /** Its place in the spectrum (0 = red .. 5 = violet): the rising note on landing. */
  hue: number;
  leaveAt: number;
  arriveAt: number;
  /** Where it lands across the struck portrait, in portrait radii along the line's side normal (signed). */
  land: number;
}

export interface PrismPlanInput extends AttackTierContext {
  /** When the style's own attack starts: the end of the shared damage formation (`formationPlan().endAt`). */
  leadIn?: number;
  /** THE blow, as the engine decided it. */
  total: number;
  /** Screen px between the attacker's and the defender's centres. */
  distance: number;
  reduced?: boolean;
}

export interface PrismPlan {
  reduced: boolean;
  tier: TierNum;
  /** 0..1 across the tiers (Tier 1 = 0, Tier 4 = 1). */
  k: number;
  total: number;
  /** The charge starts: the total dives into the hero, the crystal forms. */
  chargeAt: number;
  absorbEnd: number;
  /** The first white beam leaves the striker. */
  fireAt: number;
  crystals: PrismCrystalPlan[];
  beams: PrismBeamPlan[];
  /** Every beam landing BEFORE the impact (sequence ms): the ticks. */
  arrivals: number[];
  /** Tier 3: the lights sweep across the target from `sweepAt` and lock on at `lockAt` (else both = impact). */
  sweep: boolean;
  sweepAt: number;
  lockAt: number;
  /** Tier 4: the colours fold into the lance from `foldAt` (else = impact). */
  fold: boolean;
  foldAt: number;
  /** THE consequence beat. */
  impactAt: number;
  /** The beams start fading. */
  fadeAt: number;
  /** The Knockout variant: no Prism variant is designed yet, so a lethal blow plays Tier 4 with the shared slow-mo dip and sting. */
  ko: boolean;
  dip: KoDip | null;
  endAt: number;
  width: number;
  spread: number;
  shakePx: number;
  zoom: number;
  punch: number;
  sparks: number;
  burst: number;
  dim: number;
}

/** The whole Prism, in base ms (divide by the playback speed for real time). Pure and deterministic. */
export function prismPlan(input: PrismPlanInput, c: HeroPrismConfig = cfg): PrismPlan {
  const total = Math.max(0, Math.round(input.total));
  const tier = attackTier(total, input, c); // a knockout always plays Tier 4 (heroAttack/tiers.ts)
  const T = prismTierDials(tier, c);
  const k = (tier - 1) / 3;

  if (input.reduced) {
    const r = reducedAttackTimeline(input.leadIn ?? 0, c.reducedFadeMs);
    const { impactAt } = r;
    return {
      reduced: true, tier, k, total,
      chargeAt: impactAt, absorbEnd: impactAt, fireAt: impactAt, crystals: [], beams: [], arrivals: [],
      sweep: false, sweepAt: impactAt, lockAt: impactAt, fold: false, foldAt: impactAt, impactAt, fadeAt: impactAt,
      ko: false, dip: null, endAt: r.endAt, width: 0, spread: 0, shakePx: 0, zoom: 0, punch: 0, sparks: 0, burst: 0, dim: 0,
    };
  }

  const chargeAt = Math.max(0, input.leadIn ?? 0);
  const absorbEnd = chargeAt + c.absorbMs;
  const fireAt = chargeAt + Math.max(T.ChargeMs, c.absorbMs);
  const nCrystals = clamp(Math.round(T.Crystals), 1, PRISM_CAPS.crystals);
  const beamMs = prismTravelMs(input.distance, T.BeamMs);
  const splitMs = prismTravelMs(input.distance, T.SplitMs);
  // Two crystals: the second fires a beat after the first (the two fans land interleaved, not in one flash).
  const crystals: PrismCrystalPlan[] = Array.from({ length: nCrystals }, (_, i) => {
    const at = fireAt + i * 70;
    return { fireAt: at, splitAt: at + beamMs, side: nCrystals === 1 ? 0 : i === 0 ? 1 : -1 };
  });
  // The colours: the tier's set, capped, dealt round the crystals in spectrum order.
  const hues = TIER_COLORS[tier].slice(0, clamp(Math.round(T.Beams), 1, PRISM_CAPS.beams));
  const per = Math.ceil(hues.length / nCrystals);
  const beams: PrismBeamPlan[] = hues.map((hue, j) => {
    const ci = Math.min(nCrystals - 1, Math.floor(j / per));
    const local = j - ci * per;
    const count = Math.min(per, hues.length - ci * per);
    const cr = crystals[ci]!;
    const leaveAt = cr.splitAt + local * T.ColorStaggerMs;
    const mid = (count - 1) / 2;
    // Where it lands: a fan across the portrait in spectrum order. Two crystals aim ACROSS the line (the crystal above
    // lands its colours below, and the other way round), so the two fans criss-cross at the portrait.
    const land = cr.side === 0
      ? (count > 1 ? (local - mid) / Math.max(1, mid) : 0) * T.Spread
      : -cr.side * T.Spread * (0.25 + 0.75 * (count > 1 ? local / (count - 1) : 0));
    return { crystal: ci, color: PRISM_SPECTRUM[hue]!, hue, leaveAt, arriveAt: leaveAt + splitMs, land };
  });
  const lastIn = Math.max(...beams.map((b) => b.arriveAt));
  const sweep = T.SweepMs > 0;
  const fold = T.FoldMs > 0 && !sweep;
  const sweepAt = lastIn;
  const lockAt = sweep ? sweepAt + T.SweepMs : lastIn;
  const foldAt = fold ? lastIn + T.HoldMs : lastIn;
  const impactAt = sweep ? lockAt + c.lockMs : fold ? foldAt + T.FoldMs : lastIn + T.HoldMs;
  const arrivals = beams.map((b) => b.arriveAt).filter((at) => at < impactAt).sort((a, b) => a - b);
  const fadeAt = impactAt + (fold ? 110 : 50);
  const ko = isKnockoutVariant(input);
  const lastBeat = Math.max(impactAt + 200, fadeAt + c.beamFadeMs, impactAt + c.zoomOutMs * 0.8, fold ? impactAt + 520 : 0);
  const endAt = lastBeat + T.SettleMs;

  return {
    reduced: false, tier, k, total, chargeAt, absorbEnd, fireAt, crystals, beams, arrivals,
    sweep, sweepAt, lockAt, fold, foldAt, impactAt, fadeAt, endAt,
    ko, dip: ko ? { at: impactAt, lo: KO_DIP.lo, ms: KO_DIP.ms } : null,
    width: T.BeamWidth,
    spread: T.Spread,
    shakePx: clamp(T.Shake * (ko ? KO_SHAKE : 1), 0, PRISM_CAPS.shakePx * (ko ? KO_SHAKE : 1)),
    zoom: clamp(T.Zoom, 0, PRISM_CAPS.zoom),
    punch: T.Punch,
    sparks: Math.round(clamp(T.Sparks, 0, PRISM_CAPS.sparks)),
    burst: T.Burst,
    dim: T.Dim,
  };
}

export type PrismCueKind = 'charge' | 'fire' | 'split' | 'arrive' | 'sweep' | 'lock' | 'fold' | 'impact' | 'end';
export interface PrismCue { at: number; kind: PrismCueKind; i: number }

/** Every beat the runner fires, in time order (ties keep this declaration order, so a landing precedes the impact). */
export function prismCues(p: PrismPlan): PrismCue[] {
  const out: PrismCue[] = [];
  if (!p.reduced) {
    out.push({ at: p.chargeAt, kind: 'charge', i: 0 });
    p.crystals.forEach((cr, i) => { out.push({ at: cr.fireAt, kind: 'fire', i }); out.push({ at: cr.splitAt, kind: 'split', i }); });
    p.beams.forEach((b, i) => out.push({ at: b.arriveAt, kind: 'arrive', i }));
    if (p.sweep) { out.push({ at: p.sweepAt, kind: 'sweep', i: 0 }); out.push({ at: p.lockAt, kind: 'lock', i: 0 }); }
    if (p.fold) out.push({ at: p.foldAt, kind: 'fold', i: 0 });
  }
  out.push({ at: p.impactAt, kind: 'impact', i: 0 });
  out.push({ at: p.endAt, kind: 'end', i: 0 });
  const order: Record<PrismCueKind, number> = { charge: 1, fire: 2, split: 3, arrive: 4, sweep: 5, lock: 6, fold: 7, impact: 8, end: 9 };
  return out.map((q, idx) => ({ q, idx })).sort((a, b) => a.q.at - b.q.at || order[a.q.kind] - order[b.q.kind] || a.idx - b.idx).map((x) => x.q);
}

// ─── the beam geometry (pure) ──────────────────────────────────────────────────────────────────────────────────

/** The side normal of a line (a fixed turn of its direction), so a signed offset always swings the same way. */
export function sideNormal(a: Pt, b: Pt): Pt {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d = Math.hypot(dx, dy) || 1;
  return { x: -dy / d, y: dx / d };
}

/** Where everything sits on screen, from the plan and the two heroes. Pure: a replay draws the same light. */
export interface PrismGeometry {
  /** The striker's and the struck hero's centres. */
  a: Pt; d: Pt;
  /** The struck portrait's radius (px). */
  radius: number;
  /** The crystals' centres. */
  crystals: Pt[];
  /** The crystal's half height (px). */
  crystalH: number;
  /** Each beam's resting landing point. */
  lands: Pt[];
  /** The line's side normal (the axis the landings fan along). */
  n: Pt;
  /** The direction the light ARRIVES from (the last crystal to the target, unit): the knockback and the shake follow it. */
  dir: Pt;
}

export function prismGeometry(p: PrismPlan, a: Pt, d: Pt, radius: number, c: HeroPrismConfig = cfg, ceilY = Number.NEGATIVE_INFINITY): PrismGeometry {
  const n = sideNormal(a, d);
  const dist = Math.hypot(d.x - a.x, d.y - a.y);
  const crystalH = radius * 0.5 * c.crystalSize;
  const off = clamp(c.crystalOffset * dist, radius * 0.5, radius * 1.8);
  const crystals = p.crystals.map((cr, i) => {
    const along = c.crystalAlong + (p.crystals.length > 1 ? (i === 0 ? -0.05 : 0.07) : 0);
    const x = a.x + (d.x - a.x) * along + n.x * off * cr.side;
    const y = a.y + (d.y - a.y) * along + n.y * off * cr.side;
    // Never off the top of the screen (or the sandbox box).
    return { x, y: Math.max(ceilY + crystalH * 1.3, y) };
  });
  const lands = p.beams.map((b) => ({ x: d.x + n.x * b.land * radius, y: d.y + n.y * b.land * radius }));
  const last = crystals[crystals.length - 1] ?? a;
  const dx = d.x - last.x, dy = d.y - last.y;
  const l = Math.hypot(dx, dy);
  const dir = l > 1e-6 ? { x: dx / l, y: dy / l } : (dist > 1e-6 ? { x: (d.x - a.x) / dist, y: (d.y - a.y) / dist } : { x: 1, y: 0 });
  return { a: { ...a }, d: { ...d }, radius, crystals, crystalH, lands, n, dir };
}

/** How far the white beam into crystal `i` has reached at `t` (0 = not left, 1 = arrived). Light is fast: it eases out. */
export function whiteReach(p: PrismPlan, i: number, t: number): number {
  const cr = p.crystals[i];
  if (!cr || t < cr.fireAt) return 0;
  return easeOutCubic((t - cr.fireAt) / Math.max(1, cr.splitAt - cr.fireAt));
}

/**
 * Where colour beam `j`'s tip is at sequence time `t`, or null before it leaves the crystal. It shoots from the crystal
 * to its landing point; Tier 3 sweeps it across the target (each light on its own figure, the reach swelling in and
 * dying as they LOCK onto the centre); Tier 4 folds every colour in until they lie side by side along the lance.
 * `w` is the lance's width in px (the folded colours line its edges). Pure.
 */
export function beamTip(p: PrismPlan, g: PrismGeometry, j: number, t: number, c: HeroPrismConfig = cfg, w = 0): Pt | null {
  const b = p.beams[j];
  const src = g.crystals[b?.crystal ?? 0];
  if (!b || !src || t < b.leaveAt) return null;
  const land = g.lands[j]!;
  const u = clamp((t - b.leaveAt) / Math.max(1, b.arriveAt - b.leaveAt), 0, 1);
  const e = easeOutCubic(u);
  let x = src.x + (land.x - src.x) * e, y = src.y + (land.y - src.y) * e;
  if (p.sweep && t > p.sweepAt) {
    // THE STAGE LIGHTS: each light traces its own loop across the target; the reach swells in, then they lock on.
    const tau = t - p.sweepAt;
    const S = Math.max(1, p.lockAt - p.sweepAt);
    const swell = easeInOutSine(tau / (S * 0.25));
    const lock = easeInOutSine((t - p.lockAt) / Math.max(1, c.lockMs));
    const reach = c.sweepReach * g.radius * swell * (1 - lock);
    const ph = b.hue * 1.7;
    const sx = Math.sin(tau * 0.0105 + ph) * reach;
    const sy = Math.sin(tau * 0.0142 + ph * 1.3 + 0.8) * reach * 0.62;
    // Locking also pulls every light from its fan slot onto the centre.
    const toC = lock;
    x += sx + (g.d.x - land.x) * toC; y += sy + (g.d.y - land.y) * toC;
  }
  if (p.fold && t > p.foldAt) {
    // THE FOLD: every colour pinches in until they lie side by side, the lance between them.
    const f = easeInOutSine((t - p.foldAt) / Math.max(1, p.impactAt - p.foldAt));
    const n = p.beams.length;
    const slot = n > 1 ? (j - (n - 1) / 2) / ((n - 1) / 2) : 0;
    const tx = g.d.x + g.n.x * slot * w * 0.62, ty = g.d.y + g.n.y * slot * w * 0.62;
    x += (tx - x) * f; y += (ty - y) * f;
  }
  return { x, y };
}

/** Where colour beam `j` LEAVES its crystal: the crystal's centre, sliding to its slot beside the lance in the fold. */
export function beamSource(p: PrismPlan, g: PrismGeometry, j: number, t: number, w = 0): Pt {
  const b = p.beams[j];
  const src = g.crystals[b?.crystal ?? 0] ?? g.a;
  if (!b || !p.fold || t <= p.foldAt) return src;
  const f = easeInOutSine((t - p.foldAt) / Math.max(1, p.impactAt - p.foldAt));
  const n = p.beams.length;
  const slot = n > 1 ? (j - (n - 1) / 2) / ((n - 1) / 2) : 0;
  return { x: src.x + g.n.x * slot * w * 0.62 * f, y: src.y + g.n.y * slot * w * 0.62 * f };
}

/** Tier 4: the lance's width at `t` (0 before the fold; it swells through the fold and flares on the impact). */
export function lanceWidth(p: PrismPlan, t: number, full: number): number {
  if (!p.fold || t < p.foldAt) return 0;
  if (t < p.impactAt) return full * easeInOutSine((t - p.foldAt) / Math.max(1, p.impactAt - p.foldAt));
  return full * (1 + 0.6 * Math.exp(-(t - p.impactAt) / 90));
}

// ─── the camera (pure) ─────────────────────────────────────────────────────────────────────────────────────────

const springAt = (ms: number, hz: number, tau: number): number => (ms < 0 ? 0 : Math.exp(-ms / tau) * Math.cos(2 * Math.PI * hz * (ms / 1000)));

/**
 * The camera at sequence time `t` (px in the space the points are in). A push in on the striker through the charge; a
 * small kick back as the white beam leaves; a tiny kick ALONG the light as each colour lands; on THE impact a punch in
 * and a directional shake along the light. Tier 4 builds instead: the view pushes in through the fold, a tremor grows,
 * and the impact rings both ways. Deterministic (sines and springs): a replay moves identically. Pure.
 */
export function prismCameraAt(p: PrismPlan, c: HeroPrismConfig, t: number, dir: Pt = { x: 1, y: 0 }): { zoom: number; x: number; y: number } {
  if (p.reduced) return { zoom: 1, x: 0, y: 0 };
  let z = 0;
  if (t >= p.chargeAt && t < p.impactAt) {
    z += p.zoom * easeInOutSine((t - p.chargeAt) / Math.max(1, p.fireAt - p.chargeAt));
    if (p.fold && t >= p.foldAt) z += p.zoom * 0.9 * easeInOutSine((t - p.foldAt) / Math.max(1, p.impactAt - p.foldAt));
    if (p.sweep && t >= p.lockAt) z += p.zoom * 0.5 * easeInOutSine((t - p.lockAt) / Math.max(1, p.impactAt - p.lockAt));
  } else if (t >= p.impactAt) {
    z += (p.zoom * (p.fold ? 1.9 : 1) + p.punch) * Math.exp(-(t - p.impactAt) / Math.max(1, c.zoomOutMs / 4));
  }
  let x = 0, y = 0;
  const kick = (at: number, amp: number, tau: number, hz: number, v: Pt): void => {
    const age = t - at;
    if (age < 0) return;
    const s = springAt(age, hz, tau);
    const across = amp * 0.2 * Math.sin(age * 0.09) * Math.exp(-age / tau);
    x += v.x * amp * s + -v.y * across;
    y += v.y * amp * s + v.x * across;
  };
  p.crystals.forEach((cr) => kick(cr.fireAt, -p.shakePx * 0.12, 45, 14, dir));
  p.arrivals.forEach((at) => kick(at, p.shakePx * 0.1, 40, 18, dir));
  if (p.fold) {
    if (t >= p.foldAt && t < p.impactAt) {
      const u = (t - p.foldAt) / Math.max(1, p.impactAt - p.foldAt);
      const a = p.shakePx * 0.16 * u * u;
      x += a * Math.sin(t * 0.13);
      y += a * Math.sin(t * 0.17 + 1.3);
    }
    const age = t - p.impactAt;
    if (age >= 0) {
      const env = Math.exp(-age / Math.max(1, c.shakeMs / 4));
      x += p.shakePx * 0.8 * env * Math.sin(age * 0.105 + 0.5);
      y += p.shakePx * env * Math.cos(age * 0.093);
    }
  } else {
    kick(p.impactAt, p.shakePx, Math.max(1, c.shakeMs / 4), 16, dir);
  }
  return { zoom: 1 + Math.max(0, z), x, y };
}

/**
 * Where the camera anchors: the STRIKER through the charge, sliding toward the struck hero while the light crosses,
 * and the DEFENDER from the first landing on. A zoom anchored on a point keeps that point still. Pure.
 */
export function prismCameraFocus(p: PrismPlan, t: number, a: Pt, d: Pt): Pt {
  const settle = p.beams.length ? Math.min(...p.beams.map((b) => b.arriveAt)) : p.impactAt;
  if (t <= p.fireAt) return a;
  if (t >= settle) return d;
  const e = easeInOutSine((t - p.fireAt) / Math.max(1, settle - p.fireAt));
  return { x: a.x + (d.x - a.x) * e, y: a.y + (d.y - a.y) * e };
}
