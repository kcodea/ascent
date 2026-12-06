/**
 * EVENT HORIZON (style `horizon`, a Legendary, dev only until it has a cosmetic): its tuned values, its pure timeline,
 * the pure light-bending maths and the pure camera.
 *
 * THE IDEA: GRAVITATIONAL LENSING. A tiny black hole opens over the struck hero and BENDS LIGHT. A thin Einstein ring
 * of bent light hugs its dark disc, a starfield drawn on our own layer is lensed round it (each star pushed outward and
 * smeared into an arc along the ring, with a faint second image on the far side), streaks of light curve round it or
 * fall in, and thin lensing rings shimmer outward. The board is DOM under the Pixi canvas, so nothing warps the board:
 * the bending is sold by light that visibly bends, and by a short transform-only stretch of the struck portrait.
 *
 * OWNER RULING (2026-12-06): it must be pushed apart from the shipped Void (`../heroVoid/`): no orbs lobbed at the
 * target, no portraits dragged across the board, no swirl of orbs. Nothing here is thrown: the hole simply OPENS.
 *
 * THE BEATS (base ms before the playback speed):
 *  1. THE DAMAGE FORMATION (shared, `../heroAttack/damageFormation.ts`). Its end is this style's start (`chargeAt`).
 *  2. CHARGE. The total dives into the striker; a lens ring tightens over the striker's portrait; the view pushes in.
 *  3. OPEN. A pinpoint flash over the struck hero and the hole opens (a dark disc, a photon glow, the Einstein ring).
 *  4. HOLD. Light bends: starlight is lensed into arcs, streaks curve in, lensing rings shimmer outward. From Tier 2 the
 *     struck portrait stretches toward the hole. Tier 3 adds a thin bright disc of light spinning up edge-on, and
 *     sparks pulled off the board along curved paths. Tier 4 bends the whole view: streaks from every edge.
 *  5. COLLAPSE. The hole shrinks to a dot, pulling its light in. Tier 4: the screen goes DARK for a beat.
 *  6. IMPACT. A flare, and light blows outward in a clean ring. The consequence lands ONCE, here.
 *
 * TIERS are the shared thresholds (Tier 1: 1-5, Tier 2: 6-11, Tier 3: 12-19, Tier 4: 20+; a knockout always plays
 * Tier 4). Reduced motion: no scene, no camera; the numbers fade and the blow lands.
 *
 * Tuner convention (the Blast's): localStorage in DEV only, values clamped on write and on load; production always
 * plays DEFAULTS. The preview speed is how you are LOOKING and is never saved.
 */
import { clamp, easeInOutSine, hexToNum, seededRng, type Pt } from '../heroAttack/easing';
import { HERO_ATTACK_TIER_THRESHOLDS, TIERS, reducedAttackTimeline, type TierNum, attackTier, type AttackTierContext } from '../heroAttack/tiers';

export { TIERS, hexToNum, type TierNum };

/** The per-tier dials. A config key is `t1..t4` + one of these. */
export const HORIZON_TIER_SUFFIXES = [
  'ChargeMs', 'HoldMs', 'CollapseMs', 'DarkMs', 'Hole', 'Ring', 'Rays', 'Stars', 'Field', 'LensRings', 'Disc', 'Sparks',
  'EdgeRays', 'Stretch', 'Veil', 'Shake', 'Zoom', 'Punch', 'Burst', 'Glitter', 'SettleMs', 'Dim',
] as const;
export type HorizonTierSuffix = (typeof HORIZON_TIER_SUFFIXES)[number];
type TierKey = `t${TierNum}${HorizonTierSuffix}`;

