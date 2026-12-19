/**
 * THE FOLD HERO ATTACK (style `fold`, an Ancient; the attack_fold cosmetic): its tuned values, its pure timeline, its pure
 * geometry and its pure camera.
 *
 * THE IDEA: space creases like paper, and the target is caught in the fold. The board itself is DOM under the Pixi
 * canvas and is never captured or warped (owner ruling, "Fold as light"): glowing PANES OF LIGHT fold in real 3D motion
 * (one axis foreshortened through zero with perspective, lit edges along the crease, a back face of a cooler tone), and
 * the areas that fold away go dark with stars showing through. Fine glowing crease lines, additive light, soft motes.
 *
 * THE BEATS (base ms before the playback speed):
 *  1. THE DAMAGE FORMATION (shared by every style). Its end is this style's start (`chargeAt`).
 *  2. THE PINCH. The striker pinches space: two short creases of light close together in front of its portrait.
 *  Tier 1, CREASE SNAP: one bright crease draws across the target; a pane of light lifts off one side of it, folds over
 *     the target and SNAPS back flat. The blow lands on the snap.
 *  Tier 2, TWO CREASES: two creases cross over the target; a pane folds over each in turn; the first snap is a tick, the
 *     second lands the blow where the creases meet.
 *  Tier 3, CRUMPLE: a crease flicks across the target, then the space round it crumples inward (facets of light pulled
 *     toward the portrait over a dark starry hole, streaks of light sucked in), holds, and springs back as a STARBURST of
 *     tapered crease lines. The blow lands on the burst.
 *  Tier 4, ORIGAMI: the whole view becomes a faint sheet of light; it folds onto the target four times (each fold
 *     faster), leaving dark starry space behind; the small packet left over the target crushes to a point, then the
 *     sheet SNAPS OPEN all at once and leaves a glowing crease grid that fades. The blow lands on the snap open.
 *
 * THE CONTRACT: every beat before the blow is FX and sound only. The consequence lands exactly ONCE, on `impactAt`.
 * TIERS are the shared thresholds (a knockout always plays Tier 4). Reduced motion: no light, shake or zoom; the
 * numbers fade and the blow lands.
 *
 * Tuner convention (the Blast's): localStorage in DEV only, values clamped on write and on load; production always
 * plays DEFAULTS.
 */
import { configStore } from '../heroAttack/configStore';
import { clamp, seededRng, type Pt } from '../heroAttack/easing';
import { KO_SHAKE, koDipExtraMs, koTimeScale, type KoDip } from '../heroAttack/knockout';
import {
  HERO_ATTACK_TIER_THRESHOLDS, TIERS, attackTier, isKnockoutVariant, reducedAttackTimeline, type AttackTierContext, type TierNum,
} from '../heroAttack/tiers';

export type { TierNum };

export const FOLD_LEVELS = ['t1', 't2', 't3', 't4'] as const;
export type FoldLevel = (typeof FOLD_LEVELS)[number];

/** The per-tier dials. A config key is `t1..t4` + one of these. */
export const FOLD_TIER_SUFFIXES = ['ReadyMs', 'Reach', 'Shake', 'Zoom', 'Push', 'Punch', 'SettleMs', 'Dim'] as const;
export type FoldTierSuffix = (typeof FOLD_TIER_SUFFIXES)[number];
type TierKey = `${FoldLevel}${FoldTierSuffix}`;

interface GlobalConfig {
  tier2At: number; tier3At: number; tier4At: number;
  absorbMs: number;
  /** A crease drawing across the view. */
  creaseMs: number;
  /** Tiers 1 and 2: a pane folding over the target, hanging there, and snapping back. */
  foldMs: number; hangMs: number; snapMs: number;
  /** How far over the pane folds (1 = flat on the other side). */
  foldOver: number;
  /** Tier 2: each crease's angle off the line of the blow (degrees). */
  crossDeg: number;
  /** Tier 3: the crumple pulling in, the held crush, the spring back. */
  crumpleMs: number; crumpleHoldMs: number; springMs: number;
  /** Tier 3: how many lines the starburst throws. */
  burstLines: number;
  /** Tier 4: the sheet appearing, the first fold, how much faster each next fold is, the packet hold and crush, each snap-open step. */
  sheetMs: number; fold1Ms: number; foldQuicken: number; packetMs: number; crushMs: number; unfoldMs: number;
  /** Tier 4: how far the packet crushes (the scale it shrinks to). */
  crushTo: number;
  /** Tier 4: how long the crease grid glows after the snap open. */
  gridMs: number;
  /** Tier 4: the slow-mo dip on the snap open (the slowest speed, never 0) and how long it eases back. */
  slowMo: number; slowMoMs: number;
  /** How bright a pane of light is (Tier 4's sheet starts fainter and brightens as it stacks). */
  paneAlpha: number; sheetAlpha: number;
  /** How far the pane reaches off the crease, and along it, in struck-portrait radii (times each tier's Reach). */
  paneDepth: number; paneSpan: number;
  /** Perspective: the eye's distance in pane depths (smaller = the fold comes harder at you). */
  perspective: number;
  /** How dark the space a pane leaves is, and how many stars show in it. */
  voidAlpha: number; stars: number;
  /** The crease lines' weight. */
  lineWidth: number;
  /** The impact flash and ring. */
  impactSize: number;
  heroPinch: number;
  knockPx: number;
  squash: number;
  /** Tier 3 / 4: how far the struck portrait is drawn in by the crumple / the crush (a scale fraction). */
  pullIn: number;
  shakeMs: number;
  zoomOutMs: number;
  reducedFadeMs: number;
  colorCrease: string;
  colorCore: string;
  colorEdge: string;
  colorBack: string;
  colorVoid: string;
  colorStar: string;
  colorPlayer: string;
  colorFoe: string;
  sfxPinchClip: string; sfxPinchGain: number; sfxPinchRate: number;
  sfxCreaseClip: string; sfxCreaseGain: number; sfxCreaseRate: number;
  sfxFoldClip: string; sfxFoldGain: number; sfxFoldRate: number;
  sfxWhooshClip: string; sfxWhooshGain: number; sfxWhooshRate: number;
  sfxSnapClip: string; sfxSnapGain: number; sfxSnapRate: number;
  sfxThudClip: string; sfxThudGain: number; sfxThudRate: number;
  sfxImpactClip: string; sfxImpactGain: number; sfxImpactRate: number;
  sfxCrumpleClip: string; sfxCrumpleGain: number; sfxCrumpleRate: number;
  sfxPullClip: string; sfxPullGain: number; sfxPullRate: number;
  sfxBurstClip: string; sfxBurstGain: number; sfxBurstRate: number;
  sfxShimmerClip: string; sfxShimmerGain: number; sfxShimmerRate: number;
  sfxOpenClip: string; sfxOpenGain: number; sfxOpenRate: number;
  sfxTailMix: number;
  sfxDuck: number;
  previewDamage: number;
  previewParts: number;
}
export type HeroFoldConfig = GlobalConfig & Record<TierKey, number>;

