/**
 * THE INKSTROKE HERO ATTACK (a RARE): its tuned values, its pure timeline, the pure stroke geometry and the pure camera.
 *
 * ONE CLEAR IDEA: calligraphy. A bead of black ink gathers at the striker and streaks to the target, and brushstrokes of
 * ink SLASH across the struck portrait, with violet light bleeding round the ink. The strokes are textured brush meshes
 * (a pressed head, a bristle-streaked body, a dry-brush tail that breaks into hairs), painted once per session.
 *
 * TWO LOOKS (a Rare has two, not four). The shared four tiers map onto them here (`inkLook`): Tiers 1-2 play LOOK 1
 * (`cross`), Tiers 3-4 play LOOK 2 (`flood`), so a knockout (which always forces the shared Tier 4) plays LOOK 2.
 *  - LOOK 1, `cross`: two strokes cross in an X. Ink spatters off each stroke's end. The second stroke is THE impact.
 *  - LOOK 2, `flood`: the same two strokes (ticks), then the ink blooms into the portrait like ink dropped in water
 *    and soaks it black, violet light at its edges. One WHITE stroke cuts through it, and the ink skin SHATTERS away
 *    in irregular slivers and a little ink smoke. The shatter is THE impact.
 *
 * THE BEATS (base ms before the playback speed): the shared damage formation (its end is this style's start); GATHER
 * (the total sinks into the striker while ink drops spiral into a growing bead); the BEAD streaks to where the first
 * stroke lands; STROKES (each drawn in `StrokeMs`, a tick on its end, sound and FX only); Look 2: the FLOOD, the CUT;
 * THE IMPACT (the consequence lands ONCE, here). No hit-stop anywhere. Reduced motion: no ink, no shake, no zoom; the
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

/** The two looks of this Rare. */
export const INK_LOOKS = ['cross', 'flood'] as const;
export type InkLook = (typeof INK_LOOKS)[number];

/** The shared four tiers onto this Rare's two looks: Tiers 1-2 play `cross`, Tiers 3-4 play `flood` (a knockout is Tier 4). */
export function inkLook(tier: TierNum): InkLook { return tier >= 3 ? 'flood' : 'cross'; }

/** The per-look dials. A config key is `cross` / `flood` + one of these. */
export const INK_LOOK_SUFFIXES = [
  'ReadyMs', 'BeadMs', 'StrokeMs', 'StrokeGap', 'StrokeLen', 'StrokeWidth', 'Drops', 'LingerMs',
  'Shake', 'Zoom', 'Punch', 'SettleMs', 'Dim',
] as const;
export type InkLookSuffix = (typeof INK_LOOK_SUFFIXES)[number];
type LookKey = `${InkLook}${InkLookSuffix}`;

interface GlobalConfig {
  tier2At: number; tier3At: number; tier4At: number;
  absorbMs: number;
  heroSwell: number;
  recoilPx: number;
  gatherDrops: number;
  beadPx: number;
  beadBow: number;
  bleed: number;
  inkFadeMs: number;
  floodDelayMs: number;
  floodMs: number;
  blooms: number;
  soakHoldMs: number;
  cutMs: number;
  cutLen: number;
  cutWidth: number;
  shatterGapMs: number;
  slivers: number;
  sliverSpeed: number;
  smoke: number;
  tremblePx: number;
  knockPx: number;
  squash: number;
  shakeMs: number;
  zoomOutMs: number;
  reducedFadeMs: number;
  colorInk: string;
  colorViolet: string;
  colorLight: string;
  colorCut: string;
  colorPlayer: string;
  colorFoe: string;
  sfxGatherClip: string; sfxGatherGain: number; sfxGatherRate: number;
  sfxBeadClip: string; sfxBeadGain: number; sfxBeadRate: number;
  sfxBrushClip: string; sfxBrushGain: number; sfxBrushRate: number;
  sfxSplatClip: string; sfxSplatGain: number; sfxSplatRate: number;
  sfxFloodClip: string; sfxFloodGain: number; sfxFloodRate: number;
  sfxCutClip: string; sfxCutGain: number; sfxCutRate: number;
  sfxShatterClip: string; sfxShatterGain: number; sfxShatterRate: number;
  sfxImpactClip: string; sfxImpactGain: number; sfxImpactRate: number;
  sfxDuck: number;
  previewDamage: number;
  previewParts: number;
}
export type HeroInkConfig = GlobalConfig & Record<LookKey, number>;