interface GlobalConfig {
  tier2At: number; tier3At: number; tier4At: number;
  // Charge
  absorbMs: number;
  heroSwell: number;
  // The hole
  /** How far the hole sits off the struck portrait's centre, toward the striker (portrait radii). */
  holeOffset: number;
  /** How long the hole takes to open (ms). */
  openMs: number;
  /** The photon glow hugging the disc (opacity). */
  photonGlow: number;
  /** The Einstein ring's line opacity. */
  ringAlpha: number;
  // Lensed starlight
  /** How fast the background stars drift round the hole (radians a second at one portrait radius). */
  starDrift: number;
  /** Star size (x the base). */
  starSize: number;
  /** How far a lensed arc may stretch along the ring (x its round size). */
  arcStretch: number;
  /** The faint second image on the far side of the ring (opacity x the first). */
  secondImage: number;
  // Light streaks
  rayMs: number;
  rayTrailMs: number;
  rayWidth: number;
  /** How hard the hole bends a streak (the impact parameter, in hole radii, below which it falls in). */
  rayCapture: number;
  // Lensing rings
  lensRingGrow: number;
  lensRingMs: number;
  // Tier 3+: the disc of light
  discSize: number;
  discFlat: number;
  discTilt: number;
  discSpin: number;
  // Portraits
  /** The struck portrait's slide toward the hole at full stretch (px at stage scale 1). */
  pullPx: number;
  knockPx: number;
  squash: number;
  // The blow-out
  blowRing: number;
  flashAlpha: number;
  // Camera
  shakeMs: number;
  zoomOutMs: number;
  reducedFadeMs: number;
  // Colours
  colorLight: string;
  colorRing: string;
  colorDisc: string;
  colorPlayer: string;
  colorFoe: string;
  colorShadow: string;
  // Sound: a clip, a gain and a pitch per cue ('' = silent)
  sfxChargeClip: string; sfxChargeGain: number; sfxChargeRate: number;
  sfxOpenClip: string; sfxOpenGain: number; sfxOpenRate: number;
  sfxRingClip: string; sfxRingGain: number; sfxRingRate: number;
  sfxCollapseClip: string; sfxCollapseGain: number; sfxCollapseRate: number;
  sfxBlowClip: string; sfxBlowGain: number; sfxBlowRate: number;
  sfxThumpClip: string; sfxThumpGain: number; sfxThumpRate: number;
  sfxBigClip: string; sfxBigGain: number; sfxBigRate: number;
  sfxDroneGain: number; sfxDroneLowHz: number; sfxDroneHighHz: number;
  sfxImpactLenMs: number;
  sfxTailMix: number;
  sfxDuck: number;
  // Preview only (the tuner's Play buttons). Never read by a real fight, and left out of Copy JSON.
  previewDamage: number;
  previewParts: number;
}
export type HeroHorizonConfig = GlobalConfig & Record<TierKey, number>;

export const HERO_HORIZON_COLOR_KEYS = ['colorLight', 'colorRing', 'colorDisc', 'colorPlayer', 'colorFoe', 'colorShadow'] as const;
export const HERO_HORIZON_CLIP_KEYS = [
  'sfxChargeClip', 'sfxOpenClip', 'sfxRingClip', 'sfxCollapseClip', 'sfxBlowClip', 'sfxThumpClip', 'sfxBigClip',
] as const;
type ColorKey = (typeof HERO_HORIZON_COLOR_KEYS)[number];
type ClipKey = (typeof HERO_HORIZON_CLIP_KEYS)[number];
export type HeroHorizonStrKey = ColorKey | ClipKey;
export type HeroHorizonNumKey = Exclude<keyof HeroHorizonConfig, HeroHorizonStrKey>;

/** Tier 1 .. 4 per suffix: the escalation ladder. */
const TIER_DEFAULTS: Record<HorizonTierSuffix, [number, number, number, number]> = {
  ChargeMs: [240, 280, 320, 360],
  HoldMs: [460, 760, 900, 1060],
  CollapseMs: [140, 160, 180, 200],
  DarkMs: [0, 0, 0, 300],
  // The disc's radius (portrait radii): a pinpoint, growing with the blow.
  Hole: [0.1, 0.13, 0.16, 0.2],
  // The Einstein ring's radius (hole radii).
  Ring: [2, 2.1, 2.2, 2.4],
  Rays: [4, 9, 12, 14],
  Stars: [18, 30, 40, 56],
  // How far out the lensed starfield reaches (portrait radii).
  Field: [1.5, 2, 2.4, 3.2],
  LensRings: [1, 3, 4, 6],
  Disc: [0, 0, 1, 1],
  Sparks: [0, 0, 22, 34],
  EdgeRays: [0, 0, 0, 26],
  Stretch: [0, 0.1, 0.13, 0.16],
  // The scene's own shade over the board round the hole (normal blend, so the light reads on a light board).
  Veil: [0.42, 0.52, 0.6, 0.64],
  Shake: [4, 7, 11, 18],
  Zoom: [0.02, 0.03, 0.045, 0.065],
  Punch: [0.02, 0.03, 0.04, 0.06],
  Burst: [0.8, 1, 1.3, 2],
  Glitter: [10, 16, 24, 40],
  SettleMs: [300, 340, 400, 480],
  Dim: [0.1, 0.2, 0.32, 0.45],
};

export const HORIZON_TIER_RANGES: Record<HorizonTierSuffix, [number, number, number]> = {
  ChargeMs: [60, 1200, 10],
  HoldMs: [200, 2500, 10],
  CollapseMs: [60, 600, 5],
  DarkMs: [0, 900, 10],
  Hole: [0.04, 0.5, 0.005],
  Ring: [1.3, 4, 0.05],
  Rays: [0, 24, 1],
  Stars: [0, 80, 1],
  Field: [0.8, 6, 0.05],
  LensRings: [0, 10, 1],
  Disc: [0, 1, 1],
  Sparks: [0, 60, 1],
  EdgeRays: [0, 40, 1],
  Stretch: [0, 0.4, 0.005],
  Veil: [0, 0.9, 0.01],
  Shake: [0, 40, 0.5],
  Zoom: [0, 0.14, 0.002],
  Punch: [0, 0.1, 0.001],
  Burst: [0.3, 3, 0.05],
  Glitter: [0, 60, 1],
  SettleMs: [0, 1600, 10],
  Dim: [0, 0.8, 0.01],
};