export const HERO_FOLD_COLOR_KEYS = ['colorCrease', 'colorCore', 'colorEdge', 'colorBack', 'colorVoid', 'colorStar', 'colorPlayer', 'colorFoe'] as const;
export const HERO_FOLD_CLIP_KEYS = [
  'sfxPinchClip', 'sfxCreaseClip', 'sfxFoldClip', 'sfxWhooshClip', 'sfxSnapClip', 'sfxThudClip', 'sfxImpactClip', 'sfxCrumpleClip',
  'sfxPullClip', 'sfxBurstClip', 'sfxShimmerClip', 'sfxOpenClip',
] as const;
export type HeroFoldStrKey = (typeof HERO_FOLD_COLOR_KEYS)[number] | (typeof HERO_FOLD_CLIP_KEYS)[number];
export type HeroFoldNumKey = Exclude<keyof HeroFoldConfig, HeroFoldStrKey>;

/**
 * Per tier, 1 / 2 / 3 / 4. `ReadyMs`: the pinch before the first crease. `Reach`: the size of the pane (Tiers 1, 2) or
 * the crumple (Tier 3) as a multiple of the base; Tier 4 folds the whole view and ignores it.
 */
const TIER_DEFAULTS: Record<FoldTierSuffix, [number, number, number, number]> = {
  ReadyMs: [240, 260, 280, 320],
  Reach: [1, 1, 1.1, 1],
  Shake: [6, 10, 16, 30],
  Zoom: [0.014, 0.018, 0.024, 0.03],
  Push: [0, 0.006, 0.02, 0.04],
  Punch: [0.02, 0.03, 0.05, 0.09],
  SettleMs: [760, 860, 1100, 1450],
  Dim: [0.08, 0.12, 0.18, 0.26],
};

export const FOLD_TIER_RANGES: Record<FoldTierSuffix, [number, number, number]> = {
  ReadyMs: [80, 1200, 10],
  Reach: [0.4, 2.5, 0.05],
  Shake: [0, 40, 0.5],
  Zoom: [0, 0.1, 0.002],
  Push: [0, 0.2, 0.002],
  Punch: [0, 0.15, 0.001],
  SettleMs: [0, 3000, 10],
  Dim: [0, 0.6, 0.01],
};

const tierDefaults = Object.fromEntries(TIERS.flatMap((t) => FOLD_TIER_SUFFIXES.map((s) => [`t${t}${s}`, TIER_DEFAULTS[s][t - 1]]))) as Record<TierKey, number>;