export const HERO_INK_COLOR_KEYS = ['colorInk', 'colorViolet', 'colorLight', 'colorCut', 'colorPlayer', 'colorFoe'] as const;
export const HERO_INK_CLIP_KEYS = [
  'sfxGatherClip', 'sfxBeadClip', 'sfxBrushClip', 'sfxSplatClip', 'sfxFloodClip', 'sfxCutClip', 'sfxShatterClip', 'sfxImpactClip',
] as const;
export type HeroInkStrKey = (typeof HERO_INK_COLOR_KEYS)[number] | (typeof HERO_INK_CLIP_KEYS)[number];
export type HeroInkNumKey = Exclude<keyof HeroInkConfig, HeroInkStrKey>;

/** Look 1, Look 2 per suffix. */
const LOOK_DEFAULTS: Record<InkLookSuffix, [number, number]> = {
  ReadyMs: [340, 340],
  BeadMs: [220, 200],
  StrokeMs: [160, 150],
  StrokeGap: [180, 160],
  StrokeLen: [3.3, 3.4],
  StrokeWidth: [1, 1.05],
  Drops: [12, 12],
  LingerMs: [520, 0],
  Shake: [7, 14],
  Zoom: [0.03, 0.045],
  Punch: [0.02, 0.05],
  SettleMs: [520, 640],
  Dim: [0.12, 0.28],
};

export const INK_LOOK_RANGES: Record<InkLookSuffix, [number, number, number]> = {
  ReadyMs: [120, 1200, 10],
  BeadMs: [80, 900, 10],
  StrokeMs: [60, 600, 10],
  StrokeGap: [40, 600, 10],
  StrokeLen: [1.5, 6, 0.05],
  StrokeWidth: [0.4, 2.5, 0.05],
  Drops: [0, 24, 1],
  LingerMs: [0, 2000, 10],
  Shake: [0, 30, 0.5],
  Zoom: [0, 0.1, 0.002],
  Punch: [0, 0.1, 0.001],
  SettleMs: [0, 1500, 10],
  Dim: [0, 0.6, 0.01],
};

const lookDefaults = Object.fromEntries(INK_LOOKS.flatMap((l, i) => INK_LOOK_SUFFIXES.map((s) => [`${l}${s}`, LOOK_DEFAULTS[s][i]]))) as Record<LookKey, number>;

export const HERO_INK_DEFAULTS: HeroInkConfig = {
  ...HERO_ATTACK_TIER_THRESHOLDS,
  absorbMs: 180,
  heroSwell: 0.04,
  recoilPx: 7,
  gatherDrops: 14,
  beadPx: 22,
  beadBow: 0.08,
  bleed: 0.55,
  inkFadeMs: 450,
  floodDelayMs: 40,
  floodMs: 470,
  blooms: 14,
  soakHoldMs: 70,
  cutMs: 80,
  cutLen: 4.4,
  cutWidth: 0.55,
  shatterGapMs: 30,
  slivers: 11,
  sliverSpeed: 1050,
  smoke: 3,
  tremblePx: 2.5,
  knockPx: 14,
  squash: 0.07,
  shakeMs: 320,
  zoomOutMs: 380,
  reducedFadeMs: 260,
  colorInk: '#08050d',
  colorViolet: '#8f6bff',
  colorLight: '#d9ccff',
  colorCut: '#ffffff',
  colorPlayer: '#b89cff',
  colorFoe: '#ff6a8a',
  sfxGatherClip: 'fx/ink-flood', sfxGatherGain: 0.3, sfxGatherRate: 1.25,
  sfxBeadClip: 'fx/whoosh-03', sfxBeadGain: 0.25, sfxBeadRate: 1.35,
  sfxBrushClip: 'fx/ink-brush', sfxBrushGain: 0.7, sfxBrushRate: 1,
  sfxSplatClip: 'fx/ink-splat', sfxSplatGain: 0.5, sfxSplatRate: 1,
  sfxFloodClip: 'fx/ink-flood', sfxFloodGain: 0.65, sfxFloodRate: 1,
  sfxCutClip: 'fx/reaping-slash', sfxCutGain: 0.5, sfxCutRate: 1.2,
  sfxShatterClip: 'fx/ink-shatter', sfxShatterGain: 0.75, sfxShatterRate: 1,
  sfxImpactClip: 'fx/blue-impact-hit', sfxImpactGain: 0.35, sfxImpactRate: 0.9,
  sfxDuck: 0.6,
  previewDamage: 12,
  previewParts: 4,
  ...lookDefaults,
};