const tierDefaults = Object.fromEntries(TIERS.flatMap((t) => HORIZON_TIER_SUFFIXES.map((s) => [`t${t}${s}`, TIER_DEFAULTS[s][t - 1]]))) as Record<TierKey, number>;

export const HERO_HORIZON_DEFAULTS: HeroHorizonConfig = {
  // The shared, owner-approved thresholds (6 / 12 / 20): the same blow steps the Horizon up exactly where it steps Blast up.
  ...HERO_ATTACK_TIER_THRESHOLDS,
  absorbMs: 190,
  heroSwell: 0.06,
  holeOffset: 0.55,
  openMs: 200,
  photonGlow: 0.75,
  ringAlpha: 0.95,
  starDrift: 0.55,
  starSize: 1.35,
  arcStretch: 5,
  secondImage: 0.45,
  rayMs: 640,
  rayTrailMs: 190,
  rayWidth: 7,
  rayCapture: 2.6,
  lensRingGrow: 2.6,
  lensRingMs: 620,
  discSize: 3.4,
  discFlat: 0.2,
  discTilt: -0.24,
  discSpin: 1.6,
  pullPx: 14,
  knockPx: 20,
  squash: 0.12,
  blowRing: 1,
  flashAlpha: 0.85,
  shakeMs: 360,
  zoomOutMs: 380,
  reducedFadeMs: 260,
  colorLight: '#ffe6bf',
  colorRing: '#fff7e6',
  colorDisc: '#ffb066',
  colorPlayer: '#7d8bff',
  colorFoe: '#ff4f6a',
  colorShadow: '#020106',
  sfxChargeClip: 'fx/oona-powerup', sfxChargeGain: 0.35, sfxChargeRate: 0.7,
  sfxOpenClip: 'fx/horizon-open', sfxOpenGain: 0.8, sfxOpenRate: 1,
  sfxRingClip: 'prismaticpick', sfxRingGain: 0.16, sfxRingRate: 0.62,
  sfxCollapseClip: 'fx/horizon-collapse', sfxCollapseGain: 0.85, sfxCollapseRate: 1,
  sfxBlowClip: 'fx/horizon-blowout', sfxBlowGain: 0.85, sfxBlowRate: 1,
  sfxThumpClip: 'smack2', sfxThumpGain: 0.5, sfxThumpRate: 0.7,
  sfxBigClip: 'fx/blue-impact-hit', sfxBigGain: 0.5, sfxBigRate: 0.75,
  sfxDroneGain: 0.26, sfxDroneLowHz: 55, sfxDroneHighHz: 240,
  sfxImpactLenMs: 1400,
  sfxTailMix: 0.16,
  sfxDuck: 0.5,
  previewDamage: 12,
  previewParts: 4,
  ...tierDefaults,
};

const GLOBAL_RANGES: Record<Exclude<keyof GlobalConfig, HeroHorizonStrKey>, [number, number, number]> = {
  tier2At: [2, 40, 1], tier3At: [2, 60, 1], tier4At: [2, 80, 1],
  absorbMs: [60, 600, 10],
  heroSwell: [0, 0.3, 0.01],
  holeOffset: [0, 1.5, 0.01],
  openMs: [40, 800, 10],
  photonGlow: [0, 1.5, 0.01],
  ringAlpha: [0, 1, 0.01],
  starDrift: [0, 3, 0.01],
  starSize: [0.3, 3, 0.05],
  arcStretch: [1, 12, 0.1],
  secondImage: [0, 1, 0.01],
  rayMs: [200, 2000, 10],
  rayTrailMs: [40, 600, 5],
  rayWidth: [1, 30, 0.5],
  rayCapture: [1.1, 6, 0.05],
  lensRingGrow: [1.1, 6, 0.05],
  lensRingMs: [150, 2000, 10],
  discSize: [1.5, 8, 0.05],
  discFlat: [0.05, 1, 0.01],
  discTilt: [-1.5, 1.5, 0.01],
  discSpin: [0, 6, 0.05],
  pullPx: [0, 60, 1],
  knockPx: [0, 60, 1],
  squash: [0, 0.3, 0.01],
  blowRing: [0.3, 3, 0.05],
  flashAlpha: [0, 1, 0.01],
  shakeMs: [0, 1200, 10],
  zoomOutMs: [60, 1500, 10],
  reducedFadeMs: [60, 1000, 10],
  sfxChargeGain: [0, 2, 0.05], sfxChargeRate: [0.5, 2, 0.01],
  sfxOpenGain: [0, 2, 0.05], sfxOpenRate: [0.5, 2, 0.01],
  sfxRingGain: [0, 2, 0.05], sfxRingRate: [0.3, 2, 0.01],
  sfxCollapseGain: [0, 2, 0.05], sfxCollapseRate: [0.5, 2, 0.01],
  sfxBlowGain: [0, 2, 0.05], sfxBlowRate: [0.5, 2, 0.01],
  sfxThumpGain: [0, 2, 0.05], sfxThumpRate: [0.5, 2, 0.01],
  sfxBigGain: [0, 2, 0.05], sfxBigRate: [0.5, 2, 0.01],
  sfxDroneGain: [0, 2, 0.05], sfxDroneLowHz: [40, 800, 5], sfxDroneHighHz: [100, 3000, 10],
  sfxImpactLenMs: [150, 3500, 10],
  sfxTailMix: [0, 0.6, 0.01],
  sfxDuck: [0, 1, 0.05],
  previewDamage: [1, 60, 1],
  previewParts: [1, 8, 1],
};