export const HERO_FOLD_DEFAULTS: HeroFoldConfig = {
  ...HERO_ATTACK_TIER_THRESHOLDS,
  absorbMs: 160,
  creaseMs: 150,
  foldMs: 300, hangMs: 60, snapMs: 95,
  foldOver: 0.9,
  crossDeg: 32,
  crumpleMs: 520, crumpleHoldMs: 170, springMs: 620,
  burstLines: 14,
  sheetMs: 240, fold1Ms: 340, foldQuicken: 0.76, packetMs: 80, crushMs: 210, unfoldMs: 72,
  crushTo: 0.16,
  gridMs: 1150,
  slowMo: 0.45, slowMoMs: 300,
  paneAlpha: 0.7, sheetAlpha: 0.3,
  paneDepth: 2.3, paneSpan: 2.8,
  perspective: 3.4,
  voidAlpha: 0.8, stars: 90,
  lineWidth: 1,
  impactSize: 1,
  heroPinch: 0.06,
  knockPx: 20,
  squash: 0.08,
  pullIn: 0.12,
  shakeMs: 520,
  zoomOutMs: 460,
  reducedFadeMs: 260,
  colorCrease: '#ffe0a0',
  colorCore: '#fffaf0',
  colorEdge: '#8af5ff',
  colorBack: '#c9a6ff',
  colorVoid: '#05030c',
  colorStar: '#d6ecff',
  colorPlayer: '#ffe9b0',
  colorFoe: '#ff7a5c',
  sfxPinchClip: 'fx/pack-pinch', sfxPinchGain: 0.55, sfxPinchRate: 1.15,
  sfxCreaseClip: 'fx/reveal-shimmer', sfxCreaseGain: 0.5, sfxCreaseRate: 1.5,
  sfxFoldClip: 'fx/pack-card-flip', sfxFoldGain: 0.9, sfxFoldRate: 0.8,
  sfxWhooshClip: 'fx/evolve-whoosh', sfxWhooshGain: 0.45, sfxWhooshRate: 1.2,
  sfxSnapClip: 'fx/universfield-whip-snap-242215', sfxSnapGain: 0.7, sfxSnapRate: 1,
  sfxThudClip: 'fx/universfield-ground-impact-352053', sfxThudGain: 0.7, sfxThudRate: 1,
  sfxImpactClip: 'fx/reveal-impact-1', sfxImpactGain: 0.6, sfxImpactRate: 1,
  sfxCrumpleClip: 'fx/pack-crinkle-1', sfxCrumpleGain: 0.9, sfxCrumpleRate: 0.85,
  sfxPullClip: 'fx/stars-implode', sfxPullGain: 0.6, sfxPullRate: 1.1,
  sfxBurstClip: 'fx/pack-pulse-boom', sfxBurstGain: 0.8, sfxBurstRate: 1,
  sfxShimmerClip: 'fx/quest-shimmer', sfxShimmerGain: 0.45, sfxShimmerRate: 1.2,
  sfxOpenClip: 'fx/universfield-cinematic-swoosh-impact-454392', sfxOpenGain: 0.85, sfxOpenRate: 1,
  sfxTailMix: 0.2,
  sfxDuck: 0.6,
  previewDamage: 12,
  previewParts: 4,
  ...tierDefaults,
};

const G = (lo: number, hi: number, step: number): [number, number, number] => [lo, hi, step];
const GLOBAL_RANGES: Record<Exclude<keyof GlobalConfig, HeroFoldStrKey>, [number, number, number]> = {
  tier2At: G(2, 40, 1), tier3At: G(2, 60, 1), tier4At: G(2, 80, 1),
  absorbMs: G(60, 600, 10),
  creaseMs: G(40, 600, 10),
  foldMs: G(80, 1200, 10), hangMs: G(0, 600, 10), snapMs: G(30, 400, 5),
  foldOver: G(0.3, 1, 0.01),
  crossDeg: G(5, 80, 1),
  crumpleMs: G(120, 1500, 10), crumpleHoldMs: G(0, 800, 10), springMs: G(120, 1600, 10),
  burstLines: G(4, 24, 1),
  sheetMs: G(60, 800, 10), fold1Ms: G(100, 1000, 10), foldQuicken: G(0.4, 1, 0.01), packetMs: G(0, 600, 10), crushMs: G(60, 800, 10), unfoldMs: G(30, 300, 5),
  crushTo: G(0.05, 0.8, 0.01),
  gridMs: G(200, 3000, 10),
  slowMo: G(0.1, 1, 0.01), slowMoMs: G(0, 1200, 10),
  paneAlpha: G(0.05, 1, 0.01), sheetAlpha: G(0.02, 0.6, 0.01),
  paneDepth: G(0.8, 5, 0.05), paneSpan: G(0.8, 6, 0.05),
  perspective: G(1.6, 12, 0.1),
  voidAlpha: G(0, 1, 0.01), stars: G(0, 120, 1),
  lineWidth: G(0.3, 3, 0.05),
  impactSize: G(0.3, 3, 0.05),
  heroPinch: G(0, 0.3, 0.005),
  knockPx: G(0, 60, 1),
  squash: G(0, 0.3, 0.01),
  pullIn: G(0, 0.4, 0.01),
  shakeMs: G(0, 1500, 10),
  zoomOutMs: G(60, 1500, 10),
  reducedFadeMs: G(60, 1000, 10),
  sfxPinchGain: G(0, 3, 0.05), sfxPinchRate: G(0.5, 2.5, 0.01),
  sfxCreaseGain: G(0, 3, 0.05), sfxCreaseRate: G(0.5, 2.5, 0.01),
  sfxFoldGain: G(0, 3, 0.05), sfxFoldRate: G(0.5, 2.5, 0.01),
  sfxWhooshGain: G(0, 3, 0.05), sfxWhooshRate: G(0.5, 2.5, 0.01),
  sfxSnapGain: G(0, 3, 0.05), sfxSnapRate: G(0.5, 2.5, 0.01),
  sfxThudGain: G(0, 3, 0.05), sfxThudRate: G(0.5, 2.5, 0.01),
  sfxImpactGain: G(0, 3, 0.05), sfxImpactRate: G(0.5, 2.5, 0.01),
  sfxCrumpleGain: G(0, 3, 0.05), sfxCrumpleRate: G(0.5, 2.5, 0.01),
  sfxPullGain: G(0, 3, 0.05), sfxPullRate: G(0.5, 2.5, 0.01),
  sfxBurstGain: G(0, 3, 0.05), sfxBurstRate: G(0.5, 2.5, 0.01),
  sfxShimmerGain: G(0, 3, 0.05), sfxShimmerRate: G(0.5, 2.5, 0.01),
  sfxOpenGain: G(0, 3, 0.05), sfxOpenRate: G(0.5, 2.5, 0.01),
  sfxTailMix: G(0, 1, 0.01),
  sfxDuck: G(0, 1, 0.05),
  previewDamage: G(1, 60, 1),
  previewParts: G(1, 8, 1),
};