const GLOBAL_RANGES: Record<Exclude<keyof GlobalConfig, HeroInkStrKey>, [number, number, number]> = {
  tier2At: [2, 40, 1], tier3At: [2, 60, 1], tier4At: [2, 80, 1],
  absorbMs: [60, 600, 10],
  heroSwell: [0, 0.2, 0.005],
  recoilPx: [0, 40, 1],
  gatherDrops: [0, 24, 1],
  beadPx: [6, 60, 1],
  beadBow: [0, 0.3, 0.01],
  bleed: [0, 1, 0.01],
  inkFadeMs: [60, 1500, 10],
  floodDelayMs: [0, 400, 10],
  floodMs: [150, 1500, 10],
  blooms: [0, 20, 1],
  soakHoldMs: [0, 600, 10],
  cutMs: [40, 500, 10],
  cutLen: [1.5, 7, 0.05],
  cutWidth: [0.2, 1.5, 0.02],
  shatterGapMs: [0, 300, 10],
  slivers: [6, 28, 1],
  sliverSpeed: [100, 1600, 10],
  smoke: [0, 20, 1],
  tremblePx: [0, 10, 0.5],
  knockPx: [0, 60, 1],
  squash: [0, 0.3, 0.01],
  shakeMs: [0, 1200, 10],
  zoomOutMs: [60, 1500, 10],
  reducedFadeMs: [60, 1000, 10],
  sfxGatherGain: [0, 2, 0.05], sfxGatherRate: [0.5, 2.5, 0.01],
  sfxBeadGain: [0, 2, 0.05], sfxBeadRate: [0.5, 2.5, 0.01],
  sfxBrushGain: [0, 2, 0.05], sfxBrushRate: [0.5, 2.5, 0.01],
  sfxSplatGain: [0, 2, 0.05], sfxSplatRate: [0.5, 2.5, 0.01],
  sfxFloodGain: [0, 2, 0.05], sfxFloodRate: [0.5, 2.5, 0.01],
  sfxCutGain: [0, 2, 0.05], sfxCutRate: [0.5, 2.5, 0.01],
  sfxShatterGain: [0, 2, 0.05], sfxShatterRate: [0.5, 2.5, 0.01],
  sfxImpactGain: [0, 2, 0.05], sfxImpactRate: [0.5, 2.5, 0.01],
  sfxDuck: [0, 1, 0.05],
  previewDamage: [1, 60, 1],
  previewParts: [1, 8, 1],
};

/** [min, max, step] per numeric key. Values outside are clamped on write AND on load. */
export const HERO_INK_RANGES: Record<HeroInkNumKey, [number, number, number]> = {
  ...GLOBAL_RANGES,
  ...(Object.fromEntries(INK_LOOKS.flatMap((l) => INK_LOOK_SUFFIXES.map((s) => [`${l}${s}`, INK_LOOK_RANGES[s]]))) as Record<LookKey, [number, number, number]>),
};

/** The hard ceilings a plan never exceeds, whatever the sliders say. */
export const INK_CAPS = { drops: 24, blooms: 20, slivers: 28, smoke: 20, gather: 24, shakePx: 30, zoom: 0.1 } as const;