/** [min, max, step] per numeric key. Values outside are clamped on write AND on load. */
export const HERO_HORIZON_RANGES: Record<HeroHorizonNumKey, [number, number, number]> = {
  ...GLOBAL_RANGES,
  ...(Object.fromEntries(TIERS.flatMap((t) => HORIZON_TIER_SUFFIXES.map((s) => [`t${t}${s}`, HORIZON_TIER_RANGES[s]]))) as Record<TierKey, [number, number, number]>),
};

/** The hard ceilings a plan can never exceed, whatever the sliders say (so a 40 stays clean, not cluttered). */
export const HORIZON_CAPS = { rays: 24, edgeRays: 40, stars: 80, sparks: 60, glitter: 60, lensRings: 10, shakePx: 40, zoom: 0.14 } as const;

const HEX = /^#[0-9a-f]{6}$/i;
const isColorKey = (k: string): k is ColorKey => (HERO_HORIZON_COLOR_KEYS as readonly string[]).includes(k);
const isClipKey = (k: string): k is ClipKey => (HERO_HORIZON_CLIP_KEYS as readonly string[]).includes(k);

/** One value, made safe: numbers clamped into range (junk = the default), colours #rrggbb, clips a short string. */
export function clampHeroHorizonValue<K extends keyof HeroHorizonConfig>(key: K, value: unknown): HeroHorizonConfig[K] | undefined {
  if (!Object.prototype.hasOwnProperty.call(HERO_HORIZON_DEFAULTS, key)) return undefined;
  const def = HERO_HORIZON_DEFAULTS[key];
  if (isColorKey(key)) {
    if (typeof value !== 'string') return def;
    const v = value.trim();
    return (HEX.test(v) ? v.toLowerCase() : def) as HeroHorizonConfig[K];
  }
  if (isClipKey(key)) return (typeof value === 'string' ? value.trim().slice(0, 160) : def) as HeroHorizonConfig[K];
  const n = typeof value === 'number' ? value : Number(value);
  if (typeof value === 'boolean' || value === null || value === '' || !Number.isFinite(n)) return def;
  const [min, max] = HERO_HORIZON_RANGES[key as HeroHorizonNumKey];
  return Math.min(max, Math.max(min, n)) as HeroHorizonConfig[K];
}

/** A whole saved object, sanitised key by key over the defaults (junk and unknown keys dropped). */
export function sanitizeHeroHorizonConfig(saved: unknown): HeroHorizonConfig {
  const out: HeroHorizonConfig = { ...HERO_HORIZON_DEFAULTS };
  if (!saved || typeof saved !== 'object') return out;
  for (const [k, v] of Object.entries(saved as Record<string, unknown>)) {
    const safe = clampHeroHorizonValue(k as keyof HeroHorizonConfig, v);
    if (safe !== undefined) (out as unknown as Record<string, unknown>)[k] = safe;
  }
  return out;
}

const KEY = 'ascent.herohorizon.v2';