export const HERO_FOLD_RANGES: Record<HeroFoldNumKey, [number, number, number]> = {
  ...GLOBAL_RANGES,
  ...(Object.fromEntries(TIERS.flatMap((t) => FOLD_TIER_SUFFIXES.map((s) => [`t${t}${s}`, FOLD_TIER_RANGES[s]]))) as Record<TierKey, [number, number, number]>),
};

/** Hard caps whatever the tuner says. */
export const FOLD_CAPS = { shakePx: 40, zoom: 0.1, stars: 120, facets: 140, burstLines: 24, streaks: 36 } as const;

const store = configStore<HeroFoldConfig>({
  key: 'ascent.herofold.v1', defaults: HERO_FOLD_DEFAULTS, ranges: HERO_FOLD_RANGES,
  colorKeys: HERO_FOLD_COLOR_KEYS, clipKeys: HERO_FOLD_CLIP_KEYS, previewKeys: ['previewDamage', 'previewParts'],
});
export const heroFoldStore = store;
export const getHeroFoldConfig = store.get;
export const clampHeroFoldValue = store.clamp;
export const sanitizeHeroFoldConfig = store.sanitize;
export const heroFoldConfigJson = store.json;
/** The preview speed hook (Recruit + the Collection read one per style). Always 1. */
export function heroFoldPreviewSpeed(): number { return 1; }

export function foldTierDials(tier: TierNum, c: HeroFoldConfig = store.get()): Record<FoldTierSuffix, number> {
  return Object.fromEntries(FOLD_TIER_SUFFIXES.map((s) => [s, c[`t${tier}${s}`]])) as Record<FoldTierSuffix, number>;
}

// ─── the pure plan ─────────────────────────────────────────────────────────────────────────────────────────────

export interface FoldPlanInput extends AttackTierContext {
  leadIn?: number;
  total: number;
  distance: number;
  reduced?: boolean;
}

/** The four looks: `snap` (Tier 1), `cross` (Tier 2), `crumple` (Tier 3), `origami` (Tier 4). */
export type FoldKind = 'snap' | 'cross' | 'crumple' | 'origami';

/** A crease drawing across the view: it starts at `at` and is fully drawn at `end`. */
export interface CreaseBeat { at: number; end: number }
/**
 * A pane folding over a crease and back (Tiers 1 and 2): it lifts at `at`, is over at `over`, hangs until `snapAt`, and
 * is slammed flat again at `end` (the snap).
 */
export interface PaneBeat { at: number; over: number; snapAt: number; end: number }
/** One fold of the origami (Tier 4): the flap turns from `at` to `end`. */
export interface StepBeat { at: number; end: number }

export interface FoldPlan {
  reduced: boolean;
  tier: TierNum;
  kind: FoldKind;
  k: number;
  total: number;
  ko: boolean;
  chargeAt: number;
  absorbEnd: number;
  /** The pinch closes; the first crease starts drawing. */
  fireAt: number;
  creases: CreaseBeat[];
  /** Tiers 1 and 2. Every snap but the last is a tick (FX and sound only); the last is the blow. */
  panes: PaneBeat[];
  /** Tier 3: the crumple pulls in from `crumpleAt` to `crumpleEnd`, holds, and bursts on the impact. */
  crumpleAt: number;
  crumpleEnd: number;
  /** Tier 4: the sheet appears at `sheetAt`; four folds; the packet crushes from `crushAt` to `crushEnd`; four snap-open steps. */
  sheetAt: number;
  folds: StepBeat[];
  crushAt: number;
  crushEnd: number;
  unfolds: StepBeat[];
  /** Marks before the blow (a tick snap, the crush flash): the camera jolts. */
  hits: number[];
  impactAt: number;
  /** The slow-mo dip on Tier 4's snap open (null below Tier 4). */
  dip: KoDip | null;
  endAt: number;
  reach: number;
  shakePx: number;
  zoom: number;
  push: number;
  punch: number;
  dim: number;
}

export function foldKind(tier: TierNum): FoldKind { return tier === 1 ? 'snap' : tier === 2 ? 'cross' : tier === 3 ? 'crumple' : 'origami'; }