const store = configStore<HeroInkConfig>({
  key: 'ascent.heroink.v1', defaults: HERO_INK_DEFAULTS, ranges: HERO_INK_RANGES,
  colorKeys: HERO_INK_COLOR_KEYS, clipKeys: HERO_INK_CLIP_KEYS, previewKeys: ['previewDamage', 'previewParts'],
});
/** The store itself (the tuner reads and writes through it). */
export const heroInkStore = store;
export const getHeroInkConfig = store.get;
export const clampHeroInkValue = store.clamp;
export const sanitizeHeroInkConfig = store.sanitize;
export const setHeroInkValue = store.set;
export const resetHeroInkConfig = store.reset;
export const heroInkConfigJson = store.json;
/** The tuners' preview speed hook (Recruit + the Collection read one per style). Always 1: the Rare tuners have none. */
export function heroInkPreviewSpeed(): number { return 1; }

/** One look's dials, read out of the config. */
export function inkLookDials(look: InkLook, c: HeroInkConfig = store.get()): Record<InkLookSuffix, number> {
  return Object.fromEntries(INK_LOOK_SUFFIXES.map((s) => [s, c[`${look}${s}`]])) as Record<InkLookSuffix, number>;
}

// ─── the pure plan ─────────────────────────────────────────────────────────────────────────────────────────────

/** The reference distance the bead's flight is tuned at (a 1080p board, corner to corner). */
export const INK_REF_DISTANCE = 1600;

/** The bead's flight for a distance: the look's time, scaled gently by the distance (a sandbox box stays readable). */
export function inkBeadMs(distance: number, lookMs: number): number {
  const d = Number.isFinite(distance) && distance > 0 ? distance : INK_REF_DISTANCE;
  return Math.round(lookMs * clamp(Math.sqrt(d / INK_REF_DISTANCE), 0.62, 1.15));
}

export interface InkPlanInput extends AttackTierContext {
  /** When the style's own attack starts: the end of the shared damage formation. */
  leadIn?: number;
  total: number;
  distance: number;
  reduced?: boolean;
}

/** One brushstroke's beat: it starts drawing at `at`, is fully drawn at `end`. */
export interface InkStrokeBeat { at: number; end: number }

export interface InkPlan {
  reduced: boolean;
  /** The SHARED tier (1..4), from `attackTier` (a knockout is 4). */
  tier: TierNum;
  /** This Rare's look. */
  look: InkLook;
  /** 0..1 across the shared tiers (the damage formation's pop reads it). */
  k: number;
  total: number;
  chargeAt: number;
  absorbEnd: number;
  /** The bead leaves the striker. */
  beadAt: number;
  beadMs: number;
  /** Every ink stroke, in order. */
  strokes: InkStrokeBeat[];
  /** The ticks (a stroke's end before the impact): FX and sound only. */
  hits: number[];
  /** Look 2: the ink starts blooming into the portrait / the portrait is soaked black / the white cut starts. */
  floodAt: number;
  soakAt: number;
  cutAt: number;
  impactAt: number;
  /** The black ink starts to fade (Look 1: after it lingers; Look 2: as the soak completes). */
  fadeAt: number;
  endAt: number;
  width: number;
  len: number;
  drops: number;
  shakePx: number;
  zoom: number;
  punch: number;
  dim: number;
}