let cfg: HeroHorizonConfig = (() => {
  if (!import.meta.env.DEV || typeof localStorage === 'undefined') return { ...HERO_HORIZON_DEFAULTS };
  try { return sanitizeHeroHorizonConfig(JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { return { ...HERO_HORIZON_DEFAULTS }; }
})();

export function getHeroHorizonConfig(): HeroHorizonConfig { return cfg; }

export function setHeroHorizonValue(key: keyof HeroHorizonConfig, value: number | string): void {
  const safe = clampHeroHorizonValue(key, value);
  if (safe === undefined) return;
  cfg = { ...cfg, [key]: safe };
  if (!import.meta.env.DEV) return;
  try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch { /* ignore */ }
}

export function resetHeroHorizonConfig(): void {
  cfg = { ...HERO_HORIZON_DEFAULTS };
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}

/** The tuned values as JSON for pasting back into DEFAULTS (the preview-only keys left out). */
export function heroHorizonConfigJson(c: HeroHorizonConfig = cfg): string {
  const ship: Partial<HeroHorizonConfig> = { ...c };
  delete ship.previewDamage;
  delete ship.previewParts;
  return JSON.stringify(ship, null, 2);
}

// ─── the preview speed (DEV only, never saved) ─────────────────────────────────────────────────────────────────

export const HERO_HORIZON_SPEEDS = [1, 0.5, 0.25] as const;
export type HeroHorizonSpeed = (typeof HERO_HORIZON_SPEEDS)[number];
let speed: HeroHorizonSpeed = 1;
/** The tuner's slow motion. Always 1 in production. */
export function heroHorizonPreviewSpeed(): HeroHorizonSpeed { return import.meta.env.DEV ? speed : 1; }
export function setHeroHorizonPreviewSpeed(s: HeroHorizonSpeed): void { speed = s; }

// ─── the pure plan ─────────────────────────────────────────────────────────────────────────────────────────────

/** One tier's dials, read out of the config. */
export function horizonTierDials(tier: TierNum, c: HeroHorizonConfig = cfg): Record<HorizonTierSuffix, number> {
  return Object.fromEntries(HORIZON_TIER_SUFFIXES.map((s) => [s, c[`t${tier}${s}`]])) as Record<HorizonTierSuffix, number>;
}

/**
 * One streak of light. It starts `reach` out from the hole (a fraction of the field; an EDGE ray starts beyond the
 * field, from anywhere round the view) heading past it, `b` hole radii to the side (signed). Under `rayCapture` it
 * curves in and falls through the horizon; just over, it whips round the hole; further out it is only bent.
 */
export interface HorizonRay { at: number; ang: number; b: number; reach: number; ms: number; edge: boolean }

export interface HorizonPlanInput extends AttackTierContext {
  /** When the style's own attack starts: the end of the shared damage formation (`formationPlan().endAt`). */
  leadIn?: number;
  /** THE blow, as the engine decided it. */
  total: number;
  /** Screen px between the attacker's and the defender's centres. */
  distance: number;
  reduced?: boolean;
  /** Scatter seed for the streaks (`horizonSeed`): the same fight bends the same light. */
  seed?: number;
}

export interface HorizonPlan {
  reduced: boolean;
  tier: TierNum;
  /** 0..1 across the tiers (Tier 1 = 0, Tier 4 = 1). */
  k: number;
  total: number;
  /** The charge starts: the total dives into the striker, a lens ring tightens over it. */
  chargeAt: number;
  absorbEnd: number;
  /** The pinpoint flashes and the hole opens over the struck hero. */
  openAt: number;
  /** The hole is fully open. */
  openEnd: number;
  /** The collapse starts (the hole shrinks to a dot). */
  collapseAt: number;
  /** The collapse is done: a pinpoint (Tier 4: the dark beat runs from here to the impact). */
  collapseEnd: number;
  /** THE consequence beat: the flare and the blow-out ring. */
  impactAt: number;
  endAt: number;
  /** Lensing rings shimmering outward through the hold (sequence ms). */
  rings: number[];
  rays: HorizonRay[];
  /** Tier 3+: the disc of light spins up edge-on. */
  disc: boolean;
  /** Tier 4: the screen goes dark for a beat before the blow-out. */
  blackout: boolean;
  hole: number;
  ring: number;
  stars: number;
  field: number;
  sparks: number;
  stretch: number;
  veil: number;
  shakePx: number;
  zoom: number;
  punch: number;
  burst: number;
  glitter: number;
  dim: number;
}

/** The whole Event Horizon, in base ms (divide by the playback speed for real time). Pure and deterministic. */
export function horizonPlan(input: HorizonPlanInput, c: HeroHorizonConfig = cfg): HorizonPlan {
  const total = Math.max(0, Math.round(input.total));
  const tier = attackTier(total, input, c); // a knockout always plays Tier 4 (heroAttack/tiers.ts)
  const T = horizonTierDials(tier, c);
  const k = (tier - 1) / 3;
  const looks = {
    hole: T.Hole, ring: T.Ring, stars: Math.round(clamp(T.Stars, 0, HORIZON_CAPS.stars)), field: T.Field,
    sparks: Math.round(clamp(T.Sparks, 0, HORIZON_CAPS.sparks)), stretch: T.Stretch, veil: T.Veil,
    burst: T.Burst, glitter: Math.round(clamp(T.Glitter, 0, HORIZON_CAPS.glitter)), dim: T.Dim,
  };

  if (input.reduced) {
    const r = reducedAttackTimeline(input.leadIn ?? 0, c.reducedFadeMs);
    const at = r.impactAt;
    return {
      reduced: true, tier, k, total, chargeAt: at, absorbEnd: at, openAt: at, openEnd: at, collapseAt: at, collapseEnd: at,
      impactAt: at, endAt: r.endAt, rings: [], rays: [], disc: false, blackout: false,
      ...looks, stars: 0, sparks: 0, glitter: 0, dim: 0, shakePx: 0, zoom: 0, punch: 0,
    };
  }

  const chargeAt = Math.max(0, input.leadIn ?? 0);
  const absorbEnd = chargeAt + c.absorbMs;
  const openAt = chargeAt + Math.max(T.ChargeMs, c.absorbMs);
  const openEnd = openAt + c.openMs;
  const collapseAt = openAt + T.HoldMs;
  const collapseEnd = collapseAt + T.CollapseMs;
  const blackout = T.DarkMs > 0;
  const impactAt = collapseEnd + T.DarkMs;

  // The lensing rings shimmer out evenly through the hold (the first as the hole finishes opening).
  const nRings = Math.round(clamp(T.LensRings, 0, HORIZON_CAPS.lensRings));
  const rings: number[] = [];
  for (let i = 0; i < nRings; i++) rings.push(Math.round(openEnd - 60 + (i / Math.max(1, nRings)) * Math.max(60, collapseAt - openEnd)));

  // The streaks: scattered (seeded) through the hold, each finishing its bend before the collapse swallows the light.
  const rnd = seededRng((input.seed ?? 1) >>> 0);
  const rays: HorizonRay[] = [];
  const nRays = Math.round(clamp(T.Rays, 0, HORIZON_CAPS.rays));
  const span = Math.max(1, collapseAt + T.CollapseMs * 0.5 - openAt - 80);
  for (let i = 0; i < nRays; i++) {
    const u = nRays === 1 ? 0.15 : i / (nRays - 1);
    // Roughly half fall in (inside the capture), the rest whip round or are only bent: alternating, jittered.
    const fall = i % 2 === 0;
    const b = (fall ? 0.6 + rnd() * (c.rayCapture - 1.1) : c.rayCapture + 0.25 + rnd() * 3.2) * (rnd() < 0.5 ? -1 : 1);
    const ms = Math.round(c.rayMs * (0.85 + rnd() * 0.3));
    const at = Math.round(openAt + 60 + u * Math.max(0, span - ms * 0.75));
    rays.push({ at, ang: (i / Math.max(1, nRays)) * Math.PI * 2 + rnd() * 1.4, b, reach: 0.95 + rnd() * 0.3, ms, edge: false });
  }
  // Tier 4: the whole view's light bends in, from every edge, thickening toward the collapse.
  const nEdge = Math.round(clamp(T.EdgeRays, 0, HORIZON_CAPS.edgeRays));
  for (let i = 0; i < nEdge; i++) {
    const u = Math.sqrt((i + rnd() * 0.8) / nEdge); // denser toward the end
    const ms = Math.round(c.rayMs * (1.05 + rnd() * 0.35));
    const at = Math.round(openAt + 40 + u * Math.max(0, collapseAt + T.CollapseMs * 0.6 - openAt - 40 - ms));
    const b = (0.4 + rnd() * (c.rayCapture + 1.2)) * (rnd() < 0.5 ? -1 : 1);
    rays.push({ at, ang: rnd() * Math.PI * 2, b, reach: 1, ms, edge: true });
  }
  rays.sort((p, q) => p.at - q.at);

  const lastBeat = Math.max(impactAt + 520 + 160 * k, impactAt + c.zoomOutMs * 0.8);
  const endAt = Math.round(lastBeat + T.SettleMs);
  return {
    reduced: false, tier, k, total, chargeAt, absorbEnd, openAt, openEnd, collapseAt, collapseEnd, impactAt, endAt,
    rings, rays, disc: T.Disc >= 1, blackout, ...looks,
    shakePx: clamp(T.Shake, 0, HORIZON_CAPS.shakePx),
    zoom: clamp(T.Zoom, 0, HORIZON_CAPS.zoom),
    punch: T.Punch,
  };
}

export type HorizonCueKind = 'charge' | 'open' | 'ring' | 'collapse' | 'dark' | 'impact' | 'end';
export interface HorizonCue { at: number; kind: HorizonCueKind; i: number }

/** Every beat the runner fires, in time order (ties keep this declaration order). */
export function horizonCues(p: HorizonPlan): HorizonCue[] {
  const out: HorizonCue[] = [];
  if (!p.reduced) {
    out.push({ at: p.chargeAt, kind: 'charge', i: 0 });
    out.push({ at: p.openAt, kind: 'open', i: 0 });
    p.rings.forEach((at, i) => out.push({ at, kind: 'ring', i }));
    out.push({ at: p.collapseAt, kind: 'collapse', i: 0 });
    if (p.blackout) out.push({ at: p.collapseEnd, kind: 'dark', i: 0 });
  }
  out.push({ at: p.impactAt, kind: 'impact', i: 0 });
  out.push({ at: p.endAt, kind: 'end', i: 0 });
  const order: Record<HorizonCueKind, number> = { charge: 1, open: 2, ring: 3, collapse: 4, dark: 5, impact: 6, end: 7 };
  return out.map((q, idx) => ({ q, idx })).sort((a, b) => a.q.at - b.q.at || order[a.q.kind] - order[b.q.kind] || a.idx - b.idx).map((x) => x.q);
}

// ─── the curves the scene and the portraits follow (pure) ──────────────────────────────────────────────────────

const smooth = (u: number): number => easeInOutSine(u);
const outCubic = (u: number): number => 1 - Math.pow(1 - clamp(u, 0, 1), 3);
const inCubic = (u: number): number => Math.pow(clamp(u, 0, 1), 3);

/**
 * The hole's size at `t`, as a fraction of the plan's disc: it opens (out-back), breathes a little through the hold,
 * shrinks to a pinpoint on the collapse (ease in: it snaps shut), and is gone at the impact.
 */
export function holeAmount(p: HorizonPlan, t: number, openMs: number): number {
  if (p.reduced || t < p.openAt || t >= p.impactAt) return 0;
  if (t < p.collapseAt) {
    const u = clamp((t - p.openAt) / Math.max(1, openMs), 0, 1);
    const x = u - 1;
    const back = 1 + 2.2 * x * x * x + 1.2 * x * x;
    const grow = 0.08 * smooth((t - p.openAt) / Math.max(1, p.collapseAt - p.openAt));
    return Math.max(0, back) * (1 + grow);
  }
  if (t < p.collapseEnd) return 1.08 * (1 - 0.9 * inCubic((t - p.collapseAt) / Math.max(1, p.collapseEnd - p.collapseAt)));
  return 0.1;
}

/** How strongly the hole bends light at `t` (0..1): it rises as it opens and falls away through the collapse. */
export function lensAmount(p: HorizonPlan, t: number, openMs: number): number {
  if (p.reduced || t < p.openAt || t >= p.impactAt) return 0;
  if (t < p.collapseAt) return outCubic((t - p.openAt) / Math.max(1, openMs * 1.8));
  return 1 - inCubic((t - p.collapseAt) / Math.max(1, p.collapseEnd - p.collapseAt)) * 0.85;
}

/** Tier 4's dark beat (0..1): the screen falls to near black over the collapse's last part and the dark ms. */
export function darkAmount(p: HorizonPlan, t: number): number {
  if (!p.blackout || t < p.collapseEnd - 80) return 0;
  if (t < p.impactAt) return smooth((t - (p.collapseEnd - 80)) / 140);
  return 1 - outCubic((t - p.impactAt) / 260);
}

/** The struck portrait's stretch toward the hole (0..1): builds through the hold, peaks on the collapse, gone on the blow. */
export function pullAmount(p: HorizonPlan, t: number): number {
  if (p.reduced || p.stretch <= 0 || t < p.openAt || t >= p.impactAt) return 0;
  if (t < p.collapseAt) return 0.75 * smooth((t - p.openAt) / Math.max(1, p.collapseAt - p.openAt));
  if (t < p.collapseEnd) return 0.75 + 0.25 * smooth((t - p.collapseAt) / Math.max(1, p.collapseEnd - p.collapseAt));
  // Tier 4's dark beat: held at full, trembling (the runner adds the tremble).
  return 1;
}

/** Where the hole opens: over the struck hero, `holeOffset` portrait radii toward the striker. */
export function horizonHole(a: Pt, d: Pt, radius: number, c: HeroHorizonConfig = cfg): Pt {
  const dx = a.x - d.x, dy = a.y - d.y;
  const l = Math.hypot(dx, dy);
  if (l < 1e-6) return { x: d.x, y: d.y };
  const o = c.holeOffset * radius;
  return { x: d.x + (dx / l) * o, y: d.y + (dy / l) * o };
}

// ─── the light bending (pure) ──────────────────────────────────────────────────────────────────────────────────

/**
 * GRAVITATIONAL LENSING of one background star (a point lens). `beta` is the star's true distance from the hole and
 * `thetaE` the Einstein radius (both px). A star is seen TWICE: the bright image pushed OUT past the ring (`r1`) and a
 * faint one on the far side inside it (`r2`, drawn opposite). Each is smeared along the ring by `tan` (its tangential
 * stretch) and squeezed across it by `rad`. With no lens (`thetaE` 0) the star is where it is, round and single.
 */
export function lensImages(beta: number, thetaE: number): { r1: number; r2: number; tan1: number; tan2: number; rad1: number; rad2: number } {
  const b = Math.max(1e-3, beta);
  const e = Math.max(0, thetaE);
  const s = Math.sqrt(b * b + 4 * e * e);
  const r1 = (b + s) / 2;
  const r2 = (s - b) / 2; // drawn on the OPPOSITE side
  return { r1, r2, tan1: r1 / b, tan2: r2 / b, rad1: 0.5 * (1 + b / s), rad2: 0.5 * (1 - b / s) };
}

/** Samples per streak path (the scene reads between them). */
export const BEND_SAMPLES = 160;

/**
 * A streak of light bent by the hole, integrated once (never per frame). Units: hole radii, the hole at the origin.
 * It starts `start` radii out at angle `ang`, heading back past the hole with impact parameter `b` (signed), and is
 * pulled by an inverse-square pull tuned so that `capture` is the impact parameter below which it falls in. Returns
 * BEND_SAMPLES points evenly spaced in time over its life, and the sample at which it crossed the horizon (or -1).
 * Past the crossing every sample sits ON the horizon, so a trail drawn back in time drains into the hole.
 */
export function bendPath(start: number, ang: number, b: number, capture: number): { xs: Float32Array; ys: Float32Array; fell: number } {
  const xs = new Float32Array(BEND_SAMPLES), ys = new Float32Array(BEND_SAMPLES);
  const ux = Math.cos(ang), uy = Math.sin(ang);
  // Start out along `ang`, shifted sideways by b; head straight back (toward -u).
  let x = ux * start - uy * b, y = uy * start + ux * b;
  const v = 1; // unit speed far away: the life covers about two start-lengths of travel
  let vx = -ux * v, vy = -uy * v;
  // The pull that makes `capture` the falling-in edge at a steady pace (fitted numerically: edge ~ 1 + G (0.9 + 0.6 G)).
  const G = Math.max(0.01, (-0.9 + Math.sqrt(0.81 + 2.4 * Math.max(0, capture - 1))) / 1.2);
  const travel = start * 2.1;
  const sub = 4;
  const dt = travel / ((BEND_SAMPLES - 1) * sub);
  let fell = -1;
  xs[0] = x; ys[0] = y;
  for (let i = 1; i < BEND_SAMPLES; i++) {
    if (fell < 0) {
      for (let k = 0; k < sub; k++) {
        const r2 = x * x + y * y;
        const r = Math.sqrt(r2);
        if (r <= 1) { fell = i; const n = 1 / Math.max(1e-6, r); x *= n; y *= n; break; }
        const a = G / r2;
        vx += (-x / r) * a * dt; vy += (-y / r) * a * dt;
        // Light keeps its pace: the pull turns the streak, it does not speed it up (the bend reads as a curve).
        const sp = Math.hypot(vx, vy) || 1;
        vx = (vx / sp) * v; vy = (vy / sp) * v;
        x += vx * dt; y += vy * dt;
      }
    }
    xs[i] = x; ys[i] = y;
  }
  return { xs, ys, fell };
}

// ─── the camera (pure) ─────────────────────────────────────────────────────────────────────────────────────────

const springAt = (ms: number, hz: number, tau: number): number => (ms < 0 ? 0 : Math.exp(-ms / tau) * Math.cos(2 * Math.PI * hz * (ms / 1000)));

/**
 * The camera at sequence time `t` (px in the points' space). A small push in on the striker through the charge; the
 * push in deepens on the hole through the hold (it draws the eye in); a pull TOWARD the hole on the collapse; then on
 * the blow-out a punch and a shake along the blow that rings both ways. Deterministic: a replay moves identically.
 */
export function horizonCameraAt(p: HorizonPlan, c: HeroHorizonConfig, t: number, dir: Pt = { x: 1, y: 0 }): { zoom: number; x: number; y: number } {
  if (p.reduced) return { zoom: 1, x: 0, y: 0 };
  let z = 0;
  if (t >= p.chargeAt && t < p.impactAt) {
    z += p.zoom * 0.6 * smooth((t - p.chargeAt) / Math.max(1, p.openAt - p.chargeAt));
    if (t >= p.openAt) z += p.zoom * 0.6 * smooth((t - p.openAt) / Math.max(1, p.collapseAt - p.openAt));
    if (t >= p.collapseAt) z += p.punch * 0.5 * smooth((t - p.collapseAt) / Math.max(1, p.collapseEnd - p.collapseAt));
  } else if (t >= p.impactAt) {
    const since = t - p.impactAt;
    z += (p.zoom * 1.2 + p.punch * (1 + p.k)) * Math.exp(-since / Math.max(1, c.zoomOutMs / 4));
  }
  let x = 0, y = 0;
  // The hold: a faint tremor that grows with the tier as the light bends harder.
  if (t >= p.openAt && t < p.impactAt) {
    const u = clamp((t - p.openAt) / Math.max(1, p.collapseEnd - p.openAt), 0, 1);
    const a = p.shakePx * (0.04 + 0.1 * p.k) * u * u;
    x += a * Math.sin(t * 0.13);
    y += a * Math.sin(t * 0.17 + 1.3);
  }
  const age = t - p.impactAt;
  if (age >= 0) {
    const s = springAt(age, 16, Math.max(1, c.shakeMs / 4));
    const env = Math.exp(-age / Math.max(1, c.shakeMs / 4));
    x += dir.x * p.shakePx * s + p.shakePx * 0.5 * p.k * env * Math.sin(age * 0.105 + 0.5);
    y += dir.y * p.shakePx * s + p.shakePx * 0.5 * p.k * env * Math.cos(age * 0.093);
  }
  return { zoom: 1 + Math.max(0, z), x, y };
}

/** Where the camera anchors: the striker through the charge, then across to the hole as it opens. Pure. */
export function horizonCameraFocus(p: HorizonPlan, t: number, a: Pt, hole: Pt): Pt {
  if (t <= p.chargeAt + (p.openAt - p.chargeAt) * 0.5) return a;
  if (t >= p.openEnd) return hole;
  const from = p.chargeAt + (p.openAt - p.chargeAt) * 0.5;
  const e = smooth((t - from) / Math.max(1, p.openEnd - from));
  return { x: a.x + (hole.x - a.x) * e, y: a.y + (hole.y - a.y) * e };
}