/** The whole Fold, in base ms. Pure and deterministic. */
export function foldPlan(input: FoldPlanInput, c: HeroFoldConfig = store.get()): FoldPlan {
  const total = Math.max(0, Math.round(input.total));
  const tier = attackTier(total, input, c);
  const kind = foldKind(tier);
  const ko = tier === 4 && isKnockoutVariant(input);
  const L = foldTierDials(tier, c);
  const k = (tier - 1) / 3;
  const base = {
    tier, kind, k, total, ko, reach: L.Reach,
    shakePx: clamp(L.Shake * (ko ? KO_SHAKE : 1), 0, FOLD_CAPS.shakePx), zoom: clamp(L.Zoom, 0, FOLD_CAPS.zoom),
    push: L.Push, punch: L.Punch * (ko ? 1.2 : 1), dim: L.Dim,
  };
  const none = { creases: [], panes: [], crumpleAt: -1, crumpleEnd: -1, sheetAt: -1, folds: [], crushAt: -1, crushEnd: -1, unfolds: [], hits: [] };
  if (input.reduced) {
    const r = reducedAttackTimeline(input.leadIn ?? 0, c.reducedFadeMs);
    return {
      ...base, ...none, reduced: true, chargeAt: r.impactAt, absorbEnd: r.impactAt, fireAt: r.impactAt, impactAt: r.impactAt, dip: null, endAt: r.endAt,
      shakePx: 0, zoom: 0, push: 0, punch: 0, dim: 0,
    };
  }
  const chargeAt = Math.max(0, input.leadIn ?? 0);
  const absorbEnd = chargeAt + c.absorbMs;
  const fireAt = chargeAt + Math.max(L.ReadyMs, c.absorbMs);
  const creases: CreaseBeat[] = [];
  const panes: PaneBeat[] = [];
  const folds: StepBeat[] = [];
  const unfolds: StepBeat[] = [];
  const hits: number[] = [];
  let crumpleAt = -1, crumpleEnd = -1, sheetAt = -1, crushAt = -1, crushEnd = -1, impactAt: number;
  const pane = (at: number, scale: number): PaneBeat => {
    const over = at + Math.round(c.foldMs * scale);
    const snapAt = over + Math.round(c.hangMs * scale);
    return { at, over, snapAt, end: snapAt + c.snapMs };
  };
  if (kind === 'snap') {
    creases.push({ at: fireAt, end: fireAt + c.creaseMs });
    panes.push(pane(fireAt + Math.round(c.creaseMs * 0.9), 1));
    impactAt = panes[0]!.end;
  } else if (kind === 'cross') {
    // The first crease, its pane (a tick), the second crease drawn while the first pane falls back, its pane (the blow).
    creases.push({ at: fireAt, end: fireAt + c.creaseMs });
    panes.push(pane(fireAt + Math.round(c.creaseMs * 0.85), 0.8));
    const c2 = panes[0]!.snapAt - Math.round(c.creaseMs * 0.4);
    creases.push({ at: c2, end: c2 + c.creaseMs });
    panes.push(pane(Math.max(panes[0]!.end + 20, c2 + Math.round(c.creaseMs * 0.85)), 0.85));
    hits.push(panes[0]!.end);
    impactAt = panes[1]!.end;
  } else if (kind === 'crumple') {
    // A crease flicks across, then the space crumples onto it, holds, and springs back as the starburst.
    creases.push({ at: fireAt, end: fireAt + c.creaseMs });
    crumpleAt = fireAt + Math.round(c.creaseMs * 0.7);
    crumpleEnd = crumpleAt + c.crumpleMs;
    impactAt = crumpleEnd + c.crumpleHoldMs;
  } else {
    // The sheet lights up during the pinch; the first fold line draws; four folds, each faster; the packet holds and
    // crushes; a flash; the sheet snaps open in four quick steps; the blow lands as it lies flat.
    sheetAt = chargeAt + Math.round(c.absorbMs * 0.5);
    creases.push({ at: fireAt - Math.round(c.creaseMs * 0.4), end: fireAt + Math.round(c.creaseMs * 0.6) });
    let at = Math.max(fireAt + Math.round(c.creaseMs * 0.6), sheetAt + c.sheetMs);
    let ms = c.fold1Ms;
    for (let i = 0; i < 4; i++) { const d = Math.max(40, Math.round(ms)); folds.push({ at, end: at + d }); at += d; ms *= c.foldQuicken; }
    crushAt = at + c.packetMs;
    crushEnd = crushAt + c.crushMs;
    hits.push(crushEnd);
    at = crushEnd + 20;
    for (let i = 0; i < 4; i++) { unfolds.push({ at, end: at + c.unfoldMs }); at += c.unfoldMs; }
    impactAt = at;
  }
  const tail = kind === 'origami' ? Math.max(L.SettleMs, c.gridMs * 0.9) : L.SettleMs;
  const endAt = impactAt + Math.max(c.zoomOutMs * 0.8, tail);
  const dip: KoDip | null = tier === 4 && c.slowMoMs > 0
    ? { at: impactAt, lo: ko ? Math.max(0.1, c.slowMo * 0.7) : c.slowMo, ms: c.slowMoMs + (ko ? 80 : 0) }
    : null;
  return {
    ...base, reduced: false, chargeAt, absorbEnd, fireAt, creases, panes, crumpleAt, crumpleEnd, sheetAt, folds, crushAt, crushEnd, unfolds, hits,
    impactAt, dip, endAt,
  };
}