/** The whole Inkstroke, in base ms. Pure and deterministic. */
export function inkPlan(input: InkPlanInput, c: HeroInkConfig = store.get()): InkPlan {
  const total = Math.max(0, Math.round(input.total));
  const tier = attackTier(total, input, c); // a knockout always plays the shared Tier 4 (heroAttack/tiers.ts)
  const look = inkLook(tier);
  const L = inkLookDials(look, c);
  const k = (tier - 1) / 3;
  if (input.reduced) {
    const r = reducedAttackTimeline(input.leadIn ?? 0, c.reducedFadeMs);
    const at = r.impactAt;
    return {
      reduced: true, tier, look, k, total, chargeAt: at, absorbEnd: at, beadAt: at, beadMs: 0, strokes: [], hits: [],
      floodAt: Infinity, soakAt: Infinity, cutAt: Infinity, impactAt: at, fadeAt: at, endAt: r.endAt,
      width: 0, len: 0, drops: 0, shakePx: 0, zoom: 0, punch: 0, dim: 0,
    };
  }
  const chargeAt = Math.max(0, input.leadIn ?? 0);
  const absorbEnd = chargeAt + c.absorbMs;
  const beadAt = chargeAt + Math.max(L.ReadyMs, c.absorbMs);
  const beadMs = inkBeadMs(input.distance, L.BeadMs);
  const first = beadAt + beadMs;
  const strokeMs = Math.round(L.StrokeMs);
  const strokes: InkStrokeBeat[] = [0, 1].map((i) => ({ at: first + i * Math.round(L.StrokeGap), end: first + i * Math.round(L.StrokeGap) + strokeMs }));
  const lastEnd = strokes[strokes.length - 1]!.end;
  const flood = look === 'flood';
  let floodAt = Infinity, soakAt = Infinity, cutAt = Infinity, impactAt: number, fadeAt: number;
  if (flood) {
    floodAt = lastEnd + c.floodDelayMs;
    soakAt = floodAt + c.floodMs;
    cutAt = soakAt + c.soakHoldMs;
    impactAt = cutAt + c.cutMs + c.shatterGapMs;
    fadeAt = floodAt + c.floodMs * 0.85 + L.LingerMs;
  } else {
    impactAt = lastEnd;
    fadeAt = impactAt + L.LingerMs;
  }
  const hits = (flood ? strokes : strokes.slice(0, -1)).map((s) => s.end);
  // The ink drains after the end (the fade, the slivers and the smoke): the fight never waits on a drop of ink.
  const endAt = impactAt + Math.max(c.zoomOutMs * 0.8, 300) + L.SettleMs;
  return {
    reduced: false, tier, look, k, total, chargeAt, absorbEnd, beadAt, beadMs, strokes, hits, floodAt, soakAt, cutAt, impactAt, fadeAt, endAt,
    width: L.StrokeWidth, len: L.StrokeLen, drops: Math.round(clamp(L.Drops, 0, INK_CAPS.drops)),
    shakePx: clamp(L.Shake, 0, INK_CAPS.shakePx), zoom: clamp(L.Zoom, 0, INK_CAPS.zoom), punch: L.Punch, dim: L.Dim,
  };
}

export type InkCueKind = 'charge' | 'bead' | 'stroke' | 'hit' | 'flood' | 'cut' | 'impact' | 'end';
export interface InkCue { at: number; kind: InkCueKind; i: number }

/** Every beat the runner fires, in time order (a tick precedes the impact on a tie). */
export function inkCues(p: InkPlan): InkCue[] {
  const out: InkCue[] = [];
  if (!p.reduced) {
    out.push({ at: p.chargeAt, kind: 'charge', i: 0 });
    out.push({ at: p.beadAt, kind: 'bead', i: 0 });
    p.strokes.forEach((s, i) => out.push({ at: s.at, kind: 'stroke', i }));
    p.hits.forEach((at, i) => out.push({ at, kind: 'hit', i }));
    if (Number.isFinite(p.floodAt)) out.push({ at: p.floodAt, kind: 'flood', i: 0 });
    if (Number.isFinite(p.cutAt)) out.push({ at: p.cutAt, kind: 'cut', i: 0 });
  }
  out.push({ at: p.impactAt, kind: 'impact', i: 0 });
  out.push({ at: p.endAt, kind: 'end', i: 0 });
  const order: Record<InkCueKind, number> = { charge: 0, bead: 1, stroke: 2, hit: 3, flood: 4, cut: 5, impact: 6, end: 7 };
  return out.sort((a, b) => a.at - b.at || order[a.kind] - order[b.kind]);
}

// ─── the strokes (pure geometry) ───────────────────────────────────────────────────────────────────────────────

/**
 * One brushstroke laid over the struck portrait: centred at (cx, cy), at angle `ang` (the way the brush travels), `len`
 * px long, `width` px at its widest, bowed sideways by `bend` px at its middle. `flip` mirrors the brush across its
 * travel (the second stroke is not a copy of the first).
 */