/**
 * `charge`: the pinch starts. `crease`: a crease starts drawing. `fold`: a pane lifts. `snap`: a pane snaps back (the
 * last one is the impact instead). `crumple`: Tier 3's pull starts. `sheet`: Tier 4's sheet lights. `step`: a Tier 4 fold.
 * `crush`: the packet crushes. `flash`: the crush ends in a flash. `unfold`: a snap-open step.
 */
export type FoldCueKind = 'charge' | 'fire' | 'crease' | 'fold' | 'snap' | 'crumple' | 'sheet' | 'step' | 'crush' | 'flash' | 'unfold' | 'impact' | 'end';
export interface FoldCue { at: number; kind: FoldCueKind; i: number }

export function foldCues(p: FoldPlan): FoldCue[] {
  const out: FoldCue[] = [];
  if (!p.reduced) {
    out.push({ at: p.chargeAt, kind: 'charge', i: 0 });
    out.push({ at: p.fireAt, kind: 'fire', i: 0 });
    p.creases.forEach((q, i) => out.push({ at: q.at, kind: 'crease', i }));
    p.panes.forEach((q, i) => {
      out.push({ at: q.at, kind: 'fold', i });
      if (i < p.panes.length - 1) out.push({ at: q.end, kind: 'snap', i });
    });
    if (p.crumpleAt >= 0) out.push({ at: p.crumpleAt, kind: 'crumple', i: 0 });
    if (p.sheetAt >= 0) out.push({ at: p.sheetAt, kind: 'sheet', i: 0 });
    p.folds.forEach((q, i) => out.push({ at: q.at, kind: 'step', i }));
    if (p.crushAt >= 0) { out.push({ at: p.crushAt, kind: 'crush', i: 0 }); out.push({ at: p.crushEnd, kind: 'flash', i: 0 }); }
    p.unfolds.forEach((q, i) => out.push({ at: q.at, kind: 'unfold', i }));
  }
  out.push({ at: p.impactAt, kind: 'impact', i: 0 });
  out.push({ at: p.endAt, kind: 'end', i: 0 });
  const order: Record<FoldCueKind, number> = { charge: 0, fire: 1, sheet: 2, crease: 3, fold: 4, snap: 5, crumple: 6, step: 7, crush: 8, flash: 9, unfold: 10, impact: 11, end: 12 };
  return out.sort((a, b) => a.at - b.at || order[a.kind] - order[b.kind]);
}

/** Tier 4's slow-mo dip on the snap open (a smooth ramp, never a freeze). */
export function foldScale(p: FoldPlan, t: number): number { return p.reduced ? 1 : koTimeScale(p.dip, t); }
export function foldSlowExtraMs(p: FoldPlan): number { return p.reduced ? 0 : koDipExtraMs(p.dip); }

// ─── the geometry (pure) ───────────────────────────────────────────────────────────────────────────────────────

export type Box = { x: number; y: number; w: number; h: number };
/** An axis-aligned rect [x0, y0, x1, y1]. */
export type Rect = [number, number, number, number];

/** A crease: a line through `p` along the unit `u`, `len` long. */
export interface CreaseGeo { p: Pt; u: Pt; len: number }
/**
 * A pane of light hinged on a crease: it lies on the `n` side of the line through `p` along `u`, `span` either way along
 * it and `depth` off it.
 */
export interface PaneGeo { p: Pt; u: Pt; n: Pt; span: number; depth: number }
/** A star in a pane's dark (in the pane's own frame: `s` along the crease, `d` off it) or on the sheet (`x`, `y`). */
export interface StarGeo { s: number; d: number; x: number; y: number; size: number; phase: number; pane: number }
/** One fold of the origami: the rect before it, the half that stays, the half that turns over, and the crease. */
export interface StepGeo { r: Rect; keep: Rect; mv: Rect; axis: 'x' | 'y'; c: number }
/** A facet of crumpled space round the target (Tier 3). `f`: 1 at the portrait, 0 at the rim. */
export interface FacetGeo { x: number; y: number; f: number; rot: number; tilt: number; lit: number; size: number }
/** A line of the starburst (Tier 3). */
export interface BurstGeo { ang: number; len: number; warm: boolean; w: number; lag: number }

export interface FoldGeo {
  box: Box;
  creases: CreaseGeo[];
  panes: PaneGeo[];
  stars: StarGeo[];
  /** Tier 4: the sheet (the view, padded), its four folds, and the crease grid it leaves. */
  sheet: Rect | null;
  steps: StepGeo[];
  grid: { v: boolean; at: number; warm: boolean }[];
  facets: FacetGeo[];
  burst: BurstGeo[];
  /** The crumple's reach (Tier 3) in px. */
  crumpleR: number;
  /** Where the pinch happens: in front of the striker, toward the target. */
  pinch: Pt;
}

/** The seed a fight's scatter comes from: the same fight scatters the same stars. */
export function foldSeed(total: number, distance: number, side: 'player' | 'opp' | undefined, rollSeed = 0): number {
  return (Math.round(total) * 7193 + Math.round(distance) * 53 + (side === 'opp' ? 307 : 11) + Math.round(rollSeed) * 2654435761) >>> 0;
}

const rot = (u: Pt, a: number): Pt => ({ x: u.x * Math.cos(a) - u.y * Math.sin(a), y: u.x * Math.sin(a) + u.y * Math.cos(a) });

/** The pane's side of a crease: the side facing the middle of the view (so the pane stays on screen, mirrored for the foe). */
function paneSide(u: Pt, d: Pt, box: Box): Pt {
  const n = { x: -u.y, y: u.x };
  const cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  return n.x * (cx - d.x) + n.y * (cy - d.y) >= 0 ? n : { x: -n.x, y: -n.y };
}

/** Tier 4's four folds: halve the sheet along x, y, x, y, always keeping the half the target is in. */
export function origamiSteps(sheet: Rect, d: Pt): StepGeo[] {
  const out: StepGeo[] = [];
  let r: Rect = [...sheet] as Rect;
  for (const axis of ['x', 'y', 'x', 'y'] as const) {
    const c = axis === 'x' ? (r[0] + r[2]) / 2 : (r[1] + r[3]) / 2;
    const hi = (axis === 'x' ? d.x : d.y) >= c;
    const keep: Rect = axis === 'x' ? (hi ? [c, r[1], r[2], r[3]] : [r[0], r[1], c, r[3]]) : (hi ? [r[0], c, r[2], r[3]] : [r[0], r[1], r[2], c]);
    const mv: Rect = axis === 'x' ? (hi ? [r[0], r[1], c, r[3]] : [c, r[1], r[2], r[3]]) : (hi ? [r[0], r[1], r[2], c] : [r[0], c, r[2], r[3]]);
    out.push({ r, keep, mv, axis, c });
    r = keep;
  }
  return out;
}

/**
 * Everything the blow draws, made once from its seed. `a` / `d`: the striking / struck portrait centres; `radius`: the
 * struck portrait's; `box`: the view (or the sandbox box); `unit`: the stage scale.
 */
export function foldGeo(p: FoldPlan, a: Pt, d: Pt, radius: number, c: HeroFoldConfig, box: Box, seed: number, unit = 1): FoldGeo {
  const rnd = seededRng(seed);
  const dist = Math.hypot(d.x - a.x, d.y - a.y) || 1;
  const dir = { x: (d.x - a.x) / dist, y: (d.y - a.y) / dist };
  const R = Math.max(8, radius);
  const diag = Math.hypot(box.w, box.h);
  const geo: FoldGeo = {
    box, creases: [], panes: [], stars: [], sheet: null, steps: [], grid: [], facets: [], burst: [], crumpleR: 0,
    pinch: { x: a.x + dir.x * R * 0.95, y: a.y + dir.y * R * 0.95 },
  };
  if (p.reduced) return geo;
  const reach = Math.max(0.2, p.reach);
  const span = R * c.paneSpan * reach, depth = R * c.paneDepth * reach;
  const nStars = Math.round(clamp(c.stars, 0, FOLD_CAPS.stars));
  const addPane = (u: Pt, i: number): void => {
    geo.creases.push({ p: { ...d }, u, len: diag * 1.25 });
    geo.panes.push({ p: { ...d }, u, n: paneSide(u, d, box), span, depth });
    const per = Math.round(nStars * 0.4);
    for (let j = 0; j < per; j++) {
      const s = (rnd() * 2 - 1) * span * 0.94, dd = (0.06 + rnd() * 0.9) * depth;
      geo.stars.push({ s, d: dd, x: 0, y: 0, size: (0.5 + rnd() * 1.1) * unit, phase: rnd() * Math.PI * 2, pane: i });
    }
  };
  if (p.kind === 'snap') addPane(dir, 0);
  else if (p.kind === 'cross') {
    const off = (clamp(c.crossDeg, 5, 80) * Math.PI) / 180;
    addPane(rot(dir, off), 0);
    addPane(rot(dir, -off), 1);
  } else if (p.kind === 'crumple') {
    geo.creases.push({ p: { ...d }, u: dir, len: diag * 1.25 });
    const Rc = R * 3.1 * reach;
    geo.crumpleR = Rc;
    // Facets on a jittered grid inside the disc (bounded by the cap: the tile grows when the disc is big).
    let tile = R * 0.42;
    while (Math.PI * (Rc / tile) ** 2 > FOLD_CAPS.facets) tile *= 1.08;
    for (let y = d.y - Rc; y < d.y + Rc; y += tile) {
      for (let x = d.x - Rc; x < d.x + Rc; x += tile) {
        const cx = x + tile / 2 + (rnd() - 0.5) * tile * 0.3, cy = y + tile / 2 + (rnd() - 0.5) * tile * 0.3;
        const r0 = Math.hypot(cx - d.x, cy - d.y);
        if (r0 >= Rc || r0 < R * 0.55 || geo.facets.length >= FOLD_CAPS.facets) continue;
        geo.facets.push({ x: cx, y: cy, f: 1 - r0 / Rc, rot: rnd() - 0.5, tilt: 0.4 + rnd() * 1.1, lit: rnd(), size: tile * (0.92 + rnd() * 0.16) });
      }
    }
    const n = Math.round(clamp(c.burstLines, 4, FOLD_CAPS.burstLines));
    for (let i = 0; i < n; i++) {
      geo.burst.push({ ang: (i / n) * Math.PI * 2 + (rnd() - 0.5) * 0.28, len: R * (1.3 + rnd() * 1.7) * reach, warm: rnd() > 0.5, w: 0.8 + rnd() * 0.6, lag: (i % 4) * 20 });
    }
    for (let j = 0; j < nStars; j++) {
      const ang = rnd() * Math.PI * 2, rr = Math.sqrt(rnd()) * Rc * 0.95;
      geo.stars.push({ s: 0, d: 0, x: d.x + Math.cos(ang) * rr, y: d.y + Math.sin(ang) * rr, size: (0.5 + rnd() * 1.1) * unit, phase: rnd() * Math.PI * 2, pane: -1 });
    }
  } else {
    // The sheet is the whole view (padded past the edges so a shake never shows one).
    const pad = 60 * unit;
    const sheet: Rect = [box.x - pad, box.y - pad, box.x + box.w + pad, box.y + box.h + pad];
    geo.sheet = sheet;
    geo.steps = origamiSteps(sheet, d);
    const s0 = geo.steps[0]!;
    geo.creases.push({ p: s0.axis === 'x' ? { x: s0.c, y: (sheet[1] + sheet[3]) / 2 } : { x: (sheet[0] + sheet[2]) / 2, y: s0.c }, u: s0.axis === 'x' ? { x: 0, y: 1 } : { x: 1, y: 0 }, len: s0.axis === 'x' ? sheet[3] - sheet[1] : sheet[2] - sheet[0] });
    // Unfolded, a sheet folded in half twice each way carries creases at a quarter, half and three quarters both ways.
    const W = sheet[2] - sheet[0], H = sheet[3] - sheet[1];
    for (const q of [0.25, 0.5, 0.75]) {
      geo.grid.push({ v: true, at: sheet[0] + W * q, warm: q !== 0.5 });
      geo.grid.push({ v: false, at: sheet[1] + H * q, warm: q === 0.5 });
    }
    for (let j = 0; j < nStars; j++) {
      geo.stars.push({ s: 0, d: 0, x: sheet[0] + rnd() * W, y: sheet[1] + rnd() * H, size: (0.5 + rnd() * 1.2) * unit, phase: rnd() * Math.PI * 2, pane: -1 });
    }
  }
  return geo;
}