export interface InkStrokeGeo { cx: number; cy: number; ang: number; len: number; width: number; bend: number; flip: boolean }

/**
 * The strokes' angles RELATIVE TO THE BLOW'S DIRECTION (radians; the approved sketch drew them at -0.62 and 0.6 with the
 * blow travelling at -0.29). Laid relative to the blow, so the foe striking you draws the same X turned round: the two
 * sides are mirror images, never two different shapes.
 */
export const INK_STROKE_REL = [-0.33, 0.89] as const;
/** The white cut's angle relative to the blow (the sketch's -0.5). */
export const INK_CUT_REL = -0.21;
/** Each stroke's sideways bow at its middle, in portrait radii (the sketch's brush wobble, fixed so a replay matches). */
const INK_BENDS = [0.32, -0.26] as const;

/** The base width of a stroke at `StrokeWidth` 1, in portrait radii (thin calligraphy: about a third of a radius at the swell). */
export const INK_BASE_WIDTH = 0.3;

/** The blow's direction (unit), striker to struck. */
export function blowDir(a: Pt, d: Pt): Pt {
  const L = Math.hypot(d.x - a.x, d.y - a.y);
  return L > 1e-6 ? { x: (d.x - a.x) / L, y: (d.y - a.y) / L } : { x: 1, y: 0 };
}

/** The strokes of a plan (two), and Look 2's white cut. Pure, so a replay draws the same ink. */
export function inkStrokes(p: InkPlan, a: Pt, d: Pt, radius: number, cut: { len: number; width: number } = { len: HERO_INK_DEFAULTS.cutLen, width: HERO_INK_DEFAULTS.cutWidth }): { strokes: InkStrokeGeo[]; cut: InkStrokeGeo | null } {
  if (p.reduced) return { strokes: [], cut: null };
  const u = blowDir(a, d);
  const base = Math.atan2(u.y, u.x);
  const w = INK_BASE_WIDTH * radius * p.width;
  const strokes = p.strokes.map((_, i) => ({
    cx: d.x, cy: d.y, ang: base + INK_STROKE_REL[i % 2]!, len: p.len * radius * (i === 1 ? 0.96 : 1), width: w,
    bend: INK_BENDS[i % 2]! * radius, flip: i % 2 === 1,
  }));
  const cutGeo = p.look === 'flood'
    ? { cx: d.x, cy: d.y, ang: base + INK_CUT_REL, len: cut.len * radius, width: w * cut.width, bend: -0.12 * radius, flip: false }
    : null;
  return { strokes, cut: cutGeo };
}

/** A point `u` (0..1) along a stroke, and the unit tangent there. Pure. */
export function strokePoint(g: InkStrokeGeo, u: number): { x: number; y: number; tx: number; ty: number } {
  const dx = Math.cos(g.ang), dy = Math.sin(g.ang);
  const nx = -dy, ny = dx;
  const x0 = g.cx - (dx * g.len) / 2, y0 = g.cy - (dy * g.len) / 2;
  const b = Math.sin(Math.PI * u) * g.bend;
  const db = Math.PI * Math.cos(Math.PI * u) * g.bend; // d(bow)/du
  const tx = dx * g.len + nx * db, ty = dy * g.len + ny * db;
  const tl = Math.hypot(tx, ty) || 1;
  return { x: x0 + dx * g.len * u + nx * b, y: y0 + dy * g.len * u + ny * b, tx: tx / tl, ty: ty / tl };
}

/** How far a stroke is drawn at `ms` after it starts: the brush is thrown fast and slows into its tail. */
export const brushEase = (u: number): number => { const t = Math.min(1, Math.max(0, Number.isFinite(u) ? u : 0)); return 1 - Math.pow(1 - t, 3); };

// ─── the bead's flight (pure) ──────────────────────────────────────────────────────────────────────────────────

/** The bead's path: off the striker's rim to where the first stroke's brush lands, bowed slightly toward the top. */
export interface BeadPath { a: Pt; c: Pt; b: Pt }

export function beadPath(a: Pt, aRadius: number, land: Pt, bow: number, ceilY = Number.NEGATIVE_INFINITY): BeadPath {
  const u = blowDir(a, land);
  const rel = { x: a.x + u.x * aRadius * 0.7, y: a.y + u.y * aRadius * 0.7 };
  const D = Math.hypot(land.x - rel.x, land.y - rel.y) || 1;
  const n = { x: -u.y, y: u.x };
  const lift = n.y > 0 ? -1 : 1; // bow toward the TOP of the screen
  const mid = { x: (rel.x + land.x) / 2, y: (rel.y + land.y) / 2 };
  return { a: rel, c: { x: mid.x + n.x * lift * bow * D, y: Math.max(ceilY, mid.y + n.y * lift * bow * D) }, b: { ...land } };
}

/** The bead's flight progress: it accelerates into the target and lands at full speed (it becomes the brush, it never drifts in). */
export const beadEase = (u: number): number => { const t = Math.min(1, Math.max(0, Number.isFinite(u) ? u : 0)); return 0.35 * t + 0.65 * t * t; };

/** Where the bead is at progress `e` (0..1, already eased). Pure. */
export function beadAt(p: BeadPath, e: number): Pt {
  const m = 1 - e;
  return { x: m * m * p.a.x + 2 * m * e * p.c.x + e * e * p.b.x, y: m * m * p.a.y + 2 * m * e * p.c.y + e * e * p.b.y };
}

// ─── the camera (pure) ─────────────────────────────────────────────────────────────────────────────────────────

const springAt = (ms: number, hz: number, tau: number): number => (ms < 0 ? 0 : Math.exp(-ms / tau) * Math.cos(2 * Math.PI * hz * (ms / 1000)));
const sine = (u: number): number => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, u)));

/**
 * The camera at sequence time `t`: a small push in through the gather, a kick along each stroke as it lands, Look 2 a
 * slow extra push while the ink soaks the portrait (the held breath before the cut), a punch and a directional shake
 * on the impact, settling back. Deterministic. Pure.
 */
export function inkCameraAt(p: InkPlan, c: HeroInkConfig, t: number, dir: Pt = { x: 1, y: 0 }, strokeDirs: readonly Pt[] = []): { zoom: number; x: number; y: number } {
  if (p.reduced) return { zoom: 1, x: 0, y: 0 };
  let z = 0;
  if (t >= p.chargeAt && t < p.impactAt) {
    z += p.zoom * sine((t - p.chargeAt) / Math.max(1, p.beadAt - p.chargeAt));
    if (Number.isFinite(p.floodAt) && t >= p.floodAt) z += p.zoom * 0.7 * sine((t - p.floodAt) / Math.max(1, p.cutAt - p.floodAt));
  } else if (t >= p.impactAt) {
    const held = p.zoom * (Number.isFinite(p.floodAt) ? 1.7 : 1);
    z += (held + p.punch) * Math.exp(-(t - p.impactAt) / Math.max(1, c.zoomOutMs / 4));
  }
  let x = 0, y = 0;
  const kick = (at: number, d: Pt, amp: number, tau: number, hz: number): void => {
    const s = springAt(t - at, hz, tau);
    x += d.x * amp * s; y += d.y * amp * s;
  };
  kick(p.beadAt, dir, -p.shakePx * 0.1, 40, 14);
  p.strokes.forEach((s, i) => {
    if (s.end === p.impactAt) return;
    kick(s.end, strokeDirs[i] ?? dir, p.shakePx * 0.28, 45, 17);
  });
  kick(p.impactAt, dir, p.shakePx, Math.max(1, c.shakeMs / 4), 16);
  return { zoom: 1 + Math.max(0, z), x, y };
}

/** Where the camera anchors: the striker through the gather, following the bead, the struck hero from its landing. */
export function inkCameraFocus(p: InkPlan, t: number, a: Pt, d: Pt): Pt {
  const land = p.beadAt + p.beadMs;
  if (t <= p.beadAt) return a;
  if (t >= land) return d;
  const e = sine((t - p.beadAt) / Math.max(1, land - p.beadAt));
  return { x: a.x + (d.x - a.x) * e, y: a.y + (d.y - a.y) * e };
}