/** A pane point (`s` along its crease, `dd` off it) turned `phi` about the crease, seen in perspective. */
export function paneProject(g: PaneGeo, s: number, dd: number, phi: number, eye: number): Pt {
  const F = Math.max(1, eye);
  const z = dd * Math.sin(phi);
  const f = F / Math.max(F * 0.2, F - z);
  const along = s * f, off = dd * Math.cos(phi) * f;
  return { x: g.p.x + g.u.x * along + g.n.x * off, y: g.p.y + g.u.y * along + g.n.y * off };
}

// ─── the camera (pure) ─────────────────────────────────────────────────────────────────────────────────────────

const springAt = (ms: number, hz: number, tau: number): number => (ms < 0 ? 0 : Math.exp(-ms / tau) * Math.cos(2 * Math.PI * hz * (ms / 1000)));
const sine = (u: number): number => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, u)));

/**
 * The camera: a small push in through the pinch, more as the space folds (Tier 4 leans in hardest through the crush),
 * a jolt on every tick snap and the crush, and the punch and shake of the blow. Pure.
 */
export function foldCameraAt(p: FoldPlan, c: HeroFoldConfig, t: number, dir: Pt = { x: 1, y: 0 }): { zoom: number; x: number; y: number } {
  if (p.reduced) return { zoom: 1, x: 0, y: 0 };
  let z = 0;
  if (t >= p.chargeAt && t < p.impactAt) {
    z += p.zoom * sine((t - p.chargeAt) / Math.max(1, p.fireAt - p.chargeAt));
    if (t >= p.fireAt) z += p.push * sine((t - p.fireAt) / Math.max(1, p.impactAt - p.fireAt));
    if (p.crushAt >= 0 && t >= p.crushAt) z += p.push * 0.8 * sine((t - p.crushAt) / Math.max(1, p.crushEnd - p.crushAt));
  } else if (t >= p.impactAt) {
    z += (p.zoom + p.push * 0.5 + p.punch) * Math.exp(-(t - p.impactAt) / Math.max(1, c.zoomOutMs / 4));
  }
  let x = 0, y = 0;
  const kick = (at: number, amp: number, tau: number, hz: number): void => { const s = springAt(t - at, hz, tau); x += dir.x * amp * s; y += dir.y * amp * s; };
  for (const at of p.hits) kick(at, p.shakePx * 0.35, 50, 18);
  kick(p.impactAt, p.shakePx, Math.max(1, (c.shakeMs * (p.kind === 'origami' ? 1 : 0.7)) / 4), 16);
  if (p.kind === 'origami') { const s = springAt(t - p.impactAt, 5, c.shakeMs / 2.5); x -= dir.y * p.shakePx * 0.3 * s; y += dir.x * p.shakePx * 0.3 * s; }
  return { zoom: 1 + Math.max(0, z), x, y };
}

/** The anchor: the striker through the pinch, gliding to the struck hero as the first crease draws. */
export function foldCameraFocus(p: FoldPlan, t: number, a: Pt, d: Pt): Pt {
  if (t <= p.chargeAt) return a;
  const end = p.fireAt + 160;
  if (t < end) { const e = sine((t - p.chargeAt) / Math.max(1, end - p.chargeAt)); return { x: a.x + (d.x - a.x) * e, y: a.y + (d.y - a.y) * e }; }
  return d;
}
